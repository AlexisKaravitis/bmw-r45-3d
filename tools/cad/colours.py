"""Step 0, only after a design change: the colours of single faces, which STEP doesn't carry.
  python3 tools/cad/colours.py built.json cad/face-colours.json
built.json is the mesh export of the CAD tool. The result lists, for each part, the faces that differ from the part's own colour:
centre x, y, z and area in bike axes (mm, mm2), then the colour. export.py matches them to the STEP faces."""
import sys,json,base64,numpy as np
# parts whose colours come from here; the older parts have rules in export.py
FILES='switch_housing throttle_housing brake_reservoir master_cylinder carb_cable plug_cap tank_cap tail_lamp seat headlight_bracket front_cover lift_handle strut_rod strut_body'.split()
d=json.load(open(sys.argv[1]));dec=lambda s,t:np.frombuffer(base64.b64decode(s),t);out={}
for b in d['bodies']:
    f=b['file'].replace('.part','')
    if f not in FILES: continue
    s=d['shapes'][b['shape']];P=dec(s['positions'],np.float32).reshape(-1,3).astype(float);T=dec(s['indices'],np.uint32).reshape(-1,3)
    M=np.array(b['matrix'],float).reshape(4,4);M=M.T if np.abs(M[3,:3]).max()>1e-6 else M;P=P@M[:3,:3].T+M[:3,3];rows=[]
    for q in s['faces']:
        c=q.get('color') or b['color']
        if c.lower()==b['color'].lower(): continue
        t=P[T[q['first']:q['first']+q['count']]];a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2
        rows.append([round(float(v),2) for v in (t.mean(1)*a[:,None]).sum(0)/a.sum()]+[round(float(a.sum()),1),c.lower()])
    out[b['id'].split('#')[-1]]=rows
json.dump(out,open(sys.argv[2],'w'),separators=(',',':'));print({k:len(v) for k,v in out.items()})
