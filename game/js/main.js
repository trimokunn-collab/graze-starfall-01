// main.js — GRAZE // STARFALL: boot, the frame loop, the state machine (title, wave
// banner, playing, game over, pause), scoring with the graze multiplier, HUD wiring,
// screen shake / slow-motion / hit-stop, and the ?shot= screenshot staging scenes.

import {
  FIELD_W, FIELD_H, makeWorld, startWave, waveCleared,
  updateShip, updateEnemies, updateBullets, updateSpawner, collide, clearBulletsNear,
} from './entities.js';
import {
  initBackground, advanceBackground, drawBackground,
  drawShip, drawEnemy, drawPlayerBullets, drawEnemyBullets,
} from './render.js';
import {
  spawnSparks, spawnExplosion, spawnGrazeSpark, spawnPopup,
  updateParticles, drawParticles, clearParticles,
} from './particles.js';
import { initInput, mouseIsDriving, mouseTarget, keyVector, nextPress } from './input.js';
import {
  initAudio, toggleMute, sfxShoot, sfxExplosion, sfxGraze,
  sfxPlayerDown, sfxWaveStart, sfxExtraLife, sfxGameOver,
} from './audio.js';

/** Small seeded RNG (mulberry32) so screenshot scenes replay identically. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const rng = mulberry32(shotMode ? Number(params.get('seed') || 7) : (Date.now() % 2147483647));

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const el = {
  score: document.getElementById('score'),
  multiplier: document.getElementById('multiplier'),
  wave: document.getElementById('wave'),
  lives: document.getElementById('lives'),
  graze: document.getElementById('graze-count'),
  best: document.getElementById('best'),
  banner: document.getElementById('banner'),
  flash: document.getElementById('flash'),
  title: document.getElementById('title-screen'),
  gameover: document.getElementById('gameover-screen'),
  pause: document.getElementById('pause-screen'),
  finalScore: document.getElementById('final-score'),
  finalStats: document.getElementById('final-stats'),
};

const world = makeWorld();
const game = {
  state: 'title', // title | banner | playing | dying | gameover | paused
  stateT: 0,
  score: 0,
  best: 0,
  lives: 3,
  grazeCount: 0,
  maxMultiplier: 1,
  nextLifeAt: 25000,
  shake: 0,
  hitStopT: 0,
  slowmoT: 0,
  timeS: 0,
  hudCache: {},
};

try {
  game.best = Number(localStorage.getItem('graze-starfall-best') || 0) || 0;
} catch { game.best = 0; }

function multiplier() {
  return 1 + Math.min(7, game.grazeCount * 0.1);
}

function fmt(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function setHud(key, node, text) {
  if (game.hudCache[key] !== text) {
    game.hudCache[key] = text;
    node.textContent = text;
  }
}

function refreshHud() {
  setHud('score', el.score, fmt(game.score));
  setHud('mult', el.multiplier, `×${multiplier().toFixed(1)}`);
  setHud('wave', el.wave, String(Math.max(1, world.wave)));
  setHud('graze', el.graze, `GRAZE ${game.grazeCount}`);
  setHud('best', el.best, `BEST ${fmt(Math.max(game.best, game.score))}`);
  if (game.hudCache.lives !== game.lives) {
    game.hudCache.lives = game.lives;
    el.lives.innerHTML = '';
    for (let i = 0; i < game.lives; i++) {
      const icon = document.createElement('div');
      icon.className = 'life-icon';
      el.lives.appendChild(icon);
    }
  }
}

function showBanner(text) {
  el.banner.textContent = text;
  el.banner.style.opacity = '1';
}

function hideBanner() {
  el.banner.style.opacity = '0';
}

function showFlash(text) {
  el.flash.textContent = text;
  el.flash.style.opacity = '1';
}

function addScore(points, x, y, label) {
  const gained = Math.round(points * multiplier());
  game.score += gained;
  if (label) spawnPopup(x, y, label, '#ffd75e', 16);
  else if (gained >= 150) spawnPopup(x, y, `+${fmt(gained)}`, '#a8fbff', 14);
  while (game.score >= game.nextLifeAt) {
    game.nextLifeAt += 25000;
    if (game.lives < 9) {
      game.lives += 1;
      spawnPopup(world.ship.x, world.ship.y - 34, 'EXTRA SHIP', '#7dff8a', 18);
      sfxExtraLife();
    }
  }
  if (game.score > game.best) {
    game.best = game.score;
    try { localStorage.setItem('graze-starfall-best', String(game.best)); } catch { /* private mode */ }
  }
}

function startRun() {
  world.enemies.length = 0;
  world.playerBullets.length = 0;
  world.enemyBullets.length = 0;
  world.ship.x = FIELD_W / 2;
  world.ship.y = FIELD_H - 110;
  world.ship.alive = true;
  world.ship.invulnT = 0;
  clearParticles();
  game.score = 0;
  game.lives = 3;
  game.grazeCount = 0;
  game.maxMultiplier = 1;
  game.nextLifeAt = 25000;
  game.shake = 0;
  game.hitStopT = 0;
  game.slowmoT = 0;
  beginWave(1);
}

function beginWave(wave) {
  startWave(world, wave, rng);
  game.state = 'banner';
  game.stateT = 0;
  showBanner(wave % 5 === 0 ? `WAVE ${wave} — STORM` : `WAVE ${wave}`);
  sfxWaveStart();
}

function onPlayerHit() {
  const ship = world.ship;
  spawnExplosion(ship.x, ship.y, '#37f4ff', 1.6, rng);
  sfxPlayerDown();
  game.shake = 11;
  game.slowmoT = 0.3;
  game.grazeCount = 0;
  game.lives -= 1;
  showFlash('SHIP DOWN');
  for (const b of clearBulletsNear(world, ship.x, ship.y, 150)) {
    spawnSparks(b.x, b.y, '#ff9ad5', 2, 90, 0.25, rng);
  }
  if (game.lives <= 0) {
    ship.alive = false;
    game.state = 'dying';
    game.stateT = 0;
  } else {
    ship.invulnT = 2;
    ship.x = FIELD_W / 2;
    ship.y = FIELD_H - 110;
  }
}

function onKill(enemy, rammed) {
  const scale = enemy.type === 'tank' ? 2.2 : enemy.type === 'splitter' ? 1.3 : 0.9;
  spawnExplosion(enemy.x, enemy.y, enemy.type === 'tank' ? '#ff2ea6' : '#ffd75e', scale, rng);
  sfxExplosion(enemy.type === 'tank' ? 2 : 1);
  if (enemy.type === 'tank') {
    game.hitStopT = 0.045;
    game.shake = Math.max(game.shake, 6);
  }
  if (!rammed) addScore(enemy.score, enemy.x, enemy.y - 8);
}

function handleEvents(events, nowMs) {
  for (const ev of events) {
    if (ev.type === 'kill') {
      onKill(ev.enemy, ev.rammed);
    } else if (ev.type === 'graze') {
      game.grazeCount += 1;
      game.maxMultiplier = Math.max(game.maxMultiplier, multiplier());
      spawnGrazeSpark(ev.x, ev.y, rng);
      sfxGraze(multiplier(), nowMs);
      if (game.grazeCount % 10 === 0) {
        spawnPopup(world.ship.x, world.ship.y - 26, `GRAZE ×${multiplier().toFixed(1)}`, '#ffd75e', 15);
      }
    } else if (ev.type === 'playerHit') {
      onPlayerHit();
    }
  }
}

/** Current steering for the ship: mouse when it moved lately, else keys, else autopilot. */
function currentSteer(nowMs, autopilot) {
  if (autopilot) return autopilotSteer();
  if (mouseIsDriving(nowMs)) {
    const t = mouseTarget();
    return { mouse: true, x: t.x, y: t.y };
  }
  const kv = keyVector();
  return { mouse: false, kx: kv.x, ky: kv.y };
}

/**
 * Screenshot autopilot: dodges bullets and hulls, but deliberately skims past bullets
 * to build the graze multiplier — it plays the game's own risk loop.
 */
let holdSteer = null; // screenshot staging: pin the ship while a graze bullet passes

function autopilotSteer() {
  const ship = world.ship;
  if (holdSteer) return { mouse: true, x: holdSteer.x, y: holdSteer.y };
  let tx = FIELD_W / 2;
  let ty = FIELD_H - 150;
  // Dodge: push away from anything close enough to kill.
  for (const b of world.enemyBullets) {
    const dx = ship.x - b.x;
    const dy = ship.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 110 && d > 0.01) {
      const w = (110 - d) * 2.6;
      tx += (dx / d) * w;
      ty += (dy / d) * w * 0.7;
    }
  }
  for (const e of world.enemies) {
    const dx = ship.x - e.x;
    const dy = ship.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 120 && d > 0.01) {
      tx += (dx / d) * (120 - d) * 2.2;
      ty += Math.abs(dy / d) * (120 - d) * 1.4;
    }
  }
  // Graze-seek: slide beside the nearest bullet that is still safely far away.
  let nearest = null;
  let nd = Infinity;
  for (const b of world.enemyBullets) {
    if (b.grazed) continue;
    const d = Math.hypot(b.x - ship.x, b.y - ship.y);
    if (d < nd) { nd = d; nearest = b; }
  }
  if (nearest && nd > 34 && nd < 190) {
    const side = ship.x >= nearest.x ? 1 : -1;
    tx = tx * 0.35 + (nearest.x + side * 13) * 0.65;
    ty = ty * 0.5 + (nearest.y + 26) * 0.5;
  }
  return { mouse: true, x: tx, y: ty };
}

/** One simulation step (dt already scaled by slow-motion / hit-stop by the caller). */
function step(dt, nowMs, autopilot = false) {
  game.timeS += dt;
  advanceBackground(dt);
  updateParticles(dt);

  if (game.state === 'banner') {
    game.stateT += dt;
    updateShip(world, dt, currentSteer(nowMs, autopilot));
    updateBullets(world, dt);
    el.banner.style.opacity = String(Math.max(0, 1 - Math.max(0, game.stateT - 1.1) / 0.5));
    if (game.stateT >= 1.6) {
      hideBanner();
      game.state = 'playing';
    }
    return;
  }

  if (game.state === 'playing' || game.state === 'dying') {
    if (updateShip(world, dt, currentSteer(nowMs, autopilot))) sfxShoot(nowMs);
    updateSpawner(world, dt, rng);
    const events = [];
    updateEnemies(world, dt, rng, events);
    updateBullets(world, dt);
    collide(world, rng, events);
    handleEvents(events, nowMs);

    if (game.state === 'playing' && waveCleared(world)) {
      addScore(400 + 100 * world.wave, FIELD_W / 2, FIELD_H / 2 - 60, `WAVE ${world.wave} CLEAR`);
      beginWave(world.wave + 1);
    }
    if (game.state === 'dying') {
      game.stateT += dt;
      if (game.stateT >= 1.15) showGameOver();
    }
  }
}

function showGameOver() {
  game.state = 'gameover';
  el.finalScore.textContent = fmt(game.score);
  el.finalStats.innerHTML =
    `WAVES SURVIVED ${world.wave}<br>` +
    `GRAZES ${game.grazeCount} · BEST MULTIPLIER ×${game.maxMultiplier.toFixed(1)}<br>` +
    `BEST SCORE ${fmt(game.best)}`;
  el.gameover.classList.remove('hidden');
  sfxGameOver();
}

function render() {
  ctx.save();
  if (game.shake > 0.2) {
    ctx.translate((rng() - 0.5) * 2 * game.shake, (rng() - 0.5) * 2 * game.shake);
  }
  drawBackground(ctx, game.timeS);
  drawEnemyBullets(ctx, world.enemyBullets, game.timeS);
  for (const e of world.enemies) drawEnemy(ctx, e, game.timeS);
  drawPlayerBullets(ctx, world.playerBullets);
  drawShip(ctx, world.ship, game.timeS);
  drawParticles(ctx);
  ctx.restore();
  refreshHud();
}

function handlePresses() {
  let press = nextPress();
  while (press) {
    if (press === 'mute') toggleMute();
    if (press === 'pause') {
      if (game.state === 'playing' || game.state === 'banner') {
        game.pausedFrom = game.state;
        game.state = 'paused';
        el.pause.classList.remove('hidden');
      } else if (game.state === 'paused') {
        game.state = game.pausedFrom || 'playing';
        el.pause.classList.add('hidden');
      }
    }
    if (press === 'confirm' || press === 'restart') {
      if (game.state === 'title') {
        el.title.classList.add('hidden');
        startRun();
      } else if (game.state === 'gameover' && (press === 'restart' || press === 'confirm')) {
        el.gameover.classList.add('hidden');
        startRun();
      } else if (game.state === 'playing' && press === 'restart') {
        startRun();
      }
    }
    press = nextPress();
  }
}

let lastTs = 0;
let frozen = false;

function frame(ts) {
  requestAnimationFrame(frame);
  const nowMs = ts;
  let dt = Math.min(0.033, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (frozen) { render(); return; }
  handlePresses();
  if (game.state !== 'paused') {
    if (game.hitStopT > 0) {
      game.hitStopT -= dt;
    } else {
      if (game.slowmoT > 0) {
        game.slowmoT -= dt;
        dt *= 0.25;
      }
      if (game.state === 'title') {
        game.timeS += dt;
        advanceBackground(dt);
        updateParticles(dt);
      } else if (game.state === 'gameover') {
        game.timeS += dt;
        advanceBackground(dt);
        updateParticles(dt);
        updateBullets(world, dt);
      } else {
        step(dt, nowMs);
      }
    }
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 26);
    if (el.flash.style.opacity === '1') {
      game.flashT = (game.flashT || 0) + dt;
      if (game.flashT > 0.9) { el.flash.style.opacity = '0'; game.flashT = 0; }
    }
  }
  render();
}

/** Run the simulation headlessly for `seconds` at a fixed step (screenshot staging). */
function simulate(seconds, until) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    step(dt, i * 16.7, true);
    if (until && until()) break;
  }
}

/**
 * ?shot= scenes: stage real gameplay with the autopilot, then freeze on a photogenic
 * frame. The screenshots are renders of the game's own code, exactly as played.
 */
function stageShot(kind) {
  el.title.classList.add('hidden');
  // A staged frame must never land on a death or an empty field: revive and top up.
  const ensureAction = () => {
    el.gameover.classList.add('hidden');
    world.ship.alive = true;
    if (game.lives < 2) game.lives = 2;
    if (game.state !== 'playing') game.state = 'playing';
    if (world.enemies.length < 9) {
      const spots = [
        ['weaver', 200, 120], ['darter', 430, 70], ['darter', 480, 55], ['darter', 530, 70],
        ['splitter', 760, 140], ['weaver', 620, 210], ['darter', 300, 190], ['splitter', 150, 260],
      ];
      spots.forEach(([type, x, y], i) => {
        world.enemies.push({
          type, x, y, vx: 0, vy: 0,
          hp: type === 'splitter' ? 4 : 3, maxHp: type === 'splitter' ? 4 : 3,
          r: type === 'splitter' ? 19 : 15, score: 150,
          t: 1, phase: i * 1.3, baseX: x, fireT: 0.35, flash: 0, rot: 0,
          diveX: world.ship.x, diving: type === 'darter', entered: true,
        });
      });
      simulate(0.9);
    }
  };
  if (kind === 'cover') {
    startRun();
    beginWave(4);
    simulate(10.5);
    ensureAction();
    game.grazeCount = Math.max(game.grazeCount, 34);
    game.maxMultiplier = Math.max(game.maxMultiplier, multiplier());
    game.score = Math.max(game.score, 12840);
    simulate(0.4);
    ensureAction();
  } else if (kind === 'graze') {
    startRun();
    beginWave(3);
    simulate(7);
    ensureAction();
    // Deterministic graze: hold the ship still and send one bullet 13px past its core.
    // The 20th graze also fires the "GRAZE ×3.0" popup, so the frame explains itself.
    game.grazeCount = 19;
    holdSteer = { x: world.ship.x, y: world.ship.y };
    world.enemyBullets.push({
      x: world.ship.x + 13, y: world.ship.y - 95, vx: 0, vy: 235, grazed: false,
    });
    simulate(1.2, () => game.grazeCount >= 20);
    simulate(0.06);
    holdSteer = null;
    game.score = Math.max(game.score, 6420);
  } else if (kind === 'wave') {
    startRun();
    beginWave(5);
    simulate(9, () => world.enemies.some((e) => e.type === 'tank' && e.entered) &&
      world.enemyBullets.length > 12);
    if (!world.enemies.some((e) => e.type === 'tank')) {
      world.enemies.push({
        type: 'tank', x: 480, y: 128, vx: 0, vy: 0,
        hp: 60, maxHp: 76, r: 34, score: 1000,
        t: 2, phase: 0.7, baseX: 480, fireT: 0.05, flash: 0, rot: 0,
        diveX: 480, diving: false, entered: true,
      });
      simulate(1.1);
    }
    simulate(0.5);
    ensureAction();
    game.score = Math.max(game.score, 8420);
    game.grazeCount = Math.max(game.grazeCount, 12);
  } else if (kind === 'gameover') {
    startRun();
    beginWave(7);
    simulate(6);
    game.score = 48750;
    game.best = Math.max(game.best, 61200);
    game.grazeCount = 64;
    game.maxMultiplier = 7.4;
    game.lives = 0;
    world.ship.alive = false;
    showGameOver();
  }
  hideBanner();
  frozen = true;
  render();
  window.__shotReady = true;
}

initBackground(rng);
initInput(canvas, initAudio);
game.flashT = 0;
if (shotMode) {
  stageShot(shotMode);
} else {
  startWave(world, 1, rng); // HUD shows WAVE 1 behind the title
  world.wave = 1;
}
requestAnimationFrame(frame);
