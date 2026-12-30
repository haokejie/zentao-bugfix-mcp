use super::{Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{env, path::PathBuf};

pub fn env_value(key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
}

pub fn boolean(v: &str) -> bool {
    matches!(v.to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "on")
}

pub fn env_number<T: std::str::FromStr + Default + PartialOrd>(key: &str, default: T) -> Result<T> {
    let Some(v) = env_value(key) else {
        return Ok(default);
    };
    v.parse()
        .ok()
        .filter(|v| *v > T::default())
        .ok_or_else(|| Error::bad(format!("{key} must be a positive integer")))
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub account: Option<String>,
    #[serde(skip_serializing)]
    pub password: Option<String>,
    #[serde(skip_serializing)]
    pub token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allowed_products: Option<Vec<u64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allowed_projects: Option<Vec<u64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allowed_executions: Option<Vec<u64>>,
    pub allow_write_comment: bool,
    pub allow_assign_bug: bool,
    pub allow_confirm_bug: bool,
    pub allow_resolve_bug: bool,
    pub allow_close_bug: bool,
    pub allow_all_rest_write: bool,
    pub attachment_dir: PathBuf,
    pub request_timeout_ms: u64,
}

pub const FIELDS: &[(&str, &str)] = &[
    ("baseUrl", "ZENTAO_BASE_URL"),
    ("account", "ZENTAO_ACCOUNT"),
    ("password", "ZENTAO_PASSWORD"),
    ("token", "ZENTAO_TOKEN"),
    ("allowedProducts", "ZENTAO_ALLOWED_PRODUCTS"),
    ("allowedProjects", "ZENTAO_ALLOWED_PROJECTS"),
    ("allowedExecutions", "ZENTAO_ALLOWED_EXECUTIONS"),
    ("allowWriteComment", "ZENTAO_ALLOW_WRITE_COMMENT"),
    ("allowAssignBug", "ZENTAO_ALLOW_ASSIGN_BUG"),
    ("allowConfirmBug", "ZENTAO_ALLOW_CONFIRM_BUG"),
    ("allowResolveBug", "ZENTAO_ALLOW_RESOLVE_BUG"),
    ("allowCloseBug", "ZENTAO_ALLOW_CLOSE_BUG"),
    ("allowAllRestWrite", "ZENTAO_ALLOW_ALL_REST_WRITE"),
    ("attachmentDir", "ZENTAO_ATTACHMENT_DIR"),
    ("requestTimeoutMs", "ZENTAO_REQUEST_TIMEOUT_MS"),
];

impl Config {
    pub fn load(stored: &Value) -> Result<Self> {
        let mut merged = json!({"requestTimeoutMs":30000,"attachmentDir":env::temp_dir().join("zentao-bugfix-mcp")});
        for &(field, key) in FIELDS {
            let raw = match env_value(key) {
                Some(s) if field.starts_with("allow") && !field.starts_with("allowed") => {
                    json!(boolean(&s))
                }
                Some(s) => Value::String(s),
                None => stored[field].clone(),
            };
            if raw.is_null() || raw.as_str().is_some_and(|s| s.trim().is_empty()) {
                continue;
            }
            let v = if field.starts_with("allowed") {
                match raw {
                    Value::String(s) => {
                        let ids: Vec<_> = s
                            .split(',')
                            .map(|x| x.trim().parse::<u64>())
                            .collect::<std::result::Result<_, _>>()
                            .map_err(|_| Error::bad(format!("Invalid {field}")))?;
                        json!(ids)
                    }
                    Value::Array(a) if a.is_empty() => continue,
                    v => v,
                }
            } else if field == "requestTimeoutMs" && raw.is_string() {
                json!(
                    raw.as_str()
                        .unwrap()
                        .parse::<u64>()
                        .map_err(|_| Error::bad("Invalid requestTimeoutMs"))?
                )
            } else if let Some(s) = raw.as_str() {
                json!(s.trim())
            } else {
                raw
            };
            merged[field] = v;
        }
        let mut cfg: Config = serde_json::from_value(merged)
            .map_err(|_| Error::bad("Invalid ZenTao configuration"))?;
        for ids in [
            &cfg.allowed_projects,
            &cfg.allowed_products,
            &cfg.allowed_executions,
        ]
        .into_iter()
        .flatten()
        {
            if ids.contains(&0) {
                return Err(Error::bad("Scope IDs must be positive integers"));
            }
        }
        if cfg.request_timeout_ms == 0 {
            return Err(Error::bad("Invalid requestTimeoutMs"));
        }
        if let Some(base) = &mut cfg.base_url {
            *base = base.trim_end_matches('/').to_owned();
            reqwest::Url::parse(base)
                .ok()
                .filter(|url| {
                    matches!(url.scheme(), "http" | "https")
                        && url.host().is_some()
                        && url.username().is_empty()
                        && url.password().is_none()
                        && url.query().is_none()
                        && url.fragment().is_none()
                })
                .ok_or_else(|| Error::bad("Invalid ZenTao base URL"))?;
        }
        cfg.attachment_dir = std::path::absolute(&cfg.attachment_dir)?;
        Ok(cfg)
    }

    pub fn sanitized(&self) -> Value {
        let mut v = json!(self);
        v["passwordConfigured"] = json!(self.password.is_some());
        v["tokenConfigured"] = json!(self.token.is_some());
        v
    }
}
