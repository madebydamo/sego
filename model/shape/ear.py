# His ears: a thick round base that comes out of the skull, then a curved shell that hangs down. The back edge turns in again toward the neck.
# Writes build/e_pos.f32, e_fv.i32, e_fs.i32 (triangles) and e_uvt.f32 (picture position of each corner). Run it after 30_mesh.js.
# The picture has six parts. From top to bottom: outside, inside, round base. Left half: left ear, right half: right ear. In each part x = across, y = from base to tip.
import os,re,sys,numpy as np
H=os.path.dirname(os.path.abspath(__file__))+'/'; B=os.path.normpath(H+'../build')+'/'
def rows(): t=open(H+'../src/head_shape.js').read(); t=t[t.index('export const EAR = ['):]; return np.array([[float(q) for q in r.split(',')] for r in re.findall(r'\[([^\[\]]+)\]',t)[:10]])
def table(y,t): # the same smooth curve as table() in src/geo.js
    n=len(y); d=np.diff(y,axis=0); g=np.zeros_like(y); g[0],g[-1]=d[0],d[-1]; a,b=d[:-1],d[1:]; m=a*b>0; g[1:-1][m]=(2*a*b/np.where(m,a+b,1))[m]; i=np.clip(t.astype(int),0,n-2); s=(t-i)[:,None]; return y[i]*(1+2*s)*(1-s)**2+g[i]*s*(1-s)**2+y[i+1]*s*s*(3-2*s)+g[i+1]*s*s*(s-1)
def nrm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def at(t,*p): # smooth curve through the points
    from scipy.interpolate import PchipInterpolator as C; from scipy.ndimage import gaussian_filter1d as g; k=tuple(p)
    if k not in _c: x=np.linspace(0,9,451); y=C(*zip(*p))(x); _c[k]=(x,g(y,14,mode='nearest'))
    return np.interp(t,*_c[k])
_c={}
NT,NO=66,52  # rows from base to tip, points across the outside
T_=9*(np.linspace(0,1,NT)**1.12)
# along the ear (0 = in the skull, 3 = fold, 9 = tip), in cm
RET =lambda t:at(t,(0,0),(1.4,.5),(2.4,1.5),(3.4,2.7),(4.4,3.5),(5.6,3.6),(7.,2.7),(8.2,1.2),(9,.1))   # how wide the part is that turns in toward the neck
RAD =lambda t:at(t,(0,.4),(1.6,.6),(3.,.85),(4.5,1.0),(6.,1.0),(8.,.55),(9,.15))               # radius of that turn
TURN=lambda t:np.radians(at(t,(0,25),(1.4,60),(2.6,100),(3.6,118),(5.,124),(6.8,118),(8.2,92),(9,40)))
THIN=lambda t:at(t,(0,2.1),(.8,2.35),(1.5,2.15),(2.2,1.60),(2.9,.98),(3.7,.50),(4.8,.30),(7,.24),(9,.10))  # half thickness on the inner side: the base is a round cone
THO =lambda t:at(t,(0,.85),(1.,.74),(2.,.58),(3.,.42),(4.5,.30),(7,.24),(9,.10))                   # and on the outer side
BUL =lambda t:at(t,(0,.0),(2.,.14),(4.,.42),(6.5,.42),(8.5,.12),(9,0))                             # outward curve of the shell
PW  =lambda t:at(t,(0,2.0),(2.2,2.1),(3.4,3.2),(5,5.5),(9,5.))                                     # 2 = round section, 6 = flat with round edges
def ori(P,T): q=P-P[T].mean((0,1)); return np.sign((np.cross(q[T[:,0]],q[T[:,1]])*q[T[:,2]]).sum())
def build():
    q=table(rows(),T_); F,K,cu=q[:,:3],q[:,3:6],q[:,7:8]; Pm=(F+K)/2; P2=table(rows(),np.clip(T_+.1,0,9)); P1=table(rows(),np.clip(T_-.1,0,9)); ax=nrm((P2[:,:3]+P2[:,3:6]-P1[:,:3]-P1[:,3:6])/2)
    d=F-K; u=nrm(d-ax*(d*ax).sum(1,keepdims=True)); v=nrm(np.cross(u,ax)); F,K=F-v*cu,K-v*cu
    from scipy.ndimage import gaussian_filter1d as g1; sm=lambda y:g1(y,3.2,axis=0,mode='nearest'); w=np.clip(T_-1,0,1)[:,None]*np.clip((8.8-T_)/.8,0,1)[:,None]; F,K,v=F*(1-w)+sm(F)*w,K*(1-w)+sm(K)*w,nrm(sm(sm(v))); e=nrm(K-F); L0=np.linalg.norm(K-F,axis=1); N_=[] # v points to the inside
    out=np.zeros((NT,NO,3)); inn=np.zeros((NT,NO,3)); par=np.zeros((NT,NO)); back=np.zeros((NT,NO)); sr=np.zeros(NT)
    for i,t in enumerate(T_):
        r,ph,rt=RAD(t),TURN(t),RET(t); f0=L0[i]-r; m=400; La=r*ph; S=np.linspace(0,f0+La+rt,m); x=np.zeros(m); y=np.zeros(m) # x along the chord, y to the inside
        a=S<=f0; x[a]=S[a]; y[a]=-BUL(t)*4*(S[a]/f0)*(1-S[a]/f0); b=(S>f0)&(S<=f0+La); w=(S[b]-f0)/r; x[b]=f0+r*np.sin(w); y[b]=r*(1-np.cos(w)); c=S>f0+La; x[c]=f0+r*np.sin(ph)+np.cos(ph)*(S[c]-f0-La); y[c]=r*(1-np.cos(ph))+np.sin(ph)*(S[c]-f0-La)
        k=np.ones(41)/41; pad=lambda g:np.r_[2*g[0]-g[20:0:-1],g,2*g[-1]-g[-2:-22:-1]]; x,y=np.convolve(pad(x),k,'valid'),np.convolve(pad(y),k,'valid'); S=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]
        z=np.linspace(-1,1,NO); s=.5+.5*np.sign(z)*(1-(1-np.abs(z))**1.5); X,Y=np.interp(s*S[-1],S,x),np.interp(s*S[-1],S,y); g=np.gradient(np.c_[x,y],axis=0); G=nrm(np.c_[np.interp(s*S[-1],S,g[:,0]),np.interp(s*S[-1],S,g[:,1])]); nx,ny=-G[:,1],G[:,0] # to the inside
        c=np.maximum(1-np.abs(2*s-1)**PW(t),0)**(1/PW(t)); rim=1+.30*np.exp(-((s-.93)/.06)**2)*np.clip((t-3)/1.5,0,1)*np.clip((8.6-t)/1.5,0,1)+.22*np.exp(-((s-.06)/.05)**2)*np.clip((t-2.5)/1.5,0,1)*np.clip((8.6-t)/1.5,0,1)
        C=F[i]+e[i]*X[:,None]+v[i]*Y[:,None]; n=e[i]*nx[:,None]+v[i]*ny[:,None]; out[i]=C-n*(THO(t)*c*rim)[:,None]; inn[i]=C+n*(THIN(t)*c*rim)[:,None]; par[i]=s; sr[i]=f0/(f0+La+rt)
    V=np.concatenate([out,inn[:,1:-1]],1); M=V.shape[1]; idx=np.arange(NT*M).reshape(NT,M); loop=np.r_[np.arange(NO),np.arange(M-1,NO-1,-1)] # outside from front to back, inside from back to front
    s_in=par[:,1:-1]; tri=[];uvc=[]; tv=np.linspace(0,1,NT)
    def uv(side,s,t): return (.02+.46*s,(.60,.20,.02)[side]+(.38,.38,.16)[side]*(1-t)) # 0 outside, 1 inside, 2 round base
    ns=len(loop); 
    for i in range(NT-1):
        for k in range(ns):
            a,b=loop[k],loop[(k+1)%ns]; side=0 if k<NO-1 else 1; S_=lambda r,j:par[r,j] if j<NO else s_in[r,j-NO]
            q=[(i,a),(i,b),(i+1,b),(i+1,a)]; 
            for tr in ((0,1,2),(0,2,3)): tri.append([idx[q[j][0],q[j][1]] for j in tr]); uvc.append([uv(side,S_(*q[j]),tv[q[j][0]]) for j in tr])
    P=V.reshape(-1,3)
    A=np.array([[3.5,1.1,5.4],[4.9,.75,6.2],[6.5,.55,6.75],[7.7,.35,6.65],[8.6,.2,5.9],[9.0,.15,5.1]]); Rr=np.array([[1.1,1.0],[2.75,2.25],[2.2,1.62],[1.65,1.15],[.95,.68],[.25,.2]]); m=22; nk=36; tt=np.linspace(0,5,m); A,Rr=[np.stack([at(tt*1.8,*[(k*1.8,y) for k,y in enumerate(c)]) for c in Z.T],1) for Z in (A,Rr)] # the round base: a cone under the fold
    ax=nrm(np.gradient(A,axis=0)); ua=nrm(np.array([[0,1.,0]])-ax*ax[:,1:2]); va=np.cross(ax,ua); th=2*np.pi*np.arange(nk)/nk; o0=len(P); P=np.r_[P,(A[:,None]+ua[:,None]*(np.cos(th)[None,:,None]*Rr[:,:1,None])+va[:,None]*(np.sin(th)[None,:,None]*Rr[:,1:,None])).reshape(-1,3)]
    for i in range(m-1): # it has its own part of the picture
        for k in range(nk):
            k2=(k+1)%nk; w_=lambda j:nk if j==0 and k==nk-1 else j; sc=lambda j:j/nk; q=[(i,k),(i,k2),(i+1,k2),(i+1,k)]
            for tr in ((0,1,2),(0,2,3)): tri.append([o0+q[j][0]*nk+q[j][1] for j in tr]); uvc.append([uv(2,sc(w_(q[j][1])),q[j][0]/(m-1)) for j in tr])
    flip=len(tri)-2*(m-1)*nk
    for r in (0,NT-1): # close both ends
        c=len(P); P=np.r_[P,V[r].mean(0,keepdims=True)]
        for k in range(ns): a,b=loop[k],loop[(k+1)%ns]; w=(c,b,a) if r==0 else (c,a,b); tri.append([c if j==c else idx[r,j] for j in w]); uvc.append([uv(0,.5,tv[r])]*3)
    tri,uvc=np.array(tri),np.array(uvc); c=slice(flip,flip+2*(m-1)*nk); tri[c]=tri[c][:,::-1] if ori(P,tri[c])*ori(P,np.r_[tri[:flip],tri[flip+2*(m-1)*nk:]])<0 else tri[c]; return P,tri,uvc,sr
def world(p): a,b=p[:,1],p[:,2]; c,s=np.cos(np.radians(18)),np.sin(np.radians(18)); return np.c_[p[:,0],31.8+a*c+b*s,65.2-a*s+b*c]/100
if __name__=='__main__':
    P,T,U,sr=build(); W=world(P); vol=(np.cross(W[T[:,0]],W[T[:,1]])*W[T[:,2]]).sum()/6*1e6; f=np.array([1.,-1,1]) # model files hold x, -f, z: this mirrors the volume sign
    if vol>0: T=T[:,::-1]; U=U[:,::-1]
    R=W*[-1,1,1]; UR=U+[.5,0]; pos=np.r_[W,R]*f; tri=np.r_[T,T[:,::-1]+len(W)]; uvt=np.r_[U,UR[:,::-1]]
    pos.astype('f4').tofile(B+'e_pos.f32'); tri.astype('i4').tofile(B+'e_fv.i32'); np.full(len(tri),3,'i4').tofile(B+'e_fs.i32'); uvt.astype('f4').tofile(B+'e_uvt.f32'); np.save(B+'e_turn.npy',np.c_[T_/9,sr]); print('one ear: %d points, %d triangles'%(len(W),len(T)))
