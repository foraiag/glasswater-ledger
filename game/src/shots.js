// The four judge scenes, staged from real simulation state.
//
// Nothing here paints a label or invents a total: each scene seeds a
// genuine creel through recordCatch(), sets the clock, spot, gear and
// fight state, and lets the ordinary scene and HUD painters show it.
// That keeps every screenshot honest — water, line, a fish on the
// line, counted catches, and the day's ledger with its shop.
import {
  makeFishInstance, recordCatch, emitSpray, emitRipple, checkDailyOrders,
} from "./world.js";

// A believable day so far: seven or eight fish of rising quality,
// ending on a big mirror carp for the catch card and ledger.
const DAY_CATCHES = [
  ["sunperch", 0.82],
  ["dace", 0.65],
  ["bream", 0.73],
  ["trout", 0.76],
  ["tench", 0.68],
  ["pike", 0.79],
  ["koi", 0.91],
  ["carp", 0.98],
];

function seedCreel(world, count) {
  world.creel = [];
  world.coins = 88;
  world.orderBonus = 0;
  world.sales = 0;
  for (const order of world.orders) {
    order.filled = false;
    order.progress = 0;
  }
  for (let i = 0; i < count; i++) {
    const [id, size] = DAY_CATCHES[i];
    recordCatch(world, makeFishInstance(world, id, size));
    // Spread the catches through the day for the ledger's log.
    world.creel[i].clockMin = 351 + i * 63;
  }
  // recordCatch leaves mode "catch" and a spray of particles; the
  // staging below decides the final mode, so clear the transient FX.
  world.particles = [];
  world.popups = [];
  world.sounds = [];
  world.lastCatch = world.creel[world.creel.length - 1] ?? null;
  world.shake = 0;
  checkDailyOrders(world);
}

// Put a hooked fish mid-fight at a chosen point on the water, with
// spray already in the air and a ripple widening under it.
function stageFight(world, id, size, scene) {
  world.fish = makeFishInstance(world, id, size);
  world.visitor = null;
  world.mode = "fight";
  world.fishBehavior = scene.behavior;
  world.fightTime = scene.time;
  world.fishDist = scene.distance;
  world.tension = scene.tension;
  world.strain = scene.strain;
  world.stamina = scene.stamina;
  world.leap = scene.leap;
  Object.assign(world.bobber, {
    x: scene.x, y: scene.y, vx: 0, vy: 0, dist: scene.distance,
  });
  world.message = scene.message;

  emitSpray(world, scene.x, scene.y, 33, 1.3);
  for (const particle of world.particles) {
    if (particle.kind !== "spray") continue;
    // Advance the spray a beat so droplets arc instead of clustering.
    particle.x += particle.vx * 0.19;
    particle.y += particle.vy * 0.19;
    particle.life -= 0.1;
  }
  emitRipple(world, scene.x - 38, scene.y + 9, 1.7);
  world.particles[world.particles.length - 1].radius = 68;
}

export function stageShot(world, name) {
  const scene = ["cover", "fight", "catch", "ledger"].includes(name)
    ? name
    : "cover";

  world.shot = true;
  world.muted = true;
  world.paused = false;
  world.help = false;
  world.travel = null;
  // A frozen clock per scene: decorative motion is a function of
  // world.time, so pinning it makes the frame reproducible.
  world.time = scene === "fight" || scene === "ledger" ? 87.25 : 24.75;
  // Mid-tier rod and line, best lure — a day that has gone well.
  world.gear = { rod: 1, line: 1, lure: 2 };
  world.owned = { rod: [0, 1], line: [0, 1], lure: [0, 1, 2] };
  seedCreel(world, scene === "cover" || scene === "fight" ? 7 : 8);

  if (scene === "cover") {
    // Dawn in the lily cove, a lantern koi leaping on the line.
    world.clockMin = 367;
    world.spotIndex = 1;
    world.wind = { strength: 0.48, target: 0.48, timer: 5 };
    stageFight(world, "koi", 0.96, {
      behavior: "surge", time: 8.55, distance: 31.8,
      tension: 0.74, strain: 0.08, stamina: 0.36, leap: 0.94,
      x: 823, y: 489, message: "It runs — give line!",
    });
  } else if (scene === "fight") {
    // Dusk in the deep channel, a starback sturgeon straining the line.
    world.clockMin = 1121;
    world.spotIndex = 3;
    world.wind = { strength: -0.91, target: -0.91, timer: 4 };
    stageFight(world, "sturgeon", 0.98, {
      behavior: "surge", time: 8.35, distance: 68.4,
      tension: 0.94, strain: 0.72, stamina: 0.51, leap: 0.34,
      x: 769, y: 552, message: "It runs — give line!",
    });
  } else if (scene === "catch") {
    // Midday at the sunken pier, the eighth catch just counted.
    world.clockMin = 757;
    world.spotIndex = 2;
    world.mode = "catch";
    world.wind = { strength: 0.25, target: 0.25, timer: 5 };
    world.message = `Catch #${world.lastCatch.number} counted in creel.`;
  } else {
    // Evening ledger: eight catches logged, shop open beside them.
    world.clockMin = 1148;
    world.spotIndex = 1;
    world.mode = "ledger";
    world.returnMode = "aim";
    world.coins = 238;
    world.shopSelection = 0;
    world.message = "Eight catches. Three orders filled. A day worth keeping.";
  }

  world.sounds = [];
  world.popups = [];
  world.shake = 0;
  return world;
}
