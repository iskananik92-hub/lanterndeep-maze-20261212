// The keeper's map: only corridors actually explored are inked in, with
// seen keys, braziers, chalk, the exit, and the keeper's own position.
import { cellXY } from './maze.js';

export function drawMinimap(ctx, world, width, height, now) {
  const { maze } = world;
  ctx.fillStyle = '#08161f';
  ctx.fillRect(0, 0, width, height);
  const pad = 8;
  const cellW = (width - pad * 2) / maze.cols;
  const cellH = (height - pad * 2) / maze.rows;
  const cell = Math.min(cellW, cellH);
  const ox = (width - cell * maze.cols) / 2;
  const oy = (height - cell * maze.rows) / 2;
  const center = (index) => {
    const { x, y } = cellXY(maze, index);
    return [ox + (x + 0.5) * cell, oy + (y + 0.5) * cell];
  };

  // Faint uncharted grid, then explored corridors with their connections.
  ctx.fillStyle = 'rgba(120,170,180,0.10)';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillRect(ox + x * cell + cell * 0.32, oy + y * cell + cell * 0.32, cell * 0.36, cell * 0.36);
    }
  }
  ctx.strokeStyle = '#2e7d86';
  ctx.lineCap = 'round';
  for (const index of world.explored) {
    const cellData = maze.cells[index];
    const [x, y] = center(index);
    ctx.lineWidth = Math.max(2, cell * 0.52);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    if (!cellData.walls.e && world.explored.has(index + 1)) ctx.lineTo(x + cell, y);
    if (!cellData.walls.s && world.explored.has(index + maze.cols)) ctx.lineTo(x, y + cell);
    ctx.stroke();
  }
  ctx.fillStyle = '#3fa3ad';
  for (const index of world.explored) {
    const [x, y] = center(index);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.4, cell * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }

  // Seen braziers (orange), chalk (white X), keys (amber diamonds), exit.
  for (const brazier of world.braziers) {
    if (!world.seenBraziers.has(brazier.cell)) continue;
    const [x, y] = center(brazier.cell);
    ctx.fillStyle = brazier.lit ? '#ff9a3d' : '#7a6a55';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.2, cell * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#f2f8ff';
  ctx.lineWidth = 1.8;
  for (const index of world.chalk) {
    const [x, y] = center(index);
    const r = Math.max(2.6, cell * 0.4);
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  for (const key of world.keys) {
    if (key.taken || !world.seenKeys.has(key.cell)) continue;
    const [x, y] = center(key.cell);
    const r = Math.max(3.4, cell * 0.52);
    ctx.fillStyle = '#ffb84d';
    ctx.strokeStyle = '#ffe1a0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (world.seenExit) {
    const [x, y] = center(world.exit);
    const r = Math.max(4.2, cell * 0.66);
    ctx.fillStyle = '#37e0a8';
    ctx.strokeStyle = '#d8fff0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - r, y - r, r * 2, r * 2, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#06352a';
    ctx.font = `800 ${Math.max(8, r * 1.25)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', x, y + 0.5);
  }
  if (world.explored.has(world.shade.cell)) {
    const [x, y] = center(world.shade.cell);
    ctx.fillStyle = '#b18cff';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.6, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  // Keeper: gold dot with a soft pulse ring.
  const [px, py] = center(world.player.cell);
  ctx.strokeStyle = `rgba(255,217,138,${0.55 + Math.sin(now * 4) * 0.3})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(4.5, cell * 0.75) + Math.sin(now * 4) * 1.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.strokeStyle = '#8a5a1e';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.8, cell * 0.44), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
