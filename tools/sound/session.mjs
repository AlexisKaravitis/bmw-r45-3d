// A whole session as the page would play it, saved as a .wav to listen to: start, tick over, blips, pull through the gears, shut the throttle, stop.
//   node tools/sound/session.mjs front|behind|side|rider  [folder]
import { Voice, Ears } from '../../site/engine-voice.js';
import { wav, VIEW } from './scene.mjs';
import { Drive } from '../../site/motion.js';
import * as A from './analyse.mjs';
const sr = 48000,
  view = process.argv[2] || 'behind',
  v = new Voice(sr),
  e = new Ears(sr),
  d = new Drive(),
  [p, r, ride] = VIEW[view];
e.place(p, r, !!ride, true);
const T = 22,
  L = new Float64Array(T * sr),
  R = new Float64Array(T * sr),
  q = [0, 0];
d.auto = true;
let bad = 0,
  pk = 0;
for (let i = 0; i < T * sr; i++) {
  const t = i / sr;
  if (i % 800 === 0) {
    if (t >= 0.3 && t < 0.32) {
      v.starter = 1;
    }
    const crank = t > 0.3 && t < 1.15;
    if (t >= 1.15 && !d.on && t < 20) {
      d.on = true;
      d.rpm = 700;
      v.starter = 0;
    }
    d.throttle = t < 1.15 ? 0 : t < 1.7 ? 0.06 : t < 5 ? 0 : t < 5.35 ? 0.5 : t < 6.4 ? 0 : t < 6.7 ? 0.7 : t < 8.5 ? 0 : t < 16 ? 1 : t < 20 ? 0 : 0;
    if (t > 20) d.on = false;
    if (t < 8.5) d.auto = false;
    else d.auto = true;
    if (!crank) d.step(800 / sr);
    v.trpm = crank ? 240 : d.rpm;
    v.th = d.shift > 0 ? 0 : d.throttle;
    v.on = d.on;
    e.speed = ride ? d.v : 0;
  }
  v.rpm += (v.trpm - v.rpm) * (v.trpm === 240 ? 3e-4 : 1.2e-3);
  e.mix(v.step(), q);
  L[i] = q[0];
  R[i] = q[1];
  if (!(Math.abs(q[0]) < 50)) bad++;
  pk = Math.max(pk, Math.abs(q[0]));
}
console.log(view, 'bad samples', bad, 'peak', pk.toFixed(2));
for (let t = 0; t < T; t += 1) process.stdout.write((20 * Math.log10(A.rms(L.subarray(t * sr, (t + 1) * sr)) / 2e-5)).toFixed(0) + ' ');
console.log();
wav((process.argv[3] || '.') + '/r45-' + view + '.wav', L, R, 0.9 / pk);
