import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaults, generationBody, normalizeModels } from '../dist/shared/catalog.js'
import { groupModels, modelGroupKey } from '../dist/shared/model-groups.js'

function model(name, provider = 'capcut', id = name, mode = 'video') {
  return normalizeModels(provider, { models: [{ name, id, mode, params: {} }] })[0]
}

test('one model groups sources and modes without losing their invocation contracts', () => {
  const models = [
    model('Seedance 2.5', 'capcut', 'seedance_2.5'),
    model('Seedance 2.5', 'flova', 'seedance_2_5'),
    model('Seedance 2.5', 'akool', 'doubao/seedance-2-5/text-to-video'),
    model('Seedance 2.5', 'akool', 'doubao/seedance-2-5/image-to-video', 'image_video'),
    model('Seedance 2.5 Reference', 'akool', 'doubao/seedance-2-5/reference-to-video', 'reference_video'),
  ]
  const groups = groupModels(models)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].name, 'Seedance 2.5')
  assert.deepEqual(groups[0].models, models)
  assert.ok(groups[0].models.every((entry, index) => entry === models[index]))
  for (const selected of groups[0].models.filter(m => !m.requiredReference)) {
    const body = generationBody(selected, { provider: selected.provider, model: selected.id, mode: selected.mode,
      prompt: 'A clear morning sky', params: defaults(selected), references: [] })
    assert.equal(body.model, selected.id)
    assert.equal(body.mode, selected.mode)
  }
  assert.equal(groups[0].models.at(-1).requiredReference, true)
})

test('known spelling and display aliases aggregate across catalogs', () => {
  for (const names of [
    ['Seedance 2.0 Fast', 'Seedance 2.0 - Fast', 'seedance 2.0 fast'],
    ['Veo 3.1 Fast', 'Veo3.1-Fast', 'Google Veo 3.1 Fast'],
    ['GPT Image 2', 'GPT Image-2', 'GPT Image 2.0'],
    ['Grok Imagine Image 2', 'Grok Imagine Image V2.0', 'Grok Imagine Image 2.0'],
    ['Kling 3.0 Pro', 'Kling V3.0 Pro'],
    ['Flux 2 Pro', 'FLUX.2 Pro'],
    ['Seedream 4.0', 'Seedream 4'],
  ]) assert.equal(groupModels(names.map(name => model(name))).length, 1, names.join(', '))
})

test('versions, tiers, named variants and media kinds remain separate', () => {
  const names = ['Seedance 2.0', 'Seedance 2.5', 'Seedance 2.0 Fast', 'Seedance 2.0 Mini', 'Seedance 1.0', 'Seedance 1.0 Lite',
    'Kling 3.0', 'Kling 3.0 Pro', 'Kling 3.0 Standard', 'Kling 3.0 Omni', 'Kling 3.0 Audio',
    'Seedream 4.0', 'Seedream 4.0S', 'Seedream 4.0 Sequential', 'GPT Image 2.5 Sunburst', 'GPT Image 2.5 Flare',
    'Midjourney', 'Midjourney V8.1', 'FLUX.1 Kontext', 'Flux Kontext Pro', 'Flux Kontext Pro Multi']
  assert.equal(groupModels(names.map(name => model(name))).length, names.length)
  assert.notEqual(modelGroupKey(model('Kling 3.0')), modelGroupKey(model('Kling 3.0', 'akool', 'kling', 'image')))
})

test('mode suffixes are removed only for confirmed Akool endpoints', () => {
  const reference = model('Seedance 2.5 Reference', 'akool', 'doubao/seedance-2-5/reference-to-video', 'reference_video')
  assert.equal(modelGroupKey(reference), modelGroupKey(model('Seedance 2.5')))
  for (const entry of [model('Seedance 2.5 Reference'), model('Seedance 2.5 Reference', 'akool', 'different-model')]) {
    assert.notEqual(modelGroupKey(entry), modelGroupKey(reference))
  }
})

test('distinct endpoints survive and duplicate keys cannot create duplicate options', () => {
  const first = Object.freeze(model('Studio Model', 'akool', 'model-a'))
  const second = Object.freeze(model('Studio Model', 'akool', 'model-b'))
  const groups = groupModels(Object.freeze([first, second, first]))
  assert.deepEqual(groups[0].models, [first, second])
  assert.notEqual(modelGroupKey(model('', 'capcut', 'unknown-a')), modelGroupKey(model('', 'capcut', 'unknown-b')))
})
