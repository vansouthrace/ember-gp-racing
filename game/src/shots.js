// Ember GP — screenshot staging: ?shot=start|play|end composes one fixed,
// readable scene per shot so the screenshots always show the game at its best.
// In shot mode the simulation is frozen after staging — the frame the browser
// captures is exactly the scene staged here. Real play is untouched.
import { placeOnGrid, stageMidRace } from './cars.js';
import { START_POSE, poseAt } from './track.js';

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot || !['start', 'play', 'end'].includes(shot)) return null;
  const seed = Number(q.get('seed') || '1') || 1;
  return { shot, seed };
}

// Returns the state the game should start in for this shot.
export function applyShot(game, { shot, seed }) {
  const cars = game.cars;
  if (shot === 'start') {
    placeOnGrid(cars, seed);
    game.state = 'title';
    // Camera sits north of the start line so the grid shows below the panel.
    game.camera = { x: START_POSE.x + 60, y: START_POSE.y - 260 };
    game.frozen = true;
    return;
  }
  if (shot === 'play') {
    stageMidRace(cars);
    game.state = 'race';
    game.raceTime = 67.421;
    game.countdown = 0;
    const player = cars[0];
    game.camera = { x: player.x + 120, y: player.y + 30 };
    game.frozen = true;
    return;
  }
  // end: everybody finished, results panel up.
  stageMidRace(cars);
  const order = [cars[0], cars[1], cars[2], cars[3]];
  const times = [142.831, 144.102, 147.955, 151.37];
  order.forEach((car, i) => {
    car.finished = true;
    car.finishTime = times[i];
    car.position = i + 1;
    car.lap = 3;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
  });
  cars[0].position = 1;
  cars[0].finishTime = 142.831;
  game.state = 'finish';
  game.raceTime = 151.37;
  game.camera = { x: cars[0].x, y: cars[0].y };
  game.frozen = true;
}
