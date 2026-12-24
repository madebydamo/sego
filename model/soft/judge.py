# judge.py plain|ph|final: fair test of a skin on the photos: each photo in turn is left out. The place of each spot comes from the other photos, a small change of the pose is allowed, and what is left (mm) is the error of the skin.
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from spots import *
R_=json.load(open(B+'rig.json')); nm=[r['name'] for r in R_]; ix={n:i for i,n in enumerate(nm)}; pa=[ix[r['parent']] if r['parent'] else -1 for r in R_]
SEG=['Pelvis','L4','T11','T7','C6','C3']+[b+s for b in('Scapula_','Humerus_','Radius_','Femur_','Tibia_','Metatarsus_','Metacarpus_') for s in 'LR']; SG=np.r_[np.full(6,3.),np.full(len(SEG)-6,4.)]
desc=np.zeros((len(SEG),NB),bool)
for k,s in enumerate(SEG):
    for b in range(NB):
        q=b
        while q>=0 and q!=ix[s]: q=pa[q]
        desc[k,b]=q==ix[s]
def system(xs): # for each spot in each photo: error, how the pose moves it, how an offset on the skin moves it
    out=[]
    for k,ph in enumerate(PH):
        i,e,w=resid(ph,xs[k]); C=np.array(ph['R']); P=PW[k][:,4:]; Rb=qm(PW[k][:,:4]); A=np.zeros((len(i),2,len(SEG)*3+4)); O=np.zeros((len(i),2,3)); N=normals(V)[i]; N/=np.linalg.norm(N,axis=1,keepdims=True)
        for n,vv in enumerate(i):
            x=xs[k][vv]; infl=(mw[vv][None]*desc[:,mj[vv]]).sum(1)
            for s in np.flatnonzero(infl>.01):
                r=x-P[ix[SEG[s]]]; G=np.array([[0,r[2],-r[1]],[-r[2],0,r[0]],[r[1],-r[0],0]]); A[n,:,3*s:3*s+3]=infl[s]*(C@G)[:2]*1000*np.radians(1) # per degree
            A[n,:,-4:-1]=C[:2]*1.; A[n,:,-1]=(C@(x-P[ix['T11']]))[:2]*10. # shift per mm, size per 1 %
            M=sum(mw[vv,a]*Rb[mj[vv,a]] for a in range(4)); O[n]=(C@M@(np.eye(3)-np.outer(N[n],N[n])))[:2]
        ok=w>0; out.append((i[ok],e[ok],A[ok],O[ok]))
    return out
PR=np.r_[np.repeat(1/SG**2,3),[1/8.**2]*3,[1/1.5**2]] # how far the pose may change: degrees, mm, %
def test(xs,name,s0=5.,so=14.,quiet=False):
    Sy=system(xs); al=np.unique(np.concatenate([q[0] for q in Sy])); at={a:n for n,a in enumerate(al)}; res=[];ph_=[];vv=[]
    def solve(use): # offsets and poses of the photos in use
        npz=PR.size; n=len(al)*3+len(use)*npz; H=np.zeros((n,n)); g=np.zeros(n); np.fill_diagonal(H[:len(al)*3,:len(al)*3],s0**2/so**2)
        for u,k in enumerate(use):
            i,e,A,O=Sy[k]; o=len(al)*3+u*npz; H[range(o,o+npz),range(o,o+npz)]+=s0**2*PR
            for n_ in range(len(i)): a=3*at[i[n_]]; J=np.r_[np.arange(a,a+3),np.arange(o,o+npz)]; Q=np.c_[O[n_],A[n_]]; H[np.ix_(J,J)]+=Q.T@Q; g[J]+=Q.T@e[n_]
        return np.linalg.solve(H,g)[:len(al)*3].reshape(-1,3)
    cnt=np.zeros(len(al)); 
    for q in Sy: cnt[[at[a] for a in q[0]]]+=1
    for k in range(len(PH)):
        off=solve([q for q in range(len(PH)) if q!=k]); i,e,A,O=Sy[k]; m=np.array([cnt[at[a]]>=3 for a in i]); 
        if m.sum()<4: continue
        i,e,A,O=i[m],e[m],A[m],O[m]; r=e-np.einsum('nij,nj->ni',O,off[[at[a] for a in i]]); AA=A.reshape(-1,PR.size); w=np.ones(len(i))
        L=np.linalg.inv(AA.T@AA+s0**2*np.diag(PR))@AA.T; left=r-(AA@(L@r.ravel())).reshape(-1,2); lev=np.einsum('ij,ji->i',AA,L).reshape(-1,2); left=left/np.maximum(1-lev,.25); res.append(np.linalg.norm(left,axis=1)); ph_.append(np.full(len(i),k)); vv.append(i) # each spot is judged with a pose that did not use it
    d=np.concatenate(res); p=np.concatenate(ph_); print('%-26s left out: median %.2f rms %.2f p90 %.1f (%d marks)'%(name,np.median(d),np.sqrt((d**2).mean()),np.percentile(d,90),len(d)),'per photo',' '.join('%.0f'%np.sqrt((d[p==k]**2).mean()) if (p==k).any() else '-' for k in range(len(PH))),flush=True); return d,p,np.concatenate(vv),solve(range(len(PH))),al
if __name__=='__main__':
    from skins import Final; F=Final(); L=[lbs(p[:,:4],p[:,4:]) for p in PW]
    for t in sys.argv[1:] or ['ph']:
        if t=='plain': test(L,'plain skin'); continue
        if t=='final': # the finished skins of the photo poses (skins.py ph 0 1); keeps how far each spot must move, for shape/spots.py
            d,p,vv,off,al=test([np.load(Dv+f'skin_ph/{k:03d}.npy').astype(float) for k in range(len(PH))],'finished skin'); np.savez(Dv+'spotoff.npz',v=al,o=off); continue
        test([F(np.load(Dv+f'out_{t}/{k:03d}.npy'),PW[k][:,:4],PW[k][:,4:])[0] for k in range(len(PH))],t)
