import 'server-only'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { backupTime } from './backups'

export const BACKUP_DIR = process.env.BACKUP_FILES ?? '/backups'

export interface BackupFile {
  name: string
  madeAt: string
  size: number
}

/** Newest first, or null when the folder cannot be read. */
export async function listBackupFiles(): Promise<BackupFile[] | null> {
  try {
    const files = await Promise.all((await readdir(BACKUP_DIR)).map(async (name) => {
      const madeAt = backupTime(name)
      // The backup service may remove an old file between the two calls.
      const info = madeAt ? await stat(path.join(BACKUP_DIR, name)).catch(() => null) : null
      return madeAt && info ? [{ name, madeAt, size: info.size }] : []
    }))
    return files.flat().sort((a, b) => b.name.localeCompare(a.name))
  } catch (error) {
    console.error('Reading the backups folder failed:', error)
    return null
  }
}
