// karts.js — the eight racers: identities, grid slots, AI driving lines,
// rubber-banding, and the shared kart physics constants.
import { pointAt, track, TRACK_WIDTH } from './track.js';

export const RACERS = [
  { name: 'YOU',    driver: 'You',    color: '#ffe93f', trim: '#e4572e', helmet: '#fff3d6' },
  { name: 'MILO',   driver: 'Milo',   color: '#3fa7ff', trim: '#155e9c', helmet: '#dff2ff' },
  { name: 'PIPPA',  driver: 'Pippa',  color: '#ff5d8f', trim: '#b51f57', helmet: '#ffe3ee' },
  { name: 'JUNIPER',driver: 'Juniper',color: '#37c978', trim: '#177245', helmet: '#e2ffef' },
  { name: 'OTTO',   driver: 'Otto',   color: '#9b6bff', trim: '#5b34b8', helmet: '#eee6ff' },
  { name: 'SABLE',  driver: 'Sable',  color: '#ff8a3d', trim: '#b84d12', helmet: '#ffead9' },
  { name: 'WREN',   driver: 'Wren',   color: '#2fd4c4', trim: '#0f7a70', helmet: '#dcfffa' },
  { name: 'BRAM',   driver: 'Bram',   color: '#f2f2f2', trim: '#c22f2f', helmet: '#ffffff' },
];

// Player starts 4th on the grid: two rows ahead to chase, a pack behind.
export const PLAYER_GRID_SLOT = 3;

export const PHYSICS = {
  maxSpeed: 430,        // world units / second on asphalt
  reverseSpeed: 130,
  accel: 330,
  brake: 520,
  grip: 7.5,            // lateral velocity kill rate (1/s)
  driftGrip: 2.1,       // much looser while drifting
  steerRate: 2.55,      // rad/s at full lock, scaled by speed
  offroadFactor: 0.46,  // grass / sand top-speed factor
  boostSpeed: 610,
  boostTime: 1.15,
};

// Build the starting grid: two columns behind the start line (u wraps to
// just before 1), staggered like a real kart grid.
export function makeGrid() {
  const order = [1, 2, 4, 0, 5, 6, 7, 3]; // racer indices by slot; player 4th
  return order.map((racerIdx, slot) => {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -38 : 38;
    const back = 46 + row * 62;
    const u = 1 - back / track.length; // grid slots sit `back` metres behind the line
    const p = pointAt(u, col);
    return {
      racer: RACERS[racerIdx],
      isPlayer: racerIdx === 0,
      slot,
      x: p.x, y: p.y, angle: p.angle,
      vx: 0, vy: 0, speed: 0,
      u, lateral: col, trackIndex: p.index,
      progress: -back,       // metres of race progress; start line = 0
      lap: 1, finished: false, finishTime: 0,
      item: null, shield: 0, boost: 0, spin: 0, drift: 0, driftCharge: 0,
      // AI personality: base pace, preferred line offset, wobble phase.
      pace: 0.835 + ((racerIdx * 37) % 10) * 0.0095,
      lineOffset: [-30, 26, -14, 0, 34, -38, 12, -22][racerIdx],
      wobble: racerIdx * 1.7,
      itemTimer: 4 + racerIdx * 2.3,
    };
  });
}

// AI target speed with gentle rubber-banding: karts far behind the player
// find a little pace, karts far ahead ease off, so the pack stays a race.
export function aiTargetSpeed(kart, playerProgress, trackLength) {
  const gap = (kart.progress - playerProgress) / trackLength; // in laps
  const rubber = Math.max(-0.055, Math.min(0.075, -gap * 0.55));
  return PHYSICS.maxSpeed * (kart.pace + rubber);
}

// Where an AI kart wants to be laterally: its preferred line, drifting
// toward item boxes when empty-handed, and dodging a slick just ahead.
export function aiDesiredLateral(kart, time, hazards) {
  let lat = kart.lineOffset + Math.sin(time * 0.45 + kart.wobble) * 16;
  if (!kart.item) {
    const rows = [0.10, 0.34, 0.58, 0.82];
    for (const u of rows) {
      let du = u - kart.u; if (du < -0.5) du += 1; if (du > 0.5) du -= 1;
      if (du > 0.004 && du < 0.045) { lat = [-54, -18, 18, 54][kart.slot % 4]; break; }
    }
  }
  for (const h of hazards) {
    const dx = h.x - kart.x, dy = h.y - kart.y;
    if (dx * dx + dy * dy < 130 * 130) lat += (kart.lateral >= h.lateral ? 44 : -44);
  }
  const lim = TRACK_WIDTH / 2 - 30;
  return Math.max(-lim, Math.min(lim, lat));
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || n + 'th';
}
export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + s.toFixed(2).padStart(5, '0');
}
