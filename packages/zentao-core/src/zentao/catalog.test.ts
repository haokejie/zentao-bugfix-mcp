import { describe, expect, it } from 'vitest'
import { findCatalogRoute, getCatalog, interpolateRoutePath, searchCatalog } from './catalog.js'

describe('zentao api catalog', () => {
  it('matches the ZenTao REST v1 source snapshot', () => {
    const catalog = getCatalog()

    expect(catalog.stats.routes).toBe(142)
    expect(catalog.stats.implementedRoutes).toBe(135)
    expect(catalog.stats.missingRoutes).toBe(7)
    expect(catalog.missingRoutes).toHaveLength(7)
    expect(catalog.routes.filter((route) => route.implemented)).toHaveLength(135)
    expect(catalog.routes.filter((route) => !route.implemented)).toHaveLength(7)
  })

  it('rejects missing entries without fabricating an endpoint', () => {
    expect(() => findCatalogRoute('/comments', 'POST')).toThrow('missing entry')
  })

  it('can return the full REST v1 route catalog for explorer views', () => {
    expect(searchCatalog({ implementedOnly: false, limit: 200 })).toHaveLength(142)
    expect(searchCatalog({ implementedOnly: true, limit: 200 })).toHaveLength(135)
  })

  it('interpolates path params for implemented routes', () => {
    const route = findCatalogRoute('/bugs/:id', 'GET')

    expect(interpolateRoutePath(route, { id: 123 })).toBe('/bugs/123')
  })

  it('keeps method-level field metadata from entry source', () => {
    const route = findCatalogRoute('/bugs/:id', 'PUT')
    const put = route.methods.find((method) => method.httpMethod === 'PUT')

    expect(put?.path).toBe('/bugs/:id')
    expect(put?.pathParams).toContain('id')
    expect([
      ...put!.bodyFields,
      ...put!.requestFields,
      ...put!.setPostFields
    ].length).toBeGreaterThan(0)
  })
})
