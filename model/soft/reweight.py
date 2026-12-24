# bone weights from the simulated skins: for each skin point the eight bones and weights that follow the simulation best over all poses, and that change only slowly over the skin. The correction that skin.js adds is then small and smooth.
# reweight.py full+act [mu=...]   writes build/m8_j.u8 and build/m8_w.u8 (eight bones, for the page and fit.py), and build/m_j.u8 and build/m_w.u8 (the four strongest, for Blender). coat/weights.py writes the first version, kept as build/soft/w0.npz; it always starts from that one. "reweight.py first" puts the first version back: skins.py needs it.
import os,sys,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from skins import *; from numba import njit,prange; t0=time.time(); tags=sys.argv[1].split('+'); f0=Dv+'w0.npz'; n=len(v); mu=float(dict(a.split('=') for a in sys.argv if '=' in a).get('mu',1e-3)); C_=12; N_=8
if os.path.exists(f0): z=np.load(f0); J0,W0=z['j'].astype(int),z['w']
else: J0,W0=mj,mw; np.savez(f0,j=mj.astype('u1'),w=mw)
if tags==['first']: J0.astype('u1').tofile(B+'m_j.u8'); q=np.round(W0*255).astype(int); q[np.arange(n),q.argmax(1)]+=255-q.sum(1); q.astype('u1').tofile(B+'m_w.u8'); sys.exit()
pts=Final().pts; A=sp.coo_matrix((np.ones(len(E0)),(E0[:,0],E0[:,1])),(n,n)); A=(A+A.T).tocsr(); A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
D=sp.coo_matrix((W0.ravel(),(np.repeat(np.arange(n),4),J0.ravel())),(n,NB)).toarray().astype('f4'); wide=D.copy()
for _ in range(80): wide=.4*wide+.6*(A@wide)
used=np.flatnonzero(wide.max(0)>1e-3); wide=wide[:,used]; w0=D[:,used]; c=np.argsort(-wide[pts],1)[:,:C_].astype('i4')
@njit(parallel=True,cache=True,fastmath=True)
def gram(G,c,R,b,X,y): # how the errors of two candidate bones go together
    for i in prange(len(c)):
        d=np.empty((c.shape[1],3),np.float32)
        for k in range(c.shape[1]):
            B=c[i,k]
            for a in range(3): d[k,a]=R[B,a,0]*X[i,0]+R[B,a,1]*X[i,1]+R[B,a,2]*X[i,2]+b[B,a]-y[i,a]
        for k in range(c.shape[1]):
            for l in range(c.shape[1]): G[i,k,l]+=d[k,0]*d[l,0]+d[k,1]*d[l,1]+d[k,2]*d[l,2]
G=np.zeros((len(pts),C_,C_),'f4'); P_=0; Xp=V[pts].astype('f4')
for t in tags:
    a=np.fromfile(Dv+t+'.f64').reshape(-1,NB,7)
    for i in range(len(a)):
        f=f'{Dv}skin_{t}/{i:03d}.npy'
        if not os.path.exists(f): continue
        R=qm(a[i,:,:4]); gram(G,c,R[used].astype('f4'),(a[i,:,4:]-np.einsum('bij,bj->bi',R,HDv))[used].astype('f4'),Xp,np.load(f)[pts].astype('f4')); P_+=1
G/=P_; print('poses',P_,'points',len(pts),'%.0f s'%(time.time()-t0))
@njit(parallel=True,cache=True,fastmath=True)
def step(Z,pts,c,G,p,j,mu,lip,pen,O): # one step down for each point: data, then neighbours, then back to weights that are not negative and have the sum 1
    K=c.shape[1]
    for i in prange(len(pts)):
        v_=pts[i]; g=np.zeros(K,np.float32); m=np.zeros(K,np.float32); q=p[v_+1]-p[v_]
        for e in range(p[v_],p[v_+1]):
            for k in range(K): m[k]+=Z[j[e],c[i,k]]
        u=np.empty(K,np.float32)
        for k in range(K):
            s=0.
            for l in range(K): s+=G[i,k,l]*Z[v_,c[i,l]]
            u[k]=Z[v_,c[i,k]]-(s+pen[i,k]*Z[v_,c[i,k]]+mu*(q*Z[v_,c[i,k]]-m[k]))/(lip[i]+2*mu*q+pen[i].max())
        o=np.sort(u)[::-1]; cs=0.; th=0.
        for k in range(K):
            cs+=o[k]
            if o[k]>(cs-1)/(k+1): th=(cs-1)/(k+1)
        for k in range(K): O[i,k]=max(u[k]-th,0)
S_=sp.coo_matrix((np.ones(2*len(E0)),(np.r_[E0[:,0],E0[:,1]],np.r_[E0[:,1],E0[:,0]])),(n,n)).tocsr(); lip=np.array([np.linalg.eigvalsh(G[i:i+20000])[:,-1] for i in range(0,len(G),20000)],dtype=object); lip=np.concatenate(lip).astype('f4'); F=w0.copy(); F[pts]=wide[pts]; r=np.arange(len(pts))[:,None]; O=np.take_along_axis(wide[pts],c.astype(int),1); O/=O.sum(1,keepdims=True); F[pts]=0; F[pts[:,None],c]=O; Z=F.copy(); o_=O.copy(); tk=1.
pen=np.zeros_like(O)
for it in range(1500): # after 800 steps the bones beyond the eight strongest ones cost more and more: they fade out and the neighbours adapt
    if it>=800 and it%50==0: H=F.copy(); H[pts[:,None],c]=O; H=A@H; rk=np.argsort(np.argsort(-(.7*O+.3*H[pts[:,None],c]),1),1); pen=((rk>=N_)*1e-5*2.**((it-800)/50)).astype('f4'); Z[pts[:,None],c]=O; tk=1.
    if it==800: O10=O.copy()
    step(Z,pts,c,G,S_.indptr,S_.indices,mu,lip,pen,O); tn=(1+np.sqrt(1+4*tk*tk))/2; Z[pts[:,None],c]=O+(tk-1)/tn*(O-o_); mv=np.abs(O-o_).max(); o_=O.copy(); tk=tn if it%150 else 1.
print('last change %.5f'%mv,'left beyond eight %.4f'%np.sort(O,1)[:,:-N_].sum(1).max(),'%.0f s'%(time.time()-t0)); top=np.argsort(-O,1)[:,:N_]; w=np.zeros_like(O); w8=np.take_along_axis(O,top,1); w8/=w8.sum(1,keepdims=True); np.put_along_axis(w,top,w8,1)
err=lambda w:np.sqrt(np.maximum(np.einsum('nk,nkl,nl->n',w,G,w),0))*1000
J,W=np.zeros((n,N_),int),np.zeros((n,N_)); J[:,:4],W[:,:4]=J0,W0; J[pts]=used[np.take_along_axis(c,top,1)]; W[pts]=w8
for N,f in ((N_,'m8_'),(4,'m_')): W=W[:,:N]/W[:,:N].sum(1,keepdims=True); q=np.round(W*255).astype(int); q[np.arange(n),q.argmax(1)]+=255-q.sum(1); assert q.min()>=0; np.where(q>0,J[:,:N],0).astype('u1').tofile(B+f+'j.u8'); q.astype('u1').tofile(B+f+'w.u8')
ws=np.take_along_axis(w0[pts],c.astype(int),1); ws/=np.maximum(ws.sum(1,keepdims=True),1e-9)
for nme,e in (('first weights',err(ws)),('12 bones, smooth',err(O10)),('8 bones',err(w))): print('%-16s error mm rms: mean %.2f p95 %.2f max %.1f'%(nme,e.mean(),np.percentile(e,95),e.max()))
print('%.0f s'%(time.time()-t0))
