// Launch Ledger's page. model.js rebuilds the board in this page on every load and plan.js prices every
// protocol; this file draws both and keeps each choice in the URL, so a filtered view or a detail view can
// be linked. No framework and no network: data.js is the only input.
// The three screenshots are this page as it stands: 1 the board; 2 the board with ?detail=<slug>, which
// opens a protocol's drawer; 3 the ledger with ?tab=ledger&cat=RWA&sort=tvl&dir=-1, filtered and sorted.
(function () {
'use strict';
var M = window.LaunchLedgerModel, P = window.LaunchLedgerPlan, S = window.SNAPSHOT, LN = Math.LN10, R = M.build(S), DEF = P.DEFAULTS, LANE = {}, ROW = {};
R.lanes.forEach((l) => { LANE[l.key] = l; });
R.rows.forEach((r) => { ROW[r.p.slug] = r; });
var $ = (id) => document.getElementById(id);
var esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
var usd = (n) => { var a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : a.toFixed(2)); };
var cash = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) < 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
var pct = (x, d) => (x * 100).toFixed(d || 0) + '%';
var growth = (n) => n === null ? 'unreported' : (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1) + '%';
var age = (a) => a === null ? 'unrecorded' : a < 60 ? a + 'd' : a < 365 ? Math.round(a / 30.4) + 'mo' : (a / 365).toFixed(1).replace('.0', '') + 'y';
var td = (v, c) => `<td class="r num ${c || ''}">${v}</td>`;
var tag = (l) => `<span class="tag ${l.tone}-bg ${l.tone}">${l.short}</span>`;

/* ------------------------------------------------------ state, kept in the URL */
var state = { tab: 'board', q: '', cat: '', chain: '', lane: '', sort: '', dir: 1, detail: '', hideOff: 0, h: 12, sizeMode: DEF.sizeMode, sizePct: DEF.sizePct, deposit: DEF.deposit, share: DEF.share, haircut: DEF.haircut, wage: DEF.wage }, HOME = Object.assign({}, state);
var settings = () => ({ sizeMode: state.sizeMode, sizePct: state.sizePct, deposit: state.deposit, share: state.share, haircut: state.haircut, wage: state.wage, months: state.h });
function readUrl() { var p = new URLSearchParams(location.search), k, v; for (k in state) { v = p.get(k); if (v !== null) state[k] = typeof state[k] === 'number' ? (isNaN(+v) ? state[k] : +v) : state[k].join ? v.split(',').filter(Boolean) : v; } }
function writeUrl() { var p = new URLSearchParams(), k, v; for (k in state) { v = state[k]; if (String(v) !== String(HOME[k])) p.set(k, v.join ? v.join(',') : v); } try { history.replaceState(null, '', location.pathname + (p + '' ? '?' + p : '')); } catch (e) { /* a browser that refuses still shows the page */ } }

/* --------------------------------------------------------------- boards and rows */
/** The board at another horizon: the same value if it launches, the clock read at that many months, ranked again. */
function boardAt(m) {
  if (m === 12) return R.rows;
  return R.rows.map((r) => { var o = M.launchOdds(R.odds.fit, r.p, m * 30.44), k = o / r.odds; return { p: r.p, lane: r.lane, valueIf: r.valueIf, odds: o, implied: r.valueIf * o, low: r.low * k, high: r.high * k, band: r.band }; })
    .sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1)).map((r, i) => { r.rank = i + 1; return r; });
}
var ledger = () => R.protocols.map((p) => ROW[p.slug] || { p: p, lane: p.lane }); // every protocol, with its rank where it has one
var rows = () => state.tab === 'board' ? boardAt(state.h) : ledger();

var KEY = {
  rank: (r) => r.rank || 1e9, name: (r) => r.p.name.toLowerCase(), tvl: (r) => r.p.tvl,
  growth: (r) => r.p.growth === null ? -1e9 : r.p.growth, age: (r) => r.p.age === null ? -1 : r.p.age,
  odds: (r) => r.odds || 0, valueIf: (r) => r.valueIf || 0, implied: (r) => r.implied || 0,
  net: (r) => r.e ? r.e.netPerHour : -1e9, fees: (r) => r.e ? r.e.fees : -1e9,
  lane: (r) => R.lanes.indexOf(LANE[r.lane]) * 1e13 - r.p.tvl
};
/** The rows the filters keep, sorted as the headers ask; each ranked one is priced by plan.js. */
function shown() {
  var q = state.q.trim().toLowerCase(), l = state.lane;
  var out = rows().filter((r) => {
    var p = r.p;
    return (!l || (l === 'ranked' ? r.rank : l === 'aside' || l === 'token' ? p.lane.slice(0, 5) === l : p.lane === l)) && !(state.hideOff && p.lane === 'rank.offlist') && !(state.cat && p.cat !== state.cat) && !(state.chain && p.chains.indexOf(state.chain) < 0) && !(q && (p.name + ' ' + p.slug).toLowerCase().indexOf(q) < 0);
  });
  var key = KEY[state.sort] || KEY[state.tab === 'ledger' ? 'lane' : 'rank'], dir = KEY[state.sort] ? state.dir : key === KEY.tvl ? -1 : 1;
  out.forEach((r) => { r.e = r.rank ? P.economics(r, settings()) : null; });
  return out.sort((a, b) => ((typeof key(a) === 'string' ? (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) : key(a) - key(b)) * dir || (a.p.slug < b.p.slug ? -1 : 1)));
}

/* -------------------------------------------------------------------- the cover */
var kpi = (a, b, c) => `<div class="kpi"><div class="lab">${a}</div><div class="big num">${b}</div><div class="sub">${c}</div></div>`;
var byKey = (list) => { var o = {}; list.forEach((r) => { if (r.key) o[r.key] = r; }); return o; };
var kept = (x) => x.rows.filter((r) => r.verdict === 'kept').length;
/** The control is noise and must fail both tests; the page says so if it ever does not. */
var controlFails = () => byKey(R.value.rows).noise.verdict === 'fails' && byKey(R.odds.rows).noise.verdict === 'fails';
function drawKpis() {
  var c = R.counts, v = R.value, o = R.odds, t = {}, ok = controlFails();
  boardAt(state.h).forEach((r) => { var k = P.economics(r, settings()).verdict; t[k] = (t[k] || 0) + 1; });
  $('kpis').innerHTML = kpi('Value, out of sample', '×' + v.miss.loo.toFixed(2), `typical miss, leave-one-out on ${c.comps} tokens that trade; a flat multiple misses ×${v.rows[0].loo.toFixed(2)}`) +
    kpi('Odds, out of fold', `${o.score.oof.toFixed(3)} · ${o.score.auc.toFixed(2)}`, `Brier · AUC, ten-fold over ${R.peers.length} peers; the base rate alone scores ${o.rows[0].oof.toFixed(3)}`) +
    kpi('Terms kept: value · odds', `${kept(v)} of 5 · ${kept(o)} of 5`, ok ? 'a term stays only if it lowers the miss twice; the noise control fails both tests' : 'a term stays only if it lowers the miss twice; the noise control does not fail') +
    kpi('Range honesty', `${pct(R.honesty.middleHalf)} · ${pct(R.honesty.wide)}`, 'real caps inside the printed middle half · wide band; they should hold 50 and 80.') +
    kpi('Pays the wage', `${t.FARM || 0} of ${c.ranked}`, `${t.THIN || 0} thin and ${t.SKIP || 0} skip, after fees at your plan`);
}
var NAME = { size: 'size, in TVL', clock: 'time with no token', category: 'category', chains: 'chain count', growth: '7-day growth', age: 'age in years', noise: 'control: noise' };
var mark = (r, k, d) => r ? `<td class="r num">${r[k].toFixed(d)}</td><td class="vc ${r.verdict === 'passes' ? 'bad' : r.verdict === 'dropped' ? 'mute' : 'ok'}">${r.verdict}</td>` : '<td class="r num mute">—</td><td></td>';
/** Every term that was tried, in the order it was tried, against both tests. */
function termsPanel() {
  var v = byKey(R.value.rows), o = byKey(R.odds.rows);
  return `<div class="panel"><h2>A term stays only if it lowers the miss twice</h2>
    <table class="terms"><tr><th>tried in this order</th><th class="r">value<br>leave-one-out</th><th></th><th class="r">odds<br>ten-fold Brier</th><th></th></tr>
    <tr class="base"><td>none: flat multiple, base rate</td>${mark(R.value.rows[0], 'loo', 2)}${mark(R.odds.rows[0], 'oof', 3)}</tr>
    ${['size', 'clock', 'category', 'chains', 'growth', 'age', 'noise'].map((k) => `<tr><td>+ ${NAME[k]}</td>${mark(v[k], 'loo', 2)}${mark(o[k], 'oof', 3)}</tr>`).join('')}</table>
    <p class="footnote">Lower is better, and the walk-forward score must improve too. ${controlFails() ? 'The control is noise, and it fails.' : 'The control is noise, and it does not fail.'}</p></div>`;
}
/** The kept terms with their coefficients, in the order the fit reads them. */
var terms = (list, kept, coef) => { var i = 0; return list.filter((r) => r.key && kept[r.key]).map((r) => { var v = coef[++i]; return (v < 0 ? '− ' : '+ ') + Math.abs(v).toFixed(Math.abs(v) < 1 ? 3 : 2) + ' × ' + r.label; }).join(' '); };
function formulaPanel() {
  var v = R.value, o = R.odds, b = v.fit.b, w = o.fit.w, h = Math.round(state.h * 30.44);
  return `<div class="panel"><h2>How one row gets its implied value</h2>
    <p class="eq">value if it launches = ${b ? `e^(${b[0].toFixed(2)} ${terms(v.rows, v.kept, b)})` : `TVL × ${Math.exp(v.fit.st.flat).toFixed(2)}`}<br>fitted on the ${R.counts.comps} tokens that trade</p>
    <p class="eq">chance it launches = (P(age + ${h}d) − P(age)) ÷ (1 − P(age))${w ? `<br>P = σ(${w[0].toFixed(2)} ${terms(o.rows, o.kept, w)})` : `<br>P = the base rate, ${pct(o.fit.st.rate)}`}<br>fitted on ${R.peers.length} standalone peers</p>
    <p class="eq"><b>implied value = value if it launches × the chance it launches</b></p>
    <p class="footnote">Every input is the snapshot’s own figure: TVL, its seven-day change, and how long it has run with no token.</p></div>`;
}
function accountingPanel() {
  var c = R.counts, total = R.lanes.reduce((t, l) => t + l.n, 0);
  return `<div class="panel"><h2>Every one of ${total} protocols in exactly one lane, for one stated reason</h2>
    <p class="eq"><b>${total}</b> = <b>${c.ranked} ranked</b> + <b>${c.token} whose token already trades</b> + <b>${c.aside} set aside</b></p>
    <div class="stack">${R.lanes.map((l) => `<i class="${l.tone}-bg" style="width:${(l.n / total * 100).toFixed(2)}%"></i>`).join('')}</div>
    <div class="pills">${R.lanes.map((l) => `<span class="pill ${l.tone}-bg ${l.tone}" data-act="lane" data-lane="${l.key}">${l.short} <b>${l.n}</b></span>`).join('')}</div>
    <p class="footnote">Click a lane to open it in the ledger.</p></div>`;
}
/** The size curve as it stands: every token it is fitted on, and the line through them. */
function scatter(w, h) {
  var xs = R.comps.map((c) => c.lt10), ys = R.comps.map((c) => c.ly / LN), out = '', e;
  var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs)), y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
  var X = (x) => (x - x0) / (x1 - x0) * (w - 46), Y = (y) => h - 13 - (y - y0) / (y1 - y0) * (h - 16);
  var at = (x) => Y(R.value.fit.pred({ lt: x * LN, lch: R.value.fit.st.lch, cat: '', growth100: 0, ageYears: 1.5, noise: 0 }) / LN);
  for (e = x0; e <= x1; e++) out += `<text x="${X(e).toFixed(0)}" y="${h}">${usd(Math.pow(10, e))}</text>`;
  for (e = y0; e <= y1; e++) out += `<text x="${w}" y="${(Y(e) + 3).toFixed(0)}" text-anchor="end">${usd(Math.pow(10, e))}</text>`;
  return `<svg class="chart" viewBox="0 0 ${w} ${h}"><clipPath id="plot"><rect width="${w - 44}" height="${h - 14}"/></clipPath>
    <g clip-path="url(#plot)"><line x1="0" y1="${Y(at(x0)).toFixed(1)}" x2="${w - 44}" y2="${Y(at(x1)).toFixed(1)}"/>${R.comps.map((c) => `<circle cx="${X(c.lt10).toFixed(1)}" cy="${Y(c.ly / LN).toFixed(1)}" r="2.2"/>`).join('')}</g>${out}</svg>`;
}
/** How long a cohort has run, as a table reads it. */
var span = (c) => c.hi >= 1e5 ? c.lo / 365 + 'y and over' : c.lo >= 365 ? c.lo / 365 + '–' + c.hi / 365 + 'y' : c.lo + '–' + c.hi + 'd';
function clockPanel() {
  var cell = (c) => `<td>${span(c)}</td><td class="r num"><span class="o"><i style="width:${Math.round(c.share * 100)}%"></i></span><b>${pct(c.share)}</b></td>`;
  return `<div class="panel"><h2>The clock: peers that record a token, by how long they have run</h2>
    <table class="terms"><tr><th colspan="2">listed for</th><th colspan="2">listed for</th></tr>${[0, 1, 2].map((i) => `<tr>${cell(R.clock[i])}${cell(R.clock[i + 3])}</tr>`).join('')}</table>
    ${scatter(330, 84)}<p class="footnote">Below: those tokens by TVL and market cap, with the value curve. Left out one at a time, <b>${pct(R.honesty.middleHalf)}</b> of real caps land in a printed middle half.</p></div>`;
}
/** What the page claims about itself, each claim computed here rather than typed. */
function drawChecks() {
  var board = M.toBoard(R, P), mine = M.boardFingerprint(board);
  var claims = [
    [`board.json rebuilt in this page, fingerprint ${mine}`, mine === window.BOARD_FINGERPRINT],
    [`ranks 1–${board.length} in order, values never rise`, board.every((r, i) => r.rank === i + 1 && (!i || r.implied_value_usd <= board[i - 1].implied_value_usd))],
    [`watchlist ${R.counts.watch} of ${S.watchlist.length} ranked`, S.watchlist.every((s) => ROW[s])],
    ['8 costed steps a row, 20 to 600 characters', board.every((r) => r.farm_steps.length === 8 && r.farm_steps.every((t) => t.length >= 20 && t.length <= 600))]
  ];
  $('checks').innerHTML = claims.map((c) => `<span class="${c[1] ? '' : 'bad'}">${c[1] ? '✓ ' : '✗ '}${c[0]}</span>`).join('');
}
function drawCover() {
  var c = R.counts, total = R.lanes.reduce((t, l) => t + l.n, 0);
  document.title = `${c.ranked} protocols record no token · Launch Ledger`;
  document.body.classList.toggle('bare', state.tab !== 'board');
  $('top').innerHTML = `<div class="brand">Launch Ledger</div><div class="stamp">DefiLlama snapshot ${S.as_of} · ${total} protocols · refitted in this page on every load · no network</div>`;
  $('lead').innerHTML = `<h1><em>${c.ranked} protocols</em> record no token. Each is priced, given its chance of a launch, and handed a plan that says what it costs.</h1>
    <p class="rule"><b>Implied value</b> = what a launch would be worth × the chance it launches within ${state.h} months. Both are fitted on this snapshot’s own records and tested out of sample first.</p>`;
  $('strip').innerHTML = formulaPanel() + termsPanel() + accountingPanel() + clockPanel();
}

/* ------------------------------------------------------------------- the controls */
function drawBar() {
  var cats = {}, chains = {};
  R.protocols.forEach((p) => { cats[p.cat] = 1; p.chains.forEach((c) => { chains[c] = 1; }); });
  var opt = (kind, obj) => `<select data-set="${kind}"><option value="">${kind === 'cat' ? 'All categories' : 'All chains'}</option>${Object.keys(obj).sort().map((k) => `<option${k === state[kind] ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
  $('bar').innerHTML = [['board', `Board ${R.counts.ranked}`], ['ledger', `Ledger ${R.counts.all}`]].map((t) => `<span class="tab" role="tab" data-act="tab" data-tab="${t[0]}">${t[1]}</span>`).join('') +
    `<input type="search" placeholder="Search name or slug" data-set="q" value="${esc(state.q)}" aria-label="Search">${opt('cat', cats)}${opt('chain', chains)}<span class="spacer"></span><button class="btn" data-act="reset">Reset</button>`;
}
function syncBar() {
  var search = document.querySelector('.bar input');
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === state.tab)));
  if (search && search.value !== state.q) search.value = state.q; // a linked view may carry a search
}
/** The farm sandbox: the horizon and the plan re-price and re-rank the board without touching board.json. */
function drawSandbox() {
  var seg = (name, items) => `<span class="seg">${items.map((it) => `<b data-act="seg" data-seg="${name}" data-val="${it[1]}" aria-pressed="${String(state[name]) === String(it[1])}">${it[0]}</b>`).join('')}</span>`;
  var range = (name, min, max, step, shown) => `<input type="range" min="${min}" max="${max}" step="${step}" value="${state[name]}" data-set="${name}"> <b class="num" data-for="${name}">${shown}</b>`;
  $('sandbox').hidden = state.tab !== 'board';
  $('sandbox').innerHTML = `<b>Farm sandbox</b><label>Horizon ${seg('h', [['3 mo', 3], ['6 mo', 6], ['12 mo', 12], ['24 mo', 24]])}</label><label>Plan size ${seg('sizeMode', [['share of TVL', 'tvl'], ['fixed deposit', 'usd']])} ${
    state.sizeMode === 'tvl' ? range('sizePct', 0.0002, 0.005, 0.0001, pct(state.sizePct, 2)) : range('deposit', 1000, 100000, 1000, cash(state.deposit))}</label>
    <label>For users ${range('share', 0.02, 0.2, 0.01, pct(state.share))}</label><label>Haircut ${range('haircut', 0, 0.4, 0.05, pct(state.haircut))}</label><label>Wage ${range('wage', 5, 100, 5, cash(state.wage))}/h</label>${
    state.h !== 12 ? `<span class="mute">re-ranked at ${state.h} months</span>` : ''}`;
}

/* ----------------------------------------------------------------------- the views */
var COLS = [['rank', '# · rank range', 1], ['name', 'Protocol', 0], ['', 'Category · chains', 0], ['tvl', 'TVL', 1], ['growth', '7-day', 1], ['age', 'No token for', 1], ['odds', 'Launch odds', 1], ['valueIf', 'If it launches · market cap', 1], ['implied', 'Implied value · range', 1], ['net', 'Net an hour', 1], ['fees', 'Fees · chain', 1]];
function sheet(cols, list, draw) {
  return `<div class="sheet"><table class="grid"><thead><tr>${cols.map((c) => `<th class="${c[2] ? 'r ' : ''}${c[0] && state.sort === c[0] ? 'on' : ''}"${c[0] ? ` data-act="sort" data-key="${c[0]}"` : ''}>${c[1]}${c[0] && state.sort === c[0] ? (state.dir > 0 ? ' ▴' : ' ▾') : ''}</th>`).join('')}</tr></thead><tbody>${
    list.length ? list.map(draw).join('') : `<tr class="empty"><td colspan="${cols.length}">No protocol matches these filters.</td></tr>`}</tbody></table></div>`;
}
function cell(r) {
  var p = r.p, l = LANE[r.lane], e = r.e, dash = '<span class="mute">—</span>', lo, hi;
  if (r.rank) { lo = M.clamp(Math.log(r.low / 1e4) / LN * 14.3, 0, 98); hi = Math.max(lo + 1.5, M.clamp(Math.log(r.high / 1e4) / LN * 14.3, 0, 100)); }
  return `<tr data-act="row" data-slug="${p.slug}"><td class="r num"><b>${r.rank || '—'}</b>${r.rank ? `<br><span class="tiny">rank ${r.band.rankLo}–${r.band.rankHi}</span>` : ''}</td>
    <td><b>${esc(p.name)}</b>${tag(l)}<br><span class="tiny mono">${esc(p.slug)}</span></td><td>${esc(p.cat)}<br><span class="tiny">${esc(p.chains.slice(0, 2).join(', '))}${p.chains.length > 2 ? ' +' + (p.chains.length - 2) : ''}</span></td>
    ${td(usd(p.tvl))}${td(growth(p.growth), p.growth === null ? 'mute' : p.growth < 0 ? 'down' : 'up')}${td(age(p.age))}
    ${td(r.rank ? `<span class="o"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}` : `<span class="tiny">${p.token ? 'token trades' : 'set aside'}</span>`)}
    ${td(r.rank ? usd(r.valueIf) : p.cap ? usd(p.cap) : dash)}
    ${td(r.rank ? `<b>${usd(r.implied)}</b><span class="band"><u></u><s style="left:${lo.toFixed(0)}%;width:${(hi - lo).toFixed(0)}%"></s></span><br><span class="tiny">${usd(r.low)} to ${usd(r.high)}</span>` : `<span class="tiny">${p.comp ? 'the curve prints ' + usd(Math.exp(R.value.fit.pred(p))) : 'not ranked'}</span>`)}
    ${td(r.rank ? `<span class="v ${e.verdict}">${e.verdict}</span><br><span class="tiny${e.netPerHour < 0 ? ' down' : ''}">${cash(e.netPerHour)}/h</span>` : dash)}
    ${td(r.rank ? `${cash(e.fees)}<br><span class="tiny">${e.txs} tx · ${esc(e.chain)}</span>` : dash)}</tr>`;
}
function drawView() {
  var list = shown(), board = state.tab === 'board', c = R.counts;
  $('view').innerHTML = `<div class="caption"><b>${list.length} of ${board ? c.ranked : c.all}</b> protocols shown${board && state.h !== 12 ? ` · re-ranked at a horizon of ${state.h} months` : ''}${
    board ? ` · <span class="chip" data-act="toggle-offlist" aria-pressed="${!!state.hideOff}">${state.hideOff ? 'show' : 'hide'} the ${c.offlist} ranked off the list</span>` : ''}${
    board ? '' : [['', 'All'], ['ranked', 'Ranked'], ['token', 'Token already trades'], ['aside', 'Set aside']].map((x) => `<span class="chip" data-act="chip" data-lane="${x[0]}" aria-pressed="${state.lane === x[0]}">${x[1]}</span>`).join('')}<span class="spacer"></span><span class="tiny">Click a header to sort · click a row for its detail</span></div>${sheet(COLS, list, cell)}`;
}
/* ------------------------------------------------------------------------- detail */
var find = (slug) => ROW[slug] || ledger().filter((r) => r.p.slug === slug)[0];
var table = (head, body) => `<table class="terms plain"><tr>${head.map((h) => `<th class="${h ? 'r' : ''}"></th>`).join('')}</tr>${body}</table>`;
function drawDrawer() {
  var r = state.detail && find(state.detail), d = $('drawer'), line = (a, v) => `<tr><td>${a}</td><td class="r">${v}</td></tr>`;
  if (!r) { d.hidden = true; return; }
  var p = r.p, l = LANE[r.lane], s = settings(), e = r.rank ? P.economics(r, s) : null, o = R.odds.fit, h = Math.round(state.h * 30.44), a = p.ageFit;
  var head = `<button class="btn" data-act="close" style="float:right">Close</button><h2>${esc(p.name)}</h2><p class="kind">${r.rank ? `#${r.rank} of ${R.counts.ranked} · ` : ''}${tag(l)} · ${esc(p.cat)} · ${esc(p.chains.join(', ') || 'no chain recorded')}</p>
    <div class="cells">${[usd(p.tvl) + '|TVL', growth(p.growth) + '|7-day change', age(p.age) + '|no token for', (r.rank ? usd(r.implied) : p.cap ? usd(p.cap) : '—') + '|' + (r.rank ? 'implied value' : p.cap ? 'market cap' : 'no cap on record')].map((f) => { var w = f.split('|'); return `<div class="kpi"><div class="big num">${w[0]}</div><div class="lab">${w[1]}</div></div>`; }).join('')}</div>`;
  var body = !r.rank ? `<h3>Why it is not on the board</h3><p class="note">${l.label}.${p.token ? ` It records the token ${p.symbol ? esc(p.symbol) : ''}${p.cap ? (p.comp ? `, one of the ${R.counts.comps} comparables the value curve is fitted on.` : ', but as a product or a release it is no comparable for a launch.') : ' with no usable cap: it counts toward the odds and prices nothing.'}` : ''}</p>` :
    `<h3>How the implied value is worked out</h3><p class="working">value if it launches <b>${usd(r.valueIf)}</b> = the value curve at a TVL of ${usd(p.tvl)}<br>
    chance in ${state.h} months <b>${pct(r.odds)}</b> = (P(by day ${a + h}) − P(by day ${a})) ÷ (1 − P(by day ${a}))<br>P(by day ${a}) = ${pct(o.pred(p, a))} · P(by day ${a + h}) = ${pct(o.pred(p, a + h))}${p.age === null ? ' · age unrecorded, read as the median peer’s' : ''}<br>
    implied value <b>${usd(r.implied)}</b> · middle half ${usd(r.low)} to ${usd(r.high)} · rank range ${r.band.rankLo}–${r.band.rankHi}</p>
    <h3>Priced against its three nearest in size</h3>${table(['token that trades', 'TVL', 'market cap', 'cap ÷ TVL'], R.comps.slice().sort((x, y) => Math.abs(x.lt - p.lt) - Math.abs(y.lt - p.lt)).slice(0, 3).map((c) => `<tr><td>${esc(c.name)}</td>${td(usd(c.tvl))}${td(usd(c.cap))}${td((c.cap / c.tvl).toFixed(2) + '×')}</tr>`).join(''))}
    <h3>Farm plan: eight steps, each costed · priced on ${esc(e.chain)} at ${cash(e.gas)} a transaction</h3><ol class="steps">${P.farmSteps(r, e).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
    <h3>Does it pay, at your settings</h3>${table(['', ''], [line('plan size', cash(e.planUsd) + (s.sizeMode === 'tvl' ? ` · ${pct(s.sizePct, 2)} of TVL` : '')), line('what the launch returns', `${cash(e.gross)} = implied value × ${pct(s.share)} for users × plan ÷ TVL${s.haircut ? `, less ${pct(s.haircut)}` : ''}`), line('fees and time', `${cash(e.fees)} · ${e.txs} transactions · ${e.hours.toFixed(1)} hours over ${e.weeks} weeks`),
      line('net an hour', `<b>${cash(e.netPerHour)}</b> against a wage of ${cash(s.wage)} → <span class="v ${e.verdict}">${e.verdict}</span>`), line('pays that wage from a plan of', isFinite(e.breakeven) ? cash(e.breakeven) : 'no size: the fees outrun the return')].join(''))}
`;
  d.innerHTML = head + body + `<p class="footnote">${l.label}. A protocol here records no token: that is DefiLlama’s record, never proof that it has none.</p>`;
  d.hidden = false; d.scrollTop = 0;
}

/* ------------------------------------------------------------------------ events */
function draw() { drawCover(); drawKpis(); drawChecks(); drawSandbox(); drawView(); drawDrawer(); syncBar(); }
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'), act = t && t.getAttribute('data-act'), slug = t && t.getAttribute('data-slug'), k;
  if (!t) return;
  if (act === 'row') state.detail = state.detail === slug ? '' : slug;
  else if (act === 'tab') { state.tab = t.getAttribute('data-tab'); state.detail = ''; }
  else if (act === 'chip') state.lane = t.getAttribute('data-lane');
  else if (act === 'lane') { state.tab = 'ledger'; state.lane = t.getAttribute('data-lane'); }
  else if (act === 'toggle-offlist') state.hideOff = state.hideOff ? 0 : 1;
  else if (act === 'sort') { k = t.getAttribute('data-key'); state.dir = state.sort === k ? -state.dir : k === 'name' ? 1 : -1; state.sort = k; }
  else if (act === 'seg') { k = t.getAttribute('data-seg'); state[k] = k === 'sizeMode' ? t.getAttribute('data-val') : +t.getAttribute('data-val'); }
  else if (act === 'close') state.detail = '';
  else if (act === 'reset') { state = Object.assign({}, HOME); drawBar(); }
  draw(); writeUrl();
});
$('scrim').addEventListener('click', () => { state.detail = ''; draw(); writeUrl(); });
document.addEventListener('input', function (ev) {
  var k = ev.target.getAttribute('data-set'), label;
  if (!k) return;
  if (k === 'q') { state.q = ev.target.value; drawView(); }
  else { state[k] = +ev.target.value; label = document.querySelector(`[data-for="${k}"]`); if (label) label.textContent = k === 'share' || k === 'haircut' ? pct(state[k]) : k === 'sizePct' ? pct(state[k], 2) : cash(state[k]); drawKpis(); drawView(); drawDrawer(); }
  writeUrl();
});
document.addEventListener('change', (ev) => { var k = ev.target.getAttribute('data-set'); if (k === 'cat' || k === 'chain') { state[k] = ev.target.value; drawView(); writeUrl(); } });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && state.detail) { state.detail = ''; draw(); writeUrl(); } });
readUrl();
drawBar();
draw();
})();
