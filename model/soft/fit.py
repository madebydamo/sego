# learns the skin corrections: simulated skin -> correction of the rest points -> a few basic shapes for each body part, steered by the joint rotations
# fit.py full+act [14]   tests on the poses of full_test, act_test and loud_test, or learns from these too when they are in the list (for the finished page)
import sys,os,numpy as np,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from skins import *; from feat import *; skin2=Final(); mj=np.fromfile(B+'m8_j.u8','u1').reshape(len(v),-1).astype(int); mw=np.fromfile(B+'m8_w.u8','u1').reshape(len(v),-1)/255.
tag=sys.argv[1]; K=int(sys.argv[2]) if len(sys.argv)>2 else 14; vi=skin2.pts; del skin2; t0=time.time(); p=v[vi]; X=V[vi]; NJ=len(ix)
def rest(tag):
    a=np.fromfile(Dv+tag+'.f64').reshape(-1,NB,7); O=Dv+'skin_'+tag; ok=[i for i in range(len(a)) if os.path.exists(f'{O}/{i:03d}.npy')]; D=np.zeros((len(ok),len(vi),3),'f4'); E0=np.zeros((len(ok),len(vi)),'f4')
    for n,i in enumerate(ok):
        R=qm(a[i,:,:4]); M=sum(mw[vi][:,k,None,None]*R[mj[vi][:,k]] for k in range(mj.shape[1])); x0=lbs(a[i,:,:4],a[i,:,4:],J=mj,W=mw); e=(np.load(f'{O}/{i:03d}.npy')-x0)[vi]; D[n]=np.linalg.solve(np.einsum('nki,nkj->nij',M,M)+.01*np.eye(3),np.einsum('nki,nk->ni',M,e)[:,:,None])[:,:,0]; E0[n]=np.linalg.norm(e,axis=1)
    return a[ok],D,E0
Z_=[rest(t) for t in tag.split('+')]; A,Y,E0=[np.concatenate(q) for q in zip(*Z_)]; TE=[t for t in('full_test','act_test','loud_test') if t not in tag.split('+')]; Z_=[rest(t) for t in TE] or [(A[:1],Y[:1],E0[:1])]; nt=[len(q[0]) for q in Z_]; At,Yt,Et=[np.concatenate(q) for q in zip(*Z_)]; del Z_; print('poses',len(A),'test',nt,'correction mm: mean %.1f p95 %.1f max %.1f'%(E0.mean()*1e3,np.percentile(E0,95)*1e3,E0.max()*1e3),'%.0fs'%(time.time()-t0))
st=lambda a,b,c:np.clip((a-b)/(c-b),0,1); sm=lambda t:t*t*(3-2*t); x,f,z=p.T; HB={r['name']:np.array(r['head']) for r in json.load(open(B+'rig.json'))}
def mask(k):
    if k=='T': return sm(st(z,.24,.34))
    s=1 if k[1]=='L' else -1; side=sm(st(x*s,-.030,.024))
    if k[0] in 'AB': return sm(st(x*s,.0,.015))*sm(st(z,.205,.145))*(f>-.04 if k[0]=='A' else f<-.04)*(z<.23)
    if k[0] in 'FH': return side*sm(st(z,.10,.17))*(sm(st(f,-.04,.04)) if k[0]=='F' else sm(st(-f,.04,.11)))
    d=np.linalg.norm(p-HB[dict(E='Radius_',K='Tibia_')[k[0]]+k[1]],axis=1); return sm(st(x*s,.028,.048))*sm(st(d,.125,.075)) # elbow and knee: one more layer of shapes for the deep folds
MK={k:mask(k) for k in FD}; n=len(A); Q={}; assert sum((m>.01).astype(int) for m in MK.values()).max()<=3,'viewer/skin.js takes three parts for one point'
def basis(F,C): return np.concatenate([np.ones((len(F),1)),F,np.sqrt(((F[:,None]-C[None])**2).sum(2)+1e-4)],1)
def prep(k): F=features(FD[k],A[:,:,:4]); H=basis(F,F); d=F.shape[1]; return F,H,d
for k in FD: Q[k]=prep(k)
def smoother(H,d,lam): # ridge on the bent part, light ridge on the straight part
    n_=H.shape[0]; P=np.c_[H[:,:1+d]]; Kk=-H[:,1+d:]; A_=np.block([[Kk+lam*np.eye(n_),P],[P.T,-1e-6*np.eye(1+d)]]); inv=np.linalg.inv(A_); c=inv[:n_,:n_]; b=inv[n_:,:n_]; L=np.concatenate([b,-c],0); return L # L @ Y = weights, H @ L @ Y = fit
lam=.06; SM={k:smoother(Q[k][1],Q[k][2],lam) for k in FD}; fit={}; R=Y.copy(); on={k:np.flatnonzero(MK[k]>.01) for k in FD}; cut={k:None for k in FD}
for it in range(4): # each part explains what the others leave, already with its few basic shapes
    for k in FD:
        q=on[k]; m=MK[k][q]; Rk=R[:,q]+(fit[k] if it else 0); mm=(m**2/(m**2+.02))[None,:,None]; Zk=Rk*mm; Kk=min(10 if k[0] in 'AB' else K,n); G_=np.tensordot(Zk,Zk,((1,2),(1,2))).astype(float); U=np.linalg.eigh(G_)[1][:,::-1][:,:Kk]; Bk=np.tensordot(U.T.astype('f4'),Zk,1); L=SM[k]@U; new=np.tensordot((Q[k][1]@L).astype('f4'),Bk,1); R[:,q]=Rk-new; fit[k]=new; cut[k]=(L,Bk)
    print('round',it,'left mm rms %.2f'%(np.sqrt((R**2).sum(2).mean())*1e3),'%.0fs'%(time.time()-t0))
out=[]; pt=np.zeros_like(Yt)
for k in FD:
    F,H,d=Q[k]; L,B_=cut[k]; s=np.maximum(np.abs(B_).max((1,2))/127,2e-5/np.maximum(np.sqrt(((H@L)**2).mean(0)),1e-9)); # one step is 0.02 mm at the skin: finer steps only store noise, and the file gets larger
    b=np.round(B_/s[:,None,None]).astype('i1'); use=np.abs(b).max((0,2))>0; vv=on[k][use]; b=b[:,use]; print(k,'points',len(vv),'largest shape mm',np.round(np.abs(B_).max((1,2))[:4]*np.abs(H@L)[:,:4].max(0)*1e3,1)); pt[:,vv]+=np.tensordot((basis(features(FD[k],At[:,:,:4]),F)@(L*s[None])).astype('f4'),b.astype('f4'),1); out.append(dict(name=k,v=vv,b=b.reshape(-1),c=F.astype('f4').ravel(),l=(L*1).astype('f4').ravel(),s=s,d=d,f=FD[k]))
o=0
for nme,m in zip(TE,nt): e=np.linalg.norm(pt-Yt,axis=2)[o:o+m]; e0=np.linalg.norm(Yt,axis=2)[o:o+m]; o+=m; print('TEST',nme,'not used for learning: before mm mean %.2f p95 %.2f, after mean %.2f p95 %.2f p99.5 %.2f'%(e0.mean()*1e3,np.percentile(e0,95)*1e3,e.mean()*1e3,np.percentile(e,95)*1e3,np.percentile(e,99.5)*1e3),'worst poses',[round(float(q)*1e3,1) for q in np.sort(np.percentile(e,95,axis=1))[-5:]])
np.savez(B+'soft.npz',vi=vi,groups=np.array(out,dtype=object),k=K); print('%.0fs'%(time.time()-t0))
