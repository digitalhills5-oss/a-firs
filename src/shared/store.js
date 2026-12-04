// Data layer shared by leadgen, promo and admin.
// Source of truth: /data/houses.json and /data/plots.json (static files, demo data).
// Admin edits are saved to localStorage (this browser) and can be exported as JSON
// to replace the files in /public/data for everyone. No backend.
//
// Markup contract (text is always present in HTML; JS only refreshes values):
//   data-price="h127"            -> minimal price of the house across finishes ("от 18,4 млн ₽")
//   data-price="h127:turnkey"    -> price of a finish
//   data-price-old="h127:turnkey"-> old (crossed) price; element hidden when empty
//   data-house-field="h127:title|area|description|bedrooms|bathrooms|floors"
//   data-plot="23"               -> element gets data-status="free|reserved|sold"
//   data-plot-field="23:status|landSot|houseArea"
import { CONFIG } from './config.js';

const KEY = CONFIG.storageKeys.data;
let cache = null;

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

export async function loadDefaults() {
  const [houses, plots] = await Promise.all([fetchJson('/data/houses.json'), fetchJson('/data/plots.json')]);
  return { houses, plots };
}

export async function loadData() {
  if (cache) return cache;
  const defaults = await loadDefaults();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  cache = saved && saved.houses && saved.plots ? saved : defaults;
  return cache;
}

export function saveData(data) {
  cache = data;
  localStorage.setItem(KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
  window.dispatchEvent(new CustomEvent('aperviy:data', { detail: data }));
}

export function resetData() {
  localStorage.removeItem(KEY);
  cache = null;
}

export const getHouse = (data, id) => data.houses.houses.find((h) => h.id === id);
export const getPlot = (data, n) => data.plots.plots.find((p) => p.number === Number(n));

export function minPrice(house) {
  const vals = Object.values(house.prices || {}).map((p) => p.price).filter(Boolean);
  return vals.length ? Math.min(...vals) : null;
}

// Plot price: per-plot override, else house price for the finish + paid land above included sotkas.
export function plotPrice(data, plot, finish = 'warm') {
  if (plot.priceOverride) return plot.priceOverride;
  const house = plot.houseId && getHouse(data, plot.houseId);
  if (!house) return null;
  const base = house.prices?.[finish]?.price ?? minPrice(house);
  const extraSot = Math.max(0, (plot.landSot || 0) - (data.houses.landIncludedSot || 7));
  return Math.round(base + extraSot * (data.houses.landExtraPerSot || 0));
}

const nf = new Intl.NumberFormat('ru-RU');
export const formatRub = (v) => (v ? `${nf.format(v)} ₽` : 'Цена по запросу');
export const formatMln = (v) => (v ? `${(v / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн ₽` : 'по запросу');

// Refresh all bound values in the document. Safe to call many times.
export function hydrate(data, root = document) {
  root.querySelectorAll('[data-price]').forEach((el) => {
    const [id, finish] = el.dataset.price.split(':');
    const h = getHouse(data, id);
    if (!h) return;
    const v = finish ? h.prices?.[finish]?.price : minPrice(h);
    el.textContent = (el.dataset.format === 'mln' ? formatMln(v) : formatRub(v));
  });
  root.querySelectorAll('[data-price-old]').forEach((el) => {
    const [id, finish] = el.dataset.priceOld.split(':');
    const v = getHouse(data, id)?.prices?.[finish]?.old;
    el.hidden = !v;
    if (v) el.textContent = el.dataset.format === 'mln' ? formatMln(v) : formatRub(v);
  });
  root.querySelectorAll('[data-house-field]').forEach((el) => {
    const [id, field] = el.dataset.houseField.split(':');
    const v = getHouse(data, id)?.[field];
    if (v !== undefined && v !== '' && v !== null) el.textContent = v;
  });
  root.querySelectorAll('[data-plot]').forEach((el) => {
    const p = getPlot(data, el.dataset.plot);
    if (p) el.dataset.status = p.status;
  });
  root.querySelectorAll('[data-plot-field]').forEach((el) => {
    const [n, field] = el.dataset.plotField.split(':');
    const p = getPlot(data, n);
    if (!p) return;
    el.textContent = field === 'status' ? data.plots.statuses[p.status] : p[field];
  });
}

// Front-end only lead log (imitation of sending). Returns after a fake delay.
export async function submitLead(payload) {
  await new Promise((r) => setTimeout(r, CONFIG.submitDelay));
  const list = JSON.parse(localStorage.getItem(CONFIG.storageKeys.leads) || '[]');
  list.push({ ...payload, at: new Date().toISOString(), to: CONFIG.leadEmail });
  localStorage.setItem(CONFIG.storageKeys.leads, JSON.stringify(list));
  return { ok: true };
}
