// Seeded randomness: one mulberry32 stream per match, so a ?seed= value replays the
// same AI decisions and screenshot scenes come out identical on every run.
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const Rng = {
  stream: mulberry32(1),
  reseed(seed) { this.stream = mulberry32(seed); },
  next() { return this.stream(); },
  range(lo, hi) { return lo + this.stream() * (hi - lo); },
  pick(items) { return items[Math.floor(this.stream() * items.length)]; },
  chance(p) { return this.stream() < p; },
};
