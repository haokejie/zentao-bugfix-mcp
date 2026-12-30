use super::{API, Error, Result, Service, catalog, is_login, normalize};
use serde_json::{Value, json};

fn fields(src: &Value, keys: &[&str]) -> Value {
    let mut v = json!({});
    for &k in keys {
        if let Some(x) = src.get(k) {
            v[k] = x.clone()
        }
    }
    v
}

fn nonempty(v: &Value) -> bool {
    !v.is_null() && !v.as_str().is_some_and(|s| s.trim().is_empty())
}

fn action_body(action: &str, a: &Value) -> Result<Value> {
    if action == "confirm" {
        return Ok(fields(
            a,
            &[
                "assignedTo",
                "mailto",
                "comment",
                "pri",
                "type",
                "status",
                "deadline",
            ],
        ));
    }
    if a["resolution"] == "fixed" && !nonempty(&a["resolvedBuild"]) {
        return Err(Error::new(
            "ZENTAO_RESOLVE_BUILD_REQUIRED",
            "resolvedBuild is required when resolving a bug as fixed",
        ));
    }
    if a["resolution"] == "duplicate" && a["duplicateBug"].as_u64().is_none_or(|n| n == 0) {
        return Err(Error::new(
            "ZENTAO_DUPLICATE_BUG_REQUIRED",
            "duplicateBug is required when resolving a bug as duplicate",
        ));
    }
    let verification = a["verificationResult"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            Error::new(
                "ZENTAO_VERIFICATION_REQUIRED",
                "verificationResult is required before resolving a bug",
            )
        })?;
    let comment = a["comment"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            Error::new(
                "ZENTAO_RESOLVE_COMMENT_REQUIRED",
                "comment is required before resolving a bug",
            )
        })?;
    let mut body = fields(
        a,
        &[
            "resolution",
            "resolvedBuild",
            "resolvedDate",
            "duplicateBug",
            "assignedTo",
            "uid",
        ],
    );
    body["comment"] = json!(format!("{comment}\n\nVerification:\n{verification}"));
    Ok(body)
}

impl Service {
    pub async fn health(&self, force: bool) -> Value {
        let c = &self.config;
        let mut v = json!({
            "configured": c.base_url.is_some(),
            "apiBasePath": API,
            "authenticated": false,
            "credentials": {
                "accountConfigured": c.account.is_some(),
                "tokenConfigured": c.token.is_some(),
                "passwordConfigured": c.password.is_some()
            },
            "catalogStats": catalog::CATALOG["stats"],
            "writeCommentEnabled": c.allow_write_comment,
            "assignBugEnabled": c.allow_assign_bug,
            "confirmBugEnabled": c.allow_confirm_bug,
            "resolveBugEnabled": c.allow_resolve_bug,
            "closeBugEnabled": c.allow_close_bug,
            "allRestWriteEnabled": c.allow_all_rest_write,
            "attachmentDir": c.attachment_dir
        });
        if let Some(url) = &c.base_url {
            v["baseUrl"] = json!(url);
            if c.token.is_some() || (c.account.is_some() && c.password.is_some()) {
                match self.token(force).await {
                    Ok(_) => v["authenticated"] = json!(true),
                    Err(e) => v["authError"] = json!(e.message),
                }
            }
        }
        v
    }

    async fn execute(&self, request: Value) -> Result<Value> {
        let response = self.request(&request).await?;
        Ok(json!({"request":request,"response":response}))
    }

    async fn call_api(&self, a: &Value) -> Result<Value> {
        let method = a["method"].as_str().unwrap();
        let mut req = catalog::request(method, a["path"].as_str().unwrap(), &a["pathParams"])?;
        for k in ["query", "body"] {
            if let Some(v) = a.get(k) {
                req[k] = v.clone()
            }
        }
        if a["dryRun"] == true {
            return Ok(json!({"dryRun":true,"request":req}));
        }
        if method != "GET" && !is_login(&req) && !self.config.allow_all_rest_write {
            return Err(Error::new(
                "ZENTAO_REST_WRITE_FORBIDDEN",
                format!(
                    "Set ZENTAO_ALLOW_ALL_REST_WRITE=true before executing non-GET REST v1 calls: {method} {}",
                    req["route"]["path"].as_str().unwrap()
                ),
            ));
        }
        self.execute(req).await
    }

    async fn action(&self, action: &str, a: &Value) -> Result<Value> {
        let params = json!({"id":a["bugId"]});
        let mut req = catalog::request("POST", &format!("/bugs/:id/{action}"), &params)?;
        req["pathParams"] = params;
        req["body"] = action_body(action, a)?;
        if a["dryRun"] != false {
            return Ok(json!({"dryRun":true,"request":req}));
        }
        match action {
            "confirm" if !self.config.allow_confirm_bug => {
                return Err(Error::new(
                    "ZENTAO_CONFIRM_BUG_DISABLED",
                    "Set ZENTAO_ALLOW_CONFIRM_BUG=true before confirming bugs",
                ));
            }
            "resolve" if !self.config.allow_resolve_bug => {
                return Err(Error::new(
                    "ZENTAO_RESOLVE_BUG_DISABLED",
                    "Set ZENTAO_ALLOW_RESOLVE_BUG=true before resolving bugs",
                ));
            }
            _ => {}
        }
        self.execute(req).await
    }

    fn comment(&self, a: &Value) -> Result<Value> {
        let payload = json!({"target":"bug","bugId":a["bugId"],"comment":a["comment"],"enabled":self.config.allow_write_comment});
        if a["dryRun"] != false {
            return Ok(json!({"dryRun":true,"wouldWrite":payload}));
        }
        if !self.config.allow_write_comment {
            return Err(Error::new(
                "ZENTAO_WRITE_COMMENT_DISABLED",
                "Set ZENTAO_ALLOW_WRITE_COMMENT=true before writing comments",
            ));
        }
        Err(Error::new("ZENTAO_COMMENT_ENDPOINT_UNCONFIRMED","The current REST v1 catalog marks /comments as missing. Standalone comments stay dry-run and do not fall back to legacy endpoints.").detail(payload))
    }

    async fn get(&self, path: &str, query: &Value) -> Result<Value> {
        self.request(&json!({"method":"GET","path":format!("{API}{path}"),"query":query}))
            .await
    }

    async fn bugs(&self, a: &Value) -> Result<Value> {
        let scope = a["scope"].as_str().unwrap();
        let id = a["id"].as_u64().ok_or_else(|| Error::bad("Invalid id"))?;
        let allowed = match scope {
            "product" => &self.config.allowed_products,
            "project" => &self.config.allowed_projects,
            "execution" => &self.config.allowed_executions,
            _ => return Err(Error::bad("Invalid scope")),
        };
        if allowed.as_ref().is_some_and(|ids| !ids.contains(&id)) {
            return Err(Error::new(
                "ZENTAO_SCOPE_NOT_ALLOWED",
                format!("{scope} {id} is not in the configured allowlist"),
            ));
        }
        let query = fields(
            a,
            &[
                "status",
                "browseType",
                "assignedTo",
                "keyword",
                "page",
                "limit",
            ],
        );
        let raw = self.get(&format!("/{scope}s/{id}/bugs"), &query).await?;
        Ok(json!({"scope":scope,"id":id,"bugs":normalize::list(&raw),"raw":raw}))
    }

    async fn work(&self, a: &Value) -> Result<Value> {
        let mode = a["mode"].as_str().unwrap();
        let kind = a["type"].as_str().unwrap_or(match mode {
            "todo" => "before",
            "issue" => "createdBy",
            "meeting" => "futureMeeting",
            _ => "assignedTo",
        });
        let order = a["order"].as_str().unwrap_or(if mode == "todo" {
            "date_desc"
        } else {
            "id_desc"
        });
        let mut params =
            json!({"fields":mode,"type":kind,"order":order,"page":a["page"],"limit":a["limit"]});
        if !a["date"].is_null() {
            params["date"] = a["date"].clone();
        } else if mode == "todo" {
            params["date"] = json!(kind);
        }
        let raw = self.get("/user", &params).await?;
        Ok(normalize::work(params, raw))
    }

    // 所有参数先经过同一份工具 Schema 校验并填入声明的默认值。
    pub(crate) async fn invoke(&self, name: &str, a: &Value) -> Result<Value> {
        match name {
            "zentao_health_check" => Ok(self.health(a["forceTokenRefresh"] == true).await),
            "zentao_get_workflow_guide" => catalog::guide(a["topic"].as_str().unwrap()),
            "zentao_search_api" => Ok(catalog::search(a)),
            "zentao_call_api" => self.call_api(a).await,
            "zentao_list_bugs" => self.bugs(a).await,
            "zentao_get_bug" => Ok(normalize::detail(
                self.get(&format!("/bugs/{}", a["bugId"]), &Value::Null)
                    .await?,
            )),
            "zentao_list_my_work" => self.work(a).await,
            "zentao_download_file" => {
                self.download(
                    a["fileId"]
                        .as_u64()
                        .ok_or_else(|| Error::bad("Invalid fileId"))?,
                    a["fileName"].as_str(),
                )
                .await
            }
            "zentao_add_bug_comment" => self.comment(a),
            "zentao_confirm_bug" => self.action("confirm", a).await,
            "zentao_resolve_bug" => self.action("resolve", a).await,
            _ => Err(Error::bad("Unknown tool")),
        }
    }
}
