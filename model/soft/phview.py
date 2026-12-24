# photo beside old skin and new skin, same camera
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from spots import *
def shot(ph,x,W=520):
    px,Xc=proj(ph,x); w,h=ph['size']; s=W/w; H=int(h*s); d=np.c_[px[:,0]*s,-Xc[:,2]*0+0,(-px[:,1])*s]; z=-Xc[:,2]; q=np.c_[px[:,0]*s,z*1000,-px[:,1]*s]; dep,fid,bc=raster(np.c_[-0*z+px[:,0]*s,z*1000,-px[:,1]*s],T,'front',(0,W,-H,0),1.); n=normals(x)@np.array(ph['R']).T; m=fid>=0; t=T[fid[m]]; b=bc[m][:,:,None]; N=(n[t]*b).sum(1); N/=np.linalg.norm(N,axis=1,keepdims=True); c=(C[t]*b).sum(1); l=np.array([-.45,-.75,-.5]); l/=np.linalg.norm(l); sh=.40+.62*np.clip(N@l,0,1)+.15*np.clip(-N[:,2],0,1); im=np.full((dep.shape[0],dep.shape[1],3),60,float); im[m]=np.clip((c*.85+25)*sh[:,None],0,255)[:,::-1]; return im.astype('u1')
if __name__=='__main__':
    A=np.load(Dv+'ph_final.npy').astype(float); names=sys.argv[2:]; R=[]
    for k,ph in enumerate(PH):
        if ph['name'] not in names: continue
        im=cv2.imread(ph['image']); w,h=ph['size']; im=cv2.resize(im,(520,int(h*520/w)),interpolation=cv2.INTER_AREA); L=lbs(PW[k][:,:4],PW[k][:,4:]); a,b=shot(ph,L),shot(ph,A[k]); hh=min(im.shape[0],a.shape[0]); R.append(np.hstack([im[:hh],a[:hh],b[:hh]]))
    cv2.imwrite(Dv+sys.argv[1],np.vstack(R))
