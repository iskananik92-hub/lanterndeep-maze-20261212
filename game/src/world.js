// The living cavern: world creation, player and shade movement, pickups,
// lantern oil, tools (dash / compass / chalk), and win/fail rules.
// updateWorld returns event names so audio and toasts stay decoupled.
import {
  LEVELS, KEYS_PER_LEVEL, PLAYER_SPEED, DASH_MULTIPLIER, PLAYER_RADIUS,
  EXPLORE_RADIUS, MAX_CHALK, COMPASS_CHARGES, SHADE_TOUCH_PENALTY, OIL_FAIL_PENALTY,
} from './config.js';
import { makeRng, shuffleInPlace } from './random.js';
import {
  generateMaze, bfsDistances, findPath, isSolidTile, cellCenter, cellAtPoint, cellXY,
} from './maze.js';

// Pick spread-out far cells: sort by BFS distance from start, then greedily
// take candidates that are also far from everything already chosen.
function pickFarCells(maze, dist, count, minDist, rng, taken) {
  const candidates = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] >= minDist && !taken.has(i)) candidates.push(i);
  }
  candidates.sort((a, b) => dist[b] - dist[a]);
  const pool = candidates.slice(0, Math.max(count * 14, 30));
  shuffleInPlace(rng, pool);
  const chosen = [];
  for (const index of pool) {
    if (chosen.length >= count) break;
    const { x, y } = cellXY(maze, index);
    const tooClose = chosen.some((other) => {
      const o = cellXY(maze, other);
      return Math.abs(o.x - x) + Math.abs(o.y - y) < Math.min(maze.cols, maze.rows) / 2.4;
    });
    if (!tooClose) chosen.push(index);
  }
  for (const index of pool) {
    if (chosen.length >= count) break;
    if (!chosen.includes(index)) chosen.push(index);
  }
  return chosen;
}

export function createWorld(levelIndex, seed) {
  const level = LEVELS[levelIndex];
  const rng = makeRng(`${seed}-level-${levelIndex + 1}`);
  const maze = generateMaze(level.cols, level.rows, rng, level.braid);
  const start = (level.rows - 1) * level.cols; // bottom-left cell
  const dist = bfsDistances(maze, start);
  const taken = new Set([start]);

  // Exit: among the farthest cells, prefer the top-right region so the gate
  // reads as "the way out" across the cavern from where you wake.
  const farthest = Math.max(...dist);
  let exit = start;
  let bestScore = -Infinity;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] < farthest * 0.72) continue;
    const { x, y } = cellXY(maze, i);
    const score = dist[i] + (x / level.cols) * 14 - (y / level.rows) * 24;
    if (score > bestScore) { bestScore = score; exit = i; }
  }
  taken.add(exit);

  const maxDist = Math.max(...dist);
  const keyCells = pickFarCells(maze, dist, KEYS_PER_LEVEL, maxDist * 0.42, rng, taken);
  keyCells.forEach((c) => taken.add(c));
  const brazierCells = pickFarCells(maze, dist, level.braziers, maxDist * 0.25, rng, taken);
  brazierCells.forEach((c) => taken.add(c));
  const shadeHome = pickFarCells(maze, dist, 1, maxDist * 0.55, rng, taken)[0] ?? exit;

  const startPos = cellCenter(maze, start);
  const shadePos = cellCenter(maze, shadeHome);
  const world = {
    levelIndex, level, seed, maze, start, exit, shadeHome,
    state: 'playing', // playing | paused | won
    time: 0, steps: 0, penaltySeconds: 0,
    player: { x: startPos.x, y: startPos.y, vx: 0, vy: 0, facing: 1, cell: start, bumpCooldown: 0 },
    shade: { x: shadePos.x, y: shadePos.y, cell: shadeHome, path: [], repathTimer: 0, active: false },
    keys: keyCells.map((cell) => ({ cell, taken: false })),
    keysHeld: 0,
    braziers: brazierCells.map((cell) => ({ cell, lit: true, relightTimer: 0 })),
    explored: new Set(),
    seenKeys: new Set(), seenExit: false, seenBraziers: new Set(),
    oil: 100, stamina: 100, compassCharges: COMPASS_CHARGES, compassTimer: 0, compassTarget: null,
    chalk: [], waypointPath: null,
    particles: [], flash: 0, flashColor: '255,80,60', shake: 0,
    invulnerableTimer: 0, message: '', messageTimer: 0, lockedCooldown: 0,
    parSteps: estimateParSteps(maze, start, keyCells, exit),
    rating: '', finishedAt: 0,
  };
  markExploredAround(world, start);
  return world;
}

// Rough optimal route length (start -> keys in nearest order -> exit),
// used for the end-of-run rating.
function estimateParSteps(maze, start, keyCells, exit) {
  const remaining = [...keyCells];
  let at = start;
  let total = 0;
  while (remaining.length > 0) {
    const dist = bfsDistances(maze, at);
    remaining.sort((a, b) => dist[a] - dist[b]);
    const next = remaining.shift();
    total += dist[next];
    at = next;
  }
  total += bfsDistances(maze, at)[exit];
  return Math.max(total, 1);
}

export function exploredPercent(world) {
  return Math.round((world.explored.size / (world.maze.cols * world.maze.rows)) * 100);
}

export function markExploredAround(world, centerCell) {
  const { x: cx, y: cy } = cellXY(world.maze, centerCell);
  const r = Math.ceil(EXPLORE_RADIUS);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= world.maze.cols || y >= world.maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= EXPLORE_RADIUS) {
        world.explored.add(y * world.maze.cols + x);
      }
    }
  }
  refreshSeenObjects(world);
}

export function refreshSeenObjects(world) {
  for (const key of world.keys) {
    if (world.explored.has(key.cell)) world.seenKeys.add(key.cell);
  }
  if (world.explored.has(world.exit)) world.seenExit = true;
  for (const brazier of world.braziers) {
    if (world.explored.has(brazier.cell)) world.seenBraziers.add(brazier.cell);
  }
}

function spawnParticles(world, x, y, count, color, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    world.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.5,
      life: 0.5 + Math.random() * 0.7, maxLife: 1.2, color,
      size: 0.05 + Math.random() * 0.08,
    });
  }
}

export function showMessage(world, text, seconds = 3) {
  world.message = text;
  world.messageTimer = seconds;
}

// Circle-vs-solid-tiles collision, resolved per axis so the keeper slides
// along walls instead of sticking to them.
function moveWithCollision(world, body, dx, dy) {
  let bumped = false;
  const tryMove = (nx, ny) => {
    const r = PLAYER_RADIUS;
    const tiles = [
      [Math.floor(nx - r), Math.floor(ny - r)], [Math.floor(nx + r), Math.floor(ny - r)],
      [Math.floor(nx - r), Math.floor(ny + r)], [Math.floor(nx + r), Math.floor(ny + r)],
    ];
    return !tiles.some(([tx, ty]) => isSolidTile(world.maze, tx, ty));
  };
  if (dx !== 0) {
    if (tryMove(body.x + dx, body.y)) body.x += dx; else bumped = true;
  }
  if (dy !== 0) {
    if (tryMove(body.x, body.y + dy)) body.y += dy; else bumped = true;
  }
  return bumped;
}

function sendPlayerToStart(world, events, reason) {
  const pos = cellCenter(world.maze, world.start);
  world.player.x = pos.x;
  world.player.y = pos.y;
  world.player.vx = 0;
  world.player.vy = 0;
  world.player.cell = world.start;
  world.invulnerableTimer = 2.5;
  world.flash = 0.55;
  world.shake = 0.35;
  const shadePos = cellCenter(world.maze, world.shadeHome);
  world.shade.x = shadePos.x;
  world.shade.y = shadePos.y;
  world.shade.cell = world.shadeHome;
  world.shade.path = [];
  events.push(reason);
}

function updateShade(world, dt, events) {
  const shade = world.shade;
  shade.cell = cellAtPoint(world.maze, shade.x, shade.y);
  const playerCell = world.player.cell;
  const dist = bfsDistances(world.maze, shade.cell);
  const gap = dist[playerCell];
  shade.active = gap >= 0 && gap <= 9;
  if (!shade.active) return;
  shade.repathTimer -= dt;
  if (shade.repathTimer <= 0 || shade.path.length === 0) {
    shade.path = (findPath(world.maze, shade.cell, playerCell) ?? []).slice(1);
    shade.repathTimer = 0.45;
  }
  const targetCell = shade.path[0];
  const target = targetCell !== undefined
    ? cellCenter(world.maze, targetCell)
    : { x: world.player.x, y: world.player.y };
  const dx = target.x - shade.x;
  const dy = target.y - shade.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.12 && targetCell !== undefined) {
    shade.path.shift();
  } else if (len > 0.001) {
    const speed = world.level.shadeSpeed * (world.oil < 25 ? 1.12 : 1);
    moveWithCollision(world, shade, (dx / len) * speed * dt, (dy / len) * speed * dt);
  }
  const touch = Math.hypot(shade.x - world.player.x, shade.y - world.player.y);
  if (touch < 0.55 && world.invulnerableTimer <= 0) {
    world.time += SHADE_TOUCH_PENALTY;
    world.penaltySeconds += SHADE_TOUCH_PENALTY;
    showMessage(world, `The shade drags you back! +${SHADE_TOUCH_PENALTY}s`);
    sendPlayerToStart(world, events, 'shade-sting');
  }
}

function checkPickups(world, events) {
  const cell = world.player.cell;
  for (const key of world.keys) {
    if (!key.taken && key.cell === cell) {
      key.taken = true;
      world.keysHeld += 1;
      const pos = cellCenter(world.maze, cell);
      spawnParticles(world, pos.x, pos.y, 26, '255,190,80', 2.2);
      showMessage(world, world.keysHeld >= KEYS_PER_LEVEL
        ? 'All ember keys held — the exit gate is open!'
        : `Ember key ${world.keysHeld} of ${KEYS_PER_LEVEL} — ${KEYS_PER_LEVEL - world.keysHeld} to go`);
      events.push('key');
    }
  }
  for (const brazier of world.braziers) {
    if (brazier.lit && brazier.cell === cell && world.oil < 97) {
      brazier.lit = false;
      brazier.relightTimer = 35;
      world.oil = Math.min(100, world.oil + 65);
      world.compassCharges = Math.min(COMPASS_CHARGES, world.compassCharges + 1);
      const pos = cellCenter(world.maze, cell);
      spawnParticles(world, pos.x, pos.y, 22, '255,150,60', 1.8);
      showMessage(world, 'Brazier refills your lantern oil (+1 compass)');
      events.push('brazier');
    }
  }
  if (cell === world.exit) {
    if (world.keysHeld >= KEYS_PER_LEVEL) {
      finishRun(world, events);
    } else if (world.lockedCooldown <= 0) {
      world.lockedCooldown = 2.5;
      world.shake = Math.max(world.shake, 0.18);
      showMessage(world, `The gate is sealed — it needs ${KEYS_PER_LEVEL - world.keysHeld} more ember key(s)`);
      events.push('locked');
    }
  }
}

function finishRun(world, events) {
  world.state = 'won';
  world.finishedAt = world.time;
  const ratio = world.steps / world.parSteps;
  world.rating = ratio <= 1.25 ? 'S — Lantern Master'
    : ratio <= 1.7 ? 'A — Sure-footed Keeper'
    : ratio <= 2.4 ? 'B — Steady Explorer'
    : 'C — Thoroughly Lost, But Out';
  const pos = cellCenter(world.maze, world.exit);
  spawnParticles(world, pos.x, pos.y, 70, '140,255,210', 3);
  spawnParticles(world, pos.x, pos.y, 40, '255,200,90', 2.2);
  events.push('win');
}

// Compass pulse: brief arrow toward the nearest uncollected key, else exit.
export function fireCompass(world) {
  if (world.compassCharges <= 0 || world.state !== 'playing') return false;
  const targets = world.keys.filter((k) => !k.taken).map((k) => k.cell);
  if (targets.length === 0) targets.push(world.exit);
  const dist = bfsDistances(world.maze, world.player.cell);
  targets.sort((a, b) => dist[a] - dist[b]);
  world.compassTarget = targets[0];
  world.compassTimer = 2.6;
  world.compassCharges -= 1;
  showMessage(world, targets[0] === world.exit ? 'Compass: the open gate' : 'Compass: nearest ember key', 2);
  return true;
}

// Click tool: drop a chalk X (max 5, oldest fades) and draw the explored
// route to it as a waypoint line.
export function placeChalk(world, cell) {
  if (!world.explored.has(cell)) {
    showMessage(world, 'Chalk only marks corridors you have explored', 2);
    return false;
  }
  if (!world.chalk.includes(cell)) {
    world.chalk.push(cell);
    if (world.chalk.length > MAX_CHALK) world.chalk.shift();
  }
  world.waypointPath = findPath(world.maze, world.player.cell, cell);
  const pos = cellCenter(world.maze, cell);
  spawnParticles(world, pos.x, pos.y, 8, '230,240,255', 0.9);
  return true;
}

export function clearChalk(world) {
  world.chalk = [];
  world.waypointPath = null;
}

export function updateWorld(world, input, dt) {
  const events = [];
  if (world.state !== 'playing') {
    updateParticles(world, dt);
    return events;
  }
  world.time += dt;
  world.flash = Math.max(0, world.flash - dt * 1.6);
  world.shake = Math.max(0, world.shake - dt * 1.4);
  world.invulnerableTimer = Math.max(0, world.invulnerableTimer - dt);
  world.lockedCooldown = Math.max(0, world.lockedCooldown - dt);
  world.compassTimer = Math.max(0, world.compassTimer - dt);
  if (world.messageTimer > 0) world.messageTimer -= dt;
  for (const brazier of world.braziers) {
    if (!brazier.lit) {
      brazier.relightTimer -= dt;
      if (brazier.relightTimer <= 0) brazier.lit = true;
    }
  }

  // Lantern oil: the clock that makes wrong turns cost.
  world.oil -= (100 / world.level.oilSeconds) * dt;
  if (world.oil <= 0) {
    world.oil = 60;
    world.time += OIL_FAIL_PENALTY;
    world.penaltySeconds += OIL_FAIL_PENALTY;
    showMessage(world, `Your lantern dies in the dark… +${OIL_FAIL_PENALTY}s`);
    sendPlayerToStart(world, events, 'oil-out');
  }

  // Movement with a little acceleration, dash on stamina.
  const player = world.player;
  const dashing = input.dash && world.stamina > 1 && (input.x !== 0 || input.y !== 0);
  if (dashing) {
    world.stamina = Math.max(0, world.stamina - 42 * dt);
    if (Math.random() < dt * 14) spawnParticles(world, player.x, player.y + 0.2, 1, '120,220,255', 0.5);
  } else {
    world.stamina = Math.min(100, world.stamina + 26 * dt);
  }
  const speed = PLAYER_SPEED * (dashing ? DASH_MULTIPLIER : 1);
  const blend = Math.min(1, dt * 14);
  player.vx += (input.x * speed - player.vx) * blend;
  player.vy += (input.y * speed - player.vy) * blend;
  if (input.x !== 0) player.facing = Math.sign(input.x);
  player.bumpCooldown = Math.max(0, player.bumpCooldown - dt);
  const bumped = moveWithCollision(world, player, player.vx * dt, player.vy * dt);
  if (bumped && (Math.abs(player.vx) + Math.abs(player.vy)) > 2 && player.bumpCooldown <= 0) {
    player.bumpCooldown = 0.35;
    world.shake = Math.max(world.shake, 0.08);
    events.push('bump');
  }

  const newCell = cellAtPoint(world.maze, player.x, player.y);
  if (newCell !== player.cell) {
    player.cell = newCell;
    world.steps += 1;
    markExploredAround(world, newCell);
    if (world.steps % 2 === 0) events.push('step');
    if (world.waypointPath && world.waypointPath.includes(newCell)) {
      world.waypointPath = world.waypointPath.slice(world.waypointPath.indexOf(newCell));
      if (world.waypointPath.length <= 1) world.waypointPath = null;
    }
  }

  checkPickups(world, events);
  if (world.state === 'playing') updateShade(world, dt, events);
  updateParticles(world, dt);
  return events;
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= 0.6 * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}
