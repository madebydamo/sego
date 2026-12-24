# makes the elastic grid of the body: nodes, cells, stiffness, nodes that are fixed to bones, and where each skin point sits
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from vol import *; import scipy.sparse as sp,time
t0=time.time(); H=.008; sub=4; hs=H/sub; o=np.array([-.168,-.44,.0]); nc=np.array([42,108,86]); v,T,_=load(); G,odd=inside(v,T,o+hs/2,hs,tuple(nc*sub)); G[:,:,(o[2]+hs*np.arange(nc[2]*sub))>.68]=0
fill=G.reshape(nc[0],sub,nc[1],sub,nc[2],sub).mean((1,3,5)); R=json.load(open(B+'rig.json')); nm=[r['name'] for r in R]; ix={n:i for i,n in enumerate(nm)}; HD=np.array([r['head'] for r in R]); TL=np.array([r['tail'] for r in R])
def hdab(p): f,z=p[:,1]*100-31.8,p[:,2]*100-65.2; c,s=np.cos(np.radians(18)),np.sin(np.radians(18)); return f*c-z*s,f*s+z*c
def scope(p): # 1 = simulated, 0 = only the bones move the skin: head, paws, tail, scrotum
    a,b=hdab(p); s=1-np.clip((a+1.5)/4.,0,1)*(b>-11); z=p[:,2]; f=p[:,1]; s*=np.clip((z-(.055+.075*np.clip((f+.02)/.05,0,1)))/.035,0,1); tail=(f<-.325)&(np.abs(p[:,0])<.03)&(z>.34); s=np.where(tail,s*np.clip((f+.36)/.035,0,1),s); sc=(np.abs(p[:,0])<.026)&(f<-.20)&(f>-.275)&(z<.375)&(z>.25); return np.where(sc,0,s)
ci=np.floor((v-o)/H).astype(int); ok=((ci>=0)&(ci<nc)).all(1); sv=scope(v)*ok; use=fill>.12; q=ci[sv>0]; use[q[:,0],q[:,1],q[:,2]]=True
cc=np.stack(np.meshgrid(*[np.arange(k) for k in nc],indexing='ij'),-1); mid=o+(cc+.5)*H; sm=scope(mid.reshape(-1,3)).reshape(use.shape); keep=use&((sm>0)); keep[q[:,0],q[:,1],q[:,2]]=True; C=np.argwhere(keep)
# nodes
nn=nc+1; nid=np.full(nn,-1); off=np.array([[i,j,k] for i in (0,1) for j in (0,1) for k in (0,1)]); N8=C[:,None]+off[None]; flat=N8@np.array([nn[1]*nn[2],nn[2],1]); un,inv=np.unique(flat,return_inverse=True); cell=inv.reshape(-1,8); X=o+np.stack(np.unravel_index(un,nn),-1)*H; print('cells',len(C),'nodes',len(X),'%.1fs'%(time.time()-t0))
# bones
BP,bj,bw=bones(); d,i=cKDTree(BP).query(X,distance_upper_bound=.012,workers=1); fix=d<.0048; b1=np.where(fix,bj[np.minimum(i,len(bj)-1)],-1); w1=np.where(fix,bw[np.minimum(i,len(bj)-1)],1.); T5=ix['T5']
sp0=scope(X)<=0; j8=np.fromfile(B+'m_j.u8','u1').reshape(-1,4); w8=np.fromfile(B+'m_w.u8','u1').reshape(-1,4)/255.; near=cKDTree(v).query(X[sp0])[1]; far=np.flatnonzero(sp0) # nodes outside the simulated part follow the old skin weights
# stiffness
cm=X[cell].mean(1); ax=np.abs(cm[:,0]); f,z=cm[:,1],cm[:,2]; k=np.ones(len(C)); 
def seg(p,a,b): d=b-a; t=np.clip(((p-a)@d)/(d@d),0,1); return np.linalg.norm(p-(a+t[:,None]*d),axis=1)
rib=np.array([n for n in range(len(R)) if nm[n][0]=='T' and nm[n][1:].isdigit()]+[n for n in range(len(R)) if 'Stern' in nm[n]]); isrib=np.isin(bj,rib); arm=np.isin(bj,[ix[b+s] for b in('Scapula_','Humerus_') for s in 'LR']); dr=cKDTree(BP[isrib]).query(cm)[0]; da=cKDTree(BP[arm]).query(cm)[0]
belly=(ax<.075)&(f<.03)&(f>-.20)&(z<.50)&(dr>.012); k[belly]=.3; thorax=(f>-.05)&(f<.20)&(z>.33)&(z<.52)&(ax<.06)&(dr>.010); k[thorax]=.4
gap=(da<.040)&(dr<.035)&(np.abs(da-dr)<.012)&(f>.02); k[gap]=.05; axil=(ax<.075)&(ax>.03)&(z<.37)&(z>.25)&(f>.03)&(f<.21)&(da>.012)&(dr>.008); k[axil]=np.minimum(k[axil],.18)
k*=np.clip(fill[C[:,0],C[:,1],C[:,2]]*1.15,.12,1)
# skin points in cells
cid=np.full(nc,-1); cid[C[:,0],C[:,1],C[:,2]]=np.arange(len(C)); vi=np.flatnonzero(sv>0); vc=cid[ci[vi,0],ci[vi,1],ci[vi,2]]; u=(v[vi]-o)/H-ci[vi]; ww=np.stack([(u[:,0] if a else 1-u[:,0])*(u[:,1] if b else 1-u[:,1])*(u[:,2] if c else 1-u[:,2]) for a,b,c in off],1); assert vc.min()>=0
# connected?
E=np.concatenate([cell[:,[a,b]] for a in range(8) for b in range(a+1,8)]); nco,lab=sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(len(X),)*2),directed=False); cnt=np.bincount(lab); anch=np.zeros(nco,bool); anch[lab[fix|sp0]]=1; print('parts',nco,'without bone',(~anch).sum(),cnt[~anch][:5],'bone nodes',fix.sum(),'edge nodes',sp0.sum(),'skin points',len(vi),'gap cells',gap.sum(),'axilla',axil.sum())
# all nodes: 4 bones + weights for fixed ones
J=np.zeros((len(X),4),int); W=np.zeros((len(X),4)); J[fix,0]=b1[fix]; W[fix,0]=w1[fix]; J[fix,1]=T5; W[fix,1]=1-w1[fix]; J[far]=j8[near]; W[far]=w8[near]; fx=fix|sp0; W[far]/=W[far].sum(1,keepdims=True); loose=~anch[lab]; fx|=loose; l=np.flatnonzero(loose); nl=cKDTree(v).query(X[l])[1] if len(l) else []; 
if len(l): J[l]=j8[nl]; W[l]=w8[nl]/w8[nl].sum(1,keepdims=True)
np.savez(B+'soft/grid.npz',X=X,cell=cell,k=k,fx=fx,J=J,W=W,vi=vi,vc=vc,vw=ww,sv=sv,H=H,HD=HD,cm=cm); print('done %.1fs'%(time.time()-t0))
