// Input: keyboard + mouse, in one place. The game polls this each frame;
// menus read the mouse clicks, driving reads the held keys.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last poll, then cleared
  const mouse = { x: 0, y: 0, clicked: false, down: false };

  const codeOf = (e) => e.code;

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(codeOf(e));
    keys.add(codeOf(e));
  });
  window.addEventListener('keyup', (e) => keys.delete(codeOf(e)));
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    keys,
    mouse,
    /** True while any of the codes is held. */
    held(...codes) { return codes.some((c) => keys.has(c)); },
    /** True once for a key pressed since the last call to endFrame. */
    wasPressed(...codes) { return codes.some((c) => pressed.has(c)); },
    /** Call at the end of each frame: clears one-shot presses and clicks. */
    endFrame() { pressed.clear(); mouse.clicked = false; },
  };
}
