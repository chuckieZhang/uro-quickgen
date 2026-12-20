import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeModels } from '../dist/shared/catalog.js'
import { generationMode, selectModelRoute } from '../dist/shared/model-selection.js'

const make = (provider, mode = 'video', extra = {}) => normalizeModels(provider, { models: [{ id: `${provider}-${mode}`, name: 'Seedance 2.5', mode, params: {}, ...extra }] })[0]
const states = [
  { id: 'capcut', online: true, ready: 0 },
  { id: 'akool', online: true, ready: 2 },
  { id: 'flova', online: false, ready: 20 },
  { id: 'higgs', online: true },
]

test('one-click selection prefers a ready route without requiring references and excludes offline routes', () => {
  const unavailable = make('flova'), empty = make('capcut'), referenceOnly = make('akool', 'image_video'), available = make('akool'), unknown = make('higgs')
  assert.equal(selectModelRoute([unavailable, empty, referenceOnly, unknown, available], states, { preferredKey: empty.key }), available)
  assert.equal(selectModelRoute([unavailable], states), undefined)
  assert.equal(selectModelRoute([referenceOnly], states), referenceOnly, 'reference-only models remain selectable before adding references')
})

test('an explicit generation mode preserves the native provider contract and deduplicates semantic reference modes', () => {
  const video = make('capcut'), edit = make('akool', 'video_video')
  const reference = make('akool', 'image_video', { id: 'doubao/seedance/reference-to-video' })
  assert.equal(generationMode(reference), 'reference_video')
  assert.equal(selectModelRoute([video, edit, reference], states, { mode: 'reference_video' }), reference)
  assert.equal(reference.mode, 'image_video')
  assert.equal(selectModelRoute([video, edit, reference], states, { mode: 'video_video' }), edit)
  assert.equal(selectModelRoute([video], states, { mode: 'image_video' }), undefined)
})

test('uploaded references stay bound to their provider and incompatible limits cannot be selected', () => {
  const capcut = make('capcut', 'video', { reference_limits: { supports_reference_images: true, max_total: 30, max_images: 30 } })
  const limited = { ...capcut, key: 'capcut-limited', referenceLimits: { max_images: 1 } }
  const akool = make('akool', 'reference_video', { params: { images: { maxItems: 30 } } })
  const references = Array.from({ length: 2 }, (_, index) => ({ id: `ref-${index}`, provider: 'capcut', type: 'image', role: 'image', value: `asset-${index}` }))
  assert.equal(selectModelRoute([akool, limited, capcut], states, { references }), capcut)
  assert.equal(selectModelRoute([akool, limited], states, { references }), undefined)
  assert.equal(references[0].value, 'asset-0')
})

test('a saved choice is stable among equally ready routes and selection does not mutate catalogs', () => {
  const first = make('capcut'), second = make('akool')
  const catalog = Object.freeze([first, second])
  const ready = states.map(state => ({ ...state, online: true, ready: 1 }))
  assert.equal(selectModelRoute(catalog, ready, { preferredKey: second.key }), second)
  assert.equal(selectModelRoute(catalog, ready), first)
  assert.deepEqual(catalog, [first, second])
})
