// Converts source photos from ../media into responsive .webp files in public/img
// and writes data/media.json (manifest used by pages and the admin panel).
// Sources are only read. Re-running skips files that already exist (idempotent).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const MEDIA = path.resolve(ROOT, '..', 'media');
const OUT = path.join(ROOT, 'public', 'img');
const QUALITY = 80;

const TR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
const slug = (s) => s.toLowerCase().split('').map((c) => TR[c] ?? c).join('')
  .replace(/\.(jpe?g|png|webp)$/i, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// House folders: source folder name -> public id. The 160 m2 folder holds the 150 m2 house.
const HOUSES = [
  { dir: '127 кв.м', id: 'h127', area: 127 },
  { dir: '133 кв.м', id: 'h133', area: 133 },
  { dir: '135 кв.м', id: 'h135', area: 135 },
  { dir: '160 кв.м', id: 'h150', area: 150 },
  { dir: '180 кв.м', id: 'h180', area: 180 },
];

const isImg = (f) => /\.(jpe?g|png)$/i.test(f);
const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(isImg).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true })) : []);

// Prefer a .jpg twin when both .jpg and .png exist with the same base name (huge PNG renders).
const dedupe = (files) => {
  const seen = new Map();
  for (const f of files) {
    const base = f.replace(/\.(jpe?g|png)$/i, '');
    if (!seen.has(base) || /\.jpe?g$/i.test(f)) seen.set(base, f);
  }
  return [...seen.values()];
};

async function convert(src, outDir, name, widths, { alpha = false, quality = QUALITY } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const meta = await sharp(src).metadata();
  const srcW = meta.width;
  const ratio = meta.height / meta.width;
  const ws = [...new Set(widths.map((w) => Math.min(w, srcW)))].sort((a, b) => a - b);
  const files = [];
  for (const w of ws) {
    const file = `${name}-${w}.webp`;
    const out = path.join(outDir, file);
    if (!fs.existsSync(out)) {
      await sharp(src).rotate().resize({ width: w, withoutEnlargement: true })
        .webp({ quality, alphaQuality: alpha ? 90 : 100, effort: 5, smartSubsample: true })
        .toFile(out);
    }
    files.push({ w, src: '/' + path.relative(path.join(ROOT, 'public'), out).replace(/\\/g, '/') });
  }
  return { w: srcW, h: meta.height, ratio: +ratio.toFixed(4), sizes: files };
}

const PHOTO = [640, 1280, 1920];
const HERO = [640, 1280, 1920, 2400];
const PLAN = [800, 1600, 2200];

const manifest = { generated: new Date().toISOString(), houses: {}, village: {}, interiors: {}, misc: {} };

async function group(srcDir, outDir, widths, opts = {}) {
  const res = [];
  for (const f of dedupe(list(srcDir))) {
    const name = slug(f) || 'img';
    const item = await convert(path.join(srcDir, f), outDir, name, widths, opts);
    res.push({ id: name, source: path.relative(MEDIA, path.join(srcDir, f)).replace(/\\/g, '/'), ...item });
    process.stdout.write('.');
  }
  return res;
}

for (const h of HOUSES) {
  const base = path.join(MEDIA, 'Объекты', h.dir);
  if (!fs.existsSync(base)) { manifest.houses[h.id] = { available: false }; continue; }
  const o = path.join(OUT, 'houses', h.id);
  manifest.houses[h.id] = {
    available: true,
    area: h.area,
    sourceDir: h.dir,
    renders: await group(path.join(base, 'Рендеры'), path.join(o, 'renders'), PHOTO),
    photos: await group(path.join(base, 'Фото'), path.join(o, 'photos'), PHOTO),
    plans: await group(path.join(base, 'Планировка'), path.join(o, 'plans'), PLAN, { alpha: true, quality: 86 }),
  };
  console.log(` ${h.id}`);
}

manifest.village.renders = await group(path.join(MEDIA, 'Поселок', 'Рендеры'), path.join(OUT, 'village', 'renders'), HERO);
console.log(' village renders');
for (const season of ['Лето', 'Зима', 'Осень']) {
  const dir = path.join(MEDIA, 'Поселок', 'Фотографии', season);
  if (!fs.existsSync(dir)) continue;
  manifest.village[slug(season)] = await group(dir, path.join(OUT, 'village', slug(season)), HERO);
  console.log(' ' + season);
}
manifest.interiors.renders = await group(path.join(MEDIA, 'Отделки', 'Рендеры'), path.join(OUT, 'interiors', 'renders'), PHOTO);
manifest.interiors.photos = await group(path.join(MEDIA, 'Отделки', 'Фотографии'), path.join(OUT, 'interiors', 'photos'), PHOTO);
console.log(' interiors');

const genplan = path.join(MEDIA, 'Генплан 01.12.26.jpg');
if (fs.existsSync(genplan)) manifest.misc.genplan = await convert(genplan, path.join(OUT, 'misc'), 'genplan-2026-12-01', [1280, 2500]);
const brand = path.join(MEDIA, 'brand-colors.png');
if (fs.existsSync(brand)) manifest.misc.brand = await convert(brand, path.join(OUT, 'misc'), 'brand-moodboard', [1264]);

fs.mkdirSync(path.join(ROOT, 'public', 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public', 'data', 'media.json'), JSON.stringify(manifest, null, 2));
console.log('\nmanifest: public/data/media.json');
