// Builds web video from ../media/promo.mp4 (49 s, 1080p):
//  - hero-loop.mp4 / hero-loop.webm : 12 s muted loop for hero blocks (<= ~5 MB)
//  - promo-full.mp4                 : full clip, H.264 + AAC, faststart (play-on-click)
//  - posters (.webp)                : first frame of loop and full clip
// Usage: node scripts/make-video.mjs [startSeconds]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.resolve(ROOT, '..', 'media', 'promo.mp4');
const OUT = path.join(ROOT, 'public', 'video');
const start = process.argv[2] ?? '6';
fs.mkdirSync(OUT, { recursive: true });

const run = (args) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
};

if (!fs.existsSync(SRC)) throw new Error('No source video: ' + SRC);

const loopMp4 = path.join(OUT, 'hero-loop.mp4');
run(['-ss', start, '-t', '12', '-i', SRC, '-an', '-vf', 'scale=1920:-2,fps=30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-maxrate', '3M', '-bufsize', '6M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', loopMp4]);
const loopWebm = path.join(OUT, 'hero-loop.webm');
run(['-ss', start, '-t', '12', '-i', SRC, '-an', '-vf', 'scale=1920:-2,fps=30', '-c:v', 'libvpx-vp9', '-b:v', '2.6M', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', loopWebm]);
const full = path.join(OUT, 'promo-full.mp4');
run(['-i', SRC, '-vf', 'scale=1920:-2', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', full]);

for (const [name, at, file] of [['hero-loop-poster', start, SRC], ['promo-full-poster', '1', SRC]]) {
  const png = path.join(OUT, name + '.png');
  run(['-ss', String(at), '-i', file, '-frames:v', '1', png]);
  await sharp(png).resize({ width: 1920 }).webp({ quality: 78 }).toFile(path.join(OUT, name + '.webp'));
  await sharp(png).resize({ width: 960 }).webp({ quality: 74 }).toFile(path.join(OUT, name + '-960.webp'));
  fs.unlinkSync(png);
}
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024 / 1024).toFixed(2) + ' MB');
