use super::{App, bearer, params, read_object};
use crate::core::{Error, Result};
use axum::{
    Json, Router,
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, header},
    response::{IntoResponse, Response},
};
use chrono::{SecondsFormat, TimeDelta, Utc};
use serde_json::{Value, json};
use std::sync::Arc;
use tower_http::services::ServeDir;
use uuid::Uuid;

impl App {
    async fn login(&self, body: Value) -> Result<Value> {
        let secret = body["password"].as_str().or_else(|| body["token"].as_str());
        if secret.is_none()
            || (secret != self.admin_token.as_deref() && secret != self.admin_password.as_deref())
        {
            return Err(Error::new("ADMIN_UNAUTHORIZED", "Invalid admin credential"));
        }
        let token = Uuid::new_v4().to_string();
        let now = Utc::now();
        let expires = now + TimeDelta::hours(8);
        let mut sessions = self.sessions.lock().await;
        sessions.retain(|_, until| *until > now.timestamp());
        sessions.insert(token.clone(), expires.timestamp());
        Ok(json!({"token":token,"expiresAt":expires.to_rfc3339_opts(SecondsFormat::Millis,true)}))
    }

    async fn authorize(&self, headers: &HeaderMap) -> Result<()> {
        if !self.auth_required() {
            return Ok(());
        }
        if let Some(token) = bearer(headers)
            && (self.admin_token.as_deref() == Some(token)
                || self
                    .sessions
                    .lock()
                    .await
                    .get(token)
                    .is_some_and(|e| *e > Utc::now().timestamp()))
        {
            return Ok(());
        }
        Err(Error::new(
            "ADMIN_UNAUTHORIZED",
            "Missing or invalid admin authorization",
        ))
    }
}

pub async fn dispatch(State(app): State<Arc<App>>, req: Request) -> Result<Json<Value>> {
    let path = req.uri().path().to_owned();
    let method = req.method().clone();
    if !(path == "/api/login" && method == Method::POST) {
        app.authorize(req.headers()).await?
    }
    let data = match (method, path.as_str()) {
        (Method::POST, "/api/login") => app.login(read_object(req, app.max_body).await?).await?,
        (Method::GET, "/api/session") => {
            json!({"authenticated":true,"authRequired":app.auth_required()})
        }
        (Method::GET, "/api/config") => app.store.view().await?,
        (Method::PUT, "/api/config") => {
            app.store
                .update(Some(&read_object(req, app.max_body).await?))
                .await?
        }
        (Method::POST, "/api/config/test") => {
            app.store
                .test(&read_object(req, app.max_body).await?)
                .await?
        }
        (Method::POST, "/api/config/reload") => app.store.update(None).await?,
        (Method::GET, "/api/logs/requests") => app.logs.query(&params(req.uri()), None).await?,
        (Method::GET, p) if p.starts_with("/api/logs/requests/") => {
            app.logs
                .query(&Default::default(), p.strip_prefix("/api/logs/requests/"))
                .await?
        }
        (Method::DELETE, "/api/logs/requests") => app.logs.prune().await?,
        _ => return Err(Error::new("ADMIN_NOT_FOUND", "Unsupported admin API")),
    };
    Ok(Json(json!({"ok":true,"data":data})))
}

pub fn with_static(router: Router<Arc<App>>, app: &App) -> Router<Arc<App>> {
    let mcp = app.path.clone();
    let root = app.web.clone();
    router.fallback(move |req: Request| {
        let root = root.clone();
        let path = req.uri().path();
        let reserved = [&mcp, "/api", "/admin", "/files", "/healthz"]
            .iter()
            .any(|&k| path == k || path.starts_with(&format!("{k}/")));
        async move {
            if reserved || req.method() != Method::GET {
                return Error::new("HTTP_NOT_FOUND", "Unsupported path").into_response();
            }
            let Some(dir) = root else {
                return Error::new(
                    "ADMIN_WEB_NOT_BUILT",
                    "Admin web is not configured or built",
                )
                .into_response();
            };
            if req.uri().path() != "/" && req.uri().path() != "/index.html" {
                match ServeDir::new(&dir)
                    .append_index_html_on_directories(false)
                    .try_call(req)
                    .await
                {
                    Ok(response) if response.status() != StatusCode::NOT_FOUND => {
                        let mut response = response.into_response();
                        response.headers_mut().insert(
                            header::CACHE_CONTROL,
                            header::HeaderValue::from_static("public, max-age=31536000, immutable"),
                        );
                        return response;
                    }
                    Err(e) => return Error::from(e).into_response(),
                    _ => {}
                }
            }
            match tokio::fs::read(dir.join("index.html")).await {
                Ok(data) => Response::builder()
                    .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
                    .header(header::CACHE_CONTROL, "no-cache")
                    .body(data.into())
                    .unwrap(),
                Err(_) => Error::new("ADMIN_WEB_NOT_BUILT", "Admin web not built").into_response(),
            }
        }
    })
}
