// The R45's voice, worked out from the engine itself and not from a recorded or repeated loop.
// Each cylinder is filled, squeezed, fired and emptied with BMW's bore, stroke, compression and valve timing. The pressure it lets go
// runs as waves through the two pipes, the crossover and the chambers of each silencer, at the lengths of the CAD model. The carburettors
// and the air box breathe the same way, and the valve gear ticks where the cam says. The parts that no drawing gives (the silencer's
// insides, how much the castings ring) were set by comparing the result with third-octave measurements of real R45 and R65 recordings.
const PI = Math.PI,
  RG = 287,
  P0 = 101325,
  BORE_A = (PI / 4) * 0.07 * 0.07,
  HALF = 0.03075,
  ROD = 0.118,
  SWEPT = BORE_A * 0.0615;
export const TUNING = {
  L1: 0.281,
  La: 0.2609,
  L2: 0.3127,
  Lb: 0.3219,
  Da: 0.03147,
  Db: 0.02573,
  chamber: 1.224,
  wool: 2.689,
  open: 0.8581,
  pipe: 0.9762,
  gas: 1.316,
  tail: 350,
  rise: 0.002,
  fade: 0.012,
  calm: 1,
  rough: 0.8,
  whirr: 6.3e-5,
  slap: 1,
  mouth: 0.01037,
  choke: 39600,
  vol: 0.0033,
  run: 0.146,
  hose: 0.335,
  uneven: 0.1,
  cross: 0.027,
  tick: 0.12,
  intake: 0.819,
  hiss: 0.000879,
  level: 1,
  hit: [0.00301, 0.00725, 0.00664, 0, 0, 0, 0, 0, 0],
  knock: [0, 0, 0, 0, 0.0167, 0.0179, 0.036, 0, 8.32e-5],
}; // how strongly each tone of the castings is struck by the valve gear, and by the gas
const MODES = [
  [290, 0.006],
  [470, 0.006],
  [640, 0.007],
  [980, 0.0045],
  [1430, 0.0035],
  [2150, 0.0028],
  [3050, 0.0022],
  [4300, 0.0017],
  [6400, 0.0012],
];

class Tube {
  // a pipe: one wave runs down it, one runs back
  constructor(len, d) {
    this.len = len;
    this.a = (PI / 4) * d * d;
    this.f = new Float32Array(2048);
    this.b = new Float32Array(2048);
    this.lf = this.lb = 0;
    this.fo = this.bo = 0;
    this.k = 0.5;
    this.g = 1;
    this.n = 10;
  }
  set(c, rho, sr) {
    this.n = Math.max(1.01, (this.len / c) * sr);
    this.y = this.a / (rho * c);
  }
  read(w, steep) {
    // strong waves travel a little faster at their crest, which sharpens them
    let n = this.n,
      i = Math.floor(n),
      x = n - i,
      p = w - i,
      v = this.f[p & 2047] * (1 - x) + this.f[(p - 1) & 2047] * x;
    if (steep) {
      n = Math.max(1.01, this.n * (1 - Math.max(-0.12, Math.min(0.12, v * steep))));
      i = Math.floor(n);
      x = n - i;
      p = w - i;
      v = this.f[p & 2047] * (1 - x) + this.f[(p - 1) & 2047] * x;
      n = this.n;
      i = Math.floor(n);
      x = n - i;
      p = w - i;
    }
    this.lf += (v - this.lf) * this.k;
    this.fo = this.lf * this.g;
    v = this.b[p & 2047] * (1 - x) + this.b[(p - 1) & 2047] * x;
    this.lb += (v - this.lb) * this.k;
    this.bo = this.lb * this.g;
  }
}
const orifice = r => (r <= 0.54 ? 0.673 : r >= 1 ? 0 : 0.673 * Math.sqrt(1 - ((r - 0.54) * (r - 0.54)) / 0.2116));
const cam = (a, k) => {
  let d = (a - k) % 720;
  if (d > 360) d -= 720;
  if (d < -360) d += 720;
  return d > -140 && d < 140 ? Math.max(0, 10.656 * Math.cos((d * PI) / 360) - 3.9) * 1.39e-3 : 0;
};

const EVENTS = [121, 368, 341, 588],
  FORCE = [0.5, 1, 0.5, 1]; // exhaust opens, exhaust shuts, inlet opens, inlet shuts
const meet = (A, B, l, w) => {
  const q = (2 * (A.y * A.fo + B.y * B.bo)) / (A.y + B.y + l);
  A.b[w & 2047] = q - A.fo;
  B.f[w & 2047] = q - B.bo;
};
export class Voice {
  constructor(sr, tuning = {}) {
    this.sr = sr;
    this.P = { ...TUNING, ...tuning };
    const P = this.P;
    this.w = 0;
    this.deg = 0;
    this.rpm = 0;
    this.th = 0;
    this.on = false;
    const K = k => 1 - (1 - k) ** (24000 / sr);
    this.K = { u: K(0.6), n: K(0.55), j: K(0.5), t: K(0.8), r: K(0.42) };
    this.amp = Math.sqrt(sr / 24000);
    this.dh = Math.exp(-1 / (0.0006 * sr));
    this.dr = Math.exp(-1 / (0.016 * sr));
    this.seed = 12345;
    this.wander = 0;
    this.a0 = 0;
    this.jit = 0;
    this.fire = 0;
    this.crank = 0;
    this.sides = [0, 1].map(i => {
      const s = {
        i,
        off: i * 360,
        m: SWEPT * 0.5 * 1.18,
        T: 400,
        fresh: 0.5,
        p: P0,
        dp: 0,
        burnt: 1,
        q: 0,
        eta: 1,
        dur: 55,
        adv: 12,
        Tp: 500,
        head: new Tube(i ? 0.67 : 0.641, 0.032),
        link: new Tube(0.101, 0.032),
        c1: new Tube(P.L1, 0.083),
        t1: new Tube(P.La, P.Da),
        c2: new Tube(P.L2, 0.083),
        t2: new Tube(P.Lb, P.Db),
        run: new Tube(P.run, 0.032),
        hose: new Tube(P.hose * (i ? 1 - P.uneven : 1 + P.uneven), 0.04),
        refl: 0,
        tu: 0,
        U: 0,
        Ui: 0,
        Uo: 0,
        ev: 0,
        nz: 0,
        nz2: 0,
        pop: 0,
        raw: 0,
        last: 0,
        y1: new Float64Array(9),
        y2: new Float64Array(9),
        jt: new Float64Array(4),
        done: new Uint8Array(4),
        gasU: 0,
        un: 0,
        x0: 0,
        lit: 0,
        vt: 0,
        jn: 0,
        nz3: 0,
        xo: 0,
        hit: 0,
        rat: 0,
        low: 0,
        hitn: 0,
        slap: 0,
      };
      s.c1.g = s.c2.g = 1 - 0.1 * P.chamber;
      s.c1.k = s.c2.k = K(1 - 0.6 * P.chamber);
      s.head.g = s.link.g = P.pipe;
      s.head.k = s.link.k = s.t1.k = s.t2.k = K(0.8);
      s.t1.g = s.t2.g = 0.99;
      s.run.k = s.hose.k = K(0.7);
      s.run.g = 0.985;
      s.hose.g = 0.97;
      return s;
    });
    this.x = new Tube(0.3, P.cross);
    this.x.g = P.pipe;
    this.x.k = K(0.8);
    this.box = 0;
    this.sn = 0;
    this.modes = MODES.map(([f, d], i) => {
      const r = Math.exp(-1 / (d * sr));
      return [2 * r * Math.cos((2 * PI * f) / sr), -r * r, (1 - r) * 6 * P.hit[i], (1 - r) * 6 * P.knock[i]];
    });
    this.out = new Float64Array(5);
    this.b1 = this.b2 = 0;
    this.ta = 1 - Math.exp(-1 / (P.rise * sr));
    this.td = 1 - Math.exp(-1 / (P.fade * sr));
    this.kb = 1 - Math.exp((-2 * PI * 95) / sr);
    this.starter = 0;
    this.st = 0;
    this.sp = this.sm = this.sr2 = this.sf = 0;
    this.chain = 0;
    this.chL = 0;
    this.slow = 0;
    this.prev = new Float64Array(5);
    this.Te = 480;
    this.retune();
  }
  rnd() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x40000000 - 1;
  }
  retune() {
    const T = this.Te,
      c = Math.sqrt(1.36 * RG * T),
      rho = P0 / RG / T,
      c2 = Math.sqrt(1.37 * RG * (T * 0.82)),
      r2 = P0 / RG / (T * 0.82),
      sr = this.sr;
    for (const s of this.sides) {
      s.head.set(c, rho, sr);
      s.link.set(c, rho, sr);
      for (const k of ['c1', 't1', 'c2', 't2']) s[k].set(c2, r2, sr);
      s.run.set(346, 1.17, sr);
      s.hose.set(346, 1.17, sr);
    }
    this.x.set(c, rho, sr);
  }
  // one sample. Fills out[]: left tailpipe, right tailpipe, left valve gear, right valve gear, air box. In pascals at one metre, or nearly
  step() {
    const P = this.P,
      sr = this.sr,
      dt = 1 / sr,
      w = ++this.w,
      th = this.th,
      a0 = this.deg % 360;
    if (!(w & 63)) this.retune();
    if (!(w & 1023)) this.wander += (this.rnd() * 0.034 - this.wander) * 0.16;
    if (a0 < this.a0) this.jit = this.rnd() * Math.min(0.035, 30 / (this.rpm + 100));
    this.a0 = a0;
    const rp = Math.max(0, this.rpm),
      rip = rp > 60 ? Math.min(0.16, 0.05 * (1000 / rp) ** 2) : 0,
      a2 = ((this.deg % 360) * PI) / 180,
      spd = rp * (1 + (rp > 400 ? this.wander + this.jit : 0) + rip * Math.sin(a2 - 0.3)),
      dd = spd * 6 * dt;
    this.deg = (this.deg + dd) % 720;
    const x = this.x;
    x.read(w, 0);
    let boxIn = 0,
      hot = 0;
    for (const s of this.sides) {
      const a = (this.deg + s.off) % 720,
        ar = (a * PI) / 180,
        sn = Math.sin(ar),
        rod = Math.sqrt(ROD * ROD - HALF * HALF * sn * sn),
        pos = HALF * (1 - Math.cos(ar)) + ROD - rod,
        V = SWEPT / 8.2 + BORE_A * pos,
        dV = (BORE_A * (HALF * sn * (1 + (HALF * Math.cos(ar)) / rod)) * dd * PI) / 180;
      s.head.read(w, 2.2e-6);
      s.link.read(w, 1.4e-6);
      s.c1.read(w);
      s.t1.read(w);
      s.c2.read(w);
      s.t2.read(w);
      s.run.read(w);
      s.hose.read(w);
      // spark and burn
      if (a < s.last) {
        s.burnt = 0;
      }
      s.last = a;
      if (!s.lit && a > 600) {
        s.lit = 1;
        const f = s.fresh,
          rich = Math.min(1, f * 1.15),
          weak = 1 - Math.min(1, s.m / 1.3e-4),
          rough = 0.06 + P.rough * weak;
        s.adv = rp < 1500 ? 9 : Math.min(32, 9 + (rp - 1500) / 65);
        s.dur = 58 + 30 * weak + this.rnd() * (5 + 34 * weak);
        s.eta =
          Math.max(0.25, (s.i ? 1 - P.uneven : 1 + P.uneven) * 0.975 + (this.rnd() + this.rnd()) * 0.7 * rough) *
          (f > 0.33 && this.on && !(this.rnd() > 0.985 && weak > 0.5) ? 1 : 0);
        s.q = ((s.m * f) / 15.4) * 43.4e6 * 0.8 * s.eta * rich;
        s.un = s.eta ? 0 : s.m * f;
        s.x0 = 0;
      }
      if (a > 300 && a < 600) s.lit = 0;
      let dQ = 0;
      const b = a > 540 ? a - 720 + s.adv : a + s.adv;
      if (b > 0 && b < s.dur * 1.6 && s.q) {
        const z = b / s.dur,
          xb = 1 - Math.exp(-5 * z * z * z);
        dQ = s.q * Math.max(0, xb - s.x0);
        s.x0 = xb;
      }
      // valves
      const le = cam(a, 244),
        li = cam(a, 464),
        Ae = Math.min(PI * 0.03 * le, 6.2e-4) * 0.7,
        Ai = Math.min(PI * 0.032 * li, 7e-4) * 0.7,
        cv = RG / 0.33;
      let me = 0,
        he = 0,
        mi = 0,
        hi = 0;
      const pp = Math.max(2e4, P0 + 2 * s.head.bo + s.U / s.head.y);
      if (Ae > 1e-8) {
        const out = s.p > pp,
          pu = out ? s.p : pp,
          Tu = out ? s.T : s.Tp,
          q = ((Ae * pu) / Math.sqrt(RG * Tu)) * orifice(out ? pp / s.p : s.p / pp);
        me = out ? q : -q;
        he = me * (cv + RG) * Tu;
        if (out) s.Tp += (Math.min(1500, s.T) - s.Tp) * Math.min(1, (q * dt) / 6e-5);
      }
      const ip = Math.max(1e4, P0 + 2 * s.run.bo - s.Ui / s.run.y || P0);
      if (Ai > 1e-8) {
        const inn = ip > s.p,
          pu = inn ? ip : s.p,
          Tu = inn ? 310 : s.T,
          q = ((Ai * pu) / Math.sqrt(RG * Tu)) * orifice(inn ? s.p / ip : ip / s.p);
        mi = inn ? q : -q;
        hi = mi * (cv + RG) * Tu;
      }
      const m0 = s.m;
      let E = s.m * cv * s.T + (hi - he) * dt - s.p * dV + dQ - (s.T - 430) * (0.0085 + 0.16 * pos) * (70 + 7e-4 * Math.min(s.p, 3e6)) * dt;
      s.m = Math.max(4e-6, s.m + (mi - me) * dt);
      if (mi > 0) s.fresh = (s.fresh * m0 + mi * dt) / s.m;
      if (dQ) s.fresh = Math.max(0, s.fresh * (1 - Math.min(1, (dQ / (s.q + 1e-9)) * 1.02)));
      s.T = Math.max(220, Math.min(3000, E / (s.m * cv)));
      const np = (s.m * RG * s.T) / V;
      s.dp += ((np - s.p) * sr - s.dp) * 0.5;
      s.p = np;
      // the port: gas that leaves the cylinder drives a wave into the pipe, with the rush of the valve on it
      const Tg = Math.max(300, s.Tp),
        Ug = (me * RG * Math.min(Tg, this.Te * 1.15)) / P0;
      s.U += (Ug - s.U) * this.K.u;
      const n1 = this.rnd();
      s.nz += (n1 * this.amp - s.nz) * this.K.n;
      const jet = Ae > 1e-8 ? Math.abs(me) * (s.p > pp * 1.05 ? 1 : 0.35) : 0;
      if (me > 0 && s.un > 0 && this.on) {
        s.gasU = (s.gasU || 0) + s.un;
        s.un = 0;
      }
      if (s.gasU > 1.2e-5 && this.rnd() > 1 - 14 * dt) {
        s.pop = Math.min(1, s.gasU / 9e-5);
        s.gasU = 0;
      }
      if (s.pop > 0.002) {
        s.pop *= Math.exp(-dt / 0.0016);
      } else s.pop = 0;
      s.head.f[w & 2047] = s.head.bo * 0.97 + s.U / s.head.y + s.nz * jet * 9e4 * P.gas + s.pop * (6500 + 2500 * s.nz);
      hot += Math.abs(me) * Math.min(Tg, 1200);
      // crossover, silencer, open end
      const hd = s.head,
        k = s.link,
        xi = s.i ? x.fo : x.bo,
        pj = (2 * (hd.y * hd.fo + k.y * k.bo + x.y * xi)) / (hd.y + k.y + x.y);
      hd.b[w & 2047] = pj - hd.fo;
      k.f[w & 2047] = pj - k.bo;
      s.xo = pj - xi;
      const W = P.wool * s.c1.y * 0.25;
      meet(k, s.c1, W, w);
      meet(s.c1, s.t1, W, w);
      meet(s.t1, s.c2, W, w);
      meet(s.c2, s.t2, W * 0.3, w);
      const e = s.t2;
      s.refl += (-e.fo * P.open - s.refl) * this.K.r;
      e.b[w & 2047] = s.refl;
      const Ut = (e.fo - s.refl) * e.y;
      s.vt = (s.vt || 0) + (Math.abs(Ut) - (s.vt || 0)) * 0.02;
      s.nz2 += (this.rnd() * this.amp - s.nz2) * this.K.t;
      const dU = (Ut - s.Uo) * sr;
      s.Uo = Ut;
      const u = Ut / e.a,
        fl = ((u * u) / (1 + Math.abs(u) * P.calm)) * (u > 0 ? 1 : 0.3);
      s.tu += (fl - s.tu) * (fl > s.tu ? this.ta : this.td); // the hiss of the gas rises quickly and dies away slowly

      this.out[s.i] = dU * 0.1 + s.nz2 * s.tu * 7e-5 * P.tail;
      // intake: valve, throttle slide, hose, air box
      const r = s.run,
        h = s.hose;
      s.Ui += ((mi * RG * 305) / P0 - s.Ui) * this.K.u;
      if (!(s.Ui === s.Ui)) s.Ui = 0;
      s.nz3 = this.rnd();
      r.f[w & 2047] = r.bo * 0.97 - s.Ui / r.y;
      const At = 6.157e-4 * (0.0068 * (s.i ? 0.74 : 1.16) + 0.74 * th ** 1.4 * (s.i ? 1 - P.uneven : 1)),
        K = 1.17 / 2 / (At * 0.75) ** 2,
        D = 2 * (h.fo - r.fo),
        Zt = 1 / r.y + 1 / h.y,
        U = (Math.sign(D) * (Math.sqrt(Zt * Zt + 4 * K * Math.abs(D)) - Zt)) / (2 * K);
      const vj = U / At;
      s.jn = (s.jn || 0) + (this.rnd() * this.amp - (s.jn || 0)) * this.K.j;
      const nj = s.jn * vj * vj * At * 90 * P.hiss;
      r.b[w & 2047] = r.fo + U / r.y + nj;
      h.b[w & 2047] = h.fo - U / h.y + nj;
      const Ub = h.bo * h.y * 2 - this.box * h.y;
      h.f[w & 2047] = this.box - h.bo;
      boxIn += Ub;
      // valve gear: each valve is taken up, opened and set down again. Piston and gas load knock on the castings
      if (rp > 80)
        for (let j = 0; j < 4; j++) {
          let d = a - EVENTS[j] - s.jt[j];
          if (d < 0) d += 720;
          if (d < dd * 1.5 && !s.done[j]) {
            s.done[j] = 1;
            const g = FORCE[j] * (rp / 1000) ** 0.9 * (0.62 + 0.5 * Math.abs(this.rnd())) * (s.i ? 0.92 : 1) * (j > 1 ? 0.85 : 1.1);
            s.hit += g * P.tick;
            s.rat += g * (1 - P.tick) * 0.45;
            s.jt[j] = this.rnd() * 3;
          } else if (d > 30) s.done[j] = 0;
        }
      s.hit *= this.dh;
      s.rat *= this.dr;
      s.slap += (Math.max(0, s.dp) * 6e-10 + (a < 40 ? s.p * sn * 1.6e-7 * P.slap : 0) - s.slap) * 0.2;
      const nn = this.rnd(),
        ex = (s.hit + s.rat) * nn,
        ek = s.dp * 1.1e-9 * (0.6 + 0.4 * nn) + s.slap * P.slap * 0.5;
      let y = 0;
      for (let j = 0; j < 9; j++) {
        const q = this.modes[j],
          v = q[0] * s.y1[j] + q[1] * s.y2[j] + ex * q[2] + ek * q[3];
        s.y2[j] = s.y1[j];
        s.y1[j] = v;
        y += j & 1 ? -v : v;
      }
      this.out[2 + s.i] = y;
    }
    x.f[w & 2047] = this.sides[0].xo;
    x.b[w & 2047] = this.sides[1].xo;
    // air box and its mouth
    this.box += (((boxIn - this.sn) * 1.17 * 346 * 346) / P.vol) * dt;
    this.box *= 0.9995;
    const sn0 = this.sn;
    this.sn += (((this.box - this.sn * P.choke) * P.mouth) / 1.17) * dt;
    this.sf = (this.sf || 0) + (this.rnd() - (this.sf || 0)) * 0.3;
    const us = this.sn / (P.mouth * 0.16);
    const by = ((this.sn - sn0) * sr * 0.094 + this.sf * us * us * 0.0012 * P.hiss) * P.intake;
    this.b1 += (by - this.b1) * this.kb;
    this.b2 += (by - this.b1 - this.b2) * this.kb;
    this.out[4] = by - this.b1 - this.b2; // recordings made on the bike are thin below 110 Hz, and so is this
    // timing chain, gears and bearings: a soft whirr that follows the teeth
    this.chain = (this.chain + (dd * 18) / 360) % 1;
    this.chL += (this.rnd() - this.chL) * 0.6;
    const wh =
      (this.chL * (0.75 + 0.25 * Math.sin(2 * PI * this.chain)) * (1 + 0.55 * Math.sin(a2 * 1 - 0.6) + 0.25 * Math.sin(2 * a2 + 1)) +
        0.1 * Math.sin(2 * PI * this.chain)) *
      P.whirr *
      0.05 *
      (rp / 1000) ** 1.2;
    this.out[2] += wh;
    this.out[3] += wh * 0.8;
    // starter motor: its pinion meshes 9 teeth with the flywheel's 93, and it labours at each compression
    if (this.starter > 0 || this.st > 0.001) {
      this.st += ((this.starter ? 1 : 0) - this.st) * (this.starter ? 0.002 : 0.004);
      if (this.starter && !this.clunk) {
        this.clunk = 1;
        this.sides[0].hit += 9;
        this.sides[0].rat += 5;
      }
      if (!this.starter) this.clunk = 0;
      this.sr2 += (this.rnd() - this.sr2) * 0.02;
      const f = ((Math.min(rp, 330) * 93) / 60) * (1 - 0.2 * Math.cos(a2) + this.sr2 * 0.5);
      this.sp = ((this.sp || 0) + f * dt) % 1;
      this.sm = ((this.sm || 0) + (((f / 9) * 25) / 4) * dt) % 1;
      const g = this.st * 0.05,
        t = 2 * PI * this.sp,
        y =
          g *
            (Math.sin(t) * 0.6 +
              Math.sin(2 * t + 0.5) * 0.5 +
              Math.sin(3 * t) * 0.3 +
              Math.sin(5 * t + 1) * 0.12 +
              1.5 * this.chL * (1 + Math.sin(t))) *
            (0.75 - 0.25 * Math.cos(a2)) +
          g * 0.4 * Math.sin(2 * PI * this.sm);
      this.out[2] += y;
      this.out[3] += y * 0.7;
    }
    const Tt = 430 + Math.min(420, th * 330 + rp * 0.035);
    this.Te += (Tt - this.Te) * dt * 0.8;
    return this.out;
  }
}

// Where everything sits on the bike, in metres: x to its left, y to the back, z up. The listener hears each source direct and off the ground.
const SPOTS = [
  [0.23, 1.12, 0.37],
  [-0.23, 1.12, 0.37],
  [0.29, 0.02, 0.4],
  [-0.29, 0.05, 0.4],
  [0, 0.22, 0.56],
];
export class Ears {
  constructor(sr) {
    this.sr = sr;
    this.w = 0;
    this.buf = SPOTS.map(() => new Float32Array(8192));
    this.taps = SPOTS.map(() => [0, 1].map(() => ({ d: 100, g: 0, e: 100, h: 0, D: 100, G: 0, E: 100, H: 0, k: 1, K: 1, l: 0, m: 0 })));
    this.wind = [0, 0];
    this.speed = 0;
    this.v = 0;
    this.air = [0, 0, 0, 0];
    this.seed = 99;
    this.room = [1031, 1327, 1873, 2311].map(n => new Float32Array(n));
    this.rl = [0, 0, 0, 0];
    this.wet = 0.2;
    this.place([0, -2, 1.2], [1, 0, 0], false, true);
  }
  rnd() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x40000000 - 1;
  }
  place(p, right, riding, now) {
    this.riding = riding;
    SPOTS.forEach((s, i) => {
      for (const e of [0, 1]) {
        const q = [0, 1, 2].map(k => p[k] + right[k] * (e ? 0.1 : -0.1)),
          v = [0, 1, 2].map(k => q[k] - s[k]),
          r = Math.max(0.35, Math.hypot(...v)),
          R = Math.hypot(v[0], v[1], q[2] + s[2]),
          t = this.taps[i][e];
        let g = 1,
          k = 1;
        if (i < 2) {
          const c = v[1] / r;
          g = 0.8 + 0.2 * c;
          k = 0.62 + 0.38 * Math.max(0, c);
        } // the exhaust points backwards
        else if (i < 4) {
          const c = (v[0] / r) * (i === 2 ? 1 : -1);
          g = 0.78 + 0.22 * c;
          k = 0.7 + 0.3 * Math.max(-1, c);
        } // each cylinder is heard best from its own side
        const side = right[0] * v[0] + right[1] * v[1] + right[2] * v[2],
          toward = ((e ? 1 : -1) * -side) / r;
        g *= 0.84 + 0.16 * toward;
        k *= 0.8 + 0.2 * toward; // the head's own shadow
        if (riding) {
          g *= i < 2 ? 0.8 : i < 4 ? 0.75 : 1.25;
          k *= i < 2 ? 0.5 : i < 4 ? 0.3 : 0.6;
        } // tank, legs and helmet
        t.D = (r / 343) * this.sr;
        t.G = g / r;
        t.E = (R / 343) * this.sr;
        t.H = (g * 0.55) / R;
        t.K = Math.max(0.06, Math.min(1, k));
        if (now) {
          t.d = t.D;
          t.g = t.G;
          t.e = t.E;
          t.h = t.H;
          t.k = t.K;
        }
      }
    });
  }
  mix(src, out) {
    const w = ++this.w & 8191;
    let L = 0,
      R = 0;
    for (let i = 0; i < 5; i++) {
      const b = this.buf[i];
      b[w] = src[i];
      for (let e = 0; e < 2; e++) {
        const t = this.taps[i][e],
          a = 5e-4;
        t.d += (t.D - t.d) * a;
        t.g += (t.G - t.g) * a;
        t.e += (t.E - t.e) * a;
        t.h += (t.H - t.h) * a;
        t.k += (t.K - t.k) * a;
        let n = t.d | 0,
          x = t.d - n;
        const s = b[(w - n) & 8191] * (1 - x) + b[(w - n - 1) & 8191] * x;
        n = t.e | 0;
        x = t.e - n;
        const z = b[(w - n) & 8191] * (1 - x) + b[(w - n - 1) & 8191] * x;
        t.l += (s - t.l) * t.k;
        t.m += (z - t.m) * 0.35 * t.k;
        const y = t.l * t.g + t.m * t.h;
        e ? (R += y) : (L += y);
      }
    }
    this.v += (this.speed - this.v) * 2e-5;
    if (this.v > 1 && this.riding) {
      const a = this.air,
        g = (this.v / 28) ** 2 * 0.5;
      for (let e = 0; e < 2; e++) {
        const n = this.rnd();
        a[e] += (n - a[e]) * 0.03;
        a[e + 2] += (a[e] - a[e + 2]) * 0.06;
        const y = g * (a[e + 2] * 2.2 + (a[e] - a[e + 2]) * 0.5);
        e ? (R += y) : (L += y);
      }
    }
    this.wet += ((this.riding ? 0 : 0.2) - this.wet) * 1e-4;
    {
      const q = this.room,
        l = this.rl,
        m = (L + R) * 0.5;
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const b = q[i],
          v = b[this.w % b.length];
        l[i] += (v - l[i]) * 0.3;
        sum += l[i];
      }
      sum *= 0.5;
      for (let i = 0; i < 4; i++) {
        const b = q[i];
        b[this.w % b.length] = m + (l[i] - sum) * 0.62;
      }
      L += (l[0] - l[2]) * this.wet;
      R += (l[1] - l[3]) * this.wet;
    }
    out[0] = L;
    out[1] = R;
  }
}
