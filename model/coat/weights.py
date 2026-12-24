# Skin weights: give each vertex to its anatomical segment, then spread the borders by heat flow on the surface.
import sys,os,json,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from ras import *; from marks import ab; from face import lipdist
import scipy.sparse as sp, scipy.sparse.linalg as sl
R=json.load(open(B+'rig.json')); nm=[r['name'] for r in R]; ix={n:i for i,n in enumerate(nm)}; H=np.array([r['head'] for r in R]); T_=np.array([r['tail'] for r in R]); v,T,L=load(); n=len(v)
def seg(p,a,b): d=b-a; t=np.clip(((p-a)@d)/max(d@d,1e-12),0,1); return np.linalg.norm(p-(a+t[:,None]*d),axis=1),t
x,f,z=v.T; a,b=ab(f*100,z*100); ax=np.abs(x); lab=np.zeros(n,int); ell=np.full(n,.022)
chain=['Pelvis']+['L%d'%i for i in range(7,0,-1)]+['T%d'%i for i in range(13,0,-1)]+['C%d'%i for i in range(7,0,-1)]; D=[]
sp_z=np.interp(f,[-.32,-.15,.17,.24],[.52,.565,.50,.52]); q=np.c_[f+np.clip((f+.10)/.08,0,1)*np.clip((.26-f)/.06,0,1)*np.maximum(sp_z-z,0)*.2,z]
for c in chain: i=ix[c]; d,_=seg(np.c_[np.zeros(n),q],np.r_[0,H[i][1:]],np.r_[0,T_[i][1:]]); D.append(d)
D=np.array(D); lab=np.array([ix[c] for c in chain])[D.argmin(0)]; lab[(f<-.17)&(z>.36)]=ix['Pelvis']
tail=[ix['Cd%d'%i] for i in range(1,21)]; DT=np.array([seg(v,H[i],T_[i])[0] for i in tail]); r=np.interp(f,[-.55,-.36,-.29],[.03,.035,.02]); m=(DT.min(0)<r)&(f<-.295)&(ax<.025)&(z>.30)&(z<.56); lab[m]=np.array(tail)[DT.argmin(0)][m]; ell[m]=.014
hm=(a>.5-3.2*np.clip((b-2.)/2.5,0,1))&(b>-9)&(f>.27); lab[hm]=ix['Head']; _,over=lipdist(np.c_[x*100,a,b]); jm=hm&np.where(a>12.6,over<0,(a>7.5)&(b<-4.9-.12*(12.6-a)))&(a<21); lab[jm]=ix['Jaw']; ell[jm]=.006
best=np.full(n,1.); 
for s,sg in (('L',1),('R',-1)):
    on=(x*sg>0); C=[('Scapula',.050,(ax>.035)&(z>.40)&(f>.09)),('Humerus',.050,(ax>.030)&(z>.27)&(f<.29)),('Radius',.05,(z<.36)&(ax>.02)&(z>.09)&(f>.05)),('Metacarpus',.05,(z<.13)&(f>.05)),('Femur',.095,(ax>.018)&(z<.51)&(z>.26)&(f<-.12)),('Tibia',.075,(z<.35)&(z>.13)&(f<-.12)),('Metatarsus',.05,(z<.21)&(f<-.2))]
    for c,r,g in C:
        i=ix[c+'_'+s]; d,_=seg(v,H[i],T_[i]); e=d/r; k=on&g&(e<best); best[k]=e[k]; lab[k]=i; ell[k]={'Scapula':.026,'Humerus':.020,'Femur':.024,'Tibia':.013,'Radius':.012}.get(c,.007)
    toe=[ix[f'{F}D{t}P{p}_{s}'] for F in 'FH' for t in range(2,6) for p in (1,2,3)]; DD=np.array([seg(v,H[i],T_[i])[0] for i in toe]); par=np.minimum(seg(v,H[ix['Metacarpus_'+s]],T_[ix['Metacarpus_'+s]])[0],seg(v,H[ix['Metatarsus_'+s]],T_[ix['Metatarsus_'+s]])[0]); k=on&(z<.045)&(DD.min(0)<par*.9+.004); lab[k]=np.array(toe)[DD.argmin(0)][k]; ell[k]=.0035
# heel, elbow tip and the small bone behind the wrist: the skin there follows the bone that lies under it
P_=[np.fromfile(B+f'bones_pos_{k}.f32','f4').reshape(-1,3)*[1,-1,1] for k in range(4)]; P_=np.concatenate(P_); bj=np.fromfile(B+'b_jw.u8','u1').reshape(-1,2)[:,0]
for s in 'LR': i=ix['Carpus_'+s]; u=H[ix['Radius_'+s]]-H[i]; u/=np.linalg.norm(u); w_=H[i]-T_[ix['Metacarpus_'+s]]; w_/=np.linalg.norm(w_); u=(u+w_)/np.linalg.norm(u+w_); q=v-H[i]; t=q@u; k=(np.abs(t)<.0095)&(np.linalg.norm(q-t[:,None]*u,axis=1)<.034); lab[k]=i; ell[k]=.0065
for c,dr,r,t0 in (('Metatarsus',(0,-.6,.8),.0175,.30),('Radius',(0,-.7,.7),.021,.30),('Carpus',(0,-1,.2),.014,.35)):
    for s in 'LR':
        i=ix[c+'_'+s]; p=P_[bj==i]; q=(p-H[i])@np.array(dr); q[np.linalg.norm(p-H[i],axis=1)>.06]=-1; tip=p[np.argsort(-q)[:20]].mean(0); d,t=seg(v,H[i],tip); k=(d<r)&(t>t0)&(x*H[i][0]>0); lab[k]=i; ell[k]=.006
E_=np.unique(np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1),axis=0); l=np.linalg.norm(v[E_[:,0]]-v[E_[:,1]],axis=1); w=1/np.maximum(l,3e-4); area=np.zeros(n); fa=np.linalg.norm(np.cross(v[T[:,1]]-v[T[:,0]],v[T[:,2]]-v[T[:,0]]),axis=1)/2; [np.add.at(area,T[:,k],fa/3) for k in range(3)]
co=np.zeros((n)); W=sp.coo_matrix((w*l*.58,(E_[:,0],E_[:,1])),(n,n)); W=(W+W.T).tocsr(); La=sp.diags(np.asarray(W.sum(1)).ravel())-W; M=area/ell**2+1e-12; A=(La+sp.diags(M)).tocsc(); lu=sl.splu(A,permc_spec='MMD_AT_PLUS_A',options=dict(SymmetricMode=True),diag_pivot_thresh=0.)
used=np.unique(lab); rhs=np.zeros((n,len(used))); rhs[np.arange(n),np.searchsorted(used,lab)]=M; X=np.maximum(lu.solve(rhs),0)
top=np.argsort(-X,1)[:,:4]; ww=np.take_along_axis(X,top,1); ww/=ww.sum(1,keepdims=True); jj=used[top]
def pack(name,j,w): q=np.round(w*255).astype(int); i=np.arange(len(q)); q[i,q.argmax(1)]+=255-q.sum(1); assert q.min()>=0 and q.max()<=255; np.c_[j].astype('u1').tofile(B+name+'_j.u8'); q.astype('u1').tofile(B+name+'_w.u8')
# the scrotum hangs on a bone of its own
q=np.abs(v)*100; r_=np.sqrt((q[:,0]/2.3)**2+((v[:,1]*100+22.8)/2.3)**2+((v[:,2]*100-38.3)/2.75)**2); sm=lambda x:(lambda k:k*k*(3-2*k))(np.clip(x,0,1)); s_=sm((1.42-r_)/.34)*sm((41.4-v[:,2]*100)/2.6)*sm((v[:,2]*100-34)/.5); i=np.where(s_>.004)[0]; k=np.argsort(ww[i],1)[:,0]; ww[i,k]=0; ww[i]*=((1-s_[i])/np.maximum(ww[i].sum(1),1e-9))[:,None]; ww[i,k]=s_[i]; jj[i,k]=ix['Scrotum']; print('scrotum points',len(i))
pack('m',jj,ww)
e,_,_=load('e'); J=np.zeros((len(e),4),int); We=np.zeros((len(e),4))
from scipy.spatial import cKDTree as KD; hs=np.flatnonzero((lab==ix['Head'])|(v[:,2]>.60)); q=KD(v[hs]).query(e,k=6)[1]; Nv=vnormals(v,T)[hs]; dep=-(((e[:,None]-v[hs][q])*Nv[q]).sum(2)).mean(1); out=1-np.clip((dep+.003)/.009,0,1)**2*(3-2*np.clip((dep+.003)/.009,0,1)) # points inside the skull stay with the skull
for s,sg in (('L',1),('R',-1)):
    c=[ix[f'Ear{k}_{s}'] for k in (1,2,3)]; P=np.r_[H[c],T_[c[-1:]]]; Lc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; ds=[];ts=[]
    for k in range(3): d,t=seg(e,P[k],P[k+1]); ds.append(d); ts.append(Lc[k]+t*(Lc[k+1]-Lc[k]))
    k=np.argmin(ds,0); u=np.array(ts)[k,np.arange(len(e))]; m=e[:,0]*sg>0; h=.011; g=lambda c0:np.clip((u-c0+h)/(2*h),0,1); b1,b2,b3=g(Lc[0]+.020),g(Lc[1]),g(Lc[2]); b1=b1*out; W4=np.c_[1-b1,b1*(1-b2),b1*b2*(1-b3),b1*b2*b3]; J[m]=[ix['Head']]+c; We[m]=W4[m]
# the root moves with the skin around it, not only with the skull
D_=np.zeros((len(e),len(R))); near=KD(v).query(e,k=16)[1]
for k in range(16):
    for c in range(4): np.add.at(D_,(np.arange(len(e)),jj[near[:,k],c]),ww[near[:,k],c]/16)
tot=np.zeros_like(D_); np.add.at(tot,(np.repeat(np.arange(len(e)),3),J[:,1:].ravel()),We[:,1:].ravel()); tot+=D_*(We[:,:1]/D_.sum(1,keepdims=True)); J=np.argsort(-tot,1)[:,:4]; We=np.take_along_axis(tot,J,1); We/=We.sum(1,keepdims=True)
pack('e',J,We); print('bones used',len(used),'max row',ww.max(1).min().round(3),{nm[k]:int((lab==k).sum()) for k in used if '_R' not in nm[k]})
