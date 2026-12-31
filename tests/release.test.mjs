import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { needsPublish } from '../scripts/ci/publish-npm.mjs'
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

test('retry skips identical tarballs and rejects conflicting content or channel rollback', () => {
  const file = Buffer.from('fixture')
  const version = '1.2.3-alpha.10'
  const info = releaseInfo(version, 'v' + version, {})
  const metadata = { name: 'zentao-bugfix-mcp', versions: {}, 'dist-tags': { next: '1.2.3-alpha.9' } }
  assert.ok(needsPublish(metadata, info, file))
  metadata['dist-tags'].next = '1.2.3-rc.1'
  assert.throws(() => needsPublish(metadata, info, file), /back/)
  metadata['dist-tags'].next = version
  const integrity = 'sha512-' + createHash('sha512').update(file).digest('base64')
  metadata.versions[version] = { dist: { integrity } }
  assert.equal(needsPublish(metadata, info, file), false)
  assert.throws(() => needsPublish(metadata, info, Buffer.from('changed')), /exists/)
  metadata['dist-tags'].next = '1.2.3-rc.1'
  assert.throws(() => needsPublish(metadata, info, file), /channel/)
  metadata['dist-tags'].latest = '1.10.0'
  assert.throws(() => needsPublish(metadata, releaseInfo('1.9.0', 'v1.9.0', {}), file), /back/)
})

test('manual runs and forks cannot invoke the npm publishing entry point', () => {
  for (const [event, repo] of [
    ['workflow_dispatch', 'haokejie'],
    ['push', 'someone-else']
  ]) {
    const result = spawnSync(process.execPath, ['scripts/ci/publish-npm.mjs'], {
      env: {
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: repo + '/zentao-bugfix-mcp',
        GITHUB_EVENT_NAME: event,
        GITHUB_REF_TYPE: 'tag',
        GITHUB_REF_NAME: 'v' + checkVersion().version
      },
      encoding: 'utf8'
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /requires a tag push/)
  }
})
