// The moving parts, the riding and the sound, checked against known figures.   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { pose, Drive, R, ROD } from '../site/motion.js';
import { by, bvh, model } from './load.mjs';
import { mats, st, depth } from './clash.mjs';
import { Player } from '../site/sound-worklet.js';
import { scene } from '../tools/sound/scene.mjs';
import * as A from '../tools/sound/analyse.mjs';

test('the rods stay on the crankpins and the piston pins through two turns', () => {
  for (const [k, s, y] of [
    ['l', 1, 17],
    ['r', -1, 55],
  ])
    for (let c = 0; c < 720; c += 5) {
      const M = {};
      pose(st(c), M);
      const big = new THREE.Vector3(s * R, y, 380),
        small = new THREE.Vector3(s * (R + ROD), y, 380);
      assert.ok(
        big
          .clone()
          .applyMatrix4(M.crank)
          .distanceTo(big.clone().applyMatrix4(M['rod_' + k])) < 0.01,
        `big end ${k} at ${c}`,
      );
      assert.ok(
        small
          .clone()
          .applyMatrix4(M['wrist_' + k])
          .distanceTo(small.clone().applyMatrix4(M['rod_' + k])) < 0.01,
        `small end ${k} at ${c}`,
      );
    }
});
test('no valve meets its piston, and no piston meets its head', () => {
  const gap = (a, b, W) => {
    const P = by[a],
      Q = by[b];
    bvh(P);
    bvh(Q);
    const rel = W(P).clone().invert().multiply(W(Q));
    if (P.bvh.intersectsGeometry(Q.g, rel)) return -Math.max(depth(P, W(P), Q, W(Q))[0], depth(Q, W(Q), P, W(P))[0]);
    return P.bvh.closestPointToGeometry(Q.g, rel)?.distance ?? 99;
  };
  for (let c = 0; c < 720; c += 30) {
    const { W } = mats(st(c));
    for (const s of 'lr') {
      assert.ok(gap('piston_' + s, 'head_' + s, W) > 0, `piston ${s} at ${c}`);
      for (const v of ['in', 'ex']) assert.ok(gap(`valve_${v}_${s}`, 'piston_' + s, W) > 0, `valve ${v}_${s} at ${c}`);
    }
  }
});
test('0 to 100 km/h and top speed are where period road tests put them', () => {
  for (const [hp, lo, hi, top] of [
    [35, 8.5, 10, 146],
    [27, 11, 13, 132],
  ]) {
    const d = new Drive();
    Object.assign(d, { version: hp, on: true, rpm: 950, auto: true });
    for (let i = 0; i < 50; i++) d.step(0.02);
    d.throttle = 1;
    let t = 0,
      t100 = 0;
    while (t < 120) {
      d.step(0.02);
      t += 0.02;
      if (!t100 && d.v >= 100 / 3.6) t100 = t;
    }
    assert.ok(t100 > lo && t100 < hi, `${hp} hp took ${t100.toFixed(1)} s`);
    assert.ok(Math.abs(d.v * 3.6 - top) < 5, `${hp} hp reached ${(d.v * 3.6).toFixed(0)} km/h`);
  }
});
test('tick-over sounds like the recordings of a real 1979 R45', () => {
  const T = JSON.parse(fs.readFileSync(new URL('../tools/sound/targets.json', import.meta.url))).clips;
  for (const [k, rpm, most] of [
    ['R45_1979_front_1m_idle970', 970, 5.5],
    ['R45_1979_same_bike_idle1220', 1220, 4],
  ]) {
    const { L } = scene('front', rpm, 0, 6),
      x = A.third(L);
    let e = 0,
      n = 0;
    x.forEach((v, i) => {
      if (T[k][i] != null && T[k][i] >= -30) {
        e += (v - T[k][i]) ** 2;
        n++;
      }
    });
    e = Math.sqrt(e / n);
    assert.ok(e < most, `${k}: ${e.toFixed(1)} dB off`);
  }
});
test('the sound never breaks up, and stops when the engine does', () => {
  const p = new Player(48000),
    L = new Float32Array(480),
    Rr = new Float32Array(480),
    at = [0, 2.6, 1.1],
    right = [-1, 0, 0];
  let peak = 0;
  for (let i = 0; i < 1000; i++) {
    const t = i / 100,
      starter = t < 0.9,
      on = !starter && t < 7;
    p.set({
      rpm: starter ? 235 : on ? 1000 + 6000 * Math.max(0, Math.sin(t)) : 0,
      th: on ? Math.max(0, Math.sin(t)) : 0,
      on,
      starter,
      speed: 0,
      riding: false,
      at,
      right,
      vol: 1,
    });
    p.fill(L, Rr);
    for (const v of L) {
      assert.ok(Number.isFinite(v));
      peak = Math.max(peak, Math.abs(v));
    }
  }
  assert.ok(peak > 0.2 && peak <= 1, `peak ${peak}`);
  assert.ok(Math.max(...L.map(Math.abs)) < 0.001, 'silent after the engine stops');
});
test('every part in the list exists in the model', async () => {
  const { SYSTEMS } = await import('../site/content.js'),
    files = new Set(model.parts.map(p => p.f));
  for (const [, groups] of SYSTEMS)
    for (const [, list] of groups)
      for (const [id, , f] of list) for (const x of f.split(' ').filter(Boolean)) assert.ok(files.has(x), `${id} names ${x}`);
});
