// Ember Strikers — keyboard and mouse input.
// Movement is continuous; shots, passes and menu keys are edges: each
// press is reported once, then cleared when the game consumes the frame.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 640, y: 360, inside: false };

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas.width) / r.width,
      y: ((e.clientY - r.top) * canvas.height) / r.height,
    };
  }

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    pressed.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  }
  function onMouseDown(e) {
    if (e.button === 0) pressed.add('MouseLeft');
    if (e.button === 2) pressed.add('MouseRight');
  }
  function onContextMenu(e) {
    e.preventDefault();
  }
  function onMouseLeave() {
    mouse.inside = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('mouseleave', onMouseLeave);

  // Read this frame's input. Call once per frame, then consume().
  function read() {
    let mx = 0;
    let my = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    return {
      mx,
      my,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      aimX: mouse.x,
      aimY: mouse.y,
      shoot: pressed.has('MouseLeft') || pressed.has('Space'),
      pass: pressed.has('MouseRight') || pressed.has('KeyX'),
      start: pressed.has('Enter') || pressed.has('MouseLeft'),
      pause: pressed.has('KeyP'),
      restart: pressed.has('KeyR'),
      mute: pressed.has('KeyM'),
    };
  }

  function consume() {
    pressed.clear();
  }

  return { mouse, read, consume };
}
