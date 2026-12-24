# corrects the rest shape: where the outline of the posed model and the outline of the dog in a photo differ, the skin moves along its normal. One smooth correction for all photos, the same left and right.
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from slide import *; import cv2,json; from scipy.ndimage import distance_transform_edt as edt
PH=json.load(open(Dv+'../pose/photos.json')); BPs=None
def project(ph,x): Xc=x@np.array(ph['R']).T+np.array(ph['t']); return ph['f']*Xc[:,:2]/Xc[:,2:]+np.array(ph['pp']),Xc
def soft(px,Xc,shape,T_=T): # mask of the model in the photo
    m=np.zeros(shape,'u1'); q=np.round(px*8).astype(np.int32); ok=(Xc[T_,2]>.05).all(1); cv2.fillPoly(m,[],1) if 0 else None
    for a in np.array_split(np.flatnonzero(ok),40): 
        for t in q[T_[a]]: cv2.fillConvexPoly(m,t,1,cv2.LINE_8,3)
    return m
def observe(ph,x,mask,maxmm=16,log=''):
    px,Xc=project(ph,x); h,w=mask.shape; mm=soft(px,Xc,mask.shape); n=normals(x)@np.array(ph['R']).T; det=np.linalg.det(np.array(ph['R'])); vd=Xc/np.linalg.norm(Xc,axis=1,keepdims=True); c=(n*vd).sum(1); mpx=ph['f']/Xc[:,2]/1000 # pixels per mm
    sd=edt(mask)-edt(1-mask); sm_=edt(mm)-edt(1-mm); ins=(px[:,0]>3)&(px[:,1]>3)&(px[:,0]<w-4)&(px[:,1]<h-4)&(Xc[:,2]>.05); pi=np.clip(np.round(px).astype(int),0,[w-1,h-1]); rim=ins&(np.abs(c)<.22)&(np.abs(sm_[pi[:,1],pi[:,0]])<np.maximum(1.6,.9*mpx)); i=np.flatnonzero(rim); m=n[i,:2]; ln=np.linalg.norm(m,axis=1); m=m/ln[:,None]; gy,gx=np.gradient(cv2.GaussianBlur(sd.astype('f4'),(0,0),1.5)); ts=np.linspace(-maxmm,maxmm,65); q=px[i][:,None]+m[:,None]*(ts[None,:,None]*mpx[i][:,None,None]); s=cv2.remap(sd.astype('f4'),q[:,:,0].astype('f4'),q[:,:,1].astype('f4'),cv2.INTER_LINEAR,borderValue=-99); cr=(s[:,:-1]>0)&(s[:,1:]<=0); t0=np.where(cr,np.abs(ts[:-1]+.25),99); k=t0.argmin(1); ok=t0[np.arange(len(i)),k]<99; a=np.arange(len(i)); fr=s[a,k]/np.maximum(s[a,k]-s[a,k+1],1e-6); d=ts[k]+fr*(ts[1]-ts[0]); qq=px[i]+m*(d*mpx[i])[:,None]; qi=np.clip(np.round(qq).astype(int),0,[w-1,h-1]); g=np.stack([gx[qi[:,1],qi[:,0]],gy[qi[:,1],qi[:,0]]],1); g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6); ok&=((-g*m).sum(1)>.75)&(qi>4).all(1)&(qi[:,0]<w-5)&(qi[:,1]<h-5); return i[ok],d[ok]/np.maximum(ln[ok],.6),mm
def box(m,b): 
    for x0,y0,x1,y1 in b or []: m[int(max(y0,0)):int(y1),int(max(x0,0)):int(x1)]=0
    return m
LEG={'LF':lambda:(v[:,0]>0)&(v[:,1]>.02)&(v[:,2]<.36),'RF':lambda:(v[:,0]<0)&(v[:,1]>.02)&(v[:,2]<.36),'LH':lambda:(v[:,0]>0)&(v[:,1]<-.10)&(v[:,2]<.38),'RH':lambda:(v[:,0]<0)&(v[:,1]<-.10)&(v[:,2]<.38)}
def collect(xs,maxmm=16,show=None):
    I=[];D=[];K=[]
    for k,ph in enumerate(PH):
        mask=(cv2.imread(ph['mask'],0)>127).astype('u1'); i,d,mm=observe(ph,xs[k],mask,maxmm); ok=np.ones(len(i),bool); p,_=project(ph,xs[k][i])
        for x0,y0,x1,y1 in ph.get('ignore') or []: ok&=~((p[:,0]>x0)&(p[:,0]<x1)&(p[:,1]>y0)&(p[:,1]<y1))
        for l in ph.get('weak') or []: ok&=~LEG[l]()[i]
        a,b=hdab_(v[i]); ok&=~((a>-2)&(b>-12)) # the head has its own fit
        tail=(v[i,1]<-.335)&(v[i,2]>.33); ok&=~tail; i,d=i[ok],d[ok]; I.append(i);D.append(d);K.append(np.full(len(i),k))
    return np.concatenate(I),np.concatenate(D),np.concatenate(K)
def hdab_(p): f,z=p[:,1]*100-31.8,p[:,2]*100-65.2; c,s=np.cos(np.radians(18)),np.sin(np.radians(18)); return f*c-z*s,f*s+z*c
class Patches: # about 9000 surface patches for the smooth correction
    def __init__(s,h=.011):
        q=np.floor(v/h).astype(int); _,cl=np.unique(q,axis=0,return_inverse=True); cen=np.stack([np.bincount(cl,v[:,a])/np.bincount(cl) for a in range(3)],1); r=cKDTree(v).query(cen)[1]; s.rep,c2=np.unique(r,return_inverse=True); cl=c2[cl]; n=s.n=len(s.rep); s.cl=cl; e=cl[E0]; e=np.unique(np.sort(e[e[:,0]!=e[:,1]],1),axis=0); p=v[s.rep]; d=np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1); e=e[d<h*2.6]; L=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)); L=(L+L.T).tocsr(); g=np.asarray(L.sum(1)).ravel(); s.L=sp.identity(n)-sp.diags(1/np.maximum(g,1))@L
        s.mir=cKDTree(p).query(p*[-1,1,1])[1]; dd,i=cKDTree(p).query(v,k=8); w=np.maximum(1-dd/np.maximum(dd[:,-1:],1e-9),0)**2+1e-9; s.iw=w/w.sum(1,keepdims=True); s.ii=i
    def solve(s,I,D,W,lam=60.,mu=.02,rounds=8,sig=3.):
        n=s.n; c=s.cl[I]; S=sp.coo_matrix((np.ones(n),(np.arange(n),s.mir)),(n,n)).tocsr(); M=sp.identity(n)-S; B=lam*(s.L.T@s.L)+mu*sp.identity(n)+3*(M.T@M); x=np.zeros(n)
        for r in range(rounds): w=W/(1+((D-x[c])/sig)**2); A=B+sp.diags(np.bincount(c,w,n)); x=sl.spsolve(A.tocsc(),np.bincount(c,w*D,n))
        return x
    def fine(s,x): return (x[s.ii]*s.iw).sum(1)
def clearance(): # how far the skin may go in (mm): 3 mm stay between the bones and the skin
    from vol import bones; BP=bones()[0]; return np.maximum(cKDTree(BP).query(v)[0]*1000-3,0)
def save(f,r=.012,h=.017): # adds the correction f (mm at each skin point) to model/shape/thick.json
    M_=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/shape/'; sys.path.insert(0,M_); import shape as Sh; base=Sh.paws(Sh.warp(Sh.pts(np.fromfile(Sh.RAW+'m_pos.f32','f4').reshape(-1,3).astype(float)))); t=Sh.thick(base)+f; q=np.floor(base/h).astype(int); _,k=np.unique(q,axis=0,return_index=True); k=k[base[k,0]>=0]; sym=.5*(t+t[cKDTree(base).query(base*[-1,1,1])[1]]); a=np.c_[base[k]*1000,sym[k]*10]; o={}
    if os.path.exists(M_+'thick.json'): o=json.load(open(M_+'thick.json'))
    o.update(per_mm=10,r=r,at=np.round(a).astype(int).reshape(-1).tolist()); json.dump(o,open(M_+'thick.json','w'),separators=(',',':')); print('thick.json:',len(k),'anchors')
REG={'forearm':lambda:(v[:,1]>.03)&(v[:,2]<.30)&(v[:,2]>.14),'elbow':lambda:(v[:,1]>.03)&(v[:,1]<.2)&(v[:,2]<.36)&(v[:,2]>.30),'fore paw':lambda:(v[:,1]>.03)&(v[:,2]<.06),'metacarpus':lambda:(v[:,1]>.03)&(v[:,2]<.13)&(v[:,2]>.06),'gaskin':lambda:(v[:,1]<-.12)&(v[:,2]<.32)&(v[:,2]>.18),'hock':lambda:(v[:,1]<-.12)&(v[:,2]<.18)&(v[:,2]>.12),'metatarsus':lambda:(v[:,1]<-.12)&(v[:,2]<.12)&(v[:,2]>.05),'hind paw':lambda:(v[:,1]<-.12)&(v[:,2]<.05),'thigh':lambda:(v[:,1]<-.12)&(v[:,2]<.46)&(v[:,2]>.32),'belly':lambda:(v[:,1]<.0)&(v[:,1]>-.15)&(v[:,2]<.42)&(v[:,2]>.33)&(np.abs(v[:,0])<.05),'chest low':lambda:(v[:,1]<.2)&(v[:,1]>.0)&(v[:,2]<.36)&(np.abs(v[:,0])<.04),'back':lambda:(v[:,2]>.55)&(v[:,1]<.15),'neck':lambda:(v[:,1]>.2)&(v[:,2]>.45)}
if __name__=='__main__': # outline.py <skins.npy> [save]
    xs=np.load(sys.argv[1]).astype(float); I,D,K=collect(xs); P=Patches(); W=1/np.maximum(np.bincount(K)[K]/800,.3); f=P.fine(P.solve(I,D,W)); f=np.clip(f,-np.minimum(clearance(),14),12); rms=lambda e:np.sqrt(np.median(e**2)/.455)
    print('outline points',len(I),'difference mm (robust rms) %.1f, after the correction %.1f; correction %.1f..%.1f'%(rms(D),rms(D-f[I]),f.min(),f.max())); print('per photo',' '.join('%s %.1f>%.1f'%(ph['name'],rms(D[K==k]),rms((D-f[I])[K==k])) for k,ph in enumerate(PH)))
    for q,m in REG.items():
        m=m(); j=m[I]; print('  %-11s photos %2d  measured median %5.1f  correction %5.1f'%(q,len(np.unique(K[j])),np.median(D[j]) if j.any() else 0,np.median(f[m])))
    if 'save' in sys.argv: save(f)
