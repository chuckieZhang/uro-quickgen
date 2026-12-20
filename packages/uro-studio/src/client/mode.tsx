import { useSyncExternalStore } from 'react'
import { Bot, SlidersHorizontal } from 'lucide-react'
import { translator, useLanguage } from './i18n.js'

export type StudioMode = 'direct' | 'agent'
export function createModeStore() {
  let mode: StudioMode = 'agent'
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => mode,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    set(next: StudioMode) {
      if (mode === next) return
      mode = next
      for (const listener of listeners) listener()
    },
  }
}
export type ModeStore = ReturnType<typeof createModeStore>
export function ModeSwitch({ store, disabled = false }: { store: ModeStore; disabled?: boolean }) {
  const mode = useSyncExternalStore(store.subscribe, store.getSnapshot), t = translator(useLanguage())
  return <div className="us-mode-switch" data-mode={mode} role="group" aria-label={t('studioMode')}>
    {([['direct', SlidersHorizontal, 'directMode'], ['agent', Bot, 'agentMode']] as const).map(([value, Icon, label]) =>
      <button type="button" key={value} disabled={disabled} aria-pressed={mode === value} onClick={() => store.set(value)}><Icon aria-hidden/><span>{t(label)}</span></button>)}
  </div>
}
