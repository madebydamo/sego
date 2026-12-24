# recorded strides -> small Fourier tables for viewer/gait.js. Phase 0 = left hind foot touches down (trunk), or this foot touches down (legs).
import os; import sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from ext import *
P_=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/../'; js=open(P_+'viewer/data.js').read(); rig=json.loads(js[js.index('"rig":')+6:js.index(',"parts"')]); H={b['n']:b['h'] for b in rig}
S0,_,_=stand(); K=H['Femur_L'][1]/S0['yH']; print('our hip height %.3f scale %.3f'%(H['Femur_L'][1],K))
def F(y,h): c=np.fft.rfft(y)/len(y); o=[c[0].real]; [o.extend([2*c[k].real,-2*c[k].imag]) for k in range(1,h+1)]; return np.array(o)
def ev(c,x): return c[0]+sum(c[2*k-1]*np.cos(2*np.pi*k*x)+c[2*k]*np.sin(2*np.pi*k*x) for k in range(1,len(c)//2+1))
def shift(c,s): # y(x) -> y(x+s)
    o=c.copy()
    for k in range(1,len(c)//2+1): w=2*np.pi*k*s; a,b=c[2*k-1],c[2*k]; o[2*k-1]=a*np.cos(w)+b*np.sin(w); o[2*k]=b*np.cos(w)-a*np.sin(w)
    return o
def avg(C): return {k:np.mean([c[k] for c in C],0) for k in C[0] if k not in('ev','T')},{L:(float(cmean([c['ev'][L][0] for c in C])) if L!='LH' else 0.,float(np.mean([c['ev'][L][1] for c in C]))) for L in LG},np.mean([c['T'] for c in C]),len(C)
def trunk(A,h=3):
    d=lambda k:A['p_'+k]-S0['p_'+k]; t={'yH':(A['yH']-S0['yH'])*K,'yF':(A['yW']-S0['yW'])*K,'fl':d('pel')-d('tho'),'th':-d('tho'),'nk':-d('nec'),'hd':-d('hea'),'yP':A['y_pel'],'yT':A['y_tho'],'rP':-A['r_pel'],'rT':A['r_tho']}; return {k:F(v,h) for k,v in t.items()}
def legs(A,E):
    o={}
    for L in LG:
        g=L[1]; s=E[L][0]; q={'up':A['up'+L]-S0['up'+g],'lo':A['lo'+L]-S0['lo'+g],'m':A['m'+L]-S0['m'+g],'z':(A['z'+L]-S0['z'+g])*K,'h':(A['h'+L]-np.percentile(A['h'+L],6))*K}
        if g=='F': q['sc']=A['sc'+L[0]]-A['p_tho']-S0['sc']+S0['p_tho']; q['sz']=(A['sz'+L[0]]-S0['sz'])*K
        o[L]={k:shift(F(v,6),s) for k,v in q.items()}; o[L]['duty']=E[L][1]
    return o
R={}
import ext
for g in ('walk','amble','pace','trot'):
    A,E,T,n=avg(collect(g)); t=trunk(A,4)
    for k in t: # both sides are the same: height signals repeat each half stride, turning signals change sign
        for j in range(1,5): 
            if (j%2==1)==(k in('yH','yF','fl','th','nk','hd')): t[k][2*j-1:2*j+1]=0
        if k[0] in 'yr' and k[1] in 'PT': t[k][0]=0
    l=legs(A,E); m={g_:{k:(l['L'+g_][k]+l['R'+g_][k])/2 for k in l['L'+g_]} for g_ in 'FH'}; R[g]=dict(trunk=t,legs={L:m[L[1]] for L in LG},ev=E,T=T,v=float(A['sp'].mean()),n=n)
C=[]; 
for tol in (.16,): 
    for q in SEG['canter']:
        for c in cycles(*q):
            for d in (c,mirror(c,c['ev']['RH'][0])):
                e=[d['ev'][L][0]%1 for L in ('LH','RH','LF','RF')]; f=max(cd(e[i],TG['canter'][i]) for i in range(4)); 
                if f<tol: C.append(d); print('canter cycle',q[:2],np.round(e,2),'%.2f'%f,'v %.2f'%d['sp'].mean())
A,E,T,n=avg(C); R['canter']=dict(trunk=trunk(A),legs=legs(A,E),ev=E,T=T,v=float(A['sp'].mean()),n=n)
Ar,Er,Tr,nr=avg([mirror(c,c['ev']['RH'][0]) for c in collect('rcanter')]); Ag,Eg,Tg,ng=avg(collect('gallop')); tr,tg=trunk(Ar),trunk(Ag); print('fast canter, first hind foot = left:',{k:np.round(v,2) for k,v in Er.items()},nr,'gallop',{k:np.round(v,2) for k,v in Eg.items()},ng)
best=min(np.arange(-.3,.3,.01),key=lambda s:np.sum((ev(shift(tr['fl'],s),np.arange(48)/48)-ev(tg['fl'],np.arange(48)/48))**2)); print('shift',best); t={k:(tg[k]+shift(tr[k],best))/2 for k in tg}; lr,lg=legs(Ar,Er),legs(Ag,Eg); R['gallop']=dict(trunk=t,legs={L:{k:(lr[L][k]+lg[L][k])/2 for k in lr[L]} for L in LG},ev=Eg,T=(Tg+Tr)/2,v=float((Ag['sp'].mean()+Ar['sp'].mean())/2),n=n)
for g,r in R.items():
    print('==',g,r['n'],'v %.2f -> %.2f m/s, stride %.2f -> %.2f m'%(r['v'],r['v']*K**.5,r['v']*r['T'],r['v']*r['T']*K),{k:(round(a,2),round(b,2)) for k,(a,b) in r['ev'].items()}); x=np.arange(48)/48
    print('   ',{k:'%.3g..%.3g'%(ev(v,x).min(),ev(v,x).max()) for k,v in r['trunk'].items()})
J=lambda o:o.tolist() if isinstance(o,np.ndarray) else {k:J(v) for k,v in o.items()} if isinstance(o,dict) else float(o) if isinstance(o,(np.floating,float)) else list(o) if isinstance(o,tuple) else o
json.dump(J(R),open(D+'tab.json','w'))
