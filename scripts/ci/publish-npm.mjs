import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkVersion } from './version.mjs'

const registry = 'https://registry.npmjs.org'
const name = 'zentao-bugfix-mcp'

export function needsPublish(metadata, { version, channel }, tarball) {
  const existing = metadata.versions?.[version]
  const current = metadata['dist-tags']?.[channel]
  if (existing) {
    const integrity = 'sha512-' + createHash('sha512').update(tarball).digest('base64')
    if (existing.dist?.integrity !== integrity || current !== version) {
      throw Error(
        `${name}@${version} exists with different content or channel. Check npm before retrying.`
      )
    }
    return false
  }
  if (!metadata.versions || metadata.name !== name) throw Error('Invalid registry response')
  if (current && compare(version, current) <= 0)
    throw Error(`Refusing to move ${channel} back from ${current}`)
  return true
}

// SemVer 按数字段比较，预发布标识中的数值排在字符串之前。
function compare(left, right) {
  const parse = (v) => v.split('+')[0].replace('-', '.').split('.')
  const a = parse(left)
  const b = parse(right)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue
    if (a[i] === undefined) return i === 3 ? 1 : -1
    if (b[i] === undefined) return i === 3 ? -1 : 1
    const x = /^\d+$/.test(a[i])
    const y = /^\d+$/.test(b[i])
    if (x !== y) return x ? -1 : 1
    if (x) return BigInt(a[i]) < BigInt(b[i]) ? -1 : 1
    return a[i] < b[i] ? -1 : 1
  }
  return 0
}

async function main() {
  const env = process.env
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    env.GITHUB_REPOSITORY !== 'haokejie/zentao-bugfix-mcp' ||
    env.GITHUB_EVENT_NAME !== 'push' ||
    env.GITHUB_REF_TYPE !== 'tag' ||
    !env.GITHUB_REF_NAME
  ) {
    throw Error('Publish requires a tag push in the upstream repository')
  }
  const info = checkVersion(env.GITHUB_REF_NAME)
  const file = `release/assets/${name}-${info.version}.tgz`
  const response = await fetch(`${registry}/${name}`, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`npm registry returned HTTP ${response.status}`)
  if (!needsPublish(await response.json(), info, readFileSync(file))) {
    console.log('Identical npm release already exists. Continuing with GHCR and GitHub.')
    return
  }
  execFileSync(
    'npm',
    [
      'publish',
      file,
      '--registry',
      registry,
      '--access',
      'public',
      '--tag',
      info.channel,
      '--ignore-scripts',
      '--provenance'
    ],
    { stdio: 'inherit' }
  )
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main()
