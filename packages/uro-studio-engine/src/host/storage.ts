import { randomUUID } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function atomicJson(path: string, data: unknown) {
  const temporary = `${path}.${randomUUID()}.tmp`
  await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 })
  try {
    for (let attempt = 0; ; attempt++) {
      try { await rename(temporary, path); return }
      catch (error) {
        if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes((error as NodeJS.ErrnoException).code || '') || attempt >= 5) throw error
        await delay(10 * 2 ** attempt)
      }
    }
  } catch (error) { await rm(temporary, { force: true }).catch(() => {}); throw error }
}
