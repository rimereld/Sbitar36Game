// Inventory items. `sheet` is the cell in the AI-generated item sheet (3×3 grid, left→right, top→bottom).
export const ITEMS = {
  stethoscope: { emoji: '🩺', name: 'Stethoscope', sheet: 0, kit: true, desc: 'Your own, with your initials engraved on the chest piece. Listen to hearts and lungs.', use: 'Listen' },
  gloves: { emoji: '🧤', name: 'Nitrile gloves', sheet: 1, kit: true, desc: 'A box of single-use gloves. Change them between every patient.', use: null },
  mask: { emoji: '😷', name: 'Surgical mask', sheet: 2, kit: true, desc: 'Protects patients from you, and you from them.', use: null },
  bp: { emoji: '🩸', name: 'Blood pressure monitor', sheet: 3, kit: true, desc: 'Automatic cuff. Normal adult blood pressure is around 120/80 mmHg.', use: 'Check yourself' },
  thermo: { emoji: '🌡', name: 'Thermometer', sheet: 4, kit: true, desc: 'Digital. A fever starts at 38 °C.', use: 'Check yourself' },
  badge: { emoji: '🪪', name: 'Hospital ID badge', sheet: 5, kit: true, desc: 'Sbitar 36 · Resident. Opens the staff doors.', use: null },
  bag: { emoji: '💼', name: 'Medical bag', sheet: 6, kit: true, desc: 'Everything above fits in here, plus snacks for long shifts.', use: null },
  notebook: { emoji: '📓', name: 'Notebook', sheet: 7, kit: true, desc: 'Your notes from the faculty and from Khadija.', use: 'Read' },
  water: { emoji: '💧', name: 'Water bottle', sheet: 8, kit: true, desc: 'Stay hydrated: surgeons forget to drink.', use: 'Drink' },
};
export const KIT = Object.keys(ITEMS).filter(k => ITEMS[k].kit);
export const NOTES = [
  'Direct pressure stops most external bleeding. Don’t lift the gauze to check.',
  'McBurney’s point: one third of the way from the hip bone to the navel.',
  'Large embedded objects stay in until theatre: they may be plugging a vessel.',
  'CPR: 100 to 120 pushes a minute, 5 to 6 cm deep, let the chest come back up.',
  'Clean a wound from the edge outward, never back toward the cut.',
];
