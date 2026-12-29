#!/usr/bin/env node
// Joins out/p*.mkv (or out/picture.mkv), adds out/audio.wav, writes the deliverables and checks them → out/deliver/
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out'), DIR = path.join(OUT, 'deliver')
fs.mkdirSync(DIR, { recursive: true })
const run = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: OUT }); if (r.status) throw new Error(r.stderr); return r.stdout + r.stderr }
const parts = fs.readdirSync(OUT).filter(f => /^p\d\w*\.mkv$/.test(f)).sort()
fs.writeFileSync(path.join(OUT, 'parts.txt'), (parts.length ? parts : ['picture.mkv']).map(f => `file '${f}'\n`).join(''))
const input = ['-f', 'concat', '-safe', '0', '-i', 'parts.txt'], audio = ['-i', 'audio.wav']
const colour = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'], to709 = 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+lanczos'
const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-tune', 'grain', '-g', '30', '-r', '30', ...colour]
const film = path.join(DIR, 'Crackly-Promo-15s.mp4'), rate = ['-b:v', '14M', '-maxrate', '18M', '-bufsize', '24M', '-passlogfile', path.join(OUT, 'x264')]
run('ffmpeg', ['-y', ...input, '-vf', to709 + ',format=yuv420p', ...x264, ...rate, '-pass', '1', '-an', '-f', 'null', '-'])
run('ffmpeg', ['-y', ...input, ...audio, '-map', '0:v', '-map', '1:a', '-vf', to709 + ',format=yuv420p', ...x264, ...rate, '-pass', '2', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-frames:v', '450', '-t', '15', '-movflags', '+faststart', film])
run('ffmpeg', ['-y', '-i', film, '-vf', 'scale=576:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p', ...colour, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path.join(DIR, 'Crackly-Promo-Preview.mp4')])
const cover = 14.7
run('ffmpeg', ['-y', ...input, '-vf', `select='eq(n,${cover * 30})'`, '-frames:v', '1', '-update', '1', path.join(DIR, 'Crackly-Cover.png')])
const times = [0, .3, 1.1, 1.8, 2.3, 2.6, 3.1, 3.5, 3.87, 4.1, 4.7, 5.2, 5.6, 6, 6.65, 7.2, 7.9, 8.3, 8.6, 9.2, 9.7, 10.2, 10.45, 10.8, 11.1, 11.5, 12.1, 12.4, 12.8, 14.7].map(t => Math.round(t * 30))
const n = times.map(f => `eq(n,${f})`).join('+')
// From the RGB master, so the JPEG gets its own correct colour matrix.
run('ffmpeg', ['-y', ...input, '-vf', `drawtext=text='%{pts\\:hms}':x=16:y=h-th-16:fontsize=44:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=10,select='${n}',scale=360:-1,tile=6x5:padding=8:margin=8:color=white`, '-frames:v', '1', '-q:v', '2', path.join(DIR, 'Crackly-Contact-Sheet.jpg')])
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,nb_read_frames,duration,sample_rate,channels,bit_rate,color_space', '-of', 'json', film]).trim())
const black = run('ffmpeg', ['-i', film, '-vf', 'blackdetect=d=0.01:pix_th=0.1,freezedetect=n=-60dB:d=0.4', '-an', '-f', 'null', '-']).split('\n').filter(l => /black_start|freeze_start/.test(l))
const head = fs.readFileSync(film).subarray(0, 4e5).toString('latin1'), loud = run('ffmpeg', ['-nostats', '-i', film, '-af', 'ebur128=peak=true', '-vn', '-f', 'null', '-'])
console.log(JSON.stringify({ probe, faststart: head.indexOf('moov') > 0 && head.indexOf('moov') < 100, blackOrFrozen: black, loudness: loud.slice(loud.lastIndexOf('Summary')).replace(/\s+/g, ' ') }, null, 1))
