# Supporting Context APIs

Use this module when a Bug references related ZenTao objects or when route parameters must be discovered.

## Common Categories

- `products`: product list/detail and product-scoped plans, releases, stories, Bugs, projects, issues, testcases, and testsuites.
- `projects`: project list/detail and project-scoped releases, stories, Bugs, executions, issues, builds, testcases, testtasks, risks, and meetings.
- `executions`: execution list/detail and execution-scoped stories, Bugs, tasks, builds, and testcases.
- `stories`: story list/detail and actions such as change, close, activate, assign, estimate, review, and submit review.
- `tasks`: task list/detail and actions such as assign, start, pause, restart, finish, close, estimate, and activate.
- `builds`: build list/detail, often needed for Bug opened/resolved build fields.
- `testcases`: testcase list/detail and results.
- `testsuites` and `testtasks`: test suite/task context.
- `users`: account and display-name lookup for assignment fields.
- `modules`, `options`, and `requiredFields`: metadata needed for create/update forms.

## Discovery Pattern

Call `zentao_search_api` with a narrow category:

```json
{ "category": "projects", "method": "GET", "implementedOnly": true, "limit": 50 }
```

Then read `pathParamDetails` and `usageHints` to discover whether an ID comes from `/products`, `/projects`, `/executions`, or another parent list.

## Keep Context Small

- Fetch only related objects needed to understand or update the Bug.
- Prefer list filters and small limits.
- Preserve raw response details in your reasoning when normalized fields are insufficient.
