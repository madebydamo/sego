# finds foot path and foot angles so that the limb angles agree with the recording, and the paw stays on the ground in stance
import os; import sys,json,numpy as np; from scipy.optimize import least_squares; from scipy.sparse import lil_matrix
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/motion/'; D=json.load(open(S+'dump.json')); T=json.load(open(S+'tab.json')); D2=np.pi/180; N=48
def ev(c,x): return c[0]+sum(c[2*k-1]*np.cos(2*np.pi*k*x)+c[2*k]*np.sin(2*np.pi*k*x) for k in range(1,len(c)//2+1))
rx=lambda t,v:np.stack([v[0]*np.cos(t)-v[1]*np.sin(t),v[0]*np.sin(t)+v[1]*np.cos(t)],-1) # v=(y,z)
ang=lambda d:np.arctan2(d[...,1],-d[...,0]) # forward positive
def fit(g,L):
    d=D[g]; q=d[L]; t=T[g]['legs'][L]; F=L[1]=='F'; duty=d['dF' if F else 'dH']; Dn=d['S']*duty; R={k:np.array(v)[1:] for k,v in q['rest'].items()}; cm=R['c']-R['mp']; tm=R['tc']-R['mp']; l1,l2=q['l1'],q['l2']; A=np.array(q['a'])[:,1:]
    # samples in the time of this leg
    ph=(np.arange(N)+.0)/N; xx=np.r_[ph,1]; Ai=np.stack([np.interp((q['off']+ph)%1,xx,np.r_[A[:,i],A[0,i]]) for i in range(2)],-1); td=t['duty']; # map recorded contact to our contact
    m=np.where(ph<duty,ph/duty*td,td+(ph-duty)/(1-duty)*(1-td)); up0,lo0=ang(R['b']-R['a']),ang(R['c']-R['b']); up=up0+ev(t['up'],m)*D2; lo=lo0+ev(t['lo'],m)*D2; mm=ang(R['tc']-R['c'])+ev(t['m'],m)*D2; h=np.maximum(ev(t['h'],m),0)*(.7 if g=='gallop' else .85)
    st=ph<duty; s=ph/duty; sgn=1 if F else -1 # knee side: elbow points back, stifle points forward
    def un(x): return x[:N],x[N:2*N],x[2*N:3*N],x[3*N:4*N],x[4*N]
    def chain(dl,gm,z,y,b):
        zt=np.where(st,b+Dn*(.5-s),z)+tm[1]; yt=np.where(st,0,y)+R['tc'][0]; tip=np.stack([yt,zt],-1); mp=tip-rx(gm,tm); c=mp+rx(dl,cm); e=c-Ai; dd=np.linalg.norm(e,axis=1); mx=.975*(l1+l2); dc=np.minimum(dd,mx); e=e/dd[:,None]; ca=np.clip((l1*l1+dc*dc-l2*l2)/(2*l1*dc),-1,1); al=np.arccos(ca); th=ang(e); U=th-sgn*al if F else th+al; bpt=Ai+l1*np.stack([-np.cos(U),np.sin(U)],-1); LO=ang(c-bpt); M=ang(tip-c); return U,LO,M,dd-mx,tip,c
    def res(x):
        dl,gm,z,y,b=un(x); U,LO,M,ov,tip,c=chain(dl,gm,z,y,b); w=lambda a:(a+np.pi)%(2*np.pi)-np.pi; sw=~st; r=[1.0*w(U-up),1.0*w(LO-lo),np.where(st,.25,.6)*w(M-mm),60*np.maximum(ov,0),np.where(sw,14,1)*(y-np.where(sw,h,0)),np.where(sw,40*np.minimum(y,0),0),np.where(sw,0,10*(z-(b+Dn*(.5-s)))),np.where(st&(s<.55),4,.12)*gm,.10*dl,3*np.maximum(-gm-.12,0),1.6*np.where(st,np.maximum(-dl-.60,0),0),.10*np.maximum(gm,0)*(0 if F else 1)]
        for v,k in ((dl,2.6),(gm,3.2),(z,22),(y,22)): r.append(k*(np.roll(v,1)-2*v+np.roll(v,-1)))
        # the foot leaves and meets the ground at the speed of the ground
        zz=np.where(st,b+Dn*(.5-s),z); r.append(30*(np.roll(zz,1)-2*zz+np.roll(zz,-1))*(~((s>.3)&(s<.7)))*(((ph<.06)|(np.abs(ph-duty)<.06)|(ph>.94)))); r.append(np.array([.6*(b-b0)])); return np.concatenate(r)
    b0=(R['a'][1]-.03 if F else R['a'][1]-.01); u=np.clip((ph-duty)/(1-duty),0,1); z0=np.where(st,b0+Dn*(.5-s),b0-Dn/2*np.cos(np.pi*u)); x0=np.r_[np.zeros(2*N),z0,np.where(st,0,h*.8),b0]
    n=4*N+1; nr=len(res(x0)); sp=lil_matrix((nr,n),dtype=int); blk=(nr-1)//N
    for k in range(blk):
        for i in range(N):
            for j in (-1,0,1):
                for v in range(4): sp[k*N+i,v*N+(i+j)%N]=1
    sp[:,-1]=1; o=least_squares(res,x0,jac_sparsity=sp.tocsr(),method='trf',loss='linear',max_nfev=60); dl,gm,z,y,b=un(o.x); U,LO,M,ov,tip,c=chain(dl,gm,z,y,b); w=lambda a:np.degrees((a+np.pi)%(2*np.pi)-np.pi)
    si=np.linspace(0,1,9); ui=np.linspace(0,1,13); per=lambda v,x:np.interp(x%1,np.r_[ph,1],np.r_[v,v[0]]); P=lambda v,k:(np.degrees(v) if k else v*1000)
    o={'st_dl':per(np.degrees(dl),si*duty),'sw_dl':per(np.degrees(dl),duty+ui*(1-duty)),'st_gm':per(np.degrees(gm),si*duty),'sw_gm':per(np.degrees(gm),duty+ui*(1-duty)),'sw_h':np.maximum(per(np.where(st,0,y),duty+ui*(1-duty)),0)*1000,'base':(b-(R['a'][1] ))*1000,'Dn':Dn,'duty':duty}
    zz=np.where(st,b+Dn*(.5-s),z); sc=ev(t['sc'],m) if F else 0*m; o['st_sc']=per(sc,si*duty); o['sw_sc']=per(sc,duty+ui*(1-duty)); o['sw_z']=(per(zz,duty+ui*(1-duty))-b)/Dn; o['sw_z'][0]=-.5; o['sw_z'][-1]=.5; o['sw_h'][[0,-1]]=0
    print(g,L,'rms deg up %.1f lo %.1f m %.1f'%tuple(np.sqrt(np.mean(w(a)**2)) for a in (U-up,LO-lo,M-mm)),'over %.0f mm'%(max(ov.max(),0)*1000),'base %.0f mm'%o['base'],'peak lift %.0f mm'%o['sw_h'].max(),'dl st',o['st_dl'][::2].round(),'sw',o['sw_dl'][::2].round(),'gm',o['st_gm'][[4,6,8]].round(),o['sw_gm'][::3].round())
    return {k:(v.round(3).tolist() if isinstance(v,np.ndarray) else float(v)) for k,v in o.items()}
g=sys.argv[1]; r={L:fit(g,L) for L in (['LF','LH'] if g in('walk','amble','pace','trot') else ['LF','RF','LH','RH'])}; json.dump(r,open(S+'fit_'+g+'.json','w'))
