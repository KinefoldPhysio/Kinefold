const fs = require('node:fs')
const sharp = require('sharp')
const logo = fs.readFileSync('../public/app-icon.svg')
fs.mkdirSync('assets', { recursive: true })
async function make(name, size, fraction, alpha) {
  const mark = await sharp(logo)
    .resize(Math.round(size * fraction))
    .png()
    .toBuffer()
  const data = await sharp({
    create: { width: size, height: size, channels: 4, background: alpha ? '#00000000' : 'white' },
  })
    .composite([{ input: mark }])
    .png()
    .toBuffer()
  await (alpha ? sharp(data) : sharp(data).removeAlpha()).png().toFile('assets/' + name + '.png')
}
Promise.all([
  make('icon', 1024, 2 / 3, false),
  make('adaptive', 1080, 0.43, true),
  make('mark', 512, 1, true),
]).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
