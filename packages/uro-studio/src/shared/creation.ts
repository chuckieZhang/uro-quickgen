import { z } from 'zod'

export const creationDefaultsSchema = z.object({
  image: z.string().min(1).max(350).startsWith('image:'),
  video: z.string().min(1).max(350).startsWith('video:'),
})
export type CreationDefaults = z.infer<typeof creationDefaultsSchema>
export const initialCreationDefaults: CreationDefaults = { image: 'image:gptimage2', video: 'video:seedance2.5' }
export const creationRequestSchema = z.object({
  kind: z.enum(['image', 'video']), prompt: z.string().trim().min(1).max(15000),
  model: z.string().trim().min(1).max(350).optional(),
  params: z.record(z.string().max(50), z.union([z.string().max(100), z.number().finite(), z.boolean()])).default({}),
  sourceId: z.uuid().optional(), sourceIndex: z.number().int().min(0).max(49).default(0),
  motionReference: z.boolean().optional(), previsId: z.uuid().optional(),
})
export const creationScopeSchema = z.object({
  sessionId: z.string().min(1).max(180).regex(/^[a-zA-Z0-9_-]+$/),
  callId: z.string().min(1).max(500),
})
