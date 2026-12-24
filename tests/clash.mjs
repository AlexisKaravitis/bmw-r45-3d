// Turns the engine through two full turns and lists every pair of parts that touch, and how deep.
//   node tests/clash.mjs [step in degrees] [only groups matching this]      about a minute at 30 degrees
import { THREE, parts, by, bvh } from './load.mjs';
import { pose, valveOpen, SPRING_HOME } from '../site/motion.js';
// springs scale like in the viewer
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  D = Math.PI / 180;
export function mats(s) {
  const M = {};
  pose(s, M);
  const W = p => {
    const m = (M[p.group] || M.world).clone();
    if (p.file === 'valve_spring') {
      const sd = p.name.endsWith('_l') ? 1 : -1,
        side = p.name.includes('_in_') ? 1 : -1,
        d = V(sd * Math.cos(29 * D), side * Math.sin(29 * D), 0);
      if (!p.sp) {
        const a = p.g.attributes.position,
          v = V(0, 0, 0);
        let lo = 1e9,
          hi = -1e9;
        for (let i = 0; i < a.count; i++) {
          const t = v.fromBufferAttribute(a, i).dot(d);
          lo = Math.min(lo, t);
          hi = Math.max(hi, t);
        }
        const x = V(1, 0, 0).addScaledVector(d, -d.x).normalize();
        const b = new THREE.Matrix4().makeBasis(x, d.clone().cross(x), d);
        p.sp = { lo, len: hi - lo, b, inv: b.clone().invert() };
      }
      const n = p.name.replace('valve_spring_', ''),
        h = SPRING_HOME[n] || 0,
        k = (p.sp.len - (valveOpen(n, s.crank) - h)) / p.sp.len;
      m.multiply(
        p.sp.b
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(0, 0, p.sp.lo * (1 - k)).scale(V(1, 1, k)))
          .multiply(p.sp.inv),
      );
    }
    return m;
  };
  return { M, W };
}
const engine = /^(crank|cam|rod_|wrist_|lift_|push_|rock_|open_|input|cluster|gear_|output)/;
const near = parts
  .filter(p => p.group === 'world' || engine.test(p.group) || /shaft_turn|crank/.test(p.group))
  .filter(p => !/^(bolt|nut|frame|tank|seat)/.test(p.file));
const pick = process.argv[3] ? new RegExp(process.argv[3]) : /./;
const mov = near.filter(p => engine.test(p.group) && pick.test(p.group));
const st = c => ({ crank: c, wheel: 0, front: 0, shaft: 0, gear: 0, steer: 0, fork: 0, swing: 0 });
const bx = new THREE.Box3(),
  by_ = new THREE.Box3();
function depth(A, mA, Bp, mB) {
  // deepest vertex of A inside B
  const inv = mB.clone().invert().multiply(mA),
    a = A.g.attributes.position,
    v = V(0, 0, 0);
  let worst = 0,
    at = null;
  const box = Bp.box,
    t = { point: V(0, 0, 0) };
  const dir = V(0.371, 0.557, 0.743).normalize(),
    ray = new THREE.Ray();
  const idx = [];
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(inv);
    if (box.containsPoint(v)) idx.push(i);
  }
  const sk = Math.max(1, Math.floor(idx.length / 160));
  for (let j = 0; j < idx.length; j += sk) {
    const i = idx[j];
    v.fromBufferAttribute(a, i).applyMatrix4(inv);
    ray.origin.copy(v);
    ray.direction.copy(dir);
    const h = bvh(Bp).raycast(ray, THREE.DoubleSide).length;
    if (h % 2) {
      const r = bvh(Bp).closestPointToPoint(v, t);
      if (r && r.distance > worst) {
        worst = r.distance;
        at = v.clone();
      }
    }
  }
  return [worst, at];
}
export { depth, near, mov, st, V };
if (process.argv[1].endsWith('clash.mjs')) {
  const step = +process.argv[2] || 15,
    res = new Map();
  const T0 = Date.now();
  for (let c = 0; c < 720; c += step) {
    const { W } = mats(st(c));
    console.error(c, Date.now() - T0);
    const mm = new Map(near.map(p => [p, W(p)]));
    for (let i = 0; i < mov.length; i++) {
      const A = mov[i],
        mA = mm.get(A);
      bx.copy(A.box).applyMatrix4(mA);
      for (const Bp of near) {
        if (Bp === A || Bp.group === A.group) continue;
        if (engine.test(Bp.group) && mov.indexOf(Bp) >= 0 && mov.indexOf(Bp) < i) continue;
        by_.copy(Bp.box).applyMatrix4(mm.get(Bp));
        if (!bx.intersectsBox(by_)) continue;
        const rel = mA.clone().invert().multiply(mm.get(Bp));
        bvh(A);
        bvh(Bp);
        if (!A.bvh.intersectsGeometry(Bp.g, rel)) continue;
        const d = Math.max(depth(A, mA, Bp, mm.get(Bp))[0], depth(Bp, mm.get(Bp), A, mA)[0]);
        const k = A.name + ' × ' + Bp.name;
        if (!res.has(k)) res.set(k, {});
        res.get(k)[c] = d;
      }
    }
  }
  const rows = [...res]
    .map(([k, o]) => {
      const e = Object.entries(o).sort((a, b) => b[1] - a[1]);
      return [k, e.length, e[0][1], +e[0][0], o[0] ?? null];
    })
    .sort((a, b) => b[2] - a[2]);
  for (const r of rows)
    if (r[2] > 0.03) console.log(r[0].padEnd(44), 'poses', r[1], 'deepest', r[2].toFixed(3), 'at', r[3], 'home', r[4]?.toFixed(3));
  console.log('pairs touching', rows.length, 'ms', Date.now() - T0);
}
