"""Build the site: index.html (every team, 2011-2025, loads seasons/*.json) and denver-2022.html (hand-built featured scenario)."""
import os, re
d=os.path.dirname(os.path.abspath(__file__)); r=lambda f: open(os.path.join(d,f)).read()
head=r('src/head.html')
import json
den_mid=json.dumps(json.load(open(os.path.join(d,'seasons/2022/DEN.json')))['needs_mid'])
den=head+'<script>const DATA='+r('data/den2022.slim.json')+';const DEN_MID='+den_mid+';</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app3.js')+'\n</script>\n</body>\n</html>\n'
den=den.replace('<a href="/" data-nav="random">','<a href="/" data-nav="random">')
open(os.path.join(d,'denver-2022.html'),'w').write(den)
gen=head.replace('<title>Best on Paper</title>','<title>Best on Paper</title>')
gen=re.sub(r'<div class="footer">.*?</div>','<div class="footer">Prototype. Stats, team strengths, rosters, drafts and trades come from nflverse data; the play model is calibrated to real NFL play-by-play. Offseason options, deadline availability and cap figures are generated from that data and are estimates. Player names stay hidden until you lock in.</div>',gen,flags=re.S)
gen+='<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app4.js')+'\n</script>\n</body>\n</html>\n'
open(os.path.join(d,'index.html'),'w').write(gen); print('built', len(gen), len(den))

# ---- the daily challenge (/daily): the classic game's code, with src/daily.js replacing the parts that differ ----
def chunks(src):
    lines=src.split('\n')
    assert lines[0].strip()=='{' and lines[-1].strip() in ('}',''), 'app4.js should be one block'
    while lines and lines[-1].strip()=='': lines.pop()
    lines=lines[1:-1]; out=[]; cur=[]
    for ln in lines:
        if ln and not ln[0].isspace() and not ln.startswith('}') and cur: out.append(cur); cur=[]
        cur.append(ln)
    if cur: out.append(cur)
    def name(c):
        m=re.match(r'(?:async\s+)?function\s+(\w+)|(?:const|let|var)\s+(\w+)', c[0])
        return (m.group(1) or m.group(2)) if m else c[0].split('(')[0].split()[0] if c[0].strip() else ''
    return [(name(c),'\n'.join(c)) for c in out]
daily_src=r('src/daily.js')
over=set(re.findall(r'^(?:async\s+)?function\s+(\w+)|^(?:const|let)\s+(\w+)', daily_src, flags=re.M) and [a or b for a,b in re.findall(r'^(?:async\s+)?function\s+(\w+)|^(?:const|let)\s+(\w+)', daily_src, flags=re.M)])
drop=over|{'home','randomTeam','try{','{','if','window.addEventListener'}
kept=[]; dropped=[]
for n,c in chunks(r('src/app4.js')):
    (dropped if n in drop else kept).append((n,c))
prelude="""// seeded randomness for the daily: the same player gets the same season on a reload
window.RNG=(function(){ const nat=Math.random; let cur=nat;
  function mb(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  Math.random=function(){ return cur(); };
  return {seed:function(s){ cur=mb(s>>>0); }, free:function(){ cur=nat; }}; })();"""
dh=head.replace('<title>Best on Paper</title>','<title>Best on Paper: the daily NFL GM challenge</title>')
dh=dh.replace('<a class="logo" href="/"','<a class="logo" href="/daily"')
dh=dh.replace('<a href="/" data-nav="random">Random team</a><a href="/selectteam" data-nav="select">Pick a team</a>','<a href="/daily" data-nav="daily">Daily challenge</a><a href="/classic/" data-nav="classic">Classic game</a>')
assert 'data-nav="daily"' in dh, 'daily nav not set'
dh=re.sub(r'<div class="footer">.*?</div>','<div class="footer">One team a day, the same for everyone, with a new team at midnight Eastern. Stats, rosters, drafts and trades come from nflverse data; the play model is calibrated to real NFL play-by-play. Trade prices, cap figures and who is available are estimates built from that data. Player names stay hidden until you lock in.</div>',dh,flags=re.S)
daily=dh+'<script>\n'+prelude+'\n</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n{\n'+'\n'.join(c for _,c in kept)+'\n'+daily_src+'\n}\n</script>\n</body>\n</html>\n'
os.makedirs(os.path.join(d,'daily-challenge/public'),exist_ok=True)
open(os.path.join(d,'daily-challenge/public/index.html'),'w').write(daily)
print('daily', len(daily), 'kept', len(kept), 'replaced', sorted(n for n,_ in dropped))
