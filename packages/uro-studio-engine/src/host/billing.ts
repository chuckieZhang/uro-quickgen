import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { z } from 'zod'
import type { ProviderId, Reference, StudioModel, Value } from '../shared/catalog.js'
import { priceFields, resolvePrice } from '../shared/billing.js'
import type { CostObservation, PriceBook, PriceSnapshot, ProviderCost } from '../shared/billing.js'
import { atomicJson } from './storage.js'

const amount = z.number().finite().min(0).max(1000000000).refine(value => Math.abs(value * 10000 - Math.round(value * 10000)) < 0.0001)
const specSchema = z.partialRecord(z.enum(priceFields), z.union([z.string().min(1).max(100), z.number().finite(), z.boolean()]))
const ruleSchema = z.object({ id: z.uuid(), modelGroup: z.string().min(1).max(300), modelName: z.string().min(1).max(300), spec: specSchema, credits: amount, enabled: z.boolean() })
const costRateSchema = z.object({
  id: z.string().min(1).max(100), provider: z.literal('dishui'), model: z.string().min(1).max(300), modelName: z.string().min(1).max(300),
  resolution: z.string().regex(/^(480p|720p|1080p|4k)$/), referenceVideo: z.boolean(), unit: z.literal('million_video_tokens'),
  yuan: amount, sourceUrl: z.url().refine(value => { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password }),
  observedAt: z.iso.datetime(), effectiveFrom: z.iso.datetime(),
})
const costPricingSchema = z.object({ mode: z.literal('cost'), currency: z.literal('CNY'), creditsPerYuan: amount.refine(value => value > 0), rates: z.array(costRateSchema).max(5000) })
  .superRefine((policy, context) => {
    const ids = new Set<string>(), matches = new Set<string>()
    for (const rate of policy.rates) {
      const match = JSON.stringify([rate.provider, rate.model, rate.resolution, rate.referenceVideo])
      if (ids.has(rate.id) || matches.has(match)) context.addIssue({ code: 'custom', message: 'studio/price-ambiguous' })
      if (Date.parse(rate.effectiveFrom) > Date.now() || Date.parse(rate.observedAt) > Date.now()) context.addIssue({ code: 'custom', message: 'studio/price-not-effective' })
      ids.add(rate.id); matches.add(match)
    }
  })
const revisionSchema = z.object({ revision: z.number().int().nonnegative(), updatedAt: z.string(), rules: z.array(ruleSchema).max(5000), costPricing: costPricingSchema.optional() })
const bookSchema = revisionSchema.extend({ history: z.array(revisionSchema) })
const finiteCost = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const adminKeySchema = z.string().min(8).max(2048).regex(/^[^\s\x00-\x1f\x7f]+$/)

export function quoteToken(price: PriceSnapshot) {
  const { quotedAt: _at, ...stable } = price
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex')
}

export function observeCost(provider: ProviderId, remote: any, previous?: ProviderCost): ProviderCost {
  const now = new Date().toISOString(), raw = provider === 'leostudio' ? remote.provider : remote
  const value = provider === 'leostudio' ? raw?.api_credit_cost : raw?.cost
  const source = provider === 'leostudio' ? 'provider_result' : raw?.cost_source
  // Older CapCut/Dropshot APIs define cost as actual. Akool's legacy cost can be an estimate.
  const verified = finiteCost(value) && (provider === 'leostudio' ||
    (!source && ['capcut', 'dropshot'].includes(provider)) ||
    ['provider_result', 'provider_task', 'provider_ledger', 'balance_delta'].includes(source)) &&
    !['pending', 'unavailable', 'estimated'].includes(raw?.cost_status)
  const next: CostObservation = {
    amount: verified ? value : null, status: verified ? 'verified' : raw?.cost_status === 'unavailable' ? 'unavailable' : 'pending',
    source: verified ? source || 'provider_task' : undefined, checkedAt: now,
    ...(finiteCost(raw?.estimated_cost) ? { estimate: raw.estimated_cost } : source === 'estimate' && finiteCost(value) ? { estimate: value } : {}),
    ...(finiteCost(raw?.balance_before) ? { balanceBefore: raw.balance_before } : {}),
    ...(finiteCost(raw?.balance_after) ? { balanceAfter: raw.balance_after } : {}),
    ...(provider === 'dishui' && raw?.usage && typeof raw.usage === 'object' ? {
      usage: Object.fromEntries(Object.entries(raw.usage).flatMap(([key, value]) => /^[a-z_]{1,50}$/.test(key) && finiteCost(value) ? [[key, value]] : [])),
    } : provider === 'dishui' && previous?.usage ? { usage: previous.usage } : {}),
  }
  if (previous?.status === 'verified' && !verified) return { ...previous, checkedAt: now, error: undefined }
  const history = [...(previous?.history || [])]
  if (!previous || ['amount', 'status', 'source', 'estimate'].some(key => previous[key as keyof CostObservation] !== next[key as keyof CostObservation])
    || JSON.stringify(previous.usage) !== JSON.stringify(next.usage)) history.push(next)
  return { ...next, history }
}

export function initialCost(): ProviderCost { return { amount: null, status: 'pending', checkedAt: '', history: [] } }
export function costNeedsCheck(cost: ProviderCost | undefined, createdAt: string, force: boolean) {
  return force || cost?.status !== 'verified' && Date.now() - Date.parse(createdAt) < 7 * 86400000 &&
    (!cost?.checkedAt || Date.now() - Date.parse(cost.checkedAt) > 60000)
}

export class StudioBilling {
  private queue: Promise<unknown> = Promise.resolve()
  private keyPromise?: Promise<string>
  constructor(readonly directory: string) {}
  async initialize() { await this.key() }
  private async key() {
    return this.keyPromise ??= (async () => {
      const configured = process.env.URO_STUDIO_ADMIN_KEY
      if (configured) return adminKeySchema.parse(configured)
      await mkdir(this.directory, { recursive: true, mode: 0o700 })
      const path = resolve(this.directory, 'admin-key.json')
      const key = randomBytes(32).toString('base64url')
      try { await writeFile(path, JSON.stringify({ key }) + '\n', { flag: 'wx', mode: 0o600 }) }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
      return z.object({ key: adminKeySchema }).parse(JSON.parse(await readFile(path, 'utf8'))).key
    })()
  }
  async authorize(value: string | null) {
    const expected = createHash('sha256').update(await this.key()).digest()
    const supplied = createHash('sha256').update(value || '').digest()
    if (!value || !timingSafeEqual(expected, supplied)) throw new Error('studio/admin-required')
  }
  async read(): Promise<PriceBook> {
    try { return bookSchema.parse(JSON.parse(await readFile(resolve(this.directory, 'prices.json'), 'utf8'))) }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { revision: 0, updatedAt: '', rules: [], history: [] }; throw error }
  }
  async price(model: StudioModel, params: Record<string, Value>, references: Pick<Reference, 'type'>[] = []) { return resolvePrice(await this.read(), model, params, references) }
  async save(payload: unknown): Promise<PriceBook> {
    const input = z.object({ revision: z.number().int().nonnegative(), rules: z.array(ruleSchema).max(5000), costPricing: costPricingSchema.nullable().optional() }).parse(payload)
    if (new Set(input.rules.map(rule => rule.id)).size !== input.rules.length) throw new Error('studio/price-ambiguous')
    for (const rule of input.rules) {
      for (const [key, value] of Object.entries(rule.spec)) if (typeof value === 'string') rule.spec[key as keyof typeof rule.spec] = value.toLowerCase()
    }
    for (let a = 0; a < input.rules.length; a++) for (let b = a + 1; b < input.rules.length; b++) {
      const first = input.rules[a], second = input.rules[b]
      if (first.enabled && second.enabled && first.modelGroup === second.modelGroup && Object.keys(first.spec).length === Object.keys(second.spec).length &&
        Object.entries(first.spec).every(([key, value]) => second.spec[key as keyof typeof second.spec] === undefined || second.spec[key as keyof typeof second.spec] === value)) throw new Error('studio/price-ambiguous')
    }
    const operation = this.queue.then(async () => {
      const current = await this.read()
      if (input.revision !== current.revision) throw new Error('studio/price-conflict')
      const costPricing = input.costPricing === undefined ? current.costPricing : input.costPricing || undefined
      const { history, ...previous } = current
      const next = { revision: current.revision + 1, updatedAt: new Date().toISOString(), rules: input.rules,
        ...(costPricing ? { costPricing } : {}), history: [...history, previous] }
      await mkdir(this.directory, { recursive: true, mode: 0o700 })
      await atomicJson(resolve(this.directory, 'prices.json'), next)
      return next
    })
    this.queue = operation.catch(() => {})
    return operation
  }
}
