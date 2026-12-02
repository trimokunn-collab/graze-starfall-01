// entities.js — the ship, four enemy kinds, both bullet types, wave plans and collisions.
// Gameplay reports what happened through an events list; main.js turns events into score,
// sound and particles. All randomness flows through the rng passed in, so screenshot
// scenes can replay a seeded game exactly.

export const FIELD_W = 960;
export const FIELD_H = 720;
export const SHIP_HIT_R = 9;    // ship core (6) + bullet core (3)
export const SHIP_GRAZE_R = 17; // a bullet this close (but not touching) counts as grazed
const SHIP_SPEED = 540;
const FIRE_INTERVAL = 0.11;
const PLAYER_BULLET_SPEED = 800;

export function makeShip() {
  return {
    x: FIELD_W / 2, y: FIELD_H - 110,
    fireT: 0, invulnT: 0, alive: true,
    tilt: 0, muzzle: 0,
  };
}

export function makeWorld() {
  return {
    ship: makeShip(),
    enemies: [],
    playerBullets: [],
    enemyBullets: [],
    spawnQueue: [],
    waveT: 0,
    wave: 0,
  };
}

/** Enemy bullet speed grows with the wave, capped so late waves stay dodgeable. */
function bulletSpeed(wave) {
  return 175 + Math.min(125, wave * 9);
}

const ENEMY_STATS = {
  darter:   { hp: 1,  r: 13, score: 100 },
  weaver:   { hp: 3,  r: 15, score: 150 },
  splitter: { hp: 4,  r: 19, score: 200 },
  shard:    { hp: 1,  r: 9,  score: 50 },
  tank:     { hp: 46, r: 34, score: 1000 },
};

export function spawnEnemy(world, type, x, rng) {
  const s = ENEMY_STATS[type];
  const hp = type === 'tank' ? s.hp + world.wave * 6 : s.hp;
  world.enemies.push({
    type, x, y: -30,
    vx: 0, vy: 0,
    hp, maxHp: hp, r: s.r, score: s.score,
    t: 0, phase: rng() * Math.PI * 2, baseX: x,
    fireT: 0.9 + rng() * 0.8, flash: 0, rot: 0,
    diveX: 0, diving: false, entered: false,
  });
}

/**
 * The spawn schedule for one wave: timed groups that escalate in count, speed and mix.
 * Every fifth wave is a "storm" built around Tanks with escort wings.
 */
export function wavePlan(wave, rng) {
  const events = [];
  const at = (t, type, x) => events.push({ t, type, x });
  const lane = () => 90 + rng() * (FIELD_W - 180);
  const storm = wave % 5 === 0;

  // Darter V-formations march through the whole wave.
  const vees = 2 + Math.floor(wave * 0.7);
  for (let v = 0; v < vees; v++) {
    const t0 = 0.6 + v * (3.4 - Math.min(1.2, wave * 0.06));
    const cx = lane();
    const n = 3 + (v % 2);
    for (let i = 0; i < n; i++) at(t0 + i * 0.16, 'darter', cx + (i - (n - 1) / 2) * 46);
  }
  // Weavers from wave 2, drifting in on sine paths and sniping.
  if (wave >= 2) {
    const n = 2 + Math.floor(wave * 0.8);
    for (let i = 0; i < n; i++) at(2.2 + i * 2.1, 'weaver', lane());
  }
  // Splitters from wave 3: slow hexagons that burst into shards.
  if (wave >= 3) {
    const n = 1 + Math.floor(wave * 0.6);
    for (let i = 0; i < n; i++) at(3.5 + i * 3.0, 'splitter', lane());
  }
  // Late-wave crossfire: extra darters sweep in while the field is busy.
  if (wave >= 4) {
    for (let i = 0; i < wave; i++) at(9 + i * 1.1, 'darter', lane());
  }
  if (storm) {
    const tanks = 1 + Math.floor(wave / 5);
    for (let i = 0; i < tanks; i++) at(1.2 + i * 6, 'tank', FIELD_W * (0.3 + 0.4 * (i % 2)) + (rng() - 0.5) * 80);
    for (let i = 0; i < 6 + wave; i++) at(2 + i * 1.4, i % 3 === 2 ? 'weaver' : 'darter', lane());
  }
  events.sort((a, b) => a.t - b.t);
  return events;
}

/** Start a wave: load its spawn plan and reset the wave clock. */
export function startWave(world, wave, rng) {
  world.wave = wave;
  world.waveT = 0;
  world.spawnQueue = wavePlan(wave, rng);
}

export function waveCleared(world) {
  return world.spawnQueue.length === 0 && world.enemies.length === 0;
}

/**
 * Move the ship and fire its cannons. Mouse steering chases the pointer with a fast
 * exponential approach (same-frame feel, no floaty lag); keys give direct velocity.
 * Returns true on frames a shot leaves the barrels (for the muzzle flash / sfx).
 */
export function updateShip(world, dt, steer) {
  const ship = world.ship;
  if (!ship.alive) return false;
  const prevX = ship.x;
  if (steer.mouse) {
    const k = 1 - Math.exp(-dt * 34);
    ship.x += (steer.x - ship.x) * k;
    ship.y += (steer.y - ship.y) * k;
  } else if (steer.kx !== 0 || steer.ky !== 0) {
    const len = Math.hypot(steer.kx, steer.ky) || 1;
    ship.x += (steer.kx / len) * SHIP_SPEED * dt;
    ship.y += (steer.ky / len) * SHIP_SPEED * dt;
  }
  ship.x = Math.max(18, Math.min(FIELD_W - 18, ship.x));
  ship.y = Math.max(60, Math.min(FIELD_H - 18, ship.y));
  ship.tilt = Math.max(-0.45, Math.min(0.45, (ship.x - prevX) * 0.02));
  if (ship.invulnT > 0) ship.invulnT -= dt;
  if (ship.muzzle > 0) ship.muzzle -= dt;

  ship.fireT -= dt;
  if (ship.fireT <= 0) {
    ship.fireT = FIRE_INTERVAL;
    ship.muzzle = 0.05;
    for (const dx of [-8, 8]) {
      world.playerBullets.push({ x: ship.x + dx, y: ship.y - 14, vx: dx * 1.6, vy: -PLAYER_BULLET_SPEED });
    }
    return true;
  }
  return false;
}

function fireEnemyBullet(world, x, y, angle, speed) {
  world.enemyBullets.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    grazed: false,
  });
}

function aimAngle(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** Per-kind movement and firing. `events` collects 'enemyShoot' pings for audio. */
export function updateEnemies(world, dt, rng, events) {
  const ship = world.ship;
  const bs = bulletSpeed(world.wave);
  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;

    if (e.type === 'darter') {
      if (!e.diving && e.t > 0.75 && ship.alive) {
        e.diving = true;
        e.diveX = ship.x + (rng() - 0.5) * 60;
      }
      if (e.diving) {
        e.vy = Math.min(430, e.vy + 620 * dt);
        e.vx += (e.diveX - e.x) * 2.4 * dt;
      } else {
        e.vy = 240 + world.wave * 7;
        e.vx = Math.sin(e.t * 3.2 + e.phase) * 95;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rot = Math.atan2(e.vy, e.vx) + Math.PI / 2;
    } else if (e.type === 'weaver') {
      e.y += 92 * dt;
      e.x = e.baseX + Math.sin(e.t * 1.7 + e.phase) * 125;
      e.rot = Math.sin(e.t * 2.2 + e.phase) * 0.5;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y > 10 && ship.alive) {
        e.fireT = Math.max(1.05, 1.75 - world.wave * 0.05);
        fireEnemyBullet(world, e.x, e.y + 10, aimAngle(e, ship), bs);
        events.push({ type: 'enemyShoot' });
      }
    } else if (e.type === 'splitter') {
      e.y += 68 * dt;
      e.x += Math.sin(e.t * 0.9 + e.phase) * 26 * dt;
      e.rot += dt * 1.4;
    } else if (e.type === 'shard') {
      e.vy = Math.min(330, e.vy + 420 * dt);
      e.vx *= 1 - 1.6 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rot = Math.atan2(e.vy, e.vx) + Math.PI / 2;
    } else if (e.type === 'tank') {
      if (!e.entered) {
        e.y += 95 * dt;
        if (e.y >= 128) e.entered = true;
      } else {
        e.x = e.baseX + Math.sin(e.t * 0.55 + e.phase) * 130;
        e.y = 128 + Math.sin(e.t * 0.9 + e.phase) * 16;
        e.fireT -= dt;
        if (e.fireT <= 0 && ship.alive) {
          e.fireT = 2.35;
          const n = 14;
          const off = rng() * Math.PI * 2;
          for (let k = 0; k < n; k++) {
            fireEnemyBullet(world, e.x, e.y, off + (k / n) * Math.PI * 2, bs * 0.82);
          }
          const aim = aimAngle(e, ship);
          for (const d of [-0.16, 0, 0.16]) fireEnemyBullet(world, e.x, e.y + 20, aim + d, bs * 1.05);
          events.push({ type: 'enemyShoot' });
        }
      }
      e.rot += dt * 0.35;
    }

    if (e.y > FIELD_H + 50 || e.x < -70 || e.x > FIELD_W + 70) {
      world.enemies.splice(i, 1);
    }
  }
}

export function updateBullets(world, dt) {
  for (let i = world.playerBullets.length - 1; i >= 0; i--) {
    const b = world.playerBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -20 || b.x < -20 || b.x > FIELD_W + 20) world.playerBullets.splice(i, 1);
  }
  for (let i = world.enemyBullets.length - 1; i >= 0; i--) {
    const b = world.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -24 || b.y > FIELD_H + 24 || b.x < -24 || b.x > FIELD_W + 24) {
      world.enemyBullets.splice(i, 1);
    }
  }
}

/** Advance the spawn schedule; new enemies appear at the top of the field. */
export function updateSpawner(world, dt, rng) {
  world.waveT += dt;
  while (world.spawnQueue.length && world.spawnQueue[0].t <= world.waveT) {
    const ev = world.spawnQueue.shift();
    if (world.enemies.length < 42) spawnEnemy(world, ev.type, ev.x, rng);
  }
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * Resolve every collision for this step. Events pushed:
 *  {type:'kill', enemy} {type:'graze', x, y} {type:'playerHit'} {type:'tankHit'}
 * Splitters burst into shards here; a player hit is reported once and the ship's
 * invulnerability window (set by main.js) guards the rest of the step.
 */
export function collide(world, rng, events) {
  const ship = world.ship;

  // Player bullets vs enemies.
  for (let i = world.playerBullets.length - 1; i >= 0; i--) {
    const b = world.playerBullets[i];
    let consumed = false;
    for (let j = world.enemies.length - 1; j >= 0; j--) {
      const e = world.enemies[j];
      const rr = e.r + 4;
      if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
        consumed = true;
        e.hp -= 1;
        e.flash = 0.07;
        if (e.hp <= 0) {
          world.enemies.splice(j, 1);
          events.push({ type: 'kill', enemy: e });
          if (e.type === 'splitter') {
            for (const dir of [-1, 1]) {
              const s = ENEMY_STATS.shard;
              world.enemies.push({
                type: 'shard', x: e.x + dir * 10, y: e.y,
                vx: dir * 150, vy: 60,
                hp: s.hp, maxHp: s.hp, r: s.r, score: s.score,
                t: 0, phase: rng() * Math.PI * 2, baseX: e.x,
                fireT: 0, flash: 0, rot: 0, diveX: 0, diving: true, entered: true,
              });
            }
          }
        } else if (e.type === 'tank') {
          events.push({ type: 'tankHit', enemy: e });
        }
        break;
      }
    }
    if (consumed) world.playerBullets.splice(i, 1);
  }

  if (!ship.alive) return;

  // Enemy bullets vs ship: a near miss is a graze, contact is a hit.
  for (let i = world.enemyBullets.length - 1; i >= 0; i--) {
    const b = world.enemyBullets[i];
    const d2 = dist2(b.x, b.y, ship.x, ship.y);
    if (d2 < SHIP_HIT_R * SHIP_HIT_R) {
      if (ship.invulnT <= 0) {
        world.enemyBullets.splice(i, 1);
        events.push({ type: 'playerHit', x: ship.x, y: ship.y });
        return;
      }
      continue;
    }
    if (!b.grazed && d2 < SHIP_GRAZE_R * SHIP_GRAZE_R) {
      b.grazed = true;
      events.push({ type: 'graze', x: b.x, y: b.y });
    }
  }

  // Enemy bodies vs ship.
  for (let j = world.enemies.length - 1; j >= 0; j--) {
    const e = world.enemies[j];
    const rr = e.r * 0.78 + 6;
    if (dist2(e.x, e.y, ship.x, ship.y) < rr * rr) {
      if (ship.invulnT > 0) continue;
      if (e.type === 'tank') {
        e.hp -= 8;
        e.flash = 0.07;
        if (e.hp <= 0) {
          world.enemies.splice(j, 1);
          events.push({ type: 'kill', enemy: e });
        }
      } else {
        world.enemies.splice(j, 1);
        events.push({ type: 'kill', enemy: e, rammed: true });
      }
      events.push({ type: 'playerHit', x: ship.x, y: ship.y });
      return;
    }
  }
}

/** After a hit, nearby enemy bullets dissolve so the respawn is fair. Returns the cleared bullets. */
export function clearBulletsNear(world, x, y, radius) {
  const cleared = [];
  for (let i = world.enemyBullets.length - 1; i >= 0; i--) {
    const b = world.enemyBullets[i];
    if (dist2(b.x, b.y, x, y) < radius * radius) {
      cleared.push(b);
      world.enemyBullets.splice(i, 1);
    }
  }
  return cleared;
}
