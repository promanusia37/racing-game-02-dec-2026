// World: the race state and its step. Owns the track, the cars, particles,
// lap bookkeeping and the finish — the screens in main.js only read it and
// hand it the player's controls.

import { TOTAL_LAPS, RACER_COUNT, CAR_CHOICES, RIVALS, STEP, COUNTDOWN_MS } from './config.js';
import { buildTrack, gridSlot, nearestSample } from './track.js';
import { makeCar, stepCar, collideCars, updateProgress } from './physics.js';
import { driveAI } from './ai.js';
import { mulberry32, range } from './random.js';

/** Fixed decoration, seeded so every load draws the same desert. */
export function buildDecor(track) {
  const rng = mulberry32(20261202);
  const decor = { speckles: [], rocks: [], cacti: [], tires: [], stand: { x: 0, y: 0, w: 260, h: 52 } };
  const farFromTrack = (x, y, margin) => {
    const n = nearestSample(track, x, y, -1);
    return n.dist > margin;
  };
  for (let i = 0; i < 700; i += 1) {
    decor.speckles.push({
      x: range(rng, 0, 2600), y: range(rng, 0, 1900),
      size: range(rng, 2, 5),
      color: rng() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)',
    });
  }
  let placed = 0;
  let guard = 0;
  while (placed < 26 && guard < 600) {
    guard += 1;
    const x = range(rng, 60, 2540);
    const y = range(rng, 60, 1840);
    if (!farFromTrack(x, y, 130)) continue;
    decor.rocks.push({ x, y, r: range(rng, 8, 22) });
    placed += 1;
  }
  placed = 0;
  guard = 0;
  while (placed < 34 && guard < 800) {
    guard += 1;
    const x = range(rng, 60, 2540);
    const y = range(rng, 60, 1840);
    if (!farFromTrack(x, y, 150)) continue;
    decor.cacti.push({ x, y, h: range(rng, 26, 52) });
    placed += 1;
  }
  // Tyre stacks guard the outside of the hairpin and Turn 1 (infield spots,
  // clear of the asphalt).
  for (const [x, y] of [[2050, 700], [1750, 470], [2520, 900], [2400, 1300], [600, 280]]) {
    decor.tires.push({ x, y });
  }
  // Grandstand beside the main straight, south of the start line, clear of
  // the minimap's usual corner.
  decor.stand = { x: 480, y: 1660, w: 260, h: 52 };
  return decor;
}

export function createWorld() {
  const track = buildTrack();
  const world = {
    track,
    decor: buildDecor(track),
    cars: [],
    player: null,
    screen: 'title',
    raceTime: 0,
    countdownLeft: COUNTDOWN_MS / 1000,
    message: '',
    messageUntil: 0,
    positions: [],
    particles: [],
    skids: [],
    carChoice: 0,
    bestLapEver: 0,
    finishedCount: 0,
    resultsAt: 0,
    shotNote: '',
    carCards: [],
    startButton: null,
    goBeeped: false,
  };
  try {
    world.bestLapEver = Number(localStorage.getItem('dustline-best-lap') || 0) || 0;
  } catch { world.bestLapEver = 0; }
  resetGrid(world);
  return world;
}

function applyChoiceToPlayer(world) {
  const spec = CAR_CHOICES[world.carChoice];
  const p = world.player;
  p.name = 'YOU';
  p.color = spec.color;
  p.dark = spec.dark;
  p.accent = spec.accent;
  p.accelMul = spec.accelMul;
  p.topMul = spec.topMul;
  p.gripMul = spec.gripMul;
  p.turnMul = spec.turnMul;
}

/** (Re)build the grid: player + 7 rivals on the start line, race not started. */
export function resetGrid(world) {
  const cars = [makeCar({ name: 'YOU', color: '#e8442e', dark: '#8f1d10', accent: '#ffd23e', skill: 1 })];
  for (const r of RIVALS) cars.push(makeCar(r));
  // Shuffle the grid slightly so the player does not always start last.
  const order = [0, 1, 2, 3, 4, 5, 6, 7];
  const rng = mulberry32(99 + world.carChoice);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Player starts P5: midfield, with cars to chase and cars behind.
  const grid = [1, 2, 3, 4, 0, 5, 6, 7];
  cars.forEach((car, i) => {
    const slot = grid.indexOf(i);
    const pose = gridSlot(world.track, slot);
    car.x = pose.x;
    car.y = pose.y;
    car.heading = pose.heading;
    car.vx = 0; car.vy = 0; car.speed = 0;
    car.lap = 1; car.progress = 0; car.totalProgress = -slot * 62;
    car.sample = 0;
    car.finished = false; car.finishTime = 0; car.bestLap = 0; car.lapStart = 0;
    car.finishedPlace = 0;
    car.lateral = (i % 3 - 1) * 18;
  });
  world.cars = cars;
  world.player = cars[0];
  applyChoiceToPlayer(world);
  world.positions = [...cars].sort((a, b) => b.totalProgress - a.totalProgress);
  world.particles = [];
  world.skids = [];
  world.raceTime = 0;
  world.finishedCount = 0;
  world.resultsAt = 0;
  world.finalLapShown = false;
  world.playerBump = false;
  world.message = '';
  world.goBeeped = false;
}

export function startRace(world) {
  resetGrid(world);
  world.screen = 'countdown';
  world.countdownLeft = COUNTDOWN_MS / 1000;
  world.message = '';
}

function setMessage(world, text, seconds) {
  world.message = text;
  world.messageUntil = world.raceTime + seconds;
}

function spawnParticles(world, car, kind) {
  if (world.particles.length > 220) return;
  const back = -20;
  const bx = car.x + Math.cos(car.heading) * back;
  const by = car.y + Math.sin(car.heading) * back;
  world.particles.push({
    x: bx + (Math.random() - 0.5) * 14,
    y: by + (Math.random() - 0.5) * 14,
    vx: -car.vx * 0.12 + (Math.random() - 0.5) * 30,
    vy: -car.vy * 0.12 + (Math.random() - 0.5) * 30,
    life: 0.7, max: 0.7,
    size: kind === 'smoke' ? 9 : 7,
    color: kind,
  });
}

function addSkid(world, car) {
  if (world.skids.length > 700) world.skids.splice(0, 40);
  const bx = car.x - Math.cos(car.heading) * 16;
  const by = car.y - Math.sin(car.heading) * 16;
  const px = -Math.sin(car.heading);
  const py = Math.cos(car.heading);
  for (const side of [-1, 1]) {
    const x = bx + px * 9 * side;
    const y = by + py * 9 * side;
    const prev = car['skidPrev' + side];
    if (prev) {
      world.skids.push({ x1: prev.x, y1: prev.y, x2: x, y2: y, life: 5, max: 5 });
    }
    car['skidPrev' + side] = { x, y };
  }
}

function clearSkidPrev(car) {
  car.skidPrev1 = null;
  car['skidPrev-1'] = null;
}

/** One fixed step of the race. `ctl` drives the player; the AI drives itself. */
export function stepWorld(world, ctl, dt) {
  if (world.screen === 'countdown') {
    world.countdownLeft -= dt;
    if (world.countdownLeft <= 0) {
      world.screen = 'race';
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      setMessage(world, 'GO!', 1.2);
    }
    return;
  }
  if (world.screen !== 'race') return;
  world.raceTime += dt;
  if (world.message && world.raceTime > world.messageUntil) world.message = '';

  const steps = Math.max(1, Math.round(dt / STEP));
  const h = dt / steps;
  for (let s = 0; s < steps; s += 1) {
    for (const car of world.cars) {
      const c = car === world.player
        ? ctl
        : driveAI(car, world.track, world.player.totalProgress, world.cars);
      const ev = stepCar(car, c, h, world.track);
      if (ev.driftSmoke) spawnParticles(world, car, car.offTrack ? 'dust' : 'smoke');
      if (car.drift > 0.25 && car.speed > 160) addSkid(world, car);
      else clearSkidPrev(car);
      if (ev.bump && car === world.player) world.playerBump = true;
      if (!car.finished) {
        updateProgress(car, world.track, world.raceTime);
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = world.raceTime;
          car.finishedPlace = ++world.finishedCount;
          if (car === world.player) {
            setMessage(world, `FINISHED — P${car.finishedPlace}!`, 3);
            if (!world.bestLapEver || car.bestLap < world.bestLapEver) {
              world.bestLapEver = car.bestLap;
              try { localStorage.setItem('dustline-best-lap', String(car.bestLap)); } catch { /* private mode */ }
            }
            world.resultsAt = world.raceTime + 3;
          }
        } else if (car.lap === TOTAL_LAPS && car === world.player && !world.finalLapShown) {
          world.finalLapShown = true;
          setMessage(world, 'FINAL LAP!', 2.5);
        }
      }
    }
    for (let i = 0; i < world.cars.length; i += 1) {
      for (let j = i + 1; j < world.cars.length; j += 1) {
        collideCars(world.cars[i], world.cars[j]);
      }
    }
  }

  // Positions: finished cars by time, the rest by progress.
  world.positions = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });

  // Particles + skids age.
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt;
  world.skids = world.skids.filter((s) => s.life > 0);

  // Results once the player is done and the moment has landed.
  if (world.player.finished && world.raceTime >= world.resultsAt) {
    for (const car of world.cars) {
      if (!car.finished) {
        const remaining = Math.max(0, TOTAL_LAPS * world.track.length - car.totalProgress);
        car.finishTime = world.raceTime + remaining / 420;
        car.finished = true;
        car.projected = true;
      }
    }
    world.positions = [...world.cars].sort((a, b) => a.finishTime - b.finishTime);
    world.screen = 'results';
  }
}
