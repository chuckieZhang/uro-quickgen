import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, readdir } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { resolve } from 'node:path'
import { z } from 'zod'
import { defaults, referenceSlots, terminal } from '../shared/catalog.js'
import type { Job, Reference, Role } from '../shared/catalog.js'
import { assetIdSchema, assetSlot, emptyProject, generationSchema, nodeSchema, reconcileJobs, sessionSchema } from '../shared/project.js'
import { outputSchema, validateOutput } from './outputs.js'
import type { ProjectAsset, StudioProject } from '../shared/project.js'
import { mediaType } from '../shared/workbench.js'
import { screenplayCandidate, scriptDocument, SCREENPLAY_LIMIT } from '../shared/screenplay.js'
import { StudioError } from './service.js'
import type { StudioBackend } from './service.js'
import { ProjectFileStore, checkedPath, projectMedia } from './project-storage.js'
import { referenceFilename } from './creation-references.js'
import { canConnect, canvasSchema } from '../shared/canvas.js'
import { bindWorkingFiles, type WorkingIndex } from './working-files.js'

const mutationSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('canvas'), layout: canvasSchema }),
  z.object({ action: z.literal('edit'), nodeId: z.uuid(), fields: nodeSchema.pick({ name: true, type: true, description: true, prompt: true, modelKey: true, duration: true }).partial() }),
  z.object({ action: z.literal('link'), nodeId: z.uuid(), sourceId: z.uuid(), connected: z.boolean() }),
  z.object({ action: z.literal('node'), node: nodeSchema }),
  z.object({ action: z.literal('remove'), nodeId: z.uuid() }),
  z.object({ action: z.literal('assign'), assetId: assetIdSchema, nodeId: z.uuid().optional() }),
  z.object({ action: z.literal('adopt'), assetId: assetIdSchema, nodeId: z.uuid() }),
  z.object({ action: z.literal('move'), nodeId: z.uuid(), direction: z.enum(['before', 'after']) }),
])

export class ProjectService {
  workingFiles?: (sessionId: string) => Promise<WorkingIndex | undefined>
  private queues = new Map<string, Promise<unknown>>()
  readonly files: ProjectFileStore
  private archives = new Map<string, Promise<void>>()
  private archiveFailures = new Map<string, string>()
  private archiveScans = new Map<string, number>()
  private closed = new AbortController()
  constructor(readonly directory: string, readonly studio: StudioBackend, readonly fetchOwned?: (request: Request) => Promise<Response>) { this.files = new ProjectFileStore(directory) }
  private path(sessionId: string) { return resolve(this.directory, 'projects', sessionSchema.parse(sessionId)) }
  private async load(sessionId: string): Promise<StudioProject> {
    try {
      const project = JSON.parse(await readFile(resolve(this.path(sessionId), 'project.json'), 'utf8'))
      if (project.sessionId !== sessionId) throw new Error('studio/session-required')
      return project
    }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyProject(sessionId); throw error }
  }
  private async save(project: StudioProject) {
    await this.files.commit(project)
  }
  private sequence<T>(sessionId: string, action: (project: StudioProject) => Promise<T>): Promise<T> {
    sessionSchema.parse(sessionId)
    const operation = (this.queues.get(sessionId) || Promise.resolve()).catch(() => {}).then(() => this.files.lock(sessionId, async () => action(await this.load(sessionId))))
    this.queues.set(sessionId, operation)
    void operation.finally(() => { if (this.queues.get(sessionId) === operation) this.queues.delete(sessionId) }).catch(() => {})
    return operation
  }
  async read(payload: unknown) {
    const { sessionId } = z.object({ sessionId: sessionSchema }).parse(payload)
    return this.sequence(sessionId, async project => {
      let documentsChanged = false
      for (const asset of project.assets) {
        if (asset.document !== undefined || !['agent', 'upload'].includes(asset.origin) || !screenplayCandidate(asset)) continue
        const path = await this.files.file(project, asset) || this.blobPath(sessionId, asset.id)
        const handle = await open(path, 'r').catch(error => { if (error.code !== 'ENOENT') throw error })
        if (!handle) continue
        try {
          asset.document = (await handle.stat()).size <= SCREENPLAY_LIMIT ? scriptDocument(await handle.readFile('utf8')) : null
          if (asset.document) asset.type = 'text'
          documentsChanged = true
        } finally { await handle.close() }
      }
      const unbound = project.assets.some(a => a.origin === 'agent' && !a.working && !a.document && !a.source)
      const bound = unbound && bindWorkingFiles(project, await this.workingFiles?.(sessionId))
      if (documentsChanged || bound) await this.save(project)
      if (!project.storage && (project.assets.length || project.nodes.length)) await this.save(project)
      if (project.tasks.some(task => !terminal(task.status))) {
        const { jobs } = await this.studio.jobs({ sessionId })
        if (reconcileJobs(project, jobs)) await this.save(project)
      }
      return project
    })
  }
  async mutate(payload: unknown) {
    const { sessionId, operation } = z.object({ sessionId: sessionSchema, operation: mutationSchema }).parse(payload)
    return this.sequence(sessionId, async project => {
      const nodeId = operation.action === 'node' ? operation.node.id : 'nodeId' in operation ? operation.nodeId : undefined
      const node = project.nodes.find(node => node.id === nodeId)
      if (operation.action !== 'node' && nodeId && !node) throw new StudioError('studio/node-not-found')
      const locks = project.classificationLocks ??= { nodes: [], assets: [] }
      if (['node', 'edit', 'remove'].includes(operation.action) && node && !locks.nodes.includes(node.id)) locks.nodes.push(node.id)
      if ((operation.action === 'assign' || operation.action === 'adopt') && !locks.assets.includes(operation.assetId)) locks.assets.push(operation.assetId)
      if (operation.action === 'canvas') {
        const positions = { ...project.canvas?.positions, ...operation.layout.positions }
        project.canvas = { ...project.canvas, ...operation.layout,
          positions: Object.fromEntries(Object.entries(positions).filter(([id]) => project.nodes.some(node => node.id === id))) }
      } else if (operation.action === 'edit') {
        Object.assign(node!, operation.fields)
      } else if (operation.action === 'link') {
        if (operation.connected) {
          if (!canConnect(project.nodes, operation.sourceId, nodeId!)) throw new StudioError('studio/reference-cycle')
          if (!node!.links.includes(operation.sourceId)) {
            if (node!.links.length >= 50) throw new StudioError('studio/reference-limit')
            node!.links.push(operation.sourceId)
          }
        } else node!.links = node!.links.filter(id => id !== operation.sourceId)
      } else if (operation.action === 'node') {
        if (operation.node.links.some(id => id === nodeId || !project.nodes.some(node => node.id === id))) throw new StudioError('studio/node-not-found')
        // Active versions are changed only through adopt, never by a stale editor snapshot.
        const value = { ...operation.node, active: node?.active || {} }
        if (node) project.nodes[project.nodes.indexOf(node)] = value
        else { if (project.nodes.length >= 300) throw new StudioError('studio/project-limit'); project.nodes.push(value) }
      } else if (operation.action === 'remove') {
        if (project.tasks.some(task => task.nodeId === nodeId && !terminal(task.status))) throw new StudioError('studio/node-busy')
        project.nodes = project.nodes.filter(node => node.id !== nodeId)
        if (project.canvas) delete project.canvas.positions[nodeId!]
        for (const asset of project.assets) if (asset.nodeId === nodeId) delete asset.nodeId
        for (const node of project.nodes) node.links = node.links.filter(id => id !== nodeId)
      } else if (operation.action === 'assign' || operation.action === 'adopt') {
        const asset = project.assets.find(asset => asset.id === operation.assetId)
        if (!asset) throw new StudioError('studio/asset-not-found')
        if (operation.action === 'adopt' && asset.nodeId !== nodeId) throw new StudioError('studio/asset-not-found')
        if (operation.action === 'assign') {
          const members = asset.source ? project.assets.filter(item => item.source?.tool === asset.source!.tool && item.source.familyId === asset.source!.familyId) : [asset]
          for (const member of members) {
            for (const previous of project.nodes) for (const [key, id] of Object.entries(previous.active)) if (id === member.id) delete previous.active[key]
            member.nodeId = nodeId
            if (!locks.assets.includes(member.id)) locks.assets.push(member.id)
          }
        }
        if (node) { node.active[assetSlot(asset)] = asset.id; node.active.preview = asset.id }
      } else if (operation.action === 'move') {
        const peers = project.nodes.filter(item => item.type === node!.type), index = peers.indexOf(node!)
        const other = peers[index + (operation.direction === 'before' ? -1 : 1)]
        if (other) {
          const a = project.nodes.indexOf(node!), b = project.nodes.indexOf(other)
          ;[project.nodes[a], project.nodes[b]] = [project.nodes[b], project.nodes[a]]
        }
      }
      await this.save(project)
      return project
    })
  }
  // Only owned providers call this API. Results are linked to immutable source versions.
  async registerOutputs(payload: unknown) {
    const { sessionId, outputs } = z.object({ sessionId: sessionSchema, outputs: z.array(outputSchema).max(3000) }).parse(payload)
    outputs.forEach(item => validateOutput(sessionId, item))
    return this.sequence(sessionId, async project => {
      let changed = false
      for (const { group, ...item } of outputs) {
        const existing = project.assets.find(asset => asset.id === item.id)
        const key = `${item.source.tool}:${item.source.familyId}`
        const baselines = project.outputDefaults ??= {}
        if (!baselines[key]) { baselines[key] = { name: group.name, type: group.type, description: group.description || '' }; changed = true }
        if (existing?.source) {
          if (!existing.prompt && item.prompt) { existing.prompt = item.prompt; changed = true }
          continue
        }
        // Exported media must already exist in this project's private blob store.
        if (item.source.tool === 'previs' && item.source.role !== 'scene' && !existing) throw new StudioError('studio/asset-not-found')
        if (!existing && project.assets.length >= 3000) throw new StudioError('studio/project-limit')
        const groups = project.outputGroups ??= {}
        let node = project.nodes.find(node => node.id === (existing?.nodeId || groups[key]))
        if (!groups[key] && !node) {
          if (project.nodes.length >= 300) throw new StudioError('studio/project-limit')
          node = nodeSchema.parse({ id: randomUUID(), name: group.name, type: group.type, description: group.description || '' })
          project.nodes.push(node)
        }
        // Keep a deleted group's identity so polling cannot recreate it.
        if (!groups[key] && node) groups[key] = node.id
        const asset: ProjectAsset = existing ? { ...existing, source: item.source } : { ...item, nodeId: node?.id }
        if (existing) {
          if (!existing.nodeId) asset.nodeId = node?.id
          project.assets[project.assets.indexOf(existing)] = asset
        } else project.assets.push(asset)
        if (node) { node.active[assetSlot(asset)] ??= asset.id; node.active.preview ??= asset.id }
        changed = true
      }
      if (changed) await this.save(project)
      return project
    })
  }
  // Internal companion-plugin API: the revision guard and assignment are one transaction.
  // Unlike manual assign, automatic classification never replaces an adopted version.
  async applyClassification(payload: unknown) {
    const input = z.object({ sessionId: sessionSchema, revision: z.number().int().nonnegative(), receipt: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.boolean().default(false),
      unit: z.discriminatedUnion('kind', [z.object({ kind: z.literal('group'), key: z.string().max(200), nodeId: z.uuid() }),
        z.object({ kind: z.literal('asset'), assetId: assetIdSchema })]),
      decision: z.object({ category: nodeSchema.shape.type, name: nodeSchema.shape.name, targetId: z.uuid().nullable() }),
    }).parse(payload)
    return this.sequence(input.sessionId, async project => {
      if (project.classificationReceipts?.includes(input.receipt)) return { applied: true, project }
      if (project.revision !== input.revision) return { applied: false, project }
      const locks = project.classificationLocks || { nodes: [], assets: [] }, unit = input.unit
      if (unit.kind === 'group') {
        const node = project.nodes.find(node => node.id === unit.nodeId)
        const members = project.assets.filter(asset => asset.nodeId === unit.nodeId)
        if (!node || input.decision.targetId || project.outputGroups?.[unit.key] !== node.id || locks.nodes.includes(node.id)
          || !members.length || members.some(asset => !asset.source || `${asset.source.tool}:${asset.source.familyId}` !== unit.key || locks.assets.includes(asset.id))) return { applied: false, project }
        node.type = input.decision.category
        if (input.confirmed) { project.classificationLocks ??= locks; locks.nodes.push(node.id) }
        // The task's original title is provenance; semantic classification only changes its category.
      } else {
        const asset = project.assets.find(asset => asset.id === unit.assetId)
        if (!asset || asset.source || asset.document || asset.nodeId || locks.assets.includes(asset.id)) return { applied: false, project }
        let node = project.nodes.find(node => node.id === input.decision.targetId)
        if (input.decision.targetId && (!node || node.type !== input.decision.category)) return { applied: false, project }
        if (!node) {
          if (project.nodes.length >= 300) throw new StudioError('studio/project-limit')
          node = nodeSchema.parse({ id: randomUUID(), name: input.decision.name, type: input.decision.category })
          project.nodes.push(node)
        }
        asset.nodeId = node.id
        node.active[assetSlot(asset)] ??= asset.id
        node.active.preview ??= asset.id
        if (input.confirmed) { project.classificationLocks ??= locks; locks.assets.push(asset.id) }
      }
      project.classificationReceipts = [...(project.classificationReceipts || []), input.receipt].slice(-6000)
      await this.save(project)
      return { applied: true, project }
    })
  }
  private blobPath(sessionId: string, assetId: string) {
    return resolve(this.path(sessionId), `${createHash('sha256').update(assetIdSchema.parse(assetId)).digest('hex')}.blob`)
  }
  async import(request: Request, working?: WorkingIndex) {
    const query = new URL(request.url).searchParams, sessionId = sessionSchema.parse(query.get('sessionId'))
    const id = assetIdSchema.parse(query.get('id') || randomUUID()), nodeId = query.get('nodeId') || undefined
    if (nodeId) z.uuid().parse(nodeId)
    const name = (query.get('name') || 'asset').replace(/[\\/\x00-\x1f]/g, '_').slice(0, 180)
    const mime = request.headers.get('content-type')?.split(';')[0] || 'application/octet-stream'
    const maximum = 220 * 1024 * 1024
    if (Number(request.headers.get('content-length')) > maximum) throw new StudioError('studio/file-too-large')
    const reader = request.body?.getReader(), chunks: Uint8Array[] = []
    let size = 0
    if (!reader) throw new StudioError('studio/file-empty')
    try {
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength
        if (size > maximum) { await reader.cancel(); throw new StudioError('studio/file-too-large') }; chunks.push(value) }
    } finally { reader.releaseLock() }
    if (!size) throw new StudioError('studio/file-empty')
    return this.sequence(sessionId, async project => {
      const existing = project.assets.find(asset => asset.id === id)
      if (existing) return project
      const node = project.nodes.find(node => node.id === nodeId)
      if (nodeId && !node) throw new StudioError('studio/node-not-found')
      if (project.assets.length >= 3000) throw new StudioError('studio/project-limit')
      await mkdir(this.path(sessionId), { recursive: true })
      const data = Buffer.concat(chunks)
      const asset: ProjectAsset = { id, name, mime, size, type: mediaType(mime), nodeId, origin: id.startsWith('agent:') ? 'agent' : 'upload',
        createdAt: new Date().toISOString(), url: `/api/uro/studio/project-media?${new URLSearchParams({ sessionId, id })}` }
      if (screenplayCandidate(asset)) {
        asset.document = scriptDocument(data.toString('utf8'))
        if (asset.document) asset.type = 'text'
      }
      project.assets.push(asset)
      if (asset.origin === 'agent') {
        const index = working ?? await this.workingFiles?.(sessionId)
        if (index?.size) bindWorkingFiles(project, index, asset, createHash('sha256').update(data).digest('hex'))
      }
      if (!asset.disk) await this.files.incoming(sessionId, id, data)
      if (node) { node.active[asset.type] = id; node.active.preview = id }
      await this.save(project)
      return project
    })
  }
  async media(request: Request) {
    const query = new URL(request.url).searchParams, sessionId = sessionSchema.parse(query.get('sessionId')), id = assetIdSchema.parse(query.get('id'))
    return this.sequence(sessionId, async project => {
      const asset = project.assets.find(asset => asset.id === id)
      if (!asset) throw new StudioError('studio/asset-not-found', 404)
      return this.mediaResponse(project, asset, request)
    })
  }
  private async mediaResponse(project: StudioProject, asset: ProjectAsset, request: Request) {
    const query = new URL(request.url).searchParams
    const diskFile = await this.files.file(project, asset)
    if (!diskFile && asset.origin === 'studio') return this.studio.media(new Request(new URL(asset.sourceUrl || asset.url, request.url), request))
    if (!diskFile && (asset.origin === 'modeling' || asset.origin === 'previs')) {
      if (!this.fetchOwned) throw new StudioError('studio/asset-not-found', 404)
      const target = new URL(asset.url, 'http://studio.local')
      if (query.get('download') === '1') target.searchParams.set('download', '1')
      return this.fetchOwned(new Request(target, { headers: request.headers, signal: request.signal }))
    }
    // Open under the project lock; the handle remains valid if classification moves the path.
    const handle = await open(diskFile || this.blobPath(project.sessionId, asset.id), 'r')
    try {
      const size = (await handle.stat()).size, headers = new Headers({
        'Content-Type': asset.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox", 'Accept-Ranges': 'bytes',
      })
      if (query.get('download') === '1' || !['image', 'video', 'audio', 'text'].includes(asset.type)) headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(asset.name)}`)
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '')
      if (range) {
        const start = Number(range[1]), end = Math.min(size - 1, range[2] ? Number(range[2]) : size - 1)
        if (start > end) { await handle.close(); return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } }) }
        headers.set('Content-Range', `bytes ${start}-${end}/${size}`); headers.set('Content-Length', String(end - start + 1))
        return new Response(Readable.toWeb(handle.createReadStream({ start, end })) as ReadableStream, { status: 206, headers })
      }
      headers.set('Content-Length', String(size))
      return new Response(Readable.toWeb(handle.createReadStream()) as ReadableStream, { headers })
    } catch (error) {
      await handle.close().catch(() => {})
      throw error
    }
  }
  async generatedMedia(request: Request) {
    const query = new URL(request.url).searchParams, job = query.get('id'), index = query.get('index')
    if (!job || !/^[a-f0-9-]{36}$/.test(job) || !/^\d{1,2}$/.test(index || '')) return
    const id = `studio:${job}:${Number(index)}`
    for (const sessionId of await readdir(resolve(this.directory, 'projects')).catch(() => [])) {
      if (!sessionSchema.safeParse(sessionId).success) continue
      const project = await this.load(sessionId), asset = project.assets.find(item => item.id === id)
      if (asset?.disk) {
        const url = new URL(projectMedia(sessionId, id), request.url)
        if (query.has('download')) url.searchParams.set('download', '1')
        return this.media(new Request(url, request))
      }
    }
  }
  async archive(payload: unknown) {
    const { sessionId, retry } = z.object({ sessionId: sessionSchema, retry: z.boolean().default(false) }).parse(payload)
    if (!this.archives.has(sessionId) && (!this.archiveFailures.has(sessionId) || retry) && (retry || Date.now() - (this.archiveScans.get(sessionId) || 0) > 15000)) {
      this.archiveFailures.delete(sessionId)
      this.archiveScans.set(sessionId, Date.now())
      const work = this.archiveNow(sessionId, retry).catch(error => { this.archiveFailures.set(sessionId, error instanceof Error && /^studio\/[a-z-]+$/.test(error.message) ? error.message : 'studio/archive-unavailable') }).finally(() => this.archives.delete(sessionId))
      this.archives.set(sessionId, work)
    }
    return { running: this.archives.has(sessionId), error: this.archiveFailures.get(sessionId) }
  }
  archiveState(sessionId: string) { return { running: this.archives.has(sessionId), error: this.archiveFailures.get(sessionId) } }
  async archiveStatus(payload: unknown) {
    const { sessionId } = z.object({ sessionId: sessionSchema }).parse(payload), project = await this.read({ sessionId })
    return { ...this.archiveState(sessionId), archived: project.assets.filter(asset => asset.disk).length, total: project.assets.length,
      errors: project.assets.filter(asset => asset.archiveError).map(asset => ({ id: asset.id, error: asset.archiveError })) }
  }
  async settle() { await Promise.allSettled([...this.archives.values()]) }
  close() { this.closed.abort() }
  async registerJobs(sessionId: string, jobs: Job[]) {
    sessionSchema.parse(sessionId)
    const scoped = jobs.filter(job => job.sessionId === sessionId)
    return this.sequence(sessionId, async project => {
      // Reconcile node-owned results first so chat registration cannot detach them.
      let changed = reconcileJobs(project, scoped)
      changed ||= !project.storage && !!project.assets.length
      for (const job of scoped.filter(job => ['completed', 'succeeded'].includes(job.status))) {
        for (const result of job.results) {
          const id = `studio:${job.id}:${result.index}`
          if (project.assets.some(asset => asset.id === id)) continue
          if (project.assets.length >= 3000) throw new StudioError('studio/project-limit')
          project.assets.push({ id, name: `${job.model} ${result.index + 1}`, type: result.type, mime: '', size: 0, origin: 'studio', jobId: job.id,
            createdAt: job.createdAt, prompt: job.prompt, model: job.model, url: `/api/uro/studio/media?id=${job.id}&index=${result.index}` })
          changed = true
        }
      }
      if (changed) await this.save(project)
      return project
    })
  }
  async archiveNow(sessionId: string, retry = false) {
    sessionSchema.parse(sessionId)
    const project = await this.registerJobs(sessionId, (await this.studio.jobs({ sessionId })).jobs)
    for (const asset of project.assets.filter(asset => !asset.disk && (!asset.archiveError || retry) && asset.origin !== 'modeling')) {
      this.closed.signal.throwIfAborted()
      try {
        const url = new URL(asset.sourceUrl || asset.url, 'http://studio.local')
        if (url.origin !== 'http://studio.local' || !['/api/uro/studio/media', '/api/uro/previs/result'].includes(url.pathname)) continue
        const request = new Request(url, { signal: AbortSignal.any([this.closed.signal, AbortSignal.timeout(90000)]) })
        const response = asset.origin === 'studio' ? await this.studio.media(request) : await this.fetchOwned?.(request)
        if (!response?.ok || !response.body) throw new Error('studio/archive-unavailable')
        const mime = response.headers.get('content-type')?.split(';')[0] || asset.mime
        if (!/^(image|video|audio)\//.test(mime) && !(asset.source?.role === 'scene' && mime === 'application/json')) { await response.body.cancel(); throw new Error('studio/archive-invalid-media') }
        const chunks: Uint8Array[] = []; let size = 0
        try {
          for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
            size += chunk.byteLength
            if (size > 220 * 1024 ** 2) throw new Error('studio/file-too-large')
            chunks.push(chunk)
          }
        } finally { if (!response.body.locked) await response.body.cancel().catch(() => {}) }
        if (!size) throw new Error('studio/file-empty')
        await this.sequence(sessionId, async current => {
          const latest = current.assets.find(item => item.id === asset.id)
          if (!latest || latest.disk) return
          latest.mime = mime; latest.size = size
          await this.files.incoming(sessionId, asset.id, Buffer.concat(chunks))
          await this.save(current)
        })
      } catch (error) {
        await this.sequence(sessionId, async current => {
          const latest = current.assets.find(item => item.id === asset.id)
          if (!latest || latest.disk) return
          latest.archiveError = error instanceof Error && /^studio\/[a-z-]+$/.test(error.message) ? error.message : 'studio/archive-unavailable'
          await this.save(current)
        })
      }
    }
  }
  async generate(payload: unknown, { workflowAuthorized = false } = {}) {
    const input = generationSchema.parse(payload)
    return this.sequence(input.sessionId, async project => {
      let mayHaveSubmitted = false
      try {
      const existing = project.tasks.find(task => task.id === input.requestId)
      if (existing) {
        if (existing.nodeId !== input.nodeId || existing.prompt !== input.prompt || existing.modelKey !== input.modelKey || JSON.stringify(existing.referenceIds) !== JSON.stringify(input.referenceIds)) throw new StudioError('studio/idempotency-conflict')
        return { project, task: existing }
      }
      const node = project.nodes.find(node => node.id === input.nodeId)
      if (!node) throw new StudioError('studio/node-not-found')
      const catalog = await this.studio.listProviders(), model = catalog.providers.flatMap(provider => provider.models).find(model => model.key === input.modelKey)
      if (!model) throw new StudioError('studio/model-unavailable')
      const params = defaults(model, input.params)
      if (Object.entries(input.params).some(([key, value]) => params[key] !== value)) throw new StudioError('studio/parameter-invalid')
      const references: Reference[] = []
      for (const id of [...new Set(input.referenceIds)]) {
        const asset = project.assets.find(asset => asset.id === id)
        if (!asset || !['image', 'video', 'audio'].includes(asset.type)) throw new StudioError('studio/asset-not-found')
        const role: Role = asset.type === 'image' ? model.roles.includes('image') ? 'image' : 'start' : asset.type as Role
        if (referenceSlots(model, references, role) <= 0) throw new StudioError('studio/reference-unsupported')
        const response = await this.mediaResponse(project, asset, new Request(`http://studio.local${projectMedia(input.sessionId, asset.id)}`))
        if (!response.ok) throw new StudioError('studio/asset-not-found')
        const mime = response.headers.get('content-type') || asset.mime
        const query = new URLSearchParams({ provider: model.provider, role, name: referenceFilename(asset.name, mime) })
        if (references[0]?.accountId) query.set('accountId', references[0].accountId)
        const bytes = await response.arrayBuffer()
        if (input.referenceHashes && createHash('sha256').update(Buffer.from(bytes)).digest('hex') !== input.referenceHashes[id]) throw new StudioError('studio/reference-changed', 409)
        references.push(await this.studio.upload(new Request(`http://studio.local/upload?${query}`, { method: 'POST', headers: { 'Content-Type': mime }, body: bytes })))
      }
      const generation = { requestId: input.requestId, sessionId: input.sessionId, provider: model.provider, model: model.id, mode: model.mode,
        prompt: input.prompt, params, references }
      const requireQuote = !workflowAuthorized || Boolean(input.priceToken)
      const quote = requireQuote ? await this.studio.estimate(generation) : undefined
      if (input.priceToken && input.priceToken !== quote?.priceToken) throw new StudioError('studio/price-changed', 409)
      mayHaveSubmitted = true
      const job = await this.studio.submit(quote ? { ...generation, priceToken: quote.priceToken } : generation, requireQuote)
      const task = { id: job.id, nodeId: node.id, prompt: input.prompt, modelKey: model.key, modelName: model.name, referenceIds: input.referenceIds,
        createdAt: job.createdAt, status: job.status, outputs: [] as string[], callId: input.callId }
      project.tasks.push(task); node.prompt = input.prompt; node.modelKey = model.key
      reconcileJobs(project, [job]); await this.save(project)
      return { project, task }
      } catch (error) {
        if (!mayHaveSubmitted && error instanceof Error) Object.assign(error, { submissionRejected: true })
        throw error
      }
    })
  }
  async recoverGeneration(payload: unknown) {
    const input = generationSchema.parse(payload)
    const job = await this.studio.job({ sessionId: input.sessionId, id: input.requestId })
    if (!job) return null
    if (job.id !== input.requestId || job.sessionId !== input.sessionId || job.prompt !== input.prompt) throw new StudioError('studio/idempotency-conflict')
    return this.sequence(input.sessionId, async project => {
      let task = project.tasks.find(task => task.id === job.id), created = false
      // The Hub can route an accepted request to another provider; the saved receipt retains the requested identity.
      if (task && (task.nodeId !== input.nodeId || task.prompt !== input.prompt || task.modelKey !== input.modelKey
        || JSON.stringify(task.referenceIds) !== JSON.stringify(input.referenceIds))) throw new StudioError('studio/idempotency-conflict')
      if (!task) {
        if (job.modelKey && job.modelKey !== input.modelKey) throw new StudioError('studio/idempotency-conflict')
        if (!project.nodes.some(node => node.id === input.nodeId)) throw new StudioError('studio/node-not-found')
        task = { id: job.id, nodeId: input.nodeId, prompt: input.prompt, modelKey: input.modelKey, modelName: job.model,
          referenceIds: input.referenceIds, createdAt: job.createdAt, status: job.status, outputs: [] }
        project.tasks.push(task); created = true
      }
      if (reconcileJobs(project, [job]) || created) await this.save(project)
      return { ...task, error: job.errorDetails || job.error || task.error }
    })
  }
}
