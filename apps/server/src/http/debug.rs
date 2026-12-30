use super::{params, read_object};
use crate::{
    core::{
        Error, Result, Service,
        config::{Config, boolean},
        envelope,
    },
    mcp,
};
use axum::{
    Json, Router,
    extract::{Request, State},
    http::Method,
    response::{IntoResponse, Response},
};
use serde_json::json;
use std::sync::Arc;

pub fn router() -> Result<Router> {
    let service = Arc::new(Service::new(Config::load(&json!({}))?));
    Ok(Router::new().fallback(dispatch).with_state(service))
}

fn id(text: &str) -> Result<u64> {
    text.parse()
        .ok()
        .filter(|&n| n > 0)
        .ok_or_else(|| Error::bad("Expected a positive integer"))
}

async fn dispatch(State(service): State<Arc<Service>>, req: Request) -> Response {
    let path = req.uri().path().trim_start_matches('/');
    let action = match (req.method(), path.split('/').collect::<Vec<_>>().as_slice()) {
        (&Method::GET, ["api", "health"]) => Some(("zentao_health_check", None)),
        (&Method::GET, ["api", "catalog", "search"]) => Some(("zentao_search_api", None)),
        (&Method::POST, ["api", "rest", "call"]) => Some(("zentao_call_api", None)),
        (&Method::GET, ["api", "bugs"]) => Some(("zentao_list_bugs", None)),
        (&Method::GET, ["api", "bugs", bug]) => Some(("zentao_get_bug", Some((*bug).to_owned()))),
        (&Method::POST, ["api", "files", file, "download"]) => {
            Some(("zentao_download_file", Some((*file).to_owned())))
        }
        (&Method::POST, ["api", "bugs", bug, "comment", "dry-run"]) => {
            Some(("zentao_add_bug_comment", Some((*bug).to_owned())))
        }
        _ => None,
    };
    let (name, path_id) = action.unwrap_or(("", None));
    let result = async {
        if name.is_empty() {
            return Err(Error::new("HTTP_NOT_FOUND", "Unsupported debug API"));
        }
        let mut args = if req.method() == Method::POST {
            read_object(req, 1024 * 1024).await?
        } else {
            let mut a = json!({});
            for (key, val) in params(req.uri()) {
                if val.is_empty() {
                    continue;
                }
                a[&key] = match key.as_str() {
                    "page" | "limit" | "id" => json!(id(&val)?),
                    "forceTokenRefresh" | "implementedOnly" => json!(boolean(&val)),
                    _ => json!(val),
                }
            }
            a
        };
        if let Some(text) = path_id {
            let key = if name == "zentao_download_file" {
                "fileId"
            } else {
                "bugId"
            };
            args[key] = json!(id(&text)?);
        }
        if name == "zentao_add_bug_comment" {
            if args["comment"].as_str().is_none_or(|s| s.trim().is_empty()) {
                return Err(Error::bad("comment is required"));
            }
            args["dryRun"] = json!(true);
        }
        if name == "zentao_search_api" && args["implementedOnly"].is_null() {
            args["implementedOnly"] = json!(false);
        }
        if let Some(s) = args["method"].as_str() {
            args["method"] = json!(s.to_ascii_uppercase());
        }
        let input = mcp::arguments(name, std::mem::take(args.as_object_mut().unwrap()))?;
        service.invoke(name, &input).await
    }
    .await;
    let status = result
        .as_ref()
        .err()
        .map_or(axum::http::StatusCode::OK, Error::status);
    (status, Json(envelope(name, result))).into_response()
}
