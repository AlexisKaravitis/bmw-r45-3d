"""Step 3 of 3. Meshes to site/model.json (part list) and site/model.txt (gzip as base64: int16 positions, int8 or int16 normals, indices, edge lines; delta coded, bytes split).
  python3 tools/cad/pack.py cad/project build site"""
import pickle,json,gzip,sys,numpy as np
import re
proj,build,out=sys.argv[1:4]
src=open(proj+'/main.asm.txt').read()
over={u:dict(re.findall(r'(\w+): ([^,]+)',a)) for u,a in re.findall(r'^\s*use (\w+) = part\("\w+\.part"(.*)\)',src,re.M)}
def info(f):
    t=open(f'{proj}/{f}.part.txt').read()
    m=re.search(r'^\s*material "([^"]+)"',t,re.M);k=re.search(r'^\s*made by (.+)$',t,re.M);b=re.search(r'^\s*bought',t,re.M)
    made=re.sub(r'\(.*?\)| as "[^"]*"|,.*','',k.group(1)).strip() if k else ('bought' if b else '')
    P=[]
    for n,v,d in re.findall(r'^\s*param (\w+)(?:: \w+)? = (.+?)(?: in [^"]+)? "([^"]*)"',t,re.M):
        kind=d.split(':')[0]
        if n in('side','turned','at_y','at_x','at_z','turn_by','pedal','back','lane','plate_x','lining_x','hollow_x','place_y','place_z'): continue
        if (f,n) in(('dial','divisions'),('caliper_inner','piston_d')) or n=='top_z' and re.match('dash|ignition',f): continue   # another part's size, or not a size
        P.append([n,v.strip(),d[len(kind)+1:].strip(),'p' if kind=='Published' else 'f' if 'photo' in d else 'e'])
    return dict(m=m.group(1) if m else '',k=made,p=P)
# parts that shine: they keep their surface directions to 16 bits, because 8 bits show as dents in a reflection
FINE=re.compile(r'^(exhaust_\w+|silencer|handlebar|mirror|stanchion|tank|\w+_mudguard|headlight\w*|side_cover|tail\w*|rocker_cover|seat|fork_leg\w*|instruments|dash_shell|grip|lever_blade|front_cover|tank_cap|strut_\w+|airbox|carburettor|plug_cap|slider)$')
files={}
S=pickle.load(open(build+'/raw.pkl','rb'));G=json.load(open(build+'/graph.json'))
buf=[];off=0
def split(a,w):            # bytes of each width-w integer grouped by significance: compresses far better
    return a.astype('<u%d'%w).view(np.uint8).reshape(-1,w).T.tobytes()
def zz(d,w):               # wrap to w bytes, then zigzag
    h=1<<(8*w-1); d=(d.astype(np.int64)+h)%(2*h)-h; return ((d<<1)^(d>>63)) & (2*h-1)
def put(b):
    global off; o=off; buf.append(b); off+=len(b); return o
parts=[];nt=nv=nl=0
for s in S:
    allP=np.concatenate([p['P'] for p in s['prims']]); lo=allP.min(0); hi=allP.max(0); ext=np.maximum(hi-lo,1e-3)
    q=lambda P:np.clip(np.round((P-lo)/ext*65535),0,65535).astype(np.int64)
    pr=[]
    for p in s['prims']:
        T=p['T'];n0=len(p['P'])
        # weld equal vertices, then number them in order of use
        Q=q(p['P']);fine=bool(FINE.match(s['file']));N=np.round(p['N']*(32767 if fine else 127)).astype(np.int64)
        key=np.concatenate([Q,N],1);u,inv=np.unique(key,axis=0,return_inverse=True);T=inv.reshape(-1)[T]
        T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
        if not len(T): continue
        c=u[T].mean(1);o=np.lexsort((T.min(1),));T=T[o]
        f=T.reshape(-1);_,first=np.unique(f,return_index=True);order=f[np.sort(first)]
        rn=np.empty(len(u),int);rn[order]=np.arange(len(order));T=rn[T];u=u[order]
        d=np.diff(u[:,:3],axis=0,prepend=0);dn=np.diff(u[:,3:],axis=0,prepend=0)
        ix=T.reshape(-1);hw=np.maximum.accumulate(np.concatenate([[-1],ix[:-1]]))+1  # distance below the next new vertex
        a=put(split(zz(d,2).T.reshape(-1),2));k_=2 if fine else 1;b=put(split(zz(dn,k_).T.reshape(-1),k_));w=2 if (hw-ix).max()<65536 else 4
        i=put(split(hw-ix,w))
        pr.append([p['color'],len(u),len(T)*3,a,b,i,w]+([1] if fine else []));nt+=len(T);nv+=len(u)
    L=[q(l) for l in s['lines']]
    if L:
        seg=np.concatenate([np.stack([l[:-1],l[1:]],1).reshape(-1,3) for l in L]);dl=np.diff(seg,axis=0,prepend=0)
        la=put(split(zz(dl,2).T.reshape(-1),2));ln=len(seg)
    else: la=ln=0
    nl+=ln//2
    parts.append(dict(n=s['name'],f=s['file'],t=s['title'],g=G['group'].get(s['name'],'world'),b=[round(float(v),3) for v in (*lo,*ext)],p=pr,l=[la,ln]))
raw=b''.join(buf);z=gzip.compress(raw,9,mtime=0)
import base64;z=base64.b64encode(z);open(out+'/model.txt','wb').write(z)
for p in parts:
    if p['f'] not in files and p['f']!='bolt' or p['f']=='bolt' and 'bolt' not in files: files[p['f']]=info(p['f'])
    o={k:v.strip() for k,v in over.get(p['n'],{}).items() if any(q[0]==k for q in files[p['f']]['p'])}
    if o: p['o']=o
json.dump(dict(files=files,bytes=len(raw),size=len(z),parent=G['parent'],parts=parts),open(out+'/model.json','w'),separators=(',',':'))
print('parts',len(parts),'tris',nt,'verts',nv,'segs',nl,'raw',len(raw),'gz',len(z),'json',len(open(out+'/model.json').read()))
