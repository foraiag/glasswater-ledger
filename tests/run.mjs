// Bot audit: plays the real world code across seeds and spots — cast, read the
// bite, fight by the tension rules — and checks the ledger/shop arithmetic.
import { createWorld, stepWorld } from "../game/src/world.js";
import { SPECIES } from "../game/src/species.js";
import { dayLedgerTotals, sellCreel, buyGear, shopRows } from "../game/src/gear.js";
import { stageShot } from "../game/src/shots.js";

function fakeInput() {
  return {
    keys: new Set(), pressed: new Set(), wheel: 0,
    mouse: { x: 815, y: 460, down: false, pressed: false, moved: false },
    consumePress(c) { const h = this.pressed.has(c); this.pressed.delete(c); return h; },
    consumeClick() { const h = this.mouse.pressed; this.mouse.pressed = false; return h; },
  };
}
const DT = 1 / 60;
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

check("eleven species", SPECIES.length === 11, SPECIES.map((s) => s.name).join(", "));

// Full bot day per seed: reading policy (reel only when not running / tension safe).
for (const seed of ["golden", "alpha", "beta", "gamma"]) {
  const world = createWorld(seed);
  const input = fakeInput();
  input.pressed.add("Enter");
  let casts = 0, hooks = 0, landed = 0, lost = 0, guard = 0;
  let chargeHeld = 0;
  while (world.mode !== "dayend" && guard++ < 60 * 60 * 30) {
    if (world.mode === "aim" && !world.travel) {
      if (casts > 0 && casts % 6 === 0 && world.spotIndex < 3) {
        input.pressed.add(`Digit${world.spotIndex + 2}`);
      } else {
        input.keys.add("Space"); input.pressed.add("Space"); chargeHeld = 0;
      }
    } else if (world.mode === "charge") {
      chargeHeld += DT;
      if (chargeHeld > 0.85) input.keys.delete("Space");
    } else if (world.mode === "bite") {
      input.pressed.add("Space"); hooks++;
    } else if (world.mode === "fight") {
      const reel = world.fishBehavior !== "run" && world.tension < 0.72;
      if (reel) input.keys.add("Space"); else input.keys.delete("Space");
    } else if (world.mode === "catch") {
      landed++; input.pressed.add("Enter"); input.keys.delete("Space");
    }
    const before = world.mode;
    stepWorld(world, DT, input);
    if (before === "charge" && world.mode === "cast") casts++;
    if (before === "fight" && world.mode === "aim") lost++;
    world.sounds.length = 0;
  }
  const totals = dayLedgerTotals(world);
  check(`bot day ${seed}`, landed >= 3 && totals.count === landed,
    `${casts} casts, ${hooks} hooks, ${landed} landed, ${lost} lost, creel ${totals.count}, worth ${totals.worth}, coins ${world.coins}`);
  const coinsBefore = world.coins;
  const sold = sellCreel(world);
  check(`sell ${seed}`, world.coins === coinsBefore + sold && dayLedgerTotals(world).unsoldValue === 0,
    `sold ${sold}`);
}

// Shop: buy every affordable row, gear tiers only rise, coins never negative.
{
  const world = createWorld("shop");
  world.coins = 5000;
  for (const row of shopRows(world)) buyGear(world, row.id);
  check("shop buys", world.coins >= 0 && world.gear.rod === 2 && world.gear.line === 2 && world.gear.lure === 2,
    `coins left ${world.coins}, gear ${JSON.stringify(world.gear)}`);
}

// Mashing must fail where reading succeeds: hold reel through every run.
{
  let mashLanded = 0, readLanded = 0;
  for (const policy of ["mash", "read"]) {
    for (const seed of ["m1", "m2", "m3", "m4", "m5", "m6"]) {
      const world = createWorld(seed);
      const input = fakeInput();
      input.pressed.add("Enter");
      let guard = 0, chargeHeld = 0;
      while (world.clockMin < 900 && guard++ < 60 * 60 * 12) {
        if (world.mode === "aim" && !world.travel) {
          input.keys.add("Space"); input.pressed.add("Space"); chargeHeld = 0;
        } else if (world.mode === "charge") {
          chargeHeld += DT;
          if (chargeHeld > 0.85) input.keys.delete("Space");
        } else if (world.mode === "bite") input.pressed.add("Space");
        else if (world.mode === "fight") {
          const reel = policy === "mash" || (world.fishBehavior !== "run" && world.tension < 0.72);
          if (reel) input.keys.add("Space"); else input.keys.delete("Space");
        } else if (world.mode === "catch") {
          if (policy === "mash") mashLanded++; else readLanded++;
          input.pressed.add("Enter"); input.keys.delete("Space");
        }
        stepWorld(world, DT, input);
        world.sounds.length = 0;
      }
    }
  }
  check("reading beats mashing", readLanded > mashLanded, `read ${readLanded} vs mash ${mashLanded}`);
}

// Screenshot scenes stage real counted state.
for (const name of ["cover", "fight", "catch", "ledger"]) {
  const world = createWorld("golden");
  stageShot(world, name);
  const totals = dayLedgerTotals(world);
  check(`shot ${name}`, totals.count >= 7 && totals.worth > 0,
    `mode ${world.mode}, creel ${totals.count}, worth ${totals.worth}, fish ${world.fish?.speciesId ?? world.lastCatch?.speciesId ?? "-"}`);
}

console.log(failures ? `${failures} FAILURES` : "ALL PASS");
process.exit(failures ? 1 : 0);
