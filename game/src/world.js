// The fishing day itself: cast, wait, read, hook, fight, count.
//
// This module owns every rule and every number that decides an
// outcome.  The painter and the sound engine only read the state it
// leaves behind, so a headless bot can play whole days through
// stepWorld() and the tests can audit the balance without a browser.
//
// Modes: title → aim ⇄ charge → cast → wait → bite → fight → catch,
// with ledger (shop + log) reachable from anywhere and dayend when
// the light goes.  Two seeded streams run side by side: `rng` for
// fishing outcomes, `rngFx` for weather and spray.
import {
  DAY_START, DAY_END, GAME_MINUTES_PER_SECOND, HOOK_WINDOW,
  SPOTS, UI, clamp, phaseForClock, insideRect, signRect,
} from "./config.js";
import { hashSeed, mulberry32, randomBetween, weightedChoice } from "./rng.js";
import { SPECIES, speciesById } from "./species.js";
import {
  RODS, LINES, LURES, dayLedgerTotals, shopRows, buyGear, sellCreel,
} from "./gear.js";

export { PHASES, phaseForClock } from "./config.js";

// ------------------------------------------------------------ daily orders
// Three small contracts pinned above the dock: count, value, species.
// Each pays its bonus once, the moment the creel satisfies it.
function freshOrders() {
  return [
    { kind: "count", target: 3, bonus: 18, label: "Count 3 catches", progress: 0, filled: false },
    { kind: "value", target: 160, bonus: 30, label: "Land 160 coins of fish", progress: 0, filled: false },
    {
      kind: "species", species: "sunperch", target: 1, bonus: 22,
      label: "Land a Sunperch", progress: 0, filled: false,
    },
  ];
}

export function checkDailyOrders(world) {
  const totals = dayLedgerTotals(world);
  for (const order of world.orders) {
    if (order.kind === "count") order.progress = totals.count;
    else if (order.kind === "value") order.progress = totals.worth;
    else {
      order.progress = world.creel
        .filter((record) => record.speciesId === order.species).length;
    }
    if (!order.filled && order.progress >= order.target) {
      order.filled = true;
      world.coins += order.bonus;
      world.orderBonus += order.bonus;
      addPopup(world, `Order filled · +${order.bonus} coins`, 950, 272);
      world.sounds.push("coin");
    }
  }
}

// ------------------------------------------------------------ world state
export function createWorld(seed = "glasswater") {
  return {
    seed,
    rng: mulberry32(hashSeed(`${seed}:fishing`)),
    rngFx: mulberry32(hashSeed(`${seed}:weather-and-spray`)),

    mode: "title",
    returnMode: "aim",
    time: 0,
    day: 1,
    clockMin: DAY_START,
    spotIndex: 0,
    travel: null,
    paused: false,
    help: false,
    muted: false,
    shot: false,

    // Casting.
    aim: 0.08,
    charge: 0,
    chargeTime: 0,
    sweetCast: false,
    bobber: { x: 330, y: 460, vx: 0, vy: 0, dist: 0, targetX: 0, targetY: 0 },
    castTime: 0,

    // Waiting and the bite.
    visitor: null,
    fish: null,
    waitTime: 0,
    biteAt: 0,
    nextNibble: 0,
    nibble: 0,
    biteElapsed: 0,

    // The fight.
    tension: 0,
    strain: 0,
    stamina: 1,
    fishDist: 0,
    fightTime: 0,
    fishBehavior: "rest",
    leap: 0,
    reelSound: 0,
    creakTime: 0,
    shake: 0,

    // The ledger.
    lastCatch: null,
    creel: [],
    coins: 24,
    sales: 0,
    orderBonus: 0,
    gear: { rod: 0, line: 0, lure: 0 },
    owned: { rod: [0], line: [0], lure: [0] },
    orders: freshOrders(),
    shopSelection: 0,
    logOffset: 0,

    message: "The lake is waking. Hold to cast; wait for the plunge.",
    messageTime: 0,
    particles: [],
    popups: [],
    sounds: [],
    wind: { strength: 0.3, target: 0.3, timer: 0 },
    endReason: "",
  };
}

// ------------------------------------------------------------ effects
export function addPopup(world, text, x = 680, y = 378, color = "#ffe1a0") {
  world.popups.push({ text, x, y, life: 2.1, maxLife: 2.1, color });
}

export function emitRipple(world, x, y, size = 1) {
  world.particles.push({
    kind: "ring", x, y, vx: 0, vy: 0,
    radius: 6, growth: 48 * size, life: 1.35, maxLife: 1.35,
  });
}

export function emitSpray(world, x, y, amount = 16, intensity = 1) {
  for (let i = 0; i < amount; i++) {
    const angle = randomBetween(world.rngFx, -Math.PI + 0.1, -0.1);
    const speed = randomBetween(world.rngFx, 35, 145) * intensity;
    world.particles.push({
      kind: "spray",
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: randomBetween(world.rngFx, 0.4, 0.9),
      maxLife: 0.9,
      radius: randomBetween(world.rngFx, 1.2, 3.5),
    });
  }
  emitRipple(world, x, y, intensity);
}

// Wind wandering, screen shake settling, particles and popups ageing.
// Runs on the effects stream so it can never steal a fishing draw.
function updateWeatherAndEffects(world, dt) {
  world.wind.timer -= dt;
  if (world.wind.timer <= 0) {
    world.wind.target = randomBetween(world.rng, -1, 1);
    world.wind.timer = randomBetween(world.rng, 4, 8);
  }
  world.wind.strength +=
    (world.wind.target - world.wind.strength) * Math.min(1, dt * 1.4);
  world.shake = Math.max(0, world.shake - dt * 1.7);
  world.nibble = Math.max(0, world.nibble - dt);

  for (const particle of world.particles) {
    particle.life -= dt;
    if (particle.kind === "spray") {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 230 * dt;
    } else {
      particle.radius += particle.growth * dt;
    }
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  for (const popup of world.popups) {
    popup.life -= dt;
    popup.y -= dt * 19;
  }
  world.popups = world.popups.filter((p) => p.life > 0);
}

// ------------------------------------------------------------ fish instances
// Roll one individual of a species.  `sizeFraction` (0 small … 1 huge)
// may be pinned by the screenshot staging; otherwise it is drawn with
// a slight bias toward the middle of the range.  Weight follows the
// cube of length, value grows a little faster than size, and bigger
// fish fight harder.  Temper shifts the fight cycle per fish.
export function makeFishInstance(world, id, sizeFraction) {
  const fish = speciesById(id);
  const fraction = sizeFraction ?? Math.pow(world.rng(), 0.9);
  const length = Math.round(
    (fish.min + fraction * (fish.max - fish.min)) * 10) / 10;
  const weight = Math.max(0.05, fish.mass * Math.pow(length / 10, 3));
  return {
    speciesId: fish.id,
    length,
    weight: Math.round(weight * 100) / 100,
    value: Math.round(fish.baseValue * (0.6 + fraction * 1.45)),
    temper: world.rng() * 2,
    strength: fish.strength * (0.88 + fraction * 0.24),
  };
}

// Who is circling the float?  Candidates are the spot's species — or
// only the little shoreline three when the cast fell short — weighted
// by base odds, a strong preference for their feeding phase, and the
// lure's pull on rare fish.
function chooseVisitor(world) {
  const phase = phaseForClock(world.clockMin);
  const lure = LURES[world.gear.lure];
  const shortCast = world.bobber.dist < SPOTS[world.spotIndex].minimumCast;
  const candidates = shortCast
    ? SPECIES.filter((s) => ["dace", "sunperch", "bream"].includes(s.id))
    : SPECIES.filter((s) => s.spots.includes(world.spotIndex));
  const chosen = weightedChoice(world.rng, candidates, (entry) => {
    const feedingNow = entry.phases.includes(phase) ? 2.5 : 0.35;
    const rarePull = entry.odds < 4 ? lure.rare : 1;
    return entry.odds * feedingNow * rarePull;
  });
  return makeFishInstance(world, chosen.id);
}

// Land a fish into the creel: numbered, timed, priced, and checked
// against the day's orders before the catch card is shown.
export function recordCatch(world, fish = world.fish) {
  if (!fish) return null;
  const record = {
    number: world.creel.length + 1,
    speciesId: fish.speciesId,
    length: fish.length,
    weight: fish.weight,
    value: fish.value,
    clockMin: world.clockMin,
    sold: false,
  };
  world.creel.push(record);
  world.lastCatch = record;
  world.mode = "catch";
  world.fish = null;
  world.visitor = null;
  world.shake = 0.8;
  world.message = `Catch #${record.number} counted in creel. A little weight to the day.`;
  world.sounds.push("land");
  emitSpray(world, 256, 585, 22, 0.6);
  checkDailyOrders(world);
  return record;
}

// ------------------------------------------------------------ day cycle
export function startNewDay(world) {
  const earnings = sellCreel(world);
  world.day += 1;
  world.clockMin = DAY_START;
  world.mode = "aim";
  world.creel = [];
  world.orders = freshOrders();
  world.sales = 0;
  world.orderBonus = 0;
  world.fish = null;
  world.visitor = null;
  world.lastCatch = null;
  world.travel = null;
  world.logOffset = 0;
  world.tension = 0;
  world.strain = 0;
  world.stamina = 1;
  world.message = earnings
    ? `Remaining fish sold for ${earnings} coins. A new dawn, with your gear and savings.`
    : "A new dawn. Your gear and savings are yours to keep.";
}

// Walking between spots takes a breath; the scenery swaps halfway.
export function moveToSpot(world, index) {
  if (index === world.spotIndex || world.travel) return;
  if (!["aim", "charge", "cast", "wait", "bite"].includes(world.mode)) return;
  world.travel = { target: index, timer: 0, changed: false };
  world.mode = "aim";
  world.fish = null;
  world.visitor = null;
  world.message = `Walking to ${SPOTS[index].name}…`;
}

// ------------------------------------------------------------ casting
// Release the charge: distance from rod reach and charge, a bonus
// for stopping in the brass sweet band, aim and wind placing the
// float, and a simple ballistic arc to the target point.
export function castLine(world) {
  const rod = RODS[world.gear.rod];
  world.sweetCast = Math.abs(world.charge - 0.77) <= rod.sweet / 2;
  const power = 0.28 + world.charge * 0.72;
  const distance = rod.maxDistance * power * (world.sweetCast ? 1.08 : 1);
  const duration = 0.88 + distance * 0.006;
  const targetX = clamp(815 + world.aim * 300 + world.wind.strength * 25, 460, 1170);
  const targetY = clamp(604 - distance * 2.2, 357, 585);
  Object.assign(world.bobber, {
    x: 326,
    y: 399,
    targetX,
    targetY,
    dist: distance,
    vx: (targetX - 326) / duration,
    vy: (targetY - 399) / duration - 430 * duration / 2,
  });
  world.mode = "cast";
  world.castTime = 0;
  world.message = world.sweetCast
    ? "A clean cast. Let the rings settle."
    : "Let it settle. Small dips are only nibbles.";
  world.sounds.push("cast");
  if (world.sweetCast) addPopup(world, "SWEET CAST", 495, 350);
}

// The float lands: schedule nibbles and the real bite, and decide
// which fish is coming to look.
function beginWaiting(world) {
  world.mode = "wait";
  world.waitTime = 0;
  world.nextNibble = 1.25 + world.rng() * 0.65;
  world.biteAt = randomBetween(world.rng, 4.7, 8.2) /
    (SPOTS[world.spotIndex].biteRate * LURES[world.gear.lure].biteRate);
  world.visitor = chooseVisitor(world);
  world.nibble = 0;
  world.sounds.push("splash");
  emitSpray(world, world.bobber.x, world.bobber.y, 18);
  if (world.bobber.dist < SPOTS[world.spotIndex].minimumCast) {
    world.message = "Short of the deep water. Only small fish venture this close.";
  }
}

// ------------------------------------------------------------ the read
// The heart of the game.  Striking during a nibble scares the fish;
// striking on the plunge hooks it, and how quickly you read the
// plunge (Early / Perfect / Good / Late) sets the opening tension
// and how much stamina the fish keeps.
export function readTheBite(world) {
  if (world.mode === "wait") {
    world.message = "Too soon — that was a nibble";
    addPopup(world, "TOO SOON", world.bobber.x, world.bobber.y - 45, "#efb099");
    world.visitor = null;
    world.mode = "aim";
    world.sounds.push("plip");
    return;
  }
  if (world.mode !== "bite" || !world.visitor) return;

  const timing = world.biteElapsed;
  let quality = "Good";
  if (timing < 0.08) quality = "Early";
  else if (timing < 0.31) quality = "Perfect";
  else if (timing > 0.46) quality = "Late";

  world.fish = world.visitor;
  world.visitor = null;
  world.mode = "fight";
  world.tension = quality === "Perfect" ? 0.34 : quality === "Good" ? 0.43 : 0.58;
  world.stamina = quality === "Perfect" ? 0.84 : quality === "Good" ? 0.94 : 1;
  world.strain = 0;
  world.fishDist = world.bobber.dist;
  world.fightTime = 3.4;
  world.fishBehavior = "rest";
  world.leap = 0;
  world.message = "Resting — reel now!";
  addPopup(world, `${quality.toUpperCase()} HOOK`, world.bobber.x, world.bobber.y - 70);
  world.sounds.push("hook");
  emitSpray(world, world.bobber.x, world.bobber.y, 28, 1.2);
}

function loseFish(world, reason) {
  world.mode = "aim";
  world.fish = null;
  world.visitor = null;
  world.tension = 0;
  world.strain = 0;
  world.leap = 0;
  world.message = reason;
  addPopup(world, "FISH LOST", 725, 405, "#e7a998");
  world.sounds.push("snap");
}

// ------------------------------------------------------------ the fight
// A ten-second behaviour cycle, phase-shifted by the fish's temper:
// run (3.1 s), rest (4.4 s), surge (2.5 s, with a leap).  Reeling a
// resting fish brings it in and tires it; reeling against a run or
// surge mostly builds tension.  Tension past 0.83 builds strain,
// strain at 1 snaps the line, and a fish that reaches 144 m is gone.
// Reading the cycle beats mashing — the bot tests prove it.
export function fightTension(world, dt, reeling) {
  const fish = world.fish;
  if (!fish) {
    world.mode = "aim";
    return;
  }
  const rod = RODS[world.gear.rod];
  const line = LINES[world.gear.line];

  world.fightTime += dt;
  const cycle = (world.fightTime + fish.temper) % 10;
  const previous = world.fishBehavior;
  world.fishBehavior = cycle < 3.1 ? "run" : cycle < 7.5 ? "rest" : "surge";
  const behavior = world.fishBehavior;
  if (behavior !== previous) {
    world.message = behavior === "rest"
      ? "Resting — reel now!"
      : "It runs — give line!";
    if (behavior === "surge") {
      world.sounds.push("splash");
      world.shake = 0.65;
      emitSpray(world, world.bobber.x, world.bobber.y, 27, 1.35);
    }
  }

  const effort = fish.strength;
  if (reeling) {
    const tensionRate = behavior === "rest" ? 0.105
      : behavior === "run" ? 0.52 : 0.75;
    world.tension += dt * tensionRate * effort / Math.sqrt(line.resistance);
    if (behavior === "rest") {
      world.fishDist -= dt * 7.8 * rod.reel;
      world.stamina -= dt * 0.117 * rod.reel / effort;
    } else {
      world.fishDist -= dt * 0.65 * rod.reel;
      world.stamina -= dt * 0.008;
    }
    world.reelSound -= dt;
    if (world.reelSound <= 0) {
      world.sounds.push("reel");
      world.reelSound = 0.16;
    }
  } else {
    world.tension -= dt * 0.42 * line.recovery;
    if (behavior !== "rest") {
      world.fishDist += dt * (behavior === "surge" ? 3.3 : 2.1);
    }
    if (behavior === "surge") world.stamina -= dt * 0.045 / effort;
  }
  world.tension = clamp(world.tension, 0.05, 1.14);
  world.fishDist = clamp(world.fishDist, 2, 145);

  if (world.tension > 0.83) {
    world.strain += dt * (world.tension - 0.78) * 1.8 / line.resistance;
    world.creakTime -= dt;
    if (world.creakTime <= 0) {
      world.sounds.push("creak");
      world.creakTime = 0.5;
    }
  } else {
    world.strain = Math.max(0, world.strain - dt * 0.14);
  }

  const leapTarget = behavior === "surge"
    ? Math.max(0, Math.sin((cycle - 7.5) / 2.5 * Math.PI))
    : 0;
  world.leap += (leapTarget - world.leap) * Math.min(1, dt * 7);

  // The fish (and its float) wander as the fight moves.
  world.bobber.x = clamp(
    760 + world.fishDist * 2.8 + Math.sin(world.fightTime * 1.8) * 43, 565, 1140);
  world.bobber.y = 527 - world.fishDist * 0.8 + Math.sin(world.fightTime * 2.2) * 10;

  if (world.strain >= 1) {
    loseFish(world, "The line snapped. Give line when it runs.");
  } else if (world.fishDist >= 144) {
    loseFish(world, "It reached the channel. A stronger rod would turn it.");
  } else if (world.stamina <= 0) {
    recordCatch(world);
  }
}

// ------------------------------------------------------------ ledger input
function handleShopInput(world, input, clicked) {
  const rows = shopRows(world);
  const slots = rows.length + 1; // slot 0 is the sell button
  if (input.consumePress("ArrowDown")) {
    world.shopSelection = (world.shopSelection + 1) % slots;
  }
  if (input.consumePress("ArrowUp")) {
    world.shopSelection = (world.shopSelection + rows.length) % slots;
  }
  if (input.wheel) {
    const furthest = Math.max(0, world.creel.length - UI.logRows);
    world.logOffset = clamp(world.logOffset + Math.sign(input.wheel), 0, furthest);
  }
  if (clicked) {
    const { x, y } = input.mouse;
    if (insideRect(x, y, UI.sell)) sellCreel(world);
    if (x >= UI.shopX && x <= UI.shopX + UI.shopW) {
      const index = Math.floor((y - UI.shopY) / UI.shopRowH);
      if (index >= 0 && index < rows.length) {
        world.shopSelection = index + 1;
        buyGear(world, rows[index].id);
      }
    }
  }
  if (world.mode === "ledger" && input.consumePress("Enter")) {
    if (world.shopSelection === 0) sellCreel(world);
    else buyGear(world, rows[world.shopSelection - 1].id);
  }
  checkDailyOrders(world);
}

function openLedger(world) {
  world.returnMode = world.mode;
  world.mode = "ledger";
  world.logOffset = 0;
}

// ------------------------------------------------------------ one step
export function stepWorld(world, dt, input) {
  const clicked = input.consumeClick();
  const space = input.consumePress("Space");
  const enter = input.consumePress("Enter");
  const ledgerKey = input.consumePress("Tab") || input.consumePress("KeyL");
  if (input.consumePress("KeyM")) world.muted = !world.muted;
  if (input.consumePress("KeyH")) world.help = !world.help;
  if (input.consumePress("KeyP") && world.mode !== "title") {
    world.paused = !world.paused;
  }

  if (world.mode === "title") {
    world.time += dt;
    if (enter || clicked) {
      world.mode = "aim";
      world.help = false;
      world.message = "Hold Space to charge. Release near the brass band.";
    }
    return;
  }
  if (world.paused || world.help) return;

  const ledgerClicked = clicked &&
    insideRect(input.mouse.x, input.mouse.y, UI.ledgerButton);
  if (ledgerKey || ledgerClicked) {
    if (world.mode === "ledger") world.mode = world.returnMode;
    else if (world.mode !== "dayend") openLedger(world);
    return;
  }
  if (input.consumePress("Escape")) {
    if (world.mode === "ledger") world.mode = world.returnMode;
    else if (world.mode === "charge") world.mode = "aim";
    return;
  }

  world.time += dt;
  updateWeatherAndEffects(world, dt);

  // The ledger and the day-end page share the shop controls; Enter
  // on dayend starts tomorrow, elsewhere it buys or sells.
  if (world.mode === "ledger" || world.mode === "dayend") {
    if (world.mode === "dayend" && enter) {
      startNewDay(world);
      return;
    }
    if (enter) input.pressed.add("Enter");
    handleShopInput(world, input, clicked);
    return;
  }
  if (world.mode === "catch") {
    if (enter || clicked || space) {
      world.mode = "aim";
      world.message = "Counted and kept. Cast again, or open the ledger to sell.";
    }
    return;
  }

  // The clock only runs while fishing — not in the ledger, not on
  // the catch card — and dusk ends the day wherever you stand.
  world.clockMin = Math.min(
    DAY_END, world.clockMin + dt * GAME_MINUTES_PER_SECOND);
  if (world.clockMin >= DAY_END) {
    world.mode = "dayend";
    world.fish = null;
    world.visitor = null;
    world.travel = null;
    world.endReason = "The last light leaves the lake.";
    world.message = "The day is counted. Enter begins a new dawn; unsold fish are sold automatically.";
    checkDailyOrders(world);
    return;
  }

  if (world.travel) {
    world.travel.timer += dt;
    if (world.travel.timer > 0.48 && !world.travel.changed) {
      world.spotIndex = world.travel.target;
      world.travel.changed = true;
      world.message = SPOTS[world.spotIndex].description;
    }
    if (world.travel.timer >= 1.1) world.travel = null;
    return;
  }

  // Spot signs and number keys.
  for (let i = 0; i < 4; i++) {
    const keyed = input.consumePress(`Digit${i + 1}`);
    const signed = clicked &&
      insideRect(input.mouse.x, input.mouse.y, signRect(i));
    if (keyed || signed) {
      moveToSpot(world, i);
      return;
    }
  }

  const holding = input.keys.has("Space") || input.mouse.down;
  const action = space || clicked;

  if (world.mode === "aim" || world.mode === "charge") {
    if (input.mouse.moved) {
      world.aim = clamp((input.mouse.x - 815) / 300, -1, 1);
    }
    if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) {
      world.aim -= dt * 0.8;
    }
    if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) {
      world.aim += dt * 0.8;
    }
    world.aim = clamp(world.aim, -1, 1);
  }

  switch (world.mode) {
    case "aim":
      if (action) {
        world.mode = "charge";
        world.chargeTime = 0;
        world.charge = 0;
      }
      return;

    case "charge":
      world.chargeTime += dt;
      // The meter sweeps up and eases back like a drawn bow.
      world.charge = (1 - Math.cos(world.chargeTime * 3.1)) / 2;
      if (!holding) castLine(world);
      return;

    case "cast": {
      world.castTime += dt;
      world.bobber.vy += 430 * dt;
      world.bobber.vx += world.wind.strength * dt * 9;
      world.bobber.x += world.bobber.vx * dt;
      world.bobber.y += world.bobber.vy * dt;
      if (world.bobber.vy > 0 && world.bobber.y >= world.bobber.targetY) {
        world.bobber.y = world.bobber.targetY;
        beginWaiting(world);
      }
      return;
    }

    case "wait": {
      if (action) {
        readTheBite(world);
        return;
      }
      world.waitTime += dt;
      world.bobber.x += world.wind.strength * dt * 1.6;
      if (world.waitTime >= world.biteAt) {
        world.mode = "bite";
        world.biteElapsed = 0;
        world.message = "PLUNGE! Hook now!";
        world.sounds.push("bite");
        emitSpray(world, world.bobber.x, world.bobber.y, 26, 1.05);
        return;
      }
      if (world.waitTime >= world.nextNibble) {
        world.nibble = 0.38;
        world.nextNibble += 1.45 + world.rng() * 0.8;
        emitRipple(world, world.bobber.x, world.bobber.y, 0.4);
        world.sounds.push("plip");
        world.message = "A little dip. Wait for the plunge…";
        // Short casts in weedy water sometimes hook the weeds.
        if (world.rng() < SPOTS[world.spotIndex].snag && world.bobber.dist < 45) {
          world.mode = "aim";
          world.visitor = null;
          world.message = "A lily stem caught the hook. Cast farther from the weeds.";
        }
      }
      return;
    }

    case "bite":
      world.biteElapsed += dt;
      if (action && world.biteElapsed <= HOOK_WINDOW) {
        readTheBite(world);
      } else if (world.biteElapsed > HOOK_WINDOW) {
        world.mode = "aim";
        world.visitor = null;
        world.message = "The rings are empty. That was the bite — be ready for the plunge.";
        addPopup(world, "MISSED BITE", world.bobber.x, world.bobber.y - 45, "#dfb5a3");
      }
      return;

    case "fight":
      fightTension(world, dt, holding);
      return;

    default:
      return;
  }
}
