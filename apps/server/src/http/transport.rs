use super::{App, bearer, header};
use crate::{
    core::{Error, Result},
    mcp::{Mcp, RemoteCall},
};
use axum::{
    Router,
    body::Body,
    extract::{ConnectInfo, Request, State},
    http::{HeaderMap, Method},
    middleware::Next,
    response::{IntoResponse, Response},
};
use rmcp::transport::streamable_http_server::{
    StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
};
use serde_json::{Value, json};
use std::{
    net::SocketAddr,
    sync::{Arc, OnceLock},
    time::Instant,
};

pub fn router(app: &App, is_local: bool) -> Router<Arc<App>> {
    let mut cfg = StreamableHttpServerConfig::default()
        .with_stateful_mode(false)
        .with_json_response(true);
    // 非本机部署允许反向代理域名，外层已强制鉴权与 Origin 检查。
    if !is_local {
        cfg = cfg.disable_allowed_hosts();
    }
    let svc: StreamableHttpService<Mcp, LocalSessionManager> =
        StreamableHttpService::new(|| Ok(Mcp::Http), Default::default(), cfg);
    Router::new().route_service(&app.path, svc)
}

fn base(headers: &HeaderMap, trust: bool) -> Result<String> {
    let (proto, host) = if trust {
        (
            header(headers, "x-forwarded-proto").unwrap_or("http"),
            header(headers, "x-forwarded-host"),
        )
    } else {
        ("http", None)
    };
    let host = host
        .or_else(|| header(headers, "host"))
        .ok_or_else(|| Error::bad("Missing Host"))?;
    if !matches!(proto, "https" | "http")
        || host.contains('@')
        || host.parse::<axum::http::uri::Authority>().is_err()
    {
        return Err(Error::bad("Invalid public MCP address"));
    }
    Ok(format!("{proto}://{host}"))
}

async fn prepare(
    app: &App,
    req: &mut Request,
    event: &mut Value,
    error: Arc<OnceLock<&'static str>>,
) -> Result<()> {
    if app.mcp_token.is_some() && bearer(req.headers()) != app.mcp_token.as_deref() {
        return Err(Error::new(
            "MCP_HTTP_UNAUTHORIZED",
            "Missing or invalid MCP HTTP bearer token",
        ));
    }
    let service = app.store.current().await;
    let issue = app
        .tickets
        .issuer(&service, base(req.headers(), app.trust_proxy)?);
    req.extensions_mut().insert(RemoteCall {
        service,
        issue,
        error,
    });
    if req.method() == Method::POST {
        let bytes = axum::body::to_bytes(std::mem::take(req.body_mut()), app.max_body)
            .await
            .map_err(|_| Error::new("HTTP_REQUEST_TOO_LARGE", "Request too large"))?;
        // 只记录调用信息，不复制包含凭据或客户数据的请求体。
        if let Ok(msg) = serde_json::from_slice::<Value>(&bytes) {
            let args = &msg["params"]["arguments"];
            event["mcpMethod"] = json!(msg["method"].as_str());
            event["toolName"] = json!(msg["params"]["name"].as_str());
            event["restRoute"] = json!(
                args["path"]
                    .as_str()
                    .and_then(|p| p.split(['?', '#']).next())
            );
            event["dryRun"] = json!(args["dryRun"].as_bool());
        }
        *req.body_mut() = Body::from(bytes);
    }
    Ok(())
}

pub async fn audit(State(app): State<Arc<App>>, mut req: Request, next: Next) -> Response {
    let path = req.uri().path();
    let mcp = path == app.path;
    let file = path == "/files/download";
    if !mcp && !file && !path.starts_with("/api/") {
        return next.run(req).await;
    }
    let started = Instant::now();
    let peer = req
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|info| info.0.ip().to_string());
    let client = if app.trust_proxy {
        header(req.headers(), "x-forwarded-for")
            .map(str::to_owned)
            .or(peer)
    } else {
        peer
    };
    let mut event = json!({"path":path,"method":req.method().as_str(),"clientIp":client,
        "userAgent":header(req.headers(),"user-agent"),"source":if mcp||file{"mcp-http"}else{"admin-api"}});
    if file {
        event["toolName"] = json!("zentao_download_file");
    }
    let error = Arc::new(OnceLock::new());
    let response = if mcp && let Err(e) = prepare(&app, &mut req, &mut event, error.clone()).await {
        let _ = error.set(e.code);
        e.into_response()
    } else {
        next.run(req).await
    };
    event["durationMs"] = json!(started.elapsed().as_millis());
    event["errorCode"] = json!(error.get());
    event["status"] = json!(
        if error.get().is_some() || !response.status().is_success() {
            "error"
        } else {
            "ok"
        }
    );
    if let Err(e) = app.logs.append(event).await {
        eprintln!("Cannot append request log: {e}")
    }
    response
}
