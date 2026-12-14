// Boot and the frame loop.
//
// The canvas always presents the same 1280×800 logical field, scaled
// to fit the window and multiplied by the device pixel ratio so lines
// stay crisp.  Simulation runs on a fixed 60 Hz accumulator whatever
// the display refresh is; rendering simply paints the latest state.
//
// With ?shot=<name> the page stages one frozen judge scene, paints a
// single frame and never starts the loop — screenshots are then a
// pure function of the seed.
import { FIELD, FIXED_STEP, phaseForClock } from "./config.js";
import { createWorld, stepWorld } from "./world.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { drawScene } from "./render.js";
import { drawHud } from "./hud.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { alpha: false });
const statusLine = document.getElementById("status");

const query = new URLSearchParams(window.location.search);
const seed = query.get("seed") || "glasswater";
const shotName = query.get("shot");

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio(seed);
const view = { shot: Boolean(shotName), width: FIELD.width, height: FIELD.height };

let announced = "";
let accumulator = 0;
let previousTimestamp = 0;

// Fit the field into the window, preserving aspect, and size the
// backing store for the display's pixel density.
function fitCanvas() {
  const scale = Math.min(
    window.innerWidth / FIELD.width,
    window.innerHeight / FIELD.height,
  );
  const cssWidth = FIELD.width * scale;
  const cssHeight = FIELD.height * scale;
  const density = window.devicePixelRatio || 1;
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.max(1, Math.round(cssWidth * density));
  canvas.height = Math.max(1, Math.round(cssHeight * density));
  paint();
}

// Screen-reader line: mode, phase and the current hint, updated only
// when something actually changes so it does not chatter every frame.
function announce() {
  const line = `${world.mode}. ${phaseForClock(world.clockMin)}. ${world.message}`;
  if (line !== announced) {
    statusLine.textContent = line;
    announced = line;
  }
}

function paint() {
  ctx.setTransform(
    canvas.width / FIELD.width, 0,
    0, canvas.height / FIELD.height,
    0, 0,
  );
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawScene(ctx, world, view);
  drawHud(ctx, world, view);
  announce();
}

// Drain the sound queue the simulation filled during its steps.
function playQueuedSounds() {
  audio.setMuted(world.muted);
  for (const name of world.sounds) audio.play(name);
  world.sounds.length = 0;
}

function frame(timestamp) {
  if (previousTimestamp === 0) previousTimestamp = timestamp;
  // Clamp long hitches (tab switch, GC) so the lake does not lurch.
  const elapsed = Math.min(0.1, (timestamp - previousTimestamp) / 1000);
  previousTimestamp = timestamp;
  accumulator += elapsed;
  while (accumulator >= FIXED_STEP) {
    stepWorld(world, FIXED_STEP, input);
    input.endFrame();
    accumulator -= FIXED_STEP;
  }
  playQueuedSounds();
  paint();
  window.requestAnimationFrame(frame);
}

// Audio may only start inside a gesture; the first key or press does.
function unlockSound() {
  if (!shotName) audio.unlock();
}

window.addEventListener("resize", fitCanvas);
window.addEventListener("keydown", unlockSound);
canvas.addEventListener("pointerdown", unlockSound);
document.addEventListener("visibilitychange", () => {
  previousTimestamp = 0;
  accumulator = 0;
  if (document.hidden && world.mode !== "title" && !shotName) {
    world.paused = true;
  }
});

if (shotName) {
  stageShot(world, shotName);
  audio.setMuted(true);
}
fitCanvas();
if (!shotName) window.requestAnimationFrame(frame);
