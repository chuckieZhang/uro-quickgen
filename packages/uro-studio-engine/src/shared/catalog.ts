import { nativeModels } from './native-catalog.js'
import { dishuiBody } from './dishui.js'

export const providers = [
  { id: 'capcut', name: 'CapCut', baseUrl: 'https://xds.studio/capcut', upload: 'raw' },
  { id: 'flova', name: 'Flova', baseUrl: 'https://xds.studio/flova', upload: 'multipart' },
  { id: 'higgs', name: 'Higgs', baseUrl: 'https://xds.studio/higgs', upload: 'none' },
  { id: 'akool', name: 'Akool', baseUrl: 'https://xds.studio/akool', upload: 'akool' },
  { id: 'dropshot', name: 'Dropshot', baseUrl: 'https://xds.studio/dropshot', upload: 'multipart' },
  { id: 'sunra', name: 'Sunra', baseUrl: 'https://xds.studio/sunra', upload: 'multipart' },
  { id: 'leostudio', name: 'LeoStudio', baseUrl: 'https://leostudio.invalid', upload: 'none' },
  { id: '11labs', name: '11labs', baseUrl: 'https://studio.onesyn.ai/11labs', upload: 'none' },
  { id: 'dzine', name: 'Dzine', baseUrl: 'https://xds.studio/dzine', upload: 'none' },
  { id: 'morphic', name: 'Morphic', baseUrl: 'https://xds.studio/morphic', upload: 'raw' },
  { id: 'openart', name: 'OpenArt', baseUrl: 'https://xds.studio/openart', upload: 'openart' },
  { id: 'creative-fabrica', name: 'Creative Fabrica', baseUrl: '', upload: 'none' },
  { id: 'dreamface', name: 'Dreamface', baseUrl: '', upload: 'akool' },
  { id: 'miora', name: 'Miora', baseUrl: 'https://xds.studio/miora', upload: 'raw' },
  { id: 'dishui', name: '滴水智枢', baseUrl: 'https://www.dishuimodelcenter.com/gateway/ai-service/v1', upload: 'none' },
] as const
// Direct OneSyn access is opt-in. The shared Hub keeps its own provider list.
export const oneSynProviders = [
  { id: 's1', name: 'OneSyn S1', baseUrl: 'https://synscale.onesyn.ai/s1' },
  { id: 's2', name: 'OneSyn S2', baseUrl: 'https://synscale.onesyn.ai/s2' },
] as const
export type OneSynId = typeof oneSynProviders[number]['id']
export type ProviderId = typeof providers[number]['id'] | OneSynId
export const isOneSyn = (id: ProviderId): id is OneSynId => id === 's1' || id === 's2'
export type MediaKind = 'image' | 'video' | 'audio'
export type Role = 'start' | 'end' | 'image' | 'video' | 'audio'
export type Value = string | number | boolean
export interface Parameter {
  enum?: Value[]; default?: Value; min?: number; max?: number; maxLength?: number; minLength?: number
  type?: string; required?: boolean; fixed?: boolean; maxItems?: number
  configs?: { value: Value; label?: string; durationList?: number[] }[]
}
export interface ReferenceTool {
  minCount: number; maxCount: number; allowMixed?: boolean; imageMaxWhenVideoPresent?: number
  media: { type: MediaKind; formats?: string[]; maxCount?: number; maxBytes?: number; maxTotalDurationSeconds?: number }[]
}
export interface StudioModel {
  id: string; key: string; name: string; provider: ProviderId; mode: string; kind: MediaKind
  params: Record<string, Parameter>; quantities: number[]; roles: Role[]; requiredReference: boolean
  referenceLimits?: Record<string, number | boolean | string>; referenceTools?: ReferenceTool[]
  maxReferences: number; estimatedCost?: number
  supportsContinuation?: boolean
  native?: { formId?: string; mappings?: Record<string, string>; media?: { name: string; types: MediaKind[]; min: number; max: number | null; multiple: boolean }[]; variant?: string; outputType?: string; outputBatchSize?: number }
}
export interface ProviderState {
  id: ProviderId; name: string; baseUrl: string; configured: boolean; online: boolean
  models: StudioModel[]; error?: string; errorDetails?: string; ready?: number; credits?: number | null
}
export interface Reference {
  id: string; provider: ProviderId; role: Role; type: MediaKind; name: string; mime: string; size: number
  value: string; accountId?: string; metadata?: Record<string, number | boolean>
}
export interface GenerationInput {
  requestId: string; sessionId: string; provider: ProviderId; model: string; mode: string; prompt: string
  params: Record<string, Value>; references: Reference[]
  continuation?: { id: string; index: number }
  priceToken?: string
}
export interface Quote { credits: number | null; estimated: boolean; source?: 'fixed' | 'unavailable' | 'cost'; priceToken?: string; revision?: number; cost?: import('./billing.js').CostQuote }
export interface Job {
  id: string; provider: ProviderId; remoteId?: string; sessionId: string; model: string; kind: MediaKind
  prompt: string; createdAt: string; status: string; progress?: number; error?: string; errorDetails?: string
  localQueue?: { ahead: number; retryAt?: number }
  queueReleasedAt?: number
  results: { type: MediaKind; index: number; url?: string }[]
  params?: Record<string, Value>; modelKey?: string; continuation?: { id: string; index: number }
  userPrice?: import('./billing.js').PriceSnapshot
}
export const terminal = (status: string) => ['completed', 'succeeded', 'failed', 'cancelled', 'canceled', 'unknown'].includes(status)
export const pollable = (job: Pick<Job, 'status' | 'remoteId'>) => !terminal(job.status) || job.status === 'unknown' && Boolean(job.remoteId)

export function normalizeModels(provider: ProviderId, data: unknown): StudioModel[] {
  const rows = data && typeof data === 'object' ? ((data as any).models ?? (data as any).data) : []
  if (!Array.isArray(rows)) return []
  return nativeModels(provider, rows).flatMap((raw: any) => {
    if (!raw || typeof raw !== 'object') return []
    const leo = provider === 'leostudio'
    const id = leo ? raw.model_id || raw.id : raw.id
    const mode = leo ? 'image' : raw.mode || raw.type
    if (typeof id !== 'string' || !['image', 'video', 'audio', 'image_edit', 'image_video', 'video_video', 'reference_video'].includes(mode)) return []
    const kind = mode === 'audio' ? 'audio' : mode === 'image' || mode === 'image_edit' ? 'image' : 'video'
    const params: Record<string, Parameter> = leo ? {
      size: { enum: ['1024x1024', '1024x768', '768x1024'], default: '1024x1024' }, prompt: { maxLength: 5000 },
    } : raw.params || {}
    if (leo && ['GPT_IMAGE_1', 'GPT_IMAGE_2'].includes(String(raw.sd_version).toUpperCase())) {
      params.quality = { enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW' }
    }
    const roles: Role[] = [], limits = raw.reference_limits, tools: ReferenceTool[] = raw.reference_tools || []
    if (['capcut', 'morphic', 'miora', 'dishui'].includes(provider) && limits) {
      if (kind === 'video' && limits.supports_first_frame) roles.push('start')
      if (kind === 'video' && limits.supports_last_frame) roles.push('end')
      if (limits.supports_reference_images) roles.push('image')
      if (limits.supports_reference_videos) roles.push('video')
      if (limits.supports_reference_audios && provider !== 'morphic') roles.push('audio')
    } else if (provider === 'dreamface') {
      if (mode === 'image_edit') roles.push('image')
      if (mode === 'image_video') { roles.push('start'); if (raw.supports_last_frame) roles.push('end') }
    } else if (provider === 'openart') {
      for (const field of raw.native.media) {
        if (field.name === 'startFrame') roles.push('start')
        else if (field.name === 'endFrame') roles.push('end')
        else if (field.name === 'visualReferences') roles.push(...field.types)
        else if (field.name === 'audioReference') roles.push('audio')
        else if (field.name === 'videoReference') roles.push('video')
      }
    } else if (provider === 'akool' && !['image', 'video'].includes(mode)) {
      if (mode === 'image_video' && (params.image || params.first_frame)) roles.push('start')
      if (roles.includes('start') && raw.supports_last_frame) roles.push('end')
      if (params.images || params.source_images || (kind === 'image' && params.image)) roles.push('image')
      if (params.videos || params.video) roles.push('video')
      if (params.audios || params.audio) roles.push('audio')
    } else if (['flova', 'dropshot', 'sunra'].includes(provider)) {
      const media = tools.flatMap(tool => tool.media || []).map(item => item.type)
      if (media.includes('image')) {
        if (provider === 'sunra' && kind === 'video' && raw.capabilities?.includes('image-to-video')) roles.push('start')
        if (provider === 'sunra' && roles.includes('start') && raw.supports_last_frame) roles.push('end')
        roles.push('image')
      }
      if (media.includes('video')) roles.push('video')
      if (media.includes('audio')) roles.push('audio')
    }
    return [{
      id, key: `${provider}:${mode}:${id}`, provider, name: String(raw.name || id), mode, kind, params,
      quantities: leo ? [1] : (raw.quantities || [{ value: 1 }]).map((q: any) => q.value).filter((n: unknown) => Number.isInteger(n) && Number(n) > 0),
      roles: [...new Set(roles)], requiredReference: Boolean(raw.required_reference) || ['image_edit', 'image_video', 'video_video', 'reference_video'].includes(mode) || Boolean(raw.native?.media?.some((field: any) => field.min > 0)) || Boolean(limits?.min_images > 0 || limits?.min_videos > 0),
      referenceLimits: limits, referenceTools: tools,
      maxReferences: roles.length ? Math.min(50, limits?.max_total || Math.max(raw.supports_last_frame ? 2 : 1, ...tools.map(t => t.maxCount), ...Object.values(params).map(p => p.maxItems || 1), ...(raw.native?.media || []).map((f: any) => f.max ?? 30))) : 0,
      estimatedCost: typeof raw.estimated_cost === 'number' ? raw.estimated_cost : undefined,
      supportsContinuation: kind === 'image' && (leo ? Boolean(params.quality) : roles.includes('image')),
      ...(raw.native ? { native: raw.native } : {}),
    } satisfies StudioModel]
  })
}

export function options(model: StudioModel, field: string, values: Record<string, Value> = {}): Value[] {
  const parameter = model.params[field]
  if (!parameter) return []
  if (parameter.type === 'boolean' || typeof parameter.default === 'boolean') return [true, false]
  if (field === 'duration' || field === 'video_length') {
    const dependent = model.params.resolution?.configs?.find(c => c.value === values.resolution)?.durationList
    if (dependent?.length) return dependent
  }
  if (parameter.enum?.length) return parameter.enum.filter(v => v !== 'custom')
  if (parameter.configs?.length) return parameter.configs.map(c => c.value).filter(v => v !== 'custom')
  if (Number.isInteger(parameter.min) && Number.isInteger(parameter.max) && parameter.max! - parameter.min! <= 120)
    return Array.from({ length: parameter.max! - parameter.min! + 1 }, (_, i) => parameter.min! + i)
  return parameter.default === undefined ? [] : [parameter.default]
}

export function defaults(model: StudioModel, current: Record<string, Value> = {}): Record<string, Value> {
  const result: Record<string, Value> = { n: model.quantities.includes(Number(current.n)) ? Number(current.n) : model.quantities[0] || 1 }
  for (const field of ['aspect_ratio', 'resolution', 'quality', 'size', 'duration', 'video_length', 'generate_audio']) {
    const parameter = model.params[field]
    if (!parameter) continue
    const allowed = options(model, field, result)
    const value = parameter.fixed ? parameter.default : allowed.includes(current[field]) ? current[field]
      : allowed.includes(parameter.default!) ? parameter.default : allowed[0] ?? parameter.default
    if (value !== undefined) result[field] = value
  }
  return result
}

export function videoDurationSpec(model: StudioModel, params: Record<string, Value> = {}) {
  const field = model.params.duration ? 'duration' : model.params.video_length ? 'video_length' : undefined
  if (!field) return undefined
  const parameter = model.params[field], selected = defaults(model, params)
  const values = options(model, field, selected).filter(value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '')
    && Number.isFinite(Number(value)) && Number(value) > 0 && (!parameter.fixed || value === parameter.default))
  if (!values.length) return undefined
  const seconds = [...new Set(values.map(Number))].sort((a, b) => a - b)
  const consecutive = seconds.length > 2 && seconds.every((value, index) => index === 0 || value - seconds[index - 1] === 1)
  return { field, values, seconds, label: consecutive ? `${seconds[0]}-${seconds.at(-1)}` : seconds.join(' / ') }
}

export function validateReferences(model: StudioModel, refs: Reference[]): void {
  if (refs.some(r => r.provider !== model.provider || !model.roles.includes(r.role))) throw new Error('studio/reference-unsupported')
  if (model.requiredReference && !refs.length) throw new Error('studio/reference-required')
  if (refs.length > model.maxReferences && !(refs.length === 2 && refs.every(r => ['start', 'end'].includes(r.role)))) throw new Error('studio/reference-limit')
  const frames = refs.some(r => r.role === 'start' || r.role === 'end')
  if (frames && refs.some(r => !['start', 'end'].includes(r.role))) throw new Error('studio/reference-mixed')
  if (refs.some(r => r.role === 'end') && !refs.some(r => r.role === 'start')) throw new Error('studio/start-required')
  if (['start', 'end'].some(role => refs.filter(r => r.role === role).length > 1)) throw new Error('studio/reference-limit')
  if (model.referenceLimits?.requires_visual_reference && refs.some(r => r.type === 'audio') && !refs.some(r => r.type !== 'audio')) throw new Error('studio/visual-required')
  if (model.mode === 'video_video' && !refs.some(r => r.type === 'video')) throw new Error('studio/video-required')
  if (isOneSyn(model.provider)) {
    const maxBytes = model.referenceLimits?.max_total_image_bytes
    if (typeof maxBytes === 'number' && refs.reduce((sum, ref) => sum + (ref.type === 'image' ? ref.size : 0), 0) > maxBytes)
      throw new Error('studio/file-too-large')
    for (const [index, ref] of refs.entries()) {
      if (ref.type !== (ref.role === 'start' || ref.role === 'end' ? 'image' : ref.role)) throw new Error('studio/reference-invalid')
      if (!referenceSlots(model, refs.slice(0, index), ref.role)) throw new Error('studio/reference-limit')
      if (ref.type === 'video' && model.referenceLimits?.max_video_duration_ms) {
        const duration = Number(ref.metadata?.duration) * 1000
        if (ref.mime !== 'video/mp4' || !(duration > 0 && duration <= Number(model.referenceLimits.max_video_duration_ms))) throw new Error('studio/omni-video-limit')
      }
    }
    if (model.referenceLimits?.video_requires_image && refs.some(r => r.type === 'video') && !refs.some(r => r.type === 'image')) throw new Error('studio/omni-image-required')
  }
}

export function referenceSlots(model: StudioModel, refs: Pick<Reference, 'role' | 'type'>[], role: Role): number {
  if (!model.roles.includes(role)) return 0
  const frame = role === 'start' || role === 'end'
  if (isOneSyn(model.provider) && role === 'end' && !refs.some(r => r.role === 'start')) return 0
  if (refs.some(ref => (ref.role === 'start' || ref.role === 'end') !== frame)) return 0
  if (frame) return refs.some(ref => ref.role === role) ? 0 : 1
  const type = role === 'video' || role === 'audio' ? role : 'image'
  const count = refs.filter(ref => ref.type === type).length
  let remaining = model.maxReferences - refs.length
  const limit = model.referenceLimits?.[`max_${type}s`]
  if (typeof limit === 'number') remaining = Math.min(remaining, limit - count)
  if (model.referenceTools?.length) {
    const types = new Set([...refs.map(ref => ref.type), type])
    const capacity = model.referenceTools.map(tool => {
      if (!tool.allowMixed && types.size > 1) return 0
      if ([...types].some(kind => {
        const media = tool.media.find(item => item.type === kind)
        return !media || refs.filter(ref => ref.type === kind).length > (media.maxCount ?? tool.maxCount)
      })) return 0
      const media = tool.media.find(item => item.type === type)!
      let capacity = Math.min(tool.maxCount - refs.length, (media.maxCount ?? tool.maxCount) - count)
      if (types.has('video') && tool.imageMaxWhenVideoPresent !== undefined) {
        const images = refs.filter(ref => ref.type === 'image').length
        if (images > tool.imageMaxWhenVideoPresent) return 0
        if (type === 'image') capacity = Math.min(capacity, tool.imageMaxWhenVideoPresent - images)
      }
      return capacity
    })
    remaining = Math.min(remaining, Math.max(0, ...capacity))
  }
  return Math.max(0, remaining)
}

export function generationBody(model: StudioModel, input: GenerationInput): Record<string, unknown> {
  if (model.id !== input.model || model.provider !== input.provider || model.mode !== input.mode) throw new Error('studio/model-unavailable')
  const prompt = input.prompt.trim()
  const length = isOneSyn(model.provider) ? Array.from(prompt).length : prompt.length
  if (length < (model.params.prompt?.minLength || 1) || length > (model.params.prompt?.maxLength || 5000)) throw new Error('studio/prompt-invalid')
  validateReferences(model, input.references)
  const params = defaults(model, input.params)
  if (isOneSyn(model.provider) && model.kind === 'video' && !Number.isInteger(params.duration)) throw new Error('studio/parameter-invalid')
  if (isOneSyn(model.provider) && model.kind === 'video' && input.references.length) {
    const limits = model.referenceLimits
    const singleStart = input.references.length === 1 && input.references[0].role === 'start'
    if (typeof limits?.reference_resolutions === 'string' && !(singleStart && model.id === 'grok-imagine-video-1.5') &&
        !limits.reference_resolutions.split(',').includes(String(params.resolution))) throw new Error('studio/parameter-invalid')
    if (typeof limits?.max_reference_duration_seconds === 'number' && input.references.some(r => r.role === 'image') &&
        Number(params.duration) > limits.max_reference_duration_seconds) throw new Error('studio/parameter-invalid')
  }
  for (const [key, value] of Object.entries(input.params)) {
    if (!Object.hasOwn(params, key) || params[key] !== value) throw new Error('studio/parameter-invalid')
  }
  const body: Record<string, unknown> = { ...params, mode: model.mode, model: model.id, prompt }
  if (model.native?.outputBatchSize) {
    const batches = Number(params.n) / model.native.outputBatchSize
    if (!Number.isSafeInteger(batches) || batches < 1) throw new Error('studio/parameter-invalid')
    body.n = batches
  }
  const refs = input.references, byRole = (role: Role) => refs.filter(r => r.role === role).map(r => r.value)
  if (isOneSyn(model.provider)) return { ...body, references: refs }
  if (model.provider === 'dishui') return dishuiBody(model, input, params)
  const accounts = [...new Set(refs.map(r => r.accountId).filter(Boolean))]
  if (accounts.length > 1) throw new Error('studio/account-mismatch')
  if (accounts[0]) body.account_id = accounts[0]
  if (model.provider === 'miora') {
    for (const role of ['image', 'video'] as const) {
      if (byRole(role).length > Number(model.referenceLimits?.[`max_${role}s`] || 0)) throw new Error('studio/reference-limit')
    }
    if (new Set(refs.map(ref => ref.value)).size !== refs.length) throw new Error('studio/reference-invalid')
    delete body.n
    delete body.quality
    return { ...body, mode: model.kind, references: refs.map(ref => ({ id: ref.value,
      role: ref.role === 'start' ? 'first_frame' : ref.role === 'end' ? 'last_frame' : ref.role })) }
  }
  if (model.provider === '11labs') return { modality: model.kind, model_id: model.id, prompt,
    ...Object.fromEntries(Object.entries(params).filter(([key]) => key !== 'n').map(([key, value]) => [key === 'duration' ? 'duration_secs' : key, value])) }
  if (model.provider === 'dzine') return { requestId: input.requestId, model: model.id, mode: 'image', prompt, ratio: params.aspect_ratio, outputs: params.n }
  if (model.provider === 'creative-fabrica') return { mediaType: model.kind, model: model.id, prompt, count: params.n,
    aspectRatio: params.aspect_ratio, resolution: params.resolution, duration: params.duration, outputType: model.native?.outputType }
  if (model.provider === 'openart') {
    const native = model.native!, values: Record<string, unknown> = { prompt, ...(native.variant ? { variant: native.variant } : {}) }
    for (const [key, value] of Object.entries(params)) if (native.mappings?.[key]) values[native.mappings[key]] = value
    for (const field of native.media || []) {
      const selected = refs.filter(ref => field.name === 'startFrame' ? ref.role === 'start' : field.name === 'endFrame' ? ref.role === 'end'
        : field.name === 'visualReferences' ? !['start', 'end'].includes(ref.role) && field.types.includes(ref.type)
        : field.name === 'audioReference' ? ref.role === 'audio' : field.name === 'videoReference' && ref.role === 'video')
      if (selected.length < field.min || field.max != null && selected.length > field.max) throw new Error('studio/reference-limit')
      if (selected.length) values[field.name] = field.multiple ? selected.map(ref => ({ assetId: ref.value })) : { assetId: selected[0].value }
    }
    return { formId: native.formId, values, ...(accounts[0] ? { accountId: accounts[0] } : {}) }
  }
  if (['capcut', 'morphic'].includes(model.provider)) {
    if (model.provider === 'morphic' && model.native?.mappings?.quality) {
      body[model.native.mappings.quality] = body.quality
      delete body.quality
    }
    if (byRole('start')[0]) body.first_frame_image = byRole('start')[0]
    if (byRole('end')[0]) body.end_frame_image = byRole('end')[0]
    for (const [role, field] of [['image', 'reference_images'], ['video', 'reference_videos'], ['audio', 'reference_audios']] as const)
      if (byRole(role).length) body[field] = byRole(role)
  } else if (model.provider === 'dreamface') {
    const images = [...byRole('start'), ...byRole('image')]
    if (images.length) body.source_images = images
    if (byRole('end')[0]) body.last_image_url = byRole('end')[0]
  } else if (model.provider === 'akool') {
    if (byRole('start')[0]) body.start_frame_url = byRole('start')[0]
    if (byRole('end')[0]) body.last_image_url = byRole('end')[0]
    for (const [role, field] of [['image', 'source_images'], ['video', 'video_urls'], ['audio', 'audio_urls']] as const) {
      if (byRole(role).length) body[field] = byRole(role)
      if (role !== 'image' && byRole(role).length) body[`${role}_durations`] = refs.filter(r => r.role === role).map(r => r.metadata?.duration)
    }
  } else if (refs.length) {
    body.references = [...refs].sort((a, b) => (a.role === 'start' ? -1 : a.role === 'end' ? 0 : 1) - (b.role === 'start' ? -1 : b.role === 'end' ? 0 : 1)).map(r => ({
      resource_id: r.value, type: r.type, account_id: r.accountId, name: r.name, mime: r.mime, size: r.size, metadata: r.metadata,
    }))
    if (model.provider === 'sunra') body.reference_mode = refs.some(r => r.role === 'start') ? 'frames' : 'auto'
  }
  if (model.provider === 'leostudio') delete body.mode
  return body
}
