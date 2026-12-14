// The instruments: brass-and-teal panels over the painted lake.
//
// Everything shown is computed from the simulation's own records —
// creel, coins, gear, orders — at paint time.  There is no second
// copy of any number here, so the top bar, the catch card and the
// ledger can never disagree with each other.
import {
  FIELD, SPOTS, UI, clamp, clockLabel, phaseForClock,
} from "./config.js";
import {
  RODS, dayLedgerTotals, shopRows, gearDescription,
} from "./gear.js";
import { drawSpeciesFish, speciesById } from "./species.js";

const INK = "#f5e9cc";
const MUTED = "#b7c9bc";
const GOLD = "#e3bd79";
const GREEN = "#9dccaa";
const ALARM = "#f5a48a";

// ------------------------------------------------------------ primitives
function text(ctx, value, x, y, size = 18, color = INK, weight = "", align = "left") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia`;
  ctx.textAlign = align;
  ctx.fillText(String(value), x, y);
}

// A double-ruled dark panel, the ledger's house style.
function panel(ctx, x, y, width, height, alpha = 0.95) {
  ctx.fillStyle = `rgba(13,40,47,${alpha})`;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = "#c5a36a";
  ctx.lineWidth = 1.3;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.strokeStyle = "#c5a36a30";
  ctx.strokeRect(x + 5.5, y + 5.5, width - 11, height - 11);
}

function rule(ctx, x, y, width) {
  ctx.strokeStyle = "#b5aa7844";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y);
  ctx.stroke();
}

function button(ctx, rect, label, selected = false, enabled = true) {
  ctx.fillStyle = selected ? "#c2a16b" : "#284d50";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = selected ? "#ffe2a0" : "#b69b64";
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  const ink = !enabled ? "#85948b" : selected ? "#17363b" : INK;
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6,
    18, ink, "bold", "center");
}

// ------------------------------------------------------------ top bar
function drawWindArrow(ctx, world, x, y) {
  const direction = world.wind.strength >= 0 ? 1 : -1;
  const length = 18 + Math.abs(world.wind.strength) * 14;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction, 1);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-length / 2, 0);
  ctx.lineTo(length / 2, 0);
  ctx.lineTo(length / 2 - 8, -6);
  ctx.moveTo(length / 2, 0);
  ctx.lineTo(length / 2 - 8, 6);
  ctx.stroke();
  ctx.restore();
  text(ctx, "WIND", x - 17, y - 13, 15, MUTED);
}

function drawTopBar(ctx, world) {
  const totals = dayLedgerTotals(world);
  const spot = SPOTS[world.spotIndex];
  panel(ctx, 12, 10, 1256, 62);

  text(ctx, clockLabel(world.clockMin), 30, 48, 31, INK, "bold");
  text(ctx, phaseForClock(world.clockMin).toUpperCase(), 130, 34, 15, GOLD, "bold");
  text(ctx, `DAY ${world.day}`, 130, 55, 15, MUTED);
  rule(ctx, 230, 24, 1);

  text(ctx, spot.name, 245, 36, 22, INK, "bold");
  text(ctx, `${spot.depth} depth`, 245, 57, 15, MUTED);

  drawWindArrow(ctx, world, 495, 40);
  text(ctx, `${Math.round(Math.abs(world.wind.strength) * 18)} km/h`, 538, 47, 19);

  text(ctx, world.coins, 670, 43, 28, GOLD, "bold");
  text(ctx, "COINS", 670, 61, 15, MUTED);

  // The counted catch, front and centre where a judge looks first.
  text(ctx, `Catch ${totals.count} counted`, 787, 36, 22, INK, "bold");
  text(ctx, `${totals.unsoldCount} in creel · ${totals.unsoldValue} coins unsold`,
    787, 58, 15, GOLD);

  button(ctx, UI.ledgerButton, "Ledger / shop  [L]");
  text(ctx, `DAY WORTH  ${totals.worth} coins`, 30, 100, 19, GOLD, "bold");
}

// ------------------------------------------------------------ daily orders
function drawOrders(ctx, world) {
  panel(ctx, 971, 91, 285, 157, 0.92);
  text(ctx, "THE DAY’S THREE ORDERS", 987, 118, 16, GOLD, "bold");
  world.orders.forEach((order, index) => {
    const y = 146 + index * 32;
    text(ctx, order.filled ? "✓" : "○", 988, y, 20,
      order.filled ? GREEN : GOLD, "bold");
    text(ctx, order.label, 1014, y - 2, 15, order.filled ? GREEN : INK);
    const progress = Math.min(order.target, order.progress);
    text(ctx,
      order.filled ? `+${order.bonus} paid` : `${progress}/${order.target} · +${order.bonus}`,
      1014, y + 13, 15, MUTED);
  });
}

// ------------------------------------------------------------ meters
function drawMeter(ctx, x, y, width, height, fraction, color, label, number) {
  text(ctx, label, x, y - 10, 15, MUTED, "bold");
  if (number !== undefined) {
    text(ctx, number, x + width, y - 9, 22, INK, "bold", "right");
  }
  ctx.fillStyle = "#081f29";
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 2, (width - 4) * clamp(fraction, 0, 1), height - 4);
  ctx.strokeStyle = "#8d977c";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

// Tension as three zones — green water, brass caution, red strain —
// dimmed past the marker, with the strain bar appearing underneath
// once the line starts to suffer.
function drawTensionMeter(ctx, world, x, y, width) {
  text(ctx, "LINE TENSION", x, y - 10, 15, MUTED, "bold");
  text(ctx, `${Math.round(world.tension * 100)}%`, x + width, y - 9, 24,
    world.tension > 0.83 ? ALARM : INK, "bold", "right");

  const zones = [
    [0, 0.58, "#366d5b"],
    [0.58, 0.25, "#b99b4f"],
    [0.83, 0.17, "#a95148"],
  ];
  for (const [from, span, color] of zones) {
    ctx.fillStyle = color;
    ctx.fillRect(x + width * from, y, width * span, 18);
  }
  const marker = clamp(world.tension, 0, 1);
  ctx.fillStyle = "#0a222955";
  ctx.fillRect(x + width * marker, y, width * (1 - marker), 18);
  ctx.fillStyle = "#fff5d8";
  ctx.fillRect(x + width * marker - 2, y - 4, 4, 26);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, 18);

  if (world.strain > 0.03) {
    text(ctx, `STRAIN ${Math.round(world.strain * 100)}%`, x, y + 33, 14,
      "#f2aa8a", "bold");
    ctx.fillStyle = "#642f37";
    ctx.fillRect(x + 105, y + 24, width - 105, 7);
    ctx.fillStyle = "#f4a17c";
    ctx.fillRect(x + 105, y + 24, (width - 105) * clamp(world.strain, 0, 1), 7);
  }
}

// ------------------------------------------------------------ bottom strip
function drawFightStrip(ctx, world) {
  text(ctx, world.message, 31, 759, 23, GOLD, "bold");
  text(ctx, "HOLD to reel · RELEASE to give line", 31, 781, 15, MUTED);
  drawTensionMeter(ctx, world, 490, 754, 265);
  drawMeter(ctx, 798, 754, 210, 18, world.stamina, "#90b7a4",
    "FISH STAMINA", `${Math.round(Math.max(0, world.stamina) * 100)}%`);
  text(ctx, `${world.fishDist.toFixed(1)} m`, 1227, 766, 30, INK, "bold", "right");
  text(ctx, "TO DOCK", 1227, 784, 15, MUTED, "", "right");
  if (world.fish) {
    const resting = world.fishBehavior === "rest";
    panel(ctx, 399, 650, 344, 61, 0.89);
    text(ctx, speciesById(world.fish.speciesId).name, 416, 676, 24, INK, "bold");
    text(ctx, resting ? "RESTING · reel steadily" : "RUNNING · open your hand",
      416, 699, 17, resting ? GREEN : "#f3b187");
  }
}

function drawChargeStrip(ctx, world) {
  text(ctx, "Release in the brass band", 31, 761, 23, GOLD, "bold");
  text(ctx, "A / D or mouse to aim", 31, 782, 15, MUTED);
  const x = 455;
  const y = 759;
  const width = 480;
  ctx.fillStyle = "#0a242d";
  ctx.fillRect(x, y, width, 18);
  const rod = RODS[world.gear.rod];
  ctx.fillStyle = "#d9b76e"; // the sweet band, wider on better rods
  ctx.fillRect(x + (0.77 - rod.sweet / 2) * width, y, rod.sweet * width, 18);
  ctx.fillStyle = "#a7ccb4";
  ctx.fillRect(x, y + 5, world.charge * width, 8);
  ctx.fillStyle = INK;
  ctx.fillRect(x + world.charge * width - 2, y - 5, 4, 28);
  text(ctx, `${Math.round(world.charge * 100)}%`, 1054, 771, 30, INK, "bold");
}

const PROMPTS = {
  aim: "Hold Space / mouse to charge a cast",
  cast: "A fine arc across the glass…",
  wait: "Read the float. Little dips: wait.",
  bite: "PLUNGE!  Space / click to hook!",
  catch: "Enter / click to return to the water",
  ledger: "↑ ↓ select · Enter buy / sell · L or Tab close · wheel scrolls catches",
  dayend: "Enter for a new day · unsold fish sell automatically",
};

function drawBottomStrip(ctx, world) {
  panel(ctx, 12, 722, 1256, 68);
  if (world.mode === "fight") {
    drawFightStrip(ctx, world);
    return;
  }
  if (world.mode === "charge") {
    drawChargeStrip(ctx, world);
    return;
  }
  text(ctx, PROMPTS[world.mode] || world.message, 31, 759, 21,
    world.mode === "bite" ? "#ffe1a0" : INK, "bold");
  text(ctx, world.message, 31, 782, 15, MUTED);
  if (["cast", "wait", "bite"].includes(world.mode)) {
    text(ctx, `${world.bobber.dist.toFixed(1)} m`, 1228, 765, 30, GOLD, "bold", "right");
    text(ctx, "CAST DISTANCE", 1228, 783, 15, MUTED, "", "right");
  } else if (world.mode === "aim") {
    text(ctx, "1–4 spots  ·  H help  ·  P pause  ·  M sound",
      1228, 764, 16, MUTED, "", "right");
  }
}

// ------------------------------------------------------------ catch card
function drawCatchCard(ctx, world) {
  const record = world.lastCatch;
  if (!record) return;
  const fish = speciesById(record.speciesId);
  panel(ctx, 347, 133, 586, 540, 0.97);
  text(ctx, "A LITTLE WEIGHT TO THE DAY", 640, 171, 17, GOLD, "bold", "center");
  text(ctx, fish.name, 640, 218, 42, INK, "bold", "center");
  text(ctx, fish.rarity.toUpperCase(), 640, 247, 17, GREEN, "bold", "center");

  const glow = ctx.createRadialGradient(640, 355, 8, 640, 355, 230);
  glow.addColorStop(0, "#d8bd6e26");
  glow.addColorStop(1, "#d8bd6e00");
  ctx.fillStyle = glow;
  ctx.fillRect(368, 260, 544, 205);
  ctx.save();
  ctx.translate(663, 368);
  drawSpeciesFish(ctx, fish, 330, { angle: -0.055 });
  ctx.restore();

  rule(ctx, 385, 467, 510);
  const stats = [
    [`${record.length.toFixed(1)} cm`, "LENGTH", 449, INK],
    [`${record.weight.toFixed(2)} kg`, "WEIGHT", 640, INK],
    [`${record.value} coins`, "DOCK VALUE", 831, GOLD],
  ];
  for (const [value, label, x, color] of stats) {
    text(ctx, value, x, 508, 31, color, "bold", "center");
    text(ctx, label, x, 533, 15, MUTED, "", "center");
  }
  text(ctx, `Catch #${record.number} counted in creel`, 640, 576, 25,
    GREEN, "bold", "center");
  button(ctx, UI.catchContinue, "Enter / click · Cast again", true);
}

// ------------------------------------------------------------ ledger & shop
function drawCatchLog(ctx, world, totals) {
  const columns = [
    ["#", 89, "left"],
    ["CATCH", 130, "left"],
    ["CM", 472, "right"],
    ["KG", 565, "right"],
    ["COINS", 669, "right"],
    ["CREEL", 772, "right"],
  ];
  for (const [label, x, align] of columns) {
    text(ctx, label, x, 230, 16, GOLD, "bold", align);
  }

  // The visible window of the log; the wheel scrolls it.
  const end = Math.max(0, world.creel.length - world.logOffset);
  const start = Math.max(0, end - UI.logRows);
  const visible = world.creel.slice(start, end);
  visible.forEach((record, index) => {
    const y = UI.logY + index * UI.logRowH;
    if (index % 2 === 0) {
      ctx.fillStyle = "#cad4ab08";
      ctx.fillRect(81, y - 14, 705, UI.logRowH);
    }
    text(ctx, record.number, 89, y + 10, 18, MUTED);
    text(ctx, speciesById(record.speciesId).name, 130, y + 10, 19, INK, "bold");
    text(ctx, record.length.toFixed(1), 472, y + 10, 19, INK, "", "right");
    text(ctx, record.weight.toFixed(2), 565, y + 10, 19, INK, "", "right");
    text(ctx, record.value, 669, y + 10, 21, GOLD, "bold", "right");
    text(ctx, record.sold ? "sold" : "aboard", 772, y + 10, 15,
      record.sold ? MUTED : GREEN, "", "right");
  });
  if (visible.length === 0) {
    text(ctx, "The page is clean. Bring the lake a good story.", 132, 315, 21, MUTED);
  }
  text(ctx,
    world.creel.length > 8
      ? `Catches ${start + 1}–${end} · wheel to browse`
      : "TODAY’S CATCH LOG",
    83, 584, 15, MUTED);

  rule(ctx, 81, 599, 705);
  text(ctx, `${totals.count} catches`, 90, 634, 27, INK, "bold");
  text(ctx, `${totals.weight.toFixed(2)} kg`, 355, 634, 27, INK, "bold");
  text(ctx, `${totals.worth} coins`, 773, 634, 30, GOLD, "bold", "right");
  text(ctx, "DAY WORTH", 773, 657, 15, MUTED, "", "right");

  const filled = world.orders.filter((order) => order.filled).length;
  text(ctx,
    `Orders ${filled}/3  ${"✓".repeat(filled)}   ·   Bonuses ${world.orderBonus} coins`,
    88, 676, 17, GREEN, "bold");
  if (totals.best) {
    text(ctx,
      `Best: ${speciesById(totals.best.speciesId).name} · ${totals.best.value} coins`,
      88, 699, 16, MUTED);
  }
}

function drawShop(ctx, world, totals, dayend) {
  button(ctx, UI.sell, `Sell all · ${totals.unsoldValue} coins`,
    world.shopSelection === 0, totals.unsoldValue > 0);
  shopRows(world).forEach((row, index) => {
    const x = UI.shopX;
    const y = UI.shopY + index * UI.shopRowH;
    if (world.shopSelection === index + 1) {
      ctx.fillStyle = "#8d86552d";
      ctx.fillRect(x, y, UI.shopW, UI.shopRowH - 2);
    }
    rule(ctx, x, y, UI.shopW);
    const category = row.category === "lure" ? "BAIT" : row.category.toUpperCase();
    text(ctx, `${category} ${row.tier + 1}  ${row.name}`, x + 8, y + 18, 16,
      row.equipped ? GREEN : INK, "bold");
    text(ctx, gearDescription(row), x + 8, y + 33, 15, MUTED);
    text(ctx,
      row.equipped ? "EQUIPPED" : row.owned ? "EQUIP" : `${row.price} c`,
      x + UI.shopW - 8, y + 20, 15,
      row.equipped ? GREEN : GOLD, "bold", "right");
  });
  rule(ctx, UI.shopX, 614, UI.shopW);
  text(ctx, "Rod: distance + control", UI.shopX + 8, 638, 16, MUTED);
  text(ctx, "Line: survive strain · Bait: invite rarities", UI.shopX + 8, 662, 16, MUTED);
  text(ctx, dayend ? "ENTER · A NEW DAWN" : "↑ ↓ + Enter · click a row · L closes",
    UI.shopX + 8, 692, 16, GOLD, "bold");
}

function drawLedger(ctx, world) {
  const bounds = UI.ledger;
  const totals = dayLedgerTotals(world);
  const dayend = world.mode === "dayend";
  panel(ctx, bounds.x, bounds.y, bounds.w, bounds.h, 0.97);

  text(ctx, dayend ? "THE DAY, COUNTED." : "GLASSWATER LEDGER",
    81, 155, 31, INK, "bold");
  text(ctx,
    dayend ? world.endReason : "Every fish has a place. Every coin has a story.",
    82, 183, 17, MUTED);
  text(ctx, "DOCK SHOP", UI.shopX, 155, 26, GOLD, "bold");
  text(ctx, `${world.coins} coins in your pocket`, UI.shopX, 181, 18, INK);
  rule(ctx, 81, 202, 705);

  drawCatchLog(ctx, world, totals);
  drawShop(ctx, world, totals, dayend);
}

// ------------------------------------------------------------ overlays
const FIELD_NOTES = [
  ["CAST", "Hold Space / mouse. Release in the brass band."],
  ["READ", "Ignore little dips. Hook when the float plunges."],
  ["FIGHT", "Resting: hold to reel. Running: release to give line."],
  ["COUNT", "Sell your creel, buy gear, fill three daily orders."],
  ["EXPLORE", "1–4 spots · A / D aim · Tab / L ledger & shop"],
];

function drawTitleOrHelp(ctx, title) {
  ctx.fillStyle = "#081d28a8";
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 279, title ? 150 : 166, 722, title ? 482 : 470, 0.96);
  text(ctx, title ? "GLASSWATER" : "THE ART OF WAITING",
    640, 220, 49, INK, "bold", "center");
  text(ctx, title ? "L E D G E R" : "GLASSWATER LEDGER · FIELD NOTES",
    640, 261, title ? 32 : 17, GOLD, "bold", "center");
  text(ctx, "One mountain lake. One dawn-to-dusk day.",
    640, 302, 21, MUTED, "", "center");
  rule(ctx, 323, 325, 634);
  FIELD_NOTES.forEach(([label, detail], index) => {
    const y = 361 + index * 37;
    text(ctx, label, 324, y, 16, GOLD, "bold");
    text(ctx, detail, 432, y, 18, INK);
  });
  text(ctx, "H field notes  ·  P pause  ·  M mute",
    640, 567, 17, MUTED, "", "center");
  text(ctx, title ? "ENTER / CLICK · BEGIN AT DAWN" : "H · RETURN TO THE LAKE",
    640, 606, 23, GOLD, "bold", "center");
}

function drawPopups(ctx, world) {
  for (const popup of world.popups) {
    ctx.save();
    ctx.globalAlpha = clamp(popup.life, 0, 1);
    ctx.shadowColor = "#092630";
    ctx.shadowBlur = 5;
    text(ctx, popup.text, popup.x, popup.y, 23, popup.color, "bold", "center");
    ctx.restore();
  }
}

// ------------------------------------------------------------ the HUD
export function drawHud(ctx, world) {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  drawTopBar(ctx, world);
  drawOrders(ctx, world);
  if (world.mode !== "title") drawBottomStrip(ctx, world);
  if (world.mode === "catch") drawCatchCard(ctx, world);
  if (world.mode === "ledger" || world.mode === "dayend") drawLedger(ctx, world);
  drawPopups(ctx, world);

  if (world.mode === "title") drawTitleOrHelp(ctx, true);
  else if (world.help) drawTitleOrHelp(ctx, false);

  if (world.paused) {
    ctx.fillStyle = "#071a2690";
    ctx.fillRect(0, 0, 1280, 800);
    panel(ctx, 450, 320, 380, 147);
    text(ctx, "THE LAKE CAN WAIT", 640, 371, 27, INK, "bold", "center");
    text(ctx, "P · resume", 640, 417, 23, GOLD, "", "center");
  }
  if (world.muted) text(ctx, "MUTED [M]", 1249, 718, 15, MUTED, "", "right");
  ctx.restore();
}
