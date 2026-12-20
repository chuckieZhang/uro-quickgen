import { useEffect, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { ChevronRight, Clapperboard, History, RefreshCw, X } from 'lucide-react'
import type { Job } from '../shared/catalog.js'
import { creationRpc } from './creation.js'
import { IconButton } from './composer.js'
import { language, translator, useLanguage } from './i18n.js'
import { activeSessionId } from './session.js'

type SessionId = NonNullable<ReturnType<typeof activeSessionId>>
type Summary = { sessionId: SessionId; latest: Job; count: number }

async function summary(ctx: Context, sessionId: SessionId, signal: AbortSignal): Promise<Summary | undefined> {
  const { jobs } = await creationRpc<{ jobs: Job[] }>(ctx, 'studio/jobs', { sessionId }, signal)
  const scoped = jobs.filter(job => job.sessionId === sessionId)
  if (scoped.length) return { sessionId, latest: scoped[0], count: scoped.length }
}

// A generation alone doesn't turn a native blank conversation into a chat turn.
export function RestoreQuickHistory({ ctx, sessionId, restore }: {
  ctx: Context; sessionId?: SessionId; restore: (id: SessionId) => void
}) {
  useEffect(() => {
    if (!sessionId || !ctx.sessions.list.getSnapshot().byId[sessionId]?.blank) return
    const controller = new AbortController()
    void summary(ctx, sessionId, controller.signal).then(row => {
      if (row && !controller.signal.aborted && activeSessionId(ctx) === sessionId &&
          ctx.sessions.list.getSnapshot().byId[sessionId]?.blank) restore(sessionId)
    }).catch(() => { /* Leave chat available; the history panel offers an explicit retry. */ })
    return () => controller.abort()
  }, [ctx, sessionId, restore])
  return null
}

function HistoryPanel({ ctx, select }: { ctx: Context; select: (id: SessionId) => void }) {
  const lang = useLanguage(), t = translator(lang)
  const [rows, setRows] = useState<Summary[]>([])
  const [error, setError] = useState(false), [loading, setLoading] = useState(true), [revision, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController(), { signal } = controller
    const ids = [...ctx.sessions.list.getSnapshot().ids]
    setLoading(true); setError(false)
    async function readNext() {
      while (!signal.aborted && ids.length) {
        const id = ids.shift()!
        try {
          const row = await summary(ctx, id, signal)
          if (row && !signal.aborted) setRows(previous => [...previous, row].sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt)))
        } catch { if (!signal.aborted) setError(true) }
      }
    }
    setRows([])
    void Promise.all([readNext(), readNext()]).then(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [ctx, revision])
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' })
  return <section className="us-quick-history" aria-label={t('generationHistory')}>
    <header><h2>{t('generationHistory')}</h2>
      <IconButton title={t('retryPreview')} disabled={loading} onClick={() => retry(v => v + 1)}><RefreshCw/></IconButton>
      <IconButton title={t('close')} onClick={() => ctx.layout.selectPanel(null)}><X/></IconButton>
    </header>
    {error && <p role="alert">{t('historyFailed')}</p>}
    {rows.map(({ sessionId, latest, count }) => <button type="button" className="us-history-row" key={sessionId}
      onClick={() => { try { select(sessionId) } catch { setError(true) } }}>
      <Clapperboard aria-hidden/>
      <strong>{latest.prompt.trim() || latest.model}</strong>
      <small><time dateTime={latest.createdAt}>{dates.format(new Date(latest.createdAt))}</time> · {count}{count === 50 ? '+' : ''} {t('historyCount')} · {latest.model}</small>
      <ChevronRight aria-hidden/>
    </button>)}
    {loading ? <p role="status">{t('loading')}</p> : !error && !rows.length && <p role="status">{t('noJobs')}</p>}
  </section>
}

export function registerQuickHistory(ctx: Context, open: () => void) {
  function select(id: SessionId) {
    if (!ctx.sessions.list.getSnapshot().byId[id]) throw new Error('studio/session-mismatch')
    const workspace = ctx.get('uiWorkspace') as { openSession(id: SessionId): void }
    workspace.openSession(id)
    open()
  }
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'uro-quick-history' },
    () => <HistoryPanel ctx={ctx} select={select}/>))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: 'uro-quick-history', order: 10, label: () => translator(language())('generationHistory'),
  }, ({ size }) => <History size={size} strokeWidth={1.7} aria-hidden/>))
}
