#!/usr/bin/env node
// Deterministic frame-by-frame renderer. Approach after harness/render.mjs of mg-styles-15 (MIT, see README): the page
// exposes window.renderAt(t); this script asks for every frame and pipes raw pixels into ffmpeg.
//   node render.mjs                         full film, one lossless file per part, then joined → out/picture.mkv
//   node render.mjs --stills 0.5,2.3        PNG stills → out/stills/
//   options: --samples 8 (lens and shutter samples per frame)  --from 0 --to 15  --out file.mkv  --step 1  --nobuild
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out')
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1] }
const cues = JSON.parse(fs.readFileSync(path.join(HERE, 'cues.json')))
const { width: W, height: H, fps: FPS } = cues
export const CHROME = process.env.CRACKLY_CHROME || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium/chrome-linux/chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p))
export const FLAGS = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text']
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp', '.svg': 'image/svg+xml' }

let sink
export const setSink = f => { sink = f }
export function serve(root) {
  return new Promise(done => {
    const s = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x').pathname
      if (req.method === 'POST') { const parts = []; req.on('data', b => parts.push(b)); req.on('end', async () => { await sink(Buffer.concat(parts)); res.end('ok') }); return }
      const file = u.startsWith('/app/') ? path.join(OUT, u) : path.join(root, u === '/' ? 'index.html' : u)
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end() }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(res)
    }).listen(0, '127.0.0.1', () => done(s))
  })
}
async function main() {
  if (!opt('nobuild')) { const b = spawnSync('npx', ['vite', 'build', '--config', path.join(HERE, 'vite.config.ts'), '--logLevel', 'warn'], { cwd: path.join(HERE, '..'), stdio: 'inherit' }); if (b.status) process.exit(1) }
  const server = await serve(path.join(HERE, 'dist'))
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: FLAGS })
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  page.on('pageerror', e => { console.error('[page]', e.message); process.exitCode = 1 })
  page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()) })
  await page.goto(`http://127.0.0.1:${server.address().port}/?samples=${opt('samples', 8)}`)
  await page.waitForFunction('window.__ready===true', null, { timeout: 60000 })
  const shoot = t => page.evaluate(async t => { await window.renderAt(t); await window.__send('/frame') }, t)
  const encode = (args) => { const p = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); return { p, done: new Promise((y, n) => p.on('close', c => c ? n(new Error('ffmpeg ' + c)) : y())) } }
  const stills = opt('stills')
  if (stills) {
    fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true })
    for (const t of String(stills).split(',').map(Number)) {
      const e = encode(['-frames:v', '1', path.join(OUT, 'stills', t.toFixed(3) + '.png')]), at = Date.now()
      sink = b => { e.p.stdin.end(b) }
      await shoot(t); await e.done; console.log(t, Date.now() - at + 'ms')
    }
  } else {
    const a = Math.round(+opt('from', 0) * FPS), b = Math.round(+opt('to', cues.duration) * FPS), step = +opt('step', 1), out = path.resolve(opt('out', path.join(OUT, 'picture.mkv'))), tmp = out.replace(/\.mkv$/, '.part.mkv')
    const e = encode(['-c:v', 'ffv1', '-level', '3', '-g', '1', '-pix_fmt', 'bgr0', tmp])
    sink = buf => new Promise(ok => { let left = step; const w = () => left-- ? e.p.stdin.write(buf, w) : ok(); w() })
    const at = Date.now()
    for (let f = a; f < b; f += step) { await shoot(f / FPS); if ((f - a) % 15 === 0) console.log(`frame ${f}/${b}  ${((Date.now() - at) / 1000).toFixed(0)}s`) }
    e.p.stdin.end(); await e.done; fs.renameSync(tmp, out)
    const file = path.join(OUT, `hits-${a}.json`); fs.writeFileSync(file, JSON.stringify(await page.evaluate(() => window.__hits()), null, 1))
    console.log('wrote', out, file)
  }
  await browser.close(); server.close()
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
