// Seeded randomness for the lake.
//
// A seed word ("golden", a player's own word, …) is hashed once, then
// independent mulberry32 streams are spun off it: one for fishing
// outcomes, one for weather and spray, one for audio noise.  Keeping
// the streams apart means a decorative ripple can never change which
// fish bites, and the same seed always replays the same day.

// FNV-1a over the seed word, finished with a murmur-style avalanche so
// similar words ("lake1", "lake2") land far apart.
export function hashSeed(word) {
  const text = String(word);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  return hash >>> 0;
}

// mulberry32: a tiny 32-bit generator, plenty for a fishing day and
// identical in every browser and in Node, which the bot tests rely on.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform draw in [minimum, maximum).
export function randomBetween(random, minimum, maximum) {
  return minimum + (maximum - minimum) * random();
}

// Pick one entry with probability proportional to weightOf(entry).
// Negative weights count as zero; if every weight is zero the last
// entry wins, so callers never receive undefined.
export function weightedChoice(random, entries, weightOf) {
  const weights = entries.map((entry) => Math.max(0, weightOf(entry)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let ticket = random() * total;
  for (let i = 0; i < entries.length; i++) {
    ticket -= weights[i];
    if (ticket <= 0) return entries[i];
  }
  return entries[entries.length - 1];
}
