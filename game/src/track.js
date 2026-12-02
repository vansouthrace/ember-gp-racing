// Ember GP — track geometry: a closed Catmull-Rom centreline, resampled to an
// even dense polyline, with helpers for progress, nearest point and curvature.
// The race logic (laps, checkpoints, AI waypoints) all reads from this module.
import { TRACK_POINTS, TRACK_WIDTH } from './config.js';

// Sample a closed Catmull-Rom spline through the control points.
function catmullRomClosed(points, samplesPerSegment) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < samplesPerSegment; j++) {
      const t = j / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}

// Resample a polyline to (nearly) even spacing so progress is uniform.
function resampleEven(points, spacing) {
  const dense = [];
  const n = points.length;
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    let d = spacing - carry;
    while (d < len) {
      const t = d / len;
      dense.push([a[0] + dx * t, a[1] + dy * t]);
      d += spacing;
    }
    carry = len - (d - spacing);
  }
  return dense;
}

const raw = catmullRomClosed(TRACK_POINTS, 24);
const pts = resampleEven(raw, 8);

// Cumulative distance along the loop, in world units.
export const SAMPLES = pts;
export const SAMPLE_SPACING = 8;
export const TRACK_LENGTH = pts.length * SAMPLE_SPACING;

// Heading (radians) of the centreline at each sample.
export const HEADINGS = pts.map((p, i) => {
  const q = pts[(i + 1) % pts.length];
  return Math.atan2(q[1] - p[1], q[0] - p[0]);
});

// Curvature at each sample: signed turn rate, used by the AI to brake early
// and by the renderer to paint kerbs on the corners.
export const CURVATURE = pts.map((_, i) => {
  const a = HEADINGS[(i - 6 + pts.length) % pts.length];
  const b = HEADINGS[(i + 6) % pts.length];
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d / (12 * SAMPLE_SPACING);
});

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

// Nearest centreline sample to a world point. Returns { index, dist, progress }.
// progress is the distance along the loop in world units.
export function nearestOnTrack(x, y, hintIndex = 0) {
  // Coarse search around the hint first (cars move a little per frame), then a
  // full sweep only when the hint is stale — keeps this cheap per frame.
  let best = -1;
  let bestDist = Infinity;
  const span = 90;
  for (let k = -span; k <= span; k++) {
    const i = (((hintIndex + k) % pts.length) + pts.length) % pts.length;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (bestDist > (TRACK_WIDTH * 0.75) ** 2) {
    // Far from the hint (respawn, shot setup): full sweep.
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  // Refine with the two neighbouring segments for a smooth progress value.
  const i = best;
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const seg = distToSegment(x, y, a[0], a[1], b[0], b[1]);
  const progress = (i * SAMPLE_SPACING + seg.t * SAMPLE_SPACING) % TRACK_LENGTH;
  return { index: i, dist: seg.dist, progress, cx: seg.cx, cy: seg.cy };
}

// Pose on the centreline at a given progress, with an optional lateral offset
// (positive = left of the direction of travel).
export function poseAt(progress, lateral = 0) {
  const wrapped = ((progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const i = Math.floor(wrapped / SAMPLE_SPACING) % pts.length;
  const f = wrapped / SAMPLE_SPACING - Math.floor(wrapped / SAMPLE_SPACING);
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const x = a[0] + (b[0] - a[0]) * f;
  const y = a[1] + (b[1] - a[1]) * f;
  const heading = HEADINGS[i];
  const nx = -Math.sin(heading);
  const ny = Math.cos(heading);
  return { x: x + nx * lateral, y: y + ny * lateral, heading };
}

// Start/finish line pose: progress 0 sits at the first control point.
export const START_POSE = poseAt(0, 0);

// Checkpoint fractions of a lap a car must pass, in order, before a lap counts.
export const CHECKPOINTS = [0.25, 0.5, 0.75];
