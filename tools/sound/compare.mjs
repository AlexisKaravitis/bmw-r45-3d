// The finished sound against every real recording, band by band.   node tools/sound/compare.mjs
import fs from 'fs';
import { scene } from './scene.mjs';
import * as A from './analyse.mjs';
const T = JSON.parse(fs.readFileSync(new URL('./targets.json', import.meta.url))).clips,
  M = { R45_1979_front_1m_idle970: ['front', 970, 0], R45_1979_same_bike_idle1220: ['front', 1220, 0], R45_1979_b_rev2200: ['side', 2200, 0.12] };
for (const k in T) {
  const m = M[k] || (/behind/.test(k) ? ['behind', +(k.match(/\d{3,4}$/) || [1080])[0], 0] : /rider|4000/.test(k) ? ['rider', 4000, 0.35] : null);
  if (!m) {
    console.log('skip', k);
    continue;
  }
  const { L } = scene(m[0], m[1], m[2], 8, { speed: m[0] === 'rider' ? 24 : 0 }),
    x = A.third(L);
  let e = 0,
    n = 0,
    w = 0;
  const d = x.map((v, i) => {
    if (T[k][i] == null || T[k][i] < -30) return '.';
    const q = v - T[k][i];
    e += q * q;
    n++;
    return Math.round(q);
  });
  console.log(k, m.join(' '), 'rms error dB', Math.sqrt(e / n).toFixed(1), '\n  ', d.join(' '));
}
