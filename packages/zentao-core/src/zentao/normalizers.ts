import type { BugSummary, MyWorkMode } from '../types.js'

const myWorkListKeys: Record<MyWorkMode, string> = {
  bug: 'bugs',
  task: 'tasks',
  story: 'stories',
  todo: 'todos',
  issue: 'issues',
  risk: 'risks',
  meeting: 'meetings'
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function unwrapRecord(value: unknown): Record<string, unknown> {
  const record = asRecord(value)
  return asRecord(record.data || record.bug || record)
}

function unwrapArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  const record = asRecord(value)
  for (const key of ['data', 'bugs', 'list', 'items']) {
    const candidate = record[key]
    if (Array.isArray(candidate)) return candidate
  }
  return []
}

function numberValue(value: unknown): number | undefined {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function stringValue(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value === 'object') {
    const record = asRecord(value)
    return stringValue(record.account || record.realname || record.name || record.id)
  }
  return String(value)
}

export function normalizeBugSummary(value: unknown): BugSummary {
  const record = asRecord(value)

  return {
    id: numberValue(record.id),
    title: stringValue(record.title),
    status: stringValue(record.status),
    severity: numberValue(record.severity),
    priority: numberValue(record.pri || record.priority),
    productId: numberValue(record.product || record.productId),
    projectId: numberValue(record.project || record.projectId),
    executionId: numberValue(record.execution || record.executionId),
    assignedTo: stringValue(record.assignedTo),
    openedBy: stringValue(record.openedBy),
    openedDate: stringValue(record.openedDate),
    deadline: stringValue(record.deadline),
    lastEditedDate: stringValue(record.lastEditedDate)
  }
}

export function normalizeBugList(value: unknown): BugSummary[] {
  return unwrapArray(value).map(normalizeBugSummary)
}

export function normalizeBugDetail(value: unknown): Record<string, unknown> {
  const record = unwrapRecord(value)
  return {
    ...record,
    summary: normalizeBugSummary(record)
  }
}

export function normalizeMyWorkList(value: unknown, mode: MyWorkMode): { total: number, items: unknown[] } {
  const record = asRecord(value)
  const root = asRecord(record.data ?? record)
  const section = asRecord(root[mode])
  const itemKey = myWorkListKeys[mode]
  const rawItems = arrayValue(section[itemKey] ?? root[itemKey])
  const items = mode === 'bug' ? rawItems.map(normalizeBugSummary) : rawItems

  return {
    total: numberValue(section.total) ?? items.length,
    items
  }
}
