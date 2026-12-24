# turns recorded sits, lies, get-ups and jumps into tables for viewer/acts.js: python3 motion/acts.py [folder with the bvh files]
import os,sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from bvh import *; from scipy import signal
F=sys.argv[1] if len(sys.argv)>1 else D+'bvh/'; K=1.14/100 # his legs are 1.14 times as long as those of the recorded dog
CLIP={'stand>sit':('D1_061z_KAN01_002',906,975),'sit>lie':('D1_061z_KAN01_002',988,1056),'sit>stand':('D1_007_KAN01_001',56,104),'stand>lie':('D1_061_KAN01_001',2494,2586),'lie>stand':('D1_061_KAN01_001',3002,3056),'stand>bow':('D1_061_KAN01_001',2494,2526),'jump':('D1_058_KAN01_001',1560,1652)}
FE={'LF':'LeftHand','RF':'RightHand','LH':'LeftFoot','RH':'RightFoot'}
def clip(f,a,b,pad=12):
    nm,pa,of,Loc,W,P=read(F+f+'.bvh'); a0=max(a-pad,0); W,P=W[a0:b+pad],P[a0:b+pad]*K; I={n:i for i,n in enumerate(nm)}; p=lambda n:P[:,I[n]]; sm=lambda x,w=9:signal.savgol_filter(x,w,2,axis=0); cut=lambda x:x[a-a0:a-a0+b-a+1]
    hip,wit=(p('LeftUpLeg')+p('RightUpLeg'))/2,(p('LeftShoulder')+p('RightShoulder'))/2; h=((wit-hip)*[1,0,1]).mean(0); h/=np.linalg.norm(h); l=np.cross([0,1.,0],h); g=min(np.percentile(p(n+'_end')[:,1],8) for n in FE.values()); pit=lambda x:np.degrees(np.arctan2(x[:,1],x@h)); X=lambda j,s=1:s*W[:,I[j]][:,:,0]
    o={'hy':hip[:,1]-g,'wy':wit[:,1]-g,'X':((hip+wit)/2)@h,'fl':np.unwrap(pit(X('Hips',-1))-pit(X('Spine1')),period=360),'neck':-pit(X('Neck')),'head':-pit(X('Head')),'tail':np.degrees(np.arcsin(np.clip(-X('Tail')[:,1],-1,1)))}
    for L,n in FE.items():
        e,j=p(n+'_end'),p(n); d=e-j; o['dl'+L]=-np.degrees(np.unwrap(np.arctan2(d@h,-d[:,1]))); o['z'+L]=e@h; o['x'+L]=e@l; o['y'+L]=e[:,1]-g; o['v'+L]=np.linalg.norm(np.gradient(sm(e),axis=0),axis=1)*60
        up={'F':('Arm','ForeArm'),'H':('UpLeg','Leg')}[L[1]]; q=n.replace('Hand','').replace('Foot',''); A,B=p(q+up[0]),p(q+up[1]); u=lambda s,t:s/np.linalg.norm(s,axis=1,keepdims=True); an=lambda s,t:np.degrees(np.arccos(np.clip((u(s,0)*u(t,0)).sum(1),-1,1))); o['j'+L]=an(A-B,j-B); o['k'+L]=an(B-j,e-j); o['out'+L]=((B-A)@l)*(1 if L[0]=='L' else -1)
    return {k:cut(sm(v)) for k,v in o.items()}
if __name__=='__main__':
    np.set_printoptions(linewidth=230,suppress=True); O={}
    for k,(f,a,b) in CLIP.items():
        o=clip(f,a,b); n=len(o['hy']); t=np.linspace(0,n-1,13); R=lambda v:np.interp(t,np.arange(n),v); O[k]={'T':(n-1)/60,**{q:R(v).round(4).tolist() for q,v in o.items()}}
        if '-v' in sys.argv:
            print('==',k,f,'T %.2f'%((n-1)/60)); [print('  %-5s'%q,(R(o[q])*(100 if q in('hy','wy','X') or q[0] in 'zy' else 1)).round(1)) for q in ('hy','wy','X','fl','neck','head','tail','dlLF','dlRF','dlLH','dlRH','yLF','yRF','yLH','yRH','zLF','zRF','zLH','zRH','jLF','jLH','kLH','outLH','outRH')]
    # progress of each number from the first to the last pose in percent, or the bump on the way in degrees if both ends are nearly the same
    for k,o in O.items():
        if k=='jump': continue
        r=[f"T: {o['T']:.2f}"]
        for q,m in (('hy',.05),('wy',.05),('X',.06),('fl',12),('dlLF',25),('dlRF',25),('dlLH',25),('dlRH',25)):
            v=np.array(o[q]); c=v[-1]-v[0]; t=np.linspace(0,1,13)
            if abs(c)>=m: x=(v-v[0])/c*100; x[1:-1]=signal.savgol_filter(x,5,2)[1:-1]; x=np.clip(x,-12,108); r.append(f"{q}: [{', '.join('%d'%round(i) for i in x)}]")
            elif q[:2]=='dl': x=v-v[0]-c*t; r.append(f"b{q[2:]}: [{', '.join('%d'%round(i) for i in x)}]") if np.abs(x).max()>6 else None
        print(f"  '{k}': {{ {', '.join(r)} }},")
