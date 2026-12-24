# The real fur, nose and lips of his face: six photos, taken back to the skin through their solved cameras (face_cams.json).
import os,json,numpy as np,cv2; from ras import raster,vnormals; from scipy import ndimage as ndi, sparse as sp; from scipy.spatial.transform import Rotation as R; from scipy.spatial import cKDTree
HERE=os.path.dirname(os.path.abspath(__file__)); MX=np.array([-1.,1,1]); st=lambda x,a,b:np.clip((x-a)/(b-a),0,1)
EYE=np.array([3.68,9.14,4.76]); LIP=np.array([[0, 21.0, -.75], [.55, 20.8, -.95], [1.1, 20.4, -1.35], [1.7, 19.75, -1.9], [2.35, 18.9, -2.35], [2.95, 17.9, -2.75], [3.5, 16.8, -3.05], [3.98, 15.6, -3.35], [4.4, 14.4, -3.7], [4.85, 13.1, -4.0], [4.95, 12.5, -4.0]]) # as in head_shape.js
c18,s18=np.cos(np.radians(18)),np.sin(np.radians(18))
def toHead(P): f=P[:,1]-31.8; z=P[:,2]-65.2; return np.c_[P[:,0],f*c18-z*s18,f*s18+z*c18]   # dog space (cm) -> head axes
def lipdist(H): # distance to the edge of the upper lip, and how far above it (+) or below it (-)
    q=np.c_[np.abs(H[:,0]),H[:,1:]]; best=np.full(len(q),99.)
    for a,b in zip(LIP[:-1],LIP[1:]): d=b-a; t=np.clip(((q-a)@d)/(d@d),0,1); best=np.minimum(best,np.linalg.norm(q-a-t[:,None]*d,axis=1))
    o=np.argsort(LIP[:,1]); lb=np.interp(H[:,1],LIP[o,1],LIP[o,2]); lx=np.interp(H[:,1],LIP[o,1],LIP[o,0]); return best,H[:,2]-(lb-.1+.56*np.maximum(lx-q[:,0],0))
def leather(H): x=np.abs(H[:,0]); return np.minimum(np.minimum(H[:,1]-(17.95+.125*x**2),(H[:,2]-(.05+.17*x**2))*1.),2.75-x) # > 0 on the bare nose
class Cam:
    def __init__(s,c): s.R=R.from_rotvec(c['rv']).as_matrix(); s.t=np.array(c['t']); s.f=c['f']; s.pp=np.array(c['pp']); s.c=-(s.R.T@s.t)*MX
    def px(s,X): y=(np.asarray(X,float)*MX)@s.R.T+s.t; return y[:,:2]/y[:,2:]*s.f+s.pp,y[:,2]
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
# where each photo is good. h: head axes, n: normal in head axes
def _eye(h,s): return np.linalg.norm(h-EYE*[s,1,1],axis=1)
PRI={
 'A_3q':  lambda h,n:1.25*np.where(h[:,1]>17.5,st(h[:,0],-3.0,-1.5),st(h[:,0],-2.2,-.6))*st(h[:,2],-4.6,-3.9)+.45*(1-st(h[:,0],-2.2,-.6))*st(h[:,1],15,18),
 'A_prof':lambda h,n:.62*st(h[:,0],.6,2.0)*(1+.8*st(-h[:,2],2.6,3.6)),
 'A_cone':lambda h,n:.80*st(h[:,0],-1.4,-.2)*(1-.75*st(2.6-_eye(h,1),0,.8))*st(h[:,2],-4.4,-3.6),
 'A_right':lambda h,n:1.15*(1-st(h[:,0],-1.6,.0))*(1-.96*st(3.6-_eye(h,-1),0,.9)),
 'R_up':  lambda h,n:.80*(1-st(h[:,0],-1.2,.2))*(1+.7*st(3.6-_eye(h,-1),0,.9)),
 'A_front':lambda h,n:.34*(1-.95*st(3.2-_eye(h,1),0,.9))*(1-.95*st(3.2-_eye(h,-1),0,.9))*st(h[:,2],-2.6,-1.6)*(1-.7*st(h[:,0],-.4,.8))}
def tps(src,dst,lam):
    m=src.mean(0); s=src.std(); a=(src-m)/s; r=((a[:,None]-a[None])**2).sum(2); n=len(a); Q=np.c_[np.ones(n),a]; K=r*np.log(r+1e-12)*.5+lam*np.eye(n); w=np.linalg.solve(np.block([[K,Q],[Q.T,np.zeros((3,3))]]),np.r_[dst,np.zeros((3,2))])
    def f(p): p=(p-m)/s; r=((p[:,None]-a[None])**2).sum(2); return (r*np.log(r+1e-12)*.5)@w[:n]+np.c_[np.ones(len(p)),p]@w[n:]
    return f
def smoother(T,n,it):
    E=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]; A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n)); A=((A+A.T)>0).astype(float).tocsr(); D=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1)); M=(D@A)*.6+sp.eye(n)*.4
    def f(w):
        for _ in range(it): w=M@w
        return w
    return f
class Face:
    def __init__(s,ref,d,T,de,Te,ey=None):
        s.J=json.load(open(HERE+'/face_cams.json')); s.h=toHead(d); s.T=T; N=vnormals(d,T); s.n=np.c_[N[:,0],N[:,1]*c18-N[:,2]*s18,N[:,1]*s18+N[:,2]*c18]; he=toHead(de); hh=s.h[:,1]>-6; keep=hh[T].all(1); A=np.r_[s.h,he]; F=np.r_[T[keep],Te+len(d)]; s.v={}; W=[]
        sm=smoother(T,len(d),14); s.names=list(PRI)
        for k in s.names:
            c=Cam(s.J['cams'][k]); im=cv2.imread(f'{ref}/F_{k}.jpg'); mk=cv2.imread(f'{ref}/F_{k}_mask.png',0); H,Wd=im.shape[:2]; q=2.5 if Wd>1000 else 1.; p,z=c.px(A); D=np.c_[p[:,0]/q,-z,-p[:,1]/q]; dep,fid,bc=raster(D,F,'front',(0,Wd/q,-H/q,0),1.)
            m=np.array([[n,g,x,y,w] for n,g,x,y,w in s.J['marks'][k] if n in s.J['points']],object); X=np.array([s.J['points'][n] for n in m[:,0]])*np.c_[m[:,1].astype(float),np.ones(len(m)),np.ones(len(m))]; r=m[:,2:4].astype(float)-c.px(X)[0]; lim=.7*c.f/np.median(z[:len(d)]); r*=np.minimum(1,lim/np.maximum(np.linalg.norm(r,axis=1,keepdims=True),1e-6)); sc=max(H,Wd)
            # marks along the outline: from the edge of the model to the edge of the dog in the photo
            ppc=c.f/np.median(z[:len(d)][s.h[:,1]>5]); B_=cv2.dilate((fid<0).astype('u1'),np.ones((3,3)))*(fid>=0); yy,xx=np.where(B_>0); t=fid[yy,xx]; hc=s.h[A.shape[0]*0+np.minimum(F[t],len(d)-1)].mean(1); okb=(t<keep.sum())&(hc[:,1]>7)&(hc[:,2]>-5.6)&(xx>8)&(yy>8)&(xx<fid.shape[1]-8)&(yy<fid.shape[0]-8); Q=np.c_[xx,yy][okb]*q; cont=np.concatenate([c_[:,0] for c_ in cv2.findContours(mk,0,1)[0]]).astype(float); cont=cont[(cont>6).all(1)&(cont[:,0]<Wd-7)&(cont[:,1]<H-7)]; q0=c.px(X)[0]
            if len(Q) and len(cont): u,i_=cKDTree(cont).query(Q+tps(q0,r,.05)(Q)); e_=cont[i_]-Q; g_=u<1.1*ppc; Q,e_=Q[g_],e_[g_]; cell=np.unique((Q/(1.1*ppc)).astype(int),axis=0,return_index=True)[1]; Q,e_=Q[cell],e_[cell]
            else: Q=e_=np.zeros((0,2))
            q0=np.r_[q0,Q]; r=np.r_[r,e_]
            pad=np.array([(x,y) for x in (-.2,.5,1.2) for y in (-.2,.5,1.2) if (x,y)!=(.5,.5)])*[Wd,H]; near=np.linalg.norm(pad[:,None]-q0[None],axis=2).min(1)>.35*sc; fw=tps(np.r_[q0,pad[near]],np.r_[r,np.zeros((near.sum(),2))],.02)
            gx,gy=np.meshgrid(np.arange(0,Wd+16,16.),np.arange(0,H+16,16.)); g=fw(np.c_[gx.ravel(),gy.ravel()]).reshape(gx.shape+(2,)).astype('f4')
            pv,zv=c.px(s.h); nr=lambda P2,Z2,dep=dep,q=q,H=H,Wd=Wd: Z2<-ndi.minimum_filter(dep,1)[np.clip((P2[:,1]/q).astype(int),0,dep.shape[0]-1),np.clip((P2[:,0]/q).astype(int),0,dep.shape[1]-1)]+.22
            vis=nr(pv,zv)&(pv>6).all(1)&(pv[:,0]<Wd-6)&(pv[:,1]<H-6); u=c.c-s.h; u/=np.linalg.norm(u,axis=1,keepdims=True); fc=(s.n*u).sum(1); w=PRI[k](s.h,s.n)*st(fc,.12,.75)**1.5*vis; w=np.minimum(sm(w.astype(float)),w*3)
            # light: how bright and which colour is white fur here
            L=lin(im[...,::-1]/255.).astype('f4'); Y=L.mean(2); q2=max(1,int(ppc/12)); Ls=cv2.resize(L,(Wd//q2,H//q2),interpolation=cv2.INTER_AREA); ms=cv2.resize((mk>127).astype('u1'),(Wd//q2,H//q2),interpolation=0); ms=cv2.erode(ms,np.ones((3,3))); k_=max(3,int(3.0*ppc/q2)); Ys=Ls.mean(2); top=ndi.percentile_filter(np.where(ms>0,Ys,0),85,size=k_); sat=(Ls[...,0]-Ls[...,2])/np.maximum(Ls[...,0],1e-3); ref_s=np.median(sat[(ms>0)&(Ys>.75*top)]); ok=(ms>0)&(Ys>.60*top)&(sat<ref_s+.13); sg=1.15*ppc/q2
            f=lambda a:cv2.GaussianBlur(a.astype('f4'),(0,0),sg); den=f(ok); wide=lambda a:cv2.GaussianBlur(a.astype('f4'),(0,0),sg*3); dw=wide(ok); I=np.stack([(f(Ls[...,j]*ok)+.05*wide(Ls[...,j]*ok))/np.maximum(den+.05*dw,1e-5) for j in range(3)],2); I=cv2.resize(I,(Wd,H),interpolation=cv2.INTER_LINEAR)
            alb=np.clip(L/np.maximum(I,.02),0,1.35).astype('f4'); e_=max(1,int(.12*ppc)); inn=cv2.GaussianBlur(cv2.erode((mk>127).astype('f4'),np.ones((2*e_+1,)*2)),(0,0),e_); alb=np.dstack([alb,inn]); s.v[k]=dict(c=c,g=g,alb=alb,nr=nr,im=im,I=I,ok=ok); W.append(w); print(f'  {k:8s} marks {len(m)}, outline {len(Q)}, mean shift {np.linalg.norm(r,axis=1).mean()/ppc*10:.1f} mm, {ppc:.0f} px/cm')
        s.W=np.array(W).T
    def sample(s,H,f,w): # texels: head axes, triangle, barycentric -> albedo and coverage
        tri=s.T[f]; o=np.zeros((len(H),3),'f4'); tot=np.zeros(len(H),'f4'); cov=np.zeros(len(H),'f4')
        for i,k in enumerate(s.names):
            a=(s.W[tri,i]*w).sum(1); j=np.where(a>.01)[0]
            if not len(j): continue
            v=s.v[k]; p,z=v['c'].px(H[j]); ok=v['nr'](p,z-.12); j,p=j[ok],p[ok]; h16=(p/16).astype('f4'); n=len(p); wd=4096; m=int(np.ceil(n/wd))*wd; e=lambda im,x,y,ip: cv2.remap(im,np.pad(x,(0,m-n)).reshape(-1,wd).astype('f4'),np.pad(y,(0,m-n)).reshape(-1,wd).astype('f4'),ip,borderMode=cv2.BORDER_REPLICATE).reshape(m,-1)[:n]
            sh=e(v['g'],h16[:,0],h16[:,1],1); p=p+sh; q=e(v['alb'],p[:,0],p[:,1],cv2.INTER_CUBIC); iw=st(q[:,3],.5,.95); ww=(a[j]*iw)**5; o[j]+=q[:,:3]*ww[:,None]; tot[j]+=ww; cov[j]=np.maximum(cov[j],a[j]*iw)
        o/=np.maximum(tot,1e-12)[:,None]; o[:,2]=np.minimum(o[:,2],o[:,:2].mean(1)*1.01); o[:,1]=np.minimum(o[:,1],o[:,0]*1.02+.01); o[:,2]=np.where(o.min(1)>.28,np.maximum(o[:,2],.93*o[:,1]),o[:,2]); return np.clip(o,0,1.3),cov # no blue or green light from water and trees
