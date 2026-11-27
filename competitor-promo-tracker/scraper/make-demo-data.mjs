// Generates clearly-labelled, made-up demo data so the dashboard has something
// to show before you add real competitors. Brands are fictional.
import { writeFile, mkdir } from 'node:fs/promises';

const DAYS = 120;
const brands = [
  { name: 'Demo Brand A', base: 10, depth: 35, style: 'deep' },
  { name: 'Demo Brand B', base: 0, depth: 25, style: 'always-on' },
  { name: 'Demo Brand C', base: 0, depth: 40, style: 'event-only' },
  { name: 'Demo Brand D', base: 15, depth: 30, style: 'codes' },
];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const end = new Date(); end.setUTCHours(0, 0, 0, 0);
const eventFor = d => {
  const m = d.getUTCMonth() + 1, day = d.getUTCDate();
  if (m === 11 && day >= 17) return 'Black Friday';
  if (m === 12 && day >= 1 && day <= 3) return 'Cyber Monday';
  if (m === 12 && day >= 20) return 'Boxing Day';
  if (m === 9 && day <= 8) return 'Labour Day';
  if (m === 10 && day >= 6 && day <= 14) return 'Fall Sale';
  return null;
};
const snapshots = [];
for (let i = DAYS - 1; i >= 0; i--) {
  const d = new Date(end - i * 864e5); const date = d.toISOString().slice(0, 10); const ev = eventFor(d);
  for (const b of brands) {
    let pct = b.base;
    if (b.style === 'always-on') pct = [15, 20, 20, 25, 15, 20][Math.floor(i / 7) % 6];
    if (ev) pct = b.depth + (ev === 'Black Friday' || ev === 'Cyber Monday' ? 10 : 0) - (b.style === 'always-on' ? 5 : 0);
    else if (b.style === 'event-only') pct = 0;
    else if (b.style !== 'always-on' && Math.floor(i / 5) % 7 === 3) pct = b.base + 10;
    pct = Math.max(0, Math.min(60, pct));
    const onPromo = pct > 0;
    snapshots.push({
      date, name: b.name, url: 'https://example.com', status: 'ok', onPromo, maxDiscount: pct, advertisedMax: pct,
      maxDollarOff: onPromo && b.style === 'deep' ? pct * 10 : 0,
      headline: onPromo ? `${ev ? ev + ': ' : ''}${b.style === 'always-on' ? 'Save' : 'Up to'} ${pct}% off${b.style === 'deep' ? ' sitewide' : ''}` : '',
      codes: onPromo && b.style === 'codes' ? [`SAVE${pct}`] : [], events: ev && onPromo ? [ev] : [],
      perks: onPromo && b.style === 'deep' ? ['Free gift'] : onPromo && b.style === 'event-only' ? ['Bundle deal'] : [],
      urgency: !!ev && onPromo, platform: 'Demo', onSaleShare: onPromo ? Math.round(pct * 1.4) : 0, avgDiscount: onPromo ? Math.round(pct * 0.7) : 0,
      ...(i === 0 ? { topDeals: onPromo ? [{ title: 'Demo product', price: 100 - pct, compare: 100, pct }] : [] } : {}),
    });
  }
}
await mkdir(new URL('../public/data/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/data/demo.json', import.meta.url), JSON.stringify({ updatedAt: new Date().toISOString(), demo: true, snapshots }, null, 1));
console.log(`Wrote ${snapshots.length} demo snapshots.`);
