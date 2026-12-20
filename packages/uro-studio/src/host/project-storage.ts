import { createHash, randomUUID } from 'node:crypto'
import { constants, createReadStream, readFileSync } from 'node:fs'
import { copyFile, link, lstat, mkdir, open, readFile, readdir, rename, rmdir, unlink } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { assetIdSchema, sessionSchema } from '../shared/project.js'
import type { ProjectAsset, StudioProject } from '../shared/project.js'

const categories = { character: '\u89d2\u8272', scene: '\u573a\u666f', prop: '\u9053\u5177', shot: '\u955c\u5934' }
const pending = '\u5f85\u5f52\u7c7b', versionLabel = '\u7248\u672c'
const digest = (text: string) => createHash('sha256').update(text).digest('hex')
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
type Fingerprint = { path: string; sha256: string; bytes: number }
type Move = { source: string; target: string; directory: boolean; files: Fingerprint[]; replaces?: Fingerprint[] }
type Journal = { id: string; previous: number; project: StudioProject; moves: Move[] }
export type StorageHook = (phase: 'prepared' | 'copied' | 'committed', journal: Journal) => Promise<void>

export function safeName(value: string, limit = 64) {
  let name = value.normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, limit).replace(/[. ]+$/g, '')
  if (!name || name === '.' || name === '..') name = 'file'
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) name = `_${name}`
  return name
}
export function contained(root: string, path: string) {
  if (!path || isAbsolute(path) || path.includes('\\') || path.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) throw new Error('studio/storage-path-invalid')
  const target = resolve(root, path), rel = relative(resolve(root), target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('studio/storage-path-invalid')
  return target
}
export async function checkedPath(root: string, path: string, allowMissing = false) {
  const target = contained(root, path)
  const base = await lstat(root)
  if (base.isSymbolicLink() || !base.isDirectory()) throw new Error('studio/storage-path-invalid')
  let cursor = resolve(root)
  for (const part of path.split('/')) {
    cursor = join(cursor, part)
    const info = await lstat(cursor).catch(error => { if (allowMissing && missing(error)) return undefined; throw error })
    if (!info) break
    if (info.isSymbolicLink()) throw new Error('studio/storage-path-invalid')
  }
  return target
}
async function hashFile(path: string) {
  const hash = createHash('sha256'); let bytes = 0
  for await (const chunk of createReadStream(path)) { hash.update(chunk); bytes += chunk.length }
  return { sha256: hash.digest('hex'), bytes }
}
async function inventory(root: string, directory: boolean): Promise<Fingerprint[]> {
  const files: Fingerprint[] = []; let bytes = 0
  const visit = async (path: string, name: string) => {
    const info = await lstat(path)
    if (info.isSymbolicLink() || !info.isFile() && !info.isDirectory()) throw new Error('studio/storage-path-invalid')
    if (info.isDirectory()) {
      for (const child of (await readdir(path)).sort()) await visit(join(path, child), name ? `${name}/${child}` : child)
    } else {
      if (files.length >= 10000 || (bytes += info.size) > 20 * 1024 ** 3) throw new Error('studio/archive-too-large')
      files.push({ path: name, ...await hashFile(path) })
    }
  }
  await visit(root, directory ? '' : 'file')
  return files
}
async function atomic(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`, handle = await open(temporary, 'wx', 0o600)
  try { await handle.writeFile(JSON.stringify(value)); await handle.sync() } finally { await handle.close() }
  for (let attempt = 0; ; attempt++) {
    try { await rename(temporary, path); return }
    catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes((error as NodeJS.ErrnoException).code || '') || attempt >= 6) throw error
      await delay(10 * 2 ** attempt)
    }
  }
}

export function projectMedia(sessionId: string, id: string) {
  return `/api/uro/studio/project-media?${new URLSearchParams({ sessionId, id })}`
}
function folder(project: StudioProject, asset: ProjectAsset) {
  const node = project.nodes.find(item => item.id === asset.nodeId)
  if (!node && asset.document) return `剧本/${safeName(asset.document.title, 24)}-${digest(asset.document.projectId).slice(0, 12)}/${versionLabel}${String(asset.document.revision).padStart(3, '0')}-${digest(asset.id).slice(0, 12)}`
  const category = node ? categories[node.type] : pending
  const name = node ? `${safeName(node.name, 24)}-${digest(node.id).slice(0, 12)}` : asset.source ? `${asset.source.tool}-${asset.source.familyId.slice(0, 12)}` : ''
  const family = asset.source?.jobId || asset.jobId || asset.id
  const version = `${versionLabel}${String(asset.source?.version || 1).padStart(3, '0')}-${digest(family).slice(0, 12)}`
  return [category, name, version].filter(Boolean).join('/')
}
function nodeFolder(node: StudioProject['nodes'][number]) { return `${categories[node.type]}/${safeName(node.name, 24)}-${digest(node.id).slice(0, 12)}` }
function filename(asset: ProjectAsset) {
  const extensions: Record<string, string> = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/webm': '.webm', 'audio/mpeg': '.mp3', 'application/json': '.json' }
  const suffix = /\.[a-z0-9]{1,8}$/i.exec(asset.name)?.[0] || extensions[asset.mime] || ''
  const stem = suffix && asset.name.endsWith(suffix) ? asset.name.slice(0, -suffix.length) : asset.name
  return `${safeName(stem, 48)}-${digest(asset.id).slice(0, 12)}${suffix}`
}

// A synchronous locator is also used by the modeling plugin's immutable workspaces.
// Only the project index is authoritative; no source path is accepted from a client.
export function storedModelWorkspace(home: string, sessionId: string, jobId: string): string | undefined {
  sessionSchema.parse(sessionId)
  if (!/^[a-f0-9-]{36}$/.test(jobId)) throw new Error('studio/storage-path-invalid')
  const root = resolve(home, 'projects', sessionId)
  let project: StudioProject
  try { project = JSON.parse(readFileSync(join(root, 'project.json'), 'utf8')) }
  catch (error) { if (missing(error)) return; throw error }
  if (project.sessionId !== sessionId) throw new Error('studio/storage-path-invalid')
  const path = project.storage?.bundles[`modeling:${jobId}`]?.path
  return path ? contained(root, path) : undefined
}

export class ProjectFileStore {
  constructor(readonly home: string, readonly hook?: StorageHook) {}
  root(sessionId: string) { return resolve(this.home, 'projects', sessionSchema.parse(sessionId)) }
  async incoming(sessionId: string, assetId: string, bytes: Uint8Array) {
    const root = this.root(sessionId), target = await checkedPath(root, `${digest(assetIdSchema.parse(assetId))}.blob`, true)
    const stage = await checkedPath(root, `.storage/incoming/${randomUUID()}`, true)
    await mkdir(dirname(stage), { recursive: true })
    const handle = await open(stage, 'wx', 0o600)
    try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
    try {
      await link(stage, target).catch(async error => {
        if (error.code !== 'EEXIST' || (await hashFile(target)).sha256 !== createHash('sha256').update(bytes).digest('hex')) throw new Error('studio/storage-source-conflict')
      })
    } finally { await unlink(stage).catch(() => {}) }
  }
  private rel(path: string) {
    const result = relative(this.home, path).replaceAll('\\', '/')
    contained(this.home, result); return result
  }
  async lock<T>(sessionId: string, action: () => Promise<T>) {
    const root = this.root(sessionId)
    await mkdir(this.home, { recursive: true })
    await checkedPath(this.home, this.rel(root), true)
    await mkdir(root, { recursive: true })
    await checkedPath(this.home, this.rel(root))
    const lock = await checkedPath(root, '.storage-lock.json', true), owner = { pid: process.pid, id: randomUUID() }
    const temporary = await checkedPath(root, `.storage-lock-${owner.id}.tmp`, true)
    let acquired = false
    try {
      // Publish an already durable owner atomically; a stopped writer must not leave an empty lock.
      const handle = await open(temporary, 'wx', 0o600)
      try { await handle.writeFile(JSON.stringify(owner)); await handle.sync() } finally { await handle.close() }
      for (let attempt = 0; ; attempt++) {
        try { await link(temporary, lock); acquired = true; break }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || attempt) throw new Error('studio/storage-busy')
          const content = await readFile(await checkedPath(root, '.storage-lock.json'), 'utf8')
          let existing
          try { existing = JSON.parse(content) } catch { throw new Error('studio/storage-lock-invalid') }
          if (!Number.isSafeInteger(existing?.pid) || existing.pid <= 0 || typeof existing.id !== 'string'
            || !/^[a-f0-9-]{36}$/.test(existing.id)) throw new Error('studio/storage-lock-invalid')
          let alive = true
          try { process.kill(existing.pid, 0) } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ESRCH') alive = false }
          if (alive) throw new Error('studio/storage-busy')
          await rename(lock, join(root, `.storage-lock-${randomUUID()}.recovered`))
        }
      }
      await unlink(temporary)
      await this.recover(sessionId)
      return await action()
    } finally {
      if (acquired) await unlink(lock).catch(() => {})
      await unlink(temporary).catch(() => {})
    }
  }
  async recover(sessionId: string) {
    const root = this.root(sessionId), journalPath = await checkedPath(root, '.storage/journal.json', true)
    const journal: Journal | undefined = await readFile(journalPath, 'utf8').then(text => JSON.parse(text)).catch(error => { if (!missing(error)) throw error })
    if (!journal) return
    if (journal.project.sessionId !== sessionId || !/^[a-f0-9-]{36}$/.test(journal.id)) throw new Error('studio/storage-recovery-conflict')
    const current: StudioProject | undefined = await readFile(join(root, 'project.json'), 'utf8').then(text => JSON.parse(text)).catch(error => { if (!missing(error)) throw error })
    if (current?.storage?.transaction !== journal.id) {
      if ((current?.revision || 0) !== journal.previous) throw new Error('studio/storage-recovery-conflict')
      try { await this.publish(journal) }
      catch (error) {
        // Copies never remove originals before commit. Preserve conflicts for inspection,
        // but do not strand the last valid project behind an unfinished transaction.
        if (journal.moves.every(move => !move.replaces && contained(this.home, move.source))) {
          const originalsExist = await Promise.all(journal.moves.map(move => lstat(contained(this.home, move.source)).then(() => true, () => false)))
          if (originalsExist.every(Boolean)) {
            for (const [index, move] of journal.moves.entries()) {
              const target = await checkedPath(root, move.target, true)
              const matches = await inventory(target, move.directory).then(value => JSON.stringify(value) === JSON.stringify(move.files), () => false)
              if (matches) {
                const backup = await checkedPath(root, `.storage/recovery/${journal.id}/aborted-${index}`, true)
                await mkdir(dirname(backup), { recursive: true }); await rename(target, backup)
              }
            }
            await rename(journalPath, join(root, '.storage', 'recovery', journal.id, 'aborted.json'))
            return
          }
        }
        throw error
      }
      await atomic(join(root, 'project.json'), journal.project)
    }
    await this.finish(journal)
  }
  private async publish(journal: Journal) {
    const root = this.root(journal.project.sessionId)
    for (const [index, move] of journal.moves.entries()) {
      const source = await checkedPath(this.home, move.source, true), target = await checkedPath(root, move.target, true)
      if (await lstat(target).catch(error => { if (!missing(error)) throw error })) {
        const found = JSON.stringify(await inventory(target, move.directory))
        if (found === JSON.stringify(move.files)) continue
        if (found !== JSON.stringify(move.replaces)) throw new Error('studio/storage-target-conflict')
      }
      if (JSON.stringify(await inventory(source, move.directory)) !== JSON.stringify(move.files)) throw new Error('studio/storage-source-changed')
      const stageRelative = `.storage/staging/${journal.id}/${index}`, stage = await checkedPath(root, stageRelative, true)
      await mkdir(move.directory ? stage : dirname(stage), { recursive: true })
      for (const file of move.files) {
        const from = move.directory ? await checkedPath(source, file.path) : source
        const to = move.directory ? await checkedPath(stage, file.path, true) : stage
        await mkdir(dirname(to), { recursive: true })
        await copyFile(from, to, constants.COPYFILE_EXCL).catch(async error => {
          if (error.code !== 'EEXIST' || JSON.stringify(await hashFile(to)) !== JSON.stringify({ sha256: file.sha256, bytes: file.bytes })) throw error
        })
      }
      if (JSON.stringify(await inventory(stage, move.directory)) !== JSON.stringify(move.files)) throw new Error('studio/storage-integrity-failed')
      await mkdir(dirname(target), { recursive: true })
      if (move.replaces && JSON.stringify(await inventory(target, false)) !== JSON.stringify(move.replaces)) throw new Error('studio/storage-target-conflict')
      await rename(stage, target)
    }
  }
  private async finish(journal: Journal) {
    const root = this.root(journal.project.sessionId), warnings: string[] = []
    const replaced = new Set(journal.moves.filter(m => m.replaces).map(m => contained(root, m.target)))
    for (const [index, move] of journal.moves.entries()) {
      const source = await checkedPath(this.home, move.source, true)
      if (replaced.has(source)) continue
      if (!await lstat(source).catch(error => { if (!missing(error)) throw error })) continue
      // Retain changed originals rather than deleting or overwriting user data.
      if (JSON.stringify(await inventory(source, move.directory)) !== JSON.stringify(move.files)) { warnings.push(move.source); continue }
      const backup = await checkedPath(root, `.storage/recovery/${journal.id}/${index}/original`, true)
      await mkdir(dirname(backup), { recursive: true })
      try { await rename(source, backup) } catch { warnings.push(move.source); continue }
      if (source.startsWith(`${root}\\`) || source.startsWith(`${root}/`)) {
        let parent = dirname(source)
        while (parent !== root && !relative(root, parent).split(/[\\/]/).includes('.storage')) {
          try { await rmdir(parent) } catch { break }
          parent = dirname(parent)
        }
      }
    }
    await atomic(join(root, '.storage', 'recovery', journal.id, 'receipt.json'), { id: journal.id, revision: journal.project.revision, moves: journal.moves, retained: warnings })
    await unlink(join(root, '.storage', 'journal.json'))
  }
  async commit(project: StudioProject) {
    const root = this.root(project.sessionId), before: StudioProject | undefined = await readFile(join(root, 'project.json'), 'utf8').then(text => JSON.parse(text)).catch(error => { if (!missing(error)) throw error })
    const moves: Move[] = [], bundles = { ...project.storage?.bundles }, bundled = new Set<string>()
    for (const path of [...Object.values(categories), pending, ...project.nodes.map(nodeFolder)]) {
      await mkdir(await checkedPath(root, path, true), { recursive: true })
    }
    const add = async (source: string, target: string, directory = false, working = false) => {
      const destination = await checkedPath(root, target, true)
      if (resolve(source) === destination) return
      // Supersede a working path only after its exact previous bytes have been
      // scheduled for archival. Recovery replays the same ordered pair of moves.
      const replaces = working ? moves.find(m => !m.directory && contained(this.home, m.source) === destination)?.files : undefined
      if (!replaces && await lstat(destination).catch(error => { if (!missing(error)) throw error })) throw new Error('studio/storage-target-conflict')
      if (moves.some(move => move.target.toLowerCase() === target.toLowerCase())) throw new Error('studio/storage-target-conflict')
      const sourceRelative = this.rel(source)
      await checkedPath(this.home, sourceRelative)
      moves.push({ source: sourceRelative, target, directory, files: await inventory(source, directory), replaces })
    }
    for (const asset of project.assets) {
      if (asset.source?.tool !== 'modeling' || bundled.has(asset.source.jobId)) continue
      const id = asset.source.jobId, key = `modeling:${id}`, members = project.assets.filter(item => item.source?.tool === 'modeling' && item.source.jobId === id)
      const recordPath = `modeling/${digest(project.sessionId)}/${id}/record.json`
      const record = await readFile(await checkedPath(this.home, recordPath, true), 'utf8').then(text => JSON.parse(text)).catch(error => { if (!missing(error)) throw error })
      if (!record || record.status !== 'ready' || record.sessionId !== project.sessionId || record.id !== id) continue
      const original = bundles[key]?.path ? contained(root, bundles[key].path) : resolve(this.home, 'modeling', digest(project.sessionId), id, 'work')
      const destination = folder(project, members.find(item => item.nodeId) || asset)
      if (bundles[key]?.path === destination && members.every(member => member.disk?.path.startsWith(`${destination}/`))) { bundled.add(id); continue }
      await add(original, destination, true)
      const files = await inventory(original, true)
      for (const member of members.filter(member => member.disk)) {
        const previous = record.artifacts.find((item: { id: string }) => member.id === `modeling:${id}:${item.id}`)
        const file = files.find(file => file.path === previous?.file)
        if (!file || file.sha256 !== member.disk!.sha256 || file.bytes !== member.disk!.bytes) throw new Error('studio/storage-source-changed')
      }
      bundles[key] = { path: destination }; bundled.add(id)
      for (const member of members) {
        const source = record.artifacts.find((item: { id: string }) => member.id === `modeling:${id}:${item.id}`)
        if (!source) throw new Error('studio/storage-source-missing')
        const file = files.find(file => file.path === source.file)
        if (!file) throw new Error('studio/storage-source-missing')
        member.disk = { path: `${destination}/${file.path}`, sha256: file.sha256, bytes: file.bytes }
        member.sourceUrl ??= member.url; member.url = projectMedia(project.sessionId, member.id); member.archiveError = undefined
      }
    }
    const shared = new Map<string, ProjectAsset>()
    const activePaths = new Set(project.assets.filter(a => a.working?.current && a.disk).map(a => a.disk!.path))
    const live = (a: ProjectAsset) => !!a.working && (a.working.current || !!a.disk && activePaths.has(a.disk.path))
    const ordered = [...project.assets].sort((a,b) => Number(live(a)) - Number(live(b)))
    for (const asset of ordered) {
      if (asset.source?.tool === 'modeling') continue
      const work = asset.working
      const alias = work && asset.disk && work.key + ':' + asset.disk.path
      if (alias && shared.has(alias)) {
        asset.disk = shared.get(alias)!.disk
        continue
      }
      if (alias) shared.set(alias, asset)
      const source = asset.disk ? await checkedPath(root, asset.disk.path) : join(root, `${digest(assetIdSchema.parse(asset.id))}.blob`)
      if (!await lstat(source).catch(error => { if (!missing(error)) throw error })) {
        if (work) throw new Error('studio/storage-source-missing')
        continue
      }
      const active = live(asset)
      const destination = !work ? `${folder(project, asset)}/${filename(asset)}` : active ? work.path :
        asset.disk?.path.startsWith('.storage/revisions/') ? asset.disk.path : '.storage/revisions/' + digest(asset.id)
      await add(source, destination, false, !!active)
      const value = await hashFile(source)
      if (work && moves.at(-1)?.target === destination && moves.at(-1)?.files[0]?.sha256 !== value.sha256) throw new Error('studio/storage-source-changed')
      if (asset.disk && (asset.disk.sha256 !== value.sha256 || asset.disk.bytes !== value.bytes)) throw new Error('studio/storage-source-changed')
      asset.disk = { path: destination, ...value }; asset.size = value.bytes
      asset.sourceUrl ??= asset.url; asset.url = projectMedia(project.sessionId, asset.id); asset.archiveError = undefined
    }
    project.storage = { version: 1, transaction: randomUUID(), bundles }
    project.revision++
    if (!moves.length) { await atomic(join(root, 'project.json'), project); return }
    const journal: Journal = { id: project.storage.transaction, previous: before?.revision || 0, project, moves }
    await checkedPath(root, '.storage/journal.json', true)
    await atomic(join(root, '.storage', 'recovery', journal.id, 'project.before.json'), before || null)
    await atomic(join(root, '.storage', 'journal.json'), journal)
    await this.hook?.('prepared', journal)
    await this.publish(journal); await this.hook?.('copied', journal)
    await atomic(join(root, 'project.json'), project); await this.hook?.('committed', journal)
    await this.finish(journal)
  }
  async file(project: StudioProject, asset: ProjectAsset) {
    return asset.disk ? checkedPath(this.root(project.sessionId), asset.disk.path) : undefined
  }
}
