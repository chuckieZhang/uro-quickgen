import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConversationController } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { Background, BackgroundVariant, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, applyNodeChanges, useReactFlow } from '@xyflow/react'
import type { Node, NodeProps, Viewport } from '@xyflow/react'
import { ArrowUpRight, Box, Check, ChevronRight, Clapperboard, Film, FolderOpen, Hand, Image, LayoutGrid, LoaderCircle, Maximize, MessageSquare, Minus, MousePointer2, Mountain, Network, Plus, Redo2, RefreshCw, Save, Search, Trash2, Undo2, Upload, UserRound, X, ZoomIn, ZoomOut } from 'lucide-react'
import { creationRpc } from './creation.js'
import { activeAsset, emptyProject, nodeAssets } from '../shared/project.js'
import type { StudioProject, StudioNode, ProjectAsset, ProjectGeneration } from '../shared/project.js'
import { arrangeNodes, canConnect, canvasReferences, nodeTypes } from '../shared/canvas.js'
import type { CanvasLayout } from '../shared/canvas.js'
import { defaults, options, referenceSlots, terminal, validateReferences } from '../shared/catalog.js'
import type { ProviderState, Quote, Reference, StudioModel, Value } from '../shared/catalog.js'
import { costText } from '../shared/billing.js'
import { groupModels, modelGroupKey } from '../shared/model-groups.js'
import { errorText, useLanguage } from './i18n.js'

const labels = { character: '角色', scene: '场景', prop: '道具', shot: '镜头' }
const icons = { character: UserRound, scene: Mountain, prop: Box, shot: Clapperboard }
const colors = { character: '#a169b8', scene: '#398879', prop: '#bd8840', shot: '#4c82b4' }
const fields: Record<string, string> = { aspect_ratio: '画面比例', resolution: '分辨率', duration: '时长', video_length: '时长', quality: '画质', size: '尺寸', n: '数量' }
type Positions = CanvasLayout['positions']
type Pending = ProjectGeneration & { priceToken: string }
type MediaNode = Node<{ node: StudioNode; asset?: ProjectAsset; status?: string; progress?: number; versions: number }, 'media'>

function Button({ title, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { title: string; children: ReactNode }) {
  return <button type="button" title={title} aria-label={title} {...props}>{children}</button>
}
function Media({ asset, controls = false }: { asset: ProjectAsset; controls?: boolean }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [asset.url])
  if (failed) return <span className="uc-media-missing">预览暂不可用</span>
  if (asset.type === 'image') return <img src={asset.url} alt={asset.name} loading="lazy" draggable={false} onError={() => setFailed(true)}/>
  if (asset.type === 'video') return <video className="nodrag nowheel" src={asset.url} poster={asset.thumbnailUrl} controls={controls} muted={!controls} playsInline preload="metadata" onError={() => setFailed(true)}/>
  if (asset.type === 'audio') return <audio className="nodrag nowheel" src={asset.url} controls preload="metadata"/>
  return <span className="uc-media-missing">{asset.name}</span>
}
function CanvasNode({ data, selected }: NodeProps<MediaNode>) {
  const Icon = icons[data.node.type], running = data.status && !terminal(data.status)
  const status = running ? data.progress == null ? '生成中' : `${Math.round(data.progress)}%` : data.status === 'failed' ? '生成失败' : data.asset ? '已就绪' : '待创作'
  return <article className="uc-node" data-selected={selected} style={{ '--uc-node-color': colors[data.node.type] } as CSSProperties}>
    <Handle type="target" position={Position.Left} aria-label="引用输入"/>
    <header><Icon size={15}/><strong>{data.node.name}</strong><small>{labels[data.node.type]}</small></header>
    <div className="uc-node-media">{data.asset ? <Media asset={data.asset} controls={selected}/> : <div className="uc-node-placeholder"><Icon size={34} strokeWidth={1.2}/><span>{labels[data.node.type]}</span></div>}</div>
    <p>{data.node.prompt || data.node.description || '未填写创作内容'}</p>
    <footer><span data-running={!!running}>{running ? <LoaderCircle size={12} className="us-spin"/> : <i/>}{status}</span><span>{data.versions ? `${data.versions} 个版本` : `${data.node.links.length} 个引用`}</span></footer>
    <Handle type="source" position={Position.Right} aria-label="作为参考"/>
  </article>
}
const flowTypes = { media: CanvasNode }
const positionsOf = (nodes: MediaNode[]): Positions => Object.fromEntries(nodes.map(node => [node.id, node.position]))
function modelReferences(model: StudioModel, assets: ProjectAsset[]): Reference[] {
  const refs: Reference[] = []
  for (const asset of assets) {
    const type = asset.type as Reference['type'], role = type === 'image' ? model.roles.includes('image') ? 'image' : 'start' : type
    if (referenceSlots(model, refs, role) <= 0) throw new Error('studio/reference-unsupported')
    refs.push({ id: asset.id, provider: model.provider, role, type, name: asset.name, mime: asset.mime || `${type}/${type === 'image' ? 'png' : 'mp4'}`, size: asset.size,
      value: new URL(asset.url, location.origin).href })
  }
  validateReferences(model, refs)
  return refs
}

export function CanvasPanel({ ctx }: { ctx: Context }) {
  const current = (ctx.get('uiSession') as { adapter: { current: { subscribe(fn: () => void): () => void; getSnapshot(): { key?: string } } } }).adapter.current
  const selected = useSyncExternalStore(current.subscribe, () => current.getSnapshot().key)
  const owner = ctx.get('uroProjectToolScope') as { readonly sessionId: string } | undefined
  const sessionId = owner?.sessionId || selected
  return sessionId ? <ConversationCanvas ctx={ctx} sessionId={sessionId} onExit={() => ctx.layout.selectPanel(null)}/> : <div className="uc-empty">请先选择一个项目</div>
}
export function ConversationCanvas(props: { ctx: Context; sessionId: string; onExit(): void }) {
  return <ReactFlowProvider key={props.sessionId}><CanvasWorkspace {...props}/></ReactFlowProvider>
}
function CanvasWorkspace({ ctx, sessionId, onExit }: { ctx: Context; sessionId: string; onExit(): void }) {
  const lang = useLanguage(), flow = useReactFlow<MediaNode>()
  const [project, setProject] = useState(() => emptyProject(sessionId)), [nodes, setNodes] = useState<MediaNode[]>([])
  const [providers, setProviders] = useState<ProviderState[]>([]), [ready, setReady] = useState(false), [busy, setBusy] = useState(0)
  const [error, setError] = useState(''), [selected, setSelected] = useState(''), [library, setLibrary] = useState(false), [query, setQuery] = useState('')
  const [mode, setMode] = useState<'select' | 'hand'>('select'), [zoom, setZoom] = useState(1), [history, setHistory] = useState<{ past: Positions[]; future: Positions[] }>({ past: [], future: [] })
  const [draft, setDraft] = useState({ name: '', prompt: '', modelKey: '', kind: 'image' }), [params, setParams] = useState<Record<string, Value>>({})
  const [quote, setQuote] = useState<Quote>(), [quoting, setQuoting] = useState(false), [quoteError, setQuoteError] = useState(''), [quoteEpoch, setQuoteEpoch] = useState(0)
  const [deleteArmed, setDeleteArmed] = useState(false), [saved, setSaved] = useState(false)
  const pendingKey = `uro.canvas.pending.v1:${sessionId}`
  const [pending, setPending] = useState<Pending | null>(() => { try { const value = JSON.parse(localStorage.getItem(pendingKey) || 'null'); return value?.sessionId === sessionId ? value : null } catch { return null } })
  const alive = useRef(true), latest = useRef(project), graph = useRef(nodes), initialized = useRef(false), dragStart = useRef<Positions>()
  const queue = useRef<Promise<unknown>>(Promise.resolve()), file = useRef<HTMLInputElement>(null), host = useRef<HTMLDivElement>(null)
  const layoutTimer = useRef<ReturnType<typeof setTimeout>>(), viewport = useRef<Viewport>(), formDirty = useRef(false)
  const submitting = useRef(false)
  const measured = useRef(false)
  const currentDraft = useRef({ id: selected, draft }); currentDraft.current = { id: selected, draft }
  latest.current = project; graph.current = nodes
  const request = useCallback(<T,>(endpoint: string, data: unknown = {}, signal?: AbortSignal) => creationRpc<T>(ctx, `studio/${endpoint}`, data, signal), [ctx])
  const fail = (cause: unknown) => { if (alive.current) setError(cause instanceof Error ? errorText(cause.message, lang) : '操作未完成，请重试') }
  const accept = useCallback((value: StudioProject) => {
    if (value.sessionId !== sessionId) throw new Error('studio/session-required')
    if (alive.current) setProject(previous => value.revision >= previous.revision ? value : previous)
  }, [sessionId])
  const mutate = useCallback((operation: unknown) => {
    setBusy(value => value + 1); setSaved(false)
    const work = queue.current.catch(() => {}).then(() => request<StudioProject>('project-mutate', { sessionId, operation }))
    queue.current = work
    return work.then(value => { accept(value); if (alive.current) setSaved(true); return value }).finally(() => { if (alive.current) setBusy(value => value - 1) })
  }, [request, sessionId, accept])
  const refresh = useCallback(async () => { accept(await request<StudioProject>('project', { sessionId })); setReady(true) }, [request, sessionId, accept])
  useEffect(() => {
    alive.current = true
    void refresh().catch(fail)
    void request<{ providers: ProviderState[] }>('catalog').then(value => { if (alive.current) setProviders(value.providers) }).catch(fail)
    const timer = setInterval(() => { if (!document.hidden) void refresh().catch(fail) }, 6000)
    return () => { alive.current = false; clearInterval(timer); clearTimeout(layoutTimer.current) }
  }, [refresh, request])
  useEffect(() => {
    if (!ready) return
    const automatic = arrangeNodes(project.nodes)
    setNodes(previous => project.nodes.map(node => {
      const old = previous.find(item => item.id === node.id), task = project.tasks.filter(task => task.nodeId === node.id).at(-1)
      return { ...old, id: node.id, type: 'media', position: old?.position || project.canvas?.positions[node.id] || automatic[node.id], selected: node.id === selected || old?.selected,
        data: { node, asset: activeAsset(project, node), status: task?.status, progress: task?.progress, versions: nodeAssets(project, node.id).length } }
    }))
    if (!initialized.current) {
      initialized.current = true
      requestAnimationFrame(() => {
        if (project.canvas?.viewport) { void flow.setViewport(project.canvas.viewport); setZoom(project.canvas.viewport.zoom) }
        else setTimeout(() => { if (alive.current) void flow.fitView({ padding: .2, maxZoom: 1 }) }, 100)
      })
    }
    if (pending && project.tasks.some(task => task.id === pending.requestId)) { setPending(null); localStorage.removeItem(pendingKey) }
  }, [project, ready])
  const node = project.nodes.find(node => node.id === selected)
  useEffect(() => {
    if (!host.current || !ready) return
    let timer: ReturnType<typeof setTimeout>
    const observer = new ResizeObserver(() => {
      if (!measured.current) { measured.current = true; return }
      clearTimeout(timer)
      timer = setTimeout(() => {
        const ids = selected ? [selected, ...(latest.current.nodes.find(node => node.id === selected)?.links || [])] : undefined
        void flow.fitView({ ...(ids ? { nodes: ids.map(id => ({ id })) } : {}), padding: .22, maxZoom: 1 })
      }, 80)
    })
    observer.observe(host.current)
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [ready, selected, library])
  useEffect(() => {
    if (!node) return
    if (formDirty.current) return
    setDraft({ name: node.name, prompt: node.prompt || node.description, modelKey: node.modelKey, kind: node.type === 'shot' ? 'video' : 'image' })
  }, [node?.id, node?.name, node?.prompt, node?.modelKey])
  const choose = (id: string) => { if (formDirty.current && node && draft.name.trim()) void saveNode().catch(fail); formDirty.current = false; setSelected(id); setDeleteArmed(false); setLibrary(false); setError('') }
  const refs = useMemo(() => node ? canvasReferences(project, node) : [], [project, node])
  const missingRefs = node?.links.filter(id => !refs.some(asset => asset.nodeId === id)) || []
  const groups = useMemo(() => groupModels(providers.filter(item => item.online).flatMap(item => item.models)), [providers])
  const available = groups.filter(group => group.kind === draft.kind).map(group => {
    const models = group.models.filter(model => { try { modelReferences(model, refs); return true } catch { return false } })
    const preferred = models.find(model => model.key === draft.modelKey) || models[0]
    return { ...group, selected: preferred }
  }).filter(group => group.selected)
  const model = available.flatMap(group => group.models).find(model => model.key === draft.modelKey && (() => { try { modelReferences(model, refs); return true } catch { return false } })()) || available[0]?.selected
  useEffect(() => { setParams(model ? defaults(model) : {}) }, [model?.key])
  const referenceSignature = refs.map(asset => asset.id).join(',')
  useEffect(() => {
    setQuote(undefined); setQuoteError('')
    if (!model || !node || missingRefs.length) { setQuoting(false); return }
    const controller = new AbortController(); setQuoting(true)
    const timer = setTimeout(() => {
      void request<Quote>('estimate', { requestId: crypto.randomUUID(), sessionId, provider: model.provider, model: model.id, mode: model.mode,
        prompt: '', params: defaults(model, params), references: modelReferences(model, refs) }, controller.signal)
        .then(value => { if (!controller.signal.aborted) setQuote(value) })
        .catch(cause => { if (!controller.signal.aborted) setQuoteError(errorText(cause.message, lang)) })
        .finally(() => { if (!controller.signal.aborted) setQuoting(false) })
    }, 400)
    return () => { clearTimeout(timer); controller.abort() }
  }, [model?.key, node?.id, params, referenceSignature, missingRefs.length, quoteEpoch, request])
  const edges = useMemo(() => project.nodes.flatMap(node => node.links.map(source => ({ id: `${source}:${node.id}`, source, target: node.id,
    type: 'default', markerEnd: { type: MarkerType.ArrowClosed, color: '#79918b' }, style: { stroke: '#79918b', strokeWidth: 1.6 }, label: node.id === selected ? '参考' : undefined }))), [project.nodes, selected])
  function storeLayout(positions: Positions, view = viewport.current) {
    void mutate({ action: 'canvas', layout: { positions, ...(view ? { viewport: view } : {}) } }).catch(fail)
  }
  function layoutChange(positions: Positions, remember = true) {
    if (remember) setHistory(value => ({ past: [...value.past, positionsOf(graph.current)].slice(-40), future: [] }))
    setNodes(value => value.map(node => ({ ...node, position: positions[node.id] || node.position })))
    storeLayout(positions)
  }
  function travel(redo: boolean) {
    const source = redo ? history.future : history.past, target = source.at(-1)
    if (!target) return
    const now = positionsOf(graph.current)
    setHistory(redo ? { past: [...history.past, now], future: history.future.slice(0, -1) } : { past: history.past.slice(0, -1), future: [...history.future, now] })
    layoutChange(target, false)
  }
  async function addNode(type: StudioNode['type'], asset?: ProjectAsset) {
    const id = crypto.randomUUID(), bounds = host.current?.getBoundingClientRect()
    const center = bounds ? flow.screenToFlowPosition({ x: bounds.left + bounds.width * .4, y: bounds.top + bounds.height * .32 }) : { x: 0, y: 0 }
    try {
      await mutate({ action: 'node', node: { id, type, name: asset?.name || `${labels[type]} ${String(latest.current.nodes.filter(item => item.type === type).length + 1).padStart(2, '0')}`, prompt: asset?.prompt || '' } })
      await mutate({ action: 'canvas', layout: { positions: { [id]: center } } })
      setNodes(value => value.map(node => node.id === id ? { ...node, position: center } : node))
      if (asset) await mutate({ action: 'assign', assetId: asset.id, nodeId: id })
      choose(id)
    } catch (cause) { fail(cause) }
  }
  async function saveNode() {
    if (!node || !draft.name.trim()) return
    const signature = JSON.stringify({ id: node.id, draft })
    const result = await mutate({ action: 'edit', nodeId: node.id, fields: { name: draft.name.trim(), prompt: draft.prompt, modelKey: model?.key || draft.modelKey } })
    if (JSON.stringify(currentDraft.current) === signature) formDirty.current = false
    return result
  }
  async function leave() {
    try { if (node && formDirty.current) await saveNode(); onExit() } catch (cause) { fail(cause) }
  }
  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(value => value + 1); setError('')
    try {
      for (const selectedFile of Array.from(files)) {
        const query = new URLSearchParams({ sessionId, id: crypto.randomUUID(), name: selectedFile.name, ...(node ? { nodeId: node.id } : {}) })
        const response = await fetch(`/api/uro/studio/project-upload?${query}`, { method: 'POST', headers: { 'Content-Type': selectedFile.type || 'application/octet-stream' }, body: selectedFile })
        if (!response.ok) throw new Error('素材上传失败')
        accept(await response.json())
      }
      setLibrary(true)
    } catch (cause) { fail(cause) } finally { setBusy(value => value - 1); if (file.current) file.current.value = '' }
  }
  async function generate() {
    if (submitting.current || busy || (!pending && (!node || !model || !quote?.priceToken || !draft.prompt.trim() || missingRefs.length))) return
    submitting.current = true
    setError('')
    try {
      let input = pending
      if (!input) {
        await saveNode()
        input = { sessionId, requestId: crypto.randomUUID(), nodeId: node!.id, modelKey: model!.key, prompt: draft.prompt.trim(),
          params: defaults(model!, params), referenceIds: refs.map(asset => asset.id), priceToken: quote!.priceToken! }
        // Persist the same request before admission so a lost response can only retry it.
        localStorage.setItem(pendingKey, JSON.stringify(input)); setPending(input)
      }
      setBusy(value => value + 1)
      try {
        const value = await request<{ project: StudioProject }>('project-generate', input)
        accept(value.project); localStorage.removeItem(pendingKey); setPending(null)
      } finally { if (alive.current) setBusy(value => value - 1) }
    } catch (cause) {
      if (cause instanceof Error && ['studio/price-changed', 'studio/parameter-invalid', 'studio/reference-unsupported', 'studio/reference-required', 'studio/node-not-found', 'studio/asset-not-found', 'studio/production-design-required'].includes(cause.message)) {
        localStorage.removeItem(pendingKey); setPending(null); setQuoteEpoch(value => value + 1)
      }
      fail(cause)
    } finally { submitting.current = false }
  }
  async function chat() {
    if (!node) { onExit(); return }
    try {
      await saveNode()
      const scope = ctx.sessions.scope(sessionId as Parameters<typeof ctx.sessions.scope>[0])
      if (!scope) throw new Error('项目未就绪')
      const input = (ctx.conversation as ConversationController).input.for(scope), previous = input.state.getSnapshot().draft
      const text = `请继续处理画布中的${labels[node.type]}「${draft.name}」（节点 ${node.id}）。\n${draft.prompt}`
      input.setDraft(previous.trim() ? `${previous}\n${text}` : text)
      onExit()
    } catch (cause) { fail(cause) }
  }
  const versions = node ? nodeAssets(project, node.id) : []
  const task = node && project.tasks.filter(task => task.nodeId === node.id).at(-1)
  const assets = project.assets.filter(asset => `${asset.name} ${asset.prompt || ''}`.toLowerCase().includes(query.toLowerCase()))
  const updateDraft = (value: Partial<typeof draft>) => { formDirty.current = true; setDraft(previous => ({ ...previous, ...value })); setSaved(false) }
  return <section className="uc" aria-label="无限画布" data-session-id={sessionId}>
    <header className="uc-header"><div className="uc-title"><Network size={19}/><strong>无限画布</strong><span>{project.nodes.length} 个节点</span></div><div className="uc-header-actions">
      <span className="uc-save-status" role="status">{busy ? <><LoaderCircle size={13} className="us-spin"/>保存中</> : saved ? <><Check size={13}/>已保存</> : null}</span>
      <Button title="项目素材" aria-pressed={library} onClick={() => setLibrary(value => !value)}><FolderOpen size={17}/></Button>
      <Button title="上传素材" disabled={!!busy} onClick={() => file.current?.click()}><Upload size={17}/></Button>
      <Button title="刷新项目" onClick={() => void refresh().catch(fail)}><RefreshCw size={16}/></Button>
      <Button title="返回对话" onClick={() => void leave()}><MessageSquare size={17}/></Button>
    </div></header>
    <input hidden ref={file} type="file" multiple accept="image/*,video/*,audio/*" onChange={event => void upload(event.target.files)}/>
    {error && <div className="uc-error" role="alert"><span>{error}</span><Button title="关闭提示" onClick={() => setError('')}><X size={15}/></Button></div>}
    <div className="uc-body" data-library={library} data-inspector={!!node}>
      {library && <aside className="uc-library"><header><strong>项目素材</strong><Button title="关闭素材栏" onClick={() => setLibrary(false)}><X size={16}/></Button></header>
        <label className="uc-search"><Search size={15}/><input placeholder="搜索素材" aria-label="搜索素材" value={query} onChange={event => setQuery(event.target.value)}/></label>
        <div className="uc-asset-list">{assets.map(asset => <div className="uc-library-item" key={asset.id}><div className="uc-thumb"><Media asset={asset}/></div><strong title={asset.name}>{asset.name}</strong>
          <div>{asset.nodeId ? <button type="button" onClick={() => { choose(asset.nodeId!); void flow.fitView({ nodes: [{ id: asset.nodeId! }], maxZoom: 1, padding: .5 }) }}><ArrowUpRight size={13}/>定位</button>
            : <button type="button" disabled={!!busy} onClick={() => void addNode(asset.type === 'video' ? 'shot' : 'scene', asset)}><Plus size={13}/>加入画布</button>}
            {node && asset.nodeId !== node.id && <Button title="归入当前节点" disabled={!!busy} onClick={() => void mutate({ action: 'assign', assetId: asset.id, nodeId: node.id }).catch(fail)}><ChevronRight size={15}/></Button>}</div>
        </div>)}{!assets.length && <div className="uc-empty">暂无素材<Button title="上传素材" onClick={() => file.current?.click()}><Upload size={18}/></Button></div>}</div>
      </aside>}
      <div className="uc-surface" ref={host}>
        <ReactFlow<MediaNode> nodes={nodes} edges={edges} nodeTypes={flowTypes} minZoom={.15} maxZoom={2} deleteKeyCode={null}
          onNodesChange={changes => setNodes(value => applyNodeChanges(changes, value))}
          onNodeClick={(_, node) => choose(node.id)} onPaneClick={() => choose('')}
          onConnect={({ source, target }) => { if (source && target) void mutate({ action: 'link', sourceId: source, nodeId: target, connected: true }).catch(fail) }}
          isValidConnection={connection => canConnect(project.nodes, connection.source!, connection.target!)}
          onNodeDragStart={() => { dragStart.current = positionsOf(graph.current) }}
          onNodeDragStop={() => { if (dragStart.current) setHistory(value => ({ past: [...value.past, dragStart.current!].slice(-40), future: [] })); storeLayout(positionsOf(graph.current)) }}
          onMoveEnd={(_, view) => { setZoom(view.zoom); viewport.current = view; clearTimeout(layoutTimer.current); if (initialized.current) layoutTimer.current = setTimeout(() => storeLayout({}), 600) }}
          panOnDrag={mode === 'hand' ? true : [1, 2]} selectionOnDrag={mode === 'select'} panOnScroll zoomOnDoubleClick={false}
          proOptions={{ hideAttribution: true }} ariaLabelConfig={{ 'node.a11yDescription.default': '选择节点。方向键移动，空格选择。', 'controls.ariaLabel': '画布操作' }}>
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--uc-dot)"/>
        </ReactFlow>
        <div className="uc-addbar" role="toolbar" aria-label="新增节点">{nodeTypes.map(type => { const Icon = icons[type]; return <Button key={type} title={`添加${labels[type]}`} disabled={!!busy || !ready} onClick={() => void addNode(type)}><Icon size={17}/><span>{labels[type]}</span><Plus size={12}/></Button> })}</div>
        {!ready && <div className="uc-empty-canvas"><LoaderCircle className="us-spin"/>正在读取项目</div>}
        {ready && !project.nodes.length && <div className="uc-empty-canvas"><Network size={44} strokeWidth={1}/><h2>开始一个镜头</h2><div><button className="uc-primary" type="button" onClick={() => void addNode('shot')}><Plus size={16}/>新建镜头</button><button type="button" onClick={() => setLibrary(true)}><FolderOpen size={16}/>项目素材</button></div></div>}
        <div className="uc-tools" role="toolbar" aria-label="画布工具">
          <Button title="选择" aria-pressed={mode === 'select'} onClick={() => setMode('select')}><MousePointer2 size={17}/></Button><Button title="平移" aria-pressed={mode === 'hand'} onClick={() => setMode('hand')}><Hand size={17}/></Button><i/>
          <Button title="撤销布局" disabled={!history.past.length} onClick={() => travel(false)}><Undo2 size={17}/></Button><Button title="重做布局" disabled={!history.future.length} onClick={() => travel(true)}><Redo2 size={17}/></Button><i/>
          <Button title="自动排列" disabled={!nodes.length} onClick={() => { layoutChange(arrangeNodes(project.nodes)); setTimeout(() => void flow.fitView({ padding: .18, maxZoom: 1 }), 50) }}><LayoutGrid size={17}/></Button><Button title="适应画布" onClick={() => void flow.fitView({ padding: .18, maxZoom: 1 })}><Maximize size={17}/></Button><i/>
          <Button title="缩小" onClick={() => void flow.zoomOut()}><ZoomOut size={17}/></Button><output>{Math.round(zoom * 100)}%</output><Button title="放大" onClick={() => void flow.zoomIn()}><ZoomIn size={17}/></Button>
        </div>
      </div>
      {node && <aside className="uc-inspector"><header><span style={{ color: colors[node.type] }}>{labels[node.type]}</span><strong>创作设置</strong><Button title="关闭设置" onClick={() => choose('')}><X size={16}/></Button></header>
        <div className="uc-inspector-scroll"><label className="uc-field">名称<input aria-label="节点名称" value={draft.name} maxLength={160} onChange={event => updateDraft({ name: event.target.value })}/></label>
          <label className="uc-field">创作内容<textarea aria-label="创作内容" rows={5} value={draft.prompt} maxLength={15000} placeholder="描述画面、动作与镜头" onChange={event => updateDraft({ prompt: event.target.value })}/></label>
          <div className="uc-section-title"><strong>参考素材</strong><span>{node.links.length}</span></div>
          <div className="uc-references">{node.links.map(id => { const source = project.nodes.find(item => item.id === id), asset = refs.find(asset => asset.nodeId === id); return source && <div key={id}><div className="uc-reference-thumb">{asset ? <Media asset={asset}/> : <Image size={17}/>}</div><span>{source.name}<small>{asset ? asset.type === 'video' ? '参考视频' : '参考图像' : '尚无生成结果'}</small></span><Button title={`移除引用 ${source.name}`} onClick={() => void mutate({ action: 'link', nodeId: node.id, sourceId: id, connected: false }).catch(fail)}><Minus size={15}/></Button></div> })}</div>
          <select aria-label="添加参考节点" value="" onChange={event => void mutate({ action: 'link', nodeId: node.id, sourceId: event.target.value, connected: true }).catch(fail)}><option value="">添加参考节点</option>{project.nodes.filter(source => !node.links.includes(source.id) && canConnect(project.nodes, source.id, node.id)).map(source => <option key={source.id} value={source.id}>{source.name}</option>)}</select>
          <div className="uc-section-title"><strong>生成设置</strong></div><div className="uc-segment"><button type="button" aria-pressed={draft.kind === 'image'} onClick={() => updateDraft({ kind: 'image', modelKey: '' })}><Image size={14}/>图片</button><button type="button" aria-pressed={draft.kind === 'video'} onClick={() => updateDraft({ kind: 'video', modelKey: '' })}><Film size={14}/>视频</button></div>
          <label className="uc-field">模型<select aria-label="生成模型" value={model ? modelGroupKey(model) : ''} onChange={event => updateDraft({ modelKey: available.find(group => group.key === event.target.value)?.selected?.key || '' })}>{!model && <option value="">{providers.length ? '暂无兼容模型' : '正在读取模型'}</option>}{available.map(group => <option value={group.key} key={group.key}>{group.name}</option>)}</select></label>
          <div className="uc-parameters">{model && Object.keys(fields).map(field => { const values = field === 'n' ? model.quantities : options(model, field, params); return values.length > 0 && <label className="uc-field" key={field}>{fields[field]}<select aria-label={fields[field]} disabled={model.params[field]?.fixed || values.length === 1} value={String(params[field] ?? '')} onChange={event => setParams(value => defaults(model, { ...value, [field]: values.find(value => String(value) === event.target.value)! }))}>{values.map(value => <option key={String(value)} value={String(value)}>{String(value)}</option>)}</select></label> })}</div>
          {model?.params.generate_audio && <label className="uc-check"><input type="checkbox" checked={params.generate_audio === true} disabled={model.params.generate_audio.fixed} onChange={event => setParams(value => ({ ...value, generate_audio: event.target.checked }))}/>生成声音</label>}
          {!!missingRefs.length && <p className="uc-warning">参考节点尚无可用素材</p>}
          {quoteError && <p className="uc-warning">{quoteError}</p>}
          {task?.error && <p className="uc-warning">{errorText(task.error, lang)}</p>}
          {versions.length > 0 && <><div className="uc-section-title"><strong>历史版本</strong><span>{versions.length}</span></div><div className="uc-versions">{versions.slice().reverse().map((asset, index) => <button type="button" key={asset.id} aria-label={`采用版本 ${versions.length - index}`} aria-pressed={node.active.preview === asset.id} title={asset.name} onClick={() => void mutate({ action: 'adopt', nodeId: node.id, assetId: asset.id }).catch(fail)}><Media asset={asset}/><span>V{versions.length - index}</span></button>)}</div></>}
          <div className="uc-node-actions"><button type="button" disabled={!!busy || !draft.name.trim()} onClick={() => void saveNode().catch(fail)}><Save size={14}/>保存</button><button type="button" disabled={!!busy} onClick={() => void chat()}><MessageSquare size={14}/>继续对话</button><Button title="删除节点" disabled={!!busy} onClick={() => setDeleteArmed(value => !value)}><Trash2 size={15}/></Button></div>
          {deleteArmed && <div className="uc-delete"><span>删除节点后，素材保留在项目中。</span><button type="button" disabled={!!busy || !!pending} onClick={() => void mutate({ action: 'remove', nodeId: node.id }).then(() => choose('')).catch(fail)}>删除节点</button></div>}
        </div><footer className="uc-generate"><div><span>{quoting ? '正在计价' : quote?.cost ? costText(quote.cost, true) : quote?.credits == null ? '价格未配置' : `${quote.credits} 积分`}</span><Button title="刷新价格" onClick={() => setQuoteEpoch(value => value + 1)}><RefreshCw size={13}/></Button></div>
          {!quoting && quote?.cost && <div data-testid="canvas-cost-quote"><span>{costText(quote.cost)} · 1 元 = {quote.cost.creditsPerYuan} 积分</span></div>}
          {pending && <p>上次提交待确认，重试沿用同一任务。</p>}
          <button className="uc-primary" type="button" disabled={!!busy || (!pending && (!quote?.priceToken || quoting || !model || !draft.prompt.trim() || !draft.name.trim() || !!missingRefs.length))} onClick={() => void generate()}>{busy ? <LoaderCircle size={16} className="us-spin"/> : <Plus size={16}/>} {pending ? '重试提交' : draft.kind === 'video' ? '生成视频' : '生成图片'}</button>
        </footer>
      </aside>}
    </div>
  </section>
}
