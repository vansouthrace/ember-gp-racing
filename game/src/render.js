// Ember GP — rendering: the track, the cars, the HUD and the screens.
// One canvas, north-up camera that follows the player; the HUD is drawn in
// screen space so lap, speed, position and the minimap always read clearly.
import { GAME_NAME, PALETTE, TOTAL_LAPS, TRACK_NAME, TRACK_WIDTH, HALF_WIDTH } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';
import { CURVATURE, HEADINGS, SAMPLES, START_POSE, TRACK_LENGTH, poseAt } from './track.js';
import { mulberry32 } from './cars.js';

const WORLD = { w: 1280, h: 720 };
const CAMERA_SCALE = 0.92;

// Deterministic trackside dressing: trees, tyre stacks and grandstands.
const rnd = mulberry32(20261202);
const TREES = [];
for (let i = 0; i < 90; i++) {
  const a = rnd() * Math.PI * 2;
  const r = 700 + rnd() * 620;
  TREES.push({ x: Math.cos(a) * r * 1.15, y: Math.sin(a) * r, s: 14 + rnd() * 22, shade: rnd() });
}
const TYRES = [];
for (let i = 0; i < 26; i++) {
  const progress = (i / 26) * TRACK_LENGTH + (rnd() - 0.5) * 120;
  const side = i % 2 === 0 ? -1 : 1;
  const pose = poseAt(progress, side * (HALF_WIDTH + 42 + rnd() * 60));
  TYRES.push({ x: pose.x, y: pose.y, r: 12 + rnd() * 6 });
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

function drawTrack(ctx) {
  // Grass base with mown patches.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(-1600, -1400, 3200, 2800);
  const patchRnd = mulberry32(77);
  ctx.fillStyle = PALETTE.grassLight;
  for (let i = 0; i < 46; i++) {
    const x = -1500 + patchRnd() * 3000;
    const y = -1300 + patchRnd() * 2600;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 + patchRnd() * 160, 50 + patchRnd() * 90, patchRnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Run-off sand on the outside of the hairpin (samples 55%..62% of the lap).
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = TRACK_WIDTH + 150;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < SAMPLES.length; i++) {
    const frac = i / SAMPLES.length;
    if (frac < 0.55 || frac > 0.62) continue;
    const p = SAMPLES[i];
    if (frac === 0.55 || i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();

  // Asphalt: white edge first, then the dark surface inside it.
  const trace = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    SAMPLES.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
    ctx.stroke();
  };
  trace(TRACK_WIDTH + 10, PALETTE.asphaltEdge);
  trace(TRACK_WIDTH, PALETTE.asphalt);
  // Centre dashes.
  ctx.strokeStyle = PALETTE.centreDash;
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  SAMPLES.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white kerbs where the road bends.
  for (let i = 0; i < SAMPLES.length; i += 2) {
    if (Math.abs(CURVATURE[i]) < 0.00045) continue;
    const p = SAMPLES[i];
    const h = HEADINGS[i];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const turn = CURVATURE[i] > 0 ? 1 : -1;
    const cx = p[0] + nx * HALF_WIDTH * turn;
    const cy = p[1] + ny * HALF_WIDTH * turn;
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(h);
    ctx.fillRect(-8, -9, 16, 18);
    ctx.restore();
  }
  // Start/finish: a chequered band across the road at progress 0.
  const s = START_POSE;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.heading);
  const rows = 2;
  const cols = 8;
  const cw = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-14 + r * 14, -HALF_WIDTH + c * cw, 14, cw);
    }
  }
  ctx.restore();
  // Grandstands beside the main straight.
  ctx.fillStyle = PALETTE.grandstand;
  roundRect(ctx, -260, -860, 420, 70, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 10; i++) ctx.fillRect(-240 + i * 40, -848, 22, 46);
  ctx.fillStyle = '#e8e2d2';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER GP  •  CINDER RING', -50, -872);
}

function drawDecor(ctx) {
  for (const t of TREES) {
    ctx.fillStyle = t.shade > 0.5 ? '#1f5c24' : '#276b2b';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(t.x - t.s * 0.25, t.y - t.s * 0.3, t.s * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tyre of TYRES) {
    ctx.fillStyle = '#1c1e22';
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, tyre.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d44';
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, tyre.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkids(ctx, cars) {
  ctx.strokeStyle = 'rgba(20, 20, 22, 0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const car of cars) {
    for (const m of car.skid) {
      ctx.globalAlpha = Math.max(0, m.life) * 0.55;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.def.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  ctx.fillStyle = car.def.dark;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, 10, CAR_WIDTH, 8);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(2, -3, 16, 6);
  ctx.fillStyle = '#101418';
  roundRect(ctx, -6, -8, 16, 16, 5);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 6, CAR_WIDTH + 4);
  // Boost flame.
  if (car.boosting) {
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 - 2, -7);
    ctx.lineTo(-CAR_LENGTH / 2 - 20, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - 2, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.def.number), 2, 0);
  ctx.restore();
  // Player marker.
  if (car.isPlayer) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(car.x, car.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawHud(ctx, game) {
  const player = game.cars[0];
  const kmh = Math.round(Math.abs(player.speed) * 0.55);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 14, 250, 84);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 48);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = player.position === 1 ? '#ffd23e' : PALETTE.hudText;
  ctx.fillText(`P${player.position}  •  ${player.def.name} #${player.def.number}`, 30, 80);
  // Top-centre: race time.
  const timeText = formatTime(game.raceTime);
  ctx.font = 'bold 26px system-ui, sans-serif';
  const tw = ctx.measureText(timeText).width;
  panel(ctx, (WORLD.w - tw) / 2 - 22, 14, tw + 44, 52);
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.fillText(timeText, WORLD.w / 2, 50);
  // Top-right: speed + boost.
  panel(ctx, WORLD.w - 236, 14, 220, 84);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, WORLD.w - 84, 56);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#c9c4b8';
  ctx.fillText('km/h', WORLD.w - 30, 56);
  ctx.fillStyle = '#3a3f46';
  ctx.fillRect(WORLD.w - 222, 76, 192, 8);
  ctx.fillStyle = player.boosting ? '#ffb02e' : '#19c2b8';
  ctx.fillRect(WORLD.w - 222, 76, 192 * player.boost, 8);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#c9c4b8';
  ctx.textAlign = 'left';
  ctx.fillText('BOOST — hold SPACE / mouse', WORLD.w - 222, 94);
  // Bottom-left: controls reminder.
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,242,234,0.85)';
  ctx.fillText('Arrows / WASD drive  •  SPACE or mouse = boost  •  R restart', 18, WORLD.h - 16);
  drawMinimap(ctx, game);
}

function panel(ctx, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function drawMinimap(ctx, game) {
  const w = 190;
  const h = 130;
  const x0 = WORLD.w - w - 16;
  const y0 = WORLD.h - h - 16;
  panel(ctx, x0, y0, w, h);
  const scale = Math.min((w - 24) / 2100, (h - 24) / 1600);
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  SAMPLES.forEach((p, i) => {
    const x = cx + p[0] * scale;
    const y = cy + p[1] * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(cx + car.x * scale, cy + car.y * scale, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawCountdown(ctx, game) {
  const label = game.countdown > 0.5 ? String(Math.ceil(game.countdown)) : 'GO!';
  ctx.fillStyle = 'rgba(10, 12, 16, 0.35)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.font = 'bold 150px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = label === 'GO!' ? '#a8e10c' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.fillText(label, WORLD.w / 2, WORLD.h / 2 - 40);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#f5f2ea';
  ctx.fillText('Get ready — first to finish 3 laps wins', WORLD.w / 2, WORLD.h / 2 + 90);
  ctx.textBaseline = 'alphabetic';
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const bw = 600;
  const bh = 380;
  const bx = (WORLD.w - bw) / 2;
  const by = (WORLD.h - bh) / 2 - 20;
  ctx.fillStyle = 'rgba(12, 16, 22, 0.88)';
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(GAME_NAME, WORLD.w / 2, by + 92);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Cinder Ring  •  3 laps  •  4 cars`, WORLD.w / 2, by + 136);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#d8d2c4';
  ctx.fillText('Out-brake the field into the hairpin, ride the kerbs,', WORLD.w / 2, by + 182);
  ctx.fillText('and save your boost for the long main straight.', WORLD.w / 2, by + 208);
  // Start button.
  const btnW = 300;
  const btnH = 62;
  const btnX = (WORLD.w - btnW) / 2;
  const btnY = by + 238;
  ctx.fillStyle = PALETTE.accent;
  roundRect(ctx, btnX, btnY, btnW, btnH, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('▶  START RACE', WORLD.w / 2, btnY + 41);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#b9b2a4';
  ctx.fillText('Arrows / WASD drive  •  SPACE or mouse = boost  •  Enter starts', WORLD.w / 2, by + 340);
  game.startButton = { x: btnX, y: btnY, w: btnW, h: btnH };
}

function drawFinish(ctx, game) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const bw = 560;
  const bh = 400;
  const bx = (WORLD.w - bw) / 2;
  const by = (WORLD.h - bh) / 2 - 20;
  ctx.fillStyle = 'rgba(12, 16, 22, 0.92)';
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.stroke();
  ctx.textAlign = 'center';
  const player = game.cars[0];
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(player.position === 1 ? '🏆  YOU WIN!' : `FINISH — P${player.position}`, WORLD.w / 2, by + 72);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`Your time: ${formatTime(player.finishTime ?? game.raceTime)}`, WORLD.w / 2, by + 112);
  const ranked = [...game.cars].sort((a, b) => (a.position ?? 9) - (b.position ?? 9));
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ranked.forEach((car, i) => {
    const y = by + 158 + i * 34;
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(bx + 60, y - 7, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`P${i + 1}  ${car.def.name} #${car.def.number}${car.isPlayer ? '  (you)' : ''}`, bx + 82, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finishTime ? formatTime(car.finishTime) : '—', bx + bw - 60, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b9b2a4';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', WORLD.w / 2, by + 340);
  ctx.textAlign = 'left';
}

// Main entry: draw one frame. `camera` is the world point at screen centre.
export function render(ctx, game) {
  const canvas = ctx.canvas;
  const scale = (canvas.width / WORLD.w) * CAMERA_SCALE;
  const cam = game.camera;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - cam.x * scale, canvas.height / 2 - cam.y * scale);
  drawTrack(ctx);
  drawDecor(ctx);
  drawSkids(ctx, game.cars);
  for (const car of game.cars) drawCar(ctx, car);
  // Back to screen space for HUD and overlays.
  ctx.setTransform(canvas.width / WORLD.w, 0, 0, canvas.width / WORLD.w, 0, 0);
  if (game.state === 'race' || game.state === 'countdown' || game.state === 'finish') {
    drawHud(ctx, game);
  }
  if (game.state === 'countdown') drawCountdown(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  if (game.state === 'finish') drawFinish(ctx, game);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export { WORLD };
