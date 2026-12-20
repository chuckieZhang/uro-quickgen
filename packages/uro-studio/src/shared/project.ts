import { z } from 'zod'
import type { Job, MediaKind, Value } from './catalog.js'
import type { ScriptDocument } from './screenplay.js'
import type { CanvasLayout } from './canvas.js'

export const sessionSchema = z.string().min(1).max(180).regex(/^[a-zA-Z0-9_-]+$/)
export const assetIdSchema = z.string().min(1).max(300).regex(/^[a-zA-Z0-9_:.-]+$/)
export const nodeSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(160), type: z.enum(['character', 'scene', 'prop', 'shot']),
  description: z.string().max(6000).default(''), prompt: z.string().max(15000).default(''),
  links: z.array(z.uuid()).max(50).default([]), duration: z.number().finite().min(.1).max(600).default(5),
  modelKey: z.string().max(400).default(''), active: z.record(z.string(), assetIdSchema).default({}),
})
export type StudioNode = z.infer<typeof nodeSchema>
export interface ProjectAsset {
  id: string; name: string; type: MediaKind | 'text' | 'file'; mime: string; size: number
  url: string; nodeId?: string; createdAt: string; jobId?: string; sourceAssetId?: string
  origin: 'upload' | 'studio' | 'agent' | 'modeling' | 'previs'; prompt?: string; model?: string
  thumbnailUrl?: string
  document?: ScriptDocument | null
  disk?: { path: string; sha256: string; bytes: number }
  working?: { key: string; revision: number; current: boolean; path: string }
  archiveError?: string
  sourceUrl?: string
  source?: { tool: 'modeling' | 'previs'; jobId: string; familyId: string; version: number; role: 'model' | 'proxy' | 'source' | 'image' | 'scene' | 'video'; view?: string }
}
export const assetSlot = (asset: ProjectAsset) => asset.source && ['model', 'proxy', 'source', 'scene'].includes(asset.source.role) ? asset.source.role : asset.type
export interface ProjectTask {
  id: string; nodeId: string; prompt: string; modelKey: string; modelName: string; referenceIds: string[]
  createdAt: string; status: string; progress?: number; error?: string; outputs: string[]; callId?: string
  userPrice?: Job['userPrice']
}
export interface StudioProject {
  sessionId: string; revision: number; nodes: StudioNode[]; assets: ProjectAsset[]; tasks: ProjectTask[]
  canvas?: CanvasLayout
  outputGroups?: Record<string, string>
  outputDefaults?: Record<string, { name: string; type: StudioNode['type']; description: string }>
  classificationLocks?: { nodes: string[]; assets: string[] }
  classificationReceipts?: string[]
  storage?: { version: 1; transaction: string; bundles: Record<string, { path: string }> }
}
export const emptyProject = (sessionId: string): StudioProject => ({ sessionId, revision: 0, nodes: [], assets: [], tasks: [] })
export function nodeAssets(project: StudioProject, nodeId: string): ProjectAsset[] {
  return project.assets.filter(asset => asset.nodeId === nodeId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
export function activeAsset(project: StudioProject, node: StudioNode, kind?: ProjectAsset['type']): ProjectAsset | undefined {
  const assets = nodeAssets(project, node.id).filter(asset => !kind || asset.type === kind)
  return assets.find(asset => node.active[kind || 'preview'] === asset.id) || assets.at(-1)
}
export function reconcileJobs(project: StudioProject, jobs: Job[]): boolean {
  let changed = false
  for (const task of project.tasks) {
    const job = jobs.find(job => job.id === task.id)
    if (!job) continue
    const before = JSON.stringify(task)
    task.status = job.status; task.progress = job.progress; task.error = job.error; task.userPrice = job.userPrice
    for (const result of job.results) {
      const id = `studio:${job.id}:${result.index}`
      if (!project.assets.some(asset => asset.id === id)) {
        const node = project.nodes.find(node => node.id === task.nodeId)
        project.assets.push({ id, name: `${node?.name || job.model} ${nodeAssets(project, task.nodeId).length + 1}`,
          type: result.type, mime: '', size: 0, nodeId: node?.id, jobId: job.id, origin: 'studio', createdAt: job.createdAt,
          url: `/api/uro/studio/media?id=${job.id}&index=${result.index}`, prompt: task.prompt, model: task.modelName,
          sourceAssetId: task.referenceIds[0] })
        if (node) { node.active[result.type] = id; node.active.preview = id }
        changed = true
      }
      if (!task.outputs.includes(id)) task.outputs.push(id)
    }
    changed ||= before !== JSON.stringify(task)
  }
  return changed
}
export const generationSchema = z.object({
  sessionId: sessionSchema, requestId: z.uuid(), nodeId: z.uuid(), modelKey: z.string().min(1).max(400),
  prompt: z.string().trim().min(1).max(15000), params: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])).default({}),
  referenceIds: z.array(assetIdSchema).max(30).default([]), callId: z.string().max(300).optional(),
  priceToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  referenceHashes: z.record(assetIdSchema, z.string().regex(/^[a-f0-9]{64}$/)).optional(),
})
export interface ProjectGeneration {
  sessionId: string; requestId: string; nodeId: string; modelKey: string; prompt: string
  params: Record<string, Value>; referenceIds: string[]; callId?: string
}
