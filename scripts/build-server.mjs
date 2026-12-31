import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

// Rust 的 panic 位置可能包含依赖源文件的绝对路径。分发时只保留相对位置。
const paths = [
  [process.cwd(), '/source'],
  [process.env.CARGO_HOME || resolve(homedir(), '.cargo'), '/cargo'],
  [homedir(), '/home/build']
]
const remaps = paths.map(([src, dest]) => '--remap-path-prefix=' + src + '=' + dest)
const env = { ...process.env }
if (env.CARGO_ENCODED_RUSTFLAGS !== undefined || !env.RUSTFLAGS) {
  env.CARGO_ENCODED_RUSTFLAGS = [env.CARGO_ENCODED_RUSTFLAGS, ...remaps].filter(Boolean).join('\x1f')
} else {
  if (remaps.some(path => /\s/.test(path))) {
    throw new Error('Use CARGO_ENCODED_RUSTFLAGS for paths containing spaces')
  }
  env.RUSTFLAGS = [env.RUSTFLAGS, ...remaps].join(' ')
}
execFileSync('cargo', ['build', '--locked', '--release'], { env, stdio: 'inherit' })
