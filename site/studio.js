// The light: a photo studio for the bike to reflect, open sky on the road, and pictures that go on refining while nothing moves.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- from light to screen: colours stay true up to bright highlights, and dark rubber keeps its detail ----------
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure; float x = min( color.r, min( color.g, color.b ) ); color -= .5 * ( x < .08 ? x - 6.25 * x * x : .04 );
  float peak = max( color.r, max( color.g, color.b ) ), a = .74; if ( peak < a ) return color; float d = 1. - a, np = 1. - d * d / ( peak + d - a ); color *= np / peak; return mix( color, vec3( np ), 1. - 1. / ( .13 * ( peak - np ) + 1. ) ); }`,
);

// ---------- what the chrome and the paint reflect ----------
export function reflections(renderer) {
  const pm = new THREE.PMREMGenerator(renderer),
    made = new Map();
  const dome = f => {
    const g = new THREE.SphereGeometry(60, 48, 48).rotateX(Math.PI / 2),
      a = g.attributes.position,
      c = new Float32Array(a.count * 3),
      q = new THREE.Color();
    for (let i = 0; i < a.count; i++) {
      f(q, a.getZ(i) / 60, a.getX(i) / 60, a.getY(i) / 60);
      q.toArray(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  };
  const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t)),
    card = (s, k, at, w, h, tint = [1, 1, 1]) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(k * tint[0], k * tint[1], k * tint[2]), side: THREE.DoubleSide }),
      );
      m.position.set(...at);
      m.up.set(0, 0, 1);
      if (!at[0] && !at[1]) m.rotation.set(0, 0, 0);
      else m.lookAt(0, 0, 0);
      s.add(m);
    };
  function studio(dark) {
    const s = new THREE.Scene(),
      hor = dark ? 0.13 : 0.44,
      top = dark ? 0.035 : 0.16,
      low = dark ? 0.05 : 0.4;
    s.add(
      dome((c, z) => {
        const v = z > 0 ? mix(hor, top, z ** 0.6 * 1.5) : mix(hor, low, -z * 6);
        c.setRGB(v, v * 1.005, v * 1.02);
      }),
    );
    card(s, dark ? 8.5 : 7.5, [0, 0, 9], 5.5, 15); // the big soft box overhead, as long as the bike
    for (const x of [1, -1]) {
      card(s, dark ? 5 : 4.2, [x * 13, 1.5, 4.6], 17, 1.5);
      card(s, 0.012, [x * 13.5, 0, 1.75], 26, 1.7);
      card(s, dark ? 0.5 : 1.25, [x * 14, 0, -1.4], 26, 2.6);
    } // strips along both sides, with a dark band below for contrast
    for (const y of [1, -1]) card(s, 0.012, [0, y * 15, 1.6], 16, 1.5);
    card(s, dark ? 3.2 : 3, [1.5, -14, 5], 5, 5);
    card(s, dark ? 2 : 2, [-2, 14, 4], 6, 4, [0.9, 0.96, 1.08]);
    return s;
  }
  function open(t) {
    const pale = t.stars ? 0.12 : 0.5,
      a = new THREE.Color(t.sky[0]).lerp(new THREE.Color('#fff'), pale),
      b = new THREE.Color(t.sky[1]).lerp(new THREE.Color('#fff'), pale),
      g = new THREE.Color(t.grass).multiplyScalar(0.5),
      r = new THREE.Color(t.road).multiplyScalar(0.45),
      sun = V(...t.at).normalize(),
      sc = new THREE.Color(t.sunC),
      s = new THREE.Scene();
    s.add(
      dome((c, z, x, y) => {
        if (z < -0.01) {
          c.copy(Math.abs(x) < -z * 3.2 ? r : g);
          return;
        }
        c.copy(b)
          .lerp(a, Math.max(0, z) ** 0.55)
          .multiplyScalar(t.stars > 0.5 ? 1.2 : 1.7);
        const d = Math.max(0, sun.x * x + sun.y * y + sun.z * z) ** 24;
        c.r += sc.r * d * 1.4;
        c.g += sc.g * d * 1.4;
        c.b += sc.b * d * 1.4;
      }),
    );
    return s;
  }
  return (name, t) => {
    if (!made.has(name))
      made.set(
        name,
        pm.fromScene(name === 'light' ? studio(false) : name === 'dark' ? studio(true) : open(t), name[0] === 'r' ? 0.02 : 0.012, 0.1, 100).texture,
      );
    return made.get(name);
  };
}

// ---------- smooth normals: the file keeps them to half a degree, which shows as dents in chrome ----------
export function smooth(g, limit = 0.9) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    ix = g.index.array,
    N = p.count,
    cell = new Map(),
    group = new Int32Array(N).fill(-1),
    reps = [],
    old = V(0, 0, 0),
    a = V(0, 0, 0),
    b = V(0, 0, 0),
    c = V(0, 0, 0),
    e = V(0, 0, 0),
    f = V(0, 0, 0),
    k = V(0, 0, 0);
  for (let i = 0; i < N; i++) {
    const key = Math.round(p.getX(i) * 25) + ',' + Math.round(p.getY(i) * 25) + ',' + Math.round(p.getZ(i) * 25);
    let l = cell.get(key);
    if (!l) cell.set(key, (l = []));
    old.fromBufferAttribute(n, i);
    let hit = -1;
    for (const r of l)
      if (n.getX(r) * old.x + n.getY(r) * old.y + n.getZ(r) * old.z > 0.97) {
        hit = group[r];
        break;
      }
    if (hit < 0) {
      hit = reps.length;
      reps.push(V(0, 0, 0));
    }
    group[i] = hit;
    l.push(i);
  }
  for (let t = 0; t < ix.length; t += 3) {
    const q = [ix[t], ix[t + 1], ix[t + 2]];
    a.fromBufferAttribute(p, q[0]);
    b.fromBufferAttribute(p, q[1]);
    c.fromBufferAttribute(p, q[2]);
    f.copy(b).sub(a).cross(e.copy(c).sub(a));
    if (f.lengthSq() < 1e-12) continue;
    f.normalize();
    for (let j = 0; j < 3; j++) {
      a.fromBufferAttribute(p, q[j]);
      e.fromBufferAttribute(p, q[(j + 1) % 3])
        .sub(a)
        .normalize();
      k.fromBufferAttribute(p, q[(j + 2) % 3])
        .sub(a)
        .normalize();
      reps[group[q[j]]].addScaledVector(f, Math.acos(Math.max(-1, Math.min(1, e.dot(k)))));
    }
  }
  const o = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    old.fromBufferAttribute(n, i).normalize();
    a.copy(reps[group[i]]).normalize();
    if (!(a.dot(old) > limit)) a.copy(old);
    a.toArray(o, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(o, 3));
}

// ---------- while nothing moves: many pictures with the lights shifted a little each time, averaged into one ----------
export function createSettle(renderer, scene, camera, sun, fixed) {
  const type =
      renderer.extensions.has('EXT_color_buffer_float') && Math.max(screen.width, screen.height) > 1000 ? THREE.FloatType : THREE.HalfFloatType,
    make = (d, t = type) =>
      new THREE.WebGLRenderTarget(1, 1, { type: t, depthBuffer: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  let cur = null,
    sum = null,
    alt = null,
    ids = null,
    base = null,
    n = 0,
    w = 0,
    h = 0,
    total = 200,
    slow = 0;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    qs = new THREE.Scene(),
    qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  qs.add(quad);
  const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const add = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } },
    vertexShader: vs,
    fragmentShader:
      'uniform sampler2D a,b;uniform float k;varying vec2 u;void main(){vec4 c=texture2D(b,u);c=c.r>=0.&&c.g>=0.&&c.b>=0.?c:vec4(0.);c.rgb=min(c.rgb,vec3(14.));gl_FragColor=mix(texture2D(a,u),c,k);}',
  });
  const show = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      a: { value: null },
      b: { value: null },
      id: { value: null },
      w: { value: 0 },
      bg: { value: new THREE.Color() },
      hot: { value: new THREE.Vector2(-1, 0) },
      px: { value: new THREE.Vector2() },
    },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D a,b,id;uniform float w;uniform vec3 bg;uniform vec2 hot,px;varying vec2 u;
float is(vec2 o){vec2 c=floor(texture2D(id,u+o*px).rg*255.+.5);return hot.x>=0.&&abs(c.x-hot.x)+abs(c.y-hot.y)<.5?1.:0.;}
vec3 shown(vec4 c){gl_FragColor=vec4(c.rgb,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
return gl_FragColor.rgb+bg*(1.-clamp(c.a,0.,1.));}
void main(){vec3 c=mix(shown(texture2D(b,u)),shown(texture2D(a,u)),w);
if(hot.x>=0.){float s=(is(vec2(0.))+is(vec2(1.,0.))+is(vec2(-1.,0.))+is(vec2(0.,1.))+is(vec2(0.,-1.)))/5.,e=(is(vec2(2.5,0.))+is(vec2(-2.5,0.))+is(vec2(0.,2.5))+is(vec2(0.,-2.5)))/4.;c=mix(c,c*.8+vec3(1.,.55,.1)*.24,s);c=mix(c,vec3(1.,.58,.09),s*(1.-e)*.9);}
gl_FragColor=vec4(c,1.);}`,
  });
  const size = V(0, 0, 0),
    draw = (m, to) => {
      quad.material = m;
      renderer.setRenderTarget(to);
      renderer.render(qs, qc);
    };
  const halton = (i, b) => {
    let f = 1,
      r = 0;
    while (i) {
      f /= b;
      r += f * (i % b);
      i = (i / b) | 0;
    }
    return r;
  };
  // one shot: which = 0 is the plain picture. After that the sun wanders over a soft box, and every other shot comes from somewhere in the sky
  function shot(i, to, o, jitter) {
    const v = { ...camera.view },
      back = () => camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height),
      px = fixed ? 1 : 1 / renderer.getPixelRatio(),
      bg = scene.background,
      p = sun.position.clone(),
      I = sun.intensity,
      E = scene.environmentIntensity,
      C = sun.color.clone(),
      F = o.floor.opacity;
    scene.background = null;
    renderer.setClearColor(0, 0);
    if (jitter)
      camera.setViewOffset(
        v.fullWidth,
        v.fullHeight,
        v.offsetX + (halton(i, 2) - 0.5) * px,
        v.offsetY + (halton(i, 3) - 0.5) * px,
        v.width,
        v.height,
      );
    if (i) {
      const u = halton((i >> 1) + 1, 2),
        q = halton((i >> 1) + 1, 3) * Math.PI * 2;
      scene.environmentIntensity = E * (1 - o.sky);
      o.floor.opacity = Math.min(1, F * (i & 1 ? 1.7 : 3.3));
      if (i & 1) {
        const d = p.clone().sub(sun.target.position),
          L = d.length(),
          x = d
            .clone()
            .cross(V(0, 0, 1))
            .normalize(),
          y = x.clone().cross(d).normalize(),
          r = Math.sqrt(u) * o.soft * L;
        sun.position.addScaledVector(x, r * Math.cos(q)).addScaledVector(y, r * Math.sin(q));
        sun.intensity = I * 2 * o.key;
      } else {
        const z = Math.sqrt(1 - u * 0.84),
          r = Math.sqrt(1 - z * z);
        sun.position.copy(sun.target.position).add(V(r * Math.cos(q), r * Math.sin(q), z).multiplyScalar(4000));
        sun.intensity = E * o.sky * 2 * o.gain;
        sun.color.set(o.tint || '#fff');
      }
      sun.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }
    o.asLight(true);
    renderer.setRenderTarget(to);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    o.asLight(false);
    sun.position.copy(p);
    sun.intensity = I;
    sun.color.copy(C);
    sun.updateMatrixWorld();
    scene.environmentIntensity = E;
    scene.background = bg;
    o.floor.opacity = F;
    if (jitter) back();
  }
  const self = {
    get n() {
      return n;
    },
    get done() {
      return n >= total;
    },
    hot: -1,
    drop() {
      if (n) {
        n = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    },
    step(o, gap, idPass) {
      fixed ? size.set(...fixed, 0) : renderer.getDrawingBufferSize(size);
      if (!cur || w !== size.x || h !== size.y) {
        w = size.x;
        h = size.y;
        for (const t of [cur, sum, alt, base, ids]) t?.dispose();
        cur = make(true, THREE.HalfFloatType);
        base = make(true, THREE.HalfFloatType);
        base.samples = 4;
        sum = make(false);
        alt = make(false);
        ids = make(true, THREE.UnsignedByteType);
        for (const t of [cur, sum, alt, base, ids]) t.setSize(w, h);
        n = 0;
      }
      if (!n) {
        total = fixed ? 121 : slow > 3 ? 40 : 200;
        idPass(ids);
        shot(0, base, o, false);
        n = 1;
        return;
      }
      if (gap > 0.07 && gap < 0.5) slow++;
      else slow = Math.max(0, slow - 0.2);
      if (slow > 3) total = Math.min(total, 40);
      shot(n, cur, o, true);
      add.uniforms.a.value = sum.texture;
      add.uniforms.b.value = cur.texture;
      add.uniforms.k.value = 1 / n;
      draw(add, alt);
      [sum, alt] = [alt, sum];
      n++;
      const t = Math.max(0, (n - 7) / Math.min(26, total - 9)),
        k = Math.min(1, t);
      if (n > 7 && !fixed) self.present(k * k * (3 - 2 * k));
    },
    present(k = show.uniforms.w.value) {
      const q = show.uniforms;
      q.a.value = sum.texture;
      q.b.value = base.texture;
      q.id.value = ids.texture;
      q.w.value = n > 1 ? k : 0;
      q.px.value.set(1 / w, 1 / h);
      q.hot.value.set(self.hot < 0 ? -1 : (self.hot + 1) & 255, (self.hot + 1) >> 8);
      if (scene.background) q.bg.value.copy(scene.background).convertLinearToSRGB();
      draw(show, null);
    },
    pick(x, y) {
      const b = new Uint8Array(4),
        k = w / renderer.domElement.clientWidth;
      renderer.readRenderTargetPixels(ids, Math.round(x * k), h - 1 - Math.round(y * k), 1, 1, b);
      return (b[0] | (b[1] << 8)) - 1;
    },
  };
  self.dispose = () => {
    for (const t of [cur, sum, alt, base, ids]) t?.dispose();
    add.dispose();
    show.dispose();
    quad.geometry.dispose();
  };
  return self;
}
