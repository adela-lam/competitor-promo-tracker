// On-demand check: GET /api/check?url=https://example.com
// Vercel serverless function. Guards against abuse: public http(s) hosts only,
// short timeout, and a small per-instance rate limit.
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { checkSite } from '../lib/extract.mjs';

const hits = new Map(); // ip -> [timestamps]
const LIMIT = 10, WINDOW_MS = 10 * 60 * 1000;

function isPrivate(ip) {
  if (net.isIPv6(ip)) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:') && isPrivate(ip.slice(7));
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

export default async function handler(req, res) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'anon';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return res.status(429).json({ error: 'Too many checks. Try again in a few minutes.' });
  hits.set(ip, [...recent, now]);

  let target;
  try { target = new URL(/^https?:\/\//i.test(req.query.url || '') ? req.query.url : `https://${req.query.url || ''}`); }
  catch { return res.status(400).json({ error: 'That doesn\'t look like a website link.' }); }
  if (!/^https?:$/.test(target.protocol) || !target.hostname.includes('.')) return res.status(400).json({ error: 'Please paste a full website link, like https://brand.com' });
  try {
    const { address } = await lookup(target.hostname);
    if (isPrivate(address)) return res.status(400).json({ error: 'Only public websites can be checked.' });
  } catch { return res.status(400).json({ error: 'That website could not be found.' }); }

  try {
    const result = await checkSite(target.href, { timeoutMs: 9000 });
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(result);
  } catch (e) {
    return res.status(500).json({ error: 'Something went wrong while checking that site.' });
  }
}
