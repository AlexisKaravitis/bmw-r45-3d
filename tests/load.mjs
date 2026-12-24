// Reads the packed model the way the page does, with a search tree for fast contact tests
import * as THREE from 'three';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
THREE.Mesh.prototype.raycast = acceleratedRaycast;
import { points, indices } from '../site/unpack.js';
export { THREE, MeshBVH };
const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const model = JSON.parse(fs.readFileSync(SITE + 'model.json')),
  B = new Uint8Array(zlib.gunzipSync(Buffer.from(fs.readFileSync(SITE + 'model.txt', 'latin1'), 'base64')));
export { model };
export const parts = model.parts.map(q => {
  const P = [],
    I = [];
  let n = 0;
  for (const [c, nv, ni, a, b, cc, w] of q.p) {
    const p = points(B, a, nv, q.b),
      i = indices(B, cc, ni, w);
    for (const v of p) P.push(v);
    for (const v of i) I.push(v + n);
    n += nv;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeBoundingBox();
  return { name: q.n, file: q.f, group: q.f === 'pushrod' ? q.g.replace('lift', 'push') : q.g, g, box: g.boundingBox };
});
export const by = Object.fromEntries(parts.map(p => [p.name, p]));
export const bvh = p => (p.bvh ??= p.g.boundsTree = new MeshBVH(p.g));
