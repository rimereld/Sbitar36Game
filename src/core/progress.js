// Career progression: XP and levels, medical knowledge, fitness, missions completed. Pure functions.
export const levelFor = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
export const xpFor = lvl => (lvl - 1) ** 2 * 100;
/** Fraction of the way to the next level (0..1). */
export function levelProgress(xp) { const l = levelFor(xp), a = xpFor(l), b = xpFor(l + 1); return (xp - a) / (b - a); }
export const TITLES = ['Intern', 'Junior resident', 'Resident', 'Senior resident', 'Chief resident', 'Attending surgeon', 'Head of department'];
export const titleFor = lvl => TITLES[Math.min(TITLES.length - 1, Math.floor((lvl - 1) / 2))];

/** Apply a reward. Returns { levelUp, level } so the UI can celebrate. */
export function grant(c, r = {}) {
  c.xp ||= 0; c.knowledge ||= 0; c.fitness ??= 50;
  const before = levelFor(c.xp);
  c.xp += r.xp || 0;
  if (r.rep) c.rep = Math.max(0, Math.min(100, c.rep + r.rep));
  if (r.money) c.money += r.money;
  if (r.knowledge) c.knowledge = Math.min(100, c.knowledge + r.knowledge);
  if (r.fitness) c.fitness = Math.max(0, Math.min(100, c.fitness + r.fitness));
  const level = levelFor(c.xp);
  return { levelUp: level > before, level };
}
