import test from 'node:test'
import assert from 'node:assert/strict'
import { videoDurationSpec } from '../dist/shared/catalog.js'

const model = params => ({ kind: 'video', quantities: [1], params })
test('generation durations retain exact advertised choices and resolution dependencies', () => {
  const seedance = model({ duration: { min: 4, max: 30, default: 5 } })
  assert.deepEqual(videoDurationSpec(seedance).seconds, Array.from({ length: 27 }, (_, i) => i + 4))
  assert.equal(videoDurationSpec(seedance).label, '4-30')
  const veo = model({ duration: { enum: [4, 6, 8], default: 4 } })
  assert.equal(videoDurationSpec(veo).label, '4 / 6 / 8')
  assert.ok(!videoDurationSpec(veo).seconds.includes(5))
  const dependent = model({ video_length: { enum: ['5', '10'], default: '5' }, resolution: {
    enum: ['480p', '1080p'], default: '480p', configs: [{ value: '480p', durationList: [5, 10] }, { value: '1080p', durationList: [5] }],
  } })
  assert.deepEqual(videoDurationSpec(dependent, { resolution: '1080p' }).seconds, [5])
  assert.deepEqual(videoDurationSpec(model({ video_length: { enum: ['5', '10'], default: '5' } })).values, ['5', '10'])
  assert.equal(videoDurationSpec(model({})), undefined)
  assert.deepEqual(videoDurationSpec(model({ duration: { enum: [4, 6, 8], default: 8, fixed: true } })).seconds, [8])
})
