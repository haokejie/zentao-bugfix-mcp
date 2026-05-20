# Attachments

## When to Download

Download attachments when they are needed for reproduction, expected UI, logs, screenshots, input data, or acceptance evidence. Do not download every file by default.

## Tool Behavior

- stdio MCP: `zentao_download_file` writes into `ZENTAO_ATTACHMENT_DIR` and returns `localPath`.
- HTTP MCP: `zentao_download_file` returns a short-lived `downloadUrl`; the file is streamed by the HTTP server and not written to container local storage by default.

## Safety

- Do not save attachments in the target business repository.
- Do not commit downloaded attachments, screenshots with sensitive data, logs, tokens, cookies, or customer data.
- Use the optional `fileName` only as a sanitized display/output name; do not rely on it for path control.

## Analysis Pattern

1. Identify file IDs from Bug detail `raw` fields.
2. Download only relevant files.
3. Inspect local files with appropriate tooling.
4. Reference evidence in the final report without copying sensitive content.
