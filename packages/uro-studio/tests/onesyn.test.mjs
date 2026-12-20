import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { StudioService } from '../dist/host/service.js'
import { defaults } from '../dist/shared/catalog.js'

const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const models = { s1: ['doubao-seedance-2-5-260628', 'doubao-seedream-5-5-261028'], s2: ['gpt-image-2', 'grok-imagine-video-1.5'] }
async function fixture(t, handle, publishVideoReference = async ref => 'https://cdn.example.com/' + ref.id + '?signature=temporary') {
  const directory = await mkdtemp(join(tmpdir(), 'uro-onesyn-'))
  const calls = [], keys = { s1: 'private-one', s2: 'private-two' }
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() })
  const service = new StudioService(directory, async (url, init) => {
    const { origin, pathname } = new URL(url)
    const site = pathname.split('/')[1]
    assert.equal(origin, 'https://synscale.onesyn.ai')
    assert.equal(init.headers.get('authorization'), 'Bearer ' + keys[site])
    assert.equal(init.redirect, 'error')
    if (pathname.endsWith('/models')) return Response.json({ data: [...models[site], 'unrelated-chat-model'].map(id => ({ id })) })
    if (pathname === '/s1/v1/media/capabilities') return Response.json({ data: [
      { model: 'unrelated', roles: ['first_frame'], max_images: 1 },
      { model: models.s1[0], roles: ['first_frame', 'last_frame', 'reference'], reference_types: ['image', 'video', 'audio'],
        max_images: 30, max_videos: 10, max_audios: 10, frame_requires_adaptive_ratio: true },
    ] })
    if (pathname === '/s2/v1/media/capabilities') return Response.json({ data: [{ model: models.s2[1], roles: ['first_frame'], max_images: 1 }] })
    calls.push({ pathname, init })
    return handle(pathname, init)
  }, {}, { oneSynKey: async site => keys[site], publishVideoReference, autoReconcile: false })
  t.after(async () => { await service.settle(); service.close(); await rm(directory, { recursive: true, force: true }) })
  const { providers } = await service.listProviders()
  assert.deepEqual(providers.map(p => [p.id, p.models.length]), [['s1', 2], ['s2', 2]])
  const sessionId = 'example'
  const submit = async (provider, kind, references = []) => {
    const model = providers.find(p => p.id === provider).models.find(m => m.kind === kind)
    const input = { requestId: randomUUID(), sessionId, model: model.id, provider, mode: model.mode,
      prompt: 'Studio image', params: defaults(model), references }
    const quote = await service.estimate(input)
    const payload = { ...input, priceToken: quote.priceToken }
    const [job] = await Promise.all([service.submit(payload, true), service.submit(payload, true)])
    await service.settle()
    return { payload, read: () => service.job({ sessionId, id: job.id }),
      media: () => service.media(new Request('http://localhost/media?index=0&id=' + job.id)) }
  }
  const upload = (provider, role, mode = 'image') => service.upload(new Request('http://localhost/upload?provider=' + provider + '&role=' + role + '&mode=' + mode,
    { method: 'POST', body: Buffer.from(image, 'base64'), headers: { 'Content-Type': 'image/png' } }))
  return { directory, service, calls, keys, upload, submit }
}

test('S1 Seedance serves public Flova video ranges without sending the API key', async t => {
  const url = 'https://synscale.onesyn.ai/s1/flova/media/' + 'a'.repeat(64) + '.mp4'
  const { submit, service, calls } = await fixture(t, () => Response.json({
    id: 'seedance_1', status: 'succeeded', content: { video_url: url },
  }))
  const video = await submit('s1', 'video')
  const job = await video.read()
  assert.equal(job.status, 'completed')
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    assert.equal(String(input), url)
    assert.equal(init.redirect, 'error')
    assert.deepEqual([...new Headers(init.headers)], [['range', 'bytes=1-3']])
    return new Response('lip', { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 1-3/4' } })
  })
  const res = await service.media(new Request('http://localhost/media?index=0&id=' + job.id, { headers: { Range: 'bytes=1-3' } }))
  assert.equal(res.status, 206)
  assert.equal(res.headers.get('content-range'), 'bytes 1-3/4')
  assert.equal(await res.text(), 'lip')
  assert.equal(calls.length, 1)
})

test('S2 image: direct result, same-key reference, async edit, and no duplicate submissions', async t => {
  const { submit, upload, calls } = await fixture(t, (path, init) => {
    if (path === '/s2/v1/media/files') {
      assert.deepEqual([...init.body.keys()], ['file'])
      return Response.json({ id: 'file_1' }, { status: 201 })
    }
    if (path === '/s2/v1/images/edits') return Response.json({ id: 'edit_1', status: 'queued' }, { status: 202 })
    return Response.json({ data: [{ b64_json: image }] })
  })
  const direct = await submit('s2', 'image')
  const job = await direct.read()
  assert.equal(job.status, 'completed')
  assert.equal(job.remoteId, undefined)
  assert.deepEqual(job.results, [{ type: 'image', index: 0 }])
  assert.equal(Buffer.from(await (await direct.media()).arrayBuffer()).toString('base64'), image)
  assert.equal(calls[0].init.headers.get('idempotency-key'), direct.payload.requestId)
  assert.equal(JSON.parse(calls[0].init.body).response_format, 'b64_json')
  const edit = await submit('s2', 'image', [await upload('s2', 'image')])
  assert.equal((await edit.read()).status, 'queued')
  t.mock.timers.tick(10001)
  assert.equal((await edit.read()).status, 'completed')
  assert.deepEqual(JSON.parse(calls[2].init.body).references, [{ type: 'image', role: 'reference', file_id: 'file_1' }])
  assert.deepEqual(calls.map(c => c.pathname), ['/s2/v1/images/generations', '/s2/v1/media/files', '/s2/v1/images/edits', '/s2/v1/images/tasks/edit_1'])
})

test('S2 video respects Retry-After, waits through settlement and downloads with the original key', async t => {
  let polls = 0
  const { submit, calls, keys } = await fixture(t, path => {
    if (path.endsWith('/content')) return new Response('clip', { headers: { 'Content-Type': 'video/mp4' } })
    if (path.endsWith('/generations')) return Response.json({ id: 'v1', status: 'queued' }, { status: 202, headers: { 'Retry-After': '21' } })
    return Response.json({ id: 'v1', status: ++polls === 1 ? 'settlement_pending' : 'completed', content_url: 'https://elsewhere.invalid/' })
  })
  const video = await submit('s2', 'video')
  t.mock.timers.tick(15000)
  assert.equal((await video.read()).status, 'queued')
  assert.equal(polls, 0)
  t.mock.timers.tick(6001)
  assert.equal((await video.read()).results.length, 0)
  t.mock.timers.tick(10001)
  const job = await video.read()
  assert.equal(job.status, 'completed')
  assert.equal(job.resources, undefined)
  assert.equal(await (await video.media()).text(), 'clip')
  assert.deepEqual(calls.map(c => c.pathname), ['/s2/v1/videos/generations', '/s2/v1/videos/generations/v1', '/s2/v1/videos/generations/v1', '/s2/v1/videos/generations/v1/content'])
  assert.equal('n' in JSON.parse(calls[0].init.body), false)
  keys.s2 = 'changed'
  await assert.rejects(video.media(), /studio\/auth-failed/)
})

test('S2 clips remain seekable when the content server ignores Range and sends an unframed 200', async t => {
  const { service, submit } = await fixture(t, path => path.endsWith('/content')
    ? new Response('0123456789', { headers: { 'Content-Type': 'video/mp4' } })
    : Response.json({ id: 'v_seek', status: 'completed' }))
  const job = await (await submit('s2', 'video')).read()
  const read = range => service.media(new Request('http://localhost/media?index=0&id=' + job.id, { headers: { Range: range } }))
  const part = await read('bytes=2-4')
  assert.equal(part.status, 206)
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/10')
  assert.equal(part.headers.get('content-length'), '3')
  assert.equal(await part.text(), '234')
  assert.equal(await (await read('bytes=-2')).text(), '89')
  assert.equal(await (await read('bytes=6-')).text(), '6789')
  assert.equal((await read('bytes=10-')).status, 416)
})

test('S1 only inlines images for image generation; video frames use signed HTTPS URLs', async t => {
  const { service, calls, upload, submit } = await fixture(t, (path, init) => {
    if (path === '/s1/v1/images/generations') return Response.json({ data: [{ url: 'https://cdn.example.com/signed.png' }] })
    return Response.json(init.method === 'POST' ? { id: 'task_1' }
      : { id: 'task_1', status: 'succeeded', content: { video_url: 'https://cdn.example.com/signed.mp4' } })
  })
  const ref = await upload('s1', 'start'), end = await upload('s1', 'end')
  const video = await submit('s1', 'video', [ref, end])
  t.mock.timers.tick(10001)
  const job = await video.read()
  assert.equal(job.status, 'completed')
  assert.deepEqual(calls.map(c => c.pathname), ['/s1/api/v3/contents/generations/tasks', '/s1/api/v3/contents/generations/tasks/task_1'])
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.ratio, undefined)
  assert.equal(body.aspect_ratio, undefined)
  assert.equal(body.content, undefined)
  assert.deepEqual(body.references, [
    { type: 'image', role: 'first_frame', url: 'https://cdn.example.com/' + ref.id + '?signature=temporary' },
    { type: 'image', role: 'last_frame', url: 'https://cdn.example.com/' + end.id + '?signature=temporary' },
  ])
  const record = await readFile(join(service.directory, 'jobs', job.id + '.json'), 'utf8')
  assert.doesNotMatch(record, /private-one|data:image|signature=temporary/)
  const picture = await submit('s1', 'image', [{ ...ref, role: 'image' }])
  assert.equal('n' in JSON.parse(calls[2].init.body), false)
  assert.equal(JSON.parse(calls[2].init.body).image, 'data:image/png;base64,' + image)
  assert.doesNotMatch(JSON.stringify([job, await picture.read()]), /cdn.example.com|private-one/)
  await assert.rejects(submit('s2', 'image', [{ ...ref, role: 'image' }]), /studio\/reference-unsupported/)
})

test('Seedream omits n, follows the S1 generation task path and accepts URL and inline results', async t => {
  const { calls, submit } = await fixture(t, (path, init) => {
    if (init.method === 'POST') return Response.json({ status: 'unknown' }, { status: 202,
      headers: { Location: '/s1/v1/images/generations/tasks/s1m-123' } })
    assert.equal(path, '/s1/v1/images/generations/tasks/s1m-123')
    return Response.json({ data: [{ b64_json: image }] })
  })
  const task = await submit('s1', 'image')
  assert.equal('n' in JSON.parse(calls[0].init.body), false)
  assert.equal((await task.read()).remoteId, 's1m-123')
  t.mock.timers.tick(10001)
  assert.equal((await task.read()).status, 'completed')
  assert.equal(Buffer.from(await (await task.media()).arrayBuffer()).toString('base64'), image)
  assert.equal(calls.length, 2)
})

test('Seedream distinguishes overdue upstream balance from expired credentials on create and poll', async t => {
  let count = 0
  const { submit, calls } = await fixture(t, () => ++count === 2 ? Response.json({ id: 's1m-2', status: 'unknown' }) :
    Response.json({ error: { type: 'seedream_upstream_error', message: 'your account has an overdue balance' } }, { status: 403 }))
  const direct = await submit('s1', 'image'), accepted = await submit('s1', 'image')
  t.mock.timers.tick(10001)
  for (const task of [direct, accepted]) {
    const result = await task.read()
    assert.equal(result.status, 'failed')
    assert.equal(result.error, 'studio/seedream-balance')
    assert.match(result.errorDetails, /HTTP 403/)
  }
  assert.equal((await accepted.read()).remoteId, 's1m-2')
  assert.equal(calls.length, 3)
})

test('S1 uses advertised limits and a single unified submission for an ordinary image', async t => {
  const { service, submit, calls, upload } = await fixture(t, () => Response.json({ id: 'video_1', status: 'queued' }))
  const { providers } = await service.listProviders()
  const model = providers.find(p => p.id === 's1').models.find(m => m.id === models.s1[0])
  assert.equal(model.referenceLimits.max_images, 30)
  const ref = await upload('s1', 'image', 'video')
  const { payload } = await submit('s1', 'video', [ref])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers.get('Idempotency-Key'), payload.requestId)
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    model: models.s1[0], prompt: 'Studio image', duration: 5, resolution: '720p', aspect_ratio: '16:9', generate_audio: false,
    references: [{ type: 'image', role: 'reference', url: 'https://cdn.example.com/' + ref.id + '?signature=temporary' }],
  })
})

test('S2 video sends HTTPS references and aspect_ratio, without the file upload used for image edits', async t => {
  const { submit, calls, upload } = await fixture(t, () => Response.json({ id: 'video_1', status: 'queued' }))
  const ref = await upload('s2', 'start', 'video')
  await submit('s2', 'video', [ref])
  assert.deepEqual(calls.map(c => c.pathname), ['/s2/v1/videos/generations'])
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.aspect_ratio, '16:9')
  assert.deepEqual(body.references, [{ type: 'image', role: 'first_frame', url: 'https://cdn.example.com/' + ref.id + '?signature=temporary' }])
})

test('failure signing the second reference prevents generation and retains the draft', async t => {
  let count = 0
  const { submit, calls, upload, service } = await fixture(t, () => assert.fail('unexpected dispatch'), async () => {
    if (++count === 2) throw new Error('studio/video-upload-failed')
    return 'https://cdn.example.com/one'
  })
  const refs = [await upload('s1', 'start'), await upload('s1', 'end')]
  const job = await (await submit('s1', 'video', refs)).read()
  assert.equal(job.status, 'failed')
  assert.equal(calls.length, 0)
  assert.deepEqual((await service.recoverDraft(job)).references, refs)
})

test('Seedance across sessions: FIFO through remote completion, cancellation, and restart without a page', async t => {
  const posts = []
  let polls = 0
  const { directory, service, calls, upload } = await fixture(t, (path, init) => {
    if (init.method === 'POST') {
      posts.push(init.headers.get('Idempotency-Key'))
      return Response.json({ id: 'task_' + posts.length, status: 'queued' })
    }
    assert.match(path, /tasks\/task_1$/)
    return Response.json(++polls === 1 ? { id: 'task_1', status: 'running' } :
      { id: 'task_1', status: 'succeeded', content: { video_url: 'https://cdn.example.com/1.mp4' } })
  })
  const model = (await service.listProviders()).providers[0].models.find(m => m.kind === 'video')
  const refs = [await upload('s1', 'image', 'video'), await upload('s1', 'image', 'video')]
  const input = sessionId => ({ requestId: randomUUID(), sessionId, model: model.id, provider: 's1', mode: model.mode,
    prompt: 'Reference video', params: defaults(model), references: sessionId === 'a' ? refs.slice(0, 1) : refs })
  const a = input('a'), b = input('b'), c = input('c')
  const [, second, third] = await Promise.all([a, b, c, a].map(req => service.submit(req)))
  await service.settle()
  assert.deepEqual(posts, [a.requestId])
  assert.equal(second.localQueue.ahead, 1)
  assert.equal(third.localQueue.ahead, 2)
  await assert.rejects(service.cancel({ ...second, sessionId: 'a' }), /job-not-found/)
  assert.equal((await service.cancel(second)).status, 'canceled')
  assert.equal((await service.job(third)).localQueue.ahead, 1)
  assert.equal((await service.job({ sessionId: 'a', id: a.requestId })).localQueue, undefined)
  service.close()
  const restored = new StudioService(directory, service.fetcher, {}, service.options)
  try {
    await restored.settle()
    t.mock.timers.tick(10001)
    await restored.settle()
    assert.equal(polls, 1)
    assert.deepEqual(posts, [a.requestId])
    t.mock.timers.tick(10001)
    await restored.settle()
    assert.deepEqual(posts, [a.requestId, c.requestId])
    assert.equal((await restored.job(second)).status, 'canceled')
    assert.equal((await restored.job(third)).remoteId, 'task_2')
    assert.deepEqual(JSON.parse(calls.at(-1).init.body).references.map(r => r.url),
      refs.map(ref => 'https://cdn.example.com/' + ref.id + '?signature=temporary'))
  } finally { restored.close(); await restored.settle() }
})

for (const problem of ['submission_unknown', '404']) test('Seedance releases persistent ' + problem + ' without replay, survives restart and collects a late result', async t => {
  const posts = []
  let recovered = false
  const { directory, service, submit } = await fixture(t, (path, init) => {
    if (init.method === 'POST') {
      posts.push(init.headers.get('Idempotency-Key'))
      return Response.json({ id: 'task_' + posts.length, status: 'queued' })
    }
    if (path.endsWith('/task_2')) return Response.json({ id: 'task_2', status: 'running' })
    assert.match(path, /tasks\/task_1$/)
    if (recovered) return Response.json({ id: 'task_1', status: 'succeeded', content: { video_url: 'https://cdn.example.com/late.mp4' } })
    return problem === '404' ? Response.json({ error: 'missing' }, { status: 404 }) : Response.json({ id: 'task_1', status: problem })
  })
  const first = await submit('s1', 'video'), next = await submit('s1', 'video')
  const a = { sessionId: 'example', id: first.payload.requestId }, b = { ...a, id: next.payload.requestId }
  for (let i = 0; i < 5; i++) { t.mock.timers.tick(120000); await service.settle() }
  assert.deepEqual(posts, [a.id])
  assert.equal((await next.read()).localQueue.ahead, 1)
  service.close()
  const restored = new StudioService(directory, service.fetcher, {}, service.options)
  try {
    await restored.settle()
    t.mock.timers.tick(120000); await restored.settle()
    assert.deepEqual(posts, [a.id, b.id])
    const released = await restored.job(a)
    assert.ok(released.queueReleasedAt)
    assert.equal(released.uncertainPolls, undefined)
    assert.equal(released.remoteId, 'task_1')
    assert.equal(released.status, 'unknown')
  } finally { restored.close(); await restored.settle() }
  const restarted = new StudioService(directory, service.fetcher, {}, service.options)
  try {
    await restarted.settle()
    const third = await restarted.submit({ ...first.payload, requestId: randomUUID() })
    assert.equal(third.localQueue.ahead, 1)
    recovered = true
    t.mock.timers.tick(120001); await restarted.settle()
    const stored = JSON.parse(await readFile(join(directory, 'jobs', a.id + '.json'), 'utf8'))
    assert.equal(stored.status, 'completed')
    assert.equal(stored.queueReleasedAt, undefined)
    assert.equal(stored.remoteId, 'task_1')
    assert.deepEqual(posts, [a.id, b.id])
  } finally { restarted.close(); await restarted.settle() }
})

test('Seedance resets the streak on recovery and never releases a long healthy render or a review', async t => {
  let status = 'submission_unknown'
  const { service, calls, submit } = await fixture(t, (_, init) => Response.json({ id: 'accepted', status: init.method === 'POST' ? 'queued' : status }))
  const first = await submit('s1', 'video'), next = await submit('s1', 'video')
  for (const value of ['submission_unknown', 'running', 'unknown', 'review', 'running']) {
    status = value
    for (let i = 0; i < 4; i++) { t.mock.timers.tick(610000); await service.settle() }
    assert.equal((await first.read()).queueReleasedAt, undefined)
    assert.equal((await next.read()).localQueue.ahead, 1)
  }
  assert.equal(calls.filter(call => call.init.method === 'POST').length, 1)
})

test('Seedance waits out Retry-After and only retries a definite concurrency rejection with the same ID', async t => {
  let attempts = 0
  const { service, submit, calls } = await fixture(t, () => ++attempts === 1 ? Response.json({
    error: { type: 'seedance_capacity', message: 'Seedance limit reached: too many active tasks for this user across API keys; retry after a task finishes' },
  }, { status: 429, headers: { 'retry-after': '42' } }) : Response.json({ id: 'accepted', status: 'queued' }))
  const task = await submit('s1', 'video')
  const job = await task.read()
  assert.equal(job.status, 'queued')
  assert.equal(job.error, undefined)
  assert.deepEqual(job.localQueue, { ahead: 0, retryAt: Date.now() + 42000 })
  t.mock.timers.tick(41999)
  await service.submit(task.payload)
  await service.settle()
  assert.equal(calls.length, 1)
  t.mock.timers.tick(1)
  await service.settle()
  assert.deepEqual(calls.map(c => c.init.headers.get('Idempotency-Key')), [job.id, job.id])
  assert.equal((await task.read()).remoteId, 'accepted')
  assert.equal((await task.read()).localQueue, undefined)
  await assert.rejects(service.cancel(job), /cancel-unavailable/)
})

test('Seedance does not retry generic throttles or ambiguous POST failures, and does not hold S2', async t => {
  const { service, submit, calls } = await fixture(t, path => {
    if (path.startsWith('/s2/')) return Response.json({ id: 's2_id', status: 'queued' })
    if (calls.length === 1) return Response.json({ error: { type: 'rate_limit' } }, { status: 429 })
    if (calls.length === 2) throw new Error('connection reset')
    return Response.json({ id: 's1_id', status: 'queued' })
  })
  const declined = await submit('s1', 'video'), uncertain = await submit('s1', 'video')
  assert.equal((await declined.read()).status, 'failed')
  assert.equal((await uncertain.read()).status, 'unknown')
  t.mock.timers.tick(900000)
  await service.resume()
  await service.settle()
  assert.equal(calls.length, 2)
  await submit('s1', 'video')
  assert.equal((await (await submit('s2', 'video')).read()).remoteId, 's2_id')
  assert.equal(calls.length, 4)
})

test('S1 Seedance budget rejection restores ordered references only to the original draft without resubmitting', async t => {
  const { directory, submit, service, upload, calls } = await fixture(t, () => Response.json({
    error: { type: 'seedance_capacity', message: 'Seedance outstanding job or budget limit reached' },
  }, { status: 429, headers: { 'x-request-id': 'fixture-capacity' } }))
  const refs = [await upload('s1', 'image'), await upload('s1', 'image')]
  const attempt = await submit('s1', 'video', refs)
  const job = await attempt.read()
  assert.equal(job.status, 'failed')
  assert.equal(job.remoteId, undefined)
  assert.deepEqual(JSON.parse(calls[0].init.body).references,
    refs.map(ref => ({ type: 'image', role: 'reference', url: 'https://cdn.example.com/' + ref.id + '?signature=temporary' })))
  assert.equal(job.error, 'studio/seedance-capacity')
  assert.match(job.errorDetails, /fixture-capacity/)
  assert.equal(job.input, undefined)
  const scope = { id: job.id, sessionId: job.sessionId }
  await assert.rejects(service.recoverDraft({ ...scope, sessionId: 'another' }), /studio\/reference-unavailable/)
  const restored = await service.recoverDraft(scope)
  assert.deepEqual(restored.references, refs)
  assert.deepEqual(restored.params, job.params)
  assert.equal(restored.prompt, job.prompt)
  assert.equal(restored.requestId, undefined)
  assert.equal(restored.priceToken, undefined)
  const file = join(directory, 'jobs', job.id + '.json')
  const legacy = { ...JSON.parse(await readFile(file, 'utf8')), error: 'studio/rate-limited' }
  await writeFile(file, JSON.stringify(legacy))
  assert.equal((await attempt.read()).error, 'studio/seedance-capacity')
  const preview = index => service.draftPreview(new Request('http://localhost/preview?' + new URLSearchParams({ ...scope, index })))
  const response = await preview('1')
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'), image)
  await assert.rejects(preview('2'), /studio\/reference-unavailable/)
  await rm(join(directory, 'references', refs[1].value))
  await assert.rejects(service.recoverDraft(scope), /studio\/reference-unavailable/)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), legacy)
  assert.equal((await service.submit(attempt.payload, true)).id, job.id)
  assert.equal(calls.length, 1)
  assert.equal((await attempt.read()).status, 'failed')
})

test('unknown video with an acknowledged ID only queries that task and retains its terminal failure', async t => {
  const { submit, calls } = await fixture(t, (path, init) => Response.json(init.method === 'POST'
    ? { id: 'accepted_1', status: 'unknown' }
    : { id: 'accepted_1', status: 'failed', error: { code: 'InvalidMaterial', message: 'base64 image is not supported for video submission' } }))
  const task = await submit('s1', 'video')
  assert.equal((await task.read()).status, 'unknown')
  t.mock.timers.tick(10001)
  const result = await task.read()
  assert.equal(result.status, 'failed')
  assert.equal(result.remoteId, 'accepted_1')
  assert.equal(result.error, 'studio/video-https-required')
  assert.match(result.errorDetails, /InvalidMaterial/)
  await task.read()
  assert.deepEqual(calls.map(c => [c.init.method || 'GET', c.pathname]), [
    ['POST', '/s1/api/v3/contents/generations/tasks'], ['GET', '/s1/api/v3/contents/generations/tasks/accepted_1'],
  ])
})

test('review and uncertain submissions stay on their original site and never retry', async t => {
  const { submit, calls, service } = await fixture(t, () => Response.json({ id: 'v2', status: 'review' }))
  const task = await submit('s2', 'video')
  t.mock.timers.tick(400000)
  const job = await task.read()
  assert.equal(job.status, 'unknown')
  assert.equal(job.remoteId, 'v2')
  assert.equal((await service.submit(task.payload)).id, job.id)
  await assert.rejects(service.submit({ ...task.payload, prompt: 'different' }), /idempotency-conflict/)
  assert.equal(calls.length, 1)
})
