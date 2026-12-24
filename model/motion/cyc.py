# cuts steady strides out of the recording and describes them in the terms of our gait engine
import os; import sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from bvh import *; from scipy import signal
FE=['LeftHand','RightHand','LeftFoot','RightFoot']; LG=['LF','RF','LH','RH']; sm=lambda a,w=7:signal.savgol_filter(a,w,2,axis=0)
_c={}
def take(k):
    if k not in _c: _c[k]=read(D+'bvh/'+k+'.bvh')
    return _c[k]
def contacts(k,a,b):
    nm,pa,of,Loc,W,P=take(k); ix={n:i for i,n in enumerate(nm)}; e=[ix[f+'_end'] for f in FE]; Q=P[:,e]/100; v=np.linalg.norm(np.gradient(sm(Q,5),axis=0)[...,[0,2]],axis=2)*60; y=Q[...,1]; g=np.percentile(y,3,axis=0); hip=sm(P[:,0],31)/100; sp=np.linalg.norm(np.gradient(hip,axis=0)[:,[0,2]],axis=1)*60
    on=(v<np.maximum(.45*sp[:,None],.35))&(y<g+.075); return on[a:b],v[a:b],y[a:b]-g,sp[a:b]
if __name__=='__main__':
    for arg in sys.argv[1:]:
        k,a,b=arg.split(':'); a,b=int(a),int(b); on,v,y,sp=contacts(k,a,b); print(k,a,b,'speed %.2f'%sp.mean())
        for j in range(4): print('  ',LG[j],''.join('#' if q else '.' for q in on[:,j]))
