use super::{API, Error, Result, config::Config, scalar};
use percent_encoding::percent_decode_str;
use reqwest::{Client, Response, header};
use serde_json::{Value, json};
use std::{
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::{
    fs,
    io::AsyncWriteExt,
    sync::{Mutex, OnceCell},
};
use uuid::Uuid;

pub struct Service {
    pub config: Config,
    token: Mutex<Option<String>>,
    http: OnceCell<Client>,
}

pub struct Attachment {
    pub response: Response,
    pub name: String,
}

fn network_error(e: reqwest::Error) -> Error {
    if e.is_timeout() {
        Error::new("ZENTAO_REQUEST_TIMEOUT", "ZenTao request timed out")
    } else {
        Error::new("ZENTAO_REQUEST_FAILED", e.without_url().to_string())
    }
}

fn disposition_name(header: &str) -> Option<String> {
    let mut plain = None;
    for part in header.split(';') {
        if let Some((k, v)) = part.trim().split_once('=') {
            if k.eq_ignore_ascii_case("filename*")
                && let Some((_, name)) = v.split_once("''")
            {
                return Some(percent_decode_str(name).decode_utf8_lossy().into_owned());
            }
            if k.eq_ignore_ascii_case("filename") {
                plain = Some(v.trim_matches('"').to_string());
            }
        }
    }
    plain
}

fn safe_name(name: &str) -> Result<String> {
    let leaf = name.rsplit(['/', '\\']).next().unwrap_or("").trim();
    if matches!(leaf, "." | "..") {
        return Err(Error::new(
            "INVALID_ATTACHMENT_PATH",
            "Invalid attachment name",
        ));
    }
    let clean: String = leaf
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || "_ .()+-".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect();
    Ok(if clean.is_empty() {
        "zentao-file".into()
    } else {
        clean
    })
}

// 取消任务时也移除尚未写完的临时文件。
struct PartialFile(PathBuf);
impl Drop for PartialFile {
    fn drop(&mut self) {
        if let Err(e) = std::fs::remove_file(&self.0)
            && e.kind() != std::io::ErrorKind::NotFound
        {
            eprintln!("Cannot remove incomplete file: {}", e.kind());
        }
    }
}

pub async fn atomic_write(path: &Path, mut data: impl AsyncBody) -> Result<u64> {
    let dir = path
        .parent()
        .ok_or_else(|| Error::bad("Missing target directory"))?;
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    builder.mode(0o700);
    builder.create(dir).await?;
    let tmp = dir.join(format!(".{}.part", Uuid::new_v4()));
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    options.mode(0o600);
    let mut file = options.open(&tmp).await?;
    let partial = PartialFile(tmp);
    let size = data.save(&mut file).await?;
    file.flush().await?;
    file.sync_all().await?;
    drop(file);
    fs::rename(&partial.0, path).await?;
    Ok(size)
}

pub trait AsyncBody {
    fn save(&mut self, file: &mut fs::File) -> impl Future<Output = Result<u64>> + Send;
}

impl AsyncBody for Response {
    async fn save(&mut self, file: &mut fs::File) -> Result<u64> {
        let mut size = 0;
        while let Some(chunk) = self.chunk().await.map_err(network_error)? {
            file.write_all(&chunk).await?;
            size += chunk.len() as u64;
        }
        Ok(size)
    }
}
impl AsyncBody for Vec<u8> {
    async fn save(&mut self, file: &mut fs::File) -> Result<u64> {
        file.write_all(self).await?;
        Ok(self.len() as u64)
    }
}

impl Service {
    pub fn new(config: Config) -> Self {
        Self {
            token: Mutex::new(config.token.clone()),
            config,
            http: OnceCell::new(),
        }
    }

    async fn http(&self) -> Result<&Client> {
        self.http
            .get_or_try_init(|| async {
                Client::builder()
                    .timeout(Duration::from_millis(self.config.request_timeout_ms))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
                    .map_err(network_error)
            })
            .await
    }

    fn url(&self, path: &str) -> Result<reqwest::Url> {
        let base = self.config.base_url.as_ref().ok_or_else(|| {
            Error::new(
                "ZENTAO_BASE_URL_MISSING",
                "Missing environment variable ZENTAO_BASE_URL",
            )
        })?;
        reqwest::Url::parse(&format!("{base}{path}")).map_err(|_| Error::bad("Invalid ZenTao URL"))
    }

    async fn read(response: Response) -> Result<Value> {
        let status = response.status();
        let is_json = response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|h| h.to_str().ok())
            .is_some_and(|s| s.contains("application/json"));
        let data = if is_json {
            response.json::<Value>().await.map_err(network_error)?
        } else {
            json!(response.text().await.map_err(network_error)?)
        };
        if !status.is_success() {
            return Err(Error::new("ZENTAO_HTTP_ERROR",format!("ZenTao API returned HTTP {}",status.as_u16()))
                .detail(json!({"status":status.as_u16(),"statusText":status.canonical_reason(),"payload":super::redact(&data)})));
        }
        Ok(data)
    }

    pub async fn token(&self, force: bool) -> Result<String> {
        let mut token = self.token.lock().await;
        if !force && let Some(t) = token.as_ref() {
            return Ok(t.clone());
        }
        let (Some(account), Some(password)) = (&self.config.account, &self.config.password) else {
            return Err(Error::new(
                "ZENTAO_CREDENTIALS_MISSING",
                "Set ZENTAO_TOKEN or both ZENTAO_ACCOUNT and ZENTAO_PASSWORD",
            ));
        };
        let url = self.url(&format!("{API}/tokens"))?;
        let response = self
            .http()
            .await?
            .post(url)
            .header(header::ACCEPT, "application/json")
            .json(&json!({"account":account,"password":password}))
            .send()
            .await
            .map_err(network_error)?;
        let payload = Self::read(response).await?;
        let value = [&payload, &payload["data"]]
            .into_iter()
            .find_map(|obj| {
                ["token", "jwt", "access_token"]
                    .iter()
                    .find_map(|k| obj[k].as_str().filter(|t| !t.is_empty()))
            })
            .ok_or_else(|| {
                Error::new(
                    "ZENTAO_TOKEN_NOT_FOUND",
                    "Token response did not contain a recognizable token field",
                )
            })?;
        *token = Some(value.into());
        Ok(value.into())
    }

    pub async fn request(&self, req: &Value) -> Result<Value> {
        let mut url = self.url(req["path"].as_str().unwrap())?;
        if let Some(q) = req["query"].as_object() {
            for (key, val) in q {
                if val.is_null() || val == "" {
                    continue;
                }
                let values = val
                    .as_array()
                    .map(Vec::as_slice)
                    .unwrap_or_else(|| std::slice::from_ref(val));
                for v in values {
                    let text = scalar(v).ok_or_else(|| Error::bad("Invalid query parameter"))?;
                    url.query_pairs_mut().append_pair(key, &text);
                }
            }
        }
        let method = req["method"]
            .as_str()
            .unwrap()
            .parse()
            .map_err(|_| Error::bad("Invalid method"))?;
        let mut builder = self
            .http()
            .await?
            .request(method, url)
            .header(header::ACCEPT, "application/json");
        if !super::is_login(req) {
            builder = builder.header("Token", self.token(false).await?);
        }
        if let Some(body) = req.get("body") {
            builder = builder.json(body);
        }
        Self::read(builder.send().await.map_err(network_error)?).await
    }

    pub async fn file(&self, id: u64, preferred: Option<&str>) -> Result<Attachment> {
        let url = self.url(&format!("{API}/files/{id}"))?;
        let response = self
            .http()
            .await?
            .get(url)
            .header("Token", self.token(false).await?)
            .send()
            .await
            .map_err(network_error)?;
        let status = response.status();
        if !status.is_success() {
            return Err(Error::new(
                "ZENTAO_HTTP_ERROR",
                format!("ZenTao file download returned HTTP {}", status.as_u16()),
            )
            .detail(json!({"status":status.as_u16(),"statusText":status.canonical_reason()})));
        }
        let name = preferred
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .or_else(|| {
                response
                    .headers()
                    .get(header::CONTENT_DISPOSITION)?
                    .to_str()
                    .ok()
                    .and_then(disposition_name)
            })
            .unwrap_or_else(|| format!("zentao-file-{id}"));
        Ok(Attachment {
            response,
            name: safe_name(&name)?,
        })
    }

    pub async fn download(&self, id: u64, name: Option<&str>) -> Result<Value> {
        let file = self.file(id, name).await?;
        let path = self.config.attachment_dir.join(&file.name);
        let mut info = json!({"id":id,"name":file.name,"localPath":path});
        if let Some(mime) = file
            .response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
        {
            info["mimeType"] = json!(mime);
        }
        info["size"] = json!(atomic_write(&path, file.response).await?);
        Ok(info)
    }
}
