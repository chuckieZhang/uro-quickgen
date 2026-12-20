import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import { AudioLines, Check, ChevronDown, Image, LoaderCircle, MessageSquare, RefreshCw, Search, Video, X } from 'lucide-react'
import type { MediaKind, ProviderState, StudioModel } from '../shared/catalog.js'
import { groupModels, modelGroupName } from '../shared/model-groups.js'
import type { ModelGroup } from '../shared/model-groups.js'
import { translator, useLanguage } from './i18n.js'

const kindIcon = { image: Image, video: Video, audio: AudioLines, chat: MessageSquare }
type Tab = MediaKind | 'chat'
type SelectGroup = (group: ModelGroup, states: ProviderState[]) => boolean
type MenuProps = {
  states: ProviderState[]
  selected?: StudioModel
  onSelect: SelectGroup
  onChat?: () => void
  onRetry?: () => void
  loading: boolean
  error?: string
  initial: Tab
}

function ModelMenu({ states, selected, onSelect, onChat, onRetry, loading, error, initial }: MenuProps) {
  const t = translator(useLanguage())
  const [tab, setTab] = useState(initial)
  const [search, setSearch] = useState('')
  const tabs: Tab[] = ['chat', 'image', 'video']
  if (states.some(state => state.models.some(m => m.kind === 'audio'))) tabs.push('audio')
  const models = states.filter(s => s.online).flatMap(s => s.models).filter(m => m.kind === tab)
  const normalized = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '')
  const query = normalized(search)
  const matches = groupModels(models).filter(g => normalized(g.name).includes(query) || g.models.some(m => normalized(m.name).includes(query)))
  const focusItem = (el: HTMLElement, key: string) => {
    const items = Array.from(el.querySelectorAll<HTMLButtonElement>('[role=option]'))
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = key === 'Home' || current < 0 && key === 'ArrowDown' ? 0
      : key === 'End' || current < 0 ? items.length - 1 : (current + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }
  return <div className="us-model-menu" data-tab={tab} onKeyDown={e => {
    if (e.key === 'Escape' || e.key === 'Tab' || e.nativeEvent.isComposing) return
    e.stopPropagation()
    if (tab === 'chat' || (e.target as HTMLElement).closest('[data-model-tabs]')) return
    const typing = e.target instanceof HTMLInputElement
    if (['ArrowDown', 'ArrowUp'].includes(e.key) || !typing && ['Home', 'End'].includes(e.key)) {
      e.preventDefault(); focusItem(e.currentTarget, e.key)
    }
    if (typing && e.key === 'Enter') { e.preventDefault(); if (matches[0]) onSelect(matches[0], states) }
  }}>
    <div data-model-tabs role="group" aria-label={t('model')}>
      {tabs.map(kind => {
        const Icon = kindIcon[kind]
        return <button type="button" key={kind} aria-pressed={tab === kind} title={kind === 'chat' && onChat ? t('exit') : t(kind)}
          onClick={() => {
            if (kind === 'chat' && onChat) { onChat(); return }
            setSearch(''); setTab(kind)
          }}><Icon aria-hidden/>{t(kind === 'image' ? 'imageTab' : kind === 'video' ? 'videoTab' : kind === 'audio' ? 'audioTab' : 'chat')}</button>
      })}
    </div>
    {tab !== 'chat' && <>
      <div className="us-model-filter"><Search aria-hidden/>
        <input type="search" aria-label={t('search')} placeholder={t('search')} value={search} onChange={e => setSearch(e.target.value)}/>
        {search && <button type="button" aria-label={t('clearSearch')} onClick={() => setSearch('')}><X aria-hidden/></button>}
      </div>
      {error && <p className="us-menu-alert" role="alert">{error}</p>}
      {loading ? <div role="status"><LoaderCircle className="us-spin"/>{t('loading')}</div> : !models.length ?
        <div role="status">{t('noMediaModels')}{onRetry && <button type="button" aria-label={t('refresh')} onClick={onRetry}><RefreshCw/></button>}</div>
        : <div className="us-model-list" role="listbox" aria-label={t(tab)} key={tab}>
          {matches.map(group => {
            const chosen = group.models.some(m => m.key === selected?.key)
            return <button type="button" role="option" key={group.key} data-model-group={group.key} className="us-model-item"
              aria-selected={chosen} onClick={() => onSelect(group, states)}>
              <span className="us-model-name">{group.name}</span>{chosen && <Check aria-hidden/>}
            </button>
          })}
          {!matches.length && <div role="status">{t('empty')}</div>}
        </div>}
    </>}
  </div>
}

function ChatMenu({ ctx, menu, onSelect }: { ctx: Context; menu: HTMLElement; onSelect: SelectGroup }) {
  const [states, setStates] = useState<ProviderState[]>([]), [loading, setLoading] = useState(true)
  const [revision, retry] = useState(0), [incompatible, setIncompatible] = useState(false)
  const t = translator(useLanguage())
  useEffect(() => {
    const abort = new AbortController()
    const connection = ctx.get('connection') as ConnectionHandle
    setLoading(true)
    void connection.rpc.call('/api', 'uro/studio/catalog', { refresh: revision > 0 }, abort.signal)
      .then(result => { if (result.ok && !abort.signal.aborted) setStates((result.value as { providers: ProviderState[] }).providers) })
      .catch(() => { /* The empty state offers a new catalog request. */ })
      .finally(() => { if (!abort.signal.aborted) setLoading(false) })
    return () => abort.abort()
  }, [ctx, revision])
  return <ModelMenu states={states} loading={loading} initial={menu.querySelector('[role="menu"]:not([hidden])') ? 'chat' : 'image'}
    onRetry={() => retry(v => v + 1)} error={incompatible ? t('incompatibleDraft') : ''}
    onSelect={(group, providers) => {
      const accepted = onSelect(group, providers)
      setIncompatible(!accepted)
      return accepted
    }}/>
}

// The chat model slot has a single owner. Extend its open, ARIA-linked menu
// from the adjacent toolbar slot so chat models and reasoning stay native.
export function ChatModelMenu({ ctx, onSelect }: { ctx: Context; onSelect: SelectGroup }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const card = anchor.current?.closest('[data-composer-card]')
    if (!card) return
    const sync = () => {
      const id = card.querySelector('[data-slot="conversation.input.model"] [aria-expanded="true"]')?.getAttribute('aria-controls')
      setMenu(id ? document.getElementById(id) : null)
    }
    const observer = new MutationObserver(sync)
    observer.observe(card, { subtree: true, attributes: true, attributeFilter: ['aria-controls', 'aria-expanded'] })
    sync()
    return () => observer.disconnect()
  }, [])
  return <><span hidden ref={anchor}/>{menu && createPortal(<ChatMenu menu={menu} ctx={ctx} onSelect={onSelect}/>, menu)}</>
}

export function GenerationModelButton(props: Omit<MenuProps, 'initial'> & { kind: MediaKind; disabled: boolean }) {
  const t = translator(useLanguage()), id = useId()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null)
  const { selected, disabled, loading, kind } = props
  const label = selected ? modelGroupName(selected) : loading ? t('loading') : t('model')
  const Icon = kindIcon[kind]
  useLayoutEffect(() => {
    const element = popup.current, button = trigger.current
    if (!open || !element || !button) return
    const place = () => {
      const box = button.getBoundingClientRect()
      const above = box.top > innerHeight - box.bottom
      element.style.maxHeight = Math.min(380, (above ? box.top : innerHeight - box.bottom) - 16) + 'px'
      element.style.left = Math.max(8, Math.min(box.right - element.offsetWidth, innerWidth - element.offsetWidth - 8)) + 'px'
      element.style.bottom = above ? innerHeight - box.top + 6 + 'px' : 'auto'
      element.style.top = above ? 'auto' : box.bottom + 6 + 'px'
    }
    const outside = (e: Event) => {
      if (!button.contains(e.target as Node) && !element.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); setOpen(false); button.focus() }
    }
    place()
    element.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])
  return <>
    <button ref={trigger} type="button" className="us-picker" aria-label={t('model') + ': ' + label} aria-expanded={open}
      aria-haspopup="dialog" aria-controls={open ? id : undefined} title={label} disabled={disabled} onClick={() => setOpen(!open)}>
      {loading ? <LoaderCircle className="us-spin"/> : <Icon aria-hidden/>}<span>{label}</span><ChevronDown className="us-picker-chevron" aria-hidden/>
    </button>
    {open && createPortal(<div id={id} ref={popup} className="us-model-popup" role="dialog" aria-label={t('model')}>
      <ModelMenu {...props} initial={kind} onSelect={(group, states) => {
        const accepted = props.onSelect(group, states)
        if (accepted) setOpen(false)
        return accepted
      }}/>
    </div>, document.body)}
  </>
}
