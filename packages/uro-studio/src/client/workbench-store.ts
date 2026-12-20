import type { WorkbenchState } from '../shared/workbench.js'

let database: Promise<IDBDatabase> | undefined
const pending = new Map<string, Promise<void>>()
function open() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('uro.studio.workbench', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('sessions', { keyPath: 'sessionId' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { database = undefined; reject(request.error) }
  })
}
export const emptyWorkbench = (sessionId: string): WorkbenchState => ({ sessionId, files: [], groups: {}, names: {}, hidden: [], selected: '' })
export async function readWorkbench(sessionId: string): Promise<WorkbenchState> {
  await pending.get(sessionId)?.catch(() => {})
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = db.transaction('sessions').objectStore('sessions').get(sessionId)
    request.onsuccess = () => resolve(request.result || emptyWorkbench(sessionId))
    request.onerror = () => reject(request.error)
  })
}
export function writeWorkbench(state: WorkbenchState): Promise<void> {
  const write = (pending.get(state.sessionId) || Promise.resolve()).catch(() => {}).then(() => persist(state))
  pending.set(state.sessionId, write)
  void write.finally(() => { if (pending.get(state.sessionId) === write) pending.delete(state.sessionId) }).catch(() => {})
  return write
}
async function persist(state: WorkbenchState): Promise<void> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('sessions', 'readwrite')
    transaction.objectStore('sessions').put(state)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}
