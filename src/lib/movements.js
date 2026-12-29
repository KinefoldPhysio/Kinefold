import { catalog } from './exercise-catalog.js'

// Original movement cues, for review by the treating professional. No prescribed dose.
// Keys are versioned by the patient file format. Keep previous motion semantics stable.
const originals = [
  {
    id: 'knee',
    name: 'Seated knee extension',
    area: 'Knee',
    cue: 'Sit tall with the thigh supported. Straighten the knee, then lower the foot with control.',
  },
  {
    id: 'march',
    name: 'Seated march',
    area: 'Hip',
    cue: 'Sit upright on a stable chair. Lift one knee toward you and return the foot to the floor. Keep the trunk still.',
  },
  {
    id: 'ankle',
    name: 'Seated ankle pumps',
    area: 'Foot & ankle',
    cue: 'Sit upright with one leg extended off the floor. Slowly point the toes away, then bring them back toward you.',
  },
  {
    id: 'calf',
    name: 'Supported heel raise',
    area: 'Foot & ankle',
    cue: 'Stand with hands on a stable support. Lift both heels, keeping the balls of the feet down. Lower slowly.',
  },
  {
    id: 'hip',
    name: 'Supported hip extension',
    area: 'Hip',
    cue: 'Hold a stable support. Move one straight leg behind you without arching your lower back, then bring it back.',
  },
  {
    id: 'curl',
    name: 'Standing elbow bend',
    area: 'Elbow',
    cue: 'Stand tall with the elbow close to your side. Bend the elbow to bring your hand toward your shoulder, then lower it.',
  },
  {
    id: 'rise',
    name: 'Sit to stand',
    area: 'Knee',
    cue: 'Sit near the front of a stable chair, feet planted. Lean forward slightly to rise. Stand tall, then lower yourself back with control.',
  },
]

const aliases = {
  knee: 'quadriceps long arc quad laq',
  march: 'hip flexion chair',
  ankle: 'calf dorsiflexion plantar flexion',
  calf: 'gastrocnemius strength calf raise',
  hip: 'gluteal strength standing',
  curl: 'biceps curl flexion',
  rise: 'squat chair transfer legs',
}
const equipment =
  /\b(?:band|table|chair|wall|towel|stick|step|ball|pillow|rail|counter|door frame|support)\b/g
const normalize = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
// One primary browsing group per exercise. Multi-joint movements use a task label.
export const focusGroups = {
  'Neck flexors & extensors': 'tuck neckBack neckFront neck-bend nod',
  'Rotation & side bending': 'turn neckTurn tilt neckSide trap',
  'Rotator cuff': 'outBand inBand outHold inHold sideRotate stick scaption',
  Deltoids: 'raise chair-raise sideHold frontPress arm-back',
  'Shoulder mobility': 'overhead crossover pendulum slide wallSlide',
  'Trapezius & rhomboids': 'row proneT proneY squeeze roll shrug',
  'Serratus & shoulder control': 'punch push plus wallShift',
  'Biceps & triceps': 'curlBand pressBand curlHold tableElbow chair-curl curl assist pressHold',
  'Forearm muscles': 'twist lower extStretch flexStretch',
  'Wrist flexors & extensors': 'wristCircle extHold wrist flexHold dev',
  'Fingers & grip': 'openBand spread fist hook ball tabletop',
  'Thumb control': 'thumbUp oppose thumbSide',
  'Thoracic rotation': 'book turnQuad seatedTurn thread',
  'Chest & upper back': 'chest sideReach thoracic reach',
  'Abdominals & stabilization':
    'brace fallout bird bug plank sidePlank quadArm quadSlide lyingMarch',
  'Lumbar mobility': 'cat rolls pelvis prone rock hug',
  'Glutes & abductors': 'clam bridge glutes proneLeg bandOut abduction hipSlide standOut hip',
  'Hip flexors & adductors': 'pillow march adduction stand-march lunge',
  'Hip hinge': 'seated-hinge hinge',
  Quadriceps: 'tke quadSet knee saq quadStretch slr',
  Hamstrings: 'dig seat-stretch leg-curl hamStretch',
  'Knee mobility': 'heel seatedBend',
  'Squats & steps': 'downStep sideStep rise step squat wallSquat',
  'Calf & Achilles': 'plantar soleus seat-calf gastro calf towel',
  'Ankle & shin': 'abc circle dorsiflex evert invert wallKnee ankle toe stand-toe',
  'Foot arch & toes': 'bigToe rollBall arch toes scrunch',
  'Weight transfer & stance': 'forward shift narrow oneLeg tandem',
  'Walking & stepping': 'taps sidestep stepBack tapFront heelWalk',
}
const focusById = Object.fromEntries(
  Object.entries(focusGroups).flatMap(([name, ids]) => ids.split(' ').map((id) => [id, name])),
)
const entries = [
  ...originals.map((m) => ({ ...m, tags: aliases[m.id] })),
  ...Object.entries(catalog).flatMap(([area, rows]) =>
    rows.map(([name, cue, tags, id]) => ({ area, name, cue, tags, id })),
  ),
]
export const regions = Object.keys(catalog)
export const library = entries
  .map((entry) => ({
    ...entry,
    focus: focusById[entry.id],
    search: normalize(
      [
        entry.name,
        focusById[entry.id],
        entry.area,
        entry.tags,
        ...(entry.cue.toLowerCase().match(equipment) ?? []),
      ].join(' '),
    ),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))
export const movements = library
export function lookupExercises(query = '', area = '') {
  const words = normalize(query).split(' ').filter(Boolean)
  return library.filter(
    (m) => (!area || area === m.area) && words.every((w) => m.search.includes(w)),
  )
}
export function movementFor(line) {
  const title = line.split(/ \u00b7 |, /)[0]
  return movements.find((m) => m.name === title)
}
