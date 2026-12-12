// Preset screenshot states (?shot=start|play|deep|win&seed=7). Each one is a
// real game state reached by walking the keeper along genuine BFS routes —
// collecting keys, inking the map, spending oil — then freezing the frame.
import { findPath, cellCenter, bfsDistances } from './maze.js';
import { markExploredAround, showMessage } from './world.js';

// Walk the keeper along a cell path, exploring and collecting as they go.
function walkPath(world, path, fraction = 1) {
  if (!path || path.length === 0) return;
  const upto = Math.max(0, Math.min(path.length - 1, Math.floor((path.length - 1) * fraction)));
  for (let i = 1; i <= upto; i++) {
    const cell = path[i];
    world.steps += 1;
    markExploredAround(world, cell);
    for (const key of world.keys) {
      if (!key.taken && key.cell === cell) {
        key.taken = true;
        world.keysHeld += 1;
      }
    }
  }
  const endCell = path[upto];
  const pos = cellCenter(world.maze, endCell);
  world.player.x = pos.x;
  world.player.y = pos.y;
  world.player.cell = endCell;
  world.player.vx = 0.8;
  world.player.facing = 1;
  markExploredAround(world, endCell);
}

function nearestKeyPath(world) {
  const dist = bfsDistances(world.maze, world.player.cell);
  const remaining = world.keys.filter((k) => !k.taken).sort((a, b) => dist[a.cell] - dist[b.cell]);
  if (remaining.length === 0) return null;
  return findPath(world.maze, world.player.cell, remaining[0].cell);
}

function dropChalkBehind(world, cellsBack) {
  const path = findPath(world.maze, world.player.cell, world.start);
  if (!path || path.length < 4) return;
  const cell = path[Math.min(cellsBack, path.length - 2)];
  if (!world.chalk.includes(cell)) world.chalk.push(cell);
  world.waypointPath = findPath(world.maze, world.player.cell, cell);
}

export function applyShotState(world, kind) {
  if (kind === 'start') {
    world.time = 0;
    return 'start';
  }
  if (kind === 'play') {
    walkPath(world, nearestKeyPath(world));            // collect ember key 1
    walkPath(world, nearestKeyPath(world), 0.45);      // head for key 2
    world.time = 83.7;
    world.oil = 67;
    world.stamina = 84;
    world.compassCharges = 2;
    world.compassTimer = 2.4;
    const dist = bfsDistances(world.maze, world.player.cell);
    world.compassTarget = world.keys.filter((k) => !k.taken)
      .sort((a, b) => dist[a.cell] - dist[b.cell])[0]?.cell ?? world.exit;
    dropChalkBehind(world, 7);
    showMessage(world, 'Ember key 1 of 3 — compass pulse points to the next', 30);
    return 'playing';
  }
  if (kind === 'deep') {
    walkPath(world, nearestKeyPath(world));            // key 1
    walkPath(world, nearestKeyPath(world));            // key 2
    const onward = nearestKeyPath(world);
    walkPath(world, onward, 0.38);                     // deep toward key 3
    world.time = 246.4;
    world.oil = 31;
    world.stamina = 63;
    world.compassCharges = 1;
    dropChalkBehind(world, 9);
    // The shade closes in a few corridors ahead, inside lantern light.
    const ahead = findPath(world.maze, world.player.cell,
      world.keys.find((k) => !k.taken)?.cell ?? world.exit);
    if (ahead && ahead.length > 5) {
      const shadeCell = ahead[4];
      const pos = cellCenter(world.maze, shadeCell);
      world.shade.x = pos.x;
      world.shade.y = pos.y;
      world.shade.cell = shadeCell;
      world.shade.active = true;
      markExploredAround(world, shadeCell);
    }
    showMessage(world, 'Something is hunting by lantern-light… keep moving', 30);
    return 'playing';
  }
  if (kind === 'win') {
    walkPath(world, nearestKeyPath(world));
    walkPath(world, nearestKeyPath(world));
    walkPath(world, nearestKeyPath(world));
    // A detour past a brazier on the way out, so the map tells the story.
    const brazier = world.braziers[0];
    if (brazier) walkPath(world, findPath(world.maze, world.player.cell, brazier.cell), 0.7);
    walkPath(world, findPath(world.maze, world.player.cell, world.exit));
    world.time = 154.2;
    world.finishedAt = world.time;
    world.oil = 44;
    world.stamina = 91;
    world.compassCharges = 1;
    world.state = 'won';
    const ratio = world.steps / world.parSteps;
    world.rating = ratio <= 1.25 ? 'S — Lantern Master'
      : ratio <= 1.7 ? 'A — Sure-footed Keeper'
      : ratio <= 2.4 ? 'B — Steady Explorer'
      : 'C — Thoroughly Lost, But Out';
    return 'won';
  }
  return 'playing';
}
