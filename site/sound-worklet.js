// Runs the engine's voice on the browser's audio thread, so the picture can never make it stutter.
import { Voice, Ears } from './engine-voice.js';
export class Player {
  constructor(sr) {
    this.v = new Voice(sr);
    this.e = new Ears(sr);
    this.sr = sr;
    this.to = { rpm: 0, th: 0, vol: 0 };
    this.src = this.q = new Float64Array(2);
    this.lev = 0.02;
    this.vol = 0;
    this.quiet = 0;
  }
  set(m) {
    Object.assign(this.to, m);
    this.v.on = !!m.on;
    this.v.starter = m.starter ? 1 : 0;
    this.e.speed = m.riding ? m.speed : 0;
    this.e.place(m.at, m.right, m.riding, this.quiet > this.sr);
  }
  fill(L, R) {
    const t = this.to,
      v = this.v,
      n = L.length;
    if (t.rpm < 5 && v.rpm < 5 && !v.starter) {
      this.quiet += n;
      if (this.quiet > this.sr * 1.5) {
        L.fill(0);
        R.fill(0);
        return;
      }
    } else this.quiet = 0;
    for (let i = 0; i < n; i++) {
      v.rpm += (t.rpm - v.rpm) * 9e-4;
      v.th += (t.th - v.th) * 1.5e-3;
      this.e.mix(v.step(), this.q);
      const l = this.q[0],
        r = this.q[1],
        a = Math.max(Math.abs(l), Math.abs(r));
      this.lev += (a - this.lev) * (a > this.lev ? 4e-4 : 1.2e-5);
      this.vol += (t.vol - this.vol) * 5e-4; // the ear settles to loud and quiet: 20 dB on the road comes out as about 10
      const g = (this.vol * 0.95) / Math.max(0.012, this.lev) ** 0.55;
      L[i] = Math.tanh(l * g);
      R[i] = Math.tanh(r * g);
    }
  }
}
if (typeof registerProcessor === 'function')
  registerProcessor(
    'r45',
    class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.p = new Player(sampleRate);
        this.port.onmessage = e => this.p.set(e.data);
      }
      process(i, o) {
        const c = o[0];
        this.p.fill(c[0], c[1] || new Float32Array(c[0].length));
        return true;
      }
    },
  );
