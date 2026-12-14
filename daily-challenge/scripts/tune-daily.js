// Needs jsdom (npm i jsdom) and the require path below pointed at it. Run: N=200 PER=8 node tune-daily.js
// Tuning harness for the daily: no moves vs random vs smart moves, against the real record.
const {JSDOM}=require('/tmp/pw/node_modules/jsdom'); const fs=require('fs'); const R='/home/claude/bestonpaper/';
const html=fs.readFileSync(R+'daily-challenge/public/index.html','utf8');
let API; const dom=new JSDOM(html,{runScripts:'dangerously', url:'https://example.test/daily', beforeParse(w){ w.__BOP_TEST=a=>{API=a;}; if(process.env.TUNE) w.__BOP_TUNE=JSON.parse(process.env.TUNE); }});
const W=dom.window; const J=p=>JSON.parse(fs.readFileSync(R+'seasons/'+p,'utf8'));
const league=J('league.json');
const N=+process.env.N||60, years=(process.env.Y||'2016,2017,2018,2019,2020,2021,2022,2023,2024,2025').split(',').map(Number), per=+process.env.PER||4;
let seed=12345; const rnd=()=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; };
function afford(A, adds, c){ const S=A.S; const room=Math.round(S.sea.cap*0.08*10)/10, used=adds.reduce((a,id)=>a+(A.byId(id).cost||0),0); if((c.cost||0)>room-used+1e-9) return false;
  if(c.how==='trade' && !A.picksFor([...A.tradeRounds(adds), c.round])) return false; return true; }
const lvl={Critical:3,High:2,Medium:1,Low:0};
function smart(A){ const S=A.S, adds=[], pool=[...S.pool.fa,...S.pool.tr];
  const needs={}; (S.team.needs_pre||[]).forEach(n=>needs[n.grp]=lvl[n.level]||0);
  for(let k=0;k<3;k++){ let best=null, bs=0;
    for(const c of pool){ if(adds.includes(c.id)||!afford(A,adds,c)) continue;
      const ks=A.keysOf(c.grp).filter(x=>!adds.some(id=>A.byId(id).grp===c.grp&&false)).map(x=>A.vsum(x.real)).sort((a,b)=>a-b);
      const taken=adds.filter(id=>A.byId(id).grp===c.grp).length; if(taken>=ks.length) continue; const weakest=ks[taken];
      const gain=A.vsum(A.V(c,'paper'))-weakest + A.FITV[A.fitFor(c,'pre')[0]]*1.2;
      const sc=gain*(1+0.25*(needs[c.grp]||0)) - (c.how==='trade'?0.004*(8-c.round)/7:0);
      if(sc>bs){ bs=sc; best=c; } }
    if(!best) break; adds.push(best.id); }
  return adds; }
function random3(A){ const S=A.S, adds=[], pool=[...S.pool.fa,...S.pool.tr]; for(let t=0;t<200&&adds.length<3;t++){ const c=pool[Math.floor(rnd()*pool.length)]; if(!adds.includes(c.id)&&afford(A,adds,c)) adds.push(c.id); } return adds; }
function draftSmart(A){ const d=A.S.team.draft; if(!d) return null; const needs={}; (A.S.team.needs_pre||[]).forEach(n=>needs[n.grp]=lvl[n.level]||0);
  let b=null,bs=-1e9; d.cands.forEach(c=>{ const s=(needs[c.grp]||0)*0.004 + A.FITV[A.fitFor(c,'pre')[0]] - (c.pick||0)*0.0002; if(s>bs){bs=s;b=c;} }); return b.id; }
function run(A, ch){ let w=0, hi=0, tot=0, po=0; const rw=A.S.team.record.w+A.S.team.record.t/2; const ws=[];
  for(let i=0;i<N;i++){ const r=A.S.fast?0:A.fastSeason('real',ch); ws.push(r.w); tot+=r.w; if(r.w>=rw+3) hi++; po+=r.made; }
  return {avg:tot/N, hi:hi/N, po:po/N}; }
const out={base:[],rand:[],smart:[]}; const t0=Date.now();
for(const y of years){ const idx=J('index.json'); const teams=Object.keys(idx.years[y]||{}); const pick=teams.sort(()=>rnd()-.5).slice(0,per);
  const market=J(y+'/market.json'), sea=J(y+'/season.json');
  for(const T of pick){ A_=API; API.setupTeam(y,T,sea,J(y+'/'+T+'.json'),league,market); const A=API, S=A.S; S.rngOn=false; A.calibrate();
    const mk=(adds,draft)=>({adds, draft, dl:{done:true, acq:S.team.acquired.map(c=>c.id), keep:[], buys:[]}});
    const real=S.team.draft?S.team.draft.real:null, rw=S.team.record.w;
    S.choice={adds:[],draft:real}; const b=run(A, mk([],real));
    const ra=random3(A), rd=S.team.draft?S.team.draft.cands[Math.floor(rnd()*S.team.draft.cands.length)].id:null; S.choice={adds:ra,draft:rd}; const r=run(A, mk(ra,rd));
    const sa=smart(A), sd=draftSmart(A); S.choice={adds:sa,draft:sd}; const s=run(A, mk(sa,sd));
    out.base.push({...b,rw}); out.rand.push({...r,rw}); out.smart.push({...s,rw});
    if(process.env.V) console.log(y,T,'real',rw,'base',b.avg.toFixed(1),'rand',r.avg.toFixed(1),'smart',s.avg.toFixed(1), sa.map(id=>A.byId(id).name+'('+A.byId(id).grp+')').join(', '));
  } }
const sum=k=>{ const l=out[k]; const m=f=>l.reduce((a,x)=>a+f(x),0)/l.length; return `${k}: avg ${m(x=>x.avg).toFixed(2)} vs real ${m(x=>x.rw).toFixed(2)} (diff ${m(x=>x.avg-x.rw).toFixed(2)}), 3+ above real ${(m(x=>x.hi)*100).toFixed(1)}%, playoffs ${(m(x=>x.po)*100).toFixed(0)}%`; };
console.log(sum('base')); console.log(sum('rand')); console.log(sum('smart')); console.log('secs',(Date.now()-t0)/1000);
