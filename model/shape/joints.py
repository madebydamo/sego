# warp(p): moves the leg joints of the REST dog to the places that the photos show. numpy only.
# p: (n,3) points in dog space: x lateral, f forward, z up, metres. Left and right are the same (mirror in x).
#   rig.json head and tail are already in dog space:            new = warp(head)
#   *_pos.f32 files (m_pos, bones_pos_k, c_pos ...) hold (x,-f,z): new = warp_file(xyz)
# Paws, back, midline, scrotum and head stay (see check in the report). The calcaneus moves with the hock, the olecranon with the elbow.
import numpy as np
J=dict(S=(.078,.243,.437),E=(.074,.128,.318),C=(.069,.139,.116),H=(.045,-.243,.500),K=(.066,-.188,.328),T=(.063,-.292,.172))
FC=[('0',(.048,.176,.528)),('S',J['S']),('E',J['E']),('C',J['C']),('0',(.068,.149,.037)),('0',(.069,.209,.010))]
HC=[('0',(.030,-.200,.540)),('H',J['H']),('K',J['K']),('T',J['T']),('0',(.065,-.263,.037)),('0',(.065,-.203,.010))]
EXTRA=[('E',(.075,.088,.346)),('E',(.074,.105,.335)),('T',(.066,-.309,.191)),('T',(.065,-.302,.182)),('K',(.066,-.166,.339)),('K',(.066,-.178,.320))]
SHIFT=dict(E=(0.0100,-0.0210), C=(0.0061,-0.0067), K=(-0.0088,-0.0117), T=(0.0027,-0.0297))   # joint shift (forward, up) in metres: E elbow, C carpus, K stifle, T hock
NAMES=['S','E','C','H','K','T']; SIG=.026; FAR=.075; PLAT=dict(S=.02,E=.025,C=.02,H=.02,K=.025,T=.025)
def _controls():
    P=[];Y=[]
    ss=lambda t:(lambda u:u*u*(3-2*u))(np.clip(t,0,1))
    for ch in (FC,HC):
        for (a,p),(b,q) in zip(ch[:-1],ch[1:]):
            p,q=np.array(p),np.array(q); L=np.linalg.norm(q-p); n=max(2,int(round(L/.005)))
            for t in (np.arange(n)+.5)/n:
                y=np.zeros(6)
                for k,s in ((a,t*L),(b,(1-t)*L)):
                    if k!='0': y[NAMES.index(k)]=1-ss((s-PLAT[k])/(L-PLAT[k]-(PLAT[b if k==a else a] if (b if k==a else a)!='0' else 0.01)))
                P.append(p+t*(q-p)); Y.append(y)
    for k,p in EXTRA:
        for _ in range(2): y=np.zeros(6); y[NAMES.index(k)]=1; P.append(np.array(p)); Y.append(y)
    P=np.array(P); Y=np.array(Y); P=np.r_[P,P*[-1,1,1]]; Y=np.r_[Y,Y]; A=[]
    for f in np.arange(-.14,.31,.03):
        for z in np.arange(.36,.56,.03):
            for x in (0.,.03,-.03): A.append((x,f,z))
    A+=[(x,f,z) for f in (-.30,-.26,-.22,-.18) for z in (.42,.46,.50,.54) for x in (0.,)]
    A+=[(x,f,z) for f in (-.26,-.235,-.21,-.185) for z in (.345,.37,.395) for x in (0.,.02,-.02)]          # scrotum and groin stay
    A+=[(x,f,z) for f in np.arange(-.02,.25,.03) for z in (.30,.33) for x in (0.,.015,-.015)]      # sternum stays
    return np.r_[P,A],np.r_[Y,np.zeros((len(A),6))]
CP_,CY=_controls()
def raw(p):
    p=np.atleast_2d(np.asarray(p,float)); o=np.empty((len(p),6))
    for i in range(0,len(p),20000):
        q=p[i:i+20000]; K=np.exp(-((q[:,None]-CP_[None])**2).sum(2)/(2*SIG**2)); o[i:i+20000]=K@CY/(K.sum(1,keepdims=True)+6*np.exp(-FAR**2/(2*SIG**2)))
    return o
_N=np.linalg.inv(raw([J[k] for k in NAMES]))      # makes the shift of each joint exact
def basis(p): return raw(p)@_N

_T=np.array([SHIFT.get(k,(0.,0.)) for k in NAMES])
def warp(p):
    p=np.asarray(p,float); q=p.reshape(-1,3); o=q.copy(); o[:,1:]+=basis(q)@_T; return o.reshape(p.shape)
