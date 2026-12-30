use super::scalar;
use serde_json::{Value, json};

fn text(v: &Value) -> Option<String> {
    if v.is_object() {
        return ["account", "realname", "name", "id"]
            .iter()
            .find_map(|k| text(&v[k]));
    }
    scalar(v).filter(|s| !s.is_empty())
}

fn number(v: &Value) -> Option<u64> {
    v.as_u64().or_else(|| v.as_str()?.parse().ok())
}

pub fn summary(v: &Value) -> Value {
    let mut out = json!({});
    for (key, src) in [
        ("id", "id"),
        ("priority", "pri"),
        ("severity", "severity"),
        ("productId", "product"),
        ("projectId", "project"),
        ("executionId", "execution"),
    ] {
        let value = if src != key && (v[src].is_null() || v[src] == "" || v[src] == 0) {
            &v[key]
        } else {
            &v[src]
        };
        if let Some(n) = number(value) {
            out[key] = json!(n);
        }
    }
    for k in [
        "title",
        "status",
        "assignedTo",
        "openedBy",
        "openedDate",
        "deadline",
        "lastEditedDate",
    ] {
        if let Some(s) = text(&v[k]) {
            out[k] = json!(s);
        }
    }
    out
}

pub fn detail(mut raw: Value) -> Value {
    for k in ["data", "bug"] {
        if raw[k].is_object() {
            raw = raw[k].take();
            break;
        }
    }
    if !raw.is_object() {
        raw = json!({});
    }
    raw["summary"] = summary(&raw);
    raw
}

pub fn list(raw: &Value) -> Value {
    raw.as_array()
        .or_else(|| {
            ["data", "bugs", "list", "items"]
                .iter()
                .find_map(|k| raw[k].as_array())
        })
        .into_iter()
        .flatten()
        .map(summary)
        .collect()
}

pub fn work(mut params: Value, raw: Value) -> Value {
    let mode = params["fields"].as_str().unwrap().to_owned();
    let key = match mode.as_str() {
        "story" => "stories".to_owned(),
        _ => format!("{mode}s"),
    };
    let root = raw.get("data").unwrap_or(&raw);
    let section = &root[&mode];
    let items = section
        .get(&key)
        .unwrap_or(&root[&key])
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_default();
    params.as_object_mut().unwrap().remove("fields");
    params["mode"] = json!(mode);
    params["items"] = if mode == "bug" {
        items.iter().map(summary).collect()
    } else {
        json!(items)
    };
    params["total"] = json!(number(&section["total"]).unwrap_or(items.len() as u64));
    params["raw"] = raw;
    params
}
