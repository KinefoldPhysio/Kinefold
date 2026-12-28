// Écorché v1 model space: +X patient left, +Y superior, +Z anterior.
// Coordinates describe the reference figure, never physical patient measurements.
export const layers = ['Muscles', 'Deep', 'Skeleton', 'Joints']
export const angles = { Front: 0, Left: 90, Back: 180, Right: 270 }
/** @type {Array<[string, number, number, number]>} */
const landmarks = [
  ['Shoulder', 1580, 13930, -40],
  ['Elbow', 2180, 11120, -25],
  ['Wrist', 2570, 8790, 380],
  ['Hip', 920, 8920, 5],
  ['Knee', 795, 4510, 80],
  ['Ankle', 720, 720, -85],
]
export const joints = landmarks.flatMap(([name, x, y, z], i) =>
  [1, -1].map((sign, j) => ({
    id: 635 + i * 2 + j,
    name: (sign > 0 ? 'Left ' : 'Right ') + name.toLowerCase(),
    point: [x * sign, y, z],
  })),
)
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const layerFor = (id) =>
  id > 634 ? 'Joints' : id > 431 ? 'Muscles' : id > 272 ? 'Deep' : 'Skeleton'
export function facing(yaw) {
  return ['Front', 'Left', 'Back', 'Right'][((Math.round(yaw / 90) % 4) + 4) % 4]
}
export function spatialPin({ id, point, name, radius }, yaw) {
  const [x, y, z] = point
  const view = facing(yaw)
  const lateral = view === 'Left' || view === 'Right'
  const dx = lateral ? -z / 55 : x / 73
  return {
    view,
    x: clamp(Math.round(50 + (view === 'Front' || view === 'Left' ? dx : -dx)), 4, 96),
    y: clamp(Math.round(2 + (96 * (17144 - y)) / 17103), 2, 98),
    region: name,
    symptom: 'Pain',
    score: null,
    note: '',
    atlas: { version: 1, id, point, ...(radius != null ? { radius } : {}) },
  }
}
export function painColor(pin) {
  if (pin.symptom !== 'Pain' || pin.score === null || pin.score === '') return '#40556a'
  return Number(pin.score) === 0
    ? '#397397'
    : Number(pin.score) <= 3
      ? '#966817'
      : Number(pin.score) <= 6
        ? '#ba5022'
        : '#b2253f'
}
export function basis(yaw, pitch) {
  const y = (yaw * Math.PI) / 180,
    p = (pitch * Math.PI) / 180
  const a = Math.sin(y),
    b = Math.cos(y),
    s = Math.sin(p),
    c = Math.cos(p)
  return [
    [b, 0, -a],
    [-a * s, c, -b * s],
    [a * c, s, b * c],
  ]
}
export const dot = (v, w) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2]
export const add = (v, w, f) => v.map((k, i) => k + w[i] * f)
export function project(point, camera) {
  const { center, axes, scale, width, height } = camera
  const d = add(point, center, -1)
  return [width / 2 + dot(d, axes[0]) * scale, height / 2 - dot(d, axes[1]) * scale]
}
export function unproject(x, y, depth, camera) {
  const { center, axes, scale, width, height } = camera
  return add(
    add(add(center, axes[0], (x - width / 2) / scale), axes[1], (height / 2 - y) / scale),
    axes[2],
    depth,
  )
}

// A chart annotation uses reference-model coordinates so that zooming
// scales the area with the figure. This is never a physical measurement.
export const circleLimits = { min: 250, max: 2200 }
export const radiusFor = (pixels, scale) =>
  clamp(Math.round(pixels / scale), circleLimits.min, circleLimits.max)
export const diagramRadius = (radius) => radius * ((0.96 * 360) / 17103)
