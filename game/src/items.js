// items.js — the four Lantern Bay items. Picking up a crate rolls an item
// weighted by race position: leaders get defence, the back of the pack gets
// the comeback tools. Every item reads at a glance before it hits.
export const ITEMS = {
  ember:   { id: 'ember',   name: 'Ember Boost',   icon: 'flame',  color: '#ff7a2f',
             blurb: 'A lantern-flame surge of speed.' },
  bubble:  { id: 'bubble',  name: 'Bubble Shield', icon: 'bubble', color: '#57c8ff',
             blurb: 'Blocks one hit, then pops.' },
  cracker: { id: 'cracker', name: 'Firecracker',   icon: 'cracker', color: '#e83e4d',
             blurb: 'Dropped behind you; spins whoever touches it.' },
  comet:   { id: 'comet',   name: 'Comet Star',    icon: 'star',   color: '#ffd94d',
             blurb: 'Brief invincible speed; bump rivals aside.' },
};

// position: 1 (leading) .. 8 (last). Returns an item id.
export function rollItem(position, rnd = Math.random) {
  const table = position <= 2
    ? [['bubble', 0.45], ['cracker', 0.35], ['ember', 0.20]]
    : position <= 5
      ? [['ember', 0.40], ['cracker', 0.30], ['bubble', 0.20], ['comet', 0.10]]
      : [['comet', 0.34], ['ember', 0.40], ['cracker', 0.16], ['bubble', 0.10]];
  let r = rnd();
  for (const [id, w] of table) { if (r < w) return id; r -= w; }
  return 'ember';
}

// A dropped firecracker hazard. `armTime` stops it spinning its own dropper
// in the first moment; after that it is fair game for everyone, once.
export function makeHazard(x, y, lateral, owner) {
  return { x, y, lateral, owner, armTime: 0.9, life: 26, fuse: 0 };
}
export function hazardHit(hazard, kart) {
  if (hazard.life <= 0) return false;
  if (hazard.owner === kart && hazard.armTime > 0) return false;
  const dx = kart.x - hazard.x, dy = kart.y - hazard.y;
  return dx * dx + dy * dy < 30 * 30;
}

// Draw one item icon centred at (x,y) with radius r. Shared by the HUD slot,
// the floating banner, and the crate tops so the language stays consistent.
export function drawItemIcon(ctx, id, x, y, r) {
  const item = ITEMS[id];
  ctx.save();
  ctx.translate(x, y);
  if (id === 'ember') {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.1, r * 0.55, r * 0.75);
    ctx.quadraticCurveTo(r * 0.25, r * 1.05, 0, r * 0.8);
    ctx.quadraticCurveTo(-r * 0.25, r * 1.05, -r * 0.55, r * 0.75);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.ellipse(0, r * 0.45, r * 0.34, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'bubble') {
    ctx.strokeStyle = item.color; ctx.lineWidth = Math.max(2, r * 0.22);
    ctx.fillStyle = 'rgba(120,210,255,0.28)';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.34, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
  } else if (id === 'cracker') {
    ctx.rotate(-0.5);
    ctx.fillStyle = item.color;
    roundRect(ctx, -r * 0.42, -r * 0.75, r * 0.84, r * 1.5, r * 0.18); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(-r * 0.42, -r * 0.18, r * 0.84, r * 0.36);
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath(); ctx.moveTo(0, -r * 0.75);
    ctx.quadraticCurveTo(r * 0.4, -r * 1.1, r * 0.62, -r * 0.95); ctx.stroke();
    ctx.fillStyle = '#fff2a8';
    star(ctx, r * 0.66, -r * 0.95, r * 0.3, 4); ctx.fill();
  } else if (id === 'comet') {
    ctx.fillStyle = item.color;
    star(ctx, 0, 0, r, 5); ctx.fill();
    ctx.strokeStyle = '#c9930a'; ctx.lineWidth = Math.max(1.5, r * 0.1); ctx.stroke();
    ctx.fillStyle = '#8a5a00';
    ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.08, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.08, r * 0.09, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
export function star(ctx, x, y, r, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.48;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
