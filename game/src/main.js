// Ember GP — game loop and states: title → countdown → race → finish.
// The player drives with keyboard or mouse; rivals are waypoint AI. The loop
// runs on requestAnimationFrame with a clamped delta so a slow frame never
// teleports a car. ?shot=start|play|end freezes a staged scene for screenshots.
import { CARS } from './config.js';
import { makeCars, placeOnGrid, updateCars } from './cars.js';
import { bindInput, hitRect, input } from './input.js';
import { beep, setEngine, silenceEngine, startAudio } from './audio.js';
import { render } from './render.js';
import { applyShot, parseShot } from './shots.js';
import { START_POSE } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const game = {
  state: 'title', // title | countdown | race | finish
  cars: makeCars(),
  camera: { x: START_POSE.x, y: START_POSE.y },
  raceTime: 0,
  countdown: 0,
  frozen: false,
  startButton: null,
  lastBeep: 0,
};

function startRace() {
  placeOnGrid(game.cars, (Math.random() * 1e9) | 0);
  game.state = 'countdown';
  game.countdown = 3.2;
  game.raceTime = 0;
  game.lastBeep = 4;
  startAudio();
}

function backToTitle() {
  game.state = 'title';
  placeOnGrid(game.cars, 1);
  game.camera = { x: START_POSE.x + 60, y: START_POSE.y + 40 };
  silenceEngine();
}

function onAction(code) {
  if (code === 'Enter' && game.state === 'title') startRace();
  if (code === 'KeyR' && (game.state === 'race' || game.state === 'finish' || game.state === 'countdown')) {
    if (game.state === 'finish') backToTitle();
    else startRace();
  }
  if (code === 'PointerDown' && game.state === 'title' && game.startButton) {
    if (hitRect(game.startButton.x, game.startButton.y, game.startButton.w, game.startButton.h)) {
      startRace();
    }
  }
  if (code === 'PointerDown' && game.state === 'finish') backToTitle();
  if (code === 'PointerDown' || code === 'Enter' || code === 'Space') startAudio();
}

bindInput(canvas, onAction);
placeOnGrid(game.cars, 1);
game.camera = { x: START_POSE.x + 60, y: START_POSE.y + 40 };

const shot = parseShot();
if (shot) applyShot(game, shot);
else if (new URLSearchParams(window.location.search).has('autodrive')) {
  // Attract mode: the AI drives the player's car too — a demo race that
  // also proves the driving model, lap counting and AI all work hands-free.
  game.autodrive = true;
  startRace();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!game.frozen) update(dt);
  // Camera eases toward the player (or stays where a shot put it).
  if (!game.frozen) {
    const player = game.cars[0];
    const lookX = player.x + Math.cos(player.heading) * 90;
    const lookY = player.y + Math.sin(player.heading) * 90;
    const k = Math.min(1, dt * 4);
    game.camera.x += (lookX - game.camera.x) * k;
    game.camera.y += (lookY - game.camera.y) * k;
  }
  render(ctx, game);
  requestAnimationFrame(frame);
}

function update(dt) {
  if (game.state === 'countdown') {
    game.countdown -= dt;
    const whole = Math.ceil(game.countdown);
    if (whole !== game.lastBeep && whole >= 0) {
      game.lastBeep = whole;
      beep(whole === 0);
    }
    if (game.countdown <= 0) {
      game.state = 'race';
      beep(true);
    }
    return;
  }
  if (game.state !== 'race') return;
  game.raceTime += dt;
  updateCars(game.cars, dt, input, game.raceTime, game.autodrive);
  const player = game.cars[0];
  setEngine(Math.abs(player.speed) / 640, player.boosting, player.offTrack);
  if (player.finished && game.cars.every((c) => c.finished)) {
    game.state = 'finish';
    silenceEngine();
  }
}

requestAnimationFrame(frame);

// Screen-reader status line, updated a few times a second.
const statusEl = document.getElementById('status');
setInterval(() => {
  if (!statusEl) return;
  const p = game.cars[0];
  if (game.state === 'race') {
    statusEl.textContent = `Lap ${p.lap} of 3, position ${p.position} of 4, ${Math.round(Math.abs(p.speed) * 0.55)} kilometres per hour.`;
  } else if (game.state === 'title') {
    statusEl.textContent = 'Ember GP, Cinder Ring. Press Enter or click Start Race.';
  } else if (game.state === 'finish') {
    statusEl.textContent = `Race finished. You placed ${p.position} of 4.`;
  }
}, 500);
