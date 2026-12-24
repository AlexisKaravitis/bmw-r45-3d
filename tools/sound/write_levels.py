"""Step 3 of 3: writes the result into TUNING in site/engine-voice.js."""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
import json,re
g=json.load(open('gains.json'));s=open('../../site/engine-voice.js').read()
f=lambda k:'['+', '.join(f"{max(0,g[k+str(i)] if g[k+str(i)]>5e-5 else 0):.3g}" for i in range(9))+']'
s=re.sub(r'hit: \[.*?\],\s*knock: \[.*?\]','hit: %s, knock: %s'%(f('hit'),f('knock')),s,count=1,flags=re.S)
for k,v in dict(whirr=g['whirr'],intake=g['breath'],hiss=g['hiss']/g['breath']).items(): s=re.sub(r'(TUNING = \{.*?\b%s: )[-\d.e]+'%k,lambda m:m.group(1)+f'{v:.3g}',s,count=1,flags=re.S)
open('../../site/engine-voice.js','w').write(s)
