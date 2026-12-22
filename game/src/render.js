// render.js — all drawing: the bay circuit, karts, items, HUD, minimap,
// countdown, banners and the results podium. Pure canvas, code-drawn art.
import { track, decoration, TRACK_WIDTH, TOTAL_LAPS, BOUNDS, BOOST_PADS, pointAt, shortcutEnds } from './track.js';
import { ITEMS, drawItemIcon, roundRect, star } from './items.js';
import { ordinal, formatTime } from './karts.js';

export const VIEW_W = 1280, VIEW_H = 720;

function panel(ctx, x, y, w, h, fill = 'rgba(16,24,44,0.82)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#fff7e6', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,16,30,0.65)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function render(ctx, g) {
  const cam = g.camera;
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGround(ctx, cam, g.time);
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawShortcut(ctx);
  drawTrack(ctx, cam);
  drawStartLine(ctx);
  drawBoostPads(ctx, g.time);
  drawDecoration(ctx, cam, g.time, false);
  drawItemBoxes(ctx, g.boxes, g.time);
  drawHazards(ctx, g.hazards, g.time);
  drawParticles(ctx, g.particles);
  const sorted = [...g.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, g.time);
  drawDecoration(ctx, cam, g.time, true); // gantry banner flies over the karts
  ctx.restore();
  drawHud(ctx, g);
  if (g.state === 'grid' || g.state === 'countdown') drawTitleAndCountdown(ctx, g);
  if (g.banner && g.banner.until > g.time && g.state === 'racing') drawBanner(ctx, g.banner);
  if (g.state === 'finished') drawResults(ctx, g);
  if (g.wrongWay && g.state === 'racing') {
    text(ctx, 'WRONG WAY!', VIEW_W / 2, 150, 44, '#ff5d5d', 'center');
  }
}

function inView(cam, x, y, pad = 260) {
  const hw = VIEW_W / 2 / cam.zoom + pad, hh = VIEW_H / 2 / cam.zoom + pad;
  return Math.abs(x - cam.x) < hw && Math.abs(y - cam.y) < hh;
}

function drawGround(ctx, cam, time) {
  // Sunset grass with mown checker patches, then the bay to the south-west.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#7fb95a'); grad.addColorStop(1, '#5d9c46');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  const cell = 190;
  const x0 = Math.floor((cam.x - 900) / cell) * cell, x1 = cam.x + 900;
  const y0 = Math.floor((cam.y - 620) / cell) * cell, y1 = cam.y + 620;
  for (let x = x0; x < x1; x += cell) {
    for (let y = y0; y < y1; y += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  // The bay: sand rim, teal water, slow sparkle.
  ctx.fillStyle = '#ecd28f';
  ctx.beginPath(); ctx.ellipse(-1350, 980, 980, 620, -0.35, 0, Math.PI * 2); ctx.fill();
  const water = ctx.createRadialGradient(-1450, 900, 120, -1350, 980, 950);
  water.addColorStop(0, '#4fc3d9'); water.addColorStop(1, '#1d7fa8');
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.ellipse(-1400, 1010, 920, 565, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399, r = 180 + (i * 137) % 640;
    const x = -1400 + Math.cos(a) * r, y = 1010 + Math.sin(a) * r * 0.58;
    const w = 26 + 10 * Math.sin(time * 1.6 + i);
    ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y - 7, x + w, y); ctx.stroke();
  }
  // A second pond inside the northern loop.
  ctx.fillStyle = '#ecd28f';
  ctx.beginPath(); ctx.ellipse(560, -330, 250, 150, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#39a9c9';
  ctx.beginPath(); ctx.ellipse(560, -330, 228, 132, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function ribbon(ctx, width, styleFor) {
  const s = track.samples, N = track.count;
  for (let i = 0; i < N; i++) {
    const a = s[i], b = s[(i + 1) % N];
    const style = styleFor(i);
    if (!style) continue;
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(a.x + a.nx * width / 2, a.y + a.ny * width / 2);
    ctx.lineTo(b.x + b.nx * width / 2, b.y + b.ny * width / 2);
    ctx.lineTo(b.x - b.nx * width / 2, b.y - b.ny * width / 2);
    ctx.lineTo(a.x - a.nx * width / 2, a.y - a.ny * width / 2);
    ctx.closePath(); ctx.fill();
  }
}

function drawShortcut(ctx) {
  const { a, b } = shortcutEnds();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9a35f'; ctx.lineWidth = 104;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#dec084'; ctx.lineWidth = 88;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(146,104,52,0.55)'; ctx.lineWidth = 5; ctx.setLineDash([16, 22]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  // Wooden sign at the shortcut mouth.
  ctx.save(); ctx.translate(a.x, a.y - 86); ctx.rotate(-0.12);
  ctx.fillStyle = '#7a4a21'; ctx.fillRect(-4, 0, 8, 34);
  ctx.fillStyle = '#a86a33'; roundRect(ctx, -58, -30, 116, 34, 6); ctx.fill();
  ctx.strokeStyle = '#6e421c'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'SHORTCUT', 0, -13, 19, '#fff3d6', 'center');
  ctx.restore();
}

function drawTrack(ctx, cam) {
  // Kerbs first (red/white), then asphalt in alternating slabs, then edges.
  ribbon(ctx, TRACK_WIDTH + 30, (i) => {
    const s = track.samples[i];
    if (!inView(cam, s.x, s.y)) return null;
    return Math.floor(i / 5) % 2 === 0 ? '#d64545' : '#f6f1e7';
  });
  ribbon(ctx, TRACK_WIDTH, (i) => {
    const s = track.samples[i];
    if (!inView(cam, s.x, s.y)) return null;
    return Math.floor(i / 9) % 2 === 0 ? '#454b57' : '#4c525f';
  });
  // Centre dashes.
  ctx.fillStyle = 'rgba(255,244,200,0.85)';
  for (let i = 0; i < track.count; i += 8) {
    const s = track.samples[i];
    if (!inView(cam, s.x, s.y)) continue;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillRect(-13, -3, 26, 6);
    ctx.restore();
  }
}

function drawStartLine(ctx) {
  const p = pointAt(0, 0);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const rows = 2, cols = 8, cw = TRACK_WIDTH / cols, ch = 17;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 === 0 ? '#15181f' : '#ffffff';
    ctx.fillRect(-ch + r * ch, -TRACK_WIDTH / 2 + c * cw, ch, cw);
  }
  ctx.restore();
  // Grid slot boxes behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2 === 0 ? -38 : 38;
    const gp = pointAt(1 - (46 + row * 62) / track.length, col);
    ctx.save(); ctx.translate(gp.x, gp.y); ctx.rotate(gp.angle);
    ctx.strokeRect(-26, -19, 52, 38);
    ctx.restore();
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    const p = pointAt(pad.u, pad.lateral);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    const pulse = 0.75 + 0.25 * Math.sin(time * 6);
    ctx.fillStyle = `rgba(255,150,40,${0.32 * pulse})`;
    roundRect(ctx, -34, -30, 68, 60, 10); ctx.fill();
    ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const off of [-20, 2, 24]) {
      ctx.beginPath();
      ctx.moveTo(off - 12, -20); ctx.lineTo(off + 8, 0); ctx.lineTo(off - 12, 20);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawItemBoxes(ctx, boxes, time) {
  for (const box of boxes) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3.2 + box.x * 0.01) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 22 - bob, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
    glow.addColorStop(0, 'rgba(255,220,120,0.75)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2 + box.y * 0.01) * 0.14);
    const grad = ctx.createLinearGradient(-18, -18, 18, 18);
    grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(0.55, '#ffb84d'); grad.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = grad;
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff7e6';
    star(ctx, 0, 0, 13, 5); ctx.fill();
    ctx.restore();
  }
}

function drawHazards(ctx, hazards, time) {
  for (const h of hazards) {
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 12, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, 'cracker', 0, 0, 17);
    if (Math.sin(time * 14) > 0) {
      ctx.fillStyle = '#fff2a8'; star(ctx, 12, -18, 8, 4); ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color.replace('A', String(a.toFixed(3)));
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.grow ? (1.6 - a) : 1), 0, Math.PI * 2); ctx.fill();
  }
}

function drawDecoration(ctx, cam, time, overlay) {
  for (const d of decoration) {
    if (!inView(cam, d.x, d.y, 340)) continue;
    if (d.kind === 'gantry') { if (overlay) drawGantry(ctx, d, time); continue; }
    if (overlay) continue;
    if (d.kind === 'lantern') drawLantern(ctx, d, time);
    else if (d.kind === 'pine') drawPine(ctx, d);
    else if (d.kind === 'house') drawHouse(ctx, d);
    else if (d.kind === 'rock') drawRock(ctx, d);
    else if (d.kind === 'grandstand') drawGrandstand(ctx, d, time);
  }
}
function drawLantern(ctx, d, time) {
  ctx.save(); ctx.translate(d.x, d.y);
  ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -16); ctx.stroke();
  const flicker = 0.85 + 0.15 * Math.sin(time * 5 + d.x);
  const glow = ctx.createRadialGradient(0, -24, 2, 0, -24, 34);
  glow.addColorStop(0, `hsla(${d.hue},95%,72%,${0.8 * flicker})`);
  glow.addColorStop(1, `hsla(${d.hue},95%,60%,0)`);
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -24, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${d.hue},90%,62%)`;
  ctx.beginPath(); ctx.ellipse(0, -24, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `hsl(${d.hue},80%,38%)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -24, 10, 13, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, -24); ctx.lineTo(10, -24); ctx.stroke();
  ctx.restore();
}
function drawPine(ctx, d) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.scale, d.scale);
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath(); ctx.ellipse(6, 16, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6e4a26'; ctx.fillRect(-4, 2, 8, 16);
  for (const [y, r, c] of [[6, 30, '#2e7d46'], [-12, 24, '#359355'], [-28, 17, '#43ad67']]) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(0, y - r); ctx.lineTo(r * 0.85, y + r * 0.7); ctx.lineTo(-r * 0.85, y + r * 0.7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawHouse(ctx, d) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.scale, d.scale);
  ctx.rotate((d.hue % 40 - 20) * 0.01);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-30, -18, 68, 52);
  ctx.fillStyle = '#fff1d8'; ctx.fillRect(-34, -24, 68, 50);
  ctx.fillStyle = `hsl(${d.hue},62%,48%)`;
  ctx.beginPath(); ctx.moveTo(-42, -22); ctx.lineTo(0, -52); ctx.lineTo(42, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a21'; ctx.fillRect(-8, 2, 16, 24);
  ctx.fillStyle = '#ffd94d'; ctx.fillRect(-26, -10, 12, 12); ctx.fillRect(14, -10, 12, 12);
  ctx.restore();
}
function drawRock(ctx, d) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.scale, d.scale);
  ctx.fillStyle = '#8d97a5';
  ctx.beginPath();
  ctx.moveTo(-22, 12); ctx.lineTo(-12, -12); ctx.lineTo(8, -18); ctx.lineTo(24, 2); ctx.lineTo(16, 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aab4c2';
  ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(8, -18); ctx.lineTo(10, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawGrandstand(ctx, d, time) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-118, -34, 244, 84);
  ctx.fillStyle = '#31517d'; roundRect(ctx, -124, -44, 248, 88, 10); ctx.fill();
  const crowd = ['#ff5d8f', '#ffd94d', '#3fa7ff', '#37c978', '#fff3d6', '#ff8a3d'];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 22; i++) {
    ctx.fillStyle = crowd[(i * 7 + r * 3) % crowd.length];
    const bounce = Math.sin(time * 4 + i * 1.3 + r) * 2;
    ctx.beginPath(); ctx.arc(-108 + i * 10.2, -30 + r * 19 + bounce, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e4572e'; roundRect(ctx, -132, -62, 264, 20, 8); ctx.fill();
  text(ctx, 'LANTERN BAY', 0, -52, 17, '#fff7e6', 'center');
  ctx.restore();
}
function drawGantry(ctx, d, time) {
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.angle);
  const half = TRACK_WIDTH / 2 + 34;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#31435f';
    ctx.fillRect(-7, side * half - 7, 14, 14);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(0, side * half, 9, 0, Math.PI * 2); ctx.fill();
  }
  // Banner beam across the track (drawn over karts, translucent centre).
  const grad = ctx.createLinearGradient(0, -half, 0, half);
  grad.addColorStop(0, '#e4572e'); grad.addColorStop(0.5, '#ff8a3d'); grad.addColorStop(1, '#e4572e');
  ctx.fillStyle = grad;
  roundRect(ctx, -17, -half, 34, half * 2, 8); ctx.fill();
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.rotate(Math.PI / 2);
  text(ctx, '★ LANTERN BAY GRAND PRIX ★', 0, 1, 21, '#ffffff', 'center');
  ctx.restore();
  // Bunting flags fluttering off the beam.
  const flags = ['#ff5d8f', '#ffd94d', '#3fa7ff', '#37c978', '#ff8a3d'];
  for (let i = 0; i < 12; i++) {
    const y = -half + 14 + i * ((half * 2 - 28) / 11);
    const sway = Math.sin(time * 5 + i * 1.4) * 4;
    ctx.fillStyle = flags[i % flags.length];
    ctx.beginPath();
    ctx.moveTo(17, y); ctx.lineTo(17, y + 16); ctx.lineTo(34 + sway, y + 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  const { racer } = kart;
  ctx.save(); ctx.translate(kart.x, kart.y);
  // Name tag (screen-upright, above the kart).
  if (!kart.isPlayer) {
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(racer.name).width + 14;
    ctx.fillStyle = 'rgba(16,24,44,0.72)';
    roundRect(ctx, -w / 2, -52, w, 19, 9); ctx.fill();
    ctx.fillStyle = racer.color; ctx.fillRect(-w / 2 + 5, -46, 7, 7);
    ctx.fillStyle = '#ffffff'; ctx.fillText(racer.name, 4, -42);
  } else {
    const bounce = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(0, -44 + bounce); ctx.lineTo(-11, -60 + bounce); ctx.lineTo(11, -60 + bounce);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b97e06'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.rotate(kart.angle + (kart.spin > 0 ? kart.spinAngle || 0 : 0));
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(3, 7, 30, 19, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames.
  if (kart.boost > 0 || kart.comet > 0) {
    const flick = 0.8 + 0.35 * Math.sin(time * 42 + kart.slot * 3);
    for (const side of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, side, -24 - 52 * flick, side);
      grad.addColorStop(0, kart.comet > 0 ? '#fff3a8' : '#ffd94d');
      grad.addColorStop(0.5, '#ff8a3d'); grad.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-24, side - 6); ctx.lineTo(-24 - 54 * flick, side); ctx.lineTo(-24, side + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#1b1f27';
  for (const [wx, wy] of [[16, -17], [16, 17], [-16, -18], [-16, 18]]) {
    roundRect(ctx, wx - 8, wy - 5, 16, 10, 4); ctx.fill();
    ctx.fillStyle = '#cfd6df';
    ctx.beginPath(); ctx.arc(wx, wy, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1b1f27';
  }
  // Body: nose, side pods, rear wing.
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -27, -19, 16, 38, 5); ctx.fill();           // rear wing slab
  ctx.fillStyle = racer.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.quadraticCurveTo(28, -13, 12, -15);
  ctx.lineTo(-14, -16); ctx.quadraticCurveTo(-24, -8, -24, 0);
  ctx.quadraticCurveTo(-24, 8, -14, 16); ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(28, 13, 30, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = racer.trim; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.ellipse(20, 0, 11, 6.5, 0, 0, Math.PI * 2); ctx.fill(); // nose stripe
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-2, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(kart.slot + 1), -2, 1, 14, '#22304a', 'center');
  // Seat + driver: suit, arms to the wheel, helmet with visor.
  ctx.fillStyle = '#26324a';
  roundRect(ctx, -16, -11, 15, 22, 6); ctx.fill();
  ctx.strokeStyle = racer.trim; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(7, -5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 8); ctx.lineTo(7, 5); ctx.stroke();
  ctx.strokeStyle = '#1b1f27'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(9, 0, 6, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = racer.color;
  ctx.beginPath(); ctx.arc(-7, 0, 8.5, 0, Math.PI * 2); ctx.fill();   // suit
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(-7, 0, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.arc(-7, 0, 7.6, -0.65, 0.65); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.beginPath(); ctx.ellipse(-2.5, 0, 3.4, 5.2, 0, 0, Math.PI * 2); ctx.fill(); // visor
  // Bubble shield.
  if (kart.shield > 0) {
    ctx.fillStyle = 'rgba(120,210,255,0.20)';
    ctx.strokeStyle = 'rgba(140,225,255,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 38 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-13, -14, 13, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
  }
  if (kart.comet > 0) {
    ctx.fillStyle = '#ffd94d'; star(ctx, 0, -30, 11, 5); ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, g) {
  const player = g.player;
  // Lap + race clock, top-left.
  panel(ctx, 18, 16, 252, 86);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 44, 38, '#ffd94d');
  text(ctx, formatTime(g.raceTime), 36, 80, 24, '#ffffff');
  text(ctx, 'best ' + (g.bestLap ? formatTime(g.bestLap) : '--:--'), 150, 80, 19, '#bcd3f2');
  // Position, top-right.
  panel(ctx, VIEW_W - 218, 16, 200, 86);
  text(ctx, ordinal(g.playerPosition), VIEW_W - 118, 50, 52, '#ffffff', 'center');
  text(ctx, 'of 8 racers', VIEW_W - 118, 86, 18, '#bcd3f2', 'center');
  // Item slot, bottom-left.
  panel(ctx, 18, VIEW_H - 118, 252, 100);
  text(ctx, 'ITEM', 36, VIEW_H - 96, 17, '#bcd3f2');
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = 'rgba(255,217,77,0.16)';
    roundRect(ctx, 34, VIEW_H - 84, 62, 58, 12); ctx.fill();
    ctx.strokeStyle = item.color; ctx.lineWidth = 3; ctx.stroke();
    drawItemIcon(ctx, player.item, 65, VIEW_H - 55, 21);
    text(ctx, item.name, 108, VIEW_H - 66, 21, '#ffffff');
    text(ctx, 'SPACE to use', 108, VIEW_H - 40, 16, '#ffd94d');
  } else {
    ctx.strokeStyle = 'rgba(188,211,242,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    roundRect(ctx, 34, VIEW_H - 84, 62, 58, 12); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, 'grab a crate', 108, VIEW_H - 55, 19, '#bcd3f2');
  }
  // Drift charge meter under the item slot.
  if (player.driftCharge > 0.02) {
    ctx.fillStyle = 'rgba(16,24,44,0.8)';
    roundRect(ctx, 18, VIEW_H - 140, 252, 14, 7); ctx.fill();
    ctx.fillStyle = player.driftCharge >= 1 ? '#ffd94d' : '#57c8ff';
    roundRect(ctx, 21, VIEW_H - 137, 246 * Math.min(1, player.driftCharge), 8, 4); ctx.fill();
  }
  drawMinimap(ctx, g);
  // Speed, bottom-right under the minimap.
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  panel(ctx, VIEW_W - 218, VIEW_H - 92, 200, 74);
  text(ctx, String(kmh), VIEW_W - 150, VIEW_H - 55, 44, player.boost > 0 ? '#ffb03a' : '#ffffff', 'center');
  text(ctx, 'km/h', VIEW_W - 78, VIEW_H - 42, 19, '#bcd3f2', 'center');
  if (g.muted) text(ctx, 'MUTED (M)', VIEW_W / 2, 30, 18, '#bcd3f2', 'center');
}

function drawMinimap(ctx, g) {
  const w = 200, h = 150, x = VIEW_W - 218, y = VIEW_H - 92 - h - 12;
  panel(ctx, x, y, w, h, 'rgba(16,24,44,0.78)');
  const sx = (wx) => x + 12 + ((wx - BOUNDS.minX) / (BOUNDS.maxX - BOUNDS.minX)) * (w - 24);
  const sy = (wy) => y + 10 + ((wy - BOUNDS.minY) / (BOUNDS.maxY - BOUNDS.minY)) * (h - 20);
  ctx.strokeStyle = '#f6f1e7'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => { if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y)); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#454b57'; ctx.lineWidth = 4; ctx.stroke();
  // Start tick.
  const st = pointAt(0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(sx(st.x) - 2, sy(st.y) - 6, 4, 12);
  for (const kart of g.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.racer.color;
    ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#101c33'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  const p = g.player;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
}

function drawTitleAndCountdown(ctx, g) {
  // Title ribbon across the top; the grid stays visible beneath it.
  panel(ctx, VIEW_W / 2 - 358, 18, 716, 96, 'rgba(16,24,44,0.86)');
  text(ctx, 'LANTERN BAY KART GRAND PRIX', VIEW_W / 2, 52, 37, '#ffd94d', 'center');
  text(ctx, '8 karts · 3 laps · items, drifts, boost pads, one sandy shortcut', VIEW_W / 2, 90, 20, '#ffffff', 'center');
  if (g.state === 'grid') {
    panel(ctx, VIEW_W / 2 - 360, VIEW_H - 128, 720, 104);
    text(ctx, 'ENTER or CLICK to start the countdown', VIEW_W / 2, VIEW_H - 96, 28, '#ffffff', 'center');
    text(ctx, 'WASD / arrows drive · SHIFT drift (release for mini-boost) · SPACE use item', VIEW_W / 2, VIEW_H - 62, 20, '#bcd3f2', 'center');
    text(ctx, 'Hold the mouse to steer toward the cursor · M mute · R restart', VIEW_W / 2, VIEW_H - 36, 20, '#bcd3f2', 'center');
  } else {
    const n = Math.ceil(g.countdown);
    const label = g.countdown > 0.15 ? String(Math.max(1, n)) : 'GO!';
    ctx.save();
    ctx.translate(VIEW_W / 2, 300);
    const scale = 1 + 0.18 * (g.countdown % 1);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(16,24,44,0.72)';
    ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = label === 'GO!' ? '#37c978' : '#ffd94d'; ctx.lineWidth = 7; ctx.stroke();
    text(ctx, label, 0, 4, label === 'GO!' ? 64 : 92, label === 'GO!' ? '#7dffb0' : '#ffd94d', 'center');
    ctx.restore();
    text(ctx, 'Hold W for a rocket start — too early and you stall!', VIEW_W / 2, 428, 22, '#ffffff', 'center');
  }
}

function drawBanner(ctx, banner) {
  panel(ctx, VIEW_W / 2 - 300, 128, 600, 64, 'rgba(16,24,44,0.85)');
  if (banner.item) drawItemIcon(ctx, banner.item, VIEW_W / 2 - 262, 160, 20);
  text(ctx, banner.text, VIEW_W / 2 + (banner.item ? 30 : 0), 160, 30, banner.color || '#ffd94d', 'center');
}

function drawResults(ctx, g) {
  ctx.fillStyle = 'rgba(10,16,30,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 92, 660, 520, 'rgba(16,24,44,0.94)');
  const place = g.playerPosition;
  text(ctx, place === 1 ? '★ FINISH — YOU WIN! ★' : `FINISH — ${ordinal(place)} PLACE`,
    VIEW_W / 2, 142, 46, place === 1 ? '#ffd94d' : '#ffffff', 'center');
  text(ctx, `Your time ${formatTime(g.player.finishTime)} · best lap ${g.bestLap ? formatTime(g.bestLap) : '--:--'}`,
    VIEW_W / 2, 186, 23, '#bcd3f2', 'center');
  g.standings.forEach((kart, i) => {
    const y = 232 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,77,0.18)';
      roundRect(ctx, VIEW_W / 2 - 292, y - 19, 584, 38, 10); ctx.fill();
    }
    text(ctx, ordinal(i + 1), VIEW_W / 2 - 262, y, 26, i === 0 ? '#ffd94d' : '#ffffff');
    ctx.fillStyle = kart.racer.color;
    roundRect(ctx, VIEW_W / 2 - 196, y - 13, 34, 26, 7); ctx.fill();
    ctx.strokeStyle = kart.racer.trim; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, kart.racer.driver, VIEW_W / 2 - 148, y, 26, '#ffffff');
    const when = kart.finished ? formatTime(kart.finishTime) : '+' + Math.max(0, Math.round((g.player.finishTime - kart.finishTime) || 0)) + 's behind';
    text(ctx, kart.finished ? when : 'still racing', VIEW_W / 2 + 262, y, 22, '#bcd3f2', 'right');
  });
  text(ctx, 'ENTER / CLICK / R — race again', VIEW_W / 2, 582, 24, '#ffd94d', 'center');
}
