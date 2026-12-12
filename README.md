# Lanterndeep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/iskananik92-hub/lanterndeep-maze-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/iskananik92-hub/lanterndeep-maze-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are the lantern-keeper of a flooded crystal cavern. The exit gate has
sealed itself, three **ember keys** have scattered into the dark, and something
called **the shade** hunts by lantern-light. Find the keys, keep your oil
burning, ink in the map as you explore, and escape — timed, step-counted, and
rated against par.

## How to play

Open `game/index.html` through any static file server (for example
`python3 -m http.server` inside `game/`), or just play the hosted entry.
Everything runs offline: no network requests, no assets, synthesized sound.

- **WASD / arrow keys** — move (smooth, with wall sliding)
- **Shift** — dash (drains stamina)
- **Space** — compass pulse: a brief arrow to the nearest key or the open gate (limited charges)
- **Mouse click** — drop a chalk ✕ (max 5, shown on the map) and draw the explored route to it; **C** clears chalk
- **R** restart · **P** pause · **M** mute · **1–3** level select

## What's inside

- Three seeded, procedurally carved caverns (21×15 → 31×21 → 41×27 cells)
  with braided loops, so dead ends can become escape routes — or ambushes.
- A lantern radius with fog: explored corridors hold a memory of light, the
  minimap only fills where you have actually been, and the exit beacon
  pierces the dark while its gate stays locked until all 3 keys are held.
- Lantern oil that drains as you wander: braziers refill it, an empty lantern
  costs +15s and a walk back from START. Wrong turns are never free.
- The shade pathfinds through the maze when you are close; a touch costs
  +10s and sends you back to START.
- HUD with live time, steps, keys, level, oil and stamina; start/pause/win
  screens with best times per level (localStorage) and an S/A/B/C rating.
- Deterministic caverns via `?seed=` (try `?seed=7`), and preset real game
  states for screenshots via `?shot=start|play|deep|win&seed=7`.

Source is split one job per file under `game/src/`: `maze.js` (generation +
BFS), `world.js` (rules), `render.js` / `minimap.js` (drawing), `input.js`,
`audio.js` (WebAudio synth), `shots.js`, `config.js`, `random.js`, `main.js`.
