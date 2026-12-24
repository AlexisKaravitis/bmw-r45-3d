// Rolls, steers and bounces the bike, and lists parts that run into each other.   node tests/sweep.mjs
import { THREE, by, bvh, parts } from './load.mjs';
import { mats, st, depth } from './clash.mjs';
import { GEARS, BEVEL } from '../site/motion.js';
const sweep = (name, poses, rx, skip) => {
  const res = new Map(),
    a = new THREE.Box3(),
    b = new THREE.Box3();
  for (const [t, o] of poses) {
    const { W } = mats({ ...st(0), ...o });
    const mm = new Map(parts.map(p => [p, W(p)]));
    const mv = parts.filter(p => rx.test(p.group));
    for (const A of mv) {
      a.copy(A.box).applyMatrix4(mm.get(A));
      for (const Bp of parts) {
        if (Bp === A || Bp.group === A.group || (rx.test(Bp.group) && parts.indexOf(Bp) < parts.indexOf(A))) continue;
        if (skip?.test(A.name + Bp.name)) continue;
        b.copy(Bp.box).applyMatrix4(mm.get(Bp));
        if (!a.intersectsBox(b)) continue;
        const rel = mm.get(A).clone().invert().multiply(mm.get(Bp));
        bvh(A);
        bvh(Bp);
        if (!A.bvh.intersectsGeometry(Bp.g, rel)) continue;
        const d = Math.max(depth(A, mm.get(A), Bp, mm.get(Bp))[0], depth(Bp, mm.get(Bp), A, mm.get(A))[0]);
        const k = A.name + ' × ' + Bp.name;
        const r = res.get(k) || [0, 0, t];
        r[1]++;
        if (d > r[0]) {
          r[0] = d;
          r[2] = t;
        }
        res.set(k, r);
      }
    }
  }
  console.log('==', name, poses.length, 'poses');
  for (const [k, r] of [...res].sort((x, y) => y[1][0] - x[1][0])) if (r[0] > 0.2) console.log('  ', k, r[0].toFixed(2), 'at', r[2], 'in', r[1]);
};
const roll = [];
for (let i = 0; i < 24; i++) {
  const s = ((i * 360) / 9 / 24) * 3;
  roll.push([Math.round(s), { shaft: s, wheel: s * BEVEL, front: s * BEVEL, crank: 0 }]);
}
sweep('driveline rolling', roll, /shaft_turn|pinion|crown|rear_wheel|output/);
const w = [];
for (let i = 0; i < 12; i++) w.push([i * 30, { front: i * 30, wheel: i * 30, shaft: (i * 30) / BEVEL }]);
sweep('wheels', w, /wheel_turn/);
sweep(
  'steering',
  [-42, -30, -15, 0, 15, 30, 42].map(a => [a, { steer: a }]),
  /steering|fork_travel|front_wheel|lever|piston_slide/,
  /head_bearing|cable|hose/,
);
sweep(
  'suspension',
  [-60, -30, 0, 30, 60, 85, 105].map(a => [a, { fork: a, swing: a * 0.098 }]),
  /fork_travel|front_wheel|swing|strut|rear_wheel|cam_lever|trunnion|rod_slide/,
  /spring/,
);
