import { loadConfig, type ZentaoConfig } from './config.js'
import { RuntimeConfigStore } from './config-store.js'
import type {
  AddBugCommentOptions,
  CallApiOptions,
  ConfirmBugOptions,
  DownloadFileOptions,
  GetBugOptions,
  GetWorkflowGuideOptions,
  HealthCheckOptions,
  ListBugsOptions,
  ListMyWorkOptions,
  ResolveBugOptions,
  SearchApiOptions,
  ZentaoServiceApi
} from './services/zentao-service.js'
import { ZentaoService } from './services/zentao-service.js'
import { ZentaoClient } from './zentao/client.js'

export type ZentaoRuntimeOptions = {
  configStore?: RuntimeConfigStore
}

export class ReloadableZentaoRuntime implements ZentaoServiceApi {
  private config: ZentaoConfig = loadConfig()
  private client = new ZentaoClient(this.config)
  private service = new ZentaoService(this.client, this.config)

  constructor(private readonly options: ZentaoRuntimeOptions = {}) {}

  async reload(): Promise<ZentaoConfig> {
    const runtimeConfig = this.options.configStore ? await this.options.configStore.read() : {}
    this.config = loadConfig(runtimeConfig)
    this.client = new ZentaoClient(this.config)
    this.service = new ZentaoService(this.client, this.config)
    return this.config
  }

  getConfig(): ZentaoConfig {
    return this.config
  }

  async healthCheck(options?: HealthCheckOptions) {
    return this.service.healthCheck(options)
  }

  async getWorkflowGuide(options?: GetWorkflowGuideOptions) {
    return this.service.getWorkflowGuide(options)
  }

  async searchApi(options?: SearchApiOptions) {
    return this.service.searchApi(options)
  }

  async callApi(options: CallApiOptions) {
    return this.service.callApi(options)
  }

  async listBugs(options: ListBugsOptions) {
    return this.service.listBugs(options)
  }

  async listMyWork(options?: ListMyWorkOptions) {
    return this.service.listMyWork(options)
  }

  async getBug(options: GetBugOptions) {
    return this.service.getBug(options)
  }

  async downloadFile(options: DownloadFileOptions) {
    return this.service.downloadFile(options)
  }

  async addBugComment(options: AddBugCommentOptions) {
    return this.service.addBugComment(options)
  }

  async confirmBug(options: ConfirmBugOptions) {
    return this.service.confirmBug(options)
  }

  async resolveBug(options: ResolveBugOptions) {
    return this.service.resolveBug(options)
  }
}

export async function createZentaoRuntime(options: ZentaoRuntimeOptions = {}): Promise<ReloadableZentaoRuntime> {
  const runtime = new ReloadableZentaoRuntime(options)
  await runtime.reload()
  return runtime
}
