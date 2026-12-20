import { modelFailureText, type ModelFailure } from './model-failure.js'

export interface ActivityState {
  turn: number
  startedAt: number
  lastActivityAt: number
  pending: Readonly<Record<string, string>>
  studio: boolean
  admitted: boolean
  retry?: { number: number; max?: number; at: number; started: boolean }
  end?: { at: number; reason: string; failure?: ModelFailure }
}
export type ActivitySignal = { at: number } & (
  | { kind: 'activity' | 'step' | 'retry-started' }
  | { kind: 'tool-start'; id: string; name: string }
  | { kind: 'tool-end'; id: string; failed: boolean }
  | { kind: 'retry'; retry: number; maxRetries?: number; delayMs: number }
  | { kind: 'end'; reason: string; failure?: ModelFailure }
)
const creationTools = new Set(['uro_studio_create', 'uro_previs_create'])
const sourceTools = new Set(['uro_studio_status', 'uro_previs_status', 'read_image'])

export function startActivity(turn: number, at: number): ActivityState {
  return { turn, startedAt: at, lastActivityAt: at, pending: {}, studio: false, admitted: false }
}

export function updateActivity(state: ActivityState, signal: ActivitySignal): ActivityState {
  if (state.end) return state
  const next = { ...state, lastActivityAt: Math.max(state.lastActivityAt, signal.at) }
  switch (signal.kind) {
    case 'tool-start':
      return { ...next, retry: undefined, studio: state.studio || signal.name.startsWith('uro_studio_') || signal.name.startsWith('uro_previs_'), pending: { ...state.pending, [signal.id]: signal.name } }
    case 'tool-end': {
      const pending = { ...state.pending }, name = pending[signal.id]
      delete pending[signal.id]
      return { ...next, pending, admitted: state.admitted || (creationTools.has(name) && !signal.failed) }
    }
    case 'retry': return { ...next, retry: { number: signal.retry, max: signal.maxRetries, at: signal.at + signal.delayMs, started: false } }
    case 'retry-started': return { ...next, retry: state.retry && { ...state.retry, started: true } }
    case 'end': return { ...next, retry: undefined, pending: {}, end: { at: signal.at, reason: signal.reason, failure: signal.failure } }
    default: return { ...next, retry: undefined }
  }
}

export interface ActivityPresentation {
  phase: string
  label: string
  detail?: string
  tone: 'normal' | 'warning' | 'error'
  spinning: boolean
  elapsedMs?: number
  idleMs?: number
}
export function activityDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

export function activityPresentation({ state, now, running, connected, pendingAt, awaitingFirstTurn, waitingForUser, en = false }: {
  state?: ActivityState; now: number; running: boolean; connected: boolean; pendingAt?: number
  awaitingFirstTurn?: boolean; waitingForUser?: boolean; en?: boolean
}): ActivityPresentation | null {
  const pending = pendingAt !== undefined || awaitingFirstTurn
  const current = pending && !running ? undefined : state
  const elapsedMs = current ? Math.max(0, (current.end?.at ?? now) - current.startedAt) : pendingAt !== undefined ? Math.max(0, now - pendingAt) : undefined
  const idleMs = current ? Math.max(0, now - current.lastActivityAt) : elapsedMs
  const result = (phase: string, label: string, tone: ActivityPresentation['tone'] = 'normal', spinning = false, detail?: string): ActivityPresentation => ({ phase, label, tone, spinning, detail, elapsedMs, idleMs })
  if (current?.end && !pending) {
    if (current.end.reason === 'error' || current.end.reason === 'interrupted') return result('error', en ? 'Conversation interrupted' : '本次对话已中断', 'error', false,
      current.end.failure ? modelFailureText(current.end.failure, en) : en ? 'The conversation stopped unexpectedly. Check the task status before continuing.' : '对话意外停止，请确认已有任务状态后继续。')
    if (current.end.reason === 'aborted') return result('cancelled', en ? 'Conversation stopped' : '本次对话已停止')
    return null
  }
  if (!running && !pending) return null
  if (!connected) return result('disconnected', en ? 'Connection lost' : '连接已断开', 'warning', false,
    en ? 'Reconnecting. Current progress cannot be confirmed.' : '正在重新连接，暂时无法确认当前进度。')
  if (waitingForUser) return result('waiting', en ? 'Waiting for your response' : '等待你的确认')
  if (pending && !running) return result('sending', en ? 'Sending request' : '正在发送请求', 'normal', true)
  if (current?.retry) {
    const retry = current.retry, count = `${retry.number}${retry.max ? `/${retry.max}` : ''}`
    return result('retry', en ? 'Recovering model connection' : '正在恢复模型连接', 'warning', true,
      retry.started ? en ? `Retry ${count} in progress` : `正在进行第 ${count} 次重试` : en ? `Retry ${count} in ${Math.max(0, Math.ceil((retry.at - now) / 1000))}s` : `${Math.max(0, Math.ceil((retry.at - now) / 1000))}s 后重试 · ${count}`)
  }
  const tools = Object.values(current?.pending ?? {})
  if (tools.some(name => creationTools.has(name))) return result('submitting', en ? 'Submitting generation request' : '正在提交生成请求', 'normal', true)
  if (tools.some(name => sourceTools.has(name))) return result('source', en ? 'Checking tasks and source material' : '正在核对任务与素材', 'normal', true)
  if (tools.length) return result('tools', en ? 'Processing tools' : '正在执行工具', 'normal', true)
  if (current?.admitted) return result('responding', en ? 'Finishing response' : '正在整理回复', 'normal', true)
  if (current?.studio) return result('preparing', en ? 'Processing creation details' : '正在整理创作信息', 'normal', true)
  return result('processing', en ? 'Processing request' : '正在处理请求', 'normal', true)
}
