import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { z } from 'zod'
import { StudioError, StudioService, readStudioError, studioErrorDetails } from './service.js'
import type { StudioBackend } from './service.js'
import type { Job, ProviderState, Quote, Reference } from '../shared/catalog.js'
import { referenceMetadata } from './reference-metadata.js'

const videoGateway = 'https://studio.onesyn.ai/uro-quickref'

export class OneSynStudioService extends StudioService {
  localMedia?: (request: Request) => Promise<Response | undefined>
  beforeSubmit?: (payload: unknown) => Promise<void>
  constructor(directory: string, keyFile: string, fetcher: typeof fetch = fetch) {
    super(directory, fetcher, {}, {
      autoReconcile: false,
      publishVideoReference: async (ref, bytes) => {
        try {
          const token = (await readFile(resolve(dirname(keyFile), 'video-upload.key'), 'utf8')).trim()
          if (!/^[a-f0-9]{64}$/.test(token)) throw new Error()
          const response = await fetcher(videoGateway + '/upload?role=' + encodeURIComponent(ref.role), {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(260000),
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': ref.mime }, body: new Uint8Array(bytes),
          })
          if (!response.ok) { await response.body?.cancel(); throw new Error() }
          const result = await response.json()
          const url = new URL(result.url)
          if (!url.href.startsWith(videoGateway + '/media/') || !url.searchParams.has('signature') ||
              !(Number(url.searchParams.get('expires')) > Date.now() / 1000 + 3600) || !result.mime?.startsWith(ref.type + '/')) throw new Error()
          if (ref.provider === 's2' && ref.type === 'video' && !(result.mime === 'video/mp4' &&
              result.metadata?.duration > 0 && result.metadata.duration <= 3)) throw new StudioError('studio/omni-video-limit')
          return url.href
        } catch (error) {
          if (error instanceof StudioError) throw error
          throw new StudioError('studio/video-upload-failed')
        }
      },
      oneSynKey: async site => {
        try {
          const keys = JSON.parse(await readFile(keyFile, 'utf8'))
          return z.string().regex(/^[\x21-\x7e]{8,2048}$/).parse(keys[site])
        } catch { throw new StudioError('studio/not-configured', 503) }
      },
    })
  }
  async submit(payload: unknown, requireQuote = false) {
    await this.beforeSubmit?.(payload)
    return super.submit(payload, requireQuote)
  }
  async media(request: Request) {
    return await this.localMedia?.(request) ?? super.media(request)
  }
  async info() {
    const { providers } = await this.listProviders()
    return { url: 'https://synscale.onesyn.ai', online: providers.some(site => site.online) }
  }
  async admin(): Promise<never> { throw new StudioError('studio/admin-required', 403) }
}

const configuration = z.object({
  url: z.url().refine(value => { const url = new URL(value); return !url.username && !url.password && !url.search && !url.hash &&
    (url.protocol === 'https:' || url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) }),
  key: z.string().min(8).max(2048),
  discoveryFile: z.string().optional(),
})

export class HubStudioService implements StudioBackend {
  private closed = new AbortController()
  localMedia?: (request: Request) => Promise<Response | undefined>
  beforeSubmit?: (payload: unknown) => Promise<void>
  constructor(readonly directory: string, readonly fetcher: typeof fetch = fetch) {}
  private async config() {
    if (process.env.URO_STUDIO_HUB_URL) return configuration.parse({ url: process.env.URO_STUDIO_HUB_URL, key: process.env.URO_STUDIO_HUB_KEY })
    try {
      const config = configuration.parse(JSON.parse(await readFile(resolve(this.directory, 'hub.json'), 'utf8')))
      if (config.discoveryFile) {
        const discovery = JSON.parse(await readFile(config.discoveryFile, 'utf8').catch(() => '{}'))
        if (discovery.url) return configuration.parse({ ...config, url: discovery.url })
      }
      return config
    }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new StudioError('studio/hub-not-configured', 503); throw error }
  }
  private async request(endpoint: string, init: RequestInit = {}) {
    const config = await this.config(), headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${config.key}`)
    let response: Response
    try { response = await this.fetcher(`${config.url.replace(/\/$/, '')}/api/generation/v1/${endpoint}`, { ...init, headers, redirect: 'error',
      signal: AbortSignal.any([this.closed.signal, ...(init.signal ? [init.signal] : [])]),
    }) } catch { throw new StudioError('studio/hub-unavailable', 503, false) }
    if (!response.ok) {
      const { body, details } = await readStudioError(response, [config.key])
      const code = typeof body?.error === 'string' && /^studio\/[a-z-]+$/.test(body.error) ? body.error : 'studio/hub-unavailable'
      throw new StudioError(code, response.status, response.status < 500, { response: typeof body?.errorDetails === 'string'
        ? studioErrorDetails(body.errorDetails, { secrets: [config.key] }) : code === body?.error ? undefined : details })
    }
    return response
  }
  private async call<T>(endpoint: string, payload: unknown): Promise<T> {
    return (await this.request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })).json() as Promise<T>
  }
  listProviders(refresh = false) { return this.call<{ providers: ProviderState[] }>('catalog', { refresh }) }
  async info() { await this.call('status', {}); return { url: (await this.config()).url, online: true } }
  async configure(_payload: unknown): Promise<ProviderState> { throw new StudioError('studio/hub-managed', 403) }
  estimate(payload: unknown) {
    // Hub routing validates the prompt before its estimate-only fallback runs.
    if (payload && typeof payload === 'object' && 'prompt' in payload && typeof payload.prompt === 'string' && !payload.prompt.trim()) {
      payload = { ...payload, prompt: 'Estimate' }
    }
    return this.call<Quote>('estimate', payload)
  }
  async submit(payload: unknown, requireQuote = false) {
    try { await this.beforeSubmit?.(payload) }
    catch (error) {
      const code = error instanceof Error && error.message.startsWith('studio/') ? error.message : 'studio/production-design-required'
      throw Object.assign(new StudioError(code, 409), { submissionRejected: true })
    }
    if (!requireQuote && payload && typeof payload === 'object' && 'requestId' in payload && !('priceToken' in payload)) {
      // The shared Hub requires a signed submission token even when it has no price.
      const submitWithToken = async () => {
        const quote = await this.estimate(payload).catch(error => { throw Object.assign(error, { submissionRejected: true }) })
        return this.call<Job>('submit', { ...payload, priceToken: quote.priceToken })
      }
      try { return await submitWithToken() }
      catch (error) {
        if (!(error instanceof StudioError && error.status === 409 && error.submissionRejected && error.message === 'studio/price-changed')) throw error
        return submitWithToken()
      }
    }
    return this.call<Job>('submit', payload)
  }
  jobs(payload: unknown) { return this.call<{ jobs: Job[] }>('jobs', payload) }
  async job(payload: unknown) { return (await this.call<Job | null>('job', payload)) ?? undefined }
  cancel(payload: unknown) { return this.call<Job>('cancel', payload) }
  referenceUrl(payload: unknown) { return this.call<Reference>('reference', payload) }
  async upload(request: Request): Promise<Reference> {
    const query = new URL(request.url).searchParams
    const headers = new Headers()
    for (const name of ['Content-Type', 'Content-Length']) { const value = request.headers.get(name); if (value) headers.set(name, value) }
    let body: RequestInit['body'] = request.body
    const role = query.get('role') || ''
    const kind = role === 'video' ? 'video' : ['image', 'start', 'end'].includes(role) ? 'image' : undefined
    const fields = kind === 'video' ? ['width', 'height', 'duration'] : ['width', 'height']
    if (query.get('provider') === 'flova' && kind && fields.some(key => !(Number(query.get(key)) > 0))) {
      const maxBytes = (kind === 'image' ? 20 : 220) * 1024 * 1024
      if (Number(headers.get('Content-Length')) > maxBytes) throw new StudioError('studio/file-too-large', 413)
      if (!request.body) throw new StudioError('studio/file-empty')
      let size = 0
      const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          size += chunk.byteLength
          if (size > maxBytes) throw new StudioError('studio/file-too-large', 413)
          controller.enqueue(chunk)
        },
      }))
      const bytes = new Uint8Array(await new Response(limited).arrayBuffer())
      const metadata = await referenceMetadata(bytes, request.signal, kind)
      for (const [key, value] of Object.entries(metadata)) query.set(key, String(value))
      body = bytes
    }
    const response = await this.request(`upload?${query}`, { method: 'POST', headers, body, signal: request.signal, duplex: 'half' } as RequestInit)
    return response.json() as Promise<Reference>
  }
  async media(request: Request) {
    const local = await this.localMedia?.(request)
    if (local) return local
    const range = request.headers.get('Range')
    return this.request(`media${new URL(request.url).search}`, { headers: range ? { Range: range } : {}, signal: request.signal })
  }
  async admin(endpoint: string, payload: unknown, key: string | null) {
    return (await this.request(`admin/${endpoint}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Uro-Studio-Admin': key || '' }, body: JSON.stringify(payload) })).json()
  }
  close() { this.closed.abort() }
}
