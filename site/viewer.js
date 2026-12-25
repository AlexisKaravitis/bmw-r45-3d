// The 3D view: loads the CAD meshes, gives them materials, and draws them moving, apart, cut open or as a line drawing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose, valveOpen, SPRING_HOME, pistonX, CRANK_Z, YL, YR } from './motion.js';
import { unzip, points, normals, fineNormals, indices } from './unpack.js';
import { createScene } from './scene.js';
import { reflections, createSettle } from './studio.js';
import { STOCK, DIAL } from './garage.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- finishes ----------
const CHROME =
  'exhaust_pipes silencer handlebar mirror stanchion exhaust_nut exhaust_clamp headlight_lens strut_rod headlight_bracket air_hose'.split(' ');
const CASTINGS = 'crankcase cylinder head front_cover timing_cover top_cover sump gearbox_case gearbox_cover rear_drive airbox rocker_cover'.split(
  ' ',
);
function finish(file, color, mat, G) {
  const c = color === 'needle' ? '#f4f5f0' : color,
    o = { color: c, metalness: 0, roughness: 0.6 };
  if (file === 'brake_disc') return { color: '#c9cdd1', metalness: 1, roughness: 0.27 };
  if (file === 'timing_chain') return { color: '#a7adb3', metalness: 0.75, roughness: 0.34 };
  if (G.exhaust === 'black' && /^(exhaust_pipes|silencer|exhaust_clamp|exhaust_nut)$/.test(file))
    Object.assign(o, { color: '#121314', metalness: 0.3, roughness: 0.5 });
  else if (G.engine === 'black' && CASTINGS.includes(file) && color !== '#dde1e4')
    Object.assign(o, { color: '#17181a', metalness: 0.25, roughness: 0.52 });
  else if (color === '#bcc0c2' && G.wheels !== STOCK.wheels) Object.assign(o, { color: G.wheels, metalness: 0.3, roughness: 0.36, clearcoat: 0.6 });
  else if (color === '#dde1e4' && CHROME.includes(file)) Object.assign(o, { color: '#e4e7ea', metalness: 1, roughness: 0.1 });
  else if (color === '#9fb4c4') Object.assign(o, { color: '#dfe6ea', metalness: 1, roughness: 0.03 });
  else if (color === '#a31a25')
    Object.assign(
      o,
      G.matt
        ? { color: G.paint, roughness: 0.62 }
        : G.metal
          ? { color: G.paint, metalness: 0.62, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.04 }
          : { color: G.paint, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.04 },
    );
  else if (color === '#ece9e2') Object.assign(o, G.matt ? { color: G.stripe, roughness: 0.62 } : { color: G.stripe, roughness: 0.4, clearcoat: 1 });
  else if (file === 'seat' && color !== '#8d9195') Object.assign(o, { color: G.seat, roughness: 0.8 });
  else if (color === '#e6eef2') Object.assign(o, { color: '#dfe7ec', metalness: 0.8, roughness: 0.2, clearcoat: 1 });
  else if (file === 'brake_reservoir' && /e6e1cd|cdbb7c/.test(color)) {
    // milky plastic: it lets some light through, so its shaded side stays bright
    const t = color === '#cdbb7c' ? '#d6c896' : '#ebe7d8';
    Object.assign(o, { color: t, roughness: 0.38, clearcoat: 0.4, emissive: t, emissiveIntensity: 0.12 });
  } else if (/^(upper_yoke|lower_yoke|bar_clamp|bar_cap)$/.test(file)) Object.assign(o, { color: '#9da1a4', metalness: 0.7, roughness: 0.56 });
  else if (/^#(b9bdc0|8d9195|c9ccce|c9cccf|c3b27a|a7abae|b5b9bd)$/.test(color)) Object.assign(o, { metalness: 0.88, roughness: 0.32 });
  else if (/e8850c|e8920f|b3121c|d23a26|c8261e|2f9a4a|2f6fd0/.test(color))
    Object.assign(o, { roughness: 0.22, clearcoat: 1, emissive: c, emissiveIntensity: 0.08 });
  else if (color === '#161719') Object.assign(o, { color: G.frame, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12 });
  else if (/ubber|vinyl/.test(mat) || /tyre|seat$|boot|grip/.test(file)) Object.assign(o, { roughness: 0.86 });
  else if (/ABS|PA66|1b1c1e|26282a|202123|1d1e20|17181a|15161a|23252b/.test(mat + color)) Object.assign(o, { roughness: 0.5 });
  else if (/A356|AlSi7|cast alum/i.test(mat)) Object.assign(o, { metalness: 0.72, roughness: 0.48 });
  else if (/steel|alum|6061|7075|bronze|iron|6082|AlSi12|chain/i.test(mat)) Object.assign(o, { metalness: 0.88, roughness: 0.32 });
  return o;
}
const CUT = { on: { value: 0 }, ink: { value: new THREE.Color() } };
function patch(m, tint) {
  // on a cut, the inside of a solid is drawn flat with drawing-office hatching
  m.onBeforeCompile = s => {
    s.uniforms.uCut = CUT.on;
    s.uniforms.uTint = { value: new THREE.Color(tint).convertLinearToSRGB() };
    s.uniforms.uHatch = { value: m.userData.hatch };
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float uCut,uHatch;uniform vec3 uTint;\nvoid main() {')
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\nif(uCut>.5&&!gl_FrontFacing){vec2 q=gl_FragCoord.xy;float h=uHatch>.5?q.x+q.y:q.x-q.y;float l=smoothstep(1.5,.5,abs(mod(h,13.)-6.5));gl_FragColor=vec4(mix(uTint,uTint*.62,l),1.);}',
      );
    if (!m.userData.grain) return;
    // the pebbled skin of the dash mouldings, about 1 mm across; it fades out before it would flicker
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 vSkin;varying mat3 vTurn;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=position*.9;vTurn=mat3(modelViewMatrix);');
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec3 vSkin;varying mat3 vTurn;
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec3 pebble(vec3 q){vec3 i=floor(q),f=fract(q),g=vec3(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 o=vec3(x,y,z),d=f-o-h33(i+o)*.8;float r=dot(d,d);if(r<.7){float k=.7-r;g+=d*k*k;}}return g;}
void main() {`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{float k=1.-smoothstep(.3,.95,length(fwidth(vSkin)));if(k>0.)normal=normalize(normal+vTurn*pebble(vSkin)*k*.55);}`,
      );
  };
  m.customProgramCacheKey = () => (m.userData.grain ? 'grain' : 'cut');
  return m;
}
const GLASS = new Map();
function glass(ink, k, planes) {
  const id = ink + k + !!planes;
  if (GLASS.has(id)) return GLASS.get(id);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    clipping: !!planes,
    uniforms: { ink: { value: new THREE.Color(ink).convertLinearToSRGB() }, k: { value: k } },
    vertexShader:
      '#include <clipping_planes_pars_vertex>\nvarying vec3 n,v;void main(){vec4 mvPosition=vec4(position,1.);n=normal;\n#ifdef USE_INSTANCING\nmvPosition=instanceMatrix*mvPosition;n=mat3(instanceMatrix)*n;\n#endif\nmvPosition=modelViewMatrix*mvPosition;n=normalMatrix*n;v=-mvPosition.xyz;\n#include <clipping_planes_vertex>\ngl_Position=projectionMatrix*mvPosition;}',
    fragmentShader:
      '#include <clipping_planes_pars_fragment>\nuniform vec3 ink;uniform float k;varying vec3 n,v;void main(){\n#include <clipping_planes_fragment>\nfloat r=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(ink,k*(.13+r*r*.87));}',
  });
  m.clippingPlanes = planes;
  m.userData.ghost = true;
  GLASS.set(id, m);
  return m;
}
const TINTS = ['#e8b75a', '#d8705c', '#7fb0cf', '#c3c8cc', '#9dbb98', '#cda6c6', '#e4d8bf', '#93a5c4'];

export async function createViewer(canvas, onProgress) {
  const model = await (await fetch('model.json')).json();
  const B = await unzip('model.txt', model.size, onProgress);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene(),
    body = new THREE.Group();
  body.matrixAutoUpdate = false;
  scene.add(body);
  const reflect = reflections(renderer);
  const camera = new THREE.PerspectiveCamera(28, 1, 20, 1500000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, minDistance: 160, maxDistance: 11000, zoomToCursor: true, zoomSpeed: 1.1 });
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(1500, -1700, 3300);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 1.2;
  sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -1500, right: 1500, top: 1500, bottom: -1500, near: 500, far: 7000 });
  scene.add(sun, sun.target);
  sun.target.position.set(0, 100, 400);
  const rim = new THREE.DirectionalLight('#dfe9ff', 0.9);
  rim.position.set(-2200, 2400, 1400);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), new THREE.ShadowMaterial({ opacity: 0.28 }));
  floor.receiveShadow = true;
  scene.add(floor);
  // road lines that run past when the bike moves
  const road = new THREE.Group(),
    roadMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.16 });
  {
    const p = [];
    for (let i = -9; i <= 9; i++) p.push(-1100, i * 500, 0.5, -520, i * 500, 0.5, 520, i * 500, 0.5, 1100, i * 500, 0.5);
    road.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), roadMat));
  }
  scene.add(road);

  // ---------- parts ----------
  const parts = [],
    pool = new Map(),
    byName = new Map();
  model.parts.forEach((q, i) => {
    const info = model.files[q.f] || { m: '', p: [] },
      meshes = [];
    for (const [color, nv, ni, a, b, c, w, fine] of q.p) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(points(B, a, nv, q.b), 3));
      g.setAttribute('normal', new THREE.BufferAttribute((fine ? fineNormals : normals)(B, b, nv), 4, true));
      g.setIndex(new THREE.BufferAttribute(indices(B, c, ni, w), 1));
      const m = new THREE.Mesh(g);
      m.matrixAutoUpdate = false;
      m.castShadow = m.receiveShadow = true;
      m.userData = { part: i, color };
      m.frustumCulled = false;
      body.add(m);
      meshes.push(m);
    }
    let line = null;
    if (q.l[1]) {
      line = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points(B, q.l[0], q.l[1], q.b), 3)),
      );
      line.matrixAutoUpdate = false;
      line.frustumCulled = false;
      body.add(line);
    }
    const p = {
      i,
      name: q.n,
      file: q.f,
      title: q.t,
      group: q.f === 'pushrod' ? q.g.replace('lift', 'push') : q.g,
      over: q.o || {},
      info,
      meshes,
      line,
      box: new THREE.Box3(V(q.b[0], q.b[1], q.b[2]), V(q.b[0] + q.b[3], q.b[1] + q.b[4], q.b[2] + q.b[5])),
      off: V(0, 0, 0),
      layer: 2,
      show: 1,
      goal: 1,
      hidden: false,
      m: new THREE.Matrix4(),
    };
    p.c = p.box.getCenter(V(0, 0, 0));
    parts.push(p);
    byName.set(p.name, p);
  });

  // springs change length: find the end that stays put
  const springs = [];
  for (const p of parts) {
    let d = null,
      low = true;
    if (p.file === 'valve_spring') {
      const sd = p.name.endsWith('_l') ? 1 : -1,
        side = p.name.includes('_in_') ? 1 : -1;
      d = V(sd * Math.cos((29 * Math.PI) / 180), side * Math.sin((29 * Math.PI) / 180), 0);
    }
    if (p.file === 'strut_spring') {
      d = V(0, 664 - 718, 659 - 377).normalize();
    }
    if (p.file === 'fork_spring') {
      d = V(0, Math.sin((27 * Math.PI) / 180), Math.cos((27 * Math.PI) / 180));
      low = false;
    }
    if (!d) continue;
    const a = p.meshes[0].geometry.attributes.position,
      v = V(0, 0, 0);
    let lo = 1e9,
      hi = -1e9;
    for (let i = 0; i < a.count; i++) {
      const t = v.fromBufferAttribute(a, i).dot(d);
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    const basis = new THREE.Matrix4().makeBasis(
      ...(() => {
        const x = V(1, 0, 0).addScaledVector(d, -d.x);
        if (x.length() < 0.2) x.set(0, 0, 1);
        x.normalize();
        return [x, d.clone().cross(x), d];
      })(),
    );
    springs.push({ p, len: hi - lo, at: low ? lo : hi, basis, inv: basis.clone().invert(), k: 1 });
    p.spring = springs.at(-1);
  }
  // the timing chain: 50 separate links that follow the sprockets, in place of the CAD's plain band
  const chain = (() => {
    const p = byName.get('timing_chain'),
      col = p.meshes[0].userData.color,
      sh = new THREE.Shape();
    sh.absarc(0, 0, 4, Math.PI / 2, Math.PI * 1.5).absarc(9.525, 0, 4, -Math.PI / 2, Math.PI / 2);
    const plate = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false, curveSegments: 7 }).rotateX(Math.PI / 2),
      pin = new THREE.CylinderGeometry(3.17, 3.17, 5.4, 14),
      g = mergeGeometries(
        [plate.clone().translate(0, 3.9, 0), plate.clone().translate(0, -2.8, 0), pin.clone()].map(a => {
          a = a.index ? a.toNonIndexed() : a;
          a.deleteAttribute('uv');
          return a;
        }),
      );
    const m = new THREE.InstancedMesh(g, undefined, 50);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.userData = { part: p.i, color: col };
    p.meshes.forEach(q => body.remove(q));
    p.meshes = [m];
    body.add(m);
    if (p.line) {
      body.remove(p.line);
      p.line = null;
    }
    const r1 = 9.525 / 2 / Math.sin(Math.PI / 18),
      r2 = 9.525 / 2 / Math.sin(Math.PI / 36),
      rad = Math.PI / 180,
      on = (z, r, f) => [r * Math.sin(f * rad), z + r * Math.cos(f * rad)],
      mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      up = CRANK_Z,
      lo = CRANK_Z - 105;
    const at = u => {
      u = ((u % 50) + 50) % 50;
      return u < 0.25
        ? on(up, r1, 70 + u * 20)
        : u < 10.9
          ? mix(on(up, r1, 75), on(lo, r2, 75), (u - 0.25) / 10.65)
          : u < 31.9
            ? on(lo, r2, 75 + (u - 10.9) * 10)
            : u < 42.75
              ? mix(on(lo, r2, 285), on(up, r1, 285), (u - 31.9) / 10.85)
              : on(up, r1, 285 + (u - 42.75) * 20);
    };
    const mm = new THREE.Matrix4();
    let was = null;
    // a fixed turn sets the cam wheel's teeth to the chain: the CAD leaves that angle open
    const cw = byName.get('cam_sprocket'),
      k = new THREE.Matrix4().makeRotationY(6 * rad),
      q = V(0, 0, lo).applyMatrix4(k);
    cw.flip = k.setPosition(-q.x, 0, lo - q.z);
    return crank => {
      if (crank === was) return;
      was = crank;
      for (let i = 0; i < 50; i++) {
        const a = at(i + crank / 20),
          b = at(i + 1 + crank / 20),
          t = Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) / 9.525;
        mm.makeRotationY(t)
          .scale(V(l, i % 2 ? 1 : 0.72, 1))
          .setPosition(a[0], -76, a[1]);
        m.setMatrixAt(i, mm);
      }
      m.instanceMatrix.needsUpdate = true;
      m.boundingSphere = null;
    };
  })();
  // glowing gas in each cylinder, between the piston crown and the head
  const gas = [1, -1].map(sd => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(34.6, 34.6, 1, 40).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5 }),
    );
    m.matrixAutoUpdate = false;
    m.renderOrder = 4;
    m.visible = false;
    body.add(m);
    return m;
  });

  // ---------- state ----------
  const S = {
    crank: 0,
    wheel: 0,
    front: 0,
    shaft: 0,
    gear: 0,
    steer: 0,
    fork: 0,
    swing: 0,
    explode: 0,
    layer: 0,
    look: 'paint',
    see: false,
    only: false,
    gas: false,
    acc: null,
    edges: false,
    cut: null,
    sel: new Set(),
    hot: null,
    solo: null,
    rpm: 0,
    kmh: 0,
    roadY: 0,
    dark: false,
    brake: 0,
    clutch: 0,
    lean: 0,
    bend: 0,
    cam: 'free',
    time: 'day',
    road: false,
    flow: null,
    light: { head: 0, turn: null, ign: false },
    garage: { ...STOCK, off: [] },
    gv: 0,
  };
  let dirty = true,
    matDirty = true;
  const plane = new THREE.Plane(V(-1, 0, 0), 0),
    needles = [];
  for (const n of ['dial_l', 'dial_r']) for (const m of byName.get(n)?.meshes || []) if (m.userData.color === 'needle') needles.push([m, n]);
  for (const n of ['dial_l', 'dial_r']) {
    // a dial drawn upside-down is turned the right way up
    const nm = needles.find(q => q[1] === n)?.[0];
    if (!nm) continue;
    const a = nm.geometry.attributes.position,
      c = V(n === 'dial_l' ? DIAL.x : -DIAL.x, DIAL.y, DIAL.z),
      v = V(0, 0, 0),
      o = V(0, 0, 0);
    for (let i = 0; i < a.count; i++) o.add(v.fromBufferAttribute(a, i).sub(c));
    if (o.dot(V(1, 0.695445, -0.718579)) > 0) continue;
    const k = new THREE.Matrix4().makeRotationAxis(V(0, 0.718579, 0.695445), Math.PI),
      q = c.clone().applyMatrix4(k);
    byName.get(n).flip = k.setPosition(c.x - q.x, c.y - q.y, c.z - q.z);
  }
  const X = createScene({ scene, body, camera, S, byName, sun, rim, floor, reflect });
  X.redraw();
  road.visible = false;
  const seen = p =>
    S.flow
      ? S.flow.has(p.i)
      : !S.only && ((p.layer === 5 && !/^fork/.test(p.file)) || p.file === 'spark_plug' || (S.gear > 0 && /^rear_(wheel|tyre)$/.test(p.file))); // what stays solid when the rest turns to glass
  const inkOf = () => (S.dark ? '#c9ced3' : '#1d2126');
  function mat(p, color, part) {
    // one shared material for each look
    const lit = S.sel.has(p.i),
      hot = S.hot === p.i && !lit && !settling,
      fl = S.flow?.get(p.i),
      ghost = (S.see && !seen(p) && !lit) || (S.solo && !S.solo.has(p.i));
    const fade = Math.round(p.show * 8) / 8,
      k = [S.look, color, p.file, lit, hot, ghost, fade, S.acc ? p.score : '', !!S.cut, S.dark, S.gv, fl].join('|');
    const lamp = !ghost && !lit && !hot && fade === 1 && S.look === 'paint' && !S.acc && !S.cut && (X.lampOf(p, color) || X.glass(p, color));
    if (lamp) return lamp;
    if (ghost && p.show > 0.05)
      return glass(S.dark ? '#a9bdd0' : '#46586a', (S.dark ? 0.17 : 0.2) * (Math.round(p.show * 8) / 8), S.cut ? [plane] : null);
    let m = pool.get(k);
    if (m) return m;
    let o = finish(p.file, color, p.info.m, S.garage);
    o.fog = false;
    if (S.look === 'draw') o = { color: S.dark ? '#23272c' : '#fbfbfa', roughness: 0.95, metalness: 0 };
    if (S.acc) o = { color: S.acc(p), roughness: 0.75, metalness: 0 };
    if (fl) o = { color: fl, roughness: 0.5, metalness: 0.1, emissive: fl, emissiveIntensity: 0.22 };
    if (lit) o = { ...o, color: '#ff9417', metalness: 0.1, roughness: 0.45, emissive: '#ff7a00', emissiveIntensity: 0.28 };
    if (hot) o = { ...o, emissive: '#ff9417', emissiveIntensity: 0.22 };
    m =
      o.clearcoat && S.look !== 'draw' && !S.acc
        ? new THREE.MeshPhysicalMaterial(o)
        : (delete o.clearcoat, delete o.clearcoatRoughness, new THREE.MeshStandardMaterial(o));
    if (S.look === 'draw' || S.acc) m.envMapIntensity = 0.55;
    if (fade < 1) Object.assign(m, { transparent: true, opacity: fade, depthWrite: fade > 0.6 });
    if (S.cut) {
      m.side = THREE.DoubleSide;
      m.clippingPlanes = [plane];
      m.clipShadows = true;
    }
    m.polygonOffset = true;
    m.polygonOffsetFactor = 1;
    m.polygonOffsetUnits = 1;
    m.userData.hatch = p.i % 2;
    m.userData.ghost = ghost;
    m.userData.grain = S.look === 'paint' && /^(instruments|dash_shell)$/.test(p.file);
    if (!ghost) patch(m, TINTS[(p.tint ?? p.i) % TINTS.length]);
    pool.set(k, m);
    return m;
  }
  let settling = false;
  const linePool = new Map();
  function lineMat(p) {
    const ghost = S.see && !seen(p) && !S.sel.has(p.i),
      k = [S.look, ghost, S.dark, !!S.cut, S.sel.has(p.i), !!S.acc].join('|');
    let m = linePool.get(k);
    if (m) return m;
    const strong = S.look === 'draw';
    m = new THREE.LineBasicMaterial({ color: S.sel.has(p.i) ? '#b34a00' : inkOf(), transparent: true, opacity: ghost ? 0.1 : strong ? 0.85 : 0.3 });
    if (S.cut) m.clippingPlanes = [plane];
    linePool.set(k, m);
    return m;
  }
  // on the road, parts that can't be seen from the chosen view aren't drawn
  const buried = p =>
    p.layer === 5 ||
    /^(alternator_\w+|starter|stud|fork_spring|fork_damper|main_bush|front_bearing|battery|head_bearing|wheel_bearing|brake_shoe|shoe_spring|brake_cam|brake_pivot_pin|pivot_bearing|seat_pan|engine_bolt)$/.test(
      p.file,
    );
  const ahead = p =>
    /^(steering|fork_travel|clutch_lever|brake_lever|piston_slide|front_wheel_turn)$/.test(p.group) ||
    /^(tank|tank_cap|cylinder|rocker_cover|head|frame|seat|crankcase|front_cover|top_cover|footrest|footrest_rubber)$/.test(p.file);
  function paint() {
    for (const p of parts) {
      const on =
        p.show > 0.02 && !p.hidden && !p.gone && !(S.road && (buried(p) || (S.cam === 'rider' && !ahead(p)))) && (!S.solo || S.solo.has(p.i));
      for (const m of p.meshes) {
        m.visible = on;
        if (on) {
          m.material = mat(p, m.userData.color);
          m.castShadow = !m.material.userData.ghost && p.show > 0.5;
        }
      }
      if (p.line) {
        p.line.visible = on && p.show > 0.6 && (S.look === 'draw' || S.edges || !!S.acc);
        if (p.line.visible) p.line.material = lineMat(p);
      }
    }
    CUT.on.value = S.cut ? 1 : 0;
    matDirty = false;
    dirty = shade = true;
    sun.castShadow = !S.see && !S.solo;
  }
  let shade = true;
  renderer.shadowMap.autoUpdate = false;
  const M = {},
    tmp = new THREE.Matrix4(),
    T = new THREE.Matrix4();
  function place() {
    pose(S, M);
    body.matrix.copy(M.body);
    body.matrixWorldNeedsUpdate = true;
    for (const s of springs) {
      if (s.p.file === 'strut_spring') s.k = M.strutScale;
      else if (s.p.file === 'fork_spring') s.k = (s.len - S.fork) / s.len;
      else {
        const n = s.p.name.replace('valve_spring_', '');
        s.k = (s.len - (valveOpen(n, S.crank) - (SPRING_HOME[n] || 0))) / s.len;
      }
    }
    chain(S.crank);
    const e = S.explode;
    for (const p of parts) {
      if (p.show <= 0.02) continue;
      p.m.copy(M[p.group] || M.world);
      if (p.spring) {
        const s = p.spring;
        tmp
          .copy(s.basis)
          .multiply(T.makeTranslation(0, 0, s.at * (1 - s.k)).scale(V(1, 1, s.k)))
          .multiply(s.inv);
        p.m.multiply(tmp);
      }
      if (e) {
        p.m.elements[12] += p.off.x * e;
        p.m.elements[13] += p.off.y * e;
        p.m.elements[14] += p.off.z * e;
      }
      for (const m of p.meshes) {
        m.matrix.copy(p.m);
        if (p.flip) m.matrix.multiply(p.flip);
        m.matrixWorldNeedsUpdate = true;
      }
      if (p.line) {
        p.line.matrix.copy(p.m);
        p.line.matrixWorldNeedsUpdate = true;
      }
    }
    const nd = V(0, 0.718579, 0.695445);
    for (const [m, n] of needles) {
      m.matrix.copy(byName.get(n).m);
      const sd = n === 'dial_l' ? 1 : -1,
        c = V(sd * DIAL.x, DIAL.y, DIAL.z),
        a = tmp.makeRotationAxis(nd, (-DIAL.turn(sd < 0, sd > 0 ? S.kmh : S.rpm) * Math.PI) / 180),
        q = c.clone().applyMatrix4(a);
      a.setPosition(c.x - q.x, c.y - q.y, c.z - q.z);
      m.matrix.multiply(a);
      if (byName.get(n).flip) m.matrix.multiply(byName.get(n).flip);
    }
    gas.forEach((m, i) => {
      m.visible = S.gas && S.explode < 0.05;
      if (!m.visible) return;
      const sd = i ? -1 : 1,
        c = (((S.crank + (i ? 360 : 0)) % 720) + 720) % 720,
        x0 = pistonX(c) + 36,
        x1 = 196,
        st = (c / 180) | 0,
        f = (c % 180) / 180;
      m.matrix.makeScale(Math.max(2, x1 - x0), 1, 1).setPosition((sd * (x0 + x1)) / 2, i ? YR : YL, CRANK_Z);
      m.material.color.set(['#ff7a1a', '#9aa1a8', '#2f8fe0', '#7a66d9'][st]);
      m.material.opacity = [0.92 - f * 0.5, 0.34 * (1 - f * 0.5), 0.2 + 0.3 * f, 0.45 + 0.35 * f][st];
      m.matrixWorldNeedsUpdate = true;
    });
    X.place();
    floor.visible = S.explode < 0.02 && S.layer < 3 && !(S.cut && S.cut.axis === 'z');
    road.visible = floor.visible && !S.road && S.time === 'day' && S.kmh > 0.5;
    if (S.road) floor.visible = false;
    road.position.y = S.roadY % 500;
  }

  // ---------- size, camera ----------
  let W = 1,
    H = 1,
    scale = 1,
    slow = 0;
  const inset = { l: 0, r: 0, t: 0, b: 0 };
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== W || h !== H) {
      W = w;
      H = h;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    shift();
    dirty = true;
  }
  function shift() {
    camera.setViewOffset(W, H, -(inset.l - inset.r) / 2, -(inset.t - inset.b) / 2, W, H);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  let fly = null;
  const VIEWS = {
    home: [[0.86, -0.78, 0.26], [0, 105, 545], 2080],
    left: [[1, 0, 0.03], [0, 142, 580], 2380],
    right: [[-1, 0, 0.03], [0, 142, 580], 2380],
    front: [[0, -1, 0.04], [0, 0, 600], 1780],
    rear: [[0, 1, 0.06], [0, 0, 600], 1780],
    top: [[0.001, -0.02, 1], [0, 105, 500], 2350],
    engine: [[0.8, -0.66, 0.4], [0, 90, 400], 1100],
    run: [[0.82, -0.6, 0.4], [0, 120, 375], 930],
    sizes: [[1, 0, 0.03], [0, 80, 520], 2560],
    cyl: [[0.3, -0.2, 0.93], [0, 60, 380], 900],
    crank: [[0.34, -0.55, 0.76], [0, 40, 380], 860],
    'left engine': [[0.42, -0.3, 0.86], [0, 40, 380], 860],
    valves: [[0.6, -0.66, 0.45], [185, 40, 350], 620],
    'valves right': [[-0.6, -0.66, 0.45], [-185, 78, 350], 620],
    plate: [[0.24, 1, 0.16], [0, 1150, 560], 620],
    gearbox: [[0.95, 0.12, 0.5], [-10, 210, 335], 560],
    drive: [[0.75, 0.75, 0.5], [-70, 610, 345], 760],
    apart: [[0.78, -0.72, 0.3], [0, 40, 430], 3150],
    'rear drive': [[-0.8, 0.7, 0.35], [-60, 780, 340], 620],
  };
  function go(view, ms = 900, span, from) {
    // fly to a named view, or to a box, seen from where the camera is or from a given side
    rideCam();
    let dir, at, w;
    if (typeof view === 'string') {
      const q = VIEWS[view] || VIEWS.home;
      dir = V(...q[0]);
      at = V(...q[1]);
      w = span || q[2];
    } else {
      at = view.getCenter(V(0, 0, 0));
      w = Math.max(130, view.getSize(V(0, 0, 0)).length() * 1.25);
      dir = from ? V(...from) : camera.position.clone().sub(controls.target);
    }
    const uw = Math.max(80, W - inset.l - inset.r),
      uh = Math.max(80, H - inset.t - inset.b),
      t = Math.tan((camera.fov * Math.PI) / 360);
    const dist = (Math.max(w / uw, (w * (typeof view === 'string' ? (/^(left|right|sizes)$/.test(view) ? 0.6 : 0.76) : 0.9)) / uh) * H) / (2 * t);
    const to = at.clone().addScaledVector(dir.normalize(), dist),
      still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (!ms || still) {
      camera.position.copy(to);
      controls.target.copy(at);
      controls.update();
      dirty = true;
      return;
    }
    fly = { t: 0, ms, p0: camera.position.clone(), t0: controls.target.clone(), p1: to, t1: at };
  }
  // cameras that ride along
  const RIDE = {
    rider: { p: [0, 395, 1440], t: [0, -1500, 905], fov: 60, lean: 0.55 },
    chase: { p: [620, 3150, 1330], t: [120, -700, 760], fov: 46, lean: 0.12 },
    side: { p: [3500, 80, 760], t: [0, 80, 590], fov: 36, lean: 0 },
  };
  let fovTo = 28;
  function rideCam() {
    const c = RIDE[S.cam];
    controls.enabled = !c;
    const f = c ? c.fov * (W / H < 1 ? 1.25 : 1) : 28;
    if (camera.fov !== f) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
    if (!c) {
      camera.up.set(0, 0, 1);
      return;
    }
    fly = null;
    const a = (S.lean * c.lean * Math.PI) / 180,
      t = performance.now() / 1000,
      sh = Math.min(1, S.kmh / 120) * (S.cam === 'rider' ? 1.1 : 3),
      p = V(...c.p).applyAxisAngle(V(0, 1, 0), a),
      q = V(...c.t);
    p.x += Math.sin(t * 31) * sh * 0.5;
    p.z += Math.sin(t * 43) * sh;
    q.x += S.bend * 1.7e8 * (S.cam === 'side' ? 0 : 1);
    camera.up.set(Math.sin(a), 0, Math.cos(a));
    camera.position.copy(p);
    controls.target.copy(q);
    camera.lookAt(q);
  }
  controls.addEventListener('start', () => (fly = null));
  controls.addEventListener('change', () => (dirty = true));

  // ---------- pointing at parts: each part is drawn in its own flat colour, one pixel at a time ----------
  const idT = new THREE.WebGLRenderTarget(1, 1),
    idM = parts.map(
      (p, i) =>
        new THREE.MeshBasicMaterial({
          color: new THREE.Color().setRGB(((i + 1) & 255) / 255, ((i + 1) >> 8) / 255, 0, THREE.LinearSRGBColorSpace),
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
    );
  const settle = createSettle(renderer, scene, camera, sun),
    calm = () => S.look === 'paint' && !S.see && !S.cut && !S.acc && !S.flow && !S.solo && !S.road && !X.blinking();
  const soft = () => {
    const day = S.time === 'day';
    return {
      asLight: X.asLight,
      floor: floor.material,
      soft: day ? 0.16 : 0.06,
      key: day ? 1 : 1,
      sky: day ? 0.34 : 0.3,
      gain: day ? 3 : 1.8,
      tint: day ? '#ffffff' : '#9fb0d8',
    };
  };
  function flat(draw) {
    // everything in its own flat colour, for telling parts apart
    const keep = [],
      bg = scene.background;
    scene.background = null;
    const o = [floor, road, ...X.all, ...gas].map(q => [q, q.visible]);
    o.forEach(q => (q[0].visible = false));
    for (const p of parts) {
      if (p.line) {
        keep.push([p.line, p.line.visible]);
        p.line.visible = false;
      }
      for (const m of p.meshes)
        if (m.visible) {
          keep.push([m, true, m.material]);
          m.visible = !m.material.userData.ghost;
          m.material = idM[p.i];
        }
    }
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0, 0);
    draw();
    renderer.setRenderTarget(null);
    renderer.toneMapping = tm;
    scene.background = bg;
    for (const [q, vis, m] of keep) {
      q.visible = vis;
      if (m) q.material = m;
    }
    o.forEach(q => (q[0].visible = q[1]));
  }
  const idPass = to =>
    flat(() => {
      renderer.setRenderTarget(to);
      renderer.clear();
      renderer.render(scene, camera);
    });
  function hover(i) {
    S.hot = i;
    if (settling && settle.n) {
      settle.hot = i ?? -1;
      if (settle.n > 7) settle.present();
    } else matDirty = true;
  }
  function pick(x, y) {
    if (settling && settle.n) return parts[settle.pick(x, y)] || null;
    const keep = [],
      env = scene.environment,
      bg = scene.background,
      dpr = 1;
    scene.background = null;
    floor.visible = false;
    const xv = X.all.map(o => o.visible);
    X.all.forEach(o => (o.visible = false));
    const rv = road.visible;
    road.visible = false;
    const g0 = gas.map(m => m.visible);
    gas.forEach(m => (m.visible = false));
    for (const p of parts) {
      if (p.line) {
        keep.push([p.line, p.line.visible]);
        p.line.visible = false;
      }
      for (const m of p.meshes) {
        if (!m.visible) continue;
        const gh = m.material.userData.ghost;
        keep.push([m, true, m.material]);
        m.visible = !gh;
        idM[p.i].clippingPlanes = S.cut ? [plane] : null;
        m.material = idM[p.i];
      }
    }
    const v = camera.view && { ...camera.view };
    camera.setViewOffset(W, H, v.offsetX + x, v.offsetY + y, 1, 1);
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(idT);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const b = new Uint8Array(4);
    renderer.readRenderTargetPixels(idT, 0, 0, 1, 1, b);
    renderer.setRenderTarget(null);
    renderer.toneMapping = tm;
    scene.background = bg;
    shift();
    for (const [o, vis, m] of keep) {
      o.visible = vis;
      if (m) o.material = m;
    }
    gas.forEach((m, i) => (m.visible = g0[i]));
    road.visible = rv;
    X.all.forEach((o, i) => (o.visible = xv[i]));
    place();
    dirty = true;
    const n = (b[0] | (b[1] << 8)) - 1;
    return parts[n] || null;
  }
  const ray = new THREE.Raycaster();
  function hit(x, y) {
    // the exact point on the part's surface, for measuring
    const p = pick(x, y);
    if (!p) return null;
    ray.setFromCamera(
      new THREE.Vector2(((x + camera.view.offsetX) / W) * 2 - 1, 1 - ((y + camera.view.offsetY) / H) * 2),
      Object.assign(camera.clone(), {}),
    );
    const c = camera.clone();
    c.clearViewOffset();
    c.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((x + camera.view.offsetX) / W) * 2 - 1, 1 - ((y + camera.view.offsetY) / H) * 2), c);
    scene.updateMatrixWorld();
    const h = p.meshes
      .flatMap(m => {
        const o = m.material;
        m.material = idM[p.i];
        const r = ray.intersectObject(m, false);
        m.material = o;
        return r;
      })
      .filter(h => !S.cut || plane.distanceToPoint(h.point) >= -0.01)
      .sort((a, b) => a.distance - b.distance)[0];
    return h ? { p, at: h.point } : null;
  }
  const pv = V(0, 0, 0);
  const project = v => {
    pv.copy(v).project(camera);
    return [((pv.x + 1) / 2) * W, ((1 - pv.y) / 2) * H, pv.z < 1];
  };

  function setCut() {
    if (!S.cut) return;
    shade = true;
    const { axis, at, flip } = S.cut,
      n = { x: V(-1, 0, 0), y: V(0, 1, 0), z: V(0, 0, -1) }[axis],
      s = (axis === 'y' ? 1 : -1) * (flip ? -1 : 1);
    if (flip) n.negate();
    plane.normal.copy(n);
    plane.constant = -n.dot(V(1, 1, 1).multiply(axis === 'x' ? V(at, 0, 0) : axis === 'y' ? V(0, at, 0) : V(0, 0, at)));
    dirty = true;
  }
  let paper = '#eceeef';
  const relight = () => {
    theme(S.dark, paper);
    shade = true;
  };
  function theme(dark, bg) {
    S.dark = dark;
    paper = bg;
    X.setTime(bg);
    renderer.toneMappingExposure = dark && S.time === 'day' && !S.road ? 0.95 : 1;
    roadMat.color.set(inkOf());
    floor.material.opacity = dark ? 0.5 : 0.19;
    matDirty = true;
  }
  let nth = 0,
    quick = 0,
    ups = 0;
  let fps = 60,
    last = 0,
    rest = 0,
    crisp = false;
  function frame(now, tick) {
    if (busy) {
      last = now;
      return false;
    }
    const gap = (now - last) / 1000 || 0,
      dt = Math.min(0.05, gap);
    last = now;
    if (tick(Math.min(0.25, gap))) {
      dirty = true;
      if (!S.see) shade = true;
    }
    let fading = false;
    for (const p of parts)
      if (p.show !== p.goal) {
        p.show = Math.abs(p.goal - p.show) < 0.06 ? p.goal : p.show + (p.goal - p.show) * Math.min(1, dt * 9) + Math.sign(p.goal - p.show) * 0.012;
        fading = true;
      }
    if (fading) matDirty = true;
    if (fly) {
      fly.t += (dt * 1000) / fly.ms;
      const k = ease(Math.min(1, fly.t));
      camera.position.lerpVectors(fly.p0, fly.p1, k);
      controls.target.lerpVectors(fly.t0, fly.t1, k);
      dirty = true;
      if (fly.t >= 1) fly = null;
    }
    if (RIDE[S.cam] || !controls.enabled) {
      rideCam();
      if (S.cam !== 'free') dirty = true;
    }
    if (controls.enabled) controls.update();
    if (matDirty) paint();
    if (X.blinking() || X.lamps(M.world ? M : pose(S, M), dt)) dirty = true;
    if (!dirty) {
      rest++;
      if (scale < 1 && rest === 8) {
        const k = scale;
        scale = 1;
        resize();
        place();
        renderer.render(scene, camera);
        scale = k;
        crisp = true;
        dirty = false;
        return false;
      }
      if (rest > 9 && !settle.done && calm()) {
        if (!settling) {
          settling = true;
          settle.hot = S.hot ?? -1;
          if (S.hot !== null) {
            paint();
            dirty = false;
          }
        }
        settle.step(soft(), gap, idPass);
        if (settle.done) shade = true;
      }
      return false;
    }
    if (settling) {
      settling = false;
      settle.drop();
      shade = true;
      if (S.hot !== null) paint();
    }
    rest = 0;
    if (crisp) {
      crisp = false;
      resize();
    }
    place();
    X.lamps(M, X.blinking() ? dt : 0);
    if (S.road) {
      if (nth % 4) shade = false;
      if (nth++ % (S.cam === 'rider' ? 2 : 6) === 0) X.mirrors(renderer);
    }
    renderer.shadowMap.needsUpdate = shade;
    shade = false;
    renderer.render(scene, camera);
    dirty = false;
    if (gap < 0.5) fps += (1 / Math.max(gap, 0.001) - fps) * 0.05;
    // draw fewer pixels on a slow device
    if (gap > 0.034 && gap < 0.4) slow++;
    else slow = Math.max(0, slow - 0.5);
    if (slow > 16 && scale > 0.6) {
      scale *= 0.82;
      slow = quick = 0;
      resize();
    } else if (scale < 1 && ups < 6) {
      quick = gap < 0.0195 ? quick + 1 : Math.max(0, quick - 4);
      if (quick > 100) {
        scale = Math.min(1, scale / 0.82);
        quick = 0;
        ups++;
        resize();
      }
    }
    return true;
  }
  let busy = false;
  async function photo(w = 2560) {
    // a picture of the bike without the page around it, in the same light as a bike at rest
    const h = Math.round((w * 9) / 16),
      fine = calm(),
      one = fine && createSettle(renderer, scene, camera, sun, [w, h]),
      hot = S.hot;
    busy = true;
    S.hot = null;
    settle.drop();
    paint();
    const pose1 = () => {
        camera.aspect = w / h;
        camera.setViewOffset(w, h, 0, 0, w, h);
        camera.updateProjectionMatrix();
      },
      back = () => {
        camera.aspect = W / H;
        shift();
      };
    try {
      if (one) {
        place();
        X.lamps(M, 0);
        do {
          pose1();
          one.step(soft(), 0, idPass);
          back();
          if (one.n % 3 === 0) await new Promise(r => setTimeout(r));
        } while (!one.done);
      }
      pose1();
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      if (one) one.present(1);
      else {
        place();
        X.lamps(M, 0);
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
      }
      const b = new Promise(r => canvas.toBlob(r, 'image/png'));
      resize();
      back();
      paint();
      place();
      X.lamps(M, 0);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      return await b;
    } finally {
      one?.dispose?.();
      S.hot = hot;
      settling = busy = false;
      matDirty = dirty = shade = true;
    }
  }
  return {
    X,
    relight,
    photo,
    restyle: () => {
      S.gv++;
      for (const m of pool.values()) m.dispose();
      pool.clear();
      X.redraw();
      matDirty = true;
    },
    model,
    parts,
    byName,
    S,
    V,
    VIEWS,
    inset,
    camera,
    controls,
    renderer,
    scene,
    frame,
    go,
    pick,
    hover,
    settle,
    hit,
    project,
    resize,
    theme,
    setCut,
    shift: () => {
      shift();
      dirty = true;
    },
    touch: () => (dirty = shade = true),
    fps: () => fps,
    scale: () => scale,
    repaint: () => (matDirty = true),
    flying: () => !!fly,
    drawNow() {
      paint();
      place();
      X.lamps(M, 0);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
    },
  };
}
