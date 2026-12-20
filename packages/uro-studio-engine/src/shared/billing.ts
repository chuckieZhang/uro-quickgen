import type { Job, ProviderId, Reference, StudioModel, Value } from './catalog.js'
import { defaults } from './catalog.js'
import { modelGroupKey } from './model-groups.js'

export const priceFields = ['mode', 'n', 'aspect_ratio', 'resolution', 'quality', 'size', 'duration', 'generate_audio'] as const
export type PriceSpec = Partial<Record<typeof priceFields[number], Value>>
export interface PriceRule {
  id: string; modelGroup: string; modelName: string; spec: PriceSpec; credits: number; enabled: boolean
}
export interface CostRate {
  id: string; provider: 'dishui'; model: string; modelName: string; resolution: string; referenceVideo: boolean
  unit: 'million_video_tokens'; yuan: number; sourceUrl: string; observedAt: string; effectiveFrom: string
}
export interface CostPricing { mode: 'cost'; currency: 'CNY'; creditsPerYuan: number; rates: CostRate[] }
export interface CostQuote {
  currency: 'CNY'; creditsPerYuan: number; source: 'published' | 'unavailable'; referenceVideo: boolean
  unit?: 'million_video_tokens'; unitPriceYuan?: number; rateId?: string; observedAt?: string
}
export interface PriceRevision { revision: number; updatedAt: string; rules: PriceRule[]; costPricing?: CostPricing }
export interface PriceBook extends PriceRevision { history: PriceRevision[] }
export interface PriceSnapshot {
  credits: number | null; revision: number; ruleId?: string; modelGroup: string; spec: PriceSpec; quotedAt: string; cost?: CostQuote
}
export interface CostObservation {
  amount: number | null; status: 'pending' | 'verified' | 'unavailable'; source?: string; checkedAt: string
  estimate?: number; balanceBefore?: number; balanceAfter?: number
  usage?: Record<string, number>
}
export interface ProviderCost extends CostObservation { history: CostObservation[]; error?: string }
export interface LedgerRow {
  id: string; provider: ProviderId; remoteId?: string; model: string; sessionId: string; createdAt: string
  status: string; params?: Job['params']; userPrice?: PriceSnapshot; providerCost: ProviderCost
}
export interface Ledger {
  rows: LedgerRow[]; total: number; page: number; pageSize: number
  totals: { provider: ProviderId; tasks: number; verified: number; actual: number; pending: number; quoted: number }[]
}
export function priceSpec(model: StudioModel, params: Record<string, Value>): PriceSpec {
  const values = defaults(model, params)
  if (values.video_length !== undefined) { values.duration = values.video_length; delete values.video_length }
  return Object.fromEntries(priceFields.flatMap(field => {
    const value = field === 'mode' ? model.mode : values[field]
    return value === undefined ? [] : [[field, typeof value === 'string' ? value.toLowerCase() : value]]
  }))
}
export function resolvePrice(book: PriceRevision, model: StudioModel, params: Record<string, Value>, references: Pick<Reference, 'type'>[] = []): PriceSnapshot {
  const spec = priceSpec(model, params), modelGroup = modelGroupKey(model)
  if (book.costPricing) {
    const { creditsPerYuan, currency, rates } = book.costPricing
    const referenceVideo = references.some(reference => reference.type === 'video')
    const rate = rates.find(rate => rate.provider === model.provider && rate.model === model.id &&
      rate.resolution === spec.resolution && rate.referenceVideo === referenceVideo)
    // A published unit tariff is not a fixed task total or a confirmed debit.
    const cost: CostQuote = { currency, creditsPerYuan, referenceVideo, source: rate ? 'published' : 'unavailable',
      ...(rate ? { unit: rate.unit, unitPriceYuan: rate.yuan, rateId: rate.id, observedAt: rate.observedAt } : {}) }
    return { modelGroup, spec, credits: null, revision: book.revision, quotedAt: new Date().toISOString(), cost }
  }
  const matches = book.rules.filter(rule => rule.enabled && rule.modelGroup === modelGroup &&
    Object.entries(rule.spec).every(([key, value]) => spec[key as keyof PriceSpec] === value))
    .sort((a, b) => Object.keys(b.spec).length - Object.keys(a.spec).length)
  if (matches.length > 1 && Object.keys(matches[0].spec).length === Object.keys(matches[1].spec).length) throw new Error('studio/price-ambiguous')
  const rule = matches[0]
  return { modelGroup, spec, credits: rule?.credits ?? null, ruleId: rule?.id, revision: book.revision, quotedAt: new Date().toISOString() }
}

export function costText(cost: CostQuote, short = false): string {
  if (cost.source === 'unavailable' || cost.unitPriceYuan === undefined) return '成本待核实'
  if (short) return '按成本计价'
  const number = (value: number) => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 }).format(value)
  return `${number(cost.unitPriceYuan)} 元 / 百万视频 Token（${number(cost.unitPriceYuan * cost.creditsPerYuan)} 积分），任务总额待核实`
}
