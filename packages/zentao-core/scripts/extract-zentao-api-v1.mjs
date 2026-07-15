#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const packageRoot = path.resolve(new URL('..', import.meta.url).pathname);
const repoRoot = path.resolve(packageRoot, '../..');
const sourceRootInput = process.argv[2] || process.env.ZENTAO_SOURCE_ROOT;
if (!sourceRootInput) {
  throw new Error('ZenTao source root is required: pass <zentao-source-root> or set ZENTAO_SOURCE_ROOT');
}
const sourceRoot = path.resolve(sourceRootInput);
const publicSourceRoot = '<zentao-source-root>';
const routeFile = path.join(sourceRoot, 'config', 'apiv1.php');
const entriesDir = path.join(sourceRoot, 'api', 'v1', 'entries');
const outputDataFile = path.join(packageRoot, 'data', 'zentao-api-v1-catalog.json');
const outputDocFile = path.join(repoRoot, 'docs', 'ZENTAO_API_V1.md');

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function lineNumberAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function parseRoutes(text) {
  const routes = [];
  const routeRe = /\$routes\['([^']+)'\]\s*=\s*'([^']+)'/g;
  let match;
  while ((match = routeRe.exec(text))) {
    routes.push({
      path: match[1],
      entry: match[2],
      source: {
        file: 'config/apiv1.php',
        line: lineNumberAt(text, match.index)
      }
    });
  }
  return routes;
}

function splitCsvFields(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function cleanPhpExpression(value) {
  if (!value) return undefined;
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/,\s*$/, '');
}

function phpStringValue(value) {
  const match = cleanPhpExpression(value)?.match(/^['"]([^'"]*)['"]$/);
  return match ? match[1] : undefined;
}

function firstPhpArg(args) {
  const trimmed = args.trim();
  if (!trimmed) return '';
  const quote = trimmed[0];
  if (quote === "'" || quote === '"') {
    const end = trimmed.indexOf(quote, 1);
    if (end > 0) return trimmed.slice(0, end + 1);
  }
  return trimmed.split(',')[0]?.trim() || '';
}

function parseRouteArgs(params) {
  if (!params.trim()) return [];
  return params
    .split(',')
    .map((param) => {
      const match = param.trim().match(/\$([A-Za-z0-9_]+)(?:\s*=\s*(.+))?/);
      if (!match) return undefined;
      return {
        name: match[1],
        defaultValue: cleanPhpExpression(match[2])
      };
    })
    .filter(Boolean);
}

function fieldsFromVariable(block, variableName) {
  const fields = [];
  const assignmentRe = new RegExp(`\\$${variableName}\\s*=\\s*'([^']*)'`, 'g');
  const appendRe = new RegExp(`\\$${variableName}\\s*\\.=` + `\\s*'([^']*)'`, 'g');

  for (const match of block.body.matchAll(assignmentRe)) fields.push(...splitCsvFields(match[1]));
  for (const match of block.body.matchAll(appendRe)) fields.push(...splitCsvFields(match[1]));

  return unique(fields);
}

function parseBatchSetPostFields(block) {
  const fields = [];
  for (const match of block.body.matchAll(/batchSetPost\(([^)]*)\)/g)) {
    const firstArg = firstPhpArg(match[1]);
    const literal = phpStringValue(firstArg);
    if (literal !== undefined) fields.push(...splitCsvFields(literal));

    const variable = firstArg?.match(/^\$([A-Za-z0-9_]+)$/)?.[1];
    if (variable) fields.push(...fieldsFromVariable(block, variable));
  }
  return unique(fields);
}

function parseRequireFields(block) {
  const fields = [];
  for (const match of block.body.matchAll(/requireFields\(([^)]*)\)/g)) {
    const firstArg = firstPhpArg(match[1]);
    const literal = phpStringValue(firstArg);
    if (literal !== undefined) fields.push(...splitCsvFields(literal));

    const variable = firstArg?.match(/^\$([A-Za-z0-9_]+)$/)?.[1];
    if (variable) fields.push(...fieldsFromVariable(block, variable));
  }
  return unique(fields);
}

function parseNamedCallDetails(block, callName) {
  const details = {};
  const callRe = new RegExp(`->${callName}\\('([^']+)'(?:,\\s*([^)]+))?\\)`, 'g');
  for (const match of block.body.matchAll(callRe)) {
    details[match[1]] = {
      name: match[1],
      source: callName,
      defaultValue: cleanPhpExpression(match[2])
    };
  }
  return details;
}

function parseControllerCalls(block) {
  return [...block.body.matchAll(/loadController\('([^']+)'\s*,\s*'([^']+)'\)/g)].map((match) => ({
    module: match[1],
    method: match[2],
    line: block.line + lineNumberAt(block.body, match.index) - 1
  }));
}

function parseModelCalls(block) {
  return [...block.body.matchAll(/loadModel\('([^']+)'\)(?:->([A-Za-z0-9_]+))?/g)].map((match) => ({
    module: match[1],
    method: match[2] || '',
    line: block.line + lineNumberAt(block.body, match.index) - 1
  }));
}

function parseResponseShape(block) {
  const statusCodes = unique([
    ...[...block.body.matchAll(/->send(?:Success|Error)?\((\d+)/g)].map((match) => Number(match[1])),
    ...[...block.body.matchAll(/->send(400|401|403|404|500)\(/g)].map((match) => Number(match[1]))
  ]).filter((value) => Number.isFinite(value));

  const arrayKeys = unique([...block.body.matchAll(/['"]([A-Za-z0-9_]+)['"]\s*=>/g)].map((match) => match[1]));
  const sendTargets = unique([...block.body.matchAll(/->send\(\d+\s*,\s*([^)]+)\)/g)].map((match) => cleanPhpExpression(match[1])));
  const listFields = arrayKeys.filter((field) => /s$/.test(field) || ['list', 'items', 'data'].includes(field));

  let shape = 'unknown';
  if (block.httpMethod === 'DELETE' || block.body.includes('sendSuccess')) shape = 'success-message';
  else if (listFields.length) shape = 'object-with-list';
  else if (sendTargets.some((target) => target && target !== '$data')) shape = 'object';
  else if (arrayKeys.length) shape = 'object';

  return {
    statusCodes,
    shape,
    topLevelFields: arrayKeys,
    listFields,
    sendTargets
  };
}

function singularize(value) {
  if (value.endsWith('ies')) return `${value.slice(0, -3)}y`;
  if (value.endsWith('ses')) return value.slice(0, -2);
  if (value.endsWith('s') && value.length > 1) return value.slice(0, -1);
  return value;
}

const resourceSourceHints = {
  account: 'GET /users -> users[].account',
  bugID: 'GET /bugs or GET /products/:id/bugs -> bugs[].id',
  buildID: 'GET /builds -> builds[].id',
  caseID: 'GET /testcases -> testcases[].id',
  executionID: 'GET /executions -> executions[].id',
  fileID: 'Bug/Product/Story detail files[].id or GET /files',
  groupID: 'GET /groups -> groups[].id',
  id: 'Use the parent resource list response id field',
  moduleID: 'GET /products/:id/modules or module option menu -> modules[].id',
  planID: 'GET /productplans -> plans[].id',
  productID: 'GET /products -> products[].id',
  programID: 'GET /programs -> programs[].id',
  projectID: 'GET /projects -> projects[].id',
  releaseID: 'GET /releases -> releases[].id',
  storyID: 'GET /stories or product story list -> stories[].id',
  taskID: 'GET /tasks -> tasks[].id',
  userID: 'GET /users -> users[].id'
};

function inferPathParamDetails(routePath, routeArgs) {
  const params = routePathParams(routePath);
  const details = {};
  params.forEach((param, index) => {
    const routeArg = routeArgs[index];
    const meaning = routeArg?.name || (param === 'id' ? `${singularize(firstSegment(routePath))}ID` : param);
    details[param] = {
      name: param,
      meaning,
      defaultValue: routeArg?.defaultValue,
      source: resourceSourceHints[meaning] || resourceSourceHints[param] || 'Derived from a previous list/detail response id field'
    };
  });
  return details;
}

function inferWriteEffect(routePath, method, controllerCalls, entry = '') {
  const parts = routePath.split('/').filter(Boolean);
  const action = parts[parts.length - 1]?.startsWith(':') ? '' : parts[parts.length - 1];
  const baseResource = singularize(entry || parts.find((part) => !part.startsWith(':')) || 'resource');
  const controller = controllerCalls[0];

  const type = method === 'GET'
    ? 'read'
    : method === 'POST' && action && !['products', 'projects', 'executions', 'bugs'].includes(action)
      ? 'action'
      : method === 'POST'
        ? 'create'
        : method === 'PUT'
          ? 'update'
          : method === 'DELETE'
            ? 'delete'
            : 'action';

  return {
    type,
    target: baseResource,
    action: controller ? `${controller.module}.${controller.method}` : action || type
  };
}

function inferSummary(routePath, method, controllerCalls, entry = '') {
  const effect = inferWriteEffect(routePath, method, controllerCalls, entry);
  const controllerText = controllerCalls.length
    ? `，源码调用 ${controllerCalls.map((item) => `${item.module}.${item.method}`).join(' / ')}`
    : '';

  if (effect.type === 'read') {
    return routePath.includes('/:') ? `读取 ${effect.target} 详情或子资源${controllerText}` : `查询 ${effect.target} 列表或集合${controllerText}`;
  }
  if (effect.type === 'create') return `创建 ${effect.target}${controllerText}`;
  if (effect.type === 'update') return `更新 ${effect.target}${controllerText}`;
  if (effect.type === 'delete') return `删除 ${effect.target}${controllerText}`;
  return `执行 ${effect.target} 动作 ${effect.action}${controllerText}`;
}

function buildUsageHints(routePath, methodMeta) {
  const hints = [];
  const pathDetails = methodMeta.pathParamDetails || {};
  for (const detail of Object.values(pathDetails)) {
    hints.push(`Path 参数 ${detail.name} 表示 ${detail.meaning}；来源：${detail.source}`);
  }

  if (methodMeta.requiredFields?.length) {
    hints.push(`必填 body/request 字段：${methodMeta.requiredFields.join(', ')}`);
  }

  const listFields = methodMeta.responseShape?.listFields || [];
  if (methodMeta.httpMethod === 'GET' && listFields.length) {
    hints.push(`返回中可优先读取列表字段：${listFields.join(', ')}`);
  }

  if (methodMeta.httpMethod !== 'GET') {
    hints.push('真实写入前建议先使用 dryRun=true 确认请求摘要。');
  }

  if (routePath.includes('/files/:id')) {
    hints.push('file id 通常来自 Bug、产品、项目等详情响应的 files 字段。');
  }

  return unique(hints);
}

function buildFieldDetails(methodMeta) {
  const fields = unique([
    ...methodMeta.bodyFields,
    ...methodMeta.requestFields,
    ...methodMeta.setPostFields
  ]);
  const requestDetails = methodMeta.requestParamDetails || {};

  return Object.fromEntries(fields.map((field) => {
    const sources = [];
    if (methodMeta.bodyFields.includes(field)) sources.push('batchSetPost/$fields');
    if (methodMeta.requestFields.includes(field)) sources.push('request()');
    if (methodMeta.setPostFields.includes(field)) sources.push('setPost()');

    return [field, {
      name: field,
      required: methodMeta.requiredFields.includes(field),
      sources,
      defaultValue: requestDetails[field]?.defaultValue
    }];
  }));
}

function parseFunctionBlocks(text) {
  const matches = [...text.matchAll(/public\s+function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/g)];
  return matches.flatMap((match, index) => {
    const methodName = match[1].toLowerCase();
    if (!['get', 'post', 'put', 'delete', 'patch', 'options'].includes(methodName)) return [];

    const next = matches[index + 1];
    const body = text.slice(match.index, next ? next.index : text.length);
    return [{
      name: methodName,
      httpMethod: methodName.toUpperCase(),
      signature: match[0].replace(/\s+/g, ' '),
      line: lineNumberAt(text, match.index),
      index: match.index,
      params: match[2].trim(),
      body
    }];
  });
}

function parseMethodMetadata(block) {
  const fieldMatches = [...block.body.matchAll(/\$fields\s*(?:=|\.=)\s*'([^']*)'/g)];
  const paramMatches = [...block.body.matchAll(/->param\('([^']+)'(?:,\s*([^)]+))?\)/g)];
  const requestMatches = [...block.body.matchAll(/->request\('([^']+)'(?:,\s*([^)]+))?\)/g)];
  const setPostMatches = [...block.body.matchAll(/->setPost\('([^']+)'/g)];
  const routeArgs = parseRouteArgs(block.params);
  const controllerCalls = parseControllerCalls(block);
  const requestFields = unique(requestMatches.map((match) => match[1]));
  const setPostFields = unique(setPostMatches.map((match) => match[1]));
  const bodyFields = unique([
    ...fieldMatches.flatMap((match) => splitCsvFields(match[1])),
    ...parseBatchSetPostFields(block)
  ]);
  const queryParamDetails = parseNamedCallDetails(block, 'param');
  const requestParamDetails = parseNamedCallDetails(block, 'request');
  const methodMeta = {
    httpMethod: block.httpMethod,
    line: block.line,
    signature: block.signature,
    routeArgs: block.params,
    routeArgDetails: routeArgs,
    bodyFields,
    requiredFields: parseRequireFields(block),
    queryParams: unique(paramMatches.map((match) => match[1])),
    requestFields,
    setPostFields,
    queryParamDetails,
    requestParamDetails,
    controllerCalls,
    modelCalls: parseModelCalls(block),
    responseShape: parseResponseShape(block)
  };

  return {
    ...methodMeta,
    bodyFieldDetails: buildFieldDetails(methodMeta)
  };
}

function parseEntry(entry) {
  const fileName = `${entry.toLowerCase()}.php`;
  const filePath = path.join(entriesDir, fileName);
  if (!fs.existsSync(filePath)) {
    return {
      implemented: false,
      file: `api/v1/entries/${fileName}`,
      methods: []
    };
  }

  const text = readText(filePath);
  const classMatch = text.match(/class\s+([A-Za-z0-9_]+)\s+extends\s+([A-Za-z0-9_]+)/);
  return {
    implemented: true,
    file: `api/v1/entries/${fileName}`,
    className: classMatch?.[1] || '',
    extends: classMatch?.[2] || '',
    methods: parseFunctionBlocks(text).map(parseMethodMetadata)
  };
}

function firstSegment(routePath) {
  const parts = routePath.split('/').filter(Boolean);
  return parts[0] || '/';
}

function routePathParams(routePath) {
  return [...routePath.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => match[1]);
}

function buildCatalog() {
  if (!fs.existsSync(routeFile)) throw new Error(`Route file not found: ${routeFile}`);
  if (!fs.existsSync(entriesDir)) throw new Error(`Entries dir not found: ${entriesDir}`);

  const routeText = readText(routeFile);
  const routeRows = parseRoutes(routeText);
  const entryCache = new Map();

  const routes = routeRows.map((route) => {
    if (!entryCache.has(route.entry)) entryCache.set(route.entry, parseEntry(route.entry));
    const entry = entryCache.get(route.entry);
    const methods = entry.methods.map((method) => {
      const pathParamDetails = inferPathParamDetails(route.path, method.routeArgDetails || []);
      const writeEffect = inferWriteEffect(route.path, method.httpMethod, method.controllerCalls || [], route.entry);
      const nextMethod = {
        ...method,
        path: route.path,
        pathParams: routePathParams(route.path),
        pathParamDetails,
        writeEffect,
        summary: inferSummary(route.path, method.httpMethod, method.controllerCalls || [], route.entry)
      };

      return {
        ...nextMethod,
        usageHints: buildUsageHints(route.path, nextMethod)
      };
    });

    return {
      ...route,
      basePath: '/api.php/v1',
      category: firstSegment(route.path),
      implemented: entry.implemented,
      entryFile: entry.file,
      entryClass: entry.className || '',
      entryExtends: entry.extends || '',
      methods
    };
  });

  const missingRoutes = routes.filter((route) => !route.implemented);
  const implementedRoutes = routes.filter((route) => route.implemented);
  const categories = {};
  for (const route of routes) {
    const item = categories[route.category] || { routes: 0, implemented: 0, missing: 0, methods: {} };
    item.routes += 1;
    if (route.implemented) item.implemented += 1;
    else item.missing += 1;
    for (const method of route.methods) item.methods[method.httpMethod] = (item.methods[method.httpMethod] || 0) + 1;
    categories[route.category] = item;
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceRoot: publicSourceRoot,
    apiBasePath: '/api.php/v1',
    routeSource: 'config/apiv1.php',
    entrySource: 'api/v1/entries/*.php',
    stats: {
      routes: routes.length,
      implementedRoutes: implementedRoutes.length,
      missingRoutes: missingRoutes.length,
      entries: entryCache.size,
      implementedEntries: [...entryCache.values()].filter((entry) => entry.implemented).length
    },
    categories,
    missingRoutes: missingRoutes.map(({ path, entry, source, entryFile }) => ({ path, entry, source, entryFile })),
    bugRoutes: routes.filter((route) => route.category === 'bugs' || route.path.includes('/bugs')),
    routes
  };
}

function methodsLabel(route) {
  if (!route.implemented) return 'MISSING';
  return route.methods.map((method) => method.httpMethod).join(', ');
}

function methodFieldsLabel(route) {
  const fields = unique(route.methods.flatMap((method) => [
    ...method.bodyFields,
    ...method.requestFields,
    ...method.setPostFields
  ]));
  return fields.length ? fields.slice(0, 18).join(', ') + (fields.length > 18 ? ', ...' : '') : '-';
}

function methodFields(method) {
  const fields = unique([
    ...method.bodyFields,
    ...method.requestFields,
    ...method.setPostFields
  ]);
  return fields.length ? fields.join(', ') : '-';
}

function methodRequiredFields(method) {
  return method.requiredFields.length ? method.requiredFields.join(', ') : '-';
}

function methodPathParams(method) {
  return method.pathParams.length ? method.pathParams.join(', ') : '-';
}

function methodSummary(method) {
  return method.summary || '-';
}

function methodQueryParams(method) {
  return method.queryParams.length ? method.queryParams.join(', ') : '-';
}

function methodResponse(method) {
  const shape = method.responseShape?.shape || 'unknown';
  const fields = method.responseShape?.topLevelFields?.length ? `; ${method.responseShape.topLevelFields.slice(0, 8).join(', ')}` : '';
  return `${shape}${fields}`;
}

function renderMarkdown(catalog) {
  const categoryRows = Object.entries(catalog.categories)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, item]) => {
      const methods = Object.entries(item.methods).map(([method, count]) => `${method}:${count}`).join(', ') || '-';
      return `| ${category} | ${item.routes} | ${item.implemented} | ${item.missing} | ${methods} |`;
    })
    .join('\n');

  const missingRows = catalog.missingRoutes.length
    ? catalog.missingRoutes.map((route) => `| ${route.path} | ${route.entry} | ${route.entryFile} |`).join('\n')
    : '| - | - | - |';

  const bugRows = catalog.bugRoutes
    .map((route) => `| ${methodsLabel(route)} | ${route.path} | ${route.entry} | ${route.entryFile} | ${methodFieldsLabel(route)} |`)
    .join('\n');

  const routeRows = catalog.routes
    .flatMap((route) => {
      if (!route.implemented) return [`| ${route.category} | MISSING | ${route.path} | ${route.entry} | ${route.entryFile} | 缺少 entry 文件 | - | - | - | - | - |`];
      return route.methods.map((method) => `| ${route.category} | ${method.httpMethod} | ${route.path} | ${route.entry} | ${route.entryFile} | ${methodSummary(method)} | ${methodPathParams(method)} | ${methodQueryParams(method)} | ${methodFields(method)} | ${methodRequiredFields(method)} | ${methodResponse(method)} |`);
    })
    .join('\n');

  return `# 禅道 REST API v1 源码整理

> 本文档由 \`packages/zentao-core/scripts/extract-zentao-api-v1.mjs\` 自动生成，请勿手工修改。需要补充接口说明时，请修改生成脚本或新增可合并的 annotation 数据层，然后重新生成本文档和 \`packages/zentao-core/data/zentao-api-v1-catalog.json\`。

生成时间：${catalog.generatedAt}

源码目录：

\`\`\`text
${catalog.sourceRoot}
\`\`\`

基路径：

\`\`\`text
${catalog.apiBasePath}
\`\`\`

准入规则：

- 路由定义来自 \`${catalog.routeSource}\`。
- 实现来自 \`${catalog.entrySource}\`。
- 有 route 但缺少 entry 文件的接口标记为 \`MISSING\`，MCP 默认不调用。
- 本文档以 \`api.php/v1\` 真实路由为准，不以 \`dev/api\` 页面演示数据为准。
- 正式 MCP 调用走 \`stdio\`；Debug HTTP 和 Vue REST Explorer 只用于本地调试。

## 生成字段说明

完整机器可读数据位于 \`packages/zentao-core/data/zentao-api-v1-catalog.json\`。下表仅展示压缩后的主要字段；更完整的接口用途、参数来源和源码追溯信息以 JSON catalog 为准。

| 字段 | 说明 |
| --- | --- |
| \`summary\` | 根据 HTTP method、route 和源码调用推断的接口用途 |
| \`pathParamDetails\` | URL path 参数含义、默认值和来源提示，例如 \`:id\` 应从哪个列表接口获得 |
| \`queryParamDetails\` | \`param()\` 读取的 query/filter 参数和默认值 |
| \`bodyFieldDetails\` | \`batchSetPost\`、\`request()\`、\`setPost()\` 相关 body/request 字段 |
| \`requiredFields\` | entry 中 \`requireFields()\` 声明的必填字段 |
| \`controllerCalls\` / \`modelCalls\` | entry 内部调用的禅道 controller/model，便于结合源码确认行为 |
| \`responseShape\` | 返回结构摘要，包括状态码、顶层字段和列表字段 |
| \`writeEffect\` | 写接口的效果类型、目标资源和动作 |
| \`usageHints\` | 面向 AI 和调试台的调用提示，包括 ID 来源和 dry-run 建议 |

## 汇总

| 指标 | 数量 |
| --- | ---: |
| REST route | ${catalog.stats.routes} |
| 已实现 route | ${catalog.stats.implementedRoutes} |
| 缺少 entry 的 route | ${catalog.stats.missingRoutes} |
| route 使用的 entry | ${catalog.stats.entries} |
| 已实现 entry | ${catalog.stats.implementedEntries} |

## 模块统计

| 模块 | Route | 已实现 | 缺失 | HTTP 方法 |
| --- | ---: | ---: | ---: | --- |
${categoryRows}

## 缺少 Entry 的 Route

| Path | Entry | Expected File |
| --- | --- | --- |
${missingRows}

## Bug 相关接口

| Methods | Path | Entry | Entry File | 主要字段 |
| --- | --- | --- | --- | --- |
${bugRows}

## 全量 Route

| 模块 | Method | Path | Entry | Entry File | 用途 | Path Params | Query Params | Body/Request 字段 | 必填字段 | 返回摘要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${routeRows}
`;
}

const catalog = buildCatalog();
fs.mkdirSync(path.dirname(outputDataFile), { recursive: true });
fs.mkdirSync(path.dirname(outputDocFile), { recursive: true });
fs.writeFileSync(outputDataFile, `${JSON.stringify(catalog, null, 2)}\n`);
fs.writeFileSync(outputDocFile, renderMarkdown(catalog));

console.log(`Generated ${outputDataFile}`);
console.log(`Generated ${outputDocFile}`);
console.log(JSON.stringify(catalog.stats, null, 2));
