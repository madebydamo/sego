# compares the spots of the posed skin with the spots in the photos (mm at the dog)
import os; import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from slide import *; import cv2
PH=json.load(open(Dv+'../pose/photos.json')); PW=np.fromfile(Dv+'ph.f64').reshape(-1,NB,7)
def proj(ph,x): Xc=x@np.array(ph['R']).T+np.array(ph['t']); return ph['f']*Xc[:,:2]/Xc[:,2:]+np.array(ph['pp']),Xc
def frames(x,i): # a stable frame on the skin at the points i: normal, forward, side
    N=normals(x)[i]; return N
def resid(ph,x): # vector error in the plane of the picture, in mm, and in the frame of the resting body
    m=[q for q in ph['marks'] if q['kind']=='spot']; i=np.array([q['v'] for q in m]); u=np.array([q['px'] for q in m]); w=np.array([q['w'] for q in m]); p,Xc=proj(ph,x[i]); return i,(u-p)*(Xc[:,2:]/ph['f'])*1000,w
def score(xs,name,off=None): # xs: list of posed skins
    E=[];I=[];K=[]
    for k,ph in enumerate(PH): i,e,w=resid(ph,xs[k]); E.append(e);I.append(i);K.append(np.full(len(i),k))
    e=np.concatenate(E);i=np.concatenate(I);k=np.concatenate(K); d=np.linalg.norm(e,axis=1); print('%-28s median %.1f rms %.1f p90 %.1f'%(name,np.median(d),np.sqrt((d**2).mean()),np.percentile(d,90)),' per photo rms',' '.join('%.0f'%np.sqrt((d[k==q]**2).mean()) for q in range(len(PH)))); return i,k,e,d
def constant(xs,I,Kk,e,lam=6.): # best constant tangent offset of each spot over all photos; returns what is left
    left=e.copy(); off={}
    for v_ in np.unique(I):
        q=np.flatnonzero(I==v_)
        if len(q)<3: continue
        A=[];b=[]
        for j in q:
            ph=PH[Kk[j]]; R=qm(PW[Kk[j]][:,:4]); M=sum(mw[v_,a]*R[mj[v_,a]] for a in range(4)); C=np.array(ph['R'])@M; A.append(C[:2]); b.append(e[j])
        A=np.concatenate(A);b=np.concatenate(b); o=np.linalg.solve(A.T@A+lam/40*np.eye(3),A.T@b); off[int(v_)]=o; left[q]=(b-A@o).reshape(-1,2)
    s=np.isin(I,list(off)); d=np.linalg.norm(left[s],axis=1); print('    after a constant offset of each spot (%d spots): median %.1f rms %.1f (raw rms of these %.1f)'%(len(off),np.median(d),np.sqrt((d**2).mean()),np.sqrt((e[s]**2).sum(1).mean()))); return off
if __name__=='__main__':
    g=np.load(Dv+'grid.npz'); L=[lbs(p[:,:4],p[:,4:]) for p in PW]; a=score(L,'old skin'); constant(L,*a[:3]); B_=[full(np.load(Dv+f'out_ph/{k:03d}.npy'),g['vi'],g['sv'],L[k]) for k in range(len(PH))]; b=score(B_,'soft body'); constant(B_,*b[:3]); K=Skin(g['sv'],h=.014); Z=[K.solve(x,14)[0] for x in B_]; c=score(Z,'soft body + loose skin'); constant(Z,*c[:3]); np.save(Dv+'ph_soft.npy',np.array(B_,'f4')); np.save(Dv+'ph_slide.npy',np.array(Z,'f4'))
