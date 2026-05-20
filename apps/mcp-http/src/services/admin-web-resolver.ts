import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

async function firstExistingDir(candidates: string[]): Promise<string | undefined> {
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate)).isDirectory()) return candidate
    } catch {
      // Keep trying fallback locations.
    }
  }
  return undefined
}

export async function resolveAdminWebDir(configured?: string): Promise<string | undefined> {
  if (configured) return path.resolve(configured)
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  return firstExistingDir([
    path.resolve(process.cwd(), 'apps/admin-web/dist'),
    path.resolve(process.cwd(), '../admin-web/dist'),
    path.resolve(currentDir, '../../admin-web'),
    path.resolve(currentDir, '../../../admin-web/dist')
  ])
}
