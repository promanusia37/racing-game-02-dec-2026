// AI drivers: each follows the racing line with its own lateral offset and
// skill, brakes for the corner ahead, and rubber-bands gently so the field
// stays close for a whole race instead of spreading out and dying.

import { CAR } from './config.js';
import { pointAhead } from './track.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Control for one AI car. `playerTotal` is the player's total progress, used
 * only for the rubber band. Returns { throttle, brake, steer, handbrake }.
 */
export function driveAI(car, track, playerTotal, others) {
  const look = 120 + car.speed * 0.45;
  const target = pointAhead(track, car.sample, look);
  // Racing line: drift to the outside before a corner, cut to the apex in it.
  const corner = pointAhead(track, car.sample, 260).curve;
  const lineOffset = clamp(-corner * 260, -34, 34) + car.lateral;
  const tx = target.x + -Math.sin(target.heading) * lineOffset;
  const ty = target.y + Math.cos(target.heading) * lineOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steerErr = angleDiff(wantAngle, car.heading);
  const steer = clamp(steerErr * 1.8, -1, 1);

  // Corner speed: the sharper the road 260px ahead, the slower — but never
  // below a crawl: a negative target would brake the car to a dead stop.
  const sharp = Math.abs(corner);
  let targetSpeed = CAR.maxSpeed * car.topMul * car.skill;
  if (sharp > 0.12) {
    targetSpeed = Math.min(targetSpeed, Math.max(180, 300 + (0.55 - sharp) * 900));
  }

  // Rubber band: a car far behind the player gains a little, one far ahead
  // eases off, so the pack never strings out.
  const gap = playerTotal - car.totalProgress;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -700) targetSpeed *= 0.94;

  // Don't ram the car ahead: if someone is close in front, lift and steer wide.
  let brake = 0;
  let throttle = 1;
  for (const o of others) {
    if (o === car) continue;
    const dx = o.x - car.x;
    const dy = o.y - car.y;
    const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
    const side = -dx * Math.sin(car.heading) + dy * Math.cos(car.heading);
    if (ahead > 0 && ahead < 80 && Math.abs(side) < 36) {
      throttle = 0.6;
      if (ahead < 45) brake = 0.7;
    }
  }
  if (car.speed > targetSpeed) { throttle = 0; brake = Math.max(brake, 0.8); }
  if (Math.abs(steerErr) > 1.1 && car.speed > 240) { throttle = 0.4; brake = 0.5; }
  // Facing the wrong way: crawl, don't charge at the wall while turning.
  if (Math.abs(steerErr) > 2.0) throttle = Math.min(throttle, 0.3);
  return { throttle, brake, steer, handbrake: false };
}

/** Autopilot for the player's car in the screenshot scenes: same brain. */
export function drivePlayerAuto(car, track, others) {
  return driveAI({ ...car, lateral: 0, skill: 1 }, track, car.totalProgress, others);
}
