// Ember GP — cars: arcade physics for the player, waypoint AI for rivals.
// A car is a point with a heading and a speed; the velocity is derived from
// the heading with a grip factor, which is what makes drifting feel right.
import { CARS, PHYSICS, HALF_WIDTH } from './config.js';
import { CURVATURE, TRACK_LENGTH, nearestOnTrack, poseAt } from './track.js';
import { CHECKPOINTS } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Seeded random so a screenshot seed always stages the same race.
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCars() {
  return CARS.map((def, i) => ({
    def,
    index: i,
    isPlayer: i === 0,
    x: 0, y: 0, heading: 0,
    speed: 0,
    vx: 0, vy: 0,
    boost: 1, // 0..1 tank
    boosting: false,
    offTrack: false,
    onWall: false,
    drift: 0, // 0..1, how sideways the car is sliding
    lap: 1,
    progress: 0,
    lastProgress: 0,
    nextCheckpoint: 0,
    passedStart: false, // true once the car has crossed the line after the grid
    finished: false,
    finishTime: null,
    trackIndex: 0,
    skid: [], // recent rear-wheel points, drawn as tyre marks
  }));
}

// Line the cars up on the grid behind the start line, two by two.
export function placeOnGrid(cars, seed = 1) {
  const rnd = mulberry32(seed);
  // Shuffle the AI grid slots a little per seed; the player starts last (P4)
  // so the race is a fight forward — and the screenshots show a chase.
  const order = [1, 2, 3].sort(() => rnd() - 0.5);
  const slots = [order[0], order[1], order[2], 0];
  cars.forEach((car) => {
    const slot = slots.indexOf(car.index);
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const pose = poseAt(-46 - row * 62, side * 42);
    car.x = pose.x;
    car.y = pose.y;
    car.heading = pose.heading;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
    car.boost = 1;
    car.lap = 1;
    car.progress = 0;
    car.lastProgress = 0;
    car.nextCheckpoint = 0;
    car.passedStart = false;
    car.onWall = false;
    car.finished = false;
    car.finishTime = null;
    car.skid = [];
    const near = nearestOnTrack(car.x, car.y, 0);
    car.trackIndex = near.index;
    car.progress = near.progress;
    car.lastProgress = near.progress;
  });
}

function stepPhysics(car, dt, steer, throttle, brake, wantBoost) {
  const p = PHYSICS;
  const def = car.def;
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.offTrack = near.dist > HALF_WIDTH - 6;
  const maxSpeed = car.offTrack
    ? p.offTrackMaxSpeed * def.topSpeed
    : p.maxSpeed * def.topSpeed * (wantBoost && car.boost > 0 ? p.boostMaxSpeed / p.maxSpeed : 1);
  const accel = car.offTrack ? p.offTrackAccel : p.accel * def.accel;

  car.boosting = false;
  if (wantBoost && car.boost > 0.02 && throttle > 0 && !car.offTrack) {
    car.boost = Math.max(0, car.boost - p.boostDrain * dt);
    car.boosting = true;
  } else {
    car.boost = Math.min(1, car.boost + p.boostRegen * dt);
  }

  if (throttle > 0) {
    car.speed += (car.boosting ? p.boostAccel : accel) * throttle * dt;
  }
  if (brake > 0) {
    car.speed -= p.brake * brake * dt;
    if (car.speed < 0) car.speed = Math.max(car.speed, -p.maxReverse);
  }
  // Drag and rolling resistance, stronger off-track.
  car.speed -= car.speed * (car.offTrack ? 0.9 : p.drag) * dt;
  car.speed = clamp(car.speed, -p.maxReverse, maxSpeed);

  // Steering bites harder at low speed, less at full speed; reversing flips it.
  const steerAuthority = clamp(Math.abs(car.speed) / 140, 0.25, 1) * (car.speed < 0 ? -1 : 1);
  car.heading += steer * p.steerRate * steerAuthority * def.handling * dt;

  // Velocity follows the heading with grip; the leftover sideways slide is drift.
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const targetVx = hx * car.speed;
  const targetVy = hy * car.speed;
  const k = Math.min(1, p.grip * dt);
  car.vx += (targetVx - car.vx) * k;
  car.vy += (targetVy - car.vy) * k;
  const slip = Math.hypot(car.vx - targetVx, car.vy - targetVy);
  car.drift = clamp(slip / 160, 0, 1);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Soft wall: past the edge the car is pushed back to the boundary and the
  // outward part of its velocity is scrubbed off, so it slides along the
  // wall instead of getting pinned there by a repeated speed cut.
  const after = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = after.index;
  if (after.dist > HALF_WIDTH + 26) {
    const nx = (after.cx - car.x) / after.dist;
    const ny = (after.cy - car.y) / after.dist;
    const push = after.dist - (HALF_WIDTH + 26);
    car.x += nx * push;
    car.y += ny * push;
    const vn = car.vx * nx + car.vy * ny;
    if (vn < 0) {
      // Velocity points away from the centreline: remove that component.
      car.vx -= nx * vn;
      car.vy -= ny * vn;
      // Scrub speed once, on impact — not every frame, or the wall pins the car.
      if (!car.onWall) car.speed *= 0.9;
    }
    car.onWall = true;
  } else {
    car.onWall = false;
  }
  // Tyre marks while sliding sideways at speed.
  if (car.drift > 0.45 && Math.abs(car.speed) > 180) {
    const bx = car.x - Math.cos(car.heading) * 16;
    const by = car.y - Math.sin(car.heading) * 16;
    const px = -Math.sin(car.heading);
    const py = Math.cos(car.heading);
    car.skid.push({ x1: bx + px * 9, y1: by + py * 9, x2: bx - px * 9, y2: by - py * 9, life: 1 });
    if (car.skid.length > 90) car.skid.shift();
  }
  for (const mark of car.skid) mark.life -= dt * 0.25;
  car.skid = car.skid.filter((m) => m.life > 0);
}

// AI: chase a point ahead on the centreline, brake for corners, rubber-band.
// Exported so the attract-mode demo (?autodrive=1) can drive the player too.
export function aiDrive(car, dt, playerProgress, playerLap) {
  const lookAhead = 130 + Math.abs(car.speed) * 0.55;
  const target = poseAt(car.progress + lookAhead, 0);
  const wantHeading = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = clamp(angleDiff(car.heading, wantHeading) * 1.6, -1, 1);
  // Corner speed: slow where the road ahead bends.
  const aheadIndex = Math.floor(((car.progress + 260) % TRACK_LENGTH) / 8);
  const bend = Math.abs(CURVATURE[aheadIndex] ?? 0);
  let cornerSpeed = 545;
  if (bend > 0.0011) cornerSpeed = 300;
  else if (bend > 0.0006) cornerSpeed = 400;
  else if (bend > 0.0003) cornerSpeed = 470;
  // Rubber-band: keep the field close for a whole race.
  const myTotal = (car.lap - 1) * TRACK_LENGTH + car.progress;
  const playerTotal = (playerLap - 1) * TRACK_LENGTH + playerProgress;
  const gap = playerTotal - myTotal;
  const band = clamp(gap / 900, -0.07, 0.09);
  const targetSpeed = cornerSpeed * car.def.topSpeed * (1 + band);
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 60 ? 1 : 0;
  const wantBoost = car.speed > 380 && bend < 0.0003 && Math.abs(angleDiff(car.heading, wantHeading)) < 0.12;
  stepPhysics(car, dt, steer, throttle, brake, wantBoost);
}

export function updateCars(cars, dt, inputState, raceTime, autodrive = false) {
  const player = cars[0];
  for (const car of cars) {
    if (car.finished) continue;
    if (car.isPlayer && !autodrive) {
      const steer = (inputState.left ? -1 : 0) + (inputState.right ? 1 : 0);
      stepPhysics(car, dt, steer, inputState.up ? 1 : 0, inputState.down ? 1 : 0, inputState.boost);
    } else {
      aiDrive(car, dt, player.progress, player.lap);
    }
    // Lap bookkeeping from centreline progress. The grid sits just before the
    // line (progress ~99%), so a lap only counts after the car has crossed the
    // line once AND passed every checkpoint since that crossing.
    const near = nearestOnTrack(car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    const prev = car.progress;
    car.progress = near.progress;
    car.lastProgress = prev;
    if (prev > TRACK_LENGTH * 0.9 && car.progress < TRACK_LENGTH * 0.1) {
      // Crossed the start/finish line.
      if (car.passedStart && car.nextCheckpoint >= CHECKPOINTS.length) {
        car.lap += 1;
        if (car.lap > 3) {
          car.finished = true;
          car.finishTime = raceTime;
          car.lap = 3;
        }
      }
      car.passedStart = true;
      car.nextCheckpoint = 0;
    }
    if (car.passedStart) {
      const frac = car.progress / TRACK_LENGTH;
      while (car.nextCheckpoint < CHECKPOINTS.length && frac >= CHECKPOINTS[car.nextCheckpoint]) {
        car.nextCheckpoint += 1;
      }
    }
  }
  // Player position: rank by laps completed, then progress.
  const ranked = [...cars].sort((a, b) => {
    const ta = (a.finished ? 99 : a.lap) * TRACK_LENGTH + a.progress;
    const tb = (b.finished ? 99 : b.lap) * TRACK_LENGTH + b.progress;
    return tb - ta;
  });
  ranked.forEach((car, i) => {
    car.position = i + 1;
  });
}

// Place cars mid-race for a screenshot: lap 2, player chasing the leader.
export function stageMidRace(cars) {
  const spots = [
    { progress: 0.44, lateral: -18, speed: 430 },
    { progress: 0.455, lateral: 30, speed: 445 },
    { progress: 0.43, lateral: 24, speed: 420 },
    { progress: 0.475, lateral: -30, speed: 450 },
  ];
  cars.forEach((car, i) => {
    const spot = spots[i];
    const pose = poseAt(TRACK_LENGTH * spot.progress, spot.lateral);
    car.x = pose.x;
    car.y = pose.y;
    car.heading = pose.heading + (i === 1 ? 0.06 : -0.04);
    car.speed = spot.speed;
    car.vx = Math.cos(car.heading) * spot.speed;
    car.vy = Math.sin(car.heading) * spot.speed;
    car.lap = 2;
    car.progress = TRACK_LENGTH * spot.progress;
    car.lastProgress = car.progress;
    car.nextCheckpoint = 2;
    car.boost = 0.62;
    car.boosting = i === 0;
    car.offTrack = false;
    car.drift = i === 1 ? 0.6 : 0.15;
    const near = nearestOnTrack(car.x, car.y, 0);
    car.trackIndex = near.index;
  });
  // Rank the staged field by lap progress so the HUD position reads right.
  const ranked = [...cars].sort((a, b) => b.progress - a.progress);
  ranked.forEach((car, i) => {
    car.position = i + 1;
  });
  // A few tyre marks behind the drifting car for the shot.
  const drifter = cars[1];
  for (let k = 1; k <= 8; k++) {
    const behind = poseAt(drifter.progress - k * 14, 30);
    drifter.skid.push({ x1: behind.x - 8, y1: behind.y - 8, x2: behind.x + 8, y2: behind.y + 8, life: 1 - k * 0.08 });
  }
}
