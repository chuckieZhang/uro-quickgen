import type { CreationDefaults } from '../shared/creation.js'

export type CreationCatalog = { defaults: CreationDefaults; models: { key: string; name: string; kind: string; textGeneration: boolean }[] }
type State = { catalog?: CreationCatalog; loading: boolean; saving: boolean; saved: boolean; error: string }
type Request = <T>(endpoint: string, payload?: unknown, signal?: AbortSignal) => Promise<T>

export function createCreationDefaultsStore(request: Request) {
  let state: State = { loading: false, saving: false, saved: false, error: '' }
  let pending: Promise<void> | undefined, version = 0, refreshAfterSave = false, disposed = false
  let channel: BroadcastChannel | undefined, controller: AbortController | undefined
  const listeners = new Set<() => void>()
  const update = (value: Partial<State>) => { state = { ...state, ...value }; for (const listener of listeners) listener() }
  const load = () => {
    if (disposed) return Promise.resolve()
    if (state.saving) { refreshAfterSave = true; return Promise.resolve() }
    if (pending) return pending
    const revision = version, abort = new AbortController(); controller = abort
    update({ loading: true })
    pending = request<CreationCatalog>('studio/creation-models', {}, abort.signal).then(catalog => {
      if (version === revision && !abort.signal.aborted) update({ catalog, error: '' })
    }).catch(error => {
      if (version === revision && !abort.signal.aborted) update({ error: error instanceof Error ? error.message : 'studio/unavailable' })
    }).finally(() => {
      pending = undefined
      if (!abort.signal.aborted) update({ loading: false })
    })
    return pending
  }
  const refresh = () => {
    version++
    if (state.saving) { refreshAfterSave = true; return }
    if (pending) void pending.then(() => load())
    else void load()
  }
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    load,
    async save(kind: keyof CreationDefaults, value: string) {
      if (!state.catalog || state.saving || state.catalog.defaults[kind] === value) return
      const previous = state.catalog.defaults
      version++
      update({ catalog: { ...state.catalog, defaults: { ...previous, [kind]: value } }, saving: true, saved: false, error: '' })
      try {
        // Save only the changed kind so another tab's image/video choice is preserved.
        const defaults = await request<CreationDefaults>('studio/creation-defaults', { action: 'save', defaults: { [kind]: value } })
        update({ catalog: { ...state.catalog!, defaults }, saved: true })
        channel?.postMessage('changed')
      } catch (error) {
        update({ catalog: { ...state.catalog!, defaults: previous }, error: error instanceof Error ? error.message : 'studio/unavailable' })
      } finally {
        update({ saving: false })
        if (refreshAfterSave) { refreshAfterSave = false; await pending; void load() }
      }
    },
    connect() {
      disposed = false
      const onFocus = () => { if (document.visibilityState === 'visible') refresh() }
      window.addEventListener('focus', onFocus)
      document.addEventListener('visibilitychange', onFocus)
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('uro.creation-defaults')
        channel.onmessage = refresh
      }
      return () => {
        disposed = true; version++; controller?.abort(); channel?.close(); channel = undefined
        window.removeEventListener('focus', onFocus)
        document.removeEventListener('visibilitychange', onFocus)
      }
    },
  }
}
export type CreationDefaultsStore = ReturnType<typeof createCreationDefaultsStore>
