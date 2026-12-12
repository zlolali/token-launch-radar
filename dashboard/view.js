// Launch Ledger's page: model.js rebuilds the board here on every load and plan.js prices every protocol;
// this file draws both and keeps each choice in the URL. Screenshots: 1 the board; 2 ?detail=<slug>, a drawer;
// 3 the Tokens tab, filtered and sorted; 4 three pinned rows compared.
(function () {
'use strict';
var M = window.LaunchLedgerModel, P = window.LaunchLedgerPlan, S = window.SNAPSHOT, LN = Math.LN10, R = M.build(S), DEF = P.DEFAULTS, LANE = {}, ROW = {}, BEST = null, $ = (id) => document.getElementById(id);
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
var tag = (l) => '<span class="tag ' + l.tone + '">' + l.short + '</span>';
var signed = (x, d) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(d);
var DASH = '<span class="mute">—</span>';
var kpi = (a, b, c) => '<div class="kpi"><div class="lab">' + a + '</div><div class="big num">' + b + '</div><div class="sub">' + c + '</div></div>';
var why = { 'aside.category': (p) => p.cat.toLowerCase(), 'aside.product': () => 'a staking product', 'aside.version': () => 'a versioned release' };

/* state, kept in the URL */
var state = { tab: 'board', q: '', cat: '', chain: '', lane: '', ver: '', sort: '', dir: 1, detail: '', h: 12, cmp: 0, sizePct: DEF.sizePct, share: DEF.share, wage: DEF.wage, pins: [] }, HOME = Object.assign({}, state);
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
var comparing = () => state.cmp === 1 && state.pins.length > 1;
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
 if (comparing()) out = out.filter((r) => state.pins.indexOf(r.p.slug) >= 0);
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
 var c = R.counts, v = R.value, o = R.odds, t = tally(), b = o.rows[0], f = v.rows[0], best = Math.max(...R.rows.map((r) => P.economics(r, settings()).netPerHour));
 $('kpis').innerHTML =
  kpi('Value, held out', `×${v.miss.loo.toFixed(2)} · ×${v.miss.wf.toFixed(2)}`, `median miss, left out · walk-forward, on ${c.comps} tokens that trade; a flat multiple misses ×${f.loo.toFixed(2)} · ×${f.wf.toFixed(2)}`) +
  kpi('Range honesty', `${pct(R.honesty.middleHalf)} · ${pct(R.honesty.wide)}`, 'of real caps land in the printed middle half · wide range, which claim 50 and 80') +
  kpi('Odds, out of fold', `${o.score.oof.toFixed(3)} · ${o.score.auc.toFixed(2)}`, `Brier · AUC over ${R.peers.length} peers; the base rate alone scores ${b.oof.toFixed(3)} and calls ${pct(b.right)} right, this fit ${pct(o.score.right)}`) +
  kpi('Terms kept: value · odds', `${kept(v)} of ${v.rows.length - 1} · ${kept(o)} of ${o.rows.length - 1}`, 'a term stays only if it lowers the miss twice; ' + (controlFails() ? 'the noise control fails both tests' : 'the noise control does not fail')) +
  kpi('Pays the wage', `${t.FARM || 0} of ${c.ranked}`, `${t.MARGINAL || 0} marginal and ${t.SKIP || 0} skip after fees; the best hour pays ${cash(best)}`);
}
function drawAccounting() {
 var c = R.counts, total = R.lanes.reduce((t, l) => t + l.n, 0);
 var top = R.protocols.filter((p) => p.lane.slice(0, 5) === 'aside').sort((a, b) => b.tvl - a.tvl).slice(0, 6);
 $('acct').innerHTML = `<div class="lanes"><h2>Every one of ${total} protocols in exactly one lane, for one stated reason</h2><div class="stack">${R.lanes.map((l) => `<span class="${l.tone}" style="width:${(l.n / total * 100).toFixed(2)}%"></span>`).join('')}</div></div>
  <div class="pills">${R.lanes.map((l) => `<span class="pill ${l.tone}" data-act="lane" data-lane="${l.key}">${l.short} <b>${l.n}</b></span>`).join('')}</div>
  <p><b>Never ranked: ${c.aside} set aside:</b> ${top.map((p) => `${esc(p.name)} (${why[p.lane](p)}) ${usd(p.tvl)}`).join(' · ')} and ${c.aside - top.length} more: an exchange, a bridge, a staking product or a release, never a protocol waiting for a token.</p>`;
}
var terms = (list, kept, coef, sep) => { var i = 0; return list.filter((r) => r.key && kept[r.key]).map((r) => { var v = coef[++i]; return (v < 0 ? '− ' : '+ ') + Math.abs(v).toFixed(Math.abs(v) < 1 ? 3 : 2) + ' × ' + r.label; }).join(sep || ' '); };
function clockBars() {
 var span = (c) => c.hi >= 1e5 ? '3y +' : c.lo >= 365 ? c.lo / 365 + '–' + c.hi / 365 + 'y' : c.lo + '–' + c.hi + 'd';
 return `<div class="bars">${R.clock.map((c) => `<i style="height:${Math.round(c.share * 100)}%"><b>${pct(c.share)}</b></i>`).join('')}</div><div class="axis">${R.clock.map((c) => `<span>${span(c)}</span>`).join('')}</div>`;
}
/** The size curve over the tokens it is fitted on: log TVL across, log cap up. */
function scatter() {
 var cs = R.comps, n = R.value.noise, f = R.value.fit, x0 = Math.floor(Math.min(...cs.map((c) => c.lt10))), x1 = Math.ceil(Math.max(...cs.map((c) => c.lt10))), y0 = Math.floor(Math.min(...cs.map((c) => c.ly)) / LN), y1 = Math.ceil(Math.max(...cs.map((c) => c.ly)) / LN), t = [];
 var X = (x) => 52 + (x - x0) / (x1 - x0) * 396, Y = (y) => 150 - (y - y0) / (y1 - y0) * 138, line = (x, d) => Y((f.pred(Object.assign({}, cs[0], { lt: x * LN })) + d) / LN), lab = (x) => x >= 9 ? '$' + Math.pow(10, x - 9) + 'B' : '$' + Math.pow(10, x - 6) + 'M', v;
 for (v = x0; v <= x1; v++) t.push(`<text x="${X(v)}" y="166" text-anchor="middle">${lab(v)}</text><text x="46" y="${(Y(v + 1) + 4).toFixed(1)}" text-anchor="end">${lab(v + 1)}</text>`);
 return `<svg class="chart" viewBox="0 0 480 170""><path class="axis" d="M52 8V150H448"/>${[n.r90, n.r25].map((d) => `<polygon class="band" style="opacity:${d === n.r25 ? 0.8 : 0.4}" points="${X(x0)},${line(x0, d).toFixed(1)} ${X(x1)},${line(x1, d).toFixed(1)} ${X(x1)},${line(x1, -d).toFixed(1)} ${X(x0)},${line(x0, -d).toFixed(1)}"/>`).join('')}<line class="fit" x1="${X(x0)}" y1="${line(x0, 0).toFixed(1)}" x2="${X(x1)}" y2="${line(x1, 0).toFixed(1)}"/>${cs.map((c) => `<circle cx="${X(c.lt10).toFixed(1)}" cy="${Y(c.ly / LN).toFixed(1)}" r="3"/>`).join('')}${t.join('')}</svg>`;
}
function drawEvidence() {
 var v = R.value, o = R.odds, b = v.fit.b, w = o.fit.w, h = Math.round(state.h * 30.44), tone = { kept: 'ok', dropped: 'mute', fails: 'bad', passes: 'bad' };
 var vk = byKey(v.rows), ok = byKey(o.rows), cell = (r, k, d) => r ? `<td class="r num">${r[k].toFixed(d)}${tiny(' · ' + r.wf.toFixed(d))}<i class="${tone[r.verdict] || ''}">${r.verdict}</i></td>` : '<td class="r mute">—</td>';
 $('strip').innerHTML =
  `<div class="panel"><h2>How one row gets its implied value</h2>
  <p class="eq">value if it launches = ${b ? `e^(${b[0].toFixed(2)}${terms(v.rows, v.kept, b, '<br>')})` : `TVL × ${Math.exp(v.fit.st.flat).toFixed(2)}`}<br>chance it launches = (P(age + ${h}d) − P(age))<br>÷ (1 − P(age)), with P =${w ? ` σ(${w[0].toFixed(2)}${terms(o.rows, o.kept, w, '<br>')})` : ` the base rate, ${pct(o.fit.st.rate)}`}</p>
  <p class="eq"><b>implied value = value if it launches × the chance it launches</b></p><h4>The clock: peers with a token, by how long they have run</h4>${clockBars()}</div>
  <div class="panel"><h2>A term stays only if it lowers the miss twice</h2>
  <table class="terms"><tr><th>tried in order</th><th class="r">value<br>leave-out · walk</th><th class="r">odds<br>ten-fold · walk</th></tr>
  <tr class="base"><td>none: flat multiple, base rate</td>${cell(v.rows[0], 'loo', 2)}${cell(o.rows[0], 'oof', 3)}</tr>
  ${['size', 'clock', 'category', 'chains', 'growth', 'bend', 'family', 'age', 'noise'].map((k) => `<tr><td>+ ${(vk[k] || ok[k]).label}</td>${cell(vk[k], 'loo', 2)}${cell(ok[k], 'oof', 3)}</tr>`).join('')}</table>
  <p class="footnote">Lower is better. The week fell for ${v.fell} of the ${R.counts.comps} tokens, so their 7-day change prices nothing here: it enters through the odds, where both tests keep it.</p></div>
  <div class="panel"><h2>The size curve, on the ${R.counts.comps} tokens that trade</h2>${scatter()}
  <p class="footnote">Each dot is a token that trades. The line is the one term the tests kept, cap ∝ TVL<sup>${v.slope.toFixed(2)}</sup>; the bands are what a row prints, and they hold <b>${pct(R.honesty.middleHalf)}</b> and <b>${pct(R.honesty.wide)}</b> of real caps.</p></div>`;
}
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
 $('top').innerHTML = `<div class="mast"><div class="brand">Launch Ledger</div><div class="stamp">DefiLlama snapshot ${S.as_of} · ${total} protocols · refitted in this page on every load · no network</div></div>
  <div class="lead"><h1><em>${c.ranked} protocols</em> record no token. Each is priced, given its odds, and handed a plan that says what it costs.</h1></div>`;
}

/* the controls */
function drawBar() {
 var cats = {}, chains = {};
 R.protocols.forEach((p) => { cats[p.cat] = 1; p.chains.forEach((c) => { chains[c] = 1; }); });
 var opt = (kind, obj) => `<select data-set="${kind}"><option value="">${kind === 'cat' ? 'All categories' : 'All chains'}</option>${Object.keys(obj).sort().map((k) => `<option${k === state[kind] ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
 $('bar').innerHTML = [['board', 'Board', R.counts.ranked], ['token', 'Tokens', R.counts.token], ['aside', 'Set aside', R.counts.aside]].map((t) => `<span class="tab" data-act="tab" data-tab="${t[0]}">${t[1]} <b>${t[2]}</b></span>`).join('') +
  `<input type="search" placeholder="Search" data-set="q" value="${esc(state.q)}">${opt('cat', cats)}${opt('chain', chains)}<span class="spacer"></span><button class="btn" data-act="compare">Compare</button><button class="btn" data-act="reset">Reset</button>`;
}
function syncBar() {
 var compare = document.querySelector('[data-act="compare"]');
 document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === state.tab)));
 compare.textContent = comparing() ? 'Stop comparing' : state.pins.length > 1 ? 'Compare ' + state.pins.length : 'Compare'; compare.disabled = state.pins.length < 2;
}
/** The farm sandbox: the horizon and the plan re-price and re-rank the board without touching board.json. */
function drawSandbox() {
 var seg = `<span class="seg">${[3, 6, 12, 24].map((m) => `<b data-act="seg" data-val="${m}" aria-pressed="${state.h === m}">${m} mo</b>`).join('')}</span>`;
 var range = (name, min, max, step, label, shown) => `<label>${label} <input type="range" min="${min}" max="${max}" step="${step}" value="${state[name]}" data-set="${name}"> <b class="num" data-for="${name}">${shown}</b></label>`;
 $('sandbox').hidden = state.tab !== 'board';
 $('sandbox').innerHTML = `<b>Farm sandbox</b><label>Horizon ${seg}</label>` + range('sizePct', 0.0002, 0.005, 0.0001, 'Plan size', pct(state.sizePct, 2) + ' of TVL') + range('wage', 5, 100, 5, 'Wage', cash(state.wage) + '/h');
}

/* the views */
var COLS = [['rank', '# · range', 1], ['name', 'Protocol', 0], ['tvl', 'TVL', 1], ['growth', '7-day', 1], ['age', 'No token for', 1], ['odds', 'Launch odds', 1], ['valueIf', 'If it launches', 1], ['implied', 'Implied value · middle half', 1], ['net', 'Net an hour', 1]];
var HEAD = { token: { rank: 'Row', name: 'Token', age: 'Listed for', odds: 'Cap ÷ TVL', valueIf: 'Market cap', implied: 'Curve prints · real cap ÷ print' }, aside: { rank: 'Row', age: 'Listed for', odds: 'Lane', implied: 'Why it is set aside' } };
var cols = () => COLS.slice(0, state.tab === 'board' ? 9 : 8).map((c) => state.tab === 'board' ? c : [c[0], HEAD[state.tab][c[0]] || c[1], c[2]]); // no net an hour off the board
function sheet(list) {
 return `<div class="sheet"><table class="grid"><thead><tr>${cols().map((c) => `<th class="${c[2] ? 'r ' : ''}${c[0] && state.sort === c[0] ? 'on' : ''}"${c[0] ? ` data-act="sort" data-key="${c[0]}"` : ''}>${c[1]}${c[0] && state.sort === c[0] ? (state.dir > 0 ? ' ▴' : ' ▾') : ''}</th>`).join('')}</tr></thead><tbody>${
  list.length ? list.map(cell).join('') : `<tr class="empty"><td colspan="${cols().length}">No protocol matches.</td></tr>`}</tbody></table></div>`;
}
function cell(r, i) {
 var p = r.p, e = r.e, pinned = state.pins.indexOf(p.slug) >= 0, at = (k, v) => BEST && v === BEST[k] ? 'best' : '', lo, hi, print;
 if (r.rank) {
  lo = M.clamp(Math.log(r.low / 1e4) / LN * 14.3, 0, 98); hi = Math.max(lo + 1.5, M.clamp(Math.log(r.high / 1e4) / LN * 14.3, 0, 100));
  print = `<b>${usd(r.implied)}</b><span class="band"><u></u><s style="left:${lo}%;width:${(hi - lo).toFixed(0)}%"></s></span><br>${tiny(usd(r.low) + ' to ' + usd(r.high))}`;
 } else if (p.cap && !p.comp) print = tiny('no comparable: a product or a release');
 else if (p.cap) print = tiny('prints ' + usd(Math.exp(R.value.fit.pred(p))) + ' · real cap ' + (p.cap / Math.exp(R.value.fit.pred(p))).toFixed(1) + '×');
 else print = tiny(p.token ? 'no cap on record' : why[p.lane](p));
 return `<tr class="${pinned ? 'pin' : ''}" data-act="row" data-slug="${p.slug}"><td class="r num">${r.rank ? `<input type="checkbox" class="pinbox" data-act="pin" data-slug="${p.slug}"${pinned ? ' checked' : ''}><b>${r.rank}</b><br>${tiny('range ' + r.band.rankLo + '–' + r.band.rankHi)}` : i + 1}</td>
  <td><b>${esc(p.name)}</b>${tag(LANE[p.lane])}<br>${tiny(esc(p.cat) + (p.chains.length ? ' · ' + esc(p.chains.slice(0, 2).join(', ')) + (p.chains.length > 2 ? ' +' + (p.chains.length - 2) : '') : ''))}</td>
  ${td(usd(p.tvl), at('tvl', p.tvl))}${td(growth(p.growth), p.growth === null ? 'mute' : p.growth < 0 ? 'down' : 'up')}${td(age(p.age))}
  ${td(r.rank ? `<span class="o"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}` : p.token ? (p.cap ? (p.cap / p.tvl).toFixed(2) + '×' : DASH) : LANE[p.lane].short, at('odds', r.odds))}
  ${td(r.rank ? usd(r.valueIf) : p.cap ? usd(p.cap) : DASH)}${td(print, at('implied', r.implied))}
  ${r.rank ? td(`<span class="v ${e.verdict}">${e.verdict}</span><br>${tiny(cash(e.netPerHour) + '/h', e.netPerHour < 0 ? 'down' : '')}`, at('net', e.netPerHour)) : ''}
</tr>`;
}
function drawView() {
 var list = shown(), board = state.tab === 'board', c = R.counts, t = board ? tally() : null, cmp = comparing(), max = (f) => Math.max(...list.map(f));
 BEST = cmp ? { tvl: max((r) => r.p.tvl), odds: max((r) => r.odds), implied: max((r) => r.implied), net: max((r) => r.e.netPerHour) } : null;
 var note = cmp ? ' · the pinned rows side by side: the best figure in each column is shaded' : board ? (state.h !== 12 ? ` · re-ranked at a horizon of ${state.h} months` : '') : state.tab === 'token' ? ' · the comparables the value curve is fitted on' : '';
 var chip = (act, on, text, extra) => `<span class="chip${on ? ' on' : ''}" data-act="${act}"${extra}>${text}</span>`;
 $('view').innerHTML = `<div class="caption"><b>${list.length} of ${board ? c.ranked : state.tab === 'token' ? c.token : c.aside}</b> protocols shown${note}${
  board ? ['FARM', 'MARGINAL', 'SKIP'].map((k) => chip('verdict', state.ver === k, k.toLowerCase() + ' ' + (t[k] || 0), ` data-ver="${k}"`)).join('') : ''}<span class="spacer"></span>${tiny('Click a header to sort · click a row for its detail · tick a box, then Compare')}</div>${sheet(list)}`;
}

/* detail */
var find = (slug) => ROW[slug] || ledger().filter((r) => r.p.slug === slug)[0];
var table = (head, body) => `<table class="terms plain"><tr>${head.map((h) => `<th class="${h ? 'r' : ''}"></th>`).join('')}</tr>${body}</table>`;
/** One row through the fits, term by term: the figure each term read and what it added. */
function worked(r, h) {
 var v = R.value, o = R.odds, p = r.p, a = p.ageFit, of = (x) => x.rows.filter((t) => t.key && x.kept[t.key]), now = pct(o.fit.pred(p, a)), later = pct(o.fit.pred(p, a + h));
 var vp = v.fit.parts(p), op = o.fit.parts(p, a), op2 = o.fit.parts(p, a + h), sum = (x) => x.reduce((t, y) => t + y, 0), mean = ' from the peers’ mean';
 var saw = { clock: `log age ${p.clock.toFixed(2)}, ${signed(p.clock - o.fit.st.clock, 2)}${mean}`, size: `log TVL ${p.lt10.toFixed(2)}, ${signed(p.lt10 - o.fit.st.lt10, 2)}${mean}`, category: `${p.cat}: ${pct(o.fit.st.catShare(p.cat))} of its peers record a token`, growth: `7-day change ${growth(p.growth)}`, family: `${Math.exp(p.family) - 1} same-name peers record a token` };
 var line = (c, i, x, f) => signed(c, 2) + (i ? ' ← ' + of(x)[i - 1].label + ' (' + f(of(x)[i - 1]) + ')' : '  start');
 return `<h3>How the implied value is worked out, term by term</h3><p class="working">value if it launches <b>${usd(r.valueIf)}</b>, in logs<br>${vp.map((c, i) => line(c, i, v, () => `ln TVL ${p.lt.toFixed(2)}, ${signed(p.lt - v.fit.st.lt, 2)}${mean}`)).join('<br>')}<br>${signed(sum(vp), 2)} = e^${sum(vp).toFixed(2)}</p>
  <p class="working">chance it launches, in log odds · now → in ${state.h} months<br>${op.map((c, i) => line(c, i, o, (t) => saw[t.key] || 'the clock, squared') + ' → ' + signed(op2[i], 2)).join('<br>')}<br>${signed(sum(op), 2)} → ${signed(sum(op2), 2)} = P ${now} → ${later}</p>
  <p class="working">chance in ${state.h} months <b>${pct(r.odds)}</b> = (${later} − ${now}) ÷ (1 − ${now})<br>implied value <b>${usd(r.implied)}</b> · middle half ${usd(r.low)} to ${usd(r.high)} · rank range ${r.band.rankLo}–${r.band.rankHi}</p>`;
}
function drawDrawer() {
 var r = state.detail && find(state.detail), d = $('drawer'), line = (a, v) => `<tr><td>${a}</td><td class="r">${v}</td></tr>`;
 if (!r) { d.hidden = true; return; }
 var p = r.p, l = LANE[r.lane], s = settings(), e = r.rank ? P.economics(r, s) : null, print = Math.exp(R.value.fit.pred(p));
 var head = `<button class="btn" data-act="close" style="float:right">Close</button><h2>${esc(p.name)}</h2><p class="kind">${r.rank ? `#${r.rank} of ${R.counts.ranked} · ` : ''}${tag(l)} · ${esc(p.cat)} · ${esc(p.chains.join(', ') || 'no chain recorded')}<br>TVL <b>${usd(p.tvl)}</b> · 7-day <b>${growth(p.growth)}</b> · no token for <b>${age(p.age)}</b>${r.rank ? ` · implied value <b>${usd(r.implied)}</b>` : p.cap ? ` · market cap <b>${usd(p.cap)}</b>` : ''}</p>`;
 var body = !r.rank ? `<h3>Why it is not on the board</h3><p class="note">${l.short}: ${p.token ? p.cap ? (p.comp ? `One of the ${R.counts.comps} comparables the value curve is fitted on: it prints ${usd(print)} for this TVL, the real cap is ${usd(p.cap)}, ${(p.cap / print).toFixed(1)} times that.` : 'A product or a release, so no comparable for a launch.') : 'No usable cap on record: it counts toward the odds and prices nothing.' : ''}</p>` : worked(r, Math.round(state.h * 30.44)) +
  `<h3>Nearest in size among the tokens that trade</h3><p class="note">${R.comps.slice().sort((x, y) => Math.abs(x.lt - p.lt) - Math.abs(y.lt - p.lt)).slice(0, 3).map((c) => `${esc(c.name)}: ${usd(c.tvl)} of TVL, a cap of ${usd(c.cap)}, ${(c.cap / c.tvl).toFixed(2)}×`).join(' · ')}</p>
  <h3>Farm plan: eight steps with day, cost and time · on ${esc(e.chain)} at ${P.money(e.gas, true)} a transaction</h3><table class="terms plain steps"><tr><th>when</th><th>what to do</th><th class="r">cost</th><th class="r">time</th></tr>${P.plan(r, e, s).map((t) => `<tr><td>${t.when}</td><td>${esc(t.what)}</td><td class="r num">${esc(t.cost)}</td><td class="r num">${t.time}</td></tr>`).join('')}</table>
  <h3>Does it pay, at your settings</h3>${table([], [line('plan size', cash(e.planUsd) + ' · ' + pct(s.sizePct, 2) + ' of TVL'), line('what the launch returns', `${cash(e.gross)} = implied value × ${pct(s.share)} for users, less a ${pct(s.haircut)} haircut`), line('fees and time', `${cash(e.fees)} · ${e.txs} transactions · ${e.hours.toFixed(1)} hours over ${e.weeks} weeks`),
   line('net an hour', `<b>${cash(e.netPerHour)}</b> against a wage of ${cash(s.wage)} → <span class="v ${e.verdict}">${e.verdict}</span>`)].join(''))}`;
 d.innerHTML = head + body + `<p class="footnote">A protocol here records no token: that is DefiLlama’s record, never proof that it has none.</p>`;
 d.hidden = false; d.scrollTop = 0;
}

/* events */
function draw() { drawCover(); drawKpis(); drawAccounting(); drawChecks(); drawEvidence(); drawSandbox(); drawView(); drawDrawer(); syncBar(); }
document.addEventListener('click', function (ev) {
 var t = ev.target.closest('[data-act]'), act = t && t.getAttribute('data-act'), slug = t && t.getAttribute('data-slug'), k, i;
 if (!t) return;
 if (act === 'row') state.detail = state.detail === slug ? '' : slug;
 else if (act === 'tab') { state.tab = t.getAttribute('data-tab'); state.detail = ''; state.lane = ''; state.cmp = 0; }
 else if (act === 'verdict') { k = t.getAttribute('data-ver'); state.ver = state.ver === k ? '' : k; }
 else if (act === 'lane') { k = t.getAttribute('data-lane'); state.tab = k.slice(0, 5) === 'rank.' ? 'board' : k.slice(0, 5); state.lane = k; state.cmp = 0; }
 else if (act === 'sort') { k = t.getAttribute('data-key'); state.dir = state.sort === k ? -state.dir : k === 'name' ? 1 : -1; state.sort = k; }
 else if (act === 'seg') state.h = +t.getAttribute('data-val');
 else if (act === 'pin') { i = state.pins.indexOf(slug); if (i < 0) state.pins.push(slug); else state.pins.splice(i, 1); }
 else if (act === 'compare') state.cmp = comparing() ? 0 : 1;
 else if (act === 'close') state.detail = '';
 else if (act === 'reset') { state = Object.assign({}, HOME, { pins: [] }); drawBar(); }
 draw(); writeUrl();
});
$('scrim').addEventListener('click', () => { state.detail = ''; draw(); writeUrl(); });
document.addEventListener('input', function (ev) {
 var k = ev.target.getAttribute('data-set'), label;
 if (k === 'q' || k === 'cat' || k === 'chain') { state[k] = ev.target.value; drawView(); }
 else if (k) {
  state[k] = +ev.target.value; label = document.querySelector(`[data-for="${k}"]`); if (label) label.textContent = k === 'sizePct' ? pct(state[k], 2) + ' of TVL' : cash(state[k]) + '/h';
  drawKpis(); drawView(); drawDrawer();
 }
 writeUrl();
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && state.detail) { state.detail = ''; draw(); writeUrl(); } });
readUrl();
drawBar();
draw();
})();
