// The interface: parts list, details, engine controls, cutting, measuring and the guided tour.
import * as THREE from 'three';
import { createViewer } from './viewer.js';
import { Drive, tappet, pistonX, torque, STROKES, VERSIONS } from './motion.js';
import { SYSTEMS, LAYERS, OVERALL, TOUR, JOBS, TORQUES, VERSUS } from './content.js';
import { GIFT } from './gift.js';
import { STOCK, PERIOD, IDEAS, COUNTRIES, SHAPES, fontsReady } from './garage.js';

const $ = id => document.getElementById(id),
  h = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const store = {
  get: k => {
    try {
      return localStorage.getItem('r45-' + k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem('r45-' + k, v);
    } catch {}
  },
};
const right = $('right'),
  stage = $('stage'),
  canvas = $('view'),
  still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const drive = new Drive();
let carding = false,
  mode = 'look',
  slowBy = 30,
  tour = -1,
  measure = null,
  dims = false,
  view,
  items = new Map(),
  chosen = null,
  hand = 0,
  revs = 0;

// ---------- theme ----------
const sys = matchMedia('(prefers-color-scheme:dark)'),
  isDark = () => {
    const t = document.documentElement.dataset.theme;
    return t ? t === 'dark' : sys.matches;
  };
{
  const t = store.get('theme');
  if (t) document.documentElement.dataset.theme = t;
}
const css = n => {
  const c = document.createElement('i');
  c.style.color = `var(${n})`;
  document.body.append(c);
  const v = getComputedStyle(c).color;
  c.remove();
  return v;
};
const paintTheme = () => view?.theme(isDark(), css('--bg'));
sys.addEventListener('change', paintTheme);
new MutationObserver(paintTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
$('theme').onclick = () => {
  const t = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  store.set('theme', t);
};
$('help').onclick = () => {
  if (meter) {
    const b = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(b);
    heard = Math.max(...b);
  }
  $('speed').textContent =
    `Drawing ${Math.round(view.fps())} pictures a second at ${Math.round(view.scale() * 100)}% sharpness. ${!soundOn ? 'Sound is off.' : !ac ? 'Sound starts with the engine.' : ac.state !== 'running' ? 'The browser is holding the sound back: press Start engine.' : heard > 0 ? 'Sound is playing' + (threaded ? '.' : ', without its own thread.') : 'Sound is ready.'}`;
  $('keys').showModal();
};

try {
  view = await createViewer(canvas, f => {
    $('bar').firstChild.style.width = f * 100 + '%';
    window.loading?.(f);
  });
  window.loading?.(2);
} catch (e) {
  console.error(e);
  $('waitText').textContent = /WebGL/i.test(e.message)
    ? "This browser can't show 3D here. Try the page in Chrome, Edge, Safari or Firefox with hardware acceleration on."
    : e.message + '. Check your connection, then reload the page.';
  throw e;
}
const { S, parts, byName, model } = view;
window.r45 = { view, drive, S };

// ---------- parts list ----------
for (const [sys, groups] of SYSTEMS)
  for (const [group, list] of groups)
    for (const [id, name, files, layer, off, note, rows] of list)
      items.set(id, { id, name, files: files.split(' '), layer, off, note, rows, sys, group, parts: [] });
const byFile = new Map([...items.values()].flatMap(i => i.files.map(f => [f, i])));
let tint = 0;
for (const i of items.values()) i.tint = tint++;
for (const p of parts) {
  let it = byFile.get(p.file) || items.get('bolts');
  if (/^rear_(bearing|sleeve|spacer)/.test(p.name)) it = items.get('rearwheel');
  p.item = it;
  it.parts.push(p);
  p.layer = it.layer;
  p.tint = it.tint;
  const side = Math.abs(p.c.x) < 4 ? (it.id === 'frontbrake' || it.id === 'bevel' ? 1 : 0) : Math.sign(p.c.x),
    one = {
      driveshaft: -1,
      bevel: -1,
      drivecase: -1,
      gears: -1,
      output: -1,
      input: 0,
      layshaft: 0,
      forks: 1,
      frontbrake: 1,
      rearbrake: 1,
      clutchplate: 0,
      crankshaft: 0,
      rearwheel: 1,
    }[it.id];
  p.off.set(it.off[0] * (one ?? side), it.off[1], it.off[2]);
}
{
  // a fastener goes with the part it holds: the nearest one that moves with it
  const big = parts.filter(p => p.item.id !== 'bolts'),
    d = new THREE.Vector3();
  for (const p of items.get('bolts').parts) {
    let best = null,
      m = 1e9;
    for (const q of big)
      if (q.group === p.group || p.group === 'world') {
        const k = q.box.distanceToPoint(p.c) + q.box.getSize(d).length() * 0.02;
        if (k < m) {
          m = k;
          best = q;
        }
      }
    if (best) {
      p.off.copy(best.off);
      p.layer = best.layer;
    }
  }
  // later rings and springs of one item sit a little further out, so that they don't hide each other
  for (const p of parts) {
    if (p.file === 'piston_ring') p.off.x *= 1;
    if (p.file === 'piston_pin') p.off.y -= 60;
    if (p.file === 'valve_guide') p.off.x -= Math.sign(p.c.x) * 45;
    if (p.file === 'rocker_shaft') p.off.x += Math.sign(p.c.x) * 60;
    if (p.file === 'clutch_cover') p.off.y += 65;
    if (p.file === 'alternator_rotor') p.off.y += 90;
    if (p.file === 'crank_sprocket') p.off.y += 40;
    if (p.file === 'cam_sprocket') p.off.y += 25;
    if (p.file === 'bevel_crown') p.off.x -= 60;
    if (p.file === 'bevel_pinion') p.off.x += 40;
    if (p.file === 'tappet') p.off.x *= 0.35;
    if (p.file === 'front_axle') p.off.x -= 330;
    if (p.file === 'rear_axle') p.off.x -= 420;
    if (p.file === 'instruments') p.off.y += 90;
    if (p.file === 'dash_badge') p.off.set(0, p.off.y + 170, p.off.z + 30);
    if (p.file === 'dash_lamp') p.off.set(p.off.x * 0.3, p.off.y + 130, p.off.z + 90);
    if (/^ignition/.test(p.file)) p.off.y += { ignition_switch: 30, ignition_lock: 150, ignition_key: 210 }[p.file];
    if (p.file === 'dial') p.off.y += 40;
    if (p.file === 'dial_case') p.off.y -= 10;
    if (p.file === 'dash_shell') p.off.y -= 110;
    if (p.file === 'disc_carrier') p.off.x -= 90;
    const out = Math.sign(p.c.x);
    if (p.file === 'grip') p.off.x += out * 130;
    if (p.file === 'mirror') p.off.set(p.off.x + out * 60, p.off.y, p.off.z + 90);
    if (/^(switch|throttle)_housing$/.test(p.file)) p.off.set(p.off.x + out * 40, p.off.y + 130, p.off.z + 30);
    if (p.file === 'lever_blade') p.off.set(p.off.x + out * 60, p.off.y - 60, p.off.z - 20);
    if (p.file === 'brake_reservoir') p.off.z += 80;
    if (p.file === 'cable_adjuster') p.off.set(p.off.x - 40, p.off.y - 50, p.off.z);
    if (/^(throttle_cable|clutch_cable|switch_lead)$/.test(p.file)) p.off.set(p.off.x, p.off.y - 40, p.off.z - 70);
    if (p.file === 'carb_cable') p.off.set(p.off.x, p.off.y - 30, p.off.z + 110);
    if (/^(pillion|footrest)_rubber$/.test(p.file)) p.off.x += out * 120;
    if (p.file === 'lift_handle') p.off.x += 150;
    if (p.file === 'caliper') p.off.x += 170;
    if (p.file === 'caliper_piston') p.off.x += p.name.endsWith('_o') ? 120 : -20;
    if (p.file === 'brake_pad') p.off.x += p.name.endsWith('_o') ? 80 : 20;
    if (p.file === 'caliper_inner') p.off.x -= 60;
    if (/^(pad_cover|pad_pin|bleed_nipple)$/.test(p.file)) p.off.set(p.off.x + (p.file === 'pad_pin' ? 230 : 60), p.off.y + 110, p.off.z + 70);
    if (/^(brake_pipe|hose_bracket)$/.test(p.file)) p.off.set(p.off.x, p.off.y + 60, p.off.z + 200);
  }
}
const share = p => {
  const l = p.info.p;
  return l.length ? l.filter(q => q[3] === 'p').length / l.length : 0;
};
for (const p of parts) p.score = share(p).toFixed(2);

const EYE =
  '<svg viewBox="0 0 24 24"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/></svg>';
function tree(q = '') {
  q = q.trim().toLowerCase();
  const openSet = new Set([...$('tree').querySelectorAll('details[open]')].map(d => d.dataset.s));
  let n = 0;
  $('tree').innerHTML =
    SYSTEMS.map(([sys, groups]) => {
      const inner = groups
        .map(([g, list]) => {
          const l = list.filter(
            ([id, name, files]) =>
              !q ||
              (
                name +
                ' ' +
                g +
                ' ' +
                files.replace(/_/g, ' ') +
                ' ' +
                items
                  .get(id)
                  .parts.map(p => p.title)
                  .join(' ')
              )
                .toLowerCase()
                .includes(q),
          );
          n += l.length;
          return l.length
            ? `<h3>${h(g)}</h3>` +
                l
                  .map(
                    ([id, name]) =>
                      `<div class="leaf" data-id="${id}"><button class="pick" aria-pressed="${chosen?.id === id}">${h(name)}</button><button class="eye" title="Show or hide" aria-label="Show or hide ${h(name)}">${EYE}</button></div>`,
                  )
                  .join('')
            : '';
        })
        .join('');
      return (
        inner &&
        `<details data-s="${h(sys)}" ${q || openSet.has(sys) || (!openSet.size && sys === 'Engine') ? 'open' : ''}><summary>${h(sys)}</summary>${inner}</details>`
      );
    }).join('') || '<p style="padding:8px 12px" class="soft">No part matches. Try a shorter word, such as "cam" or "brake".</p>';
  marks();
}
function marks() {
  for (const l of $('tree').querySelectorAll('.leaf')) {
    const it = items.get(l.dataset.id);
    l.classList.toggle(
      'off',
      it.parts.every(p => p.hidden || p.goal < 0.5),
    );
    l.firstChild.setAttribute('aria-pressed', chosen === it);
  }
}
$('find').oninput = e => tree(e.target.value);
$('tree').onclick = e => {
  const l = e.target.closest('.leaf');
  if (!l) return;
  const it = items.get(l.dataset.id);
  if (e.target.closest('.eye')) {
    const off = it.parts.every(p => p.hidden || p.goal < 0.5);
    it.parts.forEach(p => {
      p.hidden = !off;
      if (off) p.goal = 1;
    });
    view.repaint();
    marks();
    panel();
  } else {
    choose(it, true);
    $('left').classList.remove('open');
  }
};
$('partsBtn').onclick = () => $('left').classList.toggle('open');
$('leftX').onclick = () => $('left').classList.remove('open');

// ---------- choosing a part ----------
let peek = false;
const INNER = new Set([
  'starter',
  'battery',
  'alternator',
  'studs',
  'forkspring',
  'tubes',
  'bearings',
  'timingcover',
  'heads',
  'cylinders',
  'crankcase',
  'gearcase',
  'rearbrake',
  'input',
]);
const box = it => {
  const b = new THREE.Box3(),
    M = new THREE.Matrix4();
  for (const p of it.parts) if (!p.hidden) b.union(p.box.clone().applyMatrix4(M.copy(p.m).premultiply(view.scene.children[0].matrix)));
  return b.isEmpty() ? new THREE.Box3().union(it.parts[0].box) : b;
};
// the side that some items are best seen from
const SIDE = { dials: [0.12, 0.62, 0.77], bars: [0.3, 0.6, 0.74], frontbrake: [0.94, 0.12, 0.3] };
function choose(it, fly) {
  chosen = it || null;
  S.sel = new Set(it ? it.parts.map(p => p.i) : []);
  if (S.solo) S.solo = it ? S.sel : null;
  if (it)
    it.parts.forEach(p => {
      p.hidden = false;
      p.goal = 1;
    });
  if (it && fly && !S.see && !S.cut && S.layer < 3 && S.explode < 0.2 && (it.layer === 5 || INNER.has(it.id))) S.see = S.only = peek = true; // turn the rest to glass, so an inner part can be seen
  if (!it && peek) S.see = S.only = peek = false;
  view.repaint();
  if (it && fly) {
    view.drawNow();
    view.go(box(it), 900, 0, SIDE[it.id]);
  }
  marks();
  panel();
  if (it) right.scrollTop = 0;
}
const isolate = () => {
  S.solo = S.solo ? null : S.sel;
  view.repaint();
  panel();
};
const hide = () => {
  chosen?.parts.forEach(p => (p.hidden = true));
  choose(null);
};
const showAll = () => {
  parts.forEach(p => (p.hidden = false));
  S.solo = null;
  layer(S.layer);
};
function layer(n) {
  S.layer = n;
  for (const p of parts) p.goal = p.layer >= n ? 1 : 0;
  view.repaint();
  marks();
}

// ---------- details ----------
const NAMES = { p: 'Published', f: 'Measured from photos', e: 'Estimated' };
function sizes(it) {
  const seen = new Map();
  for (const p of it.parts)
    for (const q of p.info.p) {
      const v = p.over[q[0]] || q[1],
        k = p.file + q[0];
      if (/^[a-z_]/i.test(v) || q[1].includes('/')) continue;
      if (!seen.has(k))
        seen.set(k, {
          t: q[2]
            .replace(/^from photos, ?/, '')
            .replace(/ \(old model's manual figure\)| \(manual only\)/, ' (from an older citation)')
            .replace(/^\+\/- [^:]+: /, ''),
          k: q[3],
          v: new Set(),
          pm: /\+\/- ([\d.]+)/.exec(q[2])?.[1],
        });
      seen.get(k).v.add(v);
    }
  // parts that share a size list it once
  const one = new Map([...seen.values()].map(q => [q.t + [...q.v], q]));
  return [...one.values()].sort((a, b) => 'pfe'.indexOf(a.k) - 'pfe'.indexOf(b.k));
}
const cap = s => s[0].toUpperCase() + s.slice(1);
function card(it) {
  const s = sizes(it),
    n = it.parts.length,
    mats = [...new Set(it.parts.map(p => p.info.m).filter(Boolean))].slice(0, 3);
  return `<section><h2>${h(it.name)}</h2><p>${h(it.note)}</p>
   <div class="row"><button data-do="zoom">Zoom in</button><button data-do="solo" aria-pressed="${!!S.solo}">Isolate</button><button data-do="hide">Hide</button><button data-do="clear">Close</button></div>
   ${it.rows.length ? `<h3>Published figures</h3><dl>${it.rows.map(([a, b, c]) => `<div><dt>${h(a)}</dt><dd title="${c === 'm' ? 'BMW repair manual' : 'Another published source'}">${h(b)}${c === 's' ? ' <span class="soft">*</span>' : ''}</dd></div>`).join('')}</dl>${it.rows.some(r => r[2] === 's') ? '<p class="soft">* Not from BMW\'s manual, but from parts listings, specification pages or road tests.</p>' : ''}` : ''}
   ${
     s.length
       ? `<h3>Sizes in this model</h3><dl>${s
           .slice(0, 14)
           .map(
             q =>
               `<div><dt><i class="dot ${q.k}" title="${NAMES[q.k]}"></i>${h(cap(q.t))}</dt><dd>${h([...q.v].slice(0, 6).join(', '))}${q.k === 'f' && q.pm ? ` <span class="soft">± ${q.pm}</span>` : ''}</dd></div>`,
           )
           .join(
             '',
           )}</dl><p class="soft"><i class="dot p"></i>Published <i class="dot f" style="margin-left:10px"></i>From photos <i class="dot e" style="margin-left:10px"></i>Estimated</p>`
       : ''
   }
   <p class="soft">${n} ${n > 1 ? 'pieces' : 'piece'}${mats.length ? ', ' + h(mats.join(', ').toLowerCase().replace(/abs/g, 'ABS').replace(/a356/g, 'A356').replace(/alsi/g, 'AlSi').replace(/-t6/g, '-T6')) : ''}</p></section>`;
}
const slider = (id, name, min, max, step, val, out) =>
  `<label class="s" for="${id}">${name}<output id="${id}O">${out}</output><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
const seg = (name, list, on) =>
  `<div class="seg" role="group" data-seg="${name}">${list.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
const check = (id, t, on) => `<label class="c" for="${id}"><input id="${id}" type="checkbox" ${on ? 'checked' : ''}>${t}</label>`;
const CUTS = [
  ['cyl', 'Cylinders', 'z', 380],
  ['mid', 'Down the middle', 'x', 0],
  ['bore', 'Left cylinder', 'y', 17],
  ['box', 'Gearbox', 'x', -70],
  ['hub', 'Rear hub', 'y', 790],
];
const LIM = { x: [-350, 350], y: [-920, 1210], z: [0, 1090] };
const PANELS = {
  look: () => `<section><h2>Choose any part</h2><p>Every part on the bike is solid CAD at full size. Choose one to see what it does and which of its sizes are known.</p><div class="row"><button class="solid go" data-do="tour">Take the tour</button><button data-do="find">Parts list</button></div>
    <h3>Style</h3>${seg(
      'look',
      [
        ['paint', 'Painted'],
        ['draw', 'Drawing'],
        ['x', 'Glass'],
      ],
      S.see ? 'x' : S.look,
    )}
    <h3>Blip the throttle</h3><p>Start the engine and give it a quick handful. The whole bike rocks to its right, because the crank lies along the frame.</p>
    <h3>Move it</h3>${slider('steer', 'Steering', -42, 42, 1, S.steer, S.steer + '°')}${slider('susp', 'Suspension', -60, 105, 1, S.fork, susp())}</section>
    <section><h3 style="margin-top:0">Start with these</h3><div class="row" style="margin:0">${['pistons', 'valves', 'gears', 'bevel', 'carbs', 'frontbrake'].map(i => `<button data-part="${i}">${h(items.get(i).name)}</button>`).join('')}</div></section>`,
  run: () => `<section><div class="nums"><div><b id="nRpm">0</b><span>rpm</span></div><div><b id="nKmh">0</b><span>km/h</span></div><div><b id="nKw">0</b><span>kW, estimated</span></div></div>
    ${slider('slow', 'Slow motion', 0, 100, 1, (Math.log(slowBy / 2) / Math.log(150)) * 100, '1/' + slowBy + ' speed')}${check('see', 'See inside the engine', S.see)}${check('gas', 'Colour the gas in the cylinders', S.gas)}${check('flow', 'Show the path of the power', flowOn)}${slider('vol', 'Sound', 0, 100, 1, Math.round(volume * 100), soundOn ? Math.round(volume * 100) + '%' : 'Off')}</section>
    <section><h3 style="margin-top:0">Four strokes, two turns</h3><svg id="cycle" role="img" aria-label="Valve lift and piston position through one full cycle. Drag to turn the crank by hand."></svg><p id="cycleText" class="soft"></p></section>
    <section><h3 style="margin-top:0">How it is worked out</h3><p class="soft">The gears, valves and pistons move at the model's own ratios. The torque curve passes through BMW's two published points, and the rest of it is estimated. Acceleration assumes 280 kg with the rider.</p><p class="soft">The sound isn't a recording. Each cylinder fills, fires and empties here with BMW's bore, stroke and valve timing, and the pulses run through the pipes, crossover and silencers at the lengths of this model. Its tone was checked against recordings of real R45s.</p></section>`,
  apart:
    () => `<section><h2>Take it apart</h2><div class="steps row" style="display:block">${LAYERS.map((t, i) => `<button data-layer="${i}" aria-pressed="${S.layer === i}" class="${i <= S.layer ? 'done' : ''}">${t}</button>`).join('')}</div>
    ${slider('explode', 'Spread the parts out', 0, 100, 1, S.explode * 100, Math.round(S.explode * 100) + '%')}<div class="row"><button data-do="reset">Put it back together</button></div><p class="soft">Hidden parts keep their place in the parts list, so you can bring back just one.</p></section>`,
  cut: () => {
    const c = S.cut || { axis: 'z', at: 380 };
    return `<section><h2>Cut it open</h2><p>Hatching marks solid metal, as on a workshop drawing.</p><div class="row">${CUTS.map(([k, t]) => `<button data-cut="${k}">${t}</button>`).join('')}</div>
    <h3>Cut</h3>${seg(
      'axis',
      [
        ['x', 'Lengthways'],
        ['y', 'Across'],
        ['z', 'Level'],
      ],
      c.axis,
    )}${slider('at', 'Position', ...LIM[c.axis], 1, c.at, Math.round(c.at) + ' mm')}${check('flip', 'Keep the other half', c.flip)}</section>`;
  },
  sizes: () => {
    const all = Object.values(model.files).flatMap(f => f.p),
      n = k => all.filter(q => q[3] === k).length;
    return `<section><h2>How exact is it?</h2><p>Four of the five overall sizes match BMW's manual. The length doesn't.</p>
    <div class="bars">${OVERALL.map(([t, b, m, u, x]) => `<div class="${b === m ? '' : 'bad'}">${t}<span>${m.toLocaleString('en-GB')} mm${b === m ? '' : `, BMW ${b.toLocaleString('en-GB')}`}</span><i style="--w:${m / 23}%;--t:${b / 23}%"></i>${x ? `<p class="soft" style="margin:5px 0 0">${h(x)}</p>` : ''}</div>`).join('')}</div>
    ${check('dims', 'Show these on the bike', dims)}${check('acc', 'Colour the parts by certainty', !!S.acc)}<p class="soft">Strong blue: mostly published sizes. Faint blue: mostly estimates.</p></section>
    <section><h3 style="margin-top:0">The ${all.length} sizes behind it</h3><div class="bars">${[
      ['p', 'Published'],
      ['f', 'Measured from photos'],
      ['e', 'Estimated'],
    ]
      .map(([k, t]) => `<div><b class="dot ${k}"></b>${t}<span>${n(k)}</span></div>`)
      .join(
        '',
      )}</div><p class="soft">BMW never published its casting, frame or tank drawings. Shapes taken from photos are good to about 8 mm in length and height, and 15 mm in width.</p></section>
    <section><h3 style="margin-top:0">Measure</h3><p id="mText">${measure?.a && measure.b ? '' : 'Click two points on the bike to get the distance between them.'}</p><div class="row"><button data-do="measure" aria-pressed="${!!measure}">${measure ? 'Stop measuring' : 'Start measuring'}</button></div></section>`;
  },
};
const G = S.garage,
  L = S.light,
  big = (id, v, t) => `<div><b id="${id}">${v}</b><span>${t}</span></div>`;
const pressed = (d, on, t, k = '') => `<button data-do="${d}" class="${k}" aria-pressed="${!!on}">${t}</button>`;
const swatch = ([n, c, m, s], i, set) =>
  `<button class="sw" data-paint="${set}${i}" title="${h(n)}" aria-pressed="${G.paint === c && G.stripe === s && !!G.metal === !!m}"><i style="background:${m ? `linear-gradient(135deg,color-mix(in srgb,${c},#fff 38%),${c} 45%,color-mix(in srgb,${c},#000 30%))` : c};--s:${s}"></i>${h(n)}</button>`;
const colour = (id, t) => `<label class="col" for="g-${id}"><input type="color" id="g-${id}" value="${G[id]}">${t}</label>`;
const FIT = [
  ['mirrors', 'Mirrors', ['mirror']],
  ['turns', 'Indicators', ['indicator', 'indicator_stalk']],
  ['guard', 'Front mudguard', ['front_mudguard']],
  ['reflect', 'Fork reflectors', ['reflector']],
  ['cstand', 'Centre stand', ['centre_stand']],
];
PANELS.garage =
  () => `<section><h2>Make it yours</h2><h3>Period colours</h3><div class="sws">${PERIOD.map((p, i) => swatch(p, i, 'p')).join('')}</div>
   <p class="soft">The names come from BMW's 1978 colour list. Which of them were sold on the R45 isn't confirmed, and the shades here are approximate.</p><h3>Other ideas</h3><div class="sws">${IDEAS.map((p, i) => swatch(p, i, 'i')).join('')}</div>
   <h3>Mix your own</h3><div class="cols">${colour('paint', 'Paint')}${colour('stripe', 'Pinstripe')}${colour('frame', 'Frame')}${colour('wheels', 'Wheels')}${colour('seat', 'Seat')}</div>
   ${check('g-metal', 'Metallic paint', G.metal)}${check('g-matt', 'Matt paint', G.matt)}<h3>Engine</h3>${seg(
     'engine',
     [
       ['alloy', 'Bare alloy'],
       ['black', 'Black'],
     ],
     G.engine,
   )}<h3>Exhaust</h3>${seg(
     'exhaust',
     [
       ['chrome', 'Chrome'],
       ['black', 'Black'],
     ],
     G.exhaust,
   )}</section>
   <section><h2>Number plate</h2>${check('g-plate', 'Fit a plate', G.plate)}<div class="form"><label for="g-line1">Top line</label><input id="g-line1" maxlength="9" value="${h(G.line1)}" autocomplete="off"><label for="g-line2">Bottom line</label><input id="g-line2" maxlength="9" value="${h(G.line2)}" autocomplete="off">
   <label for="g-country">Country</label><select id="g-country">${COUNTRIES.map(([c, n]) => `<option value="${c}" ${c === G.country ? 'selected' : ''}>${n} (${c})</option>`).join('')}</select><label for="g-shape">Shape</label><select id="g-shape">${Object.entries(
     SHAPES,
   )
     .map(([k, v]) => `<option value="${k}" ${k === G.shape ? 'selected' : ''}>${v[2]}</option>`)
     .join('')}</select></div>
   ${check('g-band', 'Blue EU band', G.band)}${check('g-yellow', 'Yellow background', G.ground === 'yellow')}<div class="row"><button data-do="seeplate">Look at the plate</button></div><p class="soft">Without the blue band it looks like a plate from before the EU design. It only dresses up this model.</p></section>
   <section><h2>Badge</h2><p>The tank wears a flat twin, drawn for this page. Put your own letters or picture there instead if you like.</p><div class="form"><label for="g-badge">Letters</label><input id="g-badge" maxlength="5" value="${h(G.badge)}" autocomplete="off"><label for="g-side">Side cover text</label><input id="g-side" placeholder="R 45" maxlength="14" value="${h(G.side)}" autocomplete="off"></div>
   <div class="row"><label class="btn" for="g-file">Use a picture<input id="g-file" type="file" accept="image/*"></label>${view.X.hasImage() ? '<button data-do="nopic">Remove the picture</button>' : ''}</div></section>
   <section><h2>Fitted parts</h2>${FIT.map(([k, t]) => check('f-' + k, t, !G.off.includes(k))).join('')}<div class="row">${pressed('lights', false, 'Lights and time of day')}${saver ? '<button data-do="photo">Save a picture</button>' : ''}<button data-do="stock">Back to standard</button></div><p class="soft" id="gSay">${saved()}</p></section>${giftForm()}`;
PANELS.ride = () => {
  const V = drive.spec;
  return `<section><div class="nums">${big('nKmh', 0, 'km/h')}${big('nRpm', 0, 'rpm')}${big('nGear', 'N', 'gear')}</div>
   <h3>Your view</h3>${seg(
     'cam',
     [
       ['rider', 'Rider'],
       ['chase', 'Behind'],
       ['side', 'Side'],
       ['free', 'Free'],
     ],
     S.cam,
   )}<h3>Time of day</h3>${seg('time', TIMES, S.time)}
   ${check('auto', 'Change gear for me', drive.auto)}${check('curves', 'Bends in the road', curves)}<p class="soft">Hold the up arrow to speed up and B to brake. Keys 1 to 5 change gear.</p><p class="soft">Watch the back from the side view. The shaft pushes it up when you open the throttle and lets it sink when you shut it. German riders call these bikes Gummikühe, rubber cows.</p></section>
   <section><h2>0 to 100 km/h</h2><p id="spSay">${sprintSay()}</p><div class="row"><button class="solid go" data-do="sprint">${sprint ? 'Stop the run' : 'Start a run'}</button></div></section>
   <section><h2>Which R45?</h2>${seg(
     'version',
     [
       ['35', '35 hp'],
       ['27', '27 hp'],
     ],
     String(drive.version),
   )}<svg id="curve" role="img" aria-label="Torque and power against engine speed"></svg><p class="soft">Marked points are BMW's. The lines between them are estimates.</p>
   <h3>Speed in each gear at ${V.at.toLocaleString('en-GB')} rpm</h3><div class="bars">${[1, 2, 3, 4, 5]
     .map(g => {
       const k = drive.speedAt(V.at, g) * 3.6;
       return `<div>${g}${['st', 'nd', 'rd', 'th', 'th'][g - 1]}<span>${Math.round(k)} km/h</span><i style="--w:${k / 1.6}%;--t:-9%"></i></div>`;
     })
     .join('')}</div><p class="soft">Drag and rider weight are set for sitting up. The valve gear on show stays the 35 hp one.</p></section>`;
};
PANELS.shop =
  () => `<section><h2>Workshop</h2><p>Common jobs with the R45's own figures. Each one can light up its parts on the bike.</p>${JOBS.map(j => `<details class="job" data-job="${j.id}" ${openJob === j.id ? 'open' : ''}><summary>${j.t}</summary><dl>${j.f.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><ol>${j.s.map(x => `<li>${x}</li>`).join('')}</ol><div class="row">${j.id === 'clearance' ? '<button data-side="0">Show left at the top</button><button data-side="360">Show right at the top</button>' : `<button data-show="${j.show}">Show me</button>`}<button data-log="${h(j.t)}">Log it as done</button></div></details>`).join('')}
   <p class="soft">Figures from BMW's repair manual. An asterisk marks a figure from another source. Check your own bike's manual before you work on it.</p></section>
   <section><h2>Service log</h2><div class="form"><label for="l-km">Kilometres now</label><input id="l-km" type="number" inputmode="numeric" min="0" max="999999" value="${G.km || ''}"></div><form id="logForm" class="form"><label for="l-what">Job</label><input id="l-what" list="jobs" maxlength="60" required value="${h(draft.what || '')}" autocomplete="off"><datalist id="jobs">${JOBS.map(j => `<option value="${h(j.t)}">`).join('')}</datalist><label for="l-date">Date</label><input id="l-date" type="date" required value="${draft.date || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)}"><label for="l-at">At</label><input id="l-at" type="number" min="0" max="999999" placeholder="km" value="${G.km || ''}"><label for="l-next">Next due at</label><input id="l-next" type="number" min="0" max="999999" placeholder="km, if you want a reminder"><label for="l-note">Note</label><input id="l-note" maxlength="200" autocomplete="off"><span></span><button class="solid go">Add to the log</button></form><div id="log">${logHtml()}</div><p class="soft" id="gSay">${saved()}</p></section>
   <section><h2>Tightening</h2><dl>${TORQUES.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>
   <section><h2>35 hp or 27 hp?</h2><table><tr><th></th><th>35 hp</th><th>27 hp</th></tr>${VERSUS.map(q => `<tr>${q.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join('')}</tr>`).join('')}</table><p class="soft">Germany got the 27 hp bike for its cheaper insurance class. The bevel gears and carburettors tell the two apart.</p></section>`;
const TIMES = [
  ['day', 'Day'],
  ['dusk', 'Dusk'],
  ['night', 'Night'],
];
const susp = () => (S.fork > 1 ? Math.round(S.fork) + ' mm down' : S.fork < -1 ? Math.round(-S.fork) + ' mm up' : 'Rider on board');
function panel() {
  right.innerHTML = (chosen ? card(chosen) : '') + PANELS[mode]();
  if (mode === 'run') chart();
  if (mode === 'ride') curve();
  if (measure) sayMeasure();
}

// ---------- modes ----------
function setMode(m, quiet) {
  if (carding) shut();
  if (!PANELS[m]) m = 'look';
  const was = mode;
  mode = m;
  for (const b of $('tabs').children) {
    b.setAttribute('aria-selected', b.dataset.mode === m);
    if (b.dataset.mode === m) $('tabs').scrollLeft = b.offsetLeft - 90;
  }
  if (!quiet) {
    fit();
    if (was !== m) {
      chosen = null;
      S.sel = new Set();
      S.solo = null;
      parts.forEach(p => (p.hidden = false));
      S.explode = 0;
      S.cut = null;
      S.acc = null;
      dims = false;
      measure = null;
      S.see = S.only = S.gas = peek = flowOn = false;
      S.flow = null;
      S.look = 'paint';
      layer(0);
      if (was === 'ride') leaveRide();
      if (!LIT.has(m)) {
        S.time = 'day';
        lampBox(false);
      }
      view.relight();
      lampBox();
    }
    if (m === 'run') {
      S.see = true;
      S.gas = true;
      view.repaint();
      view.go('run');
      if (!drive.on && !still) start(true);
    }
    if (m === 'apart') {
      spread(0.75);
      view.go('apart');
    }
    if (m === 'cut') {
      cut('z', 380);
      view.go('cyl');
    }
    if (m === 'sizes') {
      dims = true;
      view.go('sizes');
    }
    if (/^(look|garage|shop)$/.test(m) && was !== m) view.go('home');
    if (m === 'ride') {
      S.road = true;
      S.cam = 'rider';
      drive.auto = true;
      S.steer = 0;
      L.head = L.head || 2;
      view.relight();
      lampBox();
      if (!drive.on) start(true);
    }
    try {
      history.replaceState(
        null,
        '',
        '#' + { look: 'explore', run: 'run', apart: 'apart', cut: 'cut', sizes: 'sizes', garage: 'garage', ride: 'ride', shop: 'workshop' }[m],
      );
    } catch {}
  }
  $('app').dataset.mode = mode;
  view.repaint();
  marks();
  panel();
  notes();
  fit();
  right.scrollTop = 0;
}
$('tabs').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    endTour();
    setMode(b.dataset.mode);
  }
};
$('tabs').onkeydown = e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return;
  const l = [...$('tabs').children],
    n = l[(l.indexOf(document.activeElement) + d + l.length) % l.length];
  n.focus();
  n.click();
  e.stopPropagation();
};
let spreadTo = null;
const spread = v => {
  spreadTo = v;
};
function cut(axis, at, flip) {
  S.cut = { axis, at, flip };
  view.setCut();
  view.repaint();
}
function accuracy(on) {
  const a = new THREE.Color(isDark() ? '#22415c' : '#dfe8f0'),
    b = new THREE.Color(isDark() ? '#8accff' : '#0b4a86');
  S.acc = on ? p => a.clone().lerp(b, Math.min(1, share(p) * 1.15)) : null;
  view.repaint();
}

right.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.paint) {
    const [n, c, m, s2, more] = (d.paint[0] === 'p' ? PERIOD : IDEAS)[+d.paint.slice(1)];
    Object.assign(
      G,
      { paint: c, metal: m, stripe: s2, matt: false, seat: STOCK.seat, wheels: STOCK.wheels, engine: 'alloy', exhaust: 'chrome' },
      more,
    );
    dress();
    return panelHere();
  }
  if (d.show) {
    const it = items.get(d.show);
    return choose(it, true);
  }
  if (d.side) return clearance(+d.side);
  if (d.log) {
    draft = { what: d.log };
    panelHere();
    const f = $('l-what');
    f.scrollIntoView({ block: 'center' });
    return f.focus({ preventScroll: true });
  }
  if (d.del) {
    logDelete(d.del);
    return;
  }
  if (d.part) return choose(items.get(d.part), true);
  if (d.layer) {
    const n = +d.layer,
      far = n >= 3;
    if (far !== S.layer >= 3) view.go('apart', 900, far ? 1500 : 3150);
    layer(n);
    return panel();
  }
  if (d.cut) {
    const c = CUTS.find(c => c[0] === d.cut);
    cut(c[2], c[3]);
    view.go({ cyl: 'cyl', mid: 'left', bore: 'front', box: 'left', hub: 'front' }[d.cut], 900, { mid: 1950, bore: 1000, box: 900, hub: 1100 }[d.cut]);
    return panel();
  }
  const g = b.closest('[data-seg]')?.dataset.seg;
  if (g === 'look') {
    S.look = d.v === 'draw' ? 'draw' : 'paint';
    S.see = d.v === 'x';
    S.only = peek = false;
    view.repaint();
    return panel();
  }
  if (g === 'engine' || g === 'exhaust') {
    G[g] = d.v;
    dress();
    return panelHere();
  }
  if (g === 'cam') {
    S.cam = d.v;
    if (d.v === 'free') {
      view.drawNow();
      view.go('home', 0, 3000);
    }
    view.repaint();
    view.touch();
    return panelHere();
  }
  if (g === 'time') {
    S.time = d.v;
    if (d.v !== 'day' && !L.head) L.head = 2;
    view.relight();
    lampBox();
    return panelHere();
  }
  if (g === 'version') {
    drive.version = +d.v;
    stopSprint();
    store.set('version', d.v);
    return panelHere();
  }
  if (g === 'axis') {
    cut(d.v, { x: 0, y: 17, z: 380 }[d.v]);
    return panel();
  }
  ({
    giftsave: giftSave,
    giftsee: () => showGift(giftDraft()),
    giftread: () => showGift(gift),
    giftoff: giftOff,
    lights: () => lampBox(true),
    sprint: () => (sprint ? stopSprint() : startSprint()),
    seeplate: () => {
      G.plate = true;
      dress();
      view.go('plate');
      panelHere();
    },
    nopic: () => {
      view.X.setBadge(null);
      savePic(null);
      view.touch();
      panelHere();
    },
    stock: () => {
      const keep = { km: G.km };
      Object.assign(G, structuredClone(STOCK), keep);
      view.X.setBadge(null);
      savePic(null);
      dress();
      panelHere();
    },
    photo: async () => {
      const say = $('gSay');
      say.textContent = 'Drawing the picture';
      try {
        await saver.save({ filename: 'my-r45.png', data: await view.photo() });
        say.textContent = 'Picture saved.';
      } catch (e) {
        say.textContent = /declin|cancel|denied/i.test(e?.message + e?.code)
          ? "The picture wasn't saved."
          : "The picture couldn't be saved. Try again.";
      }
    },
    zoom: () => view.go(box(chosen)),
    solo: isolate,
    hide,
    clear: () => choose(null),
    tour: () => step(0),
    find: () => {
      $('left').classList.add('open');
      $('find').focus();
    },
    reset: () => {
      spread(0);
      showAll();
      layer(0);
      view.go('home');
      panel();
    },
    measure: () => {
      measure = measure ? null : {};
      notes();
      panel();
    },
  })[d.do]?.();
});
right.addEventListener('input', e => {
  const t = e.target,
    v = +t.value,
    o = $(t.id + 'O');
  if (t.id.startsWith('w-')) {
    giftText[t.id.slice(2)] = t.value;
    return;
  }
  if (t.id.startsWith('g-')) return garageInput(t);
  if (t.id.startsWith('f-')) {
    const k = t.id.slice(2);
    G.off = G.off.filter(x => x !== k);
    if (!t.checked) G.off.push(k);
    return dress();
  }
  if (t.id === 'l-km') {
    G.km = Math.max(0, Math.min(999999, v | 0));
    view.X.setKm(G.km);
    $('log').innerHTML = logHtml();
    view.touch();
    return saveBike();
  }
  if (t.id.startsWith('l-')) return;
  if (t.id === 'vol') {
    volume = v / 100;
    soundOn = v > 0;
    store.set('vol', volume);
    store.set('mute', soundOn ? '0' : '1');
    soundIcon();
    o.value = soundOn ? v + '%' : 'Off';
    hum();
    hear(true);
  }
  if (t.id === 'auto') drive.auto = t.checked;
  if (t.id === 'curves') curves = t.checked;
  if (t.id === 'flow') {
    flowOn = t.checked;
    flow();
  }
  if (t.id === 'steer') {
    S.steer = v;
    o.value = v + '°';
  }
  if (t.id === 'susp') {
    S.fork = v;
    S.swing = v * 0.098;
    o.value = susp();
  }
  if (t.id === 'explode') {
    spreadTo = null;
    S.explode = v / 100;
    o.value = v + '%';
  }
  if (t.id === 'slow') {
    slowBy = Math.max(1, Math.round(2 * 150 ** (v / 100)));
    o.value = '1/' + slowBy + ' speed';
  }
  if (t.id === 'at') {
    S.cut.at = v;
    view.setCut();
    o.value = v + ' mm';
  }
  if (t.id === 'flip') {
    S.cut.flip = t.checked;
    view.setCut();
  }
  if (t.id === 'see') {
    S.see = t.checked;
    view.repaint();
  }
  if (t.id === 'gas') S.gas = t.checked;
  if (t.id === 'dims') {
    dims = t.checked;
    notes();
  }
  if (t.id === 'acc') accuracy(t.checked);
  view.touch();
});

// ---------- engine ----------
$('gears').innerHTML = ['N', 1, 2, 3, 4, 5]
  .map((g, i) => `<button data-g="${i}" aria-pressed="${!i}" aria-label="${i ? 'Gear ' + g : 'Neutral'}">${g}</button>`)
  .join('');
function gear(g, quiet) {
  if (!quiet) {
    if (mode === 'ride') drive.change(g);
    else drive.gear = g;
    const top = drive.spec.cut;
    if (g && drive.on && drive.rpmAt(drive.v, g) > top) drive.v *= (top - 50) / drive.rpmAt(drive.v, g);
  }
  if (S.gear !== g && S.see) view.repaint();
  S.gear = g;
  for (const b of $('gears').children) b.setAttribute('aria-pressed', +b.dataset.g === g);
  if (flowOn) flow();
}
$('gears').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    if (drive.auto && mode === 'ride') {
      drive.auto = false;
      panelHere();
    }
    gear(+b.dataset.g);
    if (+b.dataset.g && !drive.on) start(true);
  }
};
function start(on = !drive.on) {
  drive.on = on;
  drive.cranking = on && drive.rpm < 400 ? 0.75 + Math.random() * 0.35 : 0;
  if (!on) {
    drive.throttle = 0;
    $('throttle').value = 0;
  }
  $('start').textContent = on ? 'Stop engine' : 'Start engine';
  $('start').classList.toggle('go', !on);
  hum();
}
$('start').onclick = () => start(); // a twist grip springs back when you let go, so a blip is a blip
$('throttle').onpointerup = $('throttle').onpointercancel = () => {
  if (!drive.gear && /^(look|garage|shop)$/.test(mode)) {
    drive.throttle = 0;
    $('throttle').value = 0;
  }
};
$('throttle').oninput = e => {
  drive.throttle = e.target.value / 100;
  if (!drive.on && drive.throttle) start(true);
};

const brake = on => {
  drive.brake = on ? 1 : 0;
  $('brake').setAttribute('aria-pressed', !!on);
  if (on && sprint) stopSprint();
};
$('brake').onpointerdown = e => {
  $('brake').setPointerCapture(e.pointerId);
  brake(true);
};
$('brake').onpointerup = $('brake').onpointercancel = $('brake').onlostpointercapture = () => brake(false);
$('brake').onkeydown = e => {
  if (/^( |Enter)$/.test(e.key)) {
    brake(true);
    e.preventDefault();
  }
};
$('brake').onkeyup = $('brake').onblur = () => brake(false);

// ---------- lights ----------
const LIT = new Set(['look', 'garage', 'ride', 'shop']);
function lampBox(open) {
  const b = $('lamps');
  if (open !== undefined) {
    b.hidden = open === null ? !b.hidden : !open;
    $('lampBtn').setAttribute('aria-expanded', !b.hidden);
    $('lampBtn').setAttribute('aria-pressed', !b.hidden);
  }
  if (!b.hidden)
    b.innerHTML = `<h3>Headlight</h3>${seg(
      'head',
      [
        ['0', 'Off'],
        ['1', 'Side'],
        ['2', 'Low'],
        ['3', 'High'],
      ],
      String(L.head),
    )}<h3>Indicators</h3>${seg(
      'turn',
      [
        ['l', 'Left'],
        ['', 'Off'],
        ['r', 'Right'],
      ],
      L.turn || '',
    )}<h3>Time of day</h3>${seg('time', TIMES, S.time)}<p class="soft">With the ignition on and the engine stopped, the oil and charge lamps glow red on the dash. Hold the brake to see the brake light.</p>`;
}
function lampsOn(k, v) {
  if (!LIT.has(mode) || S.see || S.cut || S.look !== 'paint') setMode('look');
  choose(null);
  if (S.look !== 'paint' || S.see) {
    S.look = 'paint';
    S.see = false;
    view.repaint();
  }
  if (k === 'head') L.head = +v;
  if (k === 'turn') L.turn = v || null;
  if (k === 'time') {
    S.time = v;
    if (v !== 'day' && !L.head) L.head = 2;
  }
  view.relight();
  view.touch();
  lampBox();
  if (mode === 'ride') panelHere();
}
$('lampBtn').onclick = () => lampBox(null);
$('lamps').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    const k = b.closest('[data-seg]').dataset.seg,
      v = b.dataset.v;
    lampsOn(k, v);
    $('lamps').querySelector(`[data-seg="${k}"] [data-v="${v}"]`)?.focus();
  }
};

// ---------- the path of the power ----------
let flowOn = false;
const WARM = ['#ffd23f', '#ff9a1f', '#f0532d', '#c93a6b', '#7a4fd0', '#2f7be0', '#1fa8c9'];
function flow() {
  if (!flowOn) S.flow = null;
  else {
    const g = S.gear,
      step = [
        /^(piston|piston_pin|piston_ring)$/,
        /^(conrod|crankshaft)$/,
        /^(flywheel|clutch_plate|clutch_cover)$/,
        /^(gearbox_input|gearbox_cluster)$/,
        /^(gearbox_output|drive_joint|drive_shaft)$/,
        /^bevel_/,
        /^rear_(wheel|tyre)$/,
      ],
      m = new Map();
    for (const p of parts) {
      let k = step.findIndex(x => x.test(p.file));
      if (p.file === 'gearbox_gear') k = g && p.name === 'gear_' + g ? 4 : -1;
      if (k >= 0 && (g || k < 4)) m.set(p.i, WARM[k]);
    }
    S.flow = m;
    S.see = true;
  }
  view.repaint();
  if ($('see')) $('see').checked = S.see;
}

// ---------- riding ----------
let curves = true,
  phase = 0,
  sprint = null;
const best = JSON.parse(store.get('best') || '{}');
const sprintSay = () =>
  sprint
    ? 'Full throttle, changing up near the power peak.'
    : best[drive.version]
      ? `Best with ${drive.version} hp: ${best[drive.version]} s.`
      : 'A standing start at full throttle, with the gearchanges done for you. The time is worked out, not measured.';
function startSprint() {
  sprint = { t: -1, go: false };
  drive.v = 0;
  drive.auto = true;
  drive.brake = 0;
  if (!drive.on) start(true);
  drive.throttle = 0;
  gear(0);
  panelHere();
}
function stopSprint() {
  if (!sprint) return;
  sprint = null;
  drive.throttle = 0;
  $('throttle').value = 0;
  if (mode === 'ride') panelHere();
}
function runSprint(dt) {
  const q = sprint;
  q.t += dt;
  if (q.t < 0) return;
  if (!q.go) {
    q.go = true;
    q.t = 0;
    drive.throttle = 1;
    $('throttle').value = 100;
  }
  const e = $('spSay');
  if (e) e.textContent = q.t.toFixed(1) + ' s';
  if (drive.v >= 100 / 3.6) {
    const t = q.t.toFixed(1);
    if (!best[drive.version] || +t < +best[drive.version]) {
      best[drive.version] = t;
      store.set('best', JSON.stringify(best));
    }
    stopSprint();
    const s = $('spSay');
    if (s) s.textContent = `${t} s with ${drive.version} hp. A period German road test of an R45 gave just under ten seconds.`;
  }
}
function leaveRide() {
  stopSprint();
  S.road = false;
  S.cam = 'free';
  S.time = 'day';
  L.turn = null;
  L.head = 0;
  S.lean = S.bend = S.steer = S.fork = S.swing = 0;
  drive.auto = false;
  drive.v = 0;
  drive.throttle = 0;
  $('throttle').value = 0;
  gear(0);
  start(false);
}
function curve() {
  const s = $('curve');
  if (!s) return;
  const w = s.clientWidth || 300,
    H = 170,
    V = drive.spec,
    x = n => 26 + (n / 8000) * (w - 34),
    y = v => 146 - (v / 42) * 128,
    line = f => {
      let d = '';
      for (let n = 900; n <= V.cut; n += 150) d += `${d ? 'L' : 'M'}${x(n).toFixed(1)} ${y(f(n)).toFixed(1)}`;
      return d;
    },
    tq = n => torque(n, drive.version),
    kw = n => (tq(n) * n) / 9549;
  s.setAttribute('viewBox', `0 0 ${w} ${H}`);
  s.innerHTML =
    [0, 10, 20, 30, 40]
      .map(v => `<path d="M26 ${y(v)}H${w}" stroke="var(--line)"/><text x="20" y="${y(v) + 4}" text-anchor="end">${v}</text>`)
      .join('') +
    [2, 4, 6, 8].map(n => `<text x="${x(n * 1000)}" y="164" text-anchor="middle">${n},000</text>`).join('') +
    `<path d="${line(tq)}" fill="none" stroke="var(--in)" stroke-width="2.500"/><path d="${line(kw)}" fill="none" stroke="var(--red)" stroke-width="2.500"/><circle cx="${x(V.nmAt)}" cy="${y(V.nm)}" r="4" fill="var(--in)"/><circle cx="${x(V.at)}" cy="${y(V.kw)}" r="4" fill="var(--red)"/><text x="${x(1500)}" y="${y(tq(1500)) - 8}" text-anchor="middle" style="font-weight:600">Nm</text><text x="${x(3300)}" y="${y(kw(3300)) + 20}" text-anchor="middle" style="font-weight:600">kW</text><path id="now" d="M0 14V146" stroke="currentColor" stroke-dasharray="4 3"/>`;
  s._x = x;
}

// ---------- sound: worked out live from the engine model in engine-voice.js ----------
let ac = null,
  voice = null,
  meter = null,
  threaded = false,
  soundOn = store.get('mute') !== '1',
  volume = Math.min(1, Math.max(0, +(store.get('vol') ?? 0.7))),
  hearAt = 0;
const ear = { at: [0, -2, 1], right: [1, 0, 0] };
const soundIcon = () => {
  $('sound').setAttribute('aria-pressed', soundOn);
  $('sound').title = soundOn ? 'Sound on' : 'Sound off';
};
let heard = 0;
const tap = n => {
  meter = ac.createAnalyser();
  n.connect(meter);
};
async function hum() {
  // called from a press, because browsers only let a page make sound after one
  if (!soundOn) return hear(true);
  if (ac) {
    if (ac.state !== 'running') ac.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ac = new AC({ sampleRate: 48000, latencyHint: 'interactive' });
  } catch {
    ac = new AC();
  }
  ac.resume().catch(() => {});
  try {
    await ac.audioWorklet.addModule(new URL('sound-worklet.js', import.meta.url).href);
    const n = new AudioWorkletNode(ac, 'r45', { numberOfInputs: 0, outputChannelCount: [2] });
    n.connect(ac.destination);
    tap(n);
    threaded = true;
    voice = m => n.port.postMessage(m);
  } catch {
    const { Player } = await import('./sound-worklet.js'),
      p = new Player(ac.sampleRate),
      n = ac.createScriptProcessor(2048, 0, 2);
    n.onaudioprocess = e => p.fill(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
    n.connect(ac.destination);
    tap(n);
    voice = m => p.set(m);
  }
  hear(true);
}
function hear(now) {
  // tell the engine's voice what the engine does, and where you stand
  if (!voice) return;
  const t = performance.now();
  if (!now && t - hearAt < 25) return;
  hearAt = t;
  const m = view.camera.matrixWorld.elements,
    riding = S.cam === 'rider' && mode === 'ride';
  if (riding) {
    ear.at = [0, 0.33, 1.42];
    ear.right = [-1, 0, 0];
  } else {
    ear.at = [m[12] / 1000, m[13] / 1000, m[14] / 1000];
    ear.right = [m[0], m[1], m[2]];
  }
  voice({
    rpm: document.hidden ? 0 : drive.rpm,
    th: drive.shift > 0 ? 0 : drive.throttle,
    on: drive.on && !drive.cranking,
    starter: drive.cranking > 0,
    speed: drive.v,
    riding,
    at: ear.at,
    right: ear.right,
    vol: soundOn && !document.hidden ? volume : 0,
  });
}
$('sound').onclick = () => {
  soundOn = !soundOn;
  store.set('mute', soundOn ? '0' : '1');
  soundIcon();
  hum();
  if (soundOn && !drive.on) start(true);
};
soundIcon();
document.addEventListener('visibilitychange', () => {
  hear(true);
  if (!ac) return;
  if (document.hidden) setTimeout(() => document.hidden && ac.suspend(), 250);
  else if (soundOn) ac.resume().catch(() => {});
});
for (const k of ['pointerup', 'keydown'])
  addEventListener(
    k,
    () => {
      if (drive.on && soundOn && (!ac || ac.state !== 'running')) hum();
    },
    { passive: true },
  );

// ---------- the four-stroke chart ----------
let chartX = null;
function chart() {
  const s = $('cycle');
  if (!s) return;
  const w = s.clientWidth || 300,
    H = 190,
    x = c => (c / 720) * w,
    col = ['var(--fire)', 'var(--soft)', 'var(--in)', 'var(--ink)'];
  s.setAttribute('viewBox', `0 0 ${w} ${H}`);
  const curve = k => {
    let d = '';
    for (let c = 0; c <= 720; c += 6) d += `${c ? 'L' : 'M'}${x(c).toFixed(1)} ${(100 - tappet(k, c) * 9.2).toFixed(1)}`;
    return d;
  };
  let p = '';
  for (let c = 0; c <= 720; c += 8) p += `${c ? 'L' : 'M'}${x(c).toFixed(1)} ${(172 - ((pistonX(c) - 87.25) / 61.5) * 54).toFixed(1)}`;
  s.innerHTML =
    STROKES.map(
      (t, i) =>
        `<rect x="${x(i * 180) + 1}" y="0" width="${w / 4 - 2}" height="22" rx="3" fill="${col[i]}" opacity=".18"/><text x="${x(i * 180 + 90)}" y="16" text-anchor="middle" fill="currentColor">${w < 340 && i === 3 ? 'Compress' : t}</text>`,
    ).join('') +
    `<path d="M0 100H${w}" stroke="var(--line)"/><path d="${curve('ex_l')}Z" fill="var(--soft)" fill-opacity=".25" stroke="var(--soft)" stroke-width="2"/><path d="${curve('in_l')}Z" fill="var(--in)" fill-opacity=".22" stroke="var(--in)" stroke-width="2"/><text x="${x(244)}" y="96" text-anchor="middle" fill="currentColor">exhaust valve</text><text x="${x(470)}" y="96" text-anchor="middle" fill="currentColor">inlet valve</text><path d="${p}" fill="none" stroke="currentColor" stroke-width="1.800"/><text x="4" y="186" fill="currentColor">piston</text><g id="cL"><path d="M0 24V176" stroke="var(--red)" stroke-width="2"/><rect x="-16" y="25" width="32" height="18" rx="4" fill="var(--red)"/><text y="38" text-anchor="middle" x="0" fill="var(--on)">Left</text></g><g id="cR"><path d="M0 24V176" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><rect x="-19" y="25" width="38" height="18" rx="4" fill="var(--ink)"/><text y="38" text-anchor="middle" fill="var(--solid)">Right</text></g>`;
  chartX = x;
  cursor();
  s.onpointerdown = e => {
    start(false);
    drive.rpm = 0;
    s.setPointerCapture(e.pointerId);
    let x0 = e.clientX;
    s.onpointermove = m => {
      drive.turn(((m.clientX - x0) / w) * 720);
      x0 = m.clientX;
    };
  };
  s.onpointerup = s.onpointercancel = () => (s.onpointermove = null);
}
function cursor() {
  const l = $('cL'),
    r = $('cR');
  if (!l || !chartX) return;
  const c = ((drive.crank % 720) + 720) % 720,
    w = chartX(720),
    k = v => Math.min(w - 19, Math.max(19, v));
  for (const [g, x, at] of [
    [l, chartX(c), 16],
    [r, chartX((c + 360) % 720), 19],
  ]) {
    g.setAttribute('transform', `translate(${x})`);
    const d = k(x) - x;
    g.children[1].setAttribute('x', d - at);
    g.children[2].setAttribute('x', d);
  }
  const t = `Left: ${STROKES[(c / 180) | 0].toLowerCase()}. Right: ${STROKES[(((c + 360) % 720) / 180) | 0].toLowerCase()}. Drag the chart to turn the crank by hand.`;
  if ($('cycleText').textContent !== t) $('cycleText').textContent = t;
}
new ResizeObserver(() => {
  if (mode === 'run') chart();
}).observe(right);

// ---------- lines and labels over the model ----------
const P = (x, y, z) => new THREE.Vector3(x, y, z);
const DIMS = [
  [P(0, 790, -70), P(0, -600, -70), '1,390 mm', P(0, 790, 331), P(0, -600, 317)],
  [P(0, 1202, -170), P(0, -918, -170), '2,120 mm', P(0, 1202, 700), P(0, -918, 317), 0.24],
  [P(0, -1010, 0), P(0, -1010, 1080), '1,080 mm', P(0, -600, 0), P(0, -330, 1080)],
  [P(0, 505, 1010), P(0, 505, 770), '770 mm seat', P(0, 505, 770), P(0, 505, 770)],
  [P(344, 36, 620), P(-344, 36, 620), '688 mm', P(344, 17, 380), P(-344, 55, 380)],
];
const svg = $('notes').querySelector('svg');
let tags = [];
function notes() {
  const L = dims ? DIMS : [];
  const all = [...L, ...(measure?.a && measure.b ? [[measure.a, measure.b, measure.a.distanceTo(measure.b).toFixed(1) + ' mm']] : [])],
    dots = measure?.a ? [measure.a, measure.b].filter(Boolean) : [];
  tags.forEach(t => t.remove());
  tags = [];
  if (!all.length && !dots.length) {
    svg.innerHTML = '';
    return;
  }
  let s = '';
  for (const [a, b, t, a1, b1, k = 0.5] of all) {
    const p = view.project(a),
      q = view.project(b);
    if (!p[2] || !q[2]) continue;
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < 46 && a1) continue;
    if (a1)
      for (const [u, v] of [
        [a, a1],
        [b, b1],
      ]) {
        const m = view.project(u),
          n = view.project(v);
        s += `<path d="M${m[0]} ${m[1]}L${n[0]} ${n[1]}" opacity=".35"/>`;
      }
    s += `<path d="M${p[0]} ${p[1]}L${q[0]} ${q[1]}" stroke-width="2" marker-start="url(#ar)" marker-end="url(#ar)"/>`;
    const g = document.createElement('span');
    g.textContent = t;
    g.style.left = Math.max(46, p[0] + (q[0] - p[0]) * k) + 'px';
    g.style.top = p[1] + (q[1] - p[1]) * k + 'px';
    $('notes').append(g);
    tags.push(g);
  }
  for (const p of dots.map(view.project)) s += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="var(--red)" stroke="var(--solid)" stroke-width="2"/>`;
  svg.innerHTML = `<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1L9 5 0 9z" fill="var(--ink)" stroke="none"/></marker></defs><g fill="none" stroke="var(--ink)">${s}</g>`;
}
const sayMeasure = () => {
  const t = $('mText');
  if (t)
    t.textContent = !measure
      ? ''
      : !measure.a
        ? 'Click the first point.'
        : !measure.b
          ? 'Now click the second point.'
          : `${measure.a.distanceTo(measure.b).toFixed(1)} mm apart: ${Math.abs(measure.a.x - measure.b.x).toFixed(1)} across, ${Math.abs(measure.a.y - measure.b.y).toFixed(1)} along, ${Math.abs(measure.a.z - measure.b.z).toFixed(1)} up. Click again for a new one.`;
};

// ---------- pointer and keys ----------
let down = null,
  lastHover = 0;
const xy = e => {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
canvas.addEventListener('pointerdown', e => {
  down = [e.clientX, e.clientY, performance.now()];
  $('tip').hidden = true;
});
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return (down = null);
  down = null;
  if (e.button) return;
  if (measure) {
    const p = view.hit(...xy(e));
    if (!p) return;
    if (!measure.a || measure.b) measure = { a: p.at };
    else measure.b = p.at;
    notes();
    sayMeasure();
    return;
  }
  const p = view.pick(...xy(e));
  if (p) choose(p.item === chosen ? null : p.item);
  else if (chosen) choose(null);
});
canvas.addEventListener('dblclick', e => {
  const p = view.pick(...xy(e));
  if (p) {
    choose(p.item);
    view.go(box(p.item));
  }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || e.buttons || performance.now() - lastHover < 90 || view.flying()) return;
  lastHover = performance.now();
  const [x, y] = xy(e),
    p = view.pick(x, y),
    t = $('tip');
  canvas.style.cursor = measure ? 'crosshair' : p ? 'pointer' : 'grab';
  t.hidden = !p;
  if (p) {
    t.textContent = p.title;
    const r = canvas.getBoundingClientRect();
    t.style.left = Math.min(x, r.width - 190) + 'px';
    t.style.top = y + 'px';
  }
  const n = p ? p.i : null;
  if (n !== S.hot) view.hover(n);
});
canvas.addEventListener('pointerleave', () => {
  $('tip').hidden = true;
  if (S.hot !== null) view.hover(null);
});
addEventListener('keydown', e => {
  if (e.target.matches('input:not([type=range]):not([type=checkbox]),select,dialog *') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(),
    range = e.target.matches('input[type=range]');
  if (k === ' ' && !e.target.matches('button,summary,input')) {
    start();
    e.preventDefault();
  } else if (/^[1-5n]$/.test(k)) (gear(k === 'n' ? 0 : +k), +k && !drive.on && start(true));
  else if ((k === 'arrowup' || k === 'arrowdown') && !range) {
    const v = Math.max(0, Math.min(100, +$('throttle').value + (k === 'arrowup' ? 10 : -10)));
    $('throttle').value = v;
    drive.throttle = v / 100;
    if (v && !drive.on) start(true);
    e.preventDefault();
  } else if (k === 'b') {
    if (!e.repeat) brake(true);
  } else if (k === 'l') lampsOn('head', (L.head + 1) % 4);
  else if (k === 'q' || k === 'e') {
    const s = k === 'q' ? 'l' : 'r';
    lampsOn('turn', L.turn === s ? '' : s);
  } else if (k === 'h' && chosen) hide();
  else if (k === 'i' && chosen) isolate();
  else if (k === 'f') view.go('home');
  else if (k === 'escape') {
    if (!$('lamps').hidden) lampBox(false);
    else if (tour >= 0) endTour();
    else if (measure) {
      measure = null;
      notes();
      panel();
    } else if (chosen) choose(null);
    else {
      showAll();
      panel();
    }
  } else if (tour >= 0 && (k === 'arrowright' || k === 'arrowleft') && !range) step(tour + (k === 'arrowright' ? 1 : -1));
});
addEventListener('keyup', e => {
  if (e.key.toLowerCase() === 'b') brake(false);
});
$('views').innerHTML = [
  ['home', 'Whole bike'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['front', 'Front'],
  ['rear', 'Rear'],
  ['top', 'Top'],
  ['engine', 'Engine'],
]
  .map(([v, t]) => `<button data-view="${v}">${t}</button>`)
  .join('');
$('views').onclick = e => {
  const v = e.target.dataset.view;
  if (v) view.go(v);
};

// ---------- tour ----------
let bounce = 0;
function step(n) {
  if (n < 0) return;
  lampBox(false);
  if (n >= TOUR.length) return endTour();
  const t = TOUR[n];
  tour = n;
  setMode(t.mode || 'look', true);
  parts.forEach(p => (p.hidden = false));
  S.solo = null;
  S.cut = null;
  S.explode = 0;
  spreadTo = null;
  S.see = !!t.see;
  S.only = peek = false;
  S.gas = !!t.gas;
  S.look = 'paint';
  dims = false;
  accuracy(!!t.acc);
  layer(t.layer);
  choose(t.pick ? items.get(t.pick) : null);
  if (t.pick) {
    S.sel = new Set(items.get(t.pick).parts.map(p => p.i));
    view.repaint();
  }
  gear(t.gear || 0);
  start(!!t.rpm);
  if (t.rpm) {
    slowBy = 45;
  }
  bounce = t.bounce ? 1 : 0;
  if (!bounce) {
    S.fork = S.swing = S.steer = 0;
  }
  view.go(t.v, 1300);
  $('tour').hidden = false;
  stage.classList.add('touring');
  $('tour').innerHTML =
    `<h2>${h(t.t)}</h2><p>${h(t.x)}</p><div class="row"><button data-n="${n - 1}" ${n ? '' : 'disabled hidden'}>Back</button><button class="solid go" data-n="${n + 1}">${n + 1 < TOUR.length ? 'Next' : 'Finish'}</button><button data-n="-9">Leave the tour</button><span class="soft">${n + 1} of ${TOUR.length}</span></div>`;
  right.scrollTop = 0;
  fit();
  notes();
}
$('tour').onclick = e => {
  const n = e.target.dataset.n;
  if (n === undefined) return;
  +n === -9 ? endTour() : step(+n);
};
function endTour() {
  if (tour < 0) return;
  tour = -1;
  bounce = 0;
  S.fork = S.swing = 0;
  $('tour').hidden = true;
  stage.classList.remove('touring');
  gear(0);
  start(false);
  mode = '';
  setMode('look');
  fit();
}

// ---------- the dedication: what the person this bike is for sees first ----------
let gift = null,
  giver = null,
  giftText = {};
// Inside a Claude artifact, window.claude offers storage and downloads. Anywhere else the page looks after itself, and ?gift (or a local copy) opens the form that writes gift.js.
const alone = !window.claude,
  writing = alone && (/[?&]gift\b/.test(location.search) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
const download = ({ filename, data }) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/javascript' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
if (writing) {
  giver = {
    set: async g =>
      download({
        filename: 'gift.js',
        data: '// The dedication, written by the page itself. null means none.\nexport const GIFT = ' + JSON.stringify(g, null, 2) + ';\n',
      }),
    delete: async () => download({ filename: 'gift.js', data: 'export const GIFT = null;\n' }),
  };
}
const clip = (v, n) =>
    String(v ?? '')
      .trim()
      .slice(0, n),
  cleanGift = v =>
    v && typeof v === 'object' && (v.to || v.words)
      ? {
          to: clip(v.to, 40),
          since: /^(19[78]|20[0-2])\d$/.test(v.since) ? String(v.since) : '',
          words: clip(v.words, 600),
          from: clip(v.from, 60),
          bike: v.bike,
          pic: typeof v.pic === 'string' && v.pic.startsWith('data:image/') ? v.pic : '',
          at: +v.at || 0,
        }
      : null;
const giftDraft = () =>
  cleanGift({ ...giftText, to: giftText.to || ' ', words: giftText.words || ' ', at: 1 }) || { to: '', words: '', from: '', since: '' };
const giftForm = () =>
  giver
    ? `<section><h2>Give it to someone</h2><p>Write a dedication. ${alone ? 'Whoever opens' : 'The person you share'} ${alone ? 'the page' : 'this page with'} sees it first, beside the bike as you have dressed it here.</p><div class="form"><label for="w-to">For</label><input id="w-to" maxlength="40" value="${h(giftText.to || '')}" autocomplete="off"><label for="w-since">With the bike since</label><input id="w-since" maxlength="4" inputmode="numeric" placeholder="Year" value="${h(giftText.since || '')}" autocomplete="off"></div><label for="w-words" class="over">Your words</label><textarea id="w-words" rows="5" maxlength="600">${h(giftText.words || '')}</textarea><div class="form"><label for="w-from">From</label><input id="w-from" maxlength="60" value="${h(giftText.from || '')}" autocomplete="off"></div>
   <div class="row"><button class="solid go" data-do="giftsave">Save the dedication</button><button data-do="giftsee">See it as they will</button>${gift ? '<button data-do="giftoff">Remove it</button>' : ''}</div><p class="soft" id="wSay">${gift ? (alone ? 'This page already carries a dedication. Save a new gift.js to replace it.' : 'Saved. Save again after you change the colours or the plate.') : alone ? 'This saves a small file, gift.js. Put it in the site folder in place of the old one, and everyone who opens the page sees it.' : 'Nobody sees it until you save it and share the page.'}</p></section>`
    : gift
      ? `<section><h2>Dedication</h2><p>${gift.to ? 'For ' + h(gift.to) : ''}</p><div class="row"><button data-do="giftread">Read it again</button></div></section>`
      : '';
async function giftSave() {
  const say = $('wSay');
  if (!clip(giftText.to, 40) && !clip(giftText.words, 600)) {
    say.textContent = 'Add a name or a few words first.';
    return $('w-to').focus();
  }
  if (giftText.since && !/^(19[78]|20[0-2])\d$/.test(giftText.since)) {
    say.textContent = 'Write the year with four digits, 1978 or later, or leave it empty.';
    return $('w-since').focus();
  }
  const g = cleanGift({ ...giftText, bike: structuredClone(G), pic: store.get('pic') || '', at: Date.now() });
  say.textContent = 'Saving';
  try {
    await giver.set(g);
    gift = g;
    panelHere();
    $('wSay').textContent = alone
      ? 'gift.js is in your downloads. Put it in the site folder in place of the old one.'
      : 'Saved, with the bike as it looks now.';
  } catch {
    say.textContent = "It couldn't be saved. Check your connection and try again.";
  }
}
async function giftOff() {
  try {
    await giver.delete();
    gift = null;
    panelHere();
    $('wSay').textContent = alone
      ? 'An empty gift.js is in your downloads. Put it in the site folder.'
      : 'Removed. Your words are still here if you want them.';
  } catch {
    $('wSay').textContent = "It couldn't be removed. Try again.";
  }
}
function showGift(g) {
  if (!g) return;
  endTour();
  if (mode !== 'look') setMode('look');
  choose(null);
  lampBox(false);
  start(false);
  drive.rpm = 0;
  carding = true;
  stage.classList.add('carding');
  S.time = 'dusk';
  L.head = 2;
  S.steer = 0;
  view.relight();
  const c = $('card'),
    n = g.since ? new Date().getFullYear() - g.since : 0;
  c.hidden = false;
  c.innerHTML =
    '<h2></h2><p class="yrs"></p><p class="words"></p><p class="from"></p><div class="row"><button class="solid go" data-c="start">Start the engine</button><button data-c="look">Look around</button></div>';
  const put = (q, t) => {
    const e = c.querySelector(q);
    e.textContent = t;
    e.hidden = !t;
  };
  put('h2', g.to);
  put('.yrs', g.since ? `${g.since} to ${new Date().getFullYear()}${n > 1 ? `, ${n} years` : ''}` : '');
  put('.words', g.words);
  put('.from', g.from);
  fit();
  view.drawNow();
  view.go('home', 0);
}
function shut() {
  carding = false;
  $('card').hidden = true;
  stage.classList.remove('carding');
  if (gift && !giver) store.set('card', gift.at || 1);
  fit();
}
$('card').onclick = e => {
  const k = e.target.dataset.c;
  if (!k) return;
  shut();
  view.go('home', still ? 0 : 1400);
  if (k === 'start') {
    soundOn = true;
    store.set('mute', '0');
    soundIcon();
    start(true);
  }
  panel();
};
function giftFor(g) {
  // someone else's page: their gift dresses the bike, unless they have already made it their own
  gift = g;
  if (!stamp && g.bike) {
    take(g.bike);
    dress(true);
    if (g.pic) usePic(g.pic);
  }
  if (store.get('card') !== String(g.at || 1) && !drive.on && mode === 'look' && tour < 0) showGift(g);
  else if (mode === 'garage' && !right.contains(document.activeElement)) panelHere();
}

// ---------- frame loop ----------
function fit() {
  const narrow = innerWidth <= 820,
    wide = innerWidth > 1180 && !/^(garage|ride|shop)$/.test(mode);
  Object.assign(
    view.inset,
    carding
      ? narrow
        ? { l: 0, r: 0, t: 0, b: 0 }
        : { l: 0, r: Math.min(470, innerWidth * 0.38), t: 0, b: 0 }
      : narrow
        ? { l: 0, r: 0, t: 40, b: 0 }
        : { l: wide ? 276 : 0, r: 358, t: 40, b: tour >= 0 ? 230 : 90 },
  );
  view.shift();
}
addEventListener('resize', fit);
let t0 = 0,
  seen = true;
new IntersectionObserver(e => (seen = e.at(-1).isIntersecting)).observe(canvas);
const rock = { x: 0, v: 0, n: 0, s: 0 };
function tick(dt) {
  let live = false;
  const real = dt;
  if (drive.on || drive.rpm > 0 || drive.v > 0) {
    for (let k = Math.max(1, Math.ceil(real / 0.02)), i = 0; i < k; i++) drive.step(real / k);
    const sl = mode === 'ride' ? 1 : slowBy;
    if (sl === 1) drive.roll(real);
    else drive.turn((drive.rpm * 6 * real) / sl);
    S.roadY += (drive.v * 1000 * real) / sl;
    live = true;
    if (drive.gear !== S.gear) gear(drive.gear, true);
  }
  if (sprint) runSprint(real);
  const near = (a, b, k) => (Math.abs(b - a) < 0.004 ? b : a + (b - a) * Math.min(1, real * k));
  for (const [k, to, sp] of [
    ['brake', drive.brake, 14],
    ['clutch', drive.shift > 0 || (drive.gear && drive.on && drive.slip && drive.throttle < 0.02) ? 1 : 0, 16],
  ])
    if (S[k] !== to) {
      S[k] = near(S[k], to, sp);
      live = true;
    }
  // the crank lies along the bike, so speeding it up rocks the whole machine to the right, and it swings back
  {
    const al = real > 0 ? (drive.rpm - rock.n) / real : 0;
    rock.n = drive.rpm;
    const calm = !still && /^(look|garage|shop|ride)$/.test(mode) && !drive.cranking,
      to = calm ? -Math.max(-1, Math.min(1, al / 7000)) * 2.1 * Math.max(0, 1 - drive.v / 9) : 0;
    for (let k = 0; k < 4; k++) {
      const h = Math.min(0.05, real) / 4;
      rock.v += ((to - rock.x) * 190 - rock.v * 7.5) * h;
      rock.x += rock.v * h;
    }
    rock.s =
      calm && drive.on && drive.rpm < 2200 ? 0.045 * (1 - drive.rpm / 2200) * Math.sin((((performance.now() / 1000) * drive.rpm) / 60) * 6.283) : 0;
    if (Math.abs(rock.x) < 0.002 && Math.abs(rock.v) < 0.01) rock.x = rock.v = 0;
    if (mode !== 'ride') {
      const l = rock.x + rock.s;
      if (l !== S.lean) {
        S.lean = l;
        live = true;
      }
    }
  }
  if (mode === 'ride') {
    const v = drive.v;
    phase += (v * real) / 95;
    const k = curves ? Math.min(1 / 150, 3.6 / Math.max(1, v * v)) * Math.sin(phase * 0.55) * Math.sin(phase * 0.21 + 1) * Math.min(1, v / 7) : 0;
    S.bend = near(S.bend * 1e6, k * 500, 2) / 1e6;
    const a = S.bend * 2000;
    S.lean = Math.atan((v * v * a) / 9.81) * 57.3 + rock.x + rock.s;
    S.steer = Math.atan(1.39 * a) * 57.3;
    const jolt = Math.min(1, v / 25);
    S.fork = near(S.fork, S.brake * Math.min(1, v / 4) * 34 - drive.throttle * 8 * jolt, 7) + (still ? 0 : (Math.random() - 0.5) * 1.6 * jolt);
    const pull = drive.on && drive.gear && !drive.shift ? Math.min(1, (((drive.throttle * 1.12 - 0.12) * drive.ratio()) / drive.ratio(1)) * 1.5) : 0;
    S.swing = near(S.swing, -S.brake * Math.min(1, v / 4) * 1.6 - pull * (pull > 0 ? 2.7 : 6), 9);
    live = true;
  }
  if (S.crank !== drive.crank) live = true;
  S.crank = drive.crank;
  S.wheel = drive.wheel;
  S.front = drive.front;
  S.shaft = drive.shaft;
  S.rpm += (drive.rpm - S.rpm) * Math.min(1, real * 10);
  S.kmh = drive.v * 3.6;
  if (drive.v > 0) view.X.ride((drive.v * real) / 1000);
  if (spreadTo !== null) {
    const d = spreadTo - S.explode;
    S.explode = Math.abs(d) < 0.004 || still ? spreadTo : S.explode + d * Math.min(1, real * 3.2);
    if (S.explode === spreadTo) spreadTo = null;
    const r = $('explode');
    if (r) {
      r.value = S.explode * 100;
      $('explodeO').value = Math.round(S.explode * 100) + '%';
    }
    live = true;
  }
  if (bounce && !still) {
    bounce += real;
    const y = 48 * Math.sin(bounce * 3.4);
    S.fork = y + 12;
    S.swing = S.fork * 0.098;
    live = true;
  }
  hear();
  return live;
}
let nextNum = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!seen || document.hidden) {
    return;
  }
  if (view.frame(now, tick)) {
    if (dims || measure) notes();
    if (mode === 'ride' && now > nextNum && $('nRpm')) {
      nextNum = now + 90;
      const n = $('now'),
        c = $('curve');
      $('nRpm').textContent = (Math.round(drive.rpm / 10) * 10).toLocaleString('en-GB');
      $('nKmh').textContent = Math.round(drive.v * 3.6);
      $('nGear').textContent = drive.gear || 'N';
      if (n && c._x) n.setAttribute('transform', `translate(${c._x(Math.min(8000, drive.rpm))})`);
    }
    if (mode === 'run') {
      cursor();
      if (now > nextNum && $('nRpm')) {
        nextNum = now + 90;
        $('nRpm').textContent = (Math.round(drive.rpm / 10) * 10).toLocaleString('en-GB');
        $('nKmh').textContent = Math.round(drive.v * 3.6);
        $('nKw').textContent = drive.kw.toFixed(drive.kw < 9.95 ? 1 : 0);
      }
    }
  }
}
// ---------- the owner's bike: kept in this browser, and with the artifact when it can be ----------
let saver = null,
  cloud = null,
  draft = {},
  openJob = null,
  log = [];
try {
  log = JSON.parse(store.get('log') || '[]');
} catch {}
const saved = () => (cloud ? 'Saved with this page, and only you can see it.' : 'Saved in this browser.');
const HEX = /^#[0-9a-f]{6}$/i,
  take = o => {
    if (!o || typeof o !== 'object') return;
    for (const k in STOCK) {
      const v = o[k],
        t = typeof STOCK[k];
      if (v === undefined) continue;
      if (k === 'off') G.off = Array.isArray(v) ? v.filter(x => FIT.some(f => f[0] === x)) : [];
      else if (typeof v === t && (t !== 'string' || (HEX.test(STOCK[k]) ? HEX.test(v) : v.length < 15))) G[k] = v;
    }
    if (!SHAPES[G.shape]) G.shape = 'two';
    if (!COUNTRIES.some(c => c[0] === G.country)) G.country = 'D';
  };
function dress(quiet) {
  for (const [k, , f] of FIT) for (const p of parts) if (f.includes(p.file)) p.gone = G.off.includes(k);
  view.restyle();
  if (!quiet) saveBike();
}
function panelHere() {
  const y = right.scrollTop;
  panel();
  right.scrollTop = y;
}
let bikeT,
  stamp = +(store.get('bikeAt') || 0);
function saveBike() {
  stamp = Date.now();
  store.set('bike', JSON.stringify(G));
  store.set('bikeAt', stamp);
  clearTimeout(bikeT);
  bikeT = setTimeout(() => cloud?.put('bike', { ...G, at: stamp }), 900);
}
function savePic(data) {
  store.set('pic', data || '');
  cloud?.put('badge', { data: data || '', at: Date.now() });
}
let styleT;
function garageInput(t) {
  const k = t.id.slice(2);
  if (k === 'file') {
    const f = t.files[0];
    if (f) picture(f);
    return;
  }
  if (k === 'yellow') G.ground = t.checked ? 'yellow' : 'white';
  else G[k] = t.type === 'checkbox' ? t.checked : t.value;
  if (k === 'metal' && G.metal) G.matt = false;
  if (k === 'matt' && G.matt) G.metal = false;
  if (k === 'metal' || k === 'matt') {
    $('g-metal').checked = G.metal;
    $('g-matt').checked = G.matt;
  }
  clearTimeout(styleT);
  styleT = setTimeout(dress, 40);
}
function picture(f) {
  const u = URL.createObjectURL(f),
    i = new Image();
  i.onload = () => {
    const c = document.createElement('canvas'),
      k = Math.min(1, 256 / Math.min(i.width, i.height));
    c.width = i.width * k;
    c.height = i.height * k;
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u);
    const d = c.toDataURL('image/webp', 0.85);
    usePic(d);
    savePic(d);
    view.go('left');
  };
  i.onerror = () => {
    URL.revokeObjectURL(u);
    $('gSay').textContent = "That file isn't a picture this browser can read. Try a PNG or JPEG.";
    $('gSay').scrollIntoView({ block: 'nearest' });
  };
  i.src = u;
}
function usePic(d) {
  if (!/^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(d || '')) return;
  const i = new Image();
  i.onload = () => {
    view.X.setBadge(i);
    view.touch();
    if (mode === 'garage') panelHere();
  };
  i.src = d;
}
const kmText = n => Number(n).toLocaleString('en-GB') + ' km',
  live = () => log.filter(e => !e.gone).sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : b.id > a.id ? 1 : -1));
function logHtml() {
  const l = live();
  return l.length
    ? l
        .map(e => {
          const left = e.next ? e.next - (G.km || e.km || 0) : null;
          return `<div class="entry"><b>${h(e.what)}</b><button data-del="${h(e.id)}" aria-label="Delete ${h(e.what)}">Delete</button><span class="soft">${h(new Date(e.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}${e.km ? ', ' + kmText(e.km) : ''}</span>${left === null ? '' : `<span class="${left <= 0 ? 'due' : 'soft'}">${left <= 0 ? 'Due now, at ' + kmText(e.next) : 'Next in ' + kmText(left)}</span>`}${e.note ? `<span>${h(e.note)}</span>` : ''}</div>`;
        })
        .join('')
    : '<p class="soft">Nothing logged yet. Add the last job you did, and the next one if you want a reminder here.</p>';
}
function logSave(e) {
  store.set('log', JSON.stringify(log));
  cloud?.put('log-' + e.id, { ...e, kind: 'log' });
  if ($('log')) $('log').innerHTML = logHtml();
}
function logDelete(id) {
  const e = log.find(e => e.id === id);
  if (e) {
    e.gone = true;
    logSave(e);
  }
}
right.addEventListener('submit', e => {
  if (e.target.id !== 'logForm') return;
  e.preventDefault();
  const v = k => $('l-' + k).value.trim(),
    n = {
      id: Date.now().toString(36),
      what: v('what').slice(0, 60),
      date: v('date'),
      km: +v('at') || 0,
      next: +v('next') || 0,
      note: v('note').slice(0, 200),
    };
  log.push(n);
  if (n.km > (G.km || 0)) {
    G.km = n.km;
    $('l-km').value = n.km;
    view.X.setKm(n.km);
    saveBike();
  }
  draft = {};
  for (const k of ['what', 'next', 'note']) $('l-' + k).value = '';
  logSave(n);
});
right.addEventListener(
  'toggle',
  e => {
    const j = e.target.dataset?.job;
    if (j) {
      if (e.target.open) openJob = j;
      else if (openJob === j) openJob = null;
    }
  },
  true,
);
function clearance(at) {
  // that side at the top of its compression stroke, with its valve gear in view
  start(false);
  drive.rpm = drive.v = 0;
  gear(0);
  drive.crank = at;
  const s = at ? 'r' : 'l';
  chosen = null;
  S.solo = null;
  S.see = S.only = peek = true;
  S.sel = new Set(
    parts
      .filter(p =>
        new RegExp(`^(rocker|valve|pushrod|valve_spring|valve_retainer|rocker_shaft)_(in|ex)_${s}$|^(piston|conrod)_${s}$|^crankshaft$`).test(p.name),
      )
      .map(p => p.i),
  );
  S.sel.forEach(i => {
    if (/crank|conrod|piston/.test(parts[i].file)) S.sel.add(i);
  });
  view.repaint();
  view.go(at ? 'valves right' : 'valves');
}
(async () => {
  // storage and downloads light up when the page is opened in Claude
  const use = n => (window.claude?.use ? window.claude.use(n).catch(() => null) : null),
    dl = alone ? { save: async f => download(f) } : await use('downloads');
  if (dl) {
    saver = dl;
    if (mode === 'garage') panelHere();
  }
  const [db, user] = [await use('db'), await use('user')];
  if (db) {
    const own = !!(await user?.isOwner?.().catch(() => false)),
      doc = db.doc('gift/card'),
      sn = await doc.get().catch(() => null),
      g = sn?.exists ? cleanGift(sn.data()) : null;
    if (own) {
      giver = doc;
      gift = g;
      if (g) giftText = { to: g.to, since: g.since, words: g.words, from: g.from };
      if (mode === 'garage' && !right.contains(document.activeElement)) panelHere();
    } else if (g) giftFor(g);
  }
  const id = db && user && (await user.id().catch(() => null));
  if (!id) return;
  const col = db.collection('data/users/' + id),
    snap = await col.get().catch(() => null);
  if (!snap) return;
  const busy = new Map();
  cloud = {
    put: (k, v) => {
      const run = (busy.get(k) || Promise.resolve())
        .then(() => db.doc(`data/users/${id}/${k}`).set(v))
        .catch(() => {
          const s = $('gSay');
          if (s) s.textContent = "Saved in this browser. It couldn't be saved with the page.";
        });
      busy.set(k, run);
    },
  };
  const seen = new Set();
  let bike = null,
    pic = null;
  for (const d of snap.docs) {
    const v = d.data();
    if (v?.kind === 'log' && typeof v.id === 'string') {
      seen.add(v.id);
      const e = {
          id: v.id,
          what: String(v.what || ''),
          date: /^\d{4}-\d\d-\d\d$/.test(v.date) ? v.date : '2000-01-01',
          km: +v.km || 0,
          next: +v.next || 0,
          note: String(v.note || ''),
          gone: !!v.gone,
        },
        i = log.findIndex(x => x.id === e.id);
      if (i < 0) log.push(e);
      else log[i].gone ||= e.gone;
    } else if (v?.paint) bike = v;
    else if (typeof v?.data === 'string') pic = v.data;
  }
  if (!snap.metadata?.fromCache) for (const e of log) if (!seen.has(e.id)) cloud.put('log-' + e.id, { ...e, kind: 'log' });
  store.set('log', JSON.stringify(log));
  if (bike && +bike.at > stamp) {
    take(bike);
    stamp = +bike.at;
    store.set('bike', JSON.stringify(G));
    store.set('bikeAt', stamp);
    dress(true);
    if (pic) {
      usePic(pic);
      store.set('pic', pic);
    }
  }
  if (/garage|shop/.test(mode) && !right.contains(document.activeElement)) panelHere();
})();
try {
  take(JSON.parse(store.get('bike') || 'null'));
} catch {}
drive.version = store.get('version') === '27' ? 27 : 35;
dress(true);
usePic(store.get('pic'));
fontsReady().then(() => {
  view.X.redraw();
  view.touch();
});

tree();
fit();
view.resize();
paintTheme();
layer(0);
const first =
  { '#run': 'run', '#apart': 'apart', '#cut': 'cut', '#sizes': 'sizes', '#garage': 'garage', '#ride': 'ride', '#workshop': 'shop' }[location.hash] ||
  'look';
view.go('home', 0);
setMode(first, first === 'look');
view.drawNow();
addEventListener('hashchange', () => {
  const m = {
    '#explore': 'look',
    '#run': 'run',
    '#apart': 'apart',
    '#cut': 'cut',
    '#sizes': 'sizes',
    '#garage': 'garage',
    '#ride': 'ride',
    '#workshop': 'shop',
  }[location.hash];
  if (m && m !== mode) {
    endTour();
    setMode(m);
  }
});
$('wait').style.opacity = 0;
setTimeout(() => $('wait').remove(), 500);
requestAnimationFrame(loop);
{
  const g = cleanGift(GIFT);
  if (g && writing) {
    gift = g;
    giftText = { to: g.to, since: g.since, words: g.words, from: g.from };
    if (mode === 'garage') panelHere();
  } else if (g) giftFor(g);
}
