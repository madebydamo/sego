# Cuts the dog out of the six face photos (GrabCut, started from the projected model). Usage: face_masks.py [check.jpg]
import sys,os; C=os.path.dirname(os.path.abspath(__file__))+'/'; sys.path[:0]=[C]
import cv2,numpy as np; from ras import *; from face import *
cv2.setNumThreads(2); J=json.load(open(C+'face_cams.json')); d,T,L=load('m'); de,Te,_=load('e'); A=np.r_[toHead(d*100),toHead(de*100)]; F=np.r_[T,Te+len(d)]; out=[]
BG={'A_3q':[[(0,0),(1540,0),(1540,90),(1000,60),(560,20),(330,70),(230,60),(180,150),(90,300),(60,700),(0,760)],[(1130,1040),(1540,520),(1540,1240),(1290,1240)]],
 'A_cone':[],'A_prof':[[(0,860),(700,905),(760,960),(780,990),(0,990)]],'A_right':[],'R_up':[],'A_front':[]}
for k in J['cams']:
    c=Cam(J['cams'][k]); im=cv2.imread(C+f'ref/F_{k}.jpg'); H,W=im.shape[:2]; q=max(1,round(max(H,W)/480)); s=cv2.resize(im,(W//q,H//q),interpolation=cv2.INTER_AREA); h,w=s.shape[:2]; p,z=c.px(A); p=p/[W/w,H/h]; m=np.zeros((h,w),'u1'); tri=p[F]; ok=(np.abs(tri)<4000).all((1,2)); [cv2.fillConvexPoly(m,t,1) for t in tri[ok].astype('i4')]
    r=int(1.1*c.f/np.median(z[:len(d)])/q); el=lambda r:cv2.getStructuringElement(2,(2*r+1,2*r+1)); g=np.full((h,w),2,'u1'); g[cv2.dilate(m,el(r))==0]=0; g[m>0]=3; g[cv2.erode(m,el(int(r*1.3)))>0]=1
    for b in BG[k]: cv2.fillPoly(g,[(np.array(b)/q).astype('i4')],0)
    b1,b2=np.zeros((1,65)),np.zeros((1,65)); cv2.grabCut(s,g,None,b1,b2,4,cv2.GC_INIT_WITH_MASK); r_=((g==1)|(g==3)).astype('u1'); r_=cv2.morphologyEx(r_,cv2.MORPH_OPEN,el(2)); n,l,st_,_=cv2.connectedComponentsWithStats(r_); r_=(l==1+np.argmax(st_[1:,4])).astype('u1'); r_=cv2.morphologyEx(r_,cv2.MORPH_CLOSE,el(6))
    M=cv2.resize(r_*255,(W,H),interpolation=cv2.INTER_CUBIC); cv2.imwrite(C+f'ref/F_{k}_mask.png',(M>127).astype('u1')*255); v=s.copy(); v[r_==0]=v[r_==0]//4+np.array([90,0,60],'u1'); cc,_=cv2.findContours(m,0,1); cv2.drawContours(v,cc,-1,(0,220,0),1); v=cv2.resize(v,(600,int(600*h/w))); out.append(v)
if len(sys.argv)>1: row=lambda a:np.hstack([np.pad(x,((0,max(y.shape[0] for y in a)-x.shape[0]),(0,4),(0,0))) for x in a]); cv2.imwrite(sys.argv[1],np.vstack([row(out[:3]),row(out[3:])]),[1,88])
