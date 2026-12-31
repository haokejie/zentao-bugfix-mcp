use crate::core::{Error, Result, config::env_number, now};
use chrono::{Days, NaiveDate, Utc};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};
use tokio::{
    fs,
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    sync::Mutex,
};
use uuid::Uuid;

pub struct Logs {
    dir: PathBuf,
    retention_days: u64,
    max_bytes: u64,
    lock: Mutex<()>,
}

impl Logs {
    pub async fn new(base: &Path) -> Result<Self> {
        let logs = Self {
            dir: base.join("logs"),
            retention_days: env_number("ZENTAO_REQUEST_LOG_RETENTION_DAYS", 14)?,
            max_bytes: env_number("ZENTAO_REQUEST_LOG_MAX_MB", 100_u64)?
                .saturating_mul(1024 * 1024),
            lock: Mutex::new(()),
        };
        let mut builder = fs::DirBuilder::new();
        builder.recursive(true);
        #[cfg(unix)]
        builder.mode(0o700);
        builder.create(&logs.dir).await?;
        logs.prune().await?;
        Ok(logs)
    }

    async fn files(&self) -> Result<Vec<(NaiveDate, PathBuf)>> {
        let mut files = vec![];
        let mut entries = fs::read_dir(&self.dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            if entry.file_type().await?.is_file()
                && let Some(name) = entry.file_name().to_str()
                && name.len() == 24
                && let Ok(day) = NaiveDate::parse_from_str(name, "request-%Y-%m-%d.jsonl")
            {
                files.push((day, entry.path()));
            }
        }
        files.sort_unstable_by_key(|a| std::cmp::Reverse(a.0));
        Ok(files)
    }

    pub async fn append(&self, mut event: Value) -> Result<()> {
        let _guard = self.lock.lock().await;
        let stamp = now();
        let path = self.dir.join(format!("request-{}.jsonl", &stamp[..10]));
        event["id"] = json!(Uuid::new_v4().to_string());
        event["timestamp"] = json!(stamp);
        event.as_object_mut().unwrap().retain(|_, v| !v.is_null());
        let mut opts = fs::OpenOptions::new();
        opts.create(true).append(true);
        #[cfg(unix)]
        opts.mode(0o600);
        let mut file = opts.open(path).await?;
        file.write_all(format!("{event}\n").as_bytes()).await?;
        file.flush().await?;
        Ok(())
    }

    pub async fn query(&self, params: &HashMap<String, String>, id: Option<&str>) -> Result<Value> {
        let _guard = self.lock.lock().await;
        let limit = params
            .get("limit")
            .and_then(|v| v.parse().ok())
            .unwrap_or(100usize)
            .clamp(1, 500);
        let mut total = 0usize;
        let mut items = vec![];
        for (_, path) in self.files().await? {
            let mut lines = BufReader::new(fs::File::open(path).await?).lines();
            let mut day = std::collections::VecDeque::new();
            while let Some(line) = lines.next_line().await? {
                if line.trim().is_empty() {
                    continue;
                }
                let item: Value = serde_json::from_str(&line)
                    .map_err(|_| Error::new("LOG_INVALID", "Invalid request log record"))?;
                if let Some(id) = id {
                    if item["id"] == id {
                        return Ok(item);
                    }
                    continue;
                }
                if ["status", "toolName", "source"].iter().any(|k| {
                    params
                        .get(*k)
                        .is_some_and(|v| !v.is_empty() && item[k] != v.as_str())
                }) {
                    continue;
                }
                total += 1;
                day.push_front(item);
                if day.len() + items.len() > limit {
                    day.pop_back();
                }
            }
            items.extend(day);
        }
        if id.is_some() {
            return Err(Error::new("ADMIN_LOG_NOT_FOUND", "Request log not found"));
        }
        Ok(json!({"items":items,"total":total}))
    }

    pub async fn prune(&self) -> Result<Value> {
        let _guard = self.lock.lock().await;
        let cutoff = Utc::now()
            .checked_sub_days(Days::new(self.retention_days))
            .ok_or_else(|| Error::bad("Invalid log retention"))?;
        let mut size = 0;
        let mut removed = vec![];
        for (day, path) in self.files().await? {
            let expired = day.and_hms_opt(0, 0, 0).unwrap().and_utc() < cutoff;
            if !expired {
                size += fs::metadata(&path).await?.len();
            }
            if expired || size > self.max_bytes {
                fs::remove_file(&path).await?;
                removed.push(path.file_name().unwrap().to_string_lossy().into_owned());
            }
        }
        Ok(json!({"removedFiles":removed}))
    }
}
