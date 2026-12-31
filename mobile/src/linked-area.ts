import { atlasExercises } from '../../src/lib/atlas-exercises.js'
import { library } from '../../src/lib/movements.js'
import type { Pin } from './types.ts'
export function linkedArea(p: Pin) {
  const region = p.region.toLowerCase().replace(/^(left|right) /, '')
  const joint = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].indexOf(region)
  const group = atlasExercises(joint >= 0 ? 635 + joint * 2 : p.atlas?.id || 400, region)
  if (group) return group
  const map: Record<string, string> = {
    neck: 'Neck',
    'upper back': 'Upper back',
    'lower back': 'Lower back & core',
    hand: 'Wrist & hand',
    foot: 'Foot & ankle',
    thigh: 'Knee',
    'lower leg': 'Foot & ankle',
    pelvis: 'Hip',
  }
  const area = map[region]
  const entries = library.filter((m) => m.area === area)
  return entries.length ? { label: area, entries } : null
}
