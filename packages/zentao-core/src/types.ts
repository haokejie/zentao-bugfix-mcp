export type JsonObject = Record<string, unknown>

export type ToolEnvelope<T> = {
  ok: boolean
  data?: T
  error?: {
    code: string
    message: string
    detail?: unknown
  }
  meta: {
    source: 'zentao-rest-v1' | 'zentao-local-catalog'
    fetchedAt: string
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type ApiCatalogMethod = {
  httpMethod: HttpMethod
  line: number
  summary?: string
  signature: string
  routeArgs: string
  routeArgDetails?: Array<{
    name: string
    defaultValue?: string
  }>
  bodyFields: string[]
  requiredFields: string[]
  queryParams: string[]
  requestFields: string[]
  setPostFields: string[]
  path: string
  pathParams: string[]
  pathParamDetails?: Record<string, {
    name: string
    meaning: string
    defaultValue?: string
    source: string
  }>
  queryParamDetails?: Record<string, {
    name: string
    source: string
    defaultValue?: string
  }>
  requestParamDetails?: Record<string, {
    name: string
    source: string
    defaultValue?: string
  }>
  bodyFieldDetails?: Record<string, {
    name: string
    required: boolean
    sources: string[]
    defaultValue?: string
  }>
  controllerCalls?: Array<{
    module: string
    method: string
    line: number
  }>
  modelCalls?: Array<{
    module: string
    method: string
    line: number
  }>
  responseShape?: {
    statusCodes: number[]
    shape: string
    topLevelFields: string[]
    listFields: string[]
    sendTargets: string[]
  }
  writeEffect?: {
    type: string
    target: string
    action: string
  }
  usageHints?: string[]
}

export type ApiCatalogRoute = {
  path: string
  entry: string
  basePath: string
  category: string
  implemented: boolean
  entryFile: string
  entryClass: string
  entryExtends: string
  methods: ApiCatalogMethod[]
}

export type ApiCatalog = {
  generatedAt: string
  sourceRoot: string
  apiBasePath: string
  routeSource: string
  entrySource: string
  stats: {
    routes: number
    implementedRoutes: number
    missingRoutes: number
    entries: number
    implementedEntries: number
  }
  categories: Record<string, unknown>
  missingRoutes: unknown[]
  bugRoutes: ApiCatalogRoute[]
  routes: ApiCatalogRoute[]
}

export type BugScope = 'product' | 'project' | 'execution'

export type MyWorkMode = 'bug' | 'task' | 'story' | 'todo' | 'issue' | 'risk' | 'meeting'

export type BugSummary = {
  id?: number
  title?: string
  status?: string
  severity?: number
  priority?: number
  productId?: number
  projectId?: number
  executionId?: number
  assignedTo?: string
  openedBy?: string
  openedDate?: string
  deadline?: string
  lastEditedDate?: string
}
