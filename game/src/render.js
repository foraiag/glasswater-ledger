// Painting the lake: sky, mountains, water, dock, fisher, line, fish.
//
// Canvas 2D paths only — no images anywhere.  Every moving thing is
// a pure function of world.time, the clock and the seeded effects,
// so a frozen screenshot scene paints identically on every machine.
// The HUD (instruments, cards, ledger) lives in hud.js; this file is
// the place itself.
import {
  FIELD, SPOTS, PALETTES, WATERLINE, clamp, phaseForClock, signRect,
} from "./config.js";
import { drawSpeciesFish, speciesById } from "./species.js";

// ------------------------------------------------------------ primitives
function fillPolygon(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function fillEllipse(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fill();
}

function strokeEllipse(ctx, x, y, rx, ry, stroke, width = 1) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function line(ctx, x1, y1, x2, y2, stroke, width = 1) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// Where the sun sits for a given clock: left at dawn, right at dusk,
// highest at midday.  Water reflections reuse the same x.
function sunPosition(world) {
  const day = clamp((world.clockMin - 330) / 840, 0, 1);
  return {
    day,
    x: 180 + day * 930,
    y: 283 - Math.sin(day * Math.PI) * 204,
  };
}

// ------------------------------------------------------------ sky & hills
function drawPine(ctx, x, y, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - height * 0.025, y - height * 0.7, height * 0.05, height * 0.72);
  for (let layer = 0; layer < 4; layer++) {
    const top = y - height + layer * height * 0.18;
    const halfWidth = height * (0.14 + layer * 0.035);
    fillPolygon(ctx, [
      [x, top],
      [x - halfWidth, top + height * 0.43],
      [x + halfWidth, top + height * 0.43],
    ], color);
  }
}

function drawSky(ctx, world, palette) {
  const sun = sunPosition(world);
  const sky = ctx.createLinearGradient(0, 0, 0, 360);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, 365);

  // Sun with a soft halo; late in the day a crescent moon joins it.
  const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 155);
  halo.addColorStop(0, "#ffefd55e");
  halo.addColorStop(1, "#ffe7bd00");
  ctx.fillStyle = halo;
  ctx.fillRect(sun.x - 155, sun.y - 155, 310, 310);
  fillEllipse(ctx, sun.x, sun.y, 25, 25, palette.light);
  if (sun.day > 0.86) {
    fillEllipse(ctx, 225, 133, 14, 14, "#f4e4ca");
    fillEllipse(ctx, 232, 128, 13, 13, palette.skyTop);
  }

  // Three mountain ridges, each nearer and darker, sliding a little
  // with the spot so walking feels like moving along the shore.
  const parallax = world.spotIndex * 17;
  const ridgePaint = [palette.far, palette.mountain, palette.pine];
  for (let layer = 0; layer < 3; layer++) {
    const ridge = [[-40, 335]];
    for (let i = 0; i <= 16; i++) {
      ridge.push([
        i * 90 - 55 + parallax * (layer + 1) * 0.3,
        195 + layer * 41 - Math.sin(i * 1.77 + layer * 2.2) * (63 - layer * 13),
      ]);
    }
    ridge.push([1360, 350]);
    fillPolygon(ctx, ridge, ridgePaint[layer]);
    if (layer === 0) {
      // A snow patch on the far peak.
      fillPolygon(ctx, [
        [353 + parallax, 125], [301 + parallax, 193],
        [338 + parallax, 176], [355 + parallax, 185],
        [379 + parallax, 169], [402 + parallax, 188],
      ], "#e7ded54a");
    }
  }

  // The pine shoreline.
  for (let i = 0; i < 59; i++) {
    const height = 27 + (Math.sin(i * 7.31) + 1) * 26;
    drawPine(ctx, i * 24 - 22, 318 + Math.sin(i) * 5, height, palette.pine);
  }

  // Mist band hugging the waterline.
  const mist = ctx.createLinearGradient(0, 278, 0, 356);
  mist.addColorStop(0, `${palette.mist}00`);
  mist.addColorStop(0.5, `${palette.mist}65`);
  mist.addColorStop(1, `${palette.mist}00`);
  ctx.fillStyle = mist;
  ctx.fillRect(0, 278, 1280, 78);

  // Five birds drifting across, wings flapping on the world clock.
  ctx.strokeStyle = `${palette.pine}99`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const x = ((world.time * (6 + i) + i * 237) % 1450) - 85;
    const y = 143 + Math.sin(i * 4) * 26;
    const flap = Math.sin(world.time * 2.3 + i) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + flap);
    ctx.quadraticCurveTo(x - 4, y - 3, x, y);
    ctx.quadraticCurveTo(x + 4, y - 3, x + 9, y + flap);
    ctx.stroke();
  }
}

// ------------------------------------------------------------ water
function drawWater(ctx, world, palette) {
  const spot = SPOTS[world.spotIndex];
  const gradient = ctx.createLinearGradient(0, WATERLINE, 0, 800);
  gradient.addColorStop(0, palette.water);
  gradient.addColorStop(0.45, spot.water);
  gradient.addColorStop(1, spot.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, WATERLINE, 1280, 500);

  // The sun's broken reflection, widening and fading toward the dock.
  const reflectionX = sunPosition(world).x;
  ctx.save();
  ctx.fillStyle = palette.light;
  for (let i = 0; i < 58; i++) {
    const y = 315 + i * 6.9;
    const width = 10 + i * 2.1;
    const shift = Math.sin(i * 2.4 + world.time * 1.3) * (9 + i * 0.25);
    ctx.globalAlpha = (1 - i / 65) * 0.22;
    ctx.fillRect(reflectionX + shift - width / 2, y, width, 1.5 + i * 0.025);
  }
  ctx.restore();

  // Sparkle glints that flare and die across the surface.
  ctx.lineWidth = 1;
  for (let i = 0; i < 99; i++) {
    const x = ((i * 149.7 + world.time * (3 + i % 4)) % 1350) - 35;
    const y = 326 + ((i * 63.81) % 445);
    const flare = Math.pow(Math.max(0, Math.sin(world.time * 1.1 + i * 2.7)), 12);
    ctx.strokeStyle = `rgba(216,239,210,${0.035 + flare * 0.27})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 13, y - 3, x + 25 + i % 20, y);
    ctx.stroke();
  }

  // Slow swell lines.
  ctx.strokeStyle = "#bbdfd322";
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    for (let j = 0; j <= 12; j++) {
      const x = j * 115;
      const y = 399 + i * 35 + Math.sin(j * 1.1 + i + world.time * 0.4) * 6;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // A darker pool of depth on the right, deepest in the channel.
  const depth = ctx.createRadialGradient(940, 652, 10, 940, 652, 470);
  depth.addColorStop(0, world.spotIndex === 3 ? "#0b153a65" : "#092e3d25");
  depth.addColorStop(1, "#112b3c00");
  ctx.fillStyle = depth;
  ctx.fillRect(300, 330, 980, 470);
}

// ------------------------------------------------------------ spot dressing
function drawPierPosts(ctx) {
  for (let i = 0; i < 5; i++) {
    const x = 784 + i * 79;
    const y = 433 + i * 14;
    ctx.fillStyle = "#102f3d55"; // submerged shadow of the post
    ctx.fillRect(x + 6, y, 17, 180 - i * 14);
    ctx.fillStyle = "#414c49";
    ctx.fillRect(x, y - 36, 18, 47);
    fillEllipse(ctx, x + 9, y - 36, 9, 4, "#858574");
    strokeEllipse(ctx, x + 9, y + 10, 27, 6, "#b5ccb54d");
  }
  line(ctx, 797, 459, 1123, 510, "#384e48aa", 9); // sunken beam
}

function drawLilyPads(ctx) {
  for (let i = 0; i < 25; i++) {
    const x = 496 + ((i * 173.3) % 730);
    const y = 438 + ((i * 47.1) % 241);
    const radius = 12 + i % 13;
    // Stem curving down into the dark.
    ctx.strokeStyle = "#193d4244";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 15, y + 45, x + 9, y + 98);
    ctx.stroke();
    // Pad with its notch.
    ctx.fillStyle = i % 3 ? "#457d65" : "#5a8b68";
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * 0.38, -0.15, 0.2, Math.PI * 2 - 0.2);
    ctx.lineTo(x, y);
    ctx.fill();
    line(ctx, x - radius * 0.7, y, x + radius * 0.5, y - 2, "#a6bd7655");
    if (i % 8 === 0) {
      // An occasional flower.
      ctx.fillStyle = "#eac5ab";
      for (let petal = 0; petal < 5; petal++) {
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(petal * 1.3) * 4, y - 5, 3, 7,
          petal * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawReedBanks(ctx, world) {
  for (let bank = 0; bank < 2; bank++) {
    for (let i = 0; i < 29; i++) {
      const x = bank === 0 ? i * 8 : 1170 + i * 6;
      const y = 510 + Math.sin(i * 2) * 30 + bank * 85;
      const height = 35 + (i * 17 % 65);
      ctx.strokeStyle = i % 2 ? "#3c6754" : "#69845b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 15);
      ctx.quadraticCurveTo(
        x - 8, y - height / 2,
        x + Math.sin(world.time * 0.7 + i) * 5, y - height);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = "#7e7050"; // cattail head
        ctx.fillRect(x - 2, y - height - 10, 4, 17);
      }
    }
  }
}

function drawSpotDressing(ctx, world) {
  const feature = SPOTS[world.spotIndex].feature;
  if (feature === "posts") drawPierPosts(ctx);
  if (feature === "lilies") drawLilyPads(ctx);
  if (feature === "reeds" || feature === "lilies") drawReedBanks(ctx, world);
  if (feature === "deep") {
    // Faint contour rings over the channel drop-off.
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = "#8eb2be19";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(950, 590, 130 + i * 34, 34 + i * 12, -0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

// ------------------------------------------------------------ underwater life
function drawUnderwater(ctx, world) {
  // Background silhouettes cruising the mid-water.
  const cruisers = ["dace", "bream", "trout", "tench"];
  for (let i = 0; i < 4; i++) {
    const x = 500 + ((world.time * (8 + i * 2) + i * 177) % 690);
    const y = 475 + i * 48 + Math.sin(world.time * 0.4 + i) * 12;
    ctx.save();
    ctx.translate(x, y);
    drawSpeciesFish(ctx, speciesById(cruisers[i]), 53 + i * 8, {
      silhouette: true, alpha: 0.13, flip: i % 2 === 0,
    });
    ctx.restore();
  }
  // The visitor closing on the float while you wait.
  if (world.visitor && (world.mode === "wait" || world.mode === "bite")) {
    const approach = clamp(world.waitTime / Math.max(1, world.biteAt), 0, 1);
    const x = world.bobber.x + (1 - approach) * 160;
    const y = world.bobber.y + 26 + Math.sin(world.time * 3) * 4;
    ctx.save();
    ctx.translate(x, y);
    drawSpeciesFish(ctx, speciesById(world.visitor.speciesId), 90, {
      silhouette: true,
      alpha: 0.3,
      flip: true,
      angle: Math.sin(world.time * 3) * 0.06,
    });
    ctx.restore();
  }
}

// ------------------------------------------------------------ dock & fisher
function drawCreel(ctx, world) {
  ctx.save();
  ctx.translate(285, 604);
  fillEllipse(ctx, 0, 1, 36, 14, "#4b3d2f");
  fillPolygon(ctx, [[-34, 0], [34, 0], [28, 42], [-27, 42]], "#ad8956");
  ctx.strokeStyle = "#624d33";
  ctx.lineWidth = 2;
  for (let i = -25; i < 30; i += 9) line(ctx, i, 2, i * 0.8, 40, "#624d33", 2);
  for (let y = 9; y < 42; y += 8) {
    line(ctx, -31 + y * 0.1, y, 32 - y * 0.1, y, "#624d33", 2);
  }
  strokeEllipse(ctx, 0, 1, 34, 12, "#c8a970", 4);
  // The freshest unsold catch flops in the basket.
  const unsold = world.creel.filter((record) => !record.sold);
  if (unsold.length > 0) {
    const last = unsold[unsold.length - 1];
    const hop = Math.abs(Math.sin(world.time * 4.2)) *
      (world.mode === "catch" ? 10 : 2);
    ctx.translate(0, -2 - hop);
    drawSpeciesFish(ctx, speciesById(last.speciesId), 51, {
      angle: Math.sin(world.time * 4.2) * 0.12,
    });
  }
  ctx.restore();
}

function drawLantern(ctx, palette) {
  ctx.fillStyle = "#51483a";
  ctx.fillRect(51, 478, 16, 132);
  ctx.fillStyle = "#9a825a";
  ctx.fillRect(48, 476, 22, 8);
  const glow = 0.15 + palette.dusk * 0.85;
  const halo = ctx.createRadialGradient(58, 464, 4, 58, 464, 96);
  halo.addColorStop(0, `rgba(255,199,105,${glow * 0.48})`);
  halo.addColorStop(1, "#fabe5b00");
  ctx.fillStyle = halo;
  ctx.fillRect(-38, 368, 192, 192);
  ctx.strokeStyle = "#2b383a";
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 446, 25, 34);
  ctx.fillStyle = `rgba(255,214,127,${0.4 + glow * 0.6})`;
  ctx.fillRect(50, 451, 17, 23);
  fillPolygon(ctx, [[43, 446], [58, 435], [74, 446]], "#273a3b");
  ctx.strokeStyle = "#273a3b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(58, 437, 8, Math.PI, 0);
  ctx.stroke();
}

function drawDockAndFisher(ctx, world, palette) {
  // Planked dock in perspective, shadow edge first.
  fillPolygon(ctx, [[0, 568], [246, 573], [443, 800], [0, 800]], "#3f3330");
  fillPolygon(ctx, [[0, 558], [246, 565], [419, 800], [0, 800]], "#80664b");
  for (let i = 0; i < 13; i++) {
    const y = 568 + i * 20;
    const right = 246 + (y - 565) * 0.74;
    line(ctx, 0, y, right, y + 3, "#372e29aa", 3);
    line(ctx, 10, y + 7, right - 13, y + 9, "#cfb18132");
    for (const x of [25, right - 20]) {
      fillEllipse(ctx, x, y + 10, 2, 2, "#403d34"); // nail heads
    }
  }

  drawLantern(ctx, palette);

  // The fisher: seated, hat on, both hands toward the rod grip.
  fillEllipse(ctx, 197, 576, 47, 11, "#172f34"); // contact shadow
  ctx.strokeStyle = "#19343a";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath(); // legs
  ctx.moveTo(184, 535);
  ctx.lineTo(209, 559);
  ctx.lineTo(235, 567);
  ctx.moveTo(181, 534);
  ctx.lineTo(175, 564);
  ctx.lineTo(196, 575);
  ctx.stroke();
  fillEllipse(ctx, 177, 512, 24, 37, "#263f3d", -0.14); // coat
  fillEllipse(ctx, 182, 470, 15, 15, "#aa9170"); // head
  ctx.fillStyle = "#7a4a3a";
  ctx.fillRect(168, 478, 28, 7); // scarf
  fillEllipse(ctx, 190, 468, 2.2, 2.2, "#172f34"); // eye
  fillEllipse(ctx, 179, 457, 31, 7, "#c2ac78", -0.1); // hat brim
  fillPolygon(ctx, [[159, 456], [165, 441], [184, 439], [195, 454]], "#9c8b62");
  ctx.strokeStyle = "#213a3c";
  ctx.lineWidth = 13;
  ctx.beginPath(); // arm to the grip
  ctx.moveTo(188, 495);
  ctx.lineTo(222, 511);
  ctx.lineTo(251, 488);
  ctx.stroke();
  fillEllipse(ctx, 252, 487, 7, 7, "#b59a74"); // hand

  drawCreel(ctx, world);
  ctx.lineCap = "butt";
}

// ------------------------------------------------------------ rod, line, fish
// Where the hooked fish is drawn: at the float, lifted by its leap,
// sized by its real length.
export function fishVisualPose(world) {
  const fish = world.fish ? speciesById(world.fish.speciesId) : null;
  const size = fish ? clamp(95 + world.fish.length * 0.8, 115, 225) : 120;
  const leap = world.leap || 0;
  return {
    x: world.bobber.x,
    y: world.bobber.y - leap * 118,
    angle: -0.12 - leap * 0.35 + Math.sin(world.fightTime * 3) * 0.07,
    size,
    species: fish,
  };
}

function drawBobber(ctx, world) {
  const bobber = world.bobber;
  const dip = world.mode === "bite"
    ? 12
    : world.nibble > 0
      ? Math.sin(world.nibble * 19) * 4
      : Math.sin(world.time * 3) * 2;
  ctx.save();
  ctx.translate(bobber.x, bobber.y + dip);
  if (world.mode !== "cast") {
    strokeEllipse(ctx, 0, 5, 14 + Math.sin(world.time * 3) * 3, 4,
      "#e4ead49c", 1.5);
  }
  fillEllipse(ctx, 0, 0, 5, 9, "#eee1b3", 0.08);
  ctx.fillStyle = "#d66d4d";
  ctx.beginPath();
  ctx.ellipse(0, -5, 5, 5, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  line(ctx, 0, -7, 0, -20, "#f7ddb0", 2);
  if (world.mode === "bite") {
    // The plunge ring and the shout.
    const radius = 27 + world.biteElapsed * 66;
    strokeEllipse(ctx, 0, 2, radius, radius * 0.35, "#ffe2a6", 3);
    ctx.fillStyle = "#ffe1a0";
    ctx.font = "bold 54px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("!", 0, -38);
  }
  ctx.restore();
}

function drawRodAndLine(ctx, world) {
  const fighting = world.mode === "fight" ||
    (world.mode === "ledger" && world.returnMode === "fight");
  const bend = fighting
    ? clamp(world.tension, 0, 1)
    : world.mode === "charge" ? world.charge * 0.3 : 0.05;
  const tip = { x: 339 + bend * 24, y: 355 + bend * 57 };

  ctx.lineCap = "round";
  ctx.strokeStyle = "#c9b384";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(247, 490);
  ctx.quadraticCurveTo(291, 346 - bend * 16, tip.x, tip.y);
  ctx.stroke();
  line(ctx, 245, 493, 261, 462, "#483f32", 8); // grip
  fillEllipse(ctx, 259, 481, 7, 7, "#d3b776"); // reel

  if (["aim", "charge", "title"].includes(world.mode)) {
    // Slack line hanging from the tip, plus the aim target ring.
    ctx.strokeStyle = "#e6e3c05c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(353, 406, 330, 455);
    ctx.stroke();
    if (world.mode !== "title") {
      const x = clamp(815 + world.aim * 300, 460, 1170);
      ctx.strokeStyle = "#f3dfab66";
      ctx.setLineDash([5, 8]);
      ctx.beginPath();
      ctx.ellipse(x, 481, 25, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.lineCap = "butt";
    return;
  }
  if (!["cast", "wait", "bite"].includes(world.mode) && !fighting) {
    ctx.lineCap = "butt";
    return;
  }

  let endX = world.bobber.x;
  let endY = world.bobber.y;
  if (fighting && world.fish) {
    const pose = fishVisualPose(world);
    // The line ends at the fish's mouth.
    endX = pose.x - Math.cos(pose.angle) * pose.size * 0.49;
    endY = pose.y - Math.sin(pose.angle) * pose.size * 0.49;
    fillEllipse(ctx, pose.x, world.bobber.y + 16, pose.size * 0.46, 12,
      "#0c2d3e55");
    ctx.save();
    ctx.translate(pose.x, pose.y);
    drawSpeciesFish(ctx, pose.species, pose.size, {
      angle: pose.angle,
      flip: true,
      alpha: world.leap > 0.1 ? 1 : 0.9,
    });
    ctx.restore();
    // Foam arcs where it thrashes.
    ctx.strokeStyle = "#d2eee08c";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(pose.x + Math.sin(i * 3) * 21, world.bobber.y + i * 6,
        37 + i * 19, 6 + i * 3, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }
  }

  // The line itself: sagging when slack, bar-taut and warm-coloured
  // when the strain zone is near.
  const sag = fighting
    ? 50 * (1 - clamp(world.tension, 0, 1))
    : world.mode === "cast" ? 38 : 105;
  ctx.strokeStyle = fighting && world.tension > 0.83 ? "#f4bc96" : "#fff0c6d9";
  ctx.lineWidth = fighting ? 2 : 1.4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + endX) / 2, (tip.y + endY) / 2 + sag, endX, endY);
  ctx.stroke();

  if (!fighting) drawBobber(ctx, world);
  ctx.lineCap = "butt";
}

// ------------------------------------------------------------ particles & signs
function drawParticles(ctx, world, palette) {
  for (const particle of world.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
    if (particle.kind === "ring") {
      strokeEllipse(ctx, particle.x, particle.y,
        particle.radius, particle.radius * 0.26, "#e0eee0", 1.4);
    } else {
      fillEllipse(ctx, particle.x, particle.y,
        particle.radius, particle.radius * 1.8, "#e5eee0", 0.2);
    }
    ctx.restore();
  }
  if (palette.dusk > 0.6) {
    for (let i = 0; i < 19; i++) {
      const x = 342 + ((i * 73.9) % 900) + Math.sin(world.time * 0.6 + i * 2) * 17;
      const y = 438 + ((i * 39.7) % 258) + Math.cos(world.time * 0.9 + i) * 13;
      const pulse = Math.pow(0.5 + Math.sin(world.time * 1.2 + i * 2) * 0.5, 2);
      fillEllipse(ctx, x, y, 2.2, 2.2, `rgba(247,226,151,${pulse * 0.8})`);
      fillEllipse(ctx, x, y, 10, 10, `rgba(247,226,151,${pulse * 0.08})`);
    }
  }
}

function drawSpotSigns(ctx, world) {
  SPOTS.forEach((spot, i) => {
    const rect = signRect(i);
    const here = i === world.spotIndex;
    ctx.fillStyle = here ? "#b19a68" : "#4c5144";
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = here ? "#f3dc9e" : "#8a8c6c";
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
    ctx.fillStyle = here ? "#1c3638" : "#f1e4c9";
    ctx.font = "bold 15px Georgia";
    ctx.textAlign = "left";
    ctx.fillText(`${i + 1}  ${spot.name}`, rect.x + 10, rect.y + 21);
  });
}

// ------------------------------------------------------------ the scene
export function drawScene(ctx, world, view = {}) {
  const palette = PALETTES[phaseForClock(world.clockMin)];
  ctx.save();
  if (world.shake && !view.shot) {
    ctx.translate(
      Math.sin(world.time * 63) * world.shake * 2,
      Math.cos(world.time * 51) * world.shake * 1.3,
    );
  }
  drawSky(ctx, world, palette);
  drawWater(ctx, world, palette);
  drawUnderwater(ctx, world);
  drawSpotDressing(ctx, world);
  drawDockAndFisher(ctx, world, palette);
  drawRodAndLine(ctx, world);
  drawParticles(ctx, world, palette);
  drawSpotSigns(ctx, world);
  ctx.restore();

  // Walking: the shore dims and the destination is named.
  if (world.travel) {
    const progress = world.travel.timer / 1.1;
    ctx.fillStyle = `rgba(9,28,36,${Math.sin(progress * Math.PI) * 0.75})`;
    ctx.fillRect(0, 78, 1280, 652);
    ctx.fillStyle = "#fae8be";
    ctx.textAlign = "center";
    ctx.font = "italic 34px Georgia";
    ctx.fillText(SPOTS[world.travel.target].name, 700, 365);
  }
}
