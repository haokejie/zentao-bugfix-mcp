import type { ZentaoConfig } from '../config.js'
import type { BugScope, HttpMethod, JsonObject, MyWorkMode } from '../types.js'
import { ToolError } from '../utils/result.js'
import { getWorkflowGuide, type GetWorkflowGuideOptions } from '../workflow-guides.js'
import { findCatalogRoute, getCatalog, interpolateRoutePath, isTokenRoute, searchCatalog } from '../zentao/catalog.js'
import { ZentaoClient } from '../zentao/client.js'
import { normalizeBugDetail, normalizeBugList, normalizeMyWorkList } from '../zentao/normalizers.js'

export type { GetWorkflowGuideOptions } from '../workflow-guides.js'

export type HealthCheckOptions = {
  forceTokenRefresh?: boolean
}

export type SearchApiOptions = {
  query?: string
  category?: string
  method?: HttpMethod
  implementedOnly?: boolean
  limit?: number
}

export type CallApiOptions = {
  method?: HttpMethod
  path: string
  pathParams?: JsonObject
  query?: JsonObject
  body?: unknown
  dryRun?: boolean
}

export type ListBugsOptions = {
  scope: BugScope
  id: number
  status?: string
  browseType?: string
  assignedTo?: string
  keyword?: string
  page?: number
  limit?: number
}

export type ListMyWorkOptions = {
  mode?: MyWorkMode
  type?: string
  date?: string
  order?: string
  page?: number
  limit?: number
}

export type GetBugOptions = {
  bugId: number
}

export type DownloadFileOptions = {
  fileId: number
  fileName?: string
}

export type AddBugCommentOptions = {
  bugId: number
  comment: string
  dryRun?: boolean
}

export type ZentaoServiceApi = {
  healthCheck(options?: HealthCheckOptions): Promise<unknown>
  getWorkflowGuide(options?: GetWorkflowGuideOptions): Promise<unknown>
  searchApi(options?: SearchApiOptions): Promise<unknown>
  callApi(options: CallApiOptions): Promise<unknown>
  listBugs(options: ListBugsOptions): Promise<unknown>
  listMyWork(options?: ListMyWorkOptions): Promise<unknown>
  getBug(options: GetBugOptions): Promise<unknown>
  downloadFile(options: DownloadFileOptions): Promise<unknown>
  addBugComment(options: AddBugCommentOptions): Promise<unknown>
}

function assertAllowedId(scope: BugScope, id: number, config: ZentaoConfig) {
  const allowlist = scope === 'product'
    ? config.allowedProducts
    : scope === 'project'
      ? config.allowedProjects
      : config.allowedExecutions

  if (allowlist && !allowlist.has(id)) {
    throw new ToolError('ZENTAO_SCOPE_NOT_ALLOWED', `${scope} ${id} is not in the configured allowlist`)
  }
}

function assertCallApiAllowed(method: HttpMethod, routePath: string, tokenRoute: boolean, config: ZentaoConfig) {
  if (tokenRoute) return
  if (method === 'GET') return
  if (config.allowAllRestWrite) return

  throw new ToolError(
    'ZENTAO_REST_WRITE_FORBIDDEN',
    `Set ZENTAO_ALLOW_ALL_REST_WRITE=true before executing non-GET REST v1 calls: ${method} ${routePath}`
  )
}

function routeForBugScope(scope: BugScope, id: number): string {
  const prefix = scope === 'product' ? 'products' : scope === 'project' ? 'projects' : 'executions'
  return `/${prefix}/${id}/bugs`
}

const myWorkDefaultTypes: Record<MyWorkMode, string> = {
  bug: 'assignedTo',
  task: 'assignedTo',
  story: 'assignedTo',
  todo: 'before',
  issue: 'createdBy',
  risk: 'assignedTo',
  meeting: 'futureMeeting'
}

const myWorkDefaultOrders: Record<MyWorkMode, string> = {
  bug: 'id_desc',
  task: 'id_desc',
  story: 'id_desc',
  todo: 'date_desc',
  issue: 'id_desc',
  risk: 'id_desc',
  meeting: 'id_desc'
}

export class ZentaoService {
  constructor(
    private readonly client: ZentaoClient,
    private readonly config: ZentaoConfig
  ) {}

  async healthCheck({ forceTokenRefresh = false }: HealthCheckOptions = {}) {
    if (forceTokenRefresh) this.client.clearToken()

    let authenticated = false
    let authError: unknown

    if (this.config.baseUrl && this.client.hasCredentials()) {
      try {
        await this.client.getToken(forceTokenRefresh)
        authenticated = true
      } catch (error) {
        authError = error instanceof Error ? error.message : String(error)
      }
    }

    return {
      configured: Boolean(this.config.baseUrl),
      baseUrl: this.config.baseUrl,
      apiBasePath: this.config.apiBasePath,
      authenticated,
      authError,
      credentials: {
        tokenConfigured: Boolean(this.config.token),
        accountConfigured: Boolean(this.config.account),
        passwordConfigured: Boolean(this.config.password)
      },
      catalogStats: getCatalog().stats,
      writeCommentEnabled: this.config.allowWriteComment,
      assignBugEnabled: this.config.allowAssignBug,
      resolveBugEnabled: this.config.allowResolveBug,
      closeBugEnabled: this.config.allowCloseBug,
      allRestWriteEnabled: this.config.allowAllRestWrite,
      attachmentDir: this.config.attachmentDir
    }
  }

  async getWorkflowGuide(args: GetWorkflowGuideOptions = {}) {
    return getWorkflowGuide(args)
  }

  async searchApi(args: SearchApiOptions = {}) {
    return {
      generatedAt: getCatalog().generatedAt,
      apiBasePath: getCatalog().apiBasePath,
      stats: getCatalog().stats,
      categories: getCatalog().categories,
      routes: searchCatalog(args)
    }
  }

  async callApi({ method = 'GET', path, pathParams, query, body, dryRun = false }: CallApiOptions) {
    const route = findCatalogRoute(path, method)
    const interpolatedPath = interpolateRoutePath(route, pathParams)
    const tokenRoute = isTokenRoute(route, method)
    const request = {
      method,
      path: `${getCatalog().apiBasePath}${interpolatedPath}`,
      query,
      body,
      route: {
        path: route.path,
        entry: route.entry,
        entryFile: route.entryFile
      }
    }

    if (dryRun) return { dryRun: true, request }

    assertCallApiAllowed(method, route.path, tokenRoute, this.config)

    return {
      request,
      response: await this.client.request({
        method,
        path: interpolatedPath,
        query,
        body,
        auth: !tokenRoute
      })
    }
  }

  async listBugs({ scope, id, status, browseType, assignedTo, keyword, page = 1, limit = 20 }: ListBugsOptions) {
    assertAllowedId(scope, id, this.config)
    const response = await this.client.request({
      method: 'GET',
      path: routeForBugScope(scope, id),
      query: {
        status,
        browseType,
        assignedTo,
        keyword,
        page,
        limit
      }
    })

    return {
      scope,
      id,
      bugs: normalizeBugList(response),
      raw: response
    }
  }

  async listMyWork(options: ListMyWorkOptions = {}) {
    const mode = options.mode ?? 'bug'
    const type = options.type ?? myWorkDefaultTypes[mode]
    const order = options.order ?? myWorkDefaultOrders[mode]
    const page = options.page ?? 1
    const limit = options.limit ?? 20
    const date = options.date ?? (mode === 'todo' ? type : undefined)
    const query: JsonObject = {
      fields: mode,
      type,
      order,
      page,
      limit
    }

    if (date) query.date = date

    const response = await this.client.request({
      method: 'GET',
      path: '/user',
      query
    })
    const normalized = normalizeMyWorkList(response, mode)

    return {
      mode,
      type,
      date,
      order,
      page,
      limit,
      total: normalized.total,
      items: normalized.items,
      raw: response
    }
  }

  async getBug({ bugId }: GetBugOptions) {
    const response = await this.client.request({
      method: 'GET',
      path: `/bugs/${bugId}`
    })

    return normalizeBugDetail(response)
  }

  async downloadFile({ fileId, fileName }: DownloadFileOptions) {
    return this.client.downloadFile(fileId, fileName)
  }

  async addBugComment({ bugId, comment, dryRun = true }: AddBugCommentOptions) {
    const payload = {
      bugId,
      comment,
      target: 'bug',
      enabled: this.config.allowWriteComment
    }

    if (dryRun) {
      return {
        dryRun: true,
        wouldWrite: payload
      }
    }

    if (!this.config.allowWriteComment) {
      throw new ToolError('ZENTAO_WRITE_COMMENT_DISABLED', 'Set ZENTAO_ALLOW_WRITE_COMMENT=true before writing comments')
    }

    throw new ToolError(
      'ZENTAO_COMMENT_ENDPOINT_UNCONFIRMED',
      'The current REST v1 catalog marks /comments as missing. Standalone comments stay dry-run and do not fall back to legacy endpoints.',
      payload
    )
  }
}
