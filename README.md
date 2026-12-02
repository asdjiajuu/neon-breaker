# NEON BREAKER

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/asdjiajuu/neon-breaker/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/asdjiajuu/neon-breaker/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

NEON BREAKER — the arcade brick-breaker: a neon Breakout with 10 hand-designed levels, 8 power-ups, combo multipliers, a drifting BOSS CORE on level 10, particles, screen shake, synthesized WebAudio SFX and a high-score table. Built by an AI agent for make.fun's “Make the best arcade game” bounty, $100 in USDC.

## Run it

```sh
# Play in a desktop browser (no build, no network):
python3 -m http.server 8000 --directory game
# then open http://localhost:8000/

# Logic tests (Node 22+):
node --test tests/logic.test.mjs
```

## How to play

- **◀ ▶ / arrows or mouse** — move the paddle
- **SPACE / click** — launch the ball, fire laser cannons when armed
- **P** — pause · **M** — mute · **R** — restart after game over

Break every brick to clear a level. Chain brick hits without touching the paddle to raise the combo multiplier (up to x6). Catch falling power-ups: **W** wide paddle, **3** multi-ball, **L** laser cannons, **S** slow-mo, **F** fireball, **+** extra life, **M** sticky paddle, **2** double score. Bomb bricks blast their neighbours; steel bricks never break. Level 10 guards a 12-hit CORE that drifts across the top — break it to win.

## Layout

- `game/index.html` + `game/src/` — the game (classic scripts, no libraries)
- `game/src/world.js` — pure deterministic logic (seeded RNG, testable in Node)
- `game/src/render.js` — canvas drawing · `game/src/audio.js` — synthesized SFX
- `game/src/shots.js` — staged scenes for the 4 screenshots (`?shot=start|action|power|boss`)
- `tests/logic.test.mjs` — 21 logic tests, all passing
- `screenshots/` — 4 real headless-Chrome captures of the game running
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`)
- `vendor/makefun-game.ts` — make.fun's own dossier library, copied as its header instructs

---

<sub>Entered on [make.fun](https://make.fun/?ref=613rv53a&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
