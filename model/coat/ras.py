# Small orthographic rasterizer: returns depth, face id and barycentrics for a mesh seen along an axis.
import os,numpy as np
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../build/')
def load(p='m'):
    v=np.fromfile(B+p+'_pos.f32','f4').reshape(-1,3); fv=np.fromfile(B+p+'_fv.i32','i4'); fs=np.fromfile(B+p+'_fs.i32','i4')
    st=np.r_[0,np.cumsum(fs)[:-1]]; T=[];L=[]
    for k in range(3,fs.max()+1):
        s=st[fs==k]
        for j in range(1,k-1):
            L.append(np.c_[s,s+j,s+j+1])
    L=np.concatenate(L); T=fv[L]
    d=np.c_[v[:,0],-v[:,1],v[:,2]]  # dog space x,f,z
    return d,T,L
VIEW={'left':(1,-1,2,0,1),'right':(1,1,2,0,-1),'top':(0,-1,1,2,1),'front':(0,1,2,1,1),'back':(0,-1,2,1,-1)}
# view: horizontal axis, sign, vertical axis, depth axis, depth sign (bigger = nearer)
def raster(d,T,view,ext,px):
    h,hs,v,z,zs=VIEW[view]; x0,x1,y0,y1=ext; W=int((x1-x0)/px); H=int((y1-y0)/px)
    X=(d[:,h]*hs-x0)/px; Y=(y1-d[:,v])/px; Z=d[:,z]*zs
    dep=np.full((H,W),-1e9,'f4'); fid=np.full((H,W),-1,'i4'); bc=np.zeros((H,W,3),'f4')
    a,b,c=T.T; ax,bx,cx=X[a],X[b],X[c]; ay,by,cy=Y[a],Y[b],Y[c]; ar=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
    x_0=np.clip(np.floor(np.minimum.reduce([ax,bx,cx])),0,W-1).astype(int); x_1=np.clip(np.ceil(np.maximum.reduce([ax,bx,cx])),0,W-1).astype(int)
    y_0=np.clip(np.floor(np.minimum.reduce([ay,by,cy])),0,H-1).astype(int); y_1=np.clip(np.ceil(np.maximum.reduce([ay,by,cy])),0,H-1).astype(int)
    sz=np.maximum(x_1-x_0,y_1-y_0)+1
    for s in np.unique(np.minimum(2**np.ceil(np.log2(sz)).astype(int),4096)):
        q=np.where((2**np.ceil(np.log2(sz)).astype(int)==s)&(np.abs(ar)>1e-9))[0]
        for q in np.array_split(q,max(1,len(q)*s*s//20_000_000+1)):
            gx,gy=np.meshgrid(np.arange(s),np.arange(s)); px_=x_0[q][:,None]+gx.ravel()[None]; py_=y_0[q][:,None]+gy.ravel()[None]
            w0=((bx[q]-px_.T).T*(cy[q]-py_.T).T-(cx[q]-px_.T).T*(by[q]-py_.T).T)/ar[q][:,None]
            w1=((cx[q]-px_.T).T*(ay[q]-py_.T).T-(ax[q]-px_.T).T*(cy[q]-py_.T).T)/ar[q][:,None]; w2=1-w0-w1
            ok=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4)&(px_<W)&(py_<H); i,j=np.where(ok); w=np.stack([w0[i,j],w1[i,j],w2[i,j]],1); xx=px_[i,j];yy=py_[i,j];f=q[i]
            zz=(Z[T[f]]*w).sum(1); o=np.argsort(zz,kind='stable'); xx,yy,f,w,zz=xx[o],yy[o],f[o],w[o],zz[o]
            m=zz>dep[yy,xx]; xx,yy,f,w,zz=xx[m],yy[m],f[m],w[m],zz[m]; dep[yy,xx]=zz; fid[yy,xx]=f; bc[yy,xx]=w
    return dep,fid,bc
def vnormals(d,T):
    n=np.cross(d[T[:,1]]-d[T[:,0]],d[T[:,2]]-d[T[:,0]]); N=np.zeros_like(d)
    for k in range(3): np.add.at(N,T[:,k],n)
    return -N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)  # dog space is a mirror of Blender space
