// arbolito.js — a Christmas tree made of letters that spins in 3D and writes itself.
// Point clouds → projection → the letter that best fits each cell. No libraries.
// Christmas Tree Code Photo Book · by Carlos Guzman · envynet.com · @guzmanzerouno (GitHub & Instagram)
// Free to use and adapt — keeping this author credit is a condition of the license (see LICENSE.txt).
//
// Changed in this copy: every photo is printed in letters and then turns into the real picture, drawn pixel by pixel
// (see `lens`); a present opens the show; hearts close it; and each frame costs far less, so phones keep up.

const { sin, cos, abs, min, max, floor, round, ceil, sqrt, exp, atan2, log2, PI } = Math;
const TAU = PI * 2, GOLDEN = PI * (3 - sqrt(5));
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = k => k * k * (3 - 2 * k);
const backOut = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const wrap = a => a - TAU * round(a / TAU);
const dist = (x, y) => sqrt(x * x + y * y);  // what Math.hypot does, several times faster

// ── script: when each thing is born, in seconds since the present is opened
const T = {
  grow: [0.9, 5.9], garland: [6.2, 8.2], balls: [7.4, 9.2], lights: [8.7, 10.4],
  gifts: [10.2, 11.6], star: 11.8, wish: 12.8, photo: 15.6, love: Infinity,   // love: once all the photos have been shown
};
const TAKE = { move: 1.0, letters: 1.7, turn: 1.1, look: 4.2 };   // each photo: the camera moves in, letters print it, they turn into the picture, time to look at it
const BURST = 1.2;                           // how long the present takes to fly apart
const SPIN = TAU / 20;                       // one full turn every 20 s
const GROUND = 0, Y0 = 0.30, Y1 = 2.42;      // the foliage runs from Y0 up to the tip Y1

const WHITE = [1, 1, 1], GOLD = [1, 0.78, 0.22], RED = [0.93, 0.17, 0.15], SILVER = [0.84, 0.89, 0.96];
const WARM = [1, 0.66, 0.24], BLUE = [0.22, 0.42, 0.95], GREEN = [0.14, 0.7, 0.28], BARK = [0.46, 0.29, 0.15];

// each material writes with its own family of letters, from the faintest to the densest
const NEEDLE = 1, SNOW = 2, CORE = 3, TRUNK = 4, TINSEL = 5, BALL = 6, LIGHT = 7,
      BOX = 8, RIBBON = 9, FLOOR = 10, PHOTO = 11, GLYPH = 12;
const RAMP = [];
RAMP[NEEDLE] = ' .:^*vx%&W#';
RAMP[SNOW] = '.+*#X';
RAMP[CORE] = ' .:^v';
RAMP[TRUNK] = '.:;|!I#';
RAMP[TINSEL] = '-~=*#@';
RAMP[BALL] = '.:o0O%&#@';
RAMP[LIGHT] = 'oO0@';
RAMP[BOX] = '.:=+x%#@';
RAMP[RIBBON] = '+=xX#';
RAMP[FLOOR] = ' ..--=';
const CODES = RAMP.map(s => Uint8Array.from(s, c => c.charCodeAt(0)));

// ── seeded randomness: the same tree on every phone
let seed = 2026;
function rnd(a = 1, b) {
  seed = seed + 0x6D2B79F5 | 0;
  let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
  x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
  x = ((x ^ x >>> 14) >>> 0) / 4294967296;
  return b === undefined ? x * a : a + x * (b - a);
}
const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;

function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function noise(x, y) {
  const xi = floor(x), yi = floor(y), u = ease(x - xi), v = ease(y - yi);
  return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}

function radius(y) {                         // the tree's silhouette: a slightly pot-bellied cone
  return 0.8 * (1 - clamp((y - Y0) / (Y1 - Y0))) ** 0.92 + 0.015;
}
function growTime(y) {                       // it grows from the ground up to the tip
  return mix(T.grow[0], T.grow[1], clamp((y - GROUND) / (Y1 - GROUND)));
}

// ── the cloud: each point keeps its position, normal, color, material and the second it is born
const MAXP = 130000, cloud = { n: 0, kind: new Uint8Array(MAXP), pop: new Uint8Array(MAXP) };
for (const k of ['x', 'y', 'z', 'nx', 'ny', 'nz', 'r', 'g', 'b', 't0', 'ao', 'ph', 'cx', 'cy', 'cz']) {
  cloud[k] = new Float32Array(MAXP);
}
function put(x, y, z, nx, ny, nz, rgb, kind, t0, ao = 1, ph = 0, pivot = null) {
  const P = cloud, i = P.n, len = sqrt(nx * nx + ny * ny + nz * nz) || 1;
  if (i === MAXP || blocksPhoto(x, y, z)) return;
  P.x[i] = x; P.y[i] = y; P.z[i] = z;
  P.nx[i] = nx / len; P.ny[i] = ny / len; P.nz[i] = nz / len;
  P.r[i] = rgb[0]; P.g[i] = rgb[1]; P.b[i] = rgb[2];
  P.kind[i] = kind; P.t0[i] = t0; P.ao[i] = ao; P.ph[i] = ph;
  if ((P.pop[i] = pivot ? 1 : 0)) { P.cx[i] = pivot[0]; P.cy[i] = pivot[1]; P.cz[i] = pivot[2]; }
  P.n++;
}

const bundles = [];                          // neighbours travel together: when a whole bundle is out of the picture, none of its points is looked at
function bundle(from, round = 0) {
  const { x: X, y: Y, z: Z, n } = cloud;
  if (n === from) return;
  let x = 0, y = 0, z = 0, r = 0;
  for (let i = from; i < n; i++) { x += X[i]; y += Y[i]; z += Z[i]; }
  x /= n - from; y /= n - from; z /= n - from;
  for (let i = from; i < n; i++) r = max(r, (X[i] - x) ** 2 + (Y[i] - y) ** 2 + (Z[i] - z) ** 2);
  bundles.push({ from, to: n, round, x, y, z, r: sqrt(r) * 1.15 + 0.02 });
}

function sphere(n) {                         // n evenly spread points (Fibonacci spiral)
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - 2 * (i + 0.5) / n, r = sqrt(1 - y * y);
    return [cos(i * GOLDEN) * r, y, sin(i * GOLDEN) * r];
  });
}

// ── the present: one big box that floats on the cover, waiting for a tap; then it flies apart and the tree comes out
let wrapped = 0;                             // its points are the first ones of the cloud: this is how many there are
function parcel() {
  const size = 0.56, tall = 0.94, base = 0.78, band = 0.115;
  const set = (x, y, z, nx, ny, nz, rgb, kind) => put(x, base + y, z, nx, ny, nz, rgb, kind, -9, rnd(0.84, 1.04), rnd());
  for (let i = 24000; i--;) {
    const face = floor(rnd(5)), p = rnd(-1, 1), q = rnd(), side = face & 1 ? 1 : -1;
    const lid = face === 0 || q > 0.76, half = lid ? size * 1.09 : size, tie = abs(p * half) < band;
    const rgb = tie ? GOLD : lid ? [1, 0.24, 0.2] : RED, kind = tie ? RIBBON : BOX;
    if (face === 0) {                                               // the top of the lid, with the ribbon crossing it
      const x = p * half, z = (q * 2 - 1) * half, cross = tie || abs(z) < band;
      set(x, tall, z, 0, 1, 0, cross ? GOLD : [1, 0.24, 0.2], cross ? RIBBON : BOX);
    } else if (face < 3) set(p * half, q * tall, side * half, 0, 0, side, rgb, kind);
    else set(side * half, q * tall, p * half, side, 0, 0, rgb, kind);
  }
  for (const side of [-1, 1]) for (const s of sphere(1100)) {       // the bow: two loops and a knot
    const wide = 0.17 + 0.05 * s[0] * side;
    set(side * 0.22 + s[0] * 0.2, tall + 0.15 + s[1] * wide * 0.8 + side * s[0] * 0.05, s[2] * 0.12, s[0], s[1], s[2], GOLD, RIBBON);
  }
  for (const s of sphere(300)) set(s[0] * 0.09, tall + 0.09 + s[1] * 0.09, s[2] * 0.09, s[0], s[1], s[2], WARM, RIBBON);
  wrapped = cloud.n;
  bundle(0);
}

// ── needles: 24 tiers of branches in a spiral; the lower ones are longer, denser and droop more
const ROUNDS = 4, tips = [];                 // they come in four rounds, each one a whole thin tree: a slow phone draws fewer
const CORE_SLOPE = 0.62 * 0.8 / (Y1 - Y0);   // the tree has a dark core, a thinner cone inside it (see `core`)
function needles() {
  const twigs = [];
  for (let i = 0; i < 24; i++) {
    const u = i / 23, y = mix(Y0 + 0.03, Y1 - 0.08, u);
    const reach = radius(y) + 0.05, count = round(mix(18, 6, u));
    for (let b = 0; b < count; b++) {
      const a = (b + rnd(0.5)) / count * TAU + i * GOLDEN;
      twigs.push([y, reach * rnd(0.84, 1.08), cos(a), sin(a)]);
    }
  }
  for (let r = 0; r < ROUNDS; r++) {
    for (const [y, L, ca, sa] of twigs) {
      const bend = s => L * s * (0.08 - 0.22 * L * s);              // the branch rises a little, then sags
      const from = cloud.n, dark = 0.86 * CORE_SLOPE * (Y1 - 0.12 - y) / L;
      for (let k = round((24 + 250 * L) / ROUNDS); k--;) {
        const s = rnd() ** 0.62;                                    // 0 at the trunk … 1 at the tip
        if (s < dark) continue;                                     // inside the core nobody would ever see it
        const wide = (0.022 + 0.085 * s) * gauss(), tone = rnd();
        const frost = s > 0.5 && rnd() < 0.035 * s;                  // snow resting on the tips
        put(ca * L * s - sa * wide, y + bend(s) + 0.012 * gauss(), sa * L * s + ca * wide,
            ca * 0.8 + 0.3 * gauss(), 0.6 + 0.3 * gauss(), sa * 0.8 + 0.3 * gauss(),
            frost ? WHITE : [0.08 + 0.14 * tone, 0.44 + 0.42 * tone, 0.15 + 0.15 * tone],
            frost ? SNOW : NEEDLE, growTime(y) + 0.45 * s,
            frost ? 1 : (0.28 + 0.72 * s ** 1.4) * rnd(0.62, 1.08), rnd());
      }
      if (!r) tips.push([ca * L * 0.94, y + bend(0.94), sa * L * 0.94]);
      bundle(from, r);
    }
  }
}

// ── trunk: a cylinder with wood grain
function trunk() {
  const from = cloud.n;
  for (let k = 1100; k--;) {
    const a = rnd(TAU), y = rnd(GROUND, Y0 + 0.12);
    const grain = 0.7 + 0.3 * Math.sign(sin(a * 14 + y * 6));
    put(cos(a) * 0.085, y, sin(a) * 0.085, cos(a), 0, sin(a), BARK, TRUNK, growTime(y), grain, rnd());
  }
  bundle(from);
}

// ── garland: a golden spiral that climbs 3 turns and hangs in waves from branch to branch
function garland() {
  for (let k = 0, from = cloud.n; k < 6000; k++) {
    const u = (k + rnd()) / 6000, a = 0.8 + TAU * 3.4 * u;
    const dip = 0.065 * (1 - abs(cos(a * 2.6)));                    // it sags between two supports
    const y = Y0 + 0.17 + (Y1 - Y0 - 0.5) * u - dip, R = radius(y) + 0.075;
    put(cos(a) * R + 0.015 * gauss(), y + 0.015 * gauss(), sin(a) * R + 0.015 * gauss(),
        cos(a) + 0.6 * gauss(), 0.35 + 0.6 * gauss(), sin(a) + 0.6 * gauss(),
        GOLD, TINSEL, mix(T.garland[0], T.garland[1], u), rnd(0.72, 1.1), rnd());
    if (k % 200 === 199) { bundle(from); from = cloud.n; }
  }
}

// ── baubles: mostly red, a few gold and silver; they pop in by inflating
function baubles() {
  const shell = sphere(150);
  for (let k = 0; k < 32; k++) {
    const u = (k + rnd()) / 32, y = Y0 + 0.1 + u * (Y1 - Y0 - 0.44);
    const a = k * GOLDEN + rnd(0.6), R = radius(y) + 0.01, size = 0.1 - 0.036 * u;
    const c = [cos(a) * R, y - 0.03, sin(a) * R], born = rnd(T.balls[0], T.balls[1]);
    const rgb = k % 5 === 3 ? GOLD : k % 7 === 5 ? SILVER : RED, from = cloud.n;
    for (const s of shell) {
      put(c[0] + s[0] * size, c[1] + s[1] * size, c[2] + s[2] * size, s[0], s[1], s[2], rgb, BALL, born, 1, 0, c);
    }
    bundle(from);
  }
}

// ── lights: a warm little bulb on the tip of 170 branches; each one twinkles at its own pace
function lights() {
  const bulb = sphere(14), from = cloud.n;
  for (let i = tips.length - 1; i > 0; i--) {                      // shuffle the tips
    const j = floor(rnd(i + 1));
    [tips[i], tips[j]] = [tips[j], tips[i]];
  }
  for (const [x, y, z] of tips.slice(0, 170)) {
    const rgb = rnd() < 0.8 ? WARM : [1, 0.95, 0.85], born = rnd(T.lights[0], T.lights[1]), ph = rnd();
    for (const s of bulb) {
      put(x + s[0] * 0.03, y - 0.012 + s[1] * 0.03, z + s[2] * 0.03, s[0], s[1], s[2], rgb, LIGHT, born, 1, ph, [x, y, z]);
    }
  }
  bundle(from);
}

// ── gifts: boxes with a crossed ribbon and a bow; each face gets points in proportion to its area
function gifts() {
  const boxes = [    // angle, distance, width, depth, height, turn, box, ribbon — then the floor it stands on and the second it arrives
    [0.35, 1.12, 0.32, 0.26, 0.28, 0.4, RED, GOLD], [1.45, 1.2, 0.26, 0.3, 0.2, 1.3, SILVER, RED],
    [2.55, 1.1, 0.34, 0.2, 0.26, 2.0, GOLD, RED], [3.65, 1.18, 0.25, 0.27, 0.34, 0.7, BLUE, GOLD],
    [4.7, 1.12, 0.3, 0.23, 0.3, 0.1, GREEN, RED], [5.65, 1.22, 0.22, 0.24, 0.22, 2.6, RED, SILVER],
  ].map((box, k) => [...box, 0, mix(T.gifts[0], T.gifts[1], k / 6)]);
  // and they keep arriving while the photos are shown: one in each gap, one on top of each of the first six, three more on top of those
  const wraps = [[GOLD, RED], [BLUE, SILVER], [RED, GOLD], [GREEN, GOLD], [SILVER, BLUE], [WARM, GREEN]];
  for (let i = 0; i < 15; i++) {
    const born = T.photo + 5 + i * 2.4;
    const under = i > 11 ? boxes[6 + (i - 12) * 4] : i % 2 ? boxes[i >> 1] : null, [body, tie] = wraps[i % wraps.length];
    boxes.push(under
      ? [under[0], under[1], under[2] * rnd(0.55, 0.68), under[3] * rnd(0.55, 0.68), rnd(0.13, 0.19), under[5] + rnd(0.3, 1), body, tie, under[8] + under[4], born]
      : [boxes[i >> 1][0] + 0.52, rnd(1.05, 1.24), rnd(0.17, 0.24), rnd(0.17, 0.24), rnd(0.15, 0.24), rnd(TAU), body, tie, 0, born]);
  }
  boxes.forEach(([ang, away, w, d, h, turned, body, tie, base, born]) => {
    const cx = cos(ang) * away, cz = sin(ang) * away, ct = cos(turned), st = sin(turned);
    const pivot = [cx, base + h / 2, cz], band = min(0.026, 0.13 * min(w, d)), bow = min(1, min(w, d) / 0.24);
    const area = [w * d, w * h, w * h, d * h, d * h], total = w * d + 2 * h * (w + d), from = cloud.n;
    const set = (lx, ly, lz, nx, ny, nz, rgb, kind) =>
      put(cx + lx * ct - lz * st, base + ly, cz + lx * st + lz * ct, nx * ct - nz * st, ny, nx * st + nz * ct,
          rgb, kind, born, rnd(0.8, 1.05), rnd(), pivot);
    for (let i = round(3900 * total); i--;) {
      let pick = rnd(total), f = 0;
      while (pick > area[f]) pick -= area[f++];                     // pick a face according to its area
      const p = rnd(-0.5, 0.5), q = rnd();
      const [lx, ly, lz] = f === 0 ? [p * w, h, (q - 0.5) * d] : f < 3 ? [p * w, q * h, (f - 1.5) * d] : [(f - 3.5) * w, q * h, p * d];
      const ribbon = f < 3 && abs(lx) < band || (f === 0 || f > 2) && abs(lz) < band;
      set(lx, ly, lz, f > 2 ? f * 2 - 7 : 0, f === 0 ? 1 : 0, f === 1 || f === 2 ? f * 2 - 3 : 0, ribbon ? tie : body, ribbon ? RIBBON : BOX);
    }
    for (const s of sphere(60)) for (const side of [-1, 1]) {       // the bow: two loops
      set((side * 0.055 + s[0] * 0.05) * bow, h + (0.035 + s[1] * 0.032) * bow, s[2] * 0.03 * bow, s[0], s[1], s[2], tie, RIBBON);
    }
    bundle(from);
  });
}

// ── the photos: each one is kept twice — the picture itself, for the screen, and ever smaller mosaics (mipmaps), for the letters
const photos = [];
let photo = null;                            // the one being read right now
const RGB = [0, 0, 0], PIC = 1024, MOSAIC = 128;
function square(img, n) {                    // the photo, cropped to a square of n × n
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: n < PIC });
  const iw = img.naturalWidth, ih = img.naturalHeight, k = n / min(iw, ih);
  cv.width = cv.height = n;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (n - iw * k) / 2, (n - ih * k) / 2, iw * k, ih * k);
  return cv;
}
function loadPhoto(img, slot) {
  const rgba = square(img, MOSAIC).getContext('2d').getImageData(0, 0, MOSAIC, MOSAIC).data;
  let n = MOSAIC, px = new Float32Array(n * n * 3), count = 0, sum = 0, weight = 0;
  const luma = (a, i) => 0.3 * a[i * 3] + 0.59 * a[i * 3 + 1] + 0.11 * a[i * 3 + 2], seen = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    for (let c = 0; c < 3; c++) px[i * 3 + c] = rgba[i * 4 + c] / 255;
    if (dist(i % n + 0.5 - n / 2, floor(i / n) + 0.5 - n / 2) < n / 2) seen[count++] = luma(px, i);   // only what fits inside the circle counts
  }
  // auto exposure: the darkest goes to black and the brightest to white…
  const sorted = seen.subarray(0, count).sort(), lo = sorted[floor(count * 0.01)], span = max(0.1, sorted[floor(count * 0.995)] - lo);
  // …and the tones are spread over the whole scale (the center, where the faces go, weighs more)
  const curve = new Float32Array(257);
  for (let i = 0; i < n * n; i++) {
    const w = max(0, 1 - ((i % n + 0.5 - n / 2) ** 2 + (floor(i / n) + 0.5 - n / 2) ** 2) / (n * n / 4));
    curve[1 + floor(clamp((luma(px, i) - lo) / span) * 255)] += w; weight += w;
  }
  for (let k = 1; k <= 256; k++) { const cut = min(curve[k], 3 * weight / 256); sum += curve[k] - cut; curve[k] = cut; }
  for (let k = 1; k <= 256; k++) curve[k] = curve[k - 1] + (curve[k] + sum / 256) / weight;
  const level = y => {
    const v = clamp((y - lo) / span), k = min(255, floor(v * 255));
    return mix(v, mix(curve[k], curve[k + 1], v * 255 - k), 0.5);
  };
  // local contrast: each point is compared with its neighborhood, so the features stand out
  const soft = new Float32Array(px.length), tmp = new Float32Array(px.length);
  soften(px, tmp, n, n, 6, 6); soften(tmp, soft, n, n, 6, 6);
  for (let i = 0; i < n * n; i++) {
    const raw = luma(px, i), y = level(raw), v = clamp(y + 0.5 * (y - level(luma(soft, i)))), gain = raw > 0.004 ? v / raw : 0;
    let top = 0;
    for (let c = 0; c < 3; c++) top = max(top, px[i * 3 + c] = v + (px[i * 3 + c] * gain - v) * 1.32);
    const keep = top > 1 ? (1 - v) / (top - v) : 1;                 // if a channel overshoots, it loses color instead of burning out
    for (let c = 0; c < 3; c++) px[i * 3 + c] = 0.04 + 0.96 * max(0, v + (px[i * 3 + c] - v) * keep);
  }
  const mips = [];
  while (n >= 4) {
    const y = new Float32Array(n * n);
    for (let i = 0; i < y.length; i++) y[i] = luma(px, i);
    mips.push({ n, px, y });
    const h = n >> 1, half = new Float32Array(h * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 3; c++) {
      const i = (y * 2 * n + x * 2) * 3 + c;
      half[(y * h + x) * 3 + c] = (px[i] + px[i + 3] + px[i + n * 3] + px[i + n * 3 + 3]) / 4;
    }
    n = h; px = half;
  }
  photos[slot] = { mips, img, tex: null };
}
function texel(u, v, lod) {                  // photo color at (u,v) ∈ 0…1, with bilinear filtering
  const m = photo.mips[clamp(round(lod), 0, photo.mips.length - 1)], n = m.n, px = m.px;
  const x = clamp(u * n - 0.5, 0, n - 1.001), y = clamp(v * n - 0.5, 0, n - 1.001);
  const x0 = floor(x), y0 = floor(y), fx = x - x0, fy = y - y0, i = (y0 * n + x0) * 3, down = n * 3;
  for (let c = 0; c < 3; c++) {
    RGB[c] = mix(mix(px[i + c], px[i + 3 + c], fx), mix(px[i + down + c], px[i + down + 3 + c], fx), fy);
  }
}
function light(m, u, v) {                    // the same, only its brightness
  const n = m.n, Y = m.y, x = clamp(u * n - 0.5, 0, n - 1.001), y = clamp(v * n - 0.5, 0, n - 1.001), x0 = floor(x), y0 = floor(y), i = y0 * n + x0, fx = x - x0;
  return mix(mix(Y[i], Y[i + 1], fx), mix(Y[i + n], Y[i + n + 1], fx), y - y0);
}

const PAPER = 0.42;                          // the letters of a photo are printed over its own color, at this fraction of its brightness
function develop(u, v, lod, white = 0) {     // one point of the photo → its color and how much ink it asks for
  texel(u, v, lod);
  const y = 0.3 * RGB[0] + 0.59 * RGB[1] + 0.11 * RGB[2];
  for (let c = 0; c < 3; c++) RGB[c] = mix(RGB[c], 1, white);       // the color is what draws the image…
  return mix(0.3 + 0.7 * y, 1, white);                              // …the letter only shades it: it never goes hollow
}

// ── portraits: medallions resting on the branches, evenly spread around the tree, one for each photo
const medals = [];
function portraits() {
  const spots = [[1.0, 0.345], [1.36, 0.3], [0.8, 0.345]];          // height and size of each frame
  const first = -PI / 2 - (0.07 + SPIN * (T.photo + 0.8));          // the first one comes around to face the camera right on time
  photos.forEach((_, k) => {
    const [y, rad] = spots[k % 3], a = first - k * TAU / photos.length, lean = 0.3, R = radius(y) + 0.11;   // in the order the spin brings them around
    const ca = cos(a), sa = sin(a), cl = cos(lean), sl = sin(lean);
    medals.push({
      a, rad, born: growTime(y) + 0.9, print: Infinity, real: 0, seen: false, face: 0, inv: [0, 0, 0, 0],
      c: [ca * R, y, sa * R], n: [ca * cl, sl, sa * cl], r: [-sa, 0, ca], u: [-ca * sl, cl, -sa * sl],
    });
  });
}
function blocksPhoto(x, y, z) {              // nothing may cover a portrait: whatever sits in front of it is cleared
  for (const m of medals) {
    const dx = x - m.c[0], dy = y - m.c[1], dz = z - m.c[2];
    const above = dx * m.n[0] + dy * m.n[1] + dz * m.n[2];
    const u = dx * m.r[0] + dy * m.r[1] + dz * m.r[2], v = dx * m.u[0] + dy * m.u[1] + dz * m.u[2];
    if (above > -0.03 && above < 0.6 && u * u + v * v < (m.rad * 1.1) ** 2) return true;
  }
  return false;
}

// ── snow: flakes in a cylinder around the tree; far ones are dots, near ones are crosses
const flakes = [];
function snow() {
  for (let i = 0; i < 430; i++) {
    const a = rnd(TAU), d = 3.7 * sqrt(rnd());
    flakes.push({ x: cos(a) * d, y: rnd(4.8), z: sin(a) * d, fall: rnd(0.22, 0.62), sway: rnd(TAU), size: rnd() });
  }
}

const DUNES = 224, dunes = new Float32Array(DUNES * DUNES);        // the relief of the snow on the ground, worked out only once
function build(all) {                        // the cover only needs the present; the rest is planted when the photos arrive
  if (!flakes.length) {
    snow();
    for (let i = 0; i < dunes.length; i++) {
      const x = (i % DUNES / DUNES - 0.5) * 9, z = (floor(i / DUNES) / DUNES - 0.5) * 9;
      dunes[i] = 0.65 * noise(x * 1.5 + 7, z * 1.5) + 0.35 * noise(x * 4.6, z * 4.6 + 3);
    }
  }
  seed = 2026; cloud.n = 0; bundles.length = tips.length = medals.length = 0;
  parcel();
  if (!all) return;
  portraits(); needles(); trunk(); garland(); baubles(); lights(); gifts();
}
function rewind(th = 0.07) {                 // back to the first second of the show
  Object.assign(cam, { th, a: 0, v: 0, fling: 0 });
  Object.assign(shot, { on: false, k: 0, until: 0, last: 0, lead: -1 });
  for (const m of medals) { m.print = Infinity; m.real = 0; }
  T.love = Infinity;
}

// ── camera: the tree never stops spinning; for a photo it holds still, face on, and the camera moves in
const cam = { th: 0.07, a: 0, v: 0, fling: 0, grab: false, zoom: 1, D: 6.5, ce: cos(0.13), se: sin(0.13), eye: [0, 0, 0] };
const shot = { on: false, k: 0, until: 0, last: 0, lead: -1 };
function visit(k, t, stay = 6.5) {           // close-up of a medallion; if its photo hasn't been shown yet, it is printed right there
  const m = medals[k], fresh = m.print === Infinity;
  if (fresh) m.print = t + TAKE.move;
  Object.assign(shot, { on: true, k, lead: -1, until: t + (fresh ? TAKE.move + TAKE.letters + TAKE.turn + TAKE.look : stay) });
}
function director(t) {                       // time for a close-up? First the three photos, one after the other; then one every now and then
  if (t < T.photo) { shot.lead = medals.length && t > T.photo - 2.5 ? 0 : -1; return; }
  if (shot.on) { if (t >= shot.until) { shot.on = false; shot.last = t; } return; }
  const next = medals.findIndex(m => m.print === Infinity);
  if (next >= 0) {
    shot.lead = next;                                               // while the camera backs away, the tree already turns to the next one
    if (t - shot.last > 1.25 && !cam.grab) visit(next, t);
  } else if (T.love === Infinity) { T.love = t + 0.9; shot.lead = -1; }
  else if (medals.length && !cam.grab && t > T.love + 11 && t - shot.last > 13) visit((shot.k + 1) % medals.length, t);
}
function aim(t, dt) {
  director(t);
  const m = medals[shot.k], ahead = medals[shot.lead];
  for (let left = dt; left > 0; left -= 1 / 60) {                   // short steps: the spring never runs away
    const h = min(left, 1 / 60);
    cam.v += (((shot.on ? 1 : 0) - cam.a) * 20 - cam.v * 9) * h;    // a soft spring, no bounce
    cam.a = clamp(cam.a + cam.v * h);
    if (cam.grab) continue;
    cam.th += (SPIN * (t < 0 ? 2.2 : 1) * (1 - ease(cam.a)) + cam.fling) * h;
    cam.fling *= exp(-h * 2.4);
    if (!shot.on && ahead) cam.th += wrap(-PI / 2 - ahead.a - cam.th) * (1 - exp(-h * 2.6 * (1 - ease(cam.a)) * ease(clamp((t - T.photo) / 2.5 + 1))));
    // during the take the medallion stays face on, with a slow sway
    else if (m && cam.a > 0) cam.th += wrap(-PI / 2 - m.a + 0.09 * sin(t * 0.8) - cam.th) * (1 - exp(-h * 4.5 * ease(cam.a)));
  }
  const e = ease(cam.a);
  cam.c = cos(cam.th); cam.s = sin(cam.th);
  // where it looks and how close it gets
  const to = m ? [m.c[0] * cam.c - m.c[2] * cam.s, m.c[1], m.c[0] * cam.s + m.c[2] * cam.c] : [0, 1.28, 0];
  cam.tx = to[0] * e; cam.ty = mix(1.28, to[1], e); cam.tz = to[2] * e;
  cam.zoom = mix(1, m ? cam.close / m.rad : 1, e);
  cam.f = cam.f1 * cam.zoom; cam.cy = mix(cam.home, cam.mid, e);
  cam.eye[0] = cam.tx; cam.eye[1] = cam.ty + cam.se * cam.D; cam.eye[2] = cam.tz - cam.ce * cam.D;
}
const S = [0, 0, 0];
function project(x, y, z) {                  // point on the tree → column, row and depth
  const xr = x * cam.c - z * cam.s - cam.tx, yr = y - cam.ty, zr = x * cam.s + z * cam.c - cam.tz;
  const zc = zr * cam.ce - yr * cam.se + cam.D, k = cam.f / zc;
  S[0] = cam.cx + xr * k; S[1] = cam.cy - (yr * cam.ce + zr * cam.se) * k * cam.ar; S[2] = zc;
  return S;
}
function turn(v) {                           // direction on the tree → direction as seen by the camera
  const xr = v[0] * cam.c - v[2] * cam.s, zr = v[0] * cam.s + v[2] * cam.c;
  return [xr, v[1] * cam.ce + zr * cam.se, zr * cam.ce - v[1] * cam.se];
}

// ── the grid: each cell remembers the nearest point that landed on it
const grid = { cols: 0, rows: 0, n: 0 };
function allocGrid(cols, rows) {
  const n = cols * rows, f = () => new Float32Array(n);
  Object.assign(grid, {
    cols, rows, n, z: f(), r: f(), g: f(), b: f(), lum: f(), glow: f(), jit: f(), sub: new Float32Array(n * 6),
    win: new Int32Array(n), kind: new Uint8Array(n), ch: new Uint8Array(n), mark: new Uint8Array(n),   // mark: cells that belong to a medallion
    out: new Uint8Array(n * 4), halo: new Uint8Array(n * 4), fa: new Float32Array(n * 3), fb: new Float32Array(n * 3), fc: new Float32Array(n * 3),
  });
}
function wipe() {
  grid.z.fill(Infinity); grid.win.fill(-1); grid.kind.fill(0); grid.ch.fill(0); grid.glow.fill(0); grid.mark.fill(0);
}
const EXTRA = 'ÑñÁÉÍÓÚÜáéíóúü¡¿ÇçÃÕãõÂÊÔâêôÀàÈè♥';   // besides ASCII, 33 extra signs
function codeOf(ch) {                        // letter → its slot in the atlas; what doesn't exist goes unaccented or as '?'
  const c = ch.charCodeAt(0), extra = EXTRA.indexOf(ch), plain = c < 127 ? c : ch.normalize('NFD').charCodeAt(0);
  return extra >= 0 ? 127 + extra : plain >= 32 && plain < 127 ? plain : 63;
}
function ink(ix, iy, z, ch, r, g, b, glow = 0) {   // writes a letter as is into a cell
  const j = iy * grid.cols + ix;
  if (ix < 0 || ix >= grid.cols || iy < 0 || iy >= grid.rows || z > grid.z[j]) return;
  grid.z[j] = z; grid.win[j] = -1; grid.kind[j] = GLYPH; grid.ch[j] = codeOf(ch);
  grid.r[j] = r; grid.g[j] = g; grid.b[j] = b; grid.glow[j] = glow;
  if (grid.mark[j] && grid.mark[j] < 4) grid.mark[j] += 4;          // in front of a photo: the letter goes over the picture
}

// the light comes from the upper left, on the camera's side
const LX = -0.46, LY = 0.68, LZ = -0.57, HX = -0.25, HY = 0.47, HZ = -0.85;

// ── ground: a plane of snow with soft relief; it turns with the world and fades in the distance
function floorPlane(t) {
  const { cols, rows, z, kind, lum, jit, r, g, b } = grid, { c, s, ce, se, cx, cy, f } = cam, [ox, oy, oz] = cam.eye;
  const lit = ease(clamp((t - T.lights[0]) / 2));                    // the lights warm the snow
  for (let iy = 0; iy < rows; iy++) {
    const up = (cy - iy - 0.5) / (f * cam.ar), dy = up * ce - se;
    if (dy > -0.004) continue;                                      // above the horizon
    const reach = (GROUND - oy) / dy, hz = oz + reach * (up * se + ce);
    for (let ix = 0; ix < cols; ix++) {
      const j = iy * cols + ix, hx = ox + reach * (ix + 0.5 - cx) / f, away = dist(hx, hz);
      if (away > 4.4 || z[j] < reach) continue;
      const gx = hx * c + hz * s, gz = hz * c - hx * s;              // coordinates glued to the ground
      const dune = dunes[floor((gz / 9 + 0.5) * DUNES) * DUNES + floor((gx / 9 + 0.5) * DUNES)];
      const warm = lit * exp(-away * away / 1.3);
      const v = ease(clamp((4.4 - away) / 3)) * (0.16 + 0.8 * dune * dune + 0.3 * warm) * ((ix + iy) & 1 ? 1 : 0.55);
      const k = 0.32 + 0.5 * v;
      z[j] = reach; kind[j] = FLOOR; lum[j] = v; jit[j] = 0.5;
      r[j] = k * mix(0.44, 1, warm); g[j] = k * mix(0.5, 0.74, warm); b[j] = k * mix(0.62, 0.4, warm);
    }
  }
}

// ── core: a dark cone traced ray by ray, so nothing shows through the branches
function core(t) {
  const top = min(Y1 - 0.1, mix(GROUND, Y1, clamp((t - T.grow[0]) / (T.grow[1] - T.grow[0]))));
  if (top <= Y0) return;                                            // it has grown up to here
  const { cols, rows, mark } = grid, [ox, oy, oz] = cam.eye, far = cam.f * cam.ar;
  const K = CORE_SLOPE, K2 = K * K, fresh = t < T.grow[1] + 1;
  const C = ox * ox + oz * oz - K2 * (Y1 - oy) ** 2;
  for (let iy = 0; iy < rows; iy++) {
    const up = (cam.cy - iy - 0.5) / far, dy = up * cam.ce - cam.se, dz = up * cam.se + cam.ce;
    for (let ix = 0; ix < cols; ix++) {
      if (mark[iy * cols + ix]) continue;                           // a medallion facing us is always in front of the core
      const dx = (ix + 0.5 - cam.cx) / cam.f;
      const A = dx * dx + dz * dz - K2 * dy * dy, B = ox * dx + oz * dz + K2 * (Y1 - oy) * dy;
      const disc = B * B - A * C;
      if (disc < 0) continue;
      let s = (-B - sqrt(disc)) / A, y = oy + s * dy, lid = false;   // first hit of the ray on the cone
      if (y > top) {                                                // it enters above the cut: does it hit the cap?
        s = (top - oy) / dy; y = top;
        if (dy >= 0 || dist(ox + s * dx, oz + s * dz) > K * (Y1 - top)) continue;
        lid = top < Y1 - 0.11;
      }
      const j = iy * cols + ix;
      if (y < Y0 || s <= 0 || s > grid.z[j]) continue;
      const hx = ox + s * dx, hz = oz + s * dz, rc = K * (Y1 - y) + 1e-4;
      const lit = max(0, (hx / rc) * LX + K * LY + (hz / rc) * LZ);
      const grain = hash(floor((atan2(hz, hx) - cam.th) * rc * 42), floor(y * 42));   // texture glued to the tree
      const hot = lid ? 1 : fresh ? exp(-(t - growTime(y)) / 0.25) : 0;               // newborn: white
      const v = mix((0.1 + 0.3 * lit) * (0.5 + grain), 1, hot), k = 0.4 + 0.6 * v;
      grid.z[j] = s; grid.kind[j] = hot > 0.5 ? NEEDLE : CORE; grid.lum[j] = v; grid.jit[j] = grain; grid.glow[j] = hot * 0.6;
      grid.r[j] = k * mix(0.06, 1, hot); grid.g[j] = k * mix(0.4, 1, hot); grid.b[j] = k * mix(0.14, 1, hot);
    }
  }
}

// ── splat: each point already born lands in a cell; the one nearest the camera wins
function splat(t) {
  const { cols, rows, z: depth, win } = grid, { x: X, y: Y, z: Z, t0, pop, ph, cx: CX, cy: CY, cz: CZ } = cloud;
  const { c, s, tx, ty, tz, ce, se, D, f, ar } = cam, near = cam.zoom > 1.02;
  const w = clamp(round(0.7 * cam.zoom), 1, 3), h = clamp(round(0.45 * cam.zoom), 1, 2), one = w * h === 1;   // up close, fatter points
  const left = cam.cx - (w - 1) / 2, top = cam.cy - (h - 1) / 2;
  const hidden = t > T.grow[1] + 1 ? CORE_SLOPE * 0.8 : 0, bob = 0.035 * sin(cam.th * 5);
  const m = near && medals[shot.k], lid = m && m.seen && m.face > 0.95;   // the photo of the close-up: nothing behind it can be seen
  for (let q = 0; q < bundles.length; q++) {
    const pack = bundles[q], { from, to } = pack;
    if (pack.round >= view.rounds) continue;
    if (from < wrapped) { if (t > BURST) continue; }                // the present is gone
    else if (t < 0) break;
    else if (near) {                                                // in a close-up most of the tree is out of the picture
      const zr = pack.x * s + pack.z * c - tz, yr = pack.y - ty, k = f / max(0.5, zr * ce - yr * se + D), r = pack.r * k + 2;
      const px = cam.cx + (pack.x * c - pack.z * s - tx) * k, py = cam.cy - (yr * ce + zr * se) * k * ar;
      if (px < -r || px > cols + r || py < -r || py > rows + r) continue;
      if (lid && dist((px - m.sx) / m.ex, (py - m.sy) / m.ey) + r / m.ex < 0.88) continue;
    }
    for (let i = from; i < to; i++) {
      const age = t - t0[i];
      if (age < 0) continue;
      let x = X[i], y = Y[i], z = Z[i];
      if (i < wrapped) {
        if (t < 0) y += bob;                                        // it floats on the cover…
        else {                                                      // …and once opened, each letter flies its own way
          const k = t / BURST, push = 1 + k * (1.1 + 2.8 * ph[i]);
          if (ph[i] < k * k * 1.1) continue;
          x *= push; z *= push; y = 1.24 + (y - 1.24) * push + k * (1.5 - 2.6 * k);
        }
      } else if (age < 0.5 && pop[i]) {                             // it pops in by inflating from its center
        const k = backOut(age * 2);
        x = mix(CX[i], x, k); y = mix(CY[i], y, k); z = mix(CZ[i], z, k);
      }
      const xw = x * c - z * s, zw = x * s + z * c;
      if (zw > 0.02 && y > 0.4 && abs(xw) < hidden * (Y1 - 0.18 - y)) continue;   // behind the dark core: nobody will see it
      const yr = y - ty, zr = zw - tz, zc = zr * ce - yr * se + D;
      if (zc < 0.5) continue;
      const k = f / zc, px = left + (xw - tx) * k, py = top - (yr * ce + zr * se) * k * ar;
      if (one) {
        if (!(px >= 0 && px < cols && py >= 0 && py < rows)) continue;
        const j = (py | 0) * cols + (px | 0);
        if (zc < depth[j]) { depth[j] = zc; win[j] = i; }
        continue;
      }
      if (px <= -w || px >= cols || py <= -h || py >= rows) continue;
      const x0 = floor(px), y0 = floor(py), x1 = min(cols, x0 + w), y1 = min(rows, y0 + h);
      for (let row = max(0, y0); row < y1; row++) {
        for (let col = max(0, x0), j = row * cols + col; col < x1; col++, j++) {
          if (zc < depth[j]) { depth[j] = zc; win[j] = i; }
        }
      }
    }
  }
}

// ── shade: only the winning points get light, shine and twinkle
function shade(t) {
  const { n, win, mark, kind: kinds, lum, jit, glow: glows, r: gr, g: gg, b: gb } = grid, P = cloud, c = cam.c, s = cam.s;
  let last = -1, kind = 0, v = 0, r = 0, g = 0, b = 0, glow = 0;
  for (let j = 0; j < n; j++) {
    const i = win[j];
    if (i < 0) continue;
    if (i !== last) {                                               // up close a point fills several cells: its light is worked out once
      last = i; kind = P.kind[i];
      const ph = P.ph[i], nx = P.nx[i] * c - P.nz[i] * s, ny = P.ny[i], nz = P.nx[i] * s + P.nz[i] * c;   // the normal turns with the tree
      v = P.ao[i] * (0.34 + 0.76 * max(0, nx * LX + ny * LY + nz * LZ));
      r = P.r[i]; g = P.g[i]; b = P.b[i]; glow = 0;
      if (i < wrapped) {
        if (t > 0) { v = max(v, 1 - 0.3 * t); glow = 0.9; }         // the present, in sparks
      } else if (kind === BALL) {                                   // the light's reflection on the bauble
        const shine = max(0, nx * HX + ny * HY + nz * HZ) ** 22;
        v += shine; r += shine; g += shine; b += shine;
      } else if (kind === TINSEL && sin(t * 5 + ph * TAU) > 0.93) { // the garland's sparkle
        v = 1.2; r = g = b = 1; glow = 0.8;
      } else if (kind === LIGHT) {
        v = twinkle(t, ph, P.y[i], atan2(P.z[i], P.x[i])); glow = 1.6 * v;
      }
      const age = t - P.t0[i], hot = age < 1.4 ? exp(-age / 0.22) : 0;   // everything is born white and cools down to its color
      v = max(v, hot); glow = max(glow, hot * 0.7);
      const k = min(1.15, 0.42 + 0.7 * v);
      r = k * mix(r, 1, hot); g = k * mix(g, 1, hot); b = k * mix(b, 1, hot);
    }
    kinds[j] = kind; lum[j] = v; jit[j] = hash(i, j); glows[j] = glow; mark[j] = 0;
    gr[j] = r; gg[j] = g; gb[j] = b;
  }
}
function twinkle(t, ph, y, a) {              // four choreographies that take turns every 9 s
  const own = 0.74 + 0.26 * sin(t * (1.5 + 2.5 * ph) + ph * 50), turned = t / 9;
  const act = k => k === 0 ? 1                                      // every bulb on its own
    : k === 1 ? 0.56 + 0.44 * sin(t * 2.4 - y * 4)                  // a wave that climbs the tree
    : k === 2 ? 0.56 + 0.44 * sin(a * 2 + y * 3 - t * 3.2)          // a spiral that spins
    : 0.56 + 0.44 * clamp(sin(t * 2.6 + (ph < 0.5 ? 0 : PI)) * 4, -1, 1);   // half and half, alternating
  return own * mix(act(floor(turned) % 4), act(floor(turned + 1) % 4), ease(clamp(turned % 1 * 9 - 8)));
}

let breeze = 0;
function snowfall(t, dt) {
  breeze += dt;
  for (const f of flakes) {
    f.y = (f.y - f.fall * dt + 4.8) % 4.8;
    if (t > 0 && dist(f.x, f.z) < radius(f.y) * 0.9) continue;      // it doesn't snow inside the tree
    const [sx, sy, zc] = project(f.x + 0.1 * sin(breeze * 0.8 + f.sway), f.y, f.z + 0.1 * cos(breeze * 0.6 + f.sway));
    if (zc < 0.8) continue;
    const v = (0.42 + 0.58 * f.size) * clamp(1.5 - zc / 8.5, 0.35, 1);
    ink(floor(sx), floor(sy), zc, v > 0.6 ? '+' : v > 0.42 ? '*' : '.', v, v, v * 1.05, v > 0.6 ? 0.4 : 0);
  }
}

// ── hearts: they rise around the tree when the last words are written
const heart = (x, y) => (x * x + y * y - 1) ** 3 < x * x * y * y * y;   // is this point inside a heart?
function hearts(t) {
  const age = t - T.love;
  if (!(age > 0)) return;
  for (let k = 0; k < 15; k++) {
    const life = 6 + 3 * hash(k, 1), when = age - 0.4 * k;
    if (when < 0) continue;
    const u = when / life % 1, a = k * GOLDEN * 2 + 0.4 * sin(when * 0.6), away = 1 + 0.5 * hash(k, 2), tone = hash(k, 3);
    const v = ease(clamp(u * 7)) * ease(clamp((1 - u) * 4));
    if (v < 0.12) continue;
    const [sx, sy, zc] = project(cos(a) * away, 0.1 + 2.75 * u, sin(a) * away);
    const size = (2.7 + 1.9 * hash(k, 4)) * (1 + 0.08 * sin(when * 5)), span = ceil(size * 1.2), tall = ceil(size * 1.2 * cam.ar);
    for (let dy = -tall; dy <= tall; dy++) for (let dx = -span; dx <= span; dx++) {
      const ix = floor(sx) + dx, iy = floor(sy) + dy, x = (ix + 0.5 - sx) / size, y = (sy - iy - 0.5) / size / cam.ar;
      if (heart(x * 1.12, y * 1.12 + 0.1)) ink(ix, iy, zc, '♥', v, v * (0.2 + 0.4 * tone), v * (0.32 + 0.4 * tone), 0.5 * v);
    }
  }
}

// ── medallion: a gold ring with a photo inside. The photo is printed in letters first: each cell is split into 2×3 samples
// to pick the letter by its shape. Then `lens` draws the real picture over them, and there is nothing left to write here
const SUB = [[0.25, 1 / 6], [0.75, 1 / 6], [0.25, 0.5], [0.75, 0.5], [0.25, 5 / 6], [0.75, 5 / 6]];
const RING = 0.885;                          // where the ring ends and the photo begins
function medal(m, k, t) {
  m.seen = false;
  const age = t - m.born;
  if (age < 0) return;
  photo = photos[k];
  const rad = m.rad * backOut(clamp(age / 0.45)), inner = rad * RING, { cols, rows, sub, mark } = grid;
  const [sx, sy, zc] = project(m.c[0], m.c[1], m.c[2]);
  const R = turn(m.r), U = turn(m.u), N = turn(m.n), front = N[2] < 0, q = cam.f / zc;   // the disc's basis as seen by the camera
  const ax = R[0] * q, ay = -R[1] * q * cam.ar, bx = U[0] * q, by = -U[1] * q * cam.ar, det = ax * by - bx * ay;
  if (abs(det) < 0.03 * q * q * cam.ar) return;                     // edge-on, it can't be seen
  const head = clamp((t - m.print) / TAKE.letters);                 // the photo prints from top to bottom
  m.real = clamp((t - m.print - TAKE.letters - 0.2) / TAKE.turn);   // and then the letters turn into the picture
  const done = front && m.real === 1;
  const lod = log2(max(1, max(dist(ax, bx) / 2, dist(ay, by) / 3) / abs(det) * MOSAIC / (2 * inner)));
  const edge = rad * 1.09, small = rad * q < 24;                    // around it, a dark edge that lifts it off the foliage
  const ex = edge * (abs(ax) + abs(bx)), ey = edge * (abs(ay) + abs(by));
  const corner = dist(abs(bx) + abs(by), abs(ax) + abs(ay)) / (2 * abs(det));   // from the center of a cell to its corner, measured on the disc
  Object.assign(m, { seen: front, face: -N[2], sx, sy, ex, ey, size: inner * dist(ax, ay * view.ch / view.cw) });
  m.inv[0] = by / det / inner; m.inv[1] = -bx / det / inner; m.inv[2] = -ay / det / inner; m.inv[3] = ax / det / inner;
  const beat = 1.85 - 0.1 * max(0, sin(t * 5.2)) ** 3;
  // the six samples of a cell, from its center, on a disc where the photo goes from -1 to 1
  const du = SUB.map(([x, y]) => (by * (x - 0.5) - bx * (y - 0.5)) / det / inner), dv = SUB.map(([x, y]) => (ax * (y - 0.5) - ay * (x - 0.5)) / det / inner);
  const mosaic = photo.mips[clamp(round(lod), 0, photo.mips.length - 1)];
  const covered = m.real > 0 ? mix(-1.45, 1.45, m.real) - 0.34 - corner / inner : -9;   // up to here the picture hides the letters (the diagonal of `lens`)
  for (let iy = max(0, floor(sy - ey)); iy <= min(rows - 1, floor(sy + ey)); iy++) {
    for (let ix = max(0, floor(sx - ex)); ix <= min(cols - 1, floor(sx + ex)); ix++) {
      const cx = ix + 0.5 - sx, cy = iy + 0.5 - sy, u0 = (by * cx - bx * cy) / det, v0 = (ax * cy - ay * cx) / det, d0 = dist(u0, v0);
      if (d0 > edge + corner) continue;
      const j = iy * cols + ix, z = zc + u0 * R[2] + v0 * U[2];
      if (z > grid.z[j]) continue;
      let hits = 0, flat = 0, gold = 0, r = 0, g = 0, b = 0, glow = 0;
      if (front && d0 < inner - corner) {                            // wholly inside the photo
        const u1 = u0 / inner, v1 = v0 / inner, past = head - 0.5 + 0.5 * v1;
        grid.z[j] = z; grid.win[j] = -1; mark[j] = k + 1;
        if (done || (u1 - v1) * 0.7071 < covered) { grid.kind[j] = GLYPH; grid.ch[j] = 32; grid.glow[j] = 0; continue; }   // the picture covers the whole cell
        const hot = head < 1 ? min(1, exp(-past * 16)) : 0;
        for (let e = 0; e < 6; e++) {
          const u = u1 + du[e], v = v1 + dv[e], pv = 0.5 - 0.5 * v;
          if (pv <= head) { hits++; sub[j * 6 + e] = mix(0.3 + 0.7 * light(mosaic, 0.5 + 0.5 * u, pv), 1, hot); }
          else if (heart(u * beat, v * beat + 0.12)) { sub[j * 6 + e] = 0.8; r += 0.9; g += 0.2; b += 0.28; }   // not printed yet: a heart keeps its place
          else { sub[j * 6 + e] = 0.1; r += 0.24; g += 0.27; b += 0.36; }
        }
        if (hits) { develop(0.5 + 0.5 * u1, 0.5 - 0.5 * v1, lod + 1, hot); r += hits * RGB[0]; g += hits * RGB[1]; b += hits * RGB[2]; }
        grid.kind[j] = PHOTO; grid.ch[j] = 128; grid.glow[j] = hot * hits / 6 * 0.7;                 // 128 = photo cell: it prints over its own color
        grid.r[j] = r / 6; grid.g[j] = g / 6; grid.b[j] = b / 6;
        continue;
      }
      for (let e = 0; e < 6; e++) {
        const dx = ix + SUB[e][0] - sx, dy = iy + SUB[e][1] - sy;
        const u = (by * dx - bx * dy) / det, v = (ax * dy - ay * dx) / det, d = dist(u, v);
        let lum = 0;
        if (d < edge) hits++;
        if (d < rad) {
          if (!front) { lum = 0.6; r += 0.42; g += 0.31; b += 0.09; }                   // the back, in brass
          else if (d > inner) { lum = 0.86; gold++; }                                 // the golden ring
          else if (!done) {
            const pv = 0.5 - v / (2 * inner), past = head - pv;
            flat++;
            if (past < 0) {
              if (heart(u / inner * beat, v / inner * beat + 0.12)) { lum = 0.8; r += 0.9; g += 0.2; b += 0.28; }
              else { lum = 0.1; r += 0.24; g += 0.27; b += 0.36; }
            } else {
              const hot = head < 1 ? exp(-past * 16) : 0;
              lum = develop(0.5 + u / (2 * inner), pv, lod, clamp(hot)); glow += hot;
              r += RGB[0]; g += RGB[1]; b += RGB[2];
            }
          }
        }
        sub[j * 6 + e] = lum;
      }
      if (hits < 2) continue;
      if (gold) {
        const a = atan2(v0, u0), spark = hash(floor(a * 9), floor(t * 6)) > 0.94 ? 0.6 : 0;
        const sheen = 0.7 + 0.26 * sin(a * 2 - 0.9), whole = gold > (done ? 0 : 1), k = whole ? hits : gold;   // the gold shines more on one side
        if (whole) {                                                 // with two ring samples the whole cell is ring: the frame doesn't get lost from afar
          for (let e = 0; e < 6; e++) if (small || sub[j * 6 + e] > 0) sub[j * 6 + e] = 0.86;
          r = g = b = flat = 0;
        }
        r += k * (sheen + spark); g += k * (0.76 * sheen + spark); b += k * (0.24 * sheen + spark); glow += gold * spark;
      }
      grid.z[j] = z; grid.win[j] = -1; grid.kind[j] = PHOTO; grid.glow[j] = glow / hits * 0.7;
      grid.ch[j] = flat > 3 ? 128 : 0;
      grid.r[j] = r / hits; grid.g[j] = g / hits; grid.b[j] = b / hits;
      mark[j] = front ? k + 1 : 0;
    }
  }
}

// ── star: thin rays first, then a five-pointed star; it bursts in white and settles into gold
function star(t) {
  const age = t - T.star;
  if (age < 0) return;
  const [sx, sy] = project(0, Y1 + 0.1, 0), { cols, rows } = grid;
  const flash = exp(-age / 0.7), size = (2.2 + 2.6 * backOut(clamp(age / 0.4))) * (1 + 0.05 * sin(t * 4)) * cam.zoom;
  if (sy < -4 * size) return;                                       // in a close-up it stays out of the picture
  const r = 1, g = mix(0.84, 1, flash), b = mix(0.3, 1, flash);
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + 0.1 * sin(t * 0.7);
    if (sin(a) < -0.3) continue;                                    // no ray points down, into the tree
    const reach = size * (3 + 0.9 * sin(t * 3 + k * 1.3)) * (k % 2 ? 0.6 : 1) * (1 + 1.6 * flash);
    for (let d = size * 1.1; d < reach; d += 0.5) {
      const v = (0.16 + 0.5 * (1 - d / reach)) * (0.6 + 0.4 * flash + 0.2 * sin(t * 9 + d));
      ink(round(sx + cos(a) * d), round(sy - sin(a) * d * cam.ar), 0, '-/|\\'[round(a / (PI / 4)) & 3], r * v, g * v, b * v);
    }
  }
  const x0 = round(sx), y0 = round(sy), span = ceil(size) + 1, tall = ceil(size * cam.ar) + 1, fifth = TAU / 5;
  for (let dy = max(-tall, -y0); dy <= min(tall, rows - 1 - y0); dy++) {
    for (let dx = max(-span, -x0); dx <= min(span, cols - 1 - x0); dx++) {
      let cover = 0;
      for (let q = 0; q < 9; q++) {                                 // 3×3 samples per cell: the star's tips don't get lost
        const x = (dx + (q % 3 - 1) / 3) / size, y = -(dy + (floor(q / 3) - 1) / 3) / cam.ar / size, d = dist(x, y);
        if (d > 1.01) continue;
        // angle measured from the nearest tip: the edge is the straight line from the tip to the valley
        const off = abs(((atan2(x, y) + fifth / 2) % fifth + fifth) % fifth - fifth / 2);
        if (d < 0.27 / (0.27 * cos(off) + 0.628 * sin(off))) cover++;
      }
      if (cover < 2) continue;
      const heart = dist(dx, dy / cam.ar) < size * 0.42;
      ink(x0 + dx, y0 + dy, 0, cover < 5 ? '*' : heart ? '@' : '#', r, g, b, 1.4 + 2 * flash);
    }
  }
}

// ── resolve: from each cell's brightness to a letter of its family
const glyphs = { ink: new Float32Array(128), tone: new Uint8Array(16), shape: new Uint8Array(4 ** 6) };
function shapeOf(sub, o) {                   // flat cell → letter by density; with an edge inside → letter by shape
  let lo = 1, hi = 0, mean = 0, key = 0;
  for (let q = 0; q < 6; q++) { lo = min(lo, sub[o + q]); hi = max(hi, sub[o + q]); mean += sub[o + q] / 6; }
  if (hi - lo < 0.24) return glyphs.tone[min(15, floor(mean * 16))];
  for (let q = 5; q >= 0; q--) key = key * 4 + min(3, floor(clamp(mean + (sub[o + q] - mean) * 2) * 4));
  return glyphs.shape[key];
}
function resolve() {
  const { cols, n, kind, ch, lum, jit, out, r, g, b, sub } = grid;
  // spotlight: during the portrait take, everything around it dims
  const m = medals[shot.k], dim = m ? 0.8 * ease(cam.a) : 0;
  const [fx, fy, fz] = m ? project(m.c[0], m.c[1], m.c[2]) : S, reach = m ? m.rad * cam.f / fz : 1;
  for (let j = 0, o = 0; j < n; j++, o += 4) {
    const k = kind[j];
    if (!k || k === GLYPH && ch[j] === 32) { out[o + 3] = 0; continue; }   // the sky, or the picture itself
    let code = 32, fade = 255, paper = 0;
    if (k === GLYPH) code = ch[j];
    else if (k === PHOTO) { code = shapeOf(sub, j * 6); paper = ch[j]; }
    else if (k) {
      const ramp = CODES[k];
      code = ramp[clamp(floor((lum[j] + (jit[j] - 0.5) * 0.2) * ramp.length), 0, ramp.length - 1)];
    }
    if (dim && k !== PHOTO) {
      fade *= 1 - dim * ease(clamp((dist(j % cols + 0.5 - fx, (floor(j / cols) + 0.5 - fy) / cam.ar) / reach - 1) / 0.5));
    }
    out[o] = min(255, r[j] * fade); out[o + 1] = min(255, g[j] * fade); out[o + 2] = min(255, b[j] * fade);
    out[o + 3] = code - 32 + paper;
  }
}

// ── halo: each cell's ink, blurred, is added underneath as a glow. It is so soft that the work is shared between two frames
function halo() {
  const { cols, rows, n, out, glow, fa, fb, fc, halo: soft, mark } = grid, fresh = !view.lit;
  view.odd = !view.odd; view.lit = true;
  if (view.odd || fresh) {                                          // in one of them, the short glow…
    for (let j = 0; j < n; j++) {
      const a = out[j * 4 + 3], k = glyphs.ink[a & 127] * (a > 127 ? 0.35 : 1 + 2 * glow[j]);   // a photo barely radiates
      fa[j * 3] = out[j * 4] * k; fa[j * 3 + 1] = out[j * 4 + 1] * k; fa[j * 3 + 2] = out[j * 4 + 2] * k;
    }
    soften(fa, fb, cols, rows, 1, 1); soften(fb, fa, cols, rows, 1, 1);
  }
  if (!view.odd || fresh) { soften(fa, fb, cols, rows, 4, 3); soften(fb, fc, cols, rows, 4, 3); }   // …and in the other, a wide, faint one
  for (let j = 0, i = 0, o = 0; j < n; j++, i += 3, o += 4) {
    soft[o] = min(255, (fa[i] + fc[i]) * 0.5); soft[o + 1] = min(255, (fa[i + 1] + fc[i + 1]) * 0.5); soft[o + 2] = min(255, (fa[i + 2] + fc[i + 2]) * 0.5);
    soft[o + 3] = mark[j] * 32;                                     // and along with it travels which medallion each cell belongs to
  }
}
function soften(src, dst, cols, rows, rx, ry) {   // box average with a sliding window: rows, then columns
  const wide = cols * 3, tmp = soften.tmp && soften.tmp.length === src.length ? soften.tmp : (soften.tmp = new Float32Array(src.length));
  const sum = soften.sum && soften.sum.length === wide ? soften.sum : (soften.sum = new Float32Array(wide));
  const nx = 1 / (2 * rx + 1), ny = 1 / (2 * ry + 1), step = rx * 3;
  for (let y = 0; y < rows; y++) for (let c = 0; c < 3; c++) {
    const a = y * wide + c, z = a + wide - 3;
    let add = src[a] * (rx + 1);
    for (let i = 1; i <= rx; i++) add += src[min(z, a + i * 3)];
    for (let i = a; i <= z; i += 3) {
      tmp[i] = add * nx;
      add += src[min(z, i + step + 3)] - src[max(a, i - step)];
    }
  }
  for (let i = 0; i < wide; i++) {
    sum[i] = tmp[i] * (ry + 1);
    for (let y = 1; y <= ry; y++) sum[i] += tmp[min(rows - 1, y) * wide + i];
  }
  for (let y = 0; y < rows; y++) {                                  // all the columns at once, row after row: the memory likes it better
    const at = y * wide, down = min(rows - 1, y + ry + 1) * wide, up = max(0, y - ry) * wide;
    for (let i = 0; i < wide; i++) { dst[at + i] = sum[i] * ny; sum[i] += tmp[down + i] - tmp[up + i]; }
  }
}

// ── atlas: the 128 signs drawn once; from it comes how much ink each one has, and its shape
const FONT = '"JetBrains Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
function makeAtlas(cw, ch) {
  const cv = document.createElement('canvas');
  cv.width = cw * 16; cv.height = ch * 8;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#fff'; g.font = `700 ${cw / 0.6}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let i = 0; i < 128; i++) {
    const x = (i % 16) * cw, y = (i >> 4) * ch, sign = i < 95 ? String.fromCharCode(32 + i) : EXTRA[i - 95];
    g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip();
    g.translate(x + cw / 2, y + ch * 0.86);
    if (i >= 95 && sign !== sign.toLowerCase()) g.scale(1, 0.82);  // Ñ, Á…: squashed a little so the accent fits
    g.fillText(sign, 0, 0);
    g.restore();
  }
  // total ink of each letter and how it spreads over 2×3 blocks (for the photos)
  const px = g.getImageData(0, 0, cv.width, cv.height).data, sig = new Float32Array(128 * 6);
  let densest = 0, block = 0;
  for (let i = 0; i < 128; i++) {
    const x0 = (i % 16) * cw, y0 = (i >> 4) * ch;
    let total = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const v = px[((y0 + y) * cv.width + x0 + x) * 4] / 255;
      total += v; sig[i * 6 + min(2, floor(y * 3 / ch)) * 2 + min(1, floor(x * 2 / cw))] += v;
    }
    glyphs.ink[i] = total / (cw * ch);
    densest = max(densest, glyphs.ink[i]);
    for (let q = 0; q < 6; q++) block = max(block, sig[i * 6 + q] /= cw * ch / 6);
  }
  for (let i = 0; i < 128; i++) glyphs.ink[i] /= densest;
  // tone ramp: 16 even steps of ink, using letters without descenders
  const pool = Array.from(" .':-~=+*cxoaeXO0%#W@", c => c.charCodeAt(0));
  for (let level = 0; level < 16; level++) {
    glyphs.tone[level] = pool.reduce((best, code) =>
      abs(glyphs.ink[code - 32] - level / 15) < abs(glyphs.ink[best - 32] - level / 15) ? code : best);
  }
  // table: for every combination of 6 samples (4 levels each), the sign with the closest shape
  const edges = Array.from(" .:-=+*xoaXO0%#W@/\\|_^'\"()[]<>!", c => c.charCodeAt(0) - 32);
  for (let key = 0; key < 4096; key++) {
    let best = 0, least = 1e9;
    for (const i of edges) {
      let err = 0, bias = 0;
      for (let q = 0, k = key; q < 6; q++, k >>= 2) {
        const miss = sig[i * 6 + q] / (block * 0.86) - (k & 3) / 3;
        err += miss * miss; bias += miss;
      }
      err += bias * bias * 0.25;                                    // and it should weigh the same overall, too
      if (err < least) { least = err; best = i; }
    }
    glyphs.shape[key] = best + 32;
  }
  return cv;
}

// ── screen: each pixel looks at its cell, finds its letter in the atlas and tints it
const view = { gl: null, cw: 0, ch: 0, dpr: 1, fade: 1, rounds: ROUNDS, odd: false, lit: false };
const FRAG = `precision highp float;
uniform sampler2D cells, halo, atlas;
uniform vec2 res, cell, count;
uniform float fade;
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 id = floor(p / cell), at = p - id * cell;
  vec4 c = texture2D(cells, (id + 0.5) / count);
  float code = floor(c.a * 255.0 + 0.5), paper = step(128.0, code);   // from 128 up: photo cell
  code -= 128.0 * paper;
  vec2 slot = vec2(mod(code, 16.0), floor(code / 16.0));
  float ink = texture2D(atlas, (slot * cell + at) / (cell * vec2(16.0, 8.0))).r;
  vec3 glow = texture2D(halo, p / res).rgb * (1.0 - paper);            // the glow doesn't fall on the photo: it would wash it out
  vec2 q = p / res - 0.5;
  vec3 col = c.rgb * mix(ink * 1.12, ${PAPER.toFixed(2)} + ${(1 - PAPER).toFixed(2)} * ink, paper) + glow * 0.42 + vec3(0.018, 0.024, 0.042);
  gl_FragColor = vec4(col * fade * (1.0 - 0.55 * dot(q, q)), 1.0);
}`;
// ── lens: the real photo. Letters are far too coarse for a face, so here every pixel of the screen reads the picture itself
const LENS = `precision highp float;
uniform sampler2D cells, halo, atlas, photo;
uniform vec2 res, cell, count, at;
uniform vec4 inv, look;                                                // look: which medallion, how much is picture already, the rim, a passing gleam
uniform float fade;
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), id = floor(p / cell), spot = (id + 0.5) / count;
  vec2 q = (p - at) / cell, d = vec2(dot(inv.xy, q), dot(inv.zw, q));  // from the screen to the disc: 1.0 is the edge of the photo
  float r = length(d);
  vec2 n = d / max(r, 0.0001);
  float px = length((n.x * inv.xy + n.y * inv.zw) / cell);             // how much of the disc fits in one pixel: smooth edges
  vec3 pic = texture2D(photo, vec2(0.5 + 0.5 * d.x, 0.5 - 0.5 * d.y), -0.5).rgb;
  vec4 c = texture2D(cells, spot);
  float mark = floor(texture2D(halo, spot).a * 255.0 / 32.0 + 0.5), flake = step(4.5, mark);
  float mine = 1.0 - step(0.5, abs(mark - 4.0 * flake - look.x));
  // the letters give way to the picture along a diagonal, each cell in its own time
  float along = (d.x - d.y) * 0.7071, edge = mix(-1.45, 1.45, look.y);
  float dice = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
  float real = smoothstep(along - 0.08, along + 0.08, edge + (dice - 0.5) * 0.5);
  float gleam = 0.5 * exp(-(along - edge) * (along - edge) / 0.02) + 0.16 * exp(-(along - look.w) * (along - look.w) / 0.016);
  pic = pic * (1.0 - 0.3 * smoothstep(0.86, 1.0, r)) + gleam;
  float inside = clamp((1.0 - r) / px + 0.5, 0.0, 1.0), whole = clamp((1.0 + look.z - r) / px + 0.5, 0.0, 1.0);
  float bevel = 1.0 - abs((r - 1.0) / look.z * 2.0 - 1.0);
  vec3 gold = vec3(1.0, 0.79, 0.3) * (0.62 + 0.24 * sin(atan(d.y, d.x) * 2.0 - 0.9) + 0.42 * clamp(bevel, 0.0, 1.0));
  // whatever floats by in front is still a letter
  float code = floor(c.a * 255.0 + 0.5);
  float ink = flake * texture2D(atlas, (vec2(mod(code, 16.0), floor(code / 16.0)) * cell + p - id * cell) / (cell * vec2(16.0, 8.0))).r;
  vec3 col = mix(mix(gold, pic, inside), c.rgb, ink);
  float alpha = mine * mix(whole, real, inside);
  gl_FragColor = vec4(col * fade * alpha, alpha);
}`;
function program(gl, frag, names) {
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram(), at = {};
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog) || 'shader');
  gl.useProgram(prog);
  for (const name of names) at[name] = gl.getUniformLocation(prog, name);
  ['cells', 'halo', 'atlas', 'photo'].forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(prog, name), unit));
  return { prog, at };
}
function setupGL(canvas) {
  const gl = view.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  view.text = program(gl, FRAG, ['res', 'cell', 'count', 'fade']);
  view.lens = program(gl, LENS, ['res', 'cell', 'count', 'fade', 'at', 'inv', 'look']);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle that covers everything
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  ['cells', 'halo', 'atlas'].forEach((name, unit) => texture(gl, unit, name === 'halo' ? gl.LINEAR : gl.NEAREST));
  for (const one of photos) one.tex = null;                         // after coming back from the background they are uploaded again
  return true;
}
function texture(gl, unit, smooth) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}
function picture(gl, one) {                  // the photo as the screen will read it: whole, and halved again and again for when it is far away
  if (one.tex) return gl.bindTexture(gl.TEXTURE_2D, one.tex);
  one.tex = texture(gl, 3, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, square(one.img, PIC));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}
function resize(canvas, width, height, foot, dpr) {   // whole cells in real pixels: crisp letters. foot: what the words take up at the bottom
  const gl = view.gl;
  const side = min(width, height * 1.15);                           // on a wide screen, the height is what counts
  const cw = max(5, round(side * dpr / clamp(round(side / (width < height ? 4.6 : 4)), 64, 120))), ch = round(cw * 14 / 9);   // upright, the tree is big: so are its letters
  const cols = floor(width * dpr / cw), rows = floor(height * dpr / ch);
  canvas.width = cols * cw; canvas.height = rows * ch;
  canvas.style.width = canvas.width / dpr + 'px'; canvas.style.height = canvas.height / dpr + 'px';
  Object.assign(view, { cw, ch, dpr, lit: false });
  allocGrid(cols, rows);
  // framing: the branches fill the width (the gifts may peek out at the sides), and top to bottom it runs from the star to the words
  cam.ar = cw / ch; cam.cx = cols / 2;
  const top = 2.5, room = rows - top - foot * dpr / ch, unit = min(0.97 * cols / 2.3, room / (3.12 * cam.ar));   // unit: columns per world unit
  cam.f1 = cam.D * unit;
  cam.home = top + 1.34 * unit * cam.ar + 0.5 * (room - 3.12 * unit * cam.ar);   // the row where the tree's center lands
  cam.mid = top + 0.5 * room;                                                    // and the one for the photos, which get all the room there is
  cam.close = 0.5 * min(0.955 * cols, 0.98 * room / cam.ar) * cam.D / cam.f1;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.activeTexture(gl.TEXTURE2);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlas(cw, ch));
  for (const unit of [0, 1]) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  for (const { prog, at } of [view.text, view.lens]) {
    gl.useProgram(prog);
    gl.uniform2f(at.res, canvas.width, canvas.height); gl.uniform2f(at.cell, cw, ch); gl.uniform2f(at.count, cols, rows);
  }
}
function draw(t) {
  const gl = view.gl, { cols, rows } = grid, { cw, ch, text, lens } = view, W = cols * cw, H = rows * ch;
  gl.activeTexture(gl.TEXTURE0);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, grid.out);
  gl.activeTexture(gl.TEXTURE1);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, grid.halo);
  gl.useProgram(text.prog);
  gl.uniform1f(text.at.fade, view.fade);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // the photos go on top, each one only where its medallion is
  gl.useProgram(lens.prog); gl.uniform1f(lens.at.fade, view.fade);
  gl.activeTexture(gl.TEXTURE3); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST);
  medals.forEach((m, k) => {
    if (!m.seen) return;
    const x0 = max(0, floor((m.sx - m.ex) * cw)), x1 = min(W, ceil((m.sx + m.ex) * cw));
    const y0 = max(0, floor((m.sy - m.ey) * ch)), y1 = min(H, ceil((m.sy + m.ey) * ch));
    if (x1 <= x0 || y1 <= y0) return;
    const sweep = (t + k * 2.4) % 7 / 1.2, rim = max(0.024, 0.8 / m.size);
    picture(gl, photos[k]);
    gl.scissor(x0, H - y1, x1 - x0, y1 - y0);
    gl.uniform2f(lens.at.at, m.sx * cw, m.sy * ch);
    gl.uniform4f(lens.at.inv, m.inv[0], m.inv[1], m.inv[2], m.inv[3]);
    gl.uniform4f(lens.at.look, k + 1, m.real, rim, m.real === 1 && sweep < 1 ? mix(-1.6, 1.6, sweep) : 9);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
}

function warmUp() {                          // while the present is still closed, the photos go up to the graphics card: later that would be a stutter
  const { gl, lens } = view;
  gl.useProgram(lens.prog); gl.uniform4f(lens.at.look, 99, 0, 0.03, 9);                // medallion 99 doesn't exist: nothing gets painted
  gl.activeTexture(gl.TEXTURE3); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 8, 8);
  for (const one of photos) { picture(gl, one); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
}

// ── one frame: aim the camera, fill the grid and paint it
function frame(t, dt) {
  aim(t, dt);
  wipe();
  medals.forEach((m, k) => medal(m, k, t));                         // first of all: whatever they cover is never worked out
  floorPlane(t);
  core(t);
  splat(t);
  shade(t);
  snowfall(t, dt);
  hearts(t);
  star(t);
  resolve();
  halo();
  draw(t);
}
