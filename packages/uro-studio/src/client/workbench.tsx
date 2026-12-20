import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ConversationController } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { AudioLines, Bot, Box, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Download, FileText, Film, FolderOpen, Image, Images, Library, LoaderCircle, Maximize2, MessageSquare, Minimize2, Minus, Paperclip, Plus, RefreshCw, Search, Trash2, Upload, UserRound, X } from 'lucide-react'
import { IconButton } from './composer.js'
import { ModeSwitch } from './mode.js'
import type { ModeStore } from './mode.js'
import { FRAME_DURATION, PREVIEW_EXIT_DURATION, useExitingValue } from './motion.js'
import { translator, useLanguage } from './i18n.js'
import type { Label } from './i18n.js'
import type { Job } from '../shared/catalog.js'
import type { ProjectAsset, StudioNode, StudioProject } from '../shared/project.js'
import { activeAsset, emptyProject, nodeAssets } from '../shared/project.js'
import { agentRunIds, mediaType } from '../shared/workbench.js'
import { latestScreenplayAssets, readScreenplay, scriptLabel } from '../shared/screenplay.js'
import { ScreenplayView } from '../shared/screenplay-view.js'
import type { AssetGroup, StoredAsset, WorkbenchAsset, WorkbenchState } from '../shared/workbench.js'
import { emptyWorkbench, readWorkbench, writeWorkbench } from './workbench-store.js'
import { activeSessionId } from './session.js'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap { 'uro.studio.workbench': { kind: 'single'; scope: 'session' } }
}
interface Agent { id: string; name: string; version: string; description: string }
interface LibraryAsset { id: string; title: string; mediaType: WorkbenchAsset['type']; mimeType?: string; size?: number; prompt?: string; thumbnailUrl?: string }
const emptyNodes: readonly unknown[] = []
const groups: AssetGroup[] = ['elements', 'shots', 'other']
const mediaIcons = { image: Image, video: Film, audio: AudioLines, text: FileText, file: FileText }
const sourceLabels: Record<WorkbenchAsset['source'], Label> = { local: 'sourceLocal', library: 'sourceLibrary', studio: 'sourceStudio', agent: 'sourceAgent' }
const bytesText = (size?: number) => size ? size < 1048576 ? `${Math.round(size / 1024)} KB` : `${(size / 1048576).toFixed(1)} MB` : ''

function PreviewImage({ asset, index, zoom, onError }: { asset: WorkbenchAsset; index: number; zoom: number; onError: (failed: boolean) => void }) {
  const t = translator(useLanguage())
  const [frame, setFrame] = useState<WorkbenchAsset>(), [previous, setPrevious] = useState<WorkbenchAsset>()
  const displayed = useRef<WorkbenchAsset>()
  const displayedIndex = useRef(index), [direction, setDirection] = useState(1)
  useEffect(() => {
    if (displayed.current?.id === asset.id && displayed.current.url === asset.url) return
    let cancelled = false
    const image = new window.Image()
    image.src = asset.url
    // Keep the last decoded frame on screen until the next image is ready.
    void image.decode().then(() => {
      if (cancelled) return
      setPrevious(displayed.current)
      setDirection(Math.sign(index - displayedIndex.current) || 1)
      displayedIndex.current = index
      displayed.current = asset
      setFrame(asset)
    }).catch(() => { if (!cancelled) onError(true) })
    return () => { cancelled = true }
  }, [asset.id, asset.url, index, onError])
  useEffect(() => {
    if (!previous) return
    const timer = setTimeout(() => setPrevious(undefined), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FRAME_DURATION)
    return () => clearTimeout(timer)
  }, [frame, previous])
  const size = { width: `${zoom}%`, height: `${zoom}%`, '--us-frame-enter': `${direction * 32}px`, '--us-frame-exit': `${direction * -18}px` } as CSSProperties
  return <>
    {previous && <img key={`previous:${previous.id}`} className="us-preview-previous" src={previous.url} alt="" aria-hidden style={size}/>}
    {frame && <img key={`${frame.id}:${frame.url}`} data-current="true" src={frame.url} alt={frame.id === asset.id ? asset.name : frame.name} style={size}/>}
    {(frame?.id !== asset.id || frame?.url !== asset.url) && <span className="us-preview-loading" role="status" aria-label={t('loading')}><LoaderCircle className="us-spin" aria-hidden/></span>}
  </>
}

function PreviewPanel({ expanded, hidden, origin, title, onClose, children }: { expanded: boolean; hidden: boolean; origin?: DOMRect; title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLElement>(null)
  const transition = useRef<Animation>()
  const visible = useExitingValue(expanded ? true : null, PREVIEW_EXIT_DURATION)
  useLayoutEffect(() => { if (panel.current) panel.current.inert = hidden }, [hidden, visible])
  useLayoutEffect(() => {
    if (!visible || !dialog.current) return
    const element = dialog.current
    element.showModal()
    element.querySelector<HTMLButtonElement>('[data-fullscreen]')?.focus({ preventScroll: true })
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const settle = () => { transition.current?.cancel(); transition.current = undefined }
    window.addEventListener('resize', settle)
    reduced.addEventListener('change', settle)
    return () => {
      settle()
      window.removeEventListener('resize', settle)
      reduced.removeEventListener('change', settle)
      element.close()
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('section.us-preview-panel [data-fullscreen]')?.focus({ preventScroll: true }))
    }
  }, [visible])
  useLayoutEffect(() => {
    const element = dialog.current
    if (!visible || !element) return
    const interrupted = transition.current && getComputedStyle(element)
    const current = interrupted ? { transform: interrupted.transform, opacity: interrupted.opacity } : undefined
    transition.current?.cancel()
    transition.current = undefined
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = element.getBoundingClientRect()
    const source = origin && origin.width > 0 && origin.height > 0 && origin.right <= innerWidth && origin.bottom <= innerHeight ? origin : undefined
    // Animate the native modal from its preview bounds; keep layout and focus native.
    const collapsed = source
      ? `translate(${source.left + source.width / 2 - bounds.left - bounds.width / 2}px,${source.top + source.height / 2 - bounds.top - bounds.height / 2}px) scale(${source.width / bounds.width},${source.height / bounds.height})`
      : 'translateY(16px) scale(.96)'
    const animation = element.animate([
      current || { transform: expanded ? collapsed : 'none', opacity: expanded ? .6 : 1 },
      { transform: expanded ? 'none' : collapsed, opacity: expanded ? 1 : .15 },
    ], { duration: expanded ? 440 : PREVIEW_EXIT_DURATION, easing: expanded ? 'cubic-bezier(.16,1,.3,1)' : 'cubic-bezier(.4,0,.8,.4)', fill: 'both' })
    animation.id = expanded ? 'us-preview-expand' : 'us-preview-collapse'
    transition.current = animation
  }, [expanded, visible, origin])
  return visible
    ? <dialog className="us-preview-panel" ref={dialog} data-closing={!expanded} aria-label={title} onCancel={event => { event.preventDefault(); onClose() }} onKeyDownCapture={event => { if (!expanded) { event.preventDefault(); event.stopPropagation() } }}>{children}</dialog>
    : <section ref={panel} className="us-preview-panel" aria-label={title} aria-hidden={hidden || undefined}>{children}</section>
}

export function AgentWorkbench(props: PropsRuntime<'uro.studio.workbench'> & { ctx: Context; modeStore: ModeStore; onExit: () => void }) {
  const { ctx, sessionId } = props, lang = useLanguage(), t = translator(lang)
  const running = props.useSession(session => session.running), phase = props.useInput(input => input.phase)
  const draft = props.useInput(input => input.draft), nodes = props.useChat(chat => chat.legacy.nodes) || emptyNodes
  const runIds = useMemo(() => agentRunIds(nodes).join(','), [nodes])
  const [state, setState] = useState<WorkbenchState>(() => emptyWorkbench(sessionId)), [ready, setReady] = useState(false)
  const [project, setProject] = useState<StudioProject>(() => emptyProject(sessionId)), [selectedNodeId, setSelectedNodeId] = useState('')
  const [remote, setRemote] = useState<WorkbenchAsset[]>([]), [agents, setAgents] = useState<Agent[]>([])
  const [query, setQuery] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false), [connected, setConnected] = useState<boolean>()
  const [view, setView] = useState<'assets' | 'preview' | 'chat'>('chat'), [zoom, setZoom] = useState(100), [expanded, setExpanded] = useState(false)
  const [text, setText] = useState(''), [mediaError, setMediaError] = useState(false), [agentError, setAgentError] = useState(false)
  const screenplay = useMemo(() => readScreenplay(text), [text])
  const [nodePrompt, setNodePrompt] = useState(''), [nodePromptDirty, setNodePromptDirty] = useState(false)
  const [geometry, setGeometry] = useState({ left: 0, top: 0, width: 0, height: 0, compact: false })
  const visibleNotice = useExitingValue(useMemo(() => error || notice ? { text: error || notice, error: !!error } : null, [error, notice]))
  const alive = useRef(true), input = useRef<HTMLInputElement>(null), revision = useRef(0), attaching = useRef(false)
  const assetPanel = useRef<HTMLElement>(null)
  const previewOrigin = useRef<DOMRect>()
  const previousNode = useRef<{ id: string; active: string }>()
  const urls = useRef(new Map<string, string>()), refreshEpoch = useRef(0), refreshing = useRef(false)
  const request = useCallback(async <T,>(method: string, payload = {}, signal?: AbortSignal): Promise<T> => {
    const result = await (ctx.get('connection') as ConnectionHandle).rpc.call('/api', method, payload, signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value as T
  }, [ctx])
  const local = useMemo(() => state.files.map(file => {
    let url = urls.current.get(file.id)
    if (!url) { url = URL.createObjectURL(file.blob); urls.current.set(file.id, url) }
    return { ...file, url, source: 'local' as const }
  }), [state.files])
  const projectAssets = useMemo<WorkbenchAsset[]>(() => project.assets.map(asset => ({
    id: asset.id, name: asset.name, type: asset.type, mime: asset.mime, size: asset.size, url: asset.url, createdAt: asset.createdAt,
    prompt: asset.prompt, nodeId: asset.nodeId, document: asset.document, source: asset.origin === 'agent' ? 'agent' : asset.origin === 'studio' ? 'studio' : 'local',
  })), [project.assets])
  const allAssets = useMemo(() => {
    const all = [...projectAssets, ...remote, ...local], seen = new Set<string>()
    return all.filter(asset => !seen.has(asset.id) && (seen.add(asset.id), true)).map(asset => ({ ...asset, name: state.names[asset.id] || asset.name }))
  }, [local, projectAssets, remote, state.names])
  const assets = useMemo(() => latestScreenplayAssets(allAssets).filter(asset => !state.hidden.includes(asset.id)), [allAssets, state.hidden])
  const selectedScript = allAssets.find(asset => asset.id === state.selected)?.document?.projectId
  const selected = assets.find(asset => asset.id === state.selected || !!selectedScript && asset.document?.projectId === selectedScript)
  const selectedNode = selected?.document ? undefined : project.nodes.find(node => node.id === selectedNodeId) || project.nodes[0]
  const versions = selectedNode ? nodeAssets(project, selectedNode.id) : []
  const selectedIndex = selected ? assets.indexOf(selected) : -1
  const filtered = assets.filter(asset => `${asset.name} ${scriptLabel(asset)} ${asset.prompt || ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const scripts = filtered.filter(asset => asset.document).sort((a, b) => (b.document?.revision || 0) - (a.document?.revision || 0))
  const locked = busy || ['submitting', 'adjudicating'].includes(phase)
  const selection = /^\/agent[\t ]+("(?:[^"\\\r\n]|\\.)*"|[^\s"\\]+)(?:[\t ]+|$)/i.exec(draft)
  let agentReference = ''
  try { agentReference = selection?.[1].startsWith('"') ? JSON.parse(selection[1]) : selection?.[1] || '' } catch {}

  useEffect(() => {
    if (!ready) return
    const current = selected
    if (current?.document) {
      previousNode.current = undefined
      if (current.id !== state.selected) change(previous => ({ ...previous, selected: current.id }))
      return
    }
    const node = project.nodes.find(item => item.id === selectedNodeId) || project.nodes.find(item => item.id === current?.nodeId) || project.nodes[0]
    if (!node) { previousNode.current = undefined; setSelectedNodeId(''); setNodePrompt(''); setNodePromptDirty(false); return }
    if (node.id !== selectedNodeId) {
      setSelectedNodeId(node.id)
      setNodePromptDirty(false)
      if (!node.active.preview && !node.active.image && !node.active.video && current?.nodeId !== node.id) change(previous => ({ ...previous, selected: '' }))
    }
    if (!nodePromptDirty && nodePrompt !== (node.prompt || '')) setNodePrompt(node.prompt || '')
    const active = node.active.preview || node.active.image || node.active.video || ''
    const previous = previousNode.current
    previousNode.current = { id: node.id, active }
    // Follow new output only when still previewing the previous active version.
    const followActive = !current || (previous?.id === node.id && previous.active !== active && current.id === previous.active)
    if (followActive && active && assets.some(asset => asset.id === active) && state.selected !== active) change(value => ({ ...value, selected: active }))
  }, [assets, nodePrompt, nodePromptDirty, project.nodes, ready, selected, selectedNodeId, state.selected])

  useEffect(() => {
    if (!notice || error) return
    const timer = setTimeout(() => setNotice(''), 3600)
    return () => clearTimeout(timer)
  }, [notice, error])

  useEffect(() => {
    alive.current = true
    setProject(emptyProject(sessionId)); setSelectedNodeId('')
    void readWorkbench(sessionId).then(value => { if (alive.current) { setState(value); setReady(true) } }).catch(() => { if (alive.current) setError(t('workspaceLoadFailed')) })
    return () => { alive.current = false; refreshEpoch.current++; for (const url of urls.current.values()) URL.revokeObjectURL(url); urls.current.clear() }
  }, [sessionId])
  const change = (update: (previous: WorkbenchState) => WorkbenchState) => setState(update)
  useEffect(() => {
    if (!ready) return
    const version = ++revision.current
    void writeWorkbench(state).catch(() => {
      if (alive.current && revision.current === version) setError(t('workspaceSaveFailed'))
    })
  }, [state, ready])
  useEffect(() => {
    if (!ready || state.selected || project.nodes.length || !assets[0]) return
    change(previous => ({ ...previous, selected: assets[0].id }))
  }, [assets, project.nodes.length, ready, state.selected])

  // Contribute beside the native conversation through shell.overlay; keep its editor and approvals intact.
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-slot="main.conversation"] > div')
    if (!root) return
    const measure = () => {
      const bounds = root.getBoundingClientRect(), compact = bounds.width < 1000
      root.dataset.usAgentLayout = compact ? 'compact' : 'wide'
      root.style.setProperty('--us-workbench-panes', `${Math.round(bounds.width * .58)}px`)
      setGeometry({ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height, compact })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root); measure()
    window.addEventListener('resize', measure)
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); delete root.dataset.usAgentLayout; delete root.dataset.usAgentView; root.style.removeProperty('--us-workbench-panes'); root.inert = false; root.removeAttribute('aria-hidden') }
  }, [])
  useLayoutEffect(() => {
    if (assetPanel.current) assetPanel.current.inert = geometry.compact && view !== 'assets'
    const root = document.querySelector<HTMLElement>('[data-slot="main.conversation"] > div')
    if (!root) return
    root.dataset.usAgentView = view
    const hidden = geometry.compact && view !== 'chat'
    root.inert = hidden
    if (hidden) root.setAttribute('aria-hidden', 'true'); else root.removeAttribute('aria-hidden')
  }, [view, geometry.compact])

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const epoch = ++refreshEpoch.current
    refreshing.current = true
    setLoading(true)
    const current = () => alive.current && !signal?.aborted && epoch === refreshEpoch.current
    const replace = (matches: (asset: WorkbenchAsset) => boolean, assets: WorkbenchAsset[]) => {
      if (!current()) return
      setRemote(previous => {
        const position = previous.findIndex(matches), next = previous.filter(asset => !matches(asset))
        next.splice(position < 0 ? next.length : position, 0, ...assets)
        return next
      })
    }
    // Each source can finish independently; a slow library must not hide session results.
    await Promise.allSettled([
      request<{ jobs: Job[] }>('uro/studio/jobs', { sessionId }, signal).then(({ jobs }) => replace(asset => asset.source === 'studio', jobs.flatMap(job => job.results.map(result => ({
        id: `studio:${job.id}:${result.index}`, name: `${job.model} ${result.index + 1}`, type: result.type, prompt: job.prompt, source: 'studio' as const,
        url: `/api/uro/studio/media?${new URLSearchParams({ id: job.id, index: String(result.index) })}`,
      }))))),
      request<{ project: StudioProject; errors: string[] }>('uro/studio/project-agent-sync', { sessionId, runIds: runIds.split(',').filter(Boolean) }, signal).then(value => {
        if (current()) { setProject(value.project); if (value.errors.length) setError('智能体文件同步失败，已有文件已保留，请刷新重试。') }
      }).catch(async () => {
        if (current()) setError('智能体文件同步失败，已有文件已保留，请刷新重试。')
        const value = await request<StudioProject>('uro/studio/project', { sessionId }, signal)
        if (current()) setProject(value)
      }),
      request<{ connected: boolean }>('uro/assets/status', {}, signal).then(async status => {
        if (current()) setConnected(status.connected)
        const assets = status.connected ? (await request<{ assets: LibraryAsset[] }>('uro/assets/list', {}, signal)).assets : []
        replace(asset => asset.source === 'library', assets.map(asset => {
          const url = `/api/uro/assets/media?${new URLSearchParams({ id: asset.id })}`
          return { id: `library:${asset.id}`, name: asset.title, type: asset.mediaType, mime: asset.mimeType, size: asset.size, prompt: asset.prompt, source: 'library', url, thumbnail: asset.thumbnailUrl ? `${url}&thumbnail=1` : undefined }
        }))
      }).catch(() => { if (current()) setConnected(false) }),
    ])
    if (current()) { refreshing.current = false; setLoading(false) }
  }, [request, sessionId, runIds])
  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    const timer = setInterval(() => { if (!refreshing.current && document.visibilityState === 'visible') void refresh(controller.signal) }, running ? 4000 : 15000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [refresh, running])
  useEffect(() => {
    const controller = new AbortController()
    void request<{ agents: Agent[] }>('urown/agents', {}, controller.signal).then(value => { if (!controller.signal.aborted) setAgents(value.agents) }).catch(() => { if (!controller.signal.aborted) setAgentError(true) })
    return () => controller.abort()
  }, [request])
  async function projectMutation(operation: unknown): Promise<StudioProject> {
    const value = await request<StudioProject>('uro/studio/project-mutate', { sessionId, operation })
    if (alive.current) setProject(value)
    return value
  }
  async function createNode(type: StudioNode['type']) {
    if (busy || !ready) return
    const labels: Record<StudioNode['type'], string> = { character: t('character'), scene: t('scene'), prop: t('prop'), shot: t('shot') }
    const count = project.nodes.filter(node => node.type === type).length + 1
    setBusy(true); setError('')
    try {
      const node: StudioNode = { id: crypto.randomUUID(), name: `${labels[type]} ${String(count).padStart(2, '0')}`, type, description: '', prompt: '', links: [], duration: 5, modelKey: '', active: {} }
      await projectMutation({ action: 'node', node }); setSelectedNodeId(node.id); setNodePrompt(''); setNodePromptDirty(false); change(previous => ({ ...previous, selected: '' })); setView('preview')
    } catch (cause) { setError(cause instanceof Error ? cause.message : t('workspaceSaveFailed')) }
    finally { setBusy(false) }
  }
  async function saveNodePrompt() {
    const node = selectedNode
    const prompt = nodePrompt.trim()
    if (!node || prompt === node.prompt) { setNodePromptDirty(false); return }
    try { await projectMutation({ action: 'node', node: { ...node, prompt } }); setNodePromptDirty(false) }
    catch (cause) { setError(cause instanceof Error ? cause.message : t('workspaceSaveFailed')) }
  }
  async function adoptVersion(assetId: string) {
    if (!selectedNode || busy) return
    try { await projectMutation({ action: 'assign', assetId, nodeId: selectedNode.id }) }
    catch (cause) { setError(cause instanceof Error ? cause.message : t('workspaceSaveFailed')) }
  }
  function sendNodeToChat() {
    if (!selectedNode) return
    const target = nodePrompt.trim() || selectedNode.description.trim() || selectedNode.name
    props.inputActions.setDraft(`请读取 Studio 故事板，把「${selectedNode.name}」调整为：${target}`)
    setView('chat'); setNotice(t('nodeSentToChat'))
  }
  useEffect(() => {
    setZoom(100); setText(''); setMediaError(false)
    if (selected?.type !== 'text') return
    const controller = new AbortController()
    void fetch(selected.url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('media')
      const text = await response.text()
      if (!controller.signal.aborted) setText(text.slice(0, 200000))
    }).catch(() => { if (!controller.signal.aborted) setMediaError(true) })
    return () => controller.abort()
  }, [selected?.id, selected?.url])
  async function importFiles(files: File[]) {
    if (!ready || busy) return
    setError(''); setBusy(true)
    try {
      if (files.some(file => file.size > 220 * 1048576 || file.size === 0)) throw new Error(t('importFailed'))
      const fallback: StoredAsset[] = []
      let latest = project
      for (const file of files) {
        try {
          const id = crypto.randomUUID(), query = new URLSearchParams({ sessionId, id, name: file.name })
          if (selectedNode) query.set('nodeId', selectedNode.id)
          const response = await fetch(`/api/uro/studio/project-upload?${query}`, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
          const value = await response.json().catch(() => undefined)
          if (!response.ok || !value?.sessionId) throw new Error(t('importFailed'))
          latest = value as StudioProject
        } catch { fallback.push({ id: crypto.randomUUID(), name: file.name, type: mediaType(file.type), mime: file.type, size: file.size, blob: file }) }
      }
      setProject(latest)
      const first = latest.assets.find(asset => asset.origin === 'upload' && files.some(file => file.name === asset.name))
      change(previous => ({ ...previous, files: [...previous.files, ...fallback], selected: first?.id || fallback[0]?.id || previous.selected }))
      if (geometry.compact) setView('preview')
    } catch { setError(t('importFailed')) } finally { setBusy(false) }
  }
  async function attach() {
    if (!selected || locked || attaching.current) return
    attaching.current = true
    setBusy(true); setError(''); setNotice('')
    try {
      const target = sessionId, response = await fetch(selected.url)
      if (!response.ok) throw new Error(t('mediaUnavailable'))
      const blob = await response.blob()
      if (!alive.current || activeSessionId(ctx) !== target) throw new Error(t('workspaceSessionChanged'))
      const controller = ctx.conversation as ConversationController
      const mime = selected.mime || blob.type
      const file = new File([blob], selected.name, { type: mime })
      const uploadImages = ctx.sessions.binding(target)?.session.getSnapshot().subagent === null
      const drafts = controller.createDrafts(target, [file], uploadImages)
      if (!props.inputActions.addAttachments(drafts.map(draft => draft.id))) { controller.releaseDraftAttachments(drafts); throw new Error(t('workspaceSessionChanged')) }
      setNotice(t('attachedAsset')); setView('chat'); setExpanded(false)
    } catch (cause) { if (alive.current) { setError(cause instanceof Error ? cause.message : t('mediaUnavailable')); setExpanded(false) } }
    finally { attaching.current = false; if (alive.current) setBusy(false) }
  }
  function chooseNode(node: StudioNode) {
    const active = node.active.preview || node.active.image || node.active.video || nodeAssets(project, node.id)[0]?.id || ''
    setSelectedNodeId(node.id); setNodePrompt(node.prompt || ''); setNodePromptDirty(false)
    change(previous => ({ ...previous, selected: active }))
    setView('preview'); setNotice('')
  }
  function choose(id: string) {
    const asset = assets.find(item => item.id === id)
    if (asset?.nodeId) {
      const node = project.nodes.find(item => item.id === asset.nodeId)
      if (node) { setSelectedNodeId(node.id); setNodePrompt(node.prompt || ''); setNodePromptDirty(false) }
    }
    change(previous => ({ ...previous, selected: id })); setView('preview'); setNotice('')
  }
  function remove() {
    if (!selected) return
    const next = assets[selectedIndex + 1] || assets[selectedIndex - 1]
    change(previous => ({ ...previous, selected: next?.id || '', files: previous.files.filter(file => file.id !== selected.id), hidden: selected.source === 'local' ? previous.hidden : [...previous.hidden, selected.id] }))
    const url = urls.current.get(selected.id)
    if (url) { URL.revokeObjectURL(url); urls.current.delete(selected.id) }
  }
  const previewControls = <>
    <IconButton title={t('zoomOut')} disabled={selected?.type !== 'image' || zoom <= 50} onClick={() => setZoom(value => Math.max(50, value - 25))}><Minus aria-hidden/></IconButton>
    <button className="us-zoom" type="button" title={t('fitPreview')} aria-label={t('fitPreview')} onClick={() => setZoom(100)}>{zoom}%</button>
    <IconButton title={t('zoomIn')} disabled={selected?.type !== 'image' || zoom >= 300} onClick={() => setZoom(value => Math.min(300, value + 25))}><Plus aria-hidden/></IconButton>
    <IconButton data-fullscreen title={t(expanded ? 'exitFullscreen' : 'fullscreenPreview')} disabled={!selected} onClick={event => { if (!expanded) previewOrigin.current = event.currentTarget.closest('.us-preview-panel')?.getBoundingClientRect(); setExpanded(value => !value) }}>{expanded ? <Minimize2 aria-hidden/> : <Maximize2 aria-hidden/>}</IconButton>
  </>
  const assetSymbol = (asset: WorkbenchAsset) => { const Icon = mediaIcons[asset.type]; return <Icon aria-hidden/> }
  const nodeIcon = (type: StudioNode['type']) => ({ character: UserRound, scene: FolderOpen, prop: Box, shot: Clapperboard }[type])
  const nodeTypeButtons: Array<[StudioNode['type'], typeof UserRound]> = [[ 'character', UserRound ], [ 'scene', FolderOpen ], [ 'prop', Box ], [ 'shot', Clapperboard ]]
  const dimensions = { left: geometry.left, top: geometry.top, width: geometry.width, height: geometry.height, '--us-workbench-panes': `${Math.round(geometry.width * .58)}px` } as CSSProperties
  return <section className="us-workbench" style={dimensions} data-layout={geometry.compact ? 'compact' : 'wide'} data-view={view} data-expanded={expanded} data-running={running} aria-label={t('workbench')}>
    <header className="us-workbench-header"><span className="us-workbench-brand"><span className="us-workbench-mark"><Clapperboard aria-hidden/></span><strong>Studio</strong></span><ModeSwitch store={props.modeStore}/>
      {selectedNode && <span className="us-workbench-context"><span className="us-workbench-context-label">{t('storyboard')}</span><strong>{selectedNode.name}</strong><span>{versions.length} {t('versions')}</span></span>}
      <span className="us-spacer"/>
      <span className="us-agent-status" role="status"><span className="us-dot" data-online={!running}/>{t(running ? 'agentRunning' : 'agentReady')}</span><IconButton title={t('exit')} onClick={props.onExit}><X aria-hidden/></IconButton>
    </header>
    <nav className="us-workbench-tabs" aria-label={t('workbench')}>{([['assets', Images], ['preview', Image], ['chat', MessageSquare]] as const).map(([key, Icon]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}><Icon aria-hidden/>{t(key)}</button>)}</nav>
    <div className="us-workbench-panes">
      <aside ref={assetPanel} className="us-asset-panel" aria-label={t('assets')} aria-hidden={geometry.compact && view !== 'assets' || undefined} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }} onDrop={event => { event.preventDefault(); void importFiles([...event.dataTransfer.files]) }}>
        <header className="us-pane-header"><Images aria-hidden/><h2>{t('storyboard')}</h2><span className="us-pane-count">{project.nodes.length + assets.filter(asset => asset.document).length}</span><span className="us-spacer"/><IconButton title={t('refreshAssets')} disabled={loading} onClick={() => { setError(''); void refresh() }}><RefreshCw className={loading ? 'us-spin' : ''} aria-hidden/></IconButton><IconButton title={t('importAssets')} disabled={!ready || busy} onClick={() => input.current?.click()}><Upload aria-hidden/></IconButton></header>
        <input ref={input} type="file" multiple hidden accept="image/*,video/*,audio/*,.txt,.md,.json,.csv,.pdf" onChange={event => { const files = [...event.target.files || []]; event.target.value = ''; void importFiles(files) }}/>
        <section className="us-storyboard" aria-label={t('storyboard')}>
          {scripts.length > 0 && <section className="us-script-list" aria-label="剧本"><div className="us-storyboard-heading"><span>剧本</span><span>{scripts.length}</span></div>{scripts.map(asset => <button type="button" className="us-story-node" key={asset.id} data-script-id={asset.id} aria-label={scriptLabel(asset)} aria-pressed={selected?.id === asset.id} onClick={() => choose(asset.id)}><span className="us-story-node-icon"><FileText aria-hidden/></span><span className="us-story-node-copy"><strong>{asset.document!.title}</strong><small>修订 {asset.document!.revision} · {asset.name}</small></span></button>)}</section>}
          <div className="us-storyboard-heading"><span>{t('elements')}</span><span className="us-storyboard-actions">{nodeTypeButtons.map(([type, Icon]) => <IconButton key={type} data-node-type={type} title={`${t('add')} ${t(type)}`} disabled={!ready || busy} onClick={() => void createNode(type)}><Icon aria-hidden/></IconButton>)}</span></div>
          <div className="us-storyboard-list">
            {project.nodes.map((node, index) => { const Icon = nodeIcon(node.type); const count = nodeAssets(project, node.id).length; const thumbnail = activeAsset(project, node, 'image'); return <button type="button" key={node.id} className="us-story-node" data-node-type={node.type} style={{ '--us-item-delay': `${Math.min(index, 6) * 35}ms` } as CSSProperties} aria-pressed={selectedNode?.id === node.id} onClick={() => chooseNode(node)}>
              <span className="us-story-node-icon">{thumbnail ? <img src={thumbnail.url} alt="" loading="lazy"/> : <Icon aria-hidden/>}</span><span className="us-story-node-copy"><strong>{node.name}</strong><small><Icon aria-hidden/>{node.description || t(node.type as Label)}</small></span><span className="us-story-node-count">{count ? `${count} ${t('versions')}` : t('emptyNode')}</span>
            </button> })}
            {!project.nodes.length && <div className="us-storyboard-empty"><Clapperboard aria-hidden/><span>{t('storyboardEmpty')}</span></div>}
          </div>
        </section>
        <label className="us-workbench-search"><Search aria-hidden/><input type="search" aria-label={t('searchAssets')} placeholder={t('searchAssets')} value={query} onChange={event => setQuery(event.target.value)}/></label>
        <div className="us-asset-groups"><div className="us-asset-section-heading"><span>{t('assets')}</span><span>{assets.filter(asset => !asset.document).length}</span></div>{groups.map(group => {
          const items = filtered.filter(asset => !asset.document && (state.groups[asset.id] || (asset.source === 'agent' || asset.source === 'studio' ? 'shots' : 'other')) === group)
          return <details key={group} open className="us-asset-group" data-group={group}><summary><ChevronRight aria-hidden/><span>{t(group)}</span><span>{items.length}</span></summary>
            <div className="us-workbench-grid">{items.map((asset, index) => <button type="button" className="us-workbench-asset" key={asset.id} data-media-type={asset.type} style={{ '--us-item-delay': `${Math.min(index, 8) * 28}ms` } as CSSProperties} aria-label={asset.name} aria-pressed={selected?.id === asset.id} onClick={() => choose(asset.id)}>
              <span className="us-workbench-thumb">{asset.type === 'image' || asset.thumbnail ? <img src={asset.thumbnail || asset.url} alt="" loading="lazy"/> : asset.type === 'video' ? <video src={asset.url} muted playsInline preload="metadata"/> : assetSymbol(asset)}<span className="us-workbench-kind">{assetSymbol(asset)}</span><span className="us-workbench-check"><Check aria-hidden/></span></span>
              <span className="us-workbench-asset-name" title={asset.name}>{asset.name}</span></button>)}</div>
          </details>
        })}
          {!assets.length && <div className="us-workbench-empty"><Images aria-hidden/><span>{loading ? t('loading') : t('noAssets')}</span><button className="us-command" disabled={!ready || busy} onClick={() => input.current?.click()}><Plus aria-hidden/>{t('importAssets')}</button></div>}
        </div>
        <footer className="us-asset-panel-footer"><button className="us-command" onClick={() => ctx.layout.selectPanel('uro-assets' as MainPanelId)}><Library aria-hidden/>{t(connected === false ? 'libraryLogin' : 'sharedLibrary')}</button></footer>
      </aside>
      <PreviewPanel expanded={expanded} hidden={geometry.compact && view !== 'preview'} origin={previewOrigin.current} title={selectedNode?.name || t('preview')} onClose={() => setExpanded(false)}>
        <header className="us-pane-header"><Image aria-hidden/><h2 title={selectedNode?.name}>{selectedNode?.name || t('preview')}</h2>{selectedNode && <span className="us-node-kind" data-node-type={selectedNode.type}>{t(selectedNode.type as Label)}</span>}<span className="us-spacer"/><IconButton title={t('previousReference')} disabled={selectedIndex <= 0} onClick={() => choose(assets[selectedIndex - 1].id)}><ChevronLeft aria-hidden/></IconButton><span className="us-pane-count">{selected ? selectedIndex + 1 : '-'} / {assets.length}</span><IconButton title={t('nextReference')} disabled={selectedIndex < 0 || selectedIndex === assets.length - 1} onClick={() => choose(assets[selectedIndex + 1].id)}><ChevronRight aria-hidden/></IconButton></header>
        <div className="us-preview-toolbar">{selected && <span className="us-preview-source" data-source={selected.source}>{assetSymbol(selected)}{t(sourceLabels[selected.source])}</span>}<span className="us-spacer"/><div className="us-preview-tools">{previewControls}</div></div>
        {selectedNode && versions.length > 0 && <div className="us-version-strip" aria-label={t('versions')}><span>{t('versions')}</span><div>{versions.map((asset, index) => <button type="button" key={asset.id} aria-pressed={selected?.id === asset.id} title={`${t('version')} ${index + 1}`} onClick={() => { void adoptVersion(asset.id); choose(asset.id) }}><span>{asset.type === 'image' ? <img src={asset.url} alt="" loading="lazy"/> : assetSymbol(asset as unknown as WorkbenchAsset)}</span><small>v{index + 1}</small></button>)}</div></div>}
        <div className="us-workbench-media" data-kind={selected?.type || 'empty'} data-zoomed={zoom !== 100}>
          {!selected ? <div className="us-workbench-empty us-node-empty"><Image aria-hidden/>{selectedNode ? <><strong>{selectedNode.name}</strong><span>{nodePrompt.trim() || t('nodePromptPlaceholder')}</span><button type="button" className="us-command" disabled={!selectedNode} onClick={sendNodeToChat}><MessageSquare aria-hidden/>{t('editInChat')}</button></> : <span>{t('noSelection')}</span>}</div> : mediaError ? <div className="us-workbench-empty"><FileText aria-hidden/><span>{t('mediaUnavailable')}</span></div>
            : selected.type === 'image' ? <PreviewImage asset={selected} index={selectedIndex} zoom={zoom} onError={setMediaError}/>
            : selected.type === 'video' ? <video key={selected.id} controls playsInline preload="metadata" src={selected.url} onError={() => setMediaError(true)}/>
            : selected.type === 'audio' ? <div key={selected.id} className="us-audio-preview"><AudioLines aria-hidden/><audio controls src={selected.url} onError={() => setMediaError(true)}/></div>
            : selected.type === 'text' ? screenplay ? <ScreenplayView value={screenplay}/> : <pre key={selected.id}>{text || t('loading')}</pre> : <div className="us-workbench-empty"><FileText aria-hidden/><span>{selected.name}</span></div>}
        </div>
        {(selectedNode || selected) && <footer className="us-preview-info">
          <div className="us-preview-details">
          {selectedNode && <><div className="us-node-info-heading"><span>{t('nodePrompt')}</span><span className="us-node-task-state">{project.tasks.filter(task => task.nodeId === selectedNode.id && !['completed', 'succeeded', 'failed', 'cancelled', 'canceled'].includes(task.status)).length ? t('versionGenerating') : `${versions.length} ${t('versions')}`}</span></div>
            <label className="us-node-prompt"><textarea value={nodePrompt} rows={2} maxLength={15000} placeholder={t('nodePromptPlaceholder')} disabled={!ready || busy} onChange={event => { setNodePrompt(event.target.value); setNodePromptDirty(true) }} onBlur={() => void saveNodePrompt()}/></label><div className="us-node-actions"><button type="button" className="us-command" disabled={!ready || busy} onClick={sendNodeToChat}><MessageSquare aria-hidden/>{t('editInChat')}</button><span className="us-spacer"/><span className="us-node-save-state">{nodePromptDirty ? t('saving') : ''}</span></div></>}
          {selected && <><input key={selected.id} className="us-asset-name-input" aria-label={t('assetName')} defaultValue={selected.name} maxLength={200} disabled={!ready} onBlur={event => { const name = event.target.value.trim(); if (name && name !== selected.name) change(previous => ({ ...previous, names: { ...previous.names, [selected.id]: name } })); else event.target.value = selected.name }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}/>
            <div className="us-asset-info-line">{selected.document ? <span>剧本 · 修订 {selected.document.revision}</span> : <span className="us-select us-asset-group-picker"><select aria-label={t('assetGroup')} value={state.groups[selected.id] || (selected.source === 'agent' || selected.source === 'studio' ? 'shots' : 'other')} disabled={!ready} onChange={event => { const group = event.target.value as AssetGroup; change(previous => ({ ...previous, groups: { ...previous.groups, [selected.id]: group } })) }}>{groups.map(group => <option key={group} value={group}>{t(group)}</option>)}</select><ChevronDown aria-hidden/></span>}<span>{bytesText(selected.size)}</span><span className="us-spacer"/>
              <a className="us-icon" href={selected.source === 'local' ? selected.url : `${selected.url}&download=1`} download={selected.name} title={t('download')} aria-label={t('download')}><Download aria-hidden/></a><IconButton title={t('removeFromWorkbench')} disabled={!ready || busy} onClick={remove}><Trash2 aria-hidden/></IconButton></div></>}
          </div>
          {selected && <button type="button" className="us-attach-asset" disabled={locked || !ready} onClick={() => void attach()}>{busy ? <LoaderCircle className="us-spin" aria-hidden/> : <Paperclip aria-hidden/>}{t('attachAsset')}</button>}
        </footer>}
      </PreviewPanel>
    </div>
    <div className="us-agent-chat-heading"><MessageSquare aria-hidden/><span>{t('chat')}</span>{selectedNode && <span className="us-chat-context" data-node-type={selectedNode.type}><span className="us-chat-context-label">{t('currentNode')}</span><strong key={selectedNode.id}>{selectedNode.name}</strong><span>{versions.length} {t('versions')}</span></span>}<span className="us-spacer"/><label className="us-mode us-agent-picker"><Bot aria-hidden/><select aria-label={t('chooseAgent')} value={agentReference} disabled={running || locked || agentError} onChange={event => {
      const value = event.target.value, original = selection ? draft.replace(selection[0], '') : draft
      // Selector values are machine IDs; quotes tell the host to look up a display name.
      props.inputActions.setDraft(value ? `/agent ${value} ${original}` : original)
    }}><option value="">{t(agentError ? 'agentUnavailable' : 'generalAgent')}</option>{agents.map(agent => <option key={`${agent.id}@${agent.version}`} value={`${agent.id}@${agent.version}`}>{agent.name}</option>)}{agentReference && !agents.some(agent => `${agent.id}@${agent.version}` === agentReference) && <option value={agentReference}>{agentReference}</option>}</select><ChevronDown aria-hidden/></label></div>
    {visibleNotice && <div className="us-workbench-notice" role={visibleNotice.error ? 'alert' : 'status'} data-error={visibleNotice.error} data-closing={!error && !notice}>{!visibleNotice.error && <Check aria-hidden/>}<span>{visibleNotice.text}</span><IconButton title={t('close')} disabled={!error && !notice} onClick={() => { setError(''); setNotice('') }}><X aria-hidden/></IconButton></div>}
  </section>
}
