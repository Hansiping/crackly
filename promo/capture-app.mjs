#!/usr/bin/env node
// Films the REAL app (production build of the repo, untouched) with real taps and keystrokes on a stepped clock.
// Output: out/app/000.png … and meta.json. Nothing in the interface is redrawn or mocked.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { CHROME, FLAGS, serve } from './render.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, 'out/app'), ROOT = path.join(HERE, '..')
const cues = JSON.parse(fs.readFileSync(path.join(HERE, 'cues.json'))), A = cues.app, FPS = cues.fps
if (spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' }).status) throw new Error('app build failed')
fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true })
// A 4:5 viewport shows the whole interface at once. The film crops the header and puts its caption there.
const VW = 472, VH = 540, DPR = 3, SCALE = cues.width / VW, FORM = 186
const server = await serve(path.join(ROOT, 'dist')), browser = await chromium.launch({ executablePath: CHROME, headless: true, args: FLAGS })
const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, locale: 'en-US', serviceWorkers: 'block' })
await context.addInitScript(() => {
  // The engine picks its quality from the device: present a normal phone, and seed its shards.
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
  let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
})
const page = await context.newPage()
page.on('pageerror', e => { throw e })
await page.clock.install({ time: new Date('2026-01-05T07:00:00Z') })
await page.goto(`http://127.0.0.1:${server.address().port}/`)
// The app asks for Georgia. This machine has none, so give it the metric-compatible open font Gelasio.
const face = n => fs.readFileSync(path.join(HERE, `node_modules/@fontsource/gelasio/files/gelasio-latin-${n}.woff2`)).toString('base64')
await page.addStyleTag({ content: `@font-face{font-family:Georgia;font-weight:700 800;font-style:normal;src:url(data:font/woff2;base64,${face('700-normal')})}@font-face{font-family:Georgia;font-weight:700 800;font-style:italic;src:url(data:font/woff2;base64,${face('700-italic')})}input{caret-color:#aa2650}` })
await page.evaluate(() => Promise.all([document.fonts.load('700 40px Georgia'), document.fonts.load('italic 700 40px Georgia')]))
await page.waitForSelector('.stage canvas'); await page.waitForTimeout(500)
await page.clock.pauseAt(new Date('2026-01-05T07:00:10Z'))
const box = async sel => { const b = await page.locator(sel).boundingBox(); return { x: b.x * SCALE, y: b.y * SCALE, w: b.width * SCALE, h: b.height * SCALE } }
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
const frame = t => Math.round((t - A.from) * FPS), last = frame(A.to), input = page.locator('form input'), taps = [], seen = {}
let typed = 0, stage
await page.evaluate(() => scrollTo(0, 9999)); await page.clock.runFor(100)
const topPx = FORM - (await box('form')).y // header cropped: the form starts right below the caption
for (let f = 0; f <= last; f++) {
  const t = A.from + f / FPS
  if (f === frame(A.tapBerry)) { const b = page.getByRole('button', { name: 'Berry', exact: true }); taps.push({ t, ...mid(await box('nav button:nth-child(4)')) }); await b.tap() }
  if (f === frame(A.focus)) { taps.push({ t, ...mid(await box('form input')) }); await input.tap() }
  const want = Math.round(A.text.length * Math.min(1, Math.max(0, (t - A.type[0]) / (A.type[1] - A.type[0]))))
  while (typed < want) await page.keyboard.type(A.text[typed++])
  if (f === frame(A.tapPrint) - 2) seen.button = await page.locator('form button[type=submit]').innerText()
  if (f === frame(A.tapPrint)) { taps.push({ t, ...mid(await box('form button[type=submit]')) }); await page.locator('form button[type=submit]').tap() }
  await page.clock.runFor(Math.round((f + 1) * 1000 / FPS) - Math.round(f * 1000 / FPS))
  await page.screenshot({ path: path.join(DIR, String(f).padStart(3, '0') + '.png'), animations: 'allow', caret: 'initial' })
}
stage = await box('.stage')
seen.status = await page.locator('.actions p').innerText(); seen.input = await input.inputValue(); seen.model = await page.locator('main').getAttribute('data-look')
const shift = o => ({ ...o, y: o.y + topPx })
fs.writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify({ frames: last + 1, from: A.from, top: topPx, width: VW * SCALE, height: VH * SCALE, stage: shift(stage), taps: taps.map(shift), seen }, null, 1))
console.log(seen, shift(stage)); await browser.close(); server.close()
if (seen.button !== 'Print on Berry' || seen.model !== 'strawberry' || seen.input !== A.text) throw new Error('the app did not behave as scripted')
