// Boot, game loop, HUD, and overlays. Everything else lives in its own file:
// maze.js (generation), world.js (rules), render.js + minimap.js (drawing),
// input.js, audio.js, shots.js (preset screenshot states).
import { LEVELS, KEYS_PER_LEVEL } from './config.js';
import { createWorld, updateWorld, fireCompass, placeChalk, clearChalk, exploredPercent } from './world.js';
import { drawWorld, screenToCell } from './render.js';
import { drawMinimap } from './minimap.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShotState } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const minimapCtx = minimap.getContext('2d');
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shotKind = params.get('shot');
let seed = params.get('seed') ?? (shotKind ? '7' : String(1 + Math.floor(Math.random() * 99999)));
let levelIndex = shotKind === 'deep' ? 2 : 0;
let world = createWorld(levelIndex, seed);
let screen = 'start'; // start | playing | paused | won
let lastCamera = null;
let bestSavedForRun = false;

if (shotKind) {
  screen = applyShotState(world, shotKind);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function bestTime(level) {
  try {
    const raw = localStorage.getItem(`lanterndeep-best-${level}`);
    return raw ? Number(raw) : null;
  } catch { return null; }
}

function saveBestTime(level, seconds) {
  try {
    const current = bestTime(level);
    if (current === null || seconds < current) {
      localStorage.setItem(`lanterndeep-best-${level}`, String(seconds));
      return true;
    }
  } catch { /* private mode: best times simply do not persist */ }
  return false;
}

function startLevel(index, nextScreen = 'playing') {
  levelIndex = index;
  world = createWorld(levelIndex, seed);
  screen = nextScreen;
  bestSavedForRun = false;
  renderOverlay();
}

function objectiveText() {
  if (screen === 'won') return 'You escaped the cavern. The lantern still burns.';
  if (world.keysHeld >= KEYS_PER_LEVEL) return '✦ Gate open — reach the EXIT GATE beacon!';
  return `Find ${KEYS_PER_LEVEL - world.keysHeld} more ember key(s), then reach the EXIT GATE.`;
}

function renderOverlay() {
  const overlay = $('overlay');
  if (screen === 'playing') {
    overlay.style.display = 'none';
    overlay.innerHTML = '';
    return;
  }
  overlay.style.display = 'flex';
  if (screen === 'start') {
    const levelButtons = LEVELS.map((level, i) => {
      const best = bestTime(i);
      return `<button class="btn level-btn" data-level="${i}">
        <b>${i + 1} · ${level.name}</b><span>${level.cols}×${level.rows} maze${best ? ` · best ${formatTime(best)}` : ''}</span>
      </button>`;
    }).join('');
    overlay.innerHTML = `<div class="card">
      <div class="card-kicker">A flooded crystal cavern · one lantern · one way out</div>
      <h2><span style="color:#ffb84d">✦</span> Lanterndeep</h2>
      <p>You are the lantern-keeper. The cavern flooded, the gate sealed itself,
      and three <b class="amber">ember keys</b> scattered into the dark.
      Find them, keep your oil burning at the braziers, and stay ahead of <b class="violet">the shade</b>.</p>
      <div class="howto">
        <span><kbd>WASD</kbd> / <kbd>←↑↓→</kbd> move</span>
        <span><kbd>Shift</kbd> dash</span>
        <span><kbd>Space</kbd> compass pulse</span>
        <span><kbd>Click</kbd> chalk + waypoint</span>
        <span><kbd>R</kbd> restart</span>
        <span><kbd>P</kbd> pause · <kbd>M</kbd> mute</span>
      </div>
      <div class="level-row">${levelButtons}</div>
      <button class="btn primary" id="startBtn">▶ Enter the cavern (Level ${levelIndex + 1})</button>
      <div class="card-foot">Seed ${seed} · wrong turns burn oil — the map only fills where you have been</div>
    </div>`;
    $('startBtn').addEventListener('click', () => { audio.unlock(); screen = 'playing'; renderOverlay(); });
    overlay.querySelectorAll('[data-level]').forEach((btn) =>
      btn.addEventListener('click', () => { audio.unlock(); startLevel(Number(btn.dataset.level)); }));
  } else if (screen === 'paused') {
    overlay.innerHTML = `<div class="card small">
      <h2>❚❚ Paused</h2>
      <p>The lantern waits. Oil, shade, and clock are frozen.</p>
      <button class="btn primary" id="resumeBtn">▶ Resume</button>
      <button class="btn" id="restartBtn">↺ Restart level</button>
    </div>`;
    $('resumeBtn').addEventListener('click', () => { screen = 'playing'; renderOverlay(); });
    $('restartBtn').addEventListener('click', () => startLevel(levelIndex));
  } else if (screen === 'won') {
    const best = bestTime(levelIndex);
    const isLast = levelIndex >= LEVELS.length - 1;
    overlay.innerHTML = `<div class="card">
      <div class="card-kicker">Level ${levelIndex + 1} · ${world.level.name} complete</div>
      <h2>✦ You escaped!</h2>
      <div class="rating">${world.rating}</div>
      <table class="stats">
        <tr><td>Time</td><td>${formatTime(world.finishedAt)}${world.penaltySeconds ? ` (incl. +${world.penaltySeconds}s penalties)` : ''}</td></tr>
        <tr><td>Steps</td><td>${world.steps} <span class="dim">(par ${world.parSteps})</span></td></tr>
        <tr><td>Ember keys</td><td>${world.keysHeld} / ${KEYS_PER_LEVEL}</td></tr>
        <tr><td>Map explored</td><td>${exploredPercent(world)}%</td></tr>
        <tr><td>Best time</td><td>${best ? formatTime(best) : formatTime(world.finishedAt)}</td></tr>
      </table>
      <button class="btn primary" id="nextBtn">${isLast ? '▶ Play the Deep again' : `▶ Next: ${LEVELS[levelIndex + 1].name}`}</button>
      <button class="btn" id="againBtn">↺ Replay this level</button>
    </div>`;
    $('nextBtn').addEventListener('click', () => startLevel(isLast ? levelIndex : levelIndex + 1));
    $('againBtn').addEventListener('click', () => startLevel(levelIndex));
  }
}

function updateHud() {
  $('hudTime').textContent = formatTime(world.time);
  $('hudSteps').textContent = String(world.steps);
  $('hudKeys').innerHTML =
    `<span class="key-on">${'◆'.repeat(world.keysHeld)}</span><span class="key-off">${'◇'.repeat(KEYS_PER_LEVEL - world.keysHeld)}</span> ${world.keysHeld}/${KEYS_PER_LEVEL}`;
  $('hudLevel').textContent = `${levelIndex + 1} · ${world.level.name}`;
  const oil = Math.max(0, Math.round(world.oil));
  $('oilFill').style.width = `${oil}%`;
  $('oilFill').style.background = oil < 25
    ? 'linear-gradient(90deg,#e5484d,#ff8a3d)'
    : 'linear-gradient(90deg,#ff8a3d,#ffd98a)';
  $('oilText').textContent = `${oil}%`;
  $('staminaFill').style.width = `${Math.round(world.stamina)}%`;
  $('compassText').textContent = `Compass × ${world.compassCharges} — Space`;
  $('mapPct').textContent = `MAP ${exploredPercent(world)}% EXPLORED`;
  $('objective').textContent = objectiveText();
  $('seedText').textContent = `Seed ${seed} · ${world.maze.cols}×${world.maze.rows}`;
  const toast = $('toast');
  if (world.messageTimer > 0 && world.message) {
    toast.textContent = world.message;
    toast.style.opacity = '1';
  } else {
    toast.style.opacity = '0';
  }
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(640, Math.round(rect.width));
  canvas.height = Math.max(420, Math.round(rect.height));
}
window.addEventListener('resize', resizeCanvas);

const input = createInput(canvas, {
  onAnyKey: () => audio.unlock(),
  onCompass: () => {
    if (screen === 'playing' && fireCompass(world)) audio.play('compass');
  },
  onPause: () => {
    if (screen === 'playing') { screen = 'paused'; renderOverlay(); }
    else if (screen === 'paused') { screen = 'playing'; renderOverlay(); }
  },
  onRestart: () => { if (screen !== 'start') startLevel(levelIndex); },
  onMute: () => { $('muteBtn').textContent = audio.toggleMute() ? '♪̸ Muted (M)' : '♪ Sound (M)'; },
  onClearChalk: () => clearChalk(world),
  onConfirm: () => {
    if (screen === 'start') { screen = 'playing'; renderOverlay(); }
    else if (screen === 'won') startLevel(Math.min(levelIndex + 1, LEVELS.length - 1));
  },
  onLevel: (index) => startLevel(index),
  onCanvasClick: (px, py, button) => {
    if (screen !== 'playing' || !lastCamera) return;
    if (button === 2) { clearChalk(world); return; }
    const cell = screenToCell(world, lastCamera, px, py);
    if (cell !== null && placeChalk(world, cell)) audio.play('chalk');
  },
});

$('compassBtn').addEventListener('click', () => {
  audio.unlock();
  if (screen === 'playing' && fireCompass(world)) audio.play('compass');
});
$('pauseBtn').addEventListener('click', () => {
  if (screen === 'playing') { screen = 'paused'; renderOverlay(); }
  else if (screen === 'paused') { screen = 'playing'; renderOverlay(); }
});
$('restartBtnSide').addEventListener('click', () => startLevel(levelIndex));
$('muteBtn').addEventListener('click', () => {
  $('muteBtn').textContent = audio.toggleMute() ? '♪̸ Muted (M)' : '♪ Sound (M)';
});
$('newSeedBtn').addEventListener('click', () => {
  seed = String(1 + Math.floor(Math.random() * 99999));
  startLevel(levelIndex, screen === 'start' ? 'start' : 'playing');
});
document.querySelectorAll('[data-side-level]').forEach((btn) =>
  btn.addEventListener('click', () => startLevel(Number(btn.dataset.sideLevel))));

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  const now = timestamp / 1000;
  if (screen === 'playing' && !shotKind) {
    const events = updateWorld(world, input.readMovement(), dt);
    for (const event of events) audio.play(event);
    if (world.state === 'won') {
      screen = 'won';
      if (!bestSavedForRun) {
        saveBestTime(levelIndex, world.finishedAt);
        bestSavedForRun = true;
      }
      renderOverlay();
    }
  }
  lastCamera = drawWorld(ctx, world, canvas.width, canvas.height, now);
  drawMinimap(minimapCtx, world, minimap.width, minimap.height, now);
  updateHud();
  requestAnimationFrame(frame);
}

resizeCanvas();
renderOverlay();
requestAnimationFrame(frame);
