# writes the trunk tables into viewer/gait.js (between the marks)
import os; import json,re,numpy as np
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/build/motion/'; P=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/../viewer/gait.js'; R=json.load(open(S+'tab.json')); K=['yH','yF','fl','nk','hd','yP','yT','rP','rT']; out=[]
for g,r in R.items():
    o=[]
    for k in K:
        c=np.array(r['trunk'][k]); c=np.r_[c,np.zeros(9-len(c))][:9]
        if k in('rP','rT'): c=c*.7
        if k in('yP','yT'): c=c*.8
        if k[0] in 'yr' and k[1] in 'PT': c[0]=0
        if k=='fl': c[0]*=.5
        if k=='yF' and g=='canter': c[0]=-.018
        if k in('nk','hd'): c[0]=0; c=c*.8
        if k in('yH','yF'): c=c*1000  # millimetres
        q=[('%.1f'%x).rstrip('0').rstrip('.').replace('-0.','-.').replace('0.','.',1) if abs(x)<1 else ('%.1f'%x).rstrip('0').rstrip('.') for x in c]; q=['0' if x in('','-0','-','-.0','.0') else x for x in q]
        while len(q)>1 and q[-1]=='0': q.pop()
        o.append(k+': ['+', '.join(q)+']')
    out.append('  %s: { %s },'%(g,', '.join(o)))
import os
if os.path.exists(S+'fit_walk.json') and '<leg tables>' in open(P).read():
    KK=['st_dl','sw_dl','st_gm','sw_gm','st_sc','sw_sc','sw_h','sw_z']; ol=[]; n=lambda x,d:(('%.'+str(d)+'f')%x).rstrip('0').rstrip('.').replace('-0.','-.') if d else '%d'%round(x)
    for g in R:
        f=json.load(open(S+'fit_'+g+'.json')); ol.append('  %s: { %s },'%(g,', '.join(L+': ['+n(f[L]['Dn'],3)+', '+n(f[L]['base'],0)+', '+', '.join((n(x,2) if k=='sw_z' else n(x,0)).replace('-0','0') if (n(x,2) if k=='sw_z' else n(x,0)) in('-0',) else (n(x,2) if k=='sw_z' else n(x,0)) for k in KK for x in f[L][k])+']' for L in f)))
    s=open(P).read(); a,b='// <leg tables>\n','// </leg tables>\n'; s=s[:s.index(a)]+a+'const LT = {\n'+'\n'.join(ol)+'\n};\n'+s[s.index(b):]; open(P,'w').write(s)
s=open(P).read(); a,b='// <trunk tables>\n','// </trunk tables>\n'; t=a+'const TR = {\n'+'\n'.join(out)+'\n};\n'+b
s=s[:s.index(a)]+t+s[s.index(b)+len(b):] if a in s else s.replace("const LEGS = [",'''// Trunk and neck over one stride, measured on a real dog: Fourier rows [mean, cos1, sin1, cos2, sin2, ...], phase 0 = the left hind foot touches down.
// yH, yF: height of the croup and of the withers in mm. fl: bend of the back. nk, hd: slope of the neck and of the head. yP, yT, rP, rT: turn and roll of the pelvis and of the chest. Degrees.
// Source: dog motion capture by Zhang, Starke, Komura and Saito, "Mode-Adaptive Neural Networks for Quadruped Motion Control" (2018), CC BY-NC 4.0. Averaged over strides, smoothed and scaled to his size.
'''+t+"const LEGS = [",1)
open(P,'w').write(s)
