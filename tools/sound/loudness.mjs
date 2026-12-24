// What reaches the speakers after levelling, by place and engine speed.   node tools/sound/loudness.mjs
globalThis.sampleRate = 48000;
const { Player } = await import('../../site/sound-worklet.js');
const V = {
  front: [
    [0, -2.2, 1.2],
    [1, 0, 0],
  ],
  behind: [
    [0, 2.6, 1.1],
    [-1, 0, 0],
  ],
  side: [
    [3.4, 0, 1.1],
    [0, 1, 0],
  ],
  rider: [
    [0, 0.33, 1.42],
    [-1, 0, 0],
  ],
};
for (const [n, [at, right]] of Object.entries(V))
  for (const [rpm, th] of [
    [950, 0],
    [2500, 0.25],
    [4000, 0.5],
    [6500, 1],
  ]) {
    const p = new Player(48000);
    p.set({ rpm, th, on: true, starter: false, at, right, riding: n === 'rider', speed: n === 'rider' ? rpm / 250 : 0, vol: 0.7 });
    const L = new Float32Array(128),
      R = new Float32Array(128);
    let s = 0,
      m = 0,
      c = 0,
      k = 0,
      d = 0;
    for (let b = 0; b < 1500; b++) {
      p.fill(L, R);
      if (b > 900)
        for (let i = 0; i < 128; i++) {
          const a = Math.abs(L[i]);
          s += a * a;
          m = Math.max(m, a);
          if (a > 0.76) d++;
          k++;
        }
    }
    console.log(
      n.padEnd(7),
      rpm,
      th,
      'rms',
      Math.sqrt(s / k).toFixed(3),
      'peak',
      m.toFixed(2),
      'squashed %',
      ((d / k) * 100).toFixed(2),
      'env',
      p.lev.toFixed(3),
    );
  }
