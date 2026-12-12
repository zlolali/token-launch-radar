// Launch Ledger's page: model.js rebuilds the board here on every load and plan.js prices every protocol;
// this file draws both and keeps each choice in the URL. The screenshots are this page as it stands:
// 1 the board; 2 ?detail=<slug>, a drawer; 3 the Tokens tab, filtered and sorted; 4 three pinned rows compared.
(function () {
'use strict';
var M = window.LaunchLedgerModel, P = window.LaunchLedgerPlan, S = window.SNAPSHOT, LN = Math.LN10, R = M.build(S), DEF = P.DEFAULTS, LANE = {}, ROW = {}, $ = (id) => document.getElementById(id);
R.lanes.forEach((l) => { LANE[l.key] = l; });
R.rows.forEach((r) => { ROW[r.p.slug] = r; });
var esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
var usd = (n) => { var a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : a.toFixed(2)); };
var cash = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) < 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
var pct = (x, d) => (x * 100).toFixed(d || 0) + '%';
var growth = (n) => n === null ? 'unreported' : (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1) + '%';
var age = (a) => a === null ? 'unrecorded' : a < 60 ? a + 'd' : a < 365 ? Math.round(a / 30.4) + 'mo' : (a / 365).toFixed(1).replace('.0', '') + 'y';
var td = (v, c) => '<td class="r num ' + (c || '') + '">' + v + '</td>';
var tiny = (s, c) => '<span class="tiny' + (c ? ' ' + c : '') + '">' + s + '</span>';
var tag = (l) => '<span class="tag ' + l.tone + '-bg ' + l.tone + '">' + l.short + '</span>';
var signed = (x, d) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(d);
var DASH = '<span class="mute">—</span>';
var kpi = (a, b, c) => '<div class="kpi"><div class="lab">' + a + '</div><div class="big num">' + b + '</div><div class="sub">' + c + '</div></div>';
var why = { 'aside.category': (p) => p.cat.toLowerCase(), 'aside.product': () => 'a staking product', 'aside.version': () => 'a versioned release' };

/* state, kept in the URL */
var state = { tab: 'board', q: '', cat: '', chain: '', lane: '', ver: '', sort: '', dir: 1, detail: '', h: 12, sizePct: DEF.sizePct, share: DEF.share, wage: DEF.wage, pins: [] }, HOME = Object.assign({}, state), modal = 0;
var settings = () => ({ sizePct: state.sizePct, share: state.share, haircut: DEF.haircut, wage: state.wage, months: state.h });
function readUrl() { var p = new URLSearchParams(location.search), k, v; for (k in state) { v = p.get(k); if (v !== null) state[k] = typeof state[k] === 'number' ? (isNaN(+v) ? state[k] : +v) : state[k].join ? v.split(',').filter(Boolean) : v; } }
function writeUrl() { var p = new URLSearchParams(), k, v; for (k in state) { v = state[k]; if (String(v) !== String(HOME[k])) p.set(k, v.join ? v.join(',') : v); } try { history.replaceState(null, '', location.pathname + (p + '' ? '?' + p : '')); } catch (e) { /* a browser that refuses */ } }

/* boards and rows */
/** The board at another horizon: the same value if it launches, the clock read at that many months. */
function boardAt(m) {
 if (m === 12) return R.rows;
 return R.rows.map((r) => { var o = M.launchOdds(R.odds.fit, r.p, m * 30.44), k = o / r.odds; return { p: r.p, lane: r.lane, valueIf: r.valueIf, odds: o, implied: r.valueIf * o, low: r.low * k, high: r.high * k, band: r.band }; })
  .sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1)).map((r, i) => { r.rank = i + 1; return r; });
}
var ledger = () => R.protocols.map((p) => ROW[p.slug] || { p: p, lane: p.lane });
var rows = () => state.tab === 'board' ? boardAt(state.h) : ledger().filter((r) => r.p.lane.slice(0, 5) === state.tab.slice(0, 5));
var KEY = {
 rank: (r) => r.rank || 1e9, name: (r) => r.p.name.toLowerCase(), tvl: (r) => r.p.tvl, cap: (r) => r.p.cap || 0,
 growth: (r) => r.p.growth === null ? -1e9 : r.p.growth, age: (r) => r.p.age === null ? -1 : r.p.age,
 odds: (r) => r.odds || 0, valueIf: (r) => r.rank ? r.valueIf : r.p.cap || 0, implied: (r) => r.implied || 0,
 net: (r) => r.e ? r.e.netPerHour : -1e9
};
/** The rows the filters keep, sorted as asked; each ranked one is priced by plan.js. */
function shown() {
 var q = state.q.trim().toLowerCase(), out = rows();
 out.forEach((r) => { r.e = r.rank ? P.economics(r, settings()) : null; });
 out = out.filter((r) => {
  var p = r.p, k = r.e && r.e.verdict;
  return (!state.lane || p.lane === state.lane) && !(state.ver && k !== state.ver) && !(state.cat && p.cat !== state.cat) && !(state.chain && p.chains.indexOf(state.chain) < 0) && !(q && (p.name + ' ' + p.slug).toLowerCase().indexOf(q) < 0);
 });
 var key = KEY[state.sort] || KEY[state.tab === 'token' ? 'cap' : state.tab === 'board' ? 'rank' : 'tvl'], dir = KEY[state.sort] ? state.dir : key === KEY.tvl || key === KEY.cap ? -1 : 1;
 return out.sort((a, b) => ((typeof key(a) === 'string' ? (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) : key(a) - key(b)) * dir || (a.p.slug < b.p.slug ? -1 : 1)));
}

/* the cover */
var byKey = (list) => { var o = {}; list.forEach((r) => { if (r.key) o[r.key] = r; }); return o; };
var kept = (x) => x.rows.filter((r) => r.verdict === 'kept').length;
var controlFails = () => byKey(R.value.rows).noise.verdict === 'fails' && byKey(R.odds.rows).noise.verdict === 'fails';
/** How many rows pay the wage, sit marginal or lose money at this horizon and plan. */
function tally() { var t = {}; boardAt(state.h).forEach((r) => { var k = P.economics(r, settings()).verdict; t[k] = (t[k] || 0) + 1; }); return t; }
function drawKpis() {
 var c = R.counts, v = R.value, o = R.odds, t = tally(), b = o.rows[0], f = v.rows[0];
 $('kpis').innerHTML =
  kpi('Value, held out', `×${v.miss.loo.toFixed(2)} · ×${v.miss.wf.toFixed(2)}`, `median miss, leave-one-out · walk-forward on ${c.comps} tokens that trade; a flat multiple misses ×${f.loo.toFixed(2)} · ×${f.wf.toFixed(2)}`) +
  kpi('Odds, out of fold', `${o.score.oof.toFixed(3)} · ${o.score.auc.toFixed(2)}`, `Brier · AUC, ten-fold over ${R.peers.length} peers; the base rate alone scores ${b.oof.toFixed(3)} and calls ${pct(b.right)} right, this fit ${pct(o.score.right)}`) +
  kpi('Terms kept: value · odds', `${kept(v)} of ${v.rows.length - 1} · ${kept(o)} of ${o.rows.length - 1}`, 'a term stays only if it lowers the miss twice by a hundredth; ' + (controlFails() ? 'the noise control fails both tests' : 'the noise control does not fail')) +
  kpi('Pays the wage', `${t.FARM || 0} of ${c.ranked}`, `${t.MARGINAL || 0} marginal and ${t.SKIP || 0} skip, after fees at your plan`);
}
/** The kept terms with their coefficients, in the order the fit reads them. */
var terms = (list, kept, coef, sep) => { var i = 0; return list.filter((r) => r.key && kept[r.key]).map((r) => { var v = coef[++i]; return (v < 0 ? '− ' : '+ ') + Math.abs(v).toFixed(Math.abs(v) < 1 ? 3 : 2) + ' × ' + r.label; }).join(sep || ' '); };
/** The formula, then every term tried, in the order of its own fit, against both tests. */
function modelPanels() {
 var v = R.value, o = R.odds, b = v.fit.b, w = o.fit.w, h = Math.round(state.h * 30.44), tone = { kept: 'ok', dropped: 'mute', fails: 'bad', passes: 'bad' };
 var vk = byKey(v.rows), ok = byKey(o.rows), cell = (r, k, d) => r ? `<td class="r num">${r[k].toFixed(d)}${tiny(' · ' + r.wf.toFixed(d))}<i class="${tone[r.verdict] || ''}">${r.verdict}</i></td>` : '<td class="r mute">—</td>';
 return `<div class="panel"><h2>How one row gets its implied value</h2>
  <p class="eq">value if it launches = ${b ? `e^(${b[0].toFixed(2)} ${terms(v.rows, v.kept, b)})` : `TVL × ${Math.exp(v.fit.st.flat).toFixed(2)}`}<br>chance it launches = (P(age + ${h}d) − P(age)) ÷ (1 − P(age)), with P =${w ? `σ(${w[0].toFixed(2)}${terms(o.rows, o.kept, w, '<br>')}<br>)` : ` the base rate, ${pct(o.fit.st.rate)}`}</p>
  <p class="eq"><b>implied value = value if it launches × the chance it launches</b></p>
  <p class="footnote">Every input is the snapshot’s own figure: TVL, its seven-day change, and how long it has run with no token.</p></div>
  <div class="panel"><h2>A term stays only if it lowers the miss twice</h2>
  <table class="terms"><tr><th>tried in order</th><th class="r">value · leave-one-out<br>· walk-forward</th><th class="r">odds · ten-fold<br>· walk-forward Brier</th></tr>
  <tr class="base"><td>none: flat multiple, base rate</td>${cell(v.rows[0], 'loo', 2)}${cell(o.rows[0], 'oof', 3)}</tr>
  ${['size', 'clock', 'category', 'chains', 'growth', 'age', 'noise'].map((k) => `<tr><td>+ ${(vk[k] || ok[k]).label}</td>${cell(vk[k], 'loo', 2)}${cell(ok[k], 'oof', 3)}</tr>`).join('')}</table>
  <p class="footnote">Lower is better. The week fell for ${v.fell} of the ${R.counts.comps} tokens, so their 7-day change prices nothing here: it enters through the odds, where both tests keep it. ${controlFails() ? 'The control is noise, and it fails.' : 'The control is noise, and it does not fail.'}</p></div>`;
}
function accountingPanel() {
 var c = R.counts, total = R.lanes.reduce((t, l) => t + l.n, 0), off = R.rows.filter((r) => r.lane === 'rank.offlist');
 var top = R.protocols.filter((p) => p.lane.slice(0, 5) === 'aside').sort((a, b) => b.tvl - a.tvl).slice(0, 7), span = (c) => c.hi >= 1e5 ? c.lo / 365 + 'y and over' : c.lo >= 365 ? c.lo / 365 + '–' + c.hi / 365 + 'y' : c.lo + '–' + c.hi + 'd';
 var clock = (c) => `<td>${span(c)}</td><td class="r num"><b>${pct(c.share)}</b></td>`;
 return `<div class="panel"><h2>Every one of ${total} protocols in exactly one lane, for one stated reason</h2>
  <p class="eq"><b>${total}</b> = <b>${c.ranked} ranked</b> + <b>${c.token} whose token already trades</b> + <b>${c.aside} set aside</b></p>
  <div class="pills">${R.lanes.map((l) => `<span class="pill ${l.tone}-bg ${l.tone}" data-act="lane" data-lane="${l.key}">${l.short} <b>${l.n}</b></span>`).join('')}</div>
  <p class="note"><b>Never ranked: ${c.aside} set aside.</b> ${top.map((p) => `${esc(p.name)} (${why[p.lane](p)}) ${usd(p.tvl)}`).join(' · ')} and ${c.aside - top.length} more: an exchange, a bridge, a staking product or a release, never a protocol waiting for a token.</p>
  <p class="note"><b>Ranked, though not on the watchlist:</b> ${off.length} above the ${usd(S.floor_usd)} floor, among them ${off.slice(0, 3).map((r) => esc(r.p.name)).join(', ')}.</p>
  <p class="footnote">Click a lane to open it in its tab.</p></div>
  <div class="panel"><h2>The clock: peers that record a token, by how long they have run</h2>
  <table class="terms"><tr><th colspan="2">listed for</th><th colspan="2">listed for</th></tr>${[0, 1, 2].map((i) => `<tr>${clock(R.clock[i])}${clock(R.clock[i + 3])}</tr>`).join('')}</table>
  <p class="footnote">Range honesty: left out one at a time, <b>${pct(R.honesty.middleHalf)}</b> of real caps land in a printed middle half and <b>${pct(R.honesty.wide)}</b> in a wide one; they should hold 50 and 80.</p></div>`;
}
 /** What the page claims about itself, each claim computed here rather than typed. */
function drawChecks() {
 var board = M.toBoard(R, P), mine = M.boardFingerprint(board), n = R.protocols.length;
 var claims = [
  [`board.json rebuilt here · fingerprint ${mine}`, mine === window.BOARD_FINGERPRINT],
  [`ranks 1–${board.length} in order, values never rise`, board.every((r, i) => r.rank === i + 1 && (!i || r.implied_value_usd <= board[i - 1].implied_value_usd))],
  [`watchlist ${R.counts.watch} of ${S.watchlist.length} ranked`, S.watchlist.every((s) => ROW[s])],
  [`${n} protocols, each in exactly one lane`, R.lanes.reduce((t, l) => t + l.n, 0) === n && R.protocols.every((p) => LANE[p.lane])],
  ['8 costed steps on every row', board.every((r) => r.farm_steps.length === 8 && r.farm_steps.every((t) => t.length >= 20 && t.length <= 600))]
 ];
 $('checks').innerHTML = claims.map((c) => `<span class="${c[1] ? '' : 'bad'}">${c[1] ? '✓ ' : '✗ '}${c[0]}</span>`).join('');
}
function drawCover() {
 var c = R.counts, total = R.lanes.reduce((t, l) => t + l.n, 0);
 $('top').innerHTML = `<div class="brand">Launch Ledger</div><div class="stamp">DefiLlama snapshot ${S.as_of} · ${total} protocols · refitted in this page on every load · no network</div>`;
 $('lead').innerHTML = `<h1><em>${c.ranked} protocols</em> record no token. Each is priced, given its chance of a launch, and handed a plan that says what it costs.</h1>
  <p class="rule"><b>Implied value</b> = what a launch would be worth × the chance it launches within ${state.h} months. Both are fitted on this snapshot’s own records and tested out of sample first.</p>`;
 $('strip').innerHTML = modelPanels() + accountingPanel();
}

/* the controls */
function drawBar() {
 var cats = {}, chains = {};
 R.protocols.forEach((p) => { cats[p.cat] = 1; p.chains.forEach((c) => { chains[c] = 1; }); });
 var opt = (kind, obj) => `<select data-set="${kind}"><option value="">${kind === 'cat' ? 'All categories' : 'All chains'}</option>${Object.keys(obj).sort().map((k) => `<option${k === state[kind] ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
 $('bar').innerHTML = [['board', 'Board', R.counts.ranked], ['token', 'Tokens', R.counts.token], ['aside', 'Set aside', R.counts.aside]].map((t) => `<span class="tab" data-act="tab" data-tab="${t[0]}">${t[1]} <b>${t[2]}</b></span>`).join('') +
  `<input type="search" placeholder="Search name or slug" data-set="q" value="${esc(state.q)}">${opt('cat', cats)}${opt('chain', chains)}<span class="spacer"></span><button class="btn" data-act="compare">Compare</button><button class="btn" data-act="csv">CSV</button><button class="btn" data-act="reset">Reset</button>`;
}
function syncBar() {
 var compare = document.querySelector('[data-act="compare"]');
 document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === state.tab)));
 compare.textContent = state.pins.length ? 'Compare ' + state.pins.length : 'Compare'; compare.disabled = state.pins.length < 2;
}
/** The farm sandbox: the horizon and the plan re-price and re-rank the board without touching board.json. */
function drawSandbox() {
 var seg = `<span class="seg">${[3, 6, 12, 24].map((m) => `<b data-act="seg" data-val="${m}" aria-pressed="${state.h === m}">${m} mo</b>`).join('')}</span>`;
 var range = (name, min, max, step, label, shown) => `<label>${label} <input type="range" min="${min}" max="${max}" step="${step}" value="${state[name]}" data-set="${name}"> <b class="num" data-for="${name}">${shown}</b></label>`;
 $('sandbox').hidden = state.tab !== 'board';
 $('sandbox').innerHTML = `<b>Farm sandbox</b><label>Horizon ${seg}</label>` + range('sizePct', 0.0002, 0.005, 0.0001, 'Plan size', pct(state.sizePct, 2) + ' of TVL') + range('share', 0.02, 0.2, 0.01, 'For users', pct(state.share)) + range('wage', 5, 100, 5, 'Wage', cash(state.wage) + '/h') + (state.h !== 12 ? `<span class="mute">re-ranked at ${state.h} months</span>` : '');
}

/* the views */
var COLS = [['rank', '# · rank range', 1], ['name', 'Protocol', 0], ['', 'Category · chains', 0], ['tvl', 'TVL', 1], ['growth', '7-day', 1], ['age', 'No token for', 1], ['odds', 'Launch odds', 1], ['valueIf', 'If it launches', 1], ['implied', 'Implied value · range', 1], ['net', 'Net an hour', 1]];
var HEAD = { token: { rank: 'Row', age: 'Listed for', odds: 'Cap ÷ TVL', valueIf: 'Market cap', implied: 'The curve prints · real cap ÷ print' }, aside: { rank: 'Row', age: 'Listed for', odds: 'Lane', implied: 'Why it is set aside' } };
var cols = () => COLS.slice(0, state.tab === 'board' ? 10 : 9).map((c) => state.tab === 'board' ? c : [c[0], HEAD[state.tab][c[0]] || c[1], c[2]]);
function sheet(list) {
 return `<div class="sheet"><table class="grid"><thead><tr>${cols().map((c) => `<th class="${c[2] ? 'r ' : ''}${c[0] && state.sort === c[0] ? 'on' : ''}"${c[0] ? ` data-act="sort" data-key="${c[0]}"` : ''}>${c[1]}${c[0] && state.sort === c[0] ? (state.dir > 0 ? ' ▴' : ' ▾') : ''}</th>`).join('')}</tr></thead><tbody>${
  list.length ? list.map(cell).join('') : `<tr class="empty"><td colspan="${cols().length}">No protocol matches.</td></tr>`}</tbody></table></div>`;
}
function cell(r, i) {
 var p = r.p, e = r.e, pinned = state.pins.indexOf(p.slug) >= 0, lo, hi, print, pr;
 if (r.rank) {
  lo = M.clamp(Math.log(r.low / 1e4) / LN * 14.3, 0, 98); hi = Math.max(lo + 1.5, M.clamp(Math.log(r.high / 1e4) / LN * 14.3, 0, 100));
  print = `<b>${usd(r.implied)}</b><span class="band"><u></u><s style="left:${lo.toFixed(0)}%;width:${(hi - lo).toFixed(0)}%"></s></span><br>${tiny(usd(r.low) + ' to ' + usd(r.high))}`;
 } else if (p.cap && !p.comp) print = tiny('no comparable: a product or a release');
 else if (p.cap) { pr = Math.exp(R.value.fit.pred(p)); print = usd(pr) + '<br>' + tiny('real cap ' + (p.cap / pr).toFixed(1) + '× the print'); }
 else print = tiny(p.token ? 'no cap on record' : why[p.lane](p));
 return `<tr class="${pinned ? 'pin' : ''}" data-act="row" data-slug="${p.slug}"><td class="r num">${r.rank ? `<b>${r.rank}</b>${tiny(' · rank ' + r.band.rankLo + '–' + r.band.rankHi)}` : i + 1}</td>
  <td>${r.rank ? `<input type="checkbox" class="pinbox" data-act="pin" data-slug="${p.slug}" aria-label="Pin to compare"${pinned ? ' checked' : ''}>` : ''}<b>${esc(p.name)}</b>${tag(LANE[p.lane])}<br>${tiny(esc(p.slug))}</td><td>${esc(p.cat)}<br>${tiny(esc(p.chains.slice(0, 2).join(', ')) + (p.chains.length > 2 ? ' +' + (p.chains.length - 2) : ''))}</td>
  ${td(usd(p.tvl))}${td(growth(p.growth), p.growth === null ? 'mute' : p.growth < 0 ? 'down' : 'up')}${td(age(p.age))}
  ${td(r.rank ? `<span class="o"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}` : p.token ? (p.cap ? (p.cap / p.tvl).toFixed(2) + '×' : DASH) : LANE[p.lane].short)}
  ${td(r.rank ? usd(r.valueIf) : p.cap ? usd(p.cap) : DASH)}${td(print)}
  ${r.rank ? td(`<span class="v ${e.verdict}">${e.verdict}</span><br>${tiny(cash(e.netPerHour) + '/h', e.netPerHour < 0 ? 'down' : '')}`) : ''}
</tr>`;
}
function drawView() {
 var list = shown(), board = state.tab === 'board', c = R.counts, t = board ? tally() : null;
 var note = board ? (state.h !== 12 ? ` · re-ranked at a horizon of ${state.h} months` : '') : state.tab === 'token' ? ' · the comparables the value curve is fitted on' : ' · an exchange, a bridge, a staking product or a release';
 var chip = (act, on, text, extra) => `<span class="chip${on ? ' on' : ''}" data-act="${act}"${extra}>${text}</span>`;
 $('view').innerHTML = `<div class="caption"><b>${list.length} of ${board ? c.ranked : state.tab === 'token' ? c.token : c.aside}</b> protocols shown${note}${
  board ? ['FARM', 'MARGINAL', 'SKIP'].map((k) => chip('verdict', state.ver === k, k.toLowerCase() + ' ' + (t[k] || 0), ` data-ver="${k}"`)).join('') : ''}<span class="spacer"></span>${tiny('Click a header to sort · click a row for its detail · tick a box to compare')}</div>${sheet(list)}`;
}

/* detail */
var find = (slug) => ROW[slug] || ledger().filter((r) => r.p.slug === slug)[0];
var table = (head, body) => `<table class="terms plain"><tr>${head.map((h) => `<th class="${h ? 'r' : ''}"></th>`).join('')}</tr>${body}</table>`;
/** One row through the fits, term by term: the figure each term read and what it added. */
function worked(r, h) {
 var v = R.value, o = R.odds, p = r.p, a = p.ageFit, of = (x) => x.rows.filter((t) => t.key && x.kept[t.key]), now = pct(o.fit.pred(p, a)), later = pct(o.fit.pred(p, a + h));
 var vp = v.fit.parts(p), op = o.fit.parts(p, a), op2 = o.fit.parts(p, a + h), sum = (x) => x.reduce((t, y) => t + y, 0), mean = ' from the peers’ mean';
 var saw = { clock: `log age ${p.clock.toFixed(2)}, ${signed(p.clock - o.fit.st.clock, 2)}${mean}`, size: `log TVL ${p.lt10.toFixed(2)}, ${signed(p.lt10 - o.fit.st.lt10, 2)}${mean}`, category: `${p.cat}: ${pct(o.fit.st.catShare(p.cat))} of its peers record a token`, growth: `7-day change ${growth(p.growth)}`, bend: 'the clock, squared' };
 var line = (c, i, x, f) => signed(c, 2) + (i ? ' ← ' + of(x)[i - 1].label + ' (' + f(of(x)[i - 1]) + ')' : '  start');
 return `<h3>How the implied value is worked out, term by term</h3><p class="working">value if it launches <b>${usd(r.valueIf)}</b>, in logs<br>${vp.map((c, i) => line(c, i, v, () => `ln TVL ${p.lt.toFixed(2)}, ${signed(p.lt - v.fit.st.lt, 2)}${mean}`)).join('<br>')}<br>${signed(sum(vp), 2)} = e^${sum(vp).toFixed(2)}</p>
  <p class="working">chance it launches, in log odds · now → in ${state.h} months<br>${op.map((c, i) => line(c, i, o, (t) => saw[t.key]) + ' → ' + signed(op2[i], 2)).join('<br>')}<br>${signed(sum(op), 2)} → ${signed(sum(op2), 2)} = P ${now} → ${later}</p>
  <p class="working">chance in ${state.h} months <b>${pct(r.odds)}</b> = (${later} − ${now}) ÷ (1 − ${now})<br>implied value <b>${usd(r.implied)}</b> · middle half ${usd(r.low)} to ${usd(r.high)} · rank range ${r.band.rankLo}–${r.band.rankHi}</p>${p.age === null ? '<p class="footnote">Age unrecorded: read as the median peer’s.</p>' : ''}`;
}
function drawDrawer() {
 var r = state.detail && find(state.detail), d = $('drawer'), line = (a, v) => `<tr><td>${a}</td><td class="r">${v}</td></tr>`;
 if (!r) { d.hidden = true; return; }
 var p = r.p, l = LANE[r.lane], s = settings(), e = r.rank ? P.economics(r, s) : null, print = Math.exp(R.value.fit.pred(p));
 var head = `<button class="btn" data-act="close" style="float:right">Close</button><h2>${esc(p.name)}</h2><p class="kind">${r.rank ? `#${r.rank} of ${R.counts.ranked} · ` : ''}${tag(l)} · ${esc(p.cat)} · ${esc(p.chains.join(', ') || 'no chain recorded')}<br>TVL <b>${usd(p.tvl)}</b> · 7-day <b>${growth(p.growth)}</b> · no token for <b>${age(p.age)}</b>${r.rank ? ` · implied value <b>${usd(r.implied)}</b>` : p.cap ? ` · market cap <b>${usd(p.cap)}</b>` : ''}</p>`;
 var body = !r.rank ? `<h3>Why it is not on the board</h3><p class="note">${l.label}. ${p.token ? p.cap ? (p.comp ? `One of the ${R.counts.comps} comparables the value curve is fitted on: it prints ${usd(print)} for this TVL, the real cap is ${usd(p.cap)}, ${(p.cap / print).toFixed(1)} times that.` : 'A product or a release, so no comparable for a launch.') : 'No usable cap on record: it counts toward the odds and prices nothing.' : ''}</p>` : worked(r, Math.round(state.h * 30.44)) +
  `<h3>Nearest in size among the tokens that trade</h3><p class="note">${R.comps.slice().sort((x, y) => Math.abs(x.lt - p.lt) - Math.abs(y.lt - p.lt)).slice(0, 3).map((c) => `${esc(c.name)}: ${usd(c.tvl)} of TVL, a cap of ${usd(c.cap)}, ${(c.cap / c.tvl).toFixed(2)}×`).join(' · ')}</p>
  <h3>Farm plan: eight steps, each costed · priced on ${esc(e.chain)} at ${cash(e.gas)} a transaction</h3><ol class="steps">${P.farmSteps(r, e).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
  <h3>Does it pay, at your settings</h3>${table([], [line('plan size', cash(e.planUsd) + ' · ' + pct(s.sizePct, 2) + ' of TVL'), line('what the launch returns', `${cash(e.gross)} = implied value × ${pct(s.share)} for users, less a ${pct(s.haircut)} haircut`), line('fees and time', `${cash(e.fees)} · ${e.txs} transactions · ${e.hours.toFixed(1)} hours over ${e.weeks} weeks`),
   line('net an hour', `<b>${cash(e.netPerHour)}</b> against a wage of ${cash(s.wage)} → <span class="v ${e.verdict}">${e.verdict}</span>`)].join(''))}`;
 d.innerHTML = head + body + `<p class="footnote">${l.label}. A protocol here records no token: that is DefiLlama’s record, never proof that it has none.</p>`;
 d.hidden = false; d.scrollTop = 0;
}

/* compare, download */
/** The pinned rows side by side; the best figure on a line is marked. */
function compare() {
 var list = state.pins.map(find).filter((r) => r && r.rank).slice(0, 6), es = list.map((r) => P.economics(r, settings()));
 var line = (label, show, by, low) => {
  var vals = list.map((r, i) => by(r, es[i])), at = vals.indexOf(low ? Math.min.apply(null, vals) : Math.max.apply(null, vals));
  return `<tr><th>${label}</th>${list.map((r, i) => `<td class="r num${i === at ? ' best' : ''}">${show(r, es[i])}</td>`).join('')}</tr>`;
 };
 return `<button class="btn" data-act="close" style="float:right">Close</button><h2>Compare ${list.length} protocols</h2><table class="cmp"><tr><th></th>${list.map((r) => `<th>${esc(r.p.name)}</th>`).join('')}</tr>${[
  line('rank', (r) => '#' + r.rank, (r) => -r.rank), line('TVL', (r) => usd(r.p.tvl), (r) => r.p.tvl), line('no token for', (r) => age(r.p.age), (r) => r.p.age || 0),
  line(`launch odds, ${state.h} months`, (r) => pct(r.odds), (r) => r.odds), line('value if it launches', (r) => usd(r.valueIf), (r) => r.valueIf), line('implied value', (r) => usd(r.implied), (r) => r.implied),
  line('net an hour', (r, e) => cash(e.netPerHour), (r, e) => e.netPerHour), line('verdict', (r, e) => `<span class="v ${e.verdict}">${e.verdict}</span>`, (r, e) => e.netPerHour)
 ].join('')}</table>`;
}
function drawModal() { $('scrim').hidden = !state.detail && !modal; $('modal').hidden = !modal; if (modal) $('modal').innerHTML = compare(); }
/** The board rows on screen as a CSV file for a spreadsheet. */
function exportCsv() {
 var rows = M.toBoard(R, P).filter((r) => shown().some((x) => x.p.slug === r.slug)).map((r) => Object.assign({}, r, r.band, r.farm)), head, a;
 if (!rows.length) return;
 head = Object.keys(rows[0]); a = document.createElement('a');
 a.href = URL.createObjectURL(new Blob([[head].concat(rows.map((r) => head.map((k) => '"' + String(r[k] == null ? '' : r[k]).replace(/"/g, '""') + '"'))).map((r) => r.join(',')).join('\n')], { type: 'text/csv' }));
 a.download = 'launch-ledger-board.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/* events */
function draw() { drawCover(); drawKpis(); drawChecks(); drawSandbox(); drawView(); drawDrawer(); drawModal(); syncBar(); }
document.addEventListener('click', function (ev) {
 var t = ev.target.closest('[data-act]'), act = t && t.getAttribute('data-act'), slug = t && t.getAttribute('data-slug'), k, i;
 if (!t) return;
 if (act === 'row') state.detail = state.detail === slug ? '' : slug;
 else if (act === 'tab') { state.tab = t.getAttribute('data-tab'); state.detail = ''; state.lane = ''; }
 else if (act === 'chip') state.lane = t.getAttribute('data-lane');
 else if (act === 'verdict') { k = t.getAttribute('data-ver'); state.ver = state.ver === k ? '' : k; }
 else if (act === 'lane') { k = t.getAttribute('data-lane'); state.tab = k.slice(0, 5) === 'rank.' ? 'board' : k.slice(0, 5); state.lane = k; }
 else if (act === 'sort') { k = t.getAttribute('data-key'); state.dir = state.sort === k ? -state.dir : k === 'name' ? 1 : -1; state.sort = k; }
 else if (act === 'seg') state.h = +t.getAttribute('data-val');
 else if (act === 'pin') { i = state.pins.indexOf(slug); if (i < 0) state.pins.push(slug); else state.pins.splice(i, 1); }
 else if (act === 'compare') { modal = 1; state.detail = ''; }
 else if (act === 'csv') exportCsv();
 else if (act === 'close') { state.detail = ''; modal = 0; }
 else if (act === 'reset') { state = Object.assign({}, HOME, { pins: [] }); modal = 0; drawBar(); }
 draw(); writeUrl();
});
$('scrim').addEventListener('click', () => { state.detail = ''; modal = 0; draw(); writeUrl(); });
document.addEventListener('input', function (ev) {
 var k = ev.target.getAttribute('data-set'), label;
 if (k === 'q') { state.q = ev.target.value; drawView(); }
 else if (k) {
  state[k] = +ev.target.value; label = document.querySelector(`[data-for="${k}"]`); if (label) label.textContent = k === 'share' ? pct(state[k]) : k === 'sizePct' ? pct(state[k], 2) + ' of TVL' : cash(state[k]) + '/h';
  drawKpis(); drawDrawer(); drawView();
 }
 writeUrl();
});
document.addEventListener('change', (ev) => { var k = ev.target.getAttribute('data-set'); if (k === 'cat' || k === 'chain') { state[k] = ev.target.value; drawView(); writeUrl(); } });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && (state.detail || modal)) { state.detail = ''; modal = 0; draw(); writeUrl(); } });
readUrl();
drawBar();
draw();
})();
