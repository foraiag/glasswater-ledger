// Turning browser events into something the simulation can poll.
//
// The world steps at a fixed 60 Hz and asks questions like "is Space
// held?" and "was Enter pressed since last step?".  This module keeps
// three sets — held, freshly pressed, freshly released — plus the
// pointer in logical canvas coordinates.  Presses are consumed exactly
// once; endFrame() sweeps whatever nobody claimed so a press can never
// leak into a later step and fire twice.
import { FIELD } from "./config.js";

// Keys the page itself must not scroll or tab away on.
const SWALLOWED = new Set([
  "Space", "Tab",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    released: new Set(),
    wheel: 0,
    mouse: {
      x: 815, y: 460,
      down: false, pressed: false, released: false, moved: false,
    },

    consumePress(code) {
      const wasPressed = this.pressed.has(code);
      this.pressed.delete(code);
      return wasPressed;
    },
    consumeRelease(code) {
      const wasReleased = this.released.has(code);
      this.released.delete(code);
      return wasReleased;
    },
    consumeClick() {
      const wasClicked = this.mouse.pressed;
      this.mouse.pressed = false;
      return wasClicked;
    },
    // Called after every fixed step: edges live for one step only.
    endFrame() {
      this.pressed.clear();
      this.released.clear();
      this.mouse.pressed = false;
      this.mouse.released = false;
      this.mouse.moved = false;
      this.wheel = 0;
    },
  };

  // Pointer position mapped from CSS pixels into the 1280×800 field,
  // so aiming works the same at any window size or pixel density.
  function trackPointer(event) {
    const box = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - box.left) * FIELD.width / box.width;
    input.mouse.y = (event.clientY - box.top) * FIELD.height / box.height;
    input.mouse.moved = true;
  }

  window.addEventListener("keydown", (event) => {
    if (SWALLOWED.has(event.code)) event.preventDefault();
    // Auto-repeat must not look like a fresh press.
    if (!input.keys.has(event.code)) input.pressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.code);
    input.released.add(event.code);
  });

  canvas.addEventListener("pointermove", trackPointer);
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    trackPointer(event);
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    input.mouse.down = true;
    input.mouse.pressed = true;
  });
  const letGo = () => {
    input.mouse.down = false;
    input.mouse.released = true;
  };
  window.addEventListener("pointerup", (event) => {
    if (event.button === 0) letGo();
  });
  canvas.addEventListener("pointercancel", letGo);

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    input.wheel += event.deltaY;
  }, { passive: false });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  // Losing focus mid-hold must not leave Space stuck down forever.
  window.addEventListener("blur", () => {
    input.keys.clear();
    input.pressed.clear();
    input.mouse.down = false;
    input.mouse.pressed = false;
  });

  return input;
}
