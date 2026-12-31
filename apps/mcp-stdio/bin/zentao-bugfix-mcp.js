#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const platform = process.platform + '-' + process.arch
const file = 'zentao-bugfix-mcp' + (process.platform === 'win32' ? '.exe' : '')
const path = fileURLToPath(new URL('../native/' + platform + '/' + file, import.meta.url))
if (!existsSync(path)) {
  console.error('No native ZenTao MCP binary in this package for ' + platform)
  process.exit(1)
}

const args = process.argv.slice(2)
if (process.platform !== 'win32' && typeof process.execve === 'function') {
  process.execve(path, [path, ...args], process.env)
} else {
  const child = spawn(path, args, { stdio: 'inherit' })
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal))
  child.once('error', (error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  child.once('exit', (code, signal) => {
    if (signal) {
      process.removeAllListeners(signal)
      process.kill(process.pid, signal)
    } else {
      process.exitCode = code
    }
  })
}
