import { z } from 'zod'
import type { StudioNode, StudioProject } from './project.js'

export const pointSchema = z.object({ x: z.number().finite().min(-100000).max(100000), y: z.number().finite().min(-100000).max(100000) })
export const canvasSchema = z.object({
  positions: z.record(z.uuid(), pointSchema).refine(value => Object.keys(value).length <= 300),
  viewport: pointSchema.extend({ zoom: z.number().finite().min(.15).max(2) }).optional(),
})
export type CanvasLayout = z.infer<typeof canvasSchema>
export const nodeTypes = ['character', 'scene', 'prop', 'shot'] as const
export function arrangeNodes(nodes: StudioNode[]): CanvasLayout['positions'] {
  const rows = new Map<string, number>()
  return Object.fromEntries(nodes.map(node => {
    const row = rows.get(node.type) || 0
    rows.set(node.type, row + 1)
    return [node.id, { x: nodeTypes.indexOf(node.type) * 340, y: row * 290 }]
  }))
}
export function canConnect(nodes: StudioNode[], source: string, target: string): boolean {
  if (source === target || !nodes.some(node => node.id === source) || !nodes.some(node => node.id === target)) return false
  const visited = new Set<string>(), queue = [source]
  while (queue.length) {
    const id = queue.pop()!
    if (id === target) return false
    if (visited.has(id)) continue
    visited.add(id)
    queue.push(...(nodes.find(node => node.id === id)?.links || []))
  }
  return true
}
export function canvasReferences(project: StudioProject, node: StudioNode) {
  return node.links.flatMap(id => {
    const source = project.nodes.find(item => item.id === id)
    if (!source) return []
    const assets = project.assets.filter(asset => asset.nodeId === id && ['image', 'video', 'audio'].includes(asset.type))
    const active = assets.find(asset => asset.id === source.active.preview) || assets.at(-1)
    return active ? [active] : []
  })
}
