// Health, armor and "heat" (how much attention your driving draws) for the open-world HUD.
// Pure state + rules, no DOM, so it can be unit tested. One vitals object lives on each day's shift.

export const MAX_HEAT = 5;
const ARMOR_SHARE = 0.7;      // armor soaks this share of every hit until it runs out
const REGEN_DELAY = 6;        // seconds without damage before health starts to come back
const REGEN_RATE = 2;         // health per second while regenerating (on foot only)
const REGEN_CAP = 70;         // natural regeneration stops here; the rest needs rest or treatment
const COOL_DELAY = 12;        // seconds with no offence before heat starts to fall
const COOL_RATE = 1 / 8;      // stars lost per second while cooling
const SPEED_LIMIT = 90;       // km/h; above it heat builds slowly
const SPEED_HEAT = 0.12;      // stars per second while over the limit

export function newVitals() {
  return { health: 100, armor: 100, heat: 0, calm: 0, hurtT: 99, rising: 0 };
}

/** Apply damage. Armor takes its share first; returns true if health reached 0. */
export function damage(v, amount) {
  if (amount <= 0) return false;
  const soak = Math.min(v.armor, amount * ARMOR_SHARE);
  v.armor -= soak;
  v.health = Math.max(0, v.health - (amount - soak));
  v.hurtT = 0;
  return v.health <= 0;
}

/** Raise the heat meter (in stars, may be fractional). Resets the cool-down. */
export function addHeat(v, stars) {
  if (stars <= 0) return;
  v.heat = Math.min(MAX_HEAT, v.heat + stars);
  v.calm = 0; v.rising = 1.2;
}

/** Whole stars shown on the meter. A star lights as soon as it is half earned. */
export const starsLit = v => Math.min(MAX_HEAT, Math.floor(v.heat + 0.5));

/**
 * Advance timers. ctx: { speedKmh, inCar }.
 * Speeding builds heat; staying clean lets it cool. Health comes back slowly on foot.
 */
export function tickVitals(v, dt, ctx = {}) {
  const speeding = ctx.inCar && (ctx.speedKmh || 0) > SPEED_LIMIT;
  if (speeding) { v.heat = Math.min(MAX_HEAT, v.heat + SPEED_HEAT * dt); v.calm = 0; }
  else {
    v.calm += dt;
    if (v.calm > COOL_DELAY) v.heat = Math.max(0, v.heat - COOL_RATE * dt);
  }
  v.rising = Math.max(0, v.rising - dt);
  v.hurtT += dt;
  if (!ctx.inCar && v.hurtT > REGEN_DELAY && v.health < REGEN_CAP) v.health = Math.min(REGEN_CAP, v.health + REGEN_RATE * dt);
}

/** True while the heat is falling (stars blink). */
export const cooling = v => v.heat > 0 && v.calm > COOL_DELAY;
