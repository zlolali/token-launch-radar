// Launch Ledger v10 page: 5-zone cover, rebuilds board from SNAPSHOT, live inspector & URL state.
(function(){
'use strict';
var M=window.LaunchLedgerModel,P=window.LaunchLedgerPlan,S=window.SNAPSHOT,R=M.build(S),DEF=P.DEFAULTS,LANE={},ROW={};
var $=(i)=>document.getElementById(i),q=(s)=>document.querySelector(s),qa=(s)=>document.querySelectorAll(s);
R.lanes.forEach((l)=>{LANE[l.key]=l;});R.rows.forEach((r)=>{ROW[r.p.slug]=r;});
var esc=(s)=>String(s).replace(/[&<>"']/g,(c)=>'&#'+c.charCodeAt(0)+';');
var usd=(n)=>{var a=Math.abs(n);return(n<0?'−':'')+'$'+(a>=1e9?(a/1e9).toFixed(2)+'B':a>=1e6?(a/1e6).toFixed(1)+'M':a>=1e3?(a/1e3).toFixed(a<9950?2:a<99500?1:0)+'K':a.toFixed(2));};
var cash=(n)=>(n<0?'−':'')+'$'+Math.abs(n).toFixed(Math.abs(n)<100?2:0).replace(/\B(?=(\d{3})+(?!\d))/g,',');
var cash0=(n)=>(n<0?'−':'')+'$'+String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g,',');
var cost=(n)=>P.money(n,n<1),pct=(x,d)=>(x*100).toFixed(d!=null?d:x<.01?1:0)+'%';
var growth=(n)=>n===null?'unreported':(n<-.05?'−':n>.05?'+':'')+Math.abs(n).toFixed(1)+'%';
var age=(a)=>a===null?'age unknown':a<60?a+'d':a<365?Math.round(a/30.4)+'mo':(a/365).toFixed(1).replace('.0','')+'y';
var td=(v,c)=>'<td class="r num'+(c?' '+c:'')+'">'+v+'</td>',tiny=(s,c)=>'<span class="tiny'+(c?' '+c:'')+'">'+s+'</span>';
var tag=(l)=>'<span class="tag '+l.tone+'">'+l.short+'</span>',kpi=(a,b,c)=>'<div class="kpi"><div class="lab">'+a+'</div><div class="big num">'+b+'</div><div class="sub">'+c+'</div></div>';
var LO=Math.log(Math.min(...R.rows.map((r)=>r.low))),HI=Math.log(Math.max(...R.rows.map((r)=>r.high))),at=(v)=>((Math.log(Math.max(1,v))-LO)/(HI-LO)*32+1).toFixed(1);
var sg=(x,d)=>(Math.abs(x).toFixed(d)*1?(x<0?'−':'+'):'')+Math.abs(x).toFixed(d),ratio=(a,b)=>(a/b).toFixed(a/b<.1?3:2)+'×',DASH='<span class="mute">—</span>';
var why={'aside.category':(p)=>p.cat.toLowerCase(),'aside.product':()=>'a staking/wrapped product','aside.version':()=>'a versioned release'},whyText=(r)=>why[r.p.lane]?why[r.p.lane](r.p):'';
var OSHORT={yrs:'years',size:'logTVL',growth:'7d',family:'family',category:'category'},sumA=(a)=>a.reduce((t,x)=>t+x,0);
var beLabel=(e)=>(e.beShare>9.99?'>999%':(e.beShare*100).toFixed(1)+'%')+' drop · '+(isFinite(e.minUsd)&&e.minUsd<1e7?'min '+cash0(e.minUsd):'TVL-diluted');

var state={tab:'board',q:'',cat:'',chain:'',lane:'',ver:'',sort:'',dir:1,detail:'',sel:R.rows[0].p.slug,position:DEF.position,share:DEF.share,weeks:DEF.weeks,wage:DEF.wage,evidence:1},HOME=Object.assign({},state);
var settings=()=>({position:state.position,share:state.share,farmers:DEF.farmers,wage:state.wage,weeks:state.weeks,carry:DEF.carry});
function readUrl(){var p=new URLSearchParams(location.search),k,v;for(k in state){v=p.get(k);if(v!==null)state[k]=typeof state[k]==='number'?(isNaN(+v)?state[k]:+v):v;}if(!COLS[state.tab])state.tab='board';if(state.sort&&!KEY[state.sort])state.sort='';}
function writeUrl(){var p=new URLSearchParams(),k;for(k in state)if(String(state[k])!==String(HOME[k]))p.set(k,state[k]);try{history.replaceState(null,'',location.pathname+(p+''?'?'+p:''));}catch(e){}}

var ledger=()=>R.protocols.map((p)=>ROW[p.slug]||{p:p,lane:p.lane}),tabRows=(t)=>t==='board'?R.rows:ledger().filter((r)=>r.p.lane.slice(0,5)===t.slice(0,5));
var KEY={rank:(r)=>r.rank||1e9,name:(r)=>r.p.name.toLowerCase(),tvl:(r)=>r.p.tvl,cap:(r)=>r.p.cap||0,growth:(r)=>r.p.growth===null?-1e9:r.p.growth,age:(r)=>r.p.age===null?-1:r.p.age,odds:(r)=>r.odds||0,ratio:(r)=>r.p.cap?r.p.cap/r.p.tvl:-1,valueIf:(r)=>r.rank?r.valueIf:r.p.cap||0,implied:(r)=>r.implied||0,lane:(r)=>LANE[r.p.lane].short,why:(r)=>whyText(r),net:(r)=>r.e?r.e.netPerHour:-1e9};
var COLS={board:[['rank','# · range',1],['name','Protocol',0],['tvl','TVL',1],['growth','7d',1],['age','Age',1],['odds','12m odds',1],['valueIf','If launches',1],['implied','Implied · P25–P75',1],['net','Plan · net/h',1]],token:[['tvl','Row (TVL)',1],['name','Token',0],['tvl','TVL',1],['growth','7d',1],['age','Listed',1],['ratio','Cap ÷ TVL',1],['cap','Market cap',1]],aside:[['tvl','Row (TVL)',1],['name','Protocol',0],['tvl','TVL',1],['growth','7d',1],['age','Listed',1],['lane','Lane',1],['why','Why set aside',1]]};
var keep=(r,f,sv)=>{var p=r.p;return(!f.lane||p.lane===f.lane)&&(sv||!f.ver||(r.e&&r.e.verdict===f.ver))&&!(f.cat&&p.cat!==f.cat)&&!(f.chain&&p.chains.indexOf(f.chain)<0)&&!(f.q&&(p.name+' '+p.slug).toLowerCase().indexOf(f.q.trim().toLowerCase())<0);};
var sorted=(l,k,d)=>{var f=KEY[k]||KEY.tvl,tx=l.length>0&&typeof f(l[0])==='string';return l.slice().sort((a,b)=>((tx?(f(a)<f(b)?-1:f(a)>f(b)?1:0):f(a)-f(b))*d||(a.p.slug<b.p.slug?-1:1)));};
var filteredBase=(t,f)=>{var s=settings();return tabRows(t).filter((r)=>{r.e=r.rank?P.economics(r,s):null;return keep(r,f,true);});};
function shown(){var b=filteredBase(state.tab,state),l=state.ver?b.filter((r)=>r.e&&r.e.verdict===state.ver):b,k=state.sort||(state.tab==='token'?'cap':state.tab==='board'?'rank':'tvl');return{base:b,list:sorted(l,k,state.sort?state.dir:k==='rank'?1:-1)};}

var byKey=(l)=>{var o={};l.forEach((r)=>{if(r.key)o[r.key]=r;});return o;};
var placebosRejected=()=>{var v=byKey(R.value.rows),o=byKey(R.odds.rows);return v.noise.verdict==='rejected'&&v.slugLen.verdict==='rejected'&&o.noise.verdict==='rejected'&&o.slugLen.verdict==='rejected';};
var tally=(l)=>{var t={FARM:0,MARGINAL:0,SKIP:0};l.forEach((r)=>{t[(r.e||P.economics(r,settings())).verdict]++;});return t;};

function drawKpis(){
 var c=R.counts,v=R.value,o=R.odds,t=tally(R.rows),kp=(x)=>x.rows.filter((r)=>r.verdict==='kept').length;
 $('kpis').innerHTML=
  kpi('Coverage & scope',`${c.watch} of ${S.watchlist.length}`,`watchlist · ${c.ranked} ranked (+${c.offlist} ≥${usd(S.floor_usd)} · +${c.early} early) · ${c.aside} Never Ranked · ${usd(R.totalImplied)}`)+
  kpi('Value · Huber WF / LOO',`×${v.score.wf.toFixed(2)} · ×${v.score.loo.toFixed(2)}`,`${c.comps} clean comps · WF k=1 (k=10 ×${v.wf10.toFixed(2)} · OLS ×${v.olsScore.wf.toFixed(2)}) · ${kp(v)} of ${v.rows.length-3} kept`)+
  kpi('Odds · 10f Brier / AUC',`${o.score.loo.toFixed(3)} / ${o.score.auc.toFixed(3)}`,`${R.peers.length} peers (${kp(o)} of ${o.rows.length-3} kept) · WF ${o.score.wf.toFixed(3)} / ${o.score.wfAuc.toFixed(3)} · P25–75 ${pct(R.honesty.middleHalf,1)}`)+
  kpi('Farmable after carry',`${t.FARM} of ${c.ranked}`,`clear ${cash0(state.wage)}/h after ${pct(DEF.carry)} T-bill carry · ${t.MARGINAL} marginal · ${t.SKIP} NEVER FARM`);
}
function curve(){
 var b=R.value.fit.b,s=R.value.fit.st,L=Math.LN10,b5=R.value.score.b50;if(!b)return'';
 var x=(v)=>(12+(v-6.6)*104).toFixed(1),y=(v)=>(78-(v-5.2)*16.5).toFixed(1),f=(v,o)=>y((b[0]+b[1]*(v*L-s.lt)+(o||0))/L);
 return`<figure class="curve"><svg viewBox="0 0 392 92" width="392" height="92">${[[7,'$10M'],[8,'$100M'],[9,'$1B']].map((t)=>`<path d="M${x(t[0])} 4V78"/><text x="${x(t[0])}" y="90">${t[1]}</text>`).join('')}<path class="band" d="M${x(6.6)} ${f(6.6,b5.hi)}L${x(10.1)} ${f(10.1,b5.hi)}L${x(10.1)} ${f(10.1,b5.lo)}L${x(6.6)} ${f(6.6,b5.lo)}Z"/><path class="fit" d="M${x(6.6)} ${f(6.6)}L${x(10.1)} ${f(10.1)}"/>${R.comps.map((c)=>`<circle cx="${x(c.lt10)}" cy="${y(c.ly/L)}" r="2.3"/>`).join('')}</svg><figcaption class="footnote"><b>Size curve + P25–P75 band</b> · ${R.counts.comps} clean comps · Huber slope ${R.value.slope.toFixed(3)} ± ${R.value.slopeSE.toFixed(3)}</figcaption></figure>`;
}
function drawAcct(){
 var c=R.counts,ft=R.flatTop,s=settings(),top=R.protocols.filter((p)=>p.lane.slice(0,5)==='aside').sort((a,b)=>b.tvl-a.tvl).slice(0,5);
 var all=R.rows.map((r)=>({r:r,e:P.economics(r,s)})).sort((a,b)=>a.e.netPerHour-b.e.netPerHour),skips=all.filter((x)=>x.e.net<=0).length,okN=TESTS.filter((x)=>x[1]).length;
 $('acct').innerHTML=`<div class="acct-top"><h2>Accounting &amp; guardrails: ${c.all} protocols = ${c.ranked} ranked + ${c.token} live-token + ${c.aside} set aside</h2><span class="tiny">Click any lane pill to filter</span></div><div class="flow">${R.lanes.map((l)=>`<i class="${l.tone}" style="flex:${l.n}"></i>`).join('')}</div><div class="pills">${R.lanes.map((l)=>`<span class="pill ${l.tone}${state.lane===l.key?' on':''}" data-act="lane" data-lane="${l.key}"><i></i>${l.short} <b>${l.n}</b></span>`).join('')}</div><div class="guards"><div class="guard"><div class="gnum num">${c.aside}</div><div class="gbody"><div class="ghead"><span class="badge">NEVER RANKED</span><b>Bridges, CEX, staking wrappers &amp; releases excluded</b></div>${top.map((p)=>`${esc(p.name)} (${why[p.lane](p)}) ${usd(p.tvl)}`).join(' · ')} &amp; ${c.aside-top.length} more. <b>${ft.aside} of top ${ft.n}</b> no-token rows by TVL are excluded.</div></div><div class="guard"><div class="gnum num">${skips}</div><div class="gbody"><div class="ghead"><span class="badge">NEVER FARM</span><b>Worst net/h after gas + ${pct(DEF.carry)} T-bill carry (${cash0(s.position)}/${s.weeks}w)</b></div>${all.slice(0,4).map((x)=>`${esc(x.r.p.name)} <b>${cash(x.e.netPerHour)}/h</b>`).join(' · ')}. <b>${skips} of ${c.ranked}</b> lose money after fees or TVL dilution.</div></div></div><div class="checks"><span class="chk-lead">${okN}/${TESTS.length} self-checks ✓</span>${TESTS.map((x)=>`<span class="${x[1]?'':'bad'}">${x[1]?'✓ ':'✗ '}${x[0]}</span>`).join('')}</div>`;
}
function drawEvidence(){
 $('strip').hidden=!state.evidence;
 var v=R.value,o=R.odds,tn={kept:'ok',dropped:'mute',rejected:'ok',passes:'bad',baseline:'mute'};
 var vR=v.rows.map((r)=>`<tr class="${r.verdict==='baseline'?'base':''}"><td>${r.verdict==='baseline'?r.label:'+ '+r.label}</td>${td('×'+r.loo.toFixed(2))}${td('×'+r.wf.toFixed(2)+`<i class="${tn[r.verdict]}">${r.verdict}</i>`)}</tr>`).join('');
 var oR=o.rows.map((r)=>`<tr class="${r.verdict==='baseline'?'base':''}"><td>${r.verdict==='baseline'?r.label:'+ '+r.label}</td>${td(r.loo.toFixed(3)+' · '+r.auc.toFixed(3))}${td(r.wf.toFixed(3)+`<i class="${tn[r.verdict]}">${r.verdict}</i>`)}</tr>`).join('');
 var mg=Math.max(...R.calib.map((x)=>Math.abs(x.real-x.said))),cR=R.calib.map((c)=>`<tr><td class="num">${Math.round(c.lo*100)}–${Math.round((c.lo+.2)*100)}%</td>${td(c.n)}${td(pct(c.said))}${td(pct(c.real))}${td(sg((c.real-c.said)*100,0)+'pp','mute')}</tr>`).join('');
 $('strip').innerHTML=
  `<div class="panel"><h2>Value model · Huber IRLS (${R.counts.comps} clean comps)</h2><table class="terms"><tr><th>term in order</th><th class="r">LOO</th><th class="r">WF k=1</th></tr>${vR}<tr><td>OLS refit cross-check</td>${td('×'+v.olsScore.loo.toFixed(2))}${td('×'+v.olsScore.wf.toFixed(2)+`<i class="ok">slope ${v.olsSlope.toFixed(3)}</i>`)}</tr></table><p class="footnote">Expanding WF k=1 (${v.score.wfN} dated; k=10 refit ×${v.wf10.toFixed(2)}). Clean comps: non-product, cap ≥$1M, 0.02×–20× TVL. Disclosed misses: all ${R.counts.allComps} non-product ×${v.allCompsMiss.toFixed(2)}; ${R.counts.asideComps} set-aside ×${v.asideMiss.toFixed(2)} (P90 ×${Math.round(v.asideP90)}).</p></div>`+
  `<div class="panel"><h2>Token odds · 10-fold &amp; walk-forward (${R.peers.length} peers)</h2><table class="terms"><tr><th>term in order</th><th class="r">10f Brier · AUC</th><th class="r">walk-fwd</th></tr>${oR}</table><p class="footnote">Terms survive only if both 10-fold and walk-forward Brier fall. Unrecorded date cuts 10f to 0.148 / AUC 0.858 but is excluded by dated WF. All 4 placebos rejected.</p></div>`+
  `<div class="panel"><h2>OOF calibration, range honesty &amp; size curve</h2><table class="terms"><tr><th>OOF band</th><th class="r">n</th><th class="r">said</th><th class="r">real</th><th class="r">gap</th></tr>${cR}</table>${curve()}<div class="cal-stat"><b>Max gap:</b> ${pct(mg,1)} · <b>Conformal:</b> P25–P75 <b>${pct(R.honesty.middleHalf,1)}</b> (50%) / P10–P90 <b>${pct(R.honesty.wide,1)}</b> (80%) · <b>200-refit:</b> P10–90 ${v.slopeLo.toFixed(2)}–${v.slopeHi.toFixed(2)}, int SE ±${v.intSE.toFixed(2)}.</div></div>`;
}
function selfTests(){
 var bd=M.toBoard(R,P),fp=M.boardFingerprint(bd),n=R.protocols.length,bL=filteredBase('board',HOME);
 var allSort=['board','token','aside'].every((tab)=>{var l=filteredBase(tab,HOME);return COLS[tab].every((c)=>{var a=sorted(l,c[0],1);return a.every((r,i)=>!i||KEY[c[0]](a[i-1])<=KEY[c[0]](r));});});
 var fOk=[{q:'a'},{cat:R.rows[0].p.cat},{chain:R.rows[0].p.chains[0]},{lane:'rank.watch'},{ver:'FARM'}].every((f)=>{var k=bL.filter((r)=>keep(r,f,false)).length;return k>0&&k<bL.length;});
 return[[`checksum ${fp}`,fp===window.BOARD_FINGERPRINT],[`ranks 1–${bd.length}`,bd.every((r,i)=>r.rank===i+1&&(!i||r.implied_value_usd<=bd[i-1].implied_value_usd))],[`${bd.length} worth×odds`,R.rows.every((r)=>Math.abs(r.implied-r.valueIf*r.odds)<1)],[`${R.counts.watch}/${S.watchlist.length} watchlist`,S.watchlist.every((s)=>ROW[s])],[`${n}/${n} 1-lane`,R.lanes.reduce((t,l)=>t+l.n,0)===n],['8 timed steps',bd.every((r)=>r.farm_steps.length===8&&r.farm_steps.every((t)=>t.length>=20&&t.length<=600&&/Cost: .+\. Time: .+\.$/.test(t)))],['3-tab sort',allSort&&fOk],[`${n} drawers`,R.protocols.every((p)=>drawerHtml(find(p.slug)).length>300)],['4/4 placebos',placebosRejected()],['0 bridges/CEX',R.rows.every((r)=>!r.p.token&&M.standalone(r.p))]];
}
var termsText=(l,k,c)=>{var i=0;return l.filter((r)=>r.key&&k[r.key]).map((r)=>{var v=c[++i];return(v<0?'−':'+')+Math.abs(v).toFixed(Math.abs(v)<1?3:2)+'×'+(OSHORT[r.key]||r.key);}).join(' ');};
var TESTS;
function drawCover(){
 var v=R.value,o=R.odds,b=v.fit.b,w=o.fit.w,r=R.rows[0];
 $('top').innerHTML=`<div class="mast"><div class="brand">Launch Ledger</div><div class="stamp">DefiLlama snapshot ${S.as_of} · ${R.counts.all} protocols · refitted in browser · checksum ${window.BOARD_FINGERPRINT} · no network</div></div><div class="lead"><h1><em>${R.counts.ranked} protocols</em> record no token (${R.counts.watch}/${S.watchlist.length} watchlist): ranked by launch worth × 12m odds, with carry-hurdled farm plans; ${R.counts.aside} non-candidates never ranked.</h1><p class="law"><b>Implied = launch worth × 12m odds.</b> Worth = <i>e^(${sg(v.b0Raw,2)} + ${b[1].toFixed(3)}×ln(TVL))</i> via Huber IRLS on ${R.counts.comps} clean comps (OLS ${v.olsSlope.toFixed(3)}). Odds = <i>(P(age+1y)−P(age))÷(1−P(age))</i>, <i>P = σ(${sg(w[0],2)} ${termsText(o.rows,o.kept,w)})</i> on ${R.peers.length} peers. #1 ${esc(r.p.name)}: ${usd(r.valueIf)} × ${pct(r.odds,1)} = <b>${usd(r.implied)}</b>.</p></div>`;
 drawAcct();
}
function drawBar(){
 var cats={},chains={};R.protocols.forEach((p)=>{cats[p.cat]=1;p.chains.forEach((c)=>{chains[c]=1;});});
 var opt=(k,o)=>`<select data-set="${k}"><option value="">${k==='cat'?'All categories':'All chains'}</option>${Object.keys(o).sort().map((x)=>`<option${x===state[k]?' selected':''}>${esc(x)}</option>`).join('')}</select>`;
 $('bar').innerHTML=[['board','Board',R.counts.ranked],['token','Tokens',R.counts.token],['aside','Set aside',R.counts.aside]].map((t)=>`<span class="tab" data-act="tab" data-tab="${t[0]}">${t[1]} <b>${t[2]}</b></span>`).join('')+`<input type="search" placeholder="Search name or slug" data-set="q" value="${esc(state.q)}">${opt('cat',cats)}${opt('chain',chains)}<span class="spacer"></span><button class="btn" data-act="evidence">Evidence: ${state.evidence?'on':'off'}</button><button class="btn" data-act="save">CSV</button><button class="btn" data-act="json">JSON</button><button class="btn" data-act="reset">Reset</button>`;
}
var syncBar=()=>qa('.tab').forEach((t)=>t.setAttribute('aria-selected',String(t.getAttribute('data-tab')===state.tab)));
function drawSandbox(){
 var rng=(n,l,h,s,lb,tx)=>`<label>${lb} <input type="range" min="${l}" max="${h}" step="${s}" value="${state[n]}" data-set="${n}"> <b class="num" data-for="${n}">${tx}</b></label>`;
 $('sandbox').hidden=state.tab!=='board';
 $('sandbox').innerHTML=`<b>Farm sandbox</b>${rng('position',1000,100000,1000,'Position',cash0(state.position))}${rng('share',.02,.2,.01,'Drop',pct(state.share))}${rng('weeks',12,52,4,'Horizon',state.weeks+' wk')}${rng('wage',10,100,5,'Wage',cash0(state.wage)+'/h')}<span class="tiny">Net/h = (drop − gas/fees − ${pct(DEF.carry)}/yr T-bill carry) ÷ hours · P25–P75 quartile outcome.</span>`;
}
function saveRows(json){
 var a=document.createElement('a'),trs=[...qa('.grid tr')],tx=(c)=>c.innerText.replace(/\s+/g,' ').trim(),hd=[...trs[0].children].map((c)=>tx(c).replace(/ [▴▾]$/,'')),out=trs.slice(1).filter((tr)=>!tr.classList.contains('empty')).map((tr)=>[...tr.children].map(tx));
 a.href=URL.createObjectURL(new Blob([json?JSON.stringify(out.map((r)=>Object.fromEntries(r.map((v,i)=>[hd[i],v])))):[hd].concat(out).map((r)=>r.map((v)=>'"'+v+'"').join(',')).join('\n')],{type:json?'application/json':'text/csv'}));
 a.download='launch-ledger.'+(json?'json':'csv');document.body.appendChild(a);a.click();a.remove();
}
function sheet(list){
 var cs=COLS[state.tab];
 return`<div class="sheet"><table class="grid"><thead><tr>${cs.map((c)=>`<th class="${c[2]?'r ':''}${state.sort===c[0]?'on':''}" data-act="sort" data-key="${c[0]}">${c[1]}${state.sort===c[0]?(state.dir>0?' ▴':' ▾'):''}</th>`).join('')}</tr></thead><tbody>${list.length?list.map(cell).join(''):`<tr class="empty"><td class="mute" colspan="${cs.length}">No protocol matches these filters.</td></tr>`}</tbody></table></div>`;
}
function cell(r,i){
 var p=r.p,e=r.e,ch=p.chains,c0=state.chain&&ch.indexOf(state.chain)>=0?state.chain:ch[0];
 var pr=r.rank?`<svg class="w" viewBox="0 0 34 9"><rect x="${at(r.low)}" y="2.5" width="${Math.max(2,at(r.high)-at(r.low)).toFixed(1)}" height="4" rx="2" opacity=".4"/><rect x="${at(r.implied)}" width="1.6" height="9"/></svg><b>${usd(r.implied)}</b><br>${tiny(usd(r.low)+'–'+usd(r.high))}`:tiny(whyText(r));
 return`<tr class="${state.tab==='board'&&state.sel===p.slug?'sel':''}" data-act="row" data-slug="${p.slug}"><td class="r num">${r.rank?`<b>${r.rank}</b><br>${tiny(r.band.rankLo+'–'+r.band.rankHi)}`:i+1}</td><td class="pcol"><span class="pname"><b>${esc(p.name)}</b> ${tag(LANE[p.lane])}</span><span class="psub tiny">${esc(p.cat)+(ch.length?' · '+esc(c0)+(ch.length>1?' +'+(ch.length-1):''):'')}</span></td>${td(usd(p.tvl))}${td(growth(p.growth),p.growth===null?'mute':p.growth<-.05?'down':p.growth>.05?'up':'')}${td(age(p.age),p.age===null?'mute':'')}${r.rank?`<td class="r num" style="background:linear-gradient(to left,#c9e8df ${Math.round(r.odds*100)}%,transparent 0) right center/100% 42% no-repeat">${pct(r.odds)}</td>`:td(p.token?(p.cap?ratio(p.cap,p.tvl):DASH):LANE[p.lane].short)}${state.tab==='aside'?'':td(r.rank?usd(r.valueIf):p.cap?usd(p.cap):DASH)}${r.rank||state.tab==='aside'?td(pr):''}${r.rank?td(`<span class="v ${e.verdict}">${e.verdict}</span> <span class="${e.netPerHour<0?'down':'ok'}"><b>${cash(e.netPerHour)}/h</b></span><br>${tiny(`${e.chain} · ${cash0(e.netLoPerHour)}..${cash0(e.netHiPerHour)}/h`)}`):''}</tr>`;
}
function mathLines(r,cp){
 var v=R.value,o=R.odds,p=r.p,vp=v.fit.parts(p),op=o.fit.parts(p,p.yrs),op2=o.fit.parts(p,p.yrs+1),fl=r.odds<=.0051;
 var now=pct(o.fit.pred(p,p.yrs),cp?1:2),lat=pct(o.fit.pred(p,p.yrs+1),cp?1:2);
 var ln=(x,c)=>x.rows.filter((t)=>t.key&&x.kept[t.key]).map((t,i)=>sg(c[i+1],2)+' '+(cp?(OSHORT[t.key]||t.key):t.label)).join(' · ');
 return[`worth <b>${usd(r.valueIf)}</b> = e^(${sg(v.b0Raw,2)} + ${v.slope.toFixed(3)}×ln(TVL) = ${sg(sumA(vp),2)})`,`12m odds <b>${pct(r.odds,1)}</b> ${fl?'(held at 0.5% floor);':`= (${lat} − ${now}) ÷ (1 − ${now});`} P = σ(${sg(op[0],2)} · ${ln(o,op)} = ${sg(sumA(op),2)} → ${sg(sumA(op2),2)})`,`<b>implied ${usd(r.implied)}</b> · P25–P75 ${usd(r.low)}–${usd(r.high)}${cp?'':` · P10–P90 ${usd(r.p10)}–${usd(r.p90)} · rank ${r.band.rankLo}–${r.band.rankHi}`}`];
}
function inspectorHtml(r){
 if(!r||!r.rank)return'';
 var p=r.p,s=settings(),e=P.economics(r,s);
 return`<aside class="insp"><div class="insp-head"><div><h2>${esc(p.name)}</h2><div class="tiny">#${r.rank}/${R.counts.ranked} (range ${r.band.rankLo}–${r.band.rankHi}) · ${esc(p.cat)} · ${esc(p.chains.slice(0,3).join(', '))}${p.chains.length>3?' +'+(p.chains.length-3):''}</div></div><button class="btn" data-act="open" data-slug="${p.slug}">8-step plan →</button></div><h3>How implied value is derived</h3><div class="math">${mathLines(r,true).join('<br>')}</div><h3>Farm economics (${cash0(s.position)} · ${e.weeks}w on ${esc(e.chain)})</h3><div class="kv"><span>Expected drop (P25–P75)</span><span>${cash(e.drop)} (${cash0(e.dropLo)}–${cash0(e.dropHi)})</span><span>Gas + fees (${e.txs} tx${e.gasSaved>=1?', −'+cash0(e.gasSaved)+' vs ETH':''})</span><span>−${cost(e.costs)}</span><span>Deposit carry (${pct(e.carryRate)}/yr T-bill)</span><span>−${cash(e.carry)}</span><span>Net after carry (${e.hours.toFixed(1)}h)</span><span class="${e.net<0?'down':'ok'}">${cash(e.net)} · ${cash(e.netPerHour)}/h</span><span>Outcome range (P25 .. P75)</span><span>${cash0(e.netLoPerHour)}/h .. ${cash0(e.netHiPerHour)}/h</span><span>Break-even / min deposit</span><span>${beLabel(e)}</span><span>Verdict vs ${cash0(s.wage)}/h wage</span><span><span class="v ${e.verdict}">${e.verdict}</span></span></div><h3>Action preview (click “8-step plan →” for all 8)</h3><ol class="step-mini">${[e.steps[1],e.steps[2],e.steps[4]].map((st)=>`<li><b>${st.when}:</b> ${esc(st.what.slice(0,68))}${st.what.length>68?'…':''} <span class="mute">(${esc(st.cost)})</span></li>`).join('')}</ol></aside>`;
}
function drawView(){
 var res=shown(),list=res.list,bd=state.tab==='board',c=R.counts,t=bd?tally(res.base):null,note=bd?'':state.tab==='token'?` · ${c.comps} clean comps (${c.allComps} non-product) price the curve`:'';
 var chip=(a,on,tx,ex,cls)=>`<span class="chip${cls?' '+cls:''}${on?' on':''}" data-act="${a}"${ex}>${tx}</span>`,sel=bd?(list.find((r)=>r.p.slug===state.sel)||list[0]||R.rows[0]):null;
 var modeOn=(k)=>(k==='rank'&&(!state.sort||state.sort==='rank'))||(state.sort===k&&state.dir===-1);
 if(bd&&sel)state.sel=sel.p.slug;
 $('view').innerHTML=`<div class="caption"><b>${list.length} of ${bd?c.ranked:state.tab==='token'?c.token:c.aside}</b> protocols shown${note}${bd?['FARM','MARGINAL','SKIP'].map((k)=>chip('verdict',state.ver===k,k.toLowerCase()+' '+(t[k]||0),` data-ver="${k}"`)).join('')+'<span class="sep"></span>'+[['rank','Rank · Implied'],['net','Best Net $/h'],['odds','Highest 12m Odds']].map((m)=>chip('mode',modeOn(m[0]),m[1],` data-mode="${m[0]}"`,'mode')).join(''):''}<span class="spacer"></span>${tiny(bd?'Click header to sort · click row for 8-step dossier':'Click header to sort · click row for details')}</div><div class="work${bd?'':' full'}">${sheet(list)}${bd?inspectorHtml(sel):''}</div>`;
}
var find=(slug)=>ROW[slug]||ledger().filter((r)=>r.p.slug===slug)[0];
function drawerHtml(r){
 if(!r)return'';
 var p=r.p,l=LANE[r.lane],s=settings(),e=r.rank?P.economics(r,s):null,pr=Math.exp(R.value.fit.pred(p));
 var head=`<button class="btn" data-act="close" style="float:right">Close</button><h2>${esc(p.name)}</h2><p class="kind">${r.rank?`#${r.rank} of ${R.counts.ranked} · `:''}${tag(l)} · ${esc(p.cat)} · ${esc(p.chains.join(', ')||'no chain recorded')}<br>TVL <b>${usd(p.tvl)}</b> · 7-day <b>${growth(p.growth)}</b> · ${p.token?'listed':'records no token'} (${age(p.age)})${r.rank?` · implied value <b>${usd(r.implied)}</b>`:p.cap?` · market cap <b>${usd(p.cap)}</b>`:''}</p>`;
 var foot=p.token?'':'<p class="footnote">Records no token means DefiLlama records none, never proof that none exists or that one launches. Drop share, farmer share and carry hurdle are adjustable assumptions.</p>';
 if(!r.rank)return head+`<h3>Why it is not ranked</h3><p class="note">${p.token?p.cap?(p.comp?`One of the ${R.counts.comps} clean comparables pricing the curve: curve predicts ${usd(pr)}, actual cap is ${usd(p.cap)} (${(p.cap/pr).toFixed(1)}×).`:p.nonProdComp?`Non-product token outside clean bounds (cap ${usd(p.cap)}, ratio ${ratio(p.cap,p.tvl)}): excluded from fit and disclosed in full-sample miss.`:'Exchange, bridge or staking token: excluded from protocol comparables.'):'No usable market cap on record: included in peer odds only.':`Set aside as ${esc(whyText(r))}: exchanges, bridges, staking products and releases are never ranked.`}</p>`+foot;
 var lad=[e.planUsd,1000,5000,25000,100000].filter((b,i,a)=>a.indexOf(b)===i).sort((a,b)=>a-b).map((b)=>P.economics(r,Object.assign({},s,{position:b})));
 return head+`<h3>Farm plan: ${e.steps.length} dated steps on ${esc(e.chain)} at ${P.money(e.gas,true)}/tx${e.gasSaved>=1?` (saves ${cash0(e.gasSaved)} vs Ethereum)`:''}</h3><table class="terms plain steps"><tr><th>when</th><th>what to do</th><th class="r">cost</th><th class="r">time</th></tr>${e.steps.map((t)=>`<tr><td>${t.when}</td><td>${esc(t.what)}</td>${td(esc(t.cost))}${td(t.time)}</tr>`).join('')}<tr class="total"><td>in all</td><td>${e.txs} transactions over ${e.weeks} weeks (+ ${cash(e.carry)} T-bill carry)</td>${td(cost(e.costs)+' + '+cash0(e.carry))}${td(e.hours.toFixed(1)+' h')}</tr></table><div class="cols"><div><h3>Position sensitivity &amp; P25–P75 outcome range</h3><table class="terms plain"><tr><th>position</th><th class="r">drop</th><th class="r">gas+carry</th><th class="r">net/h</th><th class="r">P25..P75/h</th><th class="r"></th></tr>${lad.map((x)=>`<tr><td class="num">${x.planUsd===e.planUsd?`<b>${cash0(x.planUsd)} ●</b>`:cash0(x.planUsd)}</td>${td(cash(x.drop))}${td(cash0(x.costs+x.carry))}${td(`<b>${cash(x.netPerHour)}</b>`,x.netPerHour<0?'down':'ok')}${td(`${cash0(x.netLoPerHour)}..${cash0(x.netHiPerHour)}`,'mute')}<td class="r"><span class="v ${x.verdict}">${x.verdict}</span></td></tr>`).join('')}</table><p class="note"><b>Break-even at ${cash0(s.position)}:</b> ${beLabel(e)} (vs ${pct(s.share)} drop assumed). Drop = implied × ${pct(s.share)} ÷ (${pct(s.farmers)} × TVL ${usd(p.tvl)}) × position, graded after gas, fees &amp; ${pct(e.carryRate)}/yr T-bill carry against ${cash0(s.wage)}/h.</p></div><div><h3>How implied value is worked out, term by term</h3>${mathLines(r,false).map((m)=>`<p class="working">${m}</p>`).join('')}</div></div>`+foot;
}
function drawDrawer(){var d=$('drawer'),sc=$('scrim'),h=state.detail?drawerHtml(find(state.detail)):'';d.innerHTML=h;d.hidden=!h;sc.hidden=!h;d.scrollTop=0;}
function draw(){drawCover();drawKpis();drawEvidence();drawSandbox();drawView();drawDrawer();syncBar();}
document.addEventListener('click',(ev)=>{
 var t=ev.target.closest('[data-act]'),act=t&&t.getAttribute('data-act'),slug=t&&t.getAttribute('data-slug'),k;if(!t)return;
 if(act==='row'){state.sel=slug;state.detail=state.detail===slug?'':slug;}
 else if(act==='open')state.detail=slug;
 else if(act==='tab'){state.tab=t.getAttribute('data-tab');state.detail='';state.lane='';state.ver='';state.sort='';}
 else if(act==='verdict'){k=t.getAttribute('data-ver');state.ver=state.ver===k?'':k;}
 else if(act==='mode'){k=t.getAttribute('data-mode');state.sort=k==='rank'?'':k;state.dir=k==='rank'?1:-1;}
 else if(act==='lane'){k=t.getAttribute('data-lane');state.tab=k.slice(0,5)==='rank.'?'board':k.slice(0,5);state.lane=k;state.sort='';}
 else if(act==='sort'){k=t.getAttribute('data-key');state.dir=state.sort===k?-state.dir:k==='name'||k==='lane'||k==='why'?1:-1;state.sort=k;}
 else if(act==='close')state.detail='';
 else if(act==='evidence'){state.evidence=state.evidence?0:1;drawBar();}
 else if(act==='save'||act==='json')saveRows(act==='json');
 else if(act==='reset'){state=Object.assign({},HOME);drawBar();}
 draw();writeUrl();
});
$('scrim').addEventListener('click',()=>{state.detail='';draw();writeUrl();});
document.addEventListener('input',(ev)=>{
 var k=ev.target.getAttribute('data-set'),lb;
 if(k==='q'||k==='cat'||k==='chain'){state[k]=ev.target.value;drawView();}
 else if(k){state[k]=+ev.target.value;lb=q(`[data-for="${k}"]`);if(lb)lb.textContent=k==='share'?pct(state[k]):k==='weeks'?state[k]+' wk':cash0(state[k])+(k==='wage'?'/h':'');drawKpis();drawAcct();drawView();drawDrawer();}
 writeUrl();
});
document.addEventListener('keydown',(ev)=>{if(ev.key==='Escape'&&state.detail){state.detail='';draw();writeUrl();}});
readUrl();drawBar();TESTS=selfTests();draw();
})();
