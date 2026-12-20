import type { ProviderId } from '../shared/catalog.js'
import { dishuiJob } from '../shared/dishui.js'

export const modelPath = (id: ProviderId) => id === 'miora' ? '/api/catalog' : id === '11labs' ? '/api/media/models' : id === 'leostudio' ? '/admin/models' : '/api/models'
export const jobCollection = (id: ProviderId) => id === 'dishui' ? '/videos/tasks' : id === '11labs' ? '/api/media/jobs' : ['openart', 'creative-fabrica'].includes(id) ? '/api/generations' : '/api/jobs'
export const jobPath = (id: ProviderId, jobId: string) => `${id === 'creative-fabrica' ? '/api/jobs' : jobCollection(id)}/${encodeURIComponent(jobId)}`
export const statusPath = (id: ProviderId) => id === 'openart' ? '/api/health' : id === 'dzine' ? '/api/workspace' : id === 'creative-fabrica' ? '/api/dashboard' : id === '11labs' ? '/api/accounts' : '/api/status'

export function readiness(id: ProviderId, raw: any): number | undefined {
  if (id === 'dzine') return raw.accounts?.filter((a: any) => a.enabled && a.status === 'ready' && a.hasSession && a.privileges?.includes(300016) && a.credits > 0).length
  if (id === '11labs') return raw.accounts?.filter((a: any) => a.enabled && a.media_eligible).length
  return typeof raw.ready === 'number' ? raw.ready : typeof raw.accounts?.ready === 'number' ? raw.accounts.ready : undefined
}

export function nativeJob(id: ProviderId, data: any): any {
  if (id === 'dishui') return dishuiJob(data)
  const raw = data?.job || data
  if (!raw || typeof raw !== 'object') throw new Error('studio/invalid-response')
  if (id === 'miora') {
    const details = Object.fromEntries(['poll_error', 'credit_error', 'download_error'].filter(key => raw[key]).map(key => [key, raw[key]]))
    return { ...raw, cost: null, cost_status: ['succeeded', 'failed', 'canceled'].includes(raw.status) ? 'unavailable' : 'pending',
      balance_before: raw.credits_before, balance_after: raw.credits_after,
      ...(Object.keys(details).length ? { details } : {}),
      results: (raw.outputs || []).map((output: any) => ({ type: output.mime?.startsWith('video/') ? 'video' : 'image' })) }
  }
  if (id === '11labs') return { ...raw, status: raw.status === 'pending' ? 'queued' : raw.status, cost: raw.credits, cost_source: 'provider_task',
    results: raw.status === 'completed' && raw.content_url ? [{ type: raw.modality, url: raw.content_url }] : [] }
  if (id === 'dzine') return { ...raw, cost_source: raw.costSource, cost_status: raw.costStatus, estimated_cost: raw.estimatedCost,
    balance_before: raw.balanceBefore, balance_after: raw.balanceAfter, results: (raw.images || []).map((url: string) => ({ type: 'image', url })) }
  if (id === 'openart') return { ...raw, status: ['submitted', 'processing', 'finalizing'].includes(raw.status) ? 'generating' : raw.status,
    cost: raw.creditUsage?.actual, cost_status: raw.creditUsage?.status,
    cost_source: raw.creditUsage?.status === 'verified' ? 'provider_ledger' : undefined, estimated_cost: raw.creditUsage?.quoted }
  if (id === 'creative-fabrica') return { ...raw, cost: null, cost_status: 'unavailable', estimated_cost: raw.cost,
    results: [...(raw.images || []).filter((r: any) => r.state === 'IMAGE_STATE_GENERATED' && r.imageUrl).map((r: any) => ({ type: 'image', url: r.imageUrl })),
      ...(raw.videos || []).filter((r: any) => r.videoUrl).map((r: any) => ({ type: 'video', url: r.videoUrl }))] }
  if (id === 'morphic') return { ...raw, status: raw.status === 'partial' ? 'completed' : raw.status, cost_source: raw.cost_source || 'provider_task' }
  if (id === 'dreamface') return { ...raw, status: raw.status === 'partial' ? 'completed' : raw.status,
    ...(raw.cost_source ? {} : { cost: null, estimated_cost: raw.cost, cost_status: ['completed', 'partial', 'failed', 'cancelled'].includes(raw.status) ? 'unavailable' : 'pending' }) }
  return raw
}
