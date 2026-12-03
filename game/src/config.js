// DUSTLINE GP — constants, track shape and car specs. One job: the numbers
// every other module reads, so tuning the game means editing this file only.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// World: the whole circuit lives in this box; the camera shows a window of it.
export const WORLD_W = 2600;
export const WORLD_H = 1900;
export const TRACK_WIDTH = 116;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

// Catmull-Rom control points of the circuit centreline, clockwise, starting
// mid-way along the start/finish straight at the bottom. The shape is the
// track's identity: a long main straight, a sweeping Turn 1, a tight hairpin,
// an S-curve section and a fast kink back onto the straight. The straight
// runs unbroken from the final corner to Turn 1, so the start line sits on
// clean road and the grid faces down the straight, not into a corner.
export const TRACK_POINTS = [
  [700, 1560], [1200, 1560], [1700, 1560], [2050, 1540],
  [2320, 1380], [2400, 1080], [2340, 820], [2120, 640],
  [1860, 540], [1560, 560], [1420, 760], [1500, 980],
  [1320, 1120], [1020, 1060], [820, 900], [720, 640],
  [820, 420], [1120, 340], [1420, 380], [1620, 560],
  [1860, 480], [2140, 420], [2340, 620], [2300, 980],
  [2100, 1240], [1760, 1330], [1320, 1300], [900, 1240],
  [560, 1180], [300, 1330], [120, 1520], [340, 1560],
];

// Car physics, shared by the player and the AI. Speeds are px per second;
// display speed multiplies by KMH_PER_PX.
export const KMH_PER_PX = 0.36;
export const CAR = {
  length: 44,
  width: 22,
  accel: 430,          // px/s^2 at full throttle
  brake: 760,          // px/s^2
  reverseAccel: 260,
  maxSpeed: 640,       // ~230 km/h
  maxReverse: 150,
  grip: 6.5,           // 1/s: how fast velocity aligns to heading
  driftGrip: 2.1,      // grip while the handbrake is held
  offTrackGrip: 4.0,
  offTrackDrag: 0.55,  // extra drag multiplier off the asphalt
  turnRate: 2.2,       // rad/s at full lock, scaled by speed
  driftTurn: 3.2,
};

// Three cars the player picks on the title screen. Same engine, different
// character: grip vs top speed vs acceleration.
export const CAR_CHOICES = [
  {
    id: 'falcon', name: 'FALCON', tag: 'BALANCED',
    color: '#e8442e', dark: '#8f1d10', accent: '#ffd23e',
    accelMul: 1.0, topMul: 1.0, gripMul: 1.0, turnMul: 1.0,
    blurb: 'Even everywhere. The honest car.',
  },
  {
    id: 'viper', name: 'VIPER', tag: 'TOP SPEED',
    color: '#2e7de8', dark: '#123f7d', accent: '#7ef0ff',
    accelMul: 0.88, topMul: 1.12, gripMul: 0.94, turnMul: 0.94,
    blurb: 'Fastest on the straight, lazier in corners.',
  },
  {
    id: 'mantis', name: 'MANTIS', tag: 'GRIP',
    color: '#37b24d', dark: '#14632a', accent: '#d8ff5e',
    accelMul: 1.1, topMul: 0.93, gripMul: 1.18, turnMul: 1.1,
    blurb: 'Sticks to the road, brakes late, turns in.',
  },
];

// The AI field: name, colour and a small skill spread so the pack stays close.
export const RIVALS = [
  { name: 'KOVAC', color: '#f2a007', dark: '#7d5200', skill: 0.99 },
  { name: 'MARLOWE', color: '#9b5de5', dark: '#4d2a80', skill: 0.97 },
  { name: 'OKONKWO', color: '#ef476f', dark: '#7d1f38', skill: 0.95 },
  { name: 'SATO', color: '#06d6a0', dark: '#035c45', skill: 0.93 },
  { name: 'LINDQVIST', color: '#f8f9fa', dark: '#5c6470', skill: 0.91 },
  { name: 'DUARTE', color: '#ff7b00', dark: '#7d3c00', skill: 0.89 },
  { name: 'PETROVA', color: '#118ab2', dark: '#073d50', skill: 0.87 },
];

export const COUNTDOWN_MS = 3000; // 3 lights, then GO
export const STEP = 1 / 120;     // fixed physics step
