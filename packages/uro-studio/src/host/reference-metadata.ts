import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { StudioError } from './service.js'

const run = promisify(execFile)

type Dimensions = { width: number; height: number }

export function videoReferenceMetadata(bytes: Uint8Array, signal: AbortSignal) {
  return referenceMetadata(bytes, signal, 'video')
}

export function referenceMetadata(bytes: Uint8Array, signal: AbortSignal, kind: 'video'): Promise<Dimensions & { duration: number }>
export function referenceMetadata(bytes: Uint8Array, signal: AbortSignal, kind: 'image' | 'video'): Promise<Dimensions>
export async function referenceMetadata(bytes: Uint8Array, signal: AbortSignal, kind: 'image' | 'video') {
  signal.throwIfAborted()
  if (!bytes.length) throw new StudioError('studio/file-empty')
  if (bytes.length > (kind === 'image' ? 20 : 220) * 1024 * 1024) throw new StudioError('studio/file-too-large')
  const directory = await mkdtemp(join(tmpdir(), 'uro-reference-probe-'))
  try {
    const path = join(directory, 'media')
    await writeFile(path, bytes, { mode: 0o600, signal })
    const { stdout } = await run('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries',
      'format=duration:stream=codec_type,width,height,duration', '-of', 'json', path], {
      windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024, signal,
    })
    const result = JSON.parse(stdout), video = result.streams?.find((stream: any) => stream.codec_type === 'video')
    const width = Number(video?.width), height = Number(video?.height)
    if (![width, height].every(value => Number.isInteger(value) && value > 0)) throw new Error('missing dimensions')
    if (kind === 'image') return { width, height }
    let duration = [video?.duration, result.format?.duration].map(Number).find(value => Number.isFinite(value) && value > 0)
    // Streaming WebM from MediaRecorder has no duration header. Measure the
    // video timestamps, never the requested scene duration or audio length.
    if (duration === undefined) {
      const packets = JSON.parse((await run('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file,pipe',
        '-select_streams', 'v:0', '-show_packets', '-show_entries', 'packet=pts_time,duration_time', '-of', 'json', path],
      { windowsHide: true, timeout: 30000, maxBuffer: 16 * 1024 * 1024, signal })).stdout).packets || []
      let start = Infinity, end = -Infinity
      for (const packet of packets) {
        const timestamp = Number(packet.pts_time), length = Number(packet.duration_time)
        if (!Number.isFinite(timestamp)) continue
        start = Math.min(start, timestamp)
        end = Math.max(end, timestamp + (Number.isFinite(length) && length > 0 ? length : 0))
      }
      duration = end - start
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('missing duration')
    return { width, height, duration }
  } catch (error) {
    signal.throwIfAborted()
    throw new StudioError('studio/reference-metadata', 400, true, { response: (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? '读取参考素材需要安装 ffprobe。'
      : kind === 'image' ? '无法读取参考图的宽高。' : '无法读取参考视频的宽高和时长。' })
  } finally { await rm(directory, { recursive: true, force: true }) }
}
