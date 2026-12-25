"""Step 2 of 3. STEP (exact geometry) to meshes and CAD edge lines, one entry per part.
  python3 tools/cad/export.py R45_reference_model.step cad/project build/raw.pkl      needs: pip install cadquery-ocp numpy"""
import sys,json,re,math,collections,numpy as np
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool,XCAFDoc_ColorSurf,XCAFDoc_ColorGen,XCAFDoc_ShapeTool
from OCP.TDF import TDF_Label,TDF_ChildIterator
from OCP.TDataStd import TDataStd_Name
from OCP.Quantity import Quantity_Color
from OCP.TopExp import TopExp_Explorer,TopExp
from OCP.TopAbs import *
from OCP.TopoDS import TopoDS
from OCP.TopLoc import TopLoc_Location
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepAdaptor import BRepAdaptor_Curve,BRepAdaptor_Surface
from OCP.GCPnts import GCPnts_QuasiUniformDeflection
from OCP.BRepLib import BRepLib
from OCP.Bnd import Bnd_Box
from OCP.BRepAdaptor import BRepAdaptor_Curve2d
from OCP.gp import gp_Pnt,gp_Vec
from OCP.BRepBndLib import BRepBndLib
from OCP.collections import IndexedDataMap_TopoDS_Shape_List_TopoDS_Shape_TopTools_ShapeMapHasher as TopTools_IndexedDataMapOfShapeListOfShape
step,proj,out=sys.argv[1:4]
doc=TDocStd_Document(TCollection_ExtendedString('x'))
r=STEPCAFControl_Reader();r.SetNameMode(True);r.SetColorMode(True)
r.ReadFile(step);r.Transfer(doc)
st=XCAFDoc_DocumentTool.ShapeTool_s(doc.Main());ct=XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
def nm(l):
    a=TDataStd_Name()
    try: return a.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(),a) else ''
    except Exception: return ''
asm=None;it=TDF_ChildIterator(st.Label())
while it.More():
    l=it.Value()
    if XCAFDoc_ShapeTool.IsAssembly_s(l) and XCAFDoc_ShapeTool.IsFree_s(l): asm=l
    it.Next()
comps=[];it=TDF_ChildIterator(asm)
while it.More():
    if XCAFDoc_ShapeTool.IsComponent_s(it.Value()): comps.append(it.Value())
    it.Next()
src=open(proj+'/main.asm.txt').read()
# the STEP writer lists equal parts together, at the place of the first one
_g=collections.OrderedDict()
for a_,f_,p_ in re.findall(r'^\s*use (\w+) = part\("(\w+)\.part"(.*)\)',src,re.M): _g.setdefault((f_,tuple(sorted(x.strip() for x in p_.strip(', ').split(',') if x.strip()))),[]).append((a_,f_))
uses=[x for g_ in _g.values() for x in g_]
titles={}
def title(f):
    if f not in titles: titles[f]=re.search(r'^part "([^"]+)"',open(f'{proj}/{f}.part.txt').read(),re.M).group(1)
    return titles[f]
S=[];bad=0;tt=0;te=0
if len(uses)!=len(comps):
    sys.exit('MISMATCH %d %d'%(len(uses),len(comps)));
    import difflib
    T=[]
    for l in comps:
        ref=TDF_Label();XCAFDoc_ShapeTool.GetReferredShape_s(l,ref);T.append(nm(ref))
    u=[('part_%d'%i,'bolt') for i in range(len(comps))]
    for a_,b_,n_ in difflib.SequenceMatcher(None,[title(f) for _,f in uses],T,False).get_matching_blocks():
        for j in range(n_): u[b_+j]=uses[a_+j]
    uses=u
def color(shape):
    c=Quantity_Color()
    for k in (XCAFDoc_ColorSurf,XCAFDoc_ColorGen):
        if ct.GetColor(shape,k,c):
            h=c.Red(),c.Green(),c.Blue()
            f=lambda v:12.92*v if v<=.0031308 else 1.055*v**(1/2.4)-.055
            return '#%02x%02x%02x'%tuple(round(255*min(1,max(0,f(v)))) for v in h)
LENS=float(re.search(r'param lens_t = ([\d.]+)',open(proj+'/indicator.part.txt').read()).group(1))
BOSS=[np.array([float(v) for v in m]) for m in re.findall(r'frame boss_[lr] = place\(origin: \[([-\d.]+) mm, ([-\d.]+) mm, ([-\d.]+) mm\]',open(proj+'/tank.part.txt').read())]
EY,EZ=36,-30          # engine axes -> bike axes
def near(P,T,q):
    c=P[T].mean(1); return min(np.linalg.norm(c-q,axis=1).min(),np.linalg.norm(P-q,axis=1).min())
def paint(name,file,F):
    '''Colours that the design gives to single faces; STEP carries one colour a part. F: list of (P,T) in bike axes.'''
    out={}
    al=np.concatenate([f[0] for f in F]);sd=1 if al[:,0].mean()>=0 else -1
    def box(col,y,z,x=None,x1=None,ey=0,ez=0):
        for i,(P,T) in enumerate(F):
            X=np.abs(P[:,0]);lo=P.min(0);hi=P.max(0)
            if lo[1]>=y[0]+ey-.3 and hi[1]<=y[1]+ey+.3 and lo[2]>=z[0]+ez-.3 and hi[2]<=z[1]+ez+.3 and (x is None or X.min()>=x) and (x1 is None or X.min()<=x1): out[i]=col
    r=lambda c,w:(c-w/2,c+w/2)
    BK='#1b1c1e'
    if file=='crankcase':
        box(BK,r(5.55,208.9),r(538.45,12.9),95.2,None,EY,EZ);box(BK,r(-89.25,18.5),r(519.25,21.5),80,95.4,EY,EZ);box(BK,r(-89.5,19),r(402,204),60,74.6,EY,EZ)
    if file=='timing_cover':
        box(BK,r(-122.4,33),r(538.3,12.6),95.2,None,EY,EZ);box(BK,r(-122.25,31.5),r(415,230),80,95.4,EY,EZ)
    if file=='top_cover':
        box(BK,r(-15.75,245.5),r(557.1,23.8),95.2,None,EY,EZ);box(BK,r(-108.5,57),r(589,38),80,95.4,EY,EZ)
    if file=='tail_cowl':
        for i,(P,T) in enumerate(F):
            if np.abs(P[:,0]).max()<83.2 and P[:,1].min()>963.7 and P[:,2].min()>714 and P[:,2].max()<791.3: out[i]=BK
    for i,(P,T) in enumerate(F):
        X=np.abs(P[:,0])
        if file=='carburettor' and P[:,2].max()<=377.1: out[i]='#5f6264'
        if file=='headlight_lens':
            cx,cz=(al[:,0].max()+al[:,0].min())/2,(al[:,2].max()+al[:,2].min())/2;R0=(al[:,0].max()-al[:,0].min())/2
            if np.hypot(P[:,0]-cx,P[:,2]-cz).min()>R0-11.3: out[i]='#dde1e4'
        if file=='indicator':
            fr=al[:,1].mean()<0;e=al[:,1].min() if fr else al[:,1].max()
            if np.abs(P[:,1]-e).max()<LENS+.1: out[i]='#e8850c'
        if file=='reflector' and X.min()>np.abs(al[:,0]).max()-2.1: out[i]='#e8920f'
        if file=='rocker_cover':
            y=17 if sd>0 else 55
            if np.abs(P[:,1]-y).max()<12.4 and np.abs(P[:,2]-380).max()<12.4 and X.min()>300: out[i]='#dde1e4' if np.hypot(P[:,1]-y,P[:,2]-380).max()<8.7 else BK
        if file=='dial':
            o=np.array([sd*67.2,-326.533,1030.92]);h=((P-o)@np.array([0,.718579,.695445])).max()
            if h>2.4: out[i]='needle'
            elif h>1.6: out[i]='#eef0ec'
        if file=='mirror':
            n=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]).sum(0);a=np.linalg.norm(n)/2
            if a>4500 and n[1]/2/a>.6 and np.abs((P-P.mean(0))@(n/np.linalg.norm(n))).max()<.3: out[i]='#9fb4c4'
    pts={}
    for m in re.finditer(r'color \S+\.near\(\[([-\d.]+) mm, ([-\d.]+) mm, ([-\d.]+) mm\]\) "(#\w+)"',open(f'{proj}/{file}.part.txt').read()):
        q=np.array([float(v) for v in m.groups()[:3]]);out[int(np.argmin([near(P,T,q) for P,T in F]))]=m.group(4)
    if file=='tank':
        for q in BOSS:
            for i,(P,T) in enumerate(F):
                if np.linalg.norm(P-q,axis=1).max()<36.5: out[i]='#c4c8ca'
    return out
import os
FC=json.load(open(proj+'/../face-colours.json')) if os.path.exists(proj+'/../face-colours.json') else {}
def listed(name,F):
    '''Colours of single faces from cad/face-colours.json, matched by centre and area.'''
    out={}
    if not FC.get(name): return out
    C=[]
    for P,T in F:
        t=P[T];a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2;C.append(((t.mean(1)*a[:,None]).sum(0)/max(a.sum(),1e-9),a.sum()))
    miss=0
    for x,y,z,ar,c in FC[name]:
        k=[np.linalg.norm(q-np.array([x,y,z]))+2*abs(math.log(max(a,1e-6)/max(ar,1e-6))) for q,a in C];i=int(np.argmin(k))
        if k[i]<1.2: out[i]=c
        else: miss+=1
    if miss: print('face colours not matched',name,miss,'of',len(FC[name]))
    return out
def labelcolor(l):
    c=Quantity_Color()
    for k in (XCAFDoc_ColorSurf,XCAFDoc_ColorGen):
        if ct.GetColor_s(l,k,c) if hasattr(ct,'GetColor_s') else ct.GetColor(l,k,c):
            f=lambda v:12.92*v if v<=.0031308 else 1.055*v**(1/2.4)-.055
            return '#%02x%02x%02x'%tuple(round(255*min(1,max(0,f(v)))) for v in (c.Red(),c.Green(),c.Blue()))
for (name,file),l in zip(uses,comps):
    ref=TDF_Label();XCAFDoc_ShapeTool.GetReferredShape_s(l,ref)
    if nm(ref)!=title(file): bad+=1;print('NAME?',name,file,nm(ref))
    shape=XCAFDoc_ShapeTool.GetShape_s(l)
    b=Bnd_Box();BRepBndLib.Add_s(shape,b);m,M=b.CornerMin(),b.CornerMax()
    diag=math.dist((m.X(),m.Y(),m.Z()),(M.X(),M.Y(),M.Z()))
    defl=min(.32,max(.05,diag*.0011)); ang=.42 if diag>25 else .6
    if file in('fork_spring','strut_spring','shoe_spring','valve_spring','stand_spring','damper_spring'): defl=.7;ang=.95
    if file in('front_tyre','rear_tyre','fork_boot'): defl=.45;ang=.5
    if file in('tank','seat','silencer','exhaust_pipes','front_cover','tail_cowl','headlight','instruments','front_mudguard','rear_mudguard','rocker_cover'): ang=.22;defl=min(defl,.22)
    BRepMesh_IncrementalMesh(shape,defl,False,ang,True)
    base=labelcolor(ref) or labelcolor(l) or color(shape) or '#999999'
    groups=collections.OrderedDict();faces=[]
    e=TopExp_Explorer(shape,TopAbs_FACE)
    while e.More():
        f=TopoDS.Face_s(e.Current()) if hasattr(TopoDS,'Face_s') else TopoDS.Face(e.Current())
        loc=TopLoc_Location();t=BRep_Tool.Triangulation_s(f,loc)
        if t is not None:
            BRepLib.EnsureNormalConsistency_s if False else None
            t.ComputeNormals() if False else None
            if not t.HasNormals():
                try: BRepLib.UpdateDeflection_s if False else None
                except Exception: pass
            tr=loc.Transformation();n=t.NbNodes()
            P=np.empty((n,3));
            for i in range(1,n+1):
                p=t.Node(i).Transformed(tr);P[i-1]=p.X(),p.Y(),p.Z()
            rev=f.Orientation()==TopAbs_REVERSED
            T=np.empty((t.NbTriangles(),3),int)
            for i in range(1,t.NbTriangles()+1):
                a,b_,d=t.Triangle(i).Get();T[i-1]=(a-1,d-1,b_-1) if rev else (a-1,b_-1,d-1)
            # mirrored placements flip the winding
            if tr.VectorialPart().Determinant()<0: T=T[:,[0,2,1]]
            # smooth normals inside the face, area weighted: exact faces are smooth by construction
            N=np.zeros((n,3));v=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
            for k in range(3): np.add.at(N,T[:,k],v)
            L=np.linalg.norm(N,axis=1);L[L==0]=1;N/=L[:,None]
            # better: the surface's own direction at each point, so that chrome reflects without dents
            if t.HasUVNodes():
                srf=BRepAdaptor_Surface(f);p0,du,dv=gp_Pnt(),gp_Vec(),gp_Vec();X=np.zeros((n,3))
                for i in range(1,n+1):
                    q=t.UVNode(i);srf.D1(q.X(),q.Y(),p0,du,dv);w=du.Crossed(dv);m_=w.Magnitude()
                    if m_>1e-9: X[i-1]=w.X()/m_,w.Y()/m_,w.Z()/m_
                g_=(X*N).sum(1);X[g_<0]*=-1;ok=np.abs(g_)>.8;N[ok]=X[ok]
            faces.append((P,T,N))
        e.Next()
    cs=paint(name,file,[(P,T) for P,T,N in faces]);cs.update(listed(name,[(P,T) for P,T,N in faces]))
    for i,(P,T,N) in enumerate(faces):
        g=groups.setdefault(cs.get(i,base),[[],[],[],0]);g[0].append(P);g[1].append(N);g[2].append(T+g[3]);g[3]+=len(P)
    # sharp CAD edges only: smooth joins and seams stay out of the line drawing
    lines=[]
    mp=TopTools_IndexedDataMapOfShapeListOfShape();TopExp.MapShapesAndAncestors_s(shape,TopAbs_EDGE,TopAbs_FACE,mp)
    for i in range(1,mp.Extent()+1):
        E=TopoDS.Edge_s(mp.FindKey(i)) if hasattr(TopoDS,'Edge_s') else TopoDS.Edge(mp.FindKey(i))
        if BRep_Tool.Degenerated_s(E): continue
        fs=[f for f in mp.FindFromIndex(i)]
        if len(fs)==2 and not fs[0].IsSame(fs[1]):
            ns=[]
            for f in fs:
                F=TopoDS.Face_s(f) if hasattr(TopoDS,'Face_s') else TopoDS.Face(f)
                try:
                    c=BRepAdaptor_Curve2d(E,F);u=(c.FirstParameter()+c.LastParameter())/2;q=c.Value(u)
                    P0,U,V=gp_Pnt(),gp_Vec(),gp_Vec();BRepAdaptor_Surface(F).D1(q.X(),q.Y(),P0,U,V)
                    n=U.Crossed(V)
                    if n.Magnitude()<1e-9: raise ValueError
                    n.Normalize(); n=n.Reversed() if F.Orientation()==TopAbs_REVERSED else n
                    ns.append((n.X(),n.Y(),n.Z()))
                except Exception: ns=None;break
            if ns and sum(x*y for x,y in zip(*ns))>math.cos(math.radians(20)): continue
        elif len(fs)==1 or fs[0].IsSame(fs[-1]): continue
        lines.append(E)
    pl=[]
    for E in lines:
        try:
            q=GCPnts_QuasiUniformDeflection(BRepAdaptor_Curve(E),max(defl*1.6,.12))
            n=q.NbPoints()
            pts=np.array([(q.Value(i).X(),q.Value(i).Y(),q.Value(i).Z()) for i in range(1,n+1)])
            if n>1: pl.append(pts)
        except Exception as x: pass
    prims=[]
    for c,g in groups.items():
        prims.append(dict(color=c,P=np.concatenate(g[0]),N=np.concatenate(g[1]),T=np.concatenate(g[2])));tt+=len(prims[-1]['T'])
    te+=sum(len(p)-1 for p in pl)
    S.append(dict(name=name,file=file,title=title(file),prims=prims,lines=pl))
print('parts',len(S),'names wrong',bad,'triangles',tt,'edge segs',te)
import pickle;pickle.dump(S,open(out,'wb'))
top=sorted(S,key=lambda s:-sum(len(p['T']) for p in s['prims']))[:25]
print([(s['name'],sum(len(p['T']) for p in s['prims'])) for s in top])
