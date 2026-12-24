// How the bike moves. Every number here is a joint position or ratio read from the CAD assembly.
// Axes: X = the bike's left (+), Y = back (+), Z = up. Millimetres. Pose zero = the pose the CAD is drawn in.
import * as THREE from 'three';
const D = Math.PI / 180,
  V = (x, y, z) => new THREE.Vector3(x, y, z);
export const R = 30.75,
  ROD = 118,
  CRANK_Z = 380,
  YL = 17,
  YR = 55; // half stroke, rod length, crank height, cylinder planes
export const GEARS = [0, 18 / 44, 24 / 38, 29 / 33, 32 / 30, 34 / 28].map(g => (g * 20) / 36); // crank to gearbox output, from the CAD's tooth counts
export const BEVEL = 9 / 35,
  TYRE_R = 324,
  FRONT_R = 317;
const AXLE = V(0, 790, 331),
  PIVOT = V(0, 424, 355),
  STEER = V(0, -547.97, 290.49),
  SDIR = V(0, Math.sin(27 * D), Math.cos(27 * D));
const STRUT_LOW = [718 - 424, 377 - 355],
  STRUT_TOP = [664 - 424, 659 - 355];

// cam: base circle 14, nose 10.1, lift 6.756 (mm). Peak angles come from the published valve timing.
const PEAK = { ex_l: 122, in_l: 232, ex_r: 302, in_r: 52 },
  TAP = { ex_l: 0.13, in_l: 0.13, ex_r: 1.7, in_r: 2.65 },
  PUSH = { ex_l: 0, in_l: 0, ex_r: 1.552, in_r: 2.492 },
  HOME = { ex_l: 0, in_l: 0, ex_r: 1, in_r: 2.6 }; // how far each part is moved in the pose the CAD is drawn in
// Contact, solved on the CAD's own surfaces for every 0.4 mm of cam lift: the rocker's angle, and the pushrod's play in its cup
const ROCK = [0.517, 1.886, 3.25, 4.632, 6.03, 7.443, 8.869, 10.306, 11.753, 13.207, 14.668, 16.132, 17.598, 19.063, 20.527, 21.987, 23.44, 24.887],
  PLAY = [1.944, 1.858, 1.76, 1.659, 1.559, 1.463, 1.369, 1.269, 1.167, 1.066, 0.969, 0.874, 0.783, 0.693, 0.606, 0.511, 0.418, 0.329];
const lut = (a, t) => {
  const i = Math.min(a.length - 2, (t / 0.4) | 0);
  return a[i] + (a[i + 1] - a[i]) * (t / 0.4 - i);
};
const SET = { in_l: 0.154, ex_l: 0.154, in_r: -0.18, ex_r: 0.152 }; // sets the cold clearance to BMW's 0.10 mm inlet and 0.20 mm exhaust
export const valveOpen = (k, crank) => Math.max(0, 1.39 * tappet(k, crank) - 0.15); // BMW's 1 : 1.39 rocker, less the clearance
export const SPRING_HOME = { in_r: 3.614, ex_r: 1.39 };
export const tappet = (k, crank) => {
  // cam lift in mm at a crank angle
  let a = ((((crank / 2 - PEAK[k]) % 360) + 540) % 360) - 180;
  return Math.abs(a) > 90 ? 0 : Math.max(0, 10.656 * Math.cos(a * D) - 3.9);
};
export const pistonX = c => {
  const a = c * D;
  return R * Math.cos(a) + Math.sqrt(ROD * ROD - (R * Math.sin(a)) ** 2);
};

const about = (p, axis, deg) => {
  const m = new THREE.Matrix4().makeRotationAxis(axis, deg * D),
    q = p.clone().applyMatrix4(m);
  return m.setPosition(p.x - q.x, p.y - q.y, p.z - q.z);
};
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  slide = v => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z);
const LEAN = 29 * D;
// Pose of every moving group, as matrices in the bike's own axes. s: crank, wheel, front, steer, fork, swing
export function pose(s, out = {}) {
  const c = s.crank,
    th = c * D,
    P = (n, m) => {
      out[n] = m;
      return m;
    };
  P('world', new THREE.Matrix4());
  P('crank', about(V(0, 0, CRANK_Z), Y, c));
  P('cam', about(V(0, 0, CRANK_Z - 105), Y, c / 2));
  for (const [k, sd, y] of [
    ['l', 1, YL],
    ['r', -1, YR],
  ]) {
    // crank pin now, and the rod's lean toward the piston pin on the cylinder axis
    const px = sd * R * Math.cos(th),
      pz = -sd * R * Math.sin(th),
      lean = Math.asin((R * Math.sin(th)) / ROD);
    const rod = new THREE.Matrix4().makeRotationY(-lean),
      home = V(sd * R, y, CRANK_Z),
      q = home.clone().applyMatrix4(rod);
    P('rod_' + k, rod.setPosition(px - q.x, y - q.y, CRANK_Z + pz - q.z));
    P('wrist_' + k, slide(V(sd * (pistonX(c) - R - ROD), 0, 0)));
    for (const [v, side] of [
      ['in', 1],
      ['ex', -1],
    ]) {
      const n = v + '_' + k,
        lift = tappet(n, c),
        t = lift - TAP[n],
        u = lift - PUSH[n] + lut(PLAY, lift),
        o = valveOpen(n, c) - 1.39 * HOME[n];
      P('lift_' + n, slide(V(sd * 0.961399 * t, 0, 0.275159 * t)));
      P('push_' + n, slide(V(sd * 0.961399 * u, 0, 0.275159 * u)));
      P('rock_' + n, about(V(sd * 296, y + side * 46, 0), Z, sd * side * (lut(ROCK, lift) + SET[n] * Math.max(0, 1 - lift / 0.4) - 3.581 * HOME[n])));
      P('open_' + n, slide(V(-sd * Math.cos(LEAN) * o, -side * Math.sin(LEAN) * o, 0)));
    }
  }
  const out_ = GEARS[s.gear] || 0;
  P('input', about(V(0, 0, CRANK_Z), Y, c));
  P('cluster', about(V(-6.7, 0, 310.3), Y, (-c * 20) / 36));
  for (let g = 1; g < 6; g++) P(`gear_${g}_turn`, about(V(-70, 0, 355), Y, c * GEARS[g]));
  P('output', about(V(-70, 0, 355), Y, s.shaft));
  const sw = P('swing', about(PIVOT, X, s.swing));
  const on = (n, m, base) => P(n, base.clone().multiply(m));
  on('shaft_turn', about(V(-70, 424, 355), V(-0.061163, 0.993902, -0.091745).normalize(), s.shaft), sw);
  on('pinion_turn', about(V(-86, 0, 331), Y, s.shaft), sw);
  on('crown_turn', about(AXLE, X, s.wheel), sw);
  on('rear_wheel_turn', about(AXLE, X, s.wheel), sw);
  // struts: lower eye rides on the swinging arm, upper eye stays on the frame
  const a = s.swing * D,
    ly = PIVOT.y + STRUT_LOW[0] * Math.cos(a) - STRUT_LOW[1] * Math.sin(a),
    lz = PIVOT.z + STRUT_LOW[0] * Math.sin(a) + STRUT_LOW[1] * Math.cos(a);
  const ty = PIVOT.y + STRUT_TOP[0],
    tz = PIVOT.z + STRUT_TOP[1],
    a0 = Math.atan2(718 - ty, tz - 377),
    a1 = Math.atan2(ly - ty, tz - lz);
  const L0 = Math.hypot(718 - ty, tz - 377),
    L1 = Math.hypot(ly - ty, tz - lz);
  const up = new THREE.Matrix4().makeRotationX(a1 - a0);
  const at = (hy, hz, ny, nz) => {
    const m = up.clone(),
      q = V(0, hy, hz).applyMatrix4(m);
    return m.setPosition(0, ny - q.y, nz - q.z);
  };
  for (const k of 'lr') {
    P('strut_lean_' + k, at(718, 377, ly, lz));
    P('strut_slide_' + k, at(ty, tz, ty, tz));
  }
  out.strutScale = L1 / L0 > 0 ? (190.5 + (L1 - L0)) / 190.5 : 1;
  const st = P('steering', about(STEER, SDIR, s.steer));
  const fk = on('fork_travel', slide(SDIR.clone().multiplyScalar(s.fork)), st);
  on('front_wheel_turn', about(V(0, -600, 317), X, s.front), fk);
  on('clutch_lever', about(V(200, -268, 0), Z, 13 * (s.clutch || 0)), st);
  on('brake_lever', about(V(-200, -268, 0), Z, -11 * (s.brake || 0)), st);
  on('piston_slide', slide(V(0, 0, 0)), st);
  // rear brake: the pedal pulls the rod, the rod turns the cam. The rod reaches from the pedal to an arm that rides on the swinging arm.
  const pd = 6 * (s.brake || 0),
    pin0 = [414, 308],
    cam0 = [790, 243],
    eye0 = [790, 193];
  P('brake_pedal_turn', about(V(0, 414, 268), X, pd));
  const cam = on('cam_lever', about(V(0, ...cam0), X, -0.8 * pd), sw),
    p1 = V(0, ...pin0).applyMatrix4(out.brake_pedal_turn),
    e1 = V(0, ...eye0).applyMatrix4(cam);
  const ra = Math.atan2(e1.z - p1.z, e1.y - p1.y) - Math.atan2(eye0[1] - pin0[1], eye0[0] - pin0[0]),
    rm = new THREE.Matrix4().makeRotationX(ra),
    rq = V(0, ...pin0).applyMatrix4(rm);
  P('rod_slide', rm.clone().setPosition(0, p1.y - rq.y, p1.z - rq.z));
  const tq = V(0, ...eye0).applyMatrix4(rm);
  P('trunnion_lean', rm.clone().setPosition(0, e1.y - tq.y, e1.z - tq.z));
  // body height and pitch, so that both tyres stay on the ground
  const zf = s.fork * SDIR.z,
    zr = 366 * Math.sin(a) - 24 * (Math.cos(a) - 1) * 0;
  const pitch = Math.atan2(zf - zr, 1390);
  const b = new THREE.Matrix4().makeRotationX(pitch),
    q = V(0, 790, 331 + zr).applyMatrix4(b);
  out.body = b.setPosition(0, 790 - q.y, 331 - q.z);
  if (s.lean) out.body = new THREE.Matrix4().makeRotationY(s.lean * D).multiply(out.body);
  return out;
}
// The two versions BMW sold. Full-throttle torque in Nm: each curve runs through BMW's two published points, and the rest is estimated.
export const VERSIONS = {
  35: {
    hp: 35,
    kw: 26,
    at: 7250,
    nm: 37.5,
    nmAt: 5500,
    bevel: 9 / 35,
    teeth: '35 : 9',
    cut: 7650,
    tq: [
      [600, 15],
      [1000, 23],
      [2500, 31],
      [4000, 35.4],
      [5500, 37.5],
      [7250, 34.25],
      [7650, 30],
      [7900, 0],
    ],
  },
  27: {
    hp: 27,
    kw: 20,
    at: 6500,
    nm: 31.3,
    nmAt: 5000,
    bevel: 8 / 34,
    teeth: '34 : 8',
    cut: 7000,
    tq: [
      [600, 13],
      [1000, 20],
      [2500, 27.4],
      [3800, 30.4],
      [5000, 31.3],
      [6500, 29.38],
      [7000, 25],
      [7250, 0],
    ],
  },
};
export const torque = (n, v = 35) => {
  const T = VERSIONS[v].tq;
  if (n <= 600) return (T[0][1] * n) / 600;
  for (let i = 1; i < T.length; i++)
    if (n <= T[i][0]) {
      const [a, p] = T[i - 1],
        [b, q] = T[i];
      return p + ((q - p) * (n - a)) / (b - a);
    }
  return 0;
};
export const STROKES = ['Power', 'Exhaust', 'Intake', 'Compression'];

// Engine and road, in real time. Mass 280 kg with rider; drag is set so that 26 kW gives BMW's 148 km/h sitting up.
export class Drive {
  constructor() {
    Object.assign(this, {
      on: false,
      rpm: 0,
      gear: 0,
      throttle: 0,
      v: 0,
      crank: 0,
      wheel: 0,
      front: 0,
      shaft: 0,
      kw: 0,
      nm: 0,
      version: 35,
      brake: 0,
      auto: false,
      shift: 0,
      wait: 0,
      km: 0,
      cranking: 0,
      flare: 0,
    });
  }
  get spec() {
    return VERSIONS[this.version];
  }
  ratio(g = this.gear) {
    return g ? 1 / (GEARS[g] * this.spec.bevel) : 0;
  } // crank turns for one turn of the wheel
  rpmAt(v, g = this.gear) {
    return (((v / (TYRE_R / 1000)) * 60) / (2 * Math.PI)) * this.ratio(g);
  }
  speedAt(n, g) {
    return (((n * 2 * Math.PI) / 60) * (TYRE_R / 1000)) / this.ratio(g);
  }
  change(g) {
    if (g === this.gear || g < 0 || g > 5) return;
    this.gear = g;
    this.shift = 0.28;
    this.wait = 0.7;
  }
  step(dt) {
    const V = this.version,
      cut = this.spec.cut,
      drag = v => 0.5 * 1.2 * 0.52 * v * v + 41 * Math.min(1, v * 2) + this.brake * 1900 * Math.min(1, v * 2);
    const brakeT = n => 3 + (n / 1000) * 1.35; // engine braking, estimated
    if (this.cranking > 0) {
      this.cranking -= dt;
      this.rpm += (235 - this.rpm) * Math.min(1, dt * 14);
      if (this.cranking <= 0) {
        this.cranking = 0;
        this.rpm = 620;
        this.flare = 1;
      }
      return;
    } // on the starter
    this.shift = Math.max(0, this.shift - dt);
    this.wait = Math.max(0, this.wait - dt);
    this.km += (this.v * dt) / 1000;
    if (!this.on) {
      this.rpm = Math.max(0, this.rpm - 2600 * dt);
      this.v = Math.max(0, this.v - (3 + this.brake * 5) * dt);
      if (this.gear && this.v > 0.5) this.rpm = 0;
      this.nm = 0;
      this.kw = 0;
      return;
    }
    if (this.auto && !this.wait) {
      const up = this.throttle > 0.9 ? this.spec.at + 150 : 2900 + 3600 * this.throttle,
        down = 1700 + 1500 * this.throttle;
      if (!this.gear) {
        if (this.throttle > 0.04) this.change(1);
      } else if (this.v < 0.3 && this.throttle < 0.03) this.change(0);
      else if (this.rpm > up && this.gear < 5) this.change(this.gear + 1);
      else if (this.gear > 1 && this.rpmAt(this.v) < down && this.rpmAt(this.v, this.gear - 1) < cut - 700) this.change(this.gear - 1);
    }
    this.flare = Math.max(0, this.flare - dt * 0.7);
    const idle = 950 + 420 * this.flare,
      open = this.shift > 0,
      th = open ? 0 : Math.max(this.throttle, 0);
    let t = th * (torque(this.rpm, V) + brakeT(this.rpm)) - brakeT(this.rpm);
    if (this.rpm < idle + 250) t = Math.max(t, (idle - this.rpm) * 0.12); // idle control
    if (this.rpm > cut) t = Math.min(t, -brakeT(this.rpm));
    if (this.gear) {
      const lock = this.rpmAt(this.v),
        slip = lock < 1500; // the clutch slips below 1,500 rpm
      const i = this.ratio(),
        r = TYRE_R / 1000,
        push = open ? 0 : ((slip ? th * Math.min(torque(this.rpm, V), 30) : t) * i * 0.9) / r;
      this.v = Math.max(0, this.v + ((push - drag(this.v)) / 300) * dt);
      const goal = slip ? Math.max(idle, idle + th * 2300) : this.rpmAt(this.v);
      this.rpm += (goal - this.rpm) * Math.min(1, dt * (slip ? 5 : 14));
      this.slip = slip;
    } else {
      this.rpm = Math.max(0, this.rpm + (t / 0.055) * 9.55 * dt * 0.62);
      this.v = Math.max(0, this.v - (1.5 + this.brake * 5.5) * dt);
    }
    this.nm = Math.max(0, th * torque(this.rpm, V));
    this.kw = (this.nm * this.rpm) / 9549;
  }
  roll(dt) {
    // engine speed turns the crank, road speed turns the wheels
    this.crank += this.rpm * 6 * dt;
    const w = (this.v / (TYRE_R / 1000) / D) * dt;
    this.wheel += w;
    this.shaft += w / this.spec.bevel;
    this.front += (w * TYRE_R) / FRONT_R;
  }
  turn(deg) {
    // by hand: turn the crank by deg, and the gears and wheels follow
    this.crank += deg;
    if (this.gear) {
      const s = deg * GEARS[this.gear];
      this.shaft += s;
      this.wheel += s * this.spec.bevel;
      this.front += (s * this.spec.bevel * TYRE_R) / FRONT_R;
    }
  }
}
