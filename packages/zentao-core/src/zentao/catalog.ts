import catalogData from '../../data/zentao-api-v1-catalog.json'
import type { ApiCatalog, ApiCatalogRoute, HttpMethod, JsonObject } from '../types.js'
import { ToolError } from '../utils/result.js'

const catalog = catalogData as ApiCatalog

function normalizePath(path: string): string {
  const withoutBase = path.replace(/^\/?api\.php\/v1/, '')
  const withSlash = withoutBase.startsWith('/') ? withoutBase : `/${withoutBase}`
  return withSlash.replace(/\/+$/, '') || '/'
}

function routeSearchText(route: ApiCatalogRoute): string {
  const fields = route.methods.flatMap((method) => [
    ...method.bodyFields,
    ...method.requiredFields,
    ...method.queryParams,
    ...method.requestFields,
    ...method.setPostFields
  ])

  return [
    route.path,
    route.entry,
    route.category,
    route.entryFile,
    route.entryClass,
    ...fields
  ].join(' ').toLowerCase()
}

export function getCatalog(): ApiCatalog {
  return catalog
}

export function searchCatalog(options: {
  query?: string
  category?: string
  method?: HttpMethod
  implementedOnly?: boolean
  limit?: number
}): ApiCatalogRoute[] {
  const query = options.query?.trim().toLowerCase()
  const limit = Math.min(Math.max(options.limit || catalog.stats.routes, 1), 200)

  return catalog.routes
    .filter((route) => !options.implementedOnly || route.implemented)
    .filter((route) => !options.category || route.category === options.category)
    .filter((route) => !options.method || route.methods.some((method) => method.httpMethod === options.method))
    .filter((route) => !query || routeSearchText(route).includes(query))
    .slice(0, limit)
}

export function findCatalogRoute(path: string, method: HttpMethod): ApiCatalogRoute {
  const normalized = normalizePath(path)
  const route = catalog.routes.find((item) => normalizePath(item.path) === normalized)

  if (!route) {
    throw new ToolError('API_ROUTE_NOT_FOUND', `API route not found in local catalog: ${path}`)
  }

  if (!route.implemented) {
    throw new ToolError('API_ROUTE_NOT_IMPLEMENTED', `API route is marked as missing entry: ${route.path}`, {
      entry: route.entry,
      entryFile: route.entryFile
    })
  }

  if (!route.methods.some((item) => item.httpMethod === method)) {
    throw new ToolError('API_METHOD_NOT_ALLOWED', `API method ${method} is not registered for ${route.path}`)
  }

  return route
}

export function interpolateRoutePath(route: ApiCatalogRoute, pathParams?: JsonObject): string {
  let output = route.path
  const params = pathParams || {}

  for (const paramName of route.methods[0]?.pathParams || []) {
    const value = params[paramName]
    if (value === undefined || value === null || value === '') {
      throw new ToolError('MISSING_PATH_PARAM', `Missing path param: ${paramName}`)
    }
    output = output.replace(`:${paramName}`, encodeURIComponent(String(value)))
  }

  return output
}

export function isTokenRoute(route: ApiCatalogRoute, method: HttpMethod): boolean {
  return method === 'POST' && normalizePath(route.path) === '/tokens'
}
