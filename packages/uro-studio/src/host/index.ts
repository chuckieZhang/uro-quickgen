import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { clientRequestSchema } from '@deepseek-ai/dsh-client-connection'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-attachment'
import { StudioError, publicError, publicErrorDetails, publicErrorMessage } from './service.js'
import { HubStudioService, OneSynStudioService } from './hub.js'
import { fetchPublicMedia } from '@uro/studio-engine/public-media'
import { ProjectService } from './project.js'
import { CreationService, creationSummary } from './creation.js'
import { creationReferences } from './creation-references.js'
import { MotionReferences } from './motion-reference.js'
import { syncAgentResults } from './agent-results.js'
import { ImageInspector } from './inspect.js'

export const name = 'uro-studio'
export const inject = ['connection', 'tools', 'systemPrompt', 'attachments', 'llm']
declare module '@deepseek-ai/cordis' {
  interface Context {
    uroStudio: { service: HubStudioService | OneSynStudioService; project: ProjectService; creation: CreationService }
  }
}
export function apply(ctx: Context, config?: { oneSynKeyFile?: string }) {
  const directory = resolve(process.env.DSH_HOME || process.env.URO_HOME || resolve(homedir(), '.uro'), 'studio')
  const service = config?.oneSynKeyFile ? new OneSynStudioService(directory, config.oneSynKeyFile) : new HubStudioService(directory)
  service.beforeSubmit = payload => (ctx as any).get('uroFilmFlow')?.designs.videoSubmission(payload)
  const ownedRoutes = ctx.connection.createSharedFetchHandler('/api')
  const project = new ProjectService(resolve(directory, '..'), service, request => ownedRoutes.fetch(request, ctx.connection.browserPeer))
  project.workingFiles = sessionId => (ctx as any).get('uroFilmFlow')?.workingFiles?.(sessionId)
  service.localMedia = request => project.generatedMedia(request)
  const creation = new CreationService(service)
  const inspector = new ImageInspector(project, ctx.llm, ctx.attachments, async sessionId => {
    const flow = await (ctx as any).get('uroFilmFlow')?.service.read(sessionId)
    return flow?.supervisor?.visionModelSelection || { provider: 'uro-astra', model: 'gpt-6.3-astra' }
  })
  const motionReferences = new MotionReferences(resolve(directory, 'motion-references'), async (sessionId, jobId) => {
    const previs = (ctx as any).get('uroPrevisVideo')
    if (!previs) throw new StudioError('studio/video-required', 400, true,
      { response: '未找到可录制的白模预演。请附上完整预演视频后生成。' })
    try { return await previs.target(sessionId, jobId) }
    catch (error) {
      throw new StudioError('studio/previs-selection-required', 400, true, { response:
        error instanceof Error && error.message === 'previs/source-ambiguous'
          ? '本会话有多个白模预演，尚未选定要使用的版本。请指定预演版本后生成；任务未提交。'
          : '本会话没有可用的已完成白模预演。请先完成或选择预演，或附上完整参考视频；任务未提交。' })
    }
  })
  creation.prepareMotionReference = (scope, jobId, signal) => motionReferences.prepare(scope, jobId, signal)
  const agentSyncs = new Map<string, Promise<unknown>>()
  ctx.provide('uroStudio', { service, project, creation })
  ctx.effect(() => () => { motionReferences.close(); project.close(); service.close() })
  const endpoints: Record<string, (payload: any) => Promise<unknown>> = {
    release: async () => ({ version: process.env.ONESYN_RELEASE_VERSION || null,
      buildVersion: process.env.BUILD_VERSION || null, sourceCommit: process.env.URO_SOURCE_COMMIT || null,
      managedWorkspaceRoot: process.env.URO_MANAGED_WORKSPACE_ROOT || null,
      featureBaseline: process.env.URO_FEATURE_BASELINE || null }),
    'hub-info': () => service.info(),
    catalog: payload => service.listProviders(payload?.refresh === true),
    configure: payload => service.configure(payload),
    estimate: payload => service.estimate(payload),
    generate: payload => service.submit(payload, true),
    jobs: async payload => {
      const result = await service.jobs(payload)
      await project.registerJobs(payload.sessionId, result.jobs)
      return result
    },
    cancel: payload => service.cancel(payload),
    reference: payload => service.referenceUrl(payload),
    'creation-defaults': payload => payload?.action === 'save' ? creation.configure(payload.defaults) : creation.settings(),
    'creation-models': () => creation.catalog(),
    'creation-job': async payload => {
      const result = await creation.read(payload)
      if (result.job) await project.registerJobs(payload.sessionId, [result.job])
      return { ...result, motionReference: motionReferences.status(payload) }
    },
    'creation-reference-claim': async payload => motionReferences.claim(payload) ?? null,
    'creation-reference-fail': async payload => motionReferences.fail(payload),
    project: payload => project.read(payload),
    'project-agent-sync': payload => {
      // Coalesce identical scans; the project store serializes individual imports.
      const key = JSON.stringify([payload?.sessionId, payload?.runIds])
      const existing = agentSyncs.get(key)
      if (existing) return existing
      const work = syncAgentResults(project, payload, request => ownedRoutes.fetch(request, ctx.connection.browserPeer))
      agentSyncs.set(key, work)
      void work.finally(() => { agentSyncs.delete(key) }).catch(() => {})
      return work
    },
    'project-mutate': payload => project.mutate(payload),
    'project-archive': payload => project.archive(payload),
    'project-archive-status': payload => project.archiveStatus(payload),
    'project-generate': payload => project.generate(payload),
  }
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'uro:studio-project', order: 22,
    text: 'When Studio Agent mode is active, the URO Studio project tools expose the current session story board. Read the project before editing it. Keep each character, scene, prop and shot as a separate node; preserve previous versions and update only the requested node. Use uro_studio_generate only after the user asks for a new or revised visual, and describe the selected node and model in the conversation. Never claim a generation completed until the returned task or project state says so.',
  }))
  const sessionId = (exec: { agent?: { id?: string; session?: { id?: string } } }) => exec.agent?.session?.id || exec.agent?.id
  const jsonValue = (value: unknown) => JSON.parse(JSON.stringify(value)) as any
  ctx.effect(() => ctx.systemPrompt.section({ name: 'uro:studio-image-inspection', order: 22.1,
    text: 'To see or verify any generated/imported project image, read uro_studio_read_project (or refresh uro_studio_status), then call uro_studio_inspect with its exact assetId. This reads the actual same-session pixels and returns an independent vision-model report, even when the main conversation model is text-only DeepSeek Pro. It uses the project AI producer vision model when configured, otherwise Astra, preserving the chat model. Do not use shell, glob, workspace guesses or read_image on project disk.path: it is an archive-relative path, not a workspace file. A successful task, filename or prompt is not visual evidence. Inspect before claiming a visual matches the brief. Describe the report as independent visual inspection; do not claim the text-only model saw pixels itself. A failed inspection means the contents remain unverified, not that project images do not exist. Inspection never generates or retries media.' }))
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'uro:motion-reference', order: 21.5,
    text: 'For video generation, uro_studio_create automatically uploads the actual image and video attachments from the current user message to the selected generation model. For white-model/previs motion transfer set motionReference:true. Use the original image only for appearance; the complete previs video strictly controls every object trajectory, direction, speed, acceleration, stops, action timing and interaction, plus camera path, viewing direction, framing, focal changes, shot order and cuts. Preserve the reference duration and aspect ratio in params. Do not invent action beats, replace motion with a keyframe interpretation or add cinematic camera moves. Keep the creative prompt focused on appearance and explicitly require exact reference motion. No shell extraction or contact sheet is needed to forward the video. If video reference is unsupported or missing, report the complete error and stop; never drop the video, switch models or approximate its motion with image-to-video generation. Do not promise pixel-perfect physical motion: the backend transmits the full reference and strict constraints, but the generative model determines fidelity.',
  }))
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'uro:creation', order: 21,
    text: 'URO supports creation directly in ordinary chat, even when Studio is closed. If runtime context identifies a selected production workflow, read uro_film_flow first and follow its current stage; direct creation must not bypass pending specialist stages or approvals. Otherwise, for an explicit request to generate an image or video, call uro_studio_create with kind and a complete prompt; omitting model uses the saved default. Do not require the user to open Studio, select a provider, or create a storyboard. An explicit model named by the user overrides the default; use uro_studio_models to inspect real capabilities when needed. For revisions to a previous image, use sourceId and sourceIndex from that session task; preserve the subject and apply the requested changes. For image-to-video use kind video with the image sourceId. Only start paid generation for an actual creation request, not a request for advice, prompts, prices or examples. Submit each requested output once; never automatically retry unknown or failed submissions. The inline task displays the saved price metadata. In cost mode, cost.unitPriceYuan is a published price per million video tokens, not a task total or debit; cost.creditsPerYuan converts CNY to display credits. A null credits total or unavailable cost means the task cost is not yet verified, never free. The task and eventual media remain inline in this conversation, so return after admission and let the user continue chatting. After admission, keep any reply brief and limited to the requested creative direction. The live task component alone owns preparing, queued, generating, completed and failed status: never append a static preparation, submission or waiting paragraph, a promise of later progress updates, or a duplicate quote to the final reply. Such text would remain below finished media and become stale. When the user explicitly asks about progress or price, read the latest task and answer that question. Do not repeatedly poll or claim completion without a completed status. The submission field distinguishes scheduling from confirmed generation: pending means preparation without confirmed acceptance, confirmed means the generation service accepted it, rejected means it was not submitted, and unconfirmed means the outcome is unknown. If admission fails, explain the actual error. Do not expose Studio/provider sources. Route white-model rehearsals to the Seedance clay agent (seedance/clay-blocking in a director plan or /agent seedance-clay-director for a standalone rehearsal).',
  }))
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'uro:previs-video-reference', order: 21.6,
    text: 'When a video request refers to a previs already saved in this conversation, read uro_previs_status and call uro_studio_create with motionReference:true and previsId set to the selected completed task. The backend pins that scene version and records its complete camera-view video through the open conversation before uploading it. Do not ask the user to export or reattach an existing selected previs. Use its original duration and aspect ratio. An actual video already attached to the current message takes precedence. If the session has multiple scenes and no selected task, ask which version to use. Recording failure or missing/incompatible references must stop submission; never substitute text or keyframes. The live task owns preparation status. Never retry an earlier failed paid job.',
  }))
  for (const tool of [
    defineTool({
      name: 'uro_studio_inspect', description: 'Inspect the actual pixels of an image in THIS conversation by assetId from uro_studio_read_project. Calls the independent configured vision model and returns observed content, discrepancies against the original prompt, actual SHA256 and reviewer model. Works with text-only DeepSeek Pro without switching the chat model. Does not generate/retry media or approve a workflow. Do not pass filesystem paths or URLs.',
      parameters: { assetId: { type: 'string', required: true }, question: { type: 'string', description: 'Optional specific visual question; original creation prompt is supplied automatically.' } },
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: () => ({ card: 'generic', title: '检查项目图片', kind: 'read' }),
      async execute(args: any, exec: any) {
        const id = sessionId(exec); if (!id) throw new Error('studio/session-required')
        return jsonValue(await inspector.inspect(args, id, exec.signal))
      },
    }),
    defineTool({
      name: 'uro_studio_models', description: 'Read the saved default image/video models and live model capabilities. uro_studio_create accepts a model name, group key or exact specifications[].modelKey; an exact route never falls back to a different route. For uro_studio_generate use the exact specifications[].modelKey of the compatible mode, not the top-level group key. Read-only; no generation or charge.',
      parameters: {}, output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: () => ({ card: 'generic', title: '读取创作模型', kind: 'read' }),
      async execute() { return jsonValue(await creation.catalog()) },
    }),
    defineTool({
      name: 'uro_studio_create', description: 'Create an image or video in the current conversation using the saved default model, or an explicitly requested model name. No Studio entry or storyboard node is required. sourceId/sourceIndex refer to a completed image task in THIS session for image editing or image-to-video. params may contain supported size, aspect_ratio, resolution, quality, duration, video_length, generate_audio, n. n is the exact output count and defaults to 1. Never increase it to fit a fixed batch; report unsupported quantities and inspect uro_studio_models for alternatives. Returns the admitted background task and saved userPrice (fixed task quote or cost-unit metadata); the inline task owns live status, quote and results. Keep any final reply about creative direction; do not repeat temporary preparation, submission or waiting status. Do not resubmit to check progress.',
      parameters: { kind: { type: 'string', enum: ['image', 'video'], required: true }, prompt: { type: 'string', required: true },
        model: { type: 'string' }, params: { type: 'object', additionalProperties: true }, sourceId: { type: 'string' }, sourceIndex: { type: 'number' },
        motionReference: { type: 'boolean', description: 'Required true for white-model/previs motion transfer. Uses current message attachments, or records the selected completed previs in this session when no video is attached. Missing or incompatible video is an error; no textual approximation. Omit sourceId when the original image is already attached.' },
        previsId: { type: 'string', description: 'Completed previs task in THIS session, from uro_previs_status. Pins and records the full scene when the current message has no video. Omit to use the selected workspace previs. Preserve its duration and aspect ratio.' } },
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: (args: any) => ({ card: 'generic', title: args.kind === 'video' ? '生成视频' : '生成图片', kind: 'execute' }),
      presentResult: (_args: unknown, result: any) => ({ card: 'generic', title: result.isError ? '生成任务未提交' : '创作任务', ...(result.isError ? {} : { content: [] }) }),
      async execute(args: any, exec: any) {
        const id = sessionId(exec); if (!id || !exec.callId) throw new Error('studio/session-required')
        try {
          const references = args.kind === 'video' ? creationReferences(ctx.attachments, exec.agent.session.snapshotEvents(), exec.callId) : []
          return jsonValue(creationSummary(await creation.submit(args, { sessionId: id, callId: exec.callId }, exec.signal, references)))
        }
        catch (error) { throw new Error(publicErrorMessage(error)) }
      },
    }),
    defineTool({
      name: 'uro_studio_status', description: 'Read a generation task by id in this session, or the recent tasks. Never submits or retries. Use when the user asks about progress or you need a sourceId for a follow-up edit.',
      parameters: { id: { type: 'string' } },
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: () => ({ card: 'generic', title: '查看创作进度', kind: 'read' }),
      async execute(args: any, exec: any) {
        const id = sessionId(exec); if (!id) throw new Error('studio/session-required')
        try {
          if (args.id) {
            const job = await service.job({ sessionId: id, id: args.id })
            if (job) await project.registerJobs(id, [job])
            return jsonValue(job ? creationSummary(job) : { error: 'studio/job-not-found' })
          }
          const { jobs } = await service.jobs({ sessionId: id })
          await project.registerJobs(id, jobs)
          return jsonValue({ jobs: jobs.map(creationSummary) })
        } catch (error) { throw new Error(publicErrorMessage(error)) }
      },
    }),
  ]) ctx.effect(() => ctx.tools.register(tool))
  const projectTools = [
    defineTool({
      name: 'uro_studio_read_project',
      description: 'Read the current URO Studio story board, node descriptions, selected versions, tasks and project assets for this Agent session. This is read-only and never starts generation.',
      parameters: {},
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: () => ({ card: 'generic', title: '读取 Studio 故事板', kind: 'read' }),
      presentResult: (_args: unknown, result: any) => ({ card: 'generic', title: result.isError ? '读取故事板失败' : 'Studio 故事板已读取' }),
      async execute(_args: unknown, exec: any) {
        const id = sessionId(exec); if (!id) throw new Error('studio/session-required')
        return jsonValue(await project.read({ sessionId: id }))
      },
    }),
    defineTool({
      name: 'uro_studio_update_node',
      description: 'Create or update one Studio story board node. Use type character, scene, prop or shot. Existing versions are preserved; changing active versions requires a separate adopt operation in the UI.',
      parameters: {
        node: { type: 'object', required: true, additionalProperties: false, properties: {
          id: { type: 'string', required: true }, name: { type: 'string', required: true }, type: { type: 'string', required: true },
          description: { type: 'string' }, prompt: { type: 'string' }, links: { type: 'array' }, duration: { type: 'number' }, modelKey: { type: 'string' },
        } },
      },
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: (args: any) => ({ card: 'generic', title: `更新 Studio 节点：${args?.node?.name || '未命名'}`, kind: 'edit' }),
      presentResult: (_args: unknown, result: any) => ({ card: 'generic', title: result.isError ? '节点更新失败' : 'Studio 节点已更新' }),
      async execute(args: any, exec: any) {
        const id = sessionId(exec); if (!id) throw new Error('studio/session-required')
        return jsonValue(await project.mutate({ sessionId: id, operation: { action: 'node', node: args.node } }))
      },
    }),
    defineTool({
      name: 'uro_studio_generate',
      description: 'Generate a new Studio version for a story board node. Requires an exact specifications[].modelKey from uro_studio_models, the revised prompt, and optional project asset ids as references. The top-level model group key is not a route key. Returns admission/task state and userPrice, the price metadata saved for this task (cost.unitPriceYuan is per million video tokens; null credits means the task total is not verified, not free). Report the user quote without calling it a wallet debit. Do not promise completion until the task is refreshed.',
      parameters: {
        nodeId: { type: 'string', required: true }, modelKey: { type: 'string', required: true }, prompt: { type: 'string', required: true },
        params: { type: 'object', additionalProperties: true }, referenceIds: { type: 'array', items: { type: 'string' } },
      },
      output: { schema: { type: 'json' }, render: (_args: unknown, value: unknown) => [{ type: 'text', text: JSON.stringify(value) }] },
      presentCall: (args: any) => ({ card: 'generic', title: '生成 Studio 新版本', kind: 'execute', rawInput: { nodeId: args?.nodeId, modelKey: args?.modelKey } }),
      presentResult: (_args: unknown, result: any) => ({ card: 'generic', title: result.isError ? 'Studio 生成失败' : 'Studio 任务已提交' }),
      async execute(args: any, exec: any) {
        const id = sessionId(exec); if (!id) throw new Error('studio/session-required')
        try {
          return jsonValue(await project.generate({ sessionId: id, requestId: randomUUID(), nodeId: args.nodeId, modelKey: args.modelKey, prompt: args.prompt,
            params: { n: 1, ...args.params }, referenceIds: args.referenceIds || [], callId: exec.callId }))
        } catch (error) { throw new Error(publicErrorMessage(error)) }
      },
    }),
  ]
  for (const tool of projectTools) ctx.effect(() => ctx.tools.register(tool))
  if (service instanceof OneSynStudioService) {
    endpoints['recover-draft'] = payload => service.recoverDraft(payload)
    ctx.effect(() => ctx.connection.fetch.register({
      path: '/api/uro/studio/import-reference', methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        try {
          const { url, kind } = await request.json()
          if (typeof url !== 'string' || url.length > 8192 || (kind !== 'image' && kind !== 'video')) throw new Error()
          const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90000)])
          const source = await fetchPublicMedia(url, { signal, kind, headers: new Headers() })
          const mime = source.headers.get('content-type')?.split(';')[0].toLowerCase() || ''
          const max = (kind === 'image' ? 20 : 220) * 1024 * 1024
          if (!source.body || source.status !== 200 || Number(source.headers.get('content-length')) > max ||
              !['image/png', 'image/jpeg', 'image/webp', 'video/mp4'].includes(mime)) {
            await source.body?.cancel()
            throw new Error()
          }
          let total = 0
          const body = source.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              total += chunk.length
              if (total > max) throw new Error('studio/file-too-large')
              controller.enqueue(chunk)
            },
          }))
          return new Response(body, { headers: { 'Content-Type': mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
        } catch { return new Response(null, { status: 400 }) }
      },
    }))
    ctx.effect(() => ctx.connection.fetch.register({
      path: '/api/uro/studio/draft-preview', methods: ['GET'], requestBody: 'buffered',
      async fetch(request) {
        try { return await service.draftPreview(request) }
        catch { return new Response(null, { status: 404 }) }
      },
    }))
  }
  for (const [endpoint, dispatch] of Object.entries(endpoints)) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: `/api/uro/studio/${endpoint}`, methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        const parsed = clientRequestSchema.safeParse(await request.json().catch(() => undefined))
        if (!parsed.success || parsed.data.method !== `uro/studio/${endpoint}`) return new Response('Invalid Studio request', { status: 400 })
        let result
        try { result = { ok: true, value: await dispatch(parsed.data.payload) } }
        catch (error) { result = { ok: false, error: { code: 'internal', message: publicErrorMessage(error), details: {} } } }
        return Response.json({ type: 'server-response', rpcId: parsed.data.rpcId, result })
      },
    }))
  }
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/uro/studio/creation-reference-upload', methods: ['POST'], requestBody: 'streaming',
    async fetch(request) {
      try { return Response.json(await motionReferences.upload(request)) }
      catch (error) { return Response.json({ error: publicError(error), errorDetails: publicErrorDetails(error) }, { status: error instanceof StudioError ? error.status : 400 }) }
    },
  }))
  for (const endpoint of ['upload', 'media'] as const) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: `/api/uro/studio/${endpoint}`, methods: endpoint === 'media' ? ['GET'] : ['POST'], requestBody: endpoint === 'media' ? 'buffered' : 'streaming',
      async fetch(request) {
        try { return endpoint === 'media' ? await service.media(request) : Response.json(await service.upload(request)) }
        catch (error) { return Response.json({ error: publicError(error), errorDetails: publicErrorDetails(error) }, { status: error instanceof StudioError ? error.status : 400 }) }
      },
    }))
  }
  for (const endpoint of ['prices', 'ledger', 'reconcile'] as const) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: `/api/uro/studio/admin/${endpoint}`, methods: ['POST'], requestBody: 'buffered',
      async fetch(request) {
        try {
          const payload = await request.json()
          const value = await service.admin(endpoint, payload, request.headers.get('X-Uro-Studio-Admin'))
          return Response.json(value, { headers: { 'Cache-Control': 'no-store' } })
        } catch (error) {
          const message = publicError(error)
          return Response.json({ error: message, errorDetails: publicErrorDetails(error) }, { status: message === 'studio/admin-required' ? 403 : message === 'studio/price-conflict' ? 409 : 400, headers: { 'Cache-Control': 'no-store' } })
        }
      },
    }))
  }
  for (const endpoint of ['project-upload', 'project-media'] as const) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: `/api/uro/studio/${endpoint}`, methods: endpoint === 'project-media' ? ['GET'] : ['POST'], requestBody: endpoint === 'project-media' ? 'buffered' : 'streaming',
      async fetch(request) {
        try { return endpoint === 'project-media' ? await project.media(request) : Response.json(await project.import(request)) }
        catch (error) { return Response.json({ error: publicError(error), errorDetails: publicErrorDetails(error) }, { status: error instanceof StudioError ? error.status : 400 }) }
      },
    }))
  }
}
