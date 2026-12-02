// Ember GP — input: keyboard driving plus mouse (menu buttons and boost).
// Keys are tracked by code so layouts do not matter; the game also listens for
// the first pointer or key gesture so the audio engine can start.
export const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  boost: false, // Space, Shift, or holding the mouse button on the canvas
  keyBoost: false,
  mouseBoost: false,
  pointerX: 0,
  pointerY: 0,
  pointerDown: false,
  anyGesture: false,
};

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'keyBoost', ShiftLeft: 'keyBoost', ShiftRight: 'keyBoost',
};

// Boost comes from a key OR the mouse; each source releases on its own.
function refreshBoost() {
  input.boost = input.keyBoost || input.mouseBoost;
}

export function bindInput(canvas, onAction) {
  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      input[name] = true;
      refreshBoost();
      if (name === 'keyBoost' || name === 'up') e.preventDefault();
    }
    input.anyGesture = true;
    if (onAction) onAction(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      input[name] = false;
      refreshBoost();
    }
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.keyBoost = input.mouseBoost = false;
    refreshBoost();
  });
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.pointerX = e.clientX - rect.left;
    input.pointerY = e.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.pointerX = e.clientX - rect.left;
    input.pointerY = e.clientY - rect.top;
    input.pointerDown = true;
    input.mouseBoost = true; // holding the mouse is a boost, like a pedal
    refreshBoost();
    input.anyGesture = true;
    if (onAction) onAction('PointerDown');
  });
  window.addEventListener('pointerup', () => {
    input.pointerDown = false;
    input.mouseBoost = false;
    refreshBoost();
  });
}

// Hit test for a clickable rectangle in canvas CSS pixels.
export function hitRect(x, y, w, h) {
  return input.pointerX >= x && input.pointerX <= x + w &&
    input.pointerY >= y && input.pointerY <= y + h;
}
