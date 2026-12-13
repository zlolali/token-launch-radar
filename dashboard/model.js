// Launch Ledger v10 model: runs in browser on every load and in main.ts (writes board.json). No protocol is named here.
(function (root) {
'use strict';
var DAY=864e5,BOOTSTRAP=200,FOLDS=10,EDGE=.01,ODDS_EDGE=.002,SEED=20261114,MIN_CAP=1e6,MIN_R=.02,MAX_R=20,CAT_K=10,VAL_R=.01;
var PROD={Bridge:1,'Canonical Bridge':1,'Liquid Staking':1,'Liquid Restaking':1,'Restaked BTC':1,CEX:1};
var VER=/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/,PWORD=/\b(wrapped|staked|staking)\b/i,YFAM=/(yield|curator|allocator|vault|farm|restak|staking pool)/i;
var LANES=[{key:'rank.watch',short:'watchlist',tone:'green'},{key:'rank.offlist',short:'off the list',tone:'blue'},{key:'rank.early',short:'early',tone:'amber'},{key:'token.priced',short:'token, priced',tone:'slate'},{key:'token.nocap',short:'token, no cap',tone:'slate'},{key:'aside.category',short:'aside: category',tone:'red'},{key:'aside.product',short:'aside: staking',tone:'red'},{key:'aside.version',short:'aside: release',tone:'red'}];
function laneOf(p,s){if(p.token)return p.cap?'token.priced':'token.nocap';if(p.onWatchlist)return'rank.watch';if(PROD[p.cat]||PWORD.test(p.name))return'aside.'+(PROD[p.cat]?'category':'product');if(VER.test(p.name))return'aside.version';return p.tvl>=s.floor_usd?'rank.offlist':'rank.early';}
function standalone(p){return!PROD[p.cat]&&!PWORD.test(p.name)&&!VER.test(p.name);}
function isCleanComp(p){return!PROD[p.cat]&&p.cap>=MIN_CAP&&p.cap/p.tvl>=MIN_R&&p.cap/p.tvl<=MAX_R;}

/* numeric kit */
var abs=Math.abs,exp=Math.exp,log=Math.log,LN10=Math.LN10;
var sum=(a,f)=>{var t=0,i;for(i=0;i<a.length;i++)t+=f?f(a[i]):a[i];return t;},mean=(a,f)=>a.length?sum(a,f)/a.length:0;
var sd=(a)=>{var m=mean(a);return Math.sqrt(mean(a,(x)=>(x-m)*(x-m)));},num=(x,y)=>x-y,clamp=(x,l,h)=>x<l?l:x>h?h:x;
var median=(a)=>{var s=a.slice().sort(num),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
var quantile=(s,q)=>{var a=(s.length-1)*q,l=Math.floor(a);return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(a-l);};
var conformal=(s,l,h)=>({lo:s[Math.max(0,Math.floor((s.length+1)*l)-1)],hi:s[Math.min(s.length-1,Math.ceil((s.length+1)*h)-1)]});
var dot=(a,b)=>{var t=0,i;for(i=0;i<a.length;i++)t+=a[i]*b[i];return t;},sigmoid=(z)=>1/(1+exp(-clamp(z,-30,30)));
function solve(A,b){var n=b.length,g=A.map((r,i)=>r.concat([b[i]])),c,r,k,p,t,f;for(c=0;c<n;c++){p=c;for(r=c+1;r<n;r++)if(abs(g[r][c])>abs(g[p][c]))p=r;t=g[c];g[c]=g[p];g[p]=t;if(abs(g[c][c])<1e-12)continue;for(r=0;r<n;r++)if(r!==c){f=g[r][c]/g[c][c];if(f)for(k=c;k<=n;k++)g[r][k]-=f*g[c][k];}}return g.map((r,i)=>abs(r[i])<1e-12?0:r[n]/r[i]);}
function wls(X,y,wts,ridge){var k=X[0].length,A=Array.from({length:k},()=>new Array(k).fill(0)),b=new Array(k).fill(0),a,c,i,wt;for(i=0;i<X.length;i++){wt=wts?wts[i]:1;for(a=0;a<k;a++){b[a]+=wt*y[i]*X[i][a];for(c=0;c<k;c++)A[a][c]+=wt*X[i][a]*X[i][c];}}for(a=1;a<k;a++)A[a][a]+=ridge;return solve(A,b);}
var ols=(X,y,r)=>wls(X,y,null,r);
/** Huber IRLS robust M-estimator (delta=1.345), primary value estimator resisting outliers. */
function huber(X,y,ridge){var w=ols(X,y,ridge),it,res,s,nw;for(it=0;it<20;it++){res=X.map((x,i)=>y[i]-dot(w,x));s=Math.max(.1,1.4826*median(res.map(abs)));nw=wls(X,y,res.map((r)=>{var u=abs(r)/s;return u<=1.345?1:1.345/u;}),ridge);if(Math.max(...nw.map((v,j)=>abs(v-w[j])))<1e-7)return nw;w=nw;}return w;}
function logit(X,y,ridge){var k=X[0].length,w=new Array(k).fill(0),g,H,a,c,i,p,r,d,st;for(st=0;st<30;st++){g=new Array(k).fill(0);H=w.map(()=>new Array(k).fill(0));for(i=0;i<X.length;i++){p=sigmoid(dot(w,X[i]));r=p-y[i];for(a=0;a<k;a++){g[a]+=r*X[i][a];for(c=0;c<k;c++)H[a][c]+=p*(1-p)*X[i][a]*X[i][c];}}for(a=1;a<k;a++)H[a][a]+=ridge;d=solve(H,g.map((v)=>-v));w=w.map((v,j)=>v+d[j]);if(Math.max(...d.map(abs))<1e-8)break;}return w;}
var brier=(y,p)=>mean(y.map((yi,i)=>(p[i]-yi)*(p[i]-yi)));
function auc(y,p){var pos=0,neg=0,w=0,i,j;for(i=0;i<y.length;i++)y[i]?pos++:neg++;for(i=0;i<y.length;i++)if(y[i])for(j=0;j<y.length;j++)if(!y[j])w+=p[i]>p[j]?1:p[i]===p[j]?.5:0;return pos&&neg?w/(pos*neg):.5;}
function rng(seed){return()=>{seed=(seed+0x6d2b79f5)|0;var t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61))^t;return((t^(t>>>14))>>>0)/4294967296;};}
var resample=(rows,rnd)=>rows.map(()=>rows[Math.floor(rnd()*rows.length)]);
function fingerprint(tx){var h=0x811c9dc5,i;for(i=0;i<tx.length;i++){h^=tx.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return('0000000'+h.toString(16)).slice(-8);}

/* value if a token launches (Huber IRLS + out-of-self Empirical-Bayes category shrinkage) */
var VALUE_TERMS=[{key:'size',label:'size curve in log TVL'},{key:'category',label:'category residual, LOO-shrunk'},{key:'chains',label:'chain count'},{key:'growth',label:'7-day TVL growth'},{key:'age',label:'age in years'},{key:'noise',label:'placebo: slug hash',control:true},{key:'slugLen',label:'placebo: slug length',control:true}];
function valueStats(tr){
 var lt=mean(tr,(c)=>c.lt),lch=mean(tr,(c)=>c.lch),by={},bw=huber(tr.map((c)=>[1,c.lt-lt]),tr.map((c)=>c.ly),VAL_R);
 tr.forEach((c)=>{var r=c.ly-(bw[0]+bw[1]*(c.lt-lt)),v=by[c.cat]=by[c.cat]||{n:0,s:0};v.n++;v.s+=r;});
 return{lt:lt,lch:lch,bw:bw,flat:median(tr.map((c)=>c.ly-c.lt)),catOff:(c,self)=>{var v=by[c.cat];if(!v)return 0;if(self){var n=v.n-1;return n>0?(v.s-(c.ly-(bw[0]+bw[1]*(c.lt-lt))))/(n+CAT_K):0;}return v.s/(v.n+CAT_K);}};
}
function valueRow(c,st,use,self){var x=[1];if(use.size)x.push(c.lt-st.lt);if(use.category)x.push(st.catOff(c,self));if(use.chains)x.push(c.lch-st.lch);if(use.growth)x.push(c.growth100);if(use.age)x.push(c.ageYears-1.5);if(use.noise)x.push(c.noise);if(use.slugLen)x.push(c.slugLen);return x;}
function fitValue(tr,use,rob){
 var st=valueStats(tr);if(!VALUE_TERMS.some((t)=>use[t.key]))return{st:st,b:null,pred:(c)=>c.lt+st.flat,parts:(c)=>[c.lt+st.flat]};
 var X=tr.map((c)=>valueRow(c,st,use,true)),y=tr.map((c)=>c.ly),b=rob===false?ols(X,y,VAL_R):huber(X,y,VAL_R);
 return{st:st,b:b,pred:(c,self)=>dot(b,valueRow(c,st,use,self)),parts:(c)=>valueRow(c,st,use,false).map((v,i)=>v*b[i])};
}
var missFactor=(e)=>exp(median(e.map(abs)));
function testValue(comps,use,rob,minK,step){
 var loo=[],wf=[],i,j,k,fit,kn=comps.filter((c)=>c.age!==null).sort((a,b)=>b.age-a.age),mk=minK||25,st=step||1;
 for(i=0;i<comps.length;i++)loo.push(comps[i].ly-fitValue(comps.filter((_,j2)=>j2!==i),use,rob).pred(comps[i]));
 for(k=mk;k<kn.length;k+=st){fit=fitValue(kn.slice(0,k),use,rob);for(j=k;j<Math.min(k+st,kn.length);j++)wf.push(kn[j].ly-fit.pred(kn[j]));}
 var s=loo.slice().sort(num);return{loo:missFactor(loo),wf:missFactor(wf),wfN:wf.length,b50:conformal(s,.25,.75),b80:conformal(s,.1,.9)};
}

/* token launch odds */
var ODDS_TERMS=[{key:'yrs',label:'years without a token (clock)'},{key:'size',label:'log10 TVL (size)'},{key:'growth',label:'7-day TVL growth'},{key:'family',label:'family already records a token'},{key:'category',label:'category token share, shrunk'},{key:'yieldFam',label:'yield / curator family'},{key:'noDate',label:'unrecorded listing date'},{key:'chains',label:'chain count'},{key:'noise',label:'placebo: slug hash',control:true},{key:'slugLen',label:'placebo: slug length',control:true}];
function oddsStats(tr){
 var by={},base=mean(tr,(p)=>p.token?1:0);tr.forEach((p)=>{var v=by[p.cat]=by[p.cat]||[0,0];v[0]++;v[1]+=p.token?1:0;});
 return{yrs:mean(tr,(p)=>p.yrs),lt10:mean(tr,(p)=>p.lt10),lch:mean(tr,(p)=>p.lch),family:mean(tr,(p)=>p.family),base:base,catShare:(cat)=>{var v=by[cat];return v?(v[1]+5*base)/(v[0]+5):base;}};
}
function oddsRow(p,st,use,yOv){var x=[1],y=yOv===undefined?p.yrs:yOv;if(use.yrs)x.push(y-st.yrs);if(use.size)x.push(p.lt10-st.lt10);if(use.growth)x.push(p.growth100);if(use.family)x.push(p.family-st.family);if(use.category)x.push(st.catShare(p.cat)-st.base);if(use.yieldFam)x.push(p.yieldFam);if(use.noDate)x.push(p.noDate);if(use.chains)x.push(p.lch-st.lch);if(use.noise)x.push(p.noise);if(use.slugLen)x.push(p.slugLen);return x;}
function fitOdds(tr,use){
 var st=oddsStats(tr);if(!ODDS_TERMS.some((t)=>use[t.key]))return{st:st,w:null,use:use,pred:()=>st.base};
 var w=logit(tr.map((p)=>oddsRow(p,st,use)),tr.map((p)=>p.token?1:0),.25);
 return{st:st,w:w,use:use,pred:(p,y)=>sigmoid(dot(w,oddsRow(p,st,use,y))),parts:(p,y)=>oddsRow(p,st,use,y).map((v,i)=>v*w[i])};
}
function testOdds(peers,use){
 var ord=peers.slice().sort((a,b)=>a.slug<b.slug?-1:1),fold={},said={},y=peers.map((p)=>p.token?1:0),f,fit,k,j,wf=[],kn=peers.filter((p)=>p.age!==null).sort((a,b)=>b.age-a.age);
 ord.forEach((p,i)=>{fold[p.slug]=i%FOLDS;});
 for(f=0;f<FOLDS;f++){fit=fitOdds(ord.filter((p)=>fold[p.slug]!==f),use);ord.forEach((p)=>{if(fold[p.slug]===f)said[p.slug]=fit.pred(p);});}
 for(k=kn.length>>1;k<kn.length;k+=12){fit=fitOdds(kn.slice(0,k),use);for(j=k;j<Math.min(k+12,kn.length);j++)wf.push(fit.pred(kn[j]));}
 var sp=peers.map((p)=>said[p.slug]),yW=kn.slice(kn.length>>1).map((p)=>p.token?1:0);
 return{loo:brier(y,sp),auc:auc(y,sp),wf:brier(yW,wf),wfAuc:auc(yW,wf),saidP:sp};
}
function forward(terms,list,test,label,edge){
 var kept={},rows=[],cur=test(list,kept),i,t,tr,res,ok;
 rows.push({label:label,loo:cur.loo,wf:cur.wf,auc:cur.auc,wfAuc:cur.wfAuc,verdict:'baseline'});
 for(i=0;i<terms.length;i++){
  t=terms[i];tr=Object.assign({},kept);tr[t.key]=true;res=test(list,tr);ok=res.loo<cur.loo*(1-edge)&&res.wf<cur.wf*(1-edge);
  rows.push({key:t.key,label:t.label,loo:res.loo,wf:res.wf,auc:res.auc,wfAuc:res.wfAuc,verdict:t.control?(ok?'passes':'rejected'):ok?'kept':'dropped'});
  if(ok&&!t.control){kept=tr;cur=res;}
 }
 return{kept:kept,rows:rows,score:cur};
}
function calibration(peers,sp){return[0,.2,.4,.6,.8].map((lo)=>{var b=peers.map((p,j)=>({p:p,s:sp[j]})).filter((x)=>x.s>=lo&&x.s<(lo===.8?1.01:lo+.2));return{lo:lo,n:b.length,said:mean(b,(x)=>x.s),real:mean(b,(x)=>x.p.token?1:0)};});}
function launchOdds(fit,p,yrs){if(!fit.use.yrs)return clamp(fit.pred(p),.005,.995);var n=fit.pred(p,p.yrs),l=fit.pred(p,p.yrs+yrs);return clamp((l-n)/(1-n),.005,.995);}

/* bootstrap uncertainty & LOO conformal range honesty */
function bootstrap(comps,peers,rows,value,odds,yrs){
 var rnd=rng(SEED),rk=rows.map(()=>[]),ch=rows.map(()=>[]),sl=[],it=[],b,fv,fo,v,ord;
 for(b=0;b<BOOTSTRAP;b++){
  fv=fitValue(resample(comps,rnd),value.kept,true);fo=fitOdds(resample(peers,rnd),odds.kept);if(fv.b){it.push(fv.b[0]);sl.push(fv.b[1]);}
  v=rows.map((r)=>exp(fv.pred(r.p))*launchOdds(fo,r.p,yrs));ord=v.map((_,i)=>i).sort((i,j)=>v[j]-v[i]||(rows[i].p.slug<rows[j].p.slug?-1:1));
  rows.forEach((r,i)=>{rk[i].push(ord.indexOf(i)+1);ch[i].push(launchOdds(fo,r.p,yrs));});
 }
 sl.sort(num);
 var out=rows.map((_,i)=>{var r=rk[i].sort(num),o=ch[i].sort(num);return{rankLo:Math.round(quantile(r,.1)),rankHi:Math.round(quantile(r,.9)),odds25:quantile(o,.25),odds75:quantile(o,.75)};});
 out.slopeLo=quantile(sl,.1);out.slopeHi=quantile(sl,.9);out.slopeSE=sd(sl);out.intSE=sd(it);return out;
}
function rangeHonesty(comps,use){
 var i5=0,i8=0;comps.forEach((c)=>{var tr=comps.filter((x)=>x!==c),f=fitValue(tr,use,true),pr=f.pred(c),rs=tr.map((t)=>t.ly-f.pred(t,true)).sort(num),b5=conformal(rs,.25,.75),b8=conformal(rs,.1,.9);if(c.ly>=pr+b5.lo&&c.ly<=pr+b5.hi)i5++;if(c.ly>=pr+b8.lo&&c.ly<=pr+b8.hi)i8++;});
 return{middleHalf:i5/comps.length,wide:i8/comps.length};
}

/* build */
function normalize(p,s){
 var cap=typeof p.mcap_usd==='number'&&p.mcap_usd>0?p.mcap_usd:null,age=p.listed_at?Math.max(0,Math.floor((Date.parse(s.as_of+'T00:00:00Z')-Date.parse(p.listed_at+'T00:00:00Z'))/DAY)):null;
 var h=fingerprint(p.slug),noise=((parseInt(h.slice(0,6),16)%2000)/1000)-1;
 return{slug:p.slug,name:p.name,cat:p.category||'Uncategorised',chains:p.chains||[],tvl:p.tvl_usd,cap:cap,age:age,token:p.gecko_id!==null||p.symbol!==null||cap!==null,growth:typeof p.change_7d==='number'?p.change_7d:null,onWatchlist:s.watchlist.indexOf(p.slug)>=0,noise:noise,slugLen:(p.slug.length-12)/10,noDate:age===null?1:0,yieldFam:YFAM.test(p.category||'')?1:0,lt:log(p.tvl_usd),lt10:log(p.tvl_usd)/LN10,lch:log(1+(p.chains||[]).length),growth100:clamp(typeof p.change_7d==='number'?p.change_7d:0,-60,120)/100};
}
function build(s){
 var ps=s.protocols.map((p)=>normalize(p,s)),fw=(n)=>n.toLowerCase().split(/[^a-z0-9]+/)[0];
 ps.forEach((p)=>{p.lane=laneOf(p,s);});
 ps.forEach((p)=>{var w=fw(p.name);p.family=log(1+ps.filter((q)=>q!==p&&q.token&&!PROD[q.cat]&&fw(q.name)===w).length);});
 var lanes=LANES.map((l)=>Object.assign({},l,{n:ps.filter((p)=>p.lane===l.key).length}));
 var peers=ps.filter((p)=>!PROD[p.cat]&&(p.lane.slice(0,5)!=='aside'||p.token)),allComps=ps.filter((p)=>!PROD[p.cat]&&p.cap),comps=allComps.filter(isCleanComp),asideComps=ps.filter((p)=>PROD[p.cat]&&p.cap);
 var medAge=median(peers.filter((p)=>p.age!==null).map((p)=>p.age));
 ps.forEach((p)=>{p.ageFit=p.age===null?medAge:p.age;p.yrs=p.ageFit/365;p.ageYears=p.yrs;p.ly=p.cap?log(p.cap):0;});
 var value=forward(VALUE_TERMS,comps,testValue,'flat multiple',EDGE),odds=forward(ODDS_TERMS,peers,testOdds,'base rate',ODDS_EDGE);
 var knN=comps.filter((c)=>c.age!==null).length;
 value.fit=fitValue(comps,value.kept,true);value.olsFit=fitValue(comps,value.kept,false);value.olsScore=testValue(comps,value.kept,false);
 value.wf10=testValue(comps,value.kept,true,knN>>1,10).wf;
 value.allCompsMiss=missFactor(allComps.map((c)=>c.ly-value.fit.pred(c)));var ae=asideComps.map((c)=>abs(c.ly-value.fit.pred(c))).sort(num);value.asideMiss=exp(median(ae));value.asideP90=exp(quantile(ae,.9));
 value.slope=value.fit.b?value.fit.b[1]:1;value.catSlope=value.fit.b&&value.kept.category?value.fit.b[2]:0;value.b0Raw=value.fit.b?value.fit.b[0]-value.fit.b[1]*value.fit.st.lt:0;value.olsSlope=value.olsFit.b?value.olsFit.b[1]:1;odds.fit=fitOdds(peers,odds.kept);
 comps.forEach((p)=>{p.comp=true;});allComps.forEach((p)=>{p.nonProdComp=true;});
 var rows=ps.filter((p)=>p.lane.slice(0,5)==='rank.').map((p)=>{var w=exp(value.fit.pred(p)),c=launchOdds(odds.fit,p,1);return{p:p,lane:p.lane,valueIf:w,odds:c,implied:w*c};}).sort((a,b)=>b.implied-a.implied||(a.p.slug<b.p.slug?-1:1));
 var bands=bootstrap(comps,peers,rows,value,odds,1),b5=value.score.b50,b8=value.score.b80,noTok=ps.filter((p)=>!p.token).sort((a,b)=>b.tvl-a.tvl).slice(0,20);
 value.slopeLo=bands.slopeLo;value.slopeHi=bands.slopeHi;value.slopeSE=bands.slopeSE;value.intSE=bands.intSE;
 rows.forEach((r,i)=>{r.rank=i+1;r.band=bands[i];r.low=r.valueIf*exp(b5.lo)*bands[i].odds25;r.high=r.valueIf*exp(b5.hi)*bands[i].odds75;r.p10=r.valueIf*exp(b8.lo)*bands[i].odds25;r.p90=r.valueIf*exp(b8.hi)*bands[i].odds75;});
 return{protocols:ps,lanes:lanes,comps:comps,allComps:allComps,asideComps:asideComps,peers:peers,rows:rows,counts:{all:ps.length,ranked:rows.length,watch:lanes[0].n,offlist:lanes[1].n,early:lanes[2].n,token:lanes[3].n+lanes[4].n,priced:lanes[3].n,nocap:lanes[4].n,aside:lanes[5].n+lanes[6].n+lanes[7].n,comps:comps.length,allComps:allComps.length,asideComps:asideComps.length},value:value,odds:odds,calib:calibration(peers,odds.score.saidP),honesty:rangeHonesty(comps,value.kept),flatTop:{n:noTok.length,aside:noTok.filter((p)=>p.lane.slice(0,5)==='aside').length},totalImplied:sum(rows,(r)=>r.implied)};
}
function toBoard(R,plan,settings){
 return R.rows.map((r)=>{var e=plan.economics(r,settings||plan.DEFAULTS),p=r.p;return{rank:r.rank,slug:p.slug,name:p.name,implied_value_usd:Math.max(1,Math.round(r.implied)),value_if_launched_usd:Math.round(r.valueIf),odds_12m:Math.round(r.odds*1e4)/1e4,band:{p25:Math.round(r.low),p75:Math.round(r.high),rank_lo:r.band.rankLo,rank_hi:r.band.rankHi},farm_steps:plan.farmSteps(r,e),farm:{position_usd:Math.round(e.planUsd),weeks:e.weeks,drop_usd:Math.round(e.drop*100)/100,costs_usd:Math.round(e.costs*100)/100,carry_usd:Math.round(e.carry*100)/100,hours:Math.round(e.hours*10)/10,net_usd:Math.round(e.net*100)/100,net_per_hour_usd:Math.round(e.netPerHour*100)/100,p25_per_hour_usd:Math.round(e.netLoPerHour*100)/100,p75_per_hour_usd:Math.round(e.netHiPerHour*100)/100,verdict:e.verdict}};});
}
function boardFingerprint(b){return fingerprint(b.map((r)=>r.rank+'|'+r.slug+'|'+r.implied_value_usd+'|'+r.odds_12m+'|'+r.farm.verdict+'\n').join(''));}
root.LaunchLedgerModel={build:build,toBoard:toBoard,boardFingerprint:boardFingerprint,launchOdds:launchOdds,standalone:standalone};
})(typeof window!=='undefined'?window:globalThis);
