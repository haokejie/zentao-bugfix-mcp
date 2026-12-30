import { appendFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const number = '(?:0|[1-9][0-9]*)'
const identifier = `(?:${number}|[0-9]*[A-Za-z-][A-Za-z0-9-]*)`
const format = new RegExp(`^${number}\\.${number}\\.${number}(?:-${identifier}(?:\\.${identifier})*)?$`)

export function releaseInfo(version, tag, versions) {
  if (!format.test(version) || version.length > 120) throw Error('Invalid release version: ' + version)
  if (tag !== 'v' + version) throw Error(`Expected tag v${version}, received ${tag}`)
  for (const [name, actual] of Object.entries(versions)) {
    if (version !== actual) throw Error(`${name} is ${actual}, expected ${version}`)
  }
  return { version, channel: version.includes('-') ? 'next' : 'latest' }
}

export function checkVersion(tag) {
  const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
  const root = json('package.json')
  const cargo = readFileSync('apps/server/Cargo.toml', 'utf8')
  const pkg = json('apps/mcp-stdio/package.json')
  if (pkg.name !== 'zentao-bugfix-mcp') throw Error('Unexpected npm package name')
  return releaseInfo(root.version, tag ?? 'v' + root.version, {
    'apps/server/Cargo.toml': /^version\s*=\s*"([^"]+)"/m.exec(cargo)?.[1],
    'apps/mcp-stdio/package.json': pkg.version,
    'apps/zentao-fix-bug/package.json': json('apps/zentao-fix-bug/package.json').version,
    'data/workflow-guides.json': json('data/workflow-guides.json').version
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const info = checkVersion(process.argv[2])
  for (const [key, value] of Object.entries(info)) {
    console.log(`${key}=${value}`)
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
  }
}
