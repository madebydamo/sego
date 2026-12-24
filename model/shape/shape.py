# Fits the shape of the model to his photos: joint positions of the legs (joints.py) and thickness (thick.json).
#   python3 shape.py take    after 30_mesh.js, 31_claws.js, 20_bones.js: keeps the unfitted files in build/raw/
#   python3 shape.py         writes the fitted files to build/ (always from build/raw/, so it can run again)
# Points here are x left, f forward, z up in metres. The files of the model hold x, -f, z.
import sys,os,json,shutil,numpy as np
H=os.path.dirname(os.path.abspath(__file__))+'/'; B=os.path.normpath(H+'../build')+'/'; RAW=B+'raw/'
FILES=['m_pos.f32','c_pos.f32']+[f'bones_pos_{k}.f32' for k in range(4)]
def pts(a): return np.c_[a[:,0],-a[:,1],a[:,2]]
def warp(p): # moves the joints of the legs; every shift fades out toward the next joints
    if not os.path.exists(H+'joints.py'): return p.copy()
    sys.path.insert(0,H); from joints import warp as w; return w(p)
def paws(p): # scales each paw as a whole about its middle on the ground: skin, bones and claws
    f=H+'thick.json'; j=json.load(open(f)) if os.path.exists(f) else {}; s=j.get('paws')
    if not s: return p
    p=p.copy(); R=json.load(open(RAW+'rig.json')); fade=lambda z:1-np.clip((z-.040)/.045,0,1)**2*(3-2*np.clip((z-.040)/.045,0,1))
    for q,k in (('F',0),('H',1)):
        for sd,sg in (('L',1),('R',-1)):
            J=warp(np.array([r[e] for r in R for e in ('head','tail') if r['name'].startswith(q+'D') and r['name'].endswith(sd)])); c=(J.min(0)+J.max(0))/2; m=(p[:,0]*sg>0)&(p[:,2]<.085)&(np.abs(p[:,1]-c[1])<.11); w=(1-s[k])*fade(p[m,2]); d=p[m]-np.array([c[0],c[1],0]); p[m]-=d*w[:,None]
    return p
def smooth(p,q,d,r): # value at p from the anchors q, with a Gaussian of width r
    from scipy.spatial import cKDTree; D,i=cKDTree(q).query(p,k=12); w=np.exp(-.5*(D/r)**2)+1e-12; return (w*d[i]).sum(1)/w.sum(1)
def thick(p): # millimetres outward (+) or inward (-) at the skin points p (fitted joints)
    f=H+'thick.json'
    if not os.path.exists(f): return np.zeros(len(p))
    j=json.load(open(f))
    if 'at' not in j: return np.zeros(len(p))
    a=np.array(j['at']).reshape(-1,4)/1000.; q=np.r_[a[:,:3],a[:,:3]*[-1,1,1]]; return smooth(p,q,np.r_[a[:,3],a[:,3]]*1000/j['per_mm'],j['r'])
def normals(v,T):
    n=np.zeros_like(v); c=np.cross(v[T[:,1]]-v[T[:,0]],v[T[:,2]]-v[T[:,0]])
    for k in range(3): np.add.at(n,T[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-20)
def sole(p,T,low=.0006): # the pads reach the ground, and the space between the toe pads and the big pad gets flat: before, he stood 2 to 5 mm above the ground on a high arch
    n=pts(normals(pts(p),T)); n=n*np.sign((n[:,2]*(p[:,2]-.3)).sum()); p=p.copy(); R=json.load(open(B+'rig.json')); H={r['name']:np.array(r['head']) for r in R}; st=lambda t:(lambda t:t*t*(3-2*t))(np.clip(t,0,1)); E=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]; c=np.zeros(len(p)); g=np.maximum(np.bincount(E[:,0],minlength=len(p))+np.bincount(E[:,1],minlength=len(p)),1); ring=lambda x:(np.bincount(E[:,0],x[E[:,1]],len(p))+np.bincount(E[:,1],x[E[:,0]],len(p)))/g
    for q in 'FH':
        for s in 'LR':
            a,b=H[f'{q}D3P1_{s}'],H[f'{q}D3P3_{s}']; mid=(a[1]+b[1])/2; m=np.flatnonzero((p[:,0]*a[0]>0)&(np.abs(p[:,1]-mid)<.055)&(p[:,2]<.040)); x=p[m]; d=np.c_[0*x[:,0],mid-x[:,1],.004-x[:,2]]; l=np.linalg.norm(d,axis=1); c[:]=0; c[m]=((n[m]*d).sum(1)>.2*l)&(np.abs(d[:,1])<.020)&(x[:,2]<.030)
            for _ in range(24): c=.5*c+.5*ring(c)
            c=st((c-.12)/.5)
            toe=x[:,1]>mid; z0=x[~toe,2].min()+(x[toe,2].min()-x[~toe,2].min())*st((x[:,1]-mid)/.012+.5); h=np.maximum(x[:,2]-z0,0); out=x[:,2]-(z0-low)*(1-np.clip(h/.028,0,1))**1.6; arch=low+np.where(h<.022,.42*h,.42*.022+(h-.022)); k=c[m]; p[m,2]=np.where(x[:,2]<.036,out+(np.minimum(arch,out)-out)*k,x[:,2])
            w=np.zeros(len(p)); w[m]=np.minimum(1,2*k)*(x[:,2]<.034)
            for _ in range(12): p[:,1:]+=.5*w[:,None]*(np.c_[ring(p[:,1]),ring(p[:,2])]-p[:,1:])
            print('paw',q+s,'pads were %.1f and %.1f mm above the ground, arch now up to %.1f mm'%(x[toe,2].min()*1e3,x[~toe,2].min()*1e3,(p[m,2][k>.9]).max()*1e3))
    return p
def iron(p,T,at=60.): # small slits and sharp flaps on trunk and legs, where the parts were joined: they opened when the skin was stretched
    e=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]; f=np.tile(np.arange(len(T)),3); k=np.sort(e,1); o=np.lexsort((k[:,1],k[:,0])); k,f=k[o],f[o]; i=np.flatnonzero((k[1:]==k[:-1]).all(1)); E=np.r_[k[i],k[i][:,::-1]]; g=np.maximum(np.bincount(E[:,0],minlength=len(p)),1); ring=lambda x:np.bincount(E[:,0],x[E[:,1]],len(p))/g; p=p.copy(); x,y,z=np.abs(p[:,0]),p[:,1],p[:,2]
    ok=(z>.05)&(y<.27)&~((x<.035)&(y<-.19)&(y>-.29)&(z<.41))&~((x<.03)&(y<-.27)) # not at the head, the paws, the scrotum and the tail
    for r in range(6):
        n=np.cross(p[T[:,1]]-p[T[:,0]],p[T[:,2]]-p[T[:,0]]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-15); q=np.degrees(np.arccos(np.clip((n[f[i]]*n[f[i+1]]).sum(1),-1,1))); m=np.zeros(len(p)); m[k[i][(q>at)&ok[k[i]].all(1)].ravel()]=1; print('sharp edges',int((q[ok[k[i]].all(1)]>at).sum()),end=' ')
        for _ in range(3): m=np.maximum(m,.9*ring(m))
        for _ in range(8): p+=.6*(m*ok)[:,None]*(np.stack([ring(p[:,a]) for a in range(3)],1)-p)
    print(); return p
def tris():
    fv=np.fromfile(B+'m_fv.i32','i4'); fs=np.fromfile(B+'m_fs.i32','i4'); o=np.r_[0,np.cumsum(fs)[:-1]]; return np.concatenate([np.stack([fv[o[fs>k+1]],fv[o[fs>k+1]+k],fv[o[fs>k+1]+k+1]],1) for k in range(1,fs.max()-1)])
if __name__=='__main__':
    if sys.argv[1:]==['take']:
        os.makedirs(RAW,exist_ok=True)
        for f in FILES+['rig.json']: shutil.copy2(B+f,RAW+f)
        print('kept',len(FILES)+1,'files in',RAW); sys.exit()
    get_=lambda f:pts(np.fromfile(B+f,'f4').reshape(-1,3).astype(float)); get=lambda f:pts(np.fromfile(RAW+f,'f4').reshape(-1,3).astype(float)); put=lambda f,p:pts(p).astype('f4').tofile(B+f)
    raw=get('m_pos.f32'); v=paws(warp(raw)); T=tris(); n=normals(pts(v),T); n=pts(n); t=thick(v)
    # the paws carry claws and bones of their own: they move with the skin around them
    out=v+n*(t/1000)[:,None]
    from scipy.spatial import cKDTree; near=cKDTree(v)
    for f in FILES[1:]:
        p=paws(warp(get(f)))
        if f=='c_pos.f32': D,i=near.query(p,k=24); w=1/(D+.002)**2; p=p+((out-v)[i]*w[:,:,None]).sum(1)/w.sum(1,keepdims=True)
        put(f,p)
    R=json.load(open(RAW+'rig.json'))
    for r in R:
        for k in ('head','tail'): r[k]=np.round(paws(warp(np.array([r[k]])))[0],6).tolist()
    json.dump(R,open(B+'rig.json','w')); low=iron(sole(out,T),T); put('m_pos.f32',low); p=get_('c_pos.f32'); D,i=cKDTree(out).query(p,k=24); w=1/(D+.002)**2; put('c_pos.f32',p+((low-out)[i]*w[:,:,None]).sum(1)/w.sum(1,keepdims=True)); s=np.linalg.norm(v-raw,axis=1)*1000; print('joints: skin moved up to %.1f mm; thickness %.1f..%.1f mm'%(s.max(),t.min(),t.max()))
