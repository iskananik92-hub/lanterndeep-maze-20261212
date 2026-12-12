// Canvas rendering: flooded crystal cavern stone, warm lantern light over
// cold teal shadow, and every objective readable at a glance. Unexplored
// corridors are dim silhouettes; explored ones hold a memory of light; the
// lantern radius burns brightest. The exit beacon pierces the fog.
import { LANTERN_RADIUS, KEYS_PER_LEVEL } from './config.js';
import { isSolidTile, cellCenter, cellXY } from './maze.js';
import { tileHash } from './random.js';

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
function css([r, g, b], alpha = 1) {
  return `rgba(${r},${g},${b},${alpha})`;
}

// Corridors stay deep teal shadow; walls are pale raised stone. The value
// gap between them is what makes the maze read instantly, lit or not.
const FLOOR_DARK = [7, 24, 32];
const FLOOR_LIT = [86, 74, 50];
const WALL_DARK = [44, 82, 96];
const WALL_LIT = [205, 176, 118];
const WALL_EDGE_DARK = [74, 128, 142];
const WALL_EDGE_LIT = [240, 214, 150];

// Camera: fit the whole cavern when it fits (level 1), otherwise follow the
// keeper at a readable tile size.
export function computeCamera(world, width, height) {
  const tilesX = world.maze.cols * 2 + 1;
  const tilesY = world.maze.rows * 2 + 1;
  const fit = Math.min(width / tilesX, height / tilesY);
  const scale = Math.max(18.5, Math.min(25, fit));
  const viewTilesX = width / scale;
  const viewTilesY = height / scale;
  let camX = world.player.x - viewTilesX / 2;
  let camY = world.player.y - viewTilesY / 2;
  camX = viewTilesX >= tilesX ? (tilesX - viewTilesX) / 2
    : Math.min(Math.max(camX, 0), tilesX - viewTilesX);
  camY = viewTilesY >= tilesY ? (tilesY - viewTilesY) / 2
    : Math.min(Math.max(camY, 0), tilesY - viewTilesY);
  return { scale, camX, camY, width, height };
}

export function screenToCell(world, camera, px, py) {
  const tx = px / camera.scale + camera.camX;
  const ty = py / camera.scale + camera.camY;
  const cx = Math.floor(tx / 2);
  const cy = Math.floor(ty / 2);
  if (cx < 0 || cy < 0 || cx >= world.maze.cols || cy >= world.maze.rows) return null;
  return cy * world.maze.cols + cx;
}

function drawLabel(ctx, x, y, text, color = '#ffe9b0') {
  ctx.font = '700 11px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(4,18,24,0.82)';
  ctx.strokeStyle = 'rgba(255,214,120,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

function drawTiles(ctx, world, camera, now) {
  const { maze, player } = world;
  const { scale, camX, camY } = camera;
  const oilFactor = 0.5 + (world.oil / 100) * 0.7;
  const lanternCells = LANTERN_RADIUS * oilFactor;
  const minTx = Math.max(0, Math.floor(camX));
  const minTy = Math.max(0, Math.floor(camY));
  const maxTx = Math.min(maze.cols * 2, Math.ceil(camX + camera.width / scale));
  const maxTy = Math.min(maze.rows * 2, Math.ceil(camY + camera.height / scale));

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const px = (tx - camX) * scale;
      const py = (ty - camY) * scale;
      const cellX = Math.min(maze.cols - 1, Math.floor(tx / 2));
      const cellY = Math.min(maze.rows - 1, Math.floor(ty / 2));
      const explored = world.explored.has(cellY * maze.cols + cellX);
      const distCells = Math.hypot((tx + 0.5 - player.x) / 2, (ty + 0.5 - player.y) / 2);
      const light = Math.max(0, 1 - distCells / lanternCells);
      const bright = Math.min(1, (explored ? 0.21 : 0.09) + light * light * 0.95);
      const jitter = tileHash(tx, ty) * 0.07 - 0.035;

      if (isSolidTile(maze, tx, ty)) {
        // Walls merge into continuous raised stone: no per-tile outline,
        // only a lit lip where the wall meets open corridor.
        ctx.fillStyle = css(mix(WALL_DARK, WALL_LIT, Math.max(0, bright + jitter)));
        ctx.fillRect(px, py, scale + 0.5, scale + 0.5);
        ctx.fillStyle = css(mix(WALL_EDGE_DARK, WALL_EDGE_LIT, Math.max(0, bright)));
        if (!isSolidTile(maze, tx, ty - 1)) ctx.fillRect(px, py, scale + 0.5, 3);
        if (!isSolidTile(maze, tx - 1, ty)) ctx.fillRect(px, py, 3, scale + 0.5);
        if (!isSolidTile(maze, tx, ty + 1)) {
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fillRect(px, py + scale - 3.5, scale + 0.5, 3.5);
        }
        if (!isSolidTile(maze, tx + 1, ty)) {
          ctx.fillStyle = 'rgba(0,0,0,0.26)';
          ctx.fillRect(px + scale - 3, py, 3, scale + 0.5);
        }
        // Stone grain.
        ctx.fillStyle = `rgba(30,50,58,${0.10 + bright * 0.14})`;
        ctx.fillRect(px + tileHash(tx, ty, 61) * scale * 0.8, py + tileHash(tx, ty, 62) * scale * 0.8, scale * 0.18, 2);
        // Crystal clusters growing out of some walls.
        const crystal = tileHash(tx, ty, 31);
        if (crystal > 0.93) {
          const cx = px + scale * (0.3 + tileHash(tx, ty, 32) * 0.4);
          const cy = py + scale * 0.72;
          const hue = crystal > 0.965 ? '190,140,255' : '110,235,255';
          ctx.fillStyle = `rgba(${hue},${0.35 + bright * 0.6})`;
          for (const [ox, h] of [[-0.16, 0.42], [0, 0.62], [0.16, 0.36]]) {
            ctx.beginPath();
            ctx.moveTo(cx + ox * scale - scale * 0.09, cy);
            ctx.lineTo(cx + ox * scale, cy - h * scale);
            ctx.lineTo(cx + ox * scale + scale * 0.09, cy);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else {
        // Corridor floor is one continuous flooded surface, no tile grid.
        ctx.fillStyle = css(mix(FLOOR_DARK, FLOOR_LIT, Math.max(0, bright + jitter)));
        ctx.fillRect(px, py, scale + 0.5, scale + 0.5);
        // Floodwater sheen and grit.
        const puddle = tileHash(tx, ty, 47);
        if (puddle > 0.78) {
          ctx.fillStyle = `rgba(90,200,225,${0.05 + bright * 0.16})`;
          ctx.beginPath();
          ctx.ellipse(px + scale / 2, py + scale * 0.62, scale * 0.38, scale * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(255,240,200,${bright * 0.20})`;
        ctx.fillRect(px + tileHash(tx, ty, 51) * scale, py + tileHash(tx, ty, 52) * scale, 2, 2);
        void now;
      }
    }
  }
}

function glow(ctx, x, y, radius, color, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, `rgba(${color},${alpha})`);
  grad.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawExitGate(ctx, world, camera, now) {
  const { scale, camX, camY } = camera;
  const pos = cellCenter(world.maze, world.exit);
  const x = (pos.x - camX) * scale;
  const y = (pos.y - camY) * scale;
  const open = world.keysHeld >= KEYS_PER_LEVEL;
  const cellPx = scale * 2.35;
  // Beacon: a pillar of light that pierces the fog from anywhere.
  const beam = ctx.createLinearGradient(x, y - cellPx * 4.2, x, y);
  beam.addColorStop(0, 'rgba(120,255,215,0)');
  beam.addColorStop(1, `rgba(120,255,215,${open ? 0.42 : 0.24})`);
  ctx.fillStyle = beam;
  const beamW = cellPx * (0.34 + Math.sin(now * 2.2) * 0.04);
  ctx.fillRect(x - beamW / 2, y - cellPx * 4.2, beamW, cellPx * 4.2);
  glow(ctx, x, y, cellPx * 1.5, open ? '110,255,205' : '90,220,200', open ? 0.5 : 0.34);
  // Stone arch with a swirling portal.
  ctx.fillStyle = '#3d6a72';
  ctx.fillRect(x - cellPx * 0.46, y - cellPx * 0.42, cellPx * 0.16, cellPx * 0.92);
  ctx.fillRect(x + cellPx * 0.30, y - cellPx * 0.42, cellPx * 0.16, cellPx * 0.92);
  ctx.beginPath();
  ctx.arc(x, y - cellPx * 0.42, cellPx * 0.46, Math.PI, 0);
  ctx.lineTo(x + cellPx * 0.46, y - cellPx * 0.30);
  ctx.lineTo(x - cellPx * 0.46, y - cellPx * 0.30);
  ctx.closePath();
  ctx.fillStyle = '#4d828c';
  ctx.fill();
  const portal = ctx.createRadialGradient(x, y, 2, x, y, cellPx * 0.42);
  portal.addColorStop(0, open ? 'rgba(210,255,235,0.95)' : 'rgba(120,230,205,0.55)');
  portal.addColorStop(0.7, open ? 'rgba(70,230,180,0.75)' : 'rgba(40,140,140,0.45)');
  portal.addColorStop(1, 'rgba(10,60,70,0.15)');
  ctx.fillStyle = portal;
  ctx.beginPath();
  ctx.ellipse(x, y + cellPx * 0.04, cellPx * 0.30, cellPx * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(190,255,230,${0.5 + Math.sin(now * 3) * 0.25})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y + cellPx * 0.04, cellPx * 0.30, cellPx * 0.46, 0, now % (Math.PI * 2), (now % (Math.PI * 2)) + 4.2);
  ctx.stroke();
  // Key pips on the arch: amber as each ember key is held.
  for (let i = 0; i < KEYS_PER_LEVEL; i++) {
    const px = x + (i - 1) * cellPx * 0.26;
    const py = y - cellPx * 0.62;
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < world.keysHeld ? '#ffb84d' : 'rgba(20,40,48,0.9)';
    ctx.fill();
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  drawLabel(ctx, x, y - cellPx * 0.98,
    open ? 'EXIT GATE — OPEN' : `EXIT GATE — LOCKED ${world.keysHeld}/${KEYS_PER_LEVEL}`,
    open ? '#a9ffd9' : '#ffe9b0');
}

function drawKey(ctx, world, camera, key, now) {
  if (key.taken) return;
  const { scale, camX, camY } = camera;
  const pos = cellCenter(world.maze, key.cell);
  const x = (pos.x - camX) * scale;
  const y = (pos.y - camY) * scale + Math.sin(now * 2.6 + key.cell) * 2.5;
  const seen = world.seenKeys.has(key.cell);
  glow(ctx, x, y, scale * 1.7, '255,165,60', seen ? 0.55 : 0.30);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(now * 1.8 + key.cell) * 0.18);
  ctx.strokeStyle = '#ffcf7a';
  ctx.fillStyle = '#ffb84d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-scale * 0.28, 0, scale * 0.30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(scale * 0.62, 0);
  ctx.stroke();
  ctx.fillRect(scale * 0.34, 0, 3.5, scale * 0.30);
  ctx.fillRect(scale * 0.55, 0, 3.5, scale * 0.38);
  ctx.restore();
  if (seen) drawLabel(ctx, x, y - scale * 1.05, 'EMBER KEY', '#ffd98a');
}

function drawBrazier(ctx, world, camera, brazier, now) {
  const { scale, camX, camY } = camera;
  const pos = cellCenter(world.maze, brazier.cell);
  const x = (pos.x - camX) * scale;
  const y = (pos.y - camY) * scale;
  if (brazier.lit) glow(ctx, x, y - 4, scale * 1.9, '255,140,50', 0.42);
  ctx.fillStyle = '#2c454e';
  ctx.beginPath();
  ctx.moveTo(x - scale * 0.5, y + scale * 0.12);
  ctx.lineTo(x + scale * 0.5, y + scale * 0.12);
  ctx.lineTo(x + scale * 0.26, y + scale * 0.5);
  ctx.lineTo(x - scale * 0.26, y + scale * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 2, y + scale * 0.5, 4, scale * 0.3);
  if (brazier.lit) {
    const flicker = Math.sin(now * 11 + brazier.cell * 3) * 0.14 + Math.sin(now * 23 + brazier.cell) * 0.07;
    for (const [w, h, color] of [[0.34, 0.72, '#ff8a3d'], [0.22, 0.52, '#ffb84d'], [0.11, 0.34, '#fff0b0']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - scale * w, y + scale * 0.12);
      ctx.quadraticCurveTo(x + flicker * scale, y - scale * h, x + scale * w, y + scale * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(160,170,175,0.5)';
    ctx.beginPath();
    ctx.arc(x, y - scale * 0.2, scale * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShade(ctx, world, camera, now) {
  const shade = world.shade;
  const distCells = Math.hypot((shade.x - world.player.x) / 2, (shade.y - world.player.y) / 2);
  if (distCells > LANTERN_RADIUS + 2.5 && !world.explored.has(shade.cell)) return;
  const { scale, camX, camY } = camera;
  const x = (shade.x - camX) * scale;
  const y = (shade.y - camY) * scale + Math.sin(now * 3.1) * 2;
  const s = scale * 1.18;
  glow(ctx, x, y, s * 1.5, '130,80,255', 0.30);
  ctx.fillStyle = 'rgba(16,10,34,0.94)';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.95);
  ctx.quadraticCurveTo(x + s * 0.62, y - s * 0.55, x + s * 0.5, y + s * 0.55);
  for (let i = 0; i < 4; i++) {
    const tx = x + s * 0.5 - (i + 0.5) * s * 0.25;
    ctx.lineTo(tx, y + s * (0.78 + Math.sin(now * 6 + i * 1.7) * 0.12));
    ctx.lineTo(tx - s * 0.125, y + s * 0.55);
  }
  ctx.quadraticCurveTo(x - s * 0.62, y - s * 0.55, x, y - s * 0.95);
  ctx.fill();
  ctx.strokeStyle = 'rgba(170,130,255,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hollow eyes that track the keeper.
  const lookX = Math.sign(world.player.x - shade.x) * 2;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#e8dcff';
    ctx.beginPath();
    ctx.ellipse(x + side * s * 0.20 + lookX, y - s * 0.42, s * 0.085, s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (shade.active) drawLabel(ctx, x, y - s * 1.35, 'THE SHADE', '#d9c6ff');
}

function drawKeeper(ctx, world, camera, now) {
  const player = world.player;
  if (world.invulnerableTimer > 0 && Math.floor(now * 10) % 2 === 0 && world.state === 'playing') {
    ctx.globalAlpha = 0.45;
  }
  const { scale, camX, camY } = camera;
  const moving = Math.hypot(player.vx, player.vy) > 0.4;
  const bob = moving ? Math.abs(Math.sin(now * 11)) * 2.2 : Math.sin(now * 2) * 0.7;
  const x = (player.x - camX) * scale;
  const y = (player.y - camY) * scale - bob;
  const s = scale * 1.18;
  // Ground shadow and lantern halo.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.72, s * 0.42, s * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const lanternX = x + player.facing * s * 0.58;
  const lanternY = y + s * 0.18 + Math.sin(now * 5) * 1.4;
  glow(ctx, lanternX, lanternY, s * 2.6, '255,190,90', 0.5);
  // Cloak.
  ctx.fillStyle = '#14666b';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.92);
  ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.5, x + s * 0.46, y + s * 0.68);
  ctx.quadraticCurveTo(x, y + s * 0.52, x - s * 0.46, y + s * 0.68);
  ctx.quadraticCurveTo(x - s * 0.55, y - s * 0.5, x, y - s * 0.92);
  ctx.fill();
  ctx.strokeStyle = '#e8b45a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.40, y + s * 0.60);
  ctx.quadraticCurveTo(x, y + s * 0.44, x + s * 0.40, y + s * 0.60);
  ctx.stroke();
  // Hood and face in shadow, scarf.
  ctx.fillStyle = '#0d4a50';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.58, s * 0.40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c894';
  ctx.beginPath();
  ctx.arc(x + player.facing * 2, y - s * 0.54, s * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26303a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + player.facing * 2 + side * s * 0.11, y - s * 0.58, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#d96f4e';
  ctx.fillRect(x - s * 0.30, y - s * 0.30, s * 0.60, s * 0.17);
  // Arm and lantern.
  ctx.strokeStyle = '#14666b';
  ctx.lineWidth = s * 0.20;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + player.facing * s * 0.28, y - s * 0.05);
  ctx.lineTo(lanternX, lanternY - s * 0.22);
  ctx.stroke();
  ctx.fillStyle = '#3a2c18';
  ctx.fillRect(lanternX - s * 0.17, lanternY - s * 0.26, s * 0.34, s * 0.46);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(lanternX - s * 0.11, lanternY - s * 0.18, s * 0.22, s * 0.30);
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(lanternX, lanternY - s * 0.03, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawGuides(ctx, world, camera, now) {
  const { scale, camX, camY } = camera;
  const toScreen = (cell) => {
    const pos = cellCenter(world.maze, cell);
    return [(pos.x - camX) * scale, (pos.y - camY) * scale];
  };
  // Waypoint route along explored corridors.
  if (world.waypointPath && world.waypointPath.length > 1) {
    ctx.strokeStyle = 'rgba(140,230,255,0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -now * 26;
    ctx.beginPath();
    world.waypointPath.forEach((cell, i) => {
      const [x, y] = toScreen(cell);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Chalk marks.
  for (const cell of world.chalk) {
    const [x, y] = toScreen(cell);
    ctx.strokeStyle = 'rgba(240,248,255,0.95)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    const r = scale * 0.34;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  // Compass pulse arrow around the keeper.
  if (world.compassTimer > 0 && world.compassTarget !== null) {
    const target = cellCenter(world.maze, world.compassTarget);
    const angle = Math.atan2(target.y - world.player.y, target.x - world.player.x);
    const px = (world.player.x - camX) * scale;
    const py = (world.player.y - camY) * scale;
    const dist = scale * (1.25 + Math.sin(now * 6) * 0.12);
    const ax = px + Math.cos(angle) * dist;
    const ay = py + Math.sin(angle) * dist;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = '#8ce6ff';
    ctx.beginPath();
    ctx.moveTo(scale * 0.42, 0);
    ctx.lineTo(-scale * 0.26, -scale * 0.26);
    ctx.lineTo(-scale * 0.12, 0);
    ctx.lineTo(-scale * 0.26, scale * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(140,230,255,${0.25 + world.compassTimer * 0.15})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, dist, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawWorld(ctx, world, width, height, now) {
  const camera = computeCamera(world, width, height);
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#071a24');
  bg.addColorStop(1, '#04101a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake * 14, (Math.random() - 0.5) * world.shake * 14);
  }
  drawTiles(ctx, world, camera, now);

  // Start marker: a worn circle where the keeper wakes.
  const startPos = cellCenter(world.maze, world.start);
  const sx = (startPos.x - camera.camX) * camera.scale;
  const sy = (startPos.y - camera.camY) * camera.scale;
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(sx, sy, camera.scale * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawLabel(ctx, sx, sy + camera.scale * 1.15, 'START', '#cfe8dd');

  drawGuides(ctx, world, camera, now);
  for (const brazier of world.braziers) drawBrazier(ctx, world, camera, brazier, now);
  for (const key of world.keys) drawKey(ctx, world, camera, key, now);
  drawExitGate(ctx, world, camera, now);
  drawShade(ctx, world, camera, now);
  drawKeeper(ctx, world, camera, now);

  for (const p of world.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = `rgba(${p.color},${alpha})`;
    ctx.beginPath();
    ctx.arc((p.x - camera.camX) * camera.scale, (p.y - camera.camY) * camera.scale,
      Math.max(1.4, p.size * camera.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Lantern vignette: darkness closes in as oil runs out.
  const px = (world.player.x - camera.camX) * camera.scale;
  const py = (world.player.y - camera.camY) * camera.scale;
  const radius = Math.max(width, height) * (0.42 + (world.oil / 100) * 0.38);
  const vignette = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
  vignette.addColorStop(0, 'rgba(2,8,14,0)');
  vignette.addColorStop(1, `rgba(2,8,14,${world.oil < 25 ? 0.78 : 0.58})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  if (world.oil < 25 && world.state === 'playing') {
    const pulse = 0.5 + Math.sin(now * 5) * 0.5;
    drawLabel(ctx, width / 2, 26, '⚠ LANTERN OIL LOW — FIND A BRAZIER', `rgba(255,${150 + pulse * 60},90,1)`);
  }
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(${world.flashColor},${world.flash * 0.55})`;
    ctx.fillRect(0, 0, width, height);
  }
  return camera;
}
