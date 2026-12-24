// Measuring tools: third-octave levels, period, sharpness (kurtosis) and engine orders of a signal
// the same measurements as were made on the recordings
export const F = [
  25, 31, 39, 50, 63, 79, 99, 125, 157, 198, 250, 315, 397, 500, 630, 794, 1000, 1260, 1587, 2000, 2520, 3175, 4000, 5040, 6350, 8000, 10079,
];
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let l = 2; l <= n; l <<= 1) {
    const a = (-2 * Math.PI) / l,
      h = l >> 1;
    for (let k = 0; k < h; k++) {
      const cr = Math.cos(a * k),
        ci = Math.sin(a * k);
      for (let i = 0; i < n; i += l) {
        const p = i + k,
          q = p + h,
          x = re[q] * cr - im[q] * ci,
          y = re[q] * ci + im[q] * cr;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
}
export function psd(x, n = 16384) {
  const P = new Float64Array(n / 2);
  let c = 0;
  for (let s = 0; s + n <= x.length; s += n / 2) {
    const r = new Float64Array(n),
      m = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    fft(r, m);
    for (let i = 0; i < n / 2; i++) P[i] += r[i] * r[i] + m[i] * m[i];
    c++;
  }
  return P.map(v => v / c);
}
export function third(x, sr = 48000) {
  const n = 16384,
    P = psd(x, n),
    o = [];
  let tot = 0;
  for (let k = -16; k <= 10; k++) {
    const fc = 1000 * 2 ** (k / 3),
      a = Math.round((fc * 2 ** (-1 / 6) * n) / sr),
      b = Math.max(a + 1, Math.round((fc * 2 ** (1 / 6) * n) / sr));
    let s = 0;
    for (let i = a; i < b; i++) s += P[i];
    o.push(s);
    tot += s;
  }
  return o.map(v => 10 * Math.log10(v / tot + 1e-9));
}
export function bp(x, lo, hi, sr = 48000) {
  let y = x;
  const f = (t, fc) => {
    for (let s = 0; s < 2; s++) {
      const w = (2 * Math.PI * fc) / sr,
        a = Math.sin(w) / 1.4142,
        c = Math.cos(w),
        g = 1 + a;
      let b0, b1;
      if (t) {
        b0 = (1 + c) / 2 / g;
        b1 = -(1 + c) / g;
      } else {
        b0 = (1 - c) / 2 / g;
        b1 = (1 - c) / g;
      }
      const a1 = (-2 * c) / g,
        a2 = (1 - a) / g,
        o = new Float64Array(y.length);
      let x1 = 0,
        x2 = 0,
        y1 = 0,
        y2 = 0;
      for (let i = 0; i < y.length; i++) {
        const v = y[i],
          r = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = v;
        y2 = y1;
        y1 = r;
        o[i] = r;
      }
      y = o;
    }
  };
  if (lo) f(1, lo);
  if (hi) f(0, hi);
  return y;
}
export function f0(x, sr = 48000, lo = 10, hi = 80) {
  const d = 48,
    n = Math.floor(x.length / d),
    e = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < d; j++) s += Math.abs(x[i * d + j]);
    e[i] = s / d;
  }
  let m = 0;
  for (const v of e) m += v / n;
  let z = 0;
  for (const v of e) z += (v - m) ** 2;
  const es = sr / d,
    A = [];
  let b = [0, 1];
  for (let L = Math.floor(es / hi); L <= es / lo + 1; L++) {
    let s = 0;
    for (let i = 0; i + L < n; i++) s += (e[i] - m) * (e[i + L] - m);
    A[L] = ((s / z) * n) / (n - L);
  }
  for (let L = Math.floor(es / hi) + 1; L <= es / lo; L++) if (A[L] > A[L - 1] && A[L] >= A[L + 1] && A[L] > b[0]) b = [A[L], L];
  return { hz: es / b[1], r1: b[0] };
}
export const kurt = x => {
  let a = 0,
    b = 0;
  for (const v of x) {
    a += v * v;
    b += v ** 4;
  }
  return (b * x.length) / a / a;
};
export const rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
export function harm(x, f, sr = 48000) {
  const n = 65536;
  const H = new Float64Array(33);
  let c = 0;
  for (let s = 0; s + n <= x.length; s += n / 2) {
    const r = new Float64Array(n),
      m = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    fft(r, m);
    for (let k = 1; k <= 32; k++) {
      const c0 = (((k * f) / 2) * n) / sr;
      let p = 0;
      for (let i = Math.round(c0 * 0.98 - 1); i <= c0 * 1.02 + 1; i++) p = Math.max(p, r[i] * r[i] + m[i] * m[i]);
      H[k] += p;
    }
    c++;
  }
  const mx = Math.max(...H);
  return [...H].slice(1).map((h, i) => [(i + 1) / 2, Math.round(10 * Math.log10(h / mx))]);
}
