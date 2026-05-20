<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  callRestApi,
  downloadFile,
  getBug,
  getHealth,
  listBugs,
  previewComment,
  searchCatalog,
  type CatalogSearchResult,
  type CatalogRoute,
  type HttpMethod
} from './services/debugApi'

type TabKey = 'health' | 'rest' | 'bug' | 'file' | 'comment'

const tabs: Array<{ key: TabKey, label: string }> = [
  { key: 'health', label: 'Health' },
  { key: 'rest', label: 'REST Explorer' },
  { key: 'bug', label: 'Bug' },
  { key: 'file', label: '附件' },
  { key: 'comment', label: '评论 Dry-run' }
]

const activeTab = ref<TabKey>('health')
const busy = ref('')
const errorText = ref('')
const resultText = ref('尚未请求')

const healthText = ref('尚未请求')
const catalogQuery = ref('')
const catalogCategory = ref('')
const catalogMethod = ref('')
const implementedOnly = ref(false)
const catalogLimit = ref(200)
const catalogRoutes = ref<CatalogRoute[]>([])
const catalogData = ref<CatalogSearchResult | null>(null)

const restMethod = ref<HttpMethod>('GET')
const restPath = ref('/bugs/:id')
const restPathParams = ref('{\n  "id": 1\n}')
const restQuery = ref('{}')
const restBody = ref('{}')
const restDryRun = ref(true)

const bugScope = ref('product')
const bugScopeId = ref(1)
const bugStatus = ref('')
const bugKeyword = ref('')
const bugId = ref(1)

const fileId = ref(1)
const fileName = ref('')
const commentBugId = ref(1)
const commentText = ref('[MCP-E2E] REST v1 调试评论 dry-run')

const selectedRoute = computed(() => catalogRoutes.value.find((route) => route.path === restPath.value))
const selectedMethod = computed(() => selectedRoute.value?.methods.find((method) => method.httpMethod === restMethod.value))
const categoryOptions = computed(() => Object.keys(catalogData.value?.categories || {}).sort())
const catalogSummary = computed(() => {
  const stats = catalogData.value?.stats
  if (!stats) return '未加载 catalog'
  return `已加载 ${catalogRoutes.value.length} / 总 ${stats.routes}；可调用 ${stats.implementedRoutes}；缺 entry ${stats.missingRoutes}`
})
const pathParamRows = computed(() => Object.values(selectedMethod.value?.pathParamDetails || {}))
const queryParamRows = computed(() => selectedMethod.value?.queryParams.map((name) => ({
  name,
  defaultValue: selectedMethod.value?.queryParamDetails?.[name]?.defaultValue
})) || [])
const bodyFieldRows = computed(() => Object.values(selectedMethod.value?.bodyFieldDetails || {}))
const controllerText = computed(() => selectedMethod.value?.controllerCalls?.map((item) => `${item.module}.${item.method}:${item.line}`).join(' / ') || '-')

function format(value: unknown) {
  return JSON.stringify(value, null, 2)
}

function parseObjectJson(text: string, label: string): Record<string, unknown> | undefined {
  const trimmed = text.trim()
  if (!trimmed) return undefined

  const parsed = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} 必须是 JSON object`)
  }
  return parsed as Record<string, unknown>
}

function parseBodyJson(text: string): unknown {
  const trimmed = text.trim()
  return trimmed ? JSON.parse(trimmed) : undefined
}

async function runTask(label: string, task: () => Promise<unknown>, target: 'health' | 'result' = 'result') {
  busy.value = label
  errorText.value = ''
  try {
    const result = await task()
    if (target === 'health') healthText.value = format(result)
    else resultText.value = format(result)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    busy.value = ''
  }
}

function selectRoute(route: CatalogRoute, method?: HttpMethod) {
  const routeMethod = method || route.methods[0]?.httpMethod || 'GET'
  const methodMeta = route.methods.find((item) => item.httpMethod === routeMethod) || route.methods[0]
  restPath.value = route.path
  restMethod.value = routeMethod

  const pathParams = Object.fromEntries((methodMeta?.pathParams || []).map((key) => [key, '']))
  const queryParams = Object.fromEntries((methodMeta?.queryParams || []).map((key) => [key, '']))
  const bodyFields = [
    ...(methodMeta?.bodyFields || []),
    ...(methodMeta?.requestFields || []),
    ...(methodMeta?.setPostFields || [])
  ]
  const bodyParams = Object.fromEntries([...new Set(bodyFields)].map((key) => [key, '']))

  restPathParams.value = format(pathParams)
  restQuery.value = format(queryParams)
  restBody.value = routeMethod === 'GET' ? '{}' : format(bodyParams)
  activeTab.value = 'rest'
}

async function loadHealth() {
  await runTask('health', () => getHealth(), 'health')
}

async function loadCatalog() {
  await runTask('catalog', async () => {
    const result = await searchCatalog({
      query: catalogQuery.value,
      category: catalogCategory.value,
      method: catalogMethod.value,
      implementedOnly: implementedOnly.value,
      limit: catalogLimit.value
    })
    catalogData.value = result.data || null
    catalogRoutes.value = result.data?.routes || []
    return result
  })
}

async function executeRestCall() {
  await runTask('rest', () => callRestApi({
    method: restMethod.value,
    path: restPath.value,
    pathParams: parseObjectJson(restPathParams.value, 'pathParams'),
    query: parseObjectJson(restQuery.value, 'query'),
    body: restMethod.value === 'GET' ? undefined : parseBodyJson(restBody.value),
    dryRun: restDryRun.value
  }))
}

async function loadBugList() {
  await runTask('bugs', () => listBugs({
    scope: bugScope.value,
    id: bugScopeId.value,
    status: bugStatus.value,
    keyword: bugKeyword.value,
    page: 1,
    limit: 20
  }))
}

async function loadBugDetail() {
  await runTask('bug', () => getBug(bugId.value))
}

async function runDownloadFile() {
  await runTask('file', () => downloadFile(fileId.value, fileName.value || undefined))
}

async function runCommentDryRun() {
  await runTask('comment', () => previewComment(commentBugId.value, commentText.value))
}

onMounted(() => {
  void loadHealth()
  void loadCatalog()
})
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">ZenTao Bugfix MCP</p>
        <h1>本地调试控制台</h1>
      </div>
      <button class="primary-action" type="button" :disabled="Boolean(busy)" @click="loadHealth">
        {{ busy === 'health' ? '检查中' : '刷新 Health' }}
      </button>
    </header>

    <nav class="tabs" aria-label="debug sections">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        :class="{ active: activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </nav>

    <section v-if="errorText" class="error-band">
      {{ errorText }}
    </section>

    <section class="workspace">
      <article v-if="activeTab === 'health'" class="panel">
        <div class="panel-header">
          <h2>服务状态 <code>zentao_health_check</code></h2>
          <button type="button" :disabled="Boolean(busy)" @click="loadHealth">刷新</button>
        </div>
        <pre>{{ healthText }}</pre>
      </article>

      <article v-if="activeTab === 'rest'" class="panel rest-grid">
        <section class="tool-pane">
          <div class="panel-header">
            <h2>REST v1 Explorer <code>zentao_search_api</code></h2>
            <button type="button" :disabled="Boolean(busy)" @click="loadCatalog">搜索</button>
          </div>
          <div class="form-grid">
            <label>
              Query
              <input v-model="catalogQuery" type="search" placeholder="空值显示全部；可搜 bugs / products / title" @keyup.enter="loadCatalog">
            </label>
            <label>
              Category
              <select v-model="catalogCategory">
                <option value="">全部分类</option>
                <option v-for="category in categoryOptions" :key="category" :value="category">
                  {{ category }}
                </option>
              </select>
            </label>
            <label>
              Method
              <select v-model="catalogMethod">
                <option value="">全部</option>
                <option>GET</option>
                <option>POST</option>
                <option>PUT</option>
                <option>DELETE</option>
              </select>
            </label>
            <label>
              Limit
              <input v-model.number="catalogLimit" type="number" min="1" max="200">
            </label>
            <label class="check-row">
              <input v-model="implementedOnly" type="checkbox">
              只看可调用
            </label>
          </div>
          <div class="catalog-stats">
            <strong>{{ catalogSummary }}</strong>
            <span>{{ implementedOnly ? '当前隐藏缺 entry 路由' : '当前包含 MISSING 路由' }}</span>
          </div>

          <div class="route-list">
            <button
              v-for="route in catalogRoutes"
              :key="route.path"
              type="button"
              class="route-item"
              :class="{ selected: route.path === restPath }"
              @click="selectRoute(route)"
            >
              <span>{{ route.path }}</span>
              <small>
                {{ route.methods.map((method) => method.httpMethod).join(', ') || 'MISSING' }}
                · {{ route.category }} · {{ route.entry }}
              </small>
            </button>
          </div>
        </section>

        <section class="tool-pane">
          <div class="panel-header">
            <h2>调用参数 <code>zentao_call_api</code></h2>
            <button type="button" :disabled="Boolean(busy)" @click="executeRestCall">
              {{ busy === 'rest' ? '调用中' : restDryRun ? 'Dry-run' : '真实调用' }}
            </button>
          </div>
          <div class="form-grid">
            <label>
              Method
              <select v-model="restMethod">
                <option
                  v-for="method in selectedRoute?.methods.map((item) => item.httpMethod) || ['GET', 'POST', 'PUT', 'DELETE']"
                  :key="method"
                  :value="method"
                >
                  {{ method }}
                </option>
              </select>
            </label>
            <label>
              Path
              <input v-model="restPath" type="text">
            </label>
            <label class="check-row">
              <input v-model="restDryRun" type="checkbox">
              dry-run
            </label>
          </div>
          <p v-if="selectedMethod" class="method-hint">
            required: {{ selectedMethod.requiredFields.join(', ') || '-' }} · body:
            {{ [...new Set([...selectedMethod.bodyFields, ...selectedMethod.requestFields, ...selectedMethod.setPostFields])].join(', ') || '-' }}
          </p>
          <section v-if="selectedMethod" class="method-doc">
            <h3>接口注释</h3>
            <p>{{ selectedMethod.summary || '暂无自动说明' }}</p>
            <dl>
              <div>
                <dt>源码动作</dt>
                <dd>{{ controllerText }}</dd>
              </div>
              <div>
                <dt>写入影响</dt>
                <dd>{{ selectedMethod.writeEffect?.type || '-' }} · {{ selectedMethod.writeEffect?.target || '-' }}</dd>
              </div>
              <div>
                <dt>返回</dt>
                <dd>
                  {{ selectedMethod.responseShape?.shape || '-' }}
                  <span v-if="selectedMethod.responseShape?.topLevelFields?.length">
                    · {{ selectedMethod.responseShape.topLevelFields.join(', ') }}
                  </span>
                </dd>
              </div>
            </dl>
            <div v-if="pathParamRows.length" class="doc-list">
              <strong>Path 参数来源</strong>
              <span v-for="item in pathParamRows" :key="item.name">
                {{ item.name }} = {{ item.meaning }}；{{ item.source }}
              </span>
            </div>
            <div v-if="queryParamRows.length" class="doc-list">
              <strong>Query 参数</strong>
              <span v-for="item in queryParamRows" :key="item.name">
                {{ item.name }}<template v-if="item.defaultValue !== undefined"> 默认 {{ item.defaultValue }}</template>
              </span>
            </div>
            <div v-if="bodyFieldRows.length" class="doc-list">
              <strong>Body/Request 字段</strong>
              <span v-for="item in bodyFieldRows" :key="item.name">
                {{ item.name }}<template v-if="item.required"> 必填</template><template v-if="item.defaultValue !== undefined"> 默认 {{ item.defaultValue }}</template>
              </span>
            </div>
            <div v-if="selectedMethod.usageHints?.length" class="doc-list">
              <strong>使用提示</strong>
              <span v-for="hint in selectedMethod.usageHints" :key="hint">{{ hint }}</span>
            </div>
          </section>
          <label>
            pathParams
            <textarea v-model="restPathParams" rows="5" spellcheck="false" />
          </label>
          <label>
            query
            <textarea v-model="restQuery" rows="5" spellcheck="false" />
          </label>
          <label>
            body
            <textarea v-model="restBody" rows="8" spellcheck="false" />
          </label>
        </section>
      </article>

      <article v-if="activeTab === 'bug'" class="panel two-column">
        <section>
          <div class="panel-header">
            <h2>Bug 列表 <code>zentao_list_bugs</code></h2>
            <button type="button" :disabled="Boolean(busy)" @click="loadBugList">查询</button>
          </div>
          <div class="form-grid">
            <label>
              Scope
              <select v-model="bugScope">
                <option value="product">product</option>
                <option value="project">project</option>
                <option value="execution">execution</option>
              </select>
            </label>
            <label>
              ID
              <input v-model.number="bugScopeId" type="number" min="1">
            </label>
            <label>
              Status
              <input v-model="bugStatus" type="text" placeholder="active / resolved">
            </label>
            <label>
              Keyword
              <input v-model="bugKeyword" type="text">
            </label>
          </div>
        </section>
        <section>
          <div class="panel-header">
            <h2>Bug 详情 <code>zentao_get_bug</code></h2>
            <button type="button" :disabled="Boolean(busy)" @click="loadBugDetail">读取</button>
          </div>
          <label>
            Bug ID
            <input v-model.number="bugId" type="number" min="1">
          </label>
        </section>
      </article>

      <article v-if="activeTab === 'file'" class="panel compact-panel">
        <div class="panel-header">
          <h2>附件下载 <code>zentao_download_file</code></h2>
          <button type="button" :disabled="Boolean(busy)" @click="runDownloadFile">下载</button>
        </div>
        <div class="form-grid">
          <label>
            File ID
            <input v-model.number="fileId" type="number" min="1">
          </label>
          <label>
            保存文件名
            <input v-model="fileName" type="text" placeholder="可选">
          </label>
        </div>
      </article>

      <article v-if="activeTab === 'comment'" class="panel compact-panel">
        <div class="panel-header">
          <h2>评论 dry-run <code>zentao_add_bug_comment</code></h2>
          <button type="button" :disabled="Boolean(busy)" @click="runCommentDryRun">预览</button>
        </div>
        <label>
          Bug ID
          <input v-model.number="commentBugId" type="number" min="1">
        </label>
        <label>
          Comment
          <textarea v-model="commentText" rows="8" />
        </label>
      </article>

      <article class="panel result-panel">
        <h2>返回结果</h2>
        <pre>{{ resultText }}</pre>
      </article>
    </section>
  </main>
</template>
