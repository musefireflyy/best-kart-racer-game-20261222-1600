// track.js — the Lantern Bay circuit: a closed spline, its racing line,
// item-box rows, boost pads, a dirt shortcut, and shoreline decoration.
// Everything is generated from fixed data, so every load is the same track.

export const TRACK_WIDTH = 168;          // asphalt width in world units
export const TOTAL_LAPS = 3;

// Control points of the closed loop (world units, y down). The start/finish
// straight is the long southern run; the bay (water) sits to the south-west,
// the lantern village inside the northern hairpin.
const CONTROL = [
  [0, 900], [700, 900], [1250, 820], [1550, 520], [1420, 120],
  [1650, -260], [1450, -640], [980, -560], [760, -880], [300, -820],
  [120, -430], [-260, -520], [-620, -820], [-980, -560], [-900, -120],
  [-1180, 260], [-900, 640], [-430, 780],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline into evenly indexed points with tangent + normal.
export function buildTrack(samplesPerSpan = 42) {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < samplesPerSpan; s++) {
      pts.push(catmullRom(p0, p1, p2, p3, s / samplesPerSpan));
    }
  }
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, index: i };
  });
  // Cumulative arc length, for progress / lap maths.
  let dist = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.dist = dist;
    dist += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length: dist, count: samples.length };
}

export const track = buildTrack();

// The start line sits partway along the southern straight (not on the bend
// at spline point 0), so the whole grid lines up on flat asphalt.
export const START_U = 0.041;

// Point on the centre line at fractional progress u in [0,1), offset laterally.
// u = 0 is the start/finish line.
export function pointAt(u, lateral = 0) {
  const f = (((u + START_U) % 1 + 1) % 1) * track.count;
  const i = Math.floor(f) % track.count;
  const j = (i + 1) % track.count;
  const t = f - Math.floor(f);
  const a = track.samples[i], b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * t + a.nx * lateral,
    y: a.y + (b.y - a.y) * t + a.ny * lateral,
    angle: Math.atan2(a.ty, a.tx),
    index: i,
  };
}

// Nearest centre-line sample to (x,y), searching around a hint index so the
// player can cut a corner without the progress snapping across the infield.
export function nearestOnTrack(x, y, hintIndex) {
  const N = track.count;
  let best = null, bestD2 = Infinity;
  const span = 90;
  for (let k = -span; k <= span; k++) {
    const s = track.samples[((hintIndex + k) % N + N) % N];
    const dx = x - s.x, dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = s; }
  }
  const lateral = (x - best.x) * best.nx + (y - best.y) * best.ny;
  return { sample: best, lateral, distance: Math.sqrt(bestD2) };
}

// Item-box rows: four glowing crates across the road at these progress marks.
export const ITEM_ROWS = [0.10, 0.34, 0.58, 0.82];
export function itemBoxPositions() {
  const boxes = [];
  for (const u of ITEM_ROWS) {
    for (const lat of [-54, -18, 18, 54]) {
      const p = pointAt(u, lat);
      boxes.push({ x: p.x, y: p.y, u, lateral: lat, taken: 0 });
    }
  }
  return boxes;
}

// Boost pads: chevron strips on the racing line, two on the straights and
// one rewarding the brave line through the northern hairpin.
export const BOOST_PADS = [
  { u: 0.045, lateral: 0 }, { u: 0.46, lateral: -20 }, { u: 0.71, lateral: 24 },
];

// The dirt shortcut: a sandy chord cutting the south-west loop. It is slower
// per metre than asphalt but much shorter — find it by trying (criterion 2).
export const SHORTCUT = { fromU: 0.865, toU: 0.955, width: 92 };
export function shortcutEnds() {
  return { a: pointAt(SHORTCUT.fromU, 0), b: pointAt(SHORTCUT.toU, 0) };
}
export function distanceToShortcut(x, y) {
  const { a, b } = shortcutEnds();
  const vx = b.x - a.x, vy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
}

// Deterministic decoration: lanterns line the straights, pines and village
// houses fill the infield, buoys dot the bay. Seeded so screenshots match.
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export function buildDecoration() {
  const rnd = seeded(20261223);
  const deco = [];
  // Lanterns just outside both kerbs, every few samples.
  for (let i = 0; i < track.count; i += 14) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      deco.push({
        kind: 'lantern',
        x: s.x + s.nx * side * (TRACK_WIDTH / 2 + 26),
        y: s.y + s.ny * side * (TRACK_WIDTH / 2 + 26),
        hue: [18, 42, 350, 200][Math.floor(rnd() * 4)],
      });
    }
  }
  // Trees and houses scattered in the infield, kept clear of the asphalt.
  let placed = 0, guard = 0;
  while (placed < 150 && guard++ < 4000) {
    const x = -1300 + rnd() * 3100, y = -1050 + rnd() * 2150;
    let clear = true;
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      if (Math.hypot(x - s.x, y - s.y) < TRACK_WIDTH / 2 + 70) { clear = false; break; }
    }
    if (!clear || distanceToShortcut(x, y) < 90) continue;
    const roll = rnd();
    deco.push({
      kind: roll < 0.72 ? 'pine' : roll < 0.9 ? 'house' : 'rock',
      x, y, scale: 0.8 + rnd() * 0.7, hue: Math.floor(rnd() * 360),
    });
    placed++;
  }
  // Grandstand + start gantry live at the start line (u = 0).
  const start = pointAt(0, 0);
  deco.push({ kind: 'gantry', x: start.x, y: start.y, angle: start.angle });
  const stand = pointAt(0.012, TRACK_WIDTH / 2 + 120);
  deco.push({ kind: 'grandstand', x: stand.x, y: stand.y, angle: stand.angle });
  return deco;
}
export const decoration = buildDecoration();

// World bounds, for the minimap.
export const BOUNDS = (() => {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of track.samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { minX: minX - 160, minY: minY - 160, maxX: maxX + 160, maxY: maxY + 160 };
})();
