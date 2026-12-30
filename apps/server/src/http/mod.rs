mod admin;
mod debug;
mod files;
mod logs;
mod store;
mod transport;

use crate::core::{
    Error, Result,
    config::{boolean, env_number, env_value},
};
use axum::{
    Json, Router,
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, Uri, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    path::PathBuf,
    sync::Arc,
};
use tokio::{net::TcpListener, sync::Mutex};
use tower_http::cors::{AllowOrigin, CorsLayer};

struct App {
    store: store::Store,
    logs: logs::Logs,
    sessions: Mutex<HashMap<String, i64>>,
    admin_password: Option<String>,
    admin_token: Option<String>,
    mcp_token: Option<String>,
    path: String,
    web: Option<PathBuf>,
    trust_proxy: bool,
    max_body: usize,
    tickets: files::Tickets,
}

impl Error {
    fn status(&self) -> StatusCode {
        use StatusCode as S;
        match self.code {
            "API_ROUTE_NOT_IMPLEMENTED" => S::NOT_IMPLEMENTED,
            "HTTP_REQUEST_TOO_LARGE" => S::PAYLOAD_TOO_LARGE,
            s if s.contains("UNAUTHORIZED") || s.starts_with("FILE_DOWNLOAD_TOKEN_") => {
                S::UNAUTHORIZED
            }
            s if s.contains("METHOD_NOT_ALLOWED") => S::METHOD_NOT_ALLOWED,
            s if s.contains("FORBIDDEN") || s.contains("NOT_ALLOWED") || s.contains("DISABLED") => {
                S::FORBIDDEN
            }
            s if s.contains("NOT_FOUND") => S::NOT_FOUND,
            s if s.contains("MISSING") || s.contains("BAD_REQUEST") || s.contains("INVALID") => {
                S::BAD_REQUEST
            }
            _ => S::INTERNAL_SERVER_ERROR,
        }
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (self.status(), Json(json!({"ok":false,"error":self}))).into_response()
    }
}

fn params(uri: &Uri) -> HashMap<String, String> {
    let Some(q) = uri.query() else {
        return HashMap::new();
    };
    url::form_urlencoded::parse(q.as_bytes())
        .into_owned()
        .collect()
}
fn header<'a>(h: &'a HeaderMap, key: &str) -> Option<&'a str> {
    Some(h.get(key)?.to_str().ok()?.split(',').next()?.trim())
}
fn bearer(h: &HeaderMap) -> Option<&str> {
    let (scheme, token) = h
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .split_once(' ')?;
    scheme.eq_ignore_ascii_case("bearer").then(|| token.trim())
}

async fn read_object(req: Request, max: usize) -> Result<Value> {
    let bytes = axum::body::to_bytes(req.into_body(), max)
        .await
        .map_err(|_| Error::new("HTTP_REQUEST_TOO_LARGE", "Request body too large"))?;
    if bytes.is_empty() {
        return Ok(json!({}));
    }
    serde_json::from_slice::<Value>(&bytes)
        .ok()
        .filter(Value::is_object)
        .ok_or_else(|| Error::bad("Expected a JSON object"))
}

fn local(host: &str) -> bool {
    if host.eq_ignore_ascii_case("localhost") {
        return true;
    }
    let ip = host
        .parse::<SocketAddr>()
        .map(|a| a.ip())
        .or_else(|_| host.trim_matches(['[', ']']).parse::<IpAddr>());
    ip.is_ok_and(|ip| ip.to_canonical().is_loopback())
}
fn allowed_origin(origin: &str, allowed: &[String]) -> bool {
    allowed.iter().any(|s| s == "*" || s == origin)
        || reqwest::Url::parse(origin).ok().is_some_and(|u| {
            matches!(u.scheme(), "http" | "https")
                && u.host_str().is_some_and(local)
                && u.origin().ascii_serialization() == origin
        })
}

fn cors(router: Router, debug: bool) -> Router {
    let origins = if debug {
        Vec::new()
    } else {
        env_value("ZENTAO_MCP_ALLOWED_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .map(|s| s.trim().to_owned())
            .collect()
    };
    let allowed = origins.clone();
    router
        .layer(
            CorsLayer::new()
                .allow_origin(AllowOrigin::predicate(move |origin, _| {
                    origin.to_str().is_ok_and(|s| allowed_origin(s, &allowed))
                }))
                .allow_methods([
                    Method::GET,
                    Method::POST,
                    Method::PUT,
                    Method::DELETE,
                    Method::OPTIONS,
                ])
                .allow_headers([
                    header::CONTENT_TYPE,
                    header::AUTHORIZATION,
                    header::HeaderName::from_static("mcp-session-id"),
                    header::HeaderName::from_static("last-event-id"),
                    header::HeaderName::from_static("mcp-protocol-version"),
                ]),
        )
        .layer(middleware::from_fn(move |req: Request, next: Next| {
            let denied = req
                .headers()
                .get(header::ORIGIN)
                .is_some_and(|h| !h.to_str().is_ok_and(|s| allowed_origin(s, &origins)));
            async move {
                if denied {
                    return Error::new("HTTP_ORIGIN_FORBIDDEN", "Origin is not allowed")
                        .into_response();
                }
                next.run(req).await
            }
        }))
}

impl App {
    fn auth_required(&self) -> bool {
        self.admin_token.is_some() || self.admin_password.is_some()
    }

    async fn build(host: &str) -> Result<Arc<Self>> {
        let mcp_token = env_value("ZENTAO_MCP_HTTP_AUTH_TOKEN");
        let admin_password = env_value("ZENTAO_ADMIN_PASSWORD");
        let admin_token = env_value("ZENTAO_ADMIN_TOKEN");
        if !local(host) {
            if mcp_token.is_none() {
                return Err(Error::new(
                    "MCP_HTTP_AUTH_REQUIRED",
                    "Set ZENTAO_MCP_HTTP_AUTH_TOKEN for non-local HTTP",
                ));
            }
            if admin_password.is_none() && admin_token.is_none() {
                return Err(Error::new(
                    "ADMIN_AUTH_REQUIRED",
                    "Set ZENTAO_ADMIN_PASSWORD or ZENTAO_ADMIN_TOKEN for non-local HTTP",
                ));
            }
        }
        let path = env_value("ZENTAO_MCP_HTTP_PATH").unwrap_or_else(|| "/mcp".into());
        if !path.starts_with('/')
            || path == "/"
            || path.contains(['{', '}', '?', '#', '*'])
            || matches!(
                path.split('/').nth(1),
                Some("admin" | "api" | "files" | "healthz")
            )
        {
            return Err(Error::bad("Invalid ZENTAO_MCP_HTTP_PATH"));
        }
        let data = env_value("ZENTAO_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| std::env::temp_dir().join("zentao-bugfix-mcp-data"));
        let web = env_value("ZENTAO_ADMIN_WEB_DIR")
            .map(PathBuf::from)
            .or_else(|| {
                ["apps/admin-web/dist", "../admin-web/dist"]
                    .into_iter()
                    .map(PathBuf::from)
                    .find(|p| p.join("index.html").is_file())
            });
        Ok(Arc::new(Self {
            store: store::Store::load(&data, env_value("ZENTAO_CONFIG_SECRET")).await?,
            logs: logs::Logs::new(&data).await?,
            sessions: Mutex::default(),
            admin_password,
            admin_token,
            mcp_token,
            path,
            web,
            trust_proxy: env_value("ZENTAO_MCP_TRUST_PROXY").is_some_and(|s| boolean(&s)),
            max_body: env_number("ZENTAO_MCP_REQUEST_BODY_LIMIT", 1024 * 1024)?,
            tickets: files::Tickets::new()?,
        }))
    }
}

async fn health(State(app): State<Arc<App>>) -> Json<Value> {
    Json(json!({"ok": true, "data": {
        "name": "zentao-bugfix-mcp-http",
        "mcpPath": app.path,
        "adminAuthRequired": app.auth_required(),
        "adminWebEnabled": app.web.is_some()
    }}))
}

async fn router(host: &str) -> Result<Router> {
    let app = App::build(host).await?;
    let routes = transport::router(&app, local(host))
        .route("/healthz", axum::routing::get(health))
        .route("/files/download", axum::routing::any(files::download))
        .route("/api/{*path}", axum::routing::any(admin::dispatch));
    Ok(admin::with_static(routes, &app)
        .layer(middleware::from_fn_with_state(
            app.clone(),
            transport::audit,
        ))
        .with_state(app))
}

pub async fn serve(debug: bool) -> Result<()> {
    let (host, port) = if debug {
        (
            env_value("ZENTAO_DEBUG_HOST"),
            env_number("ZENTAO_DEBUG_PORT", 4321u16)?,
        )
    } else {
        (
            env_value("ZENTAO_MCP_HTTP_HOST"),
            env_number("ZENTAO_MCP_HTTP_PORT", 4333u16)?,
        )
    };
    let host = host.unwrap_or_else(|| "127.0.0.1".into());
    let app = if debug {
        debug::router()?
    } else {
        router(&host).await?
    };
    let listener = TcpListener::bind((host.trim_matches(['[', ']']), port)).await?;
    eprintln!("Listening on {}", listener.local_addr()?);
    axum::serve(
        listener,
        cors(app, debug).into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown())
    .await?;
    Ok(())
}

async fn shutdown() {
    #[cfg(unix)]
    {
        let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("SIGTERM handler");
        tokio::select! {_=term.recv()=>{},_=tokio::signal::ctrl_c()=>{}}
    }
    #[cfg(not(unix))]
    tokio::signal::ctrl_c().await.expect("Ctrl+C handler");
}

#[cfg(test)]
mod tests {
    #[test]
    fn loopback_hosts() {
        for h in [
            "localhost",
            "127.0.0.1",
            "::1",
            "[::1]",
            "[::1]:4333",
            "0:0:0:0:0:0:0:1",
        ] {
            assert!(super::local(h))
        }
        assert!(!super::local("0.0.0.0"));
    }
}
