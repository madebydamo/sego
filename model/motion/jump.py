# the jump, from the moment when both hind paws are down to the moment when the front paws land, in his own size: python3 motion/jump.py [folder with the bvh files]
# Only the flight is in use: leap.cjs has these rows and makes the loading and the push from the physics
# The trunk turns as in the recording. Its middle flies on an exact parabola. The legs keep their place compared with the hip and the shoulder.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from acts import *
FILE,A,OFF,B='D1_058_KAN01_001',1577,1586,1614; HIGH=.66 # frames: hind paws down, take-off, front paws down. HIGH: part of the recorded height (the recorded dog jumps over a hurdle of 60 cm)
def table(n=17,v=False):
    nm,pa,of,Loc,W,P=read(F+FILE+'.bvh'); a,b=A-15,B+15; W,P=W[a:b],P[a:b]*K; I={x:i for i,x in enumerate(nm)}; sm=lambda x:signal.savgol_filter(x,5,2,axis=0); p=lambda x:sm(P[:,I[x]]); X=lambda j,s=1:s*W[:,I[j]][:,:,0]
    hip,wit=(p('LeftUpLeg')+p('RightUpLeg'))/2,(p('LeftShoulder')+p('RightShoulder'))/2; h=((wit-hip)*[1,0,1]).mean(0); h/=np.linalg.norm(h); pit=lambda x:np.degrees(np.unwrap(np.arctan2(x[:,1],x@h))); g=min(np.percentile(p(q+'_end')[:,1],8) for q in FE.values())
    o={'pit':pit(wit-hip),'pel':pit(X('Hips',-1)),'tho':pit(X('Spine1')),'neck':-pit(X('Neck')),'head':-pit(X('Head'))}
    for L,q in FE.items():
        s=q.replace('Hand','').replace('Foot',''); j=p(s+('Arm' if L[1]=='F' else 'UpLeg')); e=p(q+'_end'); d=e-p(q); o['z'+L]=(e-j)@h; o['y'+L]=e[:,1]-j[:,1]; o['dl'+L]=-pit(-d)+90; o['dl'+L]=-np.degrees(np.unwrap(np.arctan2(d@h,-d[:,1])))
    t0=np.arange(len(hip))+a; tk,Tf=(OFF-A)/60*1.068,(B-OFF)/60*1.068*HIGH**.5; T=tk+Tf; t=np.linspace(0,T,n); fr=np.where(t<tk,A+t/tk*(OFF-A),OFF+(t-tk)/Tf*(B-OFF)); o={k:np.interp(fr,t0,x) for k,x in o.items()}
    # his own trunk: hip to withers 36.6 cm; shoulder joint 12 cm in front of and 6.5 cm under the withers
    rad=np.radians; pt=o['pit']-4; L=.366; o['fl']=(o['pel']-o['tho'])-6; th=pt-.38*o['fl']; up=L*np.sin(rad(pt)); hh=np.interp(fr,t0,hip[:,1]-g)-.45; i1=np.searchsorted(t,tk); m0=hh+.5*(up); 
    f1=np.interp(OFF,t0,hip[:,1]-g)-.45+.5*L*np.sin(rad(np.interp(tk,t,pt))); m2=.06 # middle of the trunk against the stand, at take-off and at landing
    G=9.81; V=(m2-f1)/Tf+G*Tf/2; tt=t-tk; mid=np.where(tt<0,m0+(f1-np.interp(tk,t,m0))*np.clip(t/tk,0,1),f1+V*tt-G*tt*tt/2); o['hy']=mid-up/2; o['wy']=mid+up/2; o['V']=V
    for L_ in FE:
        q=L_[1]; hz=-L/2*np.cos(rad(pt)); wz=-hz
        if q=='H': jz,jy=hz,.50+o['hy']
        else: jz=wz+.12*np.cos(rad(th))+.065*np.sin(rad(th)); jy=.502+o['wy']+.12*np.sin(rad(th))-.065*np.cos(rad(th))
        o['Z'+L_]=jz+o['z'+L_]*1.03; o['Y'+L_]=jy+o['y'+L_]*1.03-.032
    return t,tk,T,o
if __name__=='__main__':
    np.set_printoptions(linewidth=220,suppress=True); t,tk,T,o=table(); print('// push %.3f s, together %.3f s, speed upwards %.2f m/s'%(tk,T,o['V'])); st={'LF':-33,'RF':-22,'LH':-6,'RH':-10}
    # the rest slope of his feet is 0; on the ground the height is 0
    on=np.clip((t-tk)/.03,0,1); f=np.clip(t/T,0,1)
    for L in FE:
        y=o['Y'+L]; y=y*on if L[1]=='H' else y-y[-1]*f**6; y=np.maximum(y,0); o['Y'+L]=y; o['dl'+L]=o['dl'+L]+(28 if L[1]=='F' else 6)
    I=lambda x,k=1:'['+', '.join(str(int(round(v*k))) for v in x)+']'
    print('const JUMP = { push: %.3f, T: %.3f,'%(tk,T),', '.join(f"{k}: {I(o[k],1000)}" for k in ('hy','wy')),',',', '.join(f"{k}: {I(o[k])}" for k in ('fl','neck','head')),','); print(',\n'.join(f"  {L}: {{ z: {I(o['Z'+L],1000)}, y: {I(o['Y'+L],1000)}, dl: {I(o['dl'+L])} }}" for L in FE),'};')
