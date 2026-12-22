// The race simulation: eight karts, three laps, one deterministic clock.
// Pure logic — no canvas, no DOM — so playtest.mjs can drive a whole Grand
// Prix headlessly and the screenshot scenes can stage real race states.
// Distances are "total" world units from the start line (grid slots are
// negative); offset is in road half-widths, -1..1 on the tarmac.

import { RACE, RACERS, ROAD } from './config.js';
import { buildTrack, segmentAt } from './track.js';
import { rollItem, ITEM_DURATION } from './items.js';
import { makeRng, rngRange } from './random.js';

const GRID_ORDER = [1, 2, 3, 4, 5, 6, 7, 0]; // player starts 8th: the whole grid to beat

function makeRacer(def, isPlayer, slot, rng) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -0.55 : 0.55;
  return {
    def, isPlayer, slot,
    total: -(row * 6.2 + 2.2) * ROAD.segmentLength,
    offset: side,
    speed: 0,
    steerVisual: 0,
    lap: 1,
    position: slot + 1,
    finished: false,
    finishTime: 0,
    item: null,
    rouletteUntil: 0,
    pendingItem: null,
    boostUntil: 0,
    starUntil: 0,
    shieldUntil: 0,
    spinUntil: 0,
    drifting: 0, // -1 left, 0 none, 1 right
    driftCharge: 0,
    driftTier: 0,
    aiUseAt: 0,
    aiWanderPhase: rngRange(rng, 0, Math.PI * 2),
    aiTakesBridge: rng() < 0.4,
    lastSegment: -1,
    bestLap: 0,
    lapStartedAt: 0,
  };
}

export class Race {
  constructor({ circuit = 0, difficulty = 1, seed = 1, laps = RACE.laps } = {}) {
    this.circuitIndex = circuit;
    this.difficulty = difficulty;
    this.lapsTotal = laps;
    this.rng = makeRng(seed);
    this.track = buildTrack(circuit, seed);
    this.time = 0;
    this.phase = 'countdown'; // countdown -> racing -> finished (player done)
    this.countdown = RACE.countdownSeconds;
    this.events = [];
    this.projectiles = []; // comet shells in flight
    this.peels = []; // dropped moon peels
    this.racers = GRID_ORDER.map((defIndex, slot) =>
      makeRacer(RACERS[defIndex], defIndex === 0, slot, this.rng));
    this.player = this.racers.find((r) => r.isPlayer);
    this.banner = '';
    this.bannerUntil = 0;
    this.updatePositions();
  }

  get trackLength() { return this.track.length; }
  segmentOf(racer) { return segmentAt(this.track, racer.total); }
  isSpinning(racer) { return this.time < racer.spinUntil; }
  isBoosting(racer) { return this.time < racer.boostUntil; }
  hasStar(racer) { return this.time < racer.starUntil; }
  hasShield(racer) { return this.time < racer.shieldUntil; }

  emit(type, data = {}) { this.events.push({ type, at: this.time, ...data }); }
  say(text, seconds = 2.2) { this.banner = text; this.bannerUntil = this.time + seconds; }

  updatePositions() {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.total - a.total;
    });
    sorted.forEach((racer, i) => { racer.position = i + 1; });
    this.standings = sorted;
  }

  /** Advance the whole race by dt. `input` drives the player kart. */
  step(dt, input) {
    this.time += dt;
    if (this.phase === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after >= 0) this.emit('countBeep', { n: after });
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.say('GO!', 1.1);
        this.emit('go');
        for (const racer of this.racers) racer.lapStartedAt = this.time;
      }
      return;
    }

    this.stepPlayer(dt, input);
    for (const racer of this.racers) {
      if (!racer.isPlayer) this.stepRival(dt, racer);
    }
    this.stepProjectiles(dt);
    this.stepPeels();
    this.respawnItemBoxes();
    this.updatePositions();
  }

  // --- player -------------------------------------------------------------
  stepPlayer(dt, input) {
    const p = this.player;
    if (p.finished) { this.cruise(dt, p); return; }
    const segment = this.segmentOf(p);
    const speedFraction = p.speed / RACE.maxSpeed;
    const spinning = this.isSpinning(p);

    // Drift: hold drift while steering at speed. Charge builds blue, then
    // orange; releasing the drift key fires the mini-turbo.
    const wantDrift = !spinning && input.drift && input.steer !== 0 && p.speed > RACE.maxSpeed * 0.42;
    if (wantDrift && p.drifting === 0) p.drifting = Math.sign(input.steer);
    if (p.drifting !== 0) {
      if (!input.drift || p.speed < RACE.maxSpeed * 0.3) {
        if (p.driftTier > 0) {
          p.boostUntil = this.time + (p.driftTier === 2 ? 1.15 : 0.65);
          this.emit('miniTurbo', { tier: p.driftTier });
        }
        p.drifting = 0;
        p.driftCharge = 0;
        p.driftTier = 0;
      } else {
        p.driftCharge += dt;
        const tier = p.driftCharge >= RACE.driftChargeOrange ? 2
          : p.driftCharge >= RACE.driftChargeBlue ? 1 : 0;
        if (tier > p.driftTier) { p.driftTier = tier; this.emit('driftTier', { tier }); }
      }
    }

    // Steering: drift turns harder and commits to its direction.
    let steer = spinning ? 0 : input.steer;
    if (p.drifting !== 0) steer = p.drifting * 1.25 + input.steer * 0.35;
    p.offset += steer * RACE.steerRate * speedFraction * dt;
    p.offset -= segment.curve * ROAD.centrifugal * speedFraction * dt; // thrown outward
    p.offset = Math.max(-2.6, Math.min(2.6, p.offset));
    p.steerVisual += ((spinning ? 0 : input.steer) - p.steerVisual) * Math.min(1, dt * 10);

    // Speed: boost ceiling, off-road drag (the bridge shoulder is tarmac).
    const onBridge = segment.bridge && p.offset > 0.95 && p.offset < 1.95;
    const offRoad = Math.abs(p.offset) > 1 && !onBridge;
    let target = RACE.maxSpeed;
    if (this.isBoosting(p)) target = RACE.boostSpeed;
    else if (this.hasStar(p)) target = RACE.maxSpeed * 1.14;
    if (spinning) {
      p.speed = Math.max(0, p.speed - 9000 * dt);
    } else if (input.accel) {
      p.speed += RACE.accel * dt * (p.speed > target ? -2.2 : 1);
      if (p.speed > target) p.speed = Math.max(target, p.speed - 4200 * dt);
    } else if (input.brake) {
      p.speed += RACE.braking * dt;
    } else {
      p.speed += RACE.decel * dt;
    }
    if (offRoad && p.speed > RACE.offRoadLimit && !this.isBoosting(p)) {
      p.speed += RACE.offRoadDecel * dt;
      this.emit('rumble');
    }
    if (p.drifting !== 0) p.speed -= 620 * dt;
    p.speed = Math.max(0, Math.min(RACE.boostSpeed, p.speed));

    this.advance(dt, p);
    this.checkFurniture(p);
    if (input.useItem) this.useItem(p);
    this.finishRoulette(p);
  }

  /** Finished karts roll on at parade speed so the world stays alive. */
  cruise(dt, racer) {
    racer.speed += (RACE.maxSpeed * 0.55 - racer.speed) * dt;
    const segment = this.segmentOf(racer);
    racer.offset += (-segment.curve * 0.12 - racer.offset * 0.4) * dt;
    this.advance(dt, racer);
  }

  // --- rivals ---------------------------------------------------------------
  stepRival(dt, r) {
    if (r.finished) { this.cruise(dt, r); return; }
    const segment = this.segmentOf(r);
    const ahead = segmentAt(this.track, r.total + ROAD.segmentLength * 9);
    const spinning = this.isSpinning(r);

    // Target speed: skill, difficulty, a whisper of rubber-banding, and
    // braking for the bend they can see coming.
    let target = RACE.maxSpeed * r.def.skill * this.difficulty;
    const gap = r.total - this.player.total;
    if (!this.player.finished) {
      if (gap > 9000) target *= 0.965;
      else if (gap < -9000) target *= 1.035;
    }
    const bend = Math.max(Math.abs(segment.curve), Math.abs(ahead.curve));
    if (bend > 2.4) target *= 1 - (bend - 2.4) * 0.115 * (1.25 - r.def.nerve);
    if (this.isBoosting(r)) target = RACE.boostSpeed * 0.97;
    else if (this.hasStar(r)) target = RACE.maxSpeed * 1.12;
    if (spinning) target = 0;
    const rate = r.speed < target ? 4600 : 8200;
    r.speed += Math.max(-rate * dt, Math.min(rate * dt, target - r.speed));
    r.speed = Math.max(0, r.speed);

    // Lane choice: home lane plus a slow wander, peel avoidance, item-box
    // appetite, and the bridge for the brave ones.
    let lane = r.def.homeLane + Math.sin(this.time * 0.35 + r.aiWanderPhase) * 0.22;
    if (segment.bridge && r.aiTakesBridge) lane = 1.4;
    for (const peel of this.peels) {
      const dz = peel.total - r.total;
      if (dz > 0 && dz < 2600 && Math.abs(peel.offset - r.offset) < 0.4) {
        lane = peel.offset + (r.offset <= peel.offset ? -0.75 : 0.75);
      }
    }
    if (!r.item) {
      const boxSegment = segmentAt(this.track, r.total + ROAD.segmentLength * 6);
      if (boxSegment.itemBoxes) {
        const open = boxSegment.itemBoxes.filter((b) => !b.taken);
        if (open.length) lane = open[0].offset;
      }
    }
    // Don't drive through the kart in front: ease off and slip sideways.
    for (const other of this.racers) {
      if (other === r) continue;
      const dz = other.total - r.total;
      if (dz > 0 && dz < 620 && Math.abs(other.offset - r.offset) < 0.42) {
        if (!this.hasStar(r)) r.speed = Math.min(r.speed, other.speed + 500);
        lane = r.offset + (r.offset <= other.offset ? -0.55 : 0.55);
      }
    }
    if (!spinning) {
      r.offset += Math.max(-1.5 * dt, Math.min(1.5 * dt, (lane - r.offset) * 1.6 * dt));
      r.offset -= segment.curve * ROAD.centrifugal * (r.speed / RACE.maxSpeed) * dt * 0.55;
      r.offset = Math.max(-1.85, Math.min(1.85, r.offset));
    }
    r.steerVisual += (Math.max(-1, Math.min(1, (lane - r.offset) * 2)) - r.steerVisual) * dt * 6;

    this.advance(dt, r);
    this.checkFurniture(r);
    if (r.item && this.time >= r.aiUseAt && !spinning) this.useItem(r);
    this.finishRoulette(r);
  }

  // --- shared ---------------------------------------------------------------
  advance(dt, racer) {
    const before = racer.total;
    racer.total += racer.speed * dt;
    const lapLength = this.trackLength;
    const lapBefore = Math.floor(before / lapLength);
    const lapAfter = Math.floor(racer.total / lapLength);
    if (lapAfter > lapBefore && racer.total > 0) {
      const lapTime = this.time - racer.lapStartedAt;
      if (lapBefore >= 0 && (racer.bestLap === 0 || lapTime < racer.bestLap)) {
        racer.bestLap = lapTime;
      }
      racer.lapStartedAt = this.time;
      racer.lap = Math.min(this.lapsTotal, lapAfter + 1);
      if (racer.isPlayer && lapAfter < this.lapsTotal) {
        if (lapAfter === this.lapsTotal - 1) { this.say('FINAL LAP!', 2.4); this.emit('finalLap'); }
        else { this.say(`LAP ${lapAfter + 1}`, 1.8); this.emit('lap'); }
      }
    }
    if (!racer.finished && racer.total >= this.lapsTotal * lapLength) {
      racer.finished = true;
      racer.finishTime = this.time;
      if (racer.isPlayer) {
        this.phase = 'finished';
        this.emit('finish', { position: racer.position });
      } else {
        this.emit('rivalFinish', { name: racer.def.name });
      }
    }
  }

  /** Item boxes and boost pads, checked when a kart enters a new segment. */
  checkFurniture(racer) {
    const segment = this.segmentOf(racer);
    if (segment.index === racer.lastSegment) return;
    racer.lastSegment = segment.index;
    if (segment.boostPads && !this.isSpinning(racer)) {
      for (const pad of segment.boostPads) {
        if (Math.abs(racer.offset - pad) < 0.42) {
          racer.boostUntil = Math.max(racer.boostUntil, this.time + 1.1);
          if (racer.isPlayer) this.emit('padBoost');
        }
      }
    }
    if (segment.itemBoxes && !racer.item && !racer.pendingItem && !racer.finished) {
      for (const box of segment.itemBoxes) {
        if (!box.taken && Math.abs(racer.offset - box.offset) < 0.42) {
          box.taken = true;
          box.respawnAt = this.time + RACE.itemBoxRespawnSeconds;
          racer.pendingItem = rollItem(this.rng, racer.position);
          racer.rouletteUntil = this.time + (racer.isPlayer ? RACE.itemRouletteSeconds : 0.05);
          if (racer.isPlayer) this.emit('pickup');
          break;
        }
      }
    }
  }

  finishRoulette(racer) {
    if (racer.pendingItem && this.time >= racer.rouletteUntil) {
      racer.item = racer.pendingItem;
      racer.pendingItem = null;
      racer.aiUseAt = this.time + rngRange(this.rng, 0.7, 3.2);
      if (racer.isPlayer) this.emit('itemReady', { item: racer.item });
    }
  }

  useItem(racer) {
    if (!racer.item || this.isSpinning(racer) || racer.finished) return;
    const kind = racer.item;
    racer.item = null;
    if (kind === 'boost') {
      racer.boostUntil = this.time + ITEM_DURATION.boost;
      if (racer.isPlayer) this.emit('boost');
    } else if (kind === 'star') {
      racer.starUntil = this.time + ITEM_DURATION.star;
      if (racer.isPlayer) { this.emit('star'); this.say('AURORA STAR!', 1.4); }
    } else if (kind === 'shield') {
      racer.shieldUntil = this.time + ITEM_DURATION.shield;
      if (racer.isPlayer) this.emit('shield');
    } else if (kind === 'peel') {
      this.peels.push({
        total: racer.total - ROAD.segmentLength * 1.6,
        offset: racer.offset, owner: racer, bornAt: this.time,
      });
      if (racer.isPlayer) this.emit('peelDrop');
    } else if (kind === 'shell') {
      const target = this.kartAhead(racer);
      this.projectiles.push({
        total: racer.total + ROAD.segmentLength,
        offset: racer.offset,
        speed: Math.max(racer.speed + 3200, RACE.maxSpeed * 1.12),
        owner: racer, target,
      });
      if (racer.isPlayer) this.emit('shellFired', { target: target?.def.name ?? null });
    }
  }

  kartAhead(racer) {
    let best = null;
    let bestGap = Infinity;
    for (const other of this.racers) {
      if (other === racer || other.finished) continue;
      const gap = other.total - racer.total;
      if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
    }
    return best;
  }

  /** One spin, exactly once — unless a shield or star says otherwise. */
  hitKart(victim, cause) {
    if (victim.finished || this.isSpinning(victim)) return;
    if (this.hasStar(victim)) return;
    if (this.hasShield(victim)) {
      victim.shieldUntil = 0;
      if (victim.isPlayer) { this.emit('shieldBlock'); this.say('SHIELD SAVED YOU!', 1.4); }
      return;
    }
    victim.spinUntil = this.time + RACE.spinSeconds;
    victim.drifting = 0;
    victim.driftCharge = 0;
    victim.driftTier = 0;
    if (victim.isPlayer) { this.emit('spun', { cause }); this.say('SPUN OUT!', 1.4); }
    else if (cause === 'shell') this.emit('shellHit', { name: victim.def.name });
  }

  stepProjectiles(dt) {
    const alive = [];
    for (const shell of this.projectiles) {
      shell.total += shell.speed * dt;
      const target = shell.target;
      if (target && !target.finished) {
        shell.offset += Math.max(-2.4 * dt, Math.min(2.4 * dt, (target.offset - shell.offset) * 3.2 * dt));
        if (shell.total >= target.total - 160 && Math.abs(shell.offset - target.offset) < 0.5) {
          this.hitKart(target, 'shell');
          continue;
        }
        if (shell.total > target.total + ROAD.segmentLength * 4) continue; // overshot
      }
      if (shell.total - shell.owner.total < this.trackLength * 0.6) alive.push(shell);
    }
    this.projectiles = alive;
    // Star contact: driving through a rival while starred spins them.
    for (const racer of this.racers) {
      if (!this.hasStar(racer)) continue;
      for (const other of this.racers) {
        if (other === racer) continue;
        if (Math.abs(other.total - racer.total) < 420 && Math.abs(other.offset - racer.offset) < 0.45) {
          this.hitKart(other, 'star');
        }
      }
    }
    // Player bump: rear-ending a rival costs speed, never a spin.
    const p = this.player;
    for (const other of this.racers) {
      if (other === p) continue;
      const dz = other.total - p.total;
      if (dz > 0 && dz < 430 && Math.abs(other.offset - p.offset) < 0.4 && !this.hasStar(p)) {
        if (p.speed > other.speed + 900) {
          p.speed = other.speed + 700;
          this.emit('bump', { name: other.def.name });
        }
        p.offset += (p.offset <= other.offset ? -1 : 1) * 0.5 * dt;
      }
    }
  }

  stepPeels() {
    const alive = [];
    for (const peel of this.peels) {
      let consumed = false;
      if (this.time - peel.bornAt > 0.8) {
        for (const racer of this.racers) {
          if (racer === peel.owner || racer.finished) continue;
          if (Math.abs(racer.total - peel.total) < 300 && Math.abs(racer.offset - peel.offset) < 0.34) {
            this.hitKart(racer, 'peel');
            consumed = true;
            break;
          }
        }
      }
      if (!consumed && this.time - peel.bornAt < 45) alive.push(peel);
    }
    this.peels = alive;
  }

  respawnItemBoxes() {
    for (const segment of this.track.segments) {
      if (!segment.itemBoxes) continue;
      for (const box of segment.itemBoxes) {
        if (box.taken && this.time >= box.respawnAt) box.taken = false;
      }
    }
  }

  /** Final classification with projected times for karts still running. */
  results() {
    return this.standings.map((racer) => ({
      name: racer.def.name,
      colour: racer.def.body,
      isPlayer: racer.isPlayer,
      time: racer.finished
        ? racer.finishTime
        : this.time + Math.max(0, (this.lapsTotal * this.trackLength - racer.total))
          / Math.max(3200, racer.speed),
      projected: !racer.finished,
      bestLap: racer.bestLap,
    }));
  }
}
