// Headless playtest: drives whole Grands Prix with the screenshot autopilot
// and asserts the race rules hold — grid, laps, items, spins, finish order,
// determinism. Run: node playtest.mjs
import { Race } from './game/src/race.js';
import { autopilot } from './game/src/shots.js';
import { STEP } from './game/src/config.js';

let failures = 0;
function check(name, condition, detail = '') {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

function runRace({ circuit = 0, difficulty = 0.90, seed = 20261222, maxSeconds = 420 } = {}) {
  const race = new Race({ circuit, difficulty, seed });
  const seen = { pickup: 0, itemReady: 0, miniTurbo: 0, shellFired: 0, spun: 0, lap: 0, finalLap: 0, padBoost: 0 };
  let steps = 0;
  while (race.phase !== 'finished' && steps < maxSeconds / STEP) {
    race.step(STEP, autopilot(race));
    for (const event of race.events) if (event.type in seen) seen[event.type] += 1;
    race.events.length = 0;
    steps += 1;
  }
  return { race, seen, seconds: steps * STEP };
}

const { race, seen, seconds } = runRace();
check('race finishes', race.phase === 'finished', `${seconds.toFixed(1)}s sim`);
check('player crosses first on cruise', race.player.position === 1,
  `position ${race.player.position}`);
check('three laps counted', race.player.lap === 3 && seen.finalLap === 1);
check('item boxes feed the player', seen.pickup >= 3 && seen.itemReady >= 3,
  `${seen.pickup} pickups`);
check('drift mini-turbos fire', seen.miniTurbo >= 2, `${seen.miniTurbo} turbos`);
check('boost pads work', seen.padBoost >= 1, `${seen.padBoost} pads`);
check('all 8 racers classified', race.results().length === 8);
check('best lap recorded', race.player.bestLap > 12 && race.player.bestLap < 60,
  `${race.player.bestLap.toFixed(1)}s`);
check('race length sane', seconds > 45 && seconds < 180, `${seconds.toFixed(1)}s`);

const lagoon = runRace({ circuit: 1, seed: 777 });
check('lagoon circuit finishes', lagoon.race.phase === 'finished',
  `player P${lagoon.race.player.position}`);

const grand = runRace({ difficulty: 1.0, seed: 4242 });
check('grand prix finishes', grand.race.phase === 'finished',
  `player P${grand.race.player.position} in ${grand.seconds.toFixed(1)}s`);

// Determinism: same seed, same race, byte for byte.
const a = runRace({ seed: 99 });
const b = runRace({ seed: 99 });
check('deterministic replay',
  a.race.player.finishTime === b.race.player.finishTime
  && a.race.standings.map((r) => r.def.name).join() === b.race.standings.map((r) => r.def.name).join());

// A shell spins its victim exactly once and a shield eats one hit.
const duel = new Race({ circuit: 0, difficulty: 0.90, seed: 5 });
duel.phase = 'racing';
const victim = duel.racers[0];
duel.hitKart(victim, 'shell');
const spinEnd = victim.spinUntil;
duel.hitKart(victim, 'shell');
check('spin is exactly once', victim.spinUntil === spinEnd && spinEnd > duel.time);
const shielded = duel.racers[1];
shielded.shieldUntil = duel.time + 5;
duel.hitKart(shielded, 'shell');
check('shield eats one hit', shielded.spinUntil === 0 && shielded.shieldUntil === 0);

console.log(failures === 0 ? '\nAll playtest checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
