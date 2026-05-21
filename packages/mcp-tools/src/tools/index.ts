import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WORKFLOW_GUIDE_TOPIC_IDS, type ZentaoServiceApi } from '@zentao-bugfix/zentao-core'
import { fail, ok, toMcpContent } from '@zentao-bugfix/zentao-core'
import { z } from 'zod'

const HttpMethodSchema = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
const JsonObjectSchema = z.record(z.string(), z.unknown())
const WorkflowGuideTopicSchema = z.enum(WORKFLOW_GUIDE_TOPIC_IDS)
const MyWorkModeSchema = z.enum(['bug', 'task', 'story', 'todo', 'issue', 'risk', 'meeting'])
const BugResolutionSchema = z.enum(['fixed', 'duplicate', 'wontfix', 'postponed', 'external', 'bydesign', 'notrepro'])

export type ToolCallLogEvent = {
  toolName: string
  args: unknown
  ok: boolean
  durationMs: number
  errorCode?: string
}

export type ToolCallObserver = (event: ToolCallLogEvent) => void | Promise<void>

export type RegisterToolsOptions = {
  onToolCall?: ToolCallObserver
}

function registerSafeTool<T extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  config: {
    title: string
    description: string
    inputSchema: T
    source: 'zentao-rest-v1' | 'zentao-local-catalog'
  },
  handler: (args: z.infer<z.ZodObject<T>>) => Promise<unknown>,
  options: RegisterToolsOptions = {}
) {
  server.registerTool(
    name,
    {
      title: config.title,
      description: config.description,
      inputSchema: config.inputSchema
    } as any,
    async (args: any) => {
      const startedAt = Date.now()
      try {
        const result = await handler(args as z.infer<z.ZodObject<T>>)
        await options.onToolCall?.({
          toolName: name,
          args,
          ok: true,
          durationMs: Date.now() - startedAt
        })
        return toMcpContent(ok(result, config.source))
      } catch (error) {
        const errorCode = error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : undefined
        await options.onToolCall?.({
          toolName: name,
          args,
          ok: false,
          durationMs: Date.now() - startedAt,
          errorCode
        })
        return {
          ...toMcpContent(fail(error, config.source)),
          isError: true
        }
      }
    }
  )
}

export function registerTools(server: McpServer, service: ZentaoServiceApi, options: RegisterToolsOptions = {}) {
  registerSafeTool(
    server,
    'zentao_health_check',
    {
      title: 'ZenTao health check',
      description: '检查禅道 MCP 配置、catalog 状态、认证能力和写操作开关。',
      inputSchema: {
        forceTokenRefresh: z.boolean().optional().default(false)
      },
      source: 'zentao-rest-v1'
    },
    async ({ forceTokenRefresh }) => service.healthCheck({ forceTokenRefresh }),
    options
  )

  registerSafeTool(
    server,
    'zentao_get_workflow_guide',
    {
      title: 'Get ZenTao workflow guide',
      description: '读取内置的禅道 Bug 修复工作流指南模块。用于只安装 MCP、未单独配置 skill 的客户端按需载入 API catalog、Bug 修复、附件和写操作规则。',
      inputSchema: {
        topic: WorkflowGuideTopicSchema.optional().default('index')
      },
      source: 'zentao-local-catalog'
    },
    async (args) => service.getWorkflowGuide(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_search_api',
    {
      title: 'Search ZenTao API catalog',
      description: '查询本地禅道 REST v1 catalog，不访问禅道服务。',
      inputSchema: {
        query: z.string().optional().default(''),
        category: z.string().optional(),
        method: HttpMethodSchema.optional(),
        implementedOnly: z.boolean().optional().default(true),
        limit: z.number().int().min(1).max(200).optional().default(200)
      },
      source: 'zentao-local-catalog'
    },
    async (args) => service.searchApi(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_call_api',
    {
      title: 'Call cataloged ZenTao API',
      description: '调用本地 catalog 中已登记的 REST v1 API。支持全部已实现 route；非 GET 真实执行需要 ZENTAO_ALLOW_ALL_REST_WRITE=true。',
      inputSchema: {
        method: HttpMethodSchema.optional().default('GET'),
        path: z.string().min(1),
        pathParams: JsonObjectSchema.optional(),
        query: JsonObjectSchema.optional(),
        body: z.unknown().optional(),
        dryRun: z.boolean().optional().default(false)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.callApi(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_list_bugs',
    {
      title: 'List ZenTao bugs',
      description: '按产品、项目或执行维度读取 Bug 列表，并返回归一化摘要和原始响应。',
      inputSchema: {
        scope: z.enum(['product', 'project', 'execution']),
        id: z.number().int().positive(),
        status: z.string().optional(),
        browseType: z.string().optional(),
        assignedTo: z.string().optional(),
        keyword: z.string().optional(),
        page: z.number().int().positive().optional().default(1),
        limit: z.number().int().min(1).max(100).optional().default(20)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.listBugs(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_list_my_work',
    {
      title: 'List my ZenTao work',
      description: '读取当前登录用户的禅道“我的工作”列表。默认 mode=bug、type=assignedTo，不需要产品 ID。',
      inputSchema: {
        mode: MyWorkModeSchema.optional().default('bug'),
        type: z.string().min(1).optional(),
        date: z.string().min(1).optional(),
        order: z.string().min(1).optional(),
        page: z.number().int().positive().optional().default(1),
        limit: z.number().int().min(1).max(100).optional().default(20)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.listMyWork(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_get_bug',
    {
      title: 'Get ZenTao bug',
      description: '读取单个 Bug 详情，并附带归一化摘要和原始响应。',
      inputSchema: {
        bugId: z.number().int().positive()
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.getBug(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_download_file',
    {
      title: 'Download ZenTao file',
      description: '下载禅道附件到 ZENTAO_ATTACHMENT_DIR 指定目录。',
      inputSchema: {
        fileId: z.number().int().positive(),
        fileName: z.string().optional()
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.downloadFile(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_add_bug_comment',
    {
      title: 'Add ZenTao bug comment',
      description: '准备 Bug 评论 dry-run。当前源码 catalog 中 /comments 缺少 entry，不走 legacy 替代。',
      inputSchema: {
        bugId: z.number().int().positive(),
        comment: z.string().min(1),
        dryRun: z.boolean().optional().default(true)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.addBugComment(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_confirm_bug',
    {
      title: 'Confirm ZenTao bug',
      description: '确认 Bug。默认 dry-run；真实写入需要 ZENTAO_ALLOW_CONFIRM_BUG=true。',
      inputSchema: {
        bugId: z.number().int().positive(),
        assignedTo: z.string().min(1).optional(),
        mailto: z.union([z.string(), z.array(z.string())]).optional(),
        comment: z.string().optional(),
        pri: z.union([z.string(), z.number()]).optional(),
        type: z.string().min(1).optional(),
        status: z.string().min(1).optional(),
        deadline: z.string().min(1).optional(),
        dryRun: z.boolean().optional().default(true)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.confirmBug(args),
    options
  )

  registerSafeTool(
    server,
    'zentao_resolve_bug',
    {
      title: 'Resolve ZenTao bug',
      description: '解决 Bug。默认 dry-run；真实写入需要 ZENTAO_ALLOW_RESOLVE_BUG=true，并要求 comment 与 verificationResult。',
      inputSchema: {
        bugId: z.number().int().positive(),
        resolution: BugResolutionSchema,
        resolvedBuild: z.union([z.string(), z.number()]).optional(),
        resolvedDate: z.string().min(1).optional(),
        duplicateBug: z.number().int().positive().optional(),
        assignedTo: z.string().min(1).optional(),
        uid: z.string().min(1).optional(),
        comment: z.string().min(1),
        verificationResult: z.string().min(1),
        dryRun: z.boolean().optional().default(true)
      },
      source: 'zentao-rest-v1'
    },
    async (args) => service.resolveBug(args),
    options
  )
}
