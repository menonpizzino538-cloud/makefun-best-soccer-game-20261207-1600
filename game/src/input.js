// Striker Showdown — keyboard and mouse input, kept in one small place so the
// match logic never touches the DOM directly.

export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shootPressed: false,
    passPressed: false,
    // Edge-triggered actions, consumed once per frame by main.js.
    shootQueued: false,
    passQueued: false,
    startQueued: false,
    pauseQueued: false,
    restartQueued: false,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    const field = KEYMAP[event.code];
    if (field) {
      input[field] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      input.shootPressed = true;
      input.shootQueued = true;
      event.preventDefault();
    } else if (event.code === 'KeyX') {
      input.passPressed = true;
      input.passQueued = true;
    } else if (event.code === 'Enter') {
      input.startQueued = true;
    } else if (event.code === 'KeyP') {
      input.pauseQueued = true;
    } else if (event.code === 'KeyR') {
      input.restartQueued = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const field = KEYMAP[event.code];
    if (field) input[field] = false;
    if (event.code === 'Space') input.shootPressed = false;
    if (event.code === 'KeyX') input.passPressed = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
    input.mouseDown = true;
    input.shootQueued = true;
    input.startQueued = true;
  });
  window.addEventListener('pointerup', () => {
    input.mouseDown = false;
  });
  // Losing the window must not leave a key stuck down.
  window.addEventListener('blur', () => {
    for (const key of ['up', 'down', 'left', 'right', 'sprint']) input[key] = false;
    input.mouseDown = false;
  });
}
