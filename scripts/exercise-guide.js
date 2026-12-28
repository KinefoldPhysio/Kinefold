import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { library, regions } from '../src/lib/movements.js'
import { videoFor } from '../src/lib/library-videos.js'
import { watchLink } from '../src/lib/prescriptions.js'

// Build the review list offline. No account, patient data or provider calls.
const fields = [
  'Body region',
  'Muscle group',
  'Exercise',
  'Written cue',
  'YouTube',
  'Channel',
  'Variation to review',
  'Movement ID',
]
const groups = regions.map((area) => ({
  area,
  entries: library
    .filter((m) => m.area === area)
    .sort((a, b) => a.focus.localeCompare(b.focus, 'en') || a.name.localeCompare(b.name, 'en'))
    .map((m) => {
      const clip = videoFor(m.id)
      if (!clip?.channel || !watchLink(clip.id)) throw Error('Missing demonstration for ' + m.id)
      return { ...m, ...clip, key: m.id, url: watchLink(clip.id) }
    }),
}))
const all = groups.flatMap((g) => g.entries)
if (all.length !== library.length || new Set(all.map((row) => row.key)).size !== library.length)
  throw Error('Review the body region assignments.')
const quoted = (v) =>
  '"' +
  String(v || '')
    .replace(/^[=+\-@\t\r]/, "'$&")
    .replaceAll('"', '""') +
  '"'
const csv =
  [fields, ...all.map((m) => [m.area, m.focus, m.name, m.cue, m.url, m.channel, m.note, m.key])]
    .map((row) => row.map(quoted).join(','))
    .join('\n') + '\n'
const md = (text) => text.replaceAll('|', '\\|')
let guide = [
  '# Kinefold exercise demonstrations',
  '',
  'Use **Visits → Exercise library** to browse without a patient. In a visit, choose **Home exercises → Exercise library**, open a movement, and review the source and written cue. Choose **Use this exercise**, enter the dose and check **Include video in plan** to share it. Choose **Use my link** for a different demonstration. This choice is saved with the prescription.',
  '',
  'This is a clinician review list, not an exercise program. An external video may show a different side, load, progression or position. The clinician must check suitability, make instructions precise and verify availability in the patient’s region. There is no certification or endorsement by the publishers. Links are public. No footage, audio or still images are distributed. The website receives a request only if someone opens the link. The handout keeps instructions and illustrations available if the video is removed.',
  '',
  'Use [the spreadsheet](exercise-demos.csv) for the complete written cues and stable keys. Run `npm run exercises:list` for a searchable local copy in `artifacts/exercise-guide.html`. Run `npm run check:videos` to check public metadata and channel changes. This checks availability of metadata only. A human still needs to watch the whole demonstration.',
  '',
  '**' +
    all.length +
    ' movements · ' +
    groups.length +
    ' regions · ' +
    all.filter((m) => m.note).length +
    ' with specific review notes**',
  '',
  ...groups.flatMap(({ area, entries }) => [
    '## ' + area,
    '',
    '| Exercise | Focus | Watch on YouTube | Variation to review |',
    '| --- | --- | --- | --- |',
    ...entries.map(
      (m) =>
        '| ' +
        md(m.name) +
        ' | ' +
        md(m.focus) +
        ' | [' +
        md(m.channel) +
        '](' +
        m.url +
        ') | ' +
        md(m.note || '—') +
        ' |',
    ),
    '',
  ]),
].join('\n')
const files = [
  ['docs/exercise-demos.csv', '\ufeff' + csv],
  ['docs/EXERCISE_DEMONSTRATIONS.md', guide],
]
if (process.argv.includes('--check')) {
  for (const [file, data] of files)
    if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== data)
      throw Error('Regenerate ' + file + ' with npm run exercises:list.')
} else {
  await mkdir('docs', { recursive: true })
  for (const [file, data] of files) await writeFile(file, data)
}
const html = (t) =>
  t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const content =
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Exercise demonstrations · Kinefold</title>
<style>
:root{font:16px/1.5 Outfit,system-ui,sans-serif;color:#182e31;background:white;--dim:#52676d;--accent:#176957;--border:#dfe7ea}
body{max-width:980px;margin:32px auto;padding:0 20px 80px}
h1{font-size:clamp(25px,5vw,34px);letter-spacing:-.04em;margin:4px 0}
h2{font-size:20px;letter-spacing:-.02em;color:var(--accent)}
p{margin:0 0 8px;max-width:75ch}small,p{color:var(--dim)}b{color:var(--accent)}nav{display:flex;flex-wrap:wrap;gap:10px;position:sticky;top:0;padding:16px 0;background:inherit;align-items:center}
input,select{font:inherit;background:inherit;color:inherit;min-width:0;padding:11px 12px;border:1px solid var(--border);border-radius:8px}
input{flex:1 1 300px}select{flex:1 1 165px}article{border-top:1px solid var(--border);padding:15px 0}
article:not([hidden]){display:grid;grid-template-columns:1fr minmax(145px,24%);gap:12px 28px}
h3{margin:0;font-size:17px}a{color:var(--accent);font-weight:600;text-underline-offset:3px;display:inline-block;padding:6px 0}
small{display:block;font-size:14px}
@media(max-width:600px){article:not([hidden]){grid-template-columns:1fr;gap:0}nav{padding-block:9px}output{font-size:14px}}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;color:#f2f4f5;background:#161b1d;--accent:#8edbc5;--border:#394247;--dim:#bdc7cd}body{background:#161b1d}}
@media(prefers-color-scheme:light){body{background:#fff}}
@media print{nav{display:none}article{break-inside:avoid}a:after{content:" " attr(href);display:block;font-size:10px;overflow-wrap:anywhere}}
</style>
<body><b>Kinefold</b><h1>Exercise demonstrations</h1>
<p>For clinician review. Check the full video and adapt the instructions before sharing. Each link opens the publisher’s video on YouTube.</p>
<nav><input id="search" type="search" aria-label="Find exercises" placeholder="Exercise, muscle or equipment"><select id="area" aria-label="Body region"><option value="">All regions</option>` +
  groups.map((g) => '<option>' + html(g.area) + '</option>').join('') +
  `</select><output>` +
  all.length +
  ` exercises</output></nav>
` +
  groups
    .map(
      (g) =>
        '<section><h2>' +
        html(g.area) +
        '</h2>' +
        g.entries
          .map(
            (m) =>
              '<article data-keywords="' +
              html(m.tags || '') +
              '"><div><h3>' +
              html(m.name) +
              '</h3><small>' +
              html(m.focus) +
              '</small><p>' +
              html(m.cue) +
              '</p>' +
              (m.note ? '<small><b>Check</b> ' + html(m.note) + '</small>' : '') +
              '</div><div><a rel="noopener noreferrer" target="_blank" href="' +
              m.url +
              '">Watch on YouTube ↗</a><small>' +
              html(m.channel) +
              '</small></div></article>',
          )
          .join('') +
        '</section>',
    )
    .join('\n') +
  `
<script>
const field=document.querySelector('#search'),region=document.querySelector('#area')
function show(){
 let count=0
 for(const section of document.querySelectorAll('section')){
  const name=section.querySelector('h2').textContent
  let any=false
  for(const row of section.querySelectorAll('article')){
   const terms=(name+' '+row.textContent+' '+row.dataset.keywords).toLowerCase()
   const visible=(!region.value||region.value===name)&&field.value.toLowerCase().trim().split(/\\s+/).every(w=>terms.includes(w))
   row.hidden=!visible
   if(visible){any=true;count++}
  }
  section.hidden=!any
 }
 document.querySelector('output').textContent=count===0?'No matches':count+(count===1?' exercise':' exercises')
 window.scrollTo(0,0)
}
field.oninput=region.onchange=show
</script></body></html>`
await mkdir('artifacts', { recursive: true })
await writeFile('artifacts/exercise-guide.html', content)
console.log(
  all.length,
  'exercises in',
  groups.length,
  'regions. Open artifacts/exercise-guide.html',
)
