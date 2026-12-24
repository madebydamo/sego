# finished skin of each simulated pose: soft body, the finer body of the lower legs (paw.py), skin that slides half of the way over the muscles, and no crumples in the folds. skins.py <set> <k> <n>  ->  build/soft/skin_<set>/
import os,sys,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from slide import *; from paw import Paws
class Iron: # takes the crumples out of a fold: only where the skin has sharp edges that the resting dog does not have
    def __init__(s,at=45.):
        e=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]; f=np.tile(np.arange(len(T)),3); k=np.sort(e,1); o=np.lexsort((k[:,1],k[:,0])); k,f=k[o],f[o]; i=np.flatnonzero((k[1:]==k[:-1]).all(1)); s.e=k[i]; s.f=np.c_[f[i],f[i+1]]; s.at=at; s.d0=s.edge(V); A=sp.coo_matrix((np.ones(2*len(E0)),(np.r_[E0[:,0],E0[:,1]],np.r_[E0[:,1],E0[:,0]])),(len(v),)*2).tocsr(); s.A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    def edge(s,x): n=np.cross(x[T[:,1]]-x[T[:,0]],x[T[:,2]]-x[T[:,0]]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-15); return np.degrees(np.arccos(np.clip((n[s.f[:,0]]*n[s.f[:,1]]).sum(1),-1,1)))
    def __call__(s,x,free): # first smooth without shrinking (Taubin 1995), so that the tip of the elbow and the kneecap stay; then a short normal smoothing for the rest
        for rounds,grow,n,back,at in ((3,5,24,.62,s.at),(2,3,4,0,s.at-5)):
            for _ in range(rounds):
                m=np.zeros(len(x)); q=s.e[s.edge(x)-s.d0>at]; m[q.ravel()]=1
                for _ in range(grow): m=np.maximum(m,1.15*(s.A@m))
                m=np.minimum(m,1)*free; k=np.flatnonzero(m>.02); B=s.A[k]; m=m[k,None]
                for _ in range(n):
                    for l in (.6,-back) if back else (.6,): x=x.copy(); x[k]+=l*m*(B@x-x[k])
        return x
class Final:
    def __init__(s):
        g=np.load(Dv+'grid.npz'); s.vi,s.sv=g['vi'],g['sv']; s.paws=Paws(); s.sheet=Skin(s.sv,h=.014); s.iron=Iron(); H={r['name']:np.array(r['head']) for r in json.load(open(B+'rig.json'))}; d=np.min([np.linalg.norm(v-H[b+q],axis=1) for b in('Radius_','Tibia_') for q in 'LR'],0); t=np.clip((d-.045)/.045,0,1); s.w=(t*t*(3-2*t))[:,None]; s.free=np.clip(s.sv,0,1); s.free[s.paws.pts]=1; j=np.fromfile(B+'m_j.u8','u1').reshape(len(v),-1); t=np.clip((np.fromfile(B+'m_w.u8','u1').reshape(len(v),-1)/255.*np.isin(j,[i for i,r in enumerate(json.load(open(B+'rig.json'))) if r['name'][0]=='C' and r['name'][1:].isdigit()])).sum(1)/.2,0,1); s.free=np.maximum(s.free,t*t*(3-2*t)); # the throat behind the jaw is not simulated, but it gets sharp folds when he looks to the side
        s.pts=np.flatnonzero(s.free>0)
    def __call__(s,sim,W,P):
        L=lbs(W,P); x=s.paws(full(sim,s.vi,s.sv,L),W,P); d=.5*(s.sheet.solve(x,14)[0]-x)*s.w; n=np.linalg.norm(d,axis=1,keepdims=True); m=.016; return s.iron(x+d*(m*np.tanh(n/m)/np.maximum(n,1e-9)),s.free),L # the slide stays below 16 mm (photos left out fit best with half of the slide), and in front of the elbow and behind the knee there is none: there it would push the skin into the fold
if __name__=='__main__':
    tag,k,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); a=np.fromfile(Dv+tag+'.f64').reshape(-1,NB,7); F=Final(); O=Dv+'skin_'+tag; os.makedirs(O,exist_ok=True); t=time.time(); c=0
    for i in range(k,len(a),n):
        f,g=f'{Dv}out_{tag}/{i:03d}.npy',f'{O}/{i:03d}.npy'
        if os.path.exists(g) or not os.path.exists(f): continue
        x,L=F(np.load(f),a[i,:,:4],a[i,:,4:])
        if tag[:3] in('act','lou'): x[:,1]=np.maximum(x[:,1],0) # the slide must not push it into the floor again
        np.save(g+'.tmp.npy',x.astype('f4')); os.rename(g+'.tmp.npy',g); c+=1
    print('skins',tag,k,c,'%.0f s'%(time.time()-t))
