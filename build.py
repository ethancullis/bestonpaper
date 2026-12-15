"""Build the site: index.html (every team, 2011-2025, loads seasons/*.json) and denver-2022.html (hand-built featured scenario)."""
import os, re
d=os.path.dirname(os.path.abspath(__file__)); r=lambda f: open(os.path.join(d,f)).read()
# Shown in every page's footer. Teams are named by city only (LA and NY told apart by conference).
DISCLAIMER=('<div class="disclaimer" style="margin-top:8px">Best on Paper is an independent fan project. It is not affiliated with, '
  'endorsed by or sponsored by the National Football League, the NFL Players Association or any team. Teams are referred to by city, '
  'and player statistics are factual records drawn from public data. <a href="/terms">Terms of use</a></div>')
def disc(html):
    i=html.find('<div class="footer">'); assert i>=0, 'no footer'
    j=html.find('</div>', i); return html[:j]+DISCLAIMER+html[j:]
head=r('src/head.html')
# Link previews (X, iMessage, Slack and the like). The image is served from the repo so it updates with a push.
OG_IMG='https://raw.githubusercontent.com/ethancullis/bestonpaper/daily-challenge/brand/og.png'
OG_DESC='One real team and one real season every day. Sign free agents, make trades, draft, and play it out game by game. Can you beat what they really did?'
def og(h, title, url, desc=OG_DESC):
    e=lambda t: t.replace('&','&amp;').replace('"','&quot;')
    tags=(f'<meta name="description" content="{e(desc)}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Best on Paper">\n'
      f'<meta property="og:title" content="{e(title)}">\n<meta property="og:description" content="{e(desc)}">\n<meta property="og:url" content="{url}">\n'
      f'<meta property="og:image" content="{OG_IMG}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
      '<meta property="og:image:alt" content="Best on Paper: the daily football GM challenge">\n'
      f'<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="{e(title)}">\n<meta name="twitter:description" content="{e(desc)}">\n<meta name="twitter:image" content="{OG_IMG}">\n')
    i=h.find('</title>'); assert i>=0, 'no title'; i+=len('</title>\n')
    return h[:i]+tags+h[i:]
import json
den_mid=json.dumps(json.load(open(os.path.join(d,'seasons/2022/DEN.json')))['needs_mid'])
den=head+'<script>const DATA='+r('data/den2022.slim.json')+';const DEN_MID='+den_mid+';</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app3.js')+'\n</script>\n</body>\n</html>\n'
den=den.replace('<a href="/" data-nav="random">','<a href="/" data-nav="random">')
open(os.path.join(d,'denver-2022.html'),'w').write(disc(den))
gen=head.replace('<title>Best on Paper</title>','<title>Best on Paper</title>')
gen=og(gen,'Best on Paper: the classic football GM game','https://bestonpaper.com/classic/')
gen=re.sub(r'<div class="footer">.*?</div>','<div class="footer">Prototype. Stats, team strengths, rosters, drafts and trades come from nflverse data; the play model is calibrated to real pro football play-by-play. Offseason options, deadline availability and cap figures are generated from that data and are estimates. Player names stay hidden until you lock in.</div>',gen,flags=re.S)
gen+='<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app4.js')+'\n</script>\n</body>\n</html>\n'
open(os.path.join(d,'index.html'),'w').write(disc(gen)); print('built', len(gen), len(den))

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
dh=head.replace('<title>Best on Paper</title>','<title>Best on Paper: the daily football GM challenge</title>')
dh=og(dh,'Best on Paper: the daily football GM challenge','https://bestonpaper.com/daily')
dh=dh.replace('<a class="logo" href="/"','<a class="logo" href="/daily"')
dh=dh.replace('<a href="/" data-nav="random">Random team</a><a href="/selectteam" data-nav="select">Pick a team</a>','<a href="/daily" data-nav="daily">Daily challenge</a><a href="/classic/" data-nav="classic">Classic game</a>')
assert 'data-nav="daily"' in dh, 'daily nav not set'
dh=re.sub(r'<div class="footer">.*?</div>','<div class="footer">One team a day, the same for everyone, with a new team at midnight Eastern. Stats, rosters, drafts and trades come from nflverse data; the play model is calibrated to real pro football play-by-play. Trade prices, cap figures and who is available are estimates built from that data. Player names stay hidden until you lock in.</div>',dh,flags=re.S)
daily=dh+'<script>\n'+prelude+'\n</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n{\n'+'\n'.join(c for _,c in kept)+'\n'+daily_src+'\n}\n</script>\n</body>\n</html>\n'
os.makedirs(os.path.join(d,'daily-challenge/public'),exist_ok=True)
open(os.path.join(d,'daily-challenge/public/index.html'),'w').write(disc(daily))
print('daily', len(daily), 'kept', len(kept), 'replaced', sorted(n for n,_ in dropped))

# ---- Survivor (/survivor) and 3-Year (/3-year): the classic game with src/modes.js in its block ----
mh=head.replace('<title>Best on Paper</title>','<title>Best on Paper: Survivor and 3-Year</title>')
mh=og(mh,'Best on Paper: Survivor and 3-Year','https://bestonpaper.com/survivor')
mh=mh.replace('<a class="logo" href="/"','<a class="logo" href="/daily"')
NAV_OLD='<a href="/" data-nav="random">Random team</a><a href="/selectteam" data-nav="select">Pick a team</a>'
assert NAV_OLD in mh, 'modes nav not set'
mh=mh.replace(NAV_OLD,'<a href="/daily" data-nav="daily">Daily</a><a href="/survivor" data-nav="survivor">Survivor</a><a href="/3-year" data-nav="3year">3-Year</a><a href="/classic/" data-nav="classic">Classic</a>')
mh=mh.replace('</style>','.topnav{overflow-x:auto;scrollbar-width:none}</style>',1)
mh=re.sub(r'<div class="footer">.*?</div>','<div class="footer">Stats, rosters, drafts and trades come from nflverse data; the play model is calibrated to real pro football play-by-play. In 3-Year, players you add keep their real later-season production wherever they really played. Cap figures are estimates. Player names stay hidden until you lock in.</div>',mh,flags=re.S)
app=r('src/app4.js'); END="if(SELECT) render(); else randomTeam();\n}"
assert app.rstrip().endswith(END.strip()), 'app4 end changed'
app=app.rstrip()[:-len(END.strip())]
app=app.replace("{ const a=document.querySelector(`[data-nav=\"${SELECT?'select':'random'}\"]`); if(a) a.classList.add('on'); }\n","")
modes=mh+'<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+app+'\n'+r('src/modes.js')+'\n}\n</script>\n</body>\n</html>\n'
os.makedirs(os.path.join(d,'modes'),exist_ok=True)
open(os.path.join(d,'modes/index.html'),'w').write(disc(modes))
print('modes', len(modes))
