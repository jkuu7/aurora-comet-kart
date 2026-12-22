// Aurora Comet Kart — entry point. Owns the screen state machine
// (title -> race -> results), the fixed-step loop, and the wiring between
// input, simulation, renderer, HUD and sound.

import { CIRCUITS, DIFFICULTIES, STEP, VIEW } from './config.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { drawHud, drawResults, drawTitle, TITLE_BUTTONS } from './hud.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261222);
const shot = params.get('shot');

const input = new Input(canvas);
const sound = new Sound();
const renderer = new Renderer();

const selection = { circuit: 0, difficulty: 1 };
let screen = 'title';
let race = new Race({ circuit: 0, difficulty: 1, seed });
let paused = false;
let resultsAt = 0;
let confettiDone = false;

function startRace() {
  race = new Race({
    circuit: selection.circuit,
    difficulty: DIFFICULTIES[selection.difficulty].rivalScale,
    seed: seed + Math.floor(performance.now() / 1000) % 997,
  });
  screen = 'race';
  paused = false;
  confettiDone = false;
}

if (shot) {
  // Screenshot staging: cruise difficulty, fixed seed, frozen frame.
  const shotDifficulty = shot === 'finish' ? DIFFICULTIES[0] : DIFFICULTIES[2];
  race = new Race({ circuit: 0, difficulty: shotDifficulty.rivalScale, seed });
  screen = stageShot(shot, race);
  if (screen === 'results') renderer.particles.confetti();
}

function handleEvents() {
  for (const event of race.events) {
    sound.play(event);
    if (event.type === 'bump' || event.type === 'spun') renderer.shake = 7;
    if (event.type === 'shellHit') {
      renderer.particles.burst(VIEW.width / 2, VIEW.height * 0.42, 26,
        ['#ff5d47', '#ffb03a', '#fff3d6'], 300, 6, 0.7);
    }
    if (event.type === 'finish') {
      resultsAt = race.time;
      if (event.position === 1 && !confettiDone) {
        renderer.particles.confetti();
        confettiDone = true;
      }
    }
  }
  race.events.length = 0;
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    sound.unlock();
    if (screen === 'title') {
      for (const button of TITLE_BUTTONS) {
        if (click.x >= button.x && click.x <= button.x + button.w
          && click.y >= button.y && click.y <= button.y + button.h) {
          if (button.id.startsWith('circuit')) selection.circuit = Number(button.id.slice(-1));
          else if (button.id.startsWith('diff')) selection.difficulty = Number(button.id.slice(-1));
          else if (button.id === 'start') startRace();
        }
      }
    } else if (screen === 'results' && race.time - resultsAt > 0.8) {
      startRace();
    }
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleClicks();

  if (input.down('KeyM')) {
    if (!frame.muteHeld) { sound.unlock(); sound.toggleMute(); }
    frame.muteHeld = true;
  } else frame.muteHeld = false;

  if (screen === 'title') {
    if (input.down('Enter')) { sound.unlock(); startRace(); }
    if (input.down('ArrowLeft', 'KeyA')) selection.circuit = 0;
    if (input.down('ArrowRight', 'KeyD')) selection.circuit = 1;
    race.time += dt; // idle animation clock for the backdrop grid
    renderer.draw(ctx, race, dt);
    drawTitle(ctx, race, selection, race.time);
    sound.music(dt, false);
    return;
  }

  if (input.down('KeyP', 'Escape')) {
    if (!frame.pauseHeld && screen === 'race') paused = !paused;
    frame.pauseHeld = true;
  } else frame.pauseHeld = false;
  if (input.down('KeyT') && screen === 'results') {
    screen = 'title';
    race = new Race({ circuit: selection.circuit, difficulty: 1, seed });
    return;
  }
  if (input.down('Enter') && screen === 'results' && race.time - resultsAt > 0.8) {
    startRace();
    return;
  }
  if (input.down('KeyR') && screen === 'race') {
    if (!frame.restartHeld) startRace();
    frame.restartHeld = true;
  } else frame.restartHeld = false;

  if (!paused && !shot) {
    accumulator += dt;
    while (accumulator >= STEP) {
      const sample = input.sample(STEP);
      if (screen === 'results') {
        // Karts keep cruising behind the podium.
        race.step(STEP, { steer: 0, accel: true, brake: false, drift: false, useItem: false });
      } else {
        race.step(STEP, sample);
      }
      accumulator -= STEP;
    }
    handleEvents();
    if (race.phase === 'finished' && screen === 'race' && race.time - resultsAt > 1.6) {
      screen = 'results';
    }
  }

  renderer.draw(ctx, race, paused ? 0 : dt);
  if (screen === 'race') drawHud(ctx, race);
  else drawResults(ctx, race, race.time);
  if (paused) {
    ctx.fillStyle = 'rgba(10,8,36,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('P resume · R restart', VIEW.width / 2, VIEW.height / 2 + 52);
  }
  sound.engine(race.player.speed / 9200, screen === 'race' && !paused);
  sound.music(dt, screen === 'race');
}

requestAnimationFrame(frame);
void CIRCUITS;
