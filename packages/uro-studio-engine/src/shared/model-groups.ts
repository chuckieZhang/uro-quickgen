import type { MediaKind, StudioModel } from './catalog.js'

export interface ModelGroup { key: string; name: string; kind: MediaKind; models: StudioModel[] }

const spellingKey = (name: string) => name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '')
const aliases = new Map([
  ['GPT Image 2', 'GPT Image 2.0'],
  ['Grok Imagine Image 2', 'Grok Imagine Image 2.0', 'Grok Imagine Image V2.0'],
  ['Seedream 4.0', 'Seedream 4'],
  ['Seedance 1.0 Pro', 'Seedance 1 Pro'],
  ['Seedance 1.0 Pro Fast', 'Seedance 1 Pro Fast'],
  ['Seedance 1.0 Lite', 'Seedance 1 Lite'],
  ['Kling 3.0 Pro', 'Kling V3.0 Pro'],
  ['Kling 3.0 Standard', 'Kling V3.0 Standard'],
  ['Kling 2.6 Pro', 'Kling V2.6 Pro'],
  ['Kling 2.5 Turbo Pro', 'Kling V2.5 Turbo Pro'],
  ['Veo 3.1', 'Google Veo 3.1'],
  ['Veo 3.1 Fast', 'Google Veo 3.1 Fast'],
  ['Gemini Omni 1.1 Flash', 'Google Gemini Omni 1.1 Flash'],
  ['Hailuo 2.3', 'Minimax Hailuo 2.3'],
  ['Hailuo 2.3 Fast', 'Minimax Hailuo 2.3 Fast'],
  ['Flux 2 Pro', 'FLUX.2 Pro'],
  ['Flux 2 Dev', 'FLUX.2 Dev'],
  ['Flux Kontext Max', 'FLUX.1 Kontext Max'],
].flatMap(([canonical, ...names]) => [canonical, ...names].map(name => [spellingKey(name), canonical] as const)))

export function modelGroupName(model: StudioModel): string {
  let name = (model.name.trim() || model.id).normalize('NFKC').replace(/\s+/g, ' ').replace(/\s+-\s+/g, ' ')
  // Akool includes the endpoint's input mode in some display names.
  if (model.provider === 'akool' && model.kind === 'video') {
    if (model.id.endsWith('/reference-to-video')) name = name.replace(/ Reference(?: to Video)?$/i, '')
    if (model.mode === 'video_video' && /\/(?:video-to-video|video-edit)$/.test(model.id)) name = name.replace(/ Video Edit$/i, '')
  }
  return aliases.get(spellingKey(name)) || name
}

export function modelGroupKey(model: StudioModel): string {
  return `${model.kind}:${spellingKey(modelGroupName(model))}`
}

export function groupModels(models: StudioModel[]): ModelGroup[] {
  const groups = new Map<string, ModelGroup>(), seen = new Set<string>()
  for (const model of models) {
    if (seen.has(model.key)) continue
    seen.add(model.key)
    const key = modelGroupKey(model), group = groups.get(key)
    if (group) group.models.push(model)
    else groups.set(key, { key, name: modelGroupName(model), kind: model.kind, models: [model] })
  }
  return [...groups.values()]
}
