// Everything around the bike: lamps that light up, day and night, the road, and the owner's plate, badge and dial faces.
import * as THREE from 'three';
import { drawPlate, drawBadge, drawSide, drawDial, drawSwitchRing, drawSwitchWords, drawArrow, drawWall, SHAPES, DIAL } from './garage.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  D = Math.PI / 180,
  still = m => {
    m.matrixAutoUpdate = false;
    return m;
  };
const GLOW = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
export const canvasTex = (w = 256, h = w, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f?.(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
export const TIMES = {
  day: {
    open: 0.72,
    sunR: 3,
    env: 0.78,
    sun: 2.05,
    sunC: '#ffffff',
    at: [1500, -1700, 3300],
    rim: 0.9,
    sky: ['#4f8fd0', '#dfeaf0'],
    grass: '#7f9152',
    tree: '#48663a',
    hill: '#8fa6ab',
    road: '#8a8d90',
    stars: 0,
    beam: 0,
  },
  dusk: {
    open: 0.62,
    sunR: 2.4,
    env: 0.2,
    sun: 1.25,
    sunC: '#ffa565',
    at: [-2600, -2400, 700],
    rim: 0.5,
    sky: ['#26375e', '#f0a068'],
    grass: '#4b5134',
    tree: '#1f2c22',
    hill: '#4c4560',
    road: '#5b5a60',
    stars: 0.15,
    beam: 0.28,
    bg: '#3b3f52',
  },
  night: {
    open: 0.5,
    sunR: 0.55,
    env: 0.05,
    sun: 0.42,
    sunC: '#a9c4ff',
    at: [-1800, 1500, 3200],
    rim: 0.12,
    sky: ['#03050b', '#101a2c'],
    grass: '#2f3826',
    tree: '#131a14',
    hill: '#0b111c',
    road: '#6a6c70',
    stars: 1,
    beam: 1,
    bg: '#0a0c11',
  },
};

export function createScene({ scene, body, camera, S, byName, sun, rim, floor, reflect }) {
  const all = [],
    add = (o, to = scene) => {
      to.add(o);
      all.push(o);
      return o;
    };
  // ---------- lamps ----------
  const lampMat = (c, off, o = {}) => {
    const m = new THREE.MeshPhysicalMaterial({
      color: off,
      roughness: 0.2,
      clearcoat: 1,
      emissive: c,
      emissiveIntensity: 0,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      ...o,
    });
    return m;
  };
  const L = {
    head: lampMat('#fff1d6', '#dfe7ec', { metalness: 0.8, roughness: 0.2 }),
    tail: lampMat('#ff1408', '#a11019'),
    high: lampMat('#2f7bff', '#121c38', { clearcoat: 0, roughness: 0.6, envMapIntensity: 0.5 }),
    neutral: lampMat('#1fdd4e', '#0f2a19', { clearcoat: 0, roughness: 0.6, envMapIntensity: 0.5 }),
    red: lampMat('#ff2414', '#47120f', { clearcoat: 0, roughness: 0.6, envMapIntensity: 0.5 }),
    tl: lampMat('#22ff9c', '#0f6b46', { clearcoat: 0.2, roughness: 0.45, envMapIntensity: 0.7 }),
    tr: lampMat('#22ff9c', '#0f6b46', { clearcoat: 0.2, roughness: 0.45, envMapIntensity: 0.7 }),
  };
  L.needle = lampMat('#eaf6da', '#f4f5f0', { clearcoat: 0, roughness: 0.6 });
  for (const k of ['fl', 'fr', 'rl', 'rr']) L[k] = lampMat('#ff8a00', '#d9790d');
  const lampOf = (p, c) =>
    p.file === 'headlight_lens' && c === '#e6eef2'
      ? L.head
      : p.file === 'tail_lamp' && c === '#b3121c'
        ? L.tail
        : p.file === 'indicator' && c === '#e8850c'
          ? L[p.name.replace(/^indicator_(.)\w+_(.)$/, '$1$2')]
          : c === 'needle'
            ? L.needle
            : p.file === 'dash_lamp'
              ? L[p.name === 'dash_lamp_l' ? 'tl' : 'tr']
              : null;
  const glow = canvasTex(128, 128, (c, w) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.16, 'rgba(255,255,255,.62)');
    g.addColorStop(0.45, 'rgba(255,255,255,.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  });
  const glow2 = canvasTex(128, 128, (c, w) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64),
      a = d => (d < 0.16 ? 1 - (d / 0.16) * 0.38 : d < 0.45 ? 0.62 - ((d - 0.16) / 0.29) * 0.49 : 0.13 * (1 - (d - 0.45) / 0.55));
    for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, `rgba(255,255,255,${a(i / 16) ** 1.5})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  });
  const halo = (color, at, dir, size, group) => {
    const s = add(
      new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, ...GLOW, depthWrite: false, fog: false, opacity: 0 })),
    );
    s.userData = { at, dir, size, group };
    s.renderOrder = 6;
    s.visible = false;
    return s;
  };
  const H = {
    head: halo('#ffe7bd', V(0, -478, 885), V(0, -1, 0), 900, 'steering'),
    tail: halo('#ff2010', V(0, 1212, 700), V(0, 1, 0), 420, 'world'),
    fl: halo('#ff8c1a', V(207, -466, 760), V(0, -1, 0), 330, 'steering'),
    fr: halo('#ff8c1a', V(-207, -466, 760), V(0, -1, 0), 330, 'steering'),
    rl: halo('#ff8c1a', V(216, 1169, 647), V(0, 1, 0), 330, 'world'),
    rr: halo('#ff8c1a', V(-216, 1169, 647), V(0, 1, 0), 330, 'world'),
  };
  // real light on the ground and the bike. They are always in the scene at zero, so that switching one on costs nothing.
  const spot = new THREE.SpotLight('#ffe9c4', 0, 90000, 24 * D, 0.75, 0),
    tailP = new THREE.PointLight('#ff2a1a', 0, 2200, 0),
    left = new THREE.PointLight('#ff8c1a', 0, 1800, 0),
    rightP = new THREE.PointLight('#ff8c1a', 0, 1800, 0);
  scene.add(spot, spot.target, tailP, left, rightP);
  const beam = add(
    still(
      new THREE.Mesh(
        new THREE.ConeGeometry(1500, 5200, 48, 1, true).translate(0, -2600, 0).rotateX(0),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          ...GLOW,
          side: THREE.DoubleSide,
          uniforms: { k: { value: 0 }, g: { value: 1 } },
          vertexShader:
            'varying float d;varying vec3 n,v;void main(){d=-position.y/5200.;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
          fragmentShader:
            'uniform float k,g;varying float d;varying vec3 n,v;void main(){float e=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(1.,.92,.75,pow(clamp(k*.13*pow(clamp(1.-d,0.,1.),2.2)*smoothstep(0.,.75,e),0.,1.),g));}',
        }),
      ),
    ),
  );
  beam.renderOrder = 5;

  // ---------- plate, badge, dials ----------
  const decals = [];
  const decal = (geo, mat, part, local, when) => {
    const m = add(still(new THREE.Mesh(geo, mat)), body);
    m.frustumCulled = false;
    m.renderOrder = 1;
    const d = { m, part: byName.get(part), local, when };
    decals.push(d);
    return d;
  };
  const basis = (o, z, up) => {
    z = z.clone().normalize();
    const x = up.clone().cross(z).normalize(),
      y = z.clone().cross(x);
    return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
  };
  const G = S.garage,
    sheet = o => new THREE.MeshPhysicalMaterial({ transparent: true, alphaTest: 0.4, roughness: 0.45, fog: false, ...o });
  const plateT = canvasTex(),
    plateM = sheet({ map: plateT, clearcoat: 0, roughness: 0.6, emissive: '#fff', emissiveMap: plateT, emissiveIntensity: 0 }),
    plateB = new THREE.MeshStandardMaterial({ color: '#8b9094', metalness: 0.5, roughness: 0.5, fog: false }),
    pn = V(0, 0.9837, 0.1797),
    pAt = V(0, 1149, 535.5);
  const plate = decal(new THREE.PlaneGeometry(1, 1), plateM, 'tail_bracket', null, () => G.plate),
    plateBack = decal(new THREE.PlaneGeometry(1, 1), plateB, 'tail_bracket', null, () => G.plate);
  const badgeT = canvasTex(),
    badgeM = sheet({ map: badgeT, clearcoat: 1, roughness: 0.3 });
  let badgeImg = null;
  const hasBadge = () => true;
  for (const s of [1, -1]) {
    const n = V(s * 0.97513, -0.08317, 0.20544);
    decal(new THREE.CircleGeometry(33.4, 64), badgeM, 'tank', basis(V(s * 131.3, -46, 800).addScaledVector(n, 1.75), n, V(0, 0, 1)), hasBadge);
  }
  {
    // the same badge, smaller, on the pad below the dials
    const n = V(0, 0.224951, 0.97437);
    decal(
      new THREE.CircleGeometry(17.7, 48),
      sheet({ map: badgeT, color: '#b4b4b4', clearcoat: 0.25, roughness: 0.55, envMapIntensity: 0.6 }),
      'dash_badge',
      basis(V(0, -241.397, 998.22).addScaledVector(n, 1.6), n, V(0, -0.97437, 0.224951)),
      hasBadge,
    );
  }
  const sideT = canvasTex(1024, 320),
    sideM = sheet({ map: sideT, alphaTest: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 });
  // the model name, straight on the paint of both side covers, where the factory photo has it
  for (const [s, n] of [
    [1, 'side_cover_l'],
    [-1, 'side_cover_r'],
  ])
    decal(new THREE.PlaneGeometry(100, 31.25), sideM, n, basis(V(s * 133.3, 492, 556), V(s, 0, 0), V(0, 0, 1)), () => true);
  // the printed words on the two switch housings
  for (const [n, o, z, x] of [
    ['switch_housing', V(182.52, -202.153, 1000.516), V(-0.245, 0.784, 0.57), V(-0.947, -0.32, 0.033)],
    ['throttle_housing', V(-176.364, -204.231, 1000.728), V(0.245, 0.784, 0.57), V(-0.947, 0.32, -0.033)],
  ]) {
    const t = canvasTex(768, 512, c => drawSwitchWords(c, n === 'switch_housing')),
      up = z.clone().cross(x);
    decal(
      new THREE.PlaneGeometry(54, 36),
      sheet({ map: t, alphaTest: 0.2, clearcoat: 0, roughness: 0.6 }),
      n,
      basis(o.addScaledVector(z, 0.15), z, up),
      () => true,
    );
  }
  // tyre walls: a band that follows the rubber's own curve, with the size on it
  const walls = [];
  for (const [n, text] of [
    ['front_tyre', '3.25 – 18'],
    ['rear_tyre', '4.00 – 18'],
  ]) {
    const p = byName.get(n),
      a = p.meshes[0].geometry.attributes.position,
      b = p.box,
      zc = (b.min.z + b.max.z) / 2,
      R = (b.max.z - b.min.z) / 2,
      top = new Map(),
      yc = (b.min.y + b.max.y) / 2;
    for (let i = 0; i < a.count; i++) {
      const r = Math.round(Math.hypot(a.getY(i) - yc, a.getZ(i) - zc)),
        x = a.getX(i);
      if (r > R * 0.7 && x > (top.get(r) || 0)) top.set(r, x);
    }
    const pts = [];
    for (const q of [...top].sort((q, w) => q[0] - w[0])) {
      while (pts.length > 1 && (pts.at(-1)[0] - pts.at(-2)[0]) * (q[1] - pts.at(-2)[1]) >= (pts.at(-1)[1] - pts.at(-2)[1]) * (q[0] - pts.at(-2)[0]))
        pts.pop();
      pts.push(q);
    } // only the outer skin counts
    const at = r => {
      let i = pts.findIndex(q => q[0] >= r);
      if (i < 1) return pts.at(-1)[1];
      const [r0, x0] = pts[i - 1],
        [r1, x1] = pts[i];
      return x0 + ((x1 - x0) * (r - r0)) / (r1 - r0);
    };
    const t = canvasTex(8, 8),
      m = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        roughness: 0.62,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
    walls.push([t, text]);
    for (const s of [1, -1]) {
      const r0 = R * 0.795,
        r1 = R * 0.905,
        g = new THREE.PlaneGeometry(1, 1, 180, 8),
        q = g.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const f = (q.getX(i) + 0.5) * Math.PI * 2 * -s,
          r = r0 + (q.getY(i) + 0.5) * (r1 - r0);
        q.setXYZ(i, s * (at(r) + 0.5), yc + r * Math.sin(-f), zc + r * Math.cos(f));
      }
      g.computeVertexNormals();
      decal(g, m, n, new THREE.Matrix4(), () => true);
    }
  }
  // ---------- the dash ----------
  const nd = V(0, 0.718579, 0.695445),
    upDash = V(0, -0.695445, 0.718579),
    dashAt = (x, down, out) => basis(V(x, -318.7, 1038.5).addScaledVector(upDash, -down).addScaledVector(nd, out), nd, upDash), // from the middle of the dash: right of the bike's centre is minus x
    faces = [];
  const glassD = new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.04, metalness: 0, specularIntensity: 0.22, fog: false, ...GLOW });
  for (const [n, s] of [
    ['dial_l', 1],
    ['dial_r', -1],
  ]) {
    const t = canvasTex(768),
      e = canvasTex(768),
      o = V(s * DIAL.x, DIAL.y, DIAL.z);
    faces.push([t, e, s < 0]);
    const d = decal(
      new THREE.CircleGeometry(DIAL.r, 72),
      new THREE.MeshStandardMaterial({
        map: t,
        emissiveMap: e,
        emissive: '#d9ffc4',
        emissiveIntensity: 0,
        color: '#c4c4c4',
        roughness: 0.85,
        envMapIntensity: 0.55,
        fog: false,
      }),
      n,
      basis(o.clone().addScaledVector(nd, 1.95), nd, upDash),
      () => true,
    );
    d.dial = true;
    decal(new THREE.CircleGeometry(DIAL.r + 0.1, 72), glassD, n, basis(o.clone().addScaledVector(nd, 6.5), nd, upDash), () => true).m.renderOrder = 3;
    if (s < 0)
      // four lamps in the lower half of the rev counter: charge and oil in red, neutral in green, high beam in blue
      for (const [m, x, y, w, h] of [
        [L.red, 0.2, 0.405, 0.31, 0.17],
        [L.red, -0.2, 0.405, 0.31, 0.17],
        [L.neutral, 0.2, 0.735, 0.27, 0.13],
        [L.high, -0.2, 0.735, 0.27, 0.13],
      ])
        decal(
          new THREE.PlaneGeometry(w * DIAL.r, h * DIAL.r),
          m,
          n,
          basis(
            o
              .clone()
              .add(V(x * DIAL.r, 0, 0))
              .addScaledVector(upDash, -y * DIAL.r)
              .addScaledVector(nd, 2.2),
            nd,
            upDash,
          ),
          () => true,
        );
  }
  for (const s of [1, -1]) {
    const t = canvasTex(128);
    drawArrow(t.image, s > 0);
    decal(
      new THREE.CircleGeometry(4.6, 32),
      sheet({ map: t, alphaTest: 0.05, roughness: 0.3 }),
      s > 0 ? 'dash_lamp_l' : 'dash_lamp_r',
      dashAt(s * 13.8, -38.3, 1.72),
      () => true,
    );
  }
  const ringT = canvasTex(512),
    ringM = sheet({ map: ringT, alphaTest: 0.05, roughness: 0.7 });
  decal(new THREE.RingGeometry(15.3, 21.6, 64), ringM, 'instruments', dashAt(0, 33.5, 2.5), () => true);
  let kmDrawn = -1,
    tripDrawn = -1,
    km = 0,
    trip = 0;
  const dials = (all = true) => {
    kmDrawn = Math.floor(km);
    tripDrawn = Math.floor(trip * 10);
    for (const [t, e, r] of faces) {
      if (r && !all) continue;
      drawDial(t.image, r, km, trip, false);
      drawDial(e.image, r, km, trip, true);
      t.needsUpdate = e.needsUpdate = true;
    }
  };
  // ---------- bare and machined bands on the front disc and its carrier ----------
  for (const [n, r0, r1, x, o] of [
    ['brake_disc', 72.2, 91.4, 51.23, { color: '#aeaaa8', metalness: 0.9, roughness: 0.52 }],
    ['disc_carrier', 32.6, 47.2, 23.34, { color: '#a4a8aa', metalness: 0.8, roughness: 0.42 }],
  ])
    decal(
      new THREE.RingGeometry(r0, r1, 96),
      new THREE.MeshStandardMaterial({ fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...o }),
      n,
      basis(V(x, -600, 317), V(1, 0, 0), V(0, 0, 1)),
      () => true,
    );
  // ---------- the brake hose, which bends as the bars turn and the fork moves ----------
  const hoseP = [
      [64, -430, 519, 1],
      [66, -424, 560, 1],
      [84, -388, 640, 0.55],
      [90, -352, 720, 0],
      [88, -318, 785, 0],
      [66, -318, 860, 0],
      [56, -326, 920, 0],
      [20, -314, 950, 0],
      [-60, -304, 950, 0],
      [-112, -268, 968, 0],
      [-126, -256, 977.5, 0],
      [-138, -254.5, 978.2, 0],
    ],
    hose = add(
      still(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.72, fog: false }))),
      body,
    );
  hose.castShadow = hose.receiveShadow = true;
  hose.frustumCulled = false;
  let hoseKey = '';
  const bendHose = ok => {
    const low = byName.get('hose_bracket'),
      high = byName.get('master_cylinder');
    hose.visible = ok && S.explode < 0.004 && [low, high].every(p => p && p.show > 0.9 && !p.hidden && !p.gone && (!S.solo || S.solo.has(p.i)));
    if (!hose.visible) return;
    const key = [...low.m.elements, ...high.m.elements].map(v => v.toFixed(2)).join();
    if (key === hoseKey) return;
    hoseKey = key;
    const pts = hoseP.map(([x, y, z, k]) =>
      V(x, y, z)
        .applyMatrix4(high.m)
        .lerp(V(x, y, z).applyMatrix4(low.m), k),
    );
    hose.geometry.dispose();
    hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 96, 4.6, 12);
  };
  let walled = false;
  function redraw() {
    if (!walled || document.fonts?.status === 'loaded') {
      walled = true;
      for (const [t, s] of walls) {
        drawWall(t.image, s);
        t.dispose();
        t.needsUpdate = true;
      }
    }
    drawPlate(plateT.image, G);
    plateT.dispose();
    plateT.needsUpdate = true;
    const [w, h] = SHAPES[G.shape] || SHAPES.two,
      up = V(0, 0, 1);
    plate.local = basis(pAt.clone().addScaledVector(pn, 3.4), pn, up).multiply(new THREE.Matrix4().makeScale(w, h, 1));
    plateBack.local = basis(pAt.clone().addScaledVector(pn, 1.6), pn.clone().negate(), up).multiply(
      new THREE.Matrix4().makeScale(w * 0.975, h * 0.975, 1),
    );
    if (hasBadge()) {
      drawBadge(badgeT.image, G, badgeImg);
      badgeT.dispose();
      badgeT.needsUpdate = true;
    }
    drawSide(sideT.image, G);
    sideT.needsUpdate = true;
    drawSwitchRing(ringT.image);
    ringT.needsUpdate = true;
    km = G.km || 0;
    dials();
  }

  // ---------- ground at dusk and night, when the bike stands in the studio ----------
  const pool = add(
    new THREE.Mesh(
      new THREE.CircleGeometry(14000, 64),
      new THREE.MeshStandardMaterial({
        color: '#44474c',
        roughness: 0.85,
        transparent: true,
        depthWrite: false,
        fog: false,
        alphaMap: canvasTex(256, 256, (c, w) => {
          const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
          g.addColorStop(0, '#fff');
          g.addColorStop(0.35, '#999');
          g.addColorStop(1, '#000');
          c.fillStyle = g;
          c.fillRect(0, 0, w, w);
        }),
      }),
    ),
  );
  pool.material.alphaMap.colorSpace = THREE.NoColorSpace;
  pool.receiveShadow = true;
  pool.position.z = -0.6;
  pool.renderOrder = -1;
  pool.visible = false;

  // ---------- the road ----------
  const world = add(new THREE.Group()),
    bendU = { value: 0 },
    run = new THREE.Group();
  world.add(run);
  world.visible = false;
  const P = 200000;
  const bend = m => {
    m.onBeforeCompile = s => {
      s.uniforms.uBend = bendU;
      s.vertexShader = s.vertexShader
        .replace('void main() {', 'uniform float uBend;\nvoid main() {')
        .replace(
          '#include <project_vertex>',
          'vec4 mvPosition=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nmvPosition=instanceMatrix*mvPosition;\n#endif\nmvPosition=modelMatrix*mvPosition;{float d=max(0.,-mvPosition.y-1200.),c=min(d,170000.);mvPosition.x+=uBend*(c*c+2.*c*(d-c));}\nmvPosition=viewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;',
        );
    };
    m.customProgramCacheKey = () => 'bend';
    return m;
  };
  const noise = (base, spread, n) =>
    canvasTex(256, 256, (c, w) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, w);
      for (let i = 0; i < n; i++) {
        const v = (Math.random() * spread) | 0;
        c.fillStyle = i % 2 ? `rgba(0,0,0,${v / 255})` : `rgba(255,255,255,${v / 255})`;
        c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 3);
      }
    });
  const tile = (t, x, y) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(x, y);
      return t;
    },
    strip = (w, x, z, m, seg = 160) => {
      const g = new THREE.PlaneGeometry(w, P * 3, w > 9000 ? 24 : 1, seg).translate(x, -P * 0.8, z),
        o = new THREE.Mesh(g, m);
      o.receiveShadow = true;
      o.frustumCulled = false;
      run.add(o);
      return o;
    };
  const grass = bend(new THREE.MeshStandardMaterial({ map: tile(noise('#c8c8c8', 60, 9000), 60, 150), roughness: 1 })),
    tar = bend(new THREE.MeshStandardMaterial({ map: tile(noise('#bdbdbd', 34, 14000), 3, 240), roughness: 0.9 })),
    white = bend(new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.7 }));
  strip(320000, 0, -60, grass, 200);
  strip(7600, 1750, -4, tar, 300);
  strip(120, -1700, 0, white, 300);
  strip(120, 5200, 0, white, 300);
  const inst = (g, m, list) => {
    const o = new THREE.InstancedMesh(g, m, list.length * 3);
    let n = 0;
    for (let r = -2; r < 1; r++)
      for (const q of list)
        o.setMatrixAt(
          n++,
          new THREE.Matrix4().compose(
            V(q[0], q[1] + r * P + 60000 - P * 0.3, q[2] || 0),
            new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), q[4] || 0),
            V(1, 1, 1).multiplyScalar(q[3] || 1),
          ),
        );
    o.frustumCulled = false;
    run.add(o);
    return o;
  };
  const line = [];
  for (let y = 0; y < P; y += 10000) line.push([1750, y, 1]);
  inst(new THREE.PlaneGeometry(120, 4000, 1, 6), white, line);
  const posts = [];
  for (let y = 0; y < P; y += 25000) posts.push([-2900, y, 450], [6400, y, 450]);
  inst(new THREE.BoxGeometry(120, 80, 900), white, posts);
  const refl = bend(new THREE.MeshStandardMaterial({ color: '#ffb84d', emissive: '#ffa51f', emissiveIntensity: 0 }));
  inst(new THREE.BoxGeometry(60, 86, 160).translate(0, 0, 250), refl, posts);
  const tree = bend(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })),
    bark = bend(new THREE.MeshStandardMaterial({ color: '#4a3b2d', roughness: 1 })),
    spots = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 190; i++) {
    const s = rnd() < 0.5 ? -1 : 1;
    spots.push([1750 + s * (9500 + rnd() ** 1.7 * 105000), rnd() * P, 0, 0.7 + rnd() * 0.9, rnd() * 6]);
  }
  inst(new THREE.IcosahedronGeometry(2300, 1).scale(1, 1, 1.35).translate(0, 0, 5200), tree, spots);
  inst(new THREE.CylinderGeometry(190, 260, 2700, 6).rotateX(Math.PI / 2).translate(0, 0, 1300), bark, spots);
  const hillG = new THREE.BufferGeometry();
  {
    const p = [],
      ix = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2,
        r = 460000,
        z = 21000 + 15000 * Math.sin(a * 3 + 1) + 9000 * Math.sin(a * 7) + 5000 * Math.sin(a * 17 + 2);
      p.push(r * Math.cos(a), r * Math.sin(a), -4000, r * Math.cos(a), r * Math.sin(a), Math.max(6000, z));
      if (i) {
        const q = i * 2;
        ix.push(q - 2, q, q - 1, q, q + 1, q - 1);
      }
    }
    hillG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    hillG.setIndex(ix);
  }
  const hills = new THREE.Mesh(hillG, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }));
  hills.frustumCulled = false;
  world.add(hills);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900000, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        a: { value: new THREE.Color() },
        b: { value: new THREE.Color() },
        stars: { value: 0 },
        s: { value: V(0, 0, 1) },
        sc: { value: new THREE.Color() },
      },
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 a,b,s,sc;uniform float stars;varying vec3 p;float h(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5);}void main(){vec3 d=normalize(p);float t=pow(clamp(d.z,0.,1.),.55);vec3 c=mix(b,a,t);float g=max(0.,dot(d,normalize(s)));c+=sc*(pow(g,900.)*1.4+pow(g,18.)*.22);vec3 q=floor(d*190.);vec3 f=fract(d*190.)-.5;float r=h(q);c+=stars*step(.991,r)*smoothstep(.32,.0,length(f))*(.4+.6*h(q+7.))*smoothstep(.02,.2,d.z);gl_FragColor=vec4(c,1.);}',
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  world.add(sky);
  const fog = new THREE.Fog('#fff', 70000, 430000),
    raw = c => new THREE.Color(c).convertLinearToSRGB();

  // ---------- light and weather ----------
  function setTime(bg) {
    // S.time and S.road decide how the scene is lit
    const t = TIMES[S.time] || TIMES.day,
      d = S.dark && S.time === 'day' && !S.road;
    scene.environment = reflect(S.road ? 'road-' + S.time : d || S.time !== 'day' ? 'dark' : 'light', t);
    scene.environmentIntensity = S.road ? t.open : d ? 0.9 : t.env;
    sun.intensity = S.road ? t.sunR : d ? 1.9 : t.sun;
    sun.color.set(t.sunC);
    sun.position.set(...t.at);
    rim.intensity = t.rim;
    sun.shadow.camera.updateProjectionMatrix();
    world.visible = S.road;
    scene.fog = S.road ? fog : null;
    fog.color.set(t.sky[1]);
    fog.near = S.time === 'night' ? 30000 : 70000;
    fog.far = S.time === 'night' ? 260000 : 430000;
    scene.background = S.road ? null : new THREE.Color(t.bg || bg);
    sky.material.uniforms.a.value.copy(raw(t.sky[0]));
    sky.material.uniforms.b.value.copy(raw(t.sky[1]));
    sky.material.uniforms.stars.value = t.stars;
    sky.material.uniforms.s.value.set(...t.at);
    sky.material.uniforms.sc.value.copy(raw(t.sunC)).multiplyScalar(S.time === 'night' ? 0.8 : 1);
    hills.material.color.set(t.hill);
    grass.color.set(t.grass);
    tree.color.set(t.tree);
    tar.color.set(t.road);
  }
  let clock = 0,
    last = '';
  // called for every frame that is drawn: which lamps are on, and how bright
  function lamps(M, dt) {
    const l = S.light,
      t = TIMES[S.time],
      ign = l.ign || l.head || l.turn,
      turning = l.turn && ign,
      blink = turning && clock % 0.72 < 0.4,
      dark = S.time === 'day' ? 0.25 : 1,
      running = S.rpm > 700,
      on = !S.see && !S.cut && S.look === 'paint' && !S.solo && S.explode < 0.02 && S.layer < 1 && !S.acc;
    if (l.turn) clock += dt;
    else clock = 0;
    const lit = {
      head: [0, 0.35, 2.2, 3.4][l.head],
      tail: (l.head ? 0.32 : 0) + (S.brake > 0.05 && ign ? 1.15 : 0),
      high: l.head === 3 ? 3 : 0,
      neutral: ign && !S.gear ? 2.6 : 0,
      red: ign && !running ? 2.8 : 0,
      tl: blink && l.turn !== 'r' ? 1.5 : 0,
      tr: blink && l.turn !== 'l' ? 1.5 : 0,
      needle: l.head && S.time !== 'day' ? 0.9 : 0,
    };
    for (const [k, side] of [
      ['fl', 'l'],
      ['rl', 'l'],
      ['fr', 'r'],
      ['rr', 'r'],
    ])
      lit[k] = blink && (l.turn === side || l.turn === 'h') ? 1.25 : 0;
    for (const k in lit) L[k].emissiveIntensity = lit[k];
    for (const d of decals) if (d.dial) d.m.material.emissiveIntensity = l.head ? (S.time === 'day' ? 0.12 : 0.75) : 0;
    const q = V(0, 0, 0),
      dir = V(0, 0, 0),
      eye = V(0, 0, 0);
    for (const k in H) {
      const s = H[k],
        u = s.userData,
        m = body.matrix.clone().multiply(M[u.group] || M.world);
      q.copy(u.at).applyMatrix4(m);
      dir.copy(u.dir).transformDirection(m);
      const f = Math.max(0, dir.dot(eye.copy(camera.position).sub(q).normalize())),
        p = (lit[k] || 0) * f * dark;
      s.visible = on && p > 0.02;
      s.position.copy(q);
      s.material.opacity = Math.min(1, k === 'head' ? p * 0.4 : p * 0.62);
      const z = u.size * (k === 'head' ? 0.6 + lit[k] * 0.16 : 0.55 + lit[k] * 0.5);
      s.scale.set(z, z, 1);
    }
    const sm = body.matrix.clone().multiply(M.steering),
      hi = l.head === 3;
    spot.position.set(0, -480, 885).applyMatrix4(sm);
    spot.target.position.set(0, -480 - 9000, hi ? 640 : 60).applyMatrix4(sm);
    spot.intensity = on ? [0, 0.1, 7, 12][l.head] * (S.time === 'day' ? 0.12 : 1) : 0;
    spot.angle = (hi ? 20 : 26) * D;
    tailP.position.set(0, 1420, 640).applyMatrix4(body.matrix);
    tailP.intensity = on ? lit.tail * 0.3 * dark : 0;
    plateM.emissiveIntensity = on && l.head && S.time !== 'day' ? 0.55 : 0;
    left.intensity = on ? lit.fl * 0.4 * dark : 0;
    rightP.intensity = on ? lit.fr * 0.4 * dark : 0;
    left.position.set(520, camera.position.y < 0 ? -640 : 1330, 720).applyMatrix4(body.matrix);
    rightP.position.set(-520, left.position.y, 720);
    beam.visible = on && l.head > 1 && t.beam > 0 && S.cam !== 'rider';
    if (beam.visible) {
      beam.material.uniforms.k.value = t.beam * (hi ? 1.5 : 1);
      beam.matrix.copy(sm).multiply(new THREE.Matrix4().makeRotationX((hi ? 1 : 5) * D).setPosition(0, -470, 885));
      beam.matrixWorldNeedsUpdate = true;
    }
    refl.emissiveIntensity = l.head > 1 && S.time !== 'day' ? 2.2 : 0;
    pool.visible = !S.road && S.time !== 'day' && S.explode < 0.02;
    floor.visible = floor.visible && !S.road && S.time === 'day';
    const key = JSON.stringify(lit) + S.time;
    const changed = key !== last;
    last = key;
    return changed;
  }
  const kept = [];
  const asLight = on => {
    const e = { day: 1.2, dusk: 1.35, night: 1.8 }[S.time];
    for (const k in H) {
      const m = H[k].material;
      if (on) {
        kept.push([m, m.opacity]);
        m.map = glow2;
        m.opacity **= e;
      } else m.map = glow;
    }
    if (!on) for (const [m, o] of kept.splice(0)) m.opacity = o;
    beam.material.uniforms.g.value = on ? e : 1;
  };
  // the mirrors show the road behind the bike
  const rear = new THREE.WebGLRenderTarget(256, 256, { samples: 2 }),
    rearCam = new THREE.PerspectiveCamera(46, 1, 200, 1500000),
    glassM = new THREE.MeshBasicMaterial({ map: rear.texture, fog: false });
  rearCam.up.set(0, 0, 1);
  for (const n of ['mirror_l', 'mirror_r'])
    for (const m of byName.get(n)?.meshes || []) {
      if (m.userData.color !== '#9fb4c4') continue;
      const a = m.geometry.attributes.position;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox,
        w = b.max.x - b.min.x,
        h = b.max.z - b.min.z,
        uv = new Float32Array(a.count * 2);
      for (let i = 0; i < a.count; i++) {
        uv[i * 2] = (a.getX(i) - b.min.x) / w;
        uv[i * 2 + 1] = (a.getZ(i) - b.min.z) / h;
      }
      m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
  function mirrors(renderer) {
    const v = body.visible,
      h = all.filter(o => o.visible && o !== world);
    body.visible = false;
    h.forEach(o => (o.visible = false));
    rearCam.position.set(0, 1500, 1190);
    rearCam.lookAt(0, 30000, 1500 - 900);
    const a = renderer.shadowMap.needsUpdate,
      x = sky.position.clone();
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(rear);
    renderer.render(scene, rearCam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = a;
    sky.position.copy(x);
    body.visible = v;
    h.forEach(o => (o.visible = true));
  }
  function place() {
    // stick the plate, badge and dial faces to their parts
    const ok = S.look === 'paint' && !S.see && !S.cut && !S.acc && !S.flow;
    for (const d of decals) {
      const p = d.part,
        v = ok && d.when() && p.show > 0.9 && !p.hidden && !p.gone && (!S.solo || S.solo.has(p.i));
      d.m.visible = v;
      if (v) {
        d.m.matrix.copy(p.m);
        d.m.matrix.multiply(d.local);
        d.m.matrixWorldNeedsUpdate = true;
      }
    }
    bendHose(ok);
    run.position.y = S.roadY % P;
    bendU.value = S.bend;
    sky.position.set(camera.position.x, camera.position.y, 0);
  }
  return {
    all,
    decals,
    mirrors,
    asLight,
    glass: (p, c) => (S.road && p.file === 'mirror' && c === '#9fb4c4' ? glassM : null),
    lampOf,
    lamps,
    place,
    setTime,
    redraw,
    plateArea: () => plate,
    setKm: v => {
      km = v;
      if (Math.floor(km) !== kmDrawn) dials(false);
    },
    // kilometres ridden since the page opened, on the trip meter
    ride: d => {
      trip += d;
      if (Math.floor(trip * 10) !== tripDrawn) dials(false);
    },
    setBadge: img => {
      badgeImg = img;
      redraw();
    },
    hasImage: () => !!badgeImg,
    blinking: () => !!S.light.turn,
  };
}
