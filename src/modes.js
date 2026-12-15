// ---- Survivor and 3-Year modes. Injected into the classic game's block by build.py (modes/index.html). ----
// Survivor: a random team-season each round. Beat the real team's record to survive; one miss ends the run.
// 3-Year: one team, three straight seasons. Moves you make carry into the next seasons.
const MODE_KEY = /3-year/.test(location.pathname) || location.hash==='#3-year' ? '3year' : 'survivor';
const MODE_NAME = MODE_KEY==='3year' ? '3-Year' : 'Survivor';
const RUN_KEY = 'bop_run_'+MODE_KEY;
const RNGM=(function(){ const nat=Math.random; let cur=nat;
  function mb(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  Math.random=function(){ return cur(); };
  return {seed:s=>{ cur=mb(s>>>0); }, free:()=>{ cur=nat; }, nat}; })();
function mh(){ const s=Array.prototype.join.call(arguments,'|'); let h=2166136261>>>0; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; }
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'r'+Date.now().toString(36)+Math.floor(RNGM.nat()*1e9).toString(36));
function getRun(){ try{ return JSON.parse(localStorage.getItem(RUN_KEY)||'null'); }catch(e){ return null; } }
function putRun(r){ try{ localStorage.setItem(RUN_KEY, JSON.stringify(r)); }catch(e){} }
function nick(){ try{ return localStorage.getItem('bop_nick')||''; }catch(e){ return ''; } }
const recTxt = s => `${s.w}–${s.l}${s.t?'–'+s.t:''}`;
const wpct = (w,l,t) => (w+t/2)/Math.max(1,w+l+t);
const PLAYERS = {};
async function players(y){ if(!PLAYERS[y]) PLAYERS[y]=getJSON(`${y}/players.json`).catch(()=>({})); return PLAYERS[y]; }

// ---- carryover (3-Year) ----
// mine: players you have that the real team didn't; notMine: real moves you passed on. Both build up across the run.
function movesOf(){ const s=S.season, tm=S.team, mine=[], notMine=[];
  tm.slots.forEach((sl,k)=>{ const id=S.choice.slots[k]; if(id!==sl.real){ notMine.push(sl.real); if(id&&id!=='none') mine.push(id); } });
  if(tm.draft && S.choice.draft && S.choice.draft!==tm.draft.real){ mine.push(S.choice.draft); notMine.push(tm.draft.real); }
  tm.acquired.forEach(c=>{ if(!s.dl.acq.includes(c.id)) notMine.push(c.id); });
  tm.keeps.forEach(c=>{ if(s.dl.keep.includes(c.id)) mine.push(c.id); });
  if(s.dl.buy) mine.push(s.dl.buy);
  return {mine, notMine}; }
function mergeMoves(run, mv){ const a=new Set(run.mine||[]), b=new Set(run.notMine||[]);
  mv.mine.forEach(id=>{ if(b.has(id)) b.delete(id); else a.add(id); }); mv.notMine.forEach(id=>{ if(a.has(id)) a.delete(id); else b.add(id); });
  run.mine=[...a]; run.notMine=[...b]; }
const pv = p => p ? {pass:p[2], run:p[3], dpass:p[4], drun:p[5], sack:p[6]} : null;
async function buildCarry(run, y, T, ng){ const P=await players(y), Q=await players(y-1), out=[];
  (run.mine||[]).forEach(id=>{ const p=P[id]; if(!p || p[0]===T) return; out.push({id, sign:1, real:pv(p), paper:pv(Q[id])||pv(p), c:{id, name:p[8], grp:p[7], carried:true}}); });
  (run.notMine||[]).forEach(id=>{ const p=P[id]; if(!p || p[0]!==T) return; out.push({id, sign:-1, share:Math.min(1,p[1]/ng), real:pv(p), paper:pv(Q[id])||pv(p), c:{id, name:p[8], grp:p[7]}}); });
  return out; }
let CARRY=[];

// ---- screens ----
function boardHtml(b){ if(!b) return `<div class="box"><b>Leaderboard</b><div class="muted note">Couldn't load the leaderboard.</div></div>`;
  const unit = MODE_KEY==='3year' ? (v=>`${v>0?'+':''}${v} W`) : (v=>`${v} ${v===1?'season':'seasons'}`);
  return `<div class="box"><b>Leaderboard</b>${b.top&&b.top.length?`<table style="margin-top:6px">${b.top.map((r,i)=>`<tr><td>${i+1}. ${esc(r.nickname)}<div class="muted note">${esc(r.detail||'')}</div></td><td class="r"><b>${unit(r.score)}</b></td></tr>`).join('')}</table>`:'<div class="muted note">No runs yet. Be the first.</div>'}
   ${b.me?`<div class="note" style="margin-top:6px">Your best: <b>${unit(b.me.score)}</b>, #${b.me.rank} of ${b.total}.</div>`:''}</div>`; }
async function board(){ try{ const r=await fetch('/api/board?mode='+MODE_KEY,{credentials:'same-origin'}); if(!r.ok) return null; return await r.json(); }catch(e){ return null; } }
function modeHome(){ RNGM.free(); S.season=null; S.view='mode'; const app=$('#app'), run=getRun(); window.scrollTo(0,0);
  const live = run && !run.over && run.cur;
  const rules = MODE_KEY==='3year'
    ? `<p>One team, three straight seasons. The players you add stay on your roster, and the real moves you pass on stay gone, so every call echoes into the next two years. Beat the real team's three-year win total.</p>`
    : `<p>You get a random team-season. Make your moves and play it out. Win more games than the real team did and you survive to a new random team. Fall short once and the run is over.</p>`;
  const prog = live ? (MODE_KEY==='3year'
      ? `<div class="box"><b>Run in progress: ${city(run.T,run.y0)}, ${run.y0}–${run.y0+2}</b><div class="note">Season ${run.seasons.length+1} of 3${run.seasons.length?' · so far '+run.seasons.map(recTxt).join(', '):''}.</div></div>`
      : `<div class="box"><b>Run in progress: ${run.seasons.length} ${run.seasons.length===1?'season':'seasons'} survived</b><div class="note">Up next: ${city(run.cur.T,run.cur.y)} in ${run.cur.y}.</div></div>`) : '';
  app.innerHTML=`<div class="step">${MODE_NAME}</div><h1>${MODE_KEY==='3year'?'Three years to build it.':'Beat history or go home.'}</h1>${rules}${prog}
   <div class="bar"><span></span>${live?`<button class="ghost" id="fresh">New run</button><button id="go">Continue</button>`:`<button id="go">Start a run</button>`}</div>
   <div id="board"><div class="box"><b>Leaderboard</b><div class="muted note">Loading…</div></div></div>`;
  $('#go').onclick=()=> live ? playCur() : startRun();
  const f=$('#fresh'); if(f) f.onclick=()=>{ if(confirmNew()) startRun(); };
  board().then(b=>{ const el=$('#board'); if(el) el.innerHTML=boardHtml(b); });
}
function confirmNew(){ const b=$('#fresh'); if(b.dataset.sure) return true; b.dataset.sure='1'; b.textContent='Tap again to end this run'; return false; }
async function startRun(){
  if(!S.idx) S.idx=await getJSON('index.json');
  const ys=Object.keys(S.idx.years).map(Number), r=()=>RNGM.nat(), run={id:uuid(), seasons:[], mine:[], notMine:[], over:false};
  if(MODE_KEY==='3year'){ const ok=ys.filter(y=>S.idx.years[y+2]); run.y0=ok[Math.floor(r()*ok.length)]; const ts=Object.keys(S.idx.years[run.y0]); run.T=ts[Math.floor(r()*ts.length)]; run.cur={y:run.y0, T:run.T}; }
  else run.cur=nextSurvivor(run);
  putRun(run); return playCur();
}
function nextSurvivor(run){ const ys=Object.keys(S.idx.years).map(Number), seen=new Set(run.seasons.map(s=>s.y+s.T));
  for(let k=0;k<50;k++){ const y=ys[Math.floor(RNGM.nat()*ys.length)], ts=Object.keys(S.idx.years[y]), T=ts[Math.floor(RNGM.nat()*ts.length)]; if(!seen.has(y+T)) return {y, T}; }
  return {y:ys[0], T:'DEN'}; }
async function advanceRun(r){ if(MODE_KEY==='3year') r.cur={y:r.cur.y+1, T:r.T}; else { if(!S.idx) S.idx=await getJSON('index.json'); r.cur=nextSurvivor(r); } putRun(r); }
async function playCur(){ const run=getRun(); if(!run||!run.cur) return modeHome();
  if(!S.idx) S.idx=await getJSON('index.json');
  if(run.cur.done){ if(run.over) return modeHome(); await advanceRun(run); }
  CARRY = MODE_KEY==='3year' && run.seasons.length ? await buildCarry(run, run.cur.y, run.cur.T, 17) : [];
  RNGM.seed(mh(run.id, run.seasons.length));
  await load(run.cur.y, run.cur.T, false);
  if(CARRY.length){ const ng=S.team.schedule.length; CARRY.forEach(x=>{ if(x.sign<0) x.share=Math.min(1,x.share*17/ng); }); }
}
function carryBox(){ if(!CARRY.length) return '';
  const ins=CARRY.filter(x=>x.sign>0), outs=CARRY.filter(x=>x.sign<0);
  return `<div class="box"><b>Carried over from your earlier seasons</b>${ins.length?`<div class="note">Still with you: ${ins.map(x=>esc(x.c.name)+' ('+x.c.grp+')').join(', ')}</div>`:''}${outs.length?`<div class="note">Not on your team: ${outs.map(x=>esc(x.c.name)+' ('+x.c.grp+')').join(', ')}</div>`:''}</div>`; }

// what the season adds to the run, then the next step
function onSummary(app){
  RNGM.free();
  const run=getRun(); if(!run||!run.cur||run.cur.y!==S.year||run.cur.T!==S.T) return;
  const reg=S.season.games, w=reg.filter(x=>x.a>x.b).length, t=reg.filter(x=>x.a===x.b).length, rr=S.team.record;
  if(!run.cur.done){ const po=S.season.po; run.seasons.push({y:S.year, T:S.T, w, l:reg.length-w-t, t, rw:rr.w, rl:rr.l, rt:rr.t, po:poResult(po)});
    if(MODE_KEY==='3year') mergeMoves(run, movesOf());
    run.cur.done=true;
    if(MODE_KEY==='survivor' && !(wpct(w,reg.length-w-t,t) > wpct(rr.w,rr.l,rr.t))) run.over=true;
    if(MODE_KEY==='3year' && run.seasons.length>=3) run.over=true;
    putRun(run); }
  const last=run.seasons[run.seasons.length-1], bars=app.querySelectorAll('.bar'), bar=bars[bars.length-1], box=document.createElement('div');
  let html='';
  if(MODE_KEY==='survivor'){ const n=run.seasons.length-(run.over?1:0);
    html = run.over ? `<div class="box deal"><b>Run over. You went ${recTxt(last)}; the real team went ${last.rw}–${last.rl}${last.rt?'–'+last.rt:''}.</b><div class="note">You survived <b>${n}</b> ${n===1?'season':'seasons'}.</div></div>`
                    : `<div class="box deal"><b>You survived! ${recTxt(last)} beats the real ${last.rw}–${last.rl}${last.rt?'–'+last.rt:''}.</b><div class="note">Streak: <b>${n}</b>. Next up is another random team.</div></div>`;
  } else { const yw=run.seasons.reduce((a,s)=>a+s.w+s.t/2,0), rw=run.seasons.reduce((a,s)=>a+s.rw+s.rt/2,0), d=yw-rw;
    html = `<div class="box deal"><b>${run.over?'Three years done.':`Year ${run.seasons.length} of 3 done.`} ${yw} wins to the real team's ${rw} (${d>0?'+':''}${d}).</b><div class="note">${run.seasons.map(s=>`${s.y}: ${recTxt(s)} (real ${s.rw}–${s.rl}${s.rt?'–'+s.rt:''})`).join(' · ')}</div>${run.over?'':`<div class="note">Your moves carry into ${run.cur.y+1}.</div>`}</div>`; }
  if(run.over) html += `<div class="box"><b>Put your run on the leaderboard</b><div class="note muted">Pick a nickname. No account needed.</div>
     <div style="display:flex;gap:8px;margin-top:8px"><input id="nick" maxlength="20" placeholder="Nickname" value="${esc(nick())}" style="flex:1;min-width:0;font-size:16px;padding:10px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink)"><button id="post">${run.posted?'Update':'Submit'}</button></div><div id="postMsg" class="note"></div></div>`;
  box.innerHTML=html; app.querySelector('h1').insertAdjacentElement('afterend', box);
  if(bar) bar.innerHTML = run.over ? `<a class="btnlink ghost" href="/${MODE_KEY==='3year'?'3-year':'survivor'}">Leaderboard</a><button id="newrun">New run</button>`
    : `<span></span><button id="nextS">${MODE_KEY==='3year'?`Play ${run.cur.y+1}`:'Next team'}</button>`;
  const nx=$('#nextS'); if(nx) nx.onclick=()=>playCur();
  const nr=$('#newrun'); if(nr) nr.onclick=()=>startRun();
  const pb=$('#post'); if(pb) pb.onclick=async()=>{ const nm=$('#nick').value.trim(); if(!nm){ $('#postMsg').textContent='Add a nickname first.'; return; }
    try{ localStorage.setItem('bop_nick', nm); }catch(e){}
    pb.disabled=true; const r=getRun();
    try{ const res=await fetch('/api/run',{method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({mode:MODE_KEY, runId:r.id, nickname:nm, seasons:r.seasons.map(s=>({y:s.y, T:s.T, w:s.w, l:s.l, t:s.t}))})});
      const j=await res.json(); if(!res.ok){ const er=new Error(j.error||'error'); er.shown=res.status===400&&!!j.error; throw er; } r.posted=true; putRun(r);
      $('#postMsg').innerHTML=`Saved. You're <b>#${j.rank}</b> of ${j.total}.`; pb.textContent='Update'; }
    catch(e){ $('#postMsg').textContent= e.shown ? e.message : "Couldn't save it right now. Try again in a minute."; }
    pb.disabled=false; };
}

window.BOP_MODE = {
  home: modeHome,
  label: () => { const run=getRun(); if(!run) return MODE_NAME; return MODE_KEY==='3year' ? `3-Year · season ${run.seasons.length+(run.cur&&run.cur.done?0:1)} of 3` : `Survivor · streak ${run.seasons.length-(run.over?1:0)}`; },
  carry: ch => CARRY.filter(x=> x.sign<0 || !(ch.slots||[]).includes(x.id) && ch.draft!==x.id && !(ch.dl&&ch.dl.buy===x.id)),
  carried: () => CARRY.filter(x=>x.sign>0).map(x=>x.id),
  introExtra: carryBox,
  summary: onSummary,
};
{ const a=document.querySelector(`[data-nav="${MODE_KEY==='3year'?'3year':'survivor'}"]`); if(a) a.classList.add('on'); }
modeHome();
