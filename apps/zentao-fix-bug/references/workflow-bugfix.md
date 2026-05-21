# Bug Fix Workflow

## Entry Conditions

Use this flow when the user provides a ZenTao Bug ID, asks to fix a ZenTao defect, or asks to produce a fix report based on ZenTao data.

## Steps

1. Check `zentao_health_check` only when configuration, authentication, or write switches are unknown.
2. Read the Bug with `zentao_get_bug({ bugId })`.
3. Use the normalized `summary` for quick orientation, then inspect `raw` for steps, files, linked objects, actions, builds, product, project, execution, and assignee details.
4. If the user gave only a product, project, or execution scope, call `zentao_list_bugs` first and then pick one Bug.
5. If the user asks for current-user work, "assigned to me", or a Bug list without product/project/execution scope, call `zentao_list_my_work` first. With no arguments it returns assigned Bugs for the current token user.
6. Download only relevant attachments with `zentao_download_file`; inspect screenshots, logs, documents, and repro assets outside the code repository.
7. Locate and modify the target business repository. Do not modify the ZenTao source checkout unless the Bug is explicitly about this MCP project.
8. Run targeted tests or reproduction checks first. Run broader typecheck/build/test commands when the touched area is shared or user-facing.
9. Prepare a writeback report with Bug ID, repository path, branch, changes, verification, and risks.
10. Write to ZenTao only if the user asks and the relevant safety rules allow it. Prefer `zentao_resolve_bug` for resolving after verification and `zentao_confirm_bug` for explicit confirmation.

## Listing Bugs Without a Product Scope

ZenTao REST v1 does not provide a true global Bug list through `GET /bugs`: the source entry requires a product ID and returns `Need product id.` when neither route productID nor query `product` is provided. For the current user's work queue, use `zentao_list_my_work`; it wraps `GET /user?fields=bug&type=assignedTo`.

Use this sequence:

1. For "my", "assigned to me", or unspecified current-user lists, call `zentao_list_my_work({ mode: "bug" })` or simply `zentao_list_my_work({})`.
2. If the user explicitly needs product/project/execution scope, call `zentao_list_bugs({ scope, id, limit, page })`.
3. If a scoped ID is missing, discover the parent resource with `zentao_call_api`, then call `zentao_list_bugs`.
4. Use generic `GET /bugs` only when you already have `query.product`.

## Branch Naming

When creating a branch and the target repository has no stronger convention, use:

```text
bugfix/zentao-{bugId}-{short-slug}
```

Use a concise slug from the Bug title. Do not create or switch branches unless the user asked for branch work or the repository workflow requires it.

## Final Report Shape

Report these fields to the user and reuse them for ZenTao writeback:

```text
Bug ID:
Repository:
Branch:
Change summary:
Verification:
Risks or unfinished work:
```
