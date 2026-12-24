# Makes the small model files in viewer/ear/models from the original ONNX files (sources: docs/listening.md).
#   python model/ear/pack.py <folder with segmentation.onnx voice.onnx sounds.onnx>
# The numbers are stored with 16 bit and become 32 bit again when the page loads them. This halves the size; the results stay the same to about 0.1 %.
import sys, os
import numpy as np, onnx
import onnxruntime as ort
from onnx import numpy_helper as nh, helper, TensorProto as T
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../viewer/ear/models'); tmp = sys.argv[2] if len(sys.argv) > 2 else src
def half(m, least=256):
    g = m.graph; new = []
    for t in list(g.initializer):
        if t.data_type != T.FLOAT: continue
        a = nh.to_array(t)
        if a.size < least or np.abs(a).max() > 60000: continue
        h = nh.from_array(a.astype(np.float16), t.name + '_h'); g.initializer.remove(t); g.initializer.append(h); new.append(helper.make_node('Cast', [h.name], [t.name], to=T.FLOAT, name='full_' + t.name))
    nodes = list(g.node); del g.node[:]; g.node.extend(new + nodes); return m
for name in ('segmentation', 'voice', 'sounds'):
    f, a = f'{src}/{name}.onnx', f'{tmp}/{name}.basic.onnx'; o = ort.SessionOptions(); o.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; o.optimized_model_filepath = a; o.intra_op_num_threads = 1; o.log_severity_level = 3
    s = ort.InferenceSession(f, o, providers=['CPUExecutionProvider']); m = half(onnx.load(a)); onnx.checker.check_model(m); onnx.save(m, f'{out}/{name}.onnx'); os.remove(a)
    o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.log_severity_level = 3; t = ort.InferenceSession(f'{out}/{name}.onnx', o, providers=['CPUExecutionProvider']); r = np.random.default_rng(1)
    shape = {'segmentation': (1, 1, 160000), 'voice': (1, 148, 80), 'sounds': (15600,)}[name]; x = {s.get_inputs()[0].name: (r.normal(size=shape) * (1 if name == 'voice' else .1)).astype('f4')}
    p, q = s.run(None, x)[0], t.run(None, x)[0]; print(f'{name:13} {os.path.getsize(f)/1e6:6.2f} MB -> {os.path.getsize(f"{out}/{name}.onnx")/1e6:6.2f} MB   largest difference {np.abs(p-q).max()/np.abs(p).max():.5f}')
