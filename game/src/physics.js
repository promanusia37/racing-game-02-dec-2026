// Car physics: one arcade model for the player and the AI. A velocity vector
// chases the heading with a grip factor, so handbrake slides and off-track
// running feel different from clean asphalt, and wall contact scrubs speed.

import { CAR } from './config.js';
import { onTrack } from './track.js';

export function makeCar(spec) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    accent: spec.accent || '#ffffff',
    skill: spec.skill ?? 1,
    accelMul: spec.accelMul ?? 1,
    topMul: spec.topMul ?? 1,
    gripMul: spec.gripMul ?? 1,
    turnMul: spec.turnMul ?? 1,
    x: 0, y: 0, heading: 0,
    vx: 0, vy: 0,
    speed: 0,           // |velocity|, px/s
    drift: 0,           // 0..1 how sideways the car is travelling
    offTrack: false,
    lap: 1,
    progress: 0,        // distance along the current lap
    totalProgress: 0,   // laps completed * length + progress
    sample: 0,          // nearest centreline sample, for track queries
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    lateral: 0,         // AI racing-line offset
    finishedPlace: 0,
    steerSmooth: 0,     // steering eases toward the input, no snap turns
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * Advance one car one fixed step. `ctl` is { throttle 0..1, brake 0..1,
 * steer -1..1, handbrake bool }. Returns events: { bump, driftSmoke }.
 */
export function stepCar(car, ctl, dt, track) {
  const events = { bump: false, driftSmoke: false };
  const near = onTrack(track, car.x, car.y, car.sample, 6);
  car.sample = near.index;
  car.offTrack = !near.on;

  const topSpeed = CAR.maxSpeed * car.topMul;
  const fwdX = Math.cos(car.heading);
  const fwdY = Math.sin(car.heading);
  // Forward speed along the heading (negative when reversing).
  let fwd = car.vx * fwdX + car.vy * fwdY;
  const latX = -fwdY;
  const latY = fwdX;
  let lat = car.vx * latX + car.vy * latY;

  // Engine / brake.
  if (ctl.throttle > 0) fwd += CAR.accel * car.accelMul * ctl.throttle * dt;
  if (ctl.brake > 0) {
    if (fwd > 20) fwd -= CAR.brake * ctl.brake * dt;
    else fwd -= CAR.reverseAccel * ctl.brake * dt;
  }
  // Drag: stronger off the asphalt, and a base rolling drag.
  const drag = car.offTrack ? CAR.offTrackDrag : 0.12;
  fwd -= fwd * drag * dt;
  if (fwd > topSpeed) fwd = topSpeed;
  if (fwd < -CAR.maxReverse) fwd = -CAR.maxReverse;
  if (Math.abs(fwd) < 4 && ctl.throttle === 0 && ctl.brake === 0) fwd = 0;

  // Steering: sharper at low speed, lazier flat out; handbrake turns harder.
  // Almost no steering authority at a standstill: a car cannot spin in place.
  // The steering itself eases toward the input so a tap is a nudge, not a snap.
  const speed01 = clamp(Math.abs(fwd) / topSpeed, 0, 1);
  const steerAuthority = (1 - speed01 * 0.55) * clamp(Math.abs(fwd) / 60, 0.15, 1);
  car.steerSmooth += (ctl.steer - car.steerSmooth) * Math.min(1, 9 * dt);
  const rate = (ctl.handbrake ? CAR.driftTurn : CAR.turnRate) * car.turnMul;
  car.heading += car.steerSmooth * rate * steerAuthority * dt * (fwd < 0 ? -1 : 1);

  // Grip pulls the velocity back toward the heading; handbrake lets it slide.
  const grip = (ctl.handbrake ? CAR.driftGrip : CAR.grip)
    * car.gripMul * (car.offTrack ? 0.62 : 1);
  const k = 1 - Math.exp(-grip * dt);
  lat *= (1 - k);
  car.drift = clamp(Math.abs(lat) / 220, 0, 1);
  if (ctl.handbrake && Math.abs(fwd) > 180) events.driftSmoke = true;
  if (car.offTrack && Math.abs(fwd) > 200) events.driftSmoke = true;

  // Recompose velocity from the (possibly rotated) heading.
  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nlx = -nfy;
  const nly = nfx;
  car.vx = nfx * fwd + nlx * lat;
  car.vy = nfy * fwd + nly * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Soft wall: past the runoff, push back onto the road and scrub speed.
  const after = onTrack(track, car.x, car.y, car.sample, 26);
  car.sample = after.index;
  if (Math.abs(after.lateral) > after.half) {
    const push = Math.abs(after.lateral) - after.half;
    const nx = -Math.sin(after.heading) * Math.sign(after.lateral);
    const ny = Math.cos(after.heading) * Math.sign(after.lateral);
    car.x -= nx * push;
    car.y -= ny * push;
    // Kill the velocity component into the wall.
    const into = car.vx * nx + car.vy * ny;
    if (into > 0) {
      car.vx -= nx * into * 1.4;
      car.vy -= ny * into * 1.4;
      if (into > 120) events.bump = true;
    }
  }
  return events;
}

/** Circle-vs-circle car collisions: push apart, swap a little momentum. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 40;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -rel * 0.6;
    a.vx -= nx * imp;
    a.vy -= ny * imp;
    b.vx += nx * imp;
    b.vy += ny * imp;
    return true;
  }
  return false;
}

/** Advance lap/progress bookkeeping for a car. Call after stepCar. */
export function updateProgress(car, track, raceTime) {
  const prev = car.totalProgress;
  const d = track.dist[car.sample];
  let delta = d - car.progress;
  const half = track.length / 2;
  if (delta > half) delta -= track.length;
  if (delta < -half) delta += track.length;
  car.progress = d;
  car.totalProgress += delta;
  const lapFloat = car.totalProgress / track.length;
  const lapNow = Math.floor(lapFloat) + 1;
  if (lapNow > car.lap) {
    const lapTime = raceTime - car.lapStart;
    if (lapTime > 1 && (!car.bestLap || lapTime < car.bestLap)) car.bestLap = lapTime;
    car.lapStart = raceTime;
    car.lap = lapNow;
  }
  return car.totalProgress - prev;
}
