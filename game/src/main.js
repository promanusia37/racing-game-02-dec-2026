// DUSTLINE GP — entry point. Owns the frame loop, the screens (title,
// countdown, race, paused, results), the keyboard/mouse wiring and the
// ?shot= staging. The race itself lives in world.js.

import { VIEW_W, VIEW_H, TOTAL_LAPS } from './config.js';
import { createWorld, resetGrid, startRace, stepWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const world = createWorld();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotMode = shotName !== null;
let staged = false;

if (shotMode) {
  const seed = Number(params.get('seed') || 1);
  world.carChoice = (seed - 1) % 3;
  stageShot(shotName, world);
  staged = true;
}

function playerCtl() {
  const throttle = input.held('ArrowUp', 'KeyW') ? 1 : 0;
  const brake = input.held('ArrowDown', 'KeyS') ? 1 : 0;
  const steer = (input.held('ArrowLeft', 'KeyA') ? -1 : 0)
    + (input.held('ArrowRight', 'KeyD') ? 1 : 0);
  return {
    throttle, brake, steer,
    handbrake: input.held('Space'),
  };
}

function clickInside(box) {
  return box && input.mouse.clicked
    && input.mouse.x >= box.x && input.mouse.x <= box.x + box.w
    && input.mouse.y >= box.y && input.mouse.y <= box.y + box.h;
}

let last = performance.now();
let acc = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (!shotMode) {
    // Global keys.
    if (input.wasPressed('KeyM')) audio.toggleMute();
    if (input.wasPressed('KeyR') && (world.screen === 'race' || world.screen === 'results' || world.screen === 'paused')) {
      startRace(world);
    }
    if (input.wasPressed('Enter') && (world.screen === 'title' || world.screen === 'results')) {
      if (world.screen === 'results') {
        world.screen = 'title';
        resetGrid(world);
      } else {
        audio.unlock();
        startRace(world);
      }
    }
    if (input.wasPressed('KeyP') && (world.screen === 'race' || world.screen === 'paused')) {
      world.screen = world.screen === 'race' ? 'paused' : 'race';
    }

    if (world.screen === 'title') {
      if (input.mouse.clicked) {
        audio.unlock();
        for (const card of world.carCards || []) {
          if (clickInside(card)) world.carChoice = card.index;
        }
        if (clickInside(world.startButton)) startRace(world);
      }
      if (input.wasPressed('ArrowLeft', 'KeyA')) {
        world.carChoice = (world.carChoice + 2) % 3;
      }
      if (input.wasPressed('ArrowRight', 'KeyD')) {
        world.carChoice = (world.carChoice + 1) % 3;
      }
      // Keep the grid posed behind the title; rebuild only when the car changes.
      if (world.carChoice !== world._titleChoice) {
        world._titleChoice = world.carChoice;
        resetGrid(world);
      }
    } else if (world.screen === 'countdown') {
      const before = Math.ceil(world.countdownLeft);
      stepWorld(world, playerCtl(), dt);
      const after = Math.ceil(world.countdownLeft);
      if (after < before && after > 0) audio.countBeep(false);
      if (world.screen === 'race') audio.countBeep(true);
    } else if (world.screen === 'race') {
      const ctl = playerCtl();
      if (input.wasPressed('Space')) audio.unlock();
      stepWorld(world, ctl, dt);
      const p = world.player;
      audio.update(
        Math.abs(p.speed) / 640,
        ctl.throttle,
        p.drift > 0.3 || (p.offTrack && p.speed > 200),
        true,
      );
      if (world.playerBump) {
        world.playerBump = false;
        audio.bump();
      }
      if (world.screen === 'results') audio.fanfare();
    }
  }

  draw(ctx, world, input.mouse);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Play-test hook: the harness reads state and drives keys through this.
window.__dustline = {
  world,
  staged,
  get screen() { return world.screen; },
  get player() { return world.player; },
  start: () => startRace(world),
};

requestAnimationFrame(frame);
