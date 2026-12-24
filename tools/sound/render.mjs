// The five bare sources, before any listener: both tailpipes, both sides' valve gear, the air box
import { Voice } from '../../site/engine-voice.js';
import * as A from './analyse.mjs';
export function render(rpm, th, sec, tun = {}, pre = 1.5, sr = 48000) {
  const v = new Voice(sr, tun);
  v.on = true;
  v.rpm = rpm;
  v.th = th;
  v.Te = 430 + Math.min(420, th * 330 + rpm * 0.035);
  const n = sec * sr,
    o = [0, 1, 2, 3, 4].map(() => new Float64Array(n));
  for (let i = -pre * sr; i < n; i++) {
    const y = v.step();
    if (i >= 0) for (let k = 0; k < 5; k++) o[k][i] = y[k];
  }
  return { o, v };
}
if (process.argv[1].endsWith('render.mjs')) {
  for (const [r, t] of [
    [1000, 0],
    [2500, 0.15],
    [4000, 0.5],
    [7000, 1],
    [4000, 0],
  ]) {
    const t0 = Date.now(),
      { o, v } = render(r, t, 3);
    const ms = Date.now() - t0;
    console.log(
      r,
      t,
      'ms/s',
      (ms / 4.5).toFixed(0),
      'rms',
      o.map(x => A.rms(x).toFixed(4)).join(' '),
      'pmax-ish T',
      v.sides[0].T.toFixed(0),
      'fresh',
      v.sides[0].fresh.toFixed(2),
      'q',
      v.sides[0].q.toFixed(0),
    );
    for (const k of [0, 2, 4])
      console.log(
        '  src',
        k,
        A.third(o[k])
          .map(x => Math.round(x))
          .join(','),
      );
  }
}
