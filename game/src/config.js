// Glasswater Ledger — static facts about the lake and the page.
//
// Everything in this module is a constant or a tiny pure helper.  The
// simulation, painter and instruments all read from here so a coordinate
// or a colour is written down exactly once.  Coordinates are logical
// pixels on a 1280×800 canvas, whatever the real window size is.

export const FIELD = Object.freeze({ width: 1280, height: 800 });

// The fishing day, in minutes after midnight: 05:30 through 19:30.
export const DAY_START = 330;
export const DAY_END = 1170;
// One real second of play moves the lake clock by 1⅓ minutes, so a
// whole dawn-to-dusk day lasts about ten and a half minutes.
export const GAME_MINUTES_PER_SECOND = 60 / 45;
export const FIXED_STEP = 1 / 60;
// How long the float stays plunged before the fish is gone.
export const HOOK_WINDOW = 0.58;
// Y of the surface line where sky hands over to water.
export const WATERLINE = 304;

// ---------------------------------------------------------------- spots
// Four places to stand.  `minimumCast` is the distance (metres) a cast
// must reach before the spot's real fish will look at the lure; short
// casts only meet the little shoreline species.  `biteRate` scales how
// soon something bites, `snag` is the chance a nibble is really a weed.
function spot(id, name, depth, description, minimumCast, biteRate, snag, water, bottom, feature) {
  return {
    id,
    name,
    label: name.toUpperCase(),
    depth,
    description,
    minimumCast,
    biteRate,
    snag,
    water,
    bottom,
    feature,
  };
}

export const SPOTS = [
  spot("reeds", "Reed Shallows", "1–3 m",
    "Quick silver in the morning reeds.",
    12, 1.2, 0.015, "#316f69", "#163e43", "reeds"),
  spot("lilies", "Lily Cove", "3–6 m",
    "Quiet water. Watch the lily stems.",
    20, 0.94, 0.09, "#326e68", "#153b42", "lilies"),
  spot("pier", "Sunken Pier", "5–10 m",
    "Old timber shelters hungry hunters.",
    28, 1.05, 0.055, "#2a6472", "#142e42", "posts"),
  spot("channel", "Deep Channel", "12–26 m",
    "Cast beyond 50 m for deep-water giants.",
    50, 0.82, 0.01, "#28586c", "#111f39", "deep"),
];

// ---------------------------------------------------------------- phases
export const PHASES = ["Dawn", "Morning", "Midday", "Afternoon", "Dusk"];

// Boundaries are minutes after midnight: dawn until 07:30, morning
// until 11:00, midday until 14:00, afternoon until 17:30, then dusk.
const PHASE_BOUNDS = [450, 660, 840, 1050];

export function phaseForClock(minutes) {
  for (let i = 0; i < PHASE_BOUNDS.length; i++) {
    if (minutes < PHASE_BOUNDS[i]) return PHASES[i];
  }
  return "Dusk";
}

// One painted palette per phase.  `dusk` (0..1) drives lantern glow,
// fireflies and how warm the light feels.
function palette(skyTop, skyBottom, mountain, far, pine, water, light, mist, dusk) {
  return { skyTop, skyBottom, mountain, far, pine, water, light, mist, dusk };
}

export const PALETTES = {
  Dawn: palette("#53677e", "#efbd7f", "#777c91", "#a0a0ab", "#344f59",
    "#447c7c", "#ffe0a0", "#e8d6bb", 0.75),
  Morning: palette("#789ca9", "#e8d8af", "#6c8996", "#a0b0b0", "#31575d",
    "#378185", "#fff0bd", "#e4e6cf", 0.2),
  Midday: palette("#709eaf", "#c6ded3", "#668896", "#96afb4", "#29565b",
    "#287c81", "#fff4cf", "#cce2d9", 0),
  Afternoon: palette("#7d8ca8", "#efd3a5", "#777f9b", "#a3a2b6", "#3d5366",
    "#3e737e", "#ffe4ad", "#d7cbd0", 0.35),
  Dusk: palette("#323c65", "#bd8d9a", "#5b547c", "#88748d", "#29384e",
    "#3d526f", "#f3c6a3", "#c2aab9", 1),
};

// ---------------------------------------------------------------- layout
// Rectangles the HUD paints and the simulation hit-tests.  Keeping them
// here means a button can never be drawn in one place and clicked in
// another.
export const UI = {
  ledger: { x: 52, y: 112, w: 1176, h: 600 },
  ledgerButton: { x: 1090, y: 16, w: 166, h: 46 },
  sell: { x: 827, y: 195, w: 370, h: 46 },
  shopX: 827,
  shopY: 261,
  shopW: 370,
  shopRowH: 38,
  logRows: 8,
  logY: 251,
  logRowH: 39,
  catchContinue: { x: 491, y: 610, w: 298, h: 42 },
  signs: { x: 24, y: 586, w: 186, h: 30, gap: 5 },
};

// The four wooden spot signs stacked on the dock, top to bottom.
export function signRect(index) {
  const s = UI.signs;
  return { x: s.x, y: s.y + index * (s.h + s.gap), w: s.w, h: s.h };
}

// ---------------------------------------------------------------- helpers
export function clamp(value, low, high) {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

export function lerp(a, b, amount) {
  return a + (b - a) * amount;
}

// 367 -> "06:07".  Fractional minutes are truncated, never rounded up,
// so the clock never shows a minute that has not started.
export function clockLabel(minutes) {
  const whole = Math.floor(minutes);
  const hh = String(Math.floor(whole / 60)).padStart(2, "0");
  const mm = String(whole % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function insideRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w &&
    y >= rect.y && y <= rect.y + rect.h;
}
