"""Assemble index.html from src/head.html + data/den2022.slim.json + src/engine.js + src/app2.js"""
import os
d=os.path.dirname(os.path.abspath(__file__)); r=lambda f: open(os.path.join(d,f)).read()
out=r('src/head.html')+'<script>const DATA='+r('data/den2022.slim.json')+';</script>\n<script>\n'+r('src/engine.js')+'\n</script>\n<script>\n'+r('src/app2.js')+'\n</script>\n</body>\n</html>\n'
open(os.path.join(d,'index.html'),'w').write(out); print('built', len(out))
