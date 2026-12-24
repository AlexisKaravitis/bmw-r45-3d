"""Step 2 of 3: finds how loud each source must be to match the recordings. Needs numpy and scipy."""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
import json,numpy as np
from scipy.optimize import minimize
d=json.load(open('levels.json'));X=[np.array(c)+1e-12 for c in d['X']];names=d['comps'];T=[c[6] for c in d['CASES']]
n=len(names);W=[1.3,1,1.1,1.3,1.1]
def model(g,c): return 10*np.log10((np.exp(2*g)[:,None]*X[c]).sum(0))
def cost(g,full=False):
    g=np.r_[0,g];s=0;out=[]
    for c in range(5):
        m=model(g,c);ok=np.array([t is not None for t in T[c]]);t=np.array([t if t is not None else 0 for t in T[c]],float)
        e=(m-t)[ok];e=e-np.average(e);out.append(e);s+=W[c]*np.mean(np.minimum(e*e,150))
    s+=.02*np.sum(np.maximum(0,g[1:]+2)**2)
    return (s,out) if full else s
best=None
rng=np.random.default_rng(1)
for k in range(14):
    r=minimize(cost,np.where(np.array(names[1:])=='breath',-.47,rng.normal(-3,1.5,n-1)),method='L-BFGS-B',bounds=[((-.75,-.2) if nm=='breath' else (-11,1.1)) for nm in names[1:]],options=dict(maxiter=600))
    if best is None or r.fun<best.fun:best=r
s,o=cost(best.x,True);print('rms err dB per place',[round(float(np.sqrt(np.mean(e*e))),1) for e in o])
g=np.exp(np.r_[0,best.x]);G=dict(zip(names,g));print({k:float(f'{v:.3g}') for k,v in G.items()})
f=[25,31,39,50,63,79,99,125,157,198,250,315,397,500,630,794,1000,1260,1587,2000,2520,3175,4000,5040,6350,8000,10079]
for c in range(5):
    ok=[t is not None for t in T[c]];m=model(np.log(g),c);off=np.mean([m[i]-T[c][i] for i in range(27) if ok[i]]);print(d['CASES'][c][0],' '.join(f'{f[i]}:{m[i]-off:.0f}/{T[c][i]:.0f}' for i in range(27) if ok[i]))
json.dump({k:float(v) for k,v in G.items()},open('gains.json','w'))
