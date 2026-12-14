# Glasswater Ledger — one day on the lake, priced

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/foraiag/glasswater-ledger/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/foraiag/glasswater-ledger/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Entry for the make.fun bounty: https://make.fun/bounty/best-fishing-game-20261213-1200

Dawn to dusk on a mountain lake. You fish from the dock, every catch is
**counted in the creel and priced in the day ledger**, and at the dock shop
you sell the day, buy better gear, and fill the day's three orders before
the light goes. The lake changes by the hour — dawn gold, noon teal, dusk
violet — and so do the fish.

## The read is the game

- **Spots matter.** Reed Shallows for fast small fish, Lily Cove for carp
  (mind the snags), the Sunken Pier for perch and pikejaw, the Deep Channel
  for eel, catfish and the starback sturgeon — if your rod can reach it.
- **Times matter.** Lantern koi rise at dawn in the cove; dusk catfish wake
  as the lanterns light. The clock is a tackle box.
- **Bites need reading.** Nibbles dip the bobber small — hook then and you
  scare the fish. The real bite plunges it with a splash and a `!`; your
  hook timing (Perfect / Good / Late) sets the fight you get.
- **Fights need reading.** The fish runs, rests and surges, telegraphed by
  line angle and spray. Reel a resting fish, give line to a running one,
  watch the tension bar: red builds strain, strain snaps line. Big fish
  leap clear of the water and land with weight.
- **Gear changes the cast.** Rod tiers reach farther with a wider sweet
  spot, line tiers forgive red-zone seconds, lures bend the species table
  toward the fish you are hunting. Wind gusts push every cast.

Eleven original species, each drawn as itself — sunperch, reed dace, mirror
carp, glass eel, dusk catfish, lantern koi, pikejaw, mist trout, copper
bream, velvet tench, starback sturgeon — priced by length, logged by name.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser — no network, no build
step, no assets. Add `?seed=word` for a repeatable lake.

- **Hold/release Space or mouse** charge and cast · **A/D or mouse** aim
- **Space/click** hook the bite · **hold** reel, **release** give line
- **1–4** change spot · **L/Tab** ledger & shop · **H** help
- **P** pause · **M** mute · sound is synthesised live with WebAudio

## Source layout

One job per file under `game/src/`: `config` (field, spots, palette),
`rng` (seeded lake), `species` (the eleven fish and their portraits),
`gear` (rods, lines, lures, shop), `world` (day clock, cast, bite, fight),
`input`, `audio`, `render` (sky, water, dock, line), `hud` (meters, catch
card, ledger), `shots` (the four judge scenes), `main` (loop and wiring).
`main.ts` hands the game in with the vendored make.fun dossier library.

MIT licensed.
