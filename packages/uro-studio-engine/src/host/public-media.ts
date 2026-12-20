import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { Readable } from 'node:stream'

const blocked = new BlockList()
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) blocked.addSubnet(address, prefix, 'ipv4')
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
blocked.addSubnet('2001:db8::', 32, 'ipv6')
blocked.addSubnet('2001::', 32, 'ipv6')
blocked.addSubnet('2002::', 16, 'ipv6')
const fakeIp = new BlockList()
fakeIp.addSubnet('198.18.0.0', 15, 'ipv4')

export function publicAddress(address: string): boolean {
  const family = isIP(address)
  return family === 4 ? !blocked.check(address, 'ipv4')
    : family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

export async function lookupPublicMedia(hostname: string, signal: AbortSignal, fetcher = fetch) {
  const endpoint = new URL('https://cloudflare-dns.com/dns-query')
  endpoint.search = new URLSearchParams({ name: hostname, type: 'A' }).toString()
  const response = await fetcher(endpoint, { headers: { Accept: 'application/dns-json' }, redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok) throw new Error('studio/media-unavailable')
  const result = await response.json() as { Status?: number; Answer?: { type: number; data: string }[] }
  if (result.Status !== 0 || !Array.isArray(result.Answer)) throw new Error('studio/media-unavailable')
  return result.Answer.filter(item => item.type === 1 && isIP(item.data) === 4).map(item => ({ address: item.data, family: 4 }))
}

type MediaTransport = { lookup: typeof lookup; request: typeof request; publicLookup?: typeof lookupPublicMedia }

// Provider output hosts may vary. Pin a public DNS answer and never forward the API credential.
export async function fetchPublicMedia(value: string, init: { headers: Headers; signal: AbortSignal; kind?: 'image' | 'video' }, transport: MediaTransport = { lookup, request }): Promise<Response> {
  return (await getPublic(value, init, transport, false)).response
}

export function fetchProductReference(value: string, signal: AbortSignal) {
  return getPublic(value, { signal, headers: new Headers() }, { lookup, request }, true)
}

async function getPublic(value: string, init: { headers: Headers; signal: AbortSignal; kind?: 'image' | 'video' }, transport: MediaTransport, reference: boolean) {
  let url = new URL(value)
  for (let redirects = 0; redirects <= 3; redirects++) {
    if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443'
      || !url.hostname.includes('.') || isIP(url.hostname)) throw new Error('studio/media-unavailable')
    let addresses = await transport.lookup(url.hostname, { all: true, verbatim: true })
    // Fake-IP proxies synthesize benchmark addresses. Resolve the public host independently,
    // then apply the same public-address checks and connection pinning below.
    if (addresses.length && addresses.every(item => item.family === 4 && fakeIp.check(item.address, 'ipv4')))
      addresses = await (transport.publicLookup || lookupPublicMedia)(url.hostname, init.signal)
    if (!addresses.length || addresses.some(item => !publicAddress(item.address))) throw new Error('studio/media-unavailable')
    init.signal.throwIfAborted()
    const address = addresses[0]
    const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
      const outgoing = transport.request(url, { method: 'GET', signal: init.signal, agent: false,
        headers: { Accept: reference ? 'text/html,image/webp,image/png,image/jpeg' : init.kind === 'image' ? 'image/*' : 'video/*', ...(init.headers.has('range') ? { Range: init.headers.get('range')! } : {}) },
        lookup: ((_hostname: string, options: any, callback: any) => options.all
          ? callback(null, [address]) : callback(null, address.address, address.family)) as any,
      }, resolve)
      outgoing.once('error', reject); outgoing.end()
    })
    const status = response.statusCode || 502
    if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      response.destroy(); url = new URL(response.headers.location, url); continue
    }
    if (reference && status !== 200) { response.destroy(); throw new Error('HTTP ' + status) }
    const contentType = response.headers['content-type'] || ''
    const expected = init.kind === 'image' ? /^image\/(?:png|jpeg|webp|avif)(?:;|$)/i : /^video\//i
    if (reference ? !/^(text\/html|image\/(?:png|jpeg|webp))(?:;|$)/i.test(contentType) : ![200, 206].includes(status) || !expected.test(contentType)) {
      response.destroy(); throw new Error('studio/media-unavailable')
    }
    const headers = new Headers()
    for (const field of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const value = response.headers[field]
      if (typeof value === 'string') headers.set(field, value)
    }
    return { url: url.href, response: new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>, { status, headers }) }
  }
  throw new Error('studio/media-unavailable')
}
