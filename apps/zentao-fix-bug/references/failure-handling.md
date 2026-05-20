# Failure Handling

## Known Missing REST v1 Routes

The current source-derived catalog marks these routes as missing entries:

```text
/comments
/tickets/:id/assign
/tickets/:id/close
/productlines
/productlines/:id
/executions/:id/members
/meetings/:id
```

If `zentao_call_api` returns `API_ROUTE_NOT_IMPLEMENTED`, explain that the route exists in `config/apiv1.php` but lacks the corresponding entry implementation. Do not call legacy endpoints or scrape pages as a fallback.

## Common Errors

- `ZENTAO_BASE_URL_MISSING`: ask for configuration or use only local catalog tools.
- `ZENTAO_CREDENTIALS_MISSING`: credentials or token are not configured.
- `ZENTAO_HTTP_ERROR`: inspect status and response detail; do not retry writes blindly.
- `ZENTAO_REST_WRITE_FORBIDDEN`: non-GET real execution is disabled; use `dryRun=true` or ask the user to enable the switch.
- `API_ROUTE_NOT_FOUND`: search the catalog again; the path may not be a REST v1 template.
- `API_METHOD_NOT_ALLOWED`: use a method listed in the route's `methods[]`.
- `MISSING_PATH_PARAM`: pass concrete IDs through `pathParams`.
- `Need product id.`: the route is implemented but missing product context. For current-user Bug queues, switch to `zentao_list_my_work({})`. For product-scoped lists, discover products with `GET /products`, then use `zentao_list_bugs({ scope: "product", id })` or provide `query.product`.

## Recovery Pattern

1. Preserve the tool error code and message.
2. Search the catalog with narrower `category`, `method`, or field queries.
3. If no implemented route exists, report the limitation and stop before any state-changing workaround.
4. If the failure was a write permission issue, provide the dry-run payload and required switch rather than retrying.
