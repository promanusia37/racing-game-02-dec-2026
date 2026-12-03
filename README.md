# racing-game-02-dec-2026

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/promanusia37/racing-game-02-dec-2026/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/promanusia37/racing-game-02-dec-2026/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

DUSTLINE GP is a top-down desert circuit racer: pick one of three cars — the balanced FALCON, the straight-line VIPER, or the grippy MANTIS — then race 7 AI rivals over 3 laps of the Dustline Circuit, a loop of long straights, a sweeping Turn 1, a tight hairpin and an S-curve section. Brake late, drift the hairpin with the handbrake, keep it on the asphalt: the dust off the road scrubs your speed.

## Run it

```sh
node serve.ts
```

`serve.ts` serves `game/` on http://localhost:8080 — open it in desktop Chrome and play. No build step, no network requests: every file the game loads lives under `game/`. All sound is synthesised with WebAudio.

## How to play

- **WASD / arrows** — drive (up accelerates, down brakes/reverses, left/right steer)
- **SPACE** — handbrake drift
- **P** — pause; **M** — mute; **R** — restart; **ENTER** — start
- **Mouse** — pick a car and press START on the title screen

The HUD shows your lap (of 3), race position (of 8), speed in km/h, race and best-lap times, live standings and a minimap of the whole circuit. The checkered start/finish line ends each lap; crossing it after lap 3 finishes the race and shows the full results table. Your best lap is saved locally.

<sub>Entered on [make.fun](https://make.fun/?ref=4zjfgdng&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
