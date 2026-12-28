import { atlasExercises } from '../src/lib/atlas-exercises.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import {
  basis,
  dot,
  project,
  unproject,
  angles,
  facing,
  layerFor,
  joints,
  spatialPin,
  painColor,
} from '../src/lib/anatomy.js'
import { observationsForSave, emptyObservations } from '../src/lib/recovery.js'
import { observationsSchema } from '../server/validation.js'

test('reference figure packs all three indexed layers and stable IDs', async () => {
  const file = gunzipSync(
    await readFile(new URL('../reference/anatomy/figure-v1.bin', import.meta.url)),
  )
  const start = file.readUInt32LE(0)
  const { version, names, vertices, ends } = JSON.parse(file.toString('utf8', 4, start))
  assert.equal(version, 1)
  assert.equal(names.length, 634)
  assert.ok(names.includes('Left patella'))
  assert.ok(names.every((name) => name.trim() && name.length <= 80))
  const firstIndex = start + vertices * 16
  assert.equal(file.length, firstIndex + ends[2] * 4)
  assert.deepEqual(ends, [238644, 431292, 870780])
  const ids = new Set()
  for (let i = 0; i < ends[2]; i++) {
    const index = file.readUInt32LE(firstIndex + i * 4)
    assert.ok(index < vertices)
    const id = file.readUInt16LE(start + index * 16 + 6)
    ids.add(id)
    assert.equal(layerFor(id), i < ends[0] ? 'Skeleton' : i < ends[1] ? 'Deep' : 'Muscles')
  }
  assert.equal(ids.size, 634)
  assert.equal(joints.length, 12)
  for (const j of joints) assert.equal(layerFor(j.id), 'Joints')
})

test('front, side, rear, and oblique reference points round-trip through camera coordinates', () => {
  for (const [view, yaw] of Object.entries(angles)) assert.equal(facing(yaw - 720), view)
  for (const yaw of [0, 90, 180, 270, 37, -73, 412]) {
    for (const pitch of [0, 50, -34]) {
      const camera = {
        center: [-10, 7800, 30],
        axes: basis(yaw, pitch),
        scale: 0.04,
        width: 390,
        height: 642,
      }
      for (const { point } of joints) {
        const [x, y] = project(point, camera)
        const depth = dot(
          point.map((v, i) => v - camera.center[i]),
          camera.axes[2],
        )
        const result = unproject(x, y, depth, camera)
        assert.deepEqual(
          result.map((x) => Math.round(x)),
          point,
        )
      }
    }
  }
  assert.ok(spatialPin(joints[0], 0).x > 50)
  assert.ok(spatialPin(joints[0], 180).x < 50)
})

test('optional 3D location survives the session contract, preserves 2D and rejects invalid observations', () => {
  const pin = spatialPin(joints[8], 0)
  const legacy = { ...pin, score: 0 }
  delete legacy.atlas
  const data = observationsForSave({ ...emptyObservations, pins: [legacy, { ...pin, score: '7' }] })
  assert.deepEqual(observationsSchema.parse(data), data)
  assert.equal(data.pins[1].region, 'Left knee')
  assert.equal(data.pins[1].score, 7)
  assert.notEqual(painColor(data.pins[1]), painColor(legacy))
  assert.notEqual(painColor(pin), painColor(legacy))
  for (const invalid of [
    { version: 2 },
    { id: 0 },
    { id: 647 },
    { id: 1.4 },
    { point: [0, 0, 0, 0] },
    { point: [0, -1, 0] },
    { point: [1, 2, 1800] },
    { point: [0.23, 2, 3] },
    { url: 'untrusted' },
  ]) {
    const atlas = { ...pin.atlas, ...invalid }
    assert.ok(!observationsSchema.safeParse({ ...data, pins: [{ ...pin, atlas }] }).success)
  }
})

test('atlas filters respect the model structure, side and joint area', async () => {
  const file = gunzipSync(
    await readFile(new URL('../reference/anatomy/figure-v1.bin', import.meta.url)),
  )
  const { names } = JSON.parse(file.toString('utf8', 4, file.readUInt32LE(0)))
  const match = (name) => atlasExercises(names.indexOf(name) + 1, name)
  assert.equal(match('Left patella'), null)
  assert.equal(match('Left temporalis'), null)
  assert.equal(match('Short head of right biceps femoris').label, 'Hamstrings')
  assert.equal(match('Short head of left biceps brachii').label, 'Elbow flexion')
  assert.equal(match('Right supraspinatus').label, 'Rotator cuff')
  assert.equal(match('Left vastus intermedius').label, 'Quadriceps')
  assert.equal(match('Left gluteus minimus').label, 'Glutes & abductors')
  assert.deepEqual(match('Right soleus'), match('Left soleus'))
  for (const joint of joints) {
    const group = atlasExercises(joint.id)
    assert.ok(group.entries.length && group.entries.every((m) => m.area === group.label))
  }
})
