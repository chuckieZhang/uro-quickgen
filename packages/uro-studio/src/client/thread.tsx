import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUpRight, Check, CircleAlert, Copy, Download, Image, ImagePlus, LoaderCircle, Maximize2, PanelLeft, PanelRight, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react'
import { providers, oneSynProviders, isOneSyn, pollable, terminal } from '../shared/catalog.js'
import type { Job } from '../shared/catalog.js'
import { costText } from '../shared/billing.js'
import { errorText, translator, useLanguage } from './i18n.js'
import { IconButton } from './composer.js'

export const jobMedia = (job: Job, index: number) => `/api/uro/studio/media?id=${encodeURIComponent(job.id)}&index=${index}`

export const confirmingSubmission = (job: Job) => isOneSyn(job.provider) && job.status === 'unknown' &&
  pollable(job) && !job.results.length && (!job.error || job.error === 'studio/submission-unconfirmed')

export function DirectSurface({ theme, children, footer, dialogs }: { theme: string; children: ReactNode; footer: ReactNode; dialogs: ReactNode }) {
  const t = translator(useLanguage())
  const [bounds, setBounds] = useState<CSSProperties>()
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-slot="main.conversation"] > div')
    if (!root) return
    const hidden = root.getAttribute('aria-hidden'), inert = root.inert
    const measure = () => {
      const box = root.getBoundingClientRect(), viewport = window.visualViewport
      const bottom = Math.min(box.bottom, viewport ? viewport.offsetTop + viewport.height : innerHeight)
      setBounds({ left: box.left, top: box.top, width: box.width, height: Math.max(0, bottom - box.top) })
    }
    // The portal keeps the native session/input state while its blank hero is covered.
    root.inert = true; root.setAttribute('aria-hidden', 'true')
    const observer = new ResizeObserver(measure)
    observer.observe(root); measure()
    window.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      observer.disconnect(); window.removeEventListener('resize', measure)
      window.visualViewport?.removeEventListener('resize', measure)
      root.inert = inert
      if (hidden === null) root.removeAttribute('aria-hidden'); else root.setAttribute('aria-hidden', hidden)
    }
  }, [])
  if (!bounds) return null
  return createPortal(<section className="us-direct-surface" data-theme={theme} style={bounds} aria-label={t('creationConversation')}>
    {children}<div className="us-direct-footer"><div className="us-direct-footer-inner">{footer}</div></div>{dialogs}
  </section>, document.body)
}

function VideoResult({ job, index }: { job: Job; index: number }) {
  const t = translator(useLanguage()), [size, setSize] = useState('')
  const resolution = job.params?.resolution
  return <>
    <video src={jobMedia(job, index)} controls preload="metadata" onLoadedMetadata={({ currentTarget: video }) => {
      if (video.videoWidth && video.videoHeight) setSize(video.videoWidth + '×' + video.videoHeight)
    }}/>
    {size && isOneSyn(job.provider) && <p className="us-footnote">{t('actualVideo')} {size}{resolution && <> · {t('requestedVideo')} {resolution}</>}</p>}
  </>
}

export function WaitingImage({ job, label, labelClassName = '' }: { job: Job; label?: string; labelClassName?: string }) {
  const t = translator(useLanguage()), [now, setNow] = useState(Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const seconds = Math.max(0, Math.floor((now - Date.parse(job.createdAt)) / 1000))
  const retrySeconds = Math.ceil(((job.localQueue?.retryAt || 0) - now) / 1000)
  const caption = confirmingSubmission(job) ? t('confirmingSubmission') :
    job.localQueue?.ahead ? t('queuedAhead').replace('{n}', String(job.localQueue.ahead)) :
    retrySeconds > 0 ? t('waitingCapacity').replace('{n}', String(retrySeconds)) :
    label || t(job.status === 'queued' ? 'queued' : job.kind === 'image' ? 'creatingImage' : 'generating')
  return <div className="us-generation-wait" data-testid="generation-wait" role="status" aria-label={caption}>
    <div className="us-generation-grain" aria-hidden/>
    <div className="us-generation-sweep" aria-hidden/>
    <div className="us-generation-frame" aria-hidden><Image/><span/><span/><span/><span/></div>
    <div className="us-generation-caption"><span className={`us-generation-label ${labelClassName}`}>{caption}</span>
      <span className="us-generation-clock" aria-hidden><LoaderCircle className="us-spin"/>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
    </div>
    {job.progress !== undefined && <progress value={job.progress} max={100} aria-label={t('generating')}/>}
  </div>
}

export function ImageResult({ job, index, onPreview }: { job: Job; index: number; onPreview: () => void }) {
  const t = translator(useLanguage()), [loaded, setLoaded] = useState(false), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0)
  return <div className="us-thread-image" data-loaded={loaded}>
    <button type="button" className="us-thread-image-open" aria-label={t('previewImage')} onClick={onPreview} disabled={!loaded}>
      <img key={retry} src={`${jobMedia(job, index)}&attempt=${retry}`} alt={job.prompt} onLoad={() => { setLoaded(true); setFailed(false) }} onError={() => setFailed(true)}/>
      {loaded && <span className="us-thread-expand" aria-hidden><Maximize2/></span>}
    </button>
    {!loaded && <div className="us-thread-image-loading" role="status">{failed ? <><CircleAlert/><span>{t('mediaUnavailable')}</span><button className="us-command" onClick={() => { setFailed(false); setRetry(value => value + 1) }}><RefreshCw/>{t('retryPreview')}</button></> : <><LoaderCircle className="us-spin"/><span>{t('loading')}</span></>}</div>}
  </div>
}

type ImageRole = 'image' | 'start' | 'end'
export interface ImageAction { role: ImageRole; disabled: boolean; add: (job: Job, index: number) => void }

function ReferenceActions({ job, index, actions, onClose }: {
  job: Job; index: number; actions?: ImageAction[]; onClose?: () => void
}) {
  const t = translator(useLanguage())
  return <>{actions?.map(({ role, disabled, add }) => {
    const Icon = role === 'image' ? ImagePlus : role === 'start' ? PanelLeft : PanelRight
    return <button type="button" key={role} className="us-command us-add-reference" disabled={disabled}
      onClick={() => { onClose?.(); add(job, index) }}>
      <Icon aria-hidden/>{t(role === 'image' ? 'addImageReference' : role === 'start' ? 'useFirstFrame' : 'useLastFrame')}
    </button>
  })}</>
}

export function ImageViewer({ job, index, onClose, imageActions }: { job: Job; index: number; onClose: () => void; imageActions?: ImageAction[] }) {
  const t = translator(useLanguage()), ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null, dialog = ref.current!
    dialog.showModal()
    return () => { dialog.close(); prior?.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={ref} className="us-image-viewer" aria-label={t('previewImage')} onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="us-image-viewer-toolbar"><span>{job.model}</span>
      <ReferenceActions job={job} index={index} actions={imageActions} onClose={onClose}/>
      <a className="us-icon" href={`${jobMedia(job, index)}&download=1`} download aria-label={t('download')} title={t('download')}><Download/></a><IconButton title={t('close')} onClick={onClose}><X/></IconButton></div>
    <img src={jobMedia(job, index)} alt={job.prompt}/>
  </dialog>
}

export function GenerationThread({ jobs, focusToken, locked, imageActions, onRecover, onContinue, onReuse, onCancel, canContinue }: {
  onRecover?: (job: Job) => void
  imageActions?: ImageAction[]
  jobs: Job[]; focusToken: number; locked: boolean; onContinue: (job: Job, index: number) => void; onReuse: (job: Job) => void
  onCancel: (job: Job) => Promise<void>; canContinue: (job: Job) => boolean
}) {
  const lang = useLanguage(), t = translator(lang), scroll = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null)
  const pinned = useRef(true), seen = useRef(''), [away, setAway] = useState(false), [copied, setCopied] = useState('')
  const [preview, setPreview] = useState<{ job: Job; index: number }>(), [cancelling, setCancelling] = useState(''), [error, setError] = useState('')
  const latest = jobs[0]?.id || ''
  const bottom = () => { const element = scroll.current; if (element) { element.scrollTo({ top: element.scrollHeight, behavior: 'instant' }); pinned.current = true; setAway(false) } }
  useLayoutEffect(() => {
    if (seen.current !== latest) { seen.current = latest; bottom() }
  }, [latest])
  useLayoutEffect(() => { bottom() }, [focusToken])
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (pinned.current) bottom() })
    if (content.current) observer.observe(content.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(''), 1800); return () => clearTimeout(timer) }, [copied])
  return <div className="us-thread-region">
    <div className="us-thread-scroll" ref={scroll} tabIndex={0} aria-label={t('creationConversation')} onScroll={() => {
      const element = scroll.current!
      pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
      setAway(!pinned.current)
    }}>
      <div className="us-thread-content" ref={content}>
        {!jobs.length && <p className="us-empty" role="status">{t('noJobs')}</p>}
        {[...jobs].reverse().map(job => {
          const confirming = confirmingSubmission(job)
          const receipt = ['studio/seedream-balance', 'studio/image-no-material', 'studio/no-task-receipt'].includes(job.error || '')
          const active = confirming || !terminal(job.status), success = ['completed', 'succeeded'].includes(job.status)
          const recoverable = job.status === 'failed' && job.kind === 'video' && isOneSyn(job.provider) &&
            (job.error === 'studio/video-https-required' || !job.remoteId && ['studio/seedance-capacity', 'studio/video-upload-failed'].includes(job.error || ''))
          const site = (isOneSyn(job.provider) ? oneSynProviders : providers).find(provider => provider.id === job.provider)
          const ratio = String(job.params?.aspect_ratio || job.params?.size || '').match(/^(\d+)[:x/](\d+)$/)
          return <article className="us-turn" key={job.id} data-job-id={job.id} data-status={job.status}>
            <div className="us-user-message">{job.continuation && <span className="us-followup-label"><Image aria-hidden/>{t('imageFollowup')}</span>}<p>{job.prompt}</p></div>
            <div className="us-assistant-message">
              <div className="us-turn-heading"><span className="us-turn-mark"><Sparkles aria-hidden/></span><strong>{job.model}</strong>
                <time dateTime={job.createdAt}>{new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(job.createdAt))}</time>
              </div>
              <div className="us-turn-media" style={{ '--us-image-ratio': ratio && Number(ratio[1]) > 0 && Number(ratio[2]) > 0 ? `${ratio[1]}/${ratio[2]}` : job.kind === 'video' ? '16/9' : '1' } as CSSProperties}>
                {active && !job.queueReleasedAt && !job.results.length && <WaitingImage job={job}/>}
                {job.results.map(result => <div key={result.index} className="us-thread-result">
                  {result.type === 'image' ? <ImageResult job={job} index={result.index} onPreview={() => setPreview({ job, index: result.index })}/>
                    : result.type === 'video' ? <VideoResult job={job} index={result.index}/> : <audio src={jobMedia(job, result.index)} controls preload="metadata"/>}
                  <div className="us-result-actions">
                    {result.type === 'image' && <ReferenceActions job={job} index={result.index} actions={imageActions}/>}
                    {result.type === 'image' && canContinue(job) && <button type="button" className="us-command us-continue" disabled={locked} onClick={() => onContinue(job, result.index)}><ArrowUpRight/>{t('continueImage')}</button>}
                    <a className="us-icon" href={`${jobMedia(job, result.index)}&download=1`} download aria-label={t('download')} title={t('download')}><Download/></a>
                    <IconButton title={t('usePrompt')} disabled={locked} onClick={() => onReuse(job)}><RefreshCw/></IconButton>
                    <IconButton title={t('copyPrompt')} onClick={() => { void navigator.clipboard.writeText(job.prompt).then(() => setCopied(job.id)).catch(() => setError('studio/clipboard-unavailable')) }}>{copied === job.id ? <Check/> : <Copy/>}</IconButton>
                    {job.userPrice?.credits != null && <span className="us-actual-cost">{t('taskQuote')} {job.userPrice.credits} {t('creditsUnit')}</span>}
                  </div>
                </div>)}
              </div>
              {job.userPrice?.cost && <p className="us-footnote">{costText(job.userPrice.cost)} · 1 元 = {job.userPrice.cost.creditsPerYuan} 积分</p>}
              {job.queueReleasedAt ? <p className="us-footnote" role="status">{t('queueReleased')}</p>
                : job.status === 'unknown' && !receipt && <p className="us-footnote">{t(confirming ? 'submissionPolling' : 'submissionUnknown')}</p>}
              {['cancelled', 'canceled', 'failed'].includes(job.status) && <p className="us-footnote" role="status">{t(job.status === 'failed' ? 'failed' : 'cancelled')}</p>}
              {job.error && !confirming && <div className="us-thread-error" role="alert"><CircleAlert/><p>{errorText(job.error, lang, recoverable || receipt ? undefined : job.errorDetails)}</p></div>}
              {(receipt || recoverable && job.errorDetails) && <details className="us-failure-details"><summary>{t('errorDetails')}</summary><pre>{receipt && t('localRequest') + ' ' + job.id + '\n'}{job.errorDetails}</pre></details>}
              {!active && !success && <div className="us-result-actions">
                {recoverable && onRecover && <button type="button" className="us-command" disabled={locked} onClick={() => onRecover(job)}><RotateCcw/>{t('recoverDraft')}</button>}
                <button className="us-command" disabled={locked} onClick={() => onReuse(job)}><RefreshCw/>{t('usePrompt')}</button>{site?.baseUrl && <a className="us-command" href={`${site.baseUrl}/`} target="_blank" rel="noreferrer"><ArrowUpRight/>{isOneSyn(job.provider) ? site.name : t('openStudio')}</a>}</div>}
              {active && (job.localQueue || job.remoteId && !isOneSyn(job.provider)) && <button className="us-command" disabled={cancelling === job.id} onClick={() => {
                setCancelling(job.id); setError(''); void onCancel(job).catch(e => setError(e instanceof Error ? e.message : 'studio/unavailable')).finally(() => setCancelling(''))
              }}>{cancelling === job.id ? <LoaderCircle className="us-spin"/> : <X/>}{t(job.localQueue ? 'cancelQueue' : 'cancel')}</button>}
            </div>
          </article>
        })}
        {error && <div className="us-thread-error" role="alert"><CircleAlert/><p>{errorText(error, lang)}</p><IconButton title={t('clearError')} onClick={() => setError('')}><X/></IconButton></div>}
      </div>
    </div>
    {away && <IconButton className="us-thread-bottom" title={t('latestCreation')} onClick={bottom}><ArrowDown/></IconButton>}
    {preview && <ImageViewer {...preview} imageActions={imageActions} onClose={() => setPreview(undefined)}/>}
  </div>
}
