// input.js — mouse steering plus WASD/arrow keys. The ship chases the pointer when the
// mouse has moved recently; otherwise the keys drive it. One-shot key presses (start,
// restart, pause, mute) are queued for the main loop to consume.

const keysDown = new Set();
const pressedQueue = [];
let mouseX = 480;
let mouseY = 560;
let mouseSeenAt = -Infinity;
let canvasEl = null;

/** Convert a pointer event to canvas coordinates (the canvas is CSS-scaled). */
function toCanvasCoords(event) {
  const rect = canvasEl.getBoundingClientRect();
  mouseX = (event.clientX - rect.left) * (canvasEl.width / rect.width);
  mouseY = (event.clientY - rect.top) * (canvasEl.height / rect.height);
  mouseSeenAt = performance.now();
}

export function initInput(canvas, onFirstGesture) {
  canvasEl = canvas;
  window.addEventListener('pointermove', toCanvasCoords);
  window.addEventListener('pointerdown', (event) => {
    toCanvasCoords(event);
    pressedQueue.push('confirm');
    onFirstGesture();
  });
  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (!keysDown.has(code)) {
      if (code === 'Enter' || code === 'Space') pressedQueue.push('confirm');
      if (code === 'KeyR') pressedQueue.push('restart');
      if (code === 'KeyP' || code === 'Escape') pressedQueue.push('pause');
      if (code === 'KeyM') pressedQueue.push('mute');
    }
    keysDown.add(code);
    onFirstGesture();
  });
  window.addEventListener('keyup', (event) => keysDown.delete(event.code));
  window.addEventListener('blur', () => keysDown.clear());
}

/** True when the mouse moved within the last 2.5 seconds (it outranks the keys). */
export function mouseIsDriving(nowMs) {
  return nowMs - mouseSeenAt < 2500;
}

export function mouseTarget() {
  return { x: mouseX, y: mouseY };
}

/** Keyboard steering vector, each axis -1..1 (diagonals normalised by the caller). */
export function keyVector() {
  let x = 0;
  let y = 0;
  if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) x -= 1;
  if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) x += 1;
  if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) y -= 1;
  if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) y += 1;
  return { x, y };
}

/** Drain one queued one-shot press ('confirm' | 'restart' | 'pause' | 'mute'), or null. */
export function nextPress() {
  return pressedQueue.length ? pressedQueue.shift() : null;
}
