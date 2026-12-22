# Papaya Coast Kart GP

![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/bioganteng75/papaya-coast-kart-gp/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/bioganteng75/papaya-coast-kart-gp/reward.svg)

A complete original kart racer in plain canvas JavaScript: eight karts, three
laps around a sunset coastal circuit, item boxes, drifting, a risky sandy
shortcut, and a results table. No external assets — every pixel and sound is
generated in code.

## How to play

Serve the `game/` folder with any static file server (or open
`game/index.html` in a desktop browser) and press **START RACE**.

| Input | Action |
| --- | --- |
| W A S D / arrow keys | Drive (left turns left) |
| Shift (hold through a corner) | Drift — release for a mini-boost |
| Space / mouse click | Use the held item |
| Hold mouse | Accelerate, steer toward the pointer side |
| P / Esc | Pause |
| M | Mute |
| R | Restart the race |

Drive through the floating **? boxes** to roll an item: Papaya Boost,
Coconut Shield, Chili Slick (dropped behind you — rivals spin out on it),
or the rare Starfruit Rush (boost + shield + item magnet). Sand and grass
drag hard, so keep it on the asphalt — unless you are boosted and brave
enough for the sandy shortcut across the north-east hairpin.

First across the checkered finish after lap 3 wins. The HUD shows your lap,
live position out of 8, race clock, best lap, minimap, speed, and held item.

## Layout

- `game/index.html`, `game/style.css` — page shell
- `game/js/track.js` — circuit centerline, surfaces, scenery anchors
- `game/js/karts.js` — roster, arcade physics, rival AI
- `game/js/items.js` — item table and effects
- `game/js/audio.js` — synthesized WebAudio engine and effects
- `game/js/render.js` — all canvas drawing and HUD
- `game/js/game.js` — race state machine, input, camera, main loop
- `main.ts` — copy-only hand-in that writes `dossier.json` via
  `vendor/makefun-game.ts`
- `screenshots/` — renders of the game itself
