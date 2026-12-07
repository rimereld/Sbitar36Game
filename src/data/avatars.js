export const AVATARS = [
  { id: 'imane', role: 'General surgery resident', quote: '“My hands don’t shake. My heart does, a little.”', stats: { precision: 88, driving: 55, composure: 70, renown: 40 }, name: 'Dr. Imane Alaoui', art: 'avatar-imane', car: 0x1fa39a, perk: 'Steady hands: guide lines are 20% wider', mods: { tol: 1.2 } },
  { id: 'hamza', role: 'Emergency medicine resident', quote: '“Ten minutes can be a life. I get there in five.”', stats: { precision: 62, driving: 92, composure: 64, renown: 45 }, name: 'Dr. Hamza Bennani', art: 'avatar-hamza', car: 0xd8432f, perk: 'Street racer: car top speed +12%', mods: { speed: 1.12 } },
  { id: 'nora', role: 'Trauma surgery resident', quote: '“Panic is contagious. So is calm.”', stats: { precision: 70, driving: 58, composure: 92, renown: 42 }, name: 'Dr. Nora Chraibi', art: 'avatar-nora', car: 0xf2c14e, perk: 'Ice cold: patients bleed 15% slower', mods: { bleed: 0.85 } },
  { id: 'mehdi', role: 'Senior surgeon, back from Paris', quote: '“I trained in Paris. I came home for Sbitar 36.”', stats: { precision: 74, driving: 60, composure: 76, renown: 85 }, name: 'Dr. Mehdi Tazi', art: 'avatar-mehdi', car: 0x2b3a67, perk: 'Veteran: starts with +20 reputation', mods: { rep: 20 } }
];
export const avatarById = id => AVATARS.find(a => a.id === id) || AVATARS[0];
