import { useEffect, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import { modelFailureText } from '../shared/model-failure.js'
import { useLanguage } from './i18n.js'

function RetryNotice({ node }: Pick<ChatNodeViewProps<'model-retry'>, 'node'>) {
  const en = useLanguage() === 'en', current = node.data.current
  const location = node.location
  const open = (location.kind === 'step' || location.kind === 'turn') && location.turn.status !== 'closed'
  const active = open && current.retryState === 'scheduled'
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [active, current.seq])
  const seconds = Math.max(0, Math.ceil((current.time + current.delayMs - now) / 1000))
  const label = active ? en ? 'Waiting for the model to recover' : '正在等待对话模型恢复'
    : open ? en ? 'Reconnecting to the model' : '正在重新连接对话模型'
      : current.retryState === 'cancelled' ? en ? 'Retry cancelled' : '已取消重试' : en ? 'Model retry record' : '模型重试记录'
  return <details className="us-model-retry" data-active={active || undefined}>
    <summary><span role="status">{active && <LoaderCircle className="us-model-spin" aria-hidden/>}{label}</span>
      <span className="us-model-retry-count">{current.retry}{current.mode === 'normal' ? `/${current.maxRetries}` : ''}{active ? ` · ${seconds}s` : ''}</span>
    </summary>
    <div className="us-model-retry-details">
      <p>{open ? en ? 'Retrying automatically. Your conversation is saved.' : '正在自动重试，对话已保留。' : modelFailureText(current.failure, en)}</p>
      <code>{[current.failure.code, current.failure.status].filter(value => value !== undefined).join(' · ')}</code>
      {current.failure.requestId && <code>{en ? 'Request ID' : '请求编号'}: {current.failure.requestId}</code>}
    </div>
  </details>
}

function FailureNotice({ node }: Pick<ChatNodeViewProps<'turn-error'>, 'node'>) {
  const en = useLanguage() === 'en'
  return <div className="us-model-failure" role="status">
    <CircleAlert aria-hidden/>
    <div><strong>{en ? 'Conversation interrupted' : '本次对话中断'}</strong><p>{modelFailureText(node.data, en)}</p></div>
    {node.data.code && <code>{node.data.code}</code>}
  </div>
}

export function registerModelFailures(ctx: Context) {
  ctx.slots.inject('conversation.chat.node', function* () {
    yield ctx.slots.register({ name: 'conversation.chat.node', key: 'model-retry', priority: -10 }, RetryNotice)
    yield ctx.slots.register({ name: 'conversation.chat.node', key: 'turn-error', priority: -10 }, FailureNotice)
  })
}

export const modelFailureCss = `
.us-model-retry,.us-model-failure{font-size:12px;line-height:1.65;letter-spacing:0;max-width:100%;min-width:0;overflow-wrap:anywhere;color:var(--us-text)}
.us-model-retry{margin:8px 0;color:var(--us-muted)}
.us-model-retry summary{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;cursor:pointer;min-height:32px;list-style:revert}
.us-model-retry summary>span:first-child{display:flex;align-items:center;gap:8px}
.us-model-retry summary:focus-visible{outline:2px solid var(--us-accent);outline-offset:3px;border-radius:4px}
.us-model-retry svg,.us-model-failure>svg{width:16px;height:16px;flex:none}
.us-model-retry-count{font-variant-numeric:tabular-nums;white-space:nowrap}
.us-model-retry-details{padding:8px 0 8px 24px}
.us-model-retry-details p,.us-model-failure p{margin:2px 0 0}
.us-model-retry-details code{display:block;margin-top:6px;font-size:10px;overflow-wrap:anywhere}
.us-model-failure{display:flex;align-items:flex-start;gap:10px;padding:12px 0;margin:4px 0}
.us-model-failure>svg{margin-top:3px;color:var(--us-danger)}
.us-model-failure>div{min-width:0;flex:1}
.us-model-failure strong{font-weight:550}
.us-model-failure p,.us-model-failure>code{color:var(--us-muted)}
.us-model-failure>code{font-size:10px;flex:none;margin-top:3px}
.us-model-spin{animation:us-model-spin 1.2s linear infinite}
@keyframes us-model-spin{to{transform:rotate(360deg)}}
@media(max-width:480px){.us-model-failure{flex-wrap:wrap}.us-model-failure>code{flex-basis:100%;padding-left:26px;margin-top:0}}
@media(prefers-reduced-motion:reduce){.us-model-spin{animation:none}}
`
