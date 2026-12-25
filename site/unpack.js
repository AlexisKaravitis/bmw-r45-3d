// Reads model.txt, the packed meshes that tools/cad/pack.py writes: gzip as base64 text, whole numbers split into byte planes,
// zigzag and difference coded.
export async function unzip(url, total, onBytes) {
  // the file is gzip written as base64 text
  const r = await fetch(url);
  if (!r.ok) throw Error('The 3D model did not load (' + r.status + ')');
  const rd = r.body.getReader(),
    d = new TextDecoder(),
    t = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    t.push(d.decode(value, { stream: true }));
    onBytes(Math.min(1, n / total));
  }
  const s = atob(t.join('').trim()),
    z = new Uint8Array(s.length);
  for (let i = 0; i < z.length; i++) z[i] = s.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export function ints(B, at, n, per) {
  const o = new Uint16Array(n * per),
    k = n * per;
  for (let i = 0; i < k; i++) o[i] = B[at + i] | (B[at + k + i] << 8);
  for (let a = 0; a < per; a++) {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = o[a * n + i];
      v = (v + ((z >>> 1) ^ -(z & 1))) & 65535;
      o[a * n + i] = v;
    }
  }
  return o;
}
export function points(B, at, n, b) {
  const q = ints(B, at, n, 3),
    o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) o[i * 3 + a] = b[a] + (q[a * n + i] / 65535) * b[3 + a];
  return o;
}
export function normals(B, at, n) {
  const o = new Int8Array(n * 4);
  for (let a = 0; a < 3; a++) {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = B[at + a * n + i];
      v = ((v + ((z >>> 1) ^ -(z & 1))) << 24) >> 24;
      o[i * 4 + a] = v;
    }
  }
  return o;
}
// the same to 16 bits, for the parts that shine
export function fineNormals(B, at, n) {
  const q = ints(B, at, n, 3),
    o = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) o[i * 4 + a] = (q[a * n + i] << 16) >> 16;
  return o;
}
export function indices(B, at, n, w) {
  const o = new Uint32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    let c = B[at + i] | (B[at + n + i] << 8);
    if (w === 4) c |= (B[at + 2 * n + i] << 16) | (B[at + 3 * n + i] << 24);
    const v = top - c;
    if (!c) top++;
    o[i] = v;
  }
  return o;
}
