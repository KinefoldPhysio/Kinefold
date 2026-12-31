import { library, regions } from './movements.js'

// Crops and highlights in the clinical diagram's 180 by 360 coordinate space.
// These are navigation illustrations. They never contain a patient's findings.
const regionsOnFigure = {
  Neck: ['Back', '11 5 158 99', [[90, 53]]],
  Shoulder: ['Front', '6 31 138 86', [[52, 76]]],
  'Shoulder blade': ['Back', '16 39 148 93', [[70, 86]]],
  Elbow: ['Front', '-6 83 135 84', [[37, 133]]],
  'Wrist & hand': ['Front', '-20 144 130 81', [[20, 182]]],
  'Upper back': ['Back', '11 45 158 99', [[90, 92]]],
  'Lower back & core': ['Back', '7 89 166 104', [[90, 142]]],
  Hip: ['Front', '13 123 154 96', [[65, 173]]],
  Knee: ['Front', '10 202 160 100', [[76, 253]]],
  'Foot & ankle': ['Front', '21 281 122 76', [[78, 329]]],
  'Balance & walking': [
    'Front',
    '-75 148 330 206',
    [
      [78, 329],
      [102, 329],
    ],
  ],
}
export const exerciseRegions = regions.map((name) => {
  const [view, box, points] = regionsOnFigure[name] || ['Front', '0 0 180 360', []]
  return { name, view, box, points, count: library.filter((e) => e.area === name).length }
})
