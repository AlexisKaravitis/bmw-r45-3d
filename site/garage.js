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
  cv.height = 256;
  c.clearRect(0, 0, 1024, 256);
  c.fillStyle = '#17181a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const t = G.side || 'R 45';
  fit(c, t, 960, 210);
  c.fillText(t, 512, 134);
}
export function drawDial(cv, rev, km, glow) {
  // a dial face; with glow, only what lights up at night
  const n = (cv.width = cv.height = 640),
    c = cv.getContext('2d'),
    R = n / 2,
    top = rev ? 8.5 : 180,
    at = v => ((225 - (270 * v) / top) * Math.PI) / 180,
    ink = glow ? '#fff' : '#eef0ec';
  c.fillStyle = glow ? '#000' : '#141517';
  c.fillRect(0, 0, n, n);
  c.translate(R, R);
  const spot = (v, r) => [r * Math.cos(at(v)), -r * Math.sin(at(v))];
  if (rev) {
    c.strokeStyle = glow ? '#a01410' : '#c8261e';
    c.lineWidth = 22;
    c.beginPath();
    c.arc(0, 0, R * 0.87, -at(7.65), -at(8.5));
    c.stroke();
  }
  c.strokeStyle = c.fillStyle = ink;
  const small = rev ? 0.1 : 2,
    mid = rev ? 0.5 : 10,
    big = rev ? 1 : 20;
  for (let i = 0; i <= Math.round(top / small); i++) {
    const v = i * small,
      is = d => Math.abs(v / d - Math.round(v / d)) < 1e-6,
      l = is(big) ? 0.2 : is(mid) ? 0.14 : 0.07;
    c.lineWidth = is(big) ? 7 : is(mid) ? 5 : 2.2;
    c.beginPath();
    c.moveTo(...spot(v, R * 0.93));
    c.lineTo(...spot(v, R * (0.93 - l)));
    c.stroke();
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `600 ${rev ? 66 : 52}px ${FONT}`;
  for (let v = 0; v <= top; v += big) c.fillText(v, ...spot(v, R * 0.59));
  c.font = `500 34px ${FONT}`;
  c.fillText(rev ? '1/min × 1000' : 'km/h', 0, rev ? R * 0.62 : -R * 0.27);
  if (!rev) {
    const t = String(Math.floor(km) % 1e6).padStart(6, '0'),
      w = 34;
    for (let i = 0; i < 6; i++) {
      c.fillStyle = glow ? '#222' : '#08090a';
      c.fillRect((i - 3) * w + 1, R * 0.52, w - 2, 48);
      c.fillStyle = ink;
      c.font = `600 38px ${FONT}`;
      c.fillText(t[i], (i - 2.5) * w, R * 0.52 + 26);
    }
  }
}
