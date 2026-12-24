# chooses poses that cover all gaits, all moods and the changes of the tempo of music: the farthest-point rule in the space of the joint rotations. sample.py 240 full, or sample.py 320 loud: poses of the listening mode (loud.cjs) that are far from those of full and act, and 24 others as a test, or sample.py 60 near: poses of the present motion (gaits, act_new.f64 and loud_all.f64) that are far from all simulated ones
import os; import sys,json,subprocess,numpy as np; D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/soft/'; n=int(sys.argv[1]); tag=sys.argv[2]
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from feat import *; NB=len(json.load(open(D+'../rig.json')))
feats=lambda a:np.concatenate([features(FD[g],a[:,:,:4]) for g in FD if g[0] in 'TFH'],1); read=lambda t:np.fromfile(D+t+'.f64').reshape(-1,NB,7); far=lambda F,O:np.min([np.linalg.norm(F-o,axis=1) for o in O],0)
if tag=='loud':
    subprocess.run([os.environ.get('NODE','node'),os.path.dirname(os.path.abspath(__file__))+'/loud.cjs',D+'loud_all.f64'],check=True,stderr=subprocess.DEVNULL); L=json.load(open(D+'loud_all.json')); a=read('loud_all'); F=feats(a); d=far(F,feats(np.concatenate([read('full'),read('act')]))); k=np.random.default_rng(5).permutation(len(a)); q=np.array([bool(L[j][4]) for j in k]); k=[*k[q][:10],*k[~q][:14]]; w=np.array([1.3 if l[0]=='stand' else 1. for l in L]); w[k]=0; i=[]; print('loudness poses',len(a),'distance to the others: median %.2f, 95%% %.2f, max %.2f'%tuple(np.percentile(d,[50,95,100])))
    while len(i)<n: i.append(int((d*w).argmax())); d=np.minimum(d,np.linalg.norm(F-F[i[-1]],axis=1))
    print('chosen',n,'left: median %.2f, 95%% %.2f, max %.2f'%tuple(np.percentile(d,[50,95,100])))
    for t,j in ((tag,i),(tag+'_test',k)): a[j].tofile(D+t+'.f64'); json.dump([L[x] for x in j],open(D+t+'.json','w'))
    sys.exit()
G=['walk','amble','pace','trot','canter','gallop']; M=['relaxed','proud','sneaky','sniffing','tired','happy','limping','boots']; L=[[g,m,s,round(i/20,3)] for g in G for m in M for s in ((.0,.5,1.) if m=='relaxed' else (.5,1.) if g in('canter','gallop') else (.5,)) for i in range(20)]+[['stand',m,.5,.1] for m in M]
json.dump(L,open(D+'full_all.json','w')); subprocess.run([os.environ.get('NODE','node'),os.path.dirname(os.path.abspath(__file__))+'/poses.cjs',D+'full_all.json',D+'full_all.f64'],check=True); subprocess.run([os.environ.get('NODE','node'),os.path.dirname(os.path.abspath(__file__))+'/tempo.cjs',D+'tempo.f64'],check=True,stderr=subprocess.DEVNULL); q=np.r_[np.fromfile(D+'full_all.f64'),np.fromfile(D+'tempo.f64')]; q.tofile(D+'full_all.f64'); L+=[['tempo','relaxed',.5,0]]*(q.size//NB//7-len(L)); a=q.reshape(-1,NB,7)
if tag=='near':
    a=np.r_[a,read('act_new'),read('loud_all')]; F=feats(a); d=far(F,feats(np.concatenate([read(t) for t in('full','act','loud')]))); i=[]; print('new poses',len(a),'distance to the old ones: median %.2f, 95%% %.2f, max %.2f'%tuple(np.percentile(d,[50,95,100])))
    while len(i)<n and d.max()>.55: i.append(int(d.argmax())); d=np.minimum(d,np.linalg.norm(F-F[i[-1]],axis=1))
    a[i].tofile(D+'near.f64'); print('chosen',len(i),'largest distance left %.2f'%d.max()); sys.exit()
F=feats(a); w=np.array([1.25 if l[1]=='relaxed' and l[0]!='tempo' else 1. for l in L]); i=[[l[0] for l in L].index('stand')]; d=np.full(len(L),9.)
while len(i)<n: d=np.minimum(d,np.linalg.norm(F-F[i[-1]],axis=1)); i.append(int((d*w).argmax()))
print('poses',len(L),'chosen',n,'largest distance left %.2f (median spread %.2f)'%(d.max(),np.median(np.linalg.norm(F-F.mean(0),axis=1)))); import collections; print(collections.Counter(L[k][0] for k in i),collections.Counter(L[k][1] for k in i)); json.dump([L[k] for k in i],open(D+tag+'.json','w')); a[i].tofile(D+tag+'.f64')
# test poses: between the training poses
rng=np.random.default_rng(3); T=[[g,m,float(rng.uniform(0,1)),float(rng.uniform(0,1))] for g in G for m in (['relaxed']*2+[M[int(rng.integers(1,8))]])]; json.dump(T,open(D+tag+'_test.json','w')); subprocess.run([os.environ.get('NODE','node'),os.path.dirname(os.path.abspath(__file__))+'/poses.cjs',D+tag+'_test.json',D+tag+'_test.f64'],check=True)
