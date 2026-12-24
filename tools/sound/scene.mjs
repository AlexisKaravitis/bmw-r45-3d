// Renders the engine as heard from the front, behind, the side or the saddle.   node tools/sound/scene.mjs
import { Voice, Ears } from '../../site/engine-voice.js';
import * as A from './analyse.mjs';
import fs from 'fs';
export const VIEW = {
  front: [[0.5, -1.25, 0.95], [1, 0, 0], 0],
  behind: [[0.35, 2.1, 0.6], [-1, 0, 0], 0],
  side: [[1.4, 0.8, 0.9], [0, 1, 0], 0],
  rider: [[0, 0.33, 1.42], [-1, 0, 0], 1],
};
export function scene(view, rpm, th, sec, o = {}) {
  const sr = 48000,
    v = new Voice(sr, o.tun || {}),
    e = new Ears(sr),
    [p, r, ride] = VIEW[view];
  e.place(p, r, !!ride, true);
  e.speed = e.v = o.speed || 0;
  v.on = true;
  const N = sec * sr,
    L = new Float64Array(N),
    R = new Float64Array(N),
    q = [0, 0];
  const F = typeof rpm === 'function' ? rpm : () => [rpm, th];
  for (let i = -sr * 0.7; i < N; i++) {
    const [a, b] = F(Math.max(0, i / sr));
    v.rpm = a;
    v.th = b;
    e.mix(v.step(), q);
    if (i >= 0) {
      L[i] = q[0];
      R[i] = q[1];
    }
  }
  return { L, R, v };
}
export function wav(name, L, R, g) {
  const n = L.length,
    b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(48000, 24);
  b.writeUInt32LE(192000, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(32767 * Math.tanh(L[i] * g)), 44 + i * 4);
    b.writeInt16LE(Math.round(32767 * Math.tanh(R[i] * g)), 46 + i * 4);
  }
  fs.writeFileSync(name, b);
}
export function stats(x, rpm, lab) {
  const s = [];
  for (let i = 0; i + 48000 * 1.5 <= x.length; i += 36000) s.push(A.f0(x.subarray(i, i + 72000)));
  console.log(
    lab,
    'rms',
    A.rms(x).toFixed(3),
    'found rpm',
    s.map(q => Math.round(q.hz * 60)).join(','),
    'period r',
    (s.reduce((a, q) => a + q.r1, 0) / s.length).toFixed(2),
  );
  console.log(
    '   kurt',
    [
      [20, 90],
      [90, 250],
      [250, 700],
      [700, 2000],
      [2000, 5000],
      [5000, 11000],
    ]
      .map(([a, b]) => {
        const y = A.bp(x, a, b);
        return a + '-' + b + ':' + A.kurt(y).toFixed(1) + '/r' + A.f0(y.subarray(0, 96000)).r1.toFixed(2);
      })
      .join(' '),
  );
  console.log(
    '   half-orders',
    A.harm(x, rpm / 60)
      .slice(0, 30)
      .map(q => q.join(':'))
      .join(' '),
  );
}
if (process.argv[1]?.endsWith('scene.mjs')) {
  for (const [v, r, t] of [
    ['front', 970, 0],
    ['behind', 1080, 0],
    ['rider', 4000, 0.35],
  ]) {
    const { L, R } = scene(v, r, t, 8, { speed: v === 'rider' ? 24 : 0 });
    stats(L, r, v + ' ' + r);
  }
}
