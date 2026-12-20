import type { GenerationInput, StudioModel } from './catalog.js'

export const dishuiCatalogPath = '/api/v1/models?keyword=seedance&page=0&size=100'

// Model IDs and published resolutions come from the marketplace; ranges follow its Seedance documentation.
export function dishuiModels(rows: any[]): any[] {
  return rows.flatMap(row => {
    if (row.category !== 'video-generation' || typeof row.modelCode !== 'string') return []
    const match = row.modelCode.match(/(?:^|-)seedance[- ]?2[.-]([05])(?:-(fast|\d{6,8}))?$/i)
    const version = match?.[1], fast = match?.[2]?.toLowerCase() === 'fast'
    if (!version) return []
    const supported = version === '5' || fast ? ['480p', '720p', '1080p'] : ['480p', '720p', '1080p', '4k']
    const published = (row.suppliers || []).flatMap((supplier: any) => supplier.prices || [])
      .map((price: any) => String(price.outputResolution || '').toLowerCase())
    const resolutions = supported.filter(value => published.includes(value))
    return [{ id: row.modelCode, name: `Seedance 2.${version}${fast ? ' Fast' : ''}`, mode: 'video', quantities: [{ value: 1 }],
      params: { prompt: { maxLength: 5000 }, duration: { min: 4, max: version === '5' ? 30 : 15, default: 5 },
        resolution: { enum: resolutions.length ? resolutions : supported, default: '720p' },
        aspect_ratio: { enum: ['16:9', '9:16', '1:1', ...(version === '5' ? ['adaptive'] : [])], default: '16:9' },
        generate_audio: { type: 'boolean', default: false } },
      reference_limits: { supports_first_frame: true, supports_last_frame: true, supports_reference_images: true,
        supports_reference_videos: true, supports_reference_audios: true, requires_visual_reference: true, max_total: version === '5' ? 50 : 12 },
    }]
  })
}

export function dishuiBody(model: StudioModel, input: GenerationInput, params: Record<string, unknown>) {
  const roles = { start: 'first_frame', end: 'last_frame', image: 'reference_image', video: 'reference_video', audio: 'reference_audio' }
  const content: Record<string, unknown>[] = [{ type: 'text', text: input.prompt.trim() }]
  for (const ref of input.references) {
    const expected = ref.role === 'audio' ? 'audio' : ref.role === 'video' ? 'video' : 'image'
    if (ref.type !== expected) throw new Error('studio/reference-invalid')
    let url: URL
    try { url = new URL(ref.value) } catch { throw new Error('studio/url-invalid') }
    if (url.protocol !== 'https:' || url.username || url.password || /^\d|\[|:/.test(url.hostname)
      || !url.hostname.includes('.') || /(^|\.)(localhost|local|internal)$/.test(url.hostname)) throw new Error('studio/url-invalid')
    const type = `${expected}_url`
    content.push({ type, [type]: { url: url.href }, role: roles[ref.role] })
  }
  // Seedance 2.5 keyframe tasks derive their output ratio from the first image.
  const followsFirstFrame = /seedance[- ]?2[.-]5(?:-|$)/i.test(model.id) && input.references.some(ref => ref.role === 'start')
  return { model: model.id, content, duration: params.duration, resolution: params.resolution,
    ratio: followsFirstFrame ? 'adaptive' : params.aspect_ratio, generate_audio: params.generate_audio, watermark: false }
}

export function dishuiJob(data: any) {
  const raw = data?.task || data
  if (!raw || typeof raw !== 'object') throw new Error('studio/invalid-response')
  const status = raw.status === 'running' ? 'generating' : raw.status || 'queued'
  const url = raw.content?.video_url || raw.content?.url
  const error = raw.error || (status === 'failed' ? { ...raw, content: undefined } : undefined)
  return { ...raw, id: raw.id || raw.task_id, status, error,
    results: status === 'succeeded' && typeof url === 'string' ? [{ type: 'video', url }] : [],
    cost: null, cost_status: ['succeeded', 'failed', 'cancelled', 'canceled'].includes(status) ? 'unavailable' : 'pending' }
}
