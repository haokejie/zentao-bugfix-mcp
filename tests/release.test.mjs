import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkVersion, releaseInfo } from '../scripts/ci/version.mjs'

test('tag and package versions agree across all release inputs', () => {
  const { version } = checkVersion()
  assert.equal(checkVersion('v' + version).version, version)
  assert.throws(() => releaseInfo('1.0.0', 'v1.0.0', { cargo: '0.9.0' }), /cargo/)
  assert.throws(() => releaseInfo('1.0.0', 'v1.0.1', {}), /Expected tag/)
  for (const v of ['01.0.0', '1.2', '1.2.3-rc.01', '1.2.3+build', '1.2.3-', '1.2.3/other']) {
    assert.throws(() => releaseInfo(v, 'v' + v, {}))
  }
})

test('only stable releases target latest', () => {
  assert.equal(releaseInfo('1.0.0', 'v1.0.0', {}).channel, 'latest')
  for (const v of ['1.0.0-alpha.1', '1.0.0-beta.2', '1.0.0-rc.10', '1.0.0-preview']) {
    assert.equal(releaseInfo(v, 'v' + v, {}).channel, 'next')
  }
})

test('tag pushes export the version and GHCR channel only after validation', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zentao-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const output = join(dir, 'outputs')
  const run = (tag) => spawnSync(process.execPath, ['scripts/ci/version.mjs', tag], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_OUTPUT: output }
  })
  const { version, channel } = checkVersion()
  const mismatch = run('v' + version + '-other')
  assert.equal(mismatch.status, 1)
  assert.match(mismatch.stderr, /Expected tag/)
  assert.equal(existsSync(output), false)

  const result = run('v' + version)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(output, 'utf8'), `version=${version}\nchannel=${channel}\n`)
})
