# reads a BVH file: names, parents, offsets (cm), world rotations and positions for each picture
import numpy as np,os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/motion/'
def rot(a,ax): c,s=np.cos(a),np.sin(a); R=np.zeros(a.shape+(3,3)); i,j=[(1,2),(2,0),(0,1)][ax]; R[...,ax,ax]=1; R[...,i,i]=R[...,j,j]=c; R[...,i,j]=-s; R[...,j,i]=s; return R
def read(f):
    nm,pa,of,ch,st=[],[],[],[],[]; L=open(f).read().split('MOTION'); cur=-1
    for l in L[0].splitlines():
        w=l.split()
        if not w: continue
        if w[0] in('ROOT','JOINT'): nm.append(w[1]); pa.append(cur); of.append(None); ch.append([]); new=len(nm)-1
        elif w[0]=='End': nm.append(nm[cur]+'_end'); pa.append(cur); of.append(None); ch.append([]); new=len(nm)-1
        elif w[0]=='{': st.append(cur); cur=new
        elif w[0]=='}': cur=st.pop()
        elif w[0]=='OFFSET': of[cur]=[float(x) for x in w[1:4]]
        elif w[0]=='CHANNELS': ch[cur]=w[2:]
    M=np.array([l.split() for l in L[1].strip().splitlines()[2:] if l.strip()],float); n=len(M); k=0; W=np.zeros((n,len(nm),3,3)); P=np.zeros((n,len(nm),3)); Loc=np.zeros((n,len(nm),3,3)); of=np.array(of)
    for j in range(len(nm)):
        R=np.tile(np.eye(3),(n,1,1)); p=np.tile(of[j],(n,1))
        for c in ch[j]:
            if 'position' in c: p[:,'XYZ'.index(c[0])]=M[:,k]
            else: R=R@rot(np.radians(M[:,k]),'XYZ'.index(c[0]))
            k+=1
        Loc[:,j]=R; q=pa[j]
        if q<0: W[:,j]=R; P[:,j]=p
        else: W[:,j]=W[:,q]@R; P[:,j]=P[:,q]+(W[:,q]@of[j])
    return nm,pa,of,Loc,W,P
