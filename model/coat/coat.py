# Moves every spot from the photos to the skin. Usage: coat.py REFDIR SILDIR OUTDIR SIZE [face]
# With "face" it only paints the head and the ears again, on the coat.png and the saved texels of the last full run (fast).
# With "ears" it only paints the ears (faster still).
import sys,os,json,numpy as np,cv2; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ras import *; from marks import Z,ab,scrotum,patches,rag3,earcoat; from face import Face,toHead,leather,lipdist,srgb,lin,EYE,smoother; from scipy import ndimage as ndi
REF,SIL,OUT,SZ=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]); ONLY=len(sys.argv)>5
def meshes():
    d,T,L=load(); q=B+'paint_pos.f32'; d=np.fromfile(q,'f4').reshape(-1,3)*[1.,-1.,1.] if os.path.exists(q) else d; uv=np.fromfile(B+'m_uv.f32','f4').reshape(-1,2)[L]; # paint_pos: the body before the fit, shifted so that the spots come where the photos show them (shape/spots.py)
    de,Te,Le=load('e'); return d*100,T,uv,de*100,Te
d,T,uv,de,Te=meshes(); N=vnormals(d,T); Ne=vnormals(de,Te); Ne=smoother(Te,len(de),10)(Ne); Ne/=np.maximum(np.linalg.norm(Ne,axis=1,keepdims=True),1e-9); AX={'left':(0,1),'right':(0,-1),'top':(2,1),'front':(1,1),'back':(1,-1)}
VA={'left':(1,2),'right':(1,2),'top':(0,1),'front':(0,2),'back':(0,2)}
PX=.12; EXT=(-90,60,-1,76)
def depth(view,D,F): 
    e={'left':(-60,95,-1,76),'right':(-95,60,-1,76),'top':(-20,20,-95,60),'front':(-20,20,-1,76),'back':(-20,20,-1,76)}[view]; dep,fid,bc=raster(D,F,view,e,PX); return dep,fid,bc,e
side=lambda F,D,s: F[(D[F].mean(1)[:,0]*s>0)]
DC={}; import time; T0=time.time(); tick=lambda m:print(f'{time.time()-T0:.1f}s',m,flush=True)
def dget(view,s=0,ear=0):
    k=(view,s,ear)
    if k not in DC: D,F=(de,Te) if ear else (d,T); DC[k]=depth(view,D,side(F,D,s) if s else F)
    return DC[k]
def look(dc,view,P):
    dep,fid,bc,e=dc; h,hs,v,z,zs=VIEW[view]; i=np.clip(((P[:,h]*hs-e[0])/PX).astype(int),0,dep.shape[1]-1); j=np.clip(((e[3]-P[:,v])/PX).astype(int),0,dep.shape[0]-1); return dep[j,i],P[:,z]*zs
def surf(view,u,v): # 3D point on the skin for a side-view position
    dep,fid,bc,e=dget(view); h,hs,va,z,zs=VIEW[view]; i=int((u*hs-e[0])/PX); j=int((e[3]-v)/PX); r=6; w=dep[max(0,j-r):j+r+1,max(0,i-r):i+r+1]; w=w[w>-1e8]
    p=np.zeros(3); p[h]=u; p[va]=v; p[z]=np.median(w)*zs; return p
def tps(src,dst,lam=.02):
    src=np.asarray(src,float); dst=np.asarray(dst,float); m=src.mean(0); s=src.std(); a=(src-m)/s; r=((a[:,None]-a[None])**2).sum(2); K=r*np.log(r+1e-12)*.5; n=len(a); Q=np.c_[np.ones(n),a]
    A=np.block([[K+lam*np.eye(n)*.05,Q],[Q.T,np.zeros((3,3))]]); w=np.linalg.solve(A,np.r_[dst,np.zeros((3,2))])
    def f(p):
        p=(np.asarray(p,float)-m)/s; o=np.zeros((len(p),2))
        for k in range(0,len(p),200000): q=p[k:k+200000]; r=((q[:,None]-a[None])**2).sum(2); o[k:k+200000]=(r*np.log(r+1e-12)*.5)@w[:n]+np.c_[np.ones(len(q)),q]@w[n:]
        return o
    return f
def gridded(f,h=.5,lo=(-100,-5),hi=(100,80)): # the warp is smooth, so a 5 mm grid with cubic look-up is exact enough
    X,Y=np.meshgrid(np.arange(lo[0],hi[0],h),np.arange(lo[1],hi[1],h)); g=f(np.c_[X.ravel(),Y.ravel()]).reshape(X.shape+(2,)).astype('f4')
    def e(p):
        p=np.asarray(p,'f4'); n=len(p); w=4096; k=int(np.ceil(n/w))*w; q=np.zeros((k,2),'f4'); q[:n]=(p-np.array(lo,'f4'))/h; return cv2.remap(g,q[:,0].reshape(-1,w),q[:,1].reshape(-1,w),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).reshape(-1,2)[:n].astype(float)
    return e
INV={}
def setup(k):
    z=Z[k]; S_,D_=[],[]
    for p,m in z['m']:
        if isinstance(m,str):
            t,q=m.split(':'); q=[tuple(map(float,q.split(',')))]; pk={'L':'L_side','R':'R_side','RU':'R_up','HL':'H_left'}[t]; u=INV[pk](q)[0]; P=surf(Z[pk]['view'],*u); m=P[list(VA[z['view']])]
        S_.append(m); D_.append(p)
    fe=tps(S_,D_); lo,hi=((-22,-100),(22,62)) if z['view']=='top' else ((-22,-3),(22,78)) if z['view'] in('front','back') else ((-97,-3),(62,78)); z['f']=gridded(fe,.5,lo,hi); INV[k]=tps(D_,S_)
    e=z['f'](S_)-np.array(D_); z['err']=np.abs(e).max()
def mask(k):
    z=Z[k]; im=cv2.imread(f"{REF}/{z['img']}.jpg"); H,W=im.shape[:2]; g=cv2.GaussianBlur(cv2.cvtColor(im,6),(0,0),1.2).astype('f4'); ok=np.zeros((H,W),'u1')
    if 'poly' in z: cv2.fillPoly(ok,[np.array(z['poly'],'i4')],1)
    elif z.get('sil'): ok=(cv2.imread(f"{SIL}/{z['img']}_sil.png",0)>0).astype('u1')
    else: cv2.fillPoly(ok,[np.array([p for p,_ in z['m']],'i4')],1)
    if z.get('sil') and 'poly' in z: pass
    for e in z.get('ex',[]): cv2.fillPoly(ok,[np.array(e,'i4')],0)
    w=np.where(ok>0,g,0); kz=int(9/z['mm']*2)|1; q=max(1,kz//9); s=cv2.resize(w,(W//q,H//q),interpolation=cv2.INTER_AREA); o=cv2.resize(ok.astype('f4'),(W//q,H//q),interpolation=cv2.INTER_AREA)
    loc=ndi.percentile_filter(np.where(o>.6,s,0),88,size=max(3,kz//q)); loc=np.maximum(loc,cv2.dilate(np.where(o>.6,s,0),np.ones((5,5)))*.0+loc); loc=cv2.GaussianBlur(cv2.resize(loc.astype('f4'),(W,H)),(0,0),kz/5)
    loc=np.maximum(loc,np.percentile(g[ok>0],70)*z.get('fl',.6)); m=((g<loc*z.get('t',.52))&(ok>0)).astype('u1')
    for x,y,a,b in z.get('add',[]): cv2.ellipse(m,(x,y),(a,b),0,0,360,1,-1); cv2.ellipse(ok,(x,y),(a,b),0,0,360,1,-1)
    r=max(1,round(.7/z['mm'])); el=cv2.getStructuringElement(2,(2*r+1,2*r+1)); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,el); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,el) if z.get('shut',1) else m; h_,nh=ndi.label((m==0)); ha=ndi.sum(m==0,h_,range(1,nh+1))*(z['mm']/10)**2; m[np.isin(h_,np.where(ha<z.get('hole',.8))[0]+1)]=1
    lab,n=ndi.label(m); ar=ndi.sum(m,lab,range(1,n+1))*(z['mm']/10)**2; ed=ndi.maximum(ndi.distance_transform_edt(m),lab,range(1,n+1))*z['mm']/10; rim=ndi.binary_dilation(ok==0,iterations=3); tch=ndi.sum(rim,lab,range(1,n+1))>0; bad=np.where((ar<.03)|(tch&(ed<.3)))[0]+1; m[np.isin(lab,bad)]=0; lab[np.isin(lab,bad)]=0; z.update(im=im,ok=ok,m=m,lab=lab,g=g,loc=loc)
# ---- colour: warm white, hairs along the coat direction, pink skin where the coat is thin, dark leather on nose and pads
rng=np.random.default_rng(7)
def vnoise(q):
    i=np.floor(q).astype(np.int64); f=(q-i).astype('f4'); f=f*f*(3-2*f); o=np.zeros(len(q),'f4')
    for c in range(8):
        b=np.array([c&1,c>>1&1,c>>2&1]); k=i+b; h=(k[:,0]*73856093^k[:,1]*19349663^k[:,2]*83492791)&0xffffffff; h=(h*2654435761&0xffffffff)/4294967296.; w=np.prod(np.where(b,f,1-f),1); o+=(h*w).astype('f4')
    return o-.5
def coat_dir(P,a,b):
    head=(a>1)&(b>-8); leg=np.clip((36-P[:,2])/6,0,1); t=np.zeros((len(P),3),'f4'); t[:,1]=-1+.9*leg; t[:,2]=-.35-.8*leg; t[head]=(0,-1,.12); return t/np.linalg.norm(t,axis=1,keepdims=True)
def colour(P,n,s,ear=0):
    a,b=ab(P[:,1],P[:,2]); t=coat_dir(P,a,b); t-=n*(t*n).sum(1,keepdims=True); L=np.linalg.norm(t,axis=1,keepdims=True); t/=np.maximum(L,.15); al=(P*t).sum(1); q=P-t*al[:,None]*.93
    v1=vnoise(q/.055); v2=vnoise(q/.13+31.); v3=vnoise(P/2.2+7.); s_=s; s,dk_=s[:,0],s[:,1]; e=s+v1*.10+v2*.07; k=np.clip((e+.05)/.10,0,1); k=k*k*(3-2*k); near=.75*np.exp(-(s/.2)**2); k=k*(1-near)+np.clip(dk_+v1*.25*(dk_>.02)*(dk_<.98),0,1)*near
    st=lambda x,a_,b_:np.clip((x-a_)/(b_-a_),0,1); f,z,x=P[:,1],P[:,2],np.abs(P[:,0])
    pink=.55*st(-n[:,2],.25,.8)*st(z,31,36)*st(-f,-9,-1)*(1-st(-f,27,31)); med=-n[:,0]*np.sign(P[:,0]); pink=np.maximum(pink,.42*st(med,.3,.8)*st(z,22,34)*(f<-10)); pink=np.maximum(pink,.35*st(med,.3,.8)*st(z,24,32)*(f>5)*(f<18))
    if ear: inn=s_[:,2]; k=k*(1-inn); pink=.04+.52*inn
    k=np.maximum(k,patches(P,v1)*(b>0)*(1-(s_[:,2] if ear else 0)))
    w=np.array([241,237,230.]); c=np.repeat(w[None],len(P),0); c*=(1+v1*.075+v2*.05+v3*.035)[:,None]; c=c*(1-pink[:,None])+np.array([226,182,166.])*pink[:,None]
    dk=np.array([27,25,26.])*(1+v1*.5+v2*.35)[:,None]; c=c*(1-k[:,None])+dk*k[:,None]; pad=(st(-n[:,2],.5,.8)*st(-z,-1.6,-1.)*(not ear))[:,None]; c=c*(1-pad)+np.array([58,48,49.])*(1+v3[:,None]*.5)*pad
    if ear: c=c*(1-s_[:,3:4]*[.62,.70,.72]) # the hollow of the ear is dark
    sc=scrotum(P)[:,None]*(not ear); c=c*(1-sc)+np.array([82,70,72.])*(1+v3*.35+v1*.22+v2*.18)[:,None]*sc # bare dark skin
    return np.clip(c,0,255)
WHITE=lin(np.array([243,239,232.])/255)
def onface(c,P,n,f,w): # his real face over the painted coat; plain colours only where no photo looks: inside the nostrils, the mouth and the eyelids
    h=toHead(P); i=np.where(h[:,1]>-1.5)[0]; h=h[i]; q=c[i]; v=vnoise(P[i]/.07)[:,None]; g=st(h[:,1],5.5,8)[:,None]; q=q*(1-g)+(np.array([240,235,228.])*(1+v*.07))*g
    ld,ab_=lipdist(h); ins=(np.exp(-(ld/.32)**2)*(h[:,1]>12))[:,None]; q=q*(1-ins)+np.array([72,50,50.])*ins; m=((ab_<0)&(ld<1.2)&(n[i,2]>.1)&(h[:,1]>12))[:,None]; q=np.where(m,np.array([120,74,74.]),q)
    al,cv=FACE.sample(h,f[i],w[i]); lu=al.mean(1); sk=st(al[:,0]/np.maximum(al[:,2],.01),1.25,1.6); dp_=.28+.72*st(lu,.05,.33); al=al*(dp_+(1-dp_)*sk)[:,None]; ph=srgb(np.clip(al*WHITE,0,.93))*255; # black hair as deep as on his body; the pink skin stays
    t=st(cv,.04,.18)*st(h[:,1],2.0,5.0)*st(h[:,2],-6.2,-5.4); t=(t*t*(3-2*t))[:,None]; o=q*(1-t)+ph*t
    L=al.mean(1); no=st(leather(h),-.03,.12)[:,None]; de_=np.where((cv>.05)&(L<.17),np.clip(L/.045,.4,2.)**.5,1.)[:,None]; o=o*(1-no)+np.array([30,28,30.])*(1+v*.30)*de_*no # nose: always black leather, with the fine lines of the photo, without its shine
    q3=np.c_[np.abs(h[:,0]),h[:,1:]]; ho=np.full(len(h),9.)
    for A_,B_,rr in [((.98,21.2,1.7),(1.1,19.6,1.76),.50),((1.0,21.,1.48),(1.38,20.78,1.12),.20),((1.38,20.78,1.12),(1.8,20.38,.96),.18),((1.8,20.38,.96),(2.17,19.85,1.08),.17),((2.17,19.85,1.08),(2.4,19.35,1.45),.15)]: A_,D_=np.array(A_),np.array(B_)-np.array(A_); ho=np.minimum(ho,np.linalg.norm(q3-A_-np.clip(((q3-A_)@D_)/(D_@D_),0,1)[:,None]*D_,axis=1)/rr)
    ho=(1-st(ho,.80,1.15))[:,None]; o=o*(1-ho)+np.array([7,6,7.])*ho # inside the nostrils
    e=np.linalg.norm(h-EYE*np.c_[np.sign(h[:,0]),np.ones(len(h)),np.ones(len(h))],axis=1); r_=(1-st(e,1.30,1.44))[:,None]; o=o*(1-r_)+np.array([25,19,18.])*(1+v*.3)*r_; pt=patches(P[i],v[:,0])[:,None]; o=o*(1-pt)+np.array([27,25,26.])*(1+v*.5)*pt; c[i]=o; return c
st=lambda x,a_,b_:np.clip((x-a_)/(b_-a_),0,1)
def fill(img,ok):
    i=ndi.distance_transform_edt(~ok,return_distances=False,return_indices=True); return img[tuple(i)]
def save(y,x,P,n,s,ear,sz,name,tf=None,tw=None):
    im3=np.zeros((sz,sz,3),'u1')+230; ok=np.zeros((sz,sz),bool)
    def part(k): c=colour(P[k].astype('f4'),n[k].astype('f4'),s[k],ear); im3[y[k],x[k]]=np.clip(c if ear else onface(c,P[k],n[k],tf[k],tw[k]),0,255); ok[y[k],x[k]]=1
    list(pool.map(part,np.array_split(np.arange(len(P)),max(1,len(P)//600000))))
    q=2 if sz>2048 else 1; h=ok[::q,::q]; i=ndi.distance_transform_edt(~h,return_distances=False,return_indices=True); yy,xx=np.where(~ok); a,b=i[0][yy//q,xx//q]*q,i[1][yy//q,xx//q]*q; im3[yy,xx]=im3[a,b]; cv2.imwrite(f'{OUT}/{name}.png',im3[...,::-1],[16,1])
if ONLY and sys.argv[5]!='ears':
    from concurrent.futures import ThreadPoolExecutor; pool=ThreadPoolExecutor(3); q=np.load(OUT+'/texels.npz'); y,x,P,n,s,tf,tw=[q[k] for k in ('y','x','P','n','s','tf','tw')]; FACE=Face(REF,d,T,de,Te); tick('cameras'); im3=cv2.imread(OUT+'/coat.png')[...,::-1].copy()
    def part(k): c=colour(P[k].astype('f4'),n[k].astype('f4'),s[k],0); im3[y[k],x[k]]=np.clip(onface(c,P[k],n[k],tf[k],tw[k]),0,255)
    list(pool.map(part,np.array_split(np.arange(len(P)),max(1,len(P)//400000)))); cv2.imwrite(OUT+'/coat.png',im3[...,::-1],[16,1]); tick('face')
for k in ['EarL','EarR'] if ONLY else ['L_side','R_side','H_left','R_up','R_neck','Back','Chest','Rear','LhMed','LfMed','RfMed','EarL','EarR']: setup(k)
from concurrent.futures import ThreadPoolExecutor; pool=ThreadPoolExecutor(6); list(pool.map(mask,[k for k in Z if 'f' in Z[k]]))
tick('masks')
def texels(D,F,UV,NN,sz,full=0):
    q=np.c_[UV.reshape(-1,2),np.zeros(len(UV)*3)]; t=np.arange(len(q)).reshape(-1,3); q3=np.zeros((len(q),3)); q3[:,1]=q[:,0]; q3[:,2]=q[:,1]; dep,fid,bc=raster(q3,t,'right',(0,1,0,1),1/sz*1.0000001); y,x=np.where(fid>=0); f=fid[y,x]; w=bc[y,x][...,None]; P=(D[F[f]]*w).sum(1); n=(NN[F[f]]*w).sum(1); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); return (y,x,P,n,f,w[...,0]) if full else (y,x,P,n)
def sample(k,P,n,ear=0):
    z=Z[k]; v=z['view']; a,b=ab(P[:,1],P[:,2]); reg=np.asarray(z['reg'](P[:,0],P[:,1],P[:,2],a,b),float); ax,s=AX[v]; fc=n[:,ax]*s if not ear else np.ones(len(P)); ok=(reg>.01)&(fc>.05); i=np.where(ok)[0]
    dp,zz=look(dget(v,z.get('side',0),ear),v,P[i]); i=i[(zz>dp-1.2)|(ear>0)]; px=z['f'](P[i][:,list(VA[v])]) if len(i) else np.zeros((0,2)); H,W=z['m'].shape; xi=np.clip(px[:,0].round().astype(int),0,W-1); yi=np.clip(px[:,1].round().astype(int),0,H-1); g=(px[:,0]>=0)&(px[:,0]<W)&(px[:,1]>=0)&(px[:,1]<H)&(z['ok'][yi,xi]>0)
    return i[g],px[g],(fc*reg)[i[g]]
# ---- choose the best photo for every spot
if not ONLY:
    y,x,P,n=texels(d,T,uv,N,1024); area=1.; body=[k for k in Z if not Z[k].get('ear')]; W={}; LB={}
    for k in body:
        i,px,w=sample(k,P,n); W[k]=np.zeros(len(P)); W[k][i]=w*(1.0 if not Z[k].get('med') else .9); LB[k]=np.zeros(len(P),int); q=px.round().astype(int); LB[k][i]=Z[k]['lab'][np.clip(q[:,1],0,Z[k]['m'].shape[0]-1),np.clip(q[:,0],0,Z[k]['m'].shape[1]-1)]
    tick('sampled')
    best=np.max([W[k] for k in body],0); cov=(best>.12).mean(); C=[]
    for k in body:
        for c in np.unique(LB[k])[1:]:
            i=np.where((LB[k]==c)&(W[k]>.62*best))[0]; al=(LB[k]==c).sum()
            if len(i)<4 or len(i)<.12*al or P[i,2].mean()<2.6: continue
            sc=W[k][i].mean()-best[i].mean(); C.append(dict(k=k,c=int(c),n=len(i),sc=float(sc),w=float(W[k][i].mean()),p=P[i].mean(0),i=i))
    keep=[c for c in C if c['sc']>-.16]; keep.sort(key=lambda c:-(c['w']+.15*min(1,c['n']/300))); fin=[]; own=np.zeros(len(P),bool)
    def overlap(c): 
        o=own[c['i']].mean(); return o
    for c in keep: # drop doubles: same spot, second photo
        s=set(); near=[f for f in fin if f['k']!=c['k'] and np.linalg.norm(f['p']-c['p'])<.55*(np.sqrt(f['n'])+np.sqrt(c['n']))*.075+.5]
        if overlap(c)>.35 or any(.35<f['n']/c['n']<3 for f in near): c['drop']=1; continue
        fin.append(c); own[c['i']]=1
for k in ['EarL','EarR'] if ONLY else Z:
    z=Z[k]; ids=[] if ONLY else [c['c'] for c in fin if c['k']==k]; m=np.isin(z['lab'],ids) if ids or not z.get('ear') else z['m']>0; z['sdf']=((ndi.distance_transform_edt(m)-ndi.distance_transform_edt(~m))*z['mm']/10).astype('f4'); z['n']=len(ids)
if not ONLY: print('cover',round(cov,3),'spots',len(C),'keep',len(keep),'final',len(fin),{k:Z[k]['n'] for k in body},{k:round(Z[k]['err'],1) for k in Z})
def calm(P,s,c,r,g=.28,h=.1): # smooths the edges of the spots around one place (cm), where the edges of two photos meet and make teeth
    d=np.linalg.norm(P-np.array(c),axis=1); i=np.where((d<r+3*g)&(P[:,0]*c[0]>0))[0]; q=np.floor((P[i]-P[i].min(0))/h).astype(int)+4; n=q.max(0)+5; o=np.zeros(n); m=np.zeros(n); np.add.at(o,tuple(q.T),np.clip(s[i,0],-.6,.6)); np.add.at(m,tuple(q.T),1); o,m=[ndi.gaussian_filter(a,g/h) for a in (o,m)]; e=o[tuple(q.T)]/np.maximum(m[tuple(q.T)],1e-9)
    w=np.clip((r-d[i])/(.35*r),0,1); w=w*w*(3-2*w); s[i,0]=np.where(w>0,s[i,0]*(1-w)+e*w,s[i,0]); s[i,1]=s[i,1]*(1-w)+np.clip(e/.1+.5,0,1)*w
def sdf(P,n,ks,ear=0):
    o=np.full(len(P),-9.,'f4'); dk=np.zeros(len(P),'f4'); bw=np.zeros(len(P))
    if len(ks)>1:
        for k in ks: i,_,w=sample(k,P,n,ear); bw[i]=np.maximum(bw[i],w)
    for k in ks:
        i,px,w=sample(k,P,n,ear); s=ndi.map_coordinates(Z[k]['sdf'],[px[:,1],px[:,0]],order=1,mode='nearest'); s=np.minimum(s,(w/np.maximum(bw[i],1e-6)-.62+.13*rag3(P[i]))*2.5) if len(ks)>1 else s; s=np.where(w>.06,s,-9); z=Z[k]; up=s>o[i]; o[i]=np.maximum(o[i],s); q=ndi.map_coordinates(z['g']/np.maximum(z['loc'],1),[px[:,1],px[:,0]],order=1,mode='nearest')/z.get('t',.52); dk[i[up]]=1-np.clip((q[up]-.72)/.7,0,1)
    return np.c_[o,dk]
if not ONLY:
    tick('chosen'); y,x,P,n,tf,tw=texels(d,T,uv,N,SZ,1); s=sdf(P,n,body); calm(P,s,(-6.3,27.5,53.6),4.2); FACE=Face(REF,d,T,de,Te); tick('face cameras')
    for q,rad in [((.5,-33.5,52.6),.35),((-.4,-38,48.5),.3),((.6,-43,44.4),.33),((-1.,-36,48.6),.25),((.2,-47.5,41.7),.28),((-.7,-52,40.2),.22)]: # specks on the tail, from the photo of his back
        dq=np.linalg.norm(P-np.array(q),axis=1); j=np.argmin(dq); q_=rad-np.linalg.norm(P-P[j],axis=1); s[:,1]=np.where(q_>s[:,0],np.clip(q_/.1+.5,0,1),s[:,1]); s[:,0]=np.maximum(s[:,0],q_)

    _h=toHead(P)[:,1]>-2; np.savez(OUT+'/texels.npz',y=y[_h].astype('i2'),x=x[_h].astype('i2'),P=P[_h].astype('f4'),n=n[_h].astype('f4'),s=s[_h].astype('f4'),tf=tf[_h].astype('i4'),tw=tw[_h].astype('f4')); save(y,x,P,n,s,0,SZ,'coat',tf,tw); im=np.full((SZ,SZ),-9.,'f4'); im[y,x]=s[:,0]; ok=np.zeros((SZ,SZ),bool); ok[y,x]=1; sm=ndi.grey_dilation(im,size=5); im=np.where(ok,im,sm)
    json.dump([dict(k=c['k'],p=c['p'].round(2).tolist()) for c in fin],open(f'{OUT}/spots.json','w')); tick('coloured')
# ears: flat map by side view. Left ear in the left half (outer, inner), right ear in the right half
es=1024; EB=[de[:,1].min(),de[:,1].max(),de[:,2].min(),de[:,2].max()]
euv=np.fromfile(B+'e_uvt.f32','f4').reshape(-1,3,2).astype(float) # from shape/ear.py
ey,ex,eP,en=texels(de,Te,euv,Ne,es); a_,b_=sdf(eP,en,['EarL'],1),sdf(eP,en,['EarR'],1); esd=np.where((a_[:,:1]>b_[:,:1]),a_,b_); esd=earcoat(ex,ey,es,esd,eP,np.load(B+'e_turn.npy')); save(ey,ex,eP,en,esd,1,es,'ears'); Te.astype('i4').tofile(B+'e_t.i32'); tick('ears')
if ONLY: sys.exit()
# ---- check sheet: model with spots, next to it the warped photo with the model outline
def shade(view,ext,px):
    D=np.r_[d,de]; F=np.r_[T,Te+len(d)]; dep,fid,bc=raster(D,F,view,ext,px); H,W=fid.shape; out=np.full((H,W),60.,'f4'); yy,xx=np.where(fid>=0); f=fid[yy,xx]; w=bc[yy,xx][...,None]; NN=np.r_[N,Ne]; nn=(NN[F[f]]*w).sum(1); PP=(D[F[f]]*w).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; ax,sg=AX[view]; sh=.35+.65*np.abs(nn[:,ax]); e=f>=len(T); ss=np.full(len(f),-9.,'f4'); q=~e
    t=(uv[f[q]]*w[q]).sum(1); ss[q]=im[np.clip(((1-t[:,1])*SZ).astype(int),0,SZ-1),np.clip((t[:,0]*SZ).astype(int),0,SZ-1)]
    if e.any(): ss[e]=np.maximum(sdf(PP[e],nn[e],['EarL'],1)[:,0],sdf(PP[e],nn[e],['EarR'],1)[:,0])
    out[yy,xx]=np.where(ss>0,.16,1.)*sh*245; return out,fid
def warp(k,ext,px):
    z=Z[k]; v=z['view']; h,hs,_,_,_=VIEW[v]; H=int((ext[3]-ext[2])/px); Wd=int((ext[1]-ext[0])/px); X,Y=np.meshgrid(ext[0]+np.arange(Wd)*px,ext[3]-np.arange(H)*px); q=z['f'](np.c_[X.ravel()*hs,Y.ravel()]).astype('f4').reshape(H,Wd,2); im_=z['im'].copy(); c,_=cv2.findContours((z['sdf']>0).astype('u1'),1,2); cv2.drawContours(im_,c,-1,(0,220,0),2); return cv2.remap(im_,q[...,0],q[...,1],1,borderValue=(60,60,60))
def sheet(q):
    v,e,ks,px=q
    a,fid=shade('front' if v=='face' else v,e,px); a=cv2.cvtColor(a.astype('u1'),8); edge=cv2.Canny((fid>=0).astype('u1')*255,50,150); T_=[a]
    for k in ks: b=warp(k,e,px)[:a.shape[0],:a.shape[1]]; b[edge>0]=(0,0,255); T_.append(b)
    cv2.imwrite(f'{OUT}/chk_{v}.jpg',np.vstack(T_[:3]) if v in('left','right') else np.hstack(T_),[1,88])
list(pool.map(sheet,[('left',(-55,34,0,76),['L_side','H_left'],.075),('right',(-34,55,0,76),['R_neck','R_up'],.075),('top',(-13,13,-34,36),['Back'],.06),('front',(-13,13,0,76),['Chest'],.06),('back',(-13,13,0,62),['Rear'],.06)])); tick('sheets')
