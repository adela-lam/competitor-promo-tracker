// Daily scraper: checks every site in competitors.txt and appends a snapshot
// to public/data/history.json. Run by GitHub Actions (see .github/workflows).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { checkSite } from '../lib/extract.mjs';

const ROOT = new URL('..', import.meta.url);
const HISTORY = new URL('public/data/history.json', ROOT);
const KEEP_DAYS = 400;

// competitors.txt: one "Brand name, https://link" per line; lines starting with # are ignored
const competitors = (await readFile(new URL('competitors.txt', ROOT), 'utf8'))
  .split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))
  .map(l => {
    const m = l.match(/^(.*?)[,|]\s*((?:https?:\/\/)?[^\s,]+\.[^\s,]+)\s*$/);
    return m ? { name: m[1].trim() || null, url: m[2] } : { name: null, url: l };
  })
  .map(c => ({ ...c, name: c.name || new URL(/^https?:/.test(c.url) ? c.url : 'https://' + c.url).hostname.replace(/^www\./, '') }));
let history = { updatedAt: null, snapshots: [] };
try { history = JSON.parse(await readFile(HISTORY, 'utf8')); } catch { /* first run */ }

const today = new Date().toISOString().slice(0, 10);
const results = [];
for (const c of competitors) {
  if (!c.url) continue;
  process.stdout.write(`Checking ${c.name || c.url} ... `);
  try {
    const r = await checkSite(c.url, { name: c.name });
    results.push(r);
    console.log(r.status, r.onPromo ? `on promo, max ${r.maxDiscount}%` : '');
  } catch (e) { console.log('failed:', e.message); results.push({ name: c.name, url: c.url, status: 'error', note: e.message, checkedAt: new Date().toISOString() }); }
  await new Promise(r => setTimeout(r, 2000)); // be polite between sites
}

// one snapshot per competitor per day (re-runs replace the same day)
const compact = r => ({
  date: today, name: r.name, url: r.url, status: r.status, note: r.note,
  onPromo: !!r.onPromo, maxDiscount: r.maxDiscount || 0, advertisedMax: r.advertisedMax || 0, maxDollarOff: r.maxDollarOff || 0,
  headline: r.headline || '', codes: r.codes || [], events: r.events || [], perks: r.perks || [], urgency: !!r.urgency,
  platform: r.platform, onSaleShare: r.catalogue?.onSaleShare ?? null, avgDiscount: r.catalogue?.avgDiscount ?? null,
  topDeals: r.catalogue?.topDeals || [],
});
const names = new Set(results.map(r => r.name));
const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
history.snapshots = history.snapshots
  .filter(s => s.date >= cutoff && !(s.date === today && names.has(s.name)))
  .map(({ topDeals, ...s }) => s) // keep top deals only on the latest snapshot to keep the file small
  .concat(results.map(compact));
history.updatedAt = new Date().toISOString();

await mkdir(new URL('public/data/', ROOT), { recursive: true });
await writeFile(HISTORY, JSON.stringify(history, null, 1));
console.log(`Saved ${results.length} snapshots for ${today}.`);
