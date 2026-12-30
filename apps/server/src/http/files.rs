use super::{App, params};
use crate::{
    core::{Error, Result, Service, config::env_number},
    mcp::IssueDownload,
};
use axum::{
    body::Body,
    extract::{Request, State},
    http::{Method, header},
    response::Response,
};
use chrono::{SecondsFormat, TimeDelta, Utc};
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, Weak},
};
use uuid::Uuid;

struct Ticket {
    expires: i64,
    service: Weak<Service>,
    id: u64,
    name: Option<String>,
}
pub struct Tickets {
    ttl: TimeDelta,
    entries: Arc<Mutex<HashMap<String, Ticket>>>,
}
impl Tickets {
    pub fn new() -> Result<Self> {
        let secs = env_number("ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS", 600i64)?;
        let ttl = TimeDelta::try_seconds(secs)
            .filter(|dt| Utc::now().checked_add_signed(*dt).is_some())
            .ok_or_else(|| Error::bad("Invalid ticket lifetime"))?;
        Ok(Self {
            ttl,
            entries: Arc::default(),
        })
    }
    pub fn issuer(&self, service: &Arc<Service>, base: String) -> IssueDownload {
        let entries = self.entries.clone();
        let ttl = self.ttl;
        let service = Arc::downgrade(service);
        Arc::new(move |id, name| {
            let token = Uuid::new_v4().to_string();
            let now = Utc::now();
            let expires = now + ttl;
            let mut map = entries.lock().unwrap();
            map.retain(|_, ticket| {
                ticket.expires > now.timestamp_millis() && ticket.service.strong_count() > 0
            });
            map.insert(
                token.clone(),
                Ticket {
                    expires: expires.timestamp_millis(),
                    service: service.clone(),
                    id,
                    name: name.clone(),
                },
            );
            let mut data = json!({"id":id,"mode":"signed-url","transport":"http",
                "downloadUrl":format!("{base}/files/download?token={token}"),
                "expiresAt":expires.to_rfc3339_opts(SecondsFormat::Millis,true),
                "expiresInSeconds":ttl.num_seconds(),
                "usage":"Download this URL from the MCP client machine before it expires. The HTTP MCP server streams the ZenTao file and does not persist it in the container."});
            if let Some(n) = name {
                data["name"] = json!(n)
            }
            Ok(data)
        })
    }

    fn consume(&self, token: &str, service: &Arc<Service>) -> Result<Ticket> {
        let ticket = self
            .entries
            .lock()
            .unwrap()
            .remove(token)
            .filter(|t| t.service.ptr_eq(&Arc::downgrade(service)))
            .ok_or_else(|| {
                Error::new(
                    "FILE_DOWNLOAD_TOKEN_INVALID",
                    "Download token is invalid or already used",
                )
            })?;
        if ticket.expires <= Utc::now().timestamp_millis() {
            return Err(Error::new(
                "FILE_DOWNLOAD_TOKEN_EXPIRED",
                "Download token has expired",
            ));
        }
        Ok(ticket)
    }
}

pub async fn download(State(app): State<Arc<App>>, req: Request) -> Result<Response> {
    if req.method() != Method::GET {
        return Err(Error::new(
            "FILE_DOWNLOAD_METHOD_NOT_ALLOWED",
            "File download only supports GET",
        ));
    }
    let query = params(req.uri());
    let token = query
        .get("token")
        .filter(|s| !s.is_empty())
        .ok_or_else(|| Error::new("FILE_DOWNLOAD_TOKEN_MISSING", "Missing download token"))?;
    let service = app.store.current().await;
    let ticket = app.tickets.consume(token, &service)?;
    let file = service.file(ticket.id, ticket.name.as_deref()).await?;
    let name =
        percent_encoding::utf8_percent_encode(&file.name, percent_encoding::NON_ALPHANUMERIC);
    let mut builder = Response::builder()
        .header(
            header::CONTENT_DISPOSITION,
            format!(
                "attachment; filename=\"{}\"; filename*=UTF-8''{name}",
                file.name
            ),
        )
        .header(header::CACHE_CONTROL, "private, no-store")
        .header("X-Zentao-File-Id", ticket.id)
        .header(
            header::CONTENT_TYPE,
            file.response
                .headers()
                .get(header::CONTENT_TYPE)
                .cloned()
                .unwrap_or(header::HeaderValue::from_static("application/octet-stream")),
        );
    if let Some(len) = file.response.headers().get(header::CONTENT_LENGTH) {
        builder = builder.header(header::CONTENT_LENGTH, len);
    }
    builder
        .body(Body::from_stream(file.response.bytes_stream()))
        .map_err(|_| Error::new("INTERNAL_ERROR", "Invalid file headers"))
}
