import type { Context } from '@deepseek-ai/cordis'

type SessionId = Parameters<Context['sessions']['scope']>[0]
type SessionListSnapshot = {
  byId: Record<string, { id: string; retainedBy: Record<string, number | undefined> }>
}

/** Resolve the selected UI session; DSH 0.2 moved selection out of sessions.list. */
export function activeSessionId(ctx: Context): SessionId | undefined {
  const snapshot = ctx.sessions.list.getSnapshot() as SessionListSnapshot
  const uiSession = ctx.get('uiSession') as { adapter?: { current?: { getSnapshot(): { key?: string } } } } | undefined
  const selected = uiSession?.adapter?.current?.getSnapshot().key
  if (selected && snapshot.byId[selected]) return selected as SessionId
  const retained = Object.values(snapshot.byId).filter(row => Object.values(row.retainedBy || {}).some(count => (count || 0) > 0))
  return retained.length === 1 ? retained[0].id as SessionId : undefined
}
