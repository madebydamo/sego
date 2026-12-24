# loose skin: a thin elastic sheet on the deformed body. It slides, and is held only where real skin is tight.
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from view import *; import scipy.sparse as sp,scipy.sparse.linalg as sl; from scipy.spatial import cKDTree
E0=np.unique(np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1),axis=0)
def normals(x): # outside normals in viewer axes
    n=np.cross(x[T[:,1]]-x[T[:,0]],x[T[:,2]]-x[T[:,0]]); N=np.zeros_like(x)
    for k in range(3): N+=np.stack([np.bincount(T[:,k],n[:,a],len(x)) for a in range(3)],1)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def tight(p,P): # how firmly the skin is held (per area), p in dog space
    x,f,z=np.abs(p[:,0]),p[:,1],p[:,2]; st=lambda a,b,c:np.clip((a-b)/(c-b),0,1); a,b=(lambda f,z:(f*np.cos(.314)-z*np.sin(.314),f*np.sin(.314)+z*np.cos(.314)))(f-.318,z-.652)
    k=np.full(len(p),P['side']); leg=1-st(z,.20,.33); k+=P['leg']*leg**2; k+=P['back']*np.exp(-(x/.018)**2)*(z>.45); k+=P['head']*st(a,-.03,.05)*(b>-.11); tail=st(-f,.29,.33)*(x<.05)*(z>.33); k+=P['leg']*tail; k+=P['belly']*np.exp(-(x/.03)**2)*(z<.42)*(f<.22)*(z>.25); return k
class Skin:
    def __init__(s,sv,P=dict(side=.02,leg=6.,back=.15,head=4.,belly=.25,comp=.35),h=.011):
        s.P=P; s.sv=sv; q=np.floor(v/h).astype(int); _,cl=np.unique(q,axis=0,return_inverse=True); n=cl.max()+1; cen=np.stack([np.bincount(cl,v[:,a])/np.bincount(cl) for a in range(3)],1); s.rep=cKDTree(v).query(cen)[1]; s.rep,cl2=np.unique(s.rep,return_inverse=True); cl=cl2[cl]; s.n=n=len(s.rep); p=v[s.rep]; e=cl[E0]; e=np.unique(np.sort(e[e[:,0]!=e[:,1]],1),axis=0); d=np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1); e=e[d<h*2.6]; s.e=e; X=V[s.rep]; s.dX=X[e[:,0]]-X[e[:,1]]; s.l=np.linalg.norm(s.dX,axis=1); s.w=(h/np.maximum(s.l,.4*h)); s.X=X
        s.ka=tight(p,P)*np.maximum(1,0)+8*np.clip(1-sv[s.rep]/.98,0,1); L=sp.coo_matrix((s.w,(e[:,0],e[:,1])),(n,n)); L=(L+L.T).tocsr(); s.Ln=sp.diags(np.asarray(L.sum(1)).ravel())-L; s.lu=sl.splu((s.Ln+sp.diags(s.ka+.02)).tocsc(),permc_spec='MMD_AT_PLUS_A',options=dict(SymmetricMode=True),diag_pivot_thresh=0.); s.N0=normals(V)[s.rep]
        dd,i=cKDTree(p).query(v,k=8); r=np.maximum(dd[:,-1:],1e-9); w=np.maximum(1-dd/r,0)**2+1e-9; s.iw=w/w.sum(1,keepdims=True); s.ii=i
        # smooth the interpolation over the surface
        A=sp.coo_matrix((np.ones(len(E0)),(E0[:,0],E0[:,1])),(len(v),)*2); A=(A+A.T).tocsr(); s.Av=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    def solve(s,x,it=30):
        base=x[s.rep]; N=normals(x); y=base.copy(); e=s.e; tr=cKDTree(x); n=s.n; yo=y
        for t in range(it):
            d=y[e[:,0]]-y[e[:,1]]; # rotation of each patch from its edges and its normal
            M=np.zeros((n,3,3)); o=s.w[:,None,None]*(d[:,:,None]*s.dX[:,None,:]); q=np.arange(n)
            for a in range(3):
                for b in range(3): M[:,a,b]=np.bincount(e[:,0],o[:,a,b],n)+np.bincount(e[:,1],o[:,a,b],n)
            Ny=N[s.nr] if t else N[s.rep]; M+=1e-4*Ny[:,:,None]*s.N0[:,None,:]; U,S_,Vt=np.linalg.svd(M); D=np.linalg.det(U@Vt); U[:,:,2]*=np.sign(D)[:,None]; R=U@Vt
            r=.5*(np.einsum('nij,nj->ni',R[e[:,0]],s.dX)+np.einsum('nij,nj->ni',R[e[:,1]],s.dX)); ln=np.linalg.norm(d,axis=1); c=np.where(ln<s.l,s.P['comp'],1.)[:,None]; r=d+(r-d)*c  # skin gives way when it is pushed together
            b=s.ka[:,None]*base+.02*y; f=s.w[:,None]*r; b=b+np.stack([np.bincount(e[:,0],f[:,a],n)-np.bincount(e[:,1],f[:,a],n) for a in range(3)],1); yn=s.lu.solve(b); yn=yn+(.35 if t>2 else 0)*(yn-yo); yo=y
            dd,i=tr.query(yn); nn=N[i]; yn=yn-nn*((yn-x[i])*nn).sum(1,keepdims=True); s.nr=i; mv=np.abs(yn-y).max(); y=yn
            if mv<1.5e-4: break
        s.its=t+1; s.mv=mv; u=((y-base)[s.ii]*s.iw[:,:,None]).sum(1)
        for _ in range(6): u=s.Av@u
        z=x+u*np.clip(s.sv,0,1)[:,None]; dd,i=tr.query(z,k=3); w=1/(dd+3e-4); w/=w.sum(1,keepdims=True); c=(x[i]*w[:,:,None]).sum(1); nn=(N[i]*w[:,:,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); mvd=np.linalg.norm(u,axis=1)>1e-5; z=np.where(mvd[:,None],z-nn*((z-c)*nn).sum(1,keepdims=True)*np.clip(np.linalg.norm(u,axis=1)/.001,0,1)[:,None],x); return z,np.linalg.norm(u,axis=1)
if __name__=='__main__':
    import cv2,time; a=np.fromfile(Dv+'p8.f64').reshape(-1,NB,7); g=np.load(Dv+'grid.npz'); t=time.time(); K=Skin(g['sv']); print('skin patches',K.n,'edges',len(K.e),'%.1fs'%(time.time()-t)); R=[]
    for i in (5,6): b=lbs(a[i,:,:4],a[i,:,4:]); s=full(np.load(Dv+f'x8_{i}.npy'),g['vi'],g['sv'],b); t=time.time(); z,u=K.solve(s); print(i,'its',K.its,'last move %.2f mm'%(K.mv*1000),'slide mm: median %.1f p90 %.1f max %.1f'%tuple(np.percentile(u*1000,[50,90,100])),'%.1fs'%(time.time()-t)); np.save(Dv+f's8_{i}.npy',z); R.append(np.hstack([draw(b),draw(z)]))
    cv2.imwrite(Dv+'cmp2.jpg',np.vstack(R))
