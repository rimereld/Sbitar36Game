// Things to do in Dar Lbida besides work. Each day offers the hospital shift plus a few errands;
// the player does them in any order, or not at all. Pure data + pure functions (unit-tested).
import { mulberry32 } from '../core/rng.js';

export const ERRANDS = {
  haircut:   { place: 'salon', title: 'Get a haircut at Salon Najat', why: 'The inspector notices details.', service: 'cut', fx: { rep: 2 } },
  gift:      { place: 'mall', title: 'Buy a birthday gift for nurse Khadija', why: 'Gift shops are in Dar Lbida Mall.', tag: 'gift', fx: { trust: { khadija: 2 }, rep: 1 } },
  coffee:    { place: 'cafe', title: 'Meet Reda for coffee at Café La Corniche', why: 'He wants to thank you properly.', service: 'meet', fx: { trust: { reda: 2 } } },
  groceries: { place: 'market', title: 'Buy groceries at Marché Express', why: 'The fridge at home is empty.', tag: 'groceries', fx: {} },
  medicine:  { place: 'mall', title: 'Pick up Hajj Abdellah’s medicine', why: 'The mall pharmacy has his prescription ready.', tag: 'medicine', fx: { rep: 1, trust: { abdellah: 1 } } },
  shirt:     { place: 'mall', title: 'Buy a smart shirt for the inspection', why: 'Atlas Mode has a sale on.', tag: 'smart', fx: { rep: 1 } },
};
// hand-picked errands for the story days, random ones afterwards
const STORY = { 1: ['groceries', 'coffee'], 2: ['gift'], 3: ['medicine'], 4: ['coffee', 'groceries'], 5: ['haircut', 'shirt'] };

export function errandsFor(day, seed = 36) {
  const ids = STORY[day] || (() => { const rng = mulberry32(seed * 77 + day), pool = Object.keys(ERRANDS), out = []; while (out.length < 2) { const k = pool[Math.floor(rng() * pool.length)]; if (!out.includes(k)) out.push(k); } return out; })();
  return ids.map(id => ({ id, ...ERRANDS[id], done: false }));
}

/** Buying an item completes every open errand that wants its tag. Returns the errands it completed. */
export function completeByTag(errands, tags) {
  const done = [];
  for (const e of errands) if (!e.done && e.tag && tags.includes(e.tag)) { e.done = true; done.push(e); }
  return done;
}
export function completeByService(errands, place, service) {
  const done = [];
  for (const e of errands) if (!e.done && e.place === place && e.service === service) { e.done = true; done.push(e); }
  return done;
}
