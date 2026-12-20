import { z } from 'zod'

export const SCREENPLAY_LIMIT = 2 * 1024 * 1024
const prose = z.string().max(15000)
const screenplaySchema = z.object({
  schemaVersion: z.literal('uro.seedance.project/v1'), projectId: z.uuid(), revision: z.number().int().nonnegative(),
  data: z.object({
    brief: z.object({ title: z.string().trim().min(1).max(500), durationMs: z.number().positive().optional(),
      aspectRatio: z.string().max(30).optional(), genre: z.string().max(500).optional(), source: prose.optional(),
      soundInstruction: prose.optional(), mustKeep: z.array(prose).max(100).optional() }),
    story: z.object({ synopsis: prose, beats: z.array(z.object({ id: z.string().max(160), description: prose })).max(100),
      facts: z.array(prose).max(100).optional(), additions: z.array(prose).max(100).optional() }),
  }),
})
export interface ScriptDocument { kind: 'seedance-script'; projectId: string; title: string; revision: number }
export type Screenplay = z.infer<typeof screenplaySchema>

// Preview accepts an intermediate story-stage project; production readiness is a separate check.
export function readScreenplay(text: string): Screenplay | undefined {
  if (text.length > SCREENPLAY_LIMIT) return
  try { const result = screenplaySchema.safeParse(JSON.parse(text)); return result.success ? result.data : undefined } catch { return }
}
export function scriptDocument(text: string): ScriptDocument | null {
  const value = readScreenplay(text)
  return value ? { kind: 'seedance-script', projectId: value.projectId, title: value.data.brief.title, revision: value.revision } : null
}
export function screenplayCandidate(asset: { name: string; mime?: string; size?: number }) {
  return (asset.mime === 'application/json' || /\.json$/i.test(asset.name)) && (asset.size || 0) <= SCREENPLAY_LIMIT
}
export function scriptLabel(asset: { name: string; document?: ScriptDocument | null }) {
  return asset.document ? `${asset.document.title} · 修订 ${asset.document.revision}` : asset.name
}

// Group the view, not the stored deliveries. Apply search and hidden filters afterwards.
export function latestScreenplayAssets<T extends { id: string; createdAt?: string; document?: ScriptDocument | null }>(assets: readonly T[]): T[] {
  const latest = new Map<string, T>()
  for (const asset of assets) {
    if (!asset.document) continue
    const current = latest.get(asset.document.projectId)
    const revision = asset.document.revision - (current?.document?.revision ?? -1)
    const time = (Date.parse(asset.createdAt || '') || 0) - (Date.parse(current?.createdAt || '') || 0)
    if (!current || revision > 0 || revision === 0 && (time > 0 || time === 0 && asset.id > current.id)) latest.set(asset.document.projectId, asset)
  }
  return assets.filter(asset => !asset.document || latest.get(asset.document.projectId) === asset)
}
