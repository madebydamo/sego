# takes the poses fitted to the photos: photos.py <photos.json>  ->  build/pose/photos.json and build/soft/ph.f64 (bones that the file does not have follow their parent)
import os,sys,json,shutil,numpy as np
BD=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/'; R=json.load(open(BD+'rig.json')); nm=[r['name'] for r in R]; h=np.array([r['head'] for r in R])[:,[0,2,1]]; pa=[nm.index(r['parent']) if r['parent'] else -1 for r in R]
def qr(q,p): return p+2*np.cross(q[:3],np.cross(q[:3],p)+q[3]*p)
PH=json.load(open(sys.argv[1])); O=[]
for p in PH:
    W=[list(x) for x in p['W']]; P=[list(x) for x in p['P']]
    for b in range(len(W),len(R)):
        a=pa[b]; q=np.array(W[a]); 
        if 'Carpus' in nm[b]: m=np.array(W[nm.index(nm[b].replace('Carpus','Metacarpus'))]); q=q*np.sign(q@m)+m; q/=np.linalg.norm(q); W.append(list(q)); P.append(P[nm.index(nm[b].replace('Carpus','Metacarpus'))]); continue
        W.append(list(q)); P.append(list(np.array(P[a])+qr(q,h[b]-h[a])))
    O.append(np.c_[np.array(W),np.array(P)])
np.array(O,float).tofile(BD+'soft/ph.f64'); f=BD+'pose/photos.json'; os.path.abspath(f)!=os.path.abspath(sys.argv[1]) and shutil.copy(sys.argv[1],f); print('photos',len(PH),'bones',len(R))
