import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { ArrowUp, AudioLines, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clapperboard, Film, History, Image, Images, KeyRound, Link2, LoaderCircle, Monitor, Moon, Plus, RefreshCw, RotateCcw, Scan, Search, SendHorizontal, Settings2, SlidersHorizontal, Sun, Trash2, Video, Volume2, Waves, X, Zap } from 'lucide-react'
import { GenerationModelButton } from './model-menu.js'
import { defaults, isOneSyn, options, referenceSlots, validateReferences } from '../shared/catalog.js'
import type { GenerationInput, Job, MediaKind, ProviderId, ProviderState, Quote, Reference, Role, StudioModel, Value } from '../shared/catalog.js'
import { costText } from '../shared/billing.js'
import { groupModels, modelGroupKey, modelGroupName } from '../shared/model-groups.js'
import type { ModelGroup } from '../shared/model-groups.js'
import { generationMode, selectModelRoute } from '../shared/model-selection.js'
import { errorText, translator, useLanguage } from './i18n.js'
import type { Label } from './i18n.js'
import { ModeSwitch } from './mode.js'
import type { ModeStore } from './mode.js'
import { useExitingValue } from './motion.js'
import { DirectSurface, GenerationThread, jobMedia } from './thread.js'

export interface Appearance { theme: 'auto' | 'dark' | 'light'; radius: number; compact: boolean }
type DraftReference = Reference & { preview?: string }
interface Draft { modelKey: string; groupKey?: string; mode?: string; kind: MediaKind; params: Record<string, Value>; refs: DraftReference[]; continuation?: GenerationInput['continuation'] | null }
interface ReferenceUpload { id: string; file: File; role: Role; preview: string; status: 'queued' | 'uploading' | 'failed'; error?: string }
const defaultAppearance: Appearance = { theme: 'auto', radius: 22, compact: false }
const drafts = new Map<string, Draft>()
function initialAppearance(): Appearance {
  try {
    const data = JSON.parse(localStorage.getItem('uro.studio.appearance.v1') || '{}')
    return { theme: ['auto', 'dark', 'light'].includes(data.theme) ? data.theme : 'auto', radius: Math.max(8, Math.min(40, Number(data.radius) || defaultAppearance.radius)), compact: data.compact === true }
  } catch { return defaultAppearance }
}
function initialDraft(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem('uro.studio.selection.v1') || '{}')
    return { modelKey: typeof saved.modelKey === 'string' ? saved.modelKey : '', groupKey: typeof saved.groupKey === 'string' ? saved.groupKey : undefined,
      mode: typeof saved.mode === 'string' ? saved.mode : undefined, kind: ['image', 'audio'].includes(saved.kind) ? saved.kind : 'video', params: {}, refs: [] }
  } catch { return { modelKey: '', kind: 'video', params: {}, refs: [] } }
}
function persistSelection(draft: Draft) {
  const { modelKey, groupKey, mode, kind } = draft
  try { localStorage.setItem('uro.studio.selection.v1', JSON.stringify({ modelKey, groupKey, mode, kind })) } catch {}
}
function draftWithModel(draft: Draft, next: StudioModel): Draft {
  const groupKey = modelGroupKey(next)
  return { ...draft, modelKey: next.key, groupKey, mode: generationMode(next), kind: next.kind,
    params: defaults(next, draft.groupKey === groupKey ? draft.params : {}),
    continuation: next.key === draft.modelKey ? draft.continuation : null }
}
function routeDraft(draft: Draft, group: ModelGroup, states: ProviderState[]) {
  return selectModelRoute(group.models, states, { preferredKey: draft.modelKey, references: draft.refs,
    mode: draft.groupKey === group.key ? draft.mode : undefined })
}
export function selectDraftModel(scope: string, group: ModelGroup, states: ProviderState[]) {
  const draft = drafts.get(scope) || initialDraft()
  const next = routeDraft(draft, group, states)
  if (!next) return false
  const selected = draftWithModel(draft, next)
  drafts.set(scope, selected)
  persistSelection(selected)
  return true
}
type RequestCall = <T>(endpoint: string, payload?: unknown, signal?: AbortSignal) => Promise<T>
export function IconButton({ title, children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  const [hint, setHint] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>()
  const button = useRef<HTMLButtonElement>(null), tooltip = useRef<HTMLSpanElement>(null)
  const hide = useCallback(() => { clearTimeout(timer.current); setHint(false) }, [])
  const show = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setHint(true), 450) }
  useEffect(() => () => clearTimeout(timer.current), [])
  useLayoutEffect(() => {
    if (!hint || !tooltip.current || !button.current) return
    const element = tooltip.current
    // A native popover keeps hints above the dialog without changing focus.
    element.setAttribute('popover', 'manual')
    element.showPopover()
    const anchor = button.current.getBoundingClientRect(), bounds = element.getBoundingClientRect()
    element.style.left = `${Math.max(8, Math.min(innerWidth - bounds.width - 8, anchor.left + (anchor.width - bounds.width) / 2))}px`
    element.style.top = `${anchor.top >= bounds.height + 16 ? anchor.top - bounds.height - 8 : anchor.bottom + 8}px`
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('keydown', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('keydown', hide)
    }
  }, [hint, hide])
  return <button ref={button} type="button" className={`us-icon ${className}`} aria-label={title}
    onPointerEnter={e => { if (e.pointerType !== 'touch' && !props.disabled) show() }} onPointerLeave={hide} onPointerDown={hide}
    onFocus={e => { if (e.currentTarget.matches(':focus-visible')) show() }} onBlur={hide} {...props}>
    {children}{hint && <span ref={tooltip} className="us-tooltip" role="tooltip">{title}</span>}
  </button>
}
export function QuickGenerateButton({ active = false, disabled, onClick }: { active?: boolean; disabled?: boolean; onClick: () => void }) {
  const t = translator(useLanguage())
  return <IconButton className="us-launch us-quick-generate" title={t(active ? 'exit' : 'quickGenerate')}
    aria-label={t('quickGenerate')} aria-pressed={active} disabled={disabled} onClick={onClick}><Clapperboard aria-hidden/></IconButton>
}
export function Dialog({ title, appearance, children, footer, onClose, kind, closing, returnFocus }: { title: string; appearance: Appearance; children: ReactNode; footer?: ReactNode; onClose: () => void; kind: string; closing: boolean; returnFocus: () => HTMLElement | null }) {
  const ref = useRef<HTMLDialogElement>(null)
  const HeadingIcon = kind === 'parameters' ? SlidersHorizontal : kind === 'models' ? Waves : kind === 'history' ? History : kind === 'settings' ? Settings2 : Images
  useEffect(() => {
    const element = ref.current!, previous = document.activeElement as HTMLElement | null
    element.showModal()
    const target = element.querySelector<HTMLElement>('[data-autofocus]') || element.querySelector<HTMLElement>('h2')
    target?.focus({ preventScroll: true })
    return () => { element.close(); const target = returnFocus() || previous; if (target?.isConnected) target.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={ref} className="us-dialog" data-theme={appearance.theme} data-panel={kind} data-closing={closing} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}
    onKeyDownCapture={e => { if (closing) { e.preventDefault(); e.stopPropagation(); return } if (e.key === 'Escape' && !e.nativeEvent.isComposing && !ref.current?.querySelector('select:open')) { e.preventDefault(); e.stopPropagation(); onClose() } }}
    onClick={e => { if (e.target === ref.current) { const r = ref.current.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose() } }}>
    <div className="us-dialog-header"><h2 tabIndex={-1}><span className="us-heading-icon"><HeadingIcon aria-hidden/></span>{title}</h2><IconButton title={translator(useLanguage())('close')} onClick={onClose}><X/></IconButton></div>
    <div className="us-dialog-body">{children}</div>
    {footer && <div className="us-dialog-actions">{footer}</div>}
  </dialog>
}
function ErrorNotice({ error, onClose }: { error: string; onClose?: () => void }) {
  const lang = useLanguage(), t = translator(lang)
  return <div className="us-error" role="alert"><CircleAlert aria-hidden/><p>{errorText(error, lang)}</p>{onClose && <IconButton title={t('clearError')} onClick={onClose}><X/></IconButton>}</div>
}
const roleLabel: Record<Role, Label> = { start: 'start', end: 'end', image: 'imageRef', video: 'videoRef', audio: 'audioRef' }
const kindIcon = { image: Image, video: Video, audio: AudioLines }
const roleIcon = { start: Image, end: Image, image: Images, video: Film, audio: AudioLines }
const modeLabel: Record<string, Label> = { image: 'image', video: 'video', audio: 'audio', image_edit: 'imageEdit', image_video: 'imageVideo', video_video: 'videoVideo', reference_video: 'referenceVideo' }

function ReferenceGallery({ references, uploads, locked, onInsert, onRemove, onDismiss, onRetry }: {
  references: DraftReference[]; uploads: ReferenceUpload[]; locked: boolean
  onInsert?: (imageNumber: number) => void
  onRemove: (reference: DraftReference) => void; onDismiss: (upload: ReferenceUpload) => void; onRetry: (upload: ReferenceUpload) => void
}) {
  const lang = useLanguage(), t = translator(lang)
  const root = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), preview = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(), restoringFocus = useRef(false), previewId = useId()
  const [activeId, setActiveId] = useState(''), [tabId, setTabId] = useState(''), [shown, setShown] = useState(false), [pinned, setPinned] = useState(false)
  const [edges, setEdges] = useState({ before: false, after: false })
  const items = [
    ...references.map(ref => ({
      id: ref.preview || ref.id, name: ref.name, role: ref.role, type: ref.type, preview: ref.preview,
      metadata: ref.metadata?.width && ref.metadata?.height ? `${ref.metadata.width} x ${ref.metadata.height}` : ref.metadata?.duration ? `${Number(ref.metadata.duration).toFixed(1)} s` : '',
      status: undefined, error: undefined, remove: () => onRemove(ref), retry: undefined,
    })),
    ...uploads.map(upload => ({
      id: upload.preview, name: upload.file.name, role: upload.role, type: upload.role === 'audio' || upload.role === 'video' ? upload.role : 'image', preview: upload.preview,
      metadata: '', status: upload.status, error: upload.error,
      remove: upload.status === 'failed' ? () => onDismiss(upload) : undefined,
      retry: upload.status === 'failed' ? () => onRetry(upload) : undefined,
    })),
  ]
  let imageIndex = 0
  const cards = items.map(item => {
    const number = item.role === 'image' ? ++imageIndex : 0
    const label = number ? `${t('imageRef')} ${number}` : t(roleLabel[item.role])
    const insert = number && onInsert && !item.status && !locked ? () => { close(); onInsert(number) } : undefined
    return { ...item, number, label, insert }
  })
  const activeIndex = cards.findIndex(item => item.id === activeId), active = cards[activeIndex]
  const focusId = cards.some(item => item.id === tabId) ? tabId : cards[0]?.id
  const cancelClose = () => clearTimeout(closeTimer.current)
  const close = useCallback((restore = false) => {
    clearTimeout(closeTimer.current); setShown(false); setPinned(false)
    if (restore) {
      restoringFocus.current = true
      track.current?.querySelector<HTMLButtonElement>(`[data-reference-id="${CSS.escape(activeId)}"]`)?.focus({ preventScroll: true })
      restoringFocus.current = false
    }
  }, [activeId])
  const deferClose = () => {
    cancelClose()
    if (!pinned && !preview.current?.contains(document.activeElement) && !track.current?.querySelector(':focus-visible')) closeTimer.current = setTimeout(() => close(), 180)
  }
  const reveal = (id: string, pin = false) => {
    cancelClose(); setActiveId(id); setTabId(id); setShown(true); setPinned(pin)
  }
  const ensureVisible = (id: string) => {
    const rail = track.current, button = rail?.querySelector<HTMLButtonElement>(`[data-reference-id="${CSS.escape(id)}"]`)
    if (!rail || !button) return
    const bounds = button.getBoundingClientRect(), viewport = rail.getBoundingClientRect()
    if (bounds.left < viewport.left + 12) rail.scrollLeft -= viewport.left + 12 - bounds.left
    else if (bounds.right > viewport.right - 12) rail.scrollLeft += bounds.right - viewport.right + 12
  }
  const navigate = (index: number, focus = false) => {
    const card = cards[index]
    if (!card) return
    reveal(card.id, pinned || !focus); ensureVisible(card.id)
    if (focus) track.current?.querySelector<HTMLButtonElement>(`[data-reference-id="${CSS.escape(card.id)}"]`)?.focus({ preventScroll: true })
  }
  const updateEdges = useCallback(() => {
    const rail = track.current
    if (!rail) return
    const before = rail.scrollLeft > 2, after = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2
    setEdges(previous => previous.before === before && previous.after === after ? previous : { before, after })
  }, [])
  const scroll = (direction: number) => {
    close()
    track.current?.scrollBy({ left: direction * track.current.clientWidth * .75, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  useLayoutEffect(() => {
    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    if (track.current) observer.observe(track.current)
    return () => observer.disconnect()
  }, [cards.length, updateEdges])
  useLayoutEffect(() => {
    const element = preview.current
    if (!element) return
    element.setAttribute('popover', 'manual')
    if (!shown || !active) { element.hidePopover(); return }
    // The top layer avoids clipping by the native composer's scrolling ancestors.
    element.showPopover()
    const position = () => {
      const button = track.current?.querySelector<HTMLButtonElement>(`[data-reference-id="${CSS.escape(active.id)}"]`)
      if (!button || !track.current) return
      const anchor = button.getBoundingClientRect(), rail = track.current.getBoundingClientRect()
      const width = element.offsetWidth, height = element.offsetHeight
      let left = anchor.left + (anchor.width - width) / 2, top = rail.top - height - 8, origin = '50% 100%'
      if (top < 8) {
        top = rail.bottom + 8; origin = '50% 0%'
        if (top + height > innerHeight - 8) {
          top = anchor.top + (anchor.height - height) / 2
          if (anchor.right + width + 20 <= innerWidth) { left = anchor.right + 12; origin = '0% 50%' }
          else if (anchor.left - width - 12 >= 8) { left = anchor.left - width - 12; origin = '100% 50%' }
        }
      }
      element.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, left))}px`
      element.style.top = `${Math.max(8, Math.min(innerHeight - height - 8, top))}px`
      element.style.transformOrigin = origin
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    const observer = new ResizeObserver(position)
    observer.observe(element)
    return () => { observer.disconnect(); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true) }
  }, [shown, active?.id])
  useLayoutEffect(() => {
    if (pinned) preview.current?.querySelector<HTMLButtonElement>('.us-reference-close')?.focus({ preventScroll: true })
  }, [pinned])
  useEffect(() => {
    if (!shown) return
    const outside = (event: Event) => { if (!root.current?.contains(event.target as Node)) close() }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(pinned || !!root.current?.contains(document.activeElement)) }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape, true) }
  }, [shown, pinned, close])
  useEffect(() => () => clearTimeout(closeTimer.current), [])
  useEffect(() => { if (!active) close() }, [active?.id, close])
  const media = (item: typeof cards[number], full = false) => item.preview && item.type === 'image' ? <img src={item.preview} alt={item.name} draggable={false}/> : item.preview && item.type === 'video' ? <video src={item.preview} controls={full} muted playsInline preload="metadata" aria-label={item.name}/> : item.preview && item.type === 'audio' && full ? <audio src={item.preview} controls preload="metadata" aria-label={item.name}/> : <span className="us-asset-media">{item.type === 'audio' ? <AudioLines aria-hidden/> : item.type === 'image' ? <Images aria-hidden/> : <Video aria-hidden/>}</span>
  return <div ref={root} className="us-reference-stack" data-overflow={edges.before || edges.after}>
    <div ref={track} className="us-reference-track" role="list" aria-label={t('references')} onScroll={updateEdges}>
      {cards.map((item, index) => <div className="us-asset" role="listitem" key={item.id} data-status={item.status} data-active={shown && item.id === activeId}
        onPointerEnter={e => { if (e.pointerType !== 'touch' && !pinned) reveal(item.id) }} onPointerLeave={deferClose}
        style={{ '--us-tilt': `${[-4, 2, -2, 3][index % 4]}deg`, '--us-stack-y': `${index % 2 * 3}px`, '--us-stack-order': index + 1 } as CSSProperties}>
        <button type="button" className="us-asset-trigger" data-reference-id={item.id}
          aria-label={item.insert ? `${t('insertReference')} ${item.label}` : `${t('previewReference')} ${item.name}`}
          title={item.insert ? `${t('insertReference')} ${item.label}` : undefined}
          aria-description={item.status ? t(item.status === 'failed' ? 'uploadFailed' : item.status === 'queued' ? 'waitingUpload' : 'uploading') : item.insert ? item.name : item.label}
          aria-haspopup={item.insert ? undefined : 'dialog'} aria-expanded={item.insert ? undefined : shown && item.id === activeId} aria-controls={item.insert ? undefined : previewId} tabIndex={focusId === item.id ? 0 : -1}
          onMouseDown={e => { if (item.insert && e.button === 0) e.preventDefault() }}
          onFocus={e => { if (!restoringFocus.current && e.currentTarget.matches(':focus-visible')) reveal(item.id, pinned) }}
          onClick={item.insert ?? (() => reveal(item.id, true))} onKeyDown={e => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
            e.preventDefault()
            navigate(e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1 : Math.max(0, Math.min(cards.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1))), true)
          }}>
          <span className="us-asset-paper"><span className="us-asset-thumb">{media(item)}
            {item.status && <span className="us-upload-state" aria-label={t(item.status === 'failed' ? 'uploadFailed' : item.status === 'queued' ? 'waitingUpload' : 'uploading')}>{item.status === 'failed' ? <CircleAlert aria-hidden/> : item.status === 'uploading' ? <LoaderCircle className="us-spin" aria-hidden/> : <History aria-hidden/>}</span>}
          </span><span className="us-asset-caption" aria-hidden><span>{String(onInsert && item.number || index + 1).padStart(2, '0')}</span>{item.role === 'start' || item.role === 'end' ? <span>{t(roleLabel[item.role])}</span> : item.type === 'video' ? <Film/> : item.type === 'audio' ? <AudioLines/> : <Image/>}</span></span>
        </button>
        {item.insert && <button type="button" className="us-asset-preview" title={t('previewReference')}
          aria-label={`${t('previewReference')} ${item.name}`} aria-haspopup="dialog" aria-expanded={shown && item.id === activeId} aria-controls={previewId}
          tabIndex={focusId === item.id ? 0 : -1} onClick={() => reveal(item.id, true)}/>}
      </div>)}
    </div>
    <div className="us-stack-nav"><IconButton title={t('previousReferences')} disabled={!edges.before} onClick={() => scroll(-1)}><ChevronLeft aria-hidden/></IconButton><IconButton title={t('nextReferences')} disabled={!edges.after} onClick={() => scroll(1)}><ChevronRight aria-hidden/></IconButton></div>
    {active && <div ref={preview} id={previewId} className="us-reference-preview" role="dialog" aria-label={`${t('previewReference')} ${active.name}`} onPointerEnter={cancelClose} onPointerLeave={deferClose}
      onKeyDown={e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key) && !(e.target instanceof HTMLMediaElement)) { e.preventDefault(); navigate(activeIndex + (e.key === 'ArrowRight' ? 1 : -1)) } }}>
      <div className="us-preview-heading"><span>{active.label}</span><span className="us-preview-count">{activeIndex + 1} / {cards.length}</span><IconButton title={t('closePreview')} className="us-reference-close" onClick={() => close(true)}><X aria-hidden/></IconButton></div>
      {active.insert ? <button key={active.id} type="button" className="us-preview-media" aria-label={`${t('insertReference')} ${active.label}`}
        title={`${t('insertReference')} ${active.label}`} onMouseDown={e => e.preventDefault()} onClick={active.insert}>{media(active, true)}</button>
        : <div key={active.id} className="us-preview-media">{media(active, true)}</div>}
      <div className="us-asset-meta"><strong title={active.name}>{active.name}</strong><span>{active.status ? t(active.status === 'failed' ? 'uploadFailed' : active.status === 'queued' ? 'waitingUpload' : 'uploading') : active.metadata || active.label}</span></div>
      {active.error && <p className="us-preview-error" role="alert">{errorText(active.error, lang)}</p>}
      <div className="us-preview-actions"><IconButton title={t('previousReference')} disabled={activeIndex === 0} onClick={() => navigate(activeIndex - 1)}><ChevronLeft aria-hidden/></IconButton><IconButton title={t('nextReference')} disabled={activeIndex === cards.length - 1} onClick={() => navigate(activeIndex + 1)}><ChevronRight aria-hidden/></IconButton><span className="us-spacer"/>
        {active.retry && <IconButton title={`${t('retryUpload')} ${active.name}`} disabled={locked} onClick={() => { close(true); active.retry?.() }}><RotateCcw aria-hidden/></IconButton>}
        {active.remove && <IconButton title={`${t('remove')} ${active.name}`} disabled={locked} onClick={() => {
          const next = cards[activeIndex + 1] || cards[activeIndex - 1]
          if (next) reveal(next.id, true); else close(true)
          active.remove?.()
        }}><Trash2 aria-hidden/></IconButton>}
      </div>
    </div>}
  </div>
}

function Connections({ states, request }: { states: ProviderState[]; request: RequestCall; onChange: (state: ProviderState) => void }) {
  const t = translator(useLanguage())
  if (!states.some(state => isOneSyn(state.id))) return <HubConnection states={states} request={request}/>
  return <>{states.map(state => <div className="us-connection" key={state.id}>
    <div className="us-connection-info"><div className="us-connection-name"><span className="us-dot" data-online={state.online}/>{state.name}</div>
      <div className="us-connection-status"><span>{t(state.online ? 'online' : 'offline')}</span><span className="us-meta-dot"/><span>{state.models.length} {t('models')}</span></div>
    </div>
    <a className="us-command" href={state.baseUrl} target="_blank" rel="noreferrer"><Settings2/>{t('console')}</a>
  </div>)}</>
}
function HubConnection({ states, request }: { states: ProviderState[]; request: RequestCall }) {
  const lang = useLanguage(), t = translator(lang)
  const [hub, setHub] = useState<{ url: string; online: boolean }>(), [error, setError] = useState('')
  useEffect(() => {
    let active = true
    request<{ url: string; online: boolean }>('hub-info', {}).then(value => { if (active) setHub(value) })
      .catch(error => { if (active) setError(error instanceof Error ? error.message : 'studio/hub-unavailable') })
    return () => { active = false }
  }, [request])
  return <>
      <div className="us-connection">
        <div className="us-connection-info"><div className="us-connection-name"><span className="us-dot" data-online={hub?.online}/>Studio Hub</div>
          <div className="us-connection-status"><span>{t(hub?.online ? 'online' : 'offline')}</span>
            <span className="us-meta-dot"/><span>{groupModels(states.filter(state => state.online).flatMap(state => state.models)).length} {t('models')}</span>
          </div>
        </div>
        {hub && <a href={hub.url} target="_blank" rel="noreferrer" className="us-command"><Settings2/>{lang === 'zh' ? '管理后台' : 'Manage backend'}</a>}
      </div>
    {error && <ErrorNotice error={error} onClose={() => setError('')}/>}
  </>
}
function AppearancePanel({ value, onChange }: { value: Appearance; onChange: (value: Appearance) => void }) {
  const t = translator(useLanguage())
  return <>
    <div className="us-field"><span>{t('theme')}</span><div className="us-themes" role="group" aria-label={t('theme')}>
      {([['auto', Monitor], ['dark', Moon], ['light', Sun]] as const).map(([theme, Icon]) => <button key={theme} aria-pressed={value.theme === theme} onClick={() => onChange({ ...value, theme })}>
        <span className="us-theme-preview" data-preview={theme} aria-hidden><span className="us-theme-window"><i/><i/><i/><span/><b/></span></span>
        <span className="us-theme-label"><Icon aria-hidden/>{t(theme)}</span><span className="us-theme-check" aria-hidden>{value.theme === theme && <Check/>}</span>
      </button>)}
    </div></div>
    <label className="us-field"><span className="us-field-title">{t('radius')} <output>{value.radius}<small>px</small></output></span><input aria-label={t('radius')} type="range" min="8" max="40" step="2" value={value.radius} style={rangeStyle(value.radius, 8, 40)} onChange={e => onChange({ ...value, radius: Number(e.target.value) })}/></label>
    <div className="us-field"><span>{t('spacing')}</span><div className="us-segment" role="group" aria-label={t('spacing')}>
      {[false, true].map(compact => <button key={String(compact)} aria-pressed={compact === value.compact} onClick={() => onChange({ ...value, compact })}>{t(compact ? 'compact' : 'comfortable')}</button>)}
    </div></div>
  </>
}
function rangeStyle(value: number, min: number, max: number): CSSProperties {
  return { '--us-range': `${Math.max(0, Math.min(100, (value - min) / (max - min) * 100))}%` } as CSSProperties
}
function ModelPicker({ states, selected, kind, onSelect }: { states: ProviderState[]; selected?: StudioModel; kind: MediaKind; onSelect: (group: ModelGroup) => void }) {
  const t = translator(useLanguage()), [search, setSearch] = useState(''), [focusedKey, setFocusedKey] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const groups = groupModels(states.filter(state => state.online).flatMap(state => state.models).filter(model => model.kind === kind))
  const searchable = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '')
  const query = searchable(search.trim())
  const matches = groups.filter(group => searchable(group.name).includes(query) || group.models.some(model => searchable(model.name).includes(query)))
  const currentKey = matches.find(group => group.models.some(model => model.key === selected?.key))?.key || matches[0]?.key
  const tabKey = matches.some(group => group.key === focusedKey) ? focusedKey : currentKey
  const navigate = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=option]'))
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    e.preventDefault(); items[next]?.focus()
  }
  return <>
    <div className="us-search-wrap"><Search aria-hidden/><input ref={searchInput} className="us-search" type="search" aria-label={t('search')} placeholder={t('search')} value={search} onChange={e => setSearch(e.target.value)} data-autofocus/>{search && <IconButton title={t('clearSearch')} onClick={() => { setSearch(''); searchInput.current?.focus() }}><X aria-hidden/></IconButton>}</div>
    <div className="us-model-count" aria-live="polite">{matches.length} {t('models')}</div>
    <div className="us-model-list" role="listbox" aria-label={t('model')} onKeyDown={navigate}>
      {matches.map(group => {
        const ModelIcon = kindIcon[group.kind], chosen = group.models.some(model => model.key === selected?.key)
        return <button type="button" role="option" className="us-model-item" key={group.key} data-model-group={group.key} aria-selected={chosen}
          tabIndex={tabKey === group.key ? 0 : -1} onFocus={() => setFocusedKey(group.key)} onClick={() => onSelect(group)}>
          <span className="us-model-symbol"><ModelIcon aria-hidden/></span><span className="us-model-name">{group.name}</span><span className="us-model-check">{chosen && <Check aria-hidden/>}</span>
        </button>
      })}
      {!matches.length && <div className="us-empty"><Search aria-hidden/><p>{t('empty')}</p></div>}
    </div>
  </>
}
function ParameterPanel({ model, params, modes, onModeChange, onChange }: {
  model: StudioModel; params: Record<string, Value>; modes: string[]; onModeChange: (mode: string) => void; onChange: (params: Record<string, Value>) => void
}) {
  const t = translator(useLanguage()), ModelIcon = kindIcon[model.kind]
  const update = (field: string, value: Value) => onChange(defaults(model, { ...params, [field]: value }))
  const ratios = options(model, 'aspect_ratio', params)
  return <>
    <div className="us-model-context"><span className="us-model-symbol"><ModelIcon aria-hidden/></span><div><strong>{modelGroupName(model)}</strong><span>{t(modeLabel[generationMode(model)] || model.kind)}</span></div></div>
    {modes.length > 1 && <label className="us-field"><span>{t('generationMode')}</span><div className="us-select"><select aria-label={t('generationMode')} value={generationMode(model)} onChange={event => onModeChange(event.target.value)}>
      {modes.map(mode => <option key={mode} value={mode}>{t(modeLabel[mode] || model.kind)}</option>)}
    </select><ChevronDown aria-hidden/></div></label>}
    {ratios.length > 0 && <div className="us-field"><span>{t('aspect_ratio')}</span><div className="us-ratios" role="group" aria-label={t('aspect_ratio')}>
      {ratios.map(value => {
        const match = String(value).match(/^(\d+):(\d+)$/), ratio = match ? Number(match[1]) / Number(match[2]) : 1
        return <button type="button" key={String(value)} aria-pressed={params.aspect_ratio === value} disabled={model.params.aspect_ratio.fixed} onClick={() => update('aspect_ratio', value)}>
          <span className="us-ratio-symbol" aria-hidden>{match ? <span style={{ width: `${Math.min(22, 22 * ratio)}px`, height: `${Math.min(22, 22 / ratio)}px` }}/> : <Scan/>}</span><span>{value === 'fit' ? t('fit') : String(value)}</span>
        </button>
      })}
    </div></div>}
    <div className="us-parameter-fields">{(['resolution', 'duration', 'video_length', 'quality', 'size', 'n'] as const).map(field => {
      const values = field === 'n' ? model.quantities : options(model, field, params)
      if (!values.length || field === 'n' && values.length === 1 && values[0] === 1) return null
      const duration = field === 'duration' || field === 'video_length'
      const step = Number(values[1]) - Number(values[0])
      const continuous = duration && values.length > 4 && step > 0 && values.every((v, index) => typeof v === 'number' && (index === 0 || v - Number(values[index - 1]) === step))
      if (continuous) return <label className="us-field us-duration" key={field}>
        <span className="us-field-title">{t(field)}<output>{String(params[field])}<small>{t('seconds')}</small></output></span>
        <input type="range" aria-label={t(field)} min={Number(values[0])} max={Number(values.at(-1))} step={step} value={Number(params[field])} style={rangeStyle(Number(params[field]), Number(values[0]), Number(values.at(-1)))} disabled={model.params[field]?.fixed} onChange={e => update(field, Number(e.target.value))}/>
        <span className="us-range-limits" aria-hidden><span>{String(values[0])} s</span><span>{String(values.at(-1))} s</span></span>
      </label>
      if (field === 'resolution' && values.length <= 4) return <div className="us-field" key={field}><span>{t(field)}</span><div className="us-segment" role="group" aria-label={t(field)}>
        {values.map(value => <button type="button" key={String(value)} aria-pressed={params[field] === value} disabled={model.params[field]?.fixed} onClick={() => update(field, value)}>{String(value)}</button>)}
      </div></div>
      return <label className="us-field" key={field}><span>{t(field)}</span><div className="us-select"><select disabled={values.length === 1 || model.params[field]?.fixed} value={String(params[field] ?? '')} onChange={e => {
        const value = values.find(value => String(value) === e.target.value)!
        update(field, value)
      }}>{values.map(value => <option key={String(value)} value={String(value)}>{String(value)}{duration ? ' s' : ''}</option>)}</select><ChevronDown aria-hidden/></div></label>
    })}</div>
    {model.params.generate_audio && <label className="us-switch-row"><span><Volume2 aria-hidden/>{t('generate_audio')}</span><input type="checkbox" role="switch" className="us-switch" checked={params.generate_audio === true} disabled={model.params.generate_audio.fixed} onChange={e => onChange({ ...params, generate_audio: e.target.checked })}/></label>}
  </>
}
type StudioComposerProps = Pick<PropsRuntime<'conversation.composer.bar'>,
  'sessionId' | 'inputActions' | 'useInput' | 'variant' | 'accessory' | 'disabled' | 'blocked' | 'onRequestWorkspace'>
export function StudioComposer(props: StudioComposerProps & { quick: boolean; ctx: Context; onExit: () => void; modeStore: ModeStore }) {
  const { ctx, onExit, sessionId, inputActions } = props, scope = sessionId || 'no-session'
  const lang = useLanguage(), t = translator(lang), prompt = props.useInput(state => state.draft) || ''
  const [draft, setDraft] = useState<Draft>(() => drafts.get(scope) || initialDraft())
  const [appearance, setAppearance] = useState(initialAppearance), [states, setStates] = useState<ProviderState[]>([])
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false), [uploading, setUploading] = useState(false)
  const [panel, setPanel] = useState<'models' | 'parameters' | 'settings' | 'reference' | null>(null)
  const visiblePanel = useExitingValue(panel), panelFocus = useRef<HTMLElement | null>(null)
  const [settingsTab, setSettingsTab] = useState<'appearance' | 'connections'>('appearance'), [jobs, setJobs] = useState<Job[]>([])
  const [quote, setQuote] = useState<Quote>({ credits: null, estimated: true, source: 'unavailable' }), [quoteLoading, setQuoteLoading] = useState(false)
  const [threadFocus, setThreadFocus] = useState(0), [quoteEpoch, setQuoteEpoch] = useState(0)
  const [historyHidden, setHistoryHidden] = useState(false)
  const [uploads, setUploads] = useState<ReferenceUpload[]>([])
  const [url, setUrl] = useState(''), [duration, setDuration] = useState(''), [role, setRole] = useState<Role>('image')
  const file = useRef<HTMLInputElement>(null), textarea = useRef<HTMLTextAreaElement>(null), mounted = useRef(true)
  const submission = useRef<{ id: string; signature: string } | null>(null), uploadAbort = useRef<AbortController>()
  const pendingPreviews = useRef(new Set<string>())
  const jobsEpoch = useRef(0)
  const request: RequestCall = useCallback(async (endpoint, payload = {}, signal) => {
    const connection = ctx.get('connection') as ConnectionHandle
    const response = await connection.rpc.call('/api', `uro/studio/${endpoint}`, payload, signal)
    if (!response.ok) throw new Error(response.error.message)
    return response.value as never
  }, [ctx])
  const model = states.flatMap(s => s.models).find(m => m.key === draft.modelKey)
  const modelGroups = groupModels(states.filter(state => state.online).flatMap(state => state.models))
  const modelGroup = model && modelGroups.find(group => group.key === modelGroupKey(model))
  const generationModes = [...new Set(modelGroup?.models.map(generationMode) || [])]
  const locked = busy || uploading || Boolean(props.disabled) || !sessionId
  function insertReference(number: number) {
    const field = textarea.current
    if (!field || field.disabled || !inputActions) return
    const { selectionStart: start, selectionEnd: end, value } = field
    const token = `@${lang === 'zh' ? '参考图' : 'Image'}${number}`
    const text = token + (/^\d/.test(value.slice(end)) ? ' ' : '')
    field.focus({ preventScroll: true })
    if (value.length - (end - start) + text.length > field.maxLength) {
      setError('studio/prompt-invalid')
      return
    }
    field.setRangeText(text, start, end, 'end')
    inputActions.setDraft(field.value)
    if (error === 'studio/prompt-invalid') setError('')
  }
  function removeReference(ref: DraftReference) {
    if (props.quick && ref.role === 'image') {
      const images = draft.refs.filter(r => r.role === 'image')
      const removed = images.indexOf(ref) + 1
      const next = prompt.replace(/@(参考图|Image)([1-9]\d*)/g, (match, label, digits) => {
        const number = Number(digits)
        if (number === removed) return ''
        return number > removed && number <= images.length ? `@${label}${number - 1}` : match
      })
      if (next !== prompt) inputActions?.setDraft(next)
    }
    if (ref.preview) URL.revokeObjectURL(ref.preview)
    updateDraft({ refs: draft.refs.filter(r => r.id !== ref.id) })
  }
  const hasThread = Boolean(sessionId && (props.quick ? !historyHidden && (jobs.length || threadFocus) : jobs.length))
  const canContinue = (job: Job) => Boolean(!props.quick && model?.supportsContinuation && ['completed', 'succeeded'].includes(job.status) && job.results.some(result => result.type === 'image') && (model.provider !== 'leostudio' || job.provider === 'leostudio'))
  const updateDraft = useCallback((update: Partial<Draft>) => setDraft(previous => {
    const next = { ...previous, ...update }; drafts.set(scope, next)
    persistSelection(next)
    return next
  }), [scope])
  const fail = (e: unknown) => { if (mounted.current) setError(e instanceof Error ? e.message : 'studio/unavailable') }
  const refresh = useCallback(async (force = false) => {
    setLoading(true)
    try { const result = await request<{ providers: ProviderState[] }>('catalog', { refresh: force }); if (mounted.current) setStates(result.providers) }
    catch (e) { fail(e) }
    finally { if (mounted.current) setLoading(false) }
  }, [request])
  const refreshJobs = useCallback(async () => {
    if (!sessionId) return
    const epoch = ++jobsEpoch.current
    try { const result = await request<{ jobs: Job[] }>('jobs', { sessionId }); if (mounted.current && epoch === jobsEpoch.current) setJobs(result.jobs) }
    catch (e) { fail(e) }
  }, [request, sessionId])
  useEffect(() => {
    mounted.current = true
    void refresh(); void refreshJobs()
    return () => { mounted.current = false; uploadAbort.current?.abort(); for (const preview of pendingPreviews.current) URL.revokeObjectURL(preview); pendingPreviews.current.clear() }
  }, [refresh, refreshJobs])
  useEffect(() => { const timer = setInterval(() => { if (document.visibilityState === 'visible') void refreshJobs() }, 5000); return () => clearInterval(timer) }, [refreshJobs])
  useEffect(() => {
    if (loading || model) return
    const available = states.filter(state => state.online).flatMap(state => state.models)
    const groups = groupModels(available.filter(model => model.kind === draft.kind))
    const direct = states.some(state => isOneSyn(state.id))
    const group = groups.find(group => group.key === draft.groupKey) ?? (!draft.groupKey || direct ? groups[0] : undefined)
      ?? (direct && draft.kind === 'audio' ? groupModels(available)[0] : undefined)
    const first = group && selectModelRoute(group.models, states, { mode: direct ? undefined : draft.mode, references: draft.refs })
    if (first && draft.refs.length === 0 && !draft.continuation) updateDraft({ kind: first.kind, modelKey: first.key, groupKey: group!.key, mode: generationMode(first), params: defaults(first, draft.params) })
  }, [states, loading, model, draft.kind, draft.groupKey, draft.mode, draft.refs, draft.continuation, draft.params, updateDraft])
  useEffect(() => {
    if (model && (Object.keys(draft.params).length === 0 || !draft.groupKey)) updateDraft({ groupKey: modelGroupKey(model), mode: generationMode(model), params: defaults(model, draft.params) })
  }, [model, draft.groupKey, draft.params, updateDraft])
  const payload = (): GenerationInput => ({ requestId: crypto.randomUUID(), sessionId: sessionId || 'no-session', provider: model!.provider, model: model!.id, mode: model!.mode, prompt, params: draft.params,
    references: draft.refs.map(({ preview: _preview, ...reference }) => reference), ...(draft.continuation ? { continuation: draft.continuation } : {}) })
  const quoteSignature = JSON.stringify([model?.key, draft.params, draft.refs.map(r => r.id), draft.continuation])
  useEffect(() => {
    setQuote({ credits: null, estimated: true, source: 'unavailable' })
    if (!model || !sessionId || Object.keys(draft.params).length === 0) return
    if (!draft.continuation) { try { validateReferences(model, draft.refs) } catch { return } }
    const controller = new AbortController()
    setQuoteLoading(true)
    const timer = setTimeout(() => {
      void request<Quote>('estimate', { ...payload(), prompt: '' }, controller.signal)
        .then(result => { if (!controller.signal.aborted) setQuote(result) })
        .catch(error => { if (!controller.signal.aborted) fail(error) })
        .finally(() => { if (!controller.signal.aborted) setQuoteLoading(false) })
    }, 450)
    return () => { clearTimeout(timer); controller.abort(); setQuoteLoading(false) }
  }, [quoteSignature, sessionId, request, quoteEpoch])
  function chooseModel(next: StudioModel, closePanel = true) {
    if (draft.refs.length) { try { validateReferences(next, draft.refs) } catch (error) { fail(error); return } }
    for (const preview of pendingPreviews.current) URL.revokeObjectURL(preview)
    pendingPreviews.current.clear(); setUploads([])
    updateDraft(draftWithModel(draft, next))
    if (closePanel) setPanel(null)
    setError('')
  }
  function chooseGroup(group: ModelGroup) {
    const next = routeDraft(draft, group, states)
    if (!next) { setError(draft.refs.length ? 'studio/reference-unsupported' : 'studio/model-unavailable'); return false }
    chooseModel(next)
    if (props.quick) requestAnimationFrame(() => textarea.current?.focus({ preventScroll: true }))
    return true
  }
  function changeGenerationMode(mode: string) {
    if (!modelGroup) return
    const next = selectModelRoute(modelGroup.models, states, { mode, preferredKey: model?.key, references: draft.refs })
    if (!next) { setError(draft.refs.length ? 'studio/reference-unsupported' : 'studio/model-unavailable'); return }
    chooseModel(next, false)
  }
  function changeKind(kind: MediaKind) {
    if (draft.refs.length) { setError('studio/reference-unsupported'); return }
    const group = modelGroups.find(group => group.kind === kind)
    if (group) chooseGroup(group)
  }
  function changeAppearance(value: Appearance) {
    setAppearance(value)
    try { localStorage.setItem('uro.studio.appearance.v1', JSON.stringify(value)) } catch {}
  }
  async function recoverDraft(job: Job) {
    if (locked || loading || uploads.length || props.blocked || job.sessionId !== sessionId) return
    if ((prompt && prompt !== job.prompt || draft.refs.length || draft.continuation) && !window.confirm(t('replaceDraft'))) return
    setBusy(true); setError('')
    try {
      const saved = await request<Pick<GenerationInput, 'model' | 'params' | 'prompt' | 'references'>>('recover-draft', { id: job.id, sessionId })
      if (!mounted.current) return
      const target = states.filter(s => s.online && s.id === job.provider).flatMap(s => s.models)
        .find(m => m.id === saved.model && m.kind === job.kind)
      if (!target) throw new Error('studio/model-unavailable')
      validateReferences(target, saved.references)
      const refs = saved.references.map((ref, index) => ({ ...ref, preview: ref.type === 'image'
        ? '/api/uro/studio/draft-preview?' + new URLSearchParams({ id: job.id, sessionId: job.sessionId, index: String(index) })
        : undefined }))
      for (const ref of draft.refs) if (ref.preview?.startsWith('blob:')) URL.revokeObjectURL(ref.preview)
      updateDraft({ modelKey: target.key, groupKey: modelGroupKey(target), kind: target.kind,
        mode: generationMode(target), params: defaults(target, saved.params), refs, continuation: null })
      inputActions?.setDraft(saved.prompt)
      setQuoteEpoch(value => value + 1)
      requestAnimationFrame(() => textarea.current?.focus({ preventScroll: true }))
    } catch (e) { fail(e) }
    finally { if (mounted.current) setBusy(false) }
  }
  async function generate() {
    if (props.blocked || locked || !model || !prompt.trim() || uploads.length) return
    if (!draft.continuation) { try { validateReferences(model, draft.refs) } catch (e) { fail(e); return } }
    setBusy(true); setError('')
    if (!quote.priceToken || quoteLoading) { setBusy(false); setQuoteEpoch(value => value + 1); return }
    const data = { ...payload(), priceToken: quote.priceToken }, signature = JSON.stringify({ ...data, requestId: '', priceToken: '' })
    if (submission.current?.signature !== signature) submission.current = { signature, id: data.requestId }
    data.requestId = submission.current.id
    try {
      const job = await request<Job>('generate', data)
      if (!mounted.current) return
      jobsEpoch.current++
      setJobs(previous => [job, ...previous.filter(item => item.id !== job.id)])
      submission.current = null
      inputActions?.setDraft('')
      for (const ref of draft.refs) if (ref.preview) URL.revokeObjectURL(ref.preview)
      for (const preview of pendingPreviews.current) URL.revokeObjectURL(preview)
      pendingPreviews.current.clear(); setUploads([])
      updateDraft({ refs: [], continuation: undefined })
      setPanel(null); setHistoryHidden(false); setThreadFocus(value => value + 1)
      requestAnimationFrame(() => textarea.current?.focus({ preventScroll: true }))
    } catch (e) { fail(e); if (e instanceof Error && e.message === 'studio/price-changed') setQuoteEpoch(value => value + 1) }
    finally { if (mounted.current) setBusy(false) }
  }
  function addRole(next: Role) {
    if (!model || locked) return
    const frames = ['start', 'end'].includes(next)
    if (draft.refs.some(r => ['start', 'end'].includes(r.role) !== frames)) { setError('studio/reference-mixed'); return }
    setRole(next); setError(''); updateDraft({ continuation: null })
    if (model.provider === 'dishui' || model.provider === 'akool' && ['video', 'audio'].includes(next)) { setUrl(''); setDuration(''); setPanel('reference') }
    else { if (file.current) { file.current.accept = next === 'video' ? 'video/mp4,video/quicktime' : next === 'audio' ? 'audio/*' : 'image/png,image/jpeg,image/webp'; file.current.multiple = !frames; file.current.value = ''; file.current.click() } }
  }
  function dismissUpload(upload: ReferenceUpload) {
    URL.revokeObjectURL(upload.preview); pendingPreviews.current.delete(upload.preview)
    setUploads(previous => previous.filter(item => item.id !== upload.id))
  }
  async function uploadFiles(files: File[], capturedRole = role) {
    if (!model || locked || !files.length) return
    const capturedModel = model, accepted = [...draft.refs]
    const available = referenceSlots(capturedModel, accepted, capturedRole)
    if (files.length > available) { setError('studio/reference-limit'); return }
    const batch = files.map(selected => {
      const preview = URL.createObjectURL(selected); pendingPreviews.current.add(preview)
      return { id: crypto.randomUUID(), file: selected, role: capturedRole, preview, status: 'queued' as const }
    })
    setUploads(previous => [...previous, ...batch])
    setUploading(true); setError('')
    const controller = new AbortController(); uploadAbort.current = controller
    try {
      // Sequential uploads preserve reference order and the first selected provider account.
      for (const item of batch) {
        if (controller.signal.aborted || !mounted.current) break
        const selected = item.file, preview = item.preview
        setUploads(previous => previous.map(upload => upload.id === item.id ? { ...upload, status: 'uploading' } : upload))
        try {
          const type = capturedRole === 'audio' || capturedRole === 'video' ? capturedRole : 'image'
          if (!selected.type.startsWith(`${type}/`)) throw new Error('studio/file-type')
          if (!selected.size) throw new Error('studio/file-empty')
          if (selected.size > (type === 'image' ? 20 : 220) * 1024 * 1024) throw new Error('studio/file-too-large')
          const metadata: Record<string, number> = {}
          if (type === 'video' || type === 'audio') {
            await new Promise<void>((resolve, reject) => {
              const media = document.createElement(type)
              const timeout = setTimeout(() => done(new Error('studio/file-type')), 15000)
              const abort = () => done(new Error('studio/unavailable'))
              const done = (error?: Error) => {
                clearTimeout(timeout); controller.signal.removeEventListener('abort', abort)
                media.onloadedmetadata = null; media.onerror = null; media.removeAttribute('src'); media.load()
                error ? reject(error) : resolve()
              }
              controller.signal.addEventListener('abort', abort, { once: true })
              media.onloadedmetadata = () => { if (Number.isFinite(media.duration) && media.duration > 0) { metadata.duration = media.duration; done() } else done(new Error('studio/file-type')) }
              media.onerror = () => done(new Error('studio/file-type')); media.preload = 'metadata'; media.src = preview
            })
            if (capturedModel.provider === 's2' && type === 'video' && (selected.type !== 'video/mp4' || metadata.duration > 3)) throw new Error('studio/omni-video-limit')
          } else {
            const bitmap = await createImageBitmap(selected)
            metadata.width = bitmap.width; metadata.height = bitmap.height; bitmap.close()
          }
          controller.signal.throwIfAborted()
          const query = new URLSearchParams({ provider: capturedModel.provider, mode: capturedModel.kind, role: capturedRole, name: selected.name, ...Object.fromEntries(Object.entries(metadata).map(([key, value]) => [key, String(value)])) })
          const account = accepted.find(r => r.accountId)?.accountId
          if (account) query.set('accountId', account)
          const response = await fetch(`/api/uro/studio/upload?${query}`, { method: 'POST', headers: { 'Content-Type': selected.type }, body: selected, signal: controller.signal })
          const reference = await response.json()
          if (!response.ok) throw new Error(reference.errorDetails || reference.error || 'studio/unavailable')
          if (!mounted.current || controller.signal.aborted) break
          if (account && reference.accountId && account !== reference.accountId) throw new Error('studio/account-mismatch')
          accepted.push({ ...reference, metadata: { ...metadata, ...reference.metadata }, preview })
          pendingPreviews.current.delete(preview)
          updateDraft({ refs: [...accepted] })
          setUploads(previous => previous.filter(upload => upload.id !== item.id))
        } catch (e) {
          if (mounted.current && !controller.signal.aborted) setUploads(previous => previous.map(upload => upload.id === item.id ? { ...upload, status: 'failed', error: e instanceof Error ? e.message : 'studio/unavailable' } : upload))
        }
      }
    } finally { if (mounted.current && !controller.signal.aborted) setUploading(false) }
  }
  async function referenceResult(job: Job, index: number, next: 'image' | 'start' | 'end') {
    if (!model || locked || uploads.length || props.blocked) return
    if (!model.roles.includes(next)) { setError('studio/reference-unsupported'); return }
    if (!referenceSlots(model, draft.refs, next)) { setError('studio/reference-limit'); return }
    const controller = new AbortController()
    uploadAbort.current = controller
    setUploading(true); setError('')
    try {
      const response = await fetch(jobMedia(job, index), { signal: controller.signal })
      if (!response.ok) throw new Error('studio/reference-unavailable')
      const limit = 20 * 1024 * 1024
      if (Number(response.headers.get('content-length')) > limit) {
        await response.body?.cancel()
        throw new Error('studio/file-too-large')
      }
      const blob = await response.blob()
      if (!mounted.current || controller.signal.aborted) return
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type]
      if (!ext) throw new Error('studio/file-type')
      const name = `${job.model}-${index + 1}.${ext}`
      // Reuse the current model's upload route, even for results from a different provider.
      await uploadFiles([new File([blob], name, { type: blob.type })], next)
      if (mounted.current) requestAnimationFrame(() => textarea.current?.focus({ preventScroll: true }))
    } catch (e) {
      if (!controller.signal.aborted) fail(e instanceof TypeError ? new Error('studio/reference-unavailable') : e)
    } finally {
      if (mounted.current && !controller.signal.aborted) setUploading(false)
    }
  }
  const imageActions = props.quick && model ? (['image', 'start', 'end'] as const)
    .filter(role => model.roles.includes(role) && (role !== 'end' || draft.refs.some(ref => ref.role === 'start')))
    .map(role => ({
      role, disabled: locked || !!props.blocked || !!uploads.length || referenceSlots(model, draft.refs, role) === 0,
      add: (job: Job, index: number) => void referenceResult(job, index, role),
    })) : undefined
  async function addUrl() {
    if (!model) return
    setUploading(true); setError('')
    try {
      if (isOneSyn(model.provider)) {
        const kind = role === 'video' ? 'video' : 'image'
        const response = await fetch('/api/uro/studio/import-reference', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url.trim(), kind }) })
        if (!response.ok) throw new Error('studio/url-invalid')
        const blob = await response.blob()
        if (!mounted.current) return
        setPanel(null); setUrl('')
        await uploadFiles([new File([blob], 'reference.' + blob.type.split('/')[1], { type: blob.type })], role)
        return
      }
      const reference = await request<Reference>('reference', { provider: model.provider, role, url, ...(duration ? { duration: Number(duration) } : {}) })
      if (mounted.current) { updateDraft({ refs: [...draft.refs, reference] }); setPanel(null) }
    } catch (e) { fail(e) }
    finally { if (mounted.current) setUploading(false) }
  }
  const Icon = kindIcon[draft.kind]
  const summary = [draft.params.aspect_ratio ?? draft.params.size, draft.params.duration !== undefined ? `${draft.params.duration}s` : draft.params.video_length !== undefined ? `${draft.params.video_length}s` : '', draft.params.resolution].filter(Boolean).join(' · ')
  const modeKinds = [...new Set(states.flatMap(p => p.models).map(m => m.kind))]
  const hasReferences = draft.refs.length > 0 || uploads.length > 0
  const referenceRoles = new Set([...draft.refs, ...uploads].map(ref => ref.role)), onlyRole = [...referenceRoles][0]
  const referenceMaximum = referenceRoles.has('start') || referenceRoles.has('end') ? model?.roles.filter(slot => ['start', 'end'].includes(slot)).length
    : model && referenceRoles.size === 1 ? draft.refs.length + referenceSlots(model, draft.refs, onlyRole) : model?.maxReferences
  const direct = model && isOneSyn(model.provider)
  const linkRoles = direct && model.kind === 'video' ? model.roles.filter(slot => slot !== 'audio' && referenceSlots(model, draft.refs, slot)) : []
  const needsImage = model?.referenceLimits?.video_requires_image && draft.refs.some(ref => ref.type === 'video') && !draft.refs.some(ref => ref.type === 'image')
  const quoteValue = direct ? t('apiPricing') : quote.cost ? costText(quote.cost, true) : quote.credits === null ? t('unknownPrice') : `${new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(quote.credits)} ${t('creditsUnit')}`
  const quoteTitle = direct ? states.find(site => site.id === model.provider)?.name : quote.cost ? costText(quote.cost) : quote.credits === null ? t('unknownQuoteDetail') : t('fixedQuoteDetail')
  const composer = <>
    {props.accessory}
    <section className="us-composer" data-quick={props.quick} data-theme={appearance.theme} data-testid="studio-composer" aria-label={t('studio')}
      data-density={appearance.compact ? 'compact' : 'comfortable'} style={{ '--us-radius': `${appearance.radius}px`, '--us-padding': appearance.compact ? '14px' : '18px' } as CSSProperties}>
      {!props.quick && <div className="us-studio-modes"><ModeSwitch store={props.modeStore} disabled={busy || uploading}/><div className="us-top-actions"><IconButton title={t('exit')} disabled={busy || uploading} onClick={onExit}><X/></IconButton></div></div>}
      <div className="us-head"><div className="us-rail" data-populated={hasReferences}>
        {hasReferences && <span className="us-reference-heading"><Images aria-hidden/><span>{t('references')}</span><output aria-label={t('referenceCount')}>{draft.refs.length} / {referenceMaximum}</output></span>}
        {model?.roles.filter(slot => !(['start', 'end'].includes(slot) && draft.refs.some(r => r.role === slot))).sort((a, b) => ['start', 'end', 'video', 'audio', 'image'].indexOf(a) - ['start', 'end', 'video', 'audio', 'image'].indexOf(b)).map(slot => {
          const SlotIcon = roleIcon[slot]
          return <button type="button" className="us-slot" key={slot} title={t(roleLabel[slot])} aria-label={t(roleLabel[slot])} disabled={locked || referenceSlots(model, draft.refs, slot) === 0} onClick={() => addRole(slot)}><span className="us-slot-symbol"><SlotIcon aria-hidden/><Plus className="us-slot-plus" aria-hidden/></span><span>{t(roleLabel[slot])}</span></button>
        })}
        {linkRoles.length > 0 && <IconButton title={t('importLink')} disabled={locked || !!uploads.length} onClick={() => {
          setRole(linkRoles.includes('image') ? 'image' : linkRoles[0]); setUrl(''); setError(''); setPanel('reference')
        }}><Link2/></IconButton>}
      </div></div>
      {Boolean(needsImage) && <p className="us-footnote" role="status">{errorText('studio/omni-image-required', lang)}</p>}
      {draft.continuation && <div className="us-continuation" data-testid="continuation-context">
        <img src={`/api/uro/studio/media?id=${encodeURIComponent(draft.continuation.id)}&index=${draft.continuation.index}`} alt=""/>
        <span><strong>{t('imageFollowup')}</strong><span>{t('continueImage')}</span></span>
        <IconButton title={t('clearImageContext')} disabled={locked} onClick={() => updateDraft({ continuation: null })}><X/></IconButton>
      </div>}
      {hasReferences && <ReferenceGallery references={draft.refs} uploads={uploads} locked={locked}
        onInsert={props.quick && !props.blocked && inputActions ? insertReference : undefined} onRemove={removeReference}
        onDismiss={dismissUpload} onRetry={upload => {
          if (!model || referenceSlots(model, draft.refs, upload.role) === 0) { setError('studio/reference-limit'); return }
          dismissUpload(upload); void uploadFiles([upload.file], upload.role)
        }}/>}
      <input ref={file} type="file" hidden onChange={e => { const selected = Array.from(e.target.files || []); e.target.value = ''; void uploadFiles(selected) }}/>
      <textarea ref={textarea} autoFocus={props.quick} className="us-prompt" rows={props.quick || hasThread ? 2 : 3} aria-label={t('prompt')} placeholder={t(draft.continuation ? 'followupPlaceholder' : 'placeholder')} value={prompt}
        maxLength={model?.params.prompt?.maxLength || 5000} disabled={locked || Boolean(props.blocked)}
        onChange={e => inputActions?.setDraft(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void generate() }
        }}/>
      {!sessionId && <div className="us-inert"><button className="us-command" onClick={props.onRequestWorkspace}><Plus/>{t('selectWorkspace')}</button></div>}
      {props.quick ? <div className="us-inline-row">
        <IconButton title={t('history')} aria-pressed={hasThread} onClick={() => {
          setHistoryHidden(hasThread)
          if (!hasThread) { setThreadFocus(value => value + 1); void refreshJobs() }
        }}><History/></IconButton>
        {model && <button type="button" className="us-command us-parameters" aria-label={t('parameters')} aria-haspopup="dialog"
          title={`${t('parameters')}: ${summary}`} disabled={locked} onClick={() => setPanel('parameters')}>
          <SlidersHorizontal/><span>{summary || t('parameters')}</span><ChevronDown/>
        </button>}
        <span className="us-spacer"/>
        {!quoteLoading && !quote.priceToken && model && <IconButton title={t('retryQuote')} onClick={() => setQuoteEpoch(value => value + 1)}><RefreshCw aria-hidden/></IconButton>}
        <QuickGenerateButton active disabled={busy || uploading} onClick={onExit}/>
        <IconButton title={t('settings')} aria-haspopup="dialog" onClick={() => { setSettingsTab(model ? 'appearance' : 'connections'); setPanel('settings') }}><Settings2/></IconButton>
        <GenerationModelButton states={states} selected={model} kind={draft.kind} disabled={locked} loading={loading}
          onChat={onExit} onSelect={chooseGroup} error={error ? errorText(error, lang) : ''} onRetry={() => void refresh(true)}/>
        <button type="button" className="us-submit" aria-label={t('generate')} aria-busy={busy} title={`${t('generate')} · ${quoteValue}`}
          disabled={locked || quoteLoading || !quote.priceToken || !model || !prompt.trim() || uploads.length > 0 || Boolean(props.blocked)} onClick={() => void generate()}>
          <span>{busy ? <LoaderCircle className="us-spin"/> : <SendHorizontal aria-hidden/>}</span>
        </button>
      </div> : <div className="us-toolbar">
        <div className="us-selection">
        <label className="us-mode"><Icon aria-hidden/><select aria-label={t('studio')} value={draft.kind} disabled={locked || loading} onChange={e => changeKind(e.target.value as MediaKind)}>
          {(modeKinds.length ? modeKinds : [draft.kind]).map(kind => <option value={kind} key={kind}>{t(kind)}</option>)}
        </select><ChevronDown size={13}/></label>
        <button className="us-picker" aria-label={t('model')} aria-haspopup="dialog" title={model ? modelGroupName(model) : t('model')} disabled={locked || loading} onClick={() => setPanel('models')}>
          {loading ? <LoaderCircle className="us-spin"/> : <Waves/>}<span>{model ? modelGroupName(model) : loading ? t('loading') : t('model')}</span><ChevronDown className="us-picker-chevron" aria-hidden/>
        </button>
        </div>
        <div className="us-toolbar-tail">
        {model && <button className="us-command us-parameters" aria-label={t('parameters')} aria-haspopup="dialog" title={`${t('parameters')}: ${summary}`} disabled={locked} onClick={() => setPanel('parameters')}><SlidersHorizontal/><span>{summary || t('parameters')}</span></button>}
        <span className="us-spacer"/>
        <div className="us-tools">
        <IconButton title={t('history')} onClick={() => { setThreadFocus(value => value + 1); void refreshJobs() }}><History/></IconButton>
        <QuickGenerateButton active disabled={busy || uploading} onClick={onExit}/>
        <IconButton title={t('settings')} aria-haspopup="dialog" onClick={() => { setSettingsTab(model ? 'appearance' : 'connections'); setPanel('settings') }}><Settings2/></IconButton>
        </div>
        <span className="us-estimate" data-source={quote.source} title={quoteTitle} aria-label={quoteLoading ? t('quoteLoading') : quoteValue}><Zap aria-hidden/>{quoteLoading ? <><span className="us-quote-loading"/>{t('quoteLoading')}</> : quoteValue}</span>
        {!quoteLoading && !quote.priceToken && model && <IconButton title={t('retryQuote')} onClick={() => setQuoteEpoch(value => value + 1)}><RefreshCw aria-hidden/></IconButton>}
        <button type="button" className="us-submit" aria-label={t('generate')} title={`${t('generate')} · ${quoteValue}`} disabled={locked || quoteLoading || !quote.priceToken || !model || !prompt.trim() || uploads.length > 0 || Boolean(props.blocked)} onClick={() => void generate()}>
          <span>{busy ? t('submitting') : t('generate')}</span>{busy ? <LoaderCircle className="us-spin"/> : <ArrowUp aria-hidden/>}
        </button>
        </div>
      </div>}
      {!quoteLoading && quote.cost && <p className="us-footnote" data-testid="studio-cost-quote">{costText(quote.cost)} · 1 元 = {quote.cost.creditsPerYuan} 积分</p>}
      {props.blocked && <p className="us-footnote">{props.blocked.reason}</p>}
      {!loading && !model && <button className="us-command" onClick={() => { setSettingsTab('connections'); setPanel('settings') }}><CircleAlert/>{t('connections')}</button>}
      {error && <ErrorNotice error={error} onClose={() => setError('')}/>}
    </section>
  </>
  const dialogs = visiblePanel && <Dialog key={visiblePanel} kind={visiblePanel} closing={panel === null} appearance={appearance} title={t(visiblePanel === 'models' ? 'model' : visiblePanel === 'reference' ? 'referenceUrl' : visiblePanel)} onClose={() => setPanel(null)} returnFocus={() => { const target = panelFocus.current; panelFocus.current = null; return target }}
      footer={visiblePanel === 'parameters' && model ? <>
        <button type="button" className="us-command" onClick={() => updateDraft({ params: defaults(model) })}><RotateCcw aria-hidden/>{t('resetParameters')}</button><button type="button" className="us-done" onClick={() => setPanel(null)}>{t('done')}<Check aria-hidden/></button>
      </> : visiblePanel === 'settings' ? <>
        {settingsTab === 'appearance' ? <button type="button" className="us-command" onClick={() => changeAppearance(defaultAppearance)}><RotateCcw aria-hidden/>{t('reset')}</button> : <button type="button" className="us-command" disabled={loading} onClick={() => void refresh(true)}><RefreshCw className={loading ? 'us-spin' : undefined} aria-hidden/>{t('refresh')}</button>}
        <button type="button" className="us-done" onClick={() => setPanel(null)}>{t('done')}<Check aria-hidden/></button>
      </> : visiblePanel === 'reference' ? <>
        <button type="button" className="us-command" onClick={() => setPanel(null)}>{t('dismiss')}</button>
        <button className="us-done" type="submit" form="us-reference-form" disabled={uploading}>{uploading ? <LoaderCircle className="us-spin"/> : <Plus aria-hidden/>}{t('add')}</button>
      </> : undefined}>
      {visiblePanel === 'models' && <ModelPicker states={states} selected={model} kind={draft.kind} onSelect={chooseGroup}/>}
      {visiblePanel === 'parameters' && model && <ParameterPanel model={model} params={draft.params} modes={generationModes} onModeChange={changeGenerationMode} onChange={params => updateDraft({ params })}/>}
      {error && ['models', 'parameters'].includes(visiblePanel) && <ErrorNotice error={error} onClose={() => setError('')}/>}
      {visiblePanel === 'settings' && <>
        {props.quick && <ModeSwitch store={props.modeStore} disabled={busy || uploading}/>}
        <div className="us-tabs" role="tablist" aria-label={t('settings')} onKeyDown={e => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
          e.preventDefault()
          const next = e.key === 'Home' ? 'appearance' : e.key === 'End' ? 'connections' : settingsTab === 'appearance' ? 'connections' : 'appearance'
          setSettingsTab(next)
          e.currentTarget.querySelector<HTMLButtonElement>(`#us-tab-${next}`)?.focus()
        }}>{(['appearance', 'connections'] as const).map(tab => <button id={`us-tab-${tab}`} key={tab} role="tab" aria-controls="us-settings-content" tabIndex={settingsTab === tab ? 0 : -1} aria-selected={settingsTab === tab} onClick={() => setSettingsTab(tab)}>{t(tab)}</button>)}</div>
        <div key={settingsTab} id="us-settings-content" className="us-settings-content" role="tabpanel" aria-labelledby={`us-tab-${settingsTab}`}>
          {settingsTab === 'appearance' ? <AppearancePanel value={appearance} onChange={changeAppearance}/> : <Connections states={states} request={request} onChange={state => setStates(old => [...old.filter(p => p.id !== state.id), state])}/>}
        </div>
      </>}
      {visiblePanel === 'reference' && <form id="us-reference-form" onSubmit={e => { e.preventDefault(); void addUrl() }}>
        {direct && <label className="us-field"><span>{t('references')}</span><div className="us-select"><select value={role} onChange={e => setRole(e.target.value as Role)}>
          {linkRoles.map(slot => <option key={slot} value={slot}>{t(roleLabel[slot])}</option>)}
        </select><ChevronDown/></div></label>}
        <label className="us-field"><span>{t('referenceUrl')}</span><input type="url" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://"/></label>
        {!direct && ['video', 'audio'].includes(role) && <label className="us-field"><span>{t('duration')} / {t('seconds')}</span><input type="number" required={model?.provider === 'akool'} min="0.1" max="600" step="0.1" value={duration} onChange={e => setDuration(e.target.value)}/></label>}
        {error && <ErrorNotice error={error} onClose={() => setError('')}/>}
      </form>}
    </Dialog>
  return hasThread ? <DirectSurface theme={appearance.theme} footer={composer} dialogs={dialogs}>
    <GenerationThread jobs={jobs} onRecover={props.quick ? recoverDraft : undefined} imageActions={imageActions} focusToken={threadFocus} locked={locked || uploads.length > 0 || loading || !!props.blocked} canContinue={canContinue} onContinue={(job, index) => {
      if (locked || uploads.length) return
      for (const ref of draft.refs) if (ref.preview) URL.revokeObjectURL(ref.preview)
      updateDraft({ refs: [], continuation: { id: job.id, index } }); textarea.current?.focus({ preventScroll: true })
    }} onReuse={job => { if (locked || uploads.length) return; updateDraft({ continuation: null }); inputActions?.setDraft(job.prompt); textarea.current?.focus({ preventScroll: true }) }}
      onCancel={async job => { await request('cancel', { id: job.id, sessionId: job.sessionId }); await refreshJobs() }}/>
  </DirectSurface> : <>{composer}{dialogs}</>
}
