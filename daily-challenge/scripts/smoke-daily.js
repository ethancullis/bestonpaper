// Needs jsdom (npm i jsdom) and the require path below pointed at it. Run: Y=2023 T=MIN node smoke-daily.js
// Click through the daily page in jsdom with a stubbed server.
const {JSDOM}=require('/tmp/pw/node_modules/jsdom'); const fs=require('fs'); const R='/home/claude/bestonpaper/';
const html=fs.readFileSync(R+'daily-challenge/public/index.html','utf8');
const Y=+(process.env.Y||2023), T=process.env.T||'MIN'; let posted=null; const store=global.__store||{};
function mk(pre){ return new JSDOM(html,{runScripts:'dangerously', pretendToBeVisual:true, url:'https://bestonpaper.test/daily', beforeParse(w){ w.scrollTo=()=>{}; if(pre) w.localStorage.setItem(pre[0],pre[1]);
  w.fetch=async(u,o)=>{ u=String(u); const ok=b=>({ok:true,status:200,json:async()=>b});
    if(u.startsWith('/api/today')) return ok({day:'2026-12-14', nextResetAt:new Date(Date.now()+3600e3).toISOString(), seed:987654321, team:{season:Y, abbr:T, name:'Test', real:{wins:13,losses:4,ties:0}}, ...(process.env.PLAYED?{result:{record:'10-7',team:{season:Y,name:'Test',real:{wins:13,losses:4,ties:0}},ranking:{players:3,betterThanPct:50,averageWins:9.1},similar:{season:2019,name:'Rams',record:'9-7',coach:'Sean McVay',playoffs:'Missed the playoffs'}}}:{})});
    if(u.startsWith('/api/finish')){ posted=JSON.parse(o.body); return ok({result:{saved:true, record:'x', ranking:{players:1,betterThanPct:null,averageWins:posted.wins}, similar:{season:2019,name:'Los Angeles Rams',record:'9-7',coach:'Sean McVay',playoffs:'Missed the playoffs'}, team:{season:Y}}}); }
    const p=u.replace(/^\/seasons\//,''); return ok(JSON.parse(fs.readFileSync(R+'seasons/'+p,'utf8'))); };
  w.localStorage.clear && 0; w.__errs=[]; w.addEventListener('error',e=>w.__errs.push(e.message)); } }); }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const txt=w=>w.document.querySelector('#app').textContent.replace(/\s+/g,' ');
(async()=>{
  let dom=mk(), w=dom.window, q=s=>w.document.querySelector(s), qa=s=>[...w.document.querySelectorAll(s)];
  await sleep(300); console.log('INTRO:', txt(w).slice(0,200));
  q('#next').click(); await sleep(20); console.log('MARKET:', txt(w).slice(0,260));
  // two free agents, one trade
  let cards=qa('.card[data-id]:not(.off)'); cards[0].click(); await sleep(10); qa('.card[data-id]:not(.off):not(.sel)')[2].click(); await sleep(10);
  q('[data-tab="tr"]').click(); await sleep(10); const tc=qa('.card[data-id]:not(.off):not(.sel)'); console.log('trade cards', tc.length, tc[0]&&tc[0].querySelector('.cost').textContent); tc[0]&&tc[0].click(); await sleep(10);
  console.log('MOVES BOX:', q('.box b') && qa('.box')[1].textContent.replace(/\s+/g,' ').slice(0,300));
  q('#next').click(); await sleep(20); console.log('STEP:', txt(w).slice(0,80));
  const dc=qa('.card[data-id]'); if(dc.length){ dc[1].click(); await sleep(10); q('#next').click(); await sleep(10); }
  console.log('REVIEW:', txt(w).slice(0,300));
  q('#lock').click(); await sleep(1500); console.log('SIGNED:', txt(w).slice(0,400));
  q('#wk').click(); await sleep(20);
  q('#skipTo').value='deadline'; q('#skipGo').click(); await sleep(20); console.log('DEADLINE:', txt(w).slice(0,240));
  const dlc=qa('.card[data-id]:not(.off)'); dlc[0]&&dlc[0].click(); await sleep(10); console.log('dl selected', qa('.card.sel').length); q('#go').click(); await sleep(20);
  console.log('AFTER DL:', (q('.deal')||{}).textContent);
  const before=txt(w).slice(0,60); const key=Object.keys(w.localStorage).find(k=>k.startsWith('bop_daily_')); const saved=w.localStorage.getItem(key);
  w.close(); dom=mk([key,saved]); w=dom.window; q=s=>w.document.querySelector(s); qa=s=>[...w.document.querySelectorAll(s)]; await sleep(1500);
  console.log('BEFORE RELOAD:', before); console.log('AFTER RELOAD:', txt(w).slice(0,60)); console.log('DEAL after reload:', (q('.deal')||{}).textContent);
  q('#skipTo').value='all'; q('#skipGo').click(); await sleep(3000);
  console.log('SUMMARY:', txt(w).slice(0,700)); console.log('POSTED:', JSON.stringify(posted)); console.log('ERRS', w.__errs);
  const saved2=w.localStorage.getItem(key); w.close(); dom=mk([key,saved2]); w=dom.window; q=s=>w.document.querySelector(s); await sleep(2500);
  console.log('RELOAD SUMMARY:', txt(w).slice(0,160)); w.close();
})().catch(e=>{console.error('FAIL',e);});
