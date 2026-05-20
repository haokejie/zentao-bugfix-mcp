import {
  createZentaoRuntime,
  RequestLogStore,
  RuntimeConfigStore
} from '@zentao-bugfix/zentao-core'
import { loadMcpHttpRuntimeConfig } from './config/http-config.js'
import { assertStartupSafe, isLocalHost } from './config/startup-safety.js'
import { AdminAuth } from './http/auth.js'
import { resolveAdminWebDir } from './services/admin-web-resolver.js'
import { FileDownloadTicketStore } from './services/download-ticket-store.js'
import type { McpHttpContainer, McpHttpServerOptions } from './types.js'

export async function createContainer(options: McpHttpServerOptions = {}): Promise<McpHttpContainer> {
  const serverConfig = loadMcpHttpRuntimeConfig(options)
  assertStartupSafe(serverConfig)

  const configStore = options.configStore || new RuntimeConfigStore()
  const logStore = options.requestLogStore || new RequestLogStore()
  const adminAuth = new AdminAuth(
    serverConfig.adminPassword,
    serverConfig.adminToken,
    Boolean(serverConfig.adminPassword || serverConfig.adminToken || !isLocalHost(serverConfig.host))
  )
  const runtime = await createZentaoRuntime({ configStore })
  const adminWebDir = await resolveAdminWebDir(serverConfig.adminWebDir)
  const downloadTickets = new FileDownloadTicketStore(serverConfig.fileDownloadTokenTtlSeconds)
  await logStore.prune()

  return {
    serverConfig,
    configStore,
    logStore,
    adminAuth,
    runtime,
    adminWebDir,
    downloadTickets
  }
}
