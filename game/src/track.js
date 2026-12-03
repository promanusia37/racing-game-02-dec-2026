// Track geometry: the circuit centreline as a sampled Catmull-Rom spline,
// plus every query the race needs — where a car is along the lap, how far it
// is from the centre, how sharp the road ahead is, and where the start line is.

import { TRACK_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, cumulative distance, total length. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const dist = [0];
  for (let i = 1; i <= samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = dist[samples.length];
  // Heading of each sample, for placing cars and aiming the AI.
  const heading = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // Curvature ahead: the heading change over the next ~220px, used by the AI
  // to pick a corner speed and by the renderer for the red/white curbs.
  const curve = samples.map((_, i) => {
    const ahead = heading[(i + 14) % samples.length];
    const here = heading[i];
    let d = ahead - here;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  });
  return { samples, dist, length, heading, curve, count: samples.length };
}

/**
 * Nearest sample to (x, y), searching around a previous index so a full scan
 * is only needed once. Returns { index, dist, lateral } where lateral is the
 * signed distance from the centreline (positive = left of travel).
 */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint >= 0 ? hint : 0;
  let bestD = Infinity;
  const search = (i) => {
    const p = samples[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint >= 0) {
    // Narrow window: the hint moves a few samples a step, and a wide window
    // lets the nearest sample jump to the other leg of a hairpin.
    for (let k = -12; k <= 12; k += 1) search((hint + k + count) % count);
  } else {
    for (let i = 0; i < count; i += 4) search(i);
    for (let k = -4; k <= 4; k += 1) search((best + k + count) % count);
  }
  const p = samples[best];
  const h = track.heading[best];
  const dx = x - p[0];
  const dy = y - p[1];
  // Left normal of the heading: (-sin h, cos h).
  const lateral = -dx * Math.sin(h) + dy * Math.cos(h);
  return { index: best, dist: Math.sqrt(bestD), lateral };
}

/** Distance along the lap (0..length) of a sample index. */
export function sampleDistance(track, index) {
  return track.dist[index];
}

/** Point on the centreline `ahead` px past sample `index`, plus its heading. */
export function pointAhead(track, index, ahead) {
  const target = track.dist[index] + ahead;
  const total = track.length;
  let d = ((target % total) + total) % total;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.dist[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(Math.max(lo - 1, 0), track.count - 1);
  const segLen = track.dist[i + 1] - track.dist[i] || 1;
  const t = Math.min(Math.max((d - track.dist[i]) / segLen, 0), 1);
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    heading: track.heading[i],
    curve: track.curve[i],
  };
}

/** Is (x, y) on the asphalt? `margin` widens the road a little for walls. */
export function onTrack(track, x, y, hint, margin) {
  const near = nearestSample(track, x, y, hint);
  const half = TRACK_WIDTH / 2 + (margin || 0);
  return { ...near, on: Math.abs(near.lateral) < half, half, heading: track.heading[near.index] };
}

/** Start/finish pose: sample 0, cars gridded behind it in two columns. */
export function gridSlot(track, slot) {
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 46 + row * 62;
  const side = col === 0 ? -26 : 26;
  const p = pointAhead(track, 0, -back);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  return {
    x: p.x + nx * side,
    y: p.y + ny * side,
    heading: p.heading,
  };
}
