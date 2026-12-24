# simulates every n-th pose of a set; one file for each pose
import sys,os,time,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from solve import *; tag,k,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); O=D+'out_'+tag; os.makedirs(O,exist_ok=True); W,P=loadposes(D+tag+'.f64'); B=Body(); h=np.load(D+'harm.npz'); B.JH,B.WH=h['J'],h['W']; t=time.time()
up=np.array([0,1.,0])*(tag=='ph') # the photo poses have no true height: far above the floor
if 1: # the legs fold far, and in the actions he lies on the floor: with contact
    R=json.load(open(os.path.dirname(D.rstrip('/'))+'/rig.json')); r0=np.zeros((len(R),4)); r0[:,3]=1; B.sides((r0,np.array([r['head'] for r in R])[:,[0,2,1]]))
for i in range(k,len(W),n):
    f=f'{O}/{i:03d}.npy'
    if os.path.exists(f): continue
    x=B.solve(W[i],P[i]+up,None,(60 if tag[:3] in('act','lou') else 40),tol=2.5e-4,touch=True); np.save(f+'.tmp.npy',(B.skin(x)-up).astype('f4')); os.rename(f+'.tmp.npy',f)
print('done',k,'%.0f s'%(time.time()-t))
