# quick picture of a posed skin: shaded, with the coat colour at each point
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import numpy as np,os
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/coat'); from ras import *; import json
Dv=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/soft/'
v,T,L=load(); V=v[:,[0,2,1]]; mj=np.fromfile(B+'m_j.u8','u1').reshape(-1,4).astype(int); mw=np.fromfile(B+'m_w.u8','u1').reshape(-1,4)/255.; mw/=mw.sum(1,keepdims=True); NB=len(json.load(open(B+'rig.json'))); HDv=np.array([r['head'] for r in json.load(open(B+'rig.json'))])[:,[0,2,1]]
def qm(q): x,y,z,w=np.moveaxis(q,-1,0); return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def lbs(Wq,P,X=None,J=mj,W=mw): X=V if X is None else X; R=qm(Wq); return sum(W[:,i,None]*(np.einsum('nij,nj->ni',R[J[:,i]],X-HDv[J[:,i]])+P[J[:,i]]) for i in range(J.shape[1]))
def colour():
    f=Dv+'vcol.npy'
    if os.path.exists(f): return np.load(f)
    import cv2; im=cv2.imread(B+'coat.png')[:,:,::-1]; im=cv2.resize(im,(2048,2048),interpolation=cv2.INTER_AREA); uv=np.fromfile(B+'m_uv.f32','f4').reshape(-1,2)[L].reshape(-1,2); i=T.reshape(-1); c=np.zeros((len(v),3)); c[i]=im[np.clip(((1-uv[:,1])*2048).astype(int),0,2047),np.clip((uv[:,0]*2048).astype(int),0,2047)]; np.save(f,c); return c
C=colour()
def draw(x,view='left',ext=(-.60,.62,-.02,.80),px=.0017,az=0): # x in viewer axes
    d=x[:,[0,2,1]].copy()
    if az: c,s=np.cos(np.radians(az)),np.sin(np.radians(az)); d[:,:2]=d[:,:2]@np.array([[c,s],[-s,c]])
    dep,fid,bc=raster(d,T,view,ext,px); n=vnormals(d,T); m=fid>=0; t=T[fid[m]]; w=bc[m][:,:,None]; N=(n[t]*w).sum(1); N/=np.linalg.norm(N,axis=1,keepdims=True); c=(C[t]*w).sum(1); l={'left':np.array([.75,.25,.61]),'right':np.array([-.75,.25,.61]),'back':np.array([.3,-.75,.6]),'front':np.array([.3,.75,.6])}[view]; l=l/np.linalg.norm(l); s=.38+.66*np.clip(N@l,0,1)+.10*np.clip(-N[:,2],0,1); im=np.full(fid.shape+(3,),(96,92,36),float); im[m]=np.clip((c*.85+25)*s[:,None],0,255)[:,::-1]; return im.astype('u1')
def full(xs,vi,sv,base): x=base.copy(); w=np.clip(sv[vi],0,1)[:,None]; x[vi]=base[vi]*(1-w)+xs*w; return x
