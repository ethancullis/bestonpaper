// Best on Paper play-by-play engine. Calibrated from 2022 nflverse play-by-play (DATA.league).
// Exposes ENGINE.playGame(home, away, opts) -> {plays, drives, score, stats}
var ENGINE = (function(){
  var L, K = {cmp:0.22, yds:0.64, int:1.0, run:2.4, sack:1.0, ymul:1.12, rmul:1.08, hfa:0.012}; // fit to 2022 team scoring (RMSE ~2 pts/game)
  function init(league){ L = league; }
  var rnd = Math.random;
  function qsample(qs){ // sample from percentile table, linear between knots
    var p = rnd()*100, q = L.q, i = 0;
    if (p <= q[0]) return qs[0] - (rnd()<.5?1:0);
    if (p >= q[q.length-1]) return qs[qs.length-1] + Math.floor(-Math.log(rnd())*14);
    while (q[i+1] < p) i++;
    var t = (p - q[i])/(q[i+1]-q[i]); return Math.round(qs[i] + t*(qs[i+1]-qs[i]) + (rnd()-.5));
  }
  function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
  function bucket(d){ return d<=2?'S':(d<=6?'M':'L'); }

  // team: {abbr, offPass, offRun, defPass, defRun, passRate, sackOff, sackDef, names:{qb, rb:[..], tg:[{tag,w}], edge, ...}}
  function playGame(H, A, o){
    o = o || {};
    var st = {qtr:1, clock:900, pos: rnd()<.5?H:A, ball:75, down:1, togo:10, score:{}, ot:false, otPoss:0, half2Kick:null};
    st.score[H.abbr]=0; st.score[A.abbr]=0; st.half2Kick = st.pos===H?A:H;
    var plays=[], drives=[], stats={}, drive=null, n=0, playsCap=340;
    function S(team,who){ var k=team.abbr+'|'+who; return stats[k]||(stats[k]={team:team.abbr, who:who, cmp:0,att:0,pyds:0,ptd:0,int:0,sk:0,car:0,ryds:0,rtd:0,tgt:0,rec:0,reyds:0,retd:0,dsk:0,dint:0,dtkl:0,ff:0}); }
    function other(t){ return t===H?A:H; }
    function fmtClock(){ var c=Math.max(0,st.clock); return (st.qtr<=4?'Q'+st.qtr:'OT')+' '+Math.floor(c/60)+':'+('0'+(c%60)).slice(-2); }
    function los(){ var b=st.ball; return b>50? st.pos.abbr+' '+(100-b) : (b<50? other(st.pos).abbr+' '+b : '50'); }
    function log(text, flags){ var p={n:n++, d:drive?drives.length-1:-1, q:st.qtr, clock:fmtClock(), pos:st.pos.abbr, down:st.down, togo:st.togo, ball:st.ball, text:text, score:[st.score[H.abbr], st.score[A.abbr]]}; for(var k in flags) p[k]=flags[k]; plays.push(p); if(drive) drive.plays++; return p; }
    function newDrive(){ drive={team:st.pos.abbr, start:st.ball, startClock:st.clock, startQ:st.qtr, plays:0, result:''}; drives.push(drive); }
    function endDrive(res){ if(drive){ drive.result=res; drive.yds=drive.start-st.ball; drive.endQ=st.qtr; drive.endClock=st.clock; } drive=null; }
    function tick(s){ st.clock-=s; }
    function lateTrail(){ var off=st.pos, d=st.score[off.abbr]-st.score[other(off).abbr]; return {d:d, hurry:(st.qtr===2||st.qtr>=4)&&st.clock<=150&&(st.qtr===2||d<=0), late:st.qtr>=4&&st.clock<=300}; }
    function change(ball){ st.pos=other(st.pos); st.ball=ball; st.down=1; st.togo=Math.min(10,ball); }
    function kickoff(kickTeam){
      st.pos=other(kickTeam); var r=rnd(), ball=75;
      if(r<.6) ball=75; else if(r<.995){ ball=clamp(75+Math.round((rnd()-.45)*22),55,92); } else { ball=0; }
      if(ball===0){ st.score[st.pos.abbr]+=6; log(st.pos.abbr+' kickoff return TOUCHDOWN!', {key:1, td:1, big:1}); pat(st.pos); kickoff(st.pos); return; }
      st.ball=ball; st.down=1; st.togo=10; newDrive();
    }
    function pat(team){
      var ld=lateTrail(); var diff=st.score[team.abbr]-st.score[other(team).abbr];
      var go2 = st.qtr>=4 && st.clock<480 && (diff===-1||diff===-5||diff===-2||diff===-10);
      if(go2){ var ok=rnd()<.48; if(ok) st.score[team.abbr]+=2; log(team.abbr+' two-point try '+(ok?'is GOOD':'fails'), {key:1}); }
      else { var m=rnd()<.94; if(m) st.score[team.abbr]+=1; else log(team.abbr+' extra point is no good', {key:1}); }
    }
    function score(pts, label, flags){ st.score[st.pos.abbr]+=pts; flags=flags||{}; flags.key=1; return flags; }
    function endQuarterCheck(){
      if(st.clock>0) return false;
      if(st.qtr===2){ log('End of first half', {key:1, marker:1}); st.qtr=3; st.clock=900; endDrive('Half'); kickoff(other(st.half2Kick)); return true; }
      if(st.qtr===1||st.qtr===3){ st.clock=0; log('End of quarter '+st.qtr, {marker:1}); st.qtr++; st.clock=900; return false; }
      if(st.qtr===4){
        endDrive('End of game');
        if(st.score[H.abbr]===st.score[A.abbr] && !o.noOT){ log('Overtime', {key:1, marker:1}); st.qtr=5; st.clock=600; st.ot=true; st.otPoss=0; kickoff(rnd()<.5?H:A); return true; }
        st.over=true; return true;
      }
      if(st.qtr===5){ if(o.playoff && st.score[H.abbr]===st.score[A.abbr]){ log('End of overtime period, still tied', {key:1, marker:1}); st.clock=600; st.otPoss=Math.max(st.otPoss,2); return false; } endDrive('End of game'); st.over=true; return true; }
      return false;
    }
    function quality(off, def, kind){ // EPA/play above league for this matchup
      var h = o.neutral ? 0 : (off===H ? K.hfa : -K.hfa);
      return h + (kind==='pass' ? (off.offPass + def.defPass - L.league_epa.pass) : (off.offRun + def.defRun - L.league_epa.run));
    }
    function pickTarget(team){ var tg=team.names.tg, tot=0, i; for(i=0;i<tg.length;i++) tot+=tg[i].w; var r=rnd()*tot; for(i=0;i<tg.length;i++){ r-=tg[i].w; if(r<=0) return tg[i].tag; } return tg[0].tag; }
    function pickRusher(team){ var rb=team.names.rb, tot=0, i; for(i=0;i<rb.length;i++) tot+=rb[i].w; var r=rnd()*tot; for(i=0;i<rb.length;i++){ r-=rb[i].w; if(r<=0) return rb[i].tag; } return rb[0].tag; }
    function pickPassRusher(def){ var p=def.names.rush||[]; if(!p.length) return def.abbr+' defense'; var tot=0,i; for(i=0;i<p.length;i++) tot+=p[i].w; var r=rnd()*tot; for(i=0;i<p.length;i++){ r-=p[i].w; if(r<=0) return p[i].tag; } return p[0].tag; }
    // tackles for the players you added (def.tklr, built by the game); everyone else stays 'the defense'. Draws only when the list exists.
    function credTkl(def, pass){ var p=def.tklr; if(!p||!p.length) return; var r=rnd(), i; for(i=0;i<p.length;i++){ r-= pass?p[i].pp:p[i].pr; if(r<0){ S(def,p[i].tag).dtkl++; return; } } }
    function pickDB(def){ var p=def.names.cover||[]; if(!p.length||rnd()<.5) return def.abbr+' defense'; return p[Math.floor(rnd()*p.length)].tag; }

    function td(team){ endDrive('Touchdown'); pat(team); if(checkOTEnd(team,6)) return; kickoff(team); }
    function checkOTEnd(team,pts){ if(!st.ot) return false; st.otPoss++; if(pts>=6 && st.otPoss===1){ st.over=true; return true; } if(st.otPoss>=2 && st.score[H.abbr]!==st.score[A.abbr]){ st.over=true; return true; } return false; }
    function turnover(newBall, res){ endDrive(res); if(st.ot){ st.otPoss++; if(st.otPoss>=2 && st.score[H.abbr]!==st.score[A.abbr]){ st.over=true; return; } } change(newBall); newDrive(); }

    kickoff(other(st.pos));
    while(!st.over && n<playsCap){
      if(endQuarterCheck()){ if(st.over) break; continue; }
      var off=st.pos, def=other(off), lt=lateTrail();
      // kneel
      if(st.qtr>=4 && st.clock<=120 && lt.d>0 && st.down<=3 && st.clock <= (4-st.down)*40){ log(S(off,off.names.qb).who+' kneels', {}); tick(40); st.down++; if(st.clock<=0){ endDrive('End of game'); st.over = st.qtr===4 && st.score[H.abbr]!==st.score[A.abbr]; if(!st.over){ st.clock=0; } continue;} continue; }
      if(st.down===4){
        var dist=st.ball+17, z=Math.floor(st.ball/10)*10, b=bucket(st.togo), go=(L.go4[z+b]||0);
        if(lt.late && lt.d<0) go = lt.d>=-3 && dist<=50 ? 0 : (st.togo<=8 ? .9 : .6);
        if(lt.hurry && st.qtr===2) go = 0;
        if(st.ot && st.otPoss===1) { var need=st.score[def.abbr]-st.score[off.abbr]; if(need>3) go=1; }
        if(rnd()>=go){
          if(dist<=57 && (dist<=50 || rnd()<.6)){
            var fgk=Math.min(60,Math.floor(dist/5)*5), pm=L.fg[fgk.toFixed(1)]||L.fg[String(fgk)+'.0']||.4, made=rnd()<pm; tick(5);
            if(made){ st.score[off.abbr]+=3; log(off.abbr+' '+dist+'-yard field goal is GOOD', {key:1, fg:1}); endDrive('Field goal'); if(checkOTEnd(off,3)) break; kickoff(off); }
            else { log(off.abbr+' '+dist+'-yard field goal is NO GOOD', {key:1, miss:1}); turnover(Math.min(80,100-st.ball-7>20?100-st.ball-7:80), 'Missed FG'); }
            continue;
          }
          var net=Math.round(L.punt_net+(rnd()-.5)*16), nb=100-(st.ball-net); if(nb>=100||st.ball-net<=0) nb=80; tick(7);
          log(off.abbr+' punts, '+net+' net yards', {punt:1}); turnover(clamp(nb,1,99), 'Punt'); continue;
        }
      }
      var pr = st.down<4 ? (L.pass_rate[st.down+bucket(st.togo)]||.55) : (st.togo<=2?.4:.85);
      pr = pr + (off.passRate-.58)*.8;
      if(lt.hurry || (lt.late && lt.d<0)) pr = Math.max(pr,.85); if(st.qtr>=4 && lt.d>=8) pr *= .6;
      var qbName=off.names.qb, hurry=lt.hurry || (lt.late && lt.d<0);
      if(rnd()<pr){
        var q=quality(off,def,'pass'), sk=clamp(((off.sackOff+def.sackDef)/2)*K.sack,.02,.16);
        if(rnd()<sk){
          var sy=Math.round(L.sack_yds+(rnd()-.5)*6), rusher=pickPassRusher(def); st.ball=Math.min(99,st.ball+sy); st.togo+=sy; S(off,qbName).sk++; S(def,rusher).dsk++;
          var ffum=rnd()<.09;
          if(ffum && rnd()<.55){ S(def,rusher).ff++; log(rusher+' strip-sacks '+qbName+'! '+def.abbr+' recovers', {key:1, to:1, big:1, sack:1, by:rusher, def:def.abbr}); tick(30); turnover(100-st.ball, 'Fumble'); continue; }
          log(qbName+' sacked by '+rusher+' for -'+sy, {sack:1, by:rusher, def:def.abbr, key: def.names.mine&&def.names.mine.indexOf(rusher)>=0?1:0}); tick(hurry?20:40); st.down++;
          if(st.ball>=100){ st.score[def.abbr]+=2; log('SAFETY', {key:1}); endDrive('Safety'); st.pos=def; kickoff(off); }
          else if(st.down>4){ turnover(100-st.ball,'Downs'); }
          continue;
        }
        var tgt=pickTarget(off); S(off,qbName).att++; S(off,tgt).tgt++;
        var ip=clamp(L.int_rate*(1-K.int*q)*(hurry?1.25:1),.005,.08);
        if(rnd()<ip){ var db=pickDB(def); S(off,qbName).int++; S(def,db).dint++; var ry=Math.max(0,Math.round(rnd()*25-5)), nb2=clamp(100-st.ball+Math.round(rnd()*15)+ry,1,99), six=rnd()<.035;
          if(six){ log(qbName+' INTERCEPTED by '+db+', returned for a TOUCHDOWN', {key:1, to:1, big:1, def:def.abbr}); tick(15); endDrive('Pick-six'); st.pos=def; st.score[def.abbr]+=6; pat(def); if(checkOTEnd(def,6)) break; kickoff(def); continue; }
          log(qbName+' pass intended for '+tgt+' INTERCEPTED by '+db, {key:1, to:1, def:def.abbr}); tick(15); turnover(nb2,'Interception'); continue; }
        var cp=clamp(L.cmp_rate+K.cmp*q-(st.togo>12?.06:0),.4,.8);
        if(rnd()<cp){
          var y=Math.round(qsample(L.cmp_yds_q)*K.ymul*(1+K.yds*q)); if(st.down===3&&st.togo>8) y=Math.max(y, Math.round(st.togo*(rnd()<.45?1:.6)));
          y=Math.min(y, st.ball); S(off,qbName).cmp++; S(off,qbName).pyds+=y; S(off,tgt).rec++; S(off,tgt).reyds+=y;
          st.ball-=y;
          if(st.ball>0) credTkl(def, true);
          if(st.ball<=0){ S(off,qbName).ptd++; S(off,tgt).retd++; st.score[off.abbr]+=6; log(qbName+' to '+tgt+', '+y+' yards, TOUCHDOWN', {key:1, td:1, big:y>=20?1:0, yds:y}); tick(hurry?8:10); td(off); continue; }
          if(rnd()<L.fumble_lost_rec){ log(tgt+' catches for '+y+' but FUMBLES. '+def.abbr+' recovers', {key:1, to:1}); tick(20); turnover(100-st.ball,'Fumble'); continue; }
          var fd=y>=st.togo; log(qbName+' to '+tgt+' for '+y+(fd?', first down':''), {big:y>=25?1:0, key:y>=25?1:0, yds:y});
          tick(hurry?(rnd()<.5?6:14):(rnd()<.25?9:39));
        } else { log(qbName+' pass to '+tgt+' incomplete', {}); tick(8); y=0; fd=false; st.down++; if(st.down>4){ turnover(100-st.ball,'Downs'); } continue; }
      } else {
        var q2=quality(off,def,'run'), rb=pickRusher(off), yy=Math.round(qsample(L.run_yds_q)*K.rmul+K.run*q2*(rnd()<.5?1:2));
        if(st.togo<=1 && rnd()<.7) yy=Math.max(yy, rnd()<.75?1:0);
        yy=Math.min(yy, st.ball); S(off,rb).car++; S(off,rb).ryds+=yy; st.ball-=yy; if(st.ball>0) credTkl(def, false);
        if(st.ball<=0){ S(off,rb).rtd++; st.score[off.abbr]+=6; log(rb+' runs '+yy+' yards for a TOUCHDOWN', {key:1, td:1, big:yy>=20?1:0, yds:yy}); tick(6); td(off); continue; }
        if(rnd()<L.fumble_lost_run){ log(rb+' FUMBLES after '+yy+'. '+def.abbr+' recovers', {key:1, to:1}); tick(20); turnover(100-st.ball,'Fumble'); continue; }
        var fd2=yy>=st.togo; log(rb+(yy>=0?' runs for ':' stopped for ')+yy+(fd2?', first down':''), {big:yy>=20?1:0, key:yy>=20?1:0, yds:yy}); tick(hurry?(rnd()<.5?20:35):43);
        y=yy; fd=fd2;
      }
      if(st.ball>=100){ st.score[def.abbr]+=2; log('SAFETY', {key:1}); endDrive('Safety'); st.pos=def; kickoff(off); continue; }
      if(fd){ st.down=1; st.togo=Math.min(10, st.ball); }
      else { st.togo-=y; st.down++; if(st.down>4){ log(off.abbr+' turned over on downs', {key:1}); turnover(100-st.ball,'Downs'); } }
    }
    if(drive) endDrive('End of game');
    return {plays:plays, drives:drives, score:st.score, stats:stats, home:H.abbr, away:A.abbr};
  }
  return {init:init, playGame:playGame, K:K};
})();
if (typeof module !== 'undefined') module.exports = ENGINE;
