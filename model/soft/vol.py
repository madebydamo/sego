# rest body as a grid: inside test by rays, distance to the surface, nearest bone point
import os; import sys,json,numpy as np; sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/coat'); from ras import *; from scipy.spatial import cKDTree
def bones():
    P=[];o=0
    for k in range(4): p=np.fromfile(B+f'bones_pos_{k}.f32','f4').reshape(-1,3); P.append(np.c_[p[:,0],-p[:,1],p[:,2]])
    P=np.concatenate(P); jw=np.fromfile(B+'b_jw.u8','u1').reshape(-1,2); return P,jw[:,0].astype(int),jw[:,1]/255.
def inside(v,T,o,h,n): # columns along z: sort crossings, fill between pairs
    G=np.zeros(n,bool); a,b,c=v[T[:,0]],v[T[:,1]],v[T[:,2]]; x0=np.minimum(np.minimum(a,b),c); x1=np.maximum(np.maximum(a,b),c); I0=np.ceil((x0[:,:2]-o[:2])/h).astype(int); I1=np.floor((x1[:,:2]-o[:2])/h).astype(int); ii=[];jj=[];zz=[]
    for dx in range(int((I1-I0).max())+1):
        for dy in range(int((I1-I0).max())+1):
            i,j=I0[:,0]+dx,I0[:,1]+dy; k=(i<=I1[:,0])&(j<=I1[:,1])&(i>=0)&(j>=0)&(i<n[0])&(j<n[1]); 
            if not k.any(): continue
            p=np.stack([o[0]+i[k]*h,o[1]+j[k]*h],1)+1.3e-7; A,B_,C=a[k],b[k],c[k]; d=(B_[:,0]-A[:,0])*(C[:,1]-A[:,1])-(C[:,0]-A[:,0])*(B_[:,1]-A[:,1]); d=np.where(np.abs(d)<1e-16,1e-16,d); u=((p[:,0]-A[:,0])*(C[:,1]-A[:,1])-(C[:,0]-A[:,0])*(p[:,1]-A[:,1]))/d; w=((B_[:,0]-A[:,0])*(p[:,1]-A[:,1])-(p[:,0]-A[:,0])*(B_[:,1]-A[:,1]))/d; q=(u>=0)&(w>=0)&(u+w<=1); ii.append(i[k][q]); jj.append(j[k][q]); zz.append((A[:,2]+u*(B_[:,2]-A[:,2])+w*(C[:,2]-A[:,2]))[q])
    ii,jj,zz=map(np.concatenate,(ii,jj,zz)); key=ii*n[1]+jj; s=np.lexsort((zz,key)); key,zz=key[s],zz[s]; st=np.flatnonzero(np.r_[True,key[1:]!=key[:-1]]); en=np.r_[st[1:],len(key)]; odd=0
    zc=o[2]+np.arange(n[2])*h
    for a_,b_ in zip(st,en):
        z=zz[a_:b_]; z=z[np.r_[True,np.diff(z)>1e-7]]; odd+=len(z)%2; q=np.searchsorted(z,zc)%2==1; G[key[a_]//n[1],key[a_]%n[1]]=q
    return G,odd
if __name__=='__main__':
    import cv2; v,T,_=load(); h=.002; o=np.array([-.16,-.42,.0]); n=(161,480,360); G,odd=inside(v,T,o,h,n); print('inside L %.2f'%(G.sum()*h**3*1000),'odd columns',odd); BP,bj,bw=bones(); R=json.load(open(B+'rig.json')); ims=[]
    for f in (.16,.12,.09,.06,.03,-.10,-.15,-.19,-.23,-.27):
        j=int(round((f-o[1])/h)); im=np.full((n[2],n[0],3),60,'u1'); im[G[:,j].T]=(200,200,220); q=np.abs(BP[:,1]-f)<.0015; px=((BP[q][:,[0,2]]-o[[0,2]])/h).round().astype(int); ok=(px>=0).all(1)&(px[:,0]<n[0])&(px[:,1]<n[2]); im[px[ok,1],px[ok,0]]=(30,30,200); im=cv2.resize(im[::-1],None,fx=2,fy=2,interpolation=0); cv2.putText(im,'f=%.2f'%f,(5,20),0,.6,(255,255,255),2); ims.append(im)
    cv2.imwrite('slices.png',np.vstack([np.hstack(ims[:5]),np.hstack(ims[5:])]))
