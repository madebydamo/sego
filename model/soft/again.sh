#!/usr/bin/env bash
# The whole skin again, after a change of the motion or of the shape: poses -> simulation -> weights -> corrections -> viewer/data.js. Prints the time of each step.
#   CORES=4 PY=python3 NODE=node model/soft/again.sh          everything (about 24 minutes with 8 cores: simulation 16, learning 8)
#   model/soft/again.sh learn                                 only from the finished simulations on (about 8 minutes)
#   model/soft/again.sh sim                                   only the poses and the simulations
#   model/soft/again.sh near                                  after a small change of the motion: keeps the old simulations and adds the new poses that are far from all old ones
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; cd "$here/.."; PY=${PY:-python3}; export NODE=${NODE:-node}; C=${CORES:-4}; S=build/soft; what=${1:-all}; SETS="full act loud"; [ -f $S/near.f64 ] && SETS="$SETS near"
step() { local t=$SECONDS n=$1; shift; echo "--- $n"; "$@"; echo "--- $n: $((SECONDS - t)) s"; }
many() { local p=() k; for ((k = 0; k < C; k++)); do OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 NUMBA_NUM_THREADS=1 "$PY" "$@" $k $C & p+=($!); done; for k in "${p[@]}"; do wait "$k"; done; }
export OMP_NUM_THREADS=$C OPENBLAS_NUM_THREADS=$C NUMBA_NUM_THREADS=$C
if [ "$what" = all ] || [ "$what" = sim ]; then
  rm -rf $S/out_full $S/out_full_test $S/out_act $S/out_act_test $S/out_loud $S/out_loud_test $S/out_near $S/near.f64 $S/w0.npz build/soft.npz build/m8_?.u8; SETS="full act loud"
  step "first weights" "$PY" coat/weights.py
  step "bone list for the poses" "$PY" coat/pack.py build ../viewer/data.js
  step "grid" "$PY" soft/build.py; step "first guess" "$PY" soft/harm.py
  step "poses of the gaits" "$PY" soft/sample.py 300 full
  step "poses of the actions" "$NODE" soft/acts.cjs - $S/act.f64; step "test poses of the actions" "$NODE" soft/acts.cjs soft/act_test.json $S/act_test.f64
  step "poses of the listening mode" "$PY" soft/sample.py 320 loud
elif [ "$what" = near ]; then
  "$NODE" soft/acts.cjs - $S/act_new.f64; "$NODE" soft/loud.cjs $S/loud_all.f64; rm -rf $S/out_near; step "new poses" "$PY" soft/sample.py 60 near; SETS="full act loud near"
fi
if [ "$what" != learn ]; then
  step "lower legs: grid" "$PY" soft/paw.py grid; step "lower legs: poses" "$PY" soft/paw.py pick full_all $([ -f $S/act_new.f64 ] && echo act_new || echo act)
  rm -rf $S/out_pawF $S/out_pawH; step "lower legs: simulation" many soft/paw.py sim; step "lower legs: learn" "$PY" soft/paw.py learn
  for t in $SETS full_test act_test loud_test; do step "simulation $t" many soft/run.py $t; done
fi
[ "$what" = sim ] && { echo "All: $SECONDS s"; exit; }
"$PY" soft/reweight.py first # the skins need the first weights
rm -rf $S/skin_*; for t in $SETS full_test act_test loud_test; do step "skins $t" many soft/skins.py $t; done
L=$(echo $SETS | tr ' ' +); step "bone weights" "$PY" soft/reweight.py $L; step "test on poses left out" "$PY" soft/fit.py $L; step "corrections" "$PY" soft/fit.py $L+full_test+act_test+loud_test
step "data.js" "$PY" coat/pack.py build ../viewer/data.js
n=$(stat -c %s ../viewer/data.js); sed -i -E "s/data-bytes=\"?[0-9]+\"?/data-bytes=\"$n\"/" ../viewer/index.html; echo "data-bytes $n. All: $SECONDS s"
