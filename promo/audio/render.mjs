#!/usr/bin/env node
// Renders the soundtrack offline from the events the picture render recorded (out/hits-*.json) → out/audio.wav
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { CHROME, FLAGS, serve, setSink } from '../render.mjs'
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../out')
const b = spawnSync('npx', ['vite', 'build', '--config', path.join(HERE, '../vite.config.ts'), '--logLevel', 'warn'], { cwd: path.join(HERE, '../..'), stdio: 'inherit' }); if (b.status) process.exit(1)
const hits = fs.readdirSync(OUT).filter(f => /^hits-\d+\.json$/.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(OUT, f))))
  .filter((h, i, all) => all.findIndex(o => o.take === h.take && o.event === h.event && Math.abs(o.t - h.t) < 1e-6) === i).sort((a, b) => a.t - b.t)
fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(hits, null, 1))
const server = await serve(path.join(HERE, '../dist')), browser = await chromium.launch({ executablePath: CHROME, headless: true, args: FLAGS }), page = await browser.newPage()
page.on('pageerror', e => { console.error(e.message); process.exitCode = 1 })
await page.goto(`http://127.0.0.1:${server.address().port}/audio/index.html`); await page.waitForFunction('window.__ready===true')
const raw = path.join(OUT, 'audio.f32')
setSink(buf => fs.writeFileSync(raw, buf))
await page.evaluate(h => window.__mix(h, '/pcm'), hits); await browser.close(); server.close()
// Static gain to the target loudness, then a transparent peak limiter. No loudness riding: ASMR needs its dynamics.
const src = ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw]
const measure = args => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; const s = r.slice(r.lastIndexOf('Summary')); return { I: +s.match(/I:\s+(-?[\d.]+)/)[1], LRA: +s.match(/LRA:\s+(-?[\d.]+)/)[1], TP: +s.match(/Peak:\s+(-?[\d.]+)/)[1] } }
const first = measure(src), gain = -17 - first.I
spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...src, '-af', `highpass=f=35,volume=${gain}dB,aresample=192000,alimiter=limit=0.794:attack=1.5:release=60:level=disabled,aresample=48000`, '-c:a', 'pcm_s24le', '-ar', '48000', path.join(OUT, 'audio.wav')], { stdio: 'inherit' })
console.log({ events: hits.length, first, gain, final: measure(['-i', path.join(OUT, 'audio.wav')]) })
