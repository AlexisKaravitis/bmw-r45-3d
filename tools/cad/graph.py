"""Step 1 of 3. Reads the joints in main.asm.txt and writes which group each part moves with.
  python3 tools/cad/graph.py cad/project build/graph.json"""
import re,json,collections,sys
p=sys.argv[1]
s=open(p+'/main.asm.txt').read()
uses=re.findall(r'^\s*use (\w+) = part\("(\w+)\.part"(.*)\)',s,re.M)
J={}
for m in re.finditer(r'^\s*joint (\w+) = (\w+)\((\w+)(?:\.\w+)?, (\w+)(?:\.\w+)?,',s,re.M):
    n,k,a,b=m.groups(); J[b]=(n,k,a)
def grp(x):
    while x in J:
        n,k,a=J[x]
        if k!='fixed': return n
        x=a
    return 'world'
G=collections.OrderedDict()
for u,f,_ in uses: G.setdefault(grp(u),[]).append(u)
par={}
for b,(n,k,a) in J.items():
    if k!='fixed': par[n]=grp(a)
json.dump(dict(group={u:grp(u) for u,_,_ in uses},parent=par,file={u:f for u,f,_ in uses}),open(sys.argv[2],'w'))
for g,v in G.items(): print(g,'<',par.get(g),':',' '.join(v)[:700])
