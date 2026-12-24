// Step 1 of 3 in balancing the sources: renders each one alone at five listening places.
//   node tools/sound/fit_levels.mjs && python3 tools/sound/solve_levels.py && python3 tools/sound/write_levels.py
// how loud each struck tone, the intake and the hiss must be, for five real listening places
import { Voice, Ears, TUNING } from '../../site/engine-voice.js';
import * as A from './analyse.mjs';
import fs from 'fs';
const sr = 48000,
  Z = Array(9).fill(0),
  tg = JSON.parse(fs.readFileSync(new URL('./targets.json', import.meta.url))).clips;
const avg = (...k) =>
  A.F.map((_, i) => {
    const v = k.map(n => tg[n][i]).filter(x => x != null);
    return v.length ? v.reduce((a, b) => a + b) / v.length : null;
  });
const beh = avg('R65_stock_behind_idle'),
  mid = tg.R45_1979_c_behind_silencers_1080_lowcut_mic;
const behind = beh.map((v, i) => (i >= 13 && mid[i] != null ? (v + mid[i] - 6) / 2 : i < 4 ? null : v));
const cut = (t, a, b) => t.map((v, i) => (A.F[i] < a || A.F[i] > b ? null : v));
const CASES = [
  ['front970', 970, 0, [0.5, -1.25, 0.95], [1, 0, 0], 0, cut(tg.R45_1979_front_1m_idle970, 60, 11000)],
  ['front1220', 1220, 0, [0.9, -0.9, 0.95], [1, 0, 0], 0, cut(tg.R45_1979_same_bike_idle1220, 60, 11000)],
  ['side2200', 2200, 0.08, [1.4, 0.8, 0.9], [0, 1, 0], 0, cut(tg.R45_1979_b_rev2200, 60, 4100)],
  ['behind1000', 1020, 0, [0.35, 2.1, 0.6], [-1, 0, 0], 0, cut(behind, 60, 8200)],
  [
    'rider4000',
    4000,
    0.35,
    [0, 0.33, 1.42],
    [-1, 0, 0],
    1,
    cut(
      tg.airhead_rider_4000_load.map((v, i) => [-9, -11][i - 4] ?? (i === 6 ? -11 : v)),
      60,
      8200,
    ),
  ],
];
const comps = [['ex', { hit: Z, knock: Z, whirr: 0, intake: 0 }]];
for (let j = 0; j < 9; j++) {
  comps.push(['hit' + j, { hit: Z.map((_, i) => +(i === j)), knock: Z, whirr: 0, intake: 0, slap: 0 }]);
  comps.push(['knock' + j, { knock: Z.map((_, i) => +(i === j)), hit: Z, whirr: 0, intake: 0, slap: 1 }]);
}
comps.push(
  ['whirr', { hit: Z, knock: Z, whirr: 1, intake: 0 }],
  ['breath', { hit: Z, knock: Z, whirr: 0, intake: 1, hiss: 0 }],
  ['hiss', { hit: Z, knock: Z, whirr: 0, intake: 1, hiss: 1 }],
);
const pw = x => {
  const P = A.psd(x),
    o = [];
  for (let k = -16; k <= 10; k++) {
    const fc = 1000 * 2 ** (k / 3),
      a = Math.round((fc * 2 ** (-1 / 6) * 16384) / sr),
      b = Math.max(a + 1, Math.round((fc * 2 ** (1 / 6) * 16384) / sr));
    let s = 0;
    for (let i = a; i < b; i++) s += P[i];
    o.push(s);
  }
  return o;
};
const X = CASES.map(([n, rpm, th, p, r, ride]) =>
  comps.map(([k, t]) => {
    const v = new Voice(sr, t),
      e = new Ears(sr);
    e.place(p, r, !!ride, true);
    v.on = true;
    v.rpm = rpm;
    v.th = th;
    const N = sr * 2.1,
      x = new Float64Array(N),
      q = [0, 0];
    for (let i = -sr * 0.6; i < N; i++) {
      const y = v.step();
      if (k === 'ex') y[2] = y[3] = y[4] = 0;
      else if (k === 'breath' || k === 'hiss') y[0] = y[1] = y[2] = y[3] = 0;
      else y[0] = y[1] = y[4] = 0;
      e.mix(y, q);
      if (i >= 0) x[i] = q[0];
    }
    return pw(x);
  }),
);
X.forEach(c => {
  const b = comps.findIndex(x => x[0] === 'breath'),
    h = b + 1;
  c[h] = c[h].map((v, i) => Math.max(0, v - c[b][i]));
});
fs.writeFileSync(new URL('./levels.json', import.meta.url), JSON.stringify({ comps: comps.map(c => c[0]), X, CASES }));
console.log('rendered', comps.length * CASES.length);
