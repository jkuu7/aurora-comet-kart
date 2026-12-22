// Circuit construction. A track is a ring of segments, each with a curve
// (how hard it bends), a height (hills), roadside dressing, and gameplay
// furniture: item-box rows, boost pads and the comet-bridge shortcut.
// Both circuits are data: a list of [enter, hold, leave, curve, hill] pieces.

import { ROAD } from './config.js';
import { makeRng, rngRange } from './random.js';

const LENGTH = { short: 16, medium: 30, long: 48 };
const CURVE = { easy: 1.6, medium: 3.1, hard: 4.6 };
const HILL = { low: 26, medium: 52, high: 92 };

// [enter, hold, leave, curve, hill] — curve sign bends left/right, hill is
// the segment-height delta at the crest. The comet bridge sits on the long
// right-hander marked `bridge: true` in the piece list below.
const COMET_PIECES = [
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, 0, 0], // start straight
  [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, HILL.low],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, HILL.medium],
  [LENGTH.long, LENGTH.long, LENGTH.long, 0, -HILL.medium], // item straight
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.hard, HILL.low],
  [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.easy, 0],
  [LENGTH.long, LENGTH.long, LENGTH.long, CURVE.medium, HILL.high], // bridge sweeper
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.hard, -HILL.high],
  [LENGTH.short, LENGTH.short, LENGTH.short, 0, HILL.low],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, HILL.medium],
  [LENGTH.long, LENGTH.medium, LENGTH.long, CURVE.easy, -HILL.low],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.hard, 0],
  [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.easy, HILL.low],
  [LENGTH.medium, LENGTH.long, LENGTH.medium, 0, -HILL.low], // home straight
];

const LAGOON_PIECES = [
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, 0, 0],
  [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.medium, HILL.low],
  [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.medium, 0],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.hard, HILL.low],
  [LENGTH.long, LENGTH.medium, LENGTH.long, 0, HILL.medium],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.hard, -HILL.low],
  [LENGTH.long, LENGTH.long, LENGTH.long, -CURVE.medium, HILL.high], // bridge sweeper
  [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, -HILL.high],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, 0],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.medium],
  [LENGTH.long, LENGTH.long, LENGTH.long, 0, -HILL.medium],
  [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.hard, 0],
  [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, HILL.low],
  [LENGTH.medium, LENGTH.long, LENGTH.medium, 0, -HILL.low],
];

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }
function lastY(segments) { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    itemBoxes: null, // [{offset, taken, respawnAt}] once placed
    boostPads: null, // [offset, ...]
    bridge: false,
    fog: 0,
    clip: 0,
    looped: false,
    p1: { world: { x: 0, y: lastY(segments), z: n * ROAD.segmentLength }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * ROAD.segmentLength }, camera: {}, screen: {} },
  });
}

function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = lastY(segments);
  const endY = startY + hill * ROAD.segmentLength;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

/** Where the item-box rows, boost pads and bridge go, as lap fractions. */
function placeFurniture(segments, rng) {
  const total = segments.length;
  const at = (fraction) => segments[Math.floor(fraction * total) % total];

  // Five item-box rows a lap, five boxes across — the comeback economy.
  for (const fraction of [0.09, 0.3, 0.52, 0.74, 0.92]) {
    const segment = at(fraction);
    segment.itemBoxes = [-0.72, -0.36, 0, 0.36, 0.72].map((offset) => ({
      offset, taken: false, respawnAt: 0,
    }));
  }
  // Boost pads reward the brave line out of two corners.
  for (const fraction of [0.24, 0.66]) {
    at(fraction).boostPads = [-0.4, 0.4];
  }
  // The comet bridge: a glowing side-deck on the long sweeper (piece 7,
  // roughly 42%–58% of the lap). Ride the right shoulder there and it is
  // tarmac, not grass — plus a boost pad at its mouth. A sign marks it.
  const bridgeStart = Math.floor(total * 0.435);
  const bridgeEnd = Math.floor(total * 0.545);
  for (let n = bridgeStart; n < bridgeEnd; n++) segments[n].bridge = true;
  segments[bridgeStart].boostPads = [1.35];
  segments[bridgeStart - 6].sprites.push({ kind: 'bridgeSign', offset: 1.9 });

  // Roadside dressing: lanterns/buoys alternating, crystals, pines, banners.
  for (let n = 8; n < total; n += 4) {
    const side = n % 8 === 0 ? -1 : 1;
    segments[n].sprites.push({ kind: 'lamp', offset: side * rngRange(rng, 1.45, 1.7) });
  }
  for (let n = 14; n < total; n += 11) {
    const side = rng() < 0.5 ? -1 : 1;
    segments[n].sprites.push({ kind: rng() < 0.45 ? 'crystal' : 'pine', offset: side * rngRange(rng, 2.0, 3.4) });
  }
  for (const fraction of [0.18, 0.58, 0.82]) {
    at(fraction).sprites.push({ kind: 'banner', offset: -1.85 });
    at(fraction).sprites.push({ kind: 'banner', offset: 1.85 });
  }
  // Grandstand + start arch furniture around the line.
  segments[16].sprites.push({ kind: 'stand', offset: -3.4 });
  segments[16].sprites.push({ kind: 'stand', offset: 3.4 });
  segments[12].sprites.push({ kind: 'arch', offset: 0 });
}

/**
 * Build a circuit by index (0 comet, 1 lagoon). Returns the segment ring,
 * its length in world units, and a minimap outline sampled from the curves.
 */
export function buildTrack(circuitIndex, seed) {
  const pieces = circuitIndex === 1 ? LAGOON_PIECES : COMET_PIECES;
  const segments = [];
  for (const [enter, hold, leave, curve, hill] of pieces) {
    addRoad(segments, enter, hold, leave, curve, hill);
  }
  // Flatten the seam so the ring closes smoothly, then paint the start grid.
  const seam = segments[segments.length - 1].p2.world.y;
  for (const segment of segments) {
    segment.p1.world.y -= seam * (segment.index / segments.length);
    segment.p2.world.y -= seam * ((segment.index + 1) / segments.length);
  }
  placeFurniture(segments, makeRng(seed ^ 0x9e3779b9));
  return {
    segments,
    length: segments.length * ROAD.segmentLength,
    outline: traceOutline(segments),
  };
}

/** Integrate heading from curve to sketch the circuit for the minimap. */
function traceOutline(segments) {
  // Normalise so the integrated heading turns exactly one full circle.
  let curveSum = 0;
  for (let n = 0; n < segments.length; n += 6) curveSum += segments[n].curve;
  const turnPerCurve = (Math.PI * 2) / Math.max(1, Math.abs(curveSum))
    * Math.sign(curveSum || 1);
  const points = [];
  let heading = 0;
  let x = 0;
  let y = 0;
  for (let n = 0; n < segments.length; n += 6) {
    heading += segments[n].curve * turnPerCurve;
    x += Math.sin(heading) * 6;
    y -= Math.cos(heading) * 6;
    points.push({ x, y });
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = 1 / Math.max(maxX - minX, maxY - minY, 1);
  return points.map((p) => ({ x: (p.x - minX) * scale, y: (p.y - minY) * scale }));
}

export function segmentAt(track, z) {
  const index = Math.floor(z / ROAD.segmentLength) % track.segments.length;
  return track.segments[(index + track.segments.length) % track.segments.length];
}
