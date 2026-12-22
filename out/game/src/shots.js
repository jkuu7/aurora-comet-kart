// Screenshot scenes behind ?shot=grid|drift|item|finish. Each stages a real
// race state — the grid under the arch, a charged drift among rivals, a
// comet shell in flight, and the winning finish — by driving the actual
// simulation with an autopilot, so every frame is the game's own code and
// the same seed always gives the same frame.

import { RACE, ROAD, STEP } from './config.js';
import { segmentAt } from './track.js';

/**
 * A competent autopilot: full throttle, brakes only for the hardest bends,
 * drifts through medium ones for mini-turbos, aims at item boxes and the
 * bridge mouth, and fires shells/boosts when they will count.
 */
export function autopilot(race) {
  const p = race.player;
  const here = segmentAt(race.track, p.total);
  const ahead = segmentAt(race.track, p.total + ROAD.segmentLength * 10);
  const bend = ahead.curve;
  let lane = Math.max(-0.8, Math.min(0.8, -bend * 0.16));
  if (here.bridge || ahead.bridge) lane = 1.42; // take the comet bridge
  if (!p.item && !p.pendingItem) {
    // Look well ahead for the next item-box row and line up early.
    for (let aheadBy = 4; aheadBy <= 46; aheadBy += 2) {
      const boxSegment = segmentAt(race.track, p.total + ROAD.segmentLength * aheadBy);
      if (boxSegment.itemBoxes) {
        const open = boxSegment.itemBoxes.filter((b) => !b.taken);
        if (open.length) {
          lane = open.reduce((best, box) =>
            Math.abs(box.offset - p.offset) < Math.abs(best - p.offset) ? box.offset : best,
          open[0].offset);
        }
        break;
      }
    }
  }
  for (const peel of race.peels) {
    const dz = peel.total - p.total;
    if (dz > 0 && dz < 3000 && Math.abs(peel.offset - p.offset) < 0.42) {
      lane = peel.offset + (p.offset <= peel.offset ? -0.8 : 0.8);
    }
  }
  const steer = Math.max(-1, Math.min(1, (lane - p.offset) * 2.4));
  const drifting = Math.abs(bend) > 2.2 && p.speed > RACE.maxSpeed * 0.55;
  const brake = Math.abs(bend) > 4.1 && p.speed > RACE.maxSpeed * 0.86 && !drifting;
  let useItem = false;
  if (p.item === 'boost' || p.item === 'star' || p.item === 'shield') useItem = true;
  if (p.item === 'shell') {
    const target = race.kartAhead(p);
    useItem = p.position === 1 || Boolean(target && target.total - p.total < 15000);
  }
  if (p.item === 'peel') useItem = true; // drop it behind, leader or not
  return { steer, accel: !brake, brake, drift: drifting, useItem };
}

function drive(race, seconds, stopWhen = null, holdItems = false) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = autopilot(race);
    if (holdItems) input.useItem = false;
    race.step(STEP, input);
    race.events.length = 0;
    if (stopWhen && stopWhen(race)) return true;
  }
  return false;
}

function rivalAheadWithin(race, segments) {
  return race.racers.some((o) => !o.isPlayer
    && o.total > race.player.total
    && o.total - race.player.total < ROAD.segmentLength * segments);
}

/**
 * Stage `name` on a fresh race (mutating it) and return the screen to show:
 * 'race' for grid/drift/item, 'results' for the finish.
 */
export function stageShot(name, race) {
  if (name === 'grid') {
    // Frozen on the grid at "3": every kart in its slot under the arch.
    race.countdown = 2.72;
    race.time = 0.88;
    return 'race';
  }
  if (name === 'drift') {
    // Race (holding items so the slot stays full) until the player is
    // mid-drift with a charged turbo and rivals in frame.
    drive(race, 80, (r) => r.player.drifting !== 0
      && r.player.driftTier >= 1
      && r.player.item
      && Math.abs(r.player.offset) < 0.95
      && r.player.lap <= 2
      && rivalAheadWithin(r, 19), true);
    return 'race';
  }
  if (name === 'item') {
    // Drive into the pack, then fire a comet shell at the kart ahead while
    // boosting — shell, flames and rivals together, on the tarmac.
    drive(race, 60, (r) => {
      const target = r.kartAhead(r.player);
      return r.player.position >= 3
        && target && target.total - r.player.total < ROAD.segmentLength * 17
        && target.total - r.player.total > ROAD.segmentLength * 9
        && Math.abs(r.player.offset) < 0.8
        && r.player.speed > RACE.maxSpeed * 0.7;
    }, true);
    race.player.item = 'shell';
    race.player.pendingItem = null;
    race.player.boostUntil = race.time + 1.4;
    race.useItem(race.player);
    drive(race, 0.34);
    race.say('COMET SHELL AWAY!', 2);
    return 'race';
  }
  // finish: run the whole Grand Prix on autopilot and cross first.
  drive(race, 420, (r) => r.phase === 'finished');
  return 'results';
}
