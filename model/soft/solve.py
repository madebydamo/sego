# elastic body: each cell wants to stay rigid and to keep its volume, bones move the fixed nodes. Quasi-static, projective dynamics with Anderson acceleration.
import os,json; import numpy as np,scipy.sparse as sp,time; from numba import njit
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/soft/'
PA=np.array([(0,4),(1,5),(2,6),(3,7),(0,2),(1,3),(4,6),(5,7),(0,1),(2,3),(4,5),(6,7),(0,7),(1,6),(2,5),(3,4)])
@njit(cache=True,fastmath=True)
def eig3(A,V): # Jacobi for a symmetric 3x3
    V[:]=0; V[0,0]=V[1,1]=V[2,2]=1
    for _ in range(12):
        o=abs(A[0,1])+abs(A[0,2])+abs(A[1,2])
        if o<1e-13*(A[0,0]+A[1,1]+A[2,2]+1e-300): break
        for p,q in ((0,1),(0,2),(1,2)):
            if abs(A[p,q])<1e-300: continue
            t=(A[q,q]-A[p,p])/(2*A[p,q]); t=(1. if t>=0 else -1.)/(abs(t)+np.sqrt(t*t+1)); c=1/np.sqrt(t*t+1); s=t*c
            for k in range(3): a,b=A[k,p],A[k,q]; A[k,p]=c*a-s*b; A[k,q]=s*a+c*b
            for k in range(3): a,b=A[p,k],A[q,k]; A[p,k]=c*a-s*b; A[q,k]=s*a+c*b
            for k in range(3): a,b=V[k,p],V[k,q]; V[k,p]=c*a-s*b; V[k,q]=s*a+c*b
@njit(cache=True,fastmath=True)
def local(x,cell,PA,dX,k,kv,iS,b,lo,hi):
    b[:]=0; F=np.zeros((3,3)); S=np.zeros((3,3)); V=np.zeros((3,3)); T=np.zeros((3,3)); U=np.zeros((3,3)); en=0.; s=np.zeros(3); r=np.zeros(3); g=np.zeros(3)
    for c in range(len(cell)):
        F[:]=0
        for e in range(len(PA)):
            i,j=cell[c,PA[e,0]],cell[c,PA[e,1]]
            for a in range(3):
                d=x[i,a]-x[j,a]
                for q in range(3): F[a,q]+=d*dX[e,q]
        F*=iS
        for a in range(3):
            for q in range(3): S[a,q]=F[0,a]*F[0,q]+F[1,a]*F[1,q]+F[2,a]*F[2,q]
        eig3(S,V); det=F[0,0]*(F[1,1]*F[2,2]-F[1,2]*F[2,1])-F[0,1]*(F[1,0]*F[2,2]-F[1,2]*F[2,0])+F[0,2]*(F[1,0]*F[2,1]-F[1,1]*F[2,0]); m=0
        for a in range(3): s[a]=np.sqrt(max(S[a,a],1e-12)); m=a if s[a]<s[m] else m
        # U = F V / s ; smallest direction by cross product
        a1,a2=(m+1)%3,(m+2)%3
        for a in range(3): U[a,a1]=(F[a,0]*V[0,a1]+F[a,1]*V[1,a1]+F[a,2]*V[2,a1])/s[a1]
        for a in range(3): U[a,a2]=(F[a,0]*V[0,a2]+F[a,1]*V[1,a2]+F[a,2]*V[2,a2])/s[a2]
        dV=V[0,0]*(V[1,1]*V[2,2]-V[1,2]*V[2,1])-V[0,1]*(V[1,0]*V[2,2]-V[1,2]*V[2,0])+V[0,2]*(V[1,0]*V[2,1]-V[1,1]*V[2,0]); sg=1. if dV>0 else -1.
        U[0,m]=sg*(U[1,a1]*U[2,a2]-U[2,a1]*U[1,a2]); U[1,m]=sg*(U[2,a1]*U[0,a2]-U[0,a1]*U[2,a2]); U[2,m]=sg*(U[0,a1]*U[1,a2]-U[1,a1]*U[0,a2])
        if det<0: s[m]=-s[m]
        # nearest stretches with allowed volume
        J=s[0]*s[1]*s[2]; t=min(max(J,lo),hi); r[0],r[1],r[2]=s[0],s[1],s[2]
        if t!=J:
            for q in range(3): r[q]=max(r[q],.15)
            for _ in range(8):
                Jr=r[0]*r[1]*r[2]; g[0]=r[1]*r[2]; g[1]=r[0]*r[2]; g[2]=r[0]*r[1]; h=g[0]*(s[0]-r[0])+g[1]*(s[1]-r[1])+g[2]*(s[2]-r[2]); l=(t-Jr-h)/(g[0]**2+g[1]**2+g[2]**2)
                for q in range(3): r[q]=max(s[q]+l*g[q],.08)
        ks=k[c]; kk=ks*kv; w=ks+kk; en+=.5/iS*(ks*((s[0]-1)**2+(s[1]-1)**2+(s[2]-1)**2)+kk*((s[0]-r[0])**2+(s[1]-r[1])**2+(s[2]-r[2])**2))
        for a in range(3):
            for q in range(3): T[a,q]=sum([U[a,m_]*(ks+kk*r[m_])*V[q,m_] for m_ in range(3)])
        for e in range(len(PA)):
            i,j=cell[c,PA[e,0]],cell[c,PA[e,1]]
            for a in range(3): d=T[a,0]*dX[e,0]+T[a,1]*dX[e,1]+T[a,2]*dX[e,2]; b[i,a]+=d; b[j,a]-=d
    return en
@njit(cache=True,fastmath=True)
def spmv(p,j,v,x,y):
    for i in range(len(p)-1):
        a=b=c=0.
        for q in range(p[i],p[i+1]): w=v[q]; n=j[q]; a+=w*x[n,0]; b+=w*x[n,1]; c+=w*x[n,2]
        y[i,0]=a; y[i,1]=b; y[i,2]=c
def cg(A,Di,b,x,it,tol=1e-4):
    r=np.empty_like(b); spmv(A.indptr,A.indices,A.data,x,r); r=b-r; z=Di*r; p=z.copy(); rz=(r*z).sum(0); q=np.empty_like(b); r0=(b*Di*b).sum()
    for _ in range(it):
        spmv(A.indptr,A.indices,A.data,p,q); a=rz/np.maximum((p*q).sum(0),1e-300); x=x+a*p; r-=a*q; z=Di*r; n=(r*z).sum(0)
        if n.sum()<tol*tol*r0: break
        p=z+n/np.maximum(rz,1e-300)*p; rz=n
    return x
def qmat(q): x,y,z,w=np.moveaxis(q,-1,0); return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
class Body:
    def __init__(s,kv=4.,lo=.97,hi=1.03,k=None,grid='grid.npz'):
        g=np.load(D+grid); s.g={k:g[k] for k in g.files}; s.X=s.g['X'][:,[0,2,1]].copy(); s.HD=s.g['HD'][:,[0,2,1]]; s.cell=s.g['cell'].astype(np.int64); s.k=(s.g['k'] if k is None else k).astype(float); s.kv=kv; s.lo,s.hi=lo,hi; s.fx=s.g['fx']; s.setup()
        n=len(s.X); s.JW=s.g['J'].copy(); s.WW=s.g['W'].copy()
    def setup(s):
        X=s.X; c=s.cell; s.dX=X[c[0,PA[:,0]]]-X[c[0,PA[:,1]]]; H=s.g['H']; M=(s.dX[:,:,None]*s.dX[:,None]).sum(0); s.iS=1/M[0,0]; w=s.k*(1+s.kv); I=c[:,PA[:,0]].ravel(); J=c[:,PA[:,1]].ravel(); ww=np.repeat(w,len(PA)); n=len(X); A=sp.coo_matrix((ww,(I,J)),(n,n)); A=(A+A.T).tocsr(); L=(sp.diags(np.asarray(A.sum(1)).ravel())-A).tocsr(); s.fr=np.flatnonzero(~s.fx); s.fi=np.flatnonzero(s.fx); s.A=L[s.fr][:,s.fr].tocsr(); s.C=L[s.fr][:,s.fi].tocsr(); s.Di=1/s.A.diagonal()[:,None]
    def lbs(s,Xp,J,W,Wq,P): R=qmat(Wq); return sum(W[:,i,None]*(np.einsum('nij,nj->ni',R[J[:,i]],Xp-s.HD[J[:,i]])+P[J[:,i]]) for i in range(J.shape[1]))
    def harmonic(s): # smooth weights inside the body, for the first guess
        nb=len(s.HD); f=np.zeros((len(s.fi),nb)); 
        for i in range(4): np.add.at(f,(np.arange(len(s.fi)),s.JW[s.fi,i]),s.WW[s.fi,i])
        us=np.flatnonzero(f.sum(0)>0); us=np.r_[us,np.full((-len(us))%3,us[-1])]; Z=np.zeros((len(s.X),nb)); Z[s.fi]=f
        for a in range(0,len(us),3): Z[np.ix_(s.fr,us[a:a+3])]=cg(s.A,s.Di,-(s.C@f[:,us[a:a+3]]),np.zeros((len(s.fr),3)),400,1e-3)
        Z=np.maximum(Z,0); Z/=Z.sum(1,keepdims=True); s.JH=np.argsort(-Z,1)[:,:8]; s.WH=np.take_along_axis(Z,s.JH,1); s.WH/=s.WH.sum(1,keepdims=True); return s.JH,s.WH
    def solve(s,Wq,P,x0=None,it=80,tol=2e-5,m=6,log=False,touch=False):
        xf=s.lbs(s.X[s.fi],s.JW[s.fi],s.WW[s.fi],Wq,P); x=(s.lbs(s.X,s.JH,s.WH,Wq,P) if x0 is None else x0).copy(); x[s.fi]=xf; b=np.empty_like(x); Cf=s.C@xf; dG=[];dF=[]; xo=fo=None; best=1e99; hist=[]; bx=x
        for t in range(it):
            e=local(x,s.cell,PA,s.dX,s.k,s.kv,s.iS,b,s.lo,s.hi); hist.append(e)
            if e>best*1.0005 and dG: dG.clear(); dF.clear(); x=bx.copy(); xo=None; best=best*1.0000001; e=local(x,s.cell,PA,s.dX,s.k,s.kv,s.iS,b,s.lo,s.hi)
            if e<=best: best=e; bx=x.copy()
            u=x[s.fr]; g=cg(s.A,s.Di,b[s.fr]-Cf,u,12,1e-4)
            if touch: z=x.copy(); z[s.fr]=g; g=s.touch(z,P)[s.fr]
            f=g-u; mx=np.abs(f).max()
            if xo is not None: dG.append((g-go).ravel()); dF.append((f-fo).ravel()); dG=dG[-m:]; dF=dF[-m:]
            xo=u;go=g;fo=f; y=g
            if dF: Q=np.stack(dF,1); th=np.linalg.lstsq(Q.T@Q+1e-10*np.trace(Q.T@Q)*np.eye(Q.shape[1]),Q.T@f.ravel(),rcond=None)[0]; y=g-(np.stack(dG,1)@th).reshape(-1,3)
            if mx<tol: break
            x=x.copy(); x[s.fr]=y
        if log: print('its',t+1,'move mm %.3f'%(mx*1000),'energy',' '.join('%.4g'%h for h in hist[::max(1,len(hist)//10)]))
        return bx
    # contact: behind the knee and in front of the elbow the upper and the lower leg press against each other at the plane that halves the joint angle, and nothing goes under the floor
    def sides(s,rest,joints=(('Femur_','Tibia_','Metatarsus_',('Patella_',),.030),('Humerus_','Radius_','Metacarpus_',('Carpus_',),.024)),ends='LR'):
        nm=[r['name'] for r in json.load(open(os.path.dirname(D.rstrip('/'))+'/rig.json'))]; W0,P0=rest; s.fold=[]; own=np.zeros((len(s.X),len(nm))); np.add.at(own,(np.repeat(np.arange(len(s.X)),s.JH.shape[1]),s.JH.ravel()),s.WH.ravel())
        for e in ends:
            for a,b,c,o,thick in joints:
                i=[nm.index(x+e) for x in (a,b,c)]; w=own[:,i+[nm.index(x+e) for x in o]].sum(1); A,K,C=P0[i[0]],P0[i[1]],P0[i[2]]; u=lambda v:v/np.linalg.norm(v); n=u(u(A-K)-u(C-K)); m=u(u(A-K)+u(C-K)); q=s.X-K; t=own[:,i[0]]>own[:,i[1]]+own[:,i[2]]
                k=np.flatnonzero((w>.55)&~s.fx&(q@m>.008)&np.where(t,q@n>0,q@n<0)); s.fold.append((i,k,np.where(t[k],1.,-1.),thick))
    def touch(s,x,P,gap=.0008):
        for i,k,sg,R in getattr(s,'fold',[]):
            A,K,C=P[i[0]],P[i[1]],P[i[2]]; u=lambda v:v/np.linalg.norm(v); n=u(u(A-K)-u(C-K)); m=u(u(A-K)+u(C-K)); l=np.cross(n,m); q=x[k]-K; a,b,h=q@m,np.abs(q@l),(q@n)*sg
            co=max(.05,np.sqrt(max(0,(1+u(A-K)@u(C-K))/2))); ta=np.sqrt(1-min(1,co*co))/co; R=R+(.014-R)*np.clip(a/co/np.linalg.norm(C-K),0,1) # half the joint angle, and the thickness of the lower leg
            top=np.where(b<R,np.sqrt(np.maximum(R*R-b*b,0))/co,-1.5*(b-R))-a*ta; lim=np.where((sg>0)&(R[0]>.0141),np.minimum(gap,top),gap) # the thigh stops at the calf, or at the plane when the calf is pressed flat
            f=(h<lim)&(a>0); x[k[f]]-=((h-lim)[f]*sg[f])[:,None]*n
        y=x[s.fr,1]; x[s.fr,1]=np.maximum(y,.0012); return x
    def skin(s,x): g=s.g; return (x[s.cell[g['vc']]]*g['vw'][:,:,None]).sum(1)
NB=len(json.load(open(os.path.dirname(D.rstrip('/'))+'/rig.json')))
def loadposes(f): a=np.fromfile(f).reshape(-1,NB,7); return a[:,:,:4],a[:,:,4:]
if __name__=='__main__':
    import json,subprocess; json.dump([['canter','relaxed',.5,i/8] for i in range(8)],open(D+'p8.json','w')); subprocess.run([os.environ.get('NODE','node'),os.path.dirname(os.path.abspath(__file__))+'/poses.cjs',D+'p8.json',D+'p8.f64'],check=True); t=time.time(); B=Body(); print('setup %.1f'%(time.time()-t),'free',len(B.fr),'nnz',B.A.nnz); t=time.time(); B.harmonic(); print('harmonic %.1f'%(time.time()-t)); np.savez(D+'harm.npz',J=B.JH,W=B.WH); W,P=loadposes(D+'p8.f64'); x=None
    for i in (5,6): t=time.time(); x=B.solve(W[i],P[i],None,60,log=True); print(i,'%.1fs'%(time.time()-t)); np.save(D+f'x8_{i}.npy',B.skin(x))
