// Maze generation and graph queries. A maze is a grid of cells; each cell
// records which of its four walls still stand. Rendering and collision both
// derive from that single source of truth.

export const DIRS = [
  { name: 'n', dx: 0, dy: -1, opposite: 's' },
  { name: 'e', dx: 1, dy: 0, opposite: 'w' },
  { name: 's', dx: 0, dy: 1, opposite: 'n' },
  { name: 'w', dx: -1, dy: 0, opposite: 'e' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellXY(maze, index) {
  return { x: index % maze.cols, y: Math.floor(index / maze.cols) };
}

// Recursive backtracker for a perfect maze, then "braiding": knocking out a
// few extra walls at dead ends so loops exist and wrong turns can be escaped
// (and chased through) instead of always ending in a trap.
export function generateMaze(cols, rows, rng, braidChance = 0.12) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const maze = { cols, rows, cells };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = cells[ny * cols + nx];
      if (!next.visited) options.push({ dir, next });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[Math.floor(rng() * options.length)];
    current.walls[dir.name] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Braid: open some dead ends into loops.
  for (const cell of cells) {
    const standing = DIRS.filter((d) => cell.walls[d.name]);
    if (standing.length !== 3 || rng() > braidChance) continue;
    const removable = standing.filter((d) => {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (removable.length === 0) continue;
    const dir = removable[Math.floor(rng() * removable.length)];
    cell.walls[dir.name] = false;
    cells[(cell.y + dir.dy) * cols + (cell.x + dir.dx)].walls[dir.opposite] = false;
  }
  for (const cell of cells) delete cell.visited;
  return maze;
}

// Open neighbours of a cell, as cell indices.
export function openNeighbours(maze, index) {
  const cell = maze.cells[index];
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.name]) continue;
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    result.push(ny * maze.cols + nx);
  }
  return result;
}

// Breadth-first distances (in cells) from a start cell to everywhere.
export function bfsDistances(maze, startIndex) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [startIndex];
  dist[startIndex] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (dist[next] === -1) {
        dist[next] = dist[current] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest cell path from start to goal, inclusive, or null if unreachable.
export function findPath(maze, startIndex, goalIndex) {
  if (startIndex === goalIndex) return [startIndex];
  const parent = new Array(maze.cols * maze.rows).fill(-2);
  const queue = [startIndex];
  parent[startIndex] = -1;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (parent[next] !== -2) continue;
      parent[next] = current;
      if (next === goalIndex) {
        const path = [goalIndex];
        let step = current;
        while (step !== -1) {
          path.push(step);
          step = parent[step];
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

// Is tile (tx, ty) of the expanded (2*cols+1) x (2*rows+1) tile grid solid?
// Odd/odd tiles are cell floors; the rest are walls or wall corners.
export function isSolidTile(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx > maze.cols * 2 || ty > maze.rows * 2) return true;
  const oddX = tx % 2 === 1;
  const oddY = ty % 2 === 1;
  if (oddX && oddY) return false;
  if (!oddX && !oddY) return true; // corner post
  if (oddX) {
    // Horizontal wall between cell row ty/2-1 (its south) and ty/2 (its north).
    const cx = (tx - 1) / 2;
    if (ty === 0 || ty === maze.rows * 2) return true;
    return maze.cells[(ty / 2 - 1) * maze.cols + cx].walls.s;
  }
  // Vertical wall between cell col tx/2-1 (its east) and tx/2 (its west).
  const cy = (ty - 1) / 2;
  if (tx === 0 || tx === maze.cols * 2) return true;
  return maze.cells[cy * maze.cols + (tx / 2 - 1)].walls.e;
}

// Centre of a cell in tile coordinates (player/shade positions live here).
export function cellCenter(maze, index) {
  const { x, y } = cellXY(maze, index);
  return { x: x * 2 + 1.5, y: y * 2 + 1.5 };
}

// Which cell contains a tile-space point?
export function cellAtPoint(maze, px, py) {
  const cx = Math.min(maze.cols - 1, Math.max(0, Math.floor(px / 2)));
  const cy = Math.min(maze.rows - 1, Math.max(0, Math.floor(py / 2)));
  return cy * maze.cols + cx;
}
