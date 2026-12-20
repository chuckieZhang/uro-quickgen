export interface ModelFailure { code?: string; message: string; status?: number }

export function modelFailureText(failure: ModelFailure, en = false): string {
  if (failure.code === 'AUTH') return en ? 'Model authentication failed. Check the API key in model settings.' : '对话模型认证失败，请检查模型设置中的 API 密钥。'
  if (failure.code === 'SERVER' || failure.status === 503) return en ? 'The conversation model is temporarily unavailable. Your conversation is saved; try again shortly.' : '对话模型暂时不可用，对话已保留，请稍后重试。'
  if (failure.code === 'RATE_LIMIT') return en ? 'The conversation model is busy. Try again shortly.' : '对话模型请求受限，请稍后重试。'
  if (failure.code === 'TIMEOUT' || failure.code === 'TRANSPORT' || failure.code === 'STREAM_CLOSED') return en ? 'The model connection was interrupted. Your conversation is saved; try again shortly.' : '对话模型连接中断，对话已保留，请稍后重试。'
  return failure.message || (en ? 'The request failed.' : '请求失败。')
}
