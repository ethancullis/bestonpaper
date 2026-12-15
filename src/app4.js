{
// Best on Paper: every team, 2011-2025. Scenario files are built by pipeline/build_all.py.
// ENGINE (play-by-play) is defined above this block.
const ONSITE = /bestonpaper\.com$/.test(location.hostname);
const ROOT = ONSITE ? '/seasons/' : 'seasons/';
const SELECT = /^\/selectteam\/?$/.test(location.pathname) || location.hash==='#selectteam';
const $ = s => document.querySelector(s);
const f1 = v => Math.round(v).toLocaleString();
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pick = a => a[Math.floor(Math.random()*a.length)];
const CITY = {ARI:'Arizona',ATL:'Atlanta',BAL:'Baltimore',BUF:'Buffalo',CAR:'Carolina',CHI:'Chicago',CIN:'Cincinnati',CLE:'Cleveland',DAL:'Dallas',DEN:'Denver',DET:'Detroit',GB:'Green Bay',HOU:'Houston',IND:'Indianapolis',JAX:'Jacksonville',KC:'Kansas City',LA:'Los Angeles (NFC)',LAC:'Los Angeles (AFC)',LV:'Las Vegas',MIA:'Miami',MIN:'Minnesota',NE:'New England',NO:'New Orleans',NYG:'New York (NFC)',NYJ:'New York (AFC)',PHI:'Philadelphia',PIT:'Pittsburgh',SEA:'Seattle',SF:'San Francisco',TB:'Tampa Bay',TEN:'Tennessee',WAS:'Washington'};
const city = (t, y) => t==='LV'&&y<2020 ? 'Oakland' : t==='LAC'&&y<2017 ? 'San Diego' : t==='LA'&&y<2016 ? 'St. Louis' : CITY[t];
// short labels by city only; the two LA and NY teams are told apart by conference
const ABBR = {LA:'LA-N',LAC:'LA-A',NYG:'NY-N',NYJ:'NY-A'};
const abbr = (t, y) => t==='LV'&&y<2020 ? 'OAK' : t==='LAC'&&y<2017 ? 'SD' : t==='LA'&&y<2016 ? 'STL' : ABBR[t] || t;
const DIVS = {AFC:{East:['BUF','MIA','NE','NYJ'],North:['BAL','CIN','CLE','PIT'],South:['HOU','IND','JAX','TEN'],West:['DEN','KC','LAC','LV']},
              NFC:{East:['DAL','NYG','PHI','WAS'],North:['CHI','DET','GB','MIN'],South:['ATL','CAR','NO','TB'],West:['ARI','LA','SEA','SF']}};
const CONF = t => Object.keys(DIVS).find(c => Object.values(DIVS[c]).flat().includes(t));
const ROUNDS = ['Wild Card','Divisional','Conference Championship','Championship Game'];
const GRPNAME = {QB:'Quarterback',RB:'Running back',WR:'Wide receiver',TE:'Tight end',DL:'Defensive line',LB:'Linebacker',DB:'Defensive back',X:'Offensive line'};
// One line on how the season compares with the real team's record, shown near the top of the season summary.
function beatBox(reg, rr, name){ const w=reg.filter(x=>x.a>x.b).length, d=w-rr.w, n=Math.abs(d), ws=n===1?'win':'wins';
  const t=d>0?`You beat the real ${name} by ${n} ${ws}.`:d<0?`You finished ${n} ${ws} behind the real ${name}.`:`You matched the real ${name}'s ${rr.w} wins.`;
  return `<div class="box beat ${d>0?'up':d<0?'down':''}"><b>${t}</b></div>`; }
// Fixed ad spots on the end screens only, never during play. AD_SLOT is the display ad unit's number from AdSense; empty shows nothing.
const AD_CLIENT='ca-pub-8988577320237505', AD_SLOT='4236003605';
function adSpot(){ return AD_SLOT&&ONSITE?`<div class="ad-spot"><div class="ad-label">Advertisement</div><ins class="adsbygoogle" style="display:block" data-ad-client="${AD_CLIENT}" data-ad-slot="${AD_SLOT}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`:''; }
function fillAds(){ document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])').forEach(()=>{ try{ (window.adsbygoogle=window.adsbygoogle||[]).push({}); }catch(e){} }); }
const ZERO = {pass:0, run:0, dpass:0, drun:0, sack:0};

// ---- state ----
const S = {injOn:true, view:'home', year:2025, idx:null, sea:null, team:null, T:null, choice:{}, step:0, mode:null, speed:'key', season:null, baseline:null};
try{ S.speed = localStorage.getItem('bop_speed') || 'key'; if(S.speed==='final') S.speed='key'; S.injOn = localStorage.getItem('bop_inj')!=='off'; }catch(e){}
async function getJSON(p){ const r = await fetch(ROOT+p); if(!r.ok) throw new Error('Could not load '+p); return r.json(); }

// ---- values ----
function V(c, kind){ if(!c) return ZERO; const v = kind==='real' ? c.real : (c.paper || rookiePaper(c)); return v || (c.pick ? rookiePaper(c) : ZERO); }
function rookiePaper(c){
  if(!c.pick) return ZERO; const s = Math.max(0.25, 1 - (c.pick-1)/70);
  const d = {QB:{}, RB:{run:.015}, WR:{pass:.012}, TE:{pass:.008}, DL:{dpass:-.008, sack:.012}, LB:{drun:-.01, dpass:-.004}, DB:{dpass:-.01}, X:{pass:.006, run:.006}}[c.grp] || {};
  const o = {...ZERO}; for(const k in d) o[k] = d[k]*s; return o;
}
function rookieReal(c){ if(c.grp==='QB') return ZERO; if(c.real) return c.real; return Object.fromEntries(Object.entries(rookiePaper(c)).map(([k,v])=>[k,v*0.8])); }
function addV(t, v, sign){ if(!v) return; t.offPass += sign*(v.pass||0); t.offRun += sign*(v.run||0); t.defPass += sign*(v.dpass||0); t.defRun += sign*(v.drun||0); t.sackDef += sign*(v.sack||0); }
const vsum = v => v ? (v.pass||0)+(v.run||0)-(v.dpass||0)-(v.drun||0)+(v.sack||0)*0.5 : 0;

// ---- home: pick a team and a season ----
async function home(app){
  if(!S.idx) S.idx = await getJSON('index.json');
  const ys = Object.keys(S.idx.years).map(Number).sort((a,b)=>b-a), y=S.year, teams=S.idx.years[y];
  const grid = Object.keys(DIVS).map(c=>`<div class="conf"><div class="sec">${c}</div>${Object.entries(DIVS[c]).map(([d,ts])=>`<div class="div"><div class="muted dname">${c} ${d}</div>${ts.map(t=>{ const r=teams[t]||{}; return `<button class="tbtn" data-t="${t}"><b>${city(t,y)}</b><span class="mono muted">${r.w}–${r.l}${r.t?'–'+r.t:''}</span></button>`; }).join('')}</div>`).join('')}</div>`).join('');
  app.innerHTML = `<h1>Pick a team. Rewrite its season.</h1>
   <p class="muted">Every team from 2011 to 2025. Make its real offseason calls with the names hidden, then play the season snap by snap against what really happened.</p>
   <a class="box featured" href="${ONSITE?'/denver-2022':'denver-2022.html'}"><span class="sec" style="margin:0">Featured · hand-built</span><b>Denver, 2022</b><span class="muted note">The Russell Wilson trade, with custom scouting and fit grades.</span></a>
   <div class="yrs" role="tablist">${ys.map(v=>`<button class="seg ${v===y?'on':''}" data-y="${v}">${v}</button>`).join('')}</div>
   <div class="grid">${grid}</div>`;
  app.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>{ S.year=+b.dataset.y; render(); });
  app.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>load(S.year, b.dataset.t));
  const on=app.querySelector('.yrs .on'); if(on && on.scrollIntoView) on.scrollIntoView({block:'nearest', inline:'center'});
}
async function randomTeam(){
  if(window.BOP_MODE) return window.BOP_MODE.home();
  try{ if(!S.idx) S.idx = await getJSON('index.json'); const ys=Object.keys(S.idx.years); const y=+ys[Math.floor(Math.random()*ys.length)]; const ts=Object.keys(S.idx.years[y]); return load(y, ts[Math.floor(Math.random()*ts.length)], true); }
  catch(e){ $('#app').innerHTML='<div class="box">Could not load a team. Try refreshing.</div>'; }
}
async function load(y, T, random){
  $('#app').innerHTML = `<div class="box">Loading ${city(T,y)} ${y}…</div>`;
  const [sea, team, league] = await Promise.all([getJSON(`${y}/season.json`), getJSON(`${y}/${T}.json`), S.league?Promise.resolve(S.league):getJSON('league.json')]);
  S.league = league; ENGINE.init({...league, league_epa: sea.league_epa});
  S.random=!!random; S.sea=sea; S.team=team; S.T=T; S.year=y; S.choice={slots:team.slots.map(()=>null), draft:null}; S.step=0; S.view='game'; S.mode=null; S.season=null; S.baseline=null; S.calib=null;
  buildBaseRecords(); render();
}

// ---- standings ----
let BASE_REC=null;
function buildBaseRecords(){ const r={}; Object.keys(S.sea.teams).forEach(t=>r[t]={w:0,l:0,t:0,pf:0,pa:0});
  S.sea.games.forEach(([wk,gt,h,a,hs,as])=>{ if(gt!=='REG'||hs==null) return; if(h===S.T||a===S.T) return; add(r,h,hs,as); add(r,a,as,hs); }); BASE_REC=r; }
function add(r,t,f,a){ r[t].pf+=f; r[t].pa+=a; if(f>a) r[t].w++; else if(f<a) r[t].l++; else r[t].t++; }
function standings(games){ const r=JSON.parse(JSON.stringify(BASE_REC)); games.forEach(g=>{ add(r,S.T,g.a,g.b); add(r,g.opp,g.b,g.a); }); return r; }
const pct = x => (x.w + x.t*.5)/Math.max(1,x.w+x.l+x.t);
function seeds(conf, r){
  const real=S.sea.teams, key=t=>[pct(r[t]), r[t].pf-r[t].pa, pct(real[t])];
  const cmp=(a,b)=>{ const A=key(a),B=key(b); for(let i=0;i<3;i++) if(A[i]!==B[i]) return B[i]-A[i]; return 0; };
  const winners=Object.values(DIVS[conf]).map(d=>[...d].sort(cmp)[0]).sort(cmp);
  const rest=Object.values(DIVS[conf]).flat().filter(t=>!winners.includes(t)).sort(cmp);
  return winners.concat(rest.slice(0, S.sea.playoff_teams-4));
}
function wcPairs(){ return S.sea.playoff_teams===7 ? [[2,7],[3,6],[4,5]] : [[3,6],[4,5]]; }
const byes = () => S.sea.playoff_teams===7 ? 1 : 2;

// ---- your choices ----
const slotPick = i => { const s=S.team.slots[i], id=S.choice.slots[i]; return id==='none' ? null : s.cands.find(c=>c.id===id); };
const slotReal = i => { const s=S.team.slots[i]; return s.cands.find(c=>c.id===s.real); };
const draftPick = () => S.team.draft && S.choice.draft ? S.team.draft.cands.find(c=>c.id===S.choice.draft) : null;
const draftReal = () => S.team.draft ? S.team.draft.cands.find(c=>c.id===S.team.draft.real) : null;
function capInfo(){
  const real = S.team.slots.reduce((a,s,i)=>a+(slotReal(i).cost||0),0), room = Math.round((real + S.sea.cap*0.03)*10)/10;
  const used = S.team.slots.reduce((a,s,i)=>{ const c=slotPick(i); return a+(c?c.cost||0:0); },0);
  return {room, used, left: Math.round((room-used)*10)/10};
}
function realChoice(){ return {isReal:true, slots:S.team.slots.map(s=>s.real), draft:S.team.draft?S.team.draft.real:null, dl:{acq:S.team.acquired.map(c=>c.id), keep:[], buy:null}}; }
function myChoice(){ return {slots:S.choice.slots.slice(), draft:S.choice.draft, dl:S.season?S.season.dl:{acq:S.team.acquired.map(c=>c.id), keep:[], buy:null}}; }

// ---- team model ----
const HEALTHY_SCALE = 1;
function teamFor(i, kind, ch, inj, dlDone){
  const T=S.T, base=S.sea.teams[T], ng=S.team.schedule.length, wk = i<ng ? S.team.schedule[i].week : 99, D=S.sea.deadline_week, real=kind==='real';
  const t={abbr:T, offPass:base.off_pass, offRun:base.off_run, defPass:base.def_pass, defRun:base.def_run, passRate:base.pass_rate, sackOff:base.sack_off, sackDef:base.sack_def};
  if(S.calib){ t.offPass+=S.calib.off; t.defPass+=S.calib.def; t.defRun+=S.calib.def; }
  const gone=new Set(), here=[], managed=new Set(), out=id=>!!(inj&&inj[id]&&inj[id].back>i), val=c=>V(c,kind);
  const rs = S.team.draft && ch.draft ? S.team.draft.cands.find(x=>x.id===ch.draft) : null, rookieStarter = rs && rookieStarted(rs) ? rs : null;
  const rookieShare = rookieStarter ? Math.min(1,((rookieStarter.yline&&rookieStarter.yline.g)||ng)/ng) : 0;
  t.rookieStarterNow = rookieStarter && i >= ng - Math.round(rookieShare*ng) ? rookieStarter : null;
  // offseason slots: take out what the real move actually added, put in your pick at full health
  S.team.slots.forEach((s,k)=>{ const r=s.cands.find(c=>c.id===s.real), id=ch.slots[k], c=id==='none'?null:s.cands.find(x=>x.id===id);
    managed.add(r.id); addV(t, r.real, -(((r.yline&&r.yline.g)||0)/ng)); if(id!==s.real) gone.add(r.id);
    if(c){ here.push(c); if(!out(c.id)) addV(t, val(c), rookieStarter && c.grp==='QB' && real ? Math.min(1-rookieShare+0.0001, ((c.yline&&c.yline.g)||ng)/ng) : 1); } });
  // draft
  if(S.team.draft && ch.draft){ const r=draftReal(), c=S.team.draft.cands.find(x=>x.id===ch.draft);
    if(r){ managed.add(r.id); addV(t, r.grp==='QB' ? (r.real||ZERO) : rookieReal(r), -(r.yline?Math.min(1,r.yline.g/ng):1)); if(c&&c.id!==r.id) gone.add(r.id); }
    if(c){ const starter = c.grp==='QB' && rookieStarted(c);
      here.push({...c, rookie:!starter});
      if(!out(c.id)) addV(t, c.grp==='QB' ? (starter ? (real ? (c.real||ZERO) : {...ZERO, pass:0.03}) : ZERO) : (real?rookieReal(c):rookiePaper(c)), starter && real ? rookieShare : 1); } }
  // deadline: real acquisitions (you can call them off), players really traded away (you can keep them), one more you add
  const after = dlDone && wk>D, nAfter=Math.max(1, ng-S.team.schedule.filter(g=>g.week<=D).length);
  S.team.acquired.forEach(c=>{ managed.add(c.id); if(wk>D) addV(t, c.real_dl, -Math.min(1,(c.second_g||0)/nAfter));
    if(ch.dl.acq.includes(c.id)){ if(after){ here.push(c); if(!out(c.id)) addV(t, real?c.real_dl:c.paper_dl, 1); } } else gone.add(c.id); });
  S.team.keeps.forEach(c=>{ managed.add(c.id); if(ch.dl.keep.includes(c.id)&&after){ here.push(c); if(!out(c.id)) addV(t, real?c.real_dl:c.paper_dl, 1); } else if(wk>D) gone.add(c.id); });
  if(ch.dl.buy && after){ const c=S.team.deadline.find(x=>x.id===ch.dl.buy); if(c){ here.push(c); if(!out(c.id)) addV(t, real?(c.real_dl||ZERO):c.paper_dl, 1); } }
  // rookie QB takes over after the deadline (your call)
  const rq = ch.dl.startRookie && after ? S.team.draft && S.team.draft.cands.find(x=>x.id===ch.draft) : null;
  if(rq && rq.grp==='QB'){ const vet=currentQBVal(kind), rv = real ? (rq.real||ZERO) : {...ZERO, pass:0.04*Math.max(.4,1-(rq.pick-1)/40)}; addV(t, vet, -1); if(!out(rq.id)) addV(t, rv, 1); t.rookieQB=rq; }
  if(!real) here.forEach(c=>{ const f=fitFor(c, c.first?'mid':'pre')[0], b=FITV[f]; if(['DL','LB','DB'].includes(c.grp)) t.defPass-=b; else t.offPass+=b; });
  // modes that carry your moves into later seasons (3-Year): players you added stay, players you passed on stay gone
  if(window.BOP_MODE && window.BOP_MODE.carry && !ch.isReal) window.BOP_MODE.carry(ch).forEach(x=>{ const v=real?x.real:x.paper;
    if(x.sign<0){ managed.add(x.id); gone.add(x.id); addV(t, v, -x.share); } else if(!out(x.id)){ here.push(x.c); addV(t, v, 1); } });
  // everyone starts healthy: add back what real injuries cost the rest of the roster, then take out today's injuries
  if(real){ S.team.keys.forEach(k=>{ if(managed.has(k.id)||gone.has(k.id)) return; const m=Math.max(0,1-k.g/ng); addV(t, k.real, m); if(out(k.id)) addV(t, k.real, -1); }); }
  // names
  const nm=S.sea.names[T], ok=x=>!gone.has(x.id)&&!out(x.id), mine=new Set(here.map(c=>c.id));
  const qbHere = t.rookieQB && !out(t.rookieQB.id) ? t.rookieQB : t.rookieStarterNow && !out(t.rookieStarterNow.id) ? t.rookieStarterNow : here.find(c=>c.grp==='QB' && !c.rookie && !out(c.id) && !(rookieStarter && c.id===rookieStarter.id));
  const qbs = nm.qb.filter(ok).filter(q=>!(rookieStarter && !t.rookieStarterNow && q.id===rookieStarter.id));
  t.names = {qb: qbHere ? qbHere.name : (qbs[0] ? qbs[0].n : T+' QB'),
    rb: nm.rb.filter(ok).map(x=>({tag:x.n,w:x.v})), tg: nm.rec.filter(ok).map(x=>({tag:x.n,w:x.v})),
    rush: nm.rush.filter(ok).map(x=>({tag:x.n,w:Math.max(.5,x.v)})), cover: nm.cover.filter(ok).map(x=>({tag:x.n}))};
  here.forEach(c=>{ if(out(c.id)||mine.has('x')) return; const yl=c.yline||c.second||{}, g=Math.max(1,yl.g||1);
    if(c.grp==='RB') t.names.rb.unshift({tag:c.name, w:Math.max(20,(yl.car||0)/g*17)});
    if(['WR','TE','RB'].includes(c.grp)) t.names.tg.push({tag:c.name, w:Math.max(15,(yl.rec||0)/g*17*1.4)});
    if(['DL','LB'].includes(c.grp)) t.names.rush.push({tag:c.name, w:Math.max(1,(yl.sk||0)/g*17)});
    if(['DB','LB'].includes(c.grp)) t.names.cover.push({tag:c.name});
    if(['DB','LB','DL'].includes(c.grp)) (t.tklr=t.tklr||[]).push(tklRate(c)); });
  if(t.tklr) capTkl(t);
  if(!t.names.rb.length) t.names.rb=[{tag:T+' RB',w:1}]; if(!t.names.tg.length) t.names.tg=[{tag:T+' WR',w:1}];
  if(!qbHere && nm.qb[0] && out(nm.qb[0].id)) t.names.qb = (nm.qb[1]&&nm.qb[1].n) || 'Backup QB';
  t.here=here; t.gone=gone; if(S.season && real) S.season.here=here;
  return t;
}
const OPP_QB_OUT = .06;
function oppTeam(ab, qbOut, excl){
  const t=S.sea.teams[ab], n=S.sea.names[ab], ok=x=>!excl.has(x.id);
  const qbs=n.qb.filter(ok);
  const o={abbr:ab, offPass:t.off_pass-(qbOut?0.10:0), offRun:t.off_run, defPass:t.def_pass, defRun:t.def_run, passRate:t.pass_rate, sackOff:t.sack_off, sackDef:t.sack_def};
  o.names={qb: qbOut ? ((qbs[1]&&qbs[1].n)||ab+' backup QB') : ((qbs[0]&&qbs[0].n)||ab+' QB'),
    rb: n.rb.filter(ok).slice(0,2).map(x=>({tag:x.n,w:x.v})), tg: n.rec.filter(ok).map(x=>({tag:x.n,w:x.v})),
    rush: n.rush.filter(ok).map(x=>({tag:x.n,w:Math.max(.5,x.v)})), cover: n.cover.filter(ok).map(x=>({tag:x.n}))};
  if(!o.names.rb.length) o.names.rb=[{tag:ab+' RB',w:1}]; if(!o.names.tg.length) o.names.tg=[{tag:ab+' WR',w:1}];
  return o;
}
function excluded(ch){ const s=new Set(); S.team.slots.forEach((sl,k)=>{ const id=ch.slots[k]; if(id&&id!=='none'&&id!==sl.real) s.add(id); });
  if(ch.draft && S.team.draft && ch.draft!==S.team.draft.real) s.add(ch.draft); if(ch.dl.buy) s.add(ch.dl.buy); ch.dl.keep.forEach(id=>s.add(id)); return s; }

// ---- injuries ----
const HURT = {QB:['shoulder','ankle','concussion','thumb','knee'],RB:['hamstring','ankle','knee','shoulder'],WR:['hamstring','ankle','knee','concussion'],TE:['ankle','knee','concussion'],DL:['knee','ankle','shoulder','pectoral'],LB:['hamstring','knee','ankle'],DB:['hamstring','groin','ankle','concussion'],X:['knee','ankle','back']};
const RATE = {QB:.018, RB:.027, WR:.021, TE:.021, DL:.018, LB:.018, DB:.017, X:.018};
function rollDuration(){ const r=Math.random(); if(r<.55) return 1; if(r<.85) return 2+Math.floor(Math.random()*2); if(r<.96) return 4+Math.floor(Math.random()*3); return 99; }
function injKeys(t){ const ks=S.team.keys.filter(k=>!t.gone.has(k.id)).map(k=>({id:k.id, name:k.name, grp:k.grp}));
  t.here.forEach(c=>{ if(!ks.find(k=>k.id===c.id)) ks.push({id:c.id, name:c.name, grp:c.grp}); }); return ks; }
function rollInjuries(i, g, t, inj, log){
  const news=[]; if(!S.injOn) return news;
  injKeys(t).forEach(k=>{ if(inj[k.id]&&inj[k.id].back>i) return; if(Math.random()<(RATE[k.grp]||.03)){ const dur=rollDuration(), w=dur===99?pick(['ACL','Achilles','broken leg','torn pectoral']):pick(HURT[k.grp]||HURT.X);
    inj[k.id]={back:i+1+dur, what:w, name:k.name, dur, from:i}; news.push(inj[k.id]); if(log) log.push({i,...inj[k.id]}); } });
  if(g) news.forEach(n=>{ const pl=g.plays, at=Math.floor(pl.length*(.15+Math.random()*.7)), ref=pl[at]||pl[pl.length-1];
    pl.splice(at,0,{...ref, text:`${n.name} is down with a ${n.what} injury and heads to the locker room`, key:1, inj:1, td:0, to:0, big:0, fg:0, miss:0, sack:0, marker:0}); });
  return news;
}

// ---- team needs ----
const LEVORD=['Critical','High','Medium','Low'];
function needsList(kind){
  const base=(kind==='mid'?S.team.needs_mid:S.team.needs_pre)||[], out=base.map(n=>({...n}));
  if(kind==='mid' && S.season){ Object.values(S.season.inj).filter(j=>j.back>S.season.i && (j.back-S.season.i>=2)).forEach(j=>{ const k=S.team.keys.find(k=>k.name===j.name) || (S.season.here||[]).find(c=>c.name===j.name); const g=k&&k.grp; const n=out.find(x=>x.grp===g);
    if(n && LEVORD.indexOf(n.level)>1){ n.level='High'; n.why=`${j.name} is out ${j.back>=90?'for the season':(j.back-S.season.i)+' weeks'} (${j.what})`; } else if(n) n.why += ` · ${j.name} hurt`; }); }
  return out.sort((a,b)=>LEVORD.indexOf(a.level)-LEVORD.indexOf(b.level) || b.rank-a.rank);
}
function needsBoard(kind, compact){
  const ns=needsList(kind).filter(n=>!compact||n.level!=='Low').slice(0, compact?4:7);
  return `<div class="box"><b>${kind==='mid'?'Biggest needs right now':'Biggest needs going in'}</b><table style="margin-top:6px">${ns.map(n=>`<tr><td><b>${GRPNAME[n.grp]}</b> <span class="muted" style="font-size:13px">${esc(n.why)}</span></td><td class="r"><span class="need n-${n.level}">${n.level}</span></td></tr>`).join('')}</table>${kind==='mid'?'':'<div class="muted note">Based on the production returning from last season. Offensive line isn\'t tracked.</div>'}</div>`;
}
const needOf = (grp, kind) => { const n=(kind==='mid'?S.team.needs_mid:S.team.needs_pre||[]).find(x=>x.grp===grp); return n?n.level:null; };

// ---- team fit (built from data: coach history, front, offense style, role) ----
function fitFor(c, ctx){
  ctx=ctx||'pre'; const tm=S.team, coach=tm.coach, rate=S.sea.teams[S.T].pass_rate, need=needOf(c.grp, ctx), why=[]; let sc=0;
  const pc = ctx==='mid' ? c.cur_coach : c.prev_coach;
  if(pc && coach && pc===coach){ sc+=2; why.push(`Already plays for ${coach}`); }
  if(c.grp==='QB' && !c.pick){
    if(rate>=.62 && c.ypa>=7.4){ sc+=1; why.push('Big-play passer for a pass-first offense'); }
    if(rate<=.57 && c.rush_g>=15){ sc+=1; why.push('Mobile QB for a run-first offense'); }
    if(rate>=.62 && c.ypa && c.ypa<6.6){ sc-=1; why.push('Short-area passer in a pass-heavy offense'); }
    if(c.age>=36){ sc-=1; why.push(`Age ${c.age}`); }
  }
  const pos=c.prev_pos||c.pos;
  const lastSk=((c.hist||[]).filter(h=>!h.dnp).slice(-1)[0]||{}).sk||0, rusher = lastSk>=3 || (c.first&&c.first.sk>=2) || (c.pick && ['DE','OLB','EDGE'].includes(c.pos));
  if(['DL','LB'].includes(c.grp) && tm.front && rusher && ['DE','OLB','LB','EDGE'].includes(pos)){
    if(tm.front==='3-4' && pos==='DE'){ sc-=1; why.push('Would move from hand-down end to stand-up linebacker in a 3-4'); }
    else if(tm.front==='4-3' && pos==='OLB'){ sc-=1; why.push('Would move from stand-up linebacker to hand-down end in a 4-3'); }
    else if(tm.front==='3-4' && pos==='OLB'){ sc+=1; why.push('Already plays in a 3-4 front'); }
    else if(tm.front==='4-3' && pos==='DE'){ sc+=1; why.push('Already plays in a 4-3 front'); }
  }
  if(c.grp!=='QB' || !c.pick){
    if(need==='Critical'||need==='High'){ sc+=1; why.push(c.pick?'Fills a big need right away':'Steps straight into a starting role'); }
    if(need==='Low'){ sc-=1; why.push('Crowded position, smaller role'); }
  }
  if(c.grp==='QB' && c.pick) why.push('Rookie QB: he starts only if he really did for this team, or if you hand him the job at the deadline');
  const g = sc>=2?'Strong':sc>=0?'OK':'Mixed';
  return [g, why.slice(0,2).join('. ') || 'Nothing stands out either way'];
}
const FITV = {Strong:0.008, OK:0, Mixed:-0.008};
const fitLine = f => `<div class="fit"><span class="badge b-${f[0]}">${f[0]} fit</span> ${esc(f[1])}</div>`;

// ---- offseason screens ----
function render(){
  const app=$('#app');
  if(S.mode!=='watch') window.scrollTo(0,0);
  $('#stepLbl').textContent = '';
  if(S.view==='home') return home(app);
  if(S.season) return season(app);
  const steps = ['intro', ...S.team.slots.map((s,i)=>'slot'+i), ...(S.team.draft?['draft']:[]), 'review'];
  const st = steps[S.step];
  if(st==='intro') return intro(app);
  if(st.startsWith('slot')) return slotStep(app, +st.slice(4), steps);
  if(st==='draft') return draftStep(app, steps);
  return review(app);
}
function navBar(ok, label){ const c=capInfo(); return `<div class="bar"><button class="ghost" id="back">Back</button><span class="cap">Cap left <b>~$${c.left.toFixed(1)}M</b></span><button id="next" ${ok?'':'disabled'}>${label||'Next'}</button></div>`; }
function bindNav(){ $('#back').onclick=()=>{ if(S.step===0){ if(SELECT) S.view='home'; else return randomTeam(); } else S.step--; render(); }; const n=$('#next'); if(n) n.onclick=()=>{ S.step++; render(); }; }
function intro(app){
  const tm=S.team, p=tm.prev||{w:0,l:0,t:0,pf:0,pa:0}, y=S.year, c=capInfo();
  app.innerHTML=`<div class="step">${window.BOP_MODE?window.BOP_MODE.label()+' · ':S.random?'Random team · ':''}${city(S.T,y)} · ${y} offseason</div><h1>${S.random?`You've got the ${city(S.T,y)} job in ${y}.`:"You're the GM. Build a winner."}</h1>
   <div class="box kv"><div><b>${p.w}–${p.l}${p.t?'–'+p.t:''}</b><small>${y-1} record</small></div><div><b>${p.pf}</b><small>Pts for</small></div><div><b>${p.pa}</b><small>Pts against</small></div></div>
   <div class="box note"><b>Head coach:</b> ${esc(tm.coach||'—')}. Everything you don't change stays as it really was in ${y}.</div>
   <div class="box"><b>Your calls</b><table style="margin-top:6px">
    ${tm.slots.map((s,i)=>`<tr><td>${GRPNAME[s.grp]}</td><td class="r muted">the team's biggest real addition here, or someone else</td></tr>`).join('')}
    ${tm.draft?`<tr><td>Draft</td><td class="r muted">pick #${tm.draft.pick}</td></tr>`:''}
    <tr><td>Trade deadline</td><td class="r muted">after Week ${S.sea.deadline_week}</td></tr></table></div>
   ${needsBoard('pre', false)}${window.BOP_MODE&&window.BOP_MODE.introExtra?window.BOP_MODE.introExtra():''}
   <p class="muted note">Names stay hidden until you lock in. Cap figures are estimates.</p>
   <div class="bar"><button class="ghost" id="back">${window.BOP_MODE?'Back':SELECT?'All teams':'New random team'}</button><span class="cap">Cap room <b>~$${c.room.toFixed(1)}M</b></span><button id="next">Start</button></div>`;
  bindNav();
}
const TAGL = 'ABCDEFG';
function histRows(c){
  const g=c.grp, hdr = g==='QB'?['Year','','Pass','','','Rtg']:g==='RB'?['Year','','Rush','Rec','','TD']:['WR','TE'].includes(g)?['Year','','Rec','Yds','','TD']:['Year','','Tkl','Sacks','INT',''];
  const rows=(c.hist||[]).map(h=>{ if(h.dnp) return [h.yr,'—','Did not play','','',''];
    if(g==='QB') return [h.yr,h.g+' G',f1(h.yds)+' yds',h.td+' TD',h.int+' INT',h.rtg??''];
    if(g==='RB') return [h.yr,h.g+' G',`${h.car} car, ${f1(h.ruyds)}`,`${h.rec} rec, ${f1(h.reyds)}`,'',h.td];
    if(['WR','TE'].includes(g)) return [h.yr,h.g+' G',h.rec,f1(h.reyds),'',h.td];
    return [h.yr,h.g+' G',h.tkl,h.sk,h.int,'']; });
  return [hdr].concat(rows);
}
function histTable(h){ return `<table class="hist-t">${h.map((r,i)=>`<tr class="${i===0?'hh':''}">${r.map((x,j)=>`<td class="${j?'r':''}">${x}</td>`).join('')}</tr>`).join('')}</table>`; }
function slotStep(app, k, steps){
  const s=S.team.slots[k], sel=S.choice.slots[k], c=capInfo(), capLeft=c.left+((slotPick(k)||{}).cost||0);
  const kept=window.BOP_MODE && window.BOP_MODE.carried ? new Set(window.BOP_MODE.carried()) : null;
  const cands = s.cands.filter(x=>!kept||x.id===s.real||!kept.has(x.id)).map((x,i)=>({...x, tag:`${s.grp}-${TAGL[i]}`})).sort((a,b)=>a.tag<b.tag?-1:1);
  // shuffle display order so the real move isn't always first, but keep it stable per scenario
  const order = cands.map((x,i)=>({x, r:(x.id.charCodeAt(x.id.length-1)*7+i*13)%17})).sort((a,b)=>a.r-b.r).map(o=>o.x).map((x,i)=>({...x, tag:`${s.grp}-${TAGL[i]}`}));
  S.tags = S.tags||{}; order.forEach(x=>S.tags[x.id]=x.tag);
  const nl=needOf(s.grp,'pre');
  app.innerHTML=`<h1>${GRPNAME[s.grp]} ${nl?`<span class="need n-${nl}" style="vertical-align:middle">Need: ${nl}</span>`:''}</h1><p class="muted">One of these is the move the ${city(S.T,S.year)} front office really made. The others also changed teams this offseason. Pick one, or pass.</p>
   <div class="cards">${order.map(x=>{ const over=(x.cost||0)>capLeft+1e-9; return `<div class="card ${sel===x.id?'sel':''} ${over?'off':''}" data-id="${esc(x.id)}" tabindex="0" role="button">
     <div class="top"><span class="tag">${x.tag}</span><span class="cost">~$${(x.cost||0).toFixed(1)}M est.</span></div>
     <div class="who">${x.age?'Age '+x.age+' · ':''}${esc(x.pos)}</div><div class="stats">${histTable(histRows(x))}</div>${fitLine(fitFor(x,'pre'))}${over?'<div class="warn">Not enough cap room</div>':''}</div>`; }).join('')}
     <div class="card ${sel==='none'?'sel':''}" data-id="none" tabindex="0" role="button"><div class="top"><span class="tag">PASS</span></div><div class="who">Keep the cap space and go with who you have</div></div></div>
   ${navBar(!!sel)}`;
  bindCards(app, id=>{ S.choice.slots[k]=id; const y=window.scrollY; render(); window.scrollTo(0,y); }); bindNav();
}
function draftStep(app, steps){
  const d=S.team.draft, sel=S.choice.draft;
  const order=d.cands.map((x,i)=>({x,r:(i*11+5)%d.cands.length})).sort((a,b)=>a.r-b.r).map(o=>o.x);
  S.tags = S.tags||{}; order.forEach((x,i)=>S.tags[x.id]=`${x.pos}-${i+1}`);
  app.innerHTML=`<h1>You're on the clock at #${d.pick}</h1><p class="muted">Real prospects from the ${S.year} draft, all taken within a few picks of this spot. One is the player the team actually drafted.</p>${needsBoard('pre', true)}
   <div class="cards">${order.map(x=>{ const cb=x.combine||{}; const meas=[cb.ht?String(cb.ht).replace('-',"'")+'"':'', cb.wt?cb.wt+' lb':'', cb.forty?'40: '+cb.forty:'', cb.vertical?'Vert: '+cb.vertical+'"':''].filter(Boolean).join(' · ');
     return `<div class="card ${sel===x.id?'sel':''}" data-id="${esc(x.id)}" tabindex="0" role="button"><div class="top"><span class="tag">${S.tags[x.id]}</span><span class="cost">Rookie deal</span></div>
     <div class="who">${esc(x.pos)}${needOf(x.grp,'pre')?` <span class="need n-${needOf(x.grp,'pre')}">Need: ${needOf(x.grp,'pre')}</span>`:''}</div><div class="note">${meas||'Did not test at the combine'}</div>${fitLine(fitFor(x,'pre'))}</div>`; }).join('')}</div>
   ${navBar(!!sel)}`;
  bindCards(app, id=>{ S.choice.draft=id; const y=window.scrollY; render(); window.scrollTo(0,y); }); bindNav();
}
function bindCards(app, onPick){ app.querySelectorAll('.card[data-id]').forEach(c=>{ const go=()=>{ if(c.classList.contains('off'))return; onPick(c.dataset.id); }; c.onclick=go; c.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; }); }
function review(app){
  const c=capInfo();
  app.innerHTML=`<h1>Your offseason</h1><div class="box"><table>
   ${S.team.slots.map((s,k)=>`<tr><td>${GRPNAME[s.grp]}</td><td class="r">${S.choice.slots[k]==='none'?'Pass':S.tags[S.choice.slots[k]]}</td></tr>`).join('')}
   ${S.team.draft?`<tr><td>Pick #${S.team.draft.pick}</td><td class="r">${S.tags[S.choice.draft]}</td></tr>`:''}
   <tr><td>Cap left</td><td class="r">~$${c.left.toFixed(1)}M</td></tr></table></div>
   <div class="box"><label class="chk"><input type="checkbox" id="injOn" ${S.injOn?'checked':''}> Injuries during the season</label><div class="muted note">Everyone starts healthy either way. Turn this off to play the whole year at full strength.</div></div>
   <p class="muted">Once you lock it in, there's no going back. You'll find out who you got.</p>
   <div class="bar"><button class="ghost" id="back">Back</button><button id="lock">Lock it in</button></div>`;
  $('#injOn').onchange=e=>{ S.injOn=e.target.checked; try{ localStorage.setItem('bop_inj', S.injOn?'on':'off'); }catch(_){} };
  $('#back').onclick=()=>{ S.step--; render(); };
  $('#lock').onclick=()=>{ $('#lock').disabled=true; $('#lock').textContent='Setting up the season…'; setTimeout(()=>{ calibrate(); newSeason(); S.mode='signed'; render(); }, 30); };
}

// ---- calibration: make the real roster replay close to its real points for/against ----
function calibrate(){
  if(S.calib) return; S.calib={off:0, def:0};
  const realC=realChoice(), ng=S.team.schedule.length, target=S.team.record;
  for(let it=0; it<5; it++){ let pf=0, pa=0, n=10; for(let r=0;r<n;r++) S.team.schedule.forEach((g,i)=>{ const res=quickGame(i,'real',realC,{},true); pf+=res.a; pa+=res.b; });
    pf/=n*ng; pa/=n*ng; S.calib.off += (target.pf/ng - pf)*0.010; S.calib.def += (target.pa/ng - pa)*0.010; S.calib.def = Math.max(-.12,Math.min(.12,S.calib.def)); S.calib.off=Math.max(-.12,Math.min(.12,S.calib.off));
  }
}
function quickGame(i, kind, ch, inj, dlDone){ const g=S.team.schedule[i], D=teamFor(i,kind,ch,inj,dlDone), O=oppTeam(g.opp,false,excluded(ch)); const r=g.home?ENGINE.playGame(D,O,{neutral:g.neutral}):ENGINE.playGame(O,D,{neutral:g.neutral}); return {a:r.score[S.T], b:r.score[g.opp], g:r}; }

// ---- season ----
function newSeason(){ S.season={i:0, games:[], inj:{}, injLog:[], dl:{done:false, acq:S.team.acquired.map(c=>c.id), keep:[], buy:null}, oppOut:S.team.schedule.map(()=>Math.random()<OPP_QB_OUT), po:null, auto:false, picks:{1:1,2:1,3:1,4:1,5:1,6:1,7:1}}; }
const D_IDX = () => S.team.schedule.filter(g=>g.week<=S.sea.deadline_week).length;
function playOne(){
  const s=S.season, i=s.i, g=S.team.schedule[i], ch=myChoice(), D=teamFor(i,'real',ch,s.inj,s.dl.done), O=oppTeam(g.opp, s.oppOut[i], excluded(ch));
  const r = g.home ? ENGINE.playGame(D,O,{neutral:g.neutral}) : ENGINE.playGame(O,D,{neutral:g.neutral});
  const x = boxFrom(i, r, D); x.injuries = rollInjuries(i, r, D, s.inj, s.injLog); x.oppQbOut = s.oppOut[i] ? O.names.qb : null; x.qbName = D.names.qb;
  s.games.push(x); s.i++; return x;
}
function advance(){ const s=S.season, n=S.team.schedule.length;
  while(s.i<n){ if(s.i===D_IDX() && !s.dl.done){ S.mode='deadline'; return render(); } playOne(); }
  if(!s.po) startPlayoffs();
  if(s.po.alive && s.po.round<4){ playRound(); return advance(); }
  S.mode='done'; render(); }
function boxFrom(i, g, D, pm){
  const T=S.T, O=g.home===T?g.away:g.home, st=g.stats, sum=(tm,f)=>Object.values(st).filter(s=>s.team===tm).reduce((a,s)=>a+s[f],0);
  const qbs=Object.values(st).filter(s=>s.team===T&&s.att+s.sk>0).sort((a,b)=>b.att-a.att), qb=qbs[0]||{who:'QB',cmp:0,att:0,pyds:0,ptd:0,int:0,sk:0};
  const x={i, a:g.score[T], b:g.score[O], opp:O, home:g.home===T, game:g, pm, qb:{who:qb.who,cmp:qb.cmp,att:qb.att,yds:qb.pyds,td:qb.ptd,int:qb.int,sk:qb.sk},
    rush:{att:sum(T,'car'),yds:sum(T,'ryds'),td:sum(T,'rtd')}, sacks:sum(O,'sk'), oppYds:sum(O,'pyds')+sum(O,'ryds'), oppPass:sum(O,'pyds'),
    take:sum(O,'int')+g.plays.filter(p=>p.to&&p.def===T&&!/INTERCEPTED/.test(p.text)).length, give:qb.int+g.plays.filter(p=>p.to&&p.def===O&&!/INTERCEPTED/.test(p.text)).length,
    mine:(D?D.here:[]).filter(c=>!c.rookie||true).map(c=>{ const s=st[T+'|'+c.name]; return s?{name:c.name, grp:c.grp, s}:null; }).filter(Boolean)};
  x.notes=narrate(x); return x;
}
function narrate(x){ const plays=[], good=[], bad=[];
  x.game.plays.filter(p=>p.key&&!p.marker&&(p.td||p.to||p.big||p.miss||p.inj)).forEach(p=>{ if(plays.length<5) plays.push(`<span class="muted mono">${p.clock}</span> ${esc(p.text)}`); });
  if(x.rush.yds>=140) good.push(`Ground game: ${x.rush.yds} rushing yards`); if(x.qb.yds>=260&&x.qb.int===0) good.push(`${esc(x.qb.who)} was sharp: ${x.qb.yds} yds, no picks`);
  if(x.sacks>=4) good.push(`Pass rush lived in the backfield: ${x.sacks} sacks`); if(x.b<=13) good.push(`Defense held them to ${x.b}`); if(x.take>=2) good.push(`${x.take} takeaways`);
  if(x.give>=2) bad.push(`${x.give} turnovers`); if(x.rush.yds<80) bad.push(`Run game stalled: ${x.rush.yds} yds`); if(x.qb.yds<170) bad.push(`Passing offense sputtered: ${x.qb.yds} yds`);
  if(x.qb.sk>=4) bad.push(`${esc(x.qb.who)} sacked ${x.qb.sk} times`); if(x.b>=30) bad.push(`Defense gave up ${x.b}`); if(x.oppPass>=300) bad.push(`Torched through the air: ${x.oppPass} yds allowed`);
  return {plays, good:good.slice(0,2), bad:bad.slice(0,2)}; }
// tackle chances per opposing play for a defender you added, from his real tackles per game (that season, else last season, else a typical starter)
function tklRate(c, share){ const ls=[c.yline, c.second, c.first, ...((c.hist||[]).filter(h=>!h.dnp).slice(-1))].filter(l=>l&&l.tkl!=null&&l.g>0);
  const l=ls[0], tpg = l ? l.tkl/l.g : ({DB:3.5, LB:5.5, DL:2.5})[c.grp]||0, w=({DB:[1.4,.6], LB:[1,1], DL:[.4,1.6]})[c.grp]||[0,0], f=(share==null?1:share)*tpg/40;
  return {tag:c.name, pp:w[0]*f, pr:w[1]*f}; }
function capTkl(t){ ['pp','pr'].forEach(k=>{ const tot=t.tklr.reduce((a,x)=>a+x[k],0); if(tot>.85) t.tklr.forEach(x=>x[k]*=.85/tot); }); }
function mineLine(m){ const s=m.s, b=[]; if(s.att) b.push(`${s.cmp}/${s.att}, ${s.pyds} yds, ${s.ptd} TD, ${s.int} INT`); if(s.car) b.push(`${s.car} car, ${s.ryds} yds`); if(s.rec) b.push(`${s.rec} rec, ${s.reyds} yds`);
  if(s.rtd+s.retd) b.push(`${s.rtd+s.retd} TD`); if(s.dtkl) b.push(`${s.dtkl} tkl`); if(s.dsk) b.push(`${s.dsk} sack${s.dsk>1?'s':''}`); if(s.dint) b.push(`${s.dint} INT`); return b.join(' · '); }
function gameCard(x, open){
  const w=x.a>x.b, tie=x.a===x.b, y=S.year, sc=x.i!=null&&x.i>=0?S.team.schedule[x.i]:null, title=x.round?`${x.round} · ${x.home||x.pm&&x.pm.neutral?'vs':'@'} ${city(x.opp,y)}`:`Wk ${sc.week} · ${x.home?'vs':'@'} ${city(x.opp,y)}`;
  const inj=(x.injuries||[]).map(j=>`${esc(j.name)}: ${j.what}, ${j.dur===99?'out for the season':`out ${j.dur} week${j.dur>1?'s':''}`}`).join(' · '), n=x.notes;
  return `<div class="box"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b>${title}</b><span class="mono"><span class="${w?'W':tie?'':'L'}">${w?'W':tie?'T':'L'}</span> ${x.a}–${x.b}</span></div>
   ${open?`${x.oppQbOut?`<div class="muted note">Their starting QB was out; ${esc(x.oppQbOut)} started.</div>`:''}
   ${n.plays.length?`<div class="sec">Big plays</div><ul>${n.plays.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
   ${n.good.length?`<div class="sec good">What worked</div><ul>${n.good.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
   ${n.bad.length?`<div class="sec bad">What didn't</div><ul>${n.bad.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
   ${inj?`<div class="sec bad">Injuries</div><div class="note">${inj}</div>`:''}
   <div class="sec">Box score</div><table>
    <tr><td>${esc(x.qb.who)}</td><td class="r">${x.qb.cmp}/${x.qb.att}, ${x.qb.yds} yds, ${x.qb.td} TD, ${x.qb.int} INT</td></tr>
    <tr><td>Team rushing</td><td class="r">${x.rush.att} att, ${x.rush.yds} yds${x.rush.td?`, ${x.rush.td} TD`:''}</td></tr>
    <tr><td>Defense</td><td class="r">${x.sacks} sack${x.sacks===1?'':'s'}, ${x.oppYds} yds allowed</td></tr>
    ${x.mine.filter(m=>m.name!==x.qb.who).map(m=>`<tr><td>${esc(m.name)} <span class="muted">(your move)</span></td><td class="r">${mineLine(m)}</td></tr>`).join('')}
    ${sc?`<tr><td class="muted">What really happened</td><td class="r muted">${sc.pts>sc.opp_pts?'W':sc.pts<sc.opp_pts?'L':'T'} ${sc.pts}–${sc.opp_pts}</td></tr>`:''}</table>`
   : `<div class="muted note">${[...n.good.slice(0,1),...n.bad.slice(0,1),inj].filter(Boolean).join(' · ')||'&nbsp;'}</div>`}</div>`;
}
const recStr = gs => { const w=gs.filter(x=>x.a>x.b).length, t=gs.filter(x=>x.a===x.b).length; return `${w}–${gs.length-w-t}${t?'–'+t:''}`; };
function injuryReport(){ const s=S.season, cur=Object.values(s.inj).filter(j=>j.back>s.i); if(!cur.length) return '';
  return `<div class="box"><b>Injury report</b><table style="margin-top:6px">${cur.map(j=>`<tr><td>${esc(j.name)}</td><td class="r">${j.what} · ${j.back>=90?'season':`back ${j.back-s.i===1?'next week':'in '+(j.back-s.i)+' wks'}`}</td></tr>`).join('')}</table></div>`; }

// ---- live play-by-play ----
const SPEEDS = {key:{label:'Key plays',ms:350}, all:{label:'Every play',ms:110}, final:{label:'Final',ms:0}};
let timer=null;
const BALL = id => `<svg id="${id}" class="poss" viewBox="0 0 24 16" aria-label="has the ball"><ellipse cx="12" cy="8" rx="11" ry="7" fill="#8a4b22"/><path d="M5 8h14" stroke="#fff" stroke-width="1.2"/><path d="M9 6v4M11 6v4M13 6v4M15 6v4" stroke="#fff" stroke-width="1"/></svg>`;
function watch(app){
  const W=S.watch, g=W.game, T=S.T, mineHome=g.home===T, opp=mineHome?g.away:g.home, y=S.year, items=g.plays;
  app.innerHTML=`<div class="board"><div class="sb"><div class="tm"><span>${abbr(T,y)}</span>${BALL('icD')}<b id="sD">0</b></div><div class="mid"><div id="clk" class="mono">Q1 15:00</div><div id="dd" class="mono muted">Kickoff</div></div><div class="tm"><b id="sO">0</b>${BALL('icO')}<span>${abbr(opp,y)}</span></div></div>
    <div class="field"><div id="ball" class="fb" style="left:50%"></div></div>
    <div class="spd">${Object.entries(SPEEDS).map(([k,v])=>`<button class="seg ${S.speed===k?'on':''}" data-s="${k}">${v.label}</button>`).join('')}</div></div>
   <h2 style="margin-top:12px">${W.title}</h2><div id="feed" class="feed"></div>
   <div class="bar"><button class="ghost" id="skip">Skip to final</button><span class="cap" id="prog"></span></div>`;
  const feed=$('#feed'); let k=0; const ab=t=>abbr(t,y);
  const sc=p=>`${p.score[mineHome?0:1]}–${p.score[mineHome?1:0]}`;
  const show=p=>{ $('#sD').textContent=p.score[mineHome?0:1]; $('#sO').textContent=p.score[mineHome?1:0]; $('#clk').textContent=p.clock;
    $('#dd').textContent=p.marker?'':`${ab(p.pos)} ball · ${['','1st','2nd','3rd','4th'][p.down]||''} & ${p.togo}`;
    $('#ball').style.left=Math.max(2,Math.min(98,p.pos===T?100-p.ball:p.ball))+'%'; $('#icD').classList.toggle('on',!p.marker&&p.pos===T); $('#icO').classList.toggle('on',!p.marker&&p.pos!==T); };
  const line=(h,c)=>{ const el=document.createElement('div'); el.className='pl '+(c||''); el.innerHTML=h; feed.prepend(el); };
  const fmt=p=>[`<span class="mono muted">${p.clock}</span> ${esc(p.text.replace(new RegExp('\\b('+[T,opp].join('|')+')\\b','g'),m=>ab(m)))}${p.td||p.fg?` <b class="mono">${ab(T)} ${sc(p)}</b>`:''}`, (p.td?'td ':'')+(p.to||p.inj?'to ':'')+(p.marker?'mk ':'')+(p.pos===T?'us':'them')];
  const dline=d=>[`${ab(d.team)} drive: ${d.plays} play${d.plays===1?'':'s'}, ${d.yds||0} yds → <b>${d.result}</b>`, 'drv '+(d.team===T?'us':'them')];
  function finish(){ clearTimeout(timer); timer=null; const cb=W.done; S.watch=null; cb(); }
  function step(){ const sp=S.speed; if(sp==='final') return finish();
    while(k<items.length){ const p=items[k], nx=items[k+1]; k++; const showIt=sp==='all'||p.key||p.marker; if(showIt){ const [h,c]=fmt(p); line(h,c); }
      show(nx&&!nx.marker&&!nx.inj?nx:p);
      const ended=p.d>=0&&!p.inj&&(!nx||(nx.d!==p.d&&!nx.inj)||(nx.inj&&items[k+1]&&items[k+1].d!==p.d)), dv=ended?g.drives[p.d]:null;
      if(dv&&!dv.shown){ dv.shown=1; const [h,c]=dline(dv); line(h,c); }
      $('#prog').textContent=`${Math.round(k/items.length*100)}%`; if(showIt||dv){ timer=setTimeout(step,SPEEDS[sp].ms); return; } }
    line(`<b>Final: ${ab(T)} ${sc(items[items.length-1])}</b>`,'mk'); timer=setTimeout(finish,1200); }
  app.querySelectorAll('.seg').forEach(b=>b.onclick=()=>{ S.speed=b.dataset.s; try{ if(S.speed!=='final') localStorage.setItem('bop_speed',S.speed); }catch(e){} app.querySelectorAll('.seg').forEach(x=>x.classList.toggle('on',x===b)); clearTimeout(timer); step(); });
  $('#skip').onclick=finish; step();
}

// ---- season screens ----
function season(app){
  if(S.mode==='watch') return watch(app); if(S.mode==='signed') return signed(app); if(S.mode==='deadline') return deadline(app);
  if(S.mode==='playoffs') return playoffScreen(app); if(S.mode==='done') return summary(app); return weekly(app);
}
function signed(app){
  const rows=[]; S.team.slots.forEach((s,k)=>{ const c=slotPick(k), r=slotReal(k);
    rows.push(c?`<div class="card"><div class="top"><span class="tag">${GRPNAME[s.grp]}</span><span class="cost">${S.tags[c.id]}${c.id===r.id?' · the real move':''}</span></div><div class="name big2">${esc(c.name)}</div><div class="note">Came from ${city(c.from,S.year)} · ~$${(c.cost||0).toFixed(1)}M est.</div>${c.id!==r.id?`<div class="note muted">The real ${city(S.T,S.year)} signed ${esc(r.name)}. In your version he went elsewhere.</div>`:''}</div>`
      :`<div class="card"><div class="top"><span class="tag">${GRPNAME[s.grp]}</span><span class="cost">Pass</span></div><div class="note">No move. The real team added ${esc(r.name)}.</div></div>`); });
  const d=draftPick(), dr=draftReal();
  if(d) rows.push(`<div class="card"><div class="top"><span class="tag">Pick #${S.team.draft.pick}</span><span class="cost">${S.tags[d.id]}${dr&&d.id===dr.id?' · the real pick':''}</span></div><div class="name big2">${esc(d.name)}</div><div class="note">${esc(d.pos)} · ${esc(d.college||'')}</div>${dr&&d.id!==dr.id?`<div class="note muted">The real pick was ${esc(dr.name)}.</div>`:''}</div>`);
  app.innerHTML=`<div class="step">${city(S.T,S.year)} · ${S.year} offseason</div><h1>Here's who you got.</h1><p class="muted">Your moves are final. Everyone starts the season healthy.</p><div class="cards reveal">${rows.join('')}</div>
   <div class="bar"><button class="ghost" id="full">Sim full season</button><button id="wk">Play week by week</button></div>`;
  $('#full').onclick=()=>{ S.season.auto=true; advance(); }; $('#wk').onclick=()=>{ S.mode='weekly'; render(); };
}
function weekly(app){
  const s=S.season, n=s.games.length, x=s.games[n-1], ng=S.team.schedule.length, nx=S.team.schedule[s.i], y=S.year, atDL=s.i===D_IDX()&&!s.dl.done;
  app.innerHTML=`<div class="step">${city(S.T,y)} · ${y} season</div><h1>${n?`Week ${S.team.schedule[x.i].week}: ${recStr(s.games)}`:'Kickoff'}</h1>
   ${n?gameCard(x,true):`<p class="muted">${ng} games, simulated snap by snap against the real ${y} opponents. Everyone starts healthy; injuries happen as you go. The trade deadline hits after Week ${S.sea.deadline_week}.</p>`}
   ${s.dealNote?`<div class="box deal"><b>Deadline.</b> ${s.dealNote}</div>`:''}${injuryReport()}
   ${s.i<ng?`<div class="box note"><b>Next up:</b> Wk ${nx.week} ${nx.home?'vs':'@'} ${city(nx.opp,y)} (${S.sea.teams[nx.opp].w}–${S.sea.teams[nx.opp].l} in real life).${s.oppOut[s.i]?' <b>Their starting QB is out this week.</b>':''}</div>`:''}
   ${n>1?`<h2>Earlier</h2>${s.games.slice(0,n-1).reverse().map(g=>gameCard(g,false)).join('')}`:''}
   <div class="bar">${s.i<ng?`<div class="skip"><select id="skipTo" aria-label="Skip ahead">${(!atDL?'<option value="next">Next game</option>':'')+(s.i<D_IDX()&&!s.dl.done?'<option value="deadline">Trade deadline</option>':'')}<option value="end">End of regular season</option><option value="all">Through the playoffs (if you make it)</option></select><button class="ghost" id="skipGo">Skip</button></div>`:''}<button id="nx">${s.i<ng?(atDL?'Go to trade deadline':(n?'Play next game':'Play week 1')):'See the final standings'}</button></div>`;
  $('#nx').onclick=()=>{ if(atDL){ S.mode='deadline'; return render(); }
    if(s.i<ng){ const g=playOne(); S.watch={game:g.game, title:`Wk ${S.team.schedule[g.i].week} · ${g.home?'vs':'@'} ${city(g.opp,y)}`, done:()=>{ S.mode='weekly'; render(); }}; S.mode='watch'; return render(); }
    if(!s.po) startPlayoffs(); S.mode='playoffs'; render(); };
  if(s.i<ng) $('#skipGo').onclick=()=>skipTo($('#skipTo').value);
}
function skipTo(v){ const s=S.season, ng=S.team.schedule.length;
  if(v==='all'){ s.auto=true; return advance(); }
  const target = v==='deadline'?D_IDX() : v==='end'?ng : s.i+1; s.pendingSkip=v==='next'?null:v;
  while(s.i<target){ if(s.i===D_IDX()&&!s.dl.done){ S.mode='deadline'; return render(); } playOne(); }
  s.pendingSkip=null; if(s.i===D_IDX()&&!s.dl.done){ S.mode='deadline'; return render(); }
  if(s.i>=ng){ if(!s.po) startPlayoffs(); S.mode='playoffs'; return render(); }
  S.mode='weekly'; render(); }
function canAfford(round){ const p=S.season.picks; for(let k=round;k>=1;k--) if(p[k]>0) return true; return false; }
// players already yours: this offseason's signings and pick, plus (3-Year) players carried over from earlier seasons
function rosterNow(){ const r=new Set(); (S.choice.slots||[]).forEach(id=>{ if(id&&id!=='none') r.add(id); }); if(S.choice.draft) r.add(S.choice.draft);
  if(window.BOP_MODE && window.BOP_MODE.carried) window.BOP_MODE.carried().forEach(id=>r.add(id)); return r; }
function deadline(app){
  const s=S.season, tm=S.team, y=S.year, sel=s.dlSel, filt=s.filt||'All';
  if(!s.dlInit){ s.dlInit=true; s.acqSel=tm.acquired.map(c=>c.id); s.keepSel=[]; }
  const mine=rosterNow(), open=tm.deadline.filter(c=>!mine.has(c.id)), posOf=c=>c.grp; const groups=['All',...new Set(open.map(posOf))];
  const tag=(c,i)=>`${c.grp}-T${i+1}`; const line=l=>!l?'—':l.att!=null?`${l.cmp}/${l.att}, ${f1(l.yds)} yds, ${l.td} TD, ${l.int} INT`:l.car!=null?`${l.car} car, ${f1(l.ruyds)} yds · ${l.rec} rec, ${f1(l.reyds)} yds`:`${l.tkl} tkl, ${l.sk} sk, ${l.int} INT`;
  const card=(c,i)=>`<div class="card ${sel===c.id?'sel':''} ${!canAfford(c.round)?'off':''}" data-id="${esc(c.id)}" tabindex="0" role="button"><div class="top"><span class="tag">${tag(c,i)}</span><span class="cost">${['','1st','2nd','3rd','4th','5th','6th','7th'][c.round]}-round pick${c.kind==='shopped'?' (est.)':''}</span></div>
    <div class="who">${c.age?'Age '+c.age+' · ':''}${esc(c.pos)} · ${c.kind==='real'?'traded at the real deadline':'on a losing team, could be had'}</div>
    <div class="stats">${histTable([['Season','','',''],...(c.hist||[]).slice(-1).map(h=>[h.yr, h.dnp?'Did not play':h.g+' G', '', '']),[`${y} so far`, c.first?c.first.g+' G':'', line(c.first), '']])}</div>${(()=>{ const n=needOf(c.grp,'mid'); return n?`<div class="note">Need: <span class="need n-${n}">${n}</span></div>`:''; })()}${fitLine(fitFor(c,'mid'))}${!canAfford(c.round)?'<div class="warn">You don\'t have the picks for this</div>':''}</div>`;
  const list=tm.deadline.map((c,i)=>({c,i})).filter(o=>!mine.has(o.c.id)).filter(o=>filt==='All'||posOf(o.c)===filt||o.c.id===sel);
  app.innerHTML=`<div class="step">Trade deadline · after Week ${S.sea.deadline_week}</div><h1>Deadline day. You're ${recStr(s.games)}.</h1>
   ${injuryReport()}
   ${needsBoard('mid', true)}
   ${draftPick()&&draftPick().grp==='QB'&&!rookieStarted(draftPick())&&draftPick().name!==currentQBName()?`<div class="box"><b>Your rookie quarterback</b><p class="note" style="margin:6px 0 8px">${esc(draftPick().name)} has been on the bench. Hand him the job for the rest of the season?</p>
     <label class="chk"><input type="radio" name="rqb" value="vet" ${!s.startRookie?'checked':''}> Stick with ${esc(currentQBName())}</label>
     <label class="chk" style="margin-top:6px"><input type="radio" name="rqb" value="rookie" ${s.startRookie?'checked':''}> Start ${esc(draftPick().name)}</label></div>`:''}
   ${tm.acquired.length?`<div class="box"><b>Deals your front office really made</b>${tm.acquired.map(c=>`<label class="chk" style="margin-top:8px"><input type="checkbox" data-acq="${esc(c.id)}" ${s.acqSel.includes(c.id)?'checked':''}> Acquire ${esc(c.name)} (${c.pos}) from ${city(c.from,y)}</label>`).join('')}<div class="muted note">Uncheck to call it off.</div></div>`:''}
   ${tm.keeps.length?`<div class="box"><b>Players your front office really traded away</b>${tm.keeps.map(c=>`<label class="chk" style="margin-top:8px"><input type="checkbox" data-keep="${esc(c.id)}" ${!s.keepSel.includes(c.id)?'checked':''}> Trade ${esc(c.name)} (${c.pos}) to ${city(c.went,y)}</label>`).join('')}<div class="muted note">Uncheck to keep him.</div></div>`:''}
   <h2>Add one more?</h2><p class="muted note">Real players moved or available at the ${y} deadline, names hidden until the deal is done. Prices are estimates.</p>
   <div class="spd filt">${groups.map(p=>`<button class="seg ${filt===p?'on':''}" data-f="${p}">${p}</button>`).join('')}</div>
   <div class="cards">${list.map(o=>card(o.c,o.i)).join('')||'<div class="muted note">Nobody at this position.</div>'}</div>
   <div class="bar"><button class="ghost" id="pat">${sel?'Clear pick':'Stand pat'}</button><button id="go">Done</button></div>`;
  app.querySelectorAll('[name=rqb]').forEach(r=>r.onchange=()=>{ s.startRookie = r.value==='rookie' && r.checked; });
  app.querySelectorAll('[data-acq]').forEach(b=>b.onchange=()=>{ const id=b.dataset.acq; s.acqSel=b.checked?[...s.acqSel,id]:s.acqSel.filter(x=>x!==id); });
  app.querySelectorAll('[data-keep]').forEach(b=>b.onchange=()=>{ const id=b.dataset.keep; s.keepSel=!b.checked?[...s.keepSel,id]:s.keepSel.filter(x=>x!==id); });
  app.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{ s.filt=b.dataset.f; const yy=window.scrollY; render(); window.scrollTo(0,yy); });
  bindCards(app, id=>{ s.dlSel=s.dlSel===id?null:id; const yy=window.scrollY; render(); window.scrollTo(0,yy); });
  $('#pat').onclick=()=>{ if(s.dlSel){ s.dlSel=null; render(); } else finishDeadline(); }; $('#go').onclick=finishDeadline;
}
// a drafted rookie QB who really started for this team plays like he really did; any other rookie QB sits until you decide at the deadline
function rookieStarted(c){ if(!c || c.grp!=='QB' || !S.team.draft || c.id!==S.team.draft.real) return false; const k=S.team.keys.find(k=>k.grp==='QB'); return !!(k && k.id===c.id); }
function realQBKey(){ const k=S.team.keys.find(k=>k.grp==='QB'); if(!k) return null; const rp=S.team.draft&&S.team.draft.real; if(k.id===rp && S.choice.draft!==rp) return null; return k; }
function currentQBName(){ const qs=S.team.slots.map((sl,k)=>sl.grp==='QB'?slotPick(k):null).filter(Boolean); if(qs[0]) return qs[0].name; const k=realQBKey(); if(k) return k.name; const nm=S.sea.names[S.T].qb.find(q=>!S.team.draft||q.id!==S.team.draft.real); return nm?nm.n:'your starter'; }
function currentQBVal(kind){ const ks=S.team.slots.map((sl,k)=>sl.grp==='QB'?k:-1).filter(k=>k>=0); for(const k of ks){ const c=slotPick(k); if(c) return V(c,kind); } const k=realQBKey(); return k?k.real:ZERO; }
function finishDeadline(){ const s=S.season, tm=S.team, y=S.year, c=s.dlSel?tm.deadline.find(x=>x.id===s.dlSel):null;
  s.dl={done:true, acq:s.acqSel, keep:s.keepSel, buy:s.dlSel||null, startRookie:!!s.startRookie}; if(c){ for(let k=c.round;k>=1;k--) if(s.picks[k]>0){ s.picks[k]--; break; } }
  const bits=[]; if(c) bits.push(`You acquired <b>${esc(c.name)}</b> (${c.pos}) from ${city(c.from,y)} for a ${['','1st','2nd','3rd','4th','5th','6th','7th'][c.round]}-round pick.`);
  tm.acquired.filter(a=>!s.acqSel.includes(a.id)).forEach(a=>bits.push(`You called off the real trade for ${esc(a.name)}.`));
  tm.keeps.filter(a=>s.keepSel.includes(a.id)).forEach(a=>bits.push(`You kept ${esc(a.name)} instead of trading him.`));
  if(s.startRookie) bits.push(`${esc(draftPick().name)} takes over at quarterback.`);
  s.dealNote=bits.join(' '); if(s.auto) return advance(); if(s.pendingSkip){ const v=s.pendingSkip; s.pendingSkip=null; return skipTo(v); } S.mode='weekly'; render(); }

// ---- playoffs ----
function startPlayoffs(){ const s=S.season, r=standings(s.games), conf=CONF(S.T), other=conf==='AFC'?'NFC':'AFC';
  const sd={[conf]:seeds(conf,r), [other]:seeds(other,r)}; s.rec=r;
  s.po={conf, seeds:sd, round:0, seed:sd[conf].indexOf(S.T)+1, alive:sd[conf].includes(S.T), left:{[conf]:sd[conf].slice(), [other]:sd[other].slice()}, results:[], mine:[], champ:null}; }
function matchups(po){ const ms=[], rd=po.round;
  if(rd===3){ const a=po.left.AFC[0], n=po.left.NFC[0]; ms.push({h:a, a:n, neutral:true}); return ms; }
  for(const c of ['AFC','NFC']){ const sd=po.seeds[c], al=po.left[c], so=t=>sd.indexOf(t), sorted=[...al].sort((a,b)=>so(a)-so(b));
    if(rd===0) wcPairs().forEach(([x,y])=>ms.push({h:sd[x-1], a:sd[y-1], c}));
    if(rd===1){ ms.push({h:sorted[0], a:sorted[3], c}); ms.push({h:sorted[1], a:sorted[2], c}); }
    if(rd===2) ms.push({h:sorted[0], a:sorted[1], c}); }
  return ms; }
function poTeam(ab, kind, ch, inj){ return ab===S.T ? teamFor(30+(S.season?S.season.po.round:0), kind, ch, inj, true) : oppTeam(ab, Math.random()<OPP_QB_OUT, excluded(ch)); }
function playRound(myGame){ const s=S.season, po=s.po, ch=myChoice(), res=[];
  matchups(po).forEach(m=>{ let g; const mine=m.h===S.T||m.a===S.T;
    if(mine&&myGame) g=myGame; else g=ENGINE.playGame(poTeam(m.h,'real',ch,s.inj), poTeam(m.a,'real',ch,s.inj), {playoff:true, neutral:!!m.neutral});
    const hs=g.score[m.h], as=g.score[m.a], win=hs>as?m.h:m.a, lose=win===m.h?m.a:m.h; res.push({...m,hs,as,win});
    if(m.c) po.left[m.c]=po.left[m.c].filter(t=>t!==lose); else po.champ=win;
    if(mine){ const x=boxFrom(-1,g,null,m); x.round=ROUNDS[po.round]; po.mine.push(x); if(win!==S.T) po.alive=false; } });
  po.results.push({round:ROUNDS[po.round], games:res}); if(po.round===3) po.alive=false; po.round++; }
function myNext(){ const po=S.season.po; if(!po||!po.alive||po.round>3) return null; return matchups(po).find(m=>m.h===S.T||m.a===S.T)||null; }
function playoffScreen(app){
  const s=S.season, po=s.po, r=s.rec, y=S.year, me=r[S.T], nm=myNext(), sd=po.seeds[po.conf], ord=['','1st','2nd','3rd','4th','5th','6th','7th'];
  const last=po.results[po.results.length-1], lastG=po.mine[po.mine.length-1];
  let head, btn;
  if(!po.seed){ head=`<h1>${me.w}–${me.l}${me.t?'–'+me.t:''}. Out of the playoffs.</h1>`; btn='Season summary'; }
  else if(po.alive&&nm){ head=`<h1>${po.round===0?`You're in: the ${ord[po.seed]} seed.`:`On to the ${ROUNDS[po.round]}.`}</h1><p>Next: ${ROUNDS[po.round]} ${nm.neutral||nm.h===S.T?'vs':'@'} ${city(nm.h===S.T?nm.a:nm.h,y)}.</p>`; btn=`Play the ${ROUNDS[po.round]}`; }
  else if(po.alive){ head=`<h1>First-round bye.</h1><p>The top seed${byes()>1?'s rest':' rests'} while the Wild Card round plays out.</p>`; btn='Sim the Wild Card round'; }
  else { head=po.champ===S.T?'<h1>Champions.</h1>':`<h1>Season over.</h1><p>Eliminated in the ${lastG?lastG.round:''}.</p>`; btn='Season summary'; }
  app.innerHTML=`<div class="step">${city(S.T,y)} · ${y} postseason</div>${head}${lastG?gameCard(lastG,true):''}
   ${last?`<div class="box"><b>${last.round} results</b><table style="margin-top:6px">${last.games.map(g=>`<tr class="${g.h===S.T||g.a===S.T?'me':''}"><td>${city(g.a,y)} @ ${city(g.h,y)}</td><td class="r">${g.as}–${g.hs} · <b>${abbr(g.win,y)}</b></td></tr>`).join('')}</table></div>`:''}
   ${po.round===0?`<div class="box"><b>${po.conf} playoff picture</b><table style="margin-top:6px">${sd.map((t,i)=>`<tr class="${t===S.T?'me':''}"><td>${i+1}. ${city(t,y)}</td><td class="r">${r[t].w}–${r[t].l}${r[t].t?'–'+r[t].t:''}</td></tr>`).join('')}</table><div class="muted note">Other teams' records are their real ${y} results, adjusted for their games against you.</div></div>`:''}
   ${po.alive?injuryReport():''}
   <div class="bar">${po.alive?'<button class="ghost" id="rest">Sim the rest</button>':'<span></span>'}<button id="nx">${btn}</button></div>`;
  if(po.alive) $('#rest').onclick=()=>{ s.auto=true; advance(); };
  $('#nx').onclick=()=>{ if(!po.alive||po.round>3){ S.mode='done'; return render(); } if(!nm){ playRound(); return render(); }
    const ch=myChoice(), g=ENGINE.playGame(poTeam(nm.h,'real',ch,s.inj), poTeam(nm.a,'real',ch,s.inj), {playoff:true, neutral:!!nm.neutral});
    S.watch={game:g, title:`${ROUNDS[po.round]} · ${nm.neutral||nm.h===S.T?'vs':'@'} ${city(nm.h===S.T?nm.a:nm.h,y)}`, done:()=>{ playRound(g); S.mode='playoffs'; render(); }}; S.mode='watch'; render(); };
}

// ---- summary + replays ----
function poResult(po){ if(!po||!po.seed) return 'Missed the playoffs'; if(po.champ===S.T) return 'Won the championship'; const l=po.mine[po.mine.length-1]; return l?`Lost in the ${l.round} (${po.seed} seed)`:`${po.seed} seed`; }
function realPostseason(){ const y=S.year, gs=S.sea.games.filter(g=>g[1]!=='REG'&&(g[2]===S.T||g[3]===S.T)); if(!gs.length) return 'missed the playoffs';
  const last=gs[gs.length-1], won=(last[2]===S.T?last[4]>last[5]:last[5]>last[4]); const nm={WC:'Wild Card round',DIV:'Divisional round',CON:'Conference Championship',SB:'Championship Game'};
  return won&&last[1]==='SB'?'won the championship':`lost in the ${nm[last[1]]}`; }
function summary(app){
  const s=S.season, y=S.year, tm=S.team, reg=s.games, pf=reg.reduce((a,x)=>a+x.a,0), pa=reg.reduce((a,x)=>a+x.b,0), rr=tm.record;
  const totals={}; reg.forEach(x=>x.mine.forEach(m=>{ const t=totals[m.name]||(totals[m.name]={name:m.name,grp:m.grp,s:{att:0,cmp:0,pyds:0,ptd:0,int:0,car:0,ryds:0,rtd:0,rec:0,reyds:0,retd:0,dsk:0,dint:0,dtkl:0}}); for(const k in t.s) t.s[k]+=m.s[k]||0; }));
  const moves=[]; tm.slots.forEach((sl,k)=>{ const c=slotPick(k); if(c) moves.push({c, how:`${GRPNAME[sl.grp]} (${S.tags[c.id]})`}); });
  const d=draftPick(); if(d) moves.push({c:d, how:`Pick #${tm.draft.pick} (${S.tags[d.id]})`, rookie:true});
  if(s.dl.buy){ const c=tm.deadline.find(x=>x.id===s.dl.buy); moves.push({c, how:'Deadline trade', dl:true}); }
  tm.keeps.filter(c=>s.dl.keep.includes(c.id)).forEach(c=>moves.push({c, how:'Kept at the deadline', dl:true}));
  const realLine=(m)=>{ const c=m.c, l=m.dl?c.second:c.yline; if(!l) return `In real life he barely played in ${y}.`;
    const team=m.dl?(c.went||c.from):(c.went||c.yteam); const st=l.att!=null?`${f1(l.yds)} yds, ${l.td} TD, ${l.int} INT`:l.car!=null?`${l.car} car, ${f1(l.ruyds)} yds, ${l.rec} rec, ${f1(l.reyds)} yds, ${l.rutd+l.retd} TD`:`${l.tkl} tkl, ${l.sk} sacks, ${l.int} INT`;
    return `Real ${y}${m.dl?' after the deadline':''}${team?` with ${city(team,y)}`:''}: ${st} in ${l.g} games.`; };
  app.innerHTML=`<div class="step">${city(S.T,y)} · ${y} season</div><h1>Your season: ${recStr(reg)}</h1>
   <p><b>${poResult(s.po)}.</b> ${pf} points for, ${pa} against. The real ${city(S.T,y)} went <b>${rr.w}–${rr.l}${rr.t?'–'+rr.t:''}</b> (${rr.pf}–${rr.pa}) and ${realPostseason()}.</p>
   ${beatBox(reg, rr, city(S.T,y))}
   ${s.po&&s.po.mine.length?`<div class="box"><b>Playoffs</b><table style="margin-top:6px">${s.po.mine.map(x=>`<tr><td>${x.round} · ${x.home||x.pm&&x.pm.neutral?'vs':'@'} ${city(x.opp,y)}</td><td class="r"><span class="${x.a>x.b?'W':'L'}">${x.a>x.b?'W':'L'}</span> ${x.a}–${x.b}</td></tr>`).join('')}</table></div>`:''}
   <div id="dist"><div class="box"><b>Replaying your roster ${NS} more times…</b><div class="muted note">Full seasons with injuries and playoffs. Takes a few seconds.</div></div></div>
   <h2>Your moves</h2><div class="cards reveal">${moves.map(m=>{ const t=totals[m.c.name]; return `<div class="card"><div class="top"><span class="tag">${m.how}</span></div><div class="name big2">${esc(m.c.name)}</div>
     <div class="note"><b>Your season:</b> ${t?mineLine(t):'No stats'}</div><div class="note muted">${realLine(m)}</div></div>`; }).join('')||'<div class="muted note">You stood pat all year.</div>'}</div>
   <div class="box"><table><tr><td>Injuries</td><td class="r">${s.injLog.length}${s.injLog.filter(j=>j.dur>=4).length?' · major: '+s.injLog.filter(j=>j.dur>=4).slice(0,3).map(j=>esc(j.name)+' ('+j.what+')').join(', '):''}</td></tr></table></div>
   ${adSpot()}
   <h2>Game by game</h2>${reg.map(x=>gameCard(x,false)).join('')}
   <div class="bar"><button class="ghost" id="again">Replay season</button><button id="other">${SELECT?'Pick another team':'Another random team'}</button></div>`;
  $('#again').onclick=()=>{ newSeason(); S.mode='weekly'; render(); };
  $('#other').onclick=()=>{ S.season=null; if(SELECT){ S.view='home'; render(); } else randomTeam(); };
  if(window.BOP_MODE) window.BOP_MODE.summary(app);
  fillAds();
  const c=myChoice(), real=realChoice();
  const after=b=>distribution('real',c,NS,rd=>distribution('paper',c,Math.round(NS/2),pp=>drawDist(rd,pp,b)));
  if(S.baseline) after(S.baseline); else distribution('real',real,NS,b=>{ S.baseline=b; after(b); });
}
function fastSeason(kind, ch){
  const ng=S.team.schedule.length, inj=kind==='real'&&S.injOn?{}:null, games=[], Di=D_IDX(), excl=excluded(ch);
  for(let i=0;i<ng;i++){ const g=S.team.schedule[i], Dt=teamFor(i,kind,ch,inj,i>=Di), O=oppTeam(g.opp,Math.random()<OPP_QB_OUT,excl), r=g.home?ENGINE.playGame(Dt,O,{neutral:g.neutral}):ENGINE.playGame(O,Dt,{neutral:g.neutral});
    games.push({a:r.score[S.T], b:r.score[g.opp], opp:g.opp}); if(inj) rollInjuries(i,null,Dt,inj,null); }
  const r=standings(games), conf=CONF(S.T), sd=seeds(conf,r), seed=sd.indexOf(S.T)+1, w=games.filter(x=>x.a>x.b).length; let champ=false;
  if(seed){ let alive=true, left=sd.slice(), rd=0; const team=ab=>ab===S.T?teamFor(40,kind,ch,inj,true):oppTeam(ab,false,excl);
    const play=(h,a,neutral)=>{ const g=ENGINE.playGame(team(h),team(a),{playoff:true,neutral}); return g.score[h]>g.score[a]?h:a; };
    if(!(seed<=byes())){ const pr=wcPairs().find(p=>p.includes(seed)); const o=sd[(pr[0]===seed?pr[1]:pr[0])-1]; const win=play(pr[0]===seed?S.T:o, pr[0]===seed?o:S.T); if(win!==S.T) alive=false; }
    if(alive){ wcPairs().forEach(([x,y])=>{ if(x===seed||y===seed) { left=left.filter(t=>t!==sd[(x===seed?y:x)-1]); return; } const win=play(sd[x-1],sd[y-1]); left=left.filter(t=>t!==(win===sd[x-1]?sd[y-1]:sd[x-1])); }); rd=1; }
    while(alive&&rd<4){ let opp, home;
      const so=left.slice().sort((a,b)=>sd.indexOf(a)-sd.indexOf(b));
      if(rd===1){ const i=so.indexOf(S.T), pairs=[[0,3],[1,2]], p=pairs.find(p=>p.includes(i)), oi=p[0]===i?p[1]:p[0]; opp=so[oi]; home=i<oi; const q=pairs.find(x=>x!==p); const win=play(so[q[0]],so[q[1]]); left=left.filter(t=>t!==(win===so[q[0]]?so[q[1]]:so[q[0]])); }
      else if(rd===2){ opp=left.find(t=>t!==S.T); home=sd.indexOf(S.T)<sd.indexOf(opp); }
      else { const oc=conf==='AFC'?'NFC':'AFC', os=seeds(oc,r); opp=os[Math.floor(Math.random()*Math.min(3,os.length))]; home=true; }
      const win=play(home?S.T:opp, home?opp:S.T, rd===3); if(win!==S.T) alive=false; else { left=left.filter(t=>t!==opp); rd++; if(rd===4) champ=true; } }
  }
  return {w, made:!!seed, champ};
}
function distribution(kind, ch, n, done){ const wins=new Array(19).fill(0); let i=0, tot=0, made=0, champ=0;
  (function chunk(){ const end=Math.min(n,i+20); for(;i<end;i++){ const r=fastSeason(kind,ch); wins[r.w]++; tot+=r.w; made+=r.made; champ+=r.champ; } if(i<n) setTimeout(chunk,0); else done({wins:wins.slice(0,S.team.schedule.length+1),avg:tot/n,po:made/n,sb:champ/n}); })(); }
const NS=250;
function drawDist(real,paper,base){ const el=$('#dist'); if(!el) return; const max=Math.max(...real.wins), diff=real.avg-base.avg, P=v=>Math.round(v*100)+'%', rw=S.team.record.w;
  el.innerHTML=`<h2>${diff>0.25?`Over ${NS} seasons, you beat history`:(diff<-0.25?`Over ${NS} seasons, history wins`:`Over ${NS} seasons, about even with history`)}</h2>
   <div class="vs"><div class="box" style="text-align:center"><div class="big">${paper.avg.toFixed(1)}</div><div class="muted">wins on paper</div></div><div class="box" style="text-align:center"><div class="big" style="color:${diff>=0?'var(--good)':'var(--bad)'}">${real.avg.toFixed(1)}</div><div class="muted">wins in reality</div></div></div>
   <div class="box"><table><tr><td></td><td class="r">Your build</td><td class="r">Real roster</td></tr><tr><td>Average wins</td><td class="r">${real.avg.toFixed(1)}</td><td class="r">${base.avg.toFixed(1)}</td></tr><tr><td>Made the playoffs</td><td class="r">${P(real.po)}</td><td class="r">${P(base.po)}</td></tr><tr><td>Won the championship</td><td class="r">${P(real.sb)}</td><td class="r">${P(base.sb)}</td></tr></table></div>
   <p class="note">"On paper" uses what each player had done before ${S.year}, with no injuries. "Reality" uses what they actually did in ${S.year}, with injuries. The real roster is the team's actual moves, replayed the same way.</p>
   <div class="box"><b>Win distribution</b><div class="hist">${real.wins.map((c,w)=>`<div class="${w===rw?'real':''}" style="height:${(c/max*100).toFixed(1)}%" title="${w} wins"></div>`).join('')}</div><div class="hlab">${real.wins.map((c,w)=>`<span>${w}</span>`).join('')}</div><div class="muted" style="font-size:12px;margin-top:4px">Dark bar = the real result (${rw} wins)</div></div>`; }

window.addEventListener('error', e=>{ const a=$('#app'); if(a && !a.innerHTML.trim()) a.innerHTML='<div class="box">Something went wrong loading this page. Try refreshing.</div>'; });
{ const a=document.querySelector(`[data-nav="${SELECT?'select':'random'}"]`); if(a) a.classList.add('on'); }
if(SELECT) render(); else randomTeam();
}
