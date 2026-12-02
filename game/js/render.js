// render.js — everything drawn on the canvas: parallax starfield over a nebula wash,
// the player's ship, five bold geometric enemy sprites, both bullet types, tank HP bars.
// Enemy silhouettes differ by shape AND colour so threats read at a glance.

import { FIELD_W, FIELD_H } from './entities.js';

const COLORS = {
  darter: '#ff5470',
  weaver: '#ff9f2e',
  splitter: '#c86bff',
  shard: '#e3a6ff',
  tank: '#ff2ea6',
};

let stars = [];
let nebula = null;
let scrollY = 0;

export function initBackground(rng) {
  stars = [];
  const layers = [
    { n: 90, speed: 22, size: 1.2, alpha: 0.5 },
    { n: 60, speed: 55, size: 1.8, alpha: 0.75 },
    { n: 34, speed: 115, size: 2.6, alpha: 1 },
  ];
  for (const layer of layers) {
    for (let i = 0; i < layer.n; i++) {
      stars.push({
        x: rng() * FIELD_W, y: rng() * FIELD_H,
        speed: layer.speed, size: layer.size, alpha: layer.alpha,
        tw: rng() * Math.PI * 2,
      });
    }
  }
  nebula = document.createElement('canvas');
  nebula.width = FIELD_W;
  nebula.height = FIELD_H;
  const nctx = nebula.getContext('2d');
  const blobs = [
    [180, 140, 260, 'rgba(38, 80, 180, 0.20)'],
    [760, 300, 320, 'rgba(120, 30, 160, 0.16)'],
    [420, 560, 280, 'rgba(10, 120, 150, 0.14)'],
    [850, 90, 200, 'rgba(180, 40, 110, 0.12)'],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = nctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    nctx.fillStyle = g;
    nctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

export function advanceBackground(dt) {
  scrollY += dt * 14;
  for (const s of stars) {
    s.y += s.speed * dt;
    if (s.y > FIELD_H + 2) { s.y = -2; }
  }
}

export function drawBackground(ctx, timeS) {
  ctx.fillStyle = '#070b1d';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  if (nebula) {
    const off = Math.floor(scrollY % FIELD_H);
    ctx.drawImage(nebula, 0, off - FIELD_H);
    ctx.drawImage(nebula, 0, off);
  }
  for (const s of stars) {
    const tw = 0.75 + 0.25 * Math.sin(timeS * 2.4 + s.tw);
    ctx.globalAlpha = s.alpha * tw;
    ctx.fillStyle = '#cfe9ff';
    ctx.fillRect(s.x, s.y, s.size, s.size * 2.2);
  }
  ctx.globalAlpha = 1;
}

/** The player ship: cyan arrow hull, white core (the true hitbox), flickering engine flame. */
export function drawShip(ctx, ship, timeS) {
  if (!ship.alive) return;
  if (ship.invulnT > 0 && Math.floor(timeS * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.tilt);

  // Engine flame.
  const flame = 12 + Math.sin(timeS * 42) * 4;
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(-4, 12);
  ctx.lineTo(0, 12 + flame);
  ctx.lineTo(4, 12);
  ctx.closePath();
  ctx.fill();

  // Hull.
  ctx.shadowColor = '#37f4ff';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#37f4ff';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(13, 11);
  ctx.lineTo(5, 7);
  ctx.lineTo(-5, 7);
  ctx.lineTo(-13, 11);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0b3d66';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(6, 5);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();

  // Muzzle flash.
  if (ship.muzzle > 0) {
    ctx.fillStyle = '#ffffff';
    for (const dx of [-8, 8]) {
      ctx.beginPath();
      ctx.arc(dx, -16, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hitbox core: the bright dot enemy bullets must touch to hurt you.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  ctx.globalAlpha = 1;
}

function polygon(ctx, sides, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** One enemy sprite per kind; a white flash frame marks a fresh hit. */
export function drawEnemy(ctx, e, timeS) {
  const color = e.flash > 0 ? '#ffffff' : COLORS[e.type];
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.shadowColor = COLORS[e.type];
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;

  if (e.type === 'darter') {
    ctx.rotate(e.rot);
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(10, -10);
    ctx.lineTo(0, -5);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (e.type === 'weaver') {
    ctx.rotate(e.rot);
    polygon(ctx, 4, 16, Math.PI / 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1400';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'splitter') {
    ctx.rotate(e.rot);
    polygon(ctx, 6, 19, 0);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,0,40,0.8)';
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.lineTo(19, 0);
    ctx.stroke();
  } else if (e.type === 'shard') {
    ctx.rotate(e.rot);
    polygon(ctx, 3, 10, Math.PI / 2);
    ctx.fill(); ctx.stroke();
  } else if (e.type === 'tank') {
    ctx.rotate(e.rot * 0.4);
    polygon(ctx, 4, 34, Math.PI / 4);
    ctx.fill(); ctx.stroke();
    ctx.rotate(-e.rot * 0.8 + timeS * 0.7);
    polygon(ctx, 4, 21, 0);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Tank HP bar floats above the hull.
  if (e.type === 'tank') {
    const w = 84;
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(e.x - w / 2, e.y - 52, w, 8);
    ctx.fillStyle = '#ff2ea6';
    ctx.fillRect(e.x - w / 2 + 1, e.y - 51, (w - 2) * frac, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(e.x - w / 2, e.y - 52, w, 8);
  }
}

/** Player bolts: cyan capsules with a bright core. */
export function drawPlayerBullets(ctx, bullets) {
  ctx.shadowColor = '#37f4ff';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#a8fbff';
  for (const b of bullets) {
    ctx.fillRect(b.x - 2, b.y - 9, 4, 14);
  }
  ctx.shadowBlur = 0;
}

/** Enemy orbs: magenta shells with white cores — the threat you read first. */
export function drawEnemyBullets(ctx, bullets, timeS) {
  for (const b of bullets) {
    const pulse = 1 + Math.sin(timeS * 9 + b.x * 0.05) * 0.12;
    ctx.fillStyle = '#ff2ea6';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}
