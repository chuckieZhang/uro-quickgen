import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { videoReferenceMetadata } from '../dist/host/reference-metadata.js'

test('reads actual timestamps from streaming WebM without a container duration', async () => {
  const bytes = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=128x72:rate=30:duration=2',
    '-c:v', 'libvpx', '-deadline', 'realtime', '-f', 'webm', '-live', '1', 'pipe:1'], { windowsHide: true })
  const metadata = await videoReferenceMetadata(bytes, new AbortController().signal)
  assert.equal(metadata.width, 128)
  assert.equal(metadata.height, 72)
  assert.ok(metadata.duration >= 1.96 && metadata.duration <= 2.04)
})

test('invalid media and cancelled probes fail before upload', async () => {
  await assert.rejects(videoReferenceMetadata(Buffer.from('invalid'), new AbortController().signal), /reference-metadata/)
  await assert.rejects(videoReferenceMetadata(Buffer.from('invalid'), AbortSignal.abort()), error => error.name === 'AbortError')
})
