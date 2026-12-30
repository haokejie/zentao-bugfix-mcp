use crate::core::{
    Error, Result, Service,
    client::atomic_write,
    config::{Config, FIELDS},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use ring::{
    aead::{self, Aad, LessSafeKey, Nonce, UnboundKey},
    digest,
    rand::{SecureRandom, SystemRandom},
};
use serde_json::{Value, json};
use std::{path::PathBuf, sync::Arc};
use tokio::{
    fs,
    sync::{Mutex, RwLock},
};

pub struct Store {
    path: PathBuf,
    key: Option<LessSafeKey>,
    update: Mutex<()>,
    runtime: RwLock<Arc<Service>>,
}

fn config_error() -> Error {
    Error::new(
        "CONFIG_ENCRYPTION_ERROR",
        "Check ZENTAO_CONFIG_SECRET and the encrypted configuration",
    )
}

fn cipher(secret: &str) -> Result<LessSafeKey> {
    let digest = digest::digest(&digest::SHA256, secret.as_bytes());
    let key = UnboundKey::new(&aead::AES_256_GCM, digest.as_ref()).map_err(|_| config_error())?;
    Ok(LessSafeKey::new(key))
}

// 与旧版 runtime-config.json 的 enc:v1 格式双向兼容。
fn seal(key: &LessSafeKey, text: &str) -> Result<String> {
    let mut iv = [0; 12];
    SystemRandom::new()
        .fill(&mut iv)
        .map_err(|_| config_error())?;
    let mut buf = text.as_bytes().to_vec();
    let tag = key
        .seal_in_place_separate_tag(Nonce::assume_unique_for_key(iv), Aad::empty(), &mut buf)
        .map_err(|_| config_error())?;
    Ok(format!(
        "enc:v1:{}:{}:{}",
        STANDARD.encode(iv),
        STANDARD.encode(tag),
        STANDARD.encode(buf)
    ))
}

fn open(key: &LessSafeKey, encoded: &str) -> Result<String> {
    let parts: Vec<_> = encoded
        .split(':')
        .map(|s| STANDARD.decode(s))
        .collect::<std::result::Result<_, _>>()
        .map_err(|_| config_error())?;
    let [iv, tag, data] = parts.as_slice() else {
        return Err(config_error());
    };
    let nonce = Nonce::try_assume_unique_for_key(iv).map_err(|_| config_error())?;
    if tag.len() != 16 {
        return Err(config_error());
    }
    let mut buf = [data.as_slice(), tag.as_slice()].concat();
    let plain = key
        .open_in_place(nonce, Aad::empty(), &mut buf)
        .map_err(|_| config_error())?;
    String::from_utf8(plain.to_vec()).map_err(|_| config_error())
}

pub fn sanitize(mut stored: Value) -> Value {
    let obj = stored.as_object_mut().unwrap();
    for k in ["password", "token"] {
        let set = obj
            .remove(k)
            .is_some_and(|v| v.as_str().is_some_and(|s| !s.is_empty()));
        obj.insert(format!("{k}Configured"), json!(set));
    }
    stored
}

impl Store {
    pub async fn load(dir: &std::path::Path, secret: Option<String>) -> Result<Self> {
        let path = dir.join("config/runtime-config.json");
        let key = secret.as_deref().map(cipher).transpose()?;
        let initial = Self::read_file(&path, key.as_ref()).await?;
        let service = Service::new(Config::load(&initial)?);
        Ok(Self {
            path,
            key,
            update: Mutex::new(()),
            runtime: RwLock::new(Arc::new(service)),
        })
    }

    async fn read_file(path: &std::path::Path, key: Option<&LessSafeKey>) -> Result<Value> {
        let data = match fs::read(path).await {
            Ok(data) => data,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(json!({})),
            Err(e) => return Err(e.into()),
        };
        let mut v: Value =
            serde_json::from_slice(&data).map_err(|_| Error::bad("Invalid runtime-config.json"))?;
        if !v.is_object() {
            return Err(Error::bad("Expected an object in runtime-config.json"));
        }
        for field in ["password", "token"] {
            if let Some(encoded) = v[field].as_str().and_then(|s| s.strip_prefix("enc:v1:")) {
                v[field] = json!(open(key.ok_or_else(config_error)?, encoded)?);
            }
        }
        Ok(v)
    }

    pub async fn current(&self) -> Arc<Service> {
        self.runtime.read().await.clone()
    }

    pub async fn view(&self) -> Result<Value> {
        let _guard = self.update.lock().await;
        let stored = Self::read_file(&self.path, self.key.as_ref()).await?;
        Ok(json!({"stored":sanitize(stored),"effective":self.current().await.config.sanitized()}))
    }

    async fn candidate(&self, patch: &Value) -> Result<Value> {
        if !patch.is_object() {
            return Err(Error::bad("Expected configuration object"));
        }
        let mut v = Self::read_file(&self.path, self.key.as_ref()).await?;
        for &(name, _) in FIELDS {
            if let Some(val) = patch.get(name) {
                if matches!(name, "password" | "token") {
                    if val == "" {
                        continue;
                    }
                    if val.as_str().is_some_and(|s| s.starts_with("enc:v1:")) {
                        return Err(config_error());
                    }
                }
                v[name] = val.clone();
            }
        }
        Ok(v)
    }

    pub async fn test(&self, patch: &Value) -> Result<Value> {
        let v = self.candidate(patch).await?;
        let service = Service::new(Config::load(&v)?);
        Ok(service.health(true).await)
    }

    pub async fn update(&self, patch: Option<&Value>) -> Result<Value> {
        let _guard = self.update.lock().await;
        let mut v = if let Some(data) = patch {
            self.candidate(data).await?
        } else {
            Self::read_file(&self.path, self.key.as_ref()).await?
        };
        let cfg = Config::load(&v)?;
        let saved = if patch.is_some() {
            if let Some(key) = &self.key {
                for name in ["password", "token"] {
                    if let Some(text) = v[name].as_str().filter(|s| !s.is_empty()) {
                        v[name] = json!(seal(key, text)?);
                    }
                }
            }
            atomic_write(
                &self.path,
                serde_json::to_vec_pretty(&v).expect("JSON value"),
            )
            .await?;
            sanitize(v)
        } else {
            cfg.sanitized()
        };
        *self.runtime.write().await = Arc::new(Service::new(cfg));
        Ok(json!({"config":saved,"reloaded":true}))
    }
}
