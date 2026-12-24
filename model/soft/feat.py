# joint rotations around each body part (same calculation as viewer/skin.js)
import os; import numpy as np,json
B_=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/'; _n=[r['name'] for r in json.load(open(B_+'rig.json'))]; ix={n:i for i,n in enumerate(_n)}
def _d():
    o={}
    for s in 'LR':
        o['F'+s]=[('T4','Scapula_'+s,(1,.7,.7)),('T4','Humerus_'+s,(1,.8,.8)),('Humerus_'+s,'Radius_'+s,(.8,.3,.3)),('Radius_'+s,'Metacarpus_'+s,(.45,.15,.15)),('T4','C5',(.5,.3,.3))]
        o['H'+s]=[('Pelvis','Femur_'+s,(1,.8,.8)),('Femur_'+s,'Tibia_'+s,(.8,.3,.3)),('Tibia_'+s,'Metatarsus_'+s,(.5,.15,.15)),('Pelvis','L3',(1,.7,.7))]
    for s in 'LR': o['E'+s]=[('Humerus_'+s,'Radius_'+s,(1,.4,.4)),('T4','Humerus_'+s,(.5,.5,.5))]; o['K'+s]=[('Femur_'+s,'Tibia_'+s,(1,.4,.4)),('Pelvis','Femur_'+s,(.5,.5,.5))]
    for s in 'LR': # lower legs with the paws
        for g,u,m,t in (('A','Radius_','Metacarpus_','F'),('B','Tibia_','Metatarsus_','H')): o[g+s]=[(u+s,m+s,(1,.6,.6)),(m+s,t+'D3P1_'+s,(1,.6,.6)),(t+'D3P1_'+s,t+'D3P3_'+s,(1,.5,.5))]
    o={'T':[('Pelvis','L3',(1,1,1)),('L3','T9',(1,1,1)),('T9','T1',(1,1,1)),('T1','C4',(.7,.7,.7)),('C4','Head',(.6,.6,.6))],**o}; return o
FD=_d()
def rotvec(p,q):
    p0,p1,p2,p3=np.moveaxis(p,-1,0); q0,q1,q2,q3=np.moveaxis(q,-1,0); x=p3*q0-p0*q3-p1*q2+p2*q1; y=p3*q1+p0*q2-p1*q3-p2*q0; z=p3*q2-p0*q1+p1*q0-p2*q3; w=p3*q3+p0*q0+p1*q1+p2*q2; s=np.where(w<0,-1.,1.); x,y,z,w=x*s,y*s,z*s,w*s; l=np.sqrt(x*x+y*y+z*z); k=np.where(l<1e-6,2.,2*np.arctan2(l,w)/np.maximum(l,1e-12)); return np.stack([x*k,y*k,z*k],-1)
def features(fd,W): return np.concatenate([rotvec(W[:,ix[a]],W[:,ix[b]])*np.array(s) for a,b,s in fd],1)
