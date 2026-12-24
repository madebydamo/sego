# Puts meshes, weights, names and textures in viewer/data.js (plain base64, so the page also opens from disk).
import sys,os,json,base64,numpy as np,cv2; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from ras import *; from marks import ab,scrotum; from face import toHead,leather,lipdist,EYE
COAT,OUT=sys.argv[1],sys.argv[2]; R=json.load(open(B+'rig.json')); ix={r['name']:i for i,r in enumerate(R)}; blob=[]; head={}; off=0
def put(name,a):
    global off
    a=np.ascontiguousarray(a); b=a.tobytes(); b+=b'\0'*(-len(b)%4); blob.append(b); head[name]=[a.dtype.str[1:],off,a.size]; off+=len(b)
V3=lambda d:np.c_[d[:,0],d[:,2],d[:,1]]  # (lateral, forward, up) -> (x, y up, z forward)
def norm16(n): return np.round(V3(n)*32767).astype('i2')
def rows(a): return np.unique(a,axis=0,return_index=True,return_inverse=True)
st=lambda x,a,b:np.clip((x-a)/(b-a),0,1)
sys.path.insert(0,'.'); 
def attr(d,n,ear):
    P=d*100; a,b=ab(P[:,1],P[:,2]); f,z,x=P[:,1],P[:,2],np.abs(P[:,0]); hd=(a>0)&(b>-9); L=np.full(len(d),.78); L=np.where(z<34,.50+.28*st(z,24,34),L); L=np.where(z<6,.45,L); L=np.where(f<-33,.75,L); L*=1-.5*st(-n[:,2],.3,.9)*(z>30); L=np.where(hd,.55-.25*st(a,8,18),L)
    h=toHead(P); nose=leather(h); wet=st(nose,-.02,.12)*hd; L=np.where(hd,L*(1-st(nose,-.2,.0)),L); ld,_=lipdist(h); L=np.where(hd&(a>11.5),L*(.12+.88*st(ld,.15,.8)),L); L=np.where(hd,L*(1-.35*st(a,13,17)),L)
    e=np.linalg.norm(np.c_[x,a,b]-EYE,axis=1); L=np.where(hd,L*(.05+.95*st(e,1.45,2.2)),L); L=np.where((n[:,2]<-.55)&(z<1.5),0,L); L=L*(1-.97*scrotum(P))
    if ear: L[:]=.28; wet[:]=0
    head_=(a>1)&(b>-8); leg=np.clip((36-z)/6,0,1); t=np.zeros((len(P),3)); t[:,1]=-1+.9*leg; t[:,2]=-.35-.8*leg; t[head_]=(0,-1,.12)
    if ear: t[:]=(0,-.3,-1)
    t-=n*(t*n).sum(1,keepdims=True); t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),.2); c=np.round(V3(t)*127).astype('i1'); return np.c_[np.round(L*255),np.round(wet*255)].astype('u1'),np.c_[c,np.zeros(len(c),'i1')]
def mesh(name,p,uvt=None,ear=0):
    d,T,L=load(p); N=vnormals(d,T); uv=(np.fromfile(B+'m_uv.f32','f4').reshape(-1,2)[L] if uvt is None else uvt); key=np.c_[T.reshape(-1),np.round(uv.reshape(-1,2)*65535).astype(int)]; u,i,inv=rows(key); v=u[:,0]; put(name+'_p',V3(d[v]).astype('f4')); put(name+'_n',norm16(N[v])); put(name+'_t',u[:,1:].astype('u2'))
    put(name+'_j',np.fromfile(B+p+'_j.u8','u1').reshape(-1,4)[v]); put(name+'_w',np.fromfile(B+p+'_w.u8','u1').reshape(-1,4)[v]); L_,c=attr(d,N,ear); put(name+'_f',L_[v]); put(name+'_c',c[v]); put(name+'_i',inv.reshape(-1).astype('u4')); print(name,len(v),'verts',len(T),'tris')
# the skin of the body: each point one time (body_*), and a list that joins these points with the pieces of the coat picture (skin_*). viewer/skin.js moves the points.
def around(d,n,T,r=.0062): # four points around each point: they give the direction of the surface
    from scipy.spatial import cKDTree
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); l=np.linalg.norm(d[e[:,0]]-d[e[:,1]],axis=1); r=np.maximum(r,1.05*np.bincount(e[:,0],l,len(d))/np.maximum(np.bincount(e[:,0],minlength=len(d)),1))[:,None] # flat places have few points: look farther there
    q,i=cKDTree(d).query(d,k=40); i=np.where(q>r*1.7,i[:,:1],i); u=d[i]-d[:,None]; h=(u*n[:,None]).sum(2); same=((n[i]*n[:,None]).sum(2)>.35)&(np.abs(h)<.6*np.linalg.norm(u,axis=2)+1e-9); a=np.where(np.abs(n[:,:1])<.8,[[1.,0,0]],[[0,1.,0]]); a=a-n*(a*n).sum(1,keepdims=True); a/=np.linalg.norm(a,axis=1,keepdims=True); b=np.cross(n,a); L=np.linalg.norm(u,axis=2); E=[]
    for c in (a,b,-a,-b): s=(u*c[:,None]).sum(2)/np.maximum(L,1e-9); E.append(np.take_along_axis(i,np.where(same&(L>1e-6),s-.35*np.abs(L-r)/r,-9.).argmax(1)[:,None],1)[:,0])
    E=np.stack(E,1); val=lambda E,j:(lambda a_,c_:(np.cross(a_,c_)*n[j]).sum(1)/np.maximum(np.linalg.norm(a_,axis=1)*np.linalg.norm(c_,axis=1),1e-12))(d[E[:,0]]-d[E[:,2]],d[E[:,1]]-d[E[:,3]])
    k=np.flatnonzero(val(E,np.arange(len(d)))<.85); best=val(E[k],k) # four points almost on one line give a wrong direction: turn the cross and try nearer and farther points
    for rr in (r,r*.6,r*1.4):
        for w in np.arange(0,90,11.25)*np.pi/180:
            a2=a[k]*np.cos(w)+b[k]*np.sin(w); b2=b[k]*np.cos(w)-a[k]*np.sin(w); F=[]
            for c in (a2,b2,-a2,-b2): s=(u[k]*c[:,None]).sum(2)/np.maximum(L[k],1e-9); F.append(np.take_along_axis(i[k],np.where(same[k]&(L[k]>1e-6),s-.35*np.abs(L[k]-rr[k])/rr[k],-9.).argmax(1)[:,None],1)[:,0])
            F=np.stack(F,1); q_=val(F,k); m=q_>best+.02; E[k[m]]=F[m]; best[m]=q_[m]
    print('surround: tried again',len(k),'still poor',(best<.5).sum()); g=np.cross(d[E[:,0]]-d[E[:,2]],d[E[:,1]]-d[E[:,3]]); flat=(np.linalg.norm(g,axis=1)<1e-7)|((g*n).sum(1)<.3*np.linalg.norm(g,axis=1)); print('points with a poor surround',flat.sum()); return E,flat
def body():
    d,T,L=load('m'); N=vnormals(d,T); SF=B+'soft.npz' # eight: eight bones for each point (soft/reweight.py)
    eight=lambda q:np.fromfile(B+f'm8_{q}.u8','u1').reshape(-1,8) if os.path.exists(SF) else np.pad(np.fromfile(B+f'm_{q}.u8','u1').reshape(-1,4),((0,0),(0,4))); Z=np.load(SF,allow_pickle=True) if os.path.exists(SF) else None; first=Z['vi'] if Z is not None else np.zeros(0,int); rest=np.setdiff1d(np.arange(len(d)),first)
    def near(i): # neighbours in space get neighbour numbers: the file compresses better
        q=np.clip(((d[i]-d.min(0))/.004).astype(int),0,1023); m=np.zeros(len(i),int)
        for b in range(10):
            for c in range(3): m|=((q[:,c]>>b)&1)<<(3*b+c)
        return np.argsort(m,kind='stable')
    p1=near(first); inv1=np.empty(len(first),int); inv1[p1]=np.arange(len(first)); order=np.r_[first[p1],rest[near(rest)]]; new=np.empty(len(d),int); new[order]=np.arange(len(d))
    E,flat=around(d,N,T); E1=E.copy(); k=np.flatnonzero(flat) # poor ones: use the points of one triangle
    tri=np.zeros(len(d),int); [tri.__setitem__(T[:,q],np.arange(len(T))) for q in range(3)]; t=T[tri[k]]; o=np.array([np.roll(x,-int(np.flatnonzero(x==y)[0])) for x,y in zip(t,k)]).reshape(-1,3); E1[k]=np.c_[o[:,2],o[:,1],o[:,0],o[:,0]]
    L_,c=attr(d,N,0); put('body_p',V3(d[order]).astype('f4')); put('body_n',norm16(N[order])); put('body_c',c[order]); [put('body_'+q,eight(q)[order]) for q in 'jw']; put('body_e',(new[E1[order]]-np.arange(len(d))[:,None]).astype('i4'))
    uv=np.fromfile(B+'m_uv.f32','f4').reshape(-1,2)[L]; key=np.c_[T.reshape(-1),np.round(uv.reshape(-1,2)*65535).astype(int)]; u,i,inv=rows(key); put('skin_u',new[u[:,0]].astype('u4')); put('skin_t',u[:,1:].astype('u2')); put('skin_f',L_[u[:,0]]); put('skin_i',inv.reshape(-1).astype('u4')); print('skin',len(d),'points',len(u),'corners',len(T),'triangles')
    if Z is None: return None
    G=[]
    for g in Z['groups']:
        q=len(G); nv=inv1[g['v']]; o=np.argsort(nv); K=len(g['s']); put(f's{q}_v',nv[o].astype('u4')); put(f's{q}_b',g['b'].reshape(K,-1,3)[:,o].transpose(0,2,1).astype('i1')); put(f's{q}_c',g['c'].astype('f4')); put(f's{q}_l',g['l'].astype('f4')); G.append(dict(name=g['name'],v=f's{q}_v',b=f's{q}_b',c=f's{q}_c',l=f's{q}_l',s=[float('%.5g'%x) for x in g['s']],d=int(g['d']),f=[[ix[a],ix[b],[float(w) for w in s_]] for a,b,s_ in g['f']]))
    return dict(k=int(Z['k']),n=len(first),look=True,groups=G) # look: the corrections know the neck of "Look at me"
SOFT=body(); mesh('ear','e',np.fromfile(B+'e_uvt.f32','f4').reshape(-1,3,2),1)
# claws: rigid to the last toe bone
d,T,_=load('c'); N=vnormals(d,T); toes=[i for n,i in ix.items() if 'P3' in n]; D=[]
for i in toes: a,b=np.array(R[i]['head']),np.array(R[i]['tail']); t=np.clip(((d-a)@(b-a))/((b-a)@(b-a)),0,1.6); D.append(np.linalg.norm(d-a-t[:,None]*(b-a),axis=1))
near=np.array(toes)[np.argmin(D,0)]; met=[ix['Metacarpus_L'],ix['Metacarpus_R']]; far=np.min(D,0)>.012; near[far]=np.where(d[far,0]>0,met[0],met[1]); put('claw_p',V3(d).astype('f4')); put('claw_n',norm16(N)); put('claw_j',near.astype('u1')); near.astype('u1').tofile(B+'c_j.u8'); put('claw_i',T.astype('u4')); print('claws',len(d),'far',far.sum())
# bones
P=[];F=[];I=[];parts=[];o=0
for k in range(4):
    p=np.fromfile(B+f'bones_pos_{k}.f32','f4').reshape(-1,3); fv=np.fromfile(B+f'bones_fv_{k}.i32','i4'); fs=np.fromfile(B+f'bones_fs_{k}.i32','i4'); id_=np.fromfile(B+f'bones_id_{k}.i32','i4'); s=np.r_[0,np.cumsum(fs)[:-1]]; t=[]
    for q in range(3,fs.max()+1): s_=s[fs==q]; t+= [np.c_[s_,s_+j,s_+j+1] for j in range(1,q-1)]
    P.append(np.c_[p[:,0],-p[:,1],p[:,2]]); F.append(fv[np.concatenate(t)]+o); I.append(id_+len(parts)); parts+=json.load(open(B+f'bones_parts_{k}.json')); o+=len(p)
P=np.concatenate(P);F=np.concatenate(F);I=np.concatenate(I);N=vnormals(P,F); bj=np.array([ix[p['bone']] for p in parts]); j1=bj[I]; w1=np.full(len(P),255); T5=ix['T5']
cart=np.array(['cartilage' in p['name'] for p in parts])[I]; x=np.abs(P[:,0]); mx=np.zeros(len(parts)); np.maximum.at(mx,I,x); s=np.clip((mx[I]-x)/np.maximum(mx[I]-.012,.01),0,1); num=np.array([int(p['name'].split()[2].strip(',')) if 'cartilage' in p['name'] else 0 for p in parts])[I]; w1=np.where(cart&(num<=9),np.round(255*(1-s)),w1)
put('bone_p',V3(P).astype('f4')); put('bone_n',norm16(N)); put('bone_j',np.c_[j1,np.full(len(P),T5),0*j1,0*j1].astype('u1')); put('bone_w',np.c_[w1,255-w1,0*j1,0*j1].astype('u1')); put('bone_id',I.astype('u1')); np.c_[j1,w1].astype('u1').tofile(B+'b_jw.u8'); put('bone_i',F.astype('u4'))
for i,p in enumerate(parts): p['c']=[round(float(q),4) for q in V3(P[I==i]).mean(0)]; p['b']=int(bj[i]); p.pop('v',None); p.pop('bone',None)
# do bones stay inside the skin? signed test against the skin, by nearest skin vertex normal
from scipy.spatial import cKDTree; ds,Ts,_=load('m'); Ns=vnormals(ds,Ts); q,i=cKDTree(ds).query(P); inside=((P-ds[i])*Ns[i]).sum(1)<0; out=~inside&(q>.001)&(q<.025); r=np.bincount(I,out,len(parts))/np.bincount(I,minlength=len(parts)); mxo=np.zeros(len(parts)); np.maximum.at(mxo,I,np.where(out,q,0)); print('bone points outside the skin: %.2f%%'%(out.mean()*100),[(parts[k]['name'],round(r[k],2),round(mxo[k]*1000,1)) for k in np.argsort(-mxo)[:12] if r[k]>.01])
rig=[dict(n=r['name'],p=ix[r['parent']] if r['parent'] else -1,h=[round(r['head'][0],5),round(r['head'][2],5),round(r['head'][1],5)],t=[round(r['tail'][0],5),round(r['tail'][2],5),round(r['tail'][1],5)]) for r in R]
img=lambda f,s,q:base64.b64encode(cv2.imencode('.webp',cv2.resize(cv2.imread(f),(s,s),interpolation=cv2.INTER_AREA),[64,q])[1]).decode()
js='// Made by model/coat/pack.py. Meshes, skin weights, bone names and the coat of the dog.\nwindow.SEGO='+json.dumps(dict(head=head,rig=rig,parts=parts,soft=SOFT,coat=img(COAT+'/coat.png',4096,88),ears=img(COAT+'/ears.png',1024,90),bin=base64.b64encode(b''.join(blob)).decode()),separators=(',',':'))+';\n'
open(OUT,'w').write(js); print('data.js %.1f MB'%(len(js)/1e6))
