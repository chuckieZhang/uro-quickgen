const credentialField = /^(?:authorization|proxyauthorization|cookie|setcookie|apikey|key|password|passwd|secret|clientsecret|token|accesstoken|refreshtoken|idtoken|sessionid|credentials)$/i

export function studioErrorDetails(value: unknown, options: { status?: number; requestId?: string; secrets?: readonly string[] } = {}): string {
  const text = (input: string) => {
    let result = input
    for (const secret of options.secrets || []) if (secret) result = result.replaceAll(secret, '[redacted]')
    return result.replace(/\b((?:set-cookie|cookie|authorization|proxy-authorization)\s*:\s*)[^\r\n]+/gi, '$1[redacted]')
      .replace(/\bBearer\s+[\w.\-/+=]+/gi, 'Bearer [redacted]')
      .replace(/((?:password|api[_-]?key|access[_-]?token|refresh[_-]?token|secret|sessionid)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}&]+)/gi, '$1[redacted]')
  }
  const redact = (item: unknown): unknown => {
    if (typeof item === 'string') return text(item)
    if (Array.isArray(item)) return item.map(redact)
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, child]) =>
      [key, credentialField.test(key.replace(/[-_]/g, '')) ? '[redacted]' : redact(child)]))
    return item
  }
  const body = redact(value)
  return [options.status === undefined ? '' : `HTTP ${options.status}`, options.requestId ? `Request ID: ${text(options.requestId)}` : '',
    typeof body === 'string' ? body : body == null ? '' : JSON.stringify(body, null, 2)].filter(Boolean).join('\n')
}

export async function readStudioError(response: Response, secrets: readonly string[] = []) {
  const raw = await response.text()
  let body: any = raw
  try { body = JSON.parse(raw) } catch {}
  return { body, details: studioErrorDetails(body, { status: response.status, requestId: response.headers.get('x-request-id') || response.headers.get('x-correlation-id') || undefined, secrets }) }
}
