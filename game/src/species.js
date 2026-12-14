// The eleven fish of Glasswater Lake, and how each one is painted.
//
// A species row carries everything both halves of the game need: the
// simulation reads odds, spots, phases, size range, value and fight
// strength; the painter reads body shape, depth, colours, pattern,
// tail and fin.  Fish are drawn in a normalised space roughly one
// unit long (nose at +0.5, tail root at −0.43), so the same path
// serves a 330 px catch portrait and a faint silhouette under water.

function species(id, name, rarity, odds, spots, phases, min, max,
  baseValue, strength, mass, shape, depth, colors, pattern, tail, fin) {
  return {
    id, name, rarity, odds, spots, phases, min, max,
    baseValue, strength, mass, shape, depth, colors, pattern, tail, fin,
  };
}

// spots: 0 reeds, 1 lilies, 2 pier, 3 channel (see config.js).
// min/max are centimetres; mass scales weight with the cube of length.
export const SPECIES = [
  species("sunperch", "Sunperch", "Common", 22, [0, 2],
    ["Dawn", "Morning"], 14, 31, 8, 0.8, 0.013,
    "round", 0.26, ["#eac76b", "#b57a38", "#f9e8ac"], "bars", "fork", "#b66f35"),
  species("dace", "Reed Dace", "Common", 30, [0],
    ["Dawn", "Morning", "Afternoon"], 10, 24, 5, 0.6, 0.009,
    "slender", 0.13, ["#c3dacc", "#527e82", "#f0e9bd"], "stripe", "fork", "#b99c68"),
  species("carp", "Mirror Carp", "Uncommon", 15, [1, 2],
    ["Midday", "Afternoon"], 34, 86, 27, 1.35, 0.016,
    "round", 0.28, ["#d2ad68", "#666d53", "#f0d7a0"], "mirror", "broad", "#9e704c"),
  species("eel", "Glass Eel", "Uncommon", 13, [3],
    ["Dawn", "Dusk"], 42, 95, 32, 1.1, 0.0024,
    "eel", 0.075, ["#9acfc4", "#376a79", "#d5f1d4"], "glass", "ribbon", "#65a39f"),
  species("catfish", "Dusk Catfish", "Uncommon", 17, [3, 1],
    ["Dusk", "Afternoon"], 40, 102, 31, 1.45, 0.012,
    "cat", 0.21, ["#8c9eae", "#3d526d", "#d3cbb8"], "spots", "broad", "#637082"),
  species("koi", "Lantern Koi", "Rare", 2.5, [1],
    ["Dawn"], 32, 73, 68, 1.25, 0.013,
    "round", 0.24, ["#ffe0a1", "#dc7b44", "#fff0c8"], "koi", "veil", "#edb66e"),
  species("pike", "Pikejaw", "Uncommon", 12, [2],
    ["Morning", "Afternoon"], 43, 108, 30, 1.5, 0.006,
    "pike", 0.14, ["#adb983", "#446c59", "#e8dfac"], "spots", "fork", "#819466"),
  species("trout", "Mist Trout", "Uncommon", 14, [0, 3],
    ["Dawn", "Morning"], 24, 59, 22, 1.15, 0.01,
    "slender", 0.18, ["#b7c9bc", "#597e89", "#f1dac0"], "trout", "fork", "#ad8c7a"),
  species("bream", "Copper Bream", "Common", 23, [0, 1, 2],
    ["Midday", "Afternoon"], 20, 47, 14, 0.9, 0.018,
    "round", 0.31, ["#dda875", "#9a6353", "#f0cda4"], "scales", "fork", "#ba7a5f"),
  species("tench", "Velvet Tench", "Uncommon", 11, [1],
    ["Morning", "Dusk"], 27, 61, 24, 1.12, 0.015,
    "round", 0.24, ["#a4aa75", "#476758", "#d6c696"], "scales", "broad", "#6b7961"),
  species("sturgeon", "Starback Sturgeon", "Very rare", 1.2, [3],
    ["Dusk"], 83, 158, 110, 1.85, 0.0065,
    "sturgeon", 0.17, ["#9faec0", "#454e70", "#e0dbc4"], "stars", "shark", "#69758f"),
];

const BY_ID = new Map(SPECIES.map((entry) => [entry.id, entry]));

export function speciesById(id) {
  return BY_ID.get(id) ?? SPECIES[0];
}

// ------------------------------------------------------------ body path
// Three silhouettes: a ribbon for the eel, a long snout for pike and
// sturgeon, and the round default everything else shares.  `depth`
// is the half-height of the body in normalised units.
function traceBody(ctx, fish) {
  const d = fish.depth;
  ctx.beginPath();
  if (fish.shape === "eel") {
    ctx.moveTo(-0.49, 0.025);
    ctx.bezierCurveTo(-0.15, -0.23, 0.12, 0.14, 0.49, -0.025);
    ctx.bezierCurveTo(0.57, 0.005, 0.5, 0.1, 0.38, 0.09);
    ctx.bezierCurveTo(0.05, 0.2, -0.14, -0.1, -0.49, 0.025);
  } else if (fish.shape === "pike" || fish.shape === "sturgeon") {
    ctx.moveTo(-0.43, 0);
    ctx.bezierCurveTo(-0.16, -d, 0.13, -d, 0.31, -d * 0.45);
    ctx.lineTo(0.55, -0.015);
    ctx.lineTo(0.41, 0.055);
    ctx.bezierCurveTo(0.15, d, -0.12, d * 0.8, -0.43, 0);
  } else {
    ctx.moveTo(-0.43, 0);
    ctx.bezierCurveTo(-0.24, -d * 0.9, 0.07, -d * 1.2, 0.3, -d * 0.62);
    ctx.quadraticCurveTo(0.49, -d * 0.25, 0.5, 0.025);
    ctx.quadraticCurveTo(0.4, d * 0.65, 0.2, d * 0.81);
    ctx.bezierCurveTo(-0.1, d, -0.28, d * 0.5, -0.43, 0);
  }
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fill();
}

// ------------------------------------------------------------ markings
// Painted inside a clip of the body path, so nothing spills past the
// silhouette.  Each pattern is a small deterministic loop — the same
// fish always wears the same spots.
function paintMarkings(ctx, fish) {
  const d = fish.depth;
  ctx.save();
  traceBody(ctx, fish);
  ctx.clip();
  ctx.lineWidth = 0.008;
  ctx.strokeStyle = "#fff3cd70";
  ctx.fillStyle = "#293e4f77";

  switch (fish.pattern) {
    case "bars":
      for (let i = 0; i < 6; i++) {
        ellipse(ctx, -0.27 + i * 0.105, -0.035, 0.024, d, -0.2);
      }
      break;

    case "stripe":
    case "glass": {
      const glassy = fish.pattern === "glass";
      ctx.fillStyle = glassy ? "#e8ffef88" : "#254b5888";
      ctx.fillRect(-0.5, -0.02, 1.05, 0.026);
      if (glassy) {
        for (let i = 0; i < 21; i++) {
          ctx.fillRect(-0.37 + i * 0.035, -0.017, 0.006, 0.05);
        }
      }
      break;
    }

    case "koi": {
      ctx.fillStyle = "#cf633cee";
      const patches = [
        [-0.22, -0.08, 0.13, 0.17],
        [0.12, 0.065, 0.14, 0.12],
        [0.36, -0.09, 0.08, 0.07],
      ];
      for (const [x, y, rx, ry] of patches) ellipse(ctx, x, y, rx, ry, 0.5);
      ctx.fillStyle = "#fff5cf";
      ellipse(ctx, -0.04, -0.1, 0.08, 0.1, 0.4);
      break;
    }

    case "mirror":
    case "scales": {
      // Rows of overlapping scale arcs; mirror carp get the big ones.
      const step = fish.pattern === "mirror" ? 0.13 : 0.065;
      for (let row = -2; row <= 2; row++) {
        for (let x = -0.3; x < 0.34; x += step) {
          ctx.beginPath();
          ctx.ellipse(
            x + (row % 2) * step / 2, row * 0.065,
            step * 0.48, 0.039, 0, -1.3, 1.3,
          );
          ctx.stroke();
        }
      }
      break;
    }

    case "stars":
      ctx.fillStyle = "#f1e8c2";
      for (let i = 0; i < 9; i++) {
        const x = -0.31 + i * 0.078;
        const y = -0.075 + Math.sin(i * 0.5) * 0.026;
        ctx.beginPath();
        ctx.moveTo(x, y - 0.027);
        ctx.lineTo(x + 0.02, y);
        ctx.lineTo(x, y + 0.027);
        ctx.lineTo(x - 0.02, y);
        ctx.closePath();
        ctx.fill();
      }
      break;

    default: {
      // Spots (catfish, pike) and trout freckles share a scatter;
      // trout get a rust-red dot every fourth.
      const trout = fish.pattern === "trout";
      for (let i = 0; i < 34; i++) {
        const x = -0.32 + ((i * 0.197) % 0.68);
        const y = Math.sin(i * 4.17) * d * 0.68;
        ctx.fillStyle = trout && i % 4 === 0 ? "#c66a60" : "#273f4f88";
        ctx.beginPath();
        ctx.arc(x, y, trout ? 0.012 : 0.016, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------ the fish
// Draw one fish centred on the current origin.  `size` is its length
// in pixels; opts: angle, flip (nose left), alpha, silhouette (flat
// dark shape for underwater shadows, no markings or eye).
export function drawSpeciesFish(ctx, fish, size, opts = {}) {
  const shadow = Boolean(opts.silhouette);
  const d = fish.depth;
  const finPaint = shadow ? "#092f3b" : fish.fin;

  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.rotate(opts.angle || 0);
  ctx.scale((opts.flip ? -1 : 1) * size, size);
  ctx.lineWidth = 0.008;
  ctx.fillStyle = finPaint;
  ctx.strokeStyle = shadow ? "#092f3b" : "#f4db9b66";

  // Tail: a flowing veil for the koi, forked or broad for the rest,
  // with the sturgeon's shark-like upper lobe.
  ctx.beginPath();
  ctx.moveTo(-0.38, 0);
  if (fish.tail === "veil") {
    ctx.bezierCurveTo(-0.58, -0.24, -0.75, -0.2, -0.6, 0);
    ctx.bezierCurveTo(-0.76, 0.25, -0.56, 0.22, -0.38, 0.03);
  } else {
    const notch = fish.tail === "fork" ? -0.54 : -0.63;
    ctx.lineTo(-0.64, fish.tail === "shark" ? -0.23 : -0.16);
    ctx.lineTo(notch, 0);
    ctx.lineTo(-0.62, 0.16);
    ctx.lineTo(-0.38, 0.03);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-0.2, -d * 0.65);
  ctx.lineTo(-0.06, -d - 0.13);
  ctx.lineTo(0.11, -d * 0.83);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pelvic fin.
  ctx.beginPath();
  ctx.moveTo(-0.08, d * 0.6);
  ctx.quadraticCurveTo(-0.03, d + 0.15, 0.12, d * 0.68);
  ctx.closePath();
  ctx.fill();

  // Body: dark back, bright flank, pale belly — or flat shadow.
  if (shadow) {
    ctx.fillStyle = "#0a3441";
  } else {
    const gradient = ctx.createLinearGradient(0, -d, 0, d);
    gradient.addColorStop(0, fish.colors[1]);
    gradient.addColorStop(0.43, fish.colors[0]);
    gradient.addColorStop(1, fish.colors[2]);
    ctx.fillStyle = gradient;
  }
  traceBody(ctx, fish);
  ctx.fill();
  ctx.stroke();

  if (!shadow) {
    paintMarkings(ctx, fish);

    // Gill curve.
    ctx.strokeStyle = "#223d4977";
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.arc(0.25, -0.005, d * 0.58, -1.15, 1.2);
    ctx.stroke();

    // Pectoral fin.
    ctx.fillStyle = fish.fin;
    ctx.beginPath();
    ctx.moveTo(0.15, 0.02);
    ctx.quadraticCurveTo(-0.05, 0.13, 0.09, 0.16);
    ctx.closePath();
    ctx.fill();

    // Eye: pale ring, dark pupil, one catchlight.
    ctx.fillStyle = "#f5e6b2";
    ctx.beginPath();
    ctx.arc(0.367, -d * 0.27, 0.031, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#142c38";
    ctx.beginPath();
    ctx.arc(0.373, -d * 0.27, 0.017, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff7df";
    ctx.beginPath();
    ctx.arc(0.379, -d * 0.3, 0.006, 0, Math.PI * 2);
    ctx.fill();

    // Barbels for the catfish and the carp.
    if (fish.shape === "cat" || fish.id === "carp") {
      ctx.strokeStyle = fish.colors[2];
      ctx.lineWidth = 0.006;
      for (const direction of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0.46, 0.035);
        ctx.quadraticCurveTo(0.66, direction * 0.09, 0.61, direction * 0.2);
        ctx.stroke();
      }
    }

    // Mouth line.
    ctx.strokeStyle = "#203741";
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(0.445, 0.04);
    ctx.lineTo(0.493, 0.025);
    ctx.stroke();
  }

  ctx.restore();
}
