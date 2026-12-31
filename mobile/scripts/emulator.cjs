// Drive only the synthetic, loopback-only application on an isolated Android emulator.
// Usage: node scripts/emulator.cjs launch login:admin check:Calendar shot:daily
const { execFileSync } = require('node:child_process')
const { setTimeout: delay } = require('node:timers/promises')
const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')
const id = 'com.kinefold.clinic.qa'
const serial = process.env.KINEFOLD_AVD || 'emulator-5592'
if (!/^emulator-\d{4,5}$/.test(serial)) throw Error('An emulator is required')
const root = path.resolve(__dirname, '../..')
const out = path.join(root, 'artifacts', 'mobile-qa')
const adb = path.join(
  process.env.ANDROID_HOME,
  'platform-tools',
  process.platform === 'win32' ? 'adb.exe' : 'adb',
)
const port = process.env.KINEFOLD_ADB_PORT || '5147'
const call = (...args) =>
  execFileSync(adb, ['-P', port, '-s', serial, ...args], {
    timeout: 50000,
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
  })
const shell = (...a) =>
  call('shell', ...a.map(String))
    .toString()
    .trim()
const xml = () => {
  if (!shell('uiautomator', 'dump', '/data/local/tmp/kinefold.xml').includes('dumped')) return ''
  return call('exec-out', 'cat', '/data/local/tmp/kinefold.xml').toString()
}
const clean = (s) =>
  s
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#10;', ' ')
    .replaceAll('&apos;', "'")
function current() {
  const tree = xml()
  return [...tree.matchAll(/<node [^>]+>/g)]
    .map(([tag]) => {
      const get = (k) => clean(tag.match(new RegExp(' ' + k + '="([^"]*)"'))?.[1] || '')
      const [x, y, r, b] = get('bounds').match(/\d+/g)?.map(Number) || []
      const role = get('class').replace('android.widget.', '')
      const label =
        get('password') === 'true'
          ? 'Password'
          : get('content-desc') || get('text') || get('resource-id')
      return {
        label,
        role,
        canTap: get('clickable') === 'true',
        focused: get('focused') === 'true',
        selected: get('selected') === 'true',
        x: Math.floor((x + r) / 2),
        y: Math.floor((y + b) / 2),
        pkg: get('package'),
      }
    })
    .filter((v) => v.pkg === id || (v.pkg === 'android' && v.label))
}
function tap(x, y) {
  shell('input', 'tap', x, y)
}
function nameOf(n) {
  return n.label.replace(/\s+/g, ' ').trim().toLowerCase()
}
async function locate(value) {
  const v = value.trim().toLowerCase()
  for (let attempt = 0; attempt < 4; attempt++) {
    const nodes = current()
    const target =
      v[0] === '#'
        ? nodes.filter((x) => x.role === 'EditText')[Number(v.slice(1))]
        : nodes.find((n) => n.canTap && nameOf(n) === v) ||
          nodes.find((n) => nameOf(n) === v) ||
          nodes.find((n) => nameOf(n).includes(v))
    if (target) return target
    await delay(600)
  }
  throw Error('Missing visible control ' + value)
}
async function shot(name) {
  if (!/^[a-zA-Z0-9-]+$/.test(name)) throw Error('Invalid screenshot label')
  const info = shell('dumpsys', 'window', 'windows')
  if (!info.includes(id)) throw Error('Synthetic app is not visible')
  const png = call('exec-out', 'screencap', '-p')
  fs.mkdirSync(out, { recursive: true })
  await sharp(png)
    .resize({ width: 396 })
    .png()
    .toFile(path.join(out, name + '.png'))
}
function type(text) {
  if (!/^[\w.@: -]+$/.test(text)) throw Error('Text contains unsupported characters')
  shell('input', 'text', text.replaceAll(' ', '%s'))
}
async function login(role) {
  const { email, password } = JSON.parse(fs.readFileSync(path.join(out, 'fixture.json'), 'utf-8'))[
    role
  ]
  const first = await locate('#0')
  tap(first.x, first.y)
  await delay(400)
  type(email)
  const second = await locate('#1')
  tap(second.x, second.y)
  type(password)
  // The software keyboard can cover the button on compact phones.
  shell('input', 'keyevent', 'KEYCODE_ENTER')
  await delay(1000)
}
async function run(steps, testPlan = '') {
  if (shell('getprop', 'ro.kernel.qemu') !== '1') throw Error('Requires synthetic emulator')
  for (const step of steps) {
    const [action, ...rest] = step.split(':')
    const val = rest.join(':')
    switch (action) {
      case 'testPlan':
        if (!/^http:\/\/127\.0\.0\.1:5189\/home-exercises#[\w-]{43}$/.test(testPlan))
          throw Error('Expected a synthetic link')
        try {
          await delay(650)
          for (const fragment of [testPlan.slice(0, 42), ...testPlan.slice(42).match(/.{1,9}/g)]) {
            shell('input', 'text', fragment)
            await delay(240)
          }
        } catch {
          throw Error('Unable to insert the synthetic test link')
        }
        break
      case 'install':
        call(
          'install',
          '--no-incremental',
          '-r',
          path.join(root, 'artifacts', 'android', 'Kinefold-native-qa.apk'),
        )
        break
      case 'launch':
        call('reverse', 'tcp:5189', 'tcp:5189')
        shell('am', 'force-stop', id)
        shell('am', 'start', '-W', '-n', id + '/.MainActivity')
        await delay(1300)
        break
      case 'login':
        await login(val || 'admin')
        break
      case 'shot':
        await shot(val)
        break
      case 'wait':
        await delay(Number(val))
        break
      case 'list':
        console.log(
          current()
            .filter((n) => n.label || n.role === 'EditText')
            .map((n) =>
              [
                n.x + ',' + n.y,
                n.role === 'EditText' ? 'field' : n.canTap ? 'tap' : '',
                n.label,
              ].join(' '),
            )
            .join('\n'),
        )
        break
      case 'enter':
        shell('input', 'keyevent', 'KEYCODE_ENTER')
        break
      case 'focused':
        if (!(await locate(val)).focused) throw Error('Expected focus on ' + val)
        break
      case 'selected':
        if (!(await locate(val)).selected) throw Error('Expected selection of ' + val)
        break
      case 'check':
        await locate(val)
        break
      case 'absent':
        if (current().some((n) => nameOf(n).includes(val.toLowerCase())))
          throw Error('Unexpected ' + val)
        break
      case 'tap': {
        const n = await locate(val)
        tap(n.x, n.y)
        break
      }
      case 'xy': {
        const [x, y] = val.split(',').map(Number)
        tap(x, y)
        break
      }
      case 'type':
        type(val)
        break
      case 'input': {
        const [index, ...parts] = val.split(',')
        const n = await locate('#' + index)
        tap(n.x, n.y)
        await delay(400)
        type(parts.join(' '))
        break
      }
      case 'back':
        shell('input', 'keyevent', 'KEYCODE_BACK')
        break
      case 'swipe':
        shell('input', 'swipe', ...val.split(',').map(Number))
        break
      case 'up':
        shell('input', 'swipe', 349, 1180, 352, 450, 470)
        break
      case 'down':
        shell('input', 'swipe', 342, 488, 340, 1190, 470)
        break
      case 'left':
        shell('input', 'swipe', 645, 850, 68, 848, 370)
        break
      case 'right':
        shell('input', 'swipe', 68, 840, 642, 840, 370)
        break
      default:
        throw Error('Unknown action ' + action)
    }
    if (!['wait', 'shot', 'list', 'check', 'absent'].includes(action)) await delay(520)
  }
}
if (require.main === module)
  run(process.argv.slice(2)).catch((e) => {
    console.error(e.message.replace(/input text .+$/gm, '[entry redacted]'))
    process.exitCode = 1
  })
module.exports = { run }
