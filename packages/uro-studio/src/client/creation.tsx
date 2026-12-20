import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-tool-executor-ptc/types'
import type { ConversationNodeDefinition, InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import { ArrowUpRight, Check, ChevronDown, CircleAlert, Download, Film, Image, LoaderCircle, RefreshCw, Settings2, X, Box } from 'lucide-react'
import type { Job } from '../shared/catalog.js'
import { terminal, pollable } from '../shared/catalog.js'
import { costText } from '../shared/billing.js'
import type { CreationDefaults } from '../shared/creation.js'
import { initialCreationDefaults } from '../shared/creation.js'
import { creationAnchor, creationPhase, creationStatusText } from '../shared/creation-presentation.js'
import { registerCreationReceipts } from './creation-receipt.js'
import { Dialog, IconButton } from './composer.js'
import { ImageResult, ImageViewer, WaitingImage, confirmingSubmission, jobMedia } from './thread.js'
import { errorText, translator, useLanguage } from './i18n.js'
import type { CreationDefaultsStore } from './creation-defaults.js'

export async function creationRpc<T>(ctx: Context, endpoint: string, payload: unknown = {}, signal?: AbortSignal): Promise<T> {
  const connection = ctx.get('connection') as ConnectionHandle
  const response = await connection.rpc.call('/api', `uro/${endpoint}`, payload as any, signal)
  if (!response.ok) throw new Error(response.error.message)
  return response.value as T
}
function DefaultModelSelect({ store, kind }: { store: CreationDefaultsStore; kind: keyof CreationDefaults }) {
  const { catalog, saving, error } = useSyncExternalStore(store.subscribe, store.getSnapshot), en = useLanguage() === 'en'
  const value = catalog?.defaults[kind]
  const models = catalog?.models.filter(model => model.kind === kind && model.textGeneration).sort((a, b) => a.name.localeCompare(b.name)) || []
  const selected = models.find(model => model.key === value)
  const fallback = value === initialCreationDefaults[kind] ? kind === 'image' ? 'GPT Image 2' : 'Seedance 2.5' : value?.split(':').slice(1).join(':')
  const label = kind === 'image' ? en ? 'Default image model' : '默认图片模型' : en ? 'Default video model' : '默认视频模型'
  return <span className="us-default-select" data-unavailable={!!catalog && !selected}>
    <select aria-label={label} value={value || ''} disabled={!catalog || saving} title={selected?.name || fallback}
      onFocus={() => void store.load()} onChange={e => void store.save(kind, e.target.value)}>
      {!catalog && <option value="">{error ? en ? 'Unavailable' : '暂不可用' : en ? 'Loading models...' : '正在读取模型…'}</option>}
      {catalog && !selected && <option value={value} disabled>{fallback}{en ? ' (unavailable)' : '（暂不可用）'}</option>}
      {models.map(model => <option key={model.key} value={model.key}>{model.name}</option>)}
    </select><ChevronDown aria-hidden/>
  </span>
}
function DefaultsFeedback({ store }: { store: CreationDefaultsStore }) {
  const { catalog, loading, saving, saved, error } = useSyncExternalStore(store.subscribe, store.getSnapshot), lang = useLanguage(), en = lang === 'en'
  return <>{error ? <div className="us-default-error" role="alert"><CircleAlert aria-hidden/><span>{errorText(error, lang)}</span>
    <IconButton title={en ? 'Reload models' : '重新读取模型'} disabled={loading || saving} onClick={() => void store.load()}><RefreshCw className={loading ? 'us-spin' : ''}/></IconButton>
  </div> : <span className="us-default-feedback" role="status">{saving || !catalog && loading ? <><LoaderCircle className="us-spin" aria-hidden/><span>{saving ? en ? 'Saving...' : '保存中…' : en ? 'Loading...' : '读取中…'}</span></>
    : saved ? <><Check aria-hidden/><span>{en ? 'Saved' : '已保存'}</span></> : null}</span>}</>
}
export function CreationSettings({ ctx, store }: { ctx: Context; store: CreationDefaultsStore }) {
  const lang = useLanguage(), en = lang === 'en'
  const [previs, setPrevis] = useState('GPT-6.3 Astra')
  useEffect(() => {
    const controller = new AbortController()
    void store.load()
    void creationRpc<{ selected?: { name: string } }>(ctx, 'previs/models', {}, controller.signal).then(data => setPrevis(data.selected?.name || (en ? 'Unavailable' : '暂不可用'))).catch(() => {})
    return () => controller.abort()
  }, [ctx, store])
  return <section className="us-creation-settings" aria-label={en ? 'Creation defaults' : '创作默认模型'}>
    <h2>{en ? 'Creation defaults' : '创作默认模型'}</h2>
    {(['image', 'video'] as const).map(kind => {
      const label = kind === 'image' ? en ? 'Default image model' : '默认图片模型' : en ? 'Default video model' : '默认视频模型'
      return <label key={kind} className="us-default-row"><span>{kind === 'image' ? <Image/> : <Film/>}{label}</span>
        <DefaultModelSelect store={store} kind={kind}/>
      </label>
    })}
    <div className="us-default-row"><span><Box/>{en ? 'Previsualization model' : '白模预演模型'}</span><span className="us-default-value">{previs}</span></div>
    <div className="us-default-actions"><DefaultsFeedback store={store}/></div>
  </section>
}
export function CreationSettingsButton({ ctx, store, header = false }: { ctx: Context; store: CreationDefaultsStore; header?: boolean }) {
  const en = useLanguage() === 'en', [open, setOpen] = useState(false)
  return <><IconButton className={`us-launch us-creation-defaults-trigger${header ? ' us-header-launch' : ''}`} title={en ? 'Creation defaults' : '创作默认模型'} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Settings2 aria-hidden/></IconButton>
    {open && <Dialog title={en ? 'Creation defaults' : '创作默认模型'} kind="settings" closing={false} appearance={{ theme: 'auto', radius: 8, compact: false }} onClose={() => setOpen(false)} returnFocus={() => null}>
      <CreationSettings ctx={ctx} store={store}/>
    </Dialog>}
  </>
}

export interface CreationNodeData { callId: string; kind: 'studio' | 'previs'; startedAt: number; startSeq: number; turn?: number; settled: boolean; failed: boolean; requiresJob?: boolean; jobId?: string }
const creationTools = new Map([['uro_studio_create', 'studio'], ['uro_previs_create', 'previs'], ['uro_modeling_place', 'previs']] as const)
export const creationDefinition: ConversationNodeDefinition<CreationNodeData> = {
  kind: 'uro-creation', target: 'chat',
  match(event) {
    if (event.type === 'tool/call' && creationTools.has(event.data.name as any)) return { id: String(event.data.callId), role: 'start' }
    if (event.type === 'tool/result') return { id: String(event.data.message.source.callId), role: 'update' }
    if (event.type === 'tool/ptc-dispatch-start' && creationTools.has(event.data.name as any)) return { id: String(event.data.subCallId), role: 'start' }
    if (event.type === 'tool/ptc-dispatch') return { id: String(event.data.subCallId), role: 'update' }
    return null
  },
  start(context, match) {
    const data = match.event.data as { name?: string }
    return { callId: context.id, kind: creationTools.get(data.name as any)!, requiresJob: data.name === 'uro_modeling_place', startedAt: match.event.time, startSeq: match.event.seq, settled: false, failed: false }
  },
  update(context, match) {
    const event = match.event
    const first = event.type === 'tool/result' ? event.data.message.content[0] : undefined
    const failed = event.type === 'tool/result' ? event.data.message.isError === true || !!first && 'isError' in first && first.isError === true : event.type === 'tool/ptc-dispatch' && event.data.isError === true
    const meta = 'meta' in event.data ? event.data.meta : undefined
    const jobId = !failed && meta && typeof meta === 'object' && 'previsJobId' in meta && typeof meta.previsJobId === 'string' ? meta.previsJobId : undefined
    return { ...context.state, settled: true, failed, ...(jobId ? { jobId } : {}) }
  },
  buildViewNode(context) {
    if (!context.state || !context.start) return null
    if (context.state.requiresJob && !context.state.jobId) return null
    const location = context.start.location
    const turn = location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
    const closed = turn?.status === 'closed'
    // Background creations belong to the session and remain visible when native tool steps fold.
    return { key: context.key, kind: 'uro-creation', id: context.id, target: 'chat',
      anchorSeq: creationAnchor(context.start.event.seq, context.state.kind === 'studio' ? turn?.data.get('turn-tail')?.closing?.finalNode.seq : undefined),
      location: { kind: 'session' }, visibility: 'visible', data: { ...context.state, turn: turn?.turn, settled: context.state.settled || closed } }
  },
}

function StudioCreation({ ctx, sessionId, data, inputActions, draft }: {
  ctx: Context; sessionId: string; data: CreationNodeData; inputActions: InputActions; draft: string
}) {
  const lang = useLanguage(), en = lang === 'en', t = translator(lang)
  const [job, setJob] = useState<Job>(), [error, setError] = useState(''), [retry, setRetry] = useState(0), [loaded, setLoaded] = useState(false)
  const [preview, setPreview] = useState<number>(), [cancelling, setCancelling] = useState(false)
  const [motionReference, setMotionReference] = useState(false)
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const result = await creationRpc<{ job?: Job; motionReference?: { state: string } }>(ctx, 'studio/creation-job', { sessionId, callId: data.callId }, controller.signal)
        if (controller.signal.aborted) return
        setJob(result.job); setLoaded(true); setError('')
        setMotionReference(Boolean(result.motionReference))
        if (result.motionReference && !data.settled) {
          const bridge = ctx.get('uroPrevisReferenceClient') as { prepare(scope: { sessionId: string; callId: string }): Promise<void> } | undefined
          if (bridge) void bridge.prepare({ sessionId, callId: data.callId }).catch(e => {
            if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'studio/motion-recording-failed')
          })
        }
        if (result.job ? pollable(result.job) : !data.settled) timer = setTimeout(poll, 2000)
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'studio/unavailable')
          timer = setTimeout(poll, 2000)
        }
      }
    }
    void poll(); return () => { controller.abort(); clearTimeout(timer) }
  }, [ctx, sessionId, data.callId, data.settled, retry])
  const ratio = String(job?.params?.aspect_ratio || job?.params?.size || '').match(/^(\d+)[:x/](\d+)$/)
  const waiting = job && pollable(job) && !job.results.length
  const confirming = job && confirmingSubmission(job)
  const follow = (index: number) => {
    if (!job) return
    const subject = job.prompt.length > 60 ? `${job.prompt.slice(0, 60)}…` : job.prompt
    inputActions.setDraft(`${draft.trim()}${draft.trim() ? '\n' : ''}${en ? `Edit image ${index + 1} from "${subject}"` : `继续修改“${subject}”的第 ${index + 1} 张图片`}：`)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[contenteditable=true]')?.focus())
  }
  return <section className="us-creation" aria-label={en ? 'Creation' : '对话创作'} data-creation-call={data.callId} data-status={job?.status || (!loaded && data.settled ? 'loading' : data.settled ? 'not-admitted' : 'preparing')}>
    <div className="us-creation-heading"><span className="us-turn-mark">{job?.kind === 'video' ? <Film/> : <Image/>}</span><strong>{job?.model || (en ? 'Preparing creation' : '准备创作')}</strong>
      {job && <span className="us-creation-price">{job.userPrice?.cost ? costText(job.userPrice.cost, true) : <>{t('taskQuote')} {job.userPrice?.credits != null ? `${job.userPrice.credits} ${t('creditsUnit')}` : en ? 'Not configured' : '未配置'}</>}</span>}
    </div>
    {!job && !error && <p className="us-creation-pending" role="status">{data.settled && loaded ? <CircleAlert/> : <LoaderCircle className="us-spin"/>}{data.settled ? !loaded ? en ? 'Loading task status...' : '正在读取任务状态…' : en ? 'Task was not submitted.' : '任务未提交，请查看对话中的具体原因。' : motionReference ? en ? 'Recording previs video...' : '正在录制白模参考视频…' : en ? 'Checking model and quote...' : '正在确认模型与报价…'}</p>}
    {job && <>
      {job.userPrice?.cost && <p className="us-footnote">{costText(job.userPrice.cost)} · 1 元 = {job.userPrice.cost.creditsPerYuan} 积分</p>}
      {!waiting && <p className="us-creation-status-line" data-phase={creationPhase(job)} role="status">
        {creationPhase(job) === 'completed' ? <Check aria-hidden/> : ['failed', 'unknown'].includes(job.status) ? <CircleAlert aria-hidden/> : creationPhase(job) === 'cancelled' ? <X aria-hidden/> : <LoaderCircle className="us-spin" aria-hidden/>}
        <span className="us-creation-status">{creationStatusText(job, en)}</span>
      </p>}
      <div className="us-turn-media" style={{ '--us-image-ratio': ratio && +ratio[1] && +ratio[2] ? `${ratio[1]}/${ratio[2]}` : job.kind === 'video' ? '16/9' : '1' } as CSSProperties}>
        {waiting && <WaitingImage job={job} label={creationStatusText(job, en)} labelClassName="us-creation-status"/>}
        {job.results.map(result => <div className="us-thread-result" key={result.index}>
          {result.type === 'image' ? <ImageResult job={job} index={result.index} onPreview={() => setPreview(result.index)}/>
            : <video src={jobMedia(job, result.index)} controls playsInline preload="metadata"/>}
          <div className="us-result-actions">
            {result.type === 'image' && <button className="us-command" onClick={() => follow(result.index)}><ArrowUpRight/>{t('continueImage')}</button>}
            <a className="us-icon" href={`${jobMedia(job, result.index)}&download=1`} download title={t('download')} aria-label={t('download')}><Download/></a>
          </div>
        </div>)}
      </div>
      {job.status === 'unknown' && <p className="us-footnote">{t(confirming ? 'submissionPolling' : 'submissionUnknown')}{!confirming && <IconButton title={en ? 'Refresh status' : '刷新状态'} onClick={() => setRetry(value => value + 1)}><RefreshCw/></IconButton>}</p>}
      {job.error && !confirming && <p className="us-creation-error" role="alert"><CircleAlert/><span>{errorText(job.error, lang, job.errorDetails)}</span></p>}
      {!terminal(job.status) && job.remoteId && <button className="us-command" disabled={cancelling} onClick={() => {
        setCancelling(true); void creationRpc<Job>(ctx, 'studio/cancel', { sessionId, id: job.id }).then(setJob).catch(e => setError(e.message)).finally(() => setCancelling(false))
      }}><X/>{t('cancel')}</button>}
    </>}
    {error && <p className="us-creation-error" role="alert"><CircleAlert/><span>{errorText(error, lang)}</span><IconButton title={en ? 'Refresh status' : '刷新状态'} onClick={() => setRetry(value => value + 1)}><RefreshCw/></IconButton></p>}
    {job && preview !== undefined && <ImageViewer job={job} index={preview} onClose={() => setPreview(undefined)}/>}
  </section>
}
type CreationProps = { sessionId: string; node: { data: CreationNodeData }; inputActions: InputActions; useInput: (selector: (input: { draft: string }) => string) => string }
export function registerCreations(ctx: Context) {
  ctx.effect(() => ctx.uiConversation.events.register(creationDefinition))
  registerCreationReceipts(ctx)
  ctx.slots.inject('conversation.chat.node', () => {
    // DSH supports new Chat kinds, but this release does not re-export ChatNodeDataMap for augmentation.
    const register = ctx.slots.register.bind(ctx.slots) as (options: { name: string; key: string }, component: (props: CreationProps) => ReactNode) => () => void
    return register({ name: 'conversation.chat.node', key: 'uro-creation' }, props => {
      const draft = props.useInput(input => input.draft)
      const data = props.node.data
      if (data.kind === 'previs') {
        const bridge = ctx.get('uroPrevisChat') as { render(props: { sessionId: string; data: CreationNodeData; inputActions: InputActions; draft: string }): ReactNode } | undefined
        return bridge?.render({ sessionId: props.sessionId, data, inputActions: props.inputActions, draft }) || null
      }
      return <StudioCreation ctx={ctx} sessionId={props.sessionId} data={data} inputActions={props.inputActions} draft={draft}/>
    })
  })
}
