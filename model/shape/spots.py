# where the spots sit on the fitted body. spots.py save  <- build/soft/spotoff.npz (from soft/judge.py: how far each spot must move)  ->  shape/spots.json
# spots.py  ->  build/paint_pos.f32: for each skin point the place on the first body (before the fit) where coat.py takes its colour
import os,sys,json,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from shape import *
from scipy.spatial import cKDTree
def field(q,D,p): # smooth shift at p from the anchors: wide first, then finer
    o=np.zeros_like(p); left=D.copy()
    for sg,lam in ((.075,.6),(.045,.35),(.028,.35)):
        k=lambda a:np.exp(-.5*((a[:,None]-q[None])**2).sum(2)/sg**2); f=lambda a:np.concatenate([(lambda w:w@left/(w.sum(1,keepdims=True)+lam))(k(a[i:i+20000])) for i in range(0,len(a),20000)]); o+=f(p); left=left-f(q)
    return o,left
def head(p): f,z=p[:,1]*100-31.8,p[:,2]*100-65.2; c,s=np.cos(np.radians(18)),np.sin(np.radians(18)); a,b=f*c-z*s,f*s+z*c; return np.clip((a+5)/4,0,1)*(b>-13)
B_=os.path.dirname(H.rstrip('/'))+'/build/'; raw=pts(np.fromfile(RAW+'m_pos.f32','f4').reshape(-1,3).astype(float)); new=pts(np.fromfile(B_+'m_pos.f32','f4').reshape(-1,3).astype(float))
if 'save' in sys.argv:
    z=np.load(B_+'soft/spotoff.npz'); o=z['o'][:,[0,2,1]]/1000; n=np.linalg.norm(o,axis=1,keepdims=True); o*=np.minimum(1,.028/np.maximum(n,1e-9)); q=new[z['v']]+o; u=cKDTree(new).query(q)[1]; json.dump(dict(what='x, f, z of the spot (mm), then the shift to its old place (tenths of a mm)',at=np.round(np.c_[new[u]*1000,(raw[z['v']]-raw[u])*10000]).astype(int).reshape(-1).tolist()),open(H+'spots.json','w'),separators=(',',':')); print('spots.json',len(q))
a=np.array(json.load(open(H+'spots.json'))['at']).reshape(-1,6)/1.; q,D=a[:,:3]/1000,a[:,3:]/10000; d,left=field(q,D,new); d*=(1-head(new))[:,None]; o=raw+d; (o*[1,-1,1]).astype('f4').tofile(B_+'paint_pos.f32'); print('spots moved mm: median %.1f max %.1f, not reached: median %.1f p90 %.1f'%(np.median(np.linalg.norm(D,axis=1))*1e3,np.linalg.norm(d,axis=1).max()*1e3,np.median(np.linalg.norm(left,axis=1))*1e3,np.percentile(np.linalg.norm(left,axis=1),90)*1e3))
