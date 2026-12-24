// Searches for the air box and hoses that give the notes heard from the saddle.   node tools/sound/fit_intake.mjs <seed>
import { Voice, Ears } from '../../site/engine-voice.js';
import * as A from './analyse.mjs';
import fs from 'fs';
const T = JSON.parse(fs.readFileSync(new URL('./targets.json', import.meta.url))).rider_4000_half_orders,
  seed0 = +process.argv[2] || 1;
let sd = seed0;
const R = () => {
  sd = (sd * 16807) % 2147483647;
  return sd / 2147483647;
};
export function err(p, show) {
  const k = (1.17 * 346 * 346) / p.vol,
    w = 2 * Math.PI * p.f,
    m = (1.17 * w * w) / k,
    tun = { mouth: m, choke: (1.17 * w) / m / p.q, vol: p.vol, run: p.run, hose: p.hose, uneven: p.un, intake: p.g };
  const v = new Voice(48000, tun),
    e = new Ears(48000);
  e.place([0.03, 0.33, 1.42], [-1, 0, 0], true, true);
  v.on = true;
  v.rpm = 4000;
  v.th = 0.35;
  const N = 48000 * 3,
    x = new Float64Array(N),
    q = [0, 0];
  for (let i = -24000; i < N; i++) {
    e.mix(v.step(), q);
    if (i >= 0) x[i] = q[0];
  }
  const h = Object.fromEntries(A.harm(x, 4000 / 60));
  let s = 0,
    W = 0,
    o = [];
  const K = Object.keys(T)
    .map(Number)
    .sort((a, b) => a - b);
  let off = 0,
    ow = 0;
  const wt = k => (k === 1 ? 0.4 : Number.isInteger(k) ? 1.2 : 0.6);
  for (const k of K) {
    off += wt(k) * (h[k] - T[k]);
    ow += wt(k);
  }
  off /= ow;
  for (const k of K) {
    const d = h[k] - off - T[k];
    s += wt(k) * Math.min(d * d, 400);
    W += wt(k);
    o.push(k + ':' + Math.round(h[k] - off) + '/' + T[k]);
  }
  return { e: Math.sqrt(s / W), o: o.join(' '), tun };
}
const B = { f: [90, 300], q: [0.6, 3], vol: [0.003, 0.01], run: [0.12, 0.22], hose: [0.08, 0.45], un: [0.05, 0.16], g: [0.15, 1.6] },
  K = Object.keys(B);
let best = null;
if (process.argv[2]) {
  for (let n = 0; n < 260; n++) {
    const p = {};
    for (const k of K) {
      const [a, b] = B[k];
      p[k] = !best || n < 90 ? a + (b - a) * R() : Math.max(a, Math.min(b, best.p[k] + (b - a) * (R() + R() + R() - 1.5) * 0.22 * (1 - n / 320)));
    }
    const r = err(p);
    if (!(r.e > 0)) continue;
    if (!best || r.e < best.e) best = { ...r, p };
  }
  console.log(best.e.toFixed(2), JSON.stringify(best.p), '\n', best.o, '\n', JSON.stringify(best.tun));
}
