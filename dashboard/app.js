// Token Launch Radar — the static page's behaviour. No framework, no network: it renders
// window.RADAR, the data the program wrote beside this page, and keeps its state in the URL so a
// filtered view or a protocol's detail view can be linked and revisited.

'use strict';

const D = window.RADAR;

const $ = (id) => document.getElementById(id);

const state = { q: '', category: '', chain: '', scope: 'all', sort: 'rank', dir: 'asc', detail: null };

/** Escape a string for HTML text and attribute contexts. */
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** $1,234,567 — the page's own grouping, no locale dependency. */
function usd(n) {
  const neg = n < 0 ? '-' : '';
  const s = String(Math.abs(Math.round(n)));
  return neg + '$' + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function compact(n) {
  if (n >= 1e12) return '$' + (n / 1e12).toFixed(n >= 1e13 ? 0 : 1) + 'T';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';
  if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + n;
}

function pct(n) {
  if (n === null || n === undefined) return '—';
  return (n > 0 ? '+' : '') + n.toFixed(1).replace(/\.0$/, '') + '%';
}

function days(n) {
  if (n === null || n === undefined) return 'unknown';
  if (n >= 730) return Math.floor(n / 365) + 'y ' + Math.round((n % 365) / 30) + 'mo';
  if (n >= 60) return Math.round(n / 30) + 'mo';
  return n + 'd';
}

function multiple(n) {
  return n.toFixed(n >= 1 ? 2 : 3) + '×';
}

/* URL state ------------------------------------------------------------- */

function readUrl() {
  const p = new URLSearchParams(location.search);
  state.q = p.get('q') || '';
  state.category = p.get('category') || '';
  state.chain = p.get('chain') || '';
  state.scope = ['all', 'watchlist', 'early'].includes(p.get('scope')) ? p.get('scope') : 'all';
  state.sort = ['rank', 'implied', 'tvl', 'age', 'change', 'name'].includes(p.get('sort')) ? p.get('sort') : 'rank';
  state.dir = p.get('dir') === 'desc' ? 'desc' : 'asc';
  state.detail = p.get('detail');
}

function writeUrl() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.category) p.set('category', state.category);
  if (state.chain) p.set('chain', state.chain);
  if (state.scope !== 'all') p.set('scope', state.scope);
  if (state.sort !== 'rank') p.set('sort', state.sort);
  if (state.dir !== 'asc') p.set('dir', state.dir);
  if (state.detail) p.set('detail', state.detail);
  history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p.toString() : ''));
}

/* Derived rows ---------------------------------------------------------- */

function filtered() {
  const q = state.q.trim().toLowerCase();
  let rows = D.rows.filter((r) => {
    if (state.category && (r.category || '') !== state.category) return false;
    if (state.chain && !r.chains.includes(state.chain)) return false;
    if (state.scope === 'watchlist' && !r.watchlist) return false;
    if (state.scope === 'early' && r.watchlist) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.slug.includes(q))) return false;
    return true;
  });
  const dir = state.dir === 'asc' ? 1 : -1;
  const key = state.sort;
  rows = rows.slice().sort((a, b) => {
    if (key === 'rank') return dir === 1 ? a.rank - b.rank : b.rank - a.rank;
    if (key === 'name') return dir * (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
    const av = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : key === 'age' ? (a.age_days ?? -1) : (a.change_7d ?? 0);
    const bv = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : key === 'age' ? (b.age_days ?? -1) : (b.change_7d ?? 0);
    return av === bv ? a.rank - b.rank : dir * (av - bv);
  });
  return rows;
}

/* Header ---------------------------------------------------------------- */

function renderStats() {
  const watch = D.rows.filter((r) => r.watchlist).length;
  const cells = [
    { b: usd(D.rows[0].implied_value_usd), s: 'top implied value', cls: 'accent' },
    { b: String(D.board_size), s: 'protocols ranked' },
    { b: `${watch}/${D.watchlist_size}`, s: 'watchlist covered', cls: 'green' },
    { b: multiple(D.global_multiple), s: `median mcap/tvl · ${D.comp_count} live comps` },
    { b: D.as_of, s: 'snapshot date' },
  ];
  $('stats').innerHTML = cells.map((c) => `<div class="stat ${c.cls || ''}"><b>${esc(c.b)}</b><span>${esc(c.s)}</span></div>`).join('');
}

/* Controls -------------------------------------------------------------- */

function renderControls() {
  const cats = [...new Set(D.rows.map((r) => r.category || 'Uncategorized'))].sort();
  const chains = [...new Set(D.rows.flatMap((r) => r.chains))].sort();
  const catOptions = ['<option value="">All categories</option>'].concat(
    cats.map((c) => `<option value="${esc(c)}"${c === state.category ? ' selected' : ''}>${esc(c)}</option>`),
  ).join('');
  const chainOptions = ['<option value="">All chains</option>'].concat(
    chains.map((c) => `<option value="${esc(c)}"${c === state.chain ? ' selected' : ''}>${esc(c)}</option>`),
  ).join('');
  const scopeSel = (v) => (state.scope === v ? ' selected' : '');
  $('controls').innerHTML = `
    <input id="q" type="search" placeholder="Search protocol or slug…" value="${esc(state.q)}" aria-label="Search">
    <select id="f-cat" aria-label="Category">${catOptions}</select>
    <select id="f-chain" aria-label="Chain">${chainOptions}</select>
    <select id="f-scope" aria-label="Scope">
      <option value="all"${scopeSel('all')}>Whole board</option>
      <option value="watchlist"${scopeSel('watchlist')}>Watchlist only</option>
      <option value="early"${scopeSel('early')}>Early finds only</option>
    </select>
    <span class="pill" id="method-toggle" role="button" tabindex="0">Model</span>
    <span class="count-note" id="count-note"></span>`;
  $('q').addEventListener('input', (e) => { state.q = e.target.value; renderBoard(); writeUrl(); });
  $('f-cat').addEventListener('change', (e) => { state.category = e.target.value; renderBoard(); writeUrl(); });
  $('f-chain').addEventListener('change', (e) => { state.chain = e.target.value; renderBoard(); writeUrl(); });
  $('f-scope').addEventListener('change', (e) => { state.scope = e.target.value; renderBoard(); writeUrl(); });
  const t = $('method-toggle');
  t.addEventListener('click', toggleMethod);
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleMethod(); } });
  $('count-note').textContent = `${filtered().length} of ${D.rows.length} rows shown`;
}

function toggleMethod() {
  const m = $('method');
  m.hidden = !m.hidden;
  if (!m.hidden) renderMethod();
}

/** Open the method panel when the URL asks for it (?method=1), so a link shows the model. */
function methodFromUrl() {
  if (new URLSearchParams(location.search).get('method') === '1' && $('method').hidden) toggleMethod();
}

/* Method panel ---------------------------------------------------------- */

function renderMethod() {
  const compLines = D.compRows.slice(0, 12).map((c) => {
    const label = c.category === null ? 'Whole live set' : c.category;
    return `<tr><td>${esc(label)}</td><td>${multiple(c.multiple)}</td><td>${c.comps} tokens</td><td>${c.basis}</td></tr>`;
  }).join('');
  $('method').innerHTML = `
    <h2>How the implied value is set</h2>
    <p>For every protocol whose record shows no token, the radar asks: if it issued a token today and that token
    traded the way this snapshot's own live tokens trade, what would it be worth?</p>
    <p><code>implied_value_usd = tvl_usd × comps × momentum × patience</code> — with
    <code>comps</code> the median market-cap-to-TVL ratio of the live tokens in the protocol's own category
    (${D.compRows.length - 1} categories carry at least ${D.model.comp_min_comps}), or of all
    ${D.comp_count} live tokens otherwise, clamped to [${D.model.comp_floor}, ${D.model.comp_cap}];
    <code>momentum = 1 + ${D.model.momentum_weight} × clamp(change_7d, ${D.model.momentum_floor}, ${D.model.momentum_cap})/100</code>;
    <code>patience = ${D.model.patience_floor} + ${D.model.patience_range} × min(age_days, ${D.model.patience_days})/${D.model.patience_days}</code>.</p>
    <table class="comp-table">
      <thead><tr><th>Comp set</th><th>Median mcap/tvl</th><th>From</th><th>Basis</th></tr></thead>
      <tbody>${compLines}</tbody>
    </table>
    <p>Nothing is hard-coded: the same function scores every row, and the comps are this snapshot's own figures.
    A protocol here is one that records no token — that is DefiLlama's record, never proof one does not exist.</p>`;
}

/* Board ----------------------------------------------------------------- */

const COLS = [
  { key: 'rank', label: '#', cls: 'num' },
  { key: 'name', label: 'Protocol', cls: '' },
  { key: 'category', label: 'Category', cls: '' },
  { key: 'chains', label: 'Chains', cls: '' },
  { key: 'tvl', label: 'TVL', cls: 'num' },
  { key: 'change', label: '7d', cls: 'num' },
  { key: 'age', label: 'No token for', cls: 'num' },
  { key: 'implied', label: 'Implied launch value', cls: 'num' },
];

function renderBoard() {
  const rows = filtered();
  const max = Math.max(...D.rows.map((r) => r.implied_value_usd));
  const head = COLS.map((c) => {
    const sorted = c.key === state.sort ? ` sorted${state.dir === 'asc' ? ' asc' : ''}` : '';
    return `<th class="${c.cls}${sorted}" data-sort="${c.key}">${c.label}</th>`;
  }).join('');
  const body = rows.map((r) => {
    const ch = r.change_7d === null ? '' : r.change_7d >= 0 ? ' up' : ' down';
    const badge = r.watchlist ? '<span class="badge watch">watchlist</span>' : '<span class="badge early">early find</span>';
    const chips = r.chains.slice(0, 3).map((c) => `<span class="chip">${esc(c)}</span>`).join('');
    const more = r.chains.length > 3 ? `<span class="chip">+${r.chains.length - 3}</span>` : '';
    const barCls = r.watchlist ? 'bar' : 'bar early';
    const barW = Math.max(2, Math.round((r.implied_value_usd / max) * 100));
    return `<tr data-slug="${esc(r.slug)}" data-detail-open>
      <td class="num rank">${r.rank}</td>
      <td class="proto"><span class="n">${esc(r.name)}</span>${badge}<br><span class="cat">${esc(r.slug)}</span></td>
      <td class="cat">${esc(r.category || '—')}</td>
      <td><span class="chips">${chips}${more}</span></td>
      <td class="num tvl">${compact(r.tvl_usd)}</td>
      <td class="num change${ch}">${pct(r.change_7d)}</td>
      <td class="num age">${days(r.age_days)}</td>
      <td class="num implied"><span class="v">${usd(r.implied_value_usd)}</span><span class="${barCls}"><i style="width:${barW}%"></i></span></td>
    </tr>`;
  }).join('');
  $('board').innerHTML = `<table class="grid"><thead><tr>${head}</tr></thead><tbody>${body || '<tr><td colspan="8" class="empty">No protocol matches these filters.</td></tr>'}</tbody></table>`;
  $('count-note').textContent = `${rows.length} of ${D.rows.length} rows shown`;
  const ths = $('board').querySelectorAll('th[data-sort]');
  for (const th of ths) {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (state.sort === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
      else { state.sort = key; state.dir = key === 'rank' || key === 'name' ? 'asc' : 'desc'; }
      renderBoard(); writeUrl();
    });
  }
  for (const tr of $('board').querySelectorAll('tr[data-detail-open]')) {
    tr.addEventListener('click', () => openDetail(tr.dataset.slug));
  }
}

/* Detail drawer --------------------------------------------------------- */

function openDetail(slug) {
  const r = D.rows.find((x) => x.slug === slug);
  if (!r) return;
  state.detail = slug;
  writeUrl();
  const ch = r.change_7d === null ? '—' : pct(r.change_7d);
  const chCls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
  const compLabel = r.comp_basis === 'category' ? `${esc(r.category || '')} comps (${r.comp_count} live tokens)` : `whole live set (${r.comp_count} tokens)`;
  const steps = r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('');
  const arith = `${compact(r.tvl_usd)} TVL × ${r.comp_multiple.toFixed(r.comp_multiple >= 1 ? 2 : 3)} comps × ${r.momentum_multiplier.toFixed(2)} momentum × ${r.patience_multiplier.toFixed(2)} patience = <b>${usd(r.implied_value_usd)}</b>`;
  $('detail').innerHTML = `
    <button class="close" data-detail-close>Close ✕</button>
    <h2>${esc(r.name)}</h2>
    <p class="kind">#${r.rank} on the board · ${esc(r.category || 'Uncategorized')} · ${esc(r.chains.join(', ') || 'chains not recorded')}
      ${r.watchlist ? '<span class="badge watch">watchlist</span>' : '<span class="badge early">early find</span>'}</p>
    <div class="kv">
      <div class="cell"><b>${compact(r.tvl_usd)}</b><span>TVL</span></div>
      <div class="cell"><b class="${chCls}">${ch}</b><span>7d change</span></div>
      <div class="cell"><b>${days(r.age_days)}</b><span>tracked, no token</span></div>
    </div>
    <div class="breakdown">
      <h3>Implied launch value</h3>
      <p class="formula">${arith}</p>
      <div class="factor"><span>comps · median mcap/tvl of ${compLabel}</span><b>${r.comp_multiple.toFixed(r.comp_multiple >= 1 ? 2 : 3)}×</b></div>
      <div class="factor"><span>momentum · 7d change ${ch}</span><b>${r.momentum_multiplier.toFixed(2)}×</b></div>
      <div class="factor"><span>patience · ${r.age_days === null ? 'tracking date unrecorded' : `${r.age_days} days since ${esc(r.listed_at)}`}</span><b>${r.patience_multiplier.toFixed(2)}×</b></div>
    </div>
    <div class="comp-note">${r.comp_basis === 'category'
      ? `The comps come from ${esc(r.category || 'its category')} itself: the ${r.comp_count} live tokens of that category in this snapshot set its median mcap/tvl.`
      : `Its category carries fewer than ${D.model.comp_min_comps} live tokens in this snapshot, so the comps come from the whole live set: ${r.comp_count} tokens.`}</div>
    <div class="plan">
      <h3>How to farm it</h3>
      <ol>${steps}</ol>
    </div>
    <p class="kind">This protocol's record shows no token — that is DefiLlama's record, never proof one does not exist.
    The implied value is the model's claim, not a market price and not a prediction of an airdrop.</p>`;
  $('detail').hidden = false;
  $('scrim').hidden = false;
  $('detail').querySelector('[data-detail-close]').addEventListener('click', closeDetail);
}

function closeDetail() {
  state.detail = null;
  writeUrl();
  $('detail').hidden = true;
  $('scrim').hidden = true;
}

/* Footer ---------------------------------------------------------------- */

function renderFoot() {
  $('foot').innerHTML = `
    <b>Model ${esc(D.model_version)}</b> · snapshot ${esc(D.as_of)} of ${esc(D.source.replace('DefiLlama ', ''))} ·
    watchlist floor ${compact(D.floor_usd)} · ${D.board_size} protocols ranked (${D.rows.length - D.rows.filter((r) => r.watchlist).length} early finds below the floor) ·
    comps from ${D.comp_count} live tokens · ${D.live_count} protocols already record a token.
    <br><b>A protocol here records no token</b> — that is DefiLlama's record, never proof one does not exist. The implied value is the
    radar's own claim, not make.fun's, not a prediction of an airdrop, and not advice. Everything is derived from the snapshot:
    no protocol name is special-cased.`;
}

/* Boot ------------------------------------------------------------------ */

function render() {
  renderStats();
  renderControls();
  renderBoard();
  renderFoot();
  if (state.detail) openDetail(state.detail);
}

readUrl();
render();
methodFromUrl();
if (state.q) $('q').value = state.q;
$('scrim').addEventListener('click', closeDetail);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDetail(); });
