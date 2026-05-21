import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = path.resolve(appDir, '..', '..')
const outFile = path.join(rootDir, 'packages', 'zentao-core', 'data', 'workflow-guides.json')
const stdioPackage = JSON.parse(await readFile(path.join(rootDir, 'apps', 'mcp-stdio', 'package.json'), 'utf8'))

const topics = [
  ['index', 'Workflow Guide Index', 'references/index.md', ['workflow-bugfix', 'mcp-tools', 'api-bugs']],
  ['workflow-bugfix', 'Bug Fix Workflow', 'references/workflow-bugfix.md', ['mcp-tools', 'api-bugs', 'attachments', 'write-actions']],
  ['mcp-tools', 'MCP Tools', 'references/mcp-tools.md', ['api-catalog', 'api-bugs']],
  ['api-catalog', 'REST v1 Catalog Use', 'references/api-catalog.md', ['failure-handling']],
  ['api-bugs', 'Bug APIs', 'references/api-bugs.md', ['api-catalog', 'write-actions']],
  ['api-context', 'Supporting Context APIs', 'references/api-context.md', ['api-catalog']],
  ['write-actions', 'Write Actions', 'references/write-actions.md', ['api-catalog', 'failure-handling']],
  ['attachments', 'Attachments', 'references/attachments.md', []],
  ['failure-handling', 'Failure Handling', 'references/failure-handling.md', ['api-catalog']]
]

async function buildData() {
  const guideTopics = await Promise.all(topics.map(async ([id, title, relativePath, recommendedNextTopics]) => {
    const content = await readFile(path.join(appDir, relativePath), 'utf8')
    return {
      id,
      title,
      source: `apps/zentao-fix-bug/${relativePath}`,
      recommendedNextTopics,
      content: content.trimEnd()
    }
  }))

  return {
    name: 'zentao-fix-bug',
    version: stdioPackage.version,
    defaultTopic: 'index',
    generatedFrom: 'apps/zentao-fix-bug',
    topics: guideTopics
  }
}

const data = await buildData()
const output = `${JSON.stringify(data, null, 2)}\n`

if (process.argv.includes('--check')) {
  let existing = ''
  try {
    existing = await readFile(outFile, 'utf8')
  } catch {
    throw new Error(`Missing generated guide data: ${outFile}`)
  }

  if (existing !== output) {
    throw new Error('workflow-guides.json is stale. Run pnpm --filter @zentao-bugfix/zentao-fix-bug-skill build.')
  }
} else {
  await writeFile(outFile, output)
}
