use crate::core::{Error, Result, Service, envelope};
use rmcp::{
    ErrorData, RoleServer, ServerHandler,
    model::{
        CallToolRequestParams, CallToolResult, Content, JsonObject, ListToolsResult,
        PaginatedRequestParams, ServerCapabilities, ServerInfo, Tool,
    },
    service::RequestContext,
};
use serde_json::{Value, json};
use std::sync::{Arc, LazyLock, OnceLock};

struct Definition {
    tool: Tool,
    validator: OnceLock<jsonschema::Validator>,
}

static TOOLS: LazyLock<Vec<Definition>> = LazyLock::new(|| {
    let tools: Vec<Tool> = serde_json::from_str(include_str!("../../../data/tools.json"))
        .expect("invalid embedded tool definitions");
    tools
        .into_iter()
        .map(|tool| Definition {
            tool,
            validator: OnceLock::new(),
        })
        .collect()
});

pub fn arguments(name: &str, mut args: JsonObject) -> Result<Value> {
    let def = TOOLS
        .iter()
        .find(|d| d.tool.name == name)
        .ok_or_else(|| Error::bad("Unknown tool"))?;
    let schema = &def.tool.input_schema;
    let properties = schema["properties"].as_object().unwrap();
    args.retain(|k, _| properties.contains_key(k));
    for (key, property) in properties {
        if let Some(default) = property.get("default") {
            args.entry(key).or_insert_with(|| default.clone());
        }
    }
    let value = Value::Object(args);
    let validator = def.validator.get_or_init(|| {
        jsonschema::validator_for(&json!(schema.as_ref())).expect("invalid tool schema")
    });
    if let Err(err) = validator.validate(&value) {
        return Err(Error::bad(format!(
            "Invalid arguments for {name} at {} ({})",
            err.instance_path, err.schema_path
        )));
    }
    Ok(value)
}

pub type IssueDownload = Arc<dyn Fn(u64, Option<String>) -> Result<Value> + Send + Sync>;

#[derive(Clone)]
pub struct RemoteCall {
    pub service: Arc<Service>,
    pub issue: IssueDownload,
    pub error: Arc<OnceLock<&'static str>>,
}

pub enum Mcp {
    Stdio(Arc<Service>),
    Http,
}

impl ServerHandler for Mcp {
    fn get_info(&self) -> ServerInfo {
        let mut caps = ServerCapabilities::builder().enable_tools().build();
        if let Some(t) = caps.tools.as_mut() {
            t.list_changed = Some(true);
        }
        ServerInfo::new(caps).with_server_info(rmcp::model::Implementation::new(
            env!("CARGO_PKG_NAME"),
            env!("CARGO_PKG_VERSION"),
        ))
    }
    async fn list_tools(
        &self,
        _: Option<PaginatedRequestParams>,
        _: RequestContext<RoleServer>,
    ) -> std::result::Result<ListToolsResult, ErrorData> {
        Ok(ListToolsResult::with_all_items(
            TOOLS.iter().map(|d| d.tool.clone()).collect(),
        ))
    }
    fn get_tool(&self, name: &str) -> Option<Tool> {
        TOOLS
            .iter()
            .find(|d| d.tool.name == name)
            .map(|d| d.tool.clone())
    }
    async fn call_tool(
        &self,
        req: CallToolRequestParams,
        ctx: RequestContext<RoleServer>,
    ) -> std::result::Result<CallToolResult, ErrorData> {
        let name = req.name.as_ref();
        let remote = match self {
            Mcp::Stdio(_) => None,
            Mcp::Http => Some(
                ctx.extensions
                    .get::<axum::http::request::Parts>()
                    .and_then(|p| p.extensions.get::<RemoteCall>())
                    .ok_or_else(|| {
                        ErrorData::internal_error("Missing HTTP request context", None)
                    })?,
            ),
        };
        let result = async {
            let args = arguments(name, req.arguments.unwrap_or_default())?;
            if let Some(r) = remote {
                if name == "zentao_download_file" {
                    let id = args["fileId"]
                        .as_u64()
                        .ok_or_else(|| Error::bad("Invalid fileId"))?;
                    return (r.issue)(id, args["fileName"].as_str().map(str::to_owned));
                }
                return r.service.invoke(name, &args).await;
            }
            let Mcp::Stdio(service) = self else {
                unreachable!()
            };
            service.invoke(name, &args).await
        }
        .await;
        if let (Some(remote), Err(e)) = (remote, &result) {
            let _ = remote.error.set(e.code);
        }
        let failed = result.is_err();
        let content = vec![Content::text(envelope(name, result).to_string())];
        if failed {
            return Ok(CallToolResult::error(content));
        }
        let mut success = CallToolResult::success(content);
        success.is_error = None;
        Ok(success)
    }
}
