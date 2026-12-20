import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, stat } from 'node:fs/promises'
import { isIP } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { defaults, generationBody, normalizeModels, providers, terminal, pollable, isOneSyn, oneSynProviders } from '../shared/catalog.js'
import type { OneSynId } from '../shared/catalog.js'
import { oneSynModels, oneSynRequest, oneSynResult, oneSynPollPath, oneSynUpload, oneSynMedia, pollAt } from './onesyn.js'
import type { OneSynJob, PublishVideoReference } from './onesyn.js'
import type { GenerationInput, Job, MediaKind, ProviderId, ProviderState, Quote, Reference, StudioModel } from '../shared/catalog.js'
import type { Ledger, LedgerRow, ProviderCost } from '../shared/billing.js'
import { StudioBilling, costNeedsCheck, initialCost, observeCost, quoteToken } from './billing.js'
import { atomicJson } from './storage.js'
import { modelPath, jobCollection, jobPath, statusPath, readiness, nativeJob } from './adapters.js'
import { readStudioError, studioErrorDetails } from './errors.js'
import { dishuiCatalogPath } from '../shared/dishui.js'
import { fetchPublicMedia } from './public-media.js'
export { readStudioError, studioErrorDetails } from './errors.js'

const providerId = z.enum(providers.map(p => p.id) as [ProviderId, ...ProviderId[]])
const oneSynId = z.enum(oneSynProviders.map(p => p.id))
const roleSchema = z.enum(['start', 'end', 'image', 'video', 'audio'])
const scopeSchema = z.string().min(1).max(180).regex(/^[a-zA-Z0-9_-]+$/)
const mediaExtensions: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/webm': 'webm',
}
export const inputSchema = z.object({
  requestId: z.uuid(), sessionId: scopeSchema, provider: providerId, model: z.string().min(1).max(300),
  mode: z.string().max(40), prompt: z.string().max(15000),
  params: z.record(z.string().max(50), z.union([z.string().max(100), z.number().finite(), z.boolean()])),
  continuation: z.object({ id: z.uuid(), index: z.number().int().min(0).max(49) }).optional(),
  priceToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  references: z.array(z.object({
    id: z.uuid(), provider: providerId, role: roleSchema, type: z.enum(['image', 'video', 'audio']),
    name: z.string().max(200), mime: z.string().max(100), size: z.number().int().nonnegative(),
    value: z.string().min(1).max(2048), accountId: z.string().max(200).optional(),
    metadata: z.record(z.string().max(50), z.union([z.number().finite(), z.boolean()])).optional(),
  })).max(50),
})
const configSchema = z.object({ keys: z.record(z.string(), z.string().max(2048)).default({}) })
const oneSynInput = inputSchema.extend({ provider: oneSynId,
  references: z.array(inputSchema.shape.references.element.extend({ provider: oneSynId })).max(50) })
type Upstream = { baseUrl: string; credentialId?: string; keyFingerprint?: string }
type SubmissionError = { at: string; attempt: number; error: string; httpStatus?: number; providerCode?: string }
type StoredJob = OneSynJob & { hash: string; input?: GenerationInput; providerCost?: ProviderCost; credits?: number; dispatch?: 'waiting' | 'sent' | 'done'; upstream?: Upstream; submissionErrors?: SubmissionError[]; capacityRetries?: number; uncertainPolls?: { since: number; count: number } }
const seedanceVideo = (input?: GenerationInput) => input?.provider === 's1' && input.mode === 'video' && input.model.startsWith('doubao-seedance')
const maxCapacityRetries = 12
const seedanceGrace = 10 * 60_000
const followInterval = 120_000
function observeSeedance(job: StoredJob, uncertain: boolean) {
  if (!seedanceVideo(job.input) || !job.remoteId) return
  if (!pollable(job)) delete job.queueReleasedAt
  if (!uncertain || job.queueReleasedAt) {
    delete job.uncertainPolls
    return
  }
  const streak = job.uncertainPolls ??= { since: Date.now(), count: 0 }
  if (++streak.count >= 5 && Date.now() - streak.since >= seedanceGrace) {
    job.queueReleasedAt = Date.now()
    delete job.uncertainPolls
  }
}
export interface StudioOptions {
  oneSynKey?: (id: OneSynId) => Promise<string>
  publishVideoReference?: PublishVideoReference
  connection?: (id: ProviderId, upstream?: Upstream) => Promise<Upstream & { key: string }>
  route?: (input: GenerationInput) => Promise<GenerationInput>
  acquire?: (input: GenerationInput, signal: AbortSignal) => Promise<() => void>
  autoReconcile?: boolean
}
export type StudioBackend = Pick<StudioService, 'directory' | 'listProviders' | 'configure' | 'estimate' | 'submit' | 'jobs' | 'job' | 'cancel' | 'referenceUrl' | 'upload' | 'media' | 'close'>
export class StudioError extends Error {
  constructor(message: string, readonly status = 400, readonly submissionRejected = status >= 400 && status < 500,
    readonly detail?: { code?: string; retryable?: boolean; response?: string; retryAt?: number }) { super(message) }
}
export const publicErrorDetails = (error: unknown): string | undefined => error instanceof StudioError ? error.detail?.response : undefined
export const publicErrorMessage = (error: unknown): string => publicErrorDetails(error) || publicError(error)
export function publicError(error: unknown): string {
  if (error instanceof z.ZodError) return 'studio/invalid-input'
  if (error instanceof Error && /^studio\/[a-z-]+$/.test(error.message)) return error.message
  if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) return 'studio/timeout'
  return 'studio/unavailable'
}
function leoQualityRejection(message: unknown): boolean {
  if (typeof message !== 'string') return false
  const qualityError = 'parameters.quality must be one of: LOW, MEDIUM, HIGH'
  if (message === qualityError) return true
  // LeoStudio wraps per-account validation failures in 503; mixed failures remain uncertain.
  return message.startsWith('All cookies failed. ') && message.slice('All cookies failed. '.length)
    .split(' | ').every(detail => /^cookie#\d+: /.test(detail) && detail.replace(/^cookie#\d+: /, '') === qualityError)
}
function safeHttps(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) throw new StudioError('studio/url-invalid')
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') ||
    /(^|\.)(localhost|local|internal)$/.test(url.hostname) || isIP(url.hostname) || /\[|:/.test(url.hostname)) throw new StudioError('studio/url-invalid')
  return url.href
}
export class StudioService {
  private configPromise?: Promise<{ keys: Record<string, string> }>
  private configQueue: Promise<unknown> = Promise.resolve()
  private catalog = new Map<ProviderId, { at: number; state: ProviderState }>()
  private catalogPending = new Map<ProviderId, Promise<ProviderState>>()
  private submissions = new Map<string, Promise<Job>>()
  private refreshes = new Map<string, Promise<StoredJob>>()
  private jobWrites = new Map<string, Promise<unknown>>()
  private background = new Map<string, Promise<void>>()
  private seedanceIds = new Set<string>()
  private seedanceReady?: Promise<void>
  private seedanceWork?: Promise<void>
  private seedanceTimer?: ReturnType<typeof setTimeout>
  private followTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private lastSeedanceTime = 0
  private closed = new AbortController()
  readonly billing: StudioBilling
  private costTimer: ReturnType<typeof setInterval>
  private reconciling = false
  constructor(readonly directory: string, readonly fetcher: typeof fetch = fetch, readonly origins: Partial<Record<ProviderId, string>> = {}, readonly options: StudioOptions = {}) {
    this.billing = new StudioBilling(directory)
    void this.billing.initialize().catch(() => {})
    this.costTimer = setInterval(() => { if (options.autoReconcile !== false) void this.reconcileCosts().catch(() => {}) }, 30000)
    this.costTimer.unref()
    if (options.oneSynKey) void this.restoreSeedance().catch(() => {})
  }
  private async prepare() { await mkdir(resolve(this.directory, 'jobs'), { recursive: true, mode: 0o700 }) }
  private async config() {
    return this.configPromise ??= (async () => {
      await this.prepare()
      try { return configSchema.parse(JSON.parse(await readFile(resolve(this.directory, 'connections.json'), 'utf8'))) }
      catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { keys: {} }; throw e }
    })()
  }
  async configure(payload: unknown) {
    if (this.options.oneSynKey) throw new StudioError('studio/hub-managed', 403)
    const { provider, key } = z.object({ provider: providerId, key: z.string().max(2048).refine(v => !/[\r\n\0]/.test(v)) }).parse(payload)
    const operation = this.configQueue.then(async () => {
      const current = await this.config()
      const next = { keys: { ...current.keys, [provider]: key.trim() } }
      await atomicJson(resolve(this.directory, 'connections.json'), next)
      this.configPromise = Promise.resolve(next)
      this.catalog.delete(provider)
    })
    this.configQueue = operation.catch(() => {})
    await operation
    return this.provider(provider, true)
  }
  private base(id: ProviderId) { return this.origins[id] || providers.find(p => p.id === id)!.baseUrl }
  invalidate() { this.catalog.clear() }
  private async connection(id: ProviderId, upstream?: Upstream): Promise<Upstream & { key: string }> {
    if (this.options.oneSynKey && isOneSyn(id)) {
      const baseUrl = oneSynProviders.find(site => site.id === id)!.baseUrl
      const key = await this.options.oneSynKey(id)
      const keyFingerprint = createHash('sha256').update(key).digest('hex')
      if (upstream && (upstream.baseUrl !== baseUrl || upstream.keyFingerprint !== keyFingerprint)) throw new StudioError('studio/auth-failed', 409)
      return { baseUrl, key, keyFingerprint }
    }
    if (this.options.oneSynKey || isOneSyn(id)) throw new StudioError('studio/not-configured', 401)
    if (this.options.connection) return this.options.connection(id, upstream)
    const config = await this.config()
    return { baseUrl: upstream?.baseUrl || this.base(id), key: config.keys[id] || process.env[`URO_STUDIO_${id.toUpperCase()}_KEY`] || process.env.URO_STUDIO_KEY || '' }
  }
  private async request(id: ProviderId, path: string, options: RequestInit = {}, upstream?: Upstream): Promise<Response> {
    const { baseUrl, key } = await this.connection(id, upstream)
    if (!baseUrl || !key && id !== 'creative-fabrica') throw new StudioError('studio/not-configured', 401)
    if (id === 'dishui' && upstream?.keyFingerprint && upstream.keyFingerprint !== createHash('sha256').update(key).digest('hex'))
      throw new StudioError('studio/auth-failed', 409, true, { response: '此任务必须使用创建时的滴水 API Key 查询，请恢复原密钥。' })
    const headers = new Headers(options.headers)
    if (key) headers.set('Authorization', `Bearer ${key}`)
    const response = await this.fetcher(`${baseUrl.replace(/\/$/, '')}${path}`, {
      ...options, headers, redirect: options.redirect || 'error',
      signal: AbortSignal.any([this.closed.signal, ...(options.signal ? [options.signal] : [])]),
    })
    if (id === 'miora' && options.redirect === 'manual' && /^\/api\/jobs\/[a-zA-Z0-9_-]+\/outputs\/\d+$/.test(path)
      && [301, 302, 303, 307, 308].includes(response.status)) return response
    if (!response.ok) {
      const { body: data, details } = await readStudioError(response, [key])
      const code = typeof data?.error?.code === 'string' && /^[a-z][a-z0-9_-]{0,79}$/.test(data.error.code) ? data.error.code : undefined
      if (id === 'leostudio' && [400, 422, 503].includes(response.status) && leoQualityRejection(data?.error?.message))
        throw new StudioError('studio/provider-quality', response.status, true, { code, response: details })
      // This exact CapCut contract fences admission before persistence. A generic 503 may already have created a paid task.
      if (id === 'capcut' && path === '/api/jobs' && options.method === 'POST' && response.status === 503 && code === 'estimate_unavailable'
        && data.error.message === 'CapCut estimate unavailable; request was not submitted')
        throw new StudioError('studio/provider-preflight', response.status, true, { code, retryable: true, response: details })
      if (id === 's1' && options.method === 'POST' && response.status === 429 && data?.error?.type === 'seedance_capacity') {
        // The same type is used for budget limits. Only a definite concurrency refusal is safe to retry.
        const retryable = !data.id && !data.task_id && !data.task && !data.error.task_id &&
          /too many active tasks/i.test(data.error.message) && !/budget/i.test(data.error.message)
        throw new StudioError('studio/seedance-capacity', 429, true, { code: data.error.type, response: details,
          retryable, retryAt: pollAt(response.headers.get('retry-after')) })
      }
      if (id === 's1' && response.status === 403 && data?.error?.type === 'seedream_upstream_error' &&
          /overdue balance/i.test(data.error.message))
        throw new StudioError('studio/seedream-balance', 403, true, { response: details })
      throw new StudioError(response.status === 401 || response.status === 403 ? 'studio/auth-failed'
        : response.status === 409 ? 'studio/account-unavailable'
        : response.status === 429 ? 'studio/rate-limited'
        : response.status === 400 || response.status === 422 ? 'studio/provider-validation'
        : 'studio/provider-unavailable', response.status, undefined, { code, response: details,
          ...(isOneSyn(id) ? { retryAt: pollAt(response.headers.get('retry-after')) } : {}) })
    }
    return response
  }
  private async json(id: ProviderId, path: string, body?: unknown, options: RequestInit = {}, upstream?: Upstream): Promise<any> {
    const response = await this.request(id, path, {
      ...options, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      headers: { 'Content-Type': 'application/json', ...Object.fromEntries(new Headers(options.headers)) },
    }, upstream)
    return response.json()
  }
  async provider(id: ProviderId, refresh = false): Promise<ProviderState> {
    const existing = this.catalog.get(id)
    if (!refresh && existing && Date.now() - existing.at < (existing.state.online ? 60000 : 10000)) return existing.state
    const pending = this.catalogPending.get(id)
    if (pending) return pending
    const operation = (async () => {
      const definition = (this.options.oneSynKey ? oneSynProviders : providers).find(p => p.id === id)
      if (!definition) throw new StudioError('studio/model-unavailable')
      const state: ProviderState = { id, name: definition.name, baseUrl: '', configured: false, online: false, models: [] }
      try {
        const connection = await this.connection(id)
        state.baseUrl = connection.baseUrl
        state.configured = Boolean(connection.baseUrl && (connection.key || id === 'creative-fabrica'))
        if (isOneSyn(id)) {
          const query = (path: string) => this.json(id, path, undefined, { signal: AbortSignal.timeout(15000) })
          const [catalog, capabilities] = await Promise.all([query('/v1/models'),
            query('/v1/media/capabilities').catch(() => undefined)])
          state.models = oneSynModels(id, catalog, capabilities)
          if (!state.models.length) throw new StudioError('studio/model-unavailable')
          state.online = true
          this.catalog.set(id, { at: Date.now(), state })
          return state
        }
        if (id === 'dishui') {
          const response = await this.fetcher(new URL(dishuiCatalogPath, connection.baseUrl), { redirect: 'error', signal: this.closed.signal })
          if (!response.ok) throw new StudioError('studio/provider-unavailable', response.status, false)
          const catalog = await response.json()
          if (catalog.code !== 0 || !Array.isArray(catalog.data?.items)) throw new StudioError('studio/invalid-response')
          state.models = normalizeModels(id, { models: catalog.data.items })
          if (!state.models.length) throw new StudioError('studio/model-unavailable')
          state.online = state.configured
          if (!state.configured) state.error = 'studio/not-configured'
          this.catalog.set(id, { at: Date.now(), state })
          return state
        }
        const data = await this.json(id, modelPath(id))
        if (id === 'creative-fabrica') {
          const videos = await this.json(id, '/api/video-models')
          data.models = [...(data.models || []), ...(videos.models || [])]
        }
        state.models = normalizeModels(id, data)
        state.online = true
        if (id !== 'leostudio') {
          const status = await this.json(id, statusPath(id)).catch(() => ({}))
          state.ready = readiness(id, status)
          if (typeof status.credits === 'number' || status.credits === null) state.credits = status.credits
        }
      } catch (error) { state.error = publicError(error); state.errorDetails = publicErrorDetails(error) }
      this.catalog.set(id, { at: Date.now(), state })
      return state
    })().finally(() => this.catalogPending.delete(id))
    this.catalogPending.set(id, operation)
    return operation
  }
  async listProviders(refresh = false) {
    const sources = this.options.oneSynKey ? oneSynProviders : providers
    return { providers: await Promise.all(sources.map(p => this.provider(p.id, refresh))) }
  }
  private async model(input: Pick<GenerationInput, 'provider' | 'model' | 'mode'>): Promise<StudioModel> {
    const state = await this.provider(input.provider)
    if (!state.online) throw new StudioError(state.error || 'studio/provider-unavailable', 503, false, { response: state.errorDetails })
    const model = state.models.find(m => m.id === input.model && m.mode === input.mode)
    if (!model) throw new StudioError('studio/model-unavailable')
    return model
  }
  async estimate(payload: unknown): Promise<Quote> {
    const parsed = (this.options.oneSynKey ? oneSynInput : inputSchema).parse(payload)
    const input = this.options.route ? await this.options.route(parsed) : parsed, model = await this.model(input)
    const source = await this.continuation(input, model)
    generationBody(model, { ...input, prompt: input.prompt.trim() || 'Estimate', references: source && input.provider !== 'leostudio' ? [this.continuationPlaceholder(input)] : input.references })
    const price = await this.billing.price(model, input.params, input.references)
    return { credits: price.credits, estimated: Boolean(price.cost), source: price.cost ? 'cost' : price.credits === null ? 'unavailable' : 'fixed',
      priceToken: quoteToken(price), revision: price.revision, ...(price.cost ? { cost: price.cost } : {}) }
  }
  private continuationPlaceholder(input: GenerationInput): Reference {
    return { id: input.continuation!.id, provider: input.provider, role: 'image', type: 'image', name: 'Previous image', mime: 'image/png', size: 0, value: 'pending-upload' }
  }
  private async continuation(input: GenerationInput, model: StudioModel) {
    if (!input.continuation) return
    if (!model.supportsContinuation) throw new StudioError('studio/reference-unsupported')
    if (input.references.length) throw new StudioError('studio/reference-mixed')
    const source = await this.load(input.continuation.id).catch(error => { if (error.code !== 'ENOENT') throw error })
    if (!source || source.sessionId !== input.sessionId || !['completed', 'succeeded'].includes(source.status) || source.results[input.continuation.index]?.type !== 'image') throw new StudioError('studio/reference-unavailable')
    if (input.provider === 'leostudio' && source.provider !== 'leostudio') throw new StudioError('studio/reference-unsupported')
    return source
  }
  private path(id: string) { return resolve(this.directory, 'jobs', `${z.uuid().parse(id)}.json`) }
  private async load(id: string) {
    const job = JSON.parse(await readFile(this.path(id), 'utf8')) as StoredJob
    if (!job.providerCost && job.provider === 'leostudio' && typeof job.credits === 'number') {
      job.providerCost = observeCost('leostudio', { provider: { api_credit_cost: job.credits } })
      job.providerCost.source = 'legacy_provider_result'
    }
    return job
  }
  private async save(job: StoredJob) { await this.prepare(); await atomicJson(this.path(job.id), job) }
  private visible(job: StoredJob): Job {
    const { hash, input, providerCost, credits, dispatch, upstream, submissionErrors, resources, nextPollAt, capacityRetries, uncertainPolls, ...visible } = job
    if (dispatch === 'waiting' && job.status === 'queued' && !job.remoteId && seedanceVideo(input)) {
      const ahead = [...this.seedanceIds].indexOf(job.id)
      if (ahead >= 0) visible.localQueue = { ahead, ...(capacityRetries ? { retryAt: nextPollAt } : {}) }
    }
    // Older local submissions stored the provider's error type only in the HTTP details.
    if (job.provider === 's1' && job.kind === 'video' && job.status === 'failed' && !job.remoteId &&
        job.error === 'studio/rate-limited' && /"type"\s*:\s*"seedance_capacity"/.test(job.errorDetails || ''))
      visible.error = 'studio/seedance-capacity'
    if (job.provider === 's1' && job.kind === 'video' && job.status === 'failed' &&
        /base64 image is not supported for video submission/i.test(job.errorDetails || ''))
      visible.error = 'studio/video-https-required'
    if (job.provider === 's2' && job.status === 'failed' && job.kind === 'image' &&
        /"code"\s*:\s*"image_generation_failed"/.test(job.errorDetails || '') && /no material is available/i.test(job.errorDetails || ''))
      visible.error = 'studio/image-no-material'
    if (isOneSyn(job.provider) && job.status === 'unknown' && !job.remoteId && job.error === 'studio/provider-unavailable')
      visible.error = 'studio/no-task-receipt'
    return visible
  }
  async recoverDraft(payload: unknown) {
    const { id, sessionId } = z.object({ id: z.uuid(), sessionId: scopeSchema }).parse(payload)
    const job = await this.load(id).catch(error => { if (error.code !== 'ENOENT') throw error })
    if (!this.options.oneSynKey || !job || job.sessionId !== sessionId || !isOneSyn(job.provider) ||
        job.status !== 'failed' || job.kind !== 'video')
      throw new StudioError('studio/reference-unavailable', 404)
    const reason = this.visible(job).error
    if (reason !== 'studio/video-https-required' && (job.remoteId || !['studio/seedance-capacity', 'studio/video-upload-failed'].includes(reason || '')))
      throw new StudioError('studio/reference-unavailable', 404)
    const input = oneSynInput.parse(job.input)
    if (input.requestId !== id || input.sessionId !== sessionId || input.provider !== job.provider || input.mode !== 'video')
      throw new StudioError('studio/reference-unavailable', 404)
    for (const ref of input.references) {
      if (ref.provider !== job.provider || !z.uuid().safeParse(ref.value).success) throw new StudioError('studio/reference-unavailable', 404)
      const file = await stat(resolve(this.directory, 'references', ref.value)).catch(() => undefined)
      if (!file?.isFile() || file.size !== ref.size) throw new StudioError('studio/reference-unavailable', 404)
    }
    return { model: input.model, params: job.params ?? input.params, prompt: input.prompt, references: input.references }
  }
  async draftPreview(request: Request) {
    const query = new URL(request.url).searchParams
    const draft = await this.recoverDraft({ id: query.get('id'), sessionId: query.get('sessionId') })
    const index = query.get('index')
    const ref = index && /^\d+$/.test(index) ? draft.references[Number(index)] : undefined
    if (!ref || ref.type !== 'image' || !['image/png', 'image/jpeg', 'image/webp'].includes(ref.mime))
      throw new StudioError('studio/reference-unavailable', 404)
    return new Response(await readFile(resolve(this.directory, 'references', ref.value)), {
      headers: { 'Content-Type': ref.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    })
  }
  private sequenceJob<T>(id: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.jobWrites.get(id) || Promise.resolve()
    const next = previous.catch(() => {}).then(operation).finally(() => {
      if (this.jobWrites.get(id) === next) this.jobWrites.delete(id)
    })
    this.jobWrites.set(id, next)
    return next
  }
  async submit(payload: unknown, requireQuote = false): Promise<Job> {
    const requested = (this.options.oneSynKey ? oneSynInput : inputSchema).parse(payload)
    let input: GenerationInput = requested
    const { priceToken: _token, ...identity } = requested
    const hash = createHash('sha256').update(JSON.stringify(identity)).digest('hex')
    const pending = this.submissions.get(input.requestId)
    if (pending) { await pending; return this.submit(payload, requireQuote) }
    const queue = Boolean(this.options.oneSynKey && seedanceVideo(requested))
    const admit = async () => {
      if (queue) await this.restoreSeedance()
      const existing = await this.load(input.requestId).catch(e => { if (e.code !== 'ENOENT') throw e })
      if (existing) {
        if (existing.hash !== hash) throw new StudioError('studio/idempotency-conflict', 409)
        return this.visible(existing)
      }
      if (requireQuote && !input.priceToken) throw new StudioError('studio/price-changed', 409)
      if (this.options.route) input = await this.options.route(requested)
      const model = await this.model(input), source = await this.continuation(input, model)
      generationBody(model, { ...input, references: source && input.provider !== 'leostudio' ? [this.continuationPlaceholder(input)] : input.references })
      const userPrice = await this.billing.price(model, input.params, input.references)
      if (input.priceToken && input.priceToken !== quoteToken(userPrice)) throw new StudioError('studio/price-changed', 409)
      const { key: _credential, ...upstream } = await this.connection(input.provider)
      if (input.provider === 'dishui') upstream.keyFingerprint = createHash('sha256').update(_credential).digest('hex')
      const wait = queue || this.options.acquire
      // Persist a strict FIFO order even for simultaneous submits in different sessions.
      const createdAt = queue ? this.lastSeedanceTime = Math.max(Date.now(), this.lastSeedanceTime + 1) : Date.now()
      const job: StoredJob = {
        id: input.requestId, sessionId: input.sessionId, provider: input.provider, model: model.name,
        kind: model.kind, prompt: input.prompt, createdAt: new Date(createdAt).toISOString(), status: wait ? 'queued' : 'submitting', results: [], hash, input,
        ...(wait ? { dispatch: 'waiting' as const } : {}),
        params: defaults(model, input.params), modelKey: model.key, continuation: input.continuation,
        userPrice, providerCost: initialCost(), upstream,
      }
      // Persist admission before any billable request. Uncertain outcomes are never retried automatically.
      await this.save(job)
      if (queue) {
        this.seedanceIds.add(job.id)
        this.runSeedance()
      } else this.start(job, model)
      return this.visible(job)
    }
    const operation = (queue ? this.sequenceJob('seedance-admission', admit) : admit())
      .finally(() => this.submissions.delete(requested.requestId))
    this.submissions.set(requested.requestId, operation)
    return operation
  }
  private restoreSeedance() {
    return this.seedanceReady ??= (async () => {
      const jobs = (await this.allJobs()).reverse().filter(job => seedanceVideo(job.input))
      // Already accepted tasks take precedence over every unsent request after a restart.
      for (const job of jobs) if (job.remoteId && pollable(job)) {
        if (job.queueReleasedAt) this.followSeedance(job)
        else this.seedanceIds.add(job.id)
      }
      for (const job of jobs) {
        if (!job.remoteId && job.dispatch === 'waiting' && job.status === 'queued') this.seedanceIds.add(job.id)
        if (this.seedanceIds.has(job.id)) this.lastSeedanceTime = Math.max(this.lastSeedanceTime, Date.parse(job.createdAt))
      }
      this.runSeedance()
    })().catch(error => { this.seedanceReady = undefined; throw error })
  }
  // Released tasks keep their original ID. Check in the background for a day;
  // after that, opening the session still refreshes them on demand.
  private followSeedance(job: StoredJob) {
    if (this.closed.signal.aborted || !job.queueReleasedAt || !pollable(job) || this.followTimers.has(job.id)) return
    const due = Math.max(job.nextPollAt || 0, Date.now() + followInterval)
    if (due > job.queueReleasedAt + 86400_000) return
    const timer = setTimeout(() => {
      this.followTimers.delete(job.id)
      void this.refresh(job).then(current => this.followSeedance(current), () => this.followSeedance(job))
    }, due - Date.now())
    this.followTimers.set(job.id, timer.unref())
  }
  private runSeedance() {
    if (this.closed.signal.aborted || this.seedanceWork) return
    clearTimeout(this.seedanceTimer)
    if (!this.seedanceIds.size) return
    this.seedanceWork = this.drainSeedance().catch(() => Date.now() + 15000).then(next => {
      this.seedanceWork = undefined
      if (this.closed.signal.aborted || !this.seedanceIds.size) return
      this.seedanceTimer = setTimeout(() => this.runSeedance(), Math.min(2147483647, Math.max(0, (next || 0) - Date.now())))
      this.seedanceTimer.unref()
    })
  }
  private async drainSeedance(): Promise<number | undefined> {
    // Do not hold a job write lock while waiting for capacity, uploading references or polling.
    for (const id of this.seedanceIds) {
      if (this.closed.signal.aborted) break
      let job = await this.load(id)
      if (job.remoteId && pollable(job)) {
        if (!job.queueReleasedAt) {
          if ((job.nextPollAt || 0) > Date.now()) return job.nextPollAt
          job = await this.refresh(job)
        }
        if (job.queueReleasedAt) this.followSeedance(job)
        else if (pollable(job)) return job.nextPollAt || pollAt(null)
      } else if (!job.remoteId && job.dispatch === 'waiting' && job.status === 'queued') {
        if ((job.nextPollAt || 0) > Date.now()) return job.nextPollAt
        await this.start(job)
        job = await this.load(id)
        if (job.remoteId && pollable(job) || job.dispatch === 'waiting') return job.nextPollAt || pollAt(null)
      }
      this.seedanceIds.delete(id)
    }
  }
  private start(job: StoredJob, selected?: StudioModel) {
      const input = job.input!
      const work = (async () => {
        let sent = false
        let release: (() => void) | undefined
        try {
          release = await this.options.acquire?.(input, this.closed.signal)
          this.closed.signal.throwIfAborted()
          if (job.dispatch === 'waiting') {
            const admitted = await this.sequenceJob(job.id, async () => {
              const current = await this.load(job.id)
              if (current.dispatch !== 'waiting' || current.status !== 'queued' || current.remoteId) return false
              job.status = 'submitting'; job.dispatch = 'sent'
              delete job.nextPollAt
              await this.save(job)
              return true
            })
            if (!admitted) return
          }
          const model = selected ?? await this.model(input)
          const source = await this.continuation(input, model)
          let body = generationBody(model, { ...input, references: source && input.provider !== 'leostudio' ? [this.continuationPlaceholder(input)] : input.references })
          if (source) {
            if (input.provider === 'leostudio') body.image_urls = [safeHttps(source.results[input.continuation!.index].url)]
            else {
              const media = await this.media(new Request(`http://localhost/api/uro/studio/media?id=${source.id}&index=${input.continuation!.index}`))
              const mime = media.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || ''
              const extension = mediaExtensions[mime]
              if (!mime.startsWith('image/') || !extension) { await media.body?.cancel(); throw new StudioError('studio/file-type') }
              const reference = await this.upload(new Request(`http://localhost/api/uro/studio/upload?provider=${input.provider}&mode=${model.kind}&role=image&name=previous-image.${extension}`, {
                method: 'POST', headers: media.headers, body: media.body, duplex: 'half',
              } as RequestInit))
              body = generationBody(model, { ...input, references: [reference] })
            }
          }
          if (input.provider === 'openart') {
            const quote = await this.json(input.provider, '/api/quote', body, {}, job.upstream)
            if (!quote.affordable) throw new StudioError('studio/account-unavailable', 409)
            if (typeof quote.id !== 'string' || !quote.id.startsWith('quote_')) throw new StudioError('studio/invalid-response')
            body = { quoteId: quote.id }
          }
          if (isOneSyn(input.provider)) {
            const { path, payload } = await oneSynRequest(this.directory, input.provider, body, this.options.publishVideoReference)
            sent = true
            const response = await this.request(input.provider, path, {
              method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': input.requestId },
              body: JSON.stringify(payload), signal: AbortSignal.timeout(600000),
            }, job.upstream)
            await this.updateJob(job, await oneSynResult(this.directory, job, path, response))
          } else if (input.provider === 'leostudio') {
            sent = true
            const result = await this.json(input.provider, '/v1/images/generations', body, {}, job.upstream)
            job.results = (result.data || []).flatMap((r: any, index: number) => {
              try { return [{ type: 'image' as const, index, url: safeHttps(r.url) }] } catch { return [] }
            })
            job.status = job.results.length ? 'completed' : 'unknown'
            const remoteId = result.provider?.generation_id
            if (typeof remoteId === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(remoteId)) job.remoteId = remoteId
            job.providerCost = observeCost(job.provider, result, job.providerCost)
          } else {
            for (let attempt = 1; attempt <= 3; attempt++) {
              sent = true
              try {
                const result = nativeJob(input.provider, await this.json(input.provider, jobCollection(input.provider), body, { headers: { 'Idempotency-Key': input.requestId } }, job.upstream))
                await this.updateJob(job, result)
                break
              } catch (error) {
                job.submissionErrors = [...(job.submissionErrors || []), {
                  at: new Date().toISOString(), attempt, error: publicError(error),
                  ...(error instanceof StudioError ? { httpStatus: error.status, providerCode: error.detail?.code } : {}),
                }]
                if (!(error instanceof StudioError && error.submissionRejected && error.detail?.retryable)) throw error
                sent = false
                if (attempt === 3) throw error
                await this.sequenceJob(job.id, () => this.save(job))
                await delay(1000 * attempt, undefined, { signal: this.closed.signal })
              }
            }
          }
        } catch (error) {
          if (this.closed.signal.aborted && job.dispatch === 'waiting') return
          if (sent && !job.remoteId && seedanceVideo(input) && error instanceof StudioError &&
              error.message === 'studio/seedance-capacity' && error.detail?.retryable && (job.capacityRetries || 0) < maxCapacityRetries) {
            const retries = job.capacityRetries || 0
            job.capacityRetries = retries + 1
            job.nextPollAt = Math.max(error.detail.retryAt || 0, Date.now() + Math.min(120000, 15000 * 2 ** retries))
            job.status = 'queued'; job.dispatch = 'waiting'
            await this.sequenceJob(job.id, () => this.save(job))
            return
          }
          job.error = publicError(error)
          job.errorDetails = publicErrorDetails(error)
          job.status = !sent || error instanceof StudioError && error.submissionRejected ? 'failed' : 'unknown'
        } finally { release?.() }
        if (job.dispatch) job.dispatch = 'done'
        await this.sequenceJob(job.id, () => this.save(job))
      })()
      this.background.set(job.id, work)
      void work.catch(() => {}).finally(() => this.background.delete(job.id))
      return work
  }
  async resume() {
    if (this.options.oneSynKey) { await this.restoreSeedance(); this.runSeedance(); return }
    for (const job of await this.allJobs()) {
      if (job.dispatch !== 'waiting' || job.status !== 'queued' || !job.input || this.background.has(job.id)) continue
      try { this.start(job, await this.model(job.input)) }
      catch (error) { job.status = 'failed'; job.dispatch = 'done'; job.error = publicError(error); job.errorDetails = publicErrorDetails(error); await this.save(job) }
    }
  }
  private async updateJob(job: StoredJob, remote: any) {
    if (typeof remote.id !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(remote.id)) throw new StudioError('studio/invalid-response')
    if (job.remoteId && remote.id !== job.remoteId) throw new StudioError('studio/invalid-response')
    if (!isOneSyn(job.provider) || remote.id !== job.id) job.remoteId = remote.id
    job.status = typeof remote.status === 'string' ? remote.status : 'queued'
    job.progress = typeof remote.progress === 'number' ? Math.max(0, Math.min(100, remote.progress)) : undefined
    job.error = remote.error ? job.status === 'unknown' ? 'studio/submission-unconfirmed' : 'studio/generation-failed' : undefined
    const metadata = Object.fromEntries(['error_code', 'errorCode', 'error_message', 'errorMessage', 'request_id', 'requestId', 'trace_id', 'details', 'errors']
      .filter(key => remote[key] !== undefined).map(key => [key, remote[key]]))
    job.errorDetails = remote.error || job.provider === 'miora' && remote.details ? studioErrorDetails(Object.keys(metadata).length ? { error: remote.error, ...metadata } : remote.error,
      { secrets: [(await this.connection(job.provider, job.upstream)).key] }) : undefined
    job.results = Array.isArray(remote.results) ? remote.results.map((r: any, index: number) => ({
      type: ['image', 'video', 'audio'].includes(r.type) ? r.type : job.kind, index,
      ...(['11labs', 'dzine', 'openart', 'creative-fabrica', 'dishui'].includes(job.provider) && typeof r.url === 'string' ? { url: r.url } : {}),
    })) : []
    job.providerCost = observeCost(job.provider, remote, job.providerCost)
  }
  private async refresh(job: StoredJob, forceCost = false) {
    const pending = this.refreshes.get(job.id)
    if (pending) return pending
    const operation = this.sequenceJob(job.id, async () => {
      // Re-read after acquiring the queue so an old poll cannot overwrite cancellation or submission.
      const current = await this.load(job.id)
      if (current.status === 'submitting' && !this.background.has(job.id) && !this.submissions.has(job.id)) {
        current.status = 'unknown'
        await this.save(current)
      }
      // Once an ID is acknowledged, unknown (even with an error) can recover on
      // the same provider task. Polling it cannot create another generation.
      const costOnly = !pollable(current)
      if (isOneSyn(current.provider) && (costOnly || Date.now() < (current.nextPollAt || 0))) return current
      if (this.background.has(current.id) || !current.remoteId || costOnly && !costNeedsCheck(current.providerCost, current.createdAt, forceCost)) return current
      try {
        if (isOneSyn(current.provider)) {
          const path = oneSynPollPath(current)
          const response = await this.request(current.provider, path, { signal: AbortSignal.timeout(60000) }, current.upstream)
          const remote = await oneSynResult(this.directory, current, path, response)
          await this.updateJob(current, remote)
          observeSeedance(current, remote.unconfirmed === true)
        } else if (current.provider === 'leostudio') {
          const logs = await this.json('leostudio', '/admin/generation-logs?limit=500', undefined, {}, current.upstream)
          const matches = Array.isArray(logs.data) ? logs.data.filter((row: any) => row.provider_generation_id === current.remoteId) : []
          // Legacy log tables use zero as the default for unknown cost.
          const row = matches.length === 1 && matches[0].api_credit_cost > 0 ? matches[0] : undefined
          current.providerCost = observeCost('leostudio', { provider: row }, current.providerCost)
        } else {
          const remote = await this.remoteJob(current)
          if (costOnly) {
            if (remote.id !== current.remoteId) throw new StudioError('studio/invalid-response')
            current.providerCost = observeCost(current.provider, remote, current.providerCost)
          } else await this.updateJob(current, remote)
        }
      } catch (error) {
        if (current.provider === 's1' && current.kind === 'image' && error instanceof StudioError && error.message === 'studio/seedream-balance') {
          current.status = 'failed'
          current.error = error.message
          current.errorDetails = publicErrorDetails(error)
          await this.save(current)
          return current
        }
        if (isOneSyn(current.provider)) current.nextPollAt = error instanceof StudioError && error.detail?.retryAt || pollAt(null)
        current.providerCost = { ...(current.providerCost || initialCost()), checkedAt: new Date().toISOString(), error: publicError(error) }
        const missing = seedanceVideo(current.input) && error instanceof StudioError && error.status === 404
        observeSeedance(current, missing)
        if (!missing) {
          await this.save(current)
          if (!costOnly) throw error
          return current
        }
        current.status = 'unknown'
        current.progress = undefined
        current.error = 'studio/submission-unconfirmed'
        current.errorDetails = publicErrorDetails(error)
      }
      if (current.queueReleasedAt) current.nextPollAt = Math.max(current.nextPollAt || 0, Date.now() + followInterval)
      await this.save(current)
      if (this.seedanceIds.has(current.id) && (current.queueReleasedAt || !pollable(current))) this.runSeedance()
      return current
    }).finally(() => this.refreshes.delete(job.id))
    this.refreshes.set(job.id, operation)
    return operation
  }
  private async remoteJob(job: StoredJob) {
    const data = await this.json(job.provider, job.provider === 'dzine' ? '/api/jobs' : jobPath(job.provider, job.remoteId!), undefined, {}, job.upstream)
    return nativeJob(job.provider, job.provider === 'dzine' ? data.jobs?.find((row: any) => row.id === job.remoteId) : data)
  }
  private async allJobs() {
    await this.prepare()
    const files = (await readdir(resolve(this.directory, 'jobs'))).filter(file => /^[a-f0-9-]{36}\.json$/.test(file))
    return (await Promise.all(files.map(file => this.load(file.slice(0, -5))))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  async reconcileCosts() {
    if (this.reconciling || this.closed.signal.aborted) return
    this.reconciling = true
    try {
      const jobs = (await this.allJobs()).filter(job => job.remoteId && costNeedsCheck(job.providerCost, job.createdAt, false))
        .sort((a, b) => (a.providerCost?.checkedAt || '').localeCompare(b.providerCost?.checkedAt || '')).slice(0, 4)
      await Promise.allSettled(jobs.map(job => this.refresh(job)))
    } finally { this.reconciling = false }
  }
  async reconcileCost(payload: unknown) {
    const { id } = z.object({ id: z.uuid() }).parse(payload)
    await this.refresh(await this.load(id), true)
    return { reconciled: id }
  }
  async ledger(payload: unknown): Promise<Ledger> {
    const query = z.object({ provider: providerId.optional(), state: z.enum(['pending', 'verified', 'unavailable']).optional(), search: z.string().max(300).default(''),
      page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(100).default(30) }).parse(payload)
    const rows: LedgerRow[] = (await this.allJobs()).map(job => ({
      id: job.id, provider: job.provider, remoteId: job.remoteId, model: job.model, sessionId: job.sessionId, createdAt: job.createdAt,
      status: job.status, params: job.params, userPrice: job.userPrice, providerCost: job.providerCost || initialCost(),
    })).filter(row => (!query.provider || row.provider === query.provider) && (!query.state || row.providerCost.status === query.state) &&
      `${row.id} ${row.remoteId || ''} ${row.model} ${row.sessionId}`.toLowerCase().includes(query.search.toLowerCase()))
    const totals = providers.flatMap(provider => {
      const selected = rows.filter(row => row.provider === provider.id)
      if (!selected.length) return []
      const verified = selected.filter(row => row.providerCost.status === 'verified')
      return [{ provider: provider.id, tasks: selected.length, verified: verified.length, actual: verified.reduce((sum, row) => sum + (row.providerCost.amount || 0), 0),
        pending: selected.length - verified.length, quoted: selected.reduce((sum, row) => sum + (row.userPrice?.credits || 0), 0) }]
    })
    return { rows: rows.slice((query.page - 1) * query.pageSize, query.page * query.pageSize), total: rows.length, page: query.page, pageSize: query.pageSize, totals }
  }
  async jobs(payload: unknown) {
    const { sessionId } = z.object({ sessionId: scopeSchema }).parse(payload)
    await this.prepare()
    const files = (await readdir(resolve(this.directory, 'jobs'))).filter(f => /^[a-f0-9-]{36}\.json$/.test(f))
    const jobs = (await Promise.all(files.map(file => this.load(file.slice(0, -5)).catch(() => undefined))))
      .filter((job): job is StoredJob => Boolean(job && job.sessionId === sessionId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50)
    return { jobs: await Promise.all(jobs.map(async job => {
      try { return this.visible(await this.refresh(job)) }
      catch (error) { return { ...this.visible(job), error: 'studio/poll-unavailable', errorDetails: publicErrorDetails(error) } }
    })) }
  }
  async job(payload: unknown): Promise<Job | undefined> {
    const { id, sessionId } = z.object({ id: z.uuid(), sessionId: scopeSchema }).parse(payload)
    const job = await this.load(id).catch(error => { if (error.code !== 'ENOENT') throw error })
    if (!job) return undefined
    if (job.sessionId !== sessionId) throw new StudioError('studio/job-not-found', 404)
    try { return this.visible(await this.refresh(job)) }
    catch (error) { return { ...this.visible(job), error: 'studio/poll-unavailable', errorDetails: publicErrorDetails(error) } }
  }
  async cancel(payload: unknown) {
    const { id, sessionId } = z.object({ id: z.uuid(), sessionId: scopeSchema }).parse(payload)
    return this.sequenceJob(id, async () => {
      const job = await this.load(id)
      if (job.sessionId !== sessionId) throw new StudioError('studio/job-not-found', 404)
      if (job.dispatch === 'waiting' && job.status === 'queued') {
        job.status = 'canceled'; job.dispatch = 'done'
        await this.save(job)
        if (this.seedanceIds.delete(id)) this.runSeedance()
        return this.visible(job)
      }
      if (!job.remoteId || terminal(job.status)) throw new StudioError('studio/cancel-unavailable')
      if (isOneSyn(job.provider) || ['dzine', 'creative-fabrica', 'dishui'].includes(job.provider)) throw new StudioError('studio/cancel-unavailable')
      const result = await this.json(job.provider, `${jobPath(job.provider, job.remoteId)}/cancel`, {}, {}, job.upstream)
      await this.updateJob(job, job.provider === '11labs' ? await this.remoteJob(job) : nativeJob(job.provider, result))
      await this.save(job)
      return this.visible(job)
    })
  }
  async referenceUrl(payload: unknown): Promise<Reference> {
    if (this.options.oneSynKey) throw new StudioError('studio/reference-unsupported')
    const data = z.object({ provider: providerId, role: roleSchema, url: z.string().max(2048), duration: z.number().positive().max(600).optional() }).parse(payload)
    if (!['akool', 'dishui'].includes(data.provider)) throw new StudioError('studio/reference-unsupported')
    const type = data.role === 'video' ? 'video' : data.role === 'audio' ? 'audio' : 'image'
    if (data.provider === 'akool' && type !== 'image' && !data.duration) throw new StudioError('studio/duration-required')
    return { id: randomUUID(), provider: data.provider, role: data.role, type, name: new URL(data.url).pathname.split('/').pop() || type,
      mime: type === 'image' ? 'image/jpeg' : type === 'video' ? 'video/mp4' : 'audio/mpeg', size: 0,
      value: safeHttps(data.url), ...(data.duration ? { metadata: { duration: data.duration } } : {}),
    }
  }
  async upload(request: Request): Promise<Reference> {
    const query = new URL(request.url).searchParams
    const id = (this.options.oneSynKey ? oneSynId : providerId).parse(query.get('provider')), role = roleSchema.parse(query.get('role'))
    const type: MediaKind = role === 'audio' ? 'audio' : role === 'video' ? 'video' : 'image'
    const mime = request.headers.get('content-type')?.split(';')[0] || ''
    if (!mime.startsWith(`${type}/`)) throw new StudioError('studio/file-type')
    const maximum = (type === 'image' || id === 's2' ? 20 : 220) * 1024 * 1024
    if (Number(request.headers.get('content-length')) > maximum) throw new StudioError('studio/file-too-large', 413)
    const reader = request.body?.getReader(), chunks: Uint8Array[] = []
    let size = 0
    if (!reader) throw new StudioError('studio/file-empty')
    try {
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength
        if (size > maximum) { await reader.cancel(); throw new StudioError('studio/file-too-large', 413) }; chunks.push(value) }
    } finally { reader.releaseLock() }
    if (!size) throw new StudioError('studio/file-empty')
    const bytes = Buffer.concat(chunks), name = (query.get('name') || 'reference').replace(/[\\/\x00-\x1f]/g, '_').slice(0, 180)
    const duration = Number(query.get('duration'))
    const metadata = Object.fromEntries(['duration', 'width', 'height'].flatMap(key => {
      const value = Number(query.get(key)); return Number.isFinite(value) && value > 0 ? [[key, value]] : []
    }))
    if (isOneSyn(id)) {
      const value = await oneSynUpload(this.directory, id, bytes, mime, name, (path, options) => this.request(id, path, {
        ...options, signal: AbortSignal.any([request.signal, options.signal!]),
      }), query.get('mode') === 'video')
      return { id: randomUUID(), provider: id, role, type, name, mime, size, value, metadata }
    }
    const definition = providers.find(p => p.id === id)!
    let result: any, accountId: string | undefined
    if (definition.upload === 'none') throw new StudioError('studio/upload-unsupported')
    if (definition.upload === 'akool') {
      if (type !== 'image') throw new StudioError('studio/upload-unsupported')
      const accounts = await this.json(id, '/api/accounts')
      const preferred = query.get('accountId')
      const account = accounts.accounts?.find((a: any) => a.enabled && a.status === 'ready' && (!preferred || a.id === preferred))
      if (!account) throw new StudioError('studio/account-unavailable')
      accountId = account.id
      result = await (await this.request(id, `/api/uploads?account_id=${encodeURIComponent(accountId!)}`, { method: 'POST', headers: { 'Content-Type': mime }, body: bytes })).json()
    } else if (definition.upload === 'raw' || definition.upload === 'openart') {
      const uploadQuery = new URLSearchParams()
      if (id === 'openart') {
        uploadQuery.set('mode', query.get('mode') === 'image' || !query.has('mode') && role === 'image' ? 'image' : 'video')
        if (query.get('accountId')) uploadQuery.set('accountId', query.get('accountId')!)
      }
      result = await (await this.request(id, `/api/uploads${uploadQuery.size ? `?${uploadQuery}` : ''}`, { method: 'POST', headers: {
        'Content-Type': mime, 'X-File-Name': encodeURIComponent(name), ...(duration > 0 ? { 'X-Media-Duration': String(duration) } : {}),
        ...(id === 'miora' && query.get('accountId') ? { 'X-Account-Id': query.get('accountId')! } : {}),
      }, body: bytes })).json()
    } else {
      const form = new FormData()
      form.set('file', new Blob([bytes], { type: mime }), name)
      form.set('metadata', JSON.stringify(metadata))
      accountId = query.get('accountId') || undefined
      if (id === 'flova' && !accountId) {
        const accounts = await this.json(id, '/api/accounts')
        const balance = (account: any) => Number.isFinite(account.profile?.credits) ? account.profile.credits : -1
        // Flova binds the batch to its first upload and queues jobs for busy accounts.
        const account = accounts.accounts?.filter((a: any) => a.enabled && a.status === 'ready')
          .sort((a: any, b: any) => balance(b) - balance(a))[0]
        if (!account) throw new StudioError('studio/account-unavailable')
        accountId = account.id
      }
      if (accountId) form.set('account_id', accountId)
      result = await (await this.request(id, '/api/uploads', { method: 'POST', body: form })).json()
    }
    const value = result.reference || result.asset || result
    const resource = definition.upload === 'akool' ? value.url || value.data?.url : value.assetId || value.resource_id || value.id
    if (typeof resource !== 'string') throw new StudioError('studio/invalid-response')
    return { id: randomUUID(), provider: id, role, type, name, mime, size, value: resource, accountId: value.accountId || value.account_id || accountId, metadata }
  }
  async media(request: Request): Promise<Response> {
    const query = new URL(request.url).searchParams, id = z.uuid().parse(query.get('id'))
    const index = z.coerce.number().int().min(0).max(49).parse(query.get('index'))
    const job = await this.load(id), result = job.results[index]
    if (!result) throw new StudioError('studio/job-not-found', 404)
    const headers = new Headers()
    const range = request.headers.get('range')
    if (range && /^bytes=\d*-\d*$/.test(range)) headers.set('Range', range)
    let response: Response
    if (isOneSyn(job.provider)) {
      const signal = AbortSignal.any([request.signal, this.closed.signal, AbortSignal.timeout(180000)])
      response = await oneSynMedia(this.directory, job, index, headers, signal, (path, options) => this.request(job.provider, path, options, job.upstream))
      if (response.status === 416 && !response.body) return response
      if (!response.ok || !response.headers.get('content-type')?.startsWith(job.kind + '/')) {
        await response.body?.cancel()
        throw new StudioError('studio/media-unavailable')
      }
    } else if (job.provider === 'dishui') {
      const fresh = await this.remoteJob(job)
      response = await fetchPublicMedia(safeHttps(fresh.results?.[index]?.url || result.url), {
        headers, signal: AbortSignal.any([request.signal, this.closed.signal]),
      })
    } else if (['leostudio', '11labs', 'creative-fabrica'].includes(job.provider)) {
      const fresh = job.provider === '11labs' ? await this.remoteJob(job) : undefined
      const url = new URL(safeHttps(fresh?.results?.[index]?.url || result.url))
      const allowed = job.provider === 'leostudio' ? /(^|\.)(leonardo\.ai|leonardo\.dev|leonardo-cdn\.com|cloudfront\.net)$/
        : job.provider === '11labs' ? /(^|\.)(elevenlabs\.io|elevenlabs\.com|storage\.googleapis\.com)$/ : /(^|\.)(creativefabrica\.com|cloudfront\.net)$/
      if (!allowed.test(url.hostname)) throw new StudioError('studio/media-unavailable')
      response = await this.fetcher(url, { headers, redirect: 'error', signal: AbortSignal.any([request.signal, this.closed.signal]) })
      if (!response.ok) throw new StudioError('studio/media-unavailable')
    } else if (['dzine', 'openart'].includes(job.provider)) {
      const connection = await this.connection(job.provider, job.upstream), base = new URL(connection.baseUrl.replace(/\/?$/, '/'))
      const url = new URL(result.url || '', base)
      const prefix = `${base.pathname}${job.provider === 'dzine' ? 'media/' : `api/media/${job.remoteId}/`}`
      if (url.origin !== base.origin || !url.pathname.startsWith(prefix) || url.username || url.password) throw new StudioError('studio/media-unavailable')
      response = await this.request(job.provider, '/' + url.pathname.slice(base.pathname.length) + url.search, { headers, signal: request.signal }, job.upstream)
    } else if (job.provider === 'miora') {
      response = await this.request(job.provider, `/api/jobs/${encodeURIComponent(job.remoteId!)}/outputs/${index}`, { headers, signal: request.signal, redirect: 'manual' }, job.upstream)
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location')
        await response.body?.cancel()
        const url = new URL(safeHttps(location))
        if (!/(^|\.)(miorausercontent\.com|myqcloud\.com|qcloud\.com)$/.test(url.hostname)) throw new StudioError('studio/media-unavailable')
        response = await this.fetcher(url, { headers, redirect: 'error', signal: AbortSignal.any([request.signal, this.closed.signal]) })
        if (!response.ok) throw new StudioError('studio/media-unavailable')
      }
    } else {
      response = await this.request(job.provider, `/api/jobs/${encodeURIComponent(job.remoteId!)}/media/${index}`, { headers, signal: request.signal }, job.upstream)
    }
    const output = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
    for (const key of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges']) {
      const value = response.headers.get(key); if (value) output.set(key, value)
    }
    const contentType = output.get('Content-Type') || ''
    if (!/^(image|video|audio)\//.test(contentType)) { await response.body?.cancel(); throw new StudioError('studio/media-unavailable') }
    if (query.get('download') === '1') {
      const extension = mediaExtensions[contentType.split(';')[0].trim().toLowerCase()] || 'bin'
      output.set('Content-Disposition', `attachment; filename="${job.provider}-${job.id}.${extension}"`)
    }
    return new Response(response.body, { status: response.status, headers: output })
  }
  async settle() {
    await Promise.allSettled([this.seedanceReady, ...this.submissions.values(), ...this.background.values(), ...this.refreshes.values(), ...this.jobWrites.values()])
    await this.seedanceWork
  }
  close() {
    clearInterval(this.costTimer)
    clearTimeout(this.seedanceTimer)
    for (const timer of this.followTimers.values()) clearTimeout(timer)
    this.followTimers.clear()
    this.closed.abort()
  }
}
