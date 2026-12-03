// Rendering: everything the player sees. World space (track, cars, dust) is
// drawn under a following camera; the HUD, title screen and results are drawn
// in screen space on top. No images, no fonts to load — all canvas vector art.

import { VIEW_W, VIEW_H, TRACK_WIDTH, TOTAL_LAPS, KMH_PER_PX, CAR, CAR_CHOICES } from './config.js';

function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(12, 10, 8, ${alpha ?? 0.72})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Camera: follows the player with a little look-ahead, clamped to the world. */
export function cameraFor(world) {
  const p = world.player;
  const look = 0.28;
  const cx = p.x + p.vx * look;
  const cy = p.y + p.vy * look;
  return {
    x: Math.max(VIEW_W / 2 - 160, Math.min(2600 - VIEW_W / 2 + 160, cx)) - VIEW_W / 2,
    y: Math.max(VIEW_H / 2 - 160, Math.min(1900 - VIEW_H / 2 + 160, cy)) - VIEW_H / 2,
  };
}

function drawTrack(ctx, track) {
  const pts = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Dirt shoulder, asphalt, inner asphalt.
  path(); ctx.strokeStyle = '#b98a52'; ctx.lineWidth = TRACK_WIDTH + 26; ctx.stroke();
  path(); ctx.strokeStyle = '#3b3b43'; ctx.lineWidth = TRACK_WIDTH; ctx.stroke();
  path(); ctx.strokeStyle = '#46464f'; ctx.lineWidth = TRACK_WIDTH - 14; ctx.stroke();
  // Edge lines.
  path(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.stroke();
  // Centre dashes.
  path();
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs on the outside of corners.
  for (let i = 0; i < pts.length; i += 6) {
    const c = track.curve[i];
    if (Math.abs(c) < 0.09) continue;
    const h = track.heading[i];
    const side = c > 0 ? 1 : -1; // outside of the turn
    const nx = -Math.sin(h) * side;
    const ny = Math.cos(h) * side;
    const ex = pts[i][0] + nx * (TRACK_WIDTH / 2 + 4);
    const ey = pts[i][1] + ny * (TRACK_WIDTH / 2 + 4);
    const seg = 26;
    const dx = Math.cos(h) * seg;
    const dy = Math.sin(h) * seg;
    ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? '#e23b2e' : '#f5f2ea';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(ex - dx, ey - dy);
    ctx.lineTo(ex + dx, ey + dy);
    ctx.stroke();
  }
  // Start/finish: a checkered band across the road at sample 0.
  const p0 = pts[0];
  const h0 = track.heading[0];
  const nx = -Math.sin(h0);
  const ny = Math.cos(h0);
  const cols = 8;
  const rows = 2;
  const cellW = TRACK_WIDTH / cols;
  const cellH = 12;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const along = (r - 1) * cellH;
      const across = -TRACK_WIDTH / 2 + c * cellW;
      const cx = p0[0] + Math.cos(h0) * along + nx * across;
      const cy = p0[1] + Math.sin(h0) * along + ny * across;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2ea';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(h0);
      ctx.fillRect(0, 0, cellH + 1, cellW + 1);
      ctx.restore();
    }
  }
}

function drawDecor(ctx, decor) {
  for (const s of decor.speckles) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
  for (const r of decor.rocks) {
    ctx.fillStyle = '#8d8578';
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(r.x - r.r * 0.3, r.y - r.r * 0.3, r.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of decor.cacti) {
    ctx.strokeStyle = '#2f7d32';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x, t.y - t.h);
    ctx.moveTo(t.x, t.y - t.h * 0.45);
    ctx.lineTo(t.x - 10, t.y - t.h * 0.45);
    ctx.lineTo(t.x - 10, t.y - t.h * 0.62);
    ctx.moveTo(t.x, t.y - t.h * 0.6);
    ctx.lineTo(t.x + 10, t.y - t.h * 0.6);
    ctx.lineTo(t.x + 10, t.y - t.h * 0.78);
    ctx.stroke();
  }
  for (const st of decor.tires) {
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#1c1c1e' : '#f5f2ea';
      ctx.beginPath();
      ctx.arc(st.x + (i - 1) * 15, st.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#333';
      ctx.beginPath();
      ctx.arc(st.x + (i - 1) * 15, st.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Grandstand beside the main straight.
  const g = decor.stand;
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.fillStyle = '#795548';
  for (let r = 0; r < 4; r += 1) ctx.fillRect(g.x, g.y + 8 + r * 13, g.w, 7);
  const crowd = ['#e8442e', '#ffd23e', '#2e7de8', '#37b24d', '#f5f2ea', '#9b5de5'];
  for (let i = 0; i < 42; i += 1) {
    ctx.fillStyle = crowd[i % crowd.length];
    ctx.fillRect(g.x + 8 + (i % 14) * 17, g.y + 10 + Math.floor(i / 14) * 13, 8, 8);
  }
  ctx.fillStyle = '#1a120b';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DUSTLINE GP', g.x + g.w / 2, g.y + g.h + 18);
}

function drawSkids(ctx, skids) {
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.strokeStyle = `rgba(20, 16, 12, ${0.34 * (s.life / s.max)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = (p.life / p.max) * 0.5;
    ctx.fillStyle = p.color === 'smoke'
      ? `rgba(235, 225, 205, ${a})`
      : `rgba(190, 150, 100, ${a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - p.life / p.max * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car, isPlayer, showName) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, CAR.length / 2 + 2, CAR.width / 2 + 3, car.heading, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Body.
  ctx.fillStyle = car.dark;
  roundRect(ctx, -CAR.length / 2 - 1, -CAR.width / 2 - 1, CAR.length + 2, CAR.width + 2, 6);
  ctx.fill();
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
  ctx.fill();
  // Nose stripe + cockpit.
  ctx.fillStyle = car.accent;
  ctx.fillRect(CAR.length / 2 - 12, -3, 10, 6);
  ctx.fillStyle = '#101418';
  roundRect(ctx, -4, -CAR.width / 2 + 4, 14, CAR.width - 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.5)';
  ctx.fillRect(6, -CAR.width / 2 + 6, 5, CAR.width - 12);
  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[-14, -CAR.width / 2 - 1], [12, -CAR.width / 2 - 1], [-14, CAR.width / 2 - 1], [12, CAR.width / 2 - 1]]) {
    ctx.fillRect(wx, wy, 10, 4);
  }
  ctx.restore();
  // Name tag + player marker, unrotated.
  if (showName) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(car.name, car.x, car.y - CAR.width / 2 - 12);
  }
  if (isPlayer) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - CAR.width / 2 - 22);
    ctx.lineTo(car.x - 7, car.y - CAR.width / 2 - 32);
    ctx.lineTo(car.x + 7, car.y - CAR.width / 2 - 32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7d5200';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawMinimap(ctx, world) {
  const w = 216;
  const h = 158;
  const x = VIEW_W - w - 16;
  const y = VIEW_H - h - 16;
  panel(ctx, x, y, w, h, 0.66);
  const sx = (w - 24) / 2600;
  const sy = (h - 24) / 1900;
  const s = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - 2600 * s) / 2;
  const oy = y + 12 + ((h - 24) - 1900 * s) / 2;
  ctx.strokeStyle = '#f5f2ea';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.track.samples.forEach(([px, py], i) => {
    const X = ox + px * s;
    const Y = oy + py * s;
    if (i === 0) ctx.moveTo(X, Y);
    else ctx.lineTo(X, Y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3b3b43';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of world.cars) {
    const X = ox + car.x * s;
    const Y = oy + car.y * s;
    ctx.fillStyle = car === world.player ? '#ffd23e' : car.color;
    ctx.beginPath();
    ctx.arc(X, Y, car === world.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === world.player) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DUSTLINE CIRCUIT', x + 10, y + 14);
}

function drawHUD(ctx, world) {
  const p = world.player;
  const pos = world.positions.indexOf(p) + 1;
  // Lap + position, top-left.
  panel(ctx, 16, 14, 218, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 44);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`P${pos} / ${world.cars.length}`, 30, 72);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(p.finished ? 'FINISHED' : `SECTOR ${Math.floor((p.progress / world.track.length) * 4) + 1}/4`, 150, 70);

  // Speed, top-centre.
  const kmh = Math.round(Math.abs(p.speed) * KMH_PER_PX);
  panel(ctx, VIEW_W / 2 - 130, 14, 260, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), VIEW_W / 2 - 18, 58);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W / 2 + 62, 56);
  const barW = 220;
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(VIEW_W / 2 - barW / 2, 72, barW, 6);
  ctx.fillStyle = kmh > 200 ? '#e8442e' : '#37b24d';
  ctx.fillRect(VIEW_W / 2 - barW / 2, 72, barW * Math.min(kmh / 230, 1), 6);

  // Time, top-right.
  panel(ctx, VIEW_W - 234, 14, 218, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(fmtTime(world.raceTime), VIEW_W - 30, 44);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`BEST LAP ${fmtTime(p.bestLap)}`, VIEW_W - 30, 70);

  // Standings, right edge.
  panel(ctx, VIEW_W - 234, 100, 218, 30 + world.positions.length * 21, 0.6);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('STANDINGS', VIEW_W - 220, 120);
  world.positions.forEach((car, i) => {
    const yy = 140 + i * 21;
    ctx.fillStyle = car === p ? '#ffd23e' : 'rgba(255,255,255,0.85)';
    ctx.font = (car === p ? 'bold ' : '') + '13px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${car.name}`, VIEW_W - 220, yy);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? fmtTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}`, VIEW_W - 30, yy);
    ctx.textAlign = 'left';
  });

  if (world.message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 12;
    ctx.fillText(world.message, VIEW_W / 2, 190);
    ctx.shadowBlur = 0;
  }
  if (p.offTrack && world.screen === 'race') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_W / 2, VIEW_H - 26);
  }
  drawMinimap(ctx, world);
}

function drawCountdown(ctx, world) {
  const left = world.countdownLeft; // seconds remaining, 3..0
  const n = Math.ceil(left);
  ctx.textAlign = 'center';
  // Three lights.
  for (let i = 0; i < 3; i += 1) {
    const cx = VIEW_W / 2 + (i - 1) * 84;
    const cy = 150;
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = left <= 3 - i ? '#ff2e1f' : '#3a0d0a';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (n > 0) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 18;
    ctx.fillText(String(n), VIEW_W / 2, 330);
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('GET READY — HOLD THROTTLE ON GREEN', VIEW_W / 2, 400);
  drawHUD(ctx, world);
}

function drawTitle(ctx, world, mouse) {
  ctx.fillStyle = 'rgba(16, 10, 6, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 24;
  ctx.fillText('DUSTLINE GP', VIEW_W / 2, 150);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('DESERT CIRCUIT RACER  ·  3 LAPS  ·  8 CARS', VIEW_W / 2, 192);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Out-brake the pack into the hairpin. Mind the dust off the road.', VIEW_W / 2, 222);

  // Car cards.
  const cw = 300;
  const ch = 150;
  const gap = 26;
  const x0 = VIEW_W / 2 - (cw * 3 + gap * 2) / 2;
  world.carCards = [];
  CAR_CHOICES.forEach((choice, i) => {
    const x = x0 + i * (cw + gap);
    const y = 258;
    const hover = mouse.x >= x && mouse.x <= x + cw && mouse.y >= y && mouse.y <= y + ch;
    const sel = world.carChoice === i;
    world.carCards.push({ x, y, w: cw, h: ch, index: i });
    ctx.fillStyle = sel ? 'rgba(255, 210, 62, 0.22)' : hover ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, cw, ch, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.stroke();
    // Car silhouette on the card.
    ctx.save();
    ctx.translate(x + cw / 2, y + 62);
    ctx.fillStyle = choice.dark;
    roundRect(ctx, -73, -15, 146, 30, 8);
    ctx.fill();
    ctx.fillStyle = choice.color;
    roundRect(ctx, -70, -13, 140, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#101418';
    roundRect(ctx, -12, -9, 34, 18, 4);
    ctx.fill();
    ctx.fillStyle = choice.accent;
    ctx.fillRect(52, -3, 16, 6);
    ctx.fillStyle = '#141414';
    for (const [wx, wy] of [[-52, -15], [40, -15], [-52, 11], [40, 11]]) ctx.fillRect(wx, wy, 22, 5);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(choice.name, x + cw / 2, y + 112);
    ctx.fillStyle = choice.accent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(choice.tag, x + cw / 2, y + 134);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(CAR_CHOICES[world.carChoice].blurb, VIEW_W / 2, 440);
  // Start button.
  const bx = VIEW_W / 2 - 150;
  const by = 478;
  const bhover = mouse.x >= bx && mouse.x <= bx + 300 && mouse.y >= by && mouse.y <= by + 62;
  world.startButton = { x: bx, y: by, w: 300, h: 62 };
  ctx.fillStyle = bhover ? '#ffdf6b' : '#ffd23e';
  roundRect(ctx, bx, by, 300, 62, 12);
  ctx.fill();
  ctx.fillStyle = '#1a120b';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, by + 41);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / Arrows — drive · SPACE — handbrake drift · P — pause · M — mute', VIEW_W / 2, 580);
  ctx.fillText('Click a car, then START — or press ENTER. Best lap: ' + fmtTime(world.bestLapEver), VIEW_W / 2, 606);
  if (world.shotNote) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(world.shotNote, VIEW_W / 2, 640);
  }
}

function drawResults(ctx, world) {
  ctx.fillStyle = 'rgba(16, 10, 6, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const p = world.player;
  const place = world.positions.indexOf(p) + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(place === 1 ? 'YOU WIN!' : 'RACE COMPLETE', VIEW_W / 2, 110);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`You finished P${place} of ${world.cars.length}  ·  ${fmtTime(p.finishTime)}  ·  Best lap ${fmtTime(p.bestLap)}`, VIEW_W / 2, 152);
  // Table.
  const tw = 560;
  const x = VIEW_W / 2 - tw / 2;
  const y = 190;
  panel(ctx, x, y, tw, 44 + world.positions.length * 34, 0.8);
  world.positions.forEach((car, i) => {
    const yy = y + 34 + i * 34;
    if (car === p) {
      ctx.fillStyle = 'rgba(255, 210, 62, 0.18)';
      ctx.fillRect(x + 8, yy - 22, tw - 16, 30);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = car === p ? '#ffd23e' : '#fff';
    ctx.font = (car === p ? 'bold ' : '') + '19px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${car.name}`, x + 24, yy);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? fmtTime(car.finishTime) : 'DNF', x + tw - 24, yy);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again  ·  ENTER for the title screen', VIEW_W / 2, y + 44 + world.positions.length * 34 + 34);
}

/** Top-level draw: world under the camera, then the screen's overlay. */
export function draw(ctx, world, mouse) {
  const cam = cameraFor(world);
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Sand ground.
  ctx.fillStyle = '#c98f4e';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(-cam.x, -cam.y);
  drawDecor(ctx, world.decor);
  drawTrack(ctx, world.track);
  drawSkids(ctx, world.skids);
  for (const car of world.cars) drawCar(ctx, car, car === world.player, true);
  drawParticles(ctx, world.particles);
  ctx.restore();
  if (world.screen === 'title') drawTitle(ctx, world, mouse);
  else if (world.screen === 'countdown') drawCountdown(ctx, world);
  else if (world.screen === 'race') drawHUD(ctx, world);
  else if (world.screen === 'paused') {
    drawHUD(ctx, world);
    ctx.fillStyle = 'rgba(16, 10, 6, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P to resume  ·  R to restart', VIEW_W / 2, VIEW_H / 2 + 34);
  } else if (world.screen === 'results') drawResults(ctx, world);
}
