import bpy from 'bpy';
const D = bpy.data, C = bpy.context;
export function clay() {
  let m = D.materials.get('Clay'); if (!m) { m = D.materials.new('Clay'); m.diffuse_color = [.75, .72, .68, 1]; } return m;
}
export const VIEWS = {
  left: { label: 'Left', location: [3.2, -.10, .40], target: [0, -.10, .40], lens: 85 },
  right: { label: 'Right', location: [-3.2, -.10, .40], target: [0, -.10, .40], lens: 85 },
  front: { label: 'Front', location: [0, -3.4, .45], target: [0, 0, .40], lens: 100 },
  back: { label: 'Back', location: [0, 3.4, .55], target: [0, 0, .40], lens: 100 },
  q: { label: '3/4', location: [1.7, -2.3, .85], target: [0, -.10, .40], lens: 75 },
  top: { label: 'Top', location: [0.001, -.05, 3.6], target: [0, -.05, .4], lens: 85 },
  head: { label: 'Head left', location: [1.1, -.42, .68], target: [0, -.42, .655], lens: 95 },
  headq: { label: 'Head 3/4', location: [.55, -1.35, .78], target: [0, -.42, .65], lens: 110 },
  headf: { label: 'Head front', location: [0, -1.5, .66], target: [0, -.40, .65], lens: 110 },
  headd: { label: 'Head from above', location: [0, -1.35, 1.35], target: [0, -.40, .66], lens: 125 },
  paw: { label: 'Paw', location: [.45, -.75, .22], target: [.07, -.16, .06], lens: 95 },
  hind: { label: 'Hind', location: [.9, .75, .35], target: [.05, .25, .28], lens: 75 },
};
