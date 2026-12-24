# Gives the faces of tiny UV islands (1 to 12 faces, slivers that look in another direction) the texture place of their neighbours.
# Without this they take a colour from a wrong photo and show as small dark triangles. Run it after 30_mesh.js, before coat.py.
import sys,os,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from ras import load,B
from scipy import sparse as sp
def islands(T,uv):
    key=np.c_[T.ravel(),np.round(uv.reshape(-1,2)*65536)].astype(np.int64); _,c=np.unique(key,axis=0,return_inverse=True); c=c.reshape(-1,3); n=c.max()+1
    _,lab=sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(T)*2),(np.r_[c[:,0],c[:,1]],np.r_[c[:,1],c[:,2]])),(n,n)),False); return lab[c[:,0]]
d,T,L=load(); raw=np.fromfile(B+'m_uv.f32','f4').reshape(-1,2); uv=raw[L]; isl=islands(T,uv); n=np.bincount(isl); bad=n[isl]<=12; print('islands',len(n),'faces to move',bad.sum())
at={} # vertex -> {island: uv}
near=np.isin(T,np.unique(T[bad])).any(1)&~bad
for f in np.where(near)[0]:
    for k in range(3): at.setdefault(T[f,k],{})[isl[f]]=uv[f,k].copy()
todo=list(np.where(bad)[0])
rest=[]
for _ in range(12):
    rest=[]
    for f in todo:
        q=[at.get(v,{}) for v in T[f]]; c={i for a in q for i in a}
        if not c: rest.append(f); continue
        best=max(c,key=lambda i:(sum(i in a for a in q),n[i])); some=next(a[best] for a in q if best in a); isl[f]=best
        for k in range(3): uv[f,k]=q[k].get(best,some); raw[L[f,k]]=uv[f,k]
    for f in todo:
        if f not in rest:
            for k in range(3): at.setdefault(T[f,k],{}).setdefault(isl[f],uv[f,k].copy())
    if not rest or len(rest)==len(todo): break
    todo=rest
far=np.where(np.ptp(uv,axis=1).max(1)>.03)[0] # a corner at another seam of the same island: the whole face takes one place
for f in far:
    q=uv[f]; k=np.argmin(np.linalg.norm(q[:,None]-q[None],axis=2).sum(1)); raw[L[f]]=q[k]
raw.tofile(B+'m_uv.f32'); print('left',len(rest),'corners at a wrong seam',len(far))
