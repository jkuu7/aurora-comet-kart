// The item economy. Item boxes feed a position-weighted roulette: leaders
// draw defence (peels, shields), the back of the pack draws comebacks
// (stars, shells, boosts). That spread is what keeps 3 laps alive.

import { rngWeighted } from './random.js';

// Weights by race position band: [1st, 2nd–3rd, 4th–6th, 7th–8th].
const TABLE = {
  boost: [10, 26, 34, 30],
  shell: [6, 24, 26, 18],
  star: [0, 2, 10, 26],
  shield: [34, 22, 12, 6],
  peel: [50, 26, 18, 20],
};

function band(position) {
  if (position <= 1) return 0;
  if (position <= 3) return 1;
  if (position <= 6) return 2;
  return 3;
}

/** Roll one item for a racer currently in `position` (1-based). */
export function rollItem(rng, position) {
  const b = band(position);
  return rngWeighted(rng, Object.keys(TABLE).map((kind) => [kind, TABLE[kind][b]]));
}

/** How long each timed item lasts, in seconds (0 = instant). */
export const ITEM_DURATION = { boost: 1.6, shell: 0, star: 6.5, shield: 9, peel: 0 };

export const ITEM_BLURB = {
  boost: 'a comet kick of speed',
  shell: 'homes to the kart ahead — one spin',
  star: 'invincible, faster, and rude about it',
  shield: 'eats one shell or peel for you',
  peel: 'dropped behind you, patiently',
};
