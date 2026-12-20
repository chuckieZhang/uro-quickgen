import type { Job } from './catalog.js'

type DisplayJob = Pick<Job, 'status' | 'remoteId' | 'kind' | 'results'>
export function creationPhase(job: DisplayJob) {
  if (job.status === 'failed' || job.status === 'unknown') return job.status
  if (job.status === 'cancelled' || job.status === 'canceled') return 'cancelled'
  if (job.status === 'completed' || job.status === 'succeeded') return job.results.length ? 'completed' : 'finishing'
  if (!job.remoteId) return 'preparing'
  return job.status === 'queued' ? 'queued' : 'generating'
}

export function creationStatusText(job: DisplayJob, en = false): string {
  switch (creationPhase(job)) {
    case 'preparing': return en ? 'Task created, preparing your request' : '已创建任务，当前请求正在准备中'
    case 'queued': return en ? 'Submitted, waiting to generate' : '已提交，等待生成'
    case 'generating': return job.kind === 'video' ? en ? 'Generating video' : '正在生成视频' : en ? 'Generating image' : '正在生成图片'
    case 'finishing': return en ? 'Retrieving results' : '正在获取生成结果'
    case 'completed': {
      const count = job.results.length
      return en ? `Completed · ${count} ${job.kind}${count === 1 ? '' : 's'}` : `已完成 · ${count} ${job.kind === 'video' ? '段视频' : '张图片'}`
    }
    case 'failed': return en ? 'Generation failed' : '生成失败'
    case 'cancelled': return en ? 'Cancelled' : '已取消'
    case 'unknown': return en ? 'Awaiting status confirmation' : '生成状态待确认'
  }
}

export function creationAnchor(startSeq: number, replySeq?: number) {
  // Insert results immediately after the reply, retaining submission order within this gap.
  return replySeq && replySeq > startSeq ? replySeq + startSeq / (replySeq * 100) : startSeq
}

interface ReceiptTask { kind: string; turn?: number; startSeq: number; settled: boolean; failed: boolean }
interface ReceiptReply { turn: number; status: string; anchorSeq: number; blocks: readonly { kind: string; text?: string }[] }
export function isCreationReceipt(reply: ReceiptReply, tasks: readonly ReceiptTask[]) {
  if (reply.status !== 'settled' || reply.blocks.some(block => !['text', 'reasoning'].includes(block.kind))) return false
  const related = tasks.filter(task => task.kind === 'studio' && task.turn === reply.turn && task.startSeq < reply.anchorSeq)
  if (!related.length || related.some(task => !task.settled || task.failed)) return false
  // Recognize the old admission-only wording, retaining the entire original reply for inspection.
  return reply.blocks.some(block => block.kind === 'text' && /当前请求正在准备中|尚未确认开始生成|(?:request is being prepared|generation has not been confirmed)/i.test(block.text || ''))
}
