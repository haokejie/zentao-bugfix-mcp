mod catalog;
pub mod client;
pub mod config;
mod normalize;
mod service;

use chrono::{SecondsFormat, Utc};
pub use client::Service;
use serde::Serialize;
use serde_json::{Value, json};

const API: &str = "/api.php/v1";
pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug, Serialize)]
pub struct Error {
    pub code: &'static str,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    detail: Option<Value>,
}

impl Error {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            detail: None,
        }
    }
    pub fn bad(message: impl Into<String>) -> Self {
        Self::new("HTTP_BAD_REQUEST", message)
    }
    pub fn detail(mut self, v: Value) -> Self {
        self.detail = Some(v);
        self
    }
}
impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}
impl std::error::Error for Error {}
impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        Self::new("INTERNAL_ERROR", e.to_string())
    }
}

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub fn envelope(name: &str, result: Result<Value>) -> Value {
    let source = match name {
        "zentao_search_api" | "zentao_get_workflow_guide" => "zentao-local-catalog",
        _ => "zentao-rest-v1",
    };
    let meta = json!({"source":source,"fetchedAt":now()});
    match result {
        Ok(data) => json!({"ok":true,"data":data,"meta":meta}),
        Err(e) => json!({"ok":false,"error":e,"meta":meta}),
    }
}

fn scalar(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(s.clone()),
        Value::Number(_) | Value::Bool(_) => Some(v.to_string()),
        _ => None,
    }
}
fn is_login(req: &Value) -> bool {
    req["method"] == "POST" && req["route"]["path"] == "/tokens"
}

pub fn redact(v: &Value) -> Value {
    match v {
        Value::Object(o) => Value::Object(
            o.iter()
                .map(|(key, v)| {
                    let sensitive = matches!(
                        key.to_ascii_lowercase().as_str(),
                        "password"
                            | "authorization"
                            | "token"
                            | "cookie"
                            | "jwt"
                            | "access_token"
                            | "authkey"
                            | "downloadurl"
                            | "set-cookie"
                    );
                    (
                        key.clone(),
                        if sensitive {
                            json!("[REDACTED]")
                        } else {
                            redact(v)
                        },
                    )
                })
                .collect(),
        ),
        Value::Array(a) => a.iter().map(redact).collect(),
        _ => v.clone(),
    }
}
