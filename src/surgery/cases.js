// Surgical case definitions: pure data. Rendering lives in surgeryRender.js,
// rules live in surgerySim.js.
import { circ, zig, add } from './geometry.js';

export const TOOLS = {
  gauze: { name: 'Gauze', s: 'Gauze' },
  swab: { name: 'Antiseptic swab', s: 'Swab' },
  scalpel: { name: 'Scalpel', s: 'Scalpel' },
  forceps: { name: 'Forceps', s: 'Forceps' },
  cautery: { name: 'Cautery pen', s: 'Cautery' },
  clamp: { name: 'Clamp', s: 'Clamp' },
  scissors: { name: 'Scissors', s: 'Scissors' },
  retractor: { name: 'Retractor', s: 'Retractor' },
  suture: { name: 'Needle & suture', s: 'Suture' },
  bandage: { name: 'Bandage', s: 'Bandage' }
};
export const TOOL_KEYS = Object.keys(TOOLS);
export const DISH = [0.91, 0.24];

// Appendectomy landmarks. McBurney's point: 1/3 of the way from the ASIS to the navel.
export const NAV = [0.14, 0.2], ASIS = [0.76, 0.8];
export const MB = [ASIS[0] + (NAV[0] - ASIS[0]) / 3, ASIS[1] + (NAV[1] - ASIS[1]) / 3];
const AXL = Math.hypot(NAV[0] - ASIS[0], NAV[1] - ASIS[1]);
export const AN = [(NAV[0] - ASIS[0]) / AXL, (NAV[1] - ASIS[1]) / AXL];
export const DN = [AN[1], -AN[0]]; // gridiron incision: perpendicular to spino-umbilical line
export const I1 = add(MB, DN, -0.13), I2 = add(MB, DN, 0.13);
export const AB = add(MB, DN, -0.04), AC = add(AB, DN, 0.06), CUT = add(AB, DN, 0.025);

export const CASES = {
  arm: {
    id: 'arm', name: 'Forearm laceration', lvl: 'Easy', area: 'Left forearm', skin: '#d9a27c', pay: 400,
    story: 'cut an arm on a broken window', brief: 'Deep, bleeding cut. Stop the bleeding, clean, stitch, dress.',
    bleed: [1.4, 0.25, 0.2, 0.1, 0],
    bleedPts: s => (s.done === 0 ? [[0.5, 0.49], [0.41, 0.508], [0.59, 0.474]] : []),
    steps: [
      { tool: 'gauze', type: 'hold', at: [0.5, 0.49], r: 0.14, dur: 3, text: 'Press gauze firmly on the wound and hold for 3 seconds.', fact: 'Firm, direct pressure is the fastest way to control most external bleeding. Keep pressing; lifting the gauze to check restarts the bleeding.' },
      { tool: 'swab', type: 'trace', path: () => circ(0.5, 0.49, 0.24, 0.16, 40), tol: 0.07, paint: 'iodine', text: 'Clean all the way around the wound with antiseptic.', fact: 'Clean from the wound edge outward, so germs on the skin are pushed away from the cut rather than into it.' },
      { tool: 'suture', type: 'trace', path: () => zig([0.35, 0.515], [0.65, 0.465], 10, 0.045), tol: 0.045, paint: 'suture', text: 'Stitch across the cut, following the zig-zag.', fact: 'Stitches hold the edges together so skin heals faster with a smaller scar. Gaping cuts are best closed within a few hours.' },
      { tool: 'bandage', type: 'trace', path: () => [[0.22, 0.53], [0.78, 0.45]], tol: 0.08, paint: 'bandage', text: 'Wrap a clean bandage over the stitches.', fact: 'A dressing keeps the wound clean. Fingers should stay pink and warm: a bandage that is too tight cuts off blood flow.' }
    ]
  },
  shard: {
    id: 'shard', name: 'Glass in the thigh', lvl: 'Medium', area: 'Right thigh', skin: '#c98f6b', pay: 700, obj: [0.5, 0.47],
    story: 'fell through a glass table', brief: 'A shard is stuck in the thigh. Outside hospital you never pull it out; in theatre you can, carefully.',
    bleed: [0.6, 0.6, 2.4, 0.3, 0],
    bleedPts: s => (s.done < 2 ? [[0.5, 0.52]] : s.done === 2 ? s.steps[2].pts.filter(p => !p.ok).map(p => [p.x, p.y]) : []),
    steps: [
      { tool: 'swab', type: 'trace', path: () => circ(0.5, 0.5, 0.22, 0.17, 40), tol: 0.07, paint: 'iodine', text: 'Clean around the shard with antiseptic.', fact: 'In first aid, a large embedded object is left in place and padded around: it may be plugging a bleeding vessel. Removal happens in theatre.' },
      { tool: 'forceps', type: 'drag', to: DISH, r: 0.07, maxV: 1, text: 'Grip the shard and pull it out slowly into the metal dish.', fact: 'Pull slowly, along the angle it went in. Yanking it out tears more tissue and vessels.' },
      { tool: 'cautery', type: 'multi', pts: [[0.46, 0.5], [0.545, 0.535], [0.5, 0.565]], r: 0.05, dur: 1.2, text: 'Seal the 3 bleeding vessels with the cautery pen.', fact: 'Electrocautery uses heat from an electric current to seal small bleeding vessels in seconds.' },
      { tool: 'suture', type: 'trace', path: () => zig([0.42, 0.52], [0.58, 0.52], 6, 0.04), tol: 0.045, paint: 'suture', text: 'Stitch the wound closed.', fact: 'Wounds from dirty glass are watched for infection: redness, heat, swelling or pus in the following days means see a doctor.' }
    ]
  },
  appx: {
    id: 'appx', name: 'Appendicitis', lvl: 'Hard', area: 'Lower right abdomen', skin: '#d6a07e', pay: 1200, obj: AC,
    story: 'has had sharp pain low on the right side since last night', brief: 'An inflamed appendix. Remove it before it bursts.',
    bleed: [0.45, 0.45, 0.9, 0.9, 0.8, 0.8, 0.35, 0],
    bleedPts: s => (s.done >= 2 && s.done < 6 ? [MB] : []),
    steps: [
      { tool: 'swab', type: 'trace', path: () => circ(MB[0], MB[1], 0.2, 0.16, 40), tol: 0.07, paint: 'iodine', text: "Paint antiseptic in a circle around McBurney's point.", fact: 'Surgical skin prep is applied from the incision site outward in widening circles, then left to dry.' },
      { tool: 'scalpel', type: 'trace', path: () => [I1, I2], tol: 0.03, paint: 'cut', text: 'Make the incision along the guide line. Stay on it!', fact: "McBurney's point lies one third of the way from the hip bone (ASIS) to the navel. Appendix pain often settles here." },
      { tool: 'retractor', type: 'multi', pts: [add(MB, AN, 0.075), add(MB, AN, -0.075)], r: 0.05, dur: 0.6, text: 'Hook both edges of the cut with the retractor.', fact: 'Retractors hold the wound open so the surgeon can see, without making the cut any longer.' },
      { tool: 'clamp', type: 'hold', at: AB, r: 0.05, dur: 2, text: 'Clamp the base of the inflamed appendix.', fact: 'The base is clamped and tied first, so nothing from the bowel leaks into the belly.' },
      { tool: 'scissors', type: 'trace', path: () => [add(CUT, AN, -0.045), add(CUT, AN, 0.045)], tol: 0.035, paint: 'snip', text: 'Cut the appendix free just above the clamp.', fact: 'Today most appendixes are removed by keyhole (laparoscopic) surgery through tiny cuts; the open method here shows the anatomy clearly.' },
      { tool: 'forceps', type: 'drag', to: DISH, r: 0.07, maxV: 1.3, text: 'Lift the appendix out gently into the dish.', fact: 'If an inflamed appendix bursts, infection spreads through the abdomen (peritonitis). That is why appendicitis is an emergency.' },
      { tool: 'suture', type: 'trace', path: () => zig(add(MB, DN, -0.11), add(MB, DN, 0.11), 12, 0.035), tol: 0.04, paint: 'suture', text: 'Close the incision with stitches.', fact: 'Surgeons close in layers (muscle, then fat, then skin) so the belly wall is strong again.' }
    ]
  }
};
