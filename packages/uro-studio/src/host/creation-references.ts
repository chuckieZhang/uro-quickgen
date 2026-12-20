import type { AttachmentStore, FileAttachmentRef, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import { StudioError } from './service.js'

export interface CreationReference {
  id: string; type: 'image' | 'video'; name: string; mime: string; size: number; previs: boolean
  read(signal?: AbortSignal): Promise<Uint8Array>
}

// Do not let an explicit previs request degrade into a paid first-frame task
// when a caller omits the structured motionReference flag.
export function requestsMotionReference(prompt: string) {
  return /\b(?:follow|match|use|using|based on|according to|from)\b[^.!?\n]{0,100}\b(?:previs|white[-\s]model (?:previs )?video|(?:full[-\s]video|motion) reference|reference video)\b/iu.test(prompt)
    || /(?:\u6839\u636e|\u6309\u7167|\u6309|\u9075\u5faa|\u53c2\u7167|\u8ddf\u968f|\u4f7f\u7528)[^\u3002\uff01\uff1f\n]{0,80}(?:\u767d\u6a21\u9884\u6f14|\u9884\u6f14|\u767d\u6a21\u89c6\u9891|\u53c2\u8003\u89c6\u9891)/u.test(prompt)
}
type Event = { type: string; data: any }
type Store = Pick<AttachmentStore, 'readImage' | 'readFileStream'>
const videoTypes: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }
const imageTypes: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }

export function referenceFilename(name: string, mime: string) {
  const types = { ...imageTypes, ...videoTypes, mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' }
  const extensions = Object.entries(types).filter(([, value]) => value === mime.split(';')[0].trim().toLowerCase()).map(([extension]) => extension)
  const filename = name.trim().slice(0, 160) || 'reference'
  return !extensions.length || extensions.includes(filename.split('.').at(-1)!.toLowerCase()) ? filename : `${filename}.${extensions[0]}`
}

// Only native user attachments before this call are eligible. Never accept a
// model-supplied path or carry a previous turn's video into an unrelated request.
export function creationReferences(store: Store, events: readonly Event[], callId: string): CreationReference[] {
  const call = events.findIndex(event => event.type === 'tool/call' && event.data.callId === callId
    || event.type === 'tool/ptc-dispatch-start' && event.data.subCallId === callId)
  const message = events.slice(0, call < 0 ? undefined : call).reverse().find(event => event.type === 'user/message' && event.data.source?.kind === 'user')?.data
  const refs: CreationReference[] = [], seen = new Set<string>()
  for (const block of message?.content || []) {
    if (!['image', 'file'].includes(block.type) || !block.attachment) continue
    const ref = block.attachment as ImageAttachmentRef | FileAttachmentRef
    if (seen.has(ref.attachmentId)) continue
    const image = block.type === 'image', extension = ref.name?.split('.').at(-1)?.toLowerCase() || ''
    const mime = image ? (ref as ImageAttachmentRef).mediaType : imageTypes[extension] || videoTypes[extension]
    if (!mime) continue
    const mediaType = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : undefined
    if (!mediaType) continue
    seen.add(ref.attachmentId)
    refs.push({ id: ref.attachmentId, type: mediaType, name: ref.name || 'reference-image', mime, size: ref.bytes,
      previs: mediaType === 'video' && /-previs\.(webm|mp4)$/i.test(ref.name || ''),
      async read(signal) {
        signal?.throwIfAborted()
        const maximum = (image ? 20 : 220) * 1024 * 1024
        if (ref.bytes > maximum) throw new StudioError('studio/file-too-large')
        if (mediaType === 'image') {
          if (image) return (await store.readImage(ref as ImageAttachmentRef, signal)).data
          const chunks: Uint8Array[] = []; let size = 0
          for await (const chunk of store.readFileStream(ref as FileAttachmentRef, signal)) {
            signal?.throwIfAborted(); size += chunk.byteLength
            if (size > maximum) throw new StudioError('studio/file-too-large')
            chunks.push(chunk)
          }
          if (!size || size !== ref.bytes) throw new StudioError('studio/reference-unavailable')
          return Buffer.concat(chunks)
        }
        const chunks: Uint8Array[] = []; let size = 0
        for await (const chunk of store.readFileStream(ref as FileAttachmentRef, signal)) {
          signal?.throwIfAborted(); size += chunk.byteLength
          if (size > maximum) throw new StudioError('studio/file-too-large')
          chunks.push(chunk)
        }
        if (!size || size !== ref.bytes) throw new StudioError('studio/reference-unavailable')
        return Buffer.concat(chunks)
      },
    })
  }
  return refs
}

export function motionReferencePrompt(prompt: string) {
  return `${prompt}\n\n[Mandatory white-model motion reference constraints]
The attached previs VIDEO is the authoritative motion and camera reference. Apply these constraints even if the creative brief above describes different motion. Transfer appearance from the reference IMAGE(S) only: identity, clothing, materials, lighting and visual style; do not render the white-model look.
Match EVERY object in the video one-to-one. Preserve its count, starting position, spatial relationships, trajectory, direction, orientation, speed, acceleration, stops, action order, timing, interactions, contacts and occlusions. Objects that are stationary must remain stationary. Do not add, remove, substitute or invent actions or objects.
Match the camera exactly: position and path, viewing direction, pan, tilt, roll, tracking, orbit, dolly, zoom/focal-length changes, framing, perspective and movement speed. Preserve locked shots, shot order, cut times and total duration. Keep all motion synchronized to the video's original timeline; do not retime, mirror, reverse, crop away action or insert new cuts.
Use the complete video throughout, not a few keyframes or an approximate textual reconstruction. Only improve the final rendering and appearance while preserving the demonstrated object and camera motion.`
}
