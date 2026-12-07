// Career rules: pure functions, unit-tested. All times are minutes since midnight.
import { mulberry32, pick } from './rng.js';

export const SHIFT_START = 8 * 60;
export const DRIVE_START = 7 * 60 + 36;

export function newCareer(avatar) {
  return { avatar: avatar.id, day: 1, money: 600, inv: [], rep: 50 + (avatar.mods.rep || 0), flags: {}, trust: {}, best: {}, log: [], ending: null };
}
export const clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

/** Lateness penalty. Helping at a roadside emergency excuses being late. */
export function punctuality(arrival, excused = false) {
  const late = Math.max(0, Math.round(arrival - SHIFT_START));
  if (late === 0) return { late, rep: 2 };
  return { late, rep: excused ? 0 : -Math.min(10, Math.ceil(late / 2)) };
}

export function surgeryReward(pay, result) {
  if (!result.win) return { money: 0, rep: -8 };
  return { money: Math.round(pay * (0.6 + 0.2 * result.stars)), rep: result.stars * 2 + (result.err === 0 ? 2 : 0) };
}

export function rankFor(rep) {
  return rep >= 90 ? 'Chief resident' : rep >= 75 ? 'Senior surgeon' : rep >= 60 ? 'Surgeon' : rep >= 40 ? 'Resident' : 'Intern on probation';
}

/** Apply dialogue/story effects: { rep, money, flag, trust:{who:n} } */
export function applyEffects(c, fx = {}) {
  if (fx.rep) c.rep = Math.max(0, Math.min(100, c.rep + fx.rep));
  if (fx.money) c.money += fx.money;
  if (fx.flag) c.flags[fx.flag] = true;
  if (fx.trust) for (const [k, v] of Object.entries(fx.trust)) c.trust[k] = (c.trust[k] || 0) + v;
  return c;
}

const FIRST = ['Adam', 'Aya', 'Ilyas', 'Hiba', 'Anas', 'Meryem', 'Zakaria', 'Kenza', 'Othmane', 'Sara', 'Ayoub', 'Lina', 'Amine', 'Rim', 'Badr', 'Ghita'];
const STORIES = {
  arm: ['cut an arm on a broken window', 'slipped with a kitchen knife', 'fell off a scooter onto a broken bottle'],
  shard: ['fell through a glass table', 'crashed through a shop door', 'was hit by flying glass in a storm'],
  appx: ['has had sharp pain low on the right side since last night', 'has a fever and pain that moved to the lower right belly']
};
export function randomPatient(caseId, rng) {
  return { name: pick(rng, FIRST), age: 12 + Math.floor(rng() * 60), story: pick(rng, STORIES[caseId]) };
}

/** Missions for days after the story ends: 2–3 random cases, sometimes a complication. */
export function freePlayDay(day, seed = 36) {
  const rng = mulberry32(seed * 1000 + day);
  const pool = ['arm', 'shard', 'appx'], n = day >= 8 ? 3 : 2;
  const missions = Array.from({ length: n }, () => {
    const caseId = pick(rng, pool);
    const comp = rng() < 0.35 ? { bleed: 1.3, label: 'On blood thinners: bleeds faster' } : null;
    return { caseId, patient: randomPatient(caseId, rng), comp };
  });
  return { missions, roadside: rng() < 0.3 };
}

/** End of day: a shift you never showed up for costs reputation. */
export function dayEnd(c, shift) {
  const worked = shift.missions.some(m => m.result);
  const fx = { rep: 0 };
  if (!shift.arrival) fx.rep -= 8;
  else if (!worked) fx.rep -= 3;
  applyEffects(c, fx);
  return { missed: !shift.arrival, worked, rep: fx.rep };
}
