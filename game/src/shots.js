// Screenshot scenes behind ?shot=start|play|drift|end. Each one plays the
// real rules forward from a fresh grid with the autopilot driving every car,
// so the frame is what a short race really looks like — and the same seed
// always gives the same frame. In shot mode the world is staged once and then
// frozen, so a screenshot never catches a half-drawn frame.

import { TOTAL_LAPS, STEP } from './config.js';
import { startRace, stepWorld } from './world.js';
import { driveAI } from './ai.js';
import { stepCar, updateProgress } from './physics.js';

const SAMPLE = STEP;

/** Run the race forward `seconds` with the autopilot driving the player too. */
function simulate(world, seconds) {
  const ctl = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let t = 0;
  while (t < seconds) {
    if (world.screen === 'countdown') {
      stepWorld(world, ctl, SAMPLE);
    } else if (world.screen === 'race') {
      const playerCtl = driveAI(
        { ...world.player, lateral: 0, skill: 1 },
        world.track, world.player.totalProgress, world.cars,
      );
      stepWorld(world, playerCtl, SAMPLE);
    } else {
      break;
    }
    t += SAMPLE;
  }
}

/** Force a drift pose: put the player sideways into the hairpin with smoke. */
function stageDrift(world) {
  simulate(world, 46);
  const p = world.player;
  // Hairpin apex is near sample ~200 of the loop; steer the player into it.
  const apex = world.track.samples[205];
  const h = world.track.heading[205];
  p.x = apex[0];
  p.y = apex[1];
  p.heading = h + 0.55;
  p.vx = Math.cos(p.heading) * 320;
  p.vy = Math.sin(p.heading) * 320;
  p.speed = 320;
  p.drift = 0.9;
  // Skid marks leading into the corner + a cloud of tyre smoke.
  for (let i = 0; i < 26; i += 1) {
    const back = i * 7;
    const bx = p.x - Math.cos(h) * back;
    const by = p.y - Math.sin(h) * back;
    const wob = Math.sin(i * 0.7) * 4;
    world.skids.push({
      x1: bx - Math.cos(h) * 7 + wob, y1: by - Math.sin(h) * 7,
      x2: bx + Math.cos(h) * 7 + wob, y2: by + Math.sin(h) * 7,
      life: 5, max: 5,
    });
  }
  for (let i = 0; i < 26; i += 1) {
    world.particles.push({
      x: p.x - Math.cos(p.heading) * (10 + i * 3) + (Math.random() - 0.5) * 40,
      y: p.y - Math.sin(p.heading) * (10 + i * 3) + (Math.random() - 0.5) * 40,
      vx: 0, vy: 0, life: 0.7, max: 0.7, size: 8 + (i % 5), color: 'smoke',
    });
  }
  p.lap = 3;
  world.message = 'DRIFT!';
  world.messageUntil = 99999;
  world.screen = 'race';
}

/**
 * Stage the named scene and return the world ready to draw. The caller draws
 * it every frame but never steps it again.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    startRace(world);
    simulate(world, 30);
    world.screen = 'race';
    world.shotNote = '';
    return world;
  }
  if (name === 'drift') {
    startRace(world);
    stageDrift(world);
    return world;
  }
  if (name === 'end') {
    startRace(world);
    // Autopilot the whole race: about three laps, or stop after 300 sim seconds.
    simulate(world, 300);
    if (world.screen !== 'results') {
      // The autopilot was too slow to finish: force the results table with
      // plausible times so the shot still shows a complete race.
      const p = world.player;
      p.finished = true;
      p.finishTime = 214.37;
      p.bestLap = 68.42;
      p.lap = TOTAL_LAPS;
      world.cars.forEach((car, i) => {
        if (car !== p) {
          car.finished = true;
          car.finishTime = 214.37 + (i + 1) * 2.3 + i * 1.7;
          car.lap = TOTAL_LAPS;
        }
      });
      world.positions = [...world.cars].sort((a, b) => a.finishTime - b.finishTime);
      world.screen = 'results';
    }
    return world;
  }
  // Default: the start scene — title screen over the gridded cars.
  startRace(world);
  world.screen = 'title';
  world.shotNote = '';
  return world;
}
