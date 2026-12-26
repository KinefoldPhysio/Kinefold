// Explicit view selection. IDs must stay stable for previously issued programs.
const groups = {
  Neck: 'turn tilt neckFront neckBack neckSide neckTurn trap',
  Torso: 'squeeze roll sideHold scaption crossover wallShift proneT proneY seatedTurn sideReach',
  Rotation: 'outBand inBand stick sideRotate outHold inHold',
  UpperSide:
    'frontPress pendulum slide wallSlide row push plus assist tableElbow curlHold pressHold pressBand curlBand thoracic chest reach',
  Supine:
    'pelvis hug brace lyingMarch bug bridge glutes nod punch overhead heel quadSet saq slr hamStretch dig',
  SideLying: 'clam abduction adduction book',
  Floor: 'cat rock prone bird quadArm quadSlide sidePlank plank proneLeg thread turnQuad',
  Hand: 'spread hook tabletop fist oppose thumbUp thumbSide ball openBand',
  Wrist: 'twist extStretch flexStretch lower wrist dev wristCircle extHold flexHold',
  LowerSide:
    'lunge seatedBend wallSquat step downStep quadStretch tke gastro soleus wallKnee forward tandem oneLeg heelWalk taps stepBack tapFront',
  LowerFront: 'rolls fallout standOut hipSlide pillow bandOut sideStep shift narrow sidestep',
  Foot: 'circle abc dorsiflex plantar invert evert towel arch scrunch toes bigToe rollBall',
  Pose: 'knee march ankle calf hip curl rise tuck neck-bend raise chair-raise arm-back shrug chair-curl stand-march hinge leg-curl seated-hinge squat seat-calf toe stand-toe seat-stretch',
}
export const illustrations = Object.fromEntries(
  Object.entries(groups).flatMap(([view, ids]) => ids.split(' ').map((id) => [id, view])),
)

export const circular = ['circle', 'wristCircle', 'abc', 'roll', 'oppose']
export function framePosition(id, phase) {
  if (circular.includes(id)) return phase % 1
  return (1 - Math.cos(phase * 2 * Math.PI)) / 2
}
