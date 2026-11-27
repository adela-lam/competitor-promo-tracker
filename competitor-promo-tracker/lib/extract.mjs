// Promo signal extractor shared by the daily scraper and the on-demand API.
// Reads only public pages, identifies itself honestly and respects robots.txt.
import * as cheerio from 'cheerio';

const env = typeof process !== 'undefined' ? process.env : {};
const REPO = env.GITHUB_REPOSITORY
  || (env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : '');
export const USER_AGENT = `PromoTrackerBot/1.0 (${REPO ? `+https://github.com/${REPO}; ` : ''}open-source portfolio project)`;

const EVENT_WORDS = [
  'black friday', 'cyber monday', 'boxing day', 'boxing week', 'memorial day', 'labor day', 'labour day',
  "presidents' day", 'presidents day', 'fourth of july', '4th of july', 'canada day', 'victoria day',
  'prime day', 'singles day', 'new year', 'spring sale', 'summer sale', 'fall sale', 'winter sale',
  'holiday sale', 'anniversary sale', 'clearance', 'flash sale', 'mother\'s day', 'father\'s day',
  'back to school', 'friends & family', 'friends and family', 'semi-annual', 'end of season',
];
const PERK_PATTERNS = [
  ['Free gift', /free\s+(?:gift|bonus|bundle|tote|sample|mini)/i],
  ['Buy one, get one', /\bbogo\b|buy\s+(?:one|1)\s*,?\s*get\s+(?:one|1)/i],
  ['Bundle deal', /\bbundle(?:\s+and|\s+&)?\s+save\b|save\s+(?:more\s+)?(?:with|on)\s+(?:a\s+)?bundles?/i],
  ['Free shipping', /free\s+(?:shipping|delivery)/i],
  ['Gift with purchase', /gift\s+with\s+purchase|\bgwp\b/i],
  ['Financing offer', /0\s?%\s+(?:apr|financing|interest)/i],
];
const URGENCY = /\b(?:ends?\s+(?:today|tonight|soon|sunday|monday|in)|last\s+chance|today\s+only|limited[-\s]time|final\s+(?:days|hours)|while\s+supplies\s+last|ends\s+\w+\s+\d{1,2})/i;

function clean(s) { return s.replace(/\s+/g, ' ').trim(); }

// --- robots.txt -----------------------------------------------------------
export function parseRobots(txt) {
  // Returns disallow rules for "*" and for our bot name.
  const groups = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const [k, ...rest] = line.split(':'); const key = k.trim().toLowerCase(); const val = rest.join(':').trim();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
    } else if (cur && (key === 'disallow' || key === 'allow')) cur.rules.push({ allow: key === 'allow', path: val });
  }
  const mine = groups.filter(g => g.agents.some(a => a.includes('promotrackerbot')));
  return (mine.length ? mine : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.rules);
}
export function robotsAllows(rules, path) {
  let best = null;
  for (const r of rules) {
    if (!r.path) continue; // empty Disallow = allow all
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

async function get(url, fetchImpl, timeoutMs, accept = 'text/html') {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT, accept }, redirect: 'follow', signal: ctl.signal });
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 6_000_000) throw new Error('Page too large');
    const text = await res.text();
    return { ok: res.ok, status: res.status, text: text.slice(0, 6_000_000), finalUrl: res.url || url };
  } finally { clearTimeout(t); }
}

// --- text signals ---------------------------------------------------------
export function textSignals(text) {
  const pct = [];
  const pctRe = /(?:up\s+to\s+|save\s+(?:up\s+to\s+)?|extra\s+|take\s+)?(\d{1,2})\s?%\s*(?:off|savings|discount)|save\s+(?:up\s+to\s+)?(\d{1,2})\s?%/gi;
  let m; while ((m = pctRe.exec(text))) { const v = Number(m[1] || m[2]); if (v >= 5 && v <= 90) pct.push(v); }
  const dollars = [];
  const dRe = /(?:save\s+(?:up\s+to\s+)?\$\s?([\d,]{2,5})|\$\s?([\d,]{2,5})\s+off)/gi;
  while ((m = dRe.exec(text))) { const v = Number((m[1] || m[2]).replace(/,/g, '')); if (v >= 10 && v <= 5000) dollars.push(v); }
  const codes = new Set();
  const cRe = /(?:promo\s+code|discount\s+code|coupon\s+code|use\s+code|with\s+code|code)\s*[:\-]?\s*["“']?([A-Z0-9]{4,16})\b/g;
  while ((m = cRe.exec(text))) if (/[A-Z]/.test(m[1]) && !/^(HTML|HTTP|JSON|NULL)$/.test(m[1])) codes.add(m[1]);
  const lower = text.toLowerCase();
  const events = [...new Set(EVENT_WORDS.filter(w => lower.includes(w)).map(w => w.replace(/\b\w/g, c => c.toUpperCase())))];
  const perks = PERK_PATTERNS.filter(([, re]) => re.test(text)).map(([n]) => n);
  return { pct, dollars, codes: [...codes].slice(0, 5), events, perks, urgency: URGENCY.test(text) };
}

function headlineSentences($) {
  const sel = ['[class*="announcement"]', '[id*="announcement"]', '[class*="promo"]', '[class*="banner"]',
    '[class*="hero"]', '[class*="sale"]', 'header', 'h1', 'h2', 'h3', 'marquee'];
  const out = [];
  for (const s of sel) $(s).each((_, el) => {
    const t = clean($(el).text());
    if (t && t.length <= 200 && /(%|\$|\bsale\b|\bsave\b|\boff\b|\bfree\b|\bbogo\b|\bdeal\b)/i.test(t)) out.push(t);
  });
  // de-duplicate, prefer shorter, keep the most specific
  return [...new Set(out)].sort((a, b) => a.length - b.length).filter((t, i, arr) => !arr.slice(0, i).some(p => t.includes(p) && t.length > p.length + 40)).slice(0, 6);
}

// --- Shopify catalogue (many DTC brands expose /products.json) ------------
async function shopifyCatalogue(origin, fetchImpl, timeoutMs, rules) {
  if (!robotsAllows(rules, '/products.json')) return null;
  try {
    const r = await get(`${origin}/products.json?limit=250`, fetchImpl, timeoutMs, 'application/json');
    if (!r.ok) return null;
    const json = JSON.parse(r.text); if (!Array.isArray(json.products)) return null;
    const items = [];
    for (const p of json.products) {
      const v = (p.variants || []).find(x => x.available !== false) || (p.variants || [])[0]; if (!v) continue;
      const price = Number(v.price), compare = Number(v.compare_at_price || 0);
      const pct = compare > price && price > 0 ? Math.round((1 - price / compare) * 100) : 0;
      items.push({ title: p.title, price, compare, pct, type: p.product_type || '' });
    }
    if (!items.length) return null;
    const onSale = items.filter(i => i.pct > 0);
    return {
      products: items.length,
      onSaleShare: Math.round((onSale.length / items.length) * 100),
      avgDiscount: onSale.length ? Math.round(onSale.reduce((s, i) => s + i.pct, 0) / onSale.length) : 0,
      maxDiscount: onSale.reduce((m, i) => Math.max(m, i.pct), 0),
      topDeals: onSale.sort((a, b) => b.pct - a.pct).slice(0, 5).map(({ title, price, compare, pct }) => ({ title, price, compare, pct })),
    };
  } catch { return null; }
}

// --- main -----------------------------------------------------------------
export async function checkSite(inputUrl, { fetchImpl = fetch, timeoutMs = 12000, name } = {}) {
  const url = new URL(/^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`);
  if (!/^https?:$/.test(url.protocol)) throw new Error('Only http(s) links are supported');
  const origin = url.origin;
  const base = { name: name || url.hostname.replace(/^www\./, ''), url: url.href, checkedAt: new Date().toISOString() };

  let rules = [];
  try { const r = await get(`${origin}/robots.txt`, fetchImpl, timeoutMs, 'text/plain'); if (r.ok) rules = parseRobots(r.text); } catch { /* no robots = allowed */ }
  if (!robotsAllows(rules, url.pathname || '/')) return { ...base, status: 'blocked', note: 'This page asks bots not to visit it (robots.txt), so it was skipped.' };

  let page;
  try { page = await get(url.href, fetchImpl, timeoutMs); }
  catch (e) { return { ...base, status: 'error', note: e.name === 'AbortError' ? 'The site took too long to respond.' : 'The site could not be reached.' }; }
  if (!page.ok) return { ...base, status: 'error', note: `The site answered with HTTP ${page.status} (it may block automated visits).` };

  const $ = cheerio.load(page.text);
  const title = clean($('title').first().text()).slice(0, 140);
  const isShopify = /cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(page.text);
  $('script,style,noscript,svg,template,iframe').remove();
  const bodyText = clean($('body').text());
  const headlines = headlineSentences($);
  const sig = textSignals(headlines.join(' . ') + ' . ' + bodyText);
  const catalogue = isShopify ? await shopifyCatalogue(origin, fetchImpl, timeoutMs, rules) : null;

  const maxFromText = sig.pct.length ? Math.max(...sig.pct) : 0;
  const maxDiscount = Math.max(maxFromText, catalogue?.maxDiscount || 0);
  const onPromo = maxDiscount > 0 || sig.dollars.length > 0 || sig.codes.length > 0 || sig.perks.some(p => p !== 'Free shipping' && p !== 'Financing offer') || sig.events.length > 0 && /sale/i.test(headlines.join(' '));
  const headline = (headlines.find(h => /\d\s?%\s*off|save\s+(?:up\s+to\s+)?\d{1,2}\s?%/i.test(h))
    || headlines.find(h => /\d\s?%/.test(h))
    || headlines.find(h => /save\s+\$|\$\s?\d+\s+off/i.test(h))
    || headlines.find(h => /\bsale\b/i.test(h)) || headlines[0] || '').replace(/\*br\*/gi, ' ').replace(/\b(\d{1,2})\s+\1\s?%/g, '$1%').slice(0, 160);

  return {
    ...base,
    status: 'ok', title, platform: isShopify ? 'Shopify' : 'Other',
    onPromo, headline, maxDiscount, advertisedMax: maxFromText,
    maxDollarOff: sig.dollars.length ? Math.max(...sig.dollars) : 0,
    codes: sig.codes, events: sig.events, perks: sig.perks, urgency: sig.urgency,
    catalogue,
  };
}
