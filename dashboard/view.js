// Launch Ledger's page: the board model.js rebuilds here and the plans plan.js prices; every choice is kept in the URL.
(function () {
'use strict';
var M = window.LaunchLedgerModel, P = window.LaunchLedgerPlan, S = window.SNAPSHOT, R = M.build(S), DEF = P.DEFAULTS, LANE = {}, ROW = {}, $ = (id) => document.getElementById(id), q = (s) => document.querySelector(s), qa = (s) => document.querySelectorAll(s);
R.lanes.forEach((l) => { LANE[l.key] = l; });
R.rows.forEach((r) => { ROW[r.p.slug] = r; });
var esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
var usd = (n) => { var a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a < 9950 ? 2 : a < 99500 ? 1 : 0) + 'K' : a.toFixed(2)); };
var cash = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(Math.abs(n) < 100 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
var cost = (n) => P.money(n, n < 1); // cents only under a dollar
var pct = (x, d) => (x * 100).toFixed(d || (x < 0.01 ? 1 : 0)) + '%';
var growth = (n) => n === null ? 'unreported' : (n < -0.05 ? '−' : n > 0.05 ? '+' : '') + Math.abs(n).toFixed(1) + '%';
var age = (a) => a === null ? 'unrecorded' : a < 60 ? a + 'd' : a < 365 ? Math.round(a / 30.4) + 'mo' : (a / 365).toFixed(1).replace('.0', '') + 'y';
var td = (v, c) => '<td class="r num ' + (c || '') + '">' + v + '</td>';
var tiny = (s, c) => '<span class="tiny' + (c ? ' ' + c : '') + '">' + s + '</span>';
var tag = (l) => '<span class="tag ' + l.tone + '">' + l.short + '</span>';
var LO = Math.log(Math.min(...R.rows.map((r) => r.low))), HI = Math.log(Math.max(...R.rows.map((r) => r.high))), at = (v) => ((Math.log(v) - LO) / (HI - LO) * 56 + 1).toFixed(1);
var signed = (x, d) => (Math.abs(x).toFixed(d) * 1 ? (x < 0 ? '−' : '+') : '') + Math.abs(x).toFixed(d);
var ratio = (a, b) => (a / b).toFixed(a / b < 0.1 ? 3 : 2) + '×';
var DASH = '<span class="mute">—</span>';
var kpi = (a, b, c) => '<div class="kpi"><div class="lab">' + a + '</div><div class="big num">' + b + '</div><div class="sub">' + c + '</div></div>';
var why = { 'aside.category': (p) => p.cat.toLowerCase(), 'aside.product': () => 'a staking product', 'aside.version': () => 'a versioned release' };

/* state, kept in the URL */
var state = { tab: 'board', q: '', cat: '', chain: '', lane: '', ver: '', sort: '', dir: 1, detail: '', position: DEF.position, share: DEF.share, wage: DEF.wage, evidence: 1 }, HOME = Object.assign({}, state);
var settings = () => ({ position: state.position, share: state.share, farmers: DEF.farmers, wage: state.wage, months: DEF.months });
function readUrl() { var p = new URLSearchParams(location.search), k, v; for (k in state) { v = p.get(k); if (v !== null) state[k] = typeof state[k] === 'number' ? (isNaN(+v) ? state[k] : +v) : v; } if (!HEAD[state.tab]) state.tab = 'board'; if (state.sort && !KEY[state.sort]) state.sort = ''; }
function writeUrl() { var p = new URLSearchParams(), k; for (k in state) if (String(state[k]) !== String(HOME[k])) p.set(k, state[k]); try { history.replaceState(null, '', location.pathname + (p + '' ? '?' + p : '')); } catch (e) {} }

/* boards and rows */
var ledger = () => R.protocols.map((p) => ROW[p.slug] || { p: p, lane: p.lane });
var rows = () => state.tab === 'board' ? R.rows : ledger().filter((r) => r.p.lane.slice(0, 5) === state.tab.slice(0, 5));
var KEY = {
 rank: (r) => r.rank || 1e9, name: (r) => r.p.name.toLowerCase(), tvl: (r) => r.p.tvl, cap: (r) => r.p.cap || 0,
 growth: (r) => r.p.growth === null ? -1e9 : r.p.growth, age: (r) => r.p.age === null ? -1 : r.p.age,
 odds: (r) => r.odds || 0, valueIf: (r) => r.rank ? r.valueIf : r.p.cap || 0, implied: (r) => r.implied || 0,
 net: (r) => r.e ? r.e.netPerHour : -1e9
};
var SORTS = ['rank', 'name', 'tvl', 'growth', 'age', 'odds', 'valueIf', 'implied', 'net'];
function keep(r, f) {
 var p = r.p;
 return (!f.lane || p.lane === f.lane) && !(f.ver && (!r.e || r.e.verdict !== f.ver)) && !(f.cat && p.cat !== f.cat) && !(f.chain && p.chains.indexOf(f.chain) < 0) && !(f.q && (p.name + ' ' + p.slug).toLowerCase().indexOf(f.q.trim().toLowerCase()) < 0);
}
// the slug decides ties between equal rows
function sorted(list, k, dir) {
 var f = KEY[k], text = list.length > 0 && typeof f(list[0]) === 'string';
 return list.slice().sort((a, b) => ((text ? (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0) : f(a) - f(b)) * dir || (a.p.slug < b.p.slug ? -1 : 1)));
}
function shown() {
 var k = state.sort || (state.tab === 'token' ? 'cap' : state.tab === 'board' ? 'rank' : 'tvl');
 return sorted(rows().filter((r) => { r.e = r.rank ? P.economics(r, settings()) : null; return keep(r, state); }), k, state.sort ? state.dir : k === 'tvl' || k === 'cap' ? -1 : 1);
}

/* the cover */
var byKey = (list) => { var o = {}; list.forEach((r) => { if (r.key) o[r.key] = r; }); return o; };
var controlFails = () => byKey(R.value.rows).noise.verdict === 'fails' && byKey(R.odds.rows).noise.verdict === 'fails';
function tally() { var t = {}; R.rows.forEach((r) => { var k = P.economics(r, settings()).verdict; t[k] = (t[k] || 0) + 1; }); return t; }
function drawKpis() {
 var c = R.counts, v = R.value, o = R.odds, t = tally(), b = o.rows[0], f = v.rows[0], kept = (x) => x.rows.filter((r) => r.verdict === 'kept').length;
 $('kpis').innerHTML =
  kpi('Value, held out', `×${v.score.loo.toFixed(2)} · ×${v.score.wf.toFixed(2)}`, `miss left out · walk-forward · flat multiple ×${f.loo.toFixed(2)} · ×${f.wf.toFixed(2)}`) +
  kpi('Odds, out of fold', o.score.loo.toFixed(3), `Brier on ${R.peers.length} peers; the base rate alone scores ${b.loo.toFixed(3)}`) +
  kpi('Range honesty', `${pct(R.honesty.middleHalf)} · ${pct(R.honesty.wide)}`, 'real caps in the printed middle half · wide range') +
  kpi('Terms kept: value · odds', `${kept(v)} of ${v.rows.length - 2} · ${kept(o)} of ${o.rows.length - 2}`, 'a term must lower the miss in two held-out tests') +
  kpi('Pays the wage', `${t.FARM || 0} of ${c.ranked}`, `${t.MARGINAL || 0} marginal · ${t.SKIP || 0} skip after costs on ${cash(state.position)}`) +
  kpi('Watchlist', `${c.watch} of ${S.watchlist.length}`, `${c.offlist} more above the ${usd(S.floor_usd)} floor · ${c.early} early under it`);
}
function acctHtml() {
 var c = R.counts, ft = R.flatTop;
 var top = R.protocols.filter((p) => p.lane.slice(0, 5) === 'aside').sort((a, b) => b.tvl - a.tvl).slice(0, 8);
 return `<h2>Every one of ${c.all} protocols in exactly one lane, for one stated reason</h2><div class="split"><div>
  <div class="flow">${R.lanes.map((l) => `<i class="${l.tone}" style="flex:${l.n}"></i>`).join('')}</div>
  <div class="pills">${R.lanes.map((l) => `<span class="pill ${l.tone}${state.lane === l.key ? ' on' : ''}" data-act="lane" data-lane="${l.key}"><i></i>${l.short} <b>${l.n}</b></span>`).join('')}</div>
  <p class="callout"><b>Never ranked: ${c.aside} set aside:</b> ${top.map((p) => `${esc(p.name)} (${why[p.lane](p)}) ${usd(p.tvl)}`).join(' · ')} and ${c.aside - top.length} more, all left out by the snapshot’s watchlist rule. <b>Ranked by TVL alone, ${ft.aside} of the first ${ft.n} that record no token would be these.</b> <b>A board that puts any of them in its first rows, or counts a watchlist past the snapshot’s ${S.watchlist.length}, ranks what already trades as pre-token: not a working radar.</b></p></div>${curve()}</div>`;
}
// the size curve: the tokens that trade, and the fit the board uses
function curve() {
 var b = R.value.fit.b, s = R.value.fit.st, L = Math.LN10, x = (v) => (8 + (v - 6.6) * 84).toFixed(1), y = (v) => (112 - (v - 4.7) * 23).toFixed(1), f = (v) => y((b[0] + b[1] * (v * L - s.lt)) / L);
 if (!b) return '';
 return `<figure class="curve"><svg viewBox="0 0 312 124" width="312" height="124">${[7, 8, 9].map((t) => `<path d="M${x(t)} 6V112"/><text x="${x(t)}" y="122">${usd(Math.pow(10, t))}</text>`).join('')}<path class="fit" d="M${x(6.6)} ${f(6.6)}L${x(10.1)} ${f(10.1)}"/>${R.comps.map((c) => `<circle cx="${x(c.lt10)}" cy="${y(c.ly / L)}" r="2.2"/>`).join('')}</svg><figcaption class="footnote"><b>What a launch is worth, on TVL</b> · the ${R.counts.comps} tokens that trade, and the fit the board uses</figcaption></figure>`;
}
var terms = (list, kept, coef, sep) => { var i = 0; return list.filter((r) => r.key && kept[r.key]).map((r) => { var v = coef[++i]; return (v < 0 ? '− ' : '+ ') + Math.abs(v).toFixed(Math.abs(v) < 1 ? 3 : 2) + ' × ' + r.label; }).join(sep || ' '); };
function drawEvidence() {
 $('strip').hidden = !state.evidence;
 var v = R.value, o = R.odds, tone = { kept: 'ok', dropped: 'mute', fails: 'bad', passes: 'bad' };
 var vk = byKey(v.rows), ok = byKey(o.rows), cell = (r, d) => r ? `<td class="r num">${r.loo.toFixed(d)}${tiny(' · ' + r.wf.toFixed(d))}<i class="${tone[r.verdict] || ''}">${r.verdict}</i></td>` : '<td class="r mute">—</td>';
 $('strip').innerHTML =
  `  <div class="panel"><h2>A term stays only if it lowers the miss twice, by 1% at least</h2>
  <table class="terms"><tr><th>tried in order</th><th class="r">value<br>leave-out · walk</th><th class="r">odds<br>ten-fold · walk</th></tr>
  <tr class="base"><td>none: flat multiple, base rate</td>${cell(v.rows[0], 2)}${cell(o.rows[0], 3)}</tr>
  ${['size', 'clock', 'category', 'chains', 'growth', 'bend', 'family', 'age', 'noise'].map((k) => `<tr><td>+ ${(vk[k] || ok[k]).label}</td>${cell(vk[k], 2)}${cell(ok[k], 3)}</tr>`).join('')}</table>
  <p class="footnote">Lower is better. The week fell for ${v.fell} of the ${R.counts.comps} tokens; their 7-day change lowered the miss by less than the 1% both tests ask, and the odds keep it.</p></div>
  <div class="panel"><h2>What the printed ranges and odds are worth</h2>
  <p class="footnote">Each token that trades is left out and banded by the others: real caps land in ${pct(R.honesty.middleHalf)} of the printed middle halves, which claim 50, and ${pct(R.honesty.wide)} of the wide ranges, which claim 80. The size curve’s slope, ${v.slope.toFixed(2)}, runs from ${v.slopeLo.toFixed(2)} to ${v.slopeHi.toFixed(2)} over 200 refits.</p>
  <table class="terms"><tr><th>the chance the fit gave, out of fold</th>${R.calib.map((c) => `<td class="r num">${pct(c.said)}</td>`).join('')}</tr><tr><th>peers that then had a token</th>${R.calib.map((c) => `<td class="r num">${pct(c.real)}</td>`).join('')}</tr><tr><th>peers</th>${R.calib.map((c) => `<td class="r num">${c.n}</td>`).join('')}</tr></table>
  <p class="footnote">Each peer was scored by a fit that had not seen it: no band is off by more than ${pct(Math.max(...R.calib.map((x) => Math.abs(x.real - x.said))))}.</p></div>`;
}
// what the page proves about itself
function selfTests() {
 var board = M.toBoard(R, P), fp = M.boardFingerprint(board), n = R.protocols.length, list = R.rows.map((r) => Object.assign({}, r, { e: P.economics(r, DEF) }));
 var order = (k) => { var a = sorted(list, k, 1); return a.every((r, i) => !i || KEY[k](a[i - 1]) <= KEY[k](r)); };
 var kept = [{ q: 'a' }, { cat: R.rows[0].p.cat }, { chain: R.rows[0].p.chains[0] }, { lane: 'rank.watch' }, { ver: 'FARM' }].map((f) => list.filter((r) => keep(r, f)).length);
 return [
  [`board.json rebuilt here · fingerprint ${fp}`, fp === window.BOARD_FINGERPRINT],
  [`ranks 1–${board.length} in order, values never rise`, board.every((r, i) => r.rank === i + 1 && (!i || r.implied_value_usd <= board[i - 1].implied_value_usd))],
  ['every value = what a launch is worth × its odds', R.rows.every((r) => Math.abs(r.implied - r.valueIf * r.odds) < 1)],
  [`watchlist ${R.counts.watch} of ${S.watchlist.length} ranked`, S.watchlist.every((s) => ROW[s])],
  [`${n} protocols, each in exactly one lane`, R.lanes.reduce((t, l) => t + l.n, 0) === n],
  ['8 steps with a cost and a time on every row', board.every((r) => r.farm_steps.length === 8 && r.farm_steps.every((t) => t.length >= 20 && t.length <= 600 && /Cost: .+\. Time: .+\.$/.test(t)))],
  ['every header sorts, every filter filters', SORTS.every(order) && kept.every((k) => k > 0 && k < list.length)],
  [`a detail view for each of ${n} protocols`, R.protocols.every((p) => drawerHtml(find(p.slug)).length > 300)],
  ['the noise control fails both tests', controlFails()],
  ['no exchange, bridge, staking product or release is ranked', R.rows.every((r) => !r.p.token && M.standalone(r.p))]
 ];
}
// the model in one breath, on the cover in every state
function law() {
 var v = R.value, o = R.odds, b = v.fit.b, w = o.fit.w, r = R.rows[0];
 return `<p class="law"><b>Implied value = what a launch would be worth × the chance it launches.</b> Worth = <i>${b ? `e^(${signed(b[0], 2)} ${terms(v.rows, v.kept, b)})` : `TVL × ${Math.exp(v.fit.st.flat).toFixed(2)}`}</i>, fitted on the ${R.counts.comps} tokens that trade. Chance = <i>(P(age + 365d) − P(age)) ÷ (1 − P(age))</i>, with <i>P =${w ? ` σ(${signed(w[0], 2)} ${terms(o.rows, o.kept, w)})` : ` the base rate, ${pct(o.fit.st.rate)}`}</i>, fitted on ${R.peers.length} peers. First row: ${usd(r.valueIf)} × ${pct(r.odds, 1)} = <b>${usd(r.implied)}</b>.</p>`;
}
var TESTS;
function drawCover() {
 $('top').innerHTML = `<div class="mast"><div class="brand">Launch Ledger</div><div class="stamp">DefiLlama snapshot ${S.as_of} · ${R.counts.all} protocols · refitted in this page on every load · no network</div></div>
  <div class="lead"><h1><em>${R.counts.ranked} protocols</em> record no token, the watchlist’s ${R.counts.watch} among them: each ranked by what a launch would be worth × its chance, and handed a plan with its cost and its time. ${R.counts.aside} exchanges, bridges, staking products and releases are never ranked: a board that puts them first is not a working radar.</h1><p class="first"><b>First five, by implied value:</b> ${R.rows.slice(0, 5).map((r) => `<b>${esc(r.p.name)}</b> ${usd(r.implied)}`).join(' · ')}</p>${law()}</div>`;
 $('checks').innerHTML = TESTS.map((c) => `<span class="${c[1] ? '' : 'bad'}">${c[1] ? '✓ ' : '✗ '}${c[0]}</span>`).join('');
 $('acct').innerHTML = acctHtml();
}

/* the controls */
function drawBar() {
 var cats = {}, chains = {};
 R.protocols.forEach((p) => { cats[p.cat] = 1; p.chains.forEach((c) => { chains[c] = 1; }); });
 var opt = (kind, obj) => `<select data-set="${kind}"><option value="">${kind === 'cat' ? 'All categories' : 'All chains'}</option>${Object.keys(obj).sort().map((k) => `<option${k === state[kind] ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
 $('bar').innerHTML = [['board', 'Board', R.counts.ranked], ['token', 'Tokens', R.counts.token], ['aside', 'Set aside', R.counts.aside]].map((t) => `<span class="tab" data-act="tab" data-tab="${t[0]}">${t[1]} <b>${t[2]}</b></span>`).join('') +
  `<input type="search" placeholder="Search" data-set="q" value="${esc(state.q)}">${opt('cat', cats)}${opt('chain', chains)}<span class="spacer"></span><button class="btn" data-act="evidence">Evidence: ${state.evidence ? 'on' : 'off'}</button><button class="btn" data-act="save">CSV</button><button class="btn" data-act="json">JSON</button><button class="btn" data-act="reset">Reset</button>`;
}
function syncBar() { qa('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === state.tab))); }
function drawSandbox() {
 var range = (name, min, max, step, label, shown) => `<label>${label} <input type="range" min="${min}" max="${max}" step="${step}" value="${state[name]}" data-set="${name}"> <b class="num" data-for="${name}">${shown}</b></label>`;
 $('sandbox').hidden = state.tab !== 'board';
 $('sandbox').innerHTML = `<b>Farm sandbox</b>` + range('position', 1000, 100000, 1000, 'Position', cash(state.position)) + range('share', 0.02, 0.2, 0.01, 'Drop to users', pct(state.share)) + range('wage', 5, 100, 5, 'Wage', cash(state.wage) + '/h') + `<span class="tiny wide">Net an hour: the implied value × the drop to users × the position ÷ the ${pct(DEF.farmers)} of the TVL farmers hold, less the plan’s costs, by its hours. SKIP loses, MARGINAL pays under the wage, FARM clears it.</span>`;
}
function saveRows(json) {
 var a = document.createElement('a'), trs = [...document.querySelectorAll('.grid tr')], text = (c) => c.innerText.replace(/\s+/g, ' ').trim(), head = [...trs[0].children].map((c) => text(c).replace(/ [▴▾]$/, '')), rows = trs.slice(1).filter((tr) => !tr.classList.contains('empty')).map((tr) => [...tr.children].map(text));
 a.href = URL.createObjectURL(new Blob([json ? JSON.stringify(rows.map((r) => Object.fromEntries(r.map((v, i) => [head[i], v])))) : [head].concat(rows).map((r) => r.map((v) => '"' + v + '"').join(',')).join('\n')], { type: json ? 'application/json' : 'text/csv' }));
 a.download = 'launch-ledger.' + (json ? 'json' : 'csv'); document.body.appendChild(a); a.click(); a.remove();
}

var COLS = [['rank', '# · range', 1], ['name', 'Protocol', 0], ['tvl', 'TVL', 1], ['growth', '7-day', 1], ['age', 'No token for', 1], ['odds', 'Launch odds', 1], ['valueIf', 'If it launches', 1], ['implied', 'Implied value · middle half', 1], ['net', 'Plan · net an hour', 1]];
var HEAD = { token: { rank: 'Row', name: 'Token', age: 'Listed for', odds: 'Cap ÷ TVL', valueIf: 'Market cap' }, aside: { rank: 'Row', age: 'Listed for', odds: 'Lane', implied: 'Why it is set aside' } };
var cols = () => COLS.slice(0, state.tab === 'board' ? 9 : state.tab === 'token' ? 7 : 8).filter((c, i) => state.tab !== 'aside' || i !== 6).map((c) => state.tab === 'board' ? c : [c[0], HEAD[state.tab][c[0]] || c[1], c[2]]);
function sheet(list) {
 return `<div class="sheet"><table class="grid"><thead><tr>${cols().map((c) => `<th class="${c[2] ? 'r ' : ''}${c[0] && state.sort === c[0] ? 'on' : ''}"${SORTS.indexOf(c[0]) < 0 ? '' : ` data-act="sort" data-key="${c[0]}"`}>${c[1]}${c[0] && state.sort === c[0] ? (state.dir > 0 ? ' ▴' : ' ▾') : ''}</th>`).join('')}</tr></thead><tbody>${
  list.length ? list.map(cell).join('') : `<tr class="empty"><td class="mute" colspan="${cols().length}">No protocol matches.</td></tr>`}</tbody></table></div>`;
}
function cell(r, i) {
 var p = r.p, e = r.e, print, ch = p.chains, c0 = state.chain && ch.indexOf(state.chain) >= 0 ? state.chain : ch[0];
 if (r.rank) print = `<svg class="w" viewBox="0 0 58 10"><rect x="${at(r.low)}" y="3" width="${(at(r.high) - at(r.low)).toFixed(1)}" height="4" rx="2" opacity=".45"/><rect x="${at(r.implied)}" width="1.6" height="10"/></svg><b>${usd(r.implied)}</b><br>${tiny(usd(r.low) + ' to ' + usd(r.high))}`;
 else print = tiny(p.token ? '' : why[p.lane](p));
 return `<tr data-act="row" data-slug="${p.slug}"><td class="r num">${r.rank ? `<b>${r.rank}</b><br>${tiny('range ' + r.band.rankLo + '–' + r.band.rankHi)}` : i + 1}</td>
  <td><b>${esc(p.name)}</b> ${tag(LANE[p.lane])}<br>${tiny(esc(p.cat) + (p.chains.length ? ' · ' + esc(c0) + (ch.length > 1 ? ' +' + (ch.length - 1) : '') : ''))}</td>
  ${td(usd(p.tvl))}${td(growth(p.growth), p.growth === null ? 'mute' : p.growth < -0.05 ? 'down' : p.growth > 0.05 ? 'up' : '')}${td(age(p.age))}
  ${r.rank ? `<td class="r num" style="background:linear-gradient(to left,#c9e8df ${Math.round(r.odds * 100)}%,transparent 0) right center/100% 44% no-repeat">${pct(r.odds)}</td>` : td(p.token ? (p.cap ? ratio(p.cap, p.tvl) : DASH) : LANE[p.lane].short)}
  ${state.tab === 'aside' ? '' : td(r.rank ? usd(r.valueIf) : p.cap ? usd(p.cap) : DASH)}${r.rank || state.tab === 'aside' ? td(print) : ''}
  ${r.rank ? td(`<span class="v ${e.verdict}">${e.verdict}</span> <span class="${e.netPerHour < 0 ? 'down' : ''}">${cash(e.netPerHour)}/h</span><br>${tiny(`<b>${e.steps.length} steps</b> · ${e.chain} · ${e.weeks} wk · ${e.hours.toFixed(1)} h · ${cost(e.costs)}`)}`) : ''}
</tr>`;
}
function drawView() {
 var list = shown(), board = state.tab === 'board', c = R.counts, t = board ? tally() : null;
 var note = board ? '' : state.tab === 'token' ? ` · ${R.counts.comps} of them price the value curve` : '';
 var chip = (act, on, text, extra) => `<span class="chip${on ? ' on' : ''}" data-act="${act}"${extra}>${text}</span>`;
 $('view').innerHTML = `<div class="caption"><b>${list.length} of ${board ? c.ranked : state.tab === 'token' ? c.token : c.aside}</b> protocols shown${note}${
  board ? ['FARM', 'MARGINAL', 'SKIP'].map((k) => chip('verdict', state.ver === k, k.toLowerCase() + ' ' + (t[k] || 0), ` data-ver="${k}"`)).join('') : ''}<span class="spacer"></span>${tiny('Click a header to sort · a row opens its detail')}</div>${sheet(list)}`;
}

var find = (slug) => ROW[slug] || ledger().filter((r) => r.p.slug === slug)[0];
/** One row through both fits, term by term. */
function worked(r, h) {
 var v = R.value, o = R.odds, p = r.p, a = p.ageFit, sum = (x) => x.reduce((t, y) => t + y, 0), now = pct(o.fit.pred(p, a), 2), later = pct(o.fit.pred(p, a + h), 2);
 var line = (x, c) => x.rows.filter((t) => t.key && x.kept[t.key]).map((t, i) => signed(c[i + 1], 2) + ' ' + t.label).join(' · ');
 var vp = v.fit.parts(p), op = o.fit.parts(p, a), op2 = o.fit.parts(p, a + h), held = r.odds <= 0.001; // the model's floor
 return `<h3>How the implied value is worked out, term by term</h3><p class="working">value if it launches <b>${usd(r.valueIf)}</b> = e^(${signed(vp[0], 2)} start · ${line(v, vp)} = ${signed(sum(vp), 2)})</p>
  <p class="working">chance in 12 months <b>${pct(r.odds)}</b> ${held ? `is held at its floor of ${pct(r.odds)}, the fit giving it no more over the year` : `= (${later} − ${now}) ÷ (1 − ${now})`};<br>P ${now} → ${later} = σ(${signed(op[0], 2)} start · ${line(o, op)} = ${signed(sum(op), 2)} → ${signed(sum(op2), 2)})</p>
  <p class="working">implied value <b>${usd(r.implied)}</b> · middle half ${usd(r.low)} to ${usd(r.high)} · rank range ${r.band.rankLo}–${r.band.rankHi}</p>`;
}
// a protocol's detail view
function drawerHtml(r) {
 if (!r) return '';
 var p = r.p, l = LANE[r.lane], s = settings(), e = r.rank ? P.economics(r, s) : null, print = Math.exp(R.value.fit.pred(p));
 var head = `<button class="btn" data-act="close" style="float:right">Close</button><h2>${esc(p.name)}</h2><p class="kind">${r.rank ? `#${r.rank} of ${R.counts.ranked} · ` : ''}${tag(l)} · ${esc(p.cat)} · ${esc(p.chains.join(', ') || 'no chain recorded')}<br>TVL <b>${usd(p.tvl)}</b> · 7-day <b>${growth(p.growth)}</b> · ${p.token ? 'listed' : 'no token'} for <b>${age(p.age)}</b>${r.rank ? ` · implied value <b>${usd(r.implied)}</b>` : p.cap ? ` · market cap <b>${usd(p.cap)}</b>` : ''}</p>`;
 var foot = p.token ? '' : '<p class="footnote">No token here means DefiLlama records none, never that none exists. What a launch pays its users, and how many farmers share it, are the reader’s assumptions, not the snapshot’s.</p>';
 if (!r.rank) return head + `<h3>Why it is not on the board</h3><p class="note">${p.token ? p.cap ? (p.comp ? `One of the ${R.counts.comps} comparables the value curve is fitted on: it prints ${usd(print)} for this TVL, the real cap is ${usd(p.cap)}, ${(p.cap / print).toFixed(1)} times that.` : 'A product or a release, so no comparable for a launch.') : 'No usable cap on record: it counts toward the odds and prices nothing.' : `Filed as ${esc(why[r.lane](p))}: exchanges, bridges, staking products and releases are never ranked.`}</p>` + foot;
 var ladder = [e.planUsd, 1000, 5000, 25000, 100000].filter((b, i, a) => a.indexOf(b) === i).map((b) => P.economics(r, Object.assign({}, s, { position: b })));
 var v = (x) => `<span class="v ${x.verdict}">${x.verdict}</span>`;
 return head + `<h3>Farm plan: ${e.steps.length} steps, each with its cost and its time, on ${esc(e.chain)} at ${P.money(e.gas, true)} a transaction</h3><table class="terms plain steps"><tr><th>when</th><th>what to do</th><th class="r">cost</th><th class="r">time</th></tr>${e.steps.map((t) => `<tr><td>${t.when}</td><td>${esc(t.what)}</td><td class="r num">${esc(t.cost)}</td><td class="r num">${t.time}</td></tr>`).join('')}<tr class="total"><td>in all</td><td>${e.txs} transactions over ${e.weeks} weeks</td><td class="r num">${cost(e.costs)}</td><td class="r num">${e.hours.toFixed(1)} h</td></tr></table>
  <div class="cols"><div><h3>Does it pay, by the size of the position</h3><table class="terms plain ladder"><tr><th>position</th><th class="r">drop</th><th class="r">costs</th><th class="r">net an hour</th><th class="r"></th></tr>${ladder.map((x) => `<tr><td class="num">${cash(x.planUsd)}</td><td class="r num">${cash(x.drop)}</td><td class="r num">${cost(x.costs)}</td><td class="r num">${cash(x.netPerHour)}</td><td class="r">${v(x)}</td></tr>`).join('')}</table>
  <p class="note">The drop is the implied value × ${pct(s.share)} to users × this position’s share of the ${usd(s.farmers * p.tvl)} that farmers are taken to hold; the carry the hold step names is not charged.</p></div><div>
  ${worked(r, 365)}</div></div>` + foot;
}
function drawDrawer() { var d = $('drawer'), html = state.detail ? drawerHtml(find(state.detail)) : ''; d.innerHTML = html; d.hidden = !html; d.scrollTop = 0; }

/* events */
function draw() { drawCover(); drawKpis(); drawEvidence(); drawSandbox(); drawView(); drawDrawer(); syncBar(); }
document.addEventListener('click', function (ev) {
 var t = ev.target.closest('[data-act]'), act = t && t.getAttribute('data-act'), slug = t && t.getAttribute('data-slug'), k, i;
 if (!t) return;
 if (act === 'row') state.detail = state.detail === slug ? '' : slug;
 else if (act === 'tab') { state.tab = t.getAttribute('data-tab'); state.detail = ''; state.lane = ''; }
 else if (act === 'verdict') { k = t.getAttribute('data-ver'); state.ver = state.ver === k ? '' : k; }
 else if (act === 'lane') { k = t.getAttribute('data-lane'); state.tab = k.slice(0, 5) === 'rank.' ? 'board' : k.slice(0, 5); state.lane = k; }
 else if (act === 'sort') { k = t.getAttribute('data-key'); state.dir = state.sort === k ? -state.dir : k === 'name' ? 1 : -1; state.sort = k; }
 else if (act === 'close') state.detail = '';
 else if (act === 'evidence') { state.evidence = state.evidence ? 0 : 1; drawBar(); }
 else if (act === 'save' || act === 'json') saveRows(act === 'json');
 else if (act === 'reset') { state = Object.assign({}, HOME); drawBar(); }
 draw(); writeUrl();
});
$('scrim').addEventListener('click', () => { state.detail = ''; draw(); writeUrl(); });
document.addEventListener('input', function (ev) {
 var k = ev.target.getAttribute('data-set'), label;
 if (k === 'q' || k === 'cat' || k === 'chain') { state[k] = ev.target.value; drawView(); }
 else if (k) {
  state[k] = +ev.target.value; label = q(`[data-for="${k}"]`); if (label) label.textContent = k === 'share' ? pct(state[k]) : cash(state[k]) + (k === 'wage' ? '/h' : '');
  drawKpis(); drawEvidence(); drawView(); drawDrawer();
 }
 writeUrl();
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && state.detail) { state.detail = ''; draw(); writeUrl(); } });
readUrl();
drawBar();
TESTS = selfTests();
draw();
})();
