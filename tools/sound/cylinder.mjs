// The cylinder model against BMW's torque figures.   node tools/sound/cylinder.mjs
import { Voice } from '../../site/engine-voice.js';
for (const [r, t, nm] of [
  [1000, 0, 0],
  [2500, 1, 31],
  [4000, 1, 35.4],
  [5500, 1, 37.5],
  [7250, 1, 34.25],
  [4000, 0.2, 0],
  [4000, 0, 0],
]) {
  const v = new Voice(48000, {});
  v.on = true;
  v.rpm = r;
  v.th = t;
  let W = 0,
    n = 0,
    pm = 0,
    air = 0,
    last = v.deg,
    c = 0,
    pe = 0;
  for (let i = 0; i < 48000 * 2; i++) {
    const V0 = v.sides[0];
    v.step();
    if (i > 48000) {
      const a = ((v.deg % 720) * Math.PI) / 180,
        s = Math.sin(a),
        rod = Math.sqrt(0.118 ** 2 - (0.03075 * s) ** 2),
        dV = ((((Math.PI / 4) * 0.0049 * 0.03075 * s * (1 + (0.03075 * Math.cos(a)) / rod) * r * 6) / 48000) * Math.PI) / 180;
      W += V0.p * dV;
      pm = Math.max(pm, V0.p);
      if (v.deg > 118 && v.deg < 122) pe = V0.p;
      if (v.deg < last) c++;
      last = v.deg;
      if (v.deg > 610 && v.deg < 612) air = V0.m;
    }
  }
  const imep = W / c / 2.367e-4 / 1e5;
  console.log(
    r,
    t,
    'IMEP bar',
    imep.toFixed(2),
    'indicated Nm (both)',
    ((imep * 1e5 * 4.73e-4) / 4 / Math.PI).toFixed(1),
    'BMW brake',
    nm,
    'peak bar',
    (pm / 1e5).toFixed(0),
    'at exhaust opening',
    (pe / 1e5).toFixed(2),
    'charge',
    ((air / 2.8e-4) * 100).toFixed(0) + '%',
  );
}
