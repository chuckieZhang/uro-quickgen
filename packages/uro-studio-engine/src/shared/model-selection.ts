import { referenceSlots, validateReferences } from './catalog.js'
import type { ProviderState, Reference, StudioModel } from './catalog.js'

export function generationMode(model: StudioModel): string {
  return model.provider === 'akool' && model.id.endsWith('/reference-to-video') ? 'reference_video' : model.mode
}

export function selectModelRoute(models: StudioModel[], states: ProviderState[], context: {
  preferredKey?: string; mode?: string; references?: Reference[]
} = {}): StudioModel | undefined {
  const references = context.references || []
  const candidates = models.filter(model => {
    if (!states.some(state => state.id === model.provider && state.online)) return false
    if (context.mode && generationMode(model) !== context.mode) return false
    // Uploaded resources belong to a provider. Never transfer them by changing their IDs.
    if (references.length) {
      try { validateReferences(model, references) } catch { return false }
      if (references.some((reference, index) => referenceSlots(model, references.slice(0, index), reference.role) === 0)) return false
    }
    return true
  })
  const rank = (model: StudioModel) => {
    const state = states.find(state => state.id === model.provider)!
    return [references.length || !model.requiredReference ? 0 : 1,
      state.ready === 0 ? 2 : state.ready === undefined ? 1 : 0,
      model.key === context.preferredKey ? 0 : 1]
  }
  return candidates.sort((a, b) => {
    const left = rank(a), right = rank(b)
    for (let index = 0; index < left.length; index++) if (left[index] !== right[index]) return left[index] - right[index]
    return 0
  })[0]
}
