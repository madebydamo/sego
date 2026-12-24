# the lower legs with the paws: a body of their own with small cells (3 mm). Wrist, hock and toes bend there, and the pads stay flat on the ground.
# paw.py grid | pick <pose sets> | sim <k> <n> | learn      ->  build/soft/paw.npz, which skins.py uses. Only the left legs are simulated: the right ones are their mirror image.
import os,sys,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from solve import *; from vol import *; from feat import rotvec,ix; R_=json.load(open(B+'rig.json')); HD=np.array([r['head'] for r in R_])[:,[0,2,1]]; NM=[r['name'] for r in R_]
LEG={'F':dict(up='Radius_L',jt='Carpus_L',mt='Metacarpus_L',toe='FD3P1_L',top=.205),'H':dict(up='Tibia_L',jt='Metatarsus_L',mt='Metatarsus_L',toe='HD3P1_L',top=.225)}; FT=lambda q:[(LEG[q]['up'],LEG[q]['mt'],(1,.6,.6)),(LEG[q]['mt'],LEG[q]['toe'],(1,.6,.6)),(LEG[q]['toe'],q+'D3P3_L',(1,.5,.5))]
SW=np.array([ix[n[:-1]+('R' if n[-1]=='L' else 'L')] if n[-2:] in('_L','_R') else i for i,n in enumerate(NM)])
def mirror(W,P): return (W*[1,-1,-1,1])[...,SW,:],(P*[-1,1,1])[...,SW,:] # the pose of the right leg as a left leg
def feat(q,W): return np.concatenate([rotvec(W[:,ix[a]],W[:,ix[b]])*np.array(s) for a,b,s in FT(q)],1)
def region(q,v): f0=HD[ix[LEG[q]['toe']],2]; return (v[:,0]>.02)&(v[:,2]<LEG[q]['top'])&(np.abs(v[:,1]-f0+.012)<(.075 if q=='F' else .090))
def grid(q,H=.003,sub=3):
    v,T,_=load(); m=v*[-1,1,1]; hs=H/sub; a=region(q,v); b=region(q,m); w=np.r_[v[a],m[b]]; o=w.min(0)-2.5*H; nc=np.ceil((w.max(0)-o)/H).astype(int)+3; G,_=inside(v,T,o+hs/2,hs,tuple(nc*sub)); fill=G.reshape(nc[0],sub,nc[1],sub,nc[2],sub).mean((1,3,5)); fill[:,:,o[2]+H*np.arange(nc[2])>LEG[q]['top']]=0; use=fill>.4; ci=np.floor((w-o)/H).astype(int); use[tuple(ci.T)]=1; C=np.argwhere(use)
    nn=nc+1; off=np.array([[i,j,k] for i in(0,1) for j in(0,1) for k in(0,1)]); N8=C[:,None]+off[None]; un,inv=np.unique(N8@np.array([nn[1]*nn[2],nn[2],1]),return_inverse=True); cell=inv.reshape(-1,8); X=o+np.stack(np.unravel_index(un,nn),-1)*H; E=np.concatenate([cell[:,[a_,b_]] for a_ in range(8) for b_ in range(a_+1,8)]); lab=sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(len(X),)*2),directed=False)[1]
    BP,bj,bw=bones(); own=np.array([n.endswith('_L') for n in NM])[bj]; d,i=cKDTree(BP[own]).query(X); bone=bj[own][i]; fx=d<.0021; J=np.zeros((len(X),4),int); W=np.zeros((len(X),4)); W[:,0]=1; J[:,0]=bone
    up=X[:,2]>LEG[q]['top']-.022; J[up,0]=ix[LEG[q]['up']]; fx|=up; t=HD[ix[LEG[q]['toe']]]; c=np.array([HD[[ix[f'{q}D{k}P1_L'] for k in(3,4)],0].mean(),t[2]-.001,.0125]); pad=((X-c)/[.0125,.0095,.0068]); pad=(pad**2).sum(1)<1; J[pad,0]=ix[LEG[q]['toe']]; fx|=pad; free=np.bincount(lab,fx)[lab]==0; fx|=free # the core of the big pad goes with the toes: so it stays flat on the ground while the leg turns over it
    cid=np.full(nc,-1); cid[tuple(C.T)]=np.arange(len(C)); u=(w-o)/H-ci; vw=np.stack([(u[:,0] if a_ else 1-u[:,0])*(u[:,1] if b_ else 1-u[:,1])*(u[:,2] if c_ else 1-u[:,2]) for a_,b_,c_ in off],1); k=np.clip(fill[tuple(C.T)]*1.15,.12,1); cm=X[cell].mean(1); jh=np.array([r['head'] for r in R_])[ix[LEG[q]['jt']]]; k*=np.where((np.abs(cm[:,2]-jh[2])<.018)&((cm[:,1]<jh[1]) if q=='F' else (cm[:,1]>jh[1])),.6,1)
    np.savez(D+f'paw_{q}.npz',X=X,cell=cell,k=k,fx=fx,J=J,W=W,vi=np.r_[np.flatnonzero(a),np.flatnonzero(b)],nl=a.sum(),vc=cid[tuple(ci.T)],vw=vw,H=H,HD=np.array([r['head'] for r in R_])); print(q,'cells',len(C),'nodes',len(X),'on bones',fx.sum(),'skin points',a.sum(),b.sum()); Bd=Body(grid=f'paw_{q}.npz'); J,W=Bd.harmonic(); np.savez(D+f'paw_{q}h.npz',J=J,W=W)
def body(q): b=Body(grid=f'paw_{q}.npz'); h=np.load(D+f'paw_{q}h.npz'); b.JH,b.WH=h['J'],h['W']; r0=np.zeros((NB,4)); r0[:,3]=1; b.sides((r0,HD),((LEG[q]['up'][:-1],LEG[q]['mt'][:-1],LEG[q]['toe'][:-1],(('Carpus_',) if q=='F' else ()),.0),) if q=='F' else (),'L'); return b
if __name__=='__main__':
    c=sys.argv[1]; t=time.time()
    if c=='grid': grid('F'); grid('H')
    if c=='pick': # farthest-point rule over all poses, of both sides
        for q in 'FH':
            Z=[loadposes(D+s+'.f64') for s in sys.argv[2:]]; W=np.concatenate([z[0] for z in Z]); P=np.concatenate([z[1] for z in Z]); a,b=mirror(W,P); W,P=np.r_[W,a],np.r_[P,b]; F=feat(q,W); r0=np.zeros((1,NB,4)); r0[:,:,3]=1; i=[]; d=np.linalg.norm(F-feat(q,r0),axis=1); n=72
            while len(i)<n: i.append(int(d.argmax())); d=np.minimum(d,np.linalg.norm(F-F[i[-1]],axis=1))
            np.concatenate([np.r_[r0,W[i]],np.r_[HD[None],P[i]]],2).tofile(D+f'paw_{q}.f64'); print(q,'of',len(F),'poses, largest distance left %.3f'%d.max(),'wrist or hock deg',np.degrees(F[:,0].min()).round(),np.degrees(F[:,0].max()).round(),'toes',np.degrees(F[:,3].min()).round(),np.degrees(F[:,3].max()).round())
    if c=='sim':
        k,n=int(sys.argv[2]),int(sys.argv[3])
        for q in 'FH':
            W,P=loadposes(D+f'paw_{q}.f64'); b=body(q); O=D+'out_paw'+q; os.makedirs(O,exist_ok=True)
            for i in range(k,len(W),n): x=b.solve(W[i],P[i]+[0,1,0],None,60,tol=1.5e-4,touch=True); np.save(f'{O}/{i:03d}.npy',(b.skin(x)-[0,1,0]).astype('f4')) # one metre above the floor: no contact with it
        print('paws',k,'%.0f s'%(time.time()-t))
    if c=='learn':
        o={}
        for q in 'FH':
            W,P=loadposes(D+f'paw_{q}.f64'); g=np.load(D+f'paw_{q}.npz'); h=np.load(D+f'paw_{q}h.npz'); C=g['cell'][g['vc']]; Z=np.zeros((len(g['vi']),NB)); [np.add.at(Z,(np.arange(len(Z)),h['J'][C[:,a],b]),g['vw'][:,a]*h['W'][C[:,a],b]) for a in range(8) for b in range(8)]; J=np.argsort(-Z,1)[:,:8]; w=np.take_along_axis(Z,J,1); w/=w.sum(1,keepdims=True); v,_,_=load(); p=np.r_[v[g['vi'][:g['nl']]],v[g['vi'][g['nl']:]]*[-1,1,1]][:,[0,2,1]]; Y=np.zeros((len(W),len(p),3)); F=feat(q,W)
            for i in range(len(W)): Rm=qmat(W[i]); M=np.einsum('nk,nkij->nij',w,Rm[J]); x=sum(w[:,k,None]*(np.einsum('nij,nj->ni',Rm[J[:,k]],p-HD[J[:,k]])+P[i][J[:,k]]) for k in range(8)); Y[i]=np.linalg.solve(np.einsum('nki,nkj->nij',M,M)+.01*np.eye(3),np.einsum('nki,nk->ni',M,np.load(f'{D}out_paw{q}/{i:03d}.npy')-x)[:,:,None])[:,:,0]
            H=lambda A,C_:np.concatenate([np.ones((len(A),1)),A,-np.sqrt(((A[:,None]-C_[None])**2).sum(2)+1e-4)],1); d=F.shape[1]; Q=H(F,F); n=len(F); L=lambda s:np.linalg.solve(np.block([[Q[np.ix_(s,1+d+s)]+.01*np.eye(len(s)),Q[s][:,:1+d]],[Q[s][:,:1+d].T,-1e-6*np.eye(1+d)]]),np.r_[Y[s].reshape(len(s),-1),np.zeros((1+d,Y[0].size))]); s=np.setdiff1d(np.arange(n),np.arange(5,n,6)); te=np.arange(5,n,6); c_=L(s); G=H(F[te],F[s]); e=np.linalg.norm((G@np.r_[c_[len(s):],c_[:len(s)]]).reshape(len(te),-1,3)-Y[te],axis=2)*1e3; print(q,'correction mm mean %.2f p99 %.1f, error on poses left out: mean %.2f p99 %.2f'%(np.linalg.norm(Y,axis=2).mean()*1e3,np.percentile(np.linalg.norm(Y,axis=2),99)*1e3,e.mean(),np.percentile(e,99))); c_=L(np.arange(n)); z=p[:,1]; t_=np.clip((LEG[q]['top']-.030-z)/.035,0,1)
            for k_,x_ in dict(vi=g['vi'],nl=g['nl'],J=J,w=w.astype('f4'),p=p,C=F,L=np.r_[c_[n:],c_[:n]].astype('f4'),s=t_*t_*(3-2*t_)).items(): o[q+k_]=x_
        np.savez(D+'paw.npz',**o)
class Paws: # the skin of the four lower legs for any pose
    def __init__(s): z=np.load(D+'paw.npz'); s.z={k:z[k] for k in z.files}; s.pts=np.unique(np.concatenate([s.z[q+'vi'][s.z[q+'s']>0] for q in 'FH'])); s.free=np.zeros(0)
    def __call__(s,x,W,P):
        x=x.copy()
        for q in 'FH':
            g=lambda k:s.z[q+k]; nl=int(g('nl'))
            for side in (0,1):
                a,b=(W,P) if side==0 else mirror(W,P); m=slice(0,nl) if side==0 else slice(nl,None); F=feat(q,a[None]); h=np.concatenate([[1],F[0],-np.sqrt(((F-g('C'))**2).sum(1)+1e-4)]); L=g('L').reshape(len(h),-1,3)[:,m]; p=g('p')[m]+np.tensordot(h.astype('f4'),L,1); J,w=g('J')[m],g('w')[m]; Rm=qmat(a); y=sum(w[:,k,None]*(np.einsum('nij,nj->ni',Rm[J[:,k]],p-HD[J[:,k]])+b[J[:,k]]) for k in range(8)); y=y*([1,1,1] if side==0 else [-1,1,1]); i=g('vi')[m]; t=g('s')[m][:,None]; x[i]=x[i]*(1-t)+y*t
        return x
