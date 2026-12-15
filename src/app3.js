{
// Best on Paper: Denver 2022. DATA (nflverse pipeline output) and ENGINE (play-by-play) are defined above this block.
ENGINE.init(DATA.league);
const P = DATA.players, T = DATA.teams, NM = DATA.names, DL = DATA.deadline, DB = DATA.den_base, CAP = 40;
const STAFF = {
  off:'New head coach from a title-winning passing offense: outside-zone runs, play-action, bootlegs, QB under center.',
  def:'New coordinator: 3-4 front with two-high safeties. Edge rushers rush standing up as outside linebackers.'
};
const CITY = {ARI:'Arizona',ATL:'Atlanta',BAL:'Baltimore',BUF:'Buffalo',CAR:'Carolina',CHI:'Chicago',CIN:'Cincinnati',CLE:'Cleveland',DAL:'Dallas',DEN:'Denver',DET:'Detroit',GB:'Green Bay',HOU:'Houston',IND:'Indianapolis',JAX:'Jacksonville',KC:'Kansas City',LA:'Los Angeles (NFC)',LAC:'Los Angeles (AFC)',LV:'Las Vegas',MIA:'Miami',MIN:'Minnesota',NE:'New England',NO:'New Orleans',NYG:'New York (NFC)',NYJ:'New York (AFC)',PHI:'Philadelphia',PIT:'Pittsburgh',SEA:'Seattle',SF:'San Francisco',TB:'Tampa Bay',TEN:'Tennessee',WAS:'Washington'};
const SCOUT = {SEA:'Run-first offense, new starting QB',HOU:'Rebuilding roster',SF:'The league\'s best defense',LV:'Explosive passing attack',IND:'Struggling offense, sturdy front',LAC:'Strong-armed QB, high-volume passing',NYJ:'Young, ferocious defense',JAX:'Young QB breaking out (game in London)',TEN:'Bruising run game',CAR:'Shaky QB play, decent defense',BAL:'Dual-threat QB, physical defense',KC:'The league\'s best offense',ARI:'Mobile QB, leaky defense',LA:'Defending champs, aging core'};
const DIVS = {AFC:{East:['BUF','MIA','NE','NYJ'],North:['BAL','CIN','CLE','PIT'],South:['HOU','IND','JAX','TEN'],West:['DEN','KC','LAC','LV']},
              NFC:{East:['DAL','NYG','PHI','WAS'],North:['CHI','DET','GB','MIN'],South:['ATL','CAR','NO','TB'],West:['ARI','LA','SEA','SF']}};
const REAL_ORDER = {AFC:['KC','BUF','CIN','JAX','LAC','BAL','MIA','PIT','NE','NYJ','TEN','CLE','LV','DEN','IND','HOU'],NFC:['PHI','SF','MIN','TB','DAL','NYG','SEA','DET','WAS','GB','CAR','NO','ATL','LA','ARI','CHI']};
const ROUNDS = ['Wild Card','Divisional','Conference Championship','Championship Game'];

// ---- offseason choices ----
const QBS = [
 {id:'lock', tag:'QB-A', who:'Age 25 · your incumbent backup', cap:1.5, cost:'No cost', picks:true, keepVets:true,
  fit:['OK','Big arm and can move, but turnovers have followed him in every season he started.'], after:'Was sent to Seattle in the real trade. Did not play a snap in 2022.'},
 {id:'teddy', tag:'QB-B', who:'Age 29 · your 2021 starter, now a free agent', cap:6.5, cost:'1-yr deal, ~$6.5M', picks:true, keepVets:true,
  fit:['OK','Accurate and careful. Rarely pushes the ball downfield off play-action.'], after:'Signed with Miami as a backup. 2022: 683 yds, 4 TD, 4 INT in limited action.'},
 {id:'baker', tag:'QB-C', who:'Age 27 · trade target, his team wants out', cap:15, cost:'Trade: a conditional 5th-round pick', picks:true, keepVets:true,
  fit:['Strong','His best year came in this exact system: outside zone, play-action, bootlegs.'], after:'Traded to Carolina, later released and claimed by Los Angeles (NFC). 2022: 2,163 yds, 10 TD, 8 INT.'},
 {id:'watson', tag:'QB-D', who:'Age 26 · trade target, sat out all of 2021', cap:10, cost:'Trade: three 1st-rounders (incl. #9) + mid picks. 5 yrs, $230M fully guaranteed', picks:false, keepVets:true,
  fit:['Strong','Elite arm and creator on the move. Bootlegs suit him.'], flag:'Faces possible league discipline.', after:'Traded to Cleveland. Suspended 11 games. 2022: 6 games, 1,102 yds, 7 TD, 5 INT.'},
 {id:'wilson', tag:'QB-E', who:'Age 33 · trade target, his team is listening', cap:24, cost:'Trade: #9, #40, 5th + 2023 1st & 2nd + your backup QB, starting TE and a starting DL', picks:false, keepVets:false,
  fit:['Strong','Elite deep ball off play-action, and he ran a similar run-first scheme last year. Much of his best work comes off-script.'], after:'The real move. Signed a 5-yr, $245M extension before Week 1. 2022: 3,524 yds, 16 TD, 11 INT, 84.4 rtg.'},
];
const EDGES = [
 {id:'gregory', tag:'EDGE-1', who:'Age 29 · free agent', cap:14, cost:'5 yrs, $70M', fit:['Mixed','Played hand-in-the-dirt end in a 4-3. Would convert to standing outside linebacker.'], after:'The real signing. 2022: 6 games, 2 sacks (knee injury).'},
 {id:'reddick', tag:'EDGE-2', who:'Age 27 · free agent', cap:15, cost:'3 yrs, $45M', fit:['Strong','Breakout came once he moved to a stand-up edge role.'], after:'Signed with Philadelphia. 2022: 16 sacks, Pro Bowl, played in the championship game.'},
 {id:'von', tag:'EDGE-3', who:'Age 33 · free agent, just won a title', cap:20, cost:'6 yrs, $120M', fit:['Strong','Career 3-4 outside linebacker. Your new coordinator coached him last year.'], after:'Signed with Buffalo. 2022: 8 sacks in 11 games before tearing his ACL.'},
 {id:'zadarius', tag:'EDGE-4', who:'Age 29 · free agent, coming off back surgery', cap:14, cost:'3 yrs, $42M', fit:['Strong','Stand-up 3-4 outside linebacker his whole career.'], after:'Signed with Minnesota. 2022: 10 sacks, Pro Bowl.'},
 {id:'chandler', tag:'EDGE-5', who:'Age 32 · free agent', cap:17, cost:'3 yrs, $51M', fit:['Strong','Long-time 3-4 outside linebacker.'], after:'Signed with Las Vegas. 2022: 4.5 sacks.'},
 {id:'none', tag:'PASS', who:'Keep the cap space', cap:0, cost:'No signing', fit:null, after:''},
];
const DRAFT = [
 {id:'gw', tag:'WR-1', pos:'WR', lab:'WR', college:[['2020','43 rec','723 yds','6 TD'],['2021','70 rec','1,058 yds','12 TD']], fit:['Strong','Separates on every route. Plays outside or in the slot.'], after:'Went #10 to New York (AFC). 2022: 83 rec, 1,103 yds, Offensive Rookie of the Year.'},
 {id:'olave', tag:'WR-2', pos:'WR', lab:'WR', college:[['2020','50 rec','729 yds','7 TD'],['2021','65 rec','936 yds','13 TD']], fit:['Strong','Polished route runner and a deep threat off play-action.'], after:'Went #11 to New Orleans. 2022: 72 rec, 1,042 yds.'},
 {id:'jw', tag:'WR-3', pos:'WR', lab:'WR', note:'Torn ACL in January', college:[['2020','9 rec','154 yds','2 TD'],['2021','79 rec','1,572 yds','15 TD']], fit:['Strong','Game-breaking speed, once healthy. Expected back around Week 13.'], after:'Went #12 to Detroit. Missed most of 2022 recovering: 1 catch.'},
 {id:'cross', tag:'OT-1', pos:'RT', lab:'RT', college:[['2021','Starting LT · pass-heavy offense']], fit:['OK','Polished pass protector. Run blocking in a zone scheme needs work.'], after:'Taken at #9 by Seattle, with the pick from the real trade. Started as a rookie.'},
 {id:'lloyd', tag:'LB-1', pos:'ILB', lab:'LB', college:[['2021','111 tkl','7.0 sk','4 INT']], fit:['Strong','Three-down inside linebacker who can cover and blitz.'], after:'Went #27 to Jacksonville. 2022: 108 tackles, 3 INT as a rookie starter.'},
 {id:'ham', tag:'S-1', pos:'S', lab:'S', college:[['2021','3 INT in 7 games (knee)']], fit:['Strong','Rangy safety who fits a two-high shell.'], after:'Went #14 to Baltimore. 2022: 57 tackles, 2 sacks as a rookie.'},
 {id:'davis', tag:'DT-1', pos:'DL', lab:'DT', college:[['2021','32 tkl','2.0 sk']], fit:['Strong','Classic 3-4 nose tackle. Two-down player early.'], after:'Went #13 to Philadelphia. Played 8 games as a rookie (ankle).'},
];
// trade deadline (after Week 8). Costs are the real prices paid (or reported asking price for Cooks).
const TARGETS = [
 {id:'cmc', tag:'RB-T1', pos:'RB', who:'Age 26 · all-purpose back on a rebuilding team', cost:'2023 2nd, 3rd and 4th + a 2024 5th', need:[2,3,4], fit:['Strong','Ideal outside-zone runner and a true receiving threat out of the backfield.'], kind:'rb', after:'Traded to San Francisco (Oct. 20).'},
 {id:'hunt', tag:'RB-T2', pos:'RB', who:'Age 27 · veteran back who asked for a trade', cost:'2023 4th (estimated)', need:[4], fit:['OK','Tough inside runner and a capable receiver. Not much burst left.'], kind:'rb', after:'Cleveland kept him through the deadline.'},
 {id:'jwilson', tag:'RB-T3', pos:'RB', who:'Age 26 · productive fill-in starter on a contender', cost:'2023 5th', need:[5], fit:['Strong','Grew up in this exact outside-zone system.'], kind:'rb', after:'Traded to Miami for a 5th.'},
 {id:'hines', tag:'RB-T4', pos:'RB', who:'Age 25 · third-down back and return man', cost:'2023 6th + a backup RB', need:[6], fit:['OK','Pass-catching specialist. Not an early-down runner.'], kind:'rb', after:'Traded to Buffalo for RB Zack Moss and a 6th.'},
 {id:'djmoore', tag:'WR-T1', pos:'WR', who:'Age 25 · No. 1 receiver on a rebuilding team', cost:'A 1st-round pick (reported asking price)', need:[1], fit:['Strong','Yards-after-catch monster who wins at every level.'], kind:'wr', after:'Carolina kept him through the deadline.'},
 {id:'cooks', tag:'WR-T2', pos:'WR', who:'Age 29 · veteran route runner on a losing team', cost:'2023 2nd (reported asking price)', need:[2], fit:['Strong','Precise route runner with speed. Thrives off play-action.'], kind:'wr', after:'Houston kept him through the deadline.'},
 {id:'claypool', tag:'WR-T3', pos:'WR', who:'Age 24 · big-bodied outside receiver', cost:'Early 2023 2nd', need:[2], fit:['OK','Contested-catch receiver. Not much separation, but a red-zone target.'], kind:'wr', after:'Traded to Chicago for an early 2nd-round pick.'},
 {id:'emoore', tag:'WR-T4', pos:'WR', who:'Age 22 · second-year receiver who asked out', cost:'2023 3rd (estimated)', need:[3], fit:['OK','Quick slot receiver. Unhappy with his role.'], kind:'wr', after:'New York (AFC) kept him through the deadline.'},
 {id:'toney', tag:'WR-T5', pos:'WR', who:'Age 23 · gadget playmaker, injury-prone', cost:'2023 3rd + 6th', need:[3,6], fit:['OK','Motion and screen weapon. Has barely stayed on the field.'], kind:'wr', after:'Traded to Kansas City and won the championship there.'},
 {id:'hock', tag:'TE-T1', pos:'TE', who:'Age 25 · former top-10 pick, playmaking tight end', cost:'2023 2nd + 2024 3rd (late picks come back)', need:[2,3], fit:['OK','Reliable target who wins over the middle. Average blocker for a zone scheme.'], kind:'te', after:'Traded to Minnesota on deadline day.'},
 {id:'gesicki', tag:'TE-T2', pos:'TE', who:'Age 27 · receiving tight end playing on the franchise tag', cost:'2023 4th (estimated)', need:[4], fit:['Mixed','Big slot receiver. Rarely blocks, which hurts in a zone-run offense.'], kind:'te', after:'Miami kept him through the deadline.'},
 {id:'roquan', tag:'LB-T1', pos:'LB', who:'Age 25 · tackling machine in a contract year', cost:'2023 2nd + 5th + a backup linebacker', need:[2,5], fit:['Strong','Sideline-to-sideline inside linebacker. Fits any front.'], kind:'lb', after:'Traded to Baltimore, then signed a 5-yr extension.'},
 {id:'burns', tag:'EDGE-T1', pos:'EDGE', who:'Age 24 · Pro Bowl pass rusher on a rookie contract', cost:'Two 1st-round picks (reported offers)', need:[1,1], fit:['Strong','Explosive edge who can rush standing up.'], kind:'edge', after:'Carolina turned down the offers and kept him.'},
 {id:'quinn', tag:'EDGE-T2', pos:'EDGE', who:'Age 32 · veteran pass rusher, last year\'s sack leader on his team', cost:'2023 4th', need:[4], fit:['OK','Has played stand-up edge before. Mostly a hand-down end lately.'], kind:'edge', after:'Traded to Philadelphia for a 4th.'},
];
const by = (arr,id) => arr.find(x=>x.id===id);
const seasons = id => (P[id].seasons||[]);
const f1 = v => Math.round(v).toLocaleString();

// ---- player value model (EPA per play adjustments to Denver's real 2022 units) ----
function wavg(rows, key, w){ let s=0,n=0; rows.forEach(r=>{ if(r[key]!=null){ s+=r[key]*r[w]; n+=r[w]; } }); return n?s/n:0; }
function qbPaperEPA(id){ const r=seasons(id).filter(s=>s.yr<=2021&&s.att>=100).slice(-2).map(s=>({e:s.epa_db,n:s.att+s.sk})); return wavg(r,'e','n'); }
function qbRealEPA(id){ const r22=seasons(id).find(s=>s.yr===2022), prev=(qbPaperEPA(id)-0.05)*0.5; if(!r22) return prev; const n=r22.att+r22.sk; return (r22.epa_db*n + prev*Math.max(0,250-n))/Math.max(n,250); }
const BACKUP_EPA = -0.12, WILSON_REAL = qbRealEPA('wilson');
const CAL = {off:-0.08, def:-0.022};           // Denver-only residual (coaching etc.), held constant in every build
const HEALTHY = {pass:0.012, run:0.01, def:-0.004}; // everyone starts healthy, unlike the real 2022 team
function edgePaperRate(id){ if(id==='none') return 0; const r=seasons(id).filter(s=>s.yr<=2021&&s.g>=8).slice(-2); return r.reduce((a,s)=>a+s.sk,0)/Math.max(1,r.reduce((a,s)=>a+s.g,0)); }
function edgeRealRate(id){ if(id==='none') return 0; const r=seasons(id).find(s=>s.yr===2022); return r? r.sk/r.g : 0; }
const realHad = (id,w) => P[id].weeks2022.includes(Math.min(w,18));
const shrink = (v,n,prior,k) => v==null ? prior : (v*n + prior*k)/(n+k);
function tgtRate(id, kind){ const s=kind==='real'?DL[id].second:DL[id].first; if(!s) return {re:0, tg:0, ru:0, car:0, sk:0}; return {re:s.re_epa, tg:s.tgt/s.g, ru:s.ru_epa, car:s.car/s.g, sk:s.sk/s.g, n:s.tgt, nc:s.car, g:s.g}; }
const FITE = {Strong:0.012, OK:0, Mixed:-0.01, Poor:-0.02};
const CHUBB_FIRST = DL.chubb.first.sk/DL.chubb.first.g;

// labels used in-game for players you chose (names stay hidden until the reveal)
function labels(ch, dl){
  const d=ch.pick?by(DRAFT,ch.pick):null, t=dl&&dl.buy?by(TARGETS,dl.buy):null;
  return {qb:P[ch.qb].name, edge: ch.edge!=='none'?P[ch.edge].name:null, rook: d?P[d.id].name:null, trade: t?DL[t.id].name:null};
}
// Denver key players who can get hurt. effect is applied while out.
function denKeys(ch, dl){
  const q=by(QBS,ch.qb), L=labels(ch,dl), k=[
    {k:'QB', name:L.qb, pos:'QB', rate:.03},
    {k:'Javonte Williams', pos:'RB', rate:.045}, {k:'Courtland Sutton', pos:'WR', rate:.035}, {k:'Jerry Jeudy', pos:'WR', rate:.035}, {k:'Tim Patrick', pos:'WR', rate:.035},
    {k: q.keepVets?'Noah Fant':'Greg Dulcich', pos:'TE', rate:.035}, {k:'Garett Bolles', pos:'OL', rate:.03},
    {k:'Bradley Chubb', pos:'EDGE', rate:.035}, {k:"Dre'Mont Jones", pos:'DL', rate:.03}, {k:'Pat Surtain II', pos:'CB', rate:.03}, {k:'Justin Simmons', pos:'S', rate:.025}];
  if(L.edge) k.push({k:'EDGE', name:L.edge, pos:'EDGE', rate:.035});
  if(L.rook) k.push({k:'ROOK', name:L.rook, pos:L.rook, rate:.035});
  if(L.trade) k.push({k:'TRADE', name:L.trade, pos:by(TARGETS,dl.buy).pos, rate: ['toney','hines'].includes(dl.buy)?.06:.035});
  return k;
}
const HURT = {QB:['shoulder','ankle','concussion','thumb','knee'],RB:['hamstring','ankle','knee','shoulder'],WR:['hamstring','ankle','knee','concussion'],TE:['ankle','knee','concussion'],OL:['knee','ankle','back'],EDGE:['knee','hamstring','shoulder','pectoral'],DL:['knee','ankle','shoulder'],CB:['hamstring','groin','ankle'],S:['hamstring','concussion','shoulder'],LB:['hamstring','knee','ankle'],RT:['knee','ankle','back'],DT:['knee','ankle']};
function rollDuration(){ const r=Math.random(); if(r<.55) return 1; if(r<.85) return 2+Math.floor(Math.random()*2); if(r<.96) return 4+Math.floor(Math.random()*3); return 99; }
const INJ_SCALE = 0.6;
function out(inj, key, i){ return !!(inj && inj[key] && inj[key].back>i); }

function denverTeam(i, kind, ctx){
  const ch=ctx.ch, dl=ctx.dl||{}, inj=kind==='real'?ctx.inj:null, real=kind==='real';
  const w = i<17 ? DATA.schedule[i].week : 18, base=T.DEN, q=by(QBS,ch.qb), e=by(EDGES,ch.edge), d=ch.pick?by(DRAFT,ch.pick):null, L=labels(ch,dl);
  const t={abbr:'DEN', offPass:base.off_pass+CAL.off+HEALTHY.pass, offRun:base.off_run+HEALTHY.run, defPass:base.def_pass+CAL.def+HEALTHY.def, defRun:base.def_run+CAL.def, passRate:base.pass_rate, sackOff:base.sack_rate_off, sackDef:base.sack_rate_def};
  // QB
  const suspended = real && ch.qb==='watson' && w<13, qbOut = suspended || out(inj,'QB',i);
  const denActual = realHad('wilson',w) ? WILSON_REAL : BACKUP_EPA;
  const mine = real ? (qbOut ? BACKUP_EPA : qbRealEPA(ch.qb)) : qbPaperEPA(ch.qb);
  t.offPass += 0.85*(mine - (real ? denActual : WILSON_REAL));
  // edges: swap the real weekly sack production for yours
  const sack = (delta) => { t.defPass -= 0.03*delta; t.sackDef += 0.028*delta; };
  const gregReal = real ? (realHad('gregory',w)?edgeRealRate('gregory'):0) : edgePaperRate('gregory');
  const edgeIn = ch.edge!=='none' && !out(inj,'EDGE',i);
  sack((edgeIn ? (real?edgeRealRate(ch.edge):edgePaperRate(ch.edge)) : 0) - gregReal);
  const chubbHere = (w<=8 || (ctx.dlDone && !dl.sell)) && !out(inj,'Bradley Chubb',i);
  const chubbMine = chubbHere ? (w<=8 ? CHUBB_FIRST : (real ? shrink(DL.chubb.second.sk/DL.chubb.second.g, DL.chubb.second.g, .45, 4) : CHUBB_FIRST)) : 0;
  sack(chubbMine - (w<=8 ? CHUBB_FIRST : 0));
  // other starters (real season only: injuries)
  if(out(inj,'Javonte Williams',i)) t.offRun -= 0.012;
  ['Courtland Sutton','Jerry Jeudy'].forEach(n=>{ if(out(inj,n,i)) t.offPass -= 0.012; });
  if(out(inj,'Tim Patrick',i)) t.offPass -= 0.006;
  if(out(inj,q.keepVets?'Noah Fant':'Greg Dulcich',i)) t.offPass -= 0.006;
  if(out(inj,'Garett Bolles',i)){ t.offPass -= 0.008; t.sackOff += 0.008; }
  if(out(inj,"Dre'Mont Jones",i)) sack(-0.4);
  if(out(inj,'Pat Surtain II',i)) t.defPass += 0.012;
  if(out(inj,'Justin Simmons',i)) t.defPass += 0.01;
  if(q.keepVets){ t.offPass+=0.01; t.defPass-=0.006; t.defRun-=0.006; }
  // rookie
  let rookIn=false, rookShare=0;
  if(d){
    const nfl=P[d.id].nfl2022; rookIn = !(d.id==='jw' && w<13) && !out(inj,'ROOK',i);
    if(rookIn){
      if(d.pos==='WR'){ const share=real? (nfl.tgt/nfl.g)/33 : .2, ept= real? shrink(nfl.epa_t,nfl.tgt,-0.05,30) : .15; t.offPass += 0.5*share*(ept+0.10); rookShare=real?(nfl.tgt/nfl.g):6.6; }
      if(d.id==='lloyd'){ t.defRun-=0.02; t.defPass-=0.01; }
      if(d.id==='ham'){ t.defPass-= real?0.012:0.015; }
      if(d.id==='davis'){ t.defRun-= real?0.012:0.015; }
      if(d.id==='cross'){ t.offRun+= real?0.01:0.012; t.sackOff-= real?0.006:0.008; }
    }
  }
  // deadline acquisition (plays Week 10 on)
  const tr = ctx.dlDone && dl.buy ? by(TARGETS,dl.buy) : null, trIn = tr && w>=10 && !out(inj,'TRADE',i);
  let trShare=0, trCar=0;
  if(trIn){
    const r=tgtRate(tr.id, kind), first=DL[tr.id].first, y21=DL[tr.id].y2021;
    if(tr.kind==='rb'){ const ru=shrink(r.ru, r.nc||0, 0, 60), re=shrink(r.re, r.n||0, 0, 25); trCar=Math.max(12,r.car); t.offRun += 0.8*(trCar/DB.team_car_g)*(ru-DB.rb_ru_epa); trShare=r.tg; t.offPass += 0.5*(r.tg/DB.team_tgt_g)*(re-DB.rb_re_epa); }
    if(tr.kind==='te'||tr.kind==='wr'){ const re=shrink(r.re, r.n||0, 0, 30); trShare=Math.max(3,r.tg); t.offPass += 0.5*(trShare/DB.team_tgt_g)*(re-(tr.kind==='te'?DB.te_re_epa:DB.wr3_re_epa)); }
    if(tr.kind==='lb'){ t.defRun-=0.018; t.defPass-=0.008; }
    if(tr.kind==='edge'){ const rate = real ? shrink(r.sk, r.g||0, .3, 3) : ((first.sk + (y21?y21.sk:0)) / (first.g + (y21?y21.g:0))); sack(rate); }
  }
  if(!real){ t.offPass += FITE[q.fit[0]]; if(e.fit) t.defPass -= FITE[e.fit[0]]; if(d) t.offPass += ({High:0.008,Low:-0.006}[needsFor({qb:ch.qb==='wilson'?'wilson':null,edge:null})[d.pos]]||0); if(tr) t.offPass += FITE[tr.fit[0]]*0.5; }
  // names
  const te = q.keepVets?'Noah Fant':'Greg Dulcich';
  const tg=[['Courtland Sutton',109],['Jerry Jeudy',100],['Tim Patrick',62],[te,55],['Latavius Murray',30],['KJ Hamler',22],['Javonte Williams',28]].filter(([n])=>!out(inj,n,i)).map(([tag,w])=>({tag,w}));
  if(d&&d.pos==='WR'&&rookIn) tg.push({tag:L.rook,w:rookShare*17*0.8});
  if(trIn && trShare) tg.push({tag:L.trade, w:trShare*17});
  const rb=[['Javonte Williams',150],['Latavius Murray',110],['Melvin Gordon',60]].filter(([n])=>!out(inj,n,i)).map(([tag,w])=>({tag,w}));
  if(trIn && tr.kind==='rb') rb.unshift({tag:L.trade, w:trCar*17*1.1});
  const rush=[["Dre'Mont Jones",6.5],['Baron Browning',5],['DeShawn Williams',4.5],['D.J. Jones',3],['Jonathon Cooper',2.5]].filter(([n])=>!out(inj,n,i)).map(([tag,w])=>({tag,w}));
  if(chubbHere) rush.push({tag:'Bradley Chubb', w:chubbMine*17});
  if(q.keepVets) rush.push({tag:'Shelby Harris', w:4});
  if(edgeIn) rush.push({tag:L.edge, w:Math.max(1,(real?edgeRealRate(ch.edge):edgePaperRate(ch.edge))*17)});
  if(d && rookIn && ['lloyd','davis','ham'].includes(d.id)) rush.push({tag:L.rook, w:1.5});
  if(trIn && (tr.kind==='edge'||tr.kind==='lb')) rush.push({tag:L.trade, w:tr.kind==='edge'?5:3});
  const cover=['Pat Surtain II','Justin Simmons','Kareem Jackson','Alex Singleton',"K'Waun Williams"].filter(n=>!out(inj,n,i)).map(tag=>({tag}));
  if(d && rookIn && ['ham','lloyd'].includes(d.id)) cover.push({tag:L.rook},{tag:L.rook});
  if(trIn && tr.kind==='lb') cover.push({tag:L.trade});
  t.names={qb: qbOut ? 'Brett Rypien' : L.qb, rb, tg, rush, cover};
  t.qbIn=!qbOut; t.suspended=suspended; t.edgeIn=edgeIn; t.rookIn=rookIn; t.trIn=!!trIn; t.L=L;
  return t;
}
const OPP_QB_OUT = .06;
function oppTeam(ab, qbOut, excl){
  const t=T[ab], n=NM[ab], ok=x=>!excl||!excl.has(x.n);
  const qbs=n.qb.filter(ok);
  const o={abbr:ab, offPass:t.off_pass-(qbOut?0.10:0), offRun:t.off_run, defPass:t.def_pass, defRun:t.def_run, passRate:t.pass_rate, sackOff:t.sack_rate_off, sackDef:t.sack_rate_def};
  o.names={qb: qbOut ? ((qbs[1]&&qbs[1].n)||ab+' backup QB') : ((qbs[0]&&qbs[0].n)||ab+' QB'),
    rb: n.rb.filter(ok).slice(0,2).map(x=>({tag:x.n,w:x.v})), tg: n.rec.filter(ok).map(x=>({tag:x.n,w:x.v})),
    rush: n.rush.filter(ok).map(x=>({tag:x.n,w:Math.max(.5,x.v)})), cover: n.cover.filter(ok).map(x=>({tag:x.n}))};
  if(!o.names.rb.length) o.names.rb=[{tag:ab+' RB',w:1}]; if(!o.names.tg.length) o.names.tg=[{tag:ab+' WR',w:1}];
  return o;
}
function hiddenNames(ch, dl){ const s=new Set([P[ch.qb].name]); if(by(QBS,ch.qb).keepVets) ['Noah Fant','Shelby Harris','Drew Lock'].forEach(n=>s.add(n)); if(ch.edge!=='none') s.add(P[ch.edge].name); if(ch.pick) s.add(P[ch.pick].name); if(dl&&dl.buy) s.add(DL[dl.buy].name); return s; }

// ---- standings & playoffs ----
const BASE_REC = (()=>{ const r={}; Object.keys(T).forEach(t=>r[t]={w:0,l:0,t:0,pf:0,pa:0}); DATA.games.forEach(([wk,h,a,hs,as])=>{ if(h==='DEN'||a==='DEN') return; add(r,h,hs,as); add(r,a,as,hs); }); return r; })();
function add(r,t,f,a){ r[t].pf+=f; r[t].pa+=a; if(f>a) r[t].w++; else if(f<a) r[t].l++; else r[t].t++; }
function standings(denGames){ const r=JSON.parse(JSON.stringify(BASE_REC)); denGames.forEach(g=>{ add(r,'DEN',g.a,g.b); add(r,g.opp,g.b,g.a); }); return r; }
const pct = x => (x.w + x.t*.5)/(x.w+x.l+x.t);
function seeds(conf, r){
  const key=t=>[pct(r[t]), r[t].pf-r[t].pa, -REAL_ORDER[conf].indexOf(t)];
  const cmp=(a,b)=>{ const A=key(a),B=key(b); for(let i=0;i<3;i++) if(A[i]!==B[i]) return B[i]-A[i]; return 0; };
  const winners=Object.values(DIVS[conf]).map(d=>[...d].sort(cmp)[0]).sort(cmp);
  const rest=Object.values(DIVS[conf]).flat().filter(t=>!winners.includes(t)).sort(cmp);
  return winners.concat(rest.slice(0,3));
}
function divOf(t){ for(const c in DIVS) for(const d in DIVS[c]) if(DIVS[c][d].includes(t)) return c+' '+d; }

// ---- state ----
const S = {injOn:true, step:0, qb:null, edge:null, pick:null, mode:null, speed:'key', baseline:null, sea:null};
try{ S.speed = localStorage.getItem('bop_speed') || 'key'; if(S.speed==='final') S.speed='key'; S.injOn = localStorage.getItem('bop_inj')!=='off'; }catch(e){}
const $ = s => document.querySelector(s);
const capUsed = () => (S.qb?by(QBS,S.qb).cap:0) + (S.edge?by(EDGES,S.edge).cap:0);
const hasPick = () => S.qb ? by(QBS,S.qb).picks : true;
const ch = () => ({qb:S.qb, edge:S.edge, pick:S.pick});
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
function histRows(o){
  const id=o.id, k=P[id]&&P[id].kind;
  if(k==='qb'){ const rows=seasons(id).filter(s=>s.yr<=2021&&s.yr>=2019).map(s=>[s.yr,s.g+' G',f1(s.yds)+' yds',s.td+' TD',s.int+' INT',s.rtg]);
    if(id==='watson') rows.push(['2021','—','Did not play','','','']); return [['Year','','Pass','','','Rtg']].concat(rows); }
  if(k==='edge'){ const ss=seasons(id), rows=[]; for(let y=2018;y<=2021;y++){ const s=ss.find(x=>x.yr===y); rows.push(s?[y,s.g+' G',s.sk+' sk',s.qbh+' QB hits',s.tfl+' TFL']:[y,'—','Did not play','','']); } return [['Year','','Sacks','Hits','TFL']].concat(rows); }
  if(k==='rookie'){ const c=P[id].combine||{}; const comb=[c.ht?c.ht.replace('-',"'")+'"':'', c.wt?c.wt+' lb':'', c.forty?'40: '+c.forty:'', c.vertical?'Vert: '+c.vertical+'"':''].filter(Boolean);
    return [['College','','','']].concat(o.college).concat([['Combine'].concat(comb.length?comb.slice(0,3):['Did not test'])]); }
  return [['','Roll with the edge rushers you have']];
}
function tradeRows(o){
  const f=DL[o.id].first, y=DL[o.id].y2021, row=(lab,s)=>{ if(!s) return [lab,'Did not play','','']; if(o.kind==='rb') return [lab,s.g+' G',`${s.car} car, ${f1(s.ruyds)} yds`,`${s.rec} rec, ${s.reyds} yds`];
    if(o.kind==='te'||o.kind==='wr') return [lab,s.g+' G',`${s.rec} rec`,`${f1(s.reyds)} yds, ${s.retd} TD`]; return [lab,s.g+' G',`${s.tkl} tkl`,`${s.sk} sk${s.int?', '+s.int+' INT':''}`]; };
  return [['Season','','',''], row('2021',y), row('2022 so far',f)];
}
function histTable(h){ return `<table class="hist-t">${h.map((r,i)=>`<tr class="${i===0?'hh':''}">${r.map((c,j)=>`<td class="${j?'r':''}">${c}</td>`).join('')}</tr>`).join('')}</table>`; }
function fitLine(f){ return f?`<div class="fit"><span class="badge b-${f[0]}">${f[0]} fit</span> ${f[1]}</div>`:''; }
function who(o){ if(o.who) return o.who; const c=P[o.id].combine||{}; return `${c.pos||o.pos}${o.note?' · '+o.note:''}`; }

// ---------- OFFSEASON SCREENS ----------
function render(){
  const app=$('#app'), labelsTop=['The job','Quarterback','Pass rush','Pick #9','Review','Season'];
  $('#stepLbl').textContent = `${Math.min(S.step,5)}/5 · ${labelsTop[S.step]}`;
  if(S.mode!=='watch') window.scrollTo(0,0);
  if(S.step===0) return intro(app);
  if(S.step===1) return pickStep(app,'Find your quarterback','Last year\'s starter is a free agent. Every option is real. Names stay hidden until the end.',QBS,'qb');
  if(S.step===2) return pickStep(app,'Fix the edge','Your best pass rusher was traded mid-2021, and the new defense needs two stand-up edge rushers.',EDGES,'edge');
  if(S.step===3){
    if(!hasPick()){ app.innerHTML=`<h1>No first-rounder</h1><p>Your QB trade sent the #9 overall pick away. You'll sit out round one.</p>${needsBoard(true)}${nav(true)}`; return bindNav(); }
    return pickStep(app,'You\'re on the clock at #9','Real prospects from the 2022 class. Match talent to what this roster needs.',DRAFT,'pick');
  }
  if(S.step===4) return review(app);
  return season(app);
}
function intro(app){
  app.innerHTML = `
  <div class="step">Denver · 2022 offseason</div>
  <h1>You're the new GM. Build a winner.</h1>
  <p>Last season ended at 7–10, fourth in the AFC West. The head coach is gone and the quarterback room is empty.</p>
  <div class="box kv"><div><b>7–10</b><small>2021 record</small></div><div><b>335</b><small>Pts for</small></div><div><b>322</b><small>Pts against</small></div></div>
  <div class="box"><b>Your new staff</b><p class="note" style="margin:6px 0 4px"><b>Offense.</b> ${STAFF.off}</p><p class="note" style="margin:0"><b>Defense.</b> ${STAFF.def}</p></div>
  ${needsBoard(false)}
  <p class="muted">Three offseason calls: quarterback, pass rusher, and the #9 pick. Then play 2022 snap by snap, with a trade deadline at the bye, injuries along the way, and the playoffs if you get there.</p>
  <div class="bar"><span class="cap">Cap room <b>~$${CAP}M</b></span><button id="next">Start</button></div>`;
  $('#next').onclick=()=>{S.step=1;render();};
}
function cardsHTML(list, sel, opts){
  opts=opts||{}; const n=needsFor(S);
  return `<div class="cards">${list.map(o=>{
    const over=opts.over?opts.over(o):false, need=o.pos&&!opts.trade?n[o.pos]||'Low':null;
    return `<div class="card ${sel===o.id?'sel':''} ${over?'off':''}" data-id="${o.id}" tabindex="0" role="button">
      <div class="top"><span class="tag">${o.tag}</span><span class="cost">${o.cap?'$'+o.cap+'M cap':''}${need?`<span class="need n-${need}">Need: ${need}</span>`:''}</span></div>
      <div class="who">${who(o)}</div>
      <div class="stats">${histTable(opts.trade?tradeRows(o):histRows(o))}</div>
      ${fitLine(o.fit)}
      ${o.cost?`<div class="note"><b>Cost:</b> ${o.cost}</div>`:''}
      ${o.flag?`<div class="warn">${o.flag}</div>`:''}
      ${over?`<div class="warn">${opts.overMsg||'Not enough cap room'}</div>`:''}
    </div>`}).join('')}</div>`;
}
function bindCards(app, onPick){ app.querySelectorAll('.card[data-id]').forEach(c=>{ const go=()=>{ if(c.classList.contains('off'))return; const y=window.scrollY; onPick(c.dataset.id); window.scrollTo(0,y); }; c.onclick=go; c.onkeydown=ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); go(); } }; }); }
function pickStep(app,title,sub,list,key){
  const capLeft = CAP - capUsed() + (S[key]&&by(list,S[key]).cap ? by(list,S[key]).cap : 0);
  const ctx = key==='qb' ? `<div class="box note" style="margin-top:0"><b>Scheme:</b> ${STAFF.off}</div>` : key==='edge' ? `<div class="box note" style="margin-top:0"><b>Scheme:</b> ${STAFF.def}</div>` : needsBoard(true);
  app.innerHTML = `<h1>${title}</h1><p class="muted">${sub}</p>${ctx}${cardsHTML(list,S[key],{over:o=>(o.cap||0)>capLeft+1e-9})}${nav(!!S[key])}`;
  bindCards(app, id=>{ S[key]=id; if(key==='qb'&&!hasPick())S.pick=null; render(); });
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
  <div class="box"><label class="chk"><input type="checkbox" id="injOn" ${S.injOn?'checked':''}> Injuries during the season</label><div class="muted note">Everyone starts healthy either way. Turn this off to play the whole year at full strength.</div></div>
  <p class="muted">Once you lock it in, there's no going back. You'll find out who you got.</p>
  <div class="bar"><button class="ghost" id="back">Back</button><button id="lock">Lock it in</button></div>`;
  $('#injOn').onchange=e=>{ S.injOn=e.target.checked; try{ localStorage.setItem('bop_inj', S.injOn?'on':'off'); }catch(_){} };
  $('#back').onclick=()=>{S.step--;render();};
  $('#lock').onclick=()=>{ newSeason(); S.step=5; S.mode='signed'; render(); };
}

function signed(app){
  const q=by(QBS,S.qb), e=by(EDGES,S.edge), d=S.pick?by(DRAFT,S.pick):null, last=id=>seasons(id).filter(s=>s.yr<=2021).slice(-1)[0];
  const ql=last(S.qb)||seasons(S.qb).filter(s=>s.yr<=2020).slice(-1)[0], el=e.id!=='none'?seasons(e.id).filter(s=>s.yr<=2021&&s.g>0).slice(-1)[0]:null, c=d?P[d.id].combine||{}:null;
  const row=(lab,tag,name,line,how)=>`<div class="card"><div class="top"><span class="tag">${lab}</span><span class="cost">${tag}</span></div><div class="name big2">${name}</div><div class="note">${line}</div><div class="note muted">${how}</div></div>`;
  app.innerHTML=`<div class="step">Denver · 2022 offseason</div><h1>Here's who you got.</h1>
  <p class="muted">Your moves are final. From here on everyone plays under his real name.</p>
  <div class="cards reveal">
   ${row('Quarterback', q.tag, P[S.qb].name, ql?`${ql.yr}: ${f1(ql.yds)} yds, ${ql.td} TD, ${ql.int} INT, ${ql.rtg} rtg`:'', q.cost)}
   ${e.id!=='none'?row('Pass rusher', e.tag, P[S.edge].name, el?`${el.yr}: ${el.sk} sacks, ${el.qbh} QB hits in ${el.g} games`:'', 'Signed: '+e.cost):`<div class="card"><div class="top"><span class="tag">Pass rusher</span></div><div class="note">No signing. $${(CAP-capUsed()).toFixed(1)}M of cap room left.</div></div>`}
   ${d?row('Pick #9', d.tag, P[d.id].name, `${d.pos} · ${c.school||''}${c.forty?' · 40: '+c.forty:''}`, 'Drafted 9th overall'):''}
  </div>
  ${q.keepVets?'<p class="note">You also kept Drew Lock, Noah Fant and Shelby Harris, who went to Seattle in the real trade.</p>':'<p class="note">Drew Lock, Noah Fant and Shelby Harris went to Seattle in the trade.</p>'}
  <div class="bar"><button class="ghost" id="full">Sim full season</button><button id="wk">Play week by week</button></div>`;
  $('#full').onclick=()=>{ S.sea.auto=true; advance(); };
  $('#wk').onclick=()=>{ S.mode='weekly'; render(); };
}

// ---------- SEASON ENGINE ----------
function newSeason(){
  const picks={1:1,2:1,3:1,4:1,5:1,6:1,7:1};
  if(S.qb==='wilson'){ picks[1]=0; picks[2]=0; } if(S.qb==='watson'){ picks[1]=0; picks[4]=0; }
  S.sea={i:0, games:[], inj:{}, injLog:[], dl:{done:false,buy:null,sell:false}, dlSel:null, sellSel:false, picks, oppOut:DATA.schedule.map(()=>Math.random()<OPP_QB_OUT), po:null, auto:false};
  S.mode='weekly'; S.dist=null;
}
function ctxNow(){ const s=S.sea; return {ch:ch(), dl:s.dl, dlDone:s.dl.done, inj:s.inj}; }
function rollInjuries(i, g){
  const s=S.sea, keys=denKeys(ch(), s.dl), w=i<17?DATA.schedule[i].week:18, news=[];
  keys.forEach(k=>{
    if(out(s.inj,k.k,i)) return;
    if(k.k==='QB' && S.qb==='watson' && w<13) return;
    if(k.k==='ROOK' && S.pick==='jw' && w<13) return;
    if(k.k==='TRADE' && w<10) return;
    if(k.k==='Bradley Chubb' && w>8 && s.dl.sell) return;
    if(!S.injOn) return;
    if(Math.random()<k.rate*INJ_SCALE){ const dur=rollDuration(), what=HURT[k.pos]?HURT[k.pos][Math.floor(Math.random()*HURT[k.pos].length)]:'knee';
      s.inj[k.k]={back:i+1+dur, what:dur===99?(['ACL','Achilles','broken leg','torn pectoral'][Math.floor(Math.random()*4)]):what, name:k.name||k.k, dur, from:i};
      news.push(s.inj[k.k]); s.injLog.push({i, ...s.inj[k.k]}); }
  });
  // drop a note into the play-by-play where it happened
  news.forEach(n=>{ const pl=g.plays, at=Math.floor(pl.length*(.15+Math.random()*.7)), ref=pl[at]||pl[pl.length-1];
    pl.splice(at,0,{...ref, text:`${n.name} is down with a ${n.what} injury and heads to the locker room`, key:1, inj:1, td:0, to:0, big:0, fg:0, miss:0, sack:0, marker:0}); });
  return news;
}
function playOne(){
  const s=S.sea, i=s.i, sc=DATA.schedule[i], ctx=ctxNow();
  const D=denverTeam(i,'real',ctx), O=oppTeam(sc.opp, s.oppOut[i], hiddenNames(ch(),s.dl));
  const g = sc.home ? ENGINE.playGame(D,O) : ENGINE.playGame(O,D);
  const x = boxFrom(i, g, D, O); x.injuries = rollInjuries(i, g); x.oppQbOut = s.oppOut[i] ? O.names.qb : null;
  s.games.push(x); s.i++; return x;
}
function advance(){ // play until something needs the user
  const s=S.sea;
  while(s.i<17){ if(s.i===8 && !s.dl.done){ S.mode='deadline'; return render(); } playOne(); }
  if(!s.po) startPlayoffs();
  if(s.po.denAlive && s.po.round<4){ playPlayoffRound(true); return advance(); }
  S.mode='done'; render();
}
function startPlayoffs(){
  const s=S.sea, r=standings(s.games), afc=seeds('AFC',r), nfc=seeds('NFC',r);
  s.rec=r; s.po={afc, nfc, round:0, denSeed: afc.indexOf('DEN')+1, denAlive: afc.includes('DEN'), results:[], denGames:[], alive:{AFC:afc.slice(), NFC:nfc.slice()}, champ:null};
}
function matchups(po){
  const rd=po.round, ms=[];
  if(rd===3){ ms.push({h:po.alive.AFC[0], a:po.alive.NFC[0], neutral:true}); return ms; }
  for(const c of ['AFC','NFC']){
    const al=po.alive[c], seedOf=t=>po[c.toLowerCase()].indexOf(t)+1, sorted=[...al].sort((a,b)=>seedOf(a)-seedOf(b));
    if(rd===0) [[2,7],[3,6],[4,5]].forEach(([x,y])=>ms.push({h:po[c.toLowerCase()][x-1], a:po[c.toLowerCase()][y-1], c}));
    if(rd===1){ ms.push({h:sorted[0], a:sorted[3], c}); ms.push({h:sorted[1], a:sorted[2], c}); }
    if(rd===2) ms.push({h:sorted[0], a:sorted[1], c});
  }
  return ms;
}
function playoffTeam(ab){ return ab==='DEN' ? denverTeam(17+S.sea.po.round,'real',ctxNow()) : oppTeam(ab, Math.random()<OPP_QB_OUT, hiddenNames(ch(),S.sea.dl)); }
function playPlayoffRound(instantDen, denGameOverride){
  const s=S.sea, po=s.po, ms=matchups(po), res=[];
  ms.forEach(m=>{
    let g;
    if((m.h==='DEN'||m.a==='DEN') && denGameOverride) g=denGameOverride;
    else { const H=playoffTeam(m.h), A=playoffTeam(m.a); g=ENGINE.playGame(H,A,{playoff:true, neutral:!!m.neutral}); }
    const hs=g.score[m.h], as=g.score[m.a], win=hs>as?m.h:m.a, lose=win===m.h?m.a:m.h;
    res.push({...m, hs, as, win});
    if(m.c) po.alive[m.c]=po.alive[m.c].filter(t=>t!==lose); else po.champ=win;
    if(m.h==='DEN'||m.a==='DEN'){ const x=boxFrom(-1, g, null, null, m); x.round=ROUNDS[po.round]; po.denGames.push(x); rollInjuries(17+po.round, g); if(win!=='DEN') po.denAlive=false; }
  });
  po.results.push({round:ROUNDS[po.round], games:res});
  if(po.round===3) po.denAlive=false;
  po.round++;
  if(po.round===1 && po.denSeed===1 && po.denAlive){ /* bye handled by matchups */ }
}
function denNextPlayoff(){ const po=S.sea.po; if(!po||!po.denAlive||po.round>3) return null; return matchups(po).find(m=>m.h==='DEN'||m.a==='DEN')||null; }

// ---------- BOX SCORES ----------
function boxFrom(i, g, Dt, Ot, pm){
  const home=g.home==='DEN', O=home?g.away:g.home, st=g.stats, L=labels(ch(),S.sea.dl);
  const sum=(team,f)=>Object.values(st).filter(s=>s.team===team).reduce((a,s)=>a+s[f],0);
  const qbs=Object.values(st).filter(s=>s.team==='DEN'&&s.att+s.sk>0).sort((a,b)=>b.att-a.att);
  const qb=qbs[0]||{who:'QB',cmp:0,att:0,pyds:0,ptd:0,int:0,sk:0};
  const x={i, a:g.score.DEN, b:g.score[O], opp:O, home, game:g, pm,
    qb:{who:qb.who, cmp:qb.cmp, att:qb.att, yds:qb.pyds, td:qb.ptd, int:qb.int, sk:qb.sk},
    rush:{att:sum('DEN','car'), yds:sum('DEN','ryds'), td:sum('DEN','rtd')}, sacks:sum(O,'sk'), oppPass:sum(O,'pyds'), oppRush:sum(O,'ryds'),
    takeaways:sum(O,'int')+g.plays.filter(p=>p.to&&p.def==='DEN'&&!/INTERCEPTED/.test(p.text)).length,
    giveaways:qb.int+g.plays.filter(p=>p.to&&p.def===O&&!/INTERCEPTED/.test(p.text)).length};
  const pick=k=>st['DEN|'+k];
  if(L.edge){ const es=pick(L.edge); x.edge={sk:es?es.dsk:0, in: Dt?Dt.edgeIn:true}; }
  if(L.rook){ const rs=pick(L.rook), d=by(DRAFT,S.pick); x.rook = Dt&&!Dt.rookIn ? {out:true} : d.pos==='WR'?{rec:rs?rs.rec:0,yds:rs?rs.reyds:0,td:rs?rs.retd:0}: d.id==='cross'?{ol:true}:{sk:rs?rs.dsk:0,int:rs?rs.dint:0}; }
  if(L.trade && (!Dt||Dt.trIn)){ const ts=pick(L.trade); x.trade = ts ? {car:ts.car,ryds:ts.ryds,rec:ts.rec,reyds:ts.reyds,td:ts.rtd+ts.retd,sk:ts.dsk,int:ts.dint} : {car:0,ryds:0,rec:0,reyds:0,td:0,sk:0,int:0}; }
  x.notes=narrate(x);
  return x;
}
function narrate(x){
  const g=x.game, plays=[], good=[], bad=[];
  g.plays.filter(p=>p.key&&!p.marker&&(p.td||p.to||p.big||p.miss||p.inj)).forEach(p=>{ if(plays.length<5) plays.push(`<span class="muted mono">${p.clock}</span> ${p.text}`); });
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
function rookLine(r){ if(!r) return ''; if(r.out) return 'Did not play';
  if('rec' in r) return `${r.rec} rec, ${r.yds} yds${r.td?`, ${r.td} TD`:''}`; if(r.ol) return 'Started at right tackle';
  const bits=[]; if(r.sk) bits.push(r.sk+(r.sk===1?' sack':' sacks')); if(r.int) bits.push(r.int+' INT'); return bits.join(', ')||'Quiet game'; }
function tradeLine(t, kind){ if(!t) return 'Not active'; if(kind==='rb') return `${t.car} car, ${t.ryds} yds · ${t.rec} rec, ${t.reyds} yds${t.td?` · ${t.td} TD`:''}`;
  if(kind==='te'||kind==='wr') return `${t.rec} rec, ${t.reyds} yds${t.td?`, ${t.td} TD`:''}`; return [t.sk?t.sk+' sk':'', t.int?t.int+' INT':''].filter(Boolean).join(', ')||'Quiet game'; }
const gameTitle = x => x.pm ? `${x.pm.c?'':''}${ROUNDS[S.sea.po.results.length-1]||x.round} · ${x.home?'vs':'@'} ${CITY[x.opp]}` : `Wk ${DATA.schedule[x.i].week} · ${x.home?'vs':'@'} ${CITY[x.opp]}`;
function gameCard(x,open){
  const w=x.a>x.b, L=labels(ch(),S.sea.dl), n=x.notes, sc=x.i>=0?DATA.schedule[x.i]:null, title = x.round ? `${x.round} · ${x.home?'vs':(x.pm&&x.pm.neutral?'vs':'@')} ${CITY[x.opp]}` : `Wk ${sc.week} · ${x.home?'vs':'@'} ${CITY[x.opp]}`;
  const injLine = (x.injuries&&x.injuries.length) ? x.injuries.map(j=>`${j.name}: ${j.what}, ${j.dur===99?'out for the season':`out ${j.dur} week${j.dur>1?'s':''}`}`).join(' · ') : '';
  return `<div class="box"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
    <b>${title}</b><span class="mono"><span class="${w?'W':'L'}">${w?'W':'L'}</span> ${x.a}–${x.b}</span></div>
    ${open?`<div class="muted note" style="margin-top:2px">${sc?`Scouting: ${SCOUT[x.opp]||''}`:''}${x.oppQbOut?` · Their starting QB was out; ${x.oppQbOut} started`:''}</div>
    ${n.plays.length?`<div class="sec">Big plays</div><ul>${n.plays.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    ${n.good.length?`<div class="sec good">What worked</div><ul>${n.good.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    ${n.bad.length?`<div class="sec bad">What didn't</div><ul>${n.bad.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}
    ${injLine?`<div class="sec bad">Injuries</div><div class="note" style="margin-top:2px">${injLine}</div>`:''}
    <div class="sec">Box score</div><table>
     <tr><td>${x.qb.who}</td><td class="r">${x.qb.cmp}/${x.qb.att}, ${x.qb.yds} yds, ${x.qb.td} TD, ${x.qb.int} INT</td></tr>
     <tr><td>Team rushing</td><td class="r">${x.rush.att} att, ${x.rush.yds} yds${x.rush.td?`, ${x.rush.td} TD`:''}</td></tr>
     <tr><td>Defense</td><td class="r">${x.sacks} sack${x.sacks===1?'':'s'}, ${x.oppPass+x.oppRush} yds allowed</td></tr>
     ${x.edge?`<tr><td>${L.edge}</td><td class="r">${x.edge.in?x.edge.sk+(x.edge.sk===1?' sack':' sacks'):'Out (injury)'}</td></tr>`:''}
     ${x.rook?`<tr><td>${L.rook} (rookie)</td><td class="r">${rookLine(x.rook)}</td></tr>`:''}
     ${x.trade?`<tr><td>${L.trade}</td><td class="r">${tradeLine(x.trade, by(TARGETS,S.sea.dl.buy).kind)}</td></tr>`:''}
     ${sc?`<tr><td class="muted">What really happened</td><td class="r muted">${sc.den>sc.opp_pts?'W':'L'} ${sc.den}–${sc.opp_pts}</td></tr>`:''}</table>`
    :`<div class="muted note" style="margin-top:2px">${[...n.good.slice(0,1),...n.bad.slice(0,1),injLine].filter(Boolean).join(' · ')||'&nbsp;'}</div>`}</div>`;
}
function recStr(games){ const w=games.filter(x=>x.a>x.b).length, t=games.filter(x=>x.a===x.b).length; return `${w}–${games.length-w-t}${t?'–'+t:''}`; }
function injuryReport(){ const s=S.sea, cur=Object.values(s.inj).filter(j=>j.back>s.i); const lines=cur.map(j=>`<tr><td>${j.name}</td><td class="r">${j.what} · ${j.back>=90?'season':`back ${j.back-s.i===1?'next week':'in '+(j.back-s.i)+' wks'}`}</td></tr>`);
  if(S.qb==='watson' && s.i<17 && DATA.schedule[s.i].week<13) lines.unshift(`<tr><td>QB</td><td class="r">suspended · back Week 13</td></tr>`);
  if(S.pick==='jw' && s.i<17 && DATA.schedule[s.i].week<13) lines.push(`<tr><td>${labels(ch(),s.dl).rook} (rookie)</td><td class="r">ACL recovery · back Week 13</td></tr>`);
  return lines.length?`<div class="box"><b>Injury report</b><table style="margin-top:6px">${lines.join('')}</table></div>`:''; }

// ---------- LIVE PLAY-BY-PLAY ----------
const SPEEDS = {key:{label:'Key plays',ms:350}, all:{label:'Every play',ms:110}, final:{label:'Final',ms:0}};
let timer=null;
const BALL_SVG = id => `<svg id="${id}" class="poss" viewBox="0 0 24 16" aria-label="has the ball"><ellipse cx="12" cy="8" rx="11" ry="7" fill="#8a4b22"/><path d="M5 8h14" stroke="#fff" stroke-width="1.2"/><path d="M9 6v4M11 6v4M13 6v4M15 6v4" stroke="#fff" stroke-width="1"/></svg>`;
function watch(app){
  const W=S.watch, g=W.game, denHome=g.home==='DEN', opp=denHome?g.away:g.home;
  const items=g.plays;
  app.innerHTML=`<div class="board">
    <div class="sb"><div class="tm"><span>DEN</span>${BALL_SVG('icD')}<b id="sD">0</b></div><div class="mid"><div id="clk" class="mono">Q1 15:00</div><div id="dd" class="mono muted">Kickoff</div></div><div class="tm"><b id="sO">0</b>${BALL_SVG('icO')}<span>${opp}</span></div></div>
    <div class="field"><div id="ball" class="fb" style="left:50%"></div></div>
    <div class="spd">${Object.entries(SPEEDS).map(([k,v])=>`<button class="seg ${S.speed===k?'on':''}" data-s="${k}">${v.label}</button>`).join('')}</div>
  </div>
  <h2 style="margin-top:12px">${W.title}</h2>
  <div id="feed" class="feed"></div>
  <div class="bar"><button class="ghost" id="skip">Skip to final</button><span class="cap" id="prog"></span></div>`;
  const feed=$('#feed'); let k=0;
  const show=p=>{ $('#sD').textContent=p.score[denHome?0:1]; $('#sO').textContent=p.score[denHome?1:0];
    $('#clk').textContent=p.clock; $('#dd').textContent=p.marker?'':`${p.pos} ball · ${['','1st','2nd','3rd','4th'][p.down]||''} & ${p.togo}`;
    const ballX = p.pos==='DEN' ? (100-p.ball) : p.ball; $('#ball').style.left=Math.max(2,Math.min(98,ballX))+'%';
    $('#icD').classList.toggle('on', !p.marker && p.pos==='DEN'); $('#icO').classList.toggle('on', !p.marker && p.pos!=='DEN'); };
  const line=(html,cls)=>{ const el=document.createElement('div'); el.className='pl '+(cls||''); el.innerHTML=html; feed.prepend(el); };
  const sc=p=>`${p.score[denHome?0:1]}–${p.score[denHome?1:0]}`;
  const fmt=p=>[`<span class="mono muted">${p.clock}</span> ${p.text}${p.td||p.fg?` <b class="mono">DEN ${sc(p)}</b>`:''}`, (p.td?'td ':'')+(p.to||p.inj?'to ':'')+(p.marker?'mk ':'')+(p.pos==='DEN'?'us':'them')];
  const driveLine=d=>[`${d.team} drive: ${d.plays} play${d.plays===1?'':'s'}, ${d.yds||0} yds → <b>${d.result}</b>`, 'drv '+(d.team==='DEN'?'us':'them')];
  function finish(){ clearTimeout(timer); timer=null; const cb=W.done; S.watch=null; cb(); }
  function step(){
    const sp=S.speed; if(sp==='final') return finish();
    while(k<items.length){
      const p=items[k], nx=items[k+1]; k++;
      const showIt = sp==='all' || p.key || p.marker;
      if(showIt){ const [h,c]=fmt(p); line(h,c); }
      show(nx&&!nx.marker&&!nx.inj?nx:p);
      const ended = p.d>=0 && !p.inj && (!nx || (nx.d!==p.d && !nx.inj) || (nx.inj && items[k+1] && items[k+1].d!==p.d)), dv=ended?g.drives[p.d]:null;
      if(dv && !dv.shown){ dv.shown=1; const [h,c]=driveLine(dv); line(h,c); }
      $('#prog').textContent=`${Math.round(k/items.length*100)}%`;
      if(showIt||dv){ timer=setTimeout(step, SPEEDS[sp].ms); return; }
    }
    line(`<b>Final: DEN ${sc(items[items.length-1])}</b>`,'mk'); timer=setTimeout(finish, 1200);
  }
  app.querySelectorAll('.seg').forEach(b=>b.onclick=()=>{ S.speed=b.dataset.s; try{ if(S.speed!=='final') localStorage.setItem('bop_speed',S.speed); }catch(e){} app.querySelectorAll('.seg').forEach(x=>x.classList.toggle('on',x===b)); clearTimeout(timer); step(); });
  $('#skip').onclick=finish;
  step();
}

// ---------- SEASON SCREENS ----------
function season(app){
  if(S.mode==='watch') return watch(app);
  if(S.mode==='signed') return signed(app);
  if(S.mode==='deadline') return deadline(app);
  if(S.mode==='playoffs') return playoffScreen(app);
  if(S.mode==='done') return summary(app);
  return weekly(app);
}
function weekly(app){
  const s=S.sea, n=s.games.length, x=s.games[n-1], nextG=DATA.schedule[s.i];
  app.innerHTML=`<div class="step">Denver · 2022 season</div><h1>${n?`Week ${DATA.schedule[x.i].week}: ${recStr(s.games)}`:'Kickoff'}</h1>
   ${n?gameCard(x,true):'<p class="muted">Seventeen games, simulated snap by snap against each real 2022 opponent. Everyone starts healthy; injuries happen as you go. The trade deadline hits at the Week 9 bye. Use Key plays for a quick watch, Every play for the full log, or Final to jump to the score.</p>'}
   ${s.dealNote?`<div class="box deal"><b>Deadline deal.</b> ${s.dealNote}</div>`:''}
   ${injuryReport()}
   ${s.i<17?`<div class="box note"><b>Next up:</b> Wk ${nextG.week} ${nextG.home?'vs':'@'} ${CITY[nextG.opp]}. ${SCOUT[nextG.opp]}.${s.oppOut[s.i]?` <b>Their starting QB is out this week.</b>`:''}</div>`:''}
   ${n>1?`<h2>Earlier</h2>${s.games.slice(0,n-1).reverse().map(g=>gameCard(g,false)).join('')}`:''}
   <div class="bar">${s.i<17?`<div class="skip"><select id="skipTo" aria-label="Skip ahead">${skipOptions()}</select><button class="ghost" id="skipGo">Skip</button></div>`:''}<button id="nx">${s.i<17?(s.i===8&&!s.dl.done?'Go to trade deadline':(n?'Play next game':'Play week 1')):'See the final standings'}</button></div>`;
  $('#nx').onclick=()=>{
    if(s.i===8 && !s.dl.done){ S.mode='deadline'; return render(); }
    if(s.i<17){ const x=playOne(); S.watch={game:x.game, title:gameTitle(x), done:()=>{ S.mode='weekly'; render(); }}; S.mode='watch'; return render(); }
    if(!s.po) startPlayoffs(); S.mode='playoffs'; render();
  };
  if(s.i<17) $('#skipGo').onclick=()=>skipTo($('#skipTo').value);
}
function skipOptions(){
  const s=S.sea, o=[];
  if(!(s.i===8 && !s.dl.done)) o.push(['next','Next game']);
  if(s.i<8 && !s.dl.done) o.push(['deadline','Trade deadline']);
  o.push(['end','End of regular season'],['all','Through the playoffs (if you make it)']);
  return o.map(([v,l])=>`<option value="${v}">${l}</option>`).join('');
}
function skipTo(v){
  const s=S.sea;
  if(v==='all'){ s.auto=true; return advance(); }
  const target = v==='deadline'?8 : v==='end'?17 : v==='next'?s.i+1 : +v;
  s.pendingSkip = target;
  while(s.i<target){ if(s.i===8 && !s.dl.done){ S.mode='deadline'; return render(); } playOne(); }
  s.pendingSkip = null;
  if(s.i===8 && !s.dl.done){ S.mode='deadline'; return render(); }
  if(s.i>=17){ if(!s.po) startPlayoffs(); S.mode='playoffs'; return render(); }
  S.mode='weekly'; render();
}
function canAfford(t){ const p={...S.sea.picks}; if(S.sea.sellSel) p[1]=(p[1]||0)+1;
  for(const r of [...t.need].sort((a,b)=>a-b)){ let got=false; for(let k=r;k>=1;k--){ if(p[k]>0){ p[k]--; got=true; break; } } if(!got) return false; } return true; }
function deadline(app){
  const s=S.sea, rec=recStr(s.games);
  app.innerHTML=`<div class="step">Week 9 bye · trade deadline</div><h1>Deadline day. You're ${rec}.</h1>
  <p class="muted">Real players who were traded or on the block at the 2022 deadline, at the prices paid or reported. Names stay hidden until the deal is done. Pick one, or stand pat. New arrivals play from Week 10.</p>
  ${injuryReport()}
  ${typeof DEN_MID!=='undefined'?`<div class="box"><b>Biggest needs right now</b><table style="margin-top:6px">${DEN_MID.filter(n=>n.level!=='Low').sort((x,y)=>['Critical','High','Medium'].indexOf(x.level)-['Critical','High','Medium'].indexOf(y.level)).slice(0,4).map(n=>`<tr><td><b>${({QB:'Quarterback',RB:'Running back',WR:'Wide receiver',TE:'Tight end',DL:'Defensive line',LB:'Linebacker',DB:'Defensive back'})[n.grp]}</b> <span class="muted" style="font-size:13px">${n.why} in real life</span></td><td class="r"><span class="need n-${n.level}">${n.level}</span></td></tr>`).join('')}</table></div>`:''}
  <div class="box"><b>Sell?</b><p class="note" style="margin:6px 0 8px">Miami is offering a 2023 1st-round pick, a 2024 4th and RB Chase Edmonds for <b>Bradley Chubb</b> (5.5 sacks in 8 games). That 1st can fund a trade below.</p>
   <label class="chk"><input type="checkbox" id="sell" ${s.sellSel?'checked':''}> Trade Bradley Chubb to Miami</label></div>
  <div class="box note" style="margin-bottom:0"><b>Your 2023 picks:</b> ${Object.entries(s.picks).filter(([r,v])=>v>0).map(([r])=>({1:'1st',2:'2nd',3:'3rd'}[r]||r+'th')).join(', ')}${s.sellSel?' + Miami\'s 1st':''}${S.qb==='wilson'?' (your 1st and 2nd went to Seattle)':S.qb==='watson'?' (your 1st and 4th went in the QB trade)':''}</div>
  <div class="spd filt" style="margin-top:12px">${['All','RB','WR','TE','LB','EDGE'].map(p=>`<button class="seg ${(s.filt||'All')===p?'on':''}" data-f="${p}">${p}</button>`).join('')}</div>
  ${cardsHTML(TARGETS.filter(t=>!s.filt||s.filt==='All'||t.pos===s.filt||t.id===s.dlSel), s.dlSel, {trade:true, over:o=>!canAfford(o), overMsg:'You don\'t have the picks for this'})}
  <div class="bar"><button class="ghost" id="pat">${s.dlSel?'Clear pick':'Stand pat'}</button><button id="go">${s.dlSel||s.sellSel?'Make the deal':'Stand pat'}</button></div>`;
  $('#sell').onchange=ev=>{ s.sellSel=ev.target.checked; if(s.dlSel && !canAfford(by(TARGETS,s.dlSel))) s.dlSel=null; const y=window.scrollY; render(); window.scrollTo(0,y); };
  bindCards(app, id=>{ s.dlSel = s.dlSel===id?null:id; render(); });
  app.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{ s.filt=b.dataset.f; const y=window.scrollY; render(); window.scrollTo(0,y); });
  $('#pat').onclick=()=>{ if(s.dlSel){ s.dlSel=null; render(); } else { finishDeadline(); } };
  $('#go').onclick=finishDeadline;
}
function finishDeadline(){ const s=S.sea; s.dl={done:true, buy:s.dlSel, sell:s.sellSel}; S.dist=null;
  const t=s.dlSel?by(TARGETS,s.dlSel):null, bits=[];
  if(t) bits.push(`You acquired <b>${DL[t.id].name}</b> (${t.tag}, ${t.pos}) for ${t.cost.replace(/ \((estimated|reported[^)]*)\)/,'')}. He plays from Week 10.`);
  if(s.sellSel) bits.push('Bradley Chubb is headed to Miami.');
  s.dealNote = bits.join(' ');
  if(s.auto) return advance();
  if(s.pendingSkip!=null){ const t2=s.pendingSkip; s.pendingSkip=null; return skipTo(t2===17?'end':String(t2)); }
  S.mode='weekly'; render(); }
function playoffScreen(app){
  const s=S.sea, po=s.po, r=s.rec, afc=po.afc, den=r.DEN, nm=denNextPlayoff();
  const tbl = afc.map((t,i)=>`<tr class="${t==='DEN'?'me':''}"><td>${i+1}. ${CITY[t]}</td><td class="r">${r[t].w}–${r[t].l}${r[t].t?'–'+r[t].t:''}</td></tr>`).join('');
  const last = po.results.length ? po.results[po.results.length-1] : null;
  const lastHTML = last ? `<div class="box"><b>${last.round} results</b><table style="margin-top:6px">${last.games.map(g=>`<tr class="${g.h==='DEN'||g.a==='DEN'?'me':''}"><td>${CITY[g.a]} @ ${CITY[g.h]}${g.neutral?' (neutral)':''}</td><td class="r">${g.as}–${g.hs} · <b>${g.win}</b></td></tr>`).join('')}</table></div>` : '';
  const denG = po.denGames.length ? gameCard(po.denGames[po.denGames.length-1], true) : '';
  let head, btn;
  if(!po.denSeed){ head=`<h1>${den.w}–${den.l}${den.t?'–'+den.t:''}. Out of the playoffs.</h1><p>Seven AFC teams got in. You weren't one of them.</p>`; btn='Season summary'; }
  else if(po.denAlive && nm){ head=`<h1>${po.round===0?`You're in: the ${['','1st','2nd','3rd','4th','5th','6th','7th'][po.denSeed]} seed.`:`On to the ${ROUNDS[po.round]}.`}</h1><p>Next: ${ROUNDS[po.round]} ${nm.neutral?'vs':nm.h==='DEN'?'vs':'@'} ${CITY[nm.h==='DEN'?nm.a:nm.h]}.</p>`; btn=`Play the ${ROUNDS[po.round]}`; }
  else if(po.denAlive && !nm){ head=`<h1>First-round bye.</h1><p>The 1 seed rests while the Wild Card round plays out.</p>`; btn='Sim the Wild Card round'; }
  else { head = po.champ==='DEN' ? `<h1>Champions.</h1>` : `<h1>Season over.</h1><p>Eliminated in the ${po.denGames.length?po.denGames[po.denGames.length-1].round:''}.</p>`; btn='Season summary'; }
  app.innerHTML=`<div class="step">Denver · 2022 postseason</div>${head}${denG}${lastHTML}
   ${po.round===0?`<div class="box"><b>AFC playoff picture</b><table style="margin-top:6px">${tbl}</table><div class="muted note">Other teams' records are their real 2022 results, adjusted for their games against you.</div></div>`:''}
   ${po.denAlive?injuryReport():''}
   <div class="bar"><button class="ghost" id="rest">${po.denAlive?'Sim the rest':''}</button><button id="nx">${btn}</button></div>`;
  if(!po.denAlive){ $('#rest').style.visibility='hidden'; }
  $('#rest').onclick=()=>{ s.auto=true; advance(); };
  $('#nx').onclick=()=>{
    if(!po.denAlive || po.round>3){ S.mode='done'; return render(); }
    if(!nm){ playPlayoffRound(); return render(); }
    const H=playoffTeam(nm.h), A=playoffTeam(nm.a), g=ENGINE.playGame(H,A,{playoff:true, neutral:!!nm.neutral});
    S.watch={game:g, title:`${ROUNDS[po.round]} · ${nm.h==='DEN'||nm.neutral?'vs':'@'} ${CITY[nm.h==='DEN'?nm.a:nm.h]}`, done:()=>{ playPlayoffRound(false, g); S.mode='playoffs'; render(); }};
    S.mode='watch'; render();
  };
}

// ---------- SUMMARY + DISTRIBUTION ----------
function totals(games){ const t={c:0,a:0,y:0,td:0,int:0,ry:0,rtd:0,esk:0,tsk:0,give:0,take:0,r:{},tr:{car:0,ryds:0,rec:0,reyds:0,td:0,sk:0,int:0}}; games.forEach(x=>{ t.c+=x.qb.cmp;t.a+=x.qb.att;t.y+=x.qb.yds;t.td+=x.qb.td;t.int+=x.qb.int;t.ry+=x.rush.yds;t.rtd+=x.rush.td;t.tsk+=x.sacks;t.give+=x.giveaways;t.take+=x.takeaways; if(x.edge)t.esk+=x.edge.sk;
  if(x.rook&&!x.rook.out) for(const k in x.rook) if(typeof x.rook[k]==='number') t.r[k]=(t.r[k]||0)+x.rook[k]; if(x.trade) for(const k in t.tr) t.tr[k]+=x.trade[k]||0; }); return t; }
function identity(t,pf,pa){ const s=[], w=[], g=17;
  (t.ry/g>=130?s:t.ry/g<100?w:[]).push(`Run game: ${Math.round(t.ry/g)} yds/game`);
  (t.y/g>=240?s:t.y/g<195?w:[]).push(`Passing: ${Math.round(t.y/g)} yds/game`);
  (t.give<=15?s:t.give>=25?w:[]).push(`Turnovers: ${t.give} given, ${t.take} taken`);
  (t.tsk>=48?s:t.tsk<34?w:[]).push(`Pass rush: ${t.tsk} sacks`);
  (pa/g<=19?s:pa/g>=24?w:[]).push(`Scoring defense: ${(pa/g).toFixed(1)} pts/game`);
  (pf/g>=23?s:pf/g<18?w:[]).push(`Scoring offense: ${(pf/g).toFixed(1)} pts/game`);
  return {s,w}; }
function poResult(po){ if(!po||!po.denSeed) return 'Missed the playoffs'; if(po.champ==='DEN') return 'Won the championship'; const last=po.denGames[po.denGames.length-1]; return last?`Lost in the ${last.round} (${po.denSeed} seed)`:`${po.denSeed} seed`; }
function summary(app){
  const s=S.sea, reg=s.games, t=totals(reg), q=by(QBS,S.qb), e=by(EDGES,S.edge), d=S.pick?by(DRAFT,S.pick):null, tr=s.dl.buy?by(TARGETS,s.dl.buy):null, L=labels(ch(),s.dl);
  const pf=reg.reduce((a,x)=>a+x.a,0), pa=reg.reduce((a,x)=>a+x.b,0), id=identity(t,pf,pa);
  const rl = d ? (d.pos==='WR'? `${t.r.rec||0} rec, ${f1(t.r.yds||0)} yds, ${t.r.td||0} TD` : d.id==='cross'?'Started at right tackle':`${t.r.sk||0} sack${t.r.sk===1?'':'s'}, ${t.r.int||0} INT`) : '';
  const injCount = s.injLog.length, bigInj = s.injLog.filter(j=>j.dur>=4).map(j=>`${j.name} (${j.what})`);
  const reveal = [q,e,d,tr].filter(Boolean).filter(o=>o.id!=='none').map(o=>{
    const nm = P[o.id]?P[o.id].name:DL[o.id].name; let after=o.after;
    if(tr && o===tr){ const sec=DL[o.id].second; after += sec ? ` Rest of 2022 there: ${tr.kind==='rb'?`${sec.car} car, ${f1(sec.ruyds)} yds, ${sec.rec} rec, ${sec.reyds} yds`:tr.kind==='lb'||tr.kind==='edge'?`${sec.tkl} tkl, ${sec.sk} sacks`:`${sec.rec} rec, ${sec.reyds} yds, ${sec.retd} TD`} in ${sec.g} games.` : ' Barely played the rest of 2022.'; }
    return `<div class="card"><div class="top"><span class="tag">${o.tag}</span><span class="cost">${o===q?'Quarterback':o===e?'Pass rusher':o===d?'Pick #9':'Deadline trade'}</span></div><div class="name">${nm}</div>${after?`<div class="note">${after}</div>`:''}${o.id==='lock'||o.id==='teddy'?'<div class="note muted">He barely played in 2022, so his "real" games blend that little 2022 sample with his recent seasons.</div>':''}</div>`; }).join('');
  app.innerHTML = `
  <div class="step">Denver · 2022 season</div>
  <h1>Your season: ${recStr(reg)}</h1>
  <p><b>${poResult(s.po)}.</b> ${pf} points for, ${pa} against. The real team went <b>5–12</b> (287–359), missed the playoffs and fired its head coach before the season ended.</p>
  ${s.po&&s.po.denGames.length?`<div class="box"><b>Playoffs</b><table style="margin-top:6px">${s.po.denGames.map(x=>`<tr><td>${x.round} · ${x.home?'vs':(x.pm&&x.pm.neutral?'vs':'@')} ${CITY[x.opp]}</td><td class="r"><span class="${x.a>x.b?'W':'L'}">${x.a>x.b?'W':'L'}</span> ${x.a}–${x.b}</td></tr>`).join('')}</table></div>`:''}
  <div class="vs">
   <div class="box" style="text-align:left"><div class="sec good" style="margin-top:0">Strengths</div>${id.s.length?id.s.map(x=>`<div class="note" style="margin-top:4px">${x}</div>`).join(''):'<div class="note muted">Nothing stood out</div>'}</div>
   <div class="box" style="text-align:left"><div class="sec bad" style="margin-top:0">Struggles</div>${id.w.length?id.w.map(x=>`<div class="note" style="margin-top:4px">${x}</div>`).join(''):'<div class="note muted">No glaring holes</div>'}</div>
  </div>
  <h2 style="margin-top:16px">Season stats</h2>
  <div class="box"><table>
   <tr><td>${L.qb}${S.qb==='watson'?' + backup':''}</td><td class="r">${t.c}/${t.a}, ${f1(t.y)} yds, ${t.td} TD, ${t.int} INT</td></tr>
   <tr><td>Team rushing</td><td class="r">${f1(t.ry)} yds, ${t.rtd} TD</td></tr>
   <tr><td>Team sacks</td><td class="r">${t.tsk}</td></tr>
   ${L.edge?`<tr><td>${L.edge}</td><td class="r">${t.esk} sacks</td></tr>`:''}
   ${d?`<tr><td>${L.rook} (rookie)</td><td class="r">${rl}</td></tr>`:''}
   ${tr?`<tr><td>${L.trade} (Wk 10 on)</td><td class="r">${tradeLine(t.tr, tr.kind)}</td></tr>`:''}
   <tr><td>Injuries</td><td class="r">${injCount}${bigInj.length?` · major: ${bigInj.slice(0,3).join(', ')}`:''}</td></tr>
   <tr><td>Deadline</td><td class="r">${tr?tr.tag+' acquired':'Stood pat'}${s.dl.sell?' · sold Chubb':''}</td></tr>
  </table></div>
  <div id="dist"><div class="box"><b>Replaying your roster ${NS} more times…</b><div class="muted note">Full seasons with injuries and playoffs. Takes a few seconds.</div></div></div>
  <h2>How your moves played out in real life</h2>
  <div class="cards reveal">${reveal}</div>
  <h2>Game by game</h2>
  ${reg.map(x=>gameCard(x,false)).join('')}
  <div class="bar"><button class="ghost" id="again">Replay season</button><button id="restart">New offseason</button></div>`;
  $('#again').onclick=()=>{ newSeason(); render(); };
  $('#restart').onclick=()=>{Object.assign(S,{step:0,qb:null,edge:null,pick:null,sea:null,mode:null});render();};
  const c=ch(), dl=s.dl, real={qb:'wilson',edge:'gregory',pick:null};
  const after = base => distribution('real',c,dl,NS, rd=> distribution('paper',c,dl,Math.round(NS/2), pp=> drawDist(rd,pp,base)));
  if(S.baseline) after(S.baseline); else distribution('real',real,{done:true,buy:null,sell:true},NS, b=>{ S.baseline=b; after(b); });
}
// fast season for the distribution: same engine, injuries (real only), deadline move, standings, playoffs
function fastSeason(kind, c, dl){
  const ctx={ch:c, dl:{...dl, done:false}, dlDone:false, inj:kind==='real'?{}:null}, hid=hiddenNames(c,dl), keys=denKeys(c,dl), games=[];
  for(let i=0;i<17;i++){
    if(i===8){ ctx.dlDone=true; ctx.dl=dl; }
    const sc=DATA.schedule[i], qo=Math.random()<OPP_QB_OUT, D=denverTeam(i,kind,ctx), O=oppTeam(sc.opp,qo,hid), g=sc.home?ENGINE.playGame(D,O):ENGINE.playGame(O,D);
    games.push({a:g.score.DEN, b:g.score[sc.opp], opp:sc.opp});
    if(ctx.inj){ const w=sc.week; keys.forEach(k=>{ if(out(ctx.inj,k.k,i)) return; if(k.k==='TRADE'&&w<10) return; if(S.injOn && Math.random()<k.rate*INJ_SCALE){ ctx.inj[k.k]={back:i+1+rollDuration()}; } }); }
  }
  const r=standings(games), afc=seeds('AFC',r), seed=afc.indexOf('DEN')+1, w=games.filter(x=>x.a>x.b).length;
  let rounds=0, champ=false;
  if(seed){ const po={afc, nfc:seeds('NFC',r), round:0, alive:{AFC:afc.slice(), NFC:[]}};
    const team=ab=> ab==='DEN'?denverTeam(17,kind,ctx):oppTeam(ab,false,hid);
    let alive=true, rd=0; const al=afc.slice();
    while(alive && rd<4){
      let opp=null, home=true;
      const sorted=al.slice().sort((a,b)=>afc.indexOf(a)-afc.indexOf(b));
      if(rd===0){ if(seed===1){ rd++; for(const [x,y] of [[2,7],[3,6],[4,5]]){ const H=team(afc[x-1]),A=team(afc[y-1]),g=ENGINE.playGame(H,A,{playoff:true}); const lose=g.score[afc[x-1]]>g.score[afc[y-1]]?afc[y-1]:afc[x-1]; al.splice(al.indexOf(lose),1);} continue; }
        const pair=[[2,7],[3,6],[4,5]].find(p=>p.includes(seed)); opp=afc[(pair[0]===seed?pair[1]:pair[0])-1]; home=pair[0]===seed;
        for(const [x,y] of [[2,7],[3,6],[4,5]]) if(!(x===seed||y===seed)){ const g=ENGINE.playGame(team(afc[x-1]),team(afc[y-1]),{playoff:true}); const lose=g.score[afc[x-1]]>g.score[afc[y-1]]?afc[y-1]:afc[x-1]; al.splice(al.indexOf(lose),1); } }
      else if(rd===1){ const s2=al.slice().sort((a,b)=>afc.indexOf(a)-afc.indexOf(b)); const i=s2.indexOf('DEN'); const pairs=[[0,3],[1,2]]; const p=pairs.find(p=>p.includes(i)); const oi=p[0]===i?p[1]:p[0]; opp=s2[oi]; home=i<oi;
        const other=pairs.find(q=>q!==p); const g=ENGINE.playGame(team(s2[other[0]]),team(s2[other[1]]),{playoff:true}); const lose=g.score[s2[other[0]]]>g.score[s2[other[1]]]?s2[other[1]]:s2[other[0]]; al.splice(al.indexOf(lose),1); }
      else if(rd===2){ opp=al.find(x=>x!=='DEN'); home=afc.indexOf('DEN')<afc.indexOf(opp); }
      else { opp=['PHI','SF','KC','BUF','CIN','DAL'][Math.floor(Math.random()*2)]; if(opp==='DEN') opp='PHI'; home=false; }
      const D=team('DEN'), O=oppTeam(opp,false,hid), g=home?ENGINE.playGame(D,O,{playoff:true, neutral:rd===3}):ENGINE.playGame(O,D,{playoff:true, neutral:rd===3});
      if(g.score.DEN>g.score[opp]){ rd++; rounds=rd; al.splice(al.indexOf(opp),1); if(rd===4) champ=true; } else alive=false;
    }
  }
  return {w, made:!!seed, champ};
}
function distribution(kind, c, dl, n, done){
  const wins=new Array(18).fill(0); let i=0, tot=0, made=0, champ=0;
  (function chunk(){ const end=Math.min(n,i+25); for(;i<end;i++){ const r=fastSeason(kind,c,dl); wins[r.w]++; tot+=r.w; made+=r.made; champ+=r.champ; } if(i<n) setTimeout(chunk,0); else done({wins,avg:tot/n,po:made/n,sb:champ/n}); })();
}
const NS=300;
function drawDist(real,paper,base){
  const el=$('#dist'); if(!el) return; const max=Math.max(...real.wins), diff=real.avg-base.avg, pctS=v=>Math.round(v*100)+'%';
  el.innerHTML=`<h2>${diff>0.25?`Over ${NS} seasons, you beat history`:(diff<-0.25?`Over ${NS} seasons, history wins`:`Over ${NS} seasons, about even with history`)}</h2>
  <div class="vs">
    <div class="box" style="text-align:center"><div class="big">${paper.avg.toFixed(1)}</div><div class="muted">wins on paper</div></div>
    <div class="box" style="text-align:center"><div class="big" style="color:${diff>=0?'var(--good)':'var(--bad)'}">${real.avg.toFixed(1)}</div><div class="muted">wins in reality</div></div>
  </div>
  <div class="box"><table>
   <tr><td></td><td class="r">Your build</td><td class="r">Real roster</td></tr>
   <tr><td>Average wins</td><td class="r">${real.avg.toFixed(1)}</td><td class="r">${base.avg.toFixed(1)}</td></tr>
   <tr><td>Made the playoffs</td><td class="r">${pctS(real.po)}</td><td class="r">${pctS(base.po)}</td></tr>
   <tr><td>Won the championship</td><td class="r">${pctS(real.sb)}</td><td class="r">${pctS(base.sb)}</td></tr>
  </table></div>
  <p class="note">"On paper" uses each player's stats before 2022 (and before the deadline for trade targets), plus scheme fit and team needs, with no injuries. "Reality" uses what they actually did in 2022, with injuries. The real roster is Denver's actual moves (including selling Chubb), replayed the same way.</p>
  <div class="box"><b>Win distribution</b>
    <div class="hist">${real.wins.map((c,w)=>`<div class="${w===5?'real':''}" style="height:${(c/max*100).toFixed(1)}%" title="${w} wins: ${(c/NS*100).toFixed(1)}%"></div>`).join('')}</div>
    <div class="hlab">${real.wins.map((c,w)=>`<span>${w}</span>`).join('')}</div>
    <div class="muted" style="font-size:12px;margin-top:4px">Dark bar = the real result (5 wins)</div>
  </div>`;
}
render();
}
