// ===== Best on Paper: daily challenge =====
// One team-season a day, one try, new team at midnight Eastern. It plays exactly like the classic game:
// the shared parts of src/app4.js are included above this file by build.py, minus the functions this file replaces.
// The real team's offseason stays as it was. You add up to 3 players (free agents or trades with teams coming off a
// losing year) plus your first-round pick, then play the season game by game, with a trade deadline against sellers.
const ROOT = '/seasons/';
const SELECT = false;
const S = {injOn:true, view:'game', year:null, sea:null, team:null, T:null, choice:{adds:[], draft:null}, step:0, mode:null, speed:'key', season:null, baseline:null};
try{ S.speed = localStorage.getItem('bop_speed') || 'key'; if(S.speed==='final') S.speed='key'; }catch(e){}
const MAX_ADDS = 3, MAX_DL = 2, CAP_SHARE = 0.08;
// Tuning. LUCK_W: how much of a new player's real season shows up against what he'd done going in (lower = smart moves count for more).
// NEED_B: extra lift when a new starter fills a team need. FIT_X: how much scheme fit counts, against the classic game.
const TUNE = window.__BOP_TUNE || {};
// TRIM: a small nudge after calibration so the real roster's average lands on the real record, keeping pure luck near 1 in 6.
const TRIM = TUNE.trim ?? 0.007;
const LUCK_W = TUNE.luck ?? 0.3, NEED_B = TUNE.need || {Critical:0.010, High:0.006, Medium:0.002, Low:0}, FIT_X = TUNE.fit ?? 1.5;
const RNDN = ['','1st','2nd','3rd','4th','5th','6th','7th'];
const GRPS = ['QB','RB','WR','TE','DL','LB','DB'];

// ---- seeded randomness: every game is keyed by who plays and when, so a reload replays the same season ----
function h32(){ const s=Array.prototype.join.call(arguments,'|'); let h=2166136261>>>0; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; }
const hfloat = function(){ return h32.apply(null, arguments)/4294967296; };
let CALIB_N = 0;
{ const pg = ENGINE.playGame; ENGINE.playGame = (H, A, o) => { if(S.rngOn && S.gameKey){ const key = S.gameKey==='c' ? 'c'+(CALIB_N++) : S.gameKey; RNG.seed(h32(S.seed, key, H.abbr, A.abbr)); } return pg(H, A, o); }; }

// ---- values ----
function blend(p, r){ const o={}; for(const k of ['pass','run','dpass','drun','sack']) o[k]=(p[k]||0)+((r[k]||0)-(p[k]||0))*LUCK_W; return o; }
function halfOf(v){ const o={}; for(const k in ZERO) o[k]=(v[k]||0)*0.5; return o; }
function V(c, kind){
  if(!c) return ZERO;
  if(kind!=='real') return c.paper || rookiePaper(c) || ZERO;
  if(c.pick) return c.real || rookieReal(c) || ZERO;
  if(!c.real) return c.paper ? halfOf(c.paper) : ZERO;          // he missed the real season: half of what he'd done
  return c.paper ? blend(c.paper, c.real) : c.real;
}
function vDL(c, kind){ if(!c) return ZERO; if(kind!=='real') return c.paper_dl || ZERO; if(!c.real_dl) return c.paper_dl ? halfOf(c.paper_dl) : ZERO; return c.paper_dl ? blend(c.paper_dl, c.real_dl) : c.real_dl; }

// ---- the market ----
const byId = id => S.pool && S.pool.all[id];
const dlById = id => S.dlPool && S.dlPool.find(c=>c.id===id);
// players already yours (signed, traded for, drafted) never show up as deadline targets
function rosterIds(){ const r=new Set(S.choice?S.choice.adds:[]); if(S.choice&&S.choice.draft) r.add(S.choice.draft); return r; }
function dlOpen(){ const r=rosterIds(); return (S.dlPool||[]).filter(c=>!r.has(c.id)); }
const costOf = c => c ? (c.cost||0) : 0;
function buildPool(){
  const m=S.market, T=S.T, mine=new Set(S.team.keys.map(k=>k.id)), all={}, fa=[], tr=[];
  const ovr = id => (m.ovr||{})[id] ?? null;
  const add = (c, how, list) => { if(!c || all[c.id] || mine.has(c.id)) return; const x={...c, how, ovr:ovr(c.id), cost:(m.cost||{})[c.id] ?? c.cost ?? 0}; all[c.id]=x; list.push(x); };
  m.fa.filter(c=>c.went!==T).forEach(c=>add(c,'fa',fa));
  S.team.slots.forEach(s=>s.cands.filter(c=>c.went!==T).forEach(c=>add({...c, how:'fa'},'fa',fa)));
  m.trade.filter(c=>c.from!==T).forEach(c=>add(c,'trade',tr));
  const order = (a,b)=>GRPS.indexOf(a.grp)-GRPS.indexOf(b.grp) || (b.ovr||0)-(a.ovr||0);
  fa.sort(order); tr.sort(order);
  const tags={}; S.tags=S.tags||{};
  [[fa,'FA'],[tr,'TR']].forEach(([l,p])=>l.forEach(c=>{ tags[p+c.grp]=(tags[p+c.grp]||0)+1; S.tags[c.id]=`${c.grp}-${p==='TR'?'T':''}${tags[p+c.grp]}`; }));
  if(S.team.draft){ const d=S.team.draft; d.cands.map((x,i)=>({x,r:(i*11+5)%d.cands.length})).sort((a,b)=>a.r-b.r).forEach((o,i)=>S.tags[o.x.id]=`${o.x.pos}-${i+1}`); }
  S.pool={all, fa, tr};
  S.dlPool = m.dl.filter(c=>c.from!==T && c.went!==T && !mine.has(c.id)).map(c=>({...c, ovr:ovr(c.id)}));
  S.dlPool.forEach((c,i)=>{ S.tags['dl'+c.id]=`${c.grp}-D${i+1}`; });
}
function picksFor(rounds){ const p={1:1,2:1,3:1,4:1,5:1,6:1,7:1}, used=[]; for(const r of rounds){ let k=r; while(k>=1 && !p[k]) k--; if(k<1) return null; p[k]--; used.push(k); } return {p, used}; }
const tradeRounds = ids => ids.map(byId).filter(c=>c&&c.how==='trade').map(c=>c.round);
function capInfo(){ const room=Math.round(S.sea.cap*CAP_SHARE*10)/10, used=S.choice.adds.reduce((a,id)=>a+costOf(byId(id)),0); return {room, used, left:Math.round((room-used)*10)/10}; }
function canAfford(round){ const s=S.season; return !!picksFor([...tradeRounds(S.choice.adds), ...(s?s.dlSel||[]:[]).map(id=>dlById(id).round), round]); }
const picksLine = p => { const l=Object.entries(p).filter(([k,v])=>v>0).map(([k])=>RNDN[k]); return l.length?l.join(', '):'none left'; };

// ---- choices ----
function realChoice(){ return {adds:[], draft:S.team.draft?S.team.draft.real:null, dl:{acq:S.team.acquired.map(c=>c.id), keep:[], buys:[]}}; }
function myChoice(){ return {adds:S.choice.adds.slice(), draft:S.choice.draft, dl:S.season?S.season.dl:{acq:S.team.acquired.map(c=>c.id), keep:[], buys:[]}}; }
const slotPick = () => null;
function keysOf(grp){ return S.team.keys.filter(k=>k.grp===grp); }
// Each new player replaces the weakest starter at his position, if he's better. Otherwise he's depth and plays when a starter is hurt.
function plan(ch, kind, after, gone){
  const taken=new Set(), out=[], moves=ch.adds.map(id=>({c:byId(id), dl:false})).filter(m=>m.c);
  if(after) (ch.dl.buys||[]).forEach(id=>{ const c=dlById(id); if(c) moves.push({c, dl:true}); });
  // who starts is decided on paper, the way a coach would going in; how he actually plays comes later
  // when everyone involved has a rating, the coach goes by the ratings the player sees on the cards
  const R=id=>(S.market&&S.market.ovr||{})[id];
  moves.forEach(m=>{ const v=vsum(m.dl?vDL(m.c,'paper'):V(m.c,'paper'));
    // who he'd push out: the real starters still in place, plus (at the deadline) your own offseason adds who are starting
    const ks=keysOf(m.c.grp).filter(k=>!taken.has(k.id) && !(gone&&gone.has(k.id))).map(k=>({k, r:R(k.id), v:vsum(k.real)}));
    if(m.dl) out.filter(o=>!o.dl && o.d && o.c.grp===m.c.grp).forEach(o=>ks.push({o, r:R(o.c.id), v:vsum(V(o.c,'paper'))}));
    const byR=m.c.ovr!=null && ks.length && ks.every(x=>x.r!=null);
    ks.sort(byR ? (a,b)=>a.r-b.r : (a,b)=>a.v-b.v); const w=ks[0];
    if(w && (byR ? w.r<m.c.ovr : w.v<v)){
      if(w.k){ taken.add(w.k.id); out.push({...m, d:w.k}); }
      else { out.push({...m, d:w.o.d, over:w.o.c}); w.o.d=null; w.o.benched=true; } }
    else out.push({...m, d:null}); });
  return out;
}
// ---- team fit: scheme and coach, plus whether he'd actually start for you ----
// role: {d: the starter he'd replace, or null} from the same depth logic the season uses. null = unknown (draft picks, the real deadline deals).
function roleOf(c, ctx){
  const mid = ctx==='mid', ch=myChoice();
  if(mid){ if(!dlById(c.id)) return null; const sel=((S.season&&S.season.dlSel)||ch.dl.buys||[]).filter(id=>id!==c.id); ch.dl={...ch.dl, buys:[...sel, c.id]}; }
  else { if(c.pick || !byId(c.id)) return null; ch.adds=ch.adds.filter(id=>id!==c.id); ch.adds.push(c.id); }
  const gone=new Set(), dr=S.team.draft; if(dr && ch.draft && ch.draft!==dr.real) gone.add(dr.real);
  const m=plan(ch,'paper',mid,gone).find(x=>x.c.id===c.id); return m?{d:m.over||m.d}:null;
}
function fitFor(c, ctx, role){
  ctx=ctx||'pre'; const tm=S.team, coach=tm.coach, rate=S.sea.teams[S.T].pass_rate, need=needOf(c.grp, ctx), why=[]; let sc=0;
  if(role===undefined) role=roleOf(c, ctx);
  if(role){ if(role.d){ const r=c.ovr!=null?(S.market.ovr||{})[role.d.id]:null; sc+=1; why.push(`Would start over ${role.d.name}${r!=null?` (rated ${r})`:''}`);
      if(need==='Critical'||need==='High'){ sc+=1; why.push('Fills a big need'); } }
    else { sc-=1; why.push(`Backup: your starting ${c.grp}${keysOf(c.grp).length<2?' rates':'s all rate'} higher`); } }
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
  if(!role && (c.grp!=='QB' || !c.pick)){
    if(need==='Critical'||need==='High'){ sc+=1; why.push(c.pick?'Fills a big need right away':'Steps straight into a starting role'); }
    if(need==='Low'){ sc-=1; why.push('Crowded position, smaller role'); }
  }
  if(c.grp==='QB' && c.pick) why.push('Rookie QB: he starts only if he really did for this team, or if you hand him the job at the deadline');
  const g = sc>=2?'Strong':sc>=0?'OK':'Mixed';
  return [g, why.slice(0,2).join('. ') || 'Nothing stands out either way'];
}
function starterQB(ch){ const p=plan(ch,'paper',false).find(m=>m.c.grp==='QB'&&m.d); return p?p.c:null; }
function currentQBName(){ const q=starterQB(myChoice()); if(q) return q.name; const k=realQBKey(); if(k) return k.name; const nm=S.sea.names[S.T].qb.find(q=>!S.team.draft||q.id!==S.team.draft.real); return nm?nm.n:'your starter'; }
function currentQBVal(kind){ const q=starterQB(myChoice()); if(q) return V(q,kind); const k=realQBKey(); return k?k.real:ZERO; }

// ---- team model ----
function teamFor(i, kind, ch, inj, dlDone){
  const T=S.T, base=S.sea.teams[T], ng=S.team.schedule.length, wk = i<ng ? S.team.schedule[i].week : 99, D=S.sea.deadline_week, real=kind==='real';
  const t={abbr:T, offPass:base.off_pass, offRun:base.off_run, defPass:base.def_pass, defRun:base.def_run, passRate:base.pass_rate, sackOff:base.sack_off, sackDef:base.sack_def};
  if(S.calib){ t.offPass+=S.calib.off; t.defPass+=S.calib.def; t.defRun+=S.calib.def; }
  const gone=new Set(), here=[], managed=new Set(), out=id=>!!(inj&&inj[id]&&inj[id].back>i), val=c=>V(c,kind);
  const rs = S.team.draft && ch.draft ? S.team.draft.cands.find(x=>x.id===ch.draft) : null, rookieStarter = rs && rookieStarted(rs) ? rs : null;
  const rookieShare = rookieStarter ? Math.min(1,((rookieStarter.yline&&rookieStarter.yline.g)||ng)/ng) : 0;
  t.rookieStarterNow = rookieStarter && i >= ng - Math.round(rookieShare*ng) ? rookieStarter : null;
  // draft: your pick in place of the real one
  if(S.team.draft && ch.draft){ const r=draftReal(), c=S.team.draft.cands.find(x=>x.id===ch.draft);
    if(r){ managed.add(r.id); addV(t, r.grp==='QB' ? (r.real||ZERO) : rookieReal(r), -(r.yline?Math.min(1,r.yline.g/ng):1)); if(c&&c.id!==r.id) gone.add(r.id); }
    if(c){ const starter = c.grp==='QB' && rookieStarted(c); here.push({...c, rookie:!starter});
      if(!out(c.id)) addV(t, c.grp==='QB' ? (starter ? (real ? (c.real||ZERO) : {...ZERO, pass:0.03}) : ZERO) : (real?rookieReal(c):rookiePaper(c)), starter && real ? rookieShare : 1); } }
  // deadline: the real deals (you can call them off or keep the player)
  const after = dlDone && wk>D, nAfter=Math.max(1, ng-S.team.schedule.filter(g=>g.week<=D).length);
  S.team.acquired.forEach(c=>{ managed.add(c.id); if(wk>D) addV(t, c.real_dl, -Math.min(1,(c.second_g||0)/nAfter));
    if(ch.dl.acq.includes(c.id)){ if(after){ here.push(c); if(!out(c.id)) addV(t, real?c.real_dl:c.paper_dl, 1); } } else gone.add(c.id); });
  S.team.keeps.forEach(c=>{ managed.add(c.id); if(ch.dl.keep.includes(c.id)&&after){ here.push(c); if(!out(c.id)) addV(t, real?c.real_dl:c.paper_dl, 1); } else if(wk>D) gone.add(c.id); });
  // your signings and trades, then your deadline pickups
  const P=plan(ch, kind, after, gone);
  const bench=new Set(P.filter(m=>!m.d).map(m=>m.c.id));
  P.forEach(m=>{ const c=m.c, v=m.dl?vDL(c,kind):val(c); here.push(c);
    if(m.d){ const d=m.d; managed.add(d.id); gone.add(d.id); addV(t, d.real, -Math.min(1,d.g/ng)); if(!out(c.id)) addV(t, v, 1); else addV(t, d.real, 1); }
    else if(keysOf(c.grp).some(k=>out(k.id) && !gone.has(k.id)) && !out(c.id)) addV(t, v, 1); });
  const rq = ch.dl.startRookie && after ? S.team.draft && S.team.draft.cands.find(x=>x.id===ch.draft) : null;
  if(rq && rq.grp==='QB'){ const vet=currentQBVal(kind), rv = real ? (rq.real||ZERO) : {...ZERO, pass:0.04*Math.max(.4,1-(rq.pick-1)/40)}; addV(t, vet, -1); if(!out(rq.id)) addV(t, rv, 1); t.rookieQB=rq; }
  // scheme fit counts on the field too, and so does filling a real hole
  const lift=(c,b)=>{ if(['DL','LB','DB'].includes(c.grp)) t.defPass-=b; else t.offPass+=b; };
  const roles=new Map(P.map(m=>[m.c.id,{d:m.d}]));
  here.forEach(c=>lift(c, FITV[fitFor(c, c.first?'mid':'pre', roles.get(c.id)||null)[0]]*FIT_X));
  P.forEach(m=>{ if(m.d && !out(m.c.id)) lift(m.c, NEED_B[needOf(m.c.grp, m.dl?'mid':'pre')]||0); });
  // everyone starts healthy: add back what real injuries cost the rest of the roster, then take out today's injuries
  if(real){ S.team.keys.forEach(k=>{ if(managed.has(k.id)||gone.has(k.id)) return; const mm=Math.max(0,1-k.g/ng); addV(t, k.real, mm); if(out(k.id)) addV(t, k.real, -1); }); }
  const nm=S.sea.names[T], ok=x=>!gone.has(x.id)&&!out(x.id);
  const qbAdd = P.find(m=>m.c.grp==='QB'&&m.d&&!out(m.c.id));
  const qbHere = t.rookieQB && !out(t.rookieQB.id) ? t.rookieQB : t.rookieStarterNow && !out(t.rookieStarterNow.id) ? t.rookieStarterNow : qbAdd ? qbAdd.c : null;
  const qbs = nm.qb.filter(ok).filter(q=>!(rookieStarter && !t.rookieStarterNow && q.id===rookieStarter.id));
  t.names = {qb: qbHere ? qbHere.name : (qbs[0] ? qbs[0].n : T+' QB'),
    rb: nm.rb.filter(ok).map(x=>({tag:x.n,w:x.v})), tg: nm.rec.filter(ok).map(x=>({tag:x.n,w:x.v})),
    rush: nm.rush.filter(ok).map(x=>({tag:x.n,w:Math.max(.5,x.v)})), cover: nm.cover.filter(ok).map(x=>({tag:x.n}))};
  here.forEach(c=>{ if(out(c.id)) return; const yl=c.yline||c.second||{}, g=Math.max(1,yl.g||1);
    if(c.grp==='RB') t.names.rb.unshift({tag:c.name, w:Math.max(20,(yl.car||0)/g*17)});
    if(['WR','TE','RB'].includes(c.grp)) t.names.tg.push({tag:c.name, w:Math.max(15,(yl.rec||0)/g*17*1.4)});
    if(['DL','LB'].includes(c.grp)) t.names.rush.push({tag:c.name, w:Math.max(1,(yl.sk||0)/g*17)});
    if(['DB','LB'].includes(c.grp)) t.names.cover.push({tag:c.name});
    if(['DB','LB','DL'].includes(c.grp)) (t.tklr=t.tklr||[]).push(tklRate(c, bench.has(c.id)?.3:1)); });
  if(t.tklr) capTkl(t);
  if(!t.names.rb.length) t.names.rb=[{tag:T+' RB',w:1}]; if(!t.names.tg.length) t.names.tg=[{tag:T+' WR',w:1}];
  if(!qbHere && nm.qb[0] && out(nm.qb[0].id)) t.names.qb = (nm.qb[1]&&nm.qb[1].n) || 'Backup QB';
  t.here=here; t.gone=gone; if(S.season && real) S.season.here=here;
  return t;
}
// The teams you took players from play without them.
function oppTeam(ab, qbOut, excl){
  const t=S.sea.teams[ab], n=S.sea.names[ab], ok=x=>!excl.has(x.id), ng=S.team.schedule.length;
  const qbs=n.qb.filter(ok);
  const o={abbr:ab, offPass:t.off_pass-(qbOut?0.10:0), offRun:t.off_run, defPass:t.def_pass, defRun:t.def_run, passRate:t.pass_rate, sackOff:t.sack_off, sackDef:t.sack_def};
  const ch=excl.ch;
  if(ch){ ch.adds.map(byId).filter(c=>c&&c.yteam===ab&&c.real).forEach(c=>addV(o, c.real, -Math.min(1,((c.yline&&c.yline.g)||0)/ng)));
    if(ch.dl.done){ const nAfter=Math.max(1, ng-D_IDX()); (ch.dl.buys||[]).map(dlById).filter(c=>c&&c.real_dl&&(c.kind==='real'?c.went:c.from)===ab).forEach(c=>addV(o, c.real_dl, -Math.min(1,(c.second_g||0)/nAfter))); } }
  o.names={qb: qbOut ? ((qbs[1]&&qbs[1].n)||ab+' backup QB') : ((qbs[0]&&qbs[0].n)||ab+' QB'),
    rb: n.rb.filter(ok).slice(0,2).map(x=>({tag:x.n,w:x.v})), tg: n.rec.filter(ok).map(x=>({tag:x.n,w:x.v})),
    rush: n.rush.filter(ok).map(x=>({tag:x.n,w:Math.max(.5,x.v)})), cover: n.cover.filter(ok).map(x=>({tag:x.n}))};
  if(!o.names.rb.length) o.names.rb=[{tag:ab+' RB',w:1}]; if(!o.names.tg.length) o.names.tg=[{tag:ab+' WR',w:1}];
  return o;
}
function excluded(ch){ const s=new Set(ch.adds); if(ch.draft && S.team.draft && ch.draft!==S.team.draft.real) s.add(ch.draft);
  if(ch.dl.done) (ch.dl.buys||[]).forEach(id=>s.add(id)); ch.dl.keep.forEach(id=>s.add(id)); s.ch=ch; return s; }
function poTeam(ab, kind, ch, inj){ const rd=S.season&&S.season.po?S.season.po.round:0; S.gameKey='p'+rd;
  return ab===S.T ? teamFor(30+rd, kind, ch, inj, true) : oppTeam(ab, hfloat(S.seed,'poqb',ab,rd)<OPP_QB_OUT, excluded(ch)); }

// ---- the day ----
const DAY = {info:null};
const KEY = () => 'bop_daily_'+DAY.info.day;
function saveState(extra){ try{ const s=S.season, st=JSON.parse(localStorage.getItem(KEY())||'{}');
  Object.assign(st, {adds:S.choice.adds, draft:S.choice.draft, locked:!!S.locked, team:S.T, year:S.year},
    s?{i:s.i, dl:s.dl.done?s.dl:null, po:s.po?s.po.round:null, done:S.mode==='done'||st.done}:{}, extra||{});
  localStorage.setItem(KEY(), JSON.stringify(st)); }catch(e){} }
function loadState(){ try{ return JSON.parse(localStorage.getItem(KEY())||'null'); }catch(e){ return null; } }
function untilReset(){ const ms=Date.parse(DAY.info.nextResetAt)-Date.now(); if(!(ms>0)) return 'soon'; const h=Math.floor(ms/3600000), m=Math.floor(ms%3600000/60000); return h?`${h}h ${m}m`:`${m}m`; }
async function start(){
  const app=$('#app'); app.innerHTML='<div class="box">Loading today\'s team…</div>';
  try{
    const r=await fetch('/api/today',{credentials:'same-origin'}); if(!r.ok) throw new Error('today');
    DAY.info=await r.json(); S.seed=DAY.info.seed>>>0;
    const y=DAY.info.team.season, T=DAY.info.team.abbr;
    const [sea, team, league, market] = await Promise.all([getJSON(`${y}/season.json`), getJSON(`${y}/${T}.json`), getJSON('league.json'), getJSON(`${y}/market.json`)]);
    setupTeam(y, T, sea, team, league, market);
    const st=loadState();
    if(st && st.locked && st.team===T && st.year===y) return resume(st);
    if(DAY.info.result) { S.view='played'; return render(); }
    if(st && st.team===T){ S.choice.adds=(st.adds||[]).filter(byId); S.choice.draft=st.draft||null; }
    render();
  }catch(e){ console.error(e); app.innerHTML='<div class="box">Could not load today\'s team. Try refreshing.</div>'; }
}
function setupTeam(y, T, sea, team, league, market){
  S.league=league; ENGINE.init({...league, league_epa: sea.league_epa});
  S.sea=sea; S.team=team; S.T=T; S.year=y; S.market=market; S.step=0; S.mode=null; S.season=null; S.baseline=null; S.calib=null; S.locked=false; S.tags={};
  S.choice={adds:[], draft:null}; BASE_REC=null; buildBaseRecords(); buildPool();
}
function calibrateDaily(){ calibrate(); S.calib.off-=TRIM; S.calib.def+=TRIM; }
function lockIn(){ S.locked=true; S.rngOn=true; S.gameKey='c'; CALIB_N=0; calibrateDaily(); S.gameKey=null; newSeason(); saveState(); }
function resume(st){
  S.choice.adds=(st.adds||[]).filter(byId); S.choice.draft=st.draft||null; lockIn();
  const s=S.season, ng=S.team.schedule.length;
  while(s.i < Math.min(st.i||0, ng)){ if(s.i===D_IDX() && !s.dl.done){ if(!st.dl) break; applyDeadline(st.dl); } playOne(); }
  if(s.i===D_IDX() && !s.dl.done && st.dl) applyDeadline(st.dl);
  if(st.po!=null){ startPlayoffs(); while(s.po.round < st.po && s.po.alive && s.po.round<4) playRound(); }
  if(st.done) S.mode='done'; else if(s.po) S.mode='playoffs'; else if(s.i===D_IDX() && !s.dl.done) S.mode='deadline'; else S.mode= s.i? 'weekly' : 'signed';
  render();
}

// ---- screens ----
function render(){
  const app=$('#app');
  if(S.mode!=='watch') window.scrollTo(0,0);
  $('#stepLbl').textContent = '';
  if(S.view==='played') return played(app);
  if(S.season){ if(S.locked) saveState(); return season(app); }
  const steps = ['intro', 'market', ...(S.team.draft?['draft']:[]), 'review'];
  const st = steps[S.step];
  if(st==='intro') return intro(app);
  if(st==='market') return market(app);
  if(st==='draft') return draftStep(app, steps);
  return review(app);
}
function navBar(ok, label){ const c=capInfo(), p=picksFor(tradeRounds(S.choice.adds)); return `<div class="bar"><button class="ghost" id="back">Back</button><span class="cap">Cap <b>~$${c.left.toFixed(1)}M</b> · Picks <b>${p?Object.values(p.p).reduce((a,b)=>a+b,0):0}</b></span><button id="next" ${ok?'':'disabled'}>${label||'Next'}</button></div>`; }
function bindNav(){ $('#back').onclick=()=>{ if(S.step>0) S.step--; render(); }; const n=$('#next'); if(n) n.onclick=()=>{ S.step++; saveState(); render(); }; }
function dayLabel(){ const d=new Date(DAY.info.day+'T12:00:00Z'); return d.toLocaleDateString('en-US',{month:'short', day:'numeric', timeZone:'UTC'}); }
function intro(app){
  const tm=S.team, p=tm.prev||{w:0,l:0,t:0,pf:0,pa:0}, y=S.year, c=capInfo();
  app.innerHTML=`<div class="step">Daily challenge · ${dayLabel()} · new team in ${untilReset()}</div><h1>Today you run ${esc(DAY.info.team.name||city(S.T,y))} in ${y}.</h1>
   <p class="muted">Can you do better than they really did? One try. Everyone gets the same team today.</p>
   <div class="box kv"><div><b>${p.w}–${p.l}${p.t?'–'+p.t:''}</b><small>${y-1} record</small></div><div><b>${p.pf}</b><small>Pts for</small></div><div><b>${p.pa}</b><small>Pts against</small></div></div>
   <div class="box note"><b>Head coach:</b> ${esc(tm.coach||'—')}. Every real move the team made stays. You add to it.</div>
   <div class="box"><b>Your calls</b><table style="margin-top:6px">
    <tr><td>Signings and trades</td><td class="r muted">up to ${MAX_ADDS}, from free agents or teams that are selling</td></tr>
    ${tm.draft?`<tr><td>Draft</td><td class="r muted">pick #${tm.draft.pick}</td></tr>`:''}
    <tr><td>Trade deadline</td><td class="r muted">after Week ${S.sea.deadline_week}, up to ${MAX_DL} more deals</td></tr>
    <tr><td>Budget</td><td class="r muted">~$${c.room.toFixed(1)}M of cap room and next year's 7 draft picks</td></tr></table></div>
   ${needsBoard('pre', false)}
   <p class="muted note">Names stay hidden until you lock in. A new player starts only if he's better than who you have at his spot.</p>
   <div class="bar"><a class="ghost btnlink" href="/classic/">Classic game</a><span class="cap">Cap room <b>~$${c.room.toFixed(1)}M</b></span><button id="next">Start</button></div>`;
  $('#next').onclick=()=>{ S.step++; render(); };
}
function filled(grp){ return S.choice.adds.map(byId).some(c=>c&&c.grp===grp); }
function needsMini(){ const ns=needsList('pre').filter(n=>n.level!=='Low').slice(0,5);
  return `<div class="box"><b>Needs</b><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">${ns.map(n=>`<span class="need n-${filled(n.grp)?'Low':n.level}" style="margin:0">${n.grp}: ${filled(n.grp)?'addressed':n.level}</span>`).join('')}</div></div>`; }
// your starters at a position right now: the real ones still in place plus your adds who start (deadline picks not counted until the deal is done)
function startersNow(grp){ const ch=myChoice(), dr=S.team.draft, gone=new Set(); ch.dl={...ch.dl, buys:[]}; if(dr && ch.draft && ch.draft!==dr.real) gone.add(dr.real);
  const P=plan(ch,'paper',false,gone), taken=new Set(P.filter(m=>m.d).map(m=>m.d.id));
  return [...keysOf(grp).filter(k=>!taken.has(k.id)&&!gone.has(k.id)).map(k=>k.id), ...P.filter(m=>m.d&&m.c.grp===grp).map(m=>m.c.id)]; }
function depthLine(grp){ const ks=startersNow(grp).map(id=>(S.market.ovr||{})[id]).filter(x=>x!=null).sort((a,b)=>b-a); return ks.length?`Your ${grp} ratings: ${ks.join(', ')}`:''; }
function candCard(x, sel, offWhy){
  const nl=needOf(x.grp,'pre'), ov=x.ovr!=null?`<span class="badge" title="Best on Paper rating going in">${x.ovr}</span>`:'';
  const price = x.how==='trade' ? `${RNDN[x.round]}-round pick · ~$${costOf(x).toFixed(1)}M` : `~$${costOf(x).toFixed(1)}M est.`;
  const sl = x.seller ? ` · from a ${x.seller.w}–${x.seller.l}${x.seller.t?'–'+x.seller.t:''} team` : '';
  return `<div class="card ${sel?'sel':''} ${offWhy&&!sel?'off':''}" data-id="${esc(x.id)}" tabindex="0" role="button">
    <div class="top"><span class="tag">${S.tags[x.id]}</span><span class="cost">${price}</span></div>
    <div class="who">${ov}${x.age?'Age '+x.age+' · ':''}${esc(x.pos)}${sl}${nl&&nl!=='Low'?` <span class="need n-${nl}">Need: ${nl}</span>`:''}</div>
    <div class="stats">${histTable(histRows(x))}</div>${fitLine(fitFor(x,'pre'))}<div class="muted note">${depthLine(x.grp)}</div>${offWhy&&!sel?`<div class="warn">${offWhy}</div>`:''}</div>`;
}
function market(app){
  const tab=S.mtab||'fa', filt=S.mfilt||'All', list=(tab==='fa'?S.pool.fa:S.pool.tr).filter(c=>filt==='All'||c.grp===filt||S.choice.adds.includes(c.id)), c=capInfo(), n=S.choice.adds.length;
  const show=S.mmore?list:list.slice(0,20);
  const why = x => { if(n>=MAX_ADDS) return `You've made your ${MAX_ADDS} moves`; if(costOf(x)>c.left+1e-9) return 'Not enough cap room'; if(x.how==='trade' && !picksFor([...tradeRounds(S.choice.adds), x.round])) return "You don't have the picks for this"; return null; };
  const mine=S.choice.adds.map(byId);
  app.innerHTML=`<div class="step">${city(S.T,S.year)} · ${S.year} offseason</div><h1>Sign or trade for up to ${MAX_ADDS}.</h1>
   <p class="muted">Free agents changed teams this offseason. Trade targets play for teams coming off a losing year; contenders aren't selling. Prices are estimates.</p>
   ${needsMini()}
   <div class="box"><b>Your moves: ${n} of ${MAX_ADDS}</b>${mine.length?`<table style="margin-top:6px">${mine.map(x=>`<tr><td>${S.tags[x.id]} <span class="muted">${esc(x.pos)}</span></td><td class="r">${x.how==='trade'?RNDN[x.round]+' + ':''}~$${costOf(x).toFixed(1)}M <button class="ghost mini" data-rm="${esc(x.id)}">Remove</button></td></tr>`).join('')}</table>`:'<div class="muted note">None yet. Tap a card to add him.</div>'}
    <div class="muted note">Cap left ~$${c.left.toFixed(1)}M · Picks left: ${(p=>p?picksLine(p.p):'none')(picksFor(tradeRounds(S.choice.adds)))}</div></div>
   <div class="spd"><button class="seg ${tab==='fa'?'on':''}" data-tab="fa">Free agents (${S.pool.fa.length})</button><button class="seg ${tab==='tr'?'on':''}" data-tab="tr">Trade targets (${S.pool.tr.length})</button></div>
   <div class="spd filt" style="margin-top:8px">${['All',...GRPS].map(p=>`<button class="seg ${filt===p?'on':''}" data-f="${p}">${p}</button>`).join('')}</div>
   <div class="cards">${show.map(x=>candCard(x, S.choice.adds.includes(x.id), why(x))).join('')||'<div class="muted note">Nobody here at this position.</div>'}</div>
   ${list.length>show.length?`<button class="ghost" id="more" style="width:100%;margin-top:8px">Show all ${list.length}</button>`:''}
   ${navBar(true, n?'Next: the draft':'Skip to the draft')}`;
  const keep = fn => { const yy=window.scrollY; fn(); render(); window.scrollTo(0,yy); };
  app.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ S.mtab=b.dataset.tab; S.mmore=false; render(); });
  app.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>keep(()=>{ S.mfilt=b.dataset.f; S.mmore=false; }));
  app.querySelectorAll('[data-rm]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); keep(()=>{ S.choice.adds=S.choice.adds.filter(x=>x!==b.dataset.rm); saveState(); }); });
  const more=$('#more'); if(more) more.onclick=()=>keep(()=>{ S.mmore=true; });
  bindCards(app, id=>keep(()=>{ if(S.choice.adds.includes(id)) S.choice.adds=S.choice.adds.filter(x=>x!==id); else S.choice.adds.push(id); saveState(); }));
  bindNav();
}
function review(app){
  const c=capInfo(), p=picksFor(tradeRounds(S.choice.adds));
  app.innerHTML=`<h1>Your offseason</h1><div class="box"><table>
   ${S.choice.adds.map(byId).map(x=>`<tr><td>${x.how==='trade'?'Trade':'Signing'} · ${esc(x.pos)}</td><td class="r">${S.tags[x.id]}</td></tr>`).join('')||'<tr><td>Signings and trades</td><td class="r">None</td></tr>'}
   ${S.team.draft?`<tr><td>Pick #${S.team.draft.pick}</td><td class="r">${S.tags[S.choice.draft]}</td></tr>`:''}
   <tr><td>Cap left</td><td class="r">~$${c.left.toFixed(1)}M</td></tr><tr><td>Picks left for the deadline</td><td class="r">${p?picksLine(p.p):'none'}</td></tr></table></div>
   <p class="muted">Injuries are on. You get one try today: once you lock in, it's final and the season starts.</p>
   <div class="bar"><button class="ghost" id="back">Back</button><button id="lock">Lock it in</button></div>`;
  $('#back').onclick=()=>{ S.step--; render(); };
  $('#lock').onclick=()=>{ $('#lock').disabled=true; $('#lock').textContent='Setting up the season…'; setTimeout(()=>{ lockIn(); S.mode='signed'; render(); }, 30); };
}

// ---- season ----
function newSeason(){
  const p=picksFor(tradeRounds(S.choice.adds));
  S.season={i:0, games:[], inj:{}, injLog:[], dl:{done:false, acq:S.team.acquired.map(c=>c.id), keep:[], buys:[]}, oppOut:S.team.schedule.map((g,i)=>hfloat(S.seed,'qbout',i)<OPP_QB_OUT), po:null, auto:false, picks:p?p.p:{}};
}
function playOne(){
  const s=S.season, i=s.i, g=S.team.schedule[i], ch=myChoice(); S.gameKey='g'+i;
  const D=teamFor(i,'real',ch,s.inj,s.dl.done), O=oppTeam(g.opp, s.oppOut[i], excluded(ch));
  const r = g.home ? ENGINE.playGame(D,O,{neutral:g.neutral}) : ENGINE.playGame(O,D,{neutral:g.neutral});
  const x = boxFrom(i, r, D); x.injuries = rollInjuries(i, r, D, s.inj, s.injLog); x.oppQbOut = s.oppOut[i] ? O.names.qb : null; x.qbName = D.names.qb;
  s.games.push(x); s.i++; return x;
}
function signed(app){
  const y=S.year, rows=S.choice.adds.map(byId).map(c=>{ const d=plan(myChoice(),'paper',false).find(m=>m.c.id===c.id);
    return `<div class="card"><div class="top"><span class="tag">${S.tags[c.id]}</span><span class="cost">${c.how==='trade'?`Traded a ${RNDN[c.round]}`:`~$${costOf(c).toFixed(1)}M`}</span></div><div class="name big2">${esc(c.name)}</div>
     <div class="note">${c.how==='trade'?'Traded from':'Signed from'} ${city(c.from,y)}${c.went&&c.went!==c.from&&c.how==='fa'?` · really signed with ${city(c.went,y)}`:''}</div>
     <div class="note muted">${d&&d.d?`Starts over ${esc(d.d.name)}`:'Depth: plays when a starter is hurt'}</div></div>`; });
  const d=draftPick(), dr=draftReal();
  if(d) rows.push(`<div class="card"><div class="top"><span class="tag">Pick #${S.team.draft.pick}</span><span class="cost">${S.tags[d.id]}${dr&&d.id===dr.id?' · the real pick':''}</span></div><div class="name big2">${esc(d.name)}</div><div class="note">${esc(d.pos)} · ${esc(d.college||'')}</div>${dr&&d.id!==dr.id?`<div class="note muted">The real pick was ${esc(dr.name)}.</div>`:''}</div>`);
  app.innerHTML=`<div class="step">${city(S.T,y)} · ${y} offseason</div><h1>Here's who you got.</h1><p class="muted">Your moves are final. Everyone starts the season healthy.</p>
   <div class="cards reveal">${rows.join('')||'<div class="muted note">You kept the real roster.</div>'}</div>
   <div class="bar"><span></span><button id="wk">Play week by week</button></div>`;
  $('#wk').onclick=()=>{ S.mode='weekly'; render(); };
}
function deadline(app){
  const s=S.season, tm=S.team, y=S.year, filt=s.filt||'All';
  if(!s.dlInit){ s.dlInit=true; s.acqSel=tm.acquired.map(c=>c.id); s.keepSel=[]; s.dlSel=[]; }
  const pool=dlOpen(), groups=['All',...GRPS.filter(g=>pool.some(c=>c.grp===g))], sel=s.dlSel;
  const line=l=>!l?'—':l.att!=null?`${l.cmp}/${l.att}, ${f1(l.yds)} yds, ${l.td} TD, ${l.int} INT`:l.car!=null?`${l.car} car, ${f1(l.ruyds)} yds · ${l.rec} rec, ${f1(l.reyds)} yds`:`${l.tkl} tkl, ${l.sk} sk, ${l.int} INT`;
  const why = c => sel.length>=MAX_DL ? `You've made your ${MAX_DL} deadline deals` : !picksFor([...tradeRounds(S.choice.adds), ...sel.map(id=>dlById(id).round), c.round]) ? "You don't have the picks for this" : null;
  const card=c=>{ const on=sel.includes(c.id), w=why(c), n=needOf(c.grp,'mid'), sr=c.seller;
    return `<div class="card ${on?'sel':''} ${w&&!on?'off':''}" data-id="${esc(c.id)}" tabindex="0" role="button"><div class="top"><span class="tag">${S.tags['dl'+c.id]}</span><span class="cost">${RNDN[c.round]}-round pick</span></div>
    <div class="who">${c.ovr!=null?`<span class="badge">${c.ovr}</span>`:''}${c.age?'Age '+c.age+' · ':''}${esc(c.pos)} · ${c.kind==='real'?'traded at the real deadline':`his team is ${sr.w}–${sr.l}${sr.t?'–'+sr.t:''} and selling`}</div>
    <div class="stats">${histTable([['Season','','',''],...(c.hist||[]).slice(-1).map(h=>[h.yr, h.dnp?'Did not play':h.g+' G', '', '']),[`${y} so far`, c.first?c.first.g+' G':'', line(c.first), '']])}</div>${n?`<div class="note">Need: <span class="need n-${n}">${n}</span></div>`:''}${fitLine(fitFor(c,'mid'))}<div class="muted note">${depthLine(c.grp)}</div>${w&&!on?`<div class="warn">${w}</div>`:''}</div>`; };
  const list=pool.filter(c=>filt==='All'||c.grp===filt||sel.includes(c.id)), p=picksFor([...tradeRounds(S.choice.adds), ...sel.map(id=>dlById(id).round)]);
  app.innerHTML=`<div class="step">Trade deadline · after Week ${S.sea.deadline_week}</div><h1>Deadline day. You're ${recStr(s.games)}.</h1>
   ${injuryReport()}${needsBoard('mid', true)}
   ${draftPick()&&draftPick().grp==='QB'&&!rookieStarted(draftPick())&&draftPick().name!==currentQBName()?`<div class="box"><b>Your rookie quarterback</b><p class="note" style="margin:6px 0 8px">${esc(draftPick().name)} has been on the bench. Hand him the job for the rest of the season?</p>
     <label class="chk"><input type="radio" name="rqb" value="vet" ${!s.startRookie?'checked':''}> Stick with ${esc(currentQBName())}</label>
     <label class="chk" style="margin-top:6px"><input type="radio" name="rqb" value="rookie" ${s.startRookie?'checked':''}> Start ${esc(draftPick().name)}</label></div>`:''}
   ${tm.acquired.length?`<div class="box"><b>Deals your front office really made</b>${tm.acquired.map(c=>`<label class="chk" style="margin-top:8px"><input type="checkbox" data-acq="${esc(c.id)}" ${s.acqSel.includes(c.id)?'checked':''}> Acquire ${esc(c.name)} (${c.pos}) from ${city(c.from,y)}</label>`).join('')}<div class="muted note">Uncheck to call it off.</div></div>`:''}
   ${tm.keeps.length?`<div class="box"><b>Players your front office really traded away</b>${tm.keeps.map(c=>`<label class="chk" style="margin-top:8px"><input type="checkbox" data-keep="${esc(c.id)}" ${!s.keepSel.includes(c.id)?'checked':''}> Trade ${esc(c.name)} (${c.pos}) to ${city(c.went,y)}</label>`).join('')}<div class="muted note">Uncheck to keep him.</div></div>`:''}
   <h2>Make up to ${MAX_DL} deals</h2><p class="muted note">Players who moved at the real ${y} deadline, plus good players on teams that are losing now. Paid in next year's picks: you have ${p?picksLine(p.p):'none'} left.</p>
   <div class="spd filt">${groups.map(g=>`<button class="seg ${filt===g?'on':''}" data-f="${g}">${g}</button>`).join('')}</div>
   <div class="cards">${list.map(card).join('')||'<div class="muted note">Nobody at this position.</div>'}</div>
   <div class="bar"><button class="ghost" id="pat">${sel.length?'Clear my deals':'Stand pat'}</button><button id="go">Done</button></div>`;
  const keep = fn => { const yy=window.scrollY; fn(); render(); window.scrollTo(0,yy); };
  app.querySelectorAll('[name=rqb]').forEach(r=>r.onchange=()=>{ s.startRookie = r.value==='rookie' && r.checked; });
  app.querySelectorAll('[data-acq]').forEach(b=>b.onchange=()=>{ const id=b.dataset.acq; s.acqSel=b.checked?[...s.acqSel,id]:s.acqSel.filter(x=>x!==id); });
  app.querySelectorAll('[data-keep]').forEach(b=>b.onchange=()=>{ const id=b.dataset.keep; s.keepSel=!b.checked?[...s.keepSel,id]:s.keepSel.filter(x=>x!==id); });
  app.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>keep(()=>{ s.filt=b.dataset.f; }));
  bindCards(app, id=>keep(()=>{ s.dlSel = sel.includes(id) ? sel.filter(x=>x!==id) : [...sel, id]; }));
  $('#pat').onclick=()=>{ if(sel.length){ s.dlSel=[]; render(); } else finishDeadline(); }; $('#go').onclick=finishDeadline;
}
function applyDeadline(dl){ const s=S.season, tm=S.team, y=S.year; s.dl={done:true, acq:dl.acq||[], keep:dl.keep||[], buys:(dl.buys||[]).filter(id=>dlById(id)&&!rosterIds().has(id)), startRookie:!!dl.startRookie}; s.startRookie=s.dl.startRookie;
  const p=picksFor([...tradeRounds(S.choice.adds), ...s.dl.buys.map(id=>dlById(id).round)]); if(p) s.picks=p.p;
  const bits=[]; s.dl.buys.map(dlById).forEach(c=>bits.push(`You acquired <b>${esc(c.name)}</b> (${c.pos}) from ${city(c.from,y)} for a ${RNDN[c.round]}-round pick.`));
  tm.acquired.filter(a=>!s.dl.acq.includes(a.id)).forEach(a=>bits.push(`You called off the real trade for ${esc(a.name)}.`));
  tm.keeps.filter(a=>s.dl.keep.includes(a.id)).forEach(a=>bits.push(`You kept ${esc(a.name)} instead of trading him.`));
  if(s.dl.startRookie) bits.push(`${esc(draftPick().name)} takes over at quarterback.`);
  s.dealNote=bits.join(' '); }
function finishDeadline(){ const s=S.season;
  applyDeadline({acq:s.acqSel, keep:s.keepSel, buys:s.dlSel||[], startRookie:!!s.startRookie});
  saveState(); if(s.auto) return advance(); if(s.pendingSkip){ const v=s.pendingSkip; s.pendingSkip=null; return skipTo(v); } S.mode='weekly'; render(); }

// ---- result ----
function poCode(po){ if(!po||!po.seed) return 0; if(po.champ===S.T) return 5; const l=po.mine[po.mine.length-1]; if(!l) return 1; return 1+ROUNDS.indexOf(l.round); }
async function postResult(){
  const st=loadState()||{}; const s=S.season, reg=s.games, w=reg.filter(x=>x.a>x.b).length, t=reg.filter(x=>x.a===x.b).length;
  const body={day:DAY.info.day, wins:w, losses:reg.length-w-t, ties:t, po:poCode(s.po), pf:reg.reduce((a,x)=>a+x.a,0), pa:reg.reduce((a,x)=>a+x.b,0),
    adds:S.choice.adds, draft:S.choice.draft, dl:s.dl.buys, kept:s.dl.keep, calledOff:S.team.acquired.map(c=>c.id).filter(id=>!s.dl.acq.includes(id))};
  try{ const r=await fetch('/api/finish',{method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); const j=await r.json(); if(j.result){ saveState({posted:true, server:j.result}); return j.result; } }catch(e){}
  return st.server||null;
}
function resultBox(res){
  if(!res) return `<div class="box"><b>Today's ranking</b><div class="muted note">Couldn't reach the server to rank your season. Your result is saved on this phone.</div></div>`;
  const rk=res.ranking||{}, sim=res.similar, y=S.year||res.team.season;
  return `<div class="box deal"><b>${rk.players>1&&rk.betterThanPct!=null?`Better than ${rk.betterThanPct}% of today's ${rk.players} GMs`:'One of the first GMs today'}</b>
    <div class="note">${rk.averageWins!=null?`Today's average: ${rk.averageWins} wins.`:''}${res.saved===false?' Your season couldn\'t be saved for the rankings.':''}</div>
    ${sim?`<div class="note" style="margin-top:6px">Your season looks like the <b>${sim.season} ${esc(sim.name)}</b> (${sim.record}${sim.coach?', '+esc(sim.coach):''}), who ${esc(sim.playoffs||'missed the playoffs').replace(/^[A-Z]/,m=>m.toLowerCase())}.</div>`:''}
    <div class="muted note" style="margin-top:6px">A new team arrives in ${untilReset()}.</div></div>`;
}
function played(app){ const r=DAY.info.result, tm=r.team;
  app.innerHTML=`<div class="step">Daily challenge · ${dayLabel()}</div><h1>You've played today: ${r.record}.</h1>
   <p>${esc(r.playoffText||'')}${r.playoffText?'. ':''}The real ${esc(tm.name)} went ${tm.real.wins}–${tm.real.losses}${tm.real.ties?'–'+tm.real.ties:''} in ${tm.season}.</p>${resultBox(r)}${adSpot()}
   <div class="bar"><span></span><a class="btnlink" href="/classic/">Play the classic game</a></div>`; fillAds(); }
function summary(app){
  const s=S.season, y=S.year, tm=S.team, reg=s.games, pf=reg.reduce((a,x)=>a+x.a,0), pa=reg.reduce((a,x)=>a+x.b,0), rr=tm.record;
  saveState({done:true});
  const totals={}; reg.forEach(x=>x.mine.forEach(m=>{ const t=totals[m.name]||(totals[m.name]={name:m.name,grp:m.grp,s:{att:0,cmp:0,pyds:0,ptd:0,int:0,car:0,ryds:0,rtd:0,rec:0,reyds:0,retd:0,dsk:0,dint:0,dtkl:0}}); for(const k in t.s) t.s[k]+=m.s[k]||0; }));
  const moves=S.choice.adds.map(byId).map(c=>({c, how:`${c.how==='trade'?'Trade':'Signing'} (${S.tags[c.id]})`}));
  const d=draftPick(); if(d) moves.push({c:d, how:`Pick #${tm.draft.pick} (${S.tags[d.id]})`, rookie:true});
  s.dl.buys.map(dlById).forEach(c=>moves.push({c, how:'Deadline trade', dl:true}));
  tm.keeps.filter(c=>s.dl.keep.includes(c.id)).forEach(c=>moves.push({c, how:'Kept at the deadline', dl:true}));
  const realLine=(m)=>{ const c=m.c, l=m.dl?c.second:c.yline; if(!l) return `In real life he barely played in ${y}.`;
    const team=m.dl?(c.went||c.from):(c.yteam||c.went); const st=l.att!=null?`${f1(l.yds)} yds, ${l.td} TD, ${l.int} INT`:l.car!=null?`${l.car} car, ${f1(l.ruyds)} yds, ${l.rec} rec, ${f1(l.reyds)} yds, ${l.rutd+l.retd} TD`:`${l.tkl} tkl, ${l.sk} sacks, ${l.int} INT`;
    return `Real ${y}${m.dl?' after the deadline':''}${team?` with ${city(team,y)}`:''}: ${st} in ${l.g} games.`; };
  app.innerHTML=`<div class="step">Daily challenge · ${city(S.T,y)} · ${y}</div><h1>Your season: ${recStr(reg)}</h1>
   <p><b>${poResult(s.po)}.</b> ${pf} points for, ${pa} against. The real ${city(S.T,y)} went <b>${rr.w}–${rr.l}${rr.t?'–'+rr.t:''}</b> (${rr.pf}–${rr.pa}) and ${realPostseason()}.</p>
   ${beatBox(reg, rr, city(S.T,y))}
   <div id="rank"><div class="box"><b>Ranking your season against today's GMs…</b></div></div>
   ${s.po&&s.po.mine.length?`<div class="box"><b>Playoffs</b><table style="margin-top:6px">${s.po.mine.map(x=>`<tr><td>${x.round} · ${x.home||x.pm&&x.pm.neutral?'vs':'@'} ${city(x.opp,y)}</td><td class="r"><span class="${x.a>x.b?'W':'L'}">${x.a>x.b?'W':'L'}</span> ${x.a}–${x.b}</td></tr>`).join('')}</table></div>`:''}
   <div id="dist"><div class="box"><b>Was it skill or luck? Replaying your roster ${NS} more times…</b><div class="muted note">Takes a few seconds.</div></div></div>
   <h2>Your moves</h2><div class="cards reveal">${moves.map(m=>{ const t=totals[m.c.name]; return `<div class="card"><div class="top"><span class="tag">${m.how}</span></div><div class="name big2">${esc(m.c.name)}</div>
     <div class="note"><b>Your season:</b> ${t?mineLine(t):'No stats'}</div><div class="note muted">${realLine(m)}</div></div>`; }).join('')||'<div class="muted note">You stood pat all year.</div>'}</div>
   <div class="box"><table><tr><td>Injuries</td><td class="r">${s.injLog.length}${s.injLog.filter(j=>j.dur>=4).length?' · major: '+s.injLog.filter(j=>j.dur>=4).slice(0,3).map(j=>esc(j.name)+' ('+j.what+')').join(', '):''}</td></tr></table></div>
   ${adSpot()}
   <h2>Game by game</h2>${reg.map(x=>gameCard(x,false)).join('')}
   <div class="bar"><span class="cap">New team in ${untilReset()}</span><a class="btnlink" href="/classic/">Play the classic game</a></div>`;
  fillAds();
  const st=loadState()||{};
  (st.posted && st.server ? Promise.resolve(st.server) : postResult()).then(res=>{ const el=$('#rank'); if(el) el.innerHTML=resultBox(res); });
  // replays use fresh randomness, so they show the range of outcomes, not today's draw
  S.rngOn=false; S.gameKey=null; RNG.free();
  const c=myChoice(), real=realChoice();
  const after=b=>distribution('real',c,NS,rd=>distribution('paper',c,Math.round(NS/2),pp=>drawDist(rd,pp,b)));
  setTimeout(()=>{ if(S.baseline) after(S.baseline); else distribution('real',real,NS,b=>{ S.baseline=b; after(b); }); }, 50);
}

window.addEventListener('error', e=>{ const a=$('#app'); if(a && !a.innerHTML.trim()) a.innerHTML='<div class="box">Something went wrong loading this page. Try refreshing.</div>'; });
{ const a=document.querySelector('[data-nav="daily"]'); if(a) a.classList.add('on'); }
if(window.__BOP_TEST) window.__BOP_TEST({S, setupTeam, teamFor, plan, fastSeason, calibrate:calibrateDaily, newSeason, playOne, myChoice, realChoice, byId, dlById, picksFor, capInfo, tradeRounds, needsList, fitFor, FITV, vsum, V, keysOf, render, finishDeadline, applyDeadline, startPlayoffs, playRound, D_IDX, lockIn});
else start();
