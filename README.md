# Lantern Bay Kart Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/musefireflyy/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/musefireflyy/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer for make.fun's **Make the best kart racer game**
bounty. Eight karts line up under the Lantern Bay gantry at sunset for
three laps of a coastal circuit: a long start straight past the
grandstand, a hairpin around the village pond, a climb through the
lantern pines, and a sandy shortcut across the south-west loop that is
slower per metre but much shorter — find it by trying.

You start 4th. Drift through corners to charge a mini-boost, hit the
chevron boost pads, and grab the glowing crates: leaders roll defence
(Bubble Shield, Firecracker), the back of the pack rolls comebacks
(Ember Boost, the invincible Comet Star). Seven AI rivals with their own
racing lines and gentle rubber-banding keep the pack honest, and the
results screen settles who crossed first. Static files, desktop Chrome,
keyboard and mouse, no network requests: every pixel is code-drawn
canvas art and every sound is synthesised.

## Play

Serve `game/` with any static server and open it in desktop Chrome, for
example:

```sh
npx serve game
```

- **Enter / click** — start the countdown (hold W late for a rocket
  start, too early and you stall)
- **W A S D / arrows** — drive and steer; **S** brakes and reverses
- **Hold the mouse** — steer toward the cursor while it is held
- **Shift** — drift; release to spend the charge as a mini-boost
- **Space / E** (or click the item slot) — use your item
- **M** — mute · **R** — restart the race

## Entry

- `main.ts` — Node 22 program that copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via the kit's
  `vendor/makefun-game.ts` (unchanged).
- `game/index.html` — page shell; the game is small ES modules under
  `game/src/` (`track`, `karts`, `items`, `render`, `audio`, `main`).
- `screenshots/` — four real renders (`?shot=grid|race|item|finish`
  poses): the grid under the gantry, a lap-2 drift chase, a shielded
  item fight, and the finish.

MIT licensed.
