// particles.js — sparks, explosion debris, shockwave rings and floating score popups.
// One flat array of short-lived particles; update() integrates, draw() renders.

const particles = [];
const popups = [];

/** A burst of glowing sparks flying outward from (x, y). */
export function spawnSparks(x, y, color, count, speed, life, rng) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.3 + rng() * 0.9);
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + rng() * 0.8), age: 0,
      size: 1.5 + rng() * 2.2, color,
    });
  }
}

/** A full explosion: sparks, a few tumbling shards and an expanding ring. */
export function spawnExplosion(x, y, color, scale, rng) {
  spawnSparks(x, y, color, Math.round(14 * scale), 240 * scale, 0.55, rng);
  spawnSparks(x, y, '#ffffff', Math.round(6 * scale), 150 * scale, 0.3, rng);
  for (let i = 0; i < Math.round(5 * scale); i++) {
    const a = rng() * Math.PI * 2;
    const v = 90 + rng() * 160;
    particles.push({
      kind: 'shard', x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.7 + rng() * 0.5, age: 0,
      size: 3 + rng() * 5 * scale, color,
      rot: rng() * Math.PI, spin: (rng() - 0.5) * 14,
    });
  }
  particles.push({
    kind: 'ring', x, y, vx: 0, vy: 0,
    life: 0.32, age: 0, size: 6, grow: 340 * scale, color,
  });
}

/** Tiny bright tick where a bullet grazed the ship. */
export function spawnGrazeSpark(x, y, rng) {
  spawnSparks(x, y, '#ffd75e', 3, 130, 0.22, rng);
}

/** Floating text that drifts up and fades (score popups, GRAZE callouts). */
export function spawnPopup(x, y, text, color, size = 15) {
  popups.push({ x, y, text, color, size, age: 0, life: 0.85 });
  if (popups.length > 14) popups.shift();
}

export function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.2 * dt;
    p.vy *= 1 - 2.2 * dt;
    if (p.kind === 'ring') p.size += p.grow * dt;
    if (p.kind === 'shard') p.rot += p.spin * dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.age += dt;
    p.y -= 42 * dt;
    if (p.age >= p.life) popups.splice(i, 1);
  }
}

export function drawParticles(ctx) {
  for (const p of particles) {
    const fade = 1 - p.age / p.life;
    ctx.globalAlpha = fade;
    if (p.kind === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * 0.7;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === 'shard') {
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3 * fade + 0.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const p of popups) {
    const fade = 1 - p.age / p.life;
    ctx.globalAlpha = fade;
    ctx.font = `bold ${p.size}px "Courier New", monospace`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

export function clearParticles() {
  particles.length = 0;
  popups.length = 0;
}
