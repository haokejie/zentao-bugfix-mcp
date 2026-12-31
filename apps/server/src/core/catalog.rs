use super::{API, Error, Result, scalar};
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use serde_json::{Value, json};
use std::sync::LazyLock;

pub static CATALOG: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../data/zentao-api-v1-catalog.json"))
        .expect("invalid embedded catalog")
});
static GUIDES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../data/workflow-guides.json"))
        .expect("invalid embedded guides")
});
const SEGMENT: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'!')
    .remove(b'~')
    .remove(b'*')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')');

pub fn guide(topic: &str) -> Result<Value> {
    let topics = GUIDES["topics"].as_array().unwrap();
    let item = topics
        .iter()
        .find(|t| t["id"] == topic)
        .ok_or_else(|| Error::new("WORKFLOW_GUIDE_TOPIC_NOT_FOUND", "Unknown guide topic"))?;
    let mut result = item.clone();
    result.as_object_mut().unwrap().remove("id");
    result["topic"] = json!(topic);
    for k in ["name", "version", "generatedFrom"] {
        result[k] = GUIDES[k].clone();
    }
    result["availableTopics"] = topics
        .iter()
        .map(|t| json!({"id":t["id"],"title":t["title"]}))
        .collect();
    Ok(result)
}

fn methods(route: &Value) -> &[Value] {
    route["methods"].as_array().unwrap()
}
fn matches_query(route: &Value, q: &str) -> bool {
    if q.is_empty() {
        return true;
    }
    let mut fields: Vec<_> = ["path", "entry", "category", "entryFile", "entryClass"]
        .iter()
        .filter_map(|k| route[k].as_str())
        .collect();
    for m in methods(route) {
        for k in [
            "bodyFields",
            "requiredFields",
            "queryParams",
            "requestFields",
            "setPostFields",
        ] {
            fields.extend(
                m[k].as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str),
            );
        }
    }
    fields.join(" ").to_lowercase().contains(q)
}

pub fn search(a: &Value) -> Value {
    let q = a["query"].as_str().unwrap_or("").trim().to_lowercase();
    let routes: Vec<_> = CATALOG["routes"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|r| a["implementedOnly"] != true || r["implemented"] == true)
        .filter(|r| {
            a["category"]
                .as_str()
                .is_none_or(|c| c.is_empty() || r["category"] == c)
        })
        .filter(|r| {
            a["method"].is_null() || methods(r).iter().any(|m| m["httpMethod"] == a["method"])
        })
        .filter(|r| matches_query(r, &q))
        .take(a["limit"].as_u64().unwrap_or(200) as usize)
        .collect();
    json!({"generatedAt":CATALOG["generatedAt"],"apiBasePath":API,"stats":CATALOG["stats"],"categories":CATALOG["categories"],"routes":routes})
}

pub fn request(method: &str, path: &str, params: &Value) -> Result<Value> {
    let normalized = path.trim_matches('/');
    let normalized = normalized.strip_prefix("api.php/v1/").unwrap_or(normalized);
    let route = CATALOG["routes"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["path"].as_str().unwrap().trim_matches('/') == normalized)
        .ok_or_else(|| {
            Error::new(
                "API_ROUTE_NOT_FOUND",
                format!("API route not found in local catalog: {path}"),
            )
        })?;
    if route["implemented"] != true {
        return Err(Error::new(
            "API_ROUTE_NOT_IMPLEMENTED",
            format!("API route is marked as missing entry: {path}"),
        )
        .detail(json!({"entry":route["entry"],"entryFile":route["entryFile"]})));
    }
    let op = methods(route)
        .iter()
        .find(|m| m["httpMethod"] == method)
        .ok_or_else(|| {
            Error::new(
                "API_METHOD_NOT_ALLOWED",
                format!("API method {method} is not registered for {path}"),
            )
        })?;
    let mut resolved = route["path"].as_str().unwrap().to_owned();
    for name in op["pathParams"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(Value::as_str)
    {
        let text = scalar(&params[name])
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                Error::new("MISSING_PATH_PARAM", format!("Missing path param: {name}"))
            })?;
        if matches!(text.as_str(), "." | "..") {
            return Err(Error::bad("Invalid path segment"));
        }
        resolved = resolved.replace(
            &format!(":{name}"),
            &utf8_percent_encode(&text, SEGMENT).to_string(),
        );
    }
    Ok(json!({
        "method": method, "path": format!("{API}{resolved}"),
        "route": {"path": route["path"], "entry": route["entry"], "entryFile": route["entryFile"]}
    }))
}
