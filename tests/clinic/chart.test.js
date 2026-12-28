import { test } from 'node:test'
import assert from 'node:assert/strict'
import { circleAt, regionHint } from '../../src/lib/markings.js'
import { emptyObservations, observationsForSave } from '../../src/lib/recovery.js'
import { radiusFor, diagramRadius, spatialPin, joints } from '../../src/lib/anatomy.js'
import { observationsSchema } from '../../server/validation.js'

test('2D prompts follow the patient, leave uncertain sides blank and require confirmation', () => {
  for (const [view, x, side] of [
    ['Front', 28, 'Right'],
    ['Front', 72, 'Left'],
    ['Back', 28, 'Left'],
    ['Back', 72, 'Right'],
  ]) {
    const shape = { ...circleAt(x, 21), view, region: '' }
    assert.equal(regionHint(shape), side + ' shoulder')
    assert.throws(() => observationsForSave({ ...emptyObservations, pins: [shape] }), /region/)
  }
  for (const [view, x, side] of [
    ['Left', 50, 'Left'],
    ['Right', 50, 'Right'],
    ['Back', 44, 'Left'],
    ['Front', 44, 'Right'],
  ]) {
    assert.equal(regionHint({ x, y: 70, view }), side + ' knee')
  }
  for (const [x, y] of [
    [50, 70],
    [0, 8],
    [99, 90],
    [18, 18],
  ])
    assert.equal(regionHint({ x, y, view: 'Front' }), '')
})
test('reference areas have bounds, survive persistence and leave historical 3D points alone', () => {
  const old = spatialPin(joints[8], 0)
  const ring = spatialPin({ ...joints[9], radius: 800 }, 180)
  assert.equal('radius' in old.atlas, false)
  assert.equal(radiusFor(40, 0.05), 800)
  assert.equal(radiusFor(10, 1), 250)
  assert.equal(radiusFor(500, 0.009), 2200)
  assert.ok(diagramRadius(800) > 16 && diagramRadius(800) < 17)
  const expected = { ...emptyObservations, pins: [old, ring] }
  const saved = observationsForSave(expected)
  assert.deepEqual(observationsSchema.parse(saved), expected)
  for (const radius of [null, 0, -3, 10000, '800', 2201, 1000.5, 249]) {
    assert.equal(
      observationsSchema.safeParse({
        ...expected,
        pins: [{ ...ring, atlas: { ...ring.atlas, radius } }],
      }).success,
      false,
    )
  }
})
