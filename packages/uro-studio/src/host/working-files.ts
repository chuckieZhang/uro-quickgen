import type { ProjectAsset, StudioProject } from '../shared/project.js'
import { safeName } from './project-storage.js'

export type WorkingIndex = Map<string, { key: string; revision: number; sha256: string; name: string }>

// The index comes from the host's task ledger, never from an upload or RPC.
// Keep the run-specific ID for citations, even when two deliveries share bytes.
export function bindWorkingFiles(project: StudioProject, index?: WorkingIndex, incoming?: ProjectAsset, hash?: string) {
  if (!index?.size) return false
  const touched = new Set<string>()
  for (const asset of project.assets) {
    if (asset.working || asset.origin !== 'agent' || asset.document || asset.source) continue
    const entry = index.get(asset.id)
    if (!entry || entry.name !== asset.name || entry.sha256 !== (asset === incoming ? hash : asset.disk?.sha256)) continue
    const {key, revision} = entry
    asset.working = { key, revision, current:false, path:'' }
    touched.add(key)
  }
  for (const key of touched) {
    const group = project.assets.filter(a => a.working?.key === key)
    const original = group.find(a => a.working!.current) || group[0]
    const path = original.working!.path || original.disk?.path || '工作文件/' + key.slice(0,24) + '/' + safeName(original.name, 120)
    const current = group.reduce((a,b) => a.working!.revision >= b.working!.revision ? a : b)
    for (const asset of group) {
      asset.working!.path = path
      asset.working!.current = asset === current
    }
    if (incoming && group.includes(incoming)) {
      const identical = group.find(a => a.disk && a.disk.sha256 === hash)
      if (identical) incoming.disk = identical.disk
    }
  }
  return !!touched.size
}
