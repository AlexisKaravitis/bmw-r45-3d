// Searches for the silencer's hidden dimensions.   node tools/sound/fit_silencer.mjs <seed> <seconds>   then copy the winner into TUNING by hand
import { render } from './render.mjs';
import { TUNING } from '../../site/engine-voice.js';
import * as A from './analyse.mjs';
import fs from 'fs';
// target at the tailpipe: mean of the three stock exhausts, only where the exhaust rules the recording (63 to 1000 Hz)
const T = {
  63: -14,
  79: -7,
  99: -4.5,
  125: -11.5,
  157: -15,
  198: -22,
  250: -22,
  315: -23,
  397: -21,
  500: -14.5,
  630: -12.5,
  794: -19,
  1000: -20,
  1260: -21,
  1587: -24,
  2000: -26,
  2520: -27,
  3175: -28,
  4000: -30,
};
const T2 = {
  63: -13,
  79: -5,
  99: -6,
  125: -9,
  157: -13,
  198: -21,
  250: -23,
  315: -24,
  397: -21,
  500: -17,
  630: -14,
  794: -23,
  1000: -24,
  1260: -25,
  1587: -26,
  2000: -28,
  2520: -29,
  3175: -30,
  4000: -31,
};
const SR = +(process.env.SR || 48000);
const keys = ['L1', 'La', 'L2', 'Lb', 'Da', 'Db', 'chamber', 'wool', 'open', 'pipe', 'gas', 'tail'],
  lo = [0.06, 0.04, 0.08, 0.05, 0.016, 0.018, 0.1, 0, 0.6, 0.94, 0.02, 0],
  hi = [0.42, 0.4, 0.45, 0.4, 0.036, 0.034, 1.4, 3, 0.98, 0.998, 1.5, 400];
export const cost = (P, show) => {
  let c = 0;
  for (const [r, t, TT] of [
    [1000, 0, T],
    [1220, 0, T],
    [2200, 0.1, T2],
  ]) {
    const { o } = render(r, t, 1.4, P, 0.5, SR);
    const x = o[0].map((v, i) => v + o[1][i]);
    const n = A.third(x, SR);
    let off = 0,
      k = 0;
    for (const f in TT) {
      off += n[A.F.indexOf(+f)] - TT[f];
      k++;
    }
    off /= k;
    let e = 0;
    for (const f in TT) {
      const w = f <= 160 || (f >= 500 && f <= 630) ? 1.4 : 1,
        d0 = n[A.F.indexOf(+f)] - off - TT[f],
        d = f >= 1200 && d0 < 0 ? d0 * 0.25 : d0;
      e += w * Math.min(400, d * d);
    }
    c += e / k;
    if (show)
      console.log(
        r,
        t,
        Object.keys(TT)
          .map(f => f + ':' + (n[A.F.indexOf(+f)] - off).toFixed(0) + '/' + TT[f])
          .join(' '),
      );
  }
  const tot = P.L1 + P.L2;
  c += 200 * Math.max(0, tot - 0.7) ** 2 * 100 + (P.La > P.L2 * 1.2 ? 3 : 0);
  return Math.sqrt(c / 3);
};
if (process.argv[2]) {
  let sd = +process.argv[2];
  const R = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  const G = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.283 * R());
  let pop = [];
  const mk = () => Object.fromEntries(keys.map((k, i) => [k, lo[i] + R() * (hi[i] - lo[i])]));
  for (let i = 0; i < 22; i++) {
    const p = i ? mk() : Object.fromEntries(keys.map(k => [k, TUNING[k]]));
    pop.push([cost(p), p]);
  }
  const end = Date.now() + +process.argv[3] * 1000;
  let it = 0;
  while (Date.now() < end) {
    const j = it++ % pop.length,
      [a, b, c] = [0, 0, 0].map(() => pop[Math.floor(R() * pop.length)][1]),
      bst = pop.reduce((m, x) => (x[0] < m[0] ? x : m))[1],
      F = 0.4 + 0.4 * R(),
      q = { ...pop[j][1] };
    keys.forEach((k, i) => {
      if (R() < 0.7) q[k] = Math.min(hi[i], Math.max(lo[i], pop[j][1][k] + 0.6 * (bst[k] - pop[j][1][k]) * R() + F * (b[k] - c[k])));
    });
    const e = cost(q);
    if (e < pop[j][0]) pop[j] = [e, q];
  }
  pop.sort((x, y) => x[0] - y[0]);
  console.log(it, pop[0][0].toFixed(2), pop[1][0].toFixed(2), JSON.stringify(Object.fromEntries(keys.map(k => [k, +pop[0][1][k].toFixed(4)]))));
  cost(pop[0][1], 1);
  fs.writeFileSync('silencer-fit-' + process.argv[2] + '.json', JSON.stringify(pop.slice(0, 5)));
}
