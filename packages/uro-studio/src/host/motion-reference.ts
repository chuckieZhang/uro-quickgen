import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { z } from 'zod'
import { creationId } from './creation.js'
import { creationScopeSchema } from '../shared/creation.js'
import { StudioError } from './service.js'
import { atomicJson } from './storage.js'
import { videoReferenceMetadata } from './reference-metadata.js'
import type { CreationReference } from './creation-references.js'

type Scope = z.infer<typeof creationScopeSchema>
export type MotionTarget = { jobId: string; projectId: string; revision: string;
  scene: { title: string; duration: number; aspect: string; [key: string]: unknown } }
export type PreparedMotion = { reference: CreationReference; params: { duration: number; aspect_ratio: string } }
type Artifact = { id: string; scope: Scope; source: MotionTarget; mime: string; bytes: number; sha256: string }
type Pending = { scope: Scope; target: MotionTarget; lease: string; clientId?: string; uploading: boolean; signal: AbortSignal;
  resolve(value: PreparedMotion): void; reject(error: unknown): void }
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const maximumBytes = 64 * 1024 * 1024

export class MotionReferences {
  private pending = new Map<string, Pending>()
  private work = new Map<string, Promise<PreparedMotion>>()
  private closed = new AbortController()
  constructor(readonly directory: string, private target: (sessionId: string, jobId?: string) => Promise<MotionTarget>,
    private options: { timeout?: number; probe?: typeof videoReferenceMetadata } = {}) {}
  prepare(rawScope: Scope, jobId?: string, signal?: AbortSignal): Promise<PreparedMotion> {
    const scope = creationScopeSchema.parse(rawScope), id = creationId(scope.sessionId, scope.callId)
    if (jobId) z.uuid().parse(jobId)
    const existing = this.work.get(id)
    if (existing) return existing
    const task = this.request(scope, id, jobId, AbortSignal.any([this.closed.signal, ...(signal ? [signal] : [])]))
      .finally(() => { this.work.delete(id); this.pending.delete(id) })
    this.work.set(id, task)
    return task
  }
  private async request(scope: Scope, id: string, jobId: string | undefined, signal: AbortSignal): Promise<PreparedMotion> {
    signal.throwIfAborted()
    let saved: Artifact | undefined
    try { saved = JSON.parse(await readFile(resolve(this.directory, `${id}.json`), 'utf8')) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    if (saved) {
      if (saved.id !== id || saved.scope.sessionId !== scope.sessionId || saved.scope.callId !== scope.callId
        || jobId && saved.source.jobId !== jobId) throw new StudioError('studio/idempotency-conflict')
      const bytes = await readFile(resolve(this.directory, `${id}.media`))
      if (bytes.length !== saved.bytes || hash(bytes) !== saved.sha256) throw new StudioError('studio/reference-unavailable')
      signal.throwIfAborted()
      return this.prepared(saved)
    }
    const target = structuredClone(await this.target(scope.sessionId, jobId))
    signal.throwIfAborted()
    const controller = new AbortController(), active = AbortSignal.any([signal, controller.signal])
    return new Promise<PreparedMotion>((resolve, reject) => {
      let settled = false
      const finish = (error?: unknown, value?: PreparedMotion) => {
        if (settled) return
        settled = true; this.pending.delete(id)
        clearTimeout(timer); active.removeEventListener('abort', abort)
        if (error) { controller.abort(error); reject(error) } else resolve(value!)
      }
      const abort = () => finish(active.reason)
      const timer = setTimeout(() => finish(new StudioError('studio/motion-browser-required', 400, true,
        { response: '当前白模已保存，但完整参考视频未能录制完成。请保持此对话页面打开后重新请求；任务未提交。' })),
      this.options.timeout ?? (180000 + target.scene.duration * 8000))
      this.pending.set(id, { scope, target, lease: randomUUID(), uploading: false, signal: active,
        resolve: value => finish(undefined, value), reject: error => finish(error) })
      active.addEventListener('abort', abort, { once: true })
      if (active.aborted) abort()
    })
  }
  status(rawScope: unknown) {
    const scope = creationScopeSchema.parse(rawScope), entry = this.pending.get(creationId(scope.sessionId, scope.callId))
    return entry ? { state: entry.clientId ? 'recording' : 'pending', jobId: entry.target.jobId,
      title: entry.target.scene.title, duration: entry.target.scene.duration } : undefined
  }
  claim(input: unknown) {
    const { clientId, ...scope } = creationScopeSchema.extend({ clientId: z.string().min(1).max(100) }).parse(input)
    const entry = this.pending.get(creationId(scope.sessionId, scope.callId))
    if (!entry || entry.signal.aborted || entry.clientId && entry.clientId !== clientId) return undefined
    entry.clientId = clientId
    return { ...entry.target, lease: entry.lease }
  }
  fail(input: unknown) {
    const { lease, ...scope } = creationScopeSchema.extend({ lease: z.uuid() }).parse(input)
    const entry = this.pending.get(creationId(scope.sessionId, scope.callId))
    if (!entry || entry.lease !== lease) throw new StudioError('studio/reference-claim')
    entry.reject(new StudioError('studio/motion-recording-failed', 400, true,
      { response: '已有白模场景的完整视频录制失败，视频生成未提交。请保持对话页面打开，或使用预演中的“准备视频参考”后再发送。' }))
    return { failed: true }
  }
  async upload(request: Request) {
    const query = new URL(request.url).searchParams
    const scope = creationScopeSchema.parse({ sessionId: query.get('sessionId'), callId: query.get('callId') })
    const id = creationId(scope.sessionId, scope.callId), entry = this.pending.get(id)
    if (!entry || !entry.clientId || entry.uploading || entry.lease !== query.get('lease')) throw new StudioError('studio/reference-claim')
    entry.signal.throwIfAborted(); entry.uploading = true
    let mediaWritten = false, artifactSaved = false
    try {
      const mime = request.headers.get('content-type') || ''
      if (!/^video\/(webm|mp4)(?:;.*)?$/i.test(mime) || !request.body) throw new StudioError('studio/motion-video-invalid')
      if (Number(request.headers.get('content-length')) > maximumBytes) throw new StudioError('studio/file-too-large')
      const parts: Uint8Array[] = []; let size = 0
      for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
        entry.signal.throwIfAborted(); size += part.byteLength
        if (size > maximumBytes) throw new StudioError('studio/file-too-large')
        parts.push(part)
      }
      const bytes = Buffer.concat(parts)
      const metadata = await (this.options.probe || videoReferenceMetadata)(bytes, entry.signal)
      const [width, height] = entry.target.scene.aspect.split(':').map(Number), duration = entry.target.scene.duration
      if (!bytes.length || Math.abs(metadata.width / metadata.height - width / height) > .02
        || metadata.duration < duration - .12 || metadata.duration > duration + Math.max(.75, duration * .05)) {
        throw new StudioError('studio/motion-video-invalid', 400, true,
          { response: '录制的参考视频时长或画幅与当前白模不一致，任务未提交。请重新准备完整预演视频。' })
      }
      entry.signal.throwIfAborted()
      if (this.pending.get(id) !== entry) throw new StudioError('studio/reference-claim')
      const artifact: Artifact = { id, scope, source: entry.target, mime, bytes: bytes.length, sha256: hash(bytes) }
      await mkdir(this.directory, { recursive: true, mode: 0o700 })
      await writeFile(resolve(this.directory, `${id}.media`), bytes, { flag: 'wx', mode: 0o600, signal: entry.signal })
      mediaWritten = true
      await atomicJson(resolve(this.directory, `${id}.json`), artifact)
      artifactSaved = true
      entry.signal.throwIfAborted(); entry.resolve(this.prepared(artifact))
      return { ready: true, bytes: bytes.length, duration: metadata.duration }
    } catch (error) {
      if (mediaWritten && !artifactSaved) await unlink(resolve(this.directory, `${id}.media`)).catch(() => {})
      entry.reject(error); throw error
    }
  }
  private prepared(artifact: Artifact): PreparedMotion {
    return { params: { duration: artifact.source.scene.duration, aspect_ratio: artifact.source.scene.aspect },
      reference: { id: artifact.id, type: 'video', previs: true, mime: artifact.mime, size: artifact.bytes,
        name: `${artifact.source.scene.title.slice(0, 60)}-${artifact.source.jobId}-previs.${artifact.mime.includes('mp4') ? 'mp4' : 'webm'}`,
        read: signal => readFile(resolve(this.directory, `${artifact.id}.media`), { signal }) } }
  }
  close() { this.closed.abort() }
}
