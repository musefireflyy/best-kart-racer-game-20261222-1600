// main.js — Lantern Bay Kart Grand Prix game loop: input (keyboard + mouse),
// player drift physics, AI racers, items, laps, positions, camera, and the
// deterministic ?shot= poses the screenshots are taken from.
import { track, pointAt, nearestOnTrack, itemBoxPositions, BOOST_PADS, TRACK_WIDTH, TOTAL_LAPS, distanceToShortcut, SHORTCUT } from './track.js';
import { makeGrid, PHYSICS, aiTargetSpeed, aiDesiredLateral, ordinal } from './karts.js';
import { ITEMS, rollItem, makeHazard, hazardHit } from './items.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { ensureAudio, setEngine, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const L = track.length;

const g = {
  state: 'grid', time: 0, raceTime: 0, countdown: 0, paused: false,
  karts: [], player: null, boxes: [], hazards: [], particles: [],
  camera: { x: 0, y: 900, zoom: 0.72 },
  banner: null, bestLap: 0, lapStart: 0, playerPosition: 4,
  standings: [], wrongWay: false, muted: false, stall: 0,
};
const keys = new Set();
const mouse = { down: false, x: VIEW_W / 2, y: VIEW_H / 2 };
let lastBeep = 99, throttleHeldAt = -1;

function resetRace() {
  g.karts = makeGrid();
  g.player = g.karts.find((k) => k.isPlayer);
  g.boxes = itemBoxPositions();
  g.hazards = []; g.particles = [];
  g.raceTime = 0; g.bestLap = 0; g.lapStart = 0; g.banner = null;
  g.stall = 0; g.wrongWay = false;
  for (const kart of g.karts) {
    kart.comet = 0; kart.spinAngle = 0; kart.padCooldown = 0;
    kart.prevSampleDist = track.samples[kart.trackIndex].dist;
  }
  updateStandings();
  snapCameraToGrid();
}
function snapCameraToGrid() {
  const p = pointAt(0.996, 0);
  g.camera.x = p.x; g.camera.y = p.y - 30; g.camera.zoom = 0.74;
}
function banner(text, item = null, color = '#ffd94d', seconds = 2.2) {
  g.banner = { text, item, color, until: g.time + seconds };
}
function updateStandings() {
  g.standings = [...g.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  g.playerPosition = g.standings.indexOf(g.player) + 1;
}

// ---- items -----------------------------------------------------------------
function useItem(kart) {
  if (!kart.item || kart.spin > 0) return;
  const id = kart.item; kart.item = null;
  if (id === 'ember') { kart.boost = Math.max(kart.boost, PHYSICS.boostTime); if (kart.isPlayer) sfx.boost(); }
  if (id === 'comet') { kart.comet = 3.2; kart.boost = Math.max(kart.boost, 3.2); if (kart.isPlayer) sfx.boost(); }
  if (id === 'bubble') { kart.shield = 9; if (kart.isPlayer) sfx.shield(); }
  if (id === 'cracker') {
    const back = 44;
    g.hazards.push(makeHazard(
      kart.x - Math.cos(kart.angle) * back,
      kart.y - Math.sin(kart.angle) * back, kart.lateral, kart));
    if (kart.isPlayer) sfx.pop();
  }
  if (kart.isPlayer) banner(ITEMS[id].name + '!', id, ITEMS[id].color, 1.4);
}
function giveItem(kart) {
  const pos = g.standings.indexOf(kart) + 1;
  kart.item = rollItem(pos);
  kart.itemTimer = 2.5 + Math.random() * 5;
  if (kart.isPlayer) {
    banner('Got ' + ITEMS[kart.item].name + '!', kart.item, ITEMS[kart.item].color, 1.8);
    sfx.pickup();
  }
  burst(kart.x, kart.y - 18, 'rgba(255,217,77,A)', 14, 90);
}
function hitKart(kart, cause) {
  if (kart.comet > 0) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    burst(kart.x, kart.y, 'rgba(120,210,255,A)', 18, 130);
    if (kart.isPlayer) { banner('Bubble Shield popped!', 'bubble', '#57c8ff'); sfx.pop(); }
    return;
  }
  kart.spin = 1.15; kart.spinAngle = 0;
  kart.speed *= 0.25; kart.vx *= 0.25; kart.vy *= 0.25; kart.boost = 0;
  burst(kart.x, kart.y, 'rgba(255,120,80,A)', 20, 150);
  if (kart.isPlayer) { banner(cause + ' — spun out!', 'cracker', '#ff8a8a'); sfx.spin(); }
}

// ---- particles ---------------------------------------------------------------
function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 24,
      life: 0.55 + Math.random() * 0.4, maxLife: 0.95,
      size: 3 + Math.random() * 5, color, grow: false,
    });
  }
}
function puff(x, y, color, size) {
  g.particles.push({
    x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
    vx: (Math.random() - 0.5) * 36, vy: (Math.random() - 0.5) * 36,
    life: 0.6, maxLife: 0.6, size, color, grow: true,
  });
}
function updateParticles(dt) {
  for (const p of g.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
}

// ---- player physics ------------------------------------------------------------
function updatePlayer(dt) {
  const p = g.player;
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  if (mouse.down) {
    // Hold the mouse: steer toward the cursor, throttle while held.
    const dx = mouse.x - VIEW_W / 2, dy = mouse.y - VIEW_H / 2;
    let diff = Math.atan2(dy, dx) - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = Math.max(-1, Math.min(1, diff * 1.9));
  }
  const throttle = up || mouse.down;
  const near = nearestOnTrack(p.x, p.y, p.trackIndex);
  p.trackIndex = near.sample.index;
  p.lateral = near.lateral;
  p.u = near.sample.dist / L;
  const onShortcut = distanceToShortcut(p.x, p.y) < SHORTCUT.width / 2 + 18;
  const offroad = Math.abs(near.lateral) > TRACK_WIDTH / 2 && !onShortcut;
  p.offroad = offroad;

  // Progress from centre-line arc length, wrapped; the shortcut's chord
  // legitimately jumps the sample forward, which is its reward.
  let delta = near.sample.dist - p.prevSampleDist;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  if (Math.abs(delta) < 900) p.progress += delta;
  p.prevSampleDist = near.sample.dist;

  const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
  let vf = p.vx * fx + p.vy * fy;
  let vl = -p.vx * fy + p.vy * fx;
  const drifting = (keys.has('shift')) && Math.abs(steer) > 0.25 && vf > 185 && p.spin <= 0;
  if (drifting) {
    if (p.drift === 0) p.drift = Math.sign(steer);
    p.driftCharge = Math.min(1.25, p.driftCharge + dt * 0.85);
    if (Math.random() < 0.75) puff(p.x - fx * 22, p.y - fy * 22, 'rgba(240,240,245,A)', 8);
    if (Math.random() < 0.22) sfx.drift();
  } else if (p.drift !== 0) {
    // Releasing the drift pays out the mini-boost it charged.
    if (p.driftCharge >= 0.5) {
      p.boost = Math.max(p.boost, p.driftCharge >= 1 ? 1.25 : 0.65);
      banner(p.driftCharge >= 1 ? 'SUPER drift boost!' : 'Drift boost!', 'ember', '#ffb03a', 1.1);
      sfx.boost();
    }
    p.drift = 0; p.driftCharge = 0;
  }

  let maxSpeed = PHYSICS.maxSpeed;
  if (offroad) maxSpeed *= PHYSICS.offroadFactor;
  if (onShortcut && Math.abs(near.lateral) > TRACK_WIDTH / 2) maxSpeed *= 0.72;
  if (p.boost > 0 || p.comet > 0) maxSpeed = PHYSICS.boostSpeed;

  if (p.spin > 0) {
    p.spinAngle += dt * 11;
    vf *= Math.max(0, 1 - dt * 2.4);
  } else {
    if (g.stall > 0) { g.stall -= dt; }
    else if (throttle) vf += PHYSICS.accel * dt * (vf < maxSpeed ? 1 : 0);
    if (down) vf -= (vf > 12 ? PHYSICS.brake : PHYSICS.accel * 0.55) * dt;
    vf = Math.max(-PHYSICS.reverseSpeed, Math.min(maxSpeed + 60, vf));
    if (!throttle && !down) vf *= Math.max(0, 1 - dt * 0.55);
    if (vf > maxSpeed) vf = Math.max(maxSpeed, vf - dt * 260);
    if (offroad && Math.abs(vf) > 90 && Math.random() < 0.5) {
      puff(p.x, p.y + 12, 'rgba(150,190,110,A)', 7);
    }
    const steerAuthority = Math.min(1, Math.abs(vf) / 150) * (vf < 0 ? -1 : 1);
    p.angle += steer * PHYSICS.steerRate * (drifting ? 1.45 : 1) * steerAuthority * dt;
  }
  const grip = drifting ? PHYSICS.driftGrip : PHYSICS.grip;
  vl *= Math.exp(-grip * dt);
  p.vx = fx * vf - fy * vl;
  p.vy = fy * vf + fx * vl;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.speed = vf;
  // Wrong-way: heading against the tangent while moving.
  const dot = fx * near.sample.tx + fy * near.sample.ty;
  g.wrongWay = dot < -0.45 && vf > 70;
  checkPickupsAndPads(p, dt);
  checkLap(p);
}

// ---- AI racers -------------------------------------------------------------------
function updateAI(kart, dt) {
  if (kart.finished) { kart.speed = Math.max(0, kart.speed - dt * 160); }
  else if (kart.spin > 0) {
    kart.spinAngle += dt * 11;
    kart.speed = Math.max(0, kart.speed - dt * 420);
  } else {
    const target = aiTargetSpeed(kart, g.player.progress, L) *
      (kart.boost > 0 || kart.comet > 0 ? 1.38 : 1);
    const rate = kart.speed < target ? 215 : 330;
    kart.speed += Math.max(-rate * dt, Math.min(rate * dt, target - kart.speed));
    const desired = aiDesiredLateral(kart, g.time, g.hazards);
    kart.lateral += Math.max(-95 * dt, Math.min(95 * dt, desired - kart.lateral));
    // Occasional drift smoke on the fast corners sells the pace.
    if (kart.speed > 380 && Math.random() < 0.12) puff(kart.x, kart.y + 10, 'rgba(240,240,245,A)', 6);
  }
  kart.progress += kart.speed * dt;
  kart.u = ((kart.progress / L) % 1 + 1) % 1;
  const pos = pointAt(kart.u, kart.lateral);
  const prevX = kart.x, prevY = kart.y;
  kart.x = pos.x; kart.y = pos.y;
  kart.angle = pos.angle + Math.atan2(kart.lateral - (kart.prevLateral ?? kart.lateral), Math.max(30, kart.speed * dt)) * 0.35;
  kart.prevLateral = kart.lateral;
  kart.vx = dt > 0 ? (kart.x - prevX) / dt : 0;
  kart.vy = dt > 0 ? (kart.y - prevY) / dt : 0;
  kart.trackIndex = pos.index;
  if (kart.item) {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(kart);
  }
  checkPickupsAndPads(kart, dt);
  checkLap(kart);
}

// ---- shared race logic -------------------------------------------------------------
function checkPickupsAndPads(kart, dt) {
  kart.boost = Math.max(0, kart.boost - dt);
  kart.comet = Math.max(0, (kart.comet || 0) - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.spin = Math.max(0, kart.spin - dt);
  kart.padCooldown = Math.max(0, (kart.padCooldown || 0) - dt);
  for (const box of g.boxes) {
    if (box.taken > 0) continue;
    const dx = kart.x - box.x, dy = kart.y - box.y;
    if (dx * dx + dy * dy < 36 * 36 && !kart.item && kart.spin <= 0) {
      box.taken = 6;
      giveItem(kart);
    }
  }
  if (kart.padCooldown <= 0) {
    for (const pad of BOOST_PADS) {
      const pp = pointAt(pad.u, pad.lateral);
      const dx = kart.x - pp.x, dy = kart.y - pp.y;
      if (dx * dx + dy * dy < 52 * 52) {
        kart.boost = Math.max(kart.boost, 0.95);
        kart.padCooldown = 2.5;
        if (kart.isPlayer) { banner('Boost pad!', 'ember', '#ffb03a', 1.0); sfx.boost(); }
        break;
      }
    }
  }
  for (const h of g.hazards) {
    if (hazardHit(h, kart) && kart.spin <= 0) {
      h.life = 0;
      hitKart(kart, 'Firecracker');
    }
  }
}
function checkLap(kart) {
  const lap = Math.floor(kart.progress / L) + 1;
  if (lap > kart.lap) {
    kart.lap = lap;
    if (kart.isPlayer && !kart.finished) {
      const lapTime = g.raceTime - g.lapStart;
      if (g.lapStart > 0 && lapTime > 5 && (!g.bestLap || lapTime < g.bestLap)) g.bestLap = lapTime;
      g.lapStart = g.raceTime;
      if (lap === TOTAL_LAPS) { banner('FINAL LAP!', null, '#ffd94d', 2.4); sfx.lap(); }
      else if (lap <= TOTAL_LAPS) { banner('LAP ' + lap + ' — ' + ordinal(g.playerPosition), null, '#ffffff', 2.0); sfx.lap(); }
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS * L) {
    kart.finished = true;
    kart.finishTime = g.raceTime;
    if (kart.isPlayer) {
      updateStandings();
      g.state = 'finished';
      sfx.finish();
      setEngine(0, false);
    }
  }
}
function collideKarts() {
  for (let i = 0; i < g.karts.length; i++) {
    for (let j = i + 1; j < g.karts.length; j++) {
      const a = g.karts[i], b = g.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 46 * 46 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (46 - d) / 2;
      const nx = dx / d, ny = dy / d;
      // The player is physical; AI karts nudge along their line.
      if (a.isPlayer || b.isPlayer) {
        const p = a.isPlayer ? a : b;
        const sign = a.isPlayer ? -1 : 1;
        p.x += nx * push * sign; p.y += ny * push * sign;
        const other = a.isPlayer ? b : a;
        if (p.comet > 0 && other.spin <= 0) { other.spin = 0.8; other.spinAngle = 0; other.speed *= 0.4; }
        else if (Math.abs(p.speed) > 200) { p.speed *= 0.94; sfx.bump(); }
      } else {
        a.lateral -= nx * push * 0.4; b.lateral += nx * push * 0.4;
      }
    }
  }
}

// ---- flow ---------------------------------------------------------------------------
function startCountdown() {
  resetRace();
  g.state = 'countdown';
  g.countdown = 3.6;
  lastBeep = 99; throttleHeldAt = -1;
  ensureAudio();
}
function update(dt) {
  g.time += dt;
  for (const box of g.boxes) box.taken = Math.max(0, box.taken - dt);
  for (const h of g.hazards) { h.life -= dt; h.armTime = Math.max(0, h.armTime - dt); }
  g.hazards = g.hazards.filter((h) => h.life > 0);
  updateParticles(dt);
  if (g.paused) return;

  if (g.state === 'countdown') {
    g.countdown -= dt;
    const whole = Math.ceil(g.countdown - 0.6);
    if (whole !== lastBeep && whole >= 1 && whole <= 3) { lastBeep = whole; sfx.countBeep(); }
    const throttle = keys.has('w') || keys.has('arrowup') || mouse.down;
    if (throttle && throttleHeldAt < 0) throttleHeldAt = g.countdown;
    if (!throttle) throttleHeldAt = -1;
    if (g.countdown <= 0) {
      g.state = 'racing'; g.raceTime = 0; g.lapStart = 0;
      sfx.goBeep();
      if (throttleHeldAt > 1.15) {
        g.stall = 1.1;
        banner('Stalled! Too eager on the throttle', null, '#ff8a8a', 2.0);
      } else if (throttle && throttleHeldAt >= 0 && throttleHeldAt <= 0.55) {
        g.player.boost = 1.3;
        banner('ROCKET START!', 'ember', '#ffb03a', 1.8);
        sfx.boost();
      } else {
        banner('GO!', null, '#7dffb0', 1.2);
      }
    }
    return;
  }
  if (g.state !== 'racing') return;
  g.raceTime += dt;
  updatePlayer(dt);
  for (const kart of g.karts) if (!kart.isPlayer) updateAI(kart, dt);
  collideKarts();
  updateStandings();
  setEngine(Math.min(1, Math.abs(g.player.speed) / PHYSICS.boostSpeed), g.player.boost > 0);
  // Camera: follow with lookahead, ease out a touch at boost speed.
  const p = g.player;
  const tx = p.x + p.vx * 0.32, ty = p.y + p.vy * 0.32;
  g.camera.x += (tx - g.camera.x) * Math.min(1, dt * 4.2);
  g.camera.y += (ty - g.camera.y) * Math.min(1, dt * 4.2);
  const targetZoom = p.boost > 0 || p.comet > 0 ? 0.88 : 0.96;
  g.camera.zoom += (targetZoom - g.camera.zoom) * Math.min(1, dt * 2.2);
}

// ---- input ----------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  ensureAudio();
  if (key === 'm') { g.muted = toggleMute(); return; }
  if (key === 'r') { startCountdown(); return; }
  if (key === 'enter' && (g.state === 'grid' || g.state === 'finished')) { startCountdown(); return; }
  if ((key === ' ' || key === 'e') && g.state === 'racing' && !keys.has(key)) useItem(g.player);
  keys.add(key === ' ' ? 'space' : key);
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});
function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) / rect.width * VIEW_W;
  mouse.y = (e.clientY - rect.top) / rect.height * VIEW_H;
}
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio(); canvasPoint(e); mouse.down = true;
  if (g.state === 'grid' || g.state === 'finished') startCountdown();
  else if (g.state === 'racing' && mouse.x < 290 && mouse.y > VIEW_H - 140) useItem(g.player);
});
canvas.addEventListener('pointermove', canvasPoint);
window.addEventListener('pointerup', () => { mouse.down = false; });

// ---- deterministic screenshot poses -----------------------------------------------------
function placeKart(kart, u, lateral, lap, speed) {
  const pos = pointAt(u, lateral);
  kart.x = pos.x; kart.y = pos.y; kart.angle = pos.angle;
  kart.u = u; kart.lateral = lateral; kart.trackIndex = pos.index;
  kart.progress = (lap - 1) * L + u * L;
  kart.lap = lap; kart.speed = speed;
  kart.vx = Math.cos(pos.angle) * speed; kart.vy = Math.sin(pos.angle) * speed;
  kart.prevSampleDist = track.samples[pos.index].dist;
  kart.prevLateral = lateral;
}
function applyShotPose(shot) {
  resetRace();
  g.paused = true;
  const bySlot = [...g.karts].sort((a, b) => a.slot - b.slot);
  if (shot === 'grid') {
    g.state = 'grid';
    snapCameraToGrid();
    return;
  }
  if (shot === 'race') {
    g.state = 'racing'; g.raceTime = 36.42; g.bestLap = 33.18;
    const spots = [
      [0.336, -26], [0.330, 30], [0.325, -4], [0.319, -14],
      [0.312, 34], [0.306, -40], [0.300, 8], [0.294, -24],
    ];
    bySlot.forEach((kart, i) => placeKart(kart, spots[i][0], spots[i][1], 2, 395));
    // The player (slot 3) is mid-drift with boost flames lit, item in hand.
    g.player.boost = 0.9; g.player.driftCharge = 0.82; g.player.item = 'ember';
    g.player.angle += 0.38;
    g.camera.x = g.player.x + 60; g.camera.y = g.player.y - 20; g.camera.zoom = 0.94;
    banner('LAP 2 — 4th, chasing the pack!', null, '#ffffff', 1e9);
  } else if (shot === 'item') {
    g.state = 'racing'; g.raceTime = 58.64; g.bestLap = 33.18;
    const spots = [
      [0.596, 18], [0.590, -30], [0.585, 44], [0.579, -18],
      [0.572, 30], [0.566, -44], [0.560, 6], [0.554, -20],
    ];
    bySlot.forEach((kart, i) => placeKart(kart, spots[i][0], spots[i][1], 2, 380));
    g.player.shield = 8; g.player.item = 'cracker'; g.player.boost = 0.4;
    // A rival behind has just met a firecracker: spinning, stars out.
    const victim = bySlot[4];
    victim.spin = 0.8; victim.spinAngle = 2.4; victim.speed = 90;
    g.hazards.push(makeHazard(g.player.x - 150, g.player.y + 60, -18, g.player));
    g.camera.x = g.player.x + 40; g.camera.y = g.player.y - 10; g.camera.zoom = 0.94;
    banner('Shield up — Firecracker ready!', 'bubble', '#57c8ff', 1e9);
  } else if (shot === 'finish') {
    g.state = 'finished'; g.raceTime = 96.57; g.bestLap = 30.84;
    const spots = [
      [0.986, -30], [0.991, 26], [0.978, 6], [0.004, -12],
      [0.970, -42], [0.963, 34], [0.955, -8], [0.948, 20],
    ];
    bySlot.forEach((kart, i) => placeKart(kart, spots[i][0], spots[i][1], 3, 360));
    g.player.progress = TOTAL_LAPS * L + 30;
    g.player.finished = true; g.player.finishTime = 96.57; g.player.lap = TOTAL_LAPS;
    g.player.boost = 0.6;
    const start = pointAt(0.998, 0);
    g.camera.x = start.x; g.camera.y = start.y - 24; g.camera.zoom = 0.82;
  }
  updateStandings();
  if (shot === 'race') g.playerPosition = 4;
  if (shot === 'item') g.playerPosition = 4;
}

// ---- boot + loop ---------------------------------------------------------------------------
resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) applyShotPose(shot);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Exposed for the screenshot/verification harness; harmless in play.
window.__kartGame = g;
