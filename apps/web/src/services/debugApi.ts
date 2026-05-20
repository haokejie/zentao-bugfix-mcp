const API_BASE = '/api'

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

export type CatalogMethod = {
  httpMethod: HttpMethod
  summary?: string
  signature?: string
  bodyFields: string[]
  requiredFields: string[]
  queryParams: string[]
  requestFields: string[]
  setPostFields: string[]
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

export type CatalogRoute = {
  path: string
  entry: string
  category: string
  implemented: boolean
  entryFile: string
  methods: CatalogMethod[]
}

export type CatalogCategory = {
  routes: number
  implemented: number
  missing: number
  methods: Partial<Record<HttpMethod, number>>
}

export type CatalogSearchResult = {
  generatedAt: string
  apiBasePath: string
  stats: {
    routes: number
    implementedRoutes: number
    missingRoutes: number
    entries: number
    implementedEntries: number
  }
  categories: Record<string, CatalogCategory>
  routes: CatalogRoute[]
}

export type RestCallPayload = {
  method: HttpMethod
  path: string
  pathParams?: Record<string, unknown>
  query?: Record<string, unknown>
  body?: unknown
  dryRun?: boolean
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text()
  const payload = text ? JSON.parse(text) : null

  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || response.statusText
    throw new Error(`HTTP ${response.status}: ${message}`)
  }

  return payload as T
}

export async function getHealth() {
  const response = await fetch(`${API_BASE}/health`)
  return readJson<ToolEnvelope<unknown>>(response)
}

export async function searchCatalog(params: {
  query?: string
  category?: string
  method?: string
  implementedOnly?: boolean
  limit?: number
}) {
  const query = new URLSearchParams()
  if (params.query) query.set('query', params.query)
  if (params.category) query.set('category', params.category)
  if (params.method) query.set('method', params.method)
  if (params.implementedOnly !== undefined) query.set('implementedOnly', String(params.implementedOnly))
  if (params.limit) query.set('limit', String(params.limit))

  const response = await fetch(`${API_BASE}/catalog/search?${query.toString()}`)
  return readJson<ToolEnvelope<CatalogSearchResult>>(response)
}

export async function callRestApi(payload: RestCallPayload) {
  const response = await fetch(`${API_BASE}/rest/call`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  })
  return readJson<ToolEnvelope<unknown>>(response)
}

export async function listBugs(params: {
  scope: string
  id: number
  status?: string
  browseType?: string
  assignedTo?: string
  keyword?: string
  page?: number
  limit?: number
}) {
  const query = new URLSearchParams()
  query.set('scope', params.scope)
  query.set('id', String(params.id))
  if (params.status) query.set('status', params.status)
  if (params.browseType) query.set('browseType', params.browseType)
  if (params.assignedTo) query.set('assignedTo', params.assignedTo)
  if (params.keyword) query.set('keyword', params.keyword)
  if (params.page) query.set('page', String(params.page))
  if (params.limit) query.set('limit', String(params.limit))

  const response = await fetch(`${API_BASE}/bugs?${query.toString()}`)
  return readJson<ToolEnvelope<unknown>>(response)
}

export async function getBug(bugId: number) {
  const response = await fetch(`${API_BASE}/bugs/${bugId}`)
  return readJson<ToolEnvelope<unknown>>(response)
}

export async function downloadFile(fileId: number, fileName?: string) {
  const response = await fetch(`${API_BASE}/files/${fileId}/download`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fileName })
  })
  return readJson<ToolEnvelope<unknown>>(response)
}

export async function previewComment(bugId: number, comment: string) {
  const response = await fetch(`${API_BASE}/bugs/${bugId}/comment/dry-run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ comment })
  })
  return readJson<ToolEnvelope<unknown>>(response)
}
