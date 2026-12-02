// Ember GP — configuration: track shape, cars, physics and presentation.
// All numbers are in world units (1 unit ~ 1 cm on the track) unless noted.
export const GAME_NAME = 'Ember GP';
export const TRACK_NAME = 'Cinder Ring';
export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 176;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// Control points of the closed centreline loop (y grows downwards).
// A long main straight, a fast kink, a hairpin, S-curves and a sweeper.
export const TRACK_POINTS = [
  [0, -620], [520, -620], [880, -480], [980, -140], [820, 140],
  [860, 480], [560, 700], [120, 760], [-320, 640], [-620, 700],
  [-880, 420], [-820, 0], [-900, -380], [-560, -620],
];

// Physics: arcade handling — forgiving, fast, drift-friendly.
export const PHYSICS = {
  accel: 430, // units / s^2
  brake: 760,
  reverseAccel: 300,
  maxSpeed: 545, // ~300 km/h on the HUD
  maxReverse: 160,
  offTrackMaxSpeed: 235,
  offTrackAccel: 200,
  drag: 0.35, // per-second speed loss factor at full speed
  steerRate: 2.55, // radians / s at low speed
  grip: 8.5, // how fast velocity aligns with heading
  boostAccel: 620,
  boostMaxSpeed: 640,
  boostDrain: 0.45, // of a full tank per second
  boostRegen: 0.07, // per second while not boosting
};

// The four cars on the grid. The player is index 0.
export const CARS = [
  { name: 'Ember', number: 7, color: '#ff5a2a', dark: '#c22e08', topSpeed: 1.0, accel: 1.0, handling: 1.0 },
  { name: 'Vex', number: 12, color: '#19c2b8', dark: '#0a7d78', topSpeed: 0.985, accel: 0.99, handling: 1.02 },
  { name: 'Mira', number: 23, color: '#9b5cff', dark: '#5f2fc4', topSpeed: 0.97, accel: 1.02, handling: 0.99 },
  { name: 'Juno', number: 31, color: '#a8e10c', dark: '#5f8a00', topSpeed: 1.005, accel: 0.97, handling: 0.98 },
];

export const PALETTE = {
  grass: '#2f7a33',
  grassDark: '#2a6d2e',
  grassLight: '#35873a',
  asphalt: '#3b4048',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d92626',
  kerbWhite: '#f2f2f2',
  centreDash: '#ffd23e',
  sand: '#c9a86a',
  grandstand: '#5a4a6e',
  hudBg: 'rgba(12, 16, 22, 0.78)',
  hudText: '#f5f2ea',
  accent: '#ff5a2a',
};
