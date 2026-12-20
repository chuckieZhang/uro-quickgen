import type { ScriptDocument } from './screenplay.js'
export type AssetGroup = 'elements' | 'shots' | 'other'
export type WorkbenchMedia = 'image' | 'video' | 'audio' | 'text' | 'file'
export interface WorkbenchAsset {
  id: string; name: string; type: WorkbenchMedia; url: string; source: 'local' | 'library' | 'studio' | 'agent'
  mime?: string; size?: number; prompt?: string; thumbnail?: string; nodeId?: string; createdAt?: string
  document?: ScriptDocument | null
}
export interface StoredAsset extends Omit<WorkbenchAsset, 'url' | 'source'> { blob: Blob }
export interface WorkbenchState {
  sessionId: string; files: StoredAsset[]; groups: Record<string, AssetGroup>; names: Record<string, string>; hidden: string[]; selected: string
}
export function mediaType(mime: string): WorkbenchMedia {
  return mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio'
    : mime.startsWith('text/') || ['application/json', 'application/xml'].includes(mime) ? 'text' : 'file'
}

// Only plugin-authored state may identify native Agent results.
export function agentRunIds(nodes: readonly unknown[]): string[] {
  const ids = new Set<string>()
  for (const raw of nodes) {
    if (!raw || typeof raw !== 'object') continue
    const node = raw as Record<string, any>
    if (!['user', 'context'].includes(node.kind) || node.source?.kind !== 'plugin:urown-platform-host' || node.source.form !== 'notice' || !Array.isArray(node.content)) continue
    for (const block of node.content) {
      if (!block || typeof block !== 'object' || block.type !== 'text' || typeof block.text !== 'string' || !block.text.startsWith('UROWN_STATE\n')) continue
      try {
        const state = JSON.parse(block.text.slice('UROWN_STATE\n'.length))
        if (state?.mode === 'run' && typeof state.runId === 'string' && /^[\w-]{1,180}$/.test(state.runId)) ids.add(state.runId)
      } catch {}
    }
  }
  return [...ids]
}
export function resultAddress(value: string): string | undefined {
  try {
    const url = new URL(value, 'https://uro.local')
    if (url.origin !== 'https://uro.local' || !['/api/uro/result', '/api/urown/result'].some(path => value.startsWith(`${path}?`) && url.pathname === path)) return
    url.searchParams.delete('download')
    return `${url.pathname}${url.search}`
  } catch { return }
}
