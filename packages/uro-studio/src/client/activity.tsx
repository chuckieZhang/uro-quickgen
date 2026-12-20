import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { ConversationMatch, ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { CircleAlert, CirclePause, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react'
import { activityDuration, activityPresentation, startActivity, updateActivity, type ActivityState } from '../shared/activity.js'
import { useLanguage } from './i18n.js'

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationTurnDataMap { 'uro-activity': ActivityState }
}

const activityEvents = new Set(['turn/start', 'turn/end', 'step/start', 'assistant/live-chunk', 'assistant/message', 'assistant/attempt', 'tool/call', 'tool/result', 'llm/retry', 'llm/retry-started'])
function applyEvent(state: ActivityState, { event }: ConversationMatch): ActivityState {
  const at = event.time
  switch (event.type) {
    case 'tool/call': return updateActivity(state, { kind: 'tool-start', at, id: event.data.callId, name: event.data.name })
    case 'tool/result': return updateActivity(state, { kind: 'tool-end', at, id: event.data.message.source.callId, failed: event.data.message.content.some(block => 'isError' in block && block.isError === true) })
    case 'llm/retry': return updateActivity(state, { kind: 'retry', at, ...event.data, maxRetries: event.data.mode === 'normal' ? event.data.maxRetries : undefined })
    case 'llm/retry-started': return updateActivity(state, { kind: 'retry-started', at })
    case 'turn/end': return updateActivity(state, { kind: 'end', at, reason: event.data.reason.kind, failure: event.data.reason.kind === 'error' ? event.data.reason.error : undefined })
    case 'assistant/attempt': return { ...state, lastActivityAt: Math.max(state.lastActivityAt, at) }
    default: return updateActivity(state, { kind: 'activity', at })
  }
}
const activityDefinition: ConversationNodeDefinition<ActivityState> = {
  kind: 'uro-activity',
  match(event) {
    if (!activityEvents.has(event.type) || !('turn' in event.data)) return null
    return { id: String(event.data.turn), role: event.type === 'turn/start' ? 'start' : 'update' }
  },
  start(_context, match) { return startActivity(Number('turn' in match.event.data ? match.event.data.turn : 0), match.event.time) },
  update(context, match) { return applyEvent(context.state, match) },
  publication(match) { return match.event.type === 'assistant/live-chunk' ? 'animation-frame' : 'immediate' },
  buildLocationData(context, scope, previous) {
    if (scope !== 'turn' || !context.state) return null
    if (previous?.key === 'uro-activity' && previous.value === context.state) return previous
    return { kind: 'turn', turn: context.state.turn, key: 'uro-activity', value: context.state }
  },
}

function ActivityDock({ ctx, ...props }: PropsRuntime<'conversation.input.dock'> & { ctx: Context }) {
  const en = useLanguage() === 'en'
  const state = props.useChat(chat => chat.timeline.turns.get(chat.timeline.turnOrder.at(-1) ?? -1)?.data.get('uro-activity'))
  const running = props.useSession(session => session.running)
  const pendingAt = props.useSession(session => session.pendingSubmissions.find(item => item.placement === 'transcript')?.time)
  const awaitingFirstTurn = props.useSession(session => session.awaitingFirstTurn)
  const waitingForUser = props.useSessionStatus(items => Boolean(items.get(props.sessionId)?.pendingInteraction))
  const connection = ctx.get('connection') as ConnectionHandle
  const connectionState = useSyncExternalStore(connection.state.subscribe, connection.state.getSnapshot)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    setNow(Date.now())
    if (!running && pendingAt === undefined && !awaitingFirstTurn) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running, pendingAt, awaitingFirstTurn, state?.turn])
  const view = activityPresentation({ state, now, running, pendingAt, awaitingFirstTurn, waitingForUser, en, connected: connectionState === 'connected' })
  if (!view) return null
  const Icon = view.spinning ? LoaderCircle : view.phase === 'disconnected' ? WifiOff : view.tone !== 'normal' ? CircleAlert : CirclePause
  return <><style data-uro="activity">{activityCss}</style>
    <div className="us-activity" data-phase={view.phase} data-tone={view.tone} data-spinning={view.spinning}>
      <Icon className={view.spinning ? 'us-activity-spin' : undefined} aria-hidden/>
      <div className="us-activity-content">
        <div className="us-activity-title"><span role="status" aria-live="polite">{view.label}</span>
          {view.elapsedMs !== undefined && <span className="us-activity-time">{en ? 'Elapsed' : '已用'} {activityDuration(view.elapsedMs)}</span>}
          {view.spinning && view.phase !== 'retry' && view.idleMs !== undefined && <span className="us-activity-time">{view.idleMs < 3000 ? en ? 'Just updated' : '刚刚收到响应' : en ? `Last response ${activityDuration(view.idleMs)} ago` : `${activityDuration(view.idleMs)} 前收到响应`}</span>}
        </div>
        {view.detail && <p>{view.detail}</p>}
      </div>
      {view.phase === 'disconnected' && <button type="button" onClick={() => connection.reconnect()} aria-label={en ? 'Reconnect' : '重新连接'} title={en ? 'Reconnect' : '重新连接'}><RefreshCw aria-hidden/></button>}
    </div>
  </>
}

export function registerActivity(ctx: Context) {
  ctx.effect(() => ctx.uiConversation.events.register(activityDefinition))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({ name: 'conversation.input.dock', id: 'uro-activity', order: 30 }, props => <ActivityDock key={props.sessionId} {...props} ctx={ctx}/>))
}

const activityCss = `
.us-activity{box-sizing:border-box;display:flex;align-items:flex-start;gap:9px;width:calc(100% - var(--dsh-composer-side-clearance,16px) - var(--dsh-composer-side-clearance,16px));max-width:var(--dsh-composer-card-max-width,952px);margin:0 auto;padding:10px 4px;font-size:12px;line-height:1.65;letter-spacing:0;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#262626);animation:us-activity-enter .18s ease-out}
.us-activity>svg{width:15px;height:15px;flex:none;margin-top:3px;color:var(--dsw-alias-brand-primary,#4775df)}
.us-activity[data-tone=warning]>svg,.us-activity[data-tone=error]>svg{color:var(--dsw-alias-label-primary,#262626)}
.us-activity-content{flex:1;min-width:0;overflow-wrap:anywhere}.us-activity-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px}.us-activity-title>span:first-child{font-weight:500}
.us-activity-time,.us-activity p{color:var(--dsw-alias-label-secondary,#676767)}.us-activity-time{font-variant-numeric:tabular-nums;white-space:nowrap}.us-activity p{margin:3px 0 0}
.us-activity button{display:grid;place-items:center;width:32px;height:32px;flex:none;padding:0;background:transparent;border:0;border-radius:6px;color:inherit;cursor:pointer}.us-activity button:hover{background:var(--dsw-alias-bg-tertiary,#eee)}.us-activity button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4775df);outline-offset:2px}.us-activity button svg{width:16px;height:16px}
.us-activity-spin{animation:us-activity-spin 1.2s linear infinite}@keyframes us-activity-spin{to{transform:rotate(360deg)}}@keyframes us-activity-enter{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
@media(max-width:480px){.us-activity-title{column-gap:8px}.us-activity button{width:44px;height:44px}}
@media(prefers-reduced-motion:reduce){.us-activity,.us-activity-spin{animation:none}}
`
