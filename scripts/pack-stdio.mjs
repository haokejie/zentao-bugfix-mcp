import { execFileSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const source = resolve('apps/mcp-stdio')
const staging = await mkdtemp(join(tmpdir(), 'zentao-pack-'))
const output = resolve('release')
const current = process.platform + '-' + process.arch
const executable = (platform) => 'zentao-bugfix-mcp' + (platform.startsWith('win32-') ? '.exe' : '')
const platforms = new Map([[current, resolve('target/release', executable(current))]])

for (const arg of process.argv.slice(2)) {
  if (arg === '--') continue
  const match = /^(darwin|linux|win32)-(arm64|x64)=(.+)$/.exec(arg)
  if (!match) throw new Error('Expected <os>-<arch>=<path>')
  const platform = match[1] + '-' + match[2]
  if (platforms.has(platform)) throw new Error('Duplicate target ' + platform)
  platforms.set(platform, resolve(match[3]))
}

try {
  await mkdir(output, { recursive: true })
  const manifest = JSON.parse(await readFile(join(source, 'package.json')))
  manifest.version = JSON.parse(await readFile('package.json', 'utf8')).version
  const version = execFileSync(platforms.get(current), ['--version'], { encoding: 'utf8' }).trim()
  if (version !== manifest.version) throw new Error('Binary and workspace versions differ')
  delete manifest.scripts
  await writeFile(join(staging, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
  await mkdir(join(staging, 'bin'))
  for (const file of ['.env.example', 'README.md', 'README.en.md', 'bin/zentao-bugfix-mcp.js']) {
    await copyFile(join(source, file), join(staging, file))
  }
  for (const [platform, binary] of platforms) {
    const dir = join(staging, 'native', platform)
    await mkdir(dir, { recursive: true })
    const target = join(dir, executable(platform))
    await copyFile(binary, target)
    await chmod(target, 0o755)
  }
  execFileSync('npm', ['pack', '--ignore-scripts', '--pack-destination', output], {
    cwd: staging,
    stdio: 'inherit'
  })
} finally {
  await rm(staging, { recursive: true, force: true })
}
