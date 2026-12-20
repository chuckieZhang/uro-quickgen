import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { z } from 'zod'
import type { Job, OneSynId, Reference, Role, StudioModel } from '../shared/catalog.js'
import { oneSynProviders } from '../shared/catalog.js'
import { fetchPublicMedia } from './public-media.js'

const routes = {
  s1: {
    'doubao-seedance-2-5-260628': 'Seedance 2.5',
    'doubao-seedance-2-5-flash-261115': 'Seedance 2.5 Flash',
    'doubao-seedance-2-0-260128': 'Seedance 2.0',
    'doubao-seedance-2-0-fast-260128': 'Seedance 2.0 Fast',
    'doubao-seedance-2-0-mini-260615': 'Seedance 2.0 Mini',
    'wan3.0-video': 'Wan 3.0 Video',
    'wan3.0-video-prime': 'Wan 3.0 Video Prime',
    'happywan': 'HappyWan',
    'doubao-seedream-5-5-261028': 'Seedream 5.5',
    'doubao-seedream-5-0-pro-260628': 'Seedream 5.0 Pro',
    'doubao-seedream-5-0-flash-260915': 'Seedream 5.0 Flash',
    'qwen-image-3.0': 'Qwen Image 3.0',
    'qwen-image-3.0-pro': 'Qwen Image 3.0 Pro',
  },
  s2: {
    'gpt-image-2.5-sunburst': 'GPT Image 2.5 Sunburst',
    'gpt-image-2': 'GPT Image 2',
    'gpt-image-2.5-flare': 'GPT Image 2.5 Flare',
    'gpt-image-2.6-flare': 'GPT Image 2.6 Flare',
    'gpt-image-2.6-sunburst': 'GPT Image 2.6 Sunburst',
    'gemini-3-pro-image': 'Gemini 3 Pro Image',
    'gemini-3.1-flash-image': 'Gemini 3.1 Flash Image',
    'gemini-nano-banana-2.1': 'Nano Banana 2.1',
    'gemini-nano-banana-3': 'Nano Banana 3',
    'tencent-mj-v8.2': 'Midjourney V8.2',
    'grok-imagine-image': 'Grok Imagine Image',
    'grok-imagine-image-2.0': 'Grok Imagine Image 2.0',
    'grok-imagine-video': 'Grok Imagine Video',
    'grok-imagine-video-1.5': 'Grok Imagine Video 1.5',
    'gemini-omni-1.1-flash': 'Gemini Omni 1.1 Flash',
    'gemini-omni-1.2-flash': 'Gemini Omni 1.2 Flash',
  },
}
const capability = z.object({
  model: z.string(), roles: z.array(z.string()).default([]), reference_types: z.array(z.string()).default([]),
  reference_modes: z.array(z.string()).optional(), resolutions: z.array(z.string()).optional(), aspect_ratios: z.array(z.string()).optional(),
  max_images: z.number().optional(), max_videos: z.number().optional(), max_audios: z.number().optional(),
  max_video_duration_ms: z.number().optional(), audio_requires_visual: z.boolean().optional(),
  max_total_image_bytes: z.number().optional(), max_reference_duration_seconds: z.number().optional(),
  reference_resolutions: z.array(z.string()).optional(),
  min_duration_seconds: z.number().optional(), max_duration_seconds: z.number().optional(),
})

export function oneSynModels(provider: OneSynId, catalog: unknown, capabilities: unknown): StudioModel[] {
  const ids = new Set(z.object({ data: z.array(z.object({ id: z.string() })) }).parse(catalog).data.map(row => row.id))
  const caps = z.object({ data: z.array(capability.catch({ model: '', roles: [], reference_types: [] })) }).safeParse(capabilities).data?.data || []
  return Object.entries(routes[provider]).filter(([id]) => ids.has(id)).map(([id, name]): StudioModel => {
    const seedance = id.startsWith('doubao-seedance'), wan = id.startsWith('wan') || id === 'happywan', grok = id.startsWith('grok-')
    const video = seedance || wan || id.includes('-video') || id.startsWith('gemini-omni-')
    const kind = video ? 'video' : 'image', cap = caps.find(row => row.model === id)
    const roles: Role[] = [], params: StudioModel['params'] = { prompt: { maxLength: 4000 } }
    const limits: NonNullable<StudioModel['referenceLimits']> = {}
    let maxReferences = 0
    if (!video) {
      const gpt = id.startsWith('gpt-'), seedream = id.startsWith('doubao-seedream')
      const sizes = seedream ? ['2048x2048', '2560x1440', '1440x2560'] : gpt ? ['1024x1024', '1536x1024', '1024x1536'] : ['1024x1024']
      params.size = { enum: sizes, default: sizes[0] }
      if (gpt) params.quality = { enum: ['low', 'medium', 'high'], default: 'medium' }
      roles.push('image')
      maxReferences = grok || id.startsWith('qwen-') ? 1 : 4
    } else {
      const resolutions = cap?.resolutions || (seedance ? ['480p', '720p', '1080p'] : grok || wan ? ['480p', '720p'] : ['720p'])
      params.resolution = { enum: resolutions, default: grok || wan ? '480p' : '720p' }
      if (!wan) params.aspect_ratio = { enum: cap?.aspect_ratios || ['16:9', '9:16', '1:1'], default: '16:9' }
      params.duration = { min: cap?.min_duration_seconds ?? (seedance ? 4 : 5),
        max: cap?.max_duration_seconds ?? (seedance ? id.includes('-2-5-') ? 30 : 15 : 5), default: 5 }
      if (seedance) params.generate_audio = { type: 'boolean', default: false }
      if (cap) {
        if (cap.roles.includes('first_frame')) roles.push('start')
        if (cap.roles.includes('last_frame')) roles.push('end')
        if (cap.roles.includes('reference')) {
          if (cap.reference_types.includes('image')) roles.push('image')
          if (cap.reference_types.includes('video')) roles.push('video')
          if (provider === 's1' && cap.reference_types.includes('audio')) roles.push('audio')
        }
        limits.max_images = cap.max_images ?? 1
        limits.max_videos = cap.max_videos ?? 0
        limits.max_audios = cap.max_audios ?? 0
        if (cap.audio_requires_visual) limits.requires_visual_reference = true
        if (cap.max_total_image_bytes) limits.max_total_image_bytes = cap.max_total_image_bytes
        if (cap.max_reference_duration_seconds) limits.max_reference_duration_seconds = cap.max_reference_duration_seconds
        if (cap.reference_resolutions?.length) limits.reference_resolutions = cap.reference_resolutions.join(',')
        if (provider === 's2' && roles.includes('video')) {
          limits.max_video_duration_ms = Math.min(cap.max_video_duration_ms ?? 3000, 3000)
          if (cap.reference_modes && !cap.reference_modes.includes('video')) limits.video_requires_image = true
        }
        maxReferences = Math.min(50, limits.max_images + limits.max_videos + limits.max_audios)
      }
    }
    return { id, name, key: `${provider}:${kind}:${id}`, provider, mode: kind, kind, params, roles, referenceLimits: limits,
      requiredReference: false, supportsContinuation: !video, maxReferences, quantities: [id === 'tencent-mj-v8.2' ? 4 : 1] }
  })
}

type Send = (path: string, options: RequestInit) => Promise<Response>
const remoteId = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/)
const formats = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/mpeg', 'audio/wav'])
const videoPath = '/api/v3/contents/generations/tasks'
const s2VideoPath = '/v1/videos/generations'
const imagePath = '/v1/images/generations'
const seedreamTasks = imagePath + '/tasks/'
const seedream = (job: Job) => job.provider === 's1' && job.kind === 'image' && job.modelKey?.startsWith('s1:image:doubao-seedream-')

export async function oneSynUpload(directory: string, provider: OneSynId, bytes: Buffer, mime: string, name: string, send: Send, video = false) {
  if (!formats.has(mime) || provider === 's2' && mime.startsWith('audio/')) throw new Error('studio/file-type')
  if (provider === 's2' && !video) {
    const form = new FormData()
    form.set('file', new Blob([new Uint8Array(bytes)], { type: mime }), name)
    const response = await send('/v1/media/files', { method: 'POST', body: form, signal: AbortSignal.timeout(90000) })
    return remoteId.parse((await response.json()).id)
  }
  // Drafts keep opaque local IDs. Video URLs are issued only at submission.
  const id = randomUUID(), path = resolve(directory, 'references')
  await mkdir(path, { recursive: true, mode: 0o700 })
  await writeFile(resolve(path, id), bytes, { mode: 0o600, flag: 'wx' })
  return id
}

async function localReference(directory: string, ref: Reference) {
  if (!formats.has(ref.mime) || !ref.mime.startsWith(ref.type + '/')) throw new Error('studio/file-type')
  const bytes = await readFile(resolve(directory, 'references', z.uuid().parse(ref.value))).catch(() => undefined)
  if (!bytes?.length || bytes.length !== ref.size) throw new Error('studio/reference-unavailable')
  return bytes
}

export type PublishVideoReference = (ref: Reference, bytes: Buffer) => Promise<string>
export async function oneSynRequest(directory: string, provider: OneSynId, body: Record<string, unknown>, publish?: PublishVideoReference) {
  const { model, prompt, n, size, quality, duration, resolution, aspect_ratio, generate_audio } = body
  const refs = body.references as Reference[]
  const image = body.mode === 'image'
  if (image && provider === 's1') {
    const urls = await Promise.all(refs.map(async ref => `data:${ref.mime};base64,${(await localReference(directory, ref)).toString('base64')}`))
    // S1 Seedream accepts one image per request and rejects even n: 1.
    return { path: imagePath, payload: { model, prompt, size, ...(String(model).startsWith('doubao-seedream-') ? {} : { n }), response_format: 'url',
      ...(urls.length ? { image: urls.length === 1 ? urls[0] : urls } : {}) } }
  }
  const urls: string[] = []
  if (!image) for (const ref of refs) {
    if (!publish) throw new Error('studio/video-upload-failed')
    const url = await publish(ref, await localReference(directory, ref))
    if (!url.startsWith('https://')) throw new Error('studio/video-upload-failed')
    urls.push(url)
  }
  if (provider === 's1' && !refs.length) {
    const content = [{ type: 'text', text: prompt }]
    if (String(model).includes('wan')) return { path: videoPath, payload: { model, content, duration, resolution: String(resolution).toUpperCase() } }
    return { path: videoPath, payload: { model, content, duration, resolution, generate_audio, ratio: aspect_ratio } }
  }
  const references = refs.length ? refs.map((ref, index) => ({
    type: ref.type, role: ref.role === 'start' ? 'first_frame' : ref.role === 'end' ? 'last_frame' : 'reference',
    ...(image ? { file_id: remoteId.parse(ref.value) } : { url: urls[index] }),
  })) : undefined
  if (image) return { path: references ? '/v1/images/edits' : imagePath,
    payload: { model, prompt, size, n, quality: quality ?? 'auto', response_format: 'b64_json', references } }
  const frames = provider === 's1' && refs.some(ref => ref.role === 'start' || ref.role === 'end')
  return { path: provider === 's1' ? videoPath : s2VideoPath,
    payload: { model, prompt, duration, resolution, ...(provider === 's1' ? { generate_audio } : {}),
      ...(!frames && aspect_ratio ? { aspect_ratio } : {}), ...(references ? { references } : {}) } }
}

export function pollAt(retryAfter: string | null) {
  const now = Date.now()
  const requested = Number.isFinite(Number(retryAfter)) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter!)
  return Math.max(now + 10000, requested || 0)
}

export function oneSynPollPath(job: Job) {
  const id = remoteId.parse(job.remoteId)
  if (seedream(job)) return seedreamTasks + id
  if (job.kind === 'image') return '/v1/images/tasks/' + id
  return (job.provider === 's1' ? videoPath : s2VideoPath) + '/' + id
}

type Resource = { url: string } | { mime: string }
export type OneSynJob = Job & { nextPollAt?: number; resources?: Resource[] }

function imageMime(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216) return 'image/jpeg'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  throw new Error('studio/invalid-response')
}

export async function oneSynResult(directory: string, job: OneSynJob, path: string, response: Response) {
  job.nextPollAt = pollAt(response.headers.get('retry-after'))
  const raw = await response.json()
  const result = raw.task || raw
  // Accept only the ID from S1's Location; never forward credentials to a supplied URL.
  const location = seedream(job) && response.headers.get('location')
  const locationId = location && location.match(/^(?:https:\/\/synscale\.onesyn\.ai)?(?:\/s1)?\/v1\/images\/generations\/tasks\/([\w-]+)$/)?.[1]
  const id = result.id || result.task_id || locationId || job.remoteId
  if (job.remoteId && job.remoteId !== id) throw new Error('studio/invalid-response')
  const status = result.status
  const image = job.kind === 'image'
  const data = Array.isArray(result.data) ? result.data : []
  const complete = ['completed', 'succeeded', 'success'].includes(status) || (!status && image && data.length > 0)
  if (!complete || !image) job.remoteId = remoteId.parse(id)
  if (['review', 'submission_unknown', 'unknown'].includes(status)) {
    // Keep the accepted task ID. A review may take much longer than a normal render.
    if (status === 'review') job.nextPollAt = Math.max(job.nextPollAt, Date.now() + 600000)
    return { id, status: 'unknown', unconfirmed: status !== 'review', error: result.error || { status }, cost_status: 'unavailable' }
  }
  if (['failed', 'expired', 'cancelled', 'canceled'].includes(status) || result.error) {
    return { id, status: 'failed', error: result.error || { status }, cost_status: 'unavailable' }
  }
  if (!complete) return { id, status: status === 'queued' ? 'queued' : 'generating', progress: result.progress }
  const base = oneSynProviders.find(site => site.id === job.provider)!.baseUrl
  const resources: Resource[] = []
  if (!image && job.provider === 's2') {
    resources.push({ url: base + oneSynPollPath(job) + '/content' })
  } else {
    const items = image ? data : [{ url: result.content?.video_url || data[0]?.url || result.video_url || result.content_url }]
    if (!items.length || items.length > 50) throw new Error('studio/invalid-response')
    for (const [index, item] of items.entries()) {
      if (image && typeof item.b64_json === 'string') {
        const bytes = Buffer.from(item.b64_json, 'base64')
        resources.push({ mime: imageMime(bytes) })
        await writeFile(resolve(directory, 'jobs', `${job.id}-${index}.image`), bytes, { mode: 0o600 })
      } else {
        if (!item.url || typeof item.url !== 'string') throw new Error('studio/invalid-response')
        const url = new URL(item.url, base + path)
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('studio/media-unavailable')
        resources.push({ url: url.href })
      }
    }
  }
  job.resources = resources
  return { id: image ? job.remoteId || job.id : id, status: 'completed', cost_status: 'unavailable',
    results: resources.map(() => ({ type: job.kind })) }
}

// S2 can ignore Range and stream an entire MP4 without a length. Bound the
// buffered prefix and fall back to the original stream for large downloads.
async function seekableClip(response: Response, range: string | null) {
  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range)
  const limit = 32 * 1024 * 1024
  if (!match || (!match[1] && !match[2]) || response.status !== 200 || !response.body ||
      !response.headers.get('content-type')?.startsWith('video/') ||
      Number(response.headers.get('content-length')) > limit) return response
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.byteLength
    if (size > limit) {
      return new Response(new ReadableStream({
        start(controller) { for (const chunk of chunks) controller.enqueue(chunk); chunks.length = 0 },
        async pull(controller) {
          const next = await reader.read()
          if (next.done) controller.close()
          else controller.enqueue(next.value)
        },
        cancel: reason => reader.cancel(reason),
      }), { headers: response.headers })
    }
  }
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
  const blob = new Blob(chunks as BlobPart[])
  return new Response(blob.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': response.headers.get('content-type')!, 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1),
  } })
}

export async function oneSynMedia(directory: string, job: OneSynJob, index: number, headers: Headers, signal: AbortSignal, send: Send) {
  const resource = job.resources?.[index]
  if (!resource) throw new Error('studio/media-unavailable')
  if ('mime' in resource) {
    const bytes = await readFile(resolve(directory, 'jobs', `${z.uuid().parse(job.id)}-${index}.image`))
    return new Response(bytes, { headers: { 'Content-Type': resource.mime, 'Content-Length': String(bytes.length) } })
  }
  const base = oneSynProviders.find(site => site.id === job.provider)!.baseUrl
  const url = new URL(resource.url)
  if (url.origin === new URL(base).origin) {
    // S1 also returns public Flova clips on the API host. Do not send the API key.
    if (job.provider === 's1' && job.kind === 'video' && /^\/flova\/media\/[a-f0-9]{64}\.mp4$/.test(url.href.slice(base.length)) && url.href.startsWith(base + '/')) {
      return fetch(url, { headers, signal, redirect: 'error' })
    }
    if (!url.href.startsWith(base + '/v1/') && !url.href.startsWith(base + videoPath + '/')) throw new Error('studio/media-unavailable')
    const response = await send(url.href.slice(base.length), { headers, signal })
    return job.provider === 's2' && job.kind === 'video' ? seekableClip(response, headers.get('range')) : response
  }
  // S1 returns signed storage URLs. No OneSyn credentials go to a storage host.
  return fetchPublicMedia(url.href, { headers, signal, kind: job.kind === 'image' ? 'image' : 'video' })
}
