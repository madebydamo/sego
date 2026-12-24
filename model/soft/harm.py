# smooth first guess for the simulation: how much each bone moves each node (build/soft/harm.npz). Run it after build.py.
import sys,os,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from solve import *
t=time.time(); B=Body(); B.harmonic(); np.savez(D+'harm.npz',J=B.JH,W=B.WH); print('harmonic %.0f s'%(time.time()-t))
