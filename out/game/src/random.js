// Deterministic seeded randomness. The whole race — rival temperaments, item
// roulette, dressing placement — draws from one seeded stream, so a seed
// always replays the same race and every screenshot scene is reproducible.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function rngRange(rng, low, high) {
  return low + rng() * (high - low);
}

export function rngPick(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** Weighted pick from [[value, weight], ...]; weights need not sum to 1. */
export function rngWeighted(rng, pairs) {
  let total = 0;
  for (const [, weight] of pairs) total += weight;
  let roll = rng() * total;
  for (const [value, weight] of pairs) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return pairs[pairs.length - 1][0];
}
