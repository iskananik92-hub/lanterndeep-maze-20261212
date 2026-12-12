// Keyboard and mouse input. Movement keys are polled each frame for smooth
// diagonals; one-shot actions (compass, pause, chalk…) fire as callbacks.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, handlers) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    handlers.onAnyKey?.();
    if (event.code === 'Space') handlers.onCompass?.();
    if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause?.();
    if (event.code === 'KeyR') handlers.onRestart?.();
    if (event.code === 'KeyM') handlers.onMute?.();
    if (event.code === 'KeyC') handlers.onClearChalk?.();
    if (event.code === 'Enter') handlers.onConfirm?.();
    if (event.code === 'Digit1') handlers.onLevel?.(0);
    if (event.code === 'Digit2') handlers.onLevel?.(1);
    if (event.code === 'Digit3') handlers.onLevel?.(2);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onAnyKey?.();
    handlers.onCanvasClick?.(px, py, event.button);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    // Normalised movement vector plus dash flag, read once per frame.
    readMovement() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) { x += dir[0]; y += dir[1]; }
      }
      const len = Math.hypot(x, y);
      if (len > 0) { x /= len; y /= len; }
      return { x, y, dash: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
  };
}
