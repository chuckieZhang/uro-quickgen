import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defaults, generationBody, referenceSlots, videoDurationSpec } from '../shared/catalog.js'
import type { GenerationInput, Job, Reference, Role, StudioModel } from '../shared/catalog.js'
import { groupModels, modelGroupKey } from '../shared/model-groups.js'
import { selectModelRoute } from '../shared/model-selection.js'
import { creationDefaultsSchema, creationRequestSchema, creationScopeSchema, initialCreationDefaults } from '../shared/creation.js'
import type { CreationDefaults } from '../shared/creation.js'
import { atomicJson } from './storage.js'
import { StudioError } from './service.js'
import type { StudioBackend } from './service.js'
import { motionReferencePrompt, referenceFilename, requestsMotionReference } from './creation-references.js'
import type { CreationReference } from './creation-references.js'
import type { PreparedMotion } from './motion-reference.js'

export function creationId(sessionId: string, callId: string) {
  const hash = createHash('sha256').update(JSON.stringify([sessionId, callId])).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}
type Admission = { hash: string; input: GenerationInput }
export class CreationService {
  prepareMotionReference?: (scope: ReturnType<typeof creationScopeSchema.parse>, jobId?: string, signal?: AbortSignal) => Promise<PreparedMotion>
  private pending = new Map<string, Promise<Job>>()
  private settingsQueue: Promise<unknown> = Promise.resolve()
  constructor(readonly studio: StudioBackend) {}
  async settings(): Promise<CreationDefaults> {
    try { return creationDefaultsSchema.parse(JSON.parse(await readFile(resolve(this.studio.directory, 'creation-defaults.json'), 'utf8'))) }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ...initialCreationDefaults }; throw error }
  }
  async configure(payload: unknown) {
    const changes = creationDefaultsSchema.partial().parse(payload)
    const operation = this.settingsQueue.catch(() => {}).then(async () => {
      const previous = await this.settings(), catalog = await this.catalog()
      const next = { ...previous, ...changes }
      for (const kind of ['image', 'video'] as const) {
        if (next[kind] !== previous[kind] && !catalog.models.some(model => model.key === next[kind] && model.kind === kind && model.textGeneration)) throw new StudioError('studio/model-unavailable')
      }
      await atomicJson(resolve(this.studio.directory, 'creation-defaults.json'), next)
      return next
    })
    this.settingsQueue = operation
    return operation
  }
  async catalog() {
    const { providers } = await this.studio.listProviders()
    return { defaults: await this.settings(), models: groupModels(providers.filter(state => state.online).flatMap(state => state.models))
      .filter(group => group.kind !== 'audio').map(group => ({
        key: group.key, name: group.name, kind: group.kind,
        textGeneration: group.models.some(model => !model.requiredReference),
        modes: [...new Set(group.models.map(model => model.mode))],
        specifications: group.models.map(model => ({ modelKey: model.key, mode: model.mode, params: model.params, quantities: model.quantities,
          roles: model.roles, referenceLimits: model.referenceLimits, referenceTools: model.referenceTools, maxReferences: model.maxReferences,
          ...(model.kind === 'video' ? { generationDuration: videoDurationSpec(model) } : {}) })),
      })) }
  }
  async read(payload: unknown) {
    const scope = creationScopeSchema.parse(payload)
    return { job: await this.studio.job({ sessionId: scope.sessionId, id: creationId(scope.sessionId, scope.callId) }) }
  }
  async submit(payload: unknown, scopePayload: unknown, signal?: AbortSignal, attachments: CreationReference[] = []): Promise<Job> {
    signal?.throwIfAborted()
    const args = creationRequestSchema.parse(payload), scope = creationScopeSchema.parse(scopePayload)
    const id = creationId(scope.sessionId, scope.callId)
    const previous = this.pending.get(id)
    if (previous) { await previous; return this.submit(payload, scopePayload, signal, attachments) }
    const operation = this.admit(args, scope, id, signal, attachments).finally(() => this.pending.delete(id))
    this.pending.set(id, operation)
    return operation
  }
  private async admit(args: ReturnType<typeof creationRequestSchema.parse>, scope: ReturnType<typeof creationScopeSchema.parse>, id: string, signal: AbortSignal | undefined, attachments: CreationReference[]) {
    const mediaRefs = args.kind === 'video' ? [...attachments] : []
    const hash = createHash('sha256').update(JSON.stringify(mediaRefs.length ? { args, references: mediaRefs.map(({ read, ...ref }) => ref) } : args)).digest('hex')
    const path = resolve(this.studio.directory, 'creations', `${id}.json`)
    let saved: Admission | undefined
    try { saved = JSON.parse(await readFile(path, 'utf8')) } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    if (saved) {
      if (saved.hash !== hash) throw new StudioError('studio/idempotency-conflict')
      signal?.throwIfAborted()
      return this.studio.submit(saved.input, true)
    }
    const motion = args.kind === 'video' && (args.motionReference === true || args.previsId || mediaRefs.some(ref => ref.previs) || requestsMotionReference(args.prompt))
    if (motion && !mediaRefs.some(ref => ref.type === 'video') && this.prepareMotionReference) {
      const prepared = await this.prepareMotionReference(scope, args.previsId, signal)
      for (const [key, value] of Object.entries(prepared.params)) {
        if (args.params[key] !== undefined && args.params[key] !== value) throw new StudioError('studio/parameter-invalid', 400, true,
          { response: '请求的视频时长或画幅与选中的白模预演不一致，任务未提交。请先修改预演，或使用它的原始时长和画幅。' })
      }
      args = { ...args, params: { ...prepared.params, ...args.params } }
      mediaRefs.push(prepared.reference)
    }
    if (motion && !mediaRefs.some(ref => ref.type === 'video')) throw new StudioError('studio/video-required', 400, true,
      { response: '白模运动参考视频未附在本次消息中。请重新附上完整视频后生成，不能用文字或关键帧代替。' })
    const { providers } = await this.studio.listProviders(), settings = await this.settings()
    const source = args.sourceId ? await this.studio.job({ sessionId: scope.sessionId, id: args.sourceId }) : undefined
    if (args.sourceId && (!source || !['completed', 'succeeded'].includes(source.status) || source.results[args.sourceIndex]?.type !== 'image')) throw new StudioError('studio/reference-unavailable')
    const groups = groupModels(providers.flatMap(state => state.models)).filter(group => group.kind === args.kind)
    const sourceGroup = source?.kind === args.kind ? groups.find(group => group.models.some(model => model.key === source.modelKey)) : undefined
    if (source?.kind === args.kind && !args.model && !sourceGroup) throw new StudioError('studio/model-unavailable')
    const requested = args.model || sourceGroup?.key || settings[args.kind]
    const normalized = requested.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '')
    const exactRoute = groups.flatMap(group => group.models).find(model => model.key === requested)
    const group = groups.find(group => group.key === requested || group.models.some(model => model.key === requested || modelGroupKey({ ...model, name: requested }) === group.key)
      || group.name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '') === normalized)
    if (!group) throw new StudioError('studio/model-unavailable')
    const candidates = group.models.filter(model => !exactRoute || model.key === exactRoute.key).filter(model => args.kind === 'video' && mediaRefs.length ? referenceRoles(model, mediaRefs, Boolean(source)) !== undefined : source
      ? args.kind === 'image' ? model.supportsContinuation && (model.provider !== 'leostudio' || source.provider === 'leostudio') : model.roles.includes('start') || model.roles.includes('image')
      : !model.requiredReference)
    const requestedParams: GenerationInput['params'] = { n: 1, ...args.params }
    const compatible = candidates.filter(model => {
      const values = defaults(model, requestedParams)
      return Object.entries(requestedParams).every(([key, value]) => values[key] === value)
    })
    if (candidates.length && !compatible.length) {
      const durations = candidates.map(model => videoDurationSpec(model, requestedParams))
      if (args.kind === 'video' && durations.every(spec => spec && requestedParams[spec.field] !== undefined && !spec.values.includes(requestedParams[spec.field]))) {
        const choices = [...new Set(durations.map(spec => spec!.label))].join('; ')
        throw new StudioError('studio/duration-unsupported', 400, true, { response:
          `${group.name} 单次生成支持 ${choices} 秒（当前分辨率），本次任务未提交。短镜头可从合规时长素材中剪取；超长成片需先规划分段、衔接与剪辑。` })
      }
      throw new StudioError('studio/parameter-invalid')
    }
    const model = selectModelRoute(compatible, providers, { preferredKey: source?.modelKey })
    if (!model) throw new StudioError(source || mediaRefs.length ? 'studio/reference-unsupported' : 'studio/model-unavailable', 400, true,
      motion ? { response: '当前模型没有可用的完整白模视频参考通道，或不支持所附图片与视频的组合。任务未提交，未改用文字近似生成；请选择支持这些参考素材的模型。' } : undefined)
    // Explicit specifications are validated, never silently changed into a different paid request.
    const params = { ...defaults(model, requestedParams), ...requestedParams }
    const references: Reference[] = []
    const continuation = source && args.kind === 'image' ? { id: source.id, index: args.sourceIndex } : undefined
    if (source && args.kind === 'video') {
      signal?.throwIfAborted()
      const media = await this.studio.media(new Request(`http://studio.local/api/uro/studio/media?id=${source.id}&index=${args.sourceIndex}`))
      const query = new URLSearchParams({ provider: model.provider, mode: model.mode, role: mediaRefs.length ? 'image' : model.roles.includes('start') ? 'start' : 'image', name: referenceFilename('previous-image', media.headers.get('content-type') || '') })
      references.push(await this.studio.upload(new Request(`http://studio.local/upload?${query}`, { method: 'POST', headers: media.headers, body: await media.arrayBuffer(), signal })))
    }
    const roles = referenceRoles(model, mediaRefs, Boolean(source)) || []
    for (const [index, ref] of mediaRefs.entries()) {
      signal?.throwIfAborted()
      const query = new URLSearchParams({ provider: model.provider, mode: model.mode, role: roles[index], name: referenceFilename(ref.name, ref.mime) })
      if (references[0]?.accountId) query.set('accountId', references[0].accountId)
      const bytes = await ref.read(signal)
      references.push(await this.studio.upload(new Request(`http://studio.local/upload?${query}`, {
        method: 'POST', headers: { 'Content-Type': ref.mime }, body: Buffer.from(bytes), signal,
      })))
    }
    const input: GenerationInput = { requestId: id, sessionId: scope.sessionId, provider: model.provider, model: model.id, mode: model.mode,
      prompt: motion ? motionReferencePrompt(args.prompt) : args.prompt, params, references, ...(continuation ? { continuation } : {}) }
    if (!continuation) generationBody(model, input)
    const quote = await this.studio.estimate(input)
    input.priceToken = quote.priceToken
    signal?.throwIfAborted()
    await mkdir(resolve(this.studio.directory, 'creations'), { recursive: true, mode: 0o700 })
    await atomicJson(path, { hash, input } satisfies Admission)
    return this.studio.submit(input, true)
  }
}

function referenceRoles(model: StudioModel, attachments: CreationReference[], source: boolean): Role[] | undefined {
  const refs: Pick<Reference, 'role' | 'type'>[] = source ? [{ role: 'image', type: 'image' }] : [], roles: Role[] = []
  if (source && referenceSlots(model, [], 'image') < 1) return undefined
  for (const ref of attachments) {
    const role: Role = ref.type === 'video' ? 'video' : model.roles.includes('image') ? 'image' : 'start'
    if (referenceSlots(model, refs, role) < 1) return undefined
    refs.push({ role, type: ref.type }); roles.push(role)
  }
  return roles
}

export function creationSummary(job: Job) {
  const submission = job.remoteId || ['completed', 'succeeded'].includes(job.status) && job.results.length ? 'confirmed'
    : job.status === 'failed' ? 'rejected' : job.status === 'unknown' ? 'unconfirmed' : 'pending'
  return { id: job.id, kind: job.kind, model: job.model, status: job.status, prompt: job.prompt, params: job.params,
    userPrice: job.userPrice, error: job.error, errorDetails: job.errorDetails, results: job.results.map(result => ({ type: result.type, index: result.index })),
    submission, inlineDisplay: true }
}
