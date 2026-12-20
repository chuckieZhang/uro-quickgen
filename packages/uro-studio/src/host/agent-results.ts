import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { resultAddress } from '../shared/workbench.js'
import { sessionSchema } from '../shared/project.js'
import type { ProjectService } from './project.js'

const syncSchema = z.object({ sessionId: sessionSchema, runIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/)).max(100) })
const runSchema = z.object({ id: z.string(), sessionId: z.string(), files: z.array(z.object({
  id: z.string().regex(/^[a-zA-Z0-9_.-]{1,100}$/), name: z.string().min(1).max(500), downloadUrl: z.string(), diagnostic: z.boolean().optional(),
})).max(3000) })

export async function syncAgentResults(project: ProjectService, payload: unknown, fetchOwned: (request: Request) => Promise<Response>) {
  const { sessionId, runIds } = syncSchema.parse(payload), errors: string[] = []
  let saved = await project.read({ sessionId })
  for (const runId of new Set(runIds)) {
    try {
      const method = 'urown/run', rpcId = randomUUID()
      const response = await fetchOwned(new Request(`http://studio.local/api/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { sessionId, runId } }), signal: AbortSignal.timeout(20000) }))
      if (!response.ok) throw new Error('studio/agent-unavailable')
      const envelope = await response.json()
      if (!envelope.result?.ok || envelope.rpcId !== rpcId) throw new Error('studio/agent-unavailable')
      const run = runSchema.parse(envelope.result.value)
      if (run.id !== runId || run.sessionId !== sessionId) throw new Error('studio/session-mismatch')
      for (const file of run.files) {
        if (file.diagnostic) continue
        try {
          const address = resultAddress(file.downloadUrl), url = address && new URL(address, 'http://studio.local')
          if (!url || url.searchParams.get('sessionId') !== sessionId || url.searchParams.get('runId') !== runId || url.searchParams.get('fileId') !== file.id) throw new Error('studio/result-invalid')
          const id = `agent:${runId}:${file.id}`
          if (saved.assets.some(asset => asset.id === id)) continue
          const media = await fetchOwned(new Request(url, { signal: AbortSignal.timeout(90000) }))
          if (!media.ok || !media.body) throw new Error('studio/agent-unavailable')
          saved = await project.import(new Request(`http://studio.local/?${new URLSearchParams({ sessionId, id, name: file.name })}`, {
            method: 'POST', headers: { 'Content-Type': media.headers.get('content-type') || 'application/octet-stream',
              ...(media.headers.has('content-length') ? { 'Content-Length': media.headers.get('content-length')! } : {}) },
            body: media.body, duplex: 'half',
          } as RequestInit))
        } catch { errors.push('智能体文件') }
      }
    } catch { errors.push('智能体文件') }
  }
  return { project: await project.read({ sessionId }), errors: [...new Set(errors)] }
}
