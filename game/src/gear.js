// Tackle, money, and the arithmetic behind the ledger page.
//
// Three short catalogues — rods, lines, lures — each with a free
// starter tier and two paid upgrades.  Buying equips at once; selling
// the creel marks each record sold instead of deleting it, so the
// day's log stays complete and the totals below are the single source
// every screen reads from.

// Rods decide how far a cast can reach, how wide the sweet band on
// the charge meter is, and how fast a resting fish comes in.
export const RODS = [
  { id: "rod0", name: "Willow rod", price: 0, maxDistance: 64, sweet: 0.11, reel: 1 },
  { id: "rod1", name: "Ash spring", price: 65, maxDistance: 84, sweet: 0.16, reel: 1.15 },
  { id: "rod2", name: "Glasswater cane", price: 165, maxDistance: 110, sweet: 0.22, reel: 1.32 },
];

// Lines decide how much red-zone tension the fish can build before
// the strain meter fills, and how fast tension bleeds off when the
// player gives line.
export const LINES = [
  { id: "line0", name: "Linen line", price: 0, resistance: 1, recovery: 1 },
  { id: "line1", name: "Braided silk", price: 55, resistance: 1.55, recovery: 1.12 },
  { id: "line2", name: "Moonweave", price: 145, resistance: 2.2, recovery: 1.25 },
];

// Lures bend two dice: how soon something bites, and how strongly
// the rare species are drawn to the hook.
export const LURES = [
  { id: "lure0", name: "Bread & brass", price: 0, biteRate: 1, rare: 1 },
  { id: "lure1", name: "Copper spinner", price: 45, biteRate: 1.25, rare: 1.5 },
  { id: "lure2", name: "Moth lantern", price: 120, biteRate: 1.5, rare: 3.2 },
];

const CATALOGUES = [
  ["rod", RODS],
  ["line", LINES],
  ["lure", LURES],
];

// Every number the top bar, ledger and day-end page show, folded from
// the creel records in one pass.
export function dayLedgerTotals(world) {
  const totals = {
    count: world.creel.length,
    weight: 0,
    worth: 0,
    unsoldCount: 0,
    unsoldValue: 0,
    soldValue: 0,
    best: null,
  };
  for (const record of world.creel) {
    totals.weight += record.weight;
    totals.worth += record.value;
    if (record.sold) {
      totals.soldValue += record.value;
    } else {
      totals.unsoldCount += 1;
      totals.unsoldValue += record.value;
    }
    if (totals.best === null || record.value > totals.best.value) {
      totals.best = record;
    }
  }
  return totals;
}

// The shop as a flat list of nine rows, each knowing whether it is
// owned and whether it is the tier currently in hand.
export function shopRows(world) {
  const rows = [];
  for (const [category, table] of CATALOGUES) {
    table.forEach((item, tier) => {
      rows.push({
        ...item,
        category,
        tier,
        owned: world.owned[category].includes(tier),
        equipped: world.gear[category] === tier,
      });
    });
  }
  return rows;
}

// A little gold "+N coins" that floats up from the shop corner.
function coinPopup(world, text) {
  world.popups.push({
    x: 1020, y: 178, text, life: 2, maxLife: 2, color: "#f6d58b",
  });
  world.sounds.push("coin");
}

// Buy (or re-equip) one catalogue row by id.  Returns false and leaves
// a message in the world when the row is already equipped or the
// purse is short; the caller never has to pre-check.
export function buyGear(world, id) {
  const row = shopRows(world).find((item) => item.id === id);
  if (!row) return false;
  if (row.equipped) {
    world.message = `${row.name} is already equipped.`;
    return false;
  }
  if (!row.owned && world.coins < row.price) {
    world.message = `Need ${row.price - world.coins} more coins for ${row.name}.`;
    return false;
  }
  if (!row.owned) {
    world.coins -= row.price;
    world.owned[row.category].push(row.tier);
    coinPopup(world, `−${row.price} coins`);
  } else {
    world.sounds.push("plip");
  }
  world.gear[row.category] = row.tier;
  world.message = `${row.name} equipped.`;
  return true;
}

// Sell everything unsold in the creel.  Records stay in the log with
// their sold flag set; only the money moves.
export function sellCreel(world) {
  const total = dayLedgerTotals(world).unsoldValue;
  if (total === 0) {
    world.message = "Your creel is empty. The lake still has stories.";
    return 0;
  }
  for (const record of world.creel) record.sold = true;
  world.coins += total;
  world.sales += total;
  coinPopup(world, `+${total} coins`);
  world.message = `Sold the creel for ${total} coins. Every catch stays in your ledger.`;
  return total;
}

// One-line shop blurb per row, in the units that row actually changes.
export function gearDescription(row) {
  switch (row.category) {
    case "rod":
      return `${row.maxDistance} m · wider sweet spot`;
    case "line":
      return `${row.resistance.toFixed(1)}× strain resistance`;
    default:
      return `${row.biteRate.toFixed(2)}× bites · rare attraction`;
  }
}
