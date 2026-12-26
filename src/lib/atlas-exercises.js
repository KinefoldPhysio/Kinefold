import { library } from './movements.js'

// Match the atlas's canonical labels only. Order matters for similarly named
// hand/foot structures and biceps femoris vs brachii. These are catalog filters.
/** @type {Array<[RegExp, string, string?]>} */
const filters = [
  [/biceps femoris|semitendinosus|semimembranosus/, 'Hamstrings'],
  [/rectus femoris|vastus/, 'Quadriceps'],
  [/popliteus/, 'Knee mobility'],
  [/gluteus|piriformis|gemellus|obturator|quadratus femoris|tensor fasciae/, 'Glutes & abductors'],
  [
    /adductor (brevis|minimus|magnus|longus)|gracilis|pectineus/,
    'Hip adductors',
    'pillow adduction',
  ],
  [/iliacus|psoas|sartorius/, 'Hip flexors', 'march stand-march lunge'],
  [/soleus|gastrocnemius|plantaris|calcaneal tendon/, 'Calf & Achilles'],
  [/tibialis|fibularis|digitorum longus/, 'Ankle & shin'],
  [/foot|hallucis|digitorum brevis/, 'Foot arch & toes'],
  [/pollicis/, 'Thumb control'],
  [/hand|digitorum|digiti minimi|indicis/, 'Fingers & grip'],
  [/carpi|wrist|palmaris/, 'Wrist flexors & extensors'],
  [/pronator|supinator/, 'Forearm muscles', 'twist'],
  [/triceps brachii|anconeus/, 'Elbow extension', 'pressBand pressHold tableElbow'],
  [
    /biceps brachii| brachialis|brachioradialis/,
    'Elbow flexion',
    'curlBand curlHold chair-curl curl assist',
  ],
  [/deltoid|coracobrachialis/, 'Deltoids'],
  [/supraspinatus|infraspinatus|subscapularis|teres minor/, 'Rotator cuff'],
  [/teres major|latissimus/, 'Shoulder mobility'],
  [/trapezius|rhomboid|levator scapulae/, 'Trapezius & rhomboids'],
  [/serratus anterior/, 'Serratus & shoulder control'],
  [/pectoral|serratus posterior|subclavius/, 'Chest & upper back'],
  [/abdominis|oblique/, 'Abdominals & stabilization'],
  [/lumborum|rotatores/, 'Lumbar mobility'],
  [/thoracis/, 'Thoracic rotation'],
  [/obliquus capitis|scalenus|sternocleidomastoid|splenius/, 'Rotation & side bending'],
  [/cervicis|capitis/, 'Neck flexors & extensors'],
]
const rules = filters.map(([pattern, label, ids]) => ({ pattern, label, ids: ids?.split(' ') }))

const jointAreas = ['Shoulder', 'Elbow', 'Wrist & hand', 'Hip', 'Knee', 'Foot & ankle']
export function atlasExercises(id, canonicalName) {
  const area = jointAreas[Math.floor((id - 635) / 2)]
  if (area) return { label: area, entries: library.filter((m) => m.area === area) }
  if (id <= 272 || id > 634 || !canonicalName) return null
  const rule = rules.find((r) => r.pattern.test(canonicalName.toLowerCase()))
  if (!rule) return null
  const entries = library.filter((m) =>
    rule.ids ? rule.ids.includes(m.id) : m.focus === rule.label,
  )
  return entries.length ? { label: rule.label, entries } : null
}
