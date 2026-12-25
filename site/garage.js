// The owner's own bike: colours, number plate, badge and fitted parts. Also draws the plate, badge and dial faces.
export const STOCK = {
  paint: '#8e0b17',
  metal: false,
  stripe: '#ece9e2',
  frame: '#0e0f11',
  wheels: '#bcc0c2',
  seat: '#17181a',
  engine: 'alloy',
  exhaust: 'chrome',
  matt: false,
  plate: true,
  country: 'D',
  line1: 'R 45',
  line2: '1978',
  shape: 'two',
  ground: 'white',
  band: true,
  badge: '',
  side: '',
  off: [],
  km: 0,
};
// name, paint, metallic, pinstripe, and anything else that changes
export const PERIOD = [
  ['Red, as drawn', '#8e0b17', false, '#ece9e2'],
  ['Polaris Silver', '#b4b9bd', true, '#1d2024'],
  ['Havana Gold', '#7d5c31', true, '#e8d9b0'],
  ['Red Metallic', '#6f0d14', true, '#d9b36a'],
  ['Black Metallic', '#111215', true, '#cfae62'],
  ['Blue Metallic', '#1b3a66', true, '#dfe3e6'],
  ['Burnt Orange', '#a5430f', true, '#f0dfc0'],
];
export const IDEAS = [
  ['Racing green', '#0f3a26', false, '#e6d6a4'],
  ['Ivory', '#e9e2cf', false, '#8e0b17'],
  ['Aegean blue', '#1f6fa8', false, '#ffffff'],
  ['Midnight and copper', '#10192b', true, '#c27a45'],
  ['Sand', '#b39b74', false, '#3b2d20', { seat: '#5b3a22' }],
  ['Matt black café', '#1b1c1e', false, '#1b1c1e', { seat: '#7a4a26', engine: 'black', exhaust: 'black', matt: true, wheels: '#1a1b1d' }],
];
export const COUNTRIES = [
  ['A', 'Austria'],
  ['B', 'Belgium'],
  ['BG', 'Bulgaria'],
  ['HR', 'Croatia'],
  ['CY', 'Cyprus'],
  ['CZ', 'Czechia'],
  ['DK', 'Denmark'],
  ['EST', 'Estonia'],
  ['FIN', 'Finland'],
  ['F', 'France'],
  ['D', 'Germany'],
  ['GR', 'Greece'],
  ['H', 'Hungary'],
  ['IRL', 'Ireland'],
  ['I', 'Italy'],
  ['LV', 'Latvia'],
  ['LT', 'Lithuania'],
  ['L', 'Luxembourg'],
  ['M', 'Malta'],
  ['NL', 'Netherlands'],
  ['PL', 'Poland'],
  ['P', 'Portugal'],
  ['RO', 'Romania'],
  ['SK', 'Slovakia'],
  ['SLO', 'Slovenia'],
  ['E', 'Spain'],
  ['S', 'Sweden'],
];
export const SHAPES = { two: [200, 200, 'Tall, two lines'], low: [240, 130, 'Low, two lines'], one: [300, 90, 'One line'] };
const FONT = '"Barlow Semi Condensed","Arial Narrow",sans-serif';
export const fontsReady = () =>
  Promise.all(['700 80px "Barlow Semi Condensed"', '600 40px "Barlow Semi Condensed"'].map(f => document.fonts?.load(f))).catch(() => {});
const rr = (c, x, y, w, h, r) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
const fit = (c, t, w, size, weight = 700) => {
  do c.font = `${weight} ${size}px ${FONT}`;
  while (c.measureText(t).width > w && (size -= 2) > 10);
  return size;
};

export function drawPlate(cv, G) {
  const [w, h] = SHAPES[G.shape] || SHAPES.two,
    k = 4,
    c = cv.getContext('2d');
  cv.width = w * k;
  cv.height = h * k;
  c.scale(k, k);
  c.clearRect(0, 0, w, h);
  rr(c, 0, 0, w, h, 8);
  c.fillStyle = '#111';
  c.fill();
  rr(c, 2.2, 2.2, w - 4.4, h - 4.4, 6.5);
  c.fillStyle = G.ground === 'yellow' ? '#f3c21b' : '#f6f6f2';
  c.fill();
  c.save();
  rr(c, 2.2, 2.2, w - 4.4, h - 4.4, 6.5);
  c.clip();
  const one = G.shape === 'one',
    bw = G.band ? (one ? 34 : 38) : 0,
    bh = one ? h : h * 0.5;
  let x0 = 0;
  if (G.band) {
    // blue field with twelve gold stars in a ring, and the country's letters
    c.fillStyle = '#0a3a96';
    if (one) c.fillRect(0, 0, bw, h);
    else {
      c.beginPath();
      c.roundRect(0, 0, bw, bh, [0, 0, 5, 0]);
      c.fill();
    }
    x0 = bw;
    const cx = bw / 2 + 1,
      cy = bh * 0.36,
      r = Math.min(bw * 0.33, bh * 0.24);
    c.fillStyle = '#ffd21f';
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        sx = cx + r * Math.sin(a),
        sy = cy - r * Math.cos(a),
        q = r * 0.2;
      c.beginPath();
      for (let j = 0; j < 10; j++) {
        const b = (j * Math.PI) / 5,
          e = j % 2 ? q * 0.4 : q;
        c.lineTo(sx + e * Math.sin(b), sy - e * Math.cos(b));
      }
      c.fill();
    }
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    fit(c, G.country, bw - 8, one ? 24 : 27);
    c.fillText(G.country, cx, bh * 0.9);
  }
  c.restore();
  c.fillStyle = '#111';
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const a = (G.line1 || '').toUpperCase(),
    b = (G.line2 || '').toUpperCase();
  if (one) {
    const t = [a, b].filter(Boolean).join('  ');
    fit(c, t, w - x0 - 18, 84);
    c.fillText(t, x0 + (w - x0) / 2, h * 0.54);
  } else {
    fit(c, a, w - x0 - 18, h * 0.47);
    c.fillText(a, x0 + (w - x0) / 2, h * 0.285);
    fit(c, b, w - 20, h * 0.5);
    c.fillText(b, w / 2, h * 0.745);
  }
}
// the page's own emblem: the engine seen from the front, both cylinders out in the wind
function twin(c, ink, field) {
  c.save();
  c.translate(256, 250);
  c.fillStyle = c.strokeStyle = ink;
  c.lineCap = 'round';
  for (const s of [1, -1]) {
    c.save();
    c.scale(s, 1);
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(101, 40);
    c.bezierCurveTo(101, 96, 78, 112, 34, 112);
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const h = [66, 78, 84, 86, 84, 78][i];
      c.fillRect(60 + i * 11.5, -h / 2, 6.4, h);
    }
    c.fillRect(50, -20, 84, 40);
    c.beginPath();
    c.moveTo(134, -40);
    c.lineTo(150, -37);
    c.quadraticCurveTo(174, -26, 174, 0);
    c.quadraticCurveTo(174, 26, 150, 37);
    c.lineTo(134, 40);
    c.closePath();
    c.fill();
    c.fillStyle = field;
    for (const y of [-13, 0, 13]) c.fillRect(143, y - 2, 40, 4);
    c.restore();
  }
  c.beginPath();
  c.roundRect(-52, -66, 104, 134, 26);
  c.fill();
  c.fillStyle = field;
  c.beginPath();
  c.arc(0, 2, 33, 0, 7);
  c.fill();
  c.fillStyle = ink;
  c.beginPath();
  c.arc(0, 2, 25, 0, 7);
  c.fill();
  c.fillStyle = field;
  c.beginPath();
  c.arc(0, 2, 8, 0, 7);
  c.fill();
  c.fillRect(-26, -52, 52, 7);
  c.restore();
}
export function drawWall(cv, text) {
  // raised lettering and ribs on the side of a tyre, seen as slightly paler rubber
  const c = cv.getContext('2d'),
    w = (cv.width = 4096),
    h = (cv.height = 128);
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(150,154,158,.34)';
  c.fillRect(0, 3, w, 3);
  c.fillRect(0, 13, w, 2);
  c.fillRect(0, h - 9, w, 3);
  c.fillStyle = 'rgba(150,154,158,.16)';
  for (let x = 0; x < w; x += 16) c.fillRect(x, 19, 6, 9);
  c.fillStyle = 'rgba(170,174,178,.5)';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `600 66px ${FONT}`;
  for (const k of [0.25, 0.75]) {
    c.fillText(text, w * k, 74);
    c.fillRect(w * k - 330, 71, 130, 5);
    c.fillRect(w * k + 200, 71, 130, 5);
  }
}
const light = c => {
  const n = parseInt(c.slice(1), 16);
  return ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 2550;
};
export function drawBadge(cv, G, img) {
  // a round enamel badge with the owner's own letters or picture
  const ink = Math.abs(light(G.stripe) - light(G.paint)) > 0.22 ? G.stripe : light(G.paint) > 0.5 ? '#17181a' : '#f2f0ea';
  const c = cv.getContext('2d'),
    n = (cv.width = cv.height = 512);
  c.clearRect(0, 0, n, n);
  c.save();
  c.beginPath();
  c.arc(n / 2, n / 2, n / 2 - 2, 0, 7);
  c.clip();
  if (img) {
    const k = Math.max(n / img.width, n / img.height);
    c.fillStyle = '#c4c8ca';
    c.fillRect(0, 0, n, n);
    c.drawImage(img, (n - img.width * k) / 2, (n - img.height * k) / 2, img.width * k, img.height * k);
  } else {
    c.fillStyle = '#d5d8da';
    c.fillRect(0, 0, n, n);
    c.beginPath();
    c.arc(n / 2, n / 2, n * 0.435, 0, 7);
    c.fillStyle = G.paint;
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = ink;
    c.beginPath();
    c.arc(n / 2, n / 2, n * 0.385, 0, 7);
    c.stroke();
    c.fillStyle = ink;
    if (G.badge) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fit(c, G.badge, n * 0.66, 230);
      c.fillText(G.badge, n / 2, n * 0.52);
    } else twin(c, ink, G.paint);
  }
  c.restore();
}
export function drawSide(cv, G) {
  const c = cv.getContext('2d');
  cv.width = 1024;
  cv.height = 320;
  c.clearRect(0, 0, 1024, 320);
  c.fillStyle = G.stripe;
  c.textBaseline = 'alphabetic';
  const t = (G.side || 'R 45').trim(),
    m = /^R ?(\d+)$/i.exec(t);
  if (!m) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fit(c, t, 980, 230);
    c.fillText(t, 512, 168);
    return;
  }
  // a small R and tall figures, as on the bike, in this page's own letters
  c.textAlign = 'left';
  const put = (w, x, size, wide) => {
    c.font = `700 ${size}px ${FONT}`;
    const k = wide / c.measureText(w).width;
    c.setTransform(k, 0, 0, 1, x, 0);
    c.fillText(w, 0, 300);
    c.setTransform(1, 0, 0, 1, 0, 0);
  };
  put('R', 30, 200, 190);
  put(m[1], 250, 400, 740);
}
// The words on the switches: left horn, lights and indicators, right starter and engine stop.
export function drawSwitchWords(c, left) {
  // 768 x 512 for a face of 54 x 36 mm, so 14.2 units to the millimetre
  const k = 768 / 54,
    word = (t, x, y, col) => {
      c.fillStyle = col;
      c.font = `600 ${2.9 * k}px ${FONT}`;
      c.fillText(t, 384 + x * k, 256 - y * k);
    };
  c.clearRect(0, 0, 768, 512);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (left) {
    word('HORN', -10.5, -2.2, '#ea5a4c');
    word('LIGHTS', 12.5, -8, '#d8b72a');
    word('L – TURN – R', 0, -15.6, '#d9dad6');
  } else {
    word('START', 11, -4, '#8fa596');
    word('ENGINE', -9, -7.4, '#d9dad6');
  }
}
// Where the two dials sit on the bike, and how their needles turn. The speedometer starts at 10 km/h, where its needle rests on a stop.
export const DIAL = {
  x: 67.2,
  y: -326.533,
  z: 1030.92,
  r: 43.8,
  turn: (rev, v) => (rev ? Math.min(8.7, Math.max(0, v / 1000)) * 29.2 : Math.max(0, Math.min(184, v) - 10) * (240 / 170)),
};
export function drawDial(cv, rev, km, trip, glow) {
  // a dial face, after photos of 1979 instruments; with glow, only what lights up at night
  const n = (cv.width = cv.height = 768),
    c = cv.getContext('2d'),
    R = n / 2,
    top = rev ? 8.5 : 180,
    low = rev ? 0 : 10,
    at = v => ((DIAL.turn(rev, rev ? v * 1000 : v) - 120) * Math.PI) / 180,
    pale = glow ? '#dff2cf' : '#c9dfba',
    white = glow ? '#fff' : '#f1f2ec',
    spot = (v, r) => [r * R * Math.sin(at(v)), -r * R * Math.cos(at(v))],
    word = (t, x, y, size, w = 500, col = pale) => {
      c.fillStyle = col;
      c.font = `${w} ${size}px ${FONT}`;
      c.fillText(t, x * R, y * R);
    };
  c.fillStyle = glow ? '#000' : '#121315';
  c.fillRect(0, 0, n, n);
  c.translate(R, R);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (rev) {
    // stepped warning band that points at 7,650 to 8,350 rpm
    c.fillStyle = glow ? '#b23a12' : '#e8632b';
    c.beginPath();
    c.moveTo(...spot(8.35, 0.17));
    c.lineTo(...spot(8.35, 0.66));
    for (let i = 5; i > 0; i--) {
      const r = 0.17 + (0.49 * i) / 5,
        q = 7.65 + (5 - i) * 0.05;
      c.lineTo(...spot(q, r));
      c.lineTo(...spot(q, r - 0.05));
      c.lineTo(...spot(q + 0.22, r - 0.05));
      c.lineTo(...spot(q + 0.22, r - 0.098));
    }
    c.closePath();
    c.fill();
  }
  c.strokeStyle = pale;
  const step = rev ? 0.25 : 5,
    big = rev ? 1 : 20;
  for (let v = low; v <= top + 1e-6; v += step) {
    const main = Math.abs(v / big - Math.round(v / big)) < 1e-6;
    c.lineWidth = main ? 10 : 4.5;
    c.beginPath();
    c.moveTo(...spot(v, 0.93));
    c.lineTo(...spot(v, main ? 0.81 : 0.835));
    c.stroke();
  }
  c.fillStyle = pale;
  c.font = `600 ${rev ? 62 : 56}px ${FONT}`;
  for (let v = big * Math.ceil(low / big); v <= top; v += big) c.fillText(v, ...spot(v, rev ? 0.68 : 0.665));
  if (rev) {
    word('RPM x 1000', 0, -0.27, 30, 600);
    c.lineWidth = 3;
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(s * 0.022 * R, 0.13 * R);
      c.lineTo(s * 0.022 * R, 0.5 * R);
      c.quadraticCurveTo(s * 0.022 * R, 0.545 * R, s * 0.07 * R, 0.545 * R);
      c.lineTo(s * (s < 0 ? 0.74 : 0.66) * R, 0.545 * R);
    }
    c.stroke();
    word('GEN.', -0.2, 0.25, 26, 600);
    word('OIL', 0.2, 0.25, 26, 600);
    word('NEUTRAL', -0.21, 0.61, 24, 600);
    word('HIGH BEAM', 0.22, 0.61, 24, 600);
    word('LEERLAUF', -0.2, 0.855, 22, 500);
    word('FERNLICHT', 0.2, 0.855, 22, 500);
  } else {
    word('km', 0, -0.4, 28, 600);
    word('km/h', 0, 0.5, 34, 600);
    const drum = (t, y, w, h, size, tenth) =>
      [...t].forEach((d, i) => {
        const x = (i - t.length / 2) * w,
          last = tenth && i === t.length - 1;
        c.fillStyle = last ? (glow ? '#a8481c' : '#d9622b') : glow ? '#15171a' : '#08090a';
        c.fillRect(x + 1.5, y - h / 2, w - 3, h);
        c.fillStyle = white;
        c.font = `500 ${size}px ${FONT}`;
        c.fillText(d, x + w / 2, y + 2);
      });
    drum(String(Math.floor(km) % 1e5).padStart(5, '0'), -0.22 * R, 43, 50, 46);
    drum(String(Math.floor(trip * 10) % 1e4).padStart(4, '0'), 0.25 * R, 38, 46, 42, true);
  }
}
export function drawSwitchRing(cv) {
  // white marks on the ring round the ignition switch: off, parking light, ignition, side light, headlight
  const n = (cv.width = cv.height = 512),
    c = cv.getContext('2d'),
    R = n / 2;
  c.clearRect(0, 0, n, n);
  c.translate(R, R);
  c.fillStyle = c.strokeStyle = '#e9eae6';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const put = (deg, f) => {
    c.save();
    c.rotate((deg * Math.PI) / 180);
    c.translate(0, -0.85 * R);
    f();
    c.restore();
  };
  const rays = (x, k) => {
    c.lineWidth = 4;
    for (const y of [-12, 0, 12]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + k * 15, y);
      c.stroke();
    }
  };
  c.font = `600 34px ${FONT}`;
  put(-66, () => c.fillText('AUS', 0, 0));
  put(-32, () => {
    c.fillText('P', -11, 0);
    rays(4, 1);
  });
  put(0, () => {
    c.beginPath();
    c.arc(0, 0, 7, 0, 7);
    c.fill();
  });
  put(32, () => {
    c.lineWidth = 5;
    c.beginPath();
    c.arc(10, 0, 12, 0, 7);
    c.stroke();
    rays(-24, 1);
  });
  put(64, () => {
    c.beginPath();
    c.arc(2, 0, 14, -Math.PI / 2, Math.PI / 2);
    c.closePath();
    c.fill();
    rays(-20, 1);
  });
}
export function drawArrow(cv, left) {
  // the dark disc with an arrow in each green indicator lamp
  const n = (cv.width = cv.height = 128),
    c = cv.getContext('2d');
  c.clearRect(0, 0, n, n);
  c.fillStyle = 'rgba(4,38,26,.82)';
  c.beginPath();
  c.arc(64, 64, 60, 0, 7);
  c.fill();
  c.translate(64, 64);
  c.scale(left ? 1 : -1, 1);
  c.fillStyle = '#3fae80';
  c.beginPath();
  for (const [x, y] of [
    [-40, 0],
    [-6, -32],
    [-6, -14],
    [36, -14],
    [36, 14],
    [-6, 14],
    [-6, 32],
  ])
    c.lineTo(x, y);
  c.fill();
}
