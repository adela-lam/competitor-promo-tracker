(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
  const HEAT = ['--h0', '--h1', '--h2', '--h3', '--h4', '--h5'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
  const tip = $('#tip');
  let data = [], names = [], colorOf = {}, hidden = new Set(), range = '90', isDemo = false;

  // GitHub link points at this repo when deployed from GitHub via Vercel
  fetch('/api/repo').then(r => r.ok ? r.json() : null).then(j => { if (j && j.url) $('#gh-link').href = j.url; }).catch(() => {});

  const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const heat = p => (p <= 0 ? HEAT[0] : p < 15 ? HEAT[1] : p < 25 ? HEAT[2] : p < 35 ? HEAT[3] : p < 45 ? HEAT[4] : HEAT[5]);

  function showTip(html, x, y) {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 14;
    tip.style.left = Math.max(8, left) + 'px'; tip.style.top = Math.max(8, top) + 'px';
  }
  const hideTip = () => { tip.hidden = true; };

  async function load() {
    let hist = { snapshots: [] };
    try { hist = await (await fetch('/data/history.json', { cache: 'no-store' })).json(); } catch {}
    if (!hist.snapshots || !hist.snapshots.length) {
      hist = await (await fetch('/data/demo.json')).json(); isDemo = true;
    }
    $('#demo-banner').hidden = !isDemo;
    data = hist.snapshots.filter(s => s.status === 'ok' || s.status === 'blocked' || s.status === 'error');
    names = [...new Set(data.map(s => s.name))];
    names.forEach((n, i) => { colorOf[n] = SERIES[i % SERIES.length]; });
    if (hist.updatedAt) $('#updated').textContent = 'Last checked ' + new Date(hist.updatedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
    render();
  }

  function inRange() {
    const dates = [...new Set(data.map(s => s.date))].sort();
    if (range === 'all') return dates;
    return dates.slice(-Number(range));
  }

  function render() { renderKpis(); renderLegend(); renderTrend(); renderCalendar(); renderTable(); }

  function latestByName() {
    const m = {}; for (const s of data) if (!m[s.name] || s.date > m[s.name].date) m[s.name] = s; return m;
  }

  function renderKpis() {
    const latest = Object.values(latestByName());
    const on = latest.filter(s => s.onPromo);
    const deepest = latest.reduce((a, s) => (s.maxDiscount > (a?.maxDiscount || 0) ? s : a), null);
    const dates = inRange(); const set = new Set(dates);
    const rows = data.filter(s => set.has(s.date) && s.status === 'ok');
    const promoDays = rows.filter(s => s.onPromo).length;
    const share = rows.length ? Math.round((promoDays / rows.length) * 100) : 0;
    const label = range === 'all' ? 'all history' : `last ${range} days`;
    $('#kpis').innerHTML = [
      [names.length, 'Brands tracked', isDemo ? 'Demo brands' : `Daily since ${fmtDate([...new Set(data.map(s => s.date))].sort()[0])}`],
      [`${on.length}/${latest.length}`, 'On promo today', on.length ? on.map(s => s.name).slice(0, 3).join(', ') : 'Nobody is running a sale'],
      [deepest ? deepest.maxDiscount + '%' : '0%', 'Deepest offer today', deepest ? deepest.name : 'No discounts found'],
      [share + '%', 'Days on promo', `Share of competitor-days on sale, ${label}`],
    ].map(([b, l, s]) => `<div class="kpi"><b>${esc(b)}</b><div class="k-l">${esc(l)}</div><div class="k-s">${esc(s)}</div></div>`).join('');
  }

  function renderLegend() {
    $('#legend').innerHTML = names.map(n => `<button type="button" data-n="${esc(n)}" class="${hidden.has(n) ? 'off' : ''}" aria-pressed="${!hidden.has(n)}"><i style="background:${colorOf[n]}"></i>${esc(n)}</button>`).join('');
    $('#legend').querySelectorAll('button').forEach(b => b.onclick = () => { const n = b.dataset.n; hidden.has(n) ? hidden.delete(n) : hidden.add(n); renderLegend(); renderTrend(); });
  }

  function renderTrend() {
    const el = $('#trend'); const dates = inRange();
    if (!dates.length) { el.innerHTML = '<p class="empty">No history yet. It appears after the first daily check.</p>'; return; }
    const W = Math.max(320, el.clientWidth || 900), H = W < 560 ? 240 : 300, m = { t: 12, r: W < 560 ? 12 : 110, b: 28, l: 38 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const shown = names.filter(n => !hidden.has(n));
    const byKey = {}; for (const s of data) byKey[s.name + '|' + s.date] = s;
    const maxV = Math.max(10, ...data.filter(s => dates.includes(s.date) && shown.includes(s.name)).map(s => s.maxDiscount || 0));
    const yMax = Math.ceil(maxV / 10) * 10;
    const x = i => m.l + (dates.length === 1 ? iw / 2 : (i / (dates.length - 1)) * iw);
    const y = v => m.t + ih - (v / yMax) * ih;
    let g = '';
    for (let v = 0; v <= yMax; v += yMax <= 40 ? 10 : 20) g += `<g class="grid"><line x1="${m.l}" x2="${m.l + iw}" y1="${y(v)}" y2="${y(v)}"/></g><g class="axis"><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text></g>`;
    const ticks = Math.min(W < 560 ? 3 : 6, dates.length);
    for (let k = 0; k < ticks; k++) { const i = Math.round((k / Math.max(1, ticks - 1)) * (dates.length - 1)); g += `<g class="axis"><text x="${x(i)}" y="${H - 8}" text-anchor="${k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle'}">${fmtDate(dates[i])}</text></g>`; }
    const labels = [];
    for (const n of shown) {
      let d = '', pen = false;
      dates.forEach((dt, i) => { const s = byKey[n + '|' + dt]; if (!s || s.status !== 'ok') { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.maxDiscount || 0).toFixed(1)}`; pen = true; });
      g += `<path d="${d}" fill="none" stroke="${colorOf[n]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (dates.length < 15) dates.forEach((dt, i) => { const s = byKey[n + '|' + dt]; if (s && s.status === 'ok') g += `<circle cx="${x(i).toFixed(1)}" cy="${y(s.maxDiscount || 0).toFixed(1)}" r="5" fill="${colorOf[n]}" stroke="#fff" stroke-width="2"/>`; });
      const last = [...dates].reverse().map(dt => byKey[n + '|' + dt]).find(s => s && s.status === 'ok');
      if (last && W >= 560) labels.push({ n, y: y(last.maxDiscount || 0), v: last.maxDiscount || 0 });
    }
    // direct labels at the right edge, nudged apart (<=4 series)
    if (shown.length <= 4) {
      labels.sort((a, b) => a.y - b.y); for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
      for (const l of labels) g += `<text class="dlabel" x="${m.l + iw + 8}" y="${l.y + 4}">${esc(l.n)} · ${l.v}%</text>`;
    }
    g += `<line id="xh" y1="${m.t}" y2="${m.t + ih}" stroke="#b9ae9f" stroke-dasharray="3 3" visibility="hidden"/>`;
    g += `<rect id="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/>`;
    const note = !isDemo && dates.length < 14 ? `<p class="card-sub" style="margin:0 0 8px">History started ${fmtDate(dates[0])}. The lines fill in as the daily check runs.</p>` : '';
    el.innerHTML = note + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of deepest advertised discount by competitor over time">${g}</svg>`;
    const svg = el.querySelector('svg'), xh = svg.querySelector('#xh');
    const move = e => {
      const pt = svg.getBoundingClientRect(); const sx = (e.clientX - pt.left) * (W / pt.width);
      const i = Math.max(0, Math.min(dates.length - 1, Math.round(((sx - m.l) / iw) * (dates.length - 1))));
      xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('visibility', 'visible');
      const rows = shown.map(n => byKey[n + '|' + dates[i]]).filter(Boolean).sort((a, b) => b.maxDiscount - a.maxDiscount);
      showTip(`<b>${fmtDate(dates[i])}</b>` + rows.map(s => `<div class="row"><span><i style="background:${colorOf[s.name]}"></i>${esc(s.name)}</span><span>${s.onPromo ? (s.maxDiscount || 0) + '%' : 'no promo'}</span></div>`).join(''), e.clientX, e.clientY);
    };
    svg.querySelector('#hit').addEventListener('pointermove', move);
    svg.querySelector('#hit').addEventListener('pointerleave', () => { xh.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  function renderCalendar() {
    const dates = inRange(); const byKey = {}; for (const s of data) byKey[s.name + '|' + s.date] = s;
    if (!dates.length) { $('#calendar').innerHTML = ''; return; }
    let html = names.map(n => `<div class="cal-row"><div class="cal-name" title="${esc(n)}"><span class="swatch" style="background:${colorOf[n]}"></span>${esc(n)}</div><div class="cal-cells">${dates.map(dt => {
      const s = byKey[n + '|' + dt]; const p = s && s.status === 'ok' ? s.maxDiscount || 0 : -1;
      return `<span data-n="${esc(n)}" data-d="${dt}" style="background:${p < 0 ? '#f7f5f2' : heat(s.onPromo ? Math.max(p, 1) : 0)}"></span>`;
    }).join('')}</div></div>`).join('');
    const months = []; let prev = '';
    dates.forEach((d, i) => { const mo = d.slice(0, 7); if (mo !== prev) { months.push({ i, label: new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short' }) }); prev = mo; } });
    const keep = months.filter((mo, k, arr) => k === arr.length - 1 || arr[k + 1].i - mo.i >= 6);
    html += `<div class="cal-row cal-months"><div></div><div class="cal-cells">${keep.map(mo => `<em style="grid-column:${mo.i + 1} / span 6">${mo.label}</em>`).join('')}</div></div>`;
    $('#calendar').innerHTML = html;
    $('#calendar').querySelectorAll('.cal-cells span').forEach(c => {
      c.addEventListener('pointerenter', e => {
        const s = byKey[c.dataset.n + '|' + c.dataset.d];
        const body = !s ? 'Not checked' : s.status !== 'ok' ? esc(s.note || 'Could not be checked') : s.onPromo ? `${s.maxDiscount ? `Up to ${s.maxDiscount}% off` : 'Promo running'}${s.headline ? `<br>${esc(s.headline)}` : ''}${s.codes?.length ? `<br>Code: ${esc(s.codes.join(', '))}` : ''}${s.events?.length ? `<br>${esc(s.events.join(', '))}` : ''}` : 'No promo found';
        showTip(`<b>${esc(c.dataset.n)} · ${fmtDate(c.dataset.d)}</b><br>${body}`, e.clientX, e.clientY);
      });
      c.addEventListener('pointerleave', hideTip);
    });
    $('#scale').innerHTML = `<span>No promo</span><i style="background:${HEAT[0]}"></i><i style="background:${HEAT[1]}"></i><i style="background:${HEAT[2]}"></i><i style="background:${HEAT[3]}"></i><i style="background:${HEAT[4]}"></i><i style="background:${HEAT[5]}"></i><span>45%+ off</span><span style="margin-left:14px"><i style="background:#f7f5f2;border:1px solid var(--line)"></i> Not checked</span>`;
  }

  function renderTable() {
    const latest = latestByName();
    const any = Object.values(latest)[0];
    $('#table-sub').textContent = any ? `Most recent check for each competitor${isDemo ? ' (demo data)' : ''}` : '';
    const rows = names.map(n => latest[n]).filter(Boolean);
    if (!rows.length) { $('#latest').innerHTML = '<tr><td class="empty">No competitors tracked yet.</td></tr>'; return; }
    $('#latest').innerHTML = `<thead><tr><th>Competitor</th><th>Status</th><th>Headline offer</th><th>Max off</th><th>Catalogue on sale</th><th>Codes</th><th>Event / perks</th><th>Checked</th></tr></thead><tbody>${rows.map(s => `<tr>
      <td><span class="swatch" style="background:${colorOf[s.name]}"></span>${s.url && !isDemo ? `<a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.name)}</a>` : esc(s.name)}</td>
      <td>${s.status !== 'ok' ? `<span class="pill warn">${s.status === 'blocked' ? 'Skipped' : 'Unreachable'}</span>` : s.onPromo ? '<span class="pill on">● On promo</span>' : '<span class="pill off">No promo</span>'}</td>
      <td>${esc(s.headline) || '<span class="muted">-</span>'}</td>
      <td class="num">${s.maxDiscount ? s.maxDiscount + '%' : '<span class="muted">-</span>'}${s.maxDollarOff ? `<br><span class="muted">or $${s.maxDollarOff} off</span>` : ''}</td>
      <td class="num">${s.onSaleShare != null ? `${s.onSaleShare}%${s.avgDiscount ? `<br><span class="muted">avg ${s.avgDiscount}% off</span>` : ''}` : '<span class="muted">n/a</span>'}</td>
      <td>${s.codes?.length ? s.codes.map(c => `<code>${esc(c)}</code>`).join(' ') : '<span class="muted">-</span>'}</td>
      <td>${[...(s.events || []), ...(s.perks || [])].map(esc).join(', ') || '<span class="muted">-</span>'}</td>
      <td class="muted">${fmtDate(s.date)}</td></tr>`).join('')}</tbody>`;
  }

  // --- instant check -------------------------------------------------------
  $('#check-form').addEventListener('submit', async e => {
    e.preventDefault();
    const url = $('#check-url').value.trim(); if (!url) return;
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.firstChild.textContent = 'Checking… ';
    const out = $('#check-result'); out.innerHTML = '<p class="res-line">Reading the site. This can take up to 20 seconds.</p>';
    try {
      const r = await fetch('/api/check?url=' + encodeURIComponent(url)); const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Check failed');
      out.innerHTML = resultHtml(j);
      const cp = out.querySelector('.copy'); if (cp) cp.onclick = () => { navigator.clipboard.writeText(cp.dataset.line); cp.textContent = 'Copied'; };
    } catch (err) { out.innerHTML = `<p class="res-line"><strong>Couldn't check that site.</strong> ${esc(err.message)}</p>`; }
    btn.disabled = false; btn.firstChild.textContent = 'Check promos ';
  });

  function resultHtml(r) {
    if (r.status !== 'ok') return `<div class="res-head"><span class="res-name">${esc(r.name)}</span><span class="pill warn">${r.status === 'blocked' ? 'Skipped' : 'Unreachable'}</span></div><p class="res-line">${esc(r.note)}</p>`;
    const c = r.catalogue;
    const stats = [
      [r.maxDiscount ? r.maxDiscount + '%' : '0%', 'Deepest discount found'],
      r.maxDollarOff ? ['$' + r.maxDollarOff, 'Biggest dollar savings'] : null,
      c ? [c.onSaleShare + '%', `of ${c.products} products on sale`] : null,
      c && c.avgDiscount ? [c.avgDiscount + '%', 'Average markdown'] : null,
    ].filter(Boolean);
    const chips = [...(r.events || []), ...(r.perks || []), ...(r.urgency ? ['Urgency messaging'] : [])];
    const line = `${r.name}, ${r.url}`;
    return `<div class="res-head"><span class="res-name">${esc(r.name)}</span>${r.onPromo ? '<span class="pill on">● On promo</span>' : '<span class="pill off">No promo found</span>'}</div>
      <div class="res-grid">${stats.map(([b, s]) => `<div class="res-stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>
      ${r.headline ? `<p class="res-line"><strong>Headline:</strong> ${esc(r.headline)}</p>` : ''}
      ${r.codes?.length ? `<p class="res-line"><strong>Promo codes:</strong> ${r.codes.map(x => `<code>${esc(x)}</code>`).join(' ')}</p>` : ''}
      ${chips.length ? `<div class="chips">${chips.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : ''}
      ${c && c.topDeals?.length ? `<p class="res-line"><strong>Deepest markdowns:</strong> ${c.topDeals.slice(0, 3).map(d => `${esc(d.title)} (${d.pct}% off)`).join(' · ')}</p>` : ''}
      <div class="track-hint">Track ${esc(r.name)} every day: add this line to <code style="display:inline">competitors.txt</code> in GitHub.<code>${esc(line)}</code><button class="copy" type="button" data-line="${esc(line)}">Copy line</button></div>`;
  }

  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); range = b.dataset.range; render();
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderTrend, 150); });
  load();
})();
