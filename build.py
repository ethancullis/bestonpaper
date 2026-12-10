"""Build the site: index.html (every team, 2011-2025, loads seasons/*.json) and denver-2022.html (hand-built featured scenario)."""
import os, re
d=os.path.dirname(os.path.abspath(__file__)); r=lambda f: open(os.path.join(d,f)).read()
head=r('src/head.html')
den=head+'<script>const DATA='+r('data/den2022.slim.json')+';</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app3.js')+'\n</script>\n</body>\n</html>\n'
den=den.replace('<div class="logo">Best on <span>Paper</span></div>','<div class="logo"><a href="index.html">Best on <span>Paper</span></a></div>')
open(os.path.join(d,'denver-2022.html'),'w').write(den)
gen=head.replace('<title>Best on Paper</title>','<title>Best on Paper</title>')
gen=re.sub(r'<meta name="claude:search" content="[^"]*">','<meta name="claude:search" content="An NFL general manager what-if game covering every team from 2011 to 2025. Pick a team and season, make its offseason signings, draft pick and deadline trades with names hidden, then play the season snap by snap with injuries and playoffs and compare it to what really happened.">',gen)
gen=gen.replace('<div class="logo">Best on <span>Paper</span></div>','<div class="logo"><a href="index.html">Best on <span>Paper</span></a></div>')
gen=re.sub(r'<div class="footer">.*?</div>','<div class="footer">Prototype. Stats, team strengths, rosters, drafts and trades come from nflverse data; the play model is calibrated to real NFL play-by-play. Offseason options, deadline availability and cap figures are generated from that data and are estimates. Player names stay hidden until you lock in.</div>',gen,flags=re.S)
gen+='<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app4.js')+'\n</script>\n</body>\n</html>\n'
open(os.path.join(d,'index.html'),'w').write(gen); print('built', len(gen), len(den))
