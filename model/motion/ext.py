import os; import sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from cyc import *
N=48
SEG={'canter':[('D1_053_KAN01_002',470,612,0),('D1_053_KAN01_002',330,480,0),('D1_010_KAN01_004',170,310,0),('D1_053_KAN01_002',200,340,0),('D1_055_KAN01_001',0,110,0),('D1_047z_KAN01_002',690,830,0),('D1_010_KAN01_001',380,540,0)],'gallop':[('D1_010_KAN01_004',0,100,0)],'rcanter':[('D1_010_KAN01_002',0,140,0),('D1_010_KAN01_003',20,170,0)],
 'trot':[('D1_031_KAN01_001',480,640,1),('D1_009_KAN01_002',270,470,1),('D1_045_KAN01_001',170,330,1)],
 'pace':[('D1_053_KAN01_002',690,900,1),('D1_009_KAN01_001',225,390,1),('D1_061_KAN01_001',2205,2400,1),('D1_008_KAN01_002',675,860,1)],
 'walk':[('D1_025_KAN01_001',150,330,1),('D1_ex03_KAN02_001',2700,2860,1),('D1_061_KAN01_001',1320,1470,1),('D1_008_KAN01_001',240,390,1),('D1_ex04_KAN02_003',120,250,1)],
 'amble':[('D1_ex03_KAN02_006',5470,5620,1),('D1_061_KAN01_001',7720,7860,1),('D1_053_KAN01_001',1340,1470,1),('D1_059_KAN01_001',2240,2360,1)]}
def sig(k,a,b):
    a0,b0=max(a-20,0),b+20; nm,pa,of,Loc,W,P=take(k); ix={n:i for i,n in enumerate(nm)}; W=W[a0:b0]; P=P[a0:b0]/100; n=len(P); hip=(P[:,ix['LeftUpLeg']]+P[:,ix['RightUpLeg']])/2; wit=(P[:,ix['LeftShoulder']]+P[:,ix['RightShoulder']])/2; c=(hip+wit)/2
    w=min(31,(n//2)*2-1); cs=signal.savgol_filter(c,w,1,axis=0); v=np.gradient(cs,axis=0)*60; h=v*[1,0,1]; sp=np.linalg.norm(h,axis=1); h/=sp[:,None]; up=np.array([0,1.,0]); l=np.cross(up,h) # left = up x forward (y up, right handed)
    o={'sp':sp,'yH':hip[:,1],'yW':wit[:,1]}
    pit=lambda j:np.degrees(np.arcsin(np.clip(W[:,ix[j]][:,1,0],-1,1)))
    X=lambda j:W[:,ix[j]][:,:,0]
    for n_,j in (('pel','Hips'),('lum','Spine'),('tho','Spine1'),('nec','Neck'),('hea','Head'),('ta','Tail'),('tb','Tail1')):
        x=X(j); x=-x if j=='Hips' else x; o['p_'+n_]=np.degrees(np.arctan2(x[:,1],(x*h).sum(1))) if n_[0]!='t' or n_=='tho' else np.degrees(np.arcsin(np.clip(x[:,1],-1,1))); o['y_'+n_]=np.degrees(np.arctan2((x*l).sum(1),np.abs((x*h).sum(1))))
        z=W[:,ix[j]][:,:,1]; o['r_'+n_]=np.degrees(np.arctan2((z*l).sum(1),np.abs(z[:,1])+1e-9))
    for s,Sd in (('L','Left'),('R','Right')):
        for g,(u,lo,m) in (('F',('Arm','ForeArm','Hand')),('H',('UpLeg','Leg','Foot'))):
            L=s+g; q=P[:,ix[Sd+m+'_end']]-c; o['z'+L]=(q*h).sum(1); o['x'+L]=(q*l).sum(1); o['h'+L]=P[:,ix[Sd+m+'_end'],1]; d=P[:,ix[Sd+m+'_end']]-P[:,ix[Sd+m]]; o['m'+L]=np.degrees(np.arctan2((d*h).sum(1),-d[:,1]))
            A,B,C,E=[P[:,ix[Sd+j]] for j in (u,lo,m,m+'_end')]; an=lambda a,b,c:np.degrees(np.arccos(np.clip(((a-b)*(c-b)).sum(1)/np.linalg.norm(a-b,axis=1)/np.linalg.norm(c-b,axis=1),-1,1))); o['j1'+L]=an(A,B,C); o['j2'+L]=an(B,C,E)
            for t,p0,p1 in (('up',A,B),('lo',B,C)): d=p1-p0; o[t+L]=np.degrees(np.arctan2((d*h).sum(1),-d[:,1]))
        d=P[:,ix[Sd+'Arm']]-P[:,ix[Sd+'Shoulder']]; o['sc'+s]=np.degrees(np.arctan2((d*h).sum(1),-d[:,1])); q=P[:,ix[Sd+'Arm']]-c; o['sz'+s]=(q*h).sum(1); o['sy'+s]=P[:,ix[Sd+'Arm'],1]
    return {k:v[a-a0:len(v)-(b0-b)] if len(v)==b0-a0 else v[a-a0:a-a0+b-a] for k,v in o.items()}
def runs(on):
    e=np.flatnonzero(np.diff(np.r_[0,on.astype(int),0])); return [(s,t) for s,t in zip(e[::2],e[1::2]) if t-s>=4]
def cycles(k,a,b,sym):
    on,_,_,_=contacts(k,a,b); S=sig(k,a,b); st=[s for s,t in runs(on[:,2]) if s>0]; out=[]
    for s0,s1 in zip(st,st[1:]):
        if not 16<=s1-s0<=62: continue
        t=s0+(s1-s0)*np.arange(N)/N; c={q:np.interp(t,np.arange(len(v)),v) for q,v in S.items()}; c['T']=(s1-s0)/60; ev={}
        for j,L in enumerate(LG):
            r=[(u,w) for u,w in runs(on[:,j]) if u>0 and w<len(on) and s0-.3*(s1-s0)<=u<s0+.85*(s1-s0)]
            if r: u,w=min(r,key=lambda r:abs(((r[0]-s0)/(s1-s0)))) if L=='LH' else r[0]; ev[L]=(((u-s0)/(s1-s0)),(w-u)/(s1-s0))
        c['ev']=ev
        if len(ev)==4: out.append(c)
        if sym: # mirror: swap the sides and move by the phase of the other hind foot
            pass
    return out

TG={'canter':(0,.22,.29,.47),'gallop':(0,.10,.56,.46),'rcanter':(0,-.16+1,.17,.34)} # LH RH LF RF
cd=lambda a,b:abs((a-b+.5)%1-.5)
SW=lambda k:{'L':'R','R':'L'}[k]
def mirror(c,shift):
    o={}
    for k,v in c.items():
        if k in('ev','T'): continue
        m=k
        if k[0] in 'zxhm' and k[-2:] in LG: m=k[:-2]+SW(k[-2])+k[-1]
        elif k[:2] in('j1','j2','up','lo') and k[-2:] in LG: m=k[:-2]+SW(k[-2])+k[-1]
        elif k[:2] in('sc','sz','sy'): m=k[:2]+SW(k[-1])
        o[m]=np.roll(-v if k[0] in 'xyr' and k not in('yH','yW') else v,-int(round(shift*N)))
    o['T']=c['T']; o['ev']={SW(L[0])+L[1]:((e[0]-shift)%1,e[1]) for L,e in c['ev'].items()}; return o
def collect(g):
    out=[]
    for q in SEG[g]:
        for c in cycles(*q):
            sym=q[3]; cands=[c,mirror(c,c['ev']['RH'][0])]
            if sym:
                e=c['ev']; 
                if cd(e['RH'][0],.5)<.12 and cd(e['RF'][0]-e['LF'][0],.5)<.12: out+=cands
            else:
                t=TG[g]; f=lambda c:max(cd(c['ev'][L][0],t[i]) for i,L in enumerate(('LH','RH','LF','RF'))); b=min(cands,key=f)
                if f(b)<.11: out.append(b)
    return out
def cmean(x): a=np.exp(2j*np.pi*np.array(x)).mean(); return (np.angle(a)/2/np.pi)%1
def stand():
    A=[]
    for k in ('D1_ex03_KAN02_001','D1_061_KAN01_001','D1_053_KAN01_001','D1_055_KAN01_001','D1_ex05_KAN02_001'):
        nm,pa,of,Loc,W,P=take(k); ix={n:i for i,n in enumerate(nm)}; n=len(P); q=P/100; mv=np.abs(np.gradient(sm(q,9),axis=0)).max((1,2))*60; hip=(q[:,ix['LeftUpLeg'],1]+q[:,ix['RightUpLeg'],1])/2; wit=(q[:,ix['LeftShoulder'],1]+q[:,ix['RightShoulder'],1])/2; pi=np.degrees(np.arcsin(np.clip(W[:,ix['Spine1']][:,1,0],-1,1))); ok=(mv<.25)&(hip>.37)&(wit>.37)&(np.abs(pi)<14)
        for s,t in runs(ok):
            if t-s<12: continue
            m=(s+t)//2; h=W[m,ix['Spine1']][:,0]*[1,0,1]; h/=np.linalg.norm(h); up=np.array([0,1.,0]); c=(P[m,ix['LeftUpLeg']]+P[m,ix['RightUpLeg']]+P[m,ix['LeftShoulder']]+P[m,ix['RightShoulder']])/400; o={'yH':hip[m],'yW':wit[m]}
            for n_,j,sg in (('pel','Hips',-1),('lum','Spine',1),('tho','Spine1',1),('nec','Neck',1),('hea','Head',1)): x=W[m,ix[j]][:,0]*sg; o['p_'+n_]=np.degrees(np.arctan2(x[1],x@h))
            for sd,Sd in (('L','Left'),('R','Right')):
                for g,(u,lo,mm) in (('F',('Arm','ForeArm','Hand')),('H',('UpLeg','Leg','Foot'))):
                    A_,B_,C_,E_=[P[m,ix[Sd+j]]/100 for j in (u,lo,mm,mm+'_end')]; o['z'+g]=o.get('z'+g,0)+((E_-c)@h)/2
                    for t,p0,p1 in (('up',A_,B_),('lo',B_,C_),('m',C_,E_)): d=p1-p0; o[t+g]=o.get(t+g,0)+np.degrees(np.arctan2(d@h,-d[1]))/2
                d=P[m,ix[Sd+'Arm']]-P[m,ix[Sd+'Shoulder']]; o['sc']=o.get('sc',0)+np.degrees(np.arctan2(d@h,-d[1]))/2; o['sz']=o.get('sz',0)+((P[m,ix[Sd+'Arm']]/100-c)@h)/2
            A.append(o)
    return {k:np.median([a[k] for a in A]) for k in A[0]},{k:np.std([a[k] for a in A]) for k in A[0]},len(A)
if __name__=='__main__':
    np.set_printoptions(precision=1,suppress=True,linewidth=230)
    S0,SD,ns=stand(); print('stand',ns,{k:(round(float(v),3),round(float(SD[k]),3)) for k,v in S0.items()}); OUT={'stand':{k:float(v) for k,v in S0.items()}}
    for g in SEG:
        C=collect(g)
        if not C: print(g,'none'); continue
        keys=[k for k in C[0] if k not in('ev','T')]; A={k:np.mean([c[k] for c in C],0) for k in keys}; sd={k:np.mean(np.std([c[k] for c in C],0)) for k in keys}; T=np.mean([c['T'] for c in C]); ev={L:[round(float(cmean([c['ev'][L][0] for c in C])),3) if L!='LH' else 0,round(float(np.mean([c['ev'][L][1] for c in C])),3)] for L in LG}
        OUT[g]={k:np.round(v,5).tolist() for k,v in A.items()}; OUT[g].update(T=T,v=A['sp'].mean(),ev=ev); f=lambda k:A[k][::6]
        print('==',g,len(C),'cycles v %.2f S %.2f T %.2f hip %.3f wit %.3f'%(A['sp'].mean(),A['sp'].mean()*T,T,A['yH'].mean(),A['yW'].mean()),ev); print('  hip',f('yH')*1000-S0['yH']*1000,'wit',f('yW')*1000-S0['yW']*1000)
        for k in ('pel','lum','tho','nec','hea'): print('  ',k,'pitch',f('p_'+k)-S0['p_'+k],'(sd %.1f)'%sd['p_'+k],'yaw',f('y_'+k),'roll',f('r_'+k))
        print('   flex pel-tho',(f('p_pel')-S0['p_pel'])-(f('p_tho')-S0['p_tho']))
        for L in ('LF','LH')+(('RF','RH') if g not in('walk','trot','pace','amble') else ()): G_=L[1]; print('  ',L,'z',(f('z'+L)-S0['z'+G_])*100,'up',f('up'+L)-S0['up'+G_],'lo',f('lo'+L)-S0['lo'+G_],'m',f('m'+L)-S0['m'+G_])
        print('   sc L',f('scL')-f('p_tho')-S0['sc']+S0['p_tho'],'R',f('scR')-f('p_tho')-S0['sc']+S0['p_tho'],'sz',(f('szL')-S0['sz'])*100)
    json.dump(OUT,open(D+'cyc.json','w'))
