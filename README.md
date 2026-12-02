# GRAZE // STARFALL

[![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/trimokunn-collab/graze-starfall-01/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/trimokunn-collab/graze-starfall-01/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A vertical arena shooter about one dangerous habit: skimming enemy bullets.

Your cannons fire on their own. Your job is to fly — and to fly *close*. Every enemy
bullet that passes within a hair of your ship's core counts as a **graze** and raises
your score multiplier, up to ×8. One hit costs a ship and resets the multiplier to ×1.
Risk pays; safety doesn't.

## How to play

- **Move:** mouse, or WASD / arrow keys. Firing is automatic.
- **Graze:** pass within a few pixels of magenta enemy bullets without touching them.
  Each graze adds +0.1 to the multiplier and sparks off your hull.
- **Survive the waves:** Darters dive, Weavers snipe, Splitters burst into shards, and
  every fifth wave is a Tank storm. Wave-clear bonuses scale with your multiplier.
- **Extra ship** every 25,000 points. **P** pauses, **M** mutes, **R** restarts instantly.

## Run it

Serve the `game/` folder with any static HTTP server and open `game/index.html`
in a desktop browser — no build step, no network requests, no dependencies.
All art is drawn on canvas and all sound is synthesized with WebAudio.

```
python3 -m http.server -d game 8080
# open http://localhost:8080
```

## Layout

- `game/index.html` — canvas, HUD and overlays
- `game/js/main.js` — game loop, state machine, scoring, screenshot scenes
- `game/js/entities.js` — ship, enemies, bullets, wave plans, collisions
- `game/js/render.js` — starfield, sprites, bullet rendering
- `game/js/particles.js` — sparks, explosions, score popups
- `game/js/input.js` — mouse + keyboard
- `game/js/audio.js` — synthesized sound effects
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/` out and builds the dossier

Screenshots are staged with `?shot=cover|graze|wave|gameover&seed=7`, which replays
seeded gameplay with an autopilot and freezes on the moment that shows the game best.
