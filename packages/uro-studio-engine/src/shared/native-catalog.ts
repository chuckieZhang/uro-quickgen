import type { Parameter, ProviderId } from './catalog.js'
import { dishuiModels } from './dishui.js'

const choices = (values: any[], fallback?: any): Parameter | undefined => Array.isArray(values) && values.length
  ? { enum: values, default: values.includes(fallback) ? fallback : values[0] } : undefined
const compact = (value: Record<string, any>) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined))

// Translate the catalog supplied by each Studio; model IDs and options stay upstream-owned.
export function nativeModels(provider: ProviderId, rows: any[]): any[] {
  if (provider === 'dishui') return dishuiModels(rows)
  if (provider === 'miora') return rows.filter(row => ['image', 'video'].includes(row.mode) && !row.compatibility_alias).map(row => {
    const p = row.params || {}, refs = row.references || {}
    const quality = row.mode === 'image' && /^gpt-image-/.test(row.id) ? row.id.match(/-(low|medium|high|xhigh|max|auto)$/)?.[1] : undefined
    const resolution = choices(p.resolutions, p.resolution)
    if (resolution) resolution.configs = resolution.enum!.map(value => ({ value,
      durationList: p.duration_by_resolution?.[String(value).toUpperCase()] || p.duration_by_resolution?.[String(value)] || p.durations }))
    return { ...row, name: quality ? String(row.name).replace(new RegExp(` ${quality}$`, 'i'), '') : row.name,
      mode: row.edit_only && row.mode === 'image' ? 'image_edit' : row.mode,
      required_reference: row.edit_only || row.mode === 'video' && row.capabilities?.supportsTextToVideo === false,
      params: compact({ prompt: { maxLength: p.prompt_limit || 10000 }, aspect_ratio: choices(p.aspect_ratios, p.aspect_ratio),
        resolution, quality: quality ? { enum: [quality], default: quality, fixed: true } : undefined,
        duration: row.mode === 'video' ? choices(p.durations, p.duration) : undefined,
        generate_audio: row.mode === 'video' && refs.audio ? { type: 'boolean', default: false } : undefined }),
      quantities: [{ value: 1 }], reference_limits: {
        supports_reference_images: refs.images > 0, supports_reference_videos: refs.videos > 0,
        supports_first_frame: Boolean(refs.first_frame), supports_last_frame: Boolean(refs.last_frame),
        max_images: refs.images || 0, max_videos: refs.videos || 0,
        max_total: Math.max((refs.images || 0) + (refs.videos || 0), Number(Boolean(refs.first_frame)) + Number(Boolean(refs.last_frame))),
      } }
  })
  if (provider === 'flova') return rows.map(row => {
    // Flova's native n counts tasks; Midjourney task history confirms four outputs per task.
    const batch = row.output_batch_size ?? (row.mode === 'image' && row.id === 'midjourney' ? 4 : 1)
    if (!Number.isSafeInteger(batch) || batch <= 1) return row
    return { ...row, quantities: (row.quantities || [{ value: 1 }]).map((quantity: any) => ({ ...quantity, value: quantity.value * batch })),
      native: { ...row.native, outputBatchSize: batch } }
  })
  if (provider === 'morphic') return rows.map(row => {
    const { image_quality, ...params } = row.params || {}
    if (image_quality) params.quality = image_quality
    if (params.generate_audio?.switchable === false) params.generate_audio = { ...params.generate_audio, fixed: true }
    return { ...row, name: row.model_name ? `${row.model_name}${row.model_mode ? ` (${row.model_mode})` : ''}`
      : String(row.name || row.id).replace(/\s*\u00b7\s*(?:\u6587\u751f\u56fe|\u53c2\u8003\u56fe|\u6587\u751f\u89c6\u9891|\u56fe\u751f\u89c6\u9891|\u53c2\u8003\u89c6\u9891)$/, ''),
      params, ...(image_quality ? { native: { mappings: { quality: 'image_quality' } } } : {}) }
  })
  if (provider === '11labs') return rows.filter(row => ['image', 'video'].includes(row.modality)).map(row => ({
    ...row, mode: row.modality, params: compact({
      prompt: { maxLength: 5000 }, aspect_ratio: choices(row.ratios), resolution: choices(row.resolutions),
      quality: choices(row.qualities), duration: choices(row.durations),
      generate_audio: row.modality === 'video' ? { type: 'boolean', default: true } : undefined,
    }), quantities: [{ value: 1 }],
  }))
  if (provider === 'dzine') return rows.map(row => ({
    ...row, mode: row.type, params: { prompt: { minLength: 4, maxLength: 4000 }, aspect_ratio: choices(row.ratios) },
    quantities: [{ value: row.outputs }], estimated_cost: row.estimatedCredits,
  }))
  if (provider === 'creative-fabrica') return rows.filter(row => row.proxyEnabled !== false).map(row => {
    const video = Boolean(row.videoGeneratorModel), inputs = row.catalog?.capabilities?.inputOptions || {}
    const params: Record<string, Parameter> = { prompt: { maxLength: 5000 } }
    for (const [native, canonical] of [['aspect_ratio', 'aspect_ratio'], ['resolution', 'resolution'], ['duration_seconds', 'duration']]) {
      const field = inputs[native]
      if (field?.stringType) params[canonical] = choices(field.stringType.allowedValues, field.stringType.defaultValue) || {}
      if (field?.integerType) params[canonical] = { min: Number(field.integerType.min), max: Number(field.integerType.max), default: Number(field.integerType.defaultValue) }
    }
    return { id: row.videoGeneratorModel || row.model, name: row.catalog?.publicModelName || row.catalog?.displayName,
      mode: video ? 'video' : 'image', params, quantities: (video ? [1] : [1, 2, 3, 4]).map(value => ({ value })),
      native: { outputType: row.outputType === 'OUTPUT_TYPE_VECTOR' ? 'vector' : row.outputType === 'OUTPUT_TYPE_TRANSPARENT_RASTER' ? 'transparent' : 'full' },
    }
  })
  if (provider !== 'openart') return rows
  return rows.filter(row => row.supported !== false && row.available !== false && Array.isArray(row.params) && row.params.some((p: any) => p.name === 'prompt')).flatMap(row => {
    const media = row.mediaFields || []
    if (media.some((field: any) => field.min > 0 && (!['visualReferences', 'startFrame', 'endFrame', 'audioReference', 'videoReference'].includes(field.name)
      || !field.types?.some((type: string) => ['image', 'video', 'audio'].includes(type))))) return []
    const mappings: Record<string, string> = { prompt: 'prompt', n: row.mode === 'video' ? 'videoCount' : 'imageCount' }
    for (const [canonical, names] of Object.entries({ aspect_ratio: ['aspectRatio'], resolution: ['resolution', 'resolutionTier'], quality: ['quality'], duration: ['duration', 'videoDuration', 'durationSeconds'], generate_audio: ['generateAudio', 'audio'] })) {
      const field = row.params.find((p: any) => names.includes(p.name))
      if (field) mappings[canonical] = field.name
    }
    const params: Record<string, Parameter> = {}
    for (const [canonical, name] of Object.entries(mappings)) {
      const field = row.params.find((p: any) => p.name === name)
      if (!field) continue
      params[canonical] = compact({ type: field.type, enum: field.enum, default: field.default, min: field.minimum, max: field.maximum, minLength: field.minLength, maxLength: field.maxLength })
    }
    params.prompt = { ...params.prompt, maxLength: Math.min(params.prompt?.maxLength || 2000, 2000) }
    const count = params.n
    const quantities = count?.enum || (Number.isInteger(count?.min) && Number.isInteger(count?.max) && count!.max! - count!.min! < 50
      ? Array.from({ length: count!.max! - count!.min! + 1 }, (_, i) => count!.min! + i) : [count?.default || 1])
    delete params.n
    const variant = row.params.find((p: any) => p.name === 'variant')
    const variants = variant?.enum?.length > 1 ? variant.enum : [undefined]
    return variants.map((value: string | undefined) => ({
      id: value ? `${row.id}#${encodeURIComponent(value)}` : row.id, name: value ? `${row.name} ${value}` : row.name,
      mode: row.inputMode === 'image2video' ? 'image_video' : row.mode,
      params, quantities: quantities.map((value: any) => ({ value })),
      reference_tools: media.filter((f: any) => f.name === 'visualReferences').map((f: any) => ({ minCount: f.min, maxCount: Math.min(f.max ?? 30, 50), allowMixed: true, media: f.types.map((type: string) => ({ type })) })),
      native: { formId: row.id, mappings, media, ...(value ? { variant: value } : {}) },
    }))
  })
}
