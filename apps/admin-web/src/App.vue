<script setup lang="ts">
import dayjs from 'dayjs'
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NConfigProvider,
  NDataTable,
  NDescriptions,
  NDescriptionsItem,
  NDivider,
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NLayout,
  NLayoutContent,
  NLayoutSider,
  NMenu,
  NSpace,
  NSpin,
  NSwitch,
  NTag,
  NText,
  NThing,
  createDiscreteApi,
  type DataTableColumns,
  type MenuOption
} from 'naive-ui'
import {
  clearAdminToken,
  getConfig,
  getRequestLogs,
  getSession,
  login,
  reloadConfig,
  saveConfig,
  testConfig,
  type RequestLogEntry,
  type StoredConfig
} from './services/adminApi'

type ViewKey = 'overview' | 'config' | 'logs'

const { message } = createDiscreteApi(['message'])
const loading = ref(false)
const authenticating = ref(true)
const authenticated = ref(false)
const currentView = ref<ViewKey>('overview')
const loginSecret = ref('')
const configLoaded = ref(false)
const testResult = ref<unknown>()
const logs = ref<RequestLogEntry[]>([])
const logTotal = ref(0)
const selectedLog = ref<RequestLogEntry>()
const logFilter = reactive({
  status: '',
  toolName: '',
  limit: 100
})
const configForm = reactive({
  baseUrl: '',
  account: '',
  password: '',
  token: '',
  allowAllRestWrite: false,
  allowedProducts: '',
  allowedProjects: '',
  allowedExecutions: '',
  attachmentDir: '',
  requestTimeoutMs: 30000
})
const effectiveConfig = ref<StoredConfig>({})

const menuOptions: MenuOption[] = [
  { label: '概览', key: 'overview' },
  { label: '禅道配置', key: 'config' },
  { label: '请求日志', key: 'logs' }
]

const pageTitle = computed(() => {
  if (currentView.value === 'config') return '禅道配置'
  if (currentView.value === 'logs') return '请求日志'
  return '概览'
})
const logDrawerVisible = computed({
  get: () => Boolean(selectedLog.value),
  set: (value: boolean) => {
    if (!value) selectedLog.value = undefined
  }
})
const selectedLogDisplay = computed(() => {
  if (!selectedLog.value) return undefined
  return {
    ...selectedLog.value,
    timestamp: formatLogTimestamp(selectedLog.value.timestamp)
  }
})

const hasCredentials = computed(() => {
  return Boolean(effectiveConfig.value.tokenConfigured || (effectiveConfig.value.account && effectiveConfig.value.passwordConfigured))
})

const statusRows = computed(() => [
  { label: '禅道地址', value: effectiveConfig.value.baseUrl || '-' },
  { label: '账号', value: effectiveConfig.value.account || '-' },
  { label: '密码', value: effectiveConfig.value.passwordConfigured ? '已配置' : '未配置' },
  { label: 'Token', value: effectiveConfig.value.tokenConfigured ? '已配置' : '未配置' },
  { label: '写操作', value: effectiveConfig.value.allowAllRestWrite ? '允许真实写入' : '默认只读' },
  { label: '附件目录', value: effectiveConfig.value.attachmentDir || '-' }
])

const logColumns: DataTableColumns<RequestLogEntry> = [
  {
    title: '时间',
    key: 'timestamp',
    width: 180,
    render(row) {
      return formatLogTimestamp(row.timestamp)
    }
  },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render(row) {
      return h(NTag, { type: row.status === 'ok' ? 'success' : 'error', size: 'small' }, () => row.status)
    }
  },
  {
    title: '来源',
    key: 'source',
    width: 110
  },
  {
    title: 'Tool',
    key: 'toolName',
    width: 190,
    render(row) {
      return row.toolName || row.mcpMethod || '-'
    }
  },
  {
    title: 'REST Route',
    key: 'restRoute',
    ellipsis: {
      tooltip: true
    },
    render(row) {
      return row.restRoute || row.path || '-'
    }
  },
  {
    title: '耗时',
    key: 'durationMs',
    width: 90,
    render(row) {
      return row.durationMs === undefined ? '-' : `${row.durationMs}ms`
    }
  },
  {
    title: '操作',
    key: 'actions',
    width: 90,
    render(row) {
      return h(NButton, { size: 'small', quaternary: true, onClick: () => { selectedLog.value = row } }, () => '详情')
    }
  }
]

function formatLogTimestamp(timestamp?: string): string {
  if (!timestamp) return '-'
  const parsed = dayjs(timestamp)
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : timestamp
}

function applyConfig(config: StoredConfig) {
  configForm.baseUrl = config.baseUrl || ''
  configForm.account = config.account || ''
  configForm.password = ''
  configForm.token = ''
  configForm.allowAllRestWrite = Boolean(config.allowAllRestWrite)
  configForm.allowedProducts = Array.isArray(config.allowedProducts) ? config.allowedProducts.join(',') : String(config.allowedProducts || '')
  configForm.allowedProjects = Array.isArray(config.allowedProjects) ? config.allowedProjects.join(',') : String(config.allowedProjects || '')
  configForm.allowedExecutions = Array.isArray(config.allowedExecutions) ? config.allowedExecutions.join(',') : String(config.allowedExecutions || '')
  configForm.attachmentDir = config.attachmentDir || ''
  configForm.requestTimeoutMs = config.requestTimeoutMs || 30000
}

function configPayload() {
  const payload: Record<string, unknown> = {
    baseUrl: configForm.baseUrl,
    account: configForm.account,
    allowAllRestWrite: configForm.allowAllRestWrite,
    allowedProducts: configForm.allowedProducts,
    allowedProjects: configForm.allowedProjects,
    allowedExecutions: configForm.allowedExecutions,
    attachmentDir: configForm.attachmentDir,
    requestTimeoutMs: configForm.requestTimeoutMs
  }
  if (configForm.password) payload.password = configForm.password
  if (configForm.token) payload.token = configForm.token
  return payload
}

async function loadConfigData() {
  const result = await getConfig()
  effectiveConfig.value = result.effective
  applyConfig(result.stored)
  configLoaded.value = true
}

async function loadLogs() {
  const result = await getRequestLogs({
    limit: logFilter.limit,
    status: logFilter.status || undefined,
    toolName: logFilter.toolName || undefined
  })
  logs.value = result.items
  logTotal.value = result.total
}

async function checkSession() {
  authenticating.value = true
  try {
    await getSession()
    authenticated.value = true
    await loadConfigData()
    await loadLogs()
  } catch {
    authenticated.value = false
  } finally {
    authenticating.value = false
  }
}

async function submitLogin() {
  loading.value = true
  try {
    await login(loginSecret.value)
    authenticated.value = true
    loginSecret.value = ''
    await loadConfigData()
    await loadLogs()
    message.success('已登录')
  } catch (error) {
    message.error(error instanceof Error ? error.message : String(error))
  } finally {
    loading.value = false
  }
}

async function submitConfig() {
  loading.value = true
  try {
    const result = await saveConfig(configPayload())
    effectiveConfig.value = result.config
    await loadConfigData()
    message.success('配置已保存并重载')
  } catch (error) {
    message.error(error instanceof Error ? error.message : String(error))
  } finally {
    loading.value = false
  }
}

async function submitTestConfig() {
  loading.value = true
  try {
    testResult.value = await testConfig(configPayload())
    message.success('连接测试完成')
  } catch (error) {
    testResult.value = { error: error instanceof Error ? error.message : String(error) }
    message.error(error instanceof Error ? error.message : String(error))
  } finally {
    loading.value = false
  }
}

async function submitReload() {
  loading.value = true
  try {
    const result = await reloadConfig()
    effectiveConfig.value = result.config
    message.success('运行配置已重载')
  } catch (error) {
    message.error(error instanceof Error ? error.message : String(error))
  } finally {
    loading.value = false
  }
}

function logout() {
  clearAdminToken()
  authenticated.value = false
}

onMounted(checkSession)
</script>

<template>
  <n-config-provider>
    <n-spin :show="authenticating">
      <div v-if="!authenticated" class="login-shell">
        <n-card class="login-card" title="ZenTao MCP Admin">
          <n-form @submit.prevent="submitLogin">
            <n-form-item label="后台密码或 Token">
              <n-input v-model:value="loginSecret" type="password" show-password-on="click" />
            </n-form-item>
            <n-button type="primary" block :loading="loading" :disabled="!loginSecret" @click="submitLogin">
              登录
            </n-button>
          </n-form>
        </n-card>
      </div>

      <n-layout v-else has-sider class="admin-shell">
        <n-layout-sider bordered :width="220" class="sider">
          <div class="brand">ZenTao MCP</div>
          <n-menu v-model:value="currentView" :options="menuOptions" />
          <div class="sider-footer">
            <n-button size="small" quaternary @click="logout">退出</n-button>
          </div>
        </n-layout-sider>

        <n-layout-content class="content">
          <header class="page-header">
            <div>
              <h1>{{ pageTitle }}</h1>
              <p>在线 MCP 服务配置和请求观测</p>
            </div>
            <n-space>
              <n-button @click="submitReload" :loading="loading">重载配置</n-button>
              <n-button type="primary" @click="loadLogs">刷新日志</n-button>
            </n-space>
          </header>

          <main v-if="currentView === 'overview'" class="panel-stack">
            <n-alert v-if="effectiveConfig.allowAllRestWrite" type="warning" title="真实写入已开启">
              当前在线服务允许真实 POST/PUT/DELETE。确认只在受控内网测试环境开启。
            </n-alert>
            <n-card>
              <n-descriptions label-placement="left" :column="2" bordered>
                <n-descriptions-item v-for="row in statusRows" :key="row.label" :label="row.label">
                  {{ row.value }}
                </n-descriptions-item>
              </n-descriptions>
              <n-divider />
              <n-space>
                <n-tag :type="effectiveConfig.baseUrl ? 'success' : 'error'">
                  {{ effectiveConfig.baseUrl ? '禅道地址已配置' : '禅道地址未配置' }}
                </n-tag>
                <n-tag :type="hasCredentials ? 'success' : 'warning'">
                  {{ hasCredentials ? '凭证已配置' : '凭证不完整' }}
                </n-tag>
                <n-tag :type="effectiveConfig.allowAllRestWrite ? 'warning' : 'default'">
                  {{ effectiveConfig.allowAllRestWrite ? '写入开启' : '只读默认' }}
                </n-tag>
              </n-space>
            </n-card>
          </main>

          <main v-if="currentView === 'config'" class="panel-stack">
            <n-card>
              <n-form label-placement="left" label-width="120" :disabled="!configLoaded">
                <n-form-item label="禅道地址">
                  <n-input v-model:value="configForm.baseUrl" placeholder="http://zentao.example.internal" />
                </n-form-item>
                <n-form-item label="账号">
                  <n-input v-model:value="configForm.account" placeholder="admin" />
                </n-form-item>
                <n-form-item label="密码">
                  <n-input v-model:value="configForm.password" type="password" show-password-on="click" placeholder="留空表示不修改" />
                </n-form-item>
                <n-form-item label="Token">
                  <n-input v-model:value="configForm.token" type="password" show-password-on="click" placeholder="留空表示不修改" />
                </n-form-item>
                <n-form-item label="允许真实写入">
                  <n-switch v-model:value="configForm.allowAllRestWrite" />
                </n-form-item>
                <n-form-item label="产品白名单">
                  <n-input v-model:value="configForm.allowedProducts" placeholder="1,2,3" />
                </n-form-item>
                <n-form-item label="项目白名单">
                  <n-input v-model:value="configForm.allowedProjects" placeholder="1,2,3" />
                </n-form-item>
                <n-form-item label="执行白名单">
                  <n-input v-model:value="configForm.allowedExecutions" placeholder="1,2,3" />
                </n-form-item>
                <n-form-item label="附件目录">
                  <n-input v-model:value="configForm.attachmentDir" />
                </n-form-item>
                <n-form-item label="超时毫秒">
                  <n-input-number v-model:value="configForm.requestTimeoutMs" :min="1000" :step="1000" />
                </n-form-item>
              </n-form>
              <n-space>
                <n-button type="primary" :loading="loading" @click="submitConfig">保存并重载</n-button>
                <n-button :loading="loading" @click="submitTestConfig">测试连接</n-button>
              </n-space>
            </n-card>
            <n-card v-if="testResult" title="连接测试结果">
              <pre>{{ JSON.stringify(testResult, null, 2) }}</pre>
            </n-card>
          </main>

          <main v-if="currentView === 'logs'" class="panel-stack">
            <n-card>
              <n-space align="center" class="toolbar">
                <n-input v-model:value="logFilter.toolName" placeholder="Tool 名称" clearable />
                <n-input v-model:value="logFilter.status" placeholder="状态 ok/error" clearable />
                <n-input-number v-model:value="logFilter.limit" :min="10" :max="500" />
                <n-button @click="loadLogs">查询</n-button>
                <n-text depth="3">共 {{ logTotal }} 条匹配</n-text>
              </n-space>
              <n-data-table :columns="logColumns" :data="logs" :pagination="{ pageSize: 20 }" />
            </n-card>
          </main>
        </n-layout-content>
      </n-layout>

      <n-drawer v-model:show="logDrawerVisible" :width="560" placement="right">
        <n-drawer-content title="日志详情">
          <n-thing v-if="selectedLogDisplay" :title="selectedLogDisplay.toolName || selectedLogDisplay.mcpMethod || selectedLogDisplay.path">
            <template #description>
              {{ selectedLogDisplay.timestamp }}
            </template>
            <pre>{{ JSON.stringify(selectedLogDisplay, null, 2) }}</pre>
          </n-thing>
        </n-drawer-content>
      </n-drawer>
    </n-spin>
  </n-config-provider>
</template>
