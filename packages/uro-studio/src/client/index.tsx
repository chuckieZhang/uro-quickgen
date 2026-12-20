import type { Context } from '@deepseek-ai/cordis'
import { useSyncExternalStore } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { QuickGenerateButton, selectDraftModel, StudioComposer } from './composer.js'
import { ChatModelMenu } from './model-menu.js'
import { translator, useLanguage } from './i18n.js'
import { css } from './style.js'
import { quickCss } from './quick-style.js'
import { registerQuickHistory, RestoreQuickHistory } from './quick-history.js'
import { createModeStore } from './mode.js'
import { AgentWorkbench } from './workbench.js'
import { workbenchCss } from './workbench-style.js'
import { threadCss } from './thread-style.js'
import { CreationSettingsButton, creationRpc, registerCreations } from './creation.js'
import { createCreationDefaultsStore } from './creation-defaults.js'
import { creationCss } from './creation-style.js'
import { modelFailureCss, registerModelFailures } from './model-failure.js'
import { registerActivity } from './activity.js'
import { activeSessionId } from './session.js'
import { CanvasPanel, ConversationCanvas } from './canvas.js'
import { canvasCss } from './canvas-style.js'

declare const __URO_FLOW_CSS__: string
declare const __URO_STUDIO_QUICK__: boolean

export const name = 'uro-studio-client'
export const inject = ['slots', 'connection', 'sessions', 'conversation', 'uiConversation', 'layout']
export function apply(ctx: Context) {
  ctx.effect(() => {
    const style = document.createElement('style'); style.dataset.uro = 'studio'; style.textContent = css + workbenchCss + threadCss + creationCss + modelFailureCss + __URO_FLOW_CSS__ + canvasCss + (__URO_STUDIO_QUICK__ ? quickCss : '')
    document.head.append(style)
    return () => style.remove()
  })
  registerCreations(ctx)
  registerModelFailures(ctx)
  registerActivity(ctx)
  ctx.provide('uroCanvasView', { render: (sessionId: string, onExit: () => void) => <ConversationCanvas ctx={ctx} sessionId={sessionId} onExit={onExit}/> })
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'uro-canvas' }, () => <CanvasPanel ctx={ctx}/>))
  const creationDefaults = createCreationDefaultsStore((endpoint, payload, signal) => creationRpc(ctx, endpoint, payload, signal))
  ctx.effect(() => creationDefaults.connect())
  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({ name: 'conversation.input.right', id: 'uro-creation-defaults', order: -45 }, () => <CreationSettingsButton ctx={ctx} store={creationDefaults}/>))
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({ name: 'conversation.session.header.utilities', id: 'uro-creation-defaults-header', order: -45 }, () => <CreationSettingsButton ctx={ctx} store={creationDefaults} header/>))
  let removeComposer: (() => void) | undefined
  const modeStore = createModeStore(), listeners = new Set<() => void>()
  // The standalone quick profile starts on the native chat, without the studio panes.
  let enabled = !__URO_STUDIO_QUICK__, composerKind = ''
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
  const notify = () => { for (const listener of listeners) listener() }
  let install: (() => void) | undefined
  let chatSession: ReturnType<typeof activeSessionId>
  const disable = () => { chatSession = activeSessionId(ctx); enabled = false; removeComposer?.(); removeComposer = undefined; composerKind = ''; notify() }
  const open = (mode: 'direct' | 'agent' = 'agent') => { chatSession = undefined; modeStore.set(mode); install?.() }
  const restore = (id: string) => { if (!enabled && chatSession !== id) open('direct') }
  if (__URO_STUDIO_QUICK__) registerQuickHistory(ctx, () => open('direct'))
  ctx.provide('uroStudioView', { close: disable, open })
  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({ name: 'conversation.input.right', id: 'uro-quick-generate', order: -46 },
    props => <>
      <QuickGenerateButton onClick={() => open('direct')}/>
      {__URO_STUDIO_QUICK__ && !enabled && chatSession !== props.sessionId &&
        <RestoreQuickHistory ctx={ctx} sessionId={props.sessionId} restore={restore}/>}
      {__URO_STUDIO_QUICK__ && <ChatModelMenu key={props.sessionId} ctx={ctx} onSelect={(group, states) => {
        if (!selectDraftModel(props.sessionId, group, states)) return false
        open('direct')
        return true
      }}/>}
    </>))
  ctx.slots.inject('conversation.composer.bar', () => {
    const reconcile = () => {
      const kind = !enabled ? '' : modeStore.getSnapshot() === 'direct' ? 'direct' : activeSessionId(ctx) ? '' : 'no-session'
      if (kind === composerKind) return
      removeComposer?.(); removeComposer = undefined; composerKind = kind
      if (kind === 'direct') {
        const removeBar = ctx.slots.register({ name: 'conversation.composer.bar', priority: -30 }, props => {
          const active = props.useSession(session => session && !session.blank)
          return active ? null : <StudioComposer quick={__URO_STUDIO_QUICK__} key={props.sessionId || 'no-session'} {...props} ctx={ctx} onExit={disable} modeStore={modeStore}/>
        })
        // A settled Agent can replace the bar. Route Direct mode through the public chain,
        // while pending approvals keep their native composer and decision controls.
        const removeActive = ctx.slots.register({ name: 'conversation.composer', priority: -30,
          select: owner => owner.sessionId && owner.session && !owner.session.blank && !owner.pendingInteraction ? true : null,
        }, props => <StudioComposer quick={__URO_STUDIO_QUICK__} key={props.sessionId} {...props} variant="composer" ctx={ctx} onExit={disable} modeStore={modeStore}/>)
        removeComposer = () => { removeBar(); removeActive() }
      }
      if (kind === 'no-session') removeComposer = ctx.slots.register({ name: 'conversation.composer.bar', priority: -30 }, props => {
        const t = translator(useLanguage())
        return <section className="us-composer"><button type="button" className="us-command" onClick={props.onRequestWorkspace}>{t('selectWorkspace')}</button></section>
      })
    }
    install = () => { enabled = true; reconcile(); notify() }
    const removeMode = modeStore.subscribe(reconcile), removeSession = ctx.sessions.list.subscribe(reconcile)
    reconcile()
    return () => { removeMode(); removeSession(); removeComposer?.(); removeComposer = undefined; composerKind = ''; install = undefined }
  })
  ctx.slots.inject('shell.overlay', function* () {
    yield ctx.slots.register({ name: 'shell.overlay', id: 'uro-studio-workbench', order: 10, children: { 'uro.studio.workbench': { kind: 'single', scope: 'session' } } }, props => {
      const active = useSyncExternalStore(subscribe, () => enabled), mode = useSyncExternalStore(modeStore.subscribe, modeStore.getSnapshot)
      const panel = props.usePanelInfo(info => info.activePanelId), current = activeSessionId(ctx)
      return active && mode === 'agent' && !panel && current ? props.renderSlot('uro.studio.workbench', {}) : null
    })
    yield ctx.slots.register({ name: 'uro.studio.workbench' }, props => <AgentWorkbench key={props.sessionId} {...props} ctx={ctx} modeStore={modeStore} onExit={disable}/>)
  })
}
