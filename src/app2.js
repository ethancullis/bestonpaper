{
// DATA is injected above this block by build step (nflverse pipeline output). ENGINE is the play-by-play engine.
ENGINE.init(DATA.league);
const P = DATA.players, T = DATA.teams, CAP = 40;
const STAFF = {
  off:'New head coach from a Super Bowl-caliber passing offense: outside-zone runs, play-action, bootlegs, QB under center.',
  def:'New coordinator: 3-4 front with two-high safeties. Edge rushers rush standing up as outside linebackers.'
};
const CITY = {SEA:'Seattle',HOU:'Houston',SF:'San Francisco',LV:'Las Vegas',IND:'Indianapolis',LAC:'LA Chargers',NYJ:'NY Jets',JAX:'Jacksonville',TEN:'Tennessee',CAR:'Carolina',BAL:'Baltimore',KC:'Kansas City',ARI:'Arizona',LA:'LA Rams'};
const SCOUT = {SEA:'New QB, physical run game',HOU:'Rebuilding roster',SF:'The league\'s best defense',LV:'Explosive passing attack',IND:'Struggling offense, sturdy front',LAC:'Strong-armed QB, banged-up roster',NYJ:'Young, ferocious defense',JAX:'Young QB breaking out (in London)',TEN:'Bruising run game',CAR:'QB carousel, decent defense',BAL:'Dual-threat QB, physical defense',KC:'The league\'s best offense',ARI:'Starting QB out for the year',LA:'Defending champs, injury-ravaged'};

// ---- choices: costs, fit, paper/real modelling inputs ----
const QBS = [
 {id:'lock', tag:'QB-A', who:'Age 25 · your incumbent backup', cap:1.5, cost:'No cost', picks:true, keepVets:true,
  fit:['OK','Big arm and can move, but turnovers have followed him in every season he started.'], after:'Was sent to Seattle in the real trade. Did not play a snap in 2022.'},
 {id:'teddy', tag:'QB-B', who:'Age 29 · your 2021 starter, now a free agent', cap:6.5, cost:'1-yr deal, ~$6.5M', picks:true, keepVets:true,
  fit:['OK','Accurate and careful. Rarely pushes the ball downfield off play-action.'], after:'Signed with Miami as a backup. 2022: 683 yds, 4 TD, 4 INT in limited action.'},
 {id:'baker', tag:'QB-C', who:'Age 27 · trade target, his team wants out', cap:15, cost:'Trade: a conditional 5th-round pick', picks:true, keepVets:true,
  fit:['Strong','His best year came in this exact system: outside zone, play-action, bootlegs.'], after:'Traded to Carolina, later released and claimed by the Rams. 2022: 2,163 yds, 10 TD, 8 INT.'},
 {id:'watson', tag:'QB-D', who:'Age 26 · trade target, sat out all of 2021', cap:10, cost:'Trade: three 1st-rounders (incl. #9) + mid picks. 5 yrs, $230M fully guaranteed', picks:false, keepVets:true,
  fit:['Strong','Elite arm and creator on the move. Bootlegs suit him.'], flag:'Faces possible league discipline.', after:'Traded to Cleveland. Suspended 11 games. 2022: 6 games, 1,102 yds, 7 TD, 5 INT.'},
 {id:'wilson', tag:'QB-E', who:'Age 33 · trade target, his team is listening', cap:24, cost:'Trade: #9, #40, 5th + 2023 1st & 2nd + your backup QB, starting TE and a starting DL', picks:false, keepVets:false,
  fit:['Strong','Elite deep ball off play-action, and he ran a similar run-first scheme last year. Much of his best work comes off-script.'], after:'The real move. Signed a 5-yr, $245M extension before Week 1. 2022: 3,524 yds, 16 TD, 11 INT, 84.4 rtg.'},
];
const EDGES = [
 {id:'gregory', tag:'EDGE-1', who:'Age 29 · free agent', cap:14, cost:'5 yrs, $70M', fit:['Mixed','Played hand-in-the-dirt end in a 4-3. Would convert to standing outside linebacker.'], after:'The real signing. 2022: 6 games, 2 sacks (knee injury).'},
 {id:'reddick', tag:'EDGE-2', who:'Age 27 · free agent', cap:15, cost:'3 yrs, $45M', fit:['Strong','Breakout came once he moved to a stand-up edge role.'], after:'Signed with Philadelphia. 2022: 16 sacks, Pro Bowl, played in the Super Bowl.'},
 {id:'von', tag:'EDGE-3', who:'Age 33 · free agent, just won a title', cap:20, cost:'6 yrs, $120M', fit:['Strong','Career 3-4 outside linebacker. Your new coordinator coached him last year.'], after:'Signed with Buffalo. 2022: 8 sacks in 11 games before tearing his ACL.'},
 {id:'zadarius', tag:'EDGE-4', who:'Age 29 · free agent, coming off back surgery', cap:14, cost:'3 yrs, $42M', fit:['Strong','Stand-up 3-4 outside linebacker his whole career.'], after:'Signed with Minnesota. 2022: 10 sacks, Pro Bowl.'},
 {id:'chandler', tag:'EDGE-5', who:'Age 32 · free agent', cap:17, cost:'3 yrs, $51M', fit:['Strong','Long-time 3-4 outside linebacker.'], after:'Signed with Las Vegas. 2022: 4.5 sacks.'},
 {id:'none', tag:'PASS', who:'Keep the cap space', cap:0, cost:'No signing', fit:null, after:''},
];
// college lines are typed in (nflverse has no college stats); combine + NFL lines come from the pipeline
const DRAFT = [
 {id:'gw', tag:'WR-1', pos:'WR', college:[['2020','43 rec','723 yds','6 TD'],['2021','70 rec','1,058 yds','12 TD']], fit:['Strong','Separates on every route. Plays outside or in the slot.'], after:'Went #10 to the Jets. 2022: 83 rec, 1,103 yds, Offensive Rookie of the Year.'},
 {id:'olave', tag:'WR-2', pos:'WR', college:[['2020','50 rec','729 yds','7 TD'],['2021','65 rec','936 yds','13 TD']], fit:['Strong','Polished route runner and a deep threat off play-action.'], after:'Went #11 to New Orleans. 2022: 72 rec, 1,042 yds.'},
 {id:'jw', tag:'WR-3', pos:'WR', note:'Torn ACL in January', college:[['2020','9 rec','154 yds','2 TD'],['2021','79 rec','1,572 yds','15 TD']], fit:['Strong','Game-breaking speed, if healthy. May miss half his rookie year.'], after:'Went #12 to Detroit. Missed most of 2022 recovering: 1 catch.'},
 {id:'cross', tag:'OT-1', pos:'RT', college:[['2021','Starting LT · pass-heavy offense']], fit:['OK','Polished pass protector. Run blocking in a zone scheme needs work.'], after:'Taken at #9 by Seattle, with the pick from the real trade. Started as a rookie.'},
 {id:'lloyd', tag:'LB-1', pos:'ILB', college:[['2021','111 tkl','7.0 sk','4 INT']], fit:['Strong','Three-down inside linebacker who can cover and blitz.'], after:'Went #27 to Jacksonville. 2022: 108 tackles, 3 INT as a rookie starter.'},
 {id:'ham', tag:'S-1', pos:'S', college:[['2021','3 INT in 7 games (knee)']], fit:['Strong','Rangy safety who fits a two-high shell.'], after:'Went #14 to Baltimore. 2022: 57 tackles, 2 sacks as a rookie.'},
 {id:'davis', tag:'DT-1', pos:'DL', college:[['2021','32 tkl','2.0 sk']], fit:['Strong','Classic 3-4 nose tackle. Two-down player early.'], after:'Went #13 to Philadelphia. Played 8 games as a rookie (ankle).'},
];
const by = (arr,id) => arr.find(x=>x.id===id);
const seasons = id => (P[id].seasons||[]);
const wkIdx = w => w<=8?w-1:w-2; // bye in week 9

// ---- modelling: EPA/play adjustments to Denver's real 2022 units ----
function wavg(rows, key, w){ let s=0,n=0; rows.forEach(r=>{ if(r[key]!=null){ s+=r[key]*r[w]; n+=r[w]; } }); return n?s/n:0; }
function qbPaperEPA(id){ const r=seasons(id).filter(s=>s.yr<=2021&&s.att>=100).slice(-2).map(s=>({e:s.epa_db,n:s.att+s.sk})); return wavg(r,'e','n'); }
const CAL = {off:-0.08, def:-0.022}; // Denver-only residual (coaching, luck, everything the data can't see), held constant across every build
function qbRealEPA(id){
  const r22=seasons(id).find(s=>s.yr===2022), prev=(qbPaperEPA(id)-0.05)*0.5; // no 2022 starts: regress his past toward a replacement QB
  if(!r22) return prev; const n=r22.att+r22.sk; return (r22.epa_db*n + prev*Math.max(0,250-n))/Math.max(n,250);
}
const BACKUP_EPA = -0.12, WILSON_REAL = qbRealEPA('wilson');
function qbPlaysWeek(id, w){
  if(id==='watson') return w>=13;           // 11-game suspension
  if(id==='wilson') return P.wilson.weeks2022.includes(w);
  if(id==='baker') return !(w>=6&&w<=8);    // high ankle sprain
  return true;
}
function edgePaperRate(id){ if(id==='none') return 0; const r=seasons(id).filter(s=>s.yr<=2021&&s.g>=8).slice(-2); return r.reduce((a,s)=>a+s.sk,0)/Math.max(1,r.reduce((a,s)=>a+s.g,0)); }
function edgeRealRate(id){ if(id==='none') return 0; const r=seasons(id).find(s=>s.yr===2022); return r? r.sk/r.g : 0; }
function plays(id,w){ return P[id].weeks2022.includes(w); }
const FITE = {Strong:0.012, OK:0, Mixed:-0.01, Poor:-0.02};
function denverTeam(w, kind, ch){
  const base=T.DEN, q=by(QBS,ch.qb), e=by(EDGES,ch.edge), real=kind==='real';
  const t={abbr:'DEN', offPass:base.off_pass+CAL.off, offRun:base.off_run, defPass:base.def_pass+CAL.def, defRun:base.def_run+CAL.def, passRate:base.pass_rate, sackOff:base.sack_rate_off, sackDef:base.sack_rate_def};
  // QB: swap what Denver actually got at QB that week for your QB
  const denActual = plays('wilson',w) ? WILSON_REAL : BACKUP_EPA;
  let mine = real ? (qbPlaysWeek(ch.qb,w) ? qbRealEPA(ch.qb) : (q.keepVets? qbRealEPA('lock') : BACKUP_EPA)) : qbPaperEPA(ch.qb);
  if(!real && ch.qb==='watson') mine = qbPaperEPA('watson');
  const paperBase = real?0:(WILSON_REAL - denActual); // on paper, nobody misses games
  t.offPass += 0.85*(mine - denActual - paperBase);
  t.qbIn = real ? qbPlaysWeek(ch.qb,w) : true;
  // Edge: swap Gregory's real weekly sack production for yours
  const gregW = real ? (plays('gregory',w)?edgeRealRate('gregory'):0) : edgePaperRate('gregory');
  const mineE = ch.edge==='none'?0 : real ? (plays(ch.edge,w)?edgeRealRate(ch.edge):0) : edgePaperRate(ch.edge);
  t.edgeIn = ch.edge!=='none' && (!real || plays(ch.edge,w));
  const dsk=mineE-gregW; t.defPass -= 0.03*dsk; t.sackDef += 0.028*dsk;
  if(q.keepVets){ t.offPass+=0.01; t.defPass-=0.006; t.defRun-=0.006; }
  // Rookie
  const d=ch.pick?by(DRAFT,ch.pick):null; t.rookIn=false;
  if(d){
    const nfl=P[d.id].nfl2022, inW = real? plays(d.id,w) || d.id==='cross' : true; t.rookIn=inW;
    if(inW){
      if(d.pos==='WR'){ const share=real? (nfl.tgt/nfl.g)/33 : .2, ept= real? nfl.epa_t : .15; t.offPass += 0.5*share*(ept+0.10); t.rookShare=real?(nfl.tgt/nfl.g):6.6; }
      if(d.id==='lloyd'){ t.defRun-=0.02; t.defPass-=0.01; }
      if(d.id==='ham'){ t.defPass-= real?0.012:0.015; }
      if(d.id==='davis'){ t.defRun-= real?0.012:0.015; }
      if(d.id==='cross'){ t.offRun+= real?0.01:0.012; t.sackOff-= real?0.006:0.008; }
    }
  }
  if(!real){ // on paper: scheme fit and roster need matter
    t.offPass += FITE[q.fit[0]]; if(e.fit) t.defPass -= FITE[e.fit[0]];
    if(d){ const n=needsFor({qb:null,edge:null}); t.offPass += (n[d.pos]==='High'?0.008:n[d.pos]==='Low'?-0.006:0); }
  }
  // names (anonymized)
  const tg=[['WR1',109],['WR2',100],['TE',55],['RB1',34],['WR3',33],['RB2',32]].map(([tag,w])=>({tag,w}));
  if(d&&d.pos==='WR'&&t.rookIn) tg.push({tag:d.tag,w:(t.rookShare||6)*17*0.8});
  t.names={qb: t.qbIn? q.tag : 'Backup QB', rb:[{tag:'RB1',w:161},{tag:'RB2',w:90},{tag:'RB3',w:73}], tg,
    rush:[{tag:'DL1',w:6.5},{tag:'OLB',w:5},{tag:'DL2',w:4},{tag:'DEN defense',w:12}].concat(t.edgeIn?[{tag:e.tag,w:Math.max(1,(real?edgeRealRate(ch.edge):edgePaperRate(ch.edge))*17)}]:[]).concat(d&&t.rookIn&&['lloyd','davis','ham'].includes(d.id)?[{tag:d.tag,w:1.5}]:[]),
    cover:[{tag:'S1'},{tag:'CB1'},{tag:'CB2'}].concat(d&&t.rookIn&&['ham','lloyd'].includes(d.id)?[{tag:d.tag},{tag:d.tag}]:[]),
    mine:[q.tag, e?e.tag:'', d?d.tag:'']};
  return t;
}
function oppTeam(ab){ const t=T[ab]; return {abbr:ab, offPass:t.off_pass, offRun:t.off_run, defPass:t.def_pass, defRun:t.def_run, passRate:t.pass_rate, sackOff:t.sack_rate_off, sackDef:t.sack_rate_def,
  names:{qb:ab+' QB', rb:[{tag:ab+' RB',w:3},{tag:ab+' RB2',w:1}], tg:[{tag:ab+' WR1',w:3},{tag:ab+' WR2',w:2},{tag:ab+' TE',w:1.6},{tag:ab+' RB',w:1}], rush:[{tag:ab+' EDGE',w:2},{tag:ab+' DL',w:1}], cover:[{tag:ab+' CB'},{tag:ab+' S'}]}}; }
function playWeek(i, kind, ch){
  const g=DATA.schedule[i], D=denverTeam(g.week, kind, ch), O=oppTeam(g.opp);
  return g.home ? ENGINE.playGame(D,O) : ENGINE.playGame(O,D);
}

// ---- state & needs ----
const S = {step:0, qb:null, edge:null, pick:null, games:null, mode:null, week:0, speed:'key', baseline:null};
try{ S.speed = localStorage.getItem('bop_speed') || 'key'; if(S.speed==='final') S.speed='key'; }catch(e){}
const $ = s => document.querySelector(s);
const capUsed = () => (S.qb?by(QBS,S.qb).cap:0) + (S.edge?by(EDGES,S.edge).cap:0);
const hasPick = () => S.qb ? by(QBS,S.qb).picks : true;
function needsFor(st){
  const n={QB:'Critical',EDGE:'High',RT:'High',ILB:'Medium',CB:'Medium',S:'Low',WR:'Low',TE:'Low',DL:'Low'};
  if(st.qb){ n.QB='Filled'; if(st.qb==='wilson'){ n.TE='High'; n.DL='Medium'; } }
  if(st.edge && st.edge!=='none') n.EDGE='Filled';
  return n;
}
const NEEDWHY={QB:'Last year\'s starter is a free agent',EDGE:'Top returning edge had 5 sacks',RT:'Aging, short-term starter at right tackle',ILB:'Both 2021 starters lost to injury',CB:'Two veteran corners leaving in free agency',S:'Two starters, one aging',WR:'Three starters back',TE:'Starter in place',DL:'Starters in place'};
function needsBoard(compact){
  const n=needsFor(S), order=['Critical','High','Medium','Low','Filled'];
  const keys=Object.keys(n).sort((a,b)=>order.indexOf(n[a])-order.indexOf(n[b])).filter(k=>!compact||n[k]!=='Low');
  const why=k=> n[k]==='Filled'?'Addressed this offseason':((k==='TE'||k==='DL')&&S.qb==='wilson'?'Starter traded away':NEEDWHY[k]);
  return `<div class="box"><b>Team needs</b><table style="margin-top:6px">${keys.map(k=>`<tr><td><b>${k}</b> <span class="muted" style="font-size:13px">${why(k)}</span></td><td class="r"><span class="need n-${n[k]}">${n[k]}</span></td></tr>`).join('')}</table></div>`;
}
const f1 = v => v.toLocaleString();
function histRows(o){
  const id=o.id, k=P[id]&&P[id].kind;
  if(k==='qb'){ const rows=seasons(id).filter(s=>s.yr<=2021&&s.yr>=2019).map(s=>[s.yr,s.g+' G',f1(s.yds)+' yds',s.td+' TD',s.int+' INT',s.rtg]);
    if(id==='watson') rows.push(['2021','—','Did not play','','','']); return [['Year','','Pass','','','Rtg']].concat(rows); }
  if(k==='edge'){ const ss=seasons(id), rows=[]; for(let y=2018;y<=2021;y++){ const s=ss.find(x=>x.yr===y); rows.push(s?[y,s.g+' G',s.sk+' sk',s.qbh+' QB hits',s.tfl+' TFL']:[y,'—','Did not play','','']); } return [['Year','','Sacks','Hits','TFL']].concat(rows); }
  if(k==='rookie'){ const c=P[id].combine||{}; const comb=[c.ht?c.ht.replace('-',"'")+'"':'', c.wt?c.wt+' lb':'', c.forty?'40: '+c.forty:'', c.vertical?'Vert: '+c.vertical+'"':''].filter(Boolean);
    return [['College','','','']].concat(o.college).concat([['Combine'].concat(comb.length?comb.slice(0,3):['Did not test'])]); }
  return [['','Roll with the edge rushers you have']];
}
function histTable(h){ return `<table class="hist-t">${h.map((r,i)=>`<tr class="${i===0?'hh':''}">${r.map((c,j)=>`<td class="${j?'r':''}">${c}</td>`).join('')}</tr>`).join('')}</table>`; }
function fitLine(f){ return f?`<div class="fit"><span class="badge b-${f[0]}">${f[0]} fit</span> ${f[1]}</div>`:''; }
function who(o){ if(o.who) return o.who; const c=P[o.id].combine||{}; return `${c.pos||o.pos} · ${c.school||''}${o.note?' · '+o.note:''}`; }

// ---------- SCREENS ----------
function render(){
  const app=$('#app'), labels=['The job','Quarterback','Pass rush','Pick #9','Review','Season'];
  $('#stepLbl').textContent = `${Math.min(S.step,5)}/5 · ${labels[S.step]}`;
  if(S.mode!=='watch') window.scrollTo(0,0);
  if(S.step===0) return intro(app);
  if(S.step===1) return pickStep(app,'Find your quarterback','Last year\'s starter is a free agent. Every option is real. Names stay hidden.',QBS,'qb');
  if(S.step===2) return pickStep(app,'Fix the edge','Your best pass rusher was traded mid-2021, and the new defense needs two stand-up edge rushers.',EDGES,'edge');
  if(S.step===3){
    if(!hasPick()){ app.innerHTML=`<h1>No first-rounder</h1><p>Your QB trade sent the #9 overall pick away. You'll sit out round one.</p>${needsBoard(true)}${nav(true)}`; return bindNav(); }
    return pickStep(app,'You\'re on the clock at #9','Real prospects from the 2022 class. Match talent to what this roster needs.',DRAFT,'pick');
  }
  if(S.step===4) return review(app);
  return results(app);
}
function intro(app){
  const r=T.DEN;
  app.innerHTML = `
  <div class="step">Denver · 2022 offseason</div>
  <h1>You're the new GM. Build a winner.</h1>
  <p>Last season ended at 7–10, fourth in the division. The head coach is gone and the quarterback room is empty.</p>
  <div class="box kv"><div><b>7–10</b><small>2021 record</small></div><div><b>335</b><small>Pts for</small></div><div><b>322</b><small>Pts against</small></div></div>
  <div class="box"><b>Your new staff</b><p class="note" style="margin:6px 0 4px"><b>Offense.</b> ${STAFF.off}</p><p class="note" style="margin:0"><b>Defense.</b> ${STAFF.def}</p></div>
  ${needsBoard(false)}
  <p class="muted">Three calls: quarterback, pass rusher, and the #9 pick. Then play 2022 snap by snap, with each player's real 2022 production in place of his résumé.</p>
  <div class="bar"><span class="cap">Cap room <b>~$${CAP}M</b></span><button id="next">Start</button></div>`;
  $('#next').onclick=()=>{S.step=1;render();};
}
function pickStep(app,title,sub,list,key){
  const capLeft = CAP - capUsed() + (S[key]&&by(list,S[key]).cap ? by(list,S[key]).cap : 0), n=needsFor(S);
  const ctx = key==='qb' ? `<div class="box note" style="margin-top:0"><b>Scheme:</b> ${STAFF.off}</div>` : key==='edge' ? `<div class="box note" style="margin-top:0"><b>Scheme:</b> ${STAFF.def}</div>` : needsBoard(true);
  app.innerHTML = `<h1>${title}</h1><p class="muted">${sub}</p>${ctx}<div class="cards">${list.map(o=>{
    const over=(o.cap||0)>capLeft+1e-9, need=o.pos?n[o.pos]||'Low':null;
    return `<div class="card ${S[key]===o.id?'sel':''} ${over?'off':''}" data-id="${o.id}" tabindex="0" role="button">
      <div class="top"><span class="tag">${o.tag}</span><span class="cost">${o.cap?'$'+o.cap+'M cap':''}${need?`<span class="need n-${need}">Need: ${need}</span>`:''}</span></div>
      <div class="who">${who(o)}</div>
      <div class="stats">${histTable(histRows(o))}</div>
      ${fitLine(o.fit)}
      ${o.cost?`<div class="note"><b>Cost:</b> ${o.cost}</div>`:''}
      ${o.flag?`<div class="warn">${o.flag}</div>`:''}
      ${over?`<div class="warn">Not enough cap room</div>`:''}
    </div>`}).join('')}</div>${nav(!!S[key])}`;
  app.querySelectorAll('.card').forEach(c=>{ const go=()=>{ if(c.classList.contains('off'))return; S[key]=c.dataset.id; if(key==='qb'&&!hasPick())S.pick=null; const y=window.scrollY; render(); window.scrollTo(0,y); }; c.onclick=go; c.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; });
  bindNav();
}
function nav(ok){ return `<div class="bar"><button class="ghost" id="back">Back</button><span class="cap">Cap left <b>$${(CAP-capUsed()).toFixed(1)}M</b></span><button id="next" ${ok?'':'disabled'}>Next</button></div>`; }
function bindNav(){ $('#back').onclick=()=>{S.step--;render();}; $('#next').onclick=()=>{S.step++;render();}; }
function review(app){
  const q=by(QBS,S.qb), e=by(EDGES,S.edge), d=S.pick?by(DRAFT,S.pick):null;
  app.innerHTML = `<h1>Your offseason</h1>
  <div class="box"><table>
   <tr><td>Quarterback</td><td class="r">${q.tag} · ${q.fit[0]} fit</td></tr>
   <tr><td>Pass rusher</td><td class="r">${e.tag}${e.fit?' · '+e.fit[0]+' fit':''}</td></tr>
   <tr><td>Pick #9</td><td class="r">${d?d.tag+' · '+d.pos:'Traded away'}</td></tr>
   <tr><td>Kept your TE and DL starters</td><td class="r">${q.keepVets?'Yes':'No'}</td></tr>
   <tr><td>Cap left</td><td class="r">$${(CAP-capUsed()).toFixed(1)}M</td></tr>
  </table></div>
  ${needsBoard(true)}
  <div class="bar"><button class="ghost" id="back">Back</button><button class="ghost" id="full">Sim full season</button><button id="wk">Play week by week</button></div>`;
  $('#back').onclick=()=>{S.step--;render();};
  $('#full').onclick=()=>{newSeason();S.mode='done';S.step=5;render();};
  $('#wk').onclick=()=>{newSeason();S.mode='weekly';S.week=0;S.step=5;render();};
}

// ---------- SEASON ----------
const ch = () => ({qb:S.qb, edge:S.edge, pick:S.pick});
function boxFrom(i, g){
  const home=g.home==='DEN', D='DEN', O=home?g.away:g.home, st=g.stats, q=by(QBS,S.qb), e=by(EDGES,S.edge), d=S.pick?by(DRAFT,S.pick):null;
  const sum=(team,f)=>Object.values(st).filter(s=>s.team===team).reduce((a,s)=>a+s[f],0);
  const qbs=Object.values(st).filter(s=>s.team===D&&s.att+s.sk>0).sort((a,b)=>b.att-a.att);
  const qb=qbs[0]||{who:q.tag,cmp:0,att:0,pyds:0,ptd:0,int:0};
  const x={i, a:g.score[D], b:g.score[O], opp:O, game:g,
    qb:{who:qb.who, cmp:qb.cmp, att:qb.att, yds:qb.pyds, td:qb.ptd, int:qb.int, sk:qb.sk},
    rush:{att:sum(D,'car'), yds:sum(D,'ryds'), td:sum(D,'rtd')}, sacks:sum(O,'sk'), oppPass:sum(O,'pyds'), oppRush:sum(O,'ryds'), takeaways:sum(O,'int')+g.plays.filter(p=>p.to&&p.def===D&&!/INTERCEPTED/.test(p.text)).length,
    giveaways:qb.int+g.plays.filter(p=>p.to&&p.def===O&&!/INTERCEPTED/.test(p.text)).length};
  const es=e&&st['DEN|'+e.tag]; x.edge = S.edge==='none'?null : (es? {sk:es.dsk, ff:es.ff} : {out: !denverTeam(DATA.schedule[i].week,'real',ch()).edgeIn, sk:0});
  if(d){ const rs=st['DEN|'+d.tag], inW=denverTeam(DATA.schedule[i].week,'real',ch()).rookIn; x.rook=!inW?{out:true}: d.pos==='WR'?{rec:rs?rs.rec:0,yds:rs?rs.reyds:0,td:rs?rs.retd:0}: (d.id==='cross'?{ol:true}: {tkl:null, sk:rs?rs.dsk:0, int:rs?rs.dint:0}); }
  x.notes=narrate(x);
  return x;
}
function narrate(x){
  const g=x.game, mine=['DEN'], plays=[], good=[], bad=[];
  g.plays.filter(p=>p.key&&!p.marker&&(p.td||p.to||p.big||p.miss||p.sack)).forEach(p=>{ if(plays.length<4) plays.push(`<span class="muted mono">${p.clock}</span> ${p.text}`); });
  if(x.rush.yds>=140) good.push(`Ground game: ${x.rush.yds} rushing yards`);
  if(x.qb.yds>=260&&x.qb.int===0) good.push(`${x.qb.who} was sharp: ${x.qb.yds} yds, no picks`);
  if(x.sacks>=4) good.push(`Pass rush lived in the backfield: ${x.sacks} sacks`);
  if(x.b<=13) good.push(`Defense held them to ${x.b}`);
  if(x.takeaways>=2) good.push(`${x.takeaways} takeaways`);
  if(x.giveaways>=2) bad.push(`${x.giveaways} turnovers`);
  if(x.rush.yds<80) bad.push(`Run game stalled: ${x.rush.yds} yds`);
  if(x.qb.yds<170) bad.push(`Passing offense sputtered: ${x.qb.yds} yds`);
  if(x.qb.sk>=4) bad.push(`${x.qb.who} sacked ${x.qb.sk} times`);
  if(x.b>=30) bad.push(`Defense gave up ${x.b}`);
  if(x.oppPass>=300) bad.push(`Torched through the air: ${x.oppPass} yds allowed`);
  return {good:good.slice(0,2), bad:bad.slice(0,2), plays};
}
function newSeason(){ S.games=DATA.schedule.map((g,i)=>boxFrom(i, playWeek(i,'real',ch()))); S.dist=null; }
function rookLine(r){ if(!r) return ''; if(r.out) return 'Did not play';
  if('rec' in r) return `${r.rec} rec, ${r.yds} yds${r.td?`, ${r.td} TD`:''}`; if(r.ol) return 'Started at right tackle';
  const bits=[]; if(r.sk) bits.push(r.sk+' sk'); if(r.int) bits.push(r.int+' INT'); return bits.join(', ')||'Quiet game'; }
const wk = i => DATA.schedule[i].week;
function gameCard(x,open){
  const g=DATA.schedule[x.i], w=x.a>x.b, d=S.pick?by(DRAFT,S.pick):null, e=by(EDGES,S.edge), n=x.notes;
  return `<div class="box"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
    <b>Wk ${wk(x.i)} · ${g.home?'vs':'@'} ${CITY[g.opp]}</b><span class="mono"><span class="${w?'W':'L'}">${w?'W':'L'}</span> ${x.a}–${x.b}</span></div>
    ${open?`<div class="muted note" style="margin-top:2px">Scouting: ${SCOUT[g.opp]}</div>
    ${n.plays.length?`<div class="sec">Big plays</div><ul>${n.plays.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    ${n.good.length?`<div class="sec good">What worked</div><ul>${n.good.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    ${n.bad.length?`<div class="sec bad">What didn't</div><ul>${n.bad.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    <div class="sec">Box score</div><table>
     <tr><td>${x.qb.who}</td><td class="r">${x.qb.cmp}/${x.qb.att}, ${x.qb.yds} yds, ${x.qb.td} TD, ${x.qb.int} INT</td></tr>
     <tr><td>Team rushing</td><td class="r">${x.rush.att} att, ${x.rush.yds} yds${x.rush.td?`, ${x.rush.td} TD`:''}</td></tr>
     <tr><td>Defense</td><td class="r">${x.sacks} sack${x.sacks===1?'':'s'}, ${x.oppPass+x.oppRush} yds allowed</td></tr>
     ${x.edge?`<tr><td>${e.tag}</td><td class="r">${x.edge.out?'Out (injury)':x.edge.sk+(x.edge.sk===1?' sack':' sacks')}</td></tr>`:''}
     ${x.rook?`<tr><td>${d.tag} (rookie)</td><td class="r">${rookLine(x.rook)}</td></tr>`:''}
     <tr><td class="muted">What really happened</td><td class="r muted">${g.den>g.opp_pts?'W':'L'} ${g.den}–${g.opp_pts}</td></tr></table>`
    :`<div class="muted note" style="margin-top:2px">${[...n.good.slice(0,1),...n.bad.slice(0,1)].join(' · ')||'&nbsp;'}</div>`}</div>`;
}
function rec(n){ const w=S.games.slice(0,n).filter(x=>x.a>x.b).length; return `${w}–${n-w}`; }

// ---------- LIVE PLAY-BY-PLAY ----------
const SPEEDS = {key:{label:'Key plays',ms:350}, all:{label:'Every play',ms:110}, final:{label:'Final',ms:0}};
let timer=null;
function watch(app){
  const x=S.games[S.week], g=x.game, sch=DATA.schedule[x.i], denHome=g.home==='DEN';
  const items=g.plays.map(p=>({p}));
  app.innerHTML=`<div class="board" id="board">
    <div class="sb"><div class="tm ${denHome?'':'aw'}"><span>DEN</span><b id="sD">0</b></div><div class="mid"><div id="clk" class="mono">Q1 15:00</div><div id="dd" class="mono muted">Kickoff</div></div><div class="tm"><b id="sO">0</b><span>${sch.opp}</span></div></div>
    <div class="field"><div class="fz"></div><div id="ball" class="fb" style="left:50%"></div></div>
    <div class="spd">${Object.entries(SPEEDS).map(([k,v])=>`<button class="seg ${S.speed===k?'on':''}" data-s="${k}">${v.label}</button>`).join('')}</div>
  </div>
  <h2 style="margin-top:12px">Wk ${sch.week} · ${sch.home?'vs':'@'} ${CITY[sch.opp]}</h2>
  <div id="feed" class="feed"></div>
  <div class="bar"><button class="ghost" id="skip">Skip to final</button><span class="cap" id="prog"></span></div>`;
  const feed=$('#feed'); let k=0;
  const show=p=>{
    $('#sD').textContent=p.score[denHome?0:1]; $('#sO').textContent=p.score[denHome?1:0];
    $('#clk').textContent=p.clock; $('#dd').textContent=p.marker?'':`${p.pos} ball · ${['','1st','2nd','3rd','4th'][p.down]||''} & ${p.togo}`;
    const ballX = p.pos==='DEN' ? (100-p.ball) : p.ball; $('#ball').style.left=Math.max(2,Math.min(98,ballX))+'%';
  };
  const line=(html,cls)=>{ const el=document.createElement('div'); el.className='pl '+(cls||''); el.innerHTML=html; feed.prepend(el); };
  const sc=p=>`${p.score[denHome?0:1]}–${p.score[denHome?1:0]}`;
  const fmt=p=>[`<span class="mono muted">${p.clock}</span> ${p.text}${p.td||p.fg?` <b class="mono">DEN ${sc(p)}</b>`:''}`, (p.td?'td ':'')+(p.to?'to ':'')+(p.marker?'mk ':'')+(p.pos==='DEN'?'us':'them')];
  const driveLine=d=>[`${d.team} drive: ${d.plays} play${d.plays===1?'':'s'}, ${d.yds||0} yds → <b>${d.result}</b>`, 'drv '+(d.team==='DEN'?'us':'them')];
  function finish(){ clearTimeout(timer); timer=null; S.week++; S.mode='weekly'; render(); }
  function step(){
    const sp=S.speed; if(sp==='final') return finish();
    while(k<items.length){
      const p=items[k].p, nx=items[k+1]&&items[k+1].p; k++;
      const showIt = sp==='all' || p.key || p.marker;
      if(showIt){ const [h,c]=fmt(p); line(h,c); }
      show(nx&&!nx.marker?nx:p);
      const ended = p.d>=0 && (!nx || nx.d!==p.d), dv=ended?g.drives[p.d]:null;
      const showDrive = !!dv;
      if(showDrive){ const [h,c]=driveLine(dv); line(h,c); }
      $('#prog').textContent=`${Math.round(k/items.length*100)}%`;
      if(showIt||showDrive){ timer=setTimeout(step, SPEEDS[sp].ms); return; }
    }
    line(`<b>Final: DEN ${sc(items[items.length-1].p)}</b>`,'mk'); timer=setTimeout(finish, 1200);
  }
  app.querySelectorAll('.seg').forEach(b=>b.onclick=()=>{ S.speed=b.dataset.s; try{ if(S.speed!=='final') localStorage.setItem('bop_speed',S.speed); }catch(e){} app.querySelectorAll('.seg').forEach(x=>x.classList.toggle('on',x===b)); clearTimeout(timer); step(); });
  $('#skip').onclick=finish;
  step();
}
function weekly(app){
  const n=S.week, x=S.games[n-1], nextG=DATA.schedule[n];
  app.innerHTML=`<div class="step">Denver · 2022 season</div><h1>${n?`Week ${wk(x.i)}: ${rec(n)}`:'Kickoff'}</h1>
   ${n?gameCard(x,true):'<p class="muted">Seventeen games, simulated snap by snap. Every game uses the real 2022 opponent, its real offense and defense, and each of your players\' real 2022 production. Use Key plays for a quick watch, Every play for the full log, or Final to jump straight to the score.</p>'}
   ${n<17?`<div class="box note"><b>Next up:</b> Wk ${nextG.week} ${nextG.home?'vs':'@'} ${CITY[nextG.opp]}. ${SCOUT[nextG.opp]}.</div>`:''}
   ${n>1?`<h2>Earlier</h2>${S.games.slice(0,n-1).reverse().map(g=>gameCard(g,false)).join('')}`:''}
   <div class="bar"><button class="ghost" id="rest">Sim the rest</button><button id="nx">${n<17?(n?'Play next game':'Play week 1'):'Season summary'}</button></div>`;
  $('#nx').onclick=()=>{ if(n<17){ S.mode='watch'; render(); } else { S.mode='done'; render(); } };
  $('#rest').onclick=()=>{S.mode='done';render();};
}
function totals(){ const t={c:0,a:0,y:0,td:0,int:0,ry:0,rtd:0,sk:0,tsk:0,give:0,take:0,r:{}}; S.games.forEach(x=>{ t.c+=x.qb.cmp;t.a+=x.qb.att;t.y+=x.qb.yds;t.td+=x.qb.td;t.int+=x.qb.int;t.ry+=x.rush.yds;t.rtd+=x.rush.td;t.tsk+=x.sacks;t.give+=x.giveaways;t.take+=x.takeaways; if(x.edge&&!x.edge.out)t.sk+=x.edge.sk;
  if(x.rook&&!x.rook.out) for(const k in x.rook) if(typeof x.rook[k]==='number') t.r[k]=(t.r[k]||0)+x.rook[k]; }); return t; }
function identity(t,pf,pa){
  const s=[], w=[], g=17;
  (t.ry/g>=130?s:t.ry/g<100?w:[]).push(`Run game: ${Math.round(t.ry/g)} yds/game`);
  (t.y/g>=240?s:t.y/g<195?w:[]).push(`Passing: ${Math.round(t.y/g)} yds/game`);
  (t.give<=15?s:t.give>=25?w:[]).push(`Turnovers: ${t.give} given, ${t.take} taken`);
  (t.tsk>=48?s:t.tsk<34?w:[]).push(`Pass rush: ${t.tsk} sacks`);
  (pa/g<=19?s:pa/g>=24?w:[]).push(`Scoring defense: ${(pa/g).toFixed(1)} pts/game`);
  (pf/g>=23?s:pf/g<18?w:[]).push(`Scoring offense: ${(pf/g).toFixed(1)} pts/game`);
  return {s,w};
}
function distribution(kind, choice, n, done){ // chunked so the page stays responsive
  const wins=new Array(18).fill(0); let i=0, tot=0;
  (function chunk(){ const end=Math.min(n,i+40); for(;i<end;i++){ let w=0; for(let k=0;k<17;k++){ const g=playWeekWith(k,kind,choice); if(g.D>g.O) w++; } wins[w]++; tot+=w; } if(i<n) setTimeout(chunk,0); else done({wins,avg:tot/n,po:(wins.slice(10).reduce((a,b)=>a+b,0)+0.45*wins[9]+0.08*wins[8])/n}); })();
}
const teamCache={};
function playWeekWith(i,kind,c){ const sc=DATA.schedule[i], key=kind+c.qb+c.edge+c.pick+i; const D=teamCache[key]||(teamCache[key]=denverTeam(sc.week,kind,c)), O=teamCache[sc.opp]||(teamCache[sc.opp]=oppTeam(sc.opp));
  const g=sc.home?ENGINE.playGame(D,O):ENGINE.playGame(O,D); return {D:g.score.DEN,O:g.score[sc.opp]}; }
const NS=300;
function results(app){
  if(S.mode==='weekly') return weekly(app);
  if(S.mode==='watch') return watch(app);
  if(!S.games) newSeason();
  const ow=S.games.filter(x=>x.a>x.b).length, t=totals();
  const q=by(QBS,S.qb), e=by(EDGES,S.edge), d=S.pick?by(DRAFT,S.pick):null;
  const pf=S.games.reduce((s,x)=>s+x.a,0), pa=S.games.reduce((s,x)=>s+x.b,0), id=identity(t,pf,pa);
  const rl = d ? (d.pos==='WR'? `${t.r.rec||0} rec, ${f1(t.r.yds||0)} yds, ${t.r.td||0} TD` : d.id==='cross'?'Started at right tackle':`${t.r.sk||0} sack${t.r.sk===1?'':'s'}, ${t.r.int||0} INT`) : '';
  app.innerHTML = `
  <div class="step">Denver · 2022 season</div>
  <h1>Your season: ${ow}–${17-ow}</h1>
  <p>${pf} points for, ${pa} against. The real team went <b>5–12</b> (287–359) and fired its head coach before the season ended.</p>
  <div class="vs">
   <div class="box" style="text-align:left"><div class="sec good" style="margin-top:0">Strengths</div>${id.s.length?id.s.map(x=>`<div class="note" style="margin-top:4px">${x}</div>`).join(''):'<div class="note muted">Nothing stood out</div>'}</div>
   <div class="box" style="text-align:left"><div class="sec bad" style="margin-top:0">Struggles</div>${id.w.length?id.w.map(x=>`<div class="note" style="margin-top:4px">${x}</div>`).join(''):'<div class="note muted">No glaring holes</div>'}</div>
  </div>
  <h2 style="margin-top:16px">Season stats</h2>
  <div class="box"><table>
   <tr><td>${q.tag}${(q.id==='watson'||q.id==='baker')?' + backup':''}</td><td class="r">${t.c}/${t.a}, ${f1(t.y)} yds, ${t.td} TD, ${t.int} INT</td></tr>
   <tr><td>Team rushing</td><td class="r">${f1(t.ry)} yds, ${t.rtd} TD</td></tr>
   <tr><td>Team sacks</td><td class="r">${t.tsk}</td></tr>
   ${S.edge!=='none'?`<tr><td>${e.tag}</td><td class="r">${t.sk} sacks</td></tr>`:''}
   ${d?`<tr><td>${d.tag} (rookie)</td><td class="r">${rl}</td></tr>`:''}
  </table></div>
  <div id="dist"><div class="box"><b>Replaying your roster ${NS} more times…</b><div class="muted note" id="dprog">Running the numbers</div></div></div>
  <h2>Who you actually picked</h2>
  <div class="cards reveal">${[q,e,d].filter(Boolean).map(o=>`<div class="card"><div class="top"><span class="tag">${o.tag}</span></div><div class="name">${P[o.id]?P[o.id].name:'No signing'}</div>${o.after?`<div class="note">${o.after}</div>`:''}${o.id==='lock'||o.id==='teddy'?'<div class="note muted">He barely played in 2022, so his "real" games blend that little 2022 sample with his recent seasons.</div>':''}</div>`).join('')}</div>
  <h2>Game by game</h2>
  ${S.games.map(x=>gameCard(x,false)).join('')}
  <div class="bar"><button class="ghost" id="again">Replay season</button><button id="restart">New offseason</button></div>`;
  $('#again').onclick=()=>{newSeason();S.mode='weekly';S.week=0;render();};
  $('#restart').onclick=()=>{Object.assign(S,{step:0,qb:null,edge:null,pick:null,games:null,mode:null});render();};
  const c=ch(), real={qb:'wilson',edge:'gregory',pick:null};
  const after = (base)=> distribution('real',c,NS, rd=> distribution('paper',c,Math.round(NS/2), pp=> drawDist(rd,pp,base)));
  if(S.baseline) after(S.baseline); else distribution('real',real,NS, b=>{ S.baseline=b; after(b); });
}
function drawDist(real,paper,base){
  const el=$('#dist'); if(!el) return; const max=Math.max(...real.wins), diff=real.avg-base.avg;
  el.innerHTML=`<h2>${diff>0.25?`Over ${NS} seasons, you beat history`:(diff<-0.25?`Over ${NS} seasons, history wins`:`Over ${NS} seasons, about even with history`)}</h2>
  <div class="vs">
    <div class="box" style="text-align:center"><div class="big">${paper.avg.toFixed(1)}</div><div class="muted">wins on paper</div></div>
    <div class="box" style="text-align:center"><div class="big" style="color:${diff>=0?'var(--good)':'var(--bad)'}">${real.avg.toFixed(1)}</div><div class="muted">wins in reality</div></div>
  </div>
  <p style="margin-top:10px">"On paper" uses each player's stats before 2022, plus scheme fit and team needs. "Reality" uses what they actually did in 2022. The real roster, replayed the same way, averages ${base.avg.toFixed(1)} wins. Yours averages <b>${real.avg.toFixed(1)}</b> (${diff>=0?'+':''}${diff.toFixed(1)}), with roughly a <b>${Math.round(real.po*100)}%</b> playoff chance.</p>
  <div class="box"><b>Win distribution</b>
    <div class="hist">${real.wins.map((c,w)=>`<div class="${w===5?'real':''}" style="height:${(c/max*100).toFixed(1)}%" title="${w} wins: ${(c/NS*100).toFixed(1)}%"></div>`).join('')}</div>
    <div class="hlab">${real.wins.map((c,w)=>`<span>${w}</span>`).join('')}</div>
    <div class="muted" style="font-size:12px;margin-top:4px">Dark bar = the real result (5 wins)</div>
  </div>`;
}
render();
}
