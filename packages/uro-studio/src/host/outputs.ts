import { z } from 'zod'
import { assetIdSchema, nodeSchema } from '../shared/project.js'

export const outputSchema = z.object({
  id: assetIdSchema, name: z.string().min(1).max(180), type: z.enum(['image', 'video', 'file']),
  mime: z.string().max(200), size: z.number().int().nonnegative(), createdAt: z.string().datetime(),
  url: z.string().max(2000), thumbnailUrl: z.string().max(2000).optional(), prompt: z.string().max(15000).optional(),
  origin: z.enum(['modeling', 'previs', 'upload']),
  source: z.object({ tool: z.enum(['modeling', 'previs']), jobId: z.uuid(), familyId: z.uuid(), version: z.number().int().positive(),
    role: z.enum(['model', 'proxy', 'source', 'image', 'scene', 'video']), view: z.string().max(80).optional() }),
  group: z.object({ name: nodeSchema.shape.name, type: z.enum(['scene', 'prop', 'shot']), description: z.string().max(6000).optional() }),
})

export function validateOutput(sessionId: string, item: z.infer<typeof outputSchema>) {
  const source = item.source
  const validate = (value: string, thumbnail = false) => {
    const url = new URL(value, 'http://uro.local'), q = url.searchParams
    if (!value.startsWith('/api/uro/') || url.origin !== 'http://uro.local' || url.hash || q.get('sessionId') !== sessionId) throw new Error('studio/invalid-output')
    if (source.tool === 'modeling') {
      const artifact = q.get('artifactId') || ''
      if (url.pathname !== '/api/uro/modeling/file' || q.get('jobId') !== source.jobId || !/^[a-f0-9]{24}$/.test(artifact)
        || !thumbnail && item.id !== `modeling:${source.jobId}:${artifact}`) throw new Error('studio/invalid-output')
    } else if (thumbnail) throw new Error('studio/invalid-output')
    else if (source.role === 'scene') {
      if (url.pathname !== '/api/uro/previs/result' || q.get('id') !== source.jobId || item.id !== `previs:${source.jobId}:scene`) throw new Error('studio/invalid-output')
    } else if (url.pathname !== '/api/uro/studio/project-media' || q.get('id') !== item.id || !item.id.startsWith(`previs-export:${source.jobId}:`)) throw new Error('studio/invalid-output')
  }
  validate(item.url)
  if (item.thumbnailUrl) validate(item.thumbnailUrl, true)
}
