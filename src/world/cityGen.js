// Procedural city layout (pure data). A grid of avenues on a coastal strip:
// the last avenue is the Corniche, with the beach and the Atlantic beyond it.
import { mulberry32 } from '../core/rng.js';

export const N = 6;          // blocks per side
export const BLOCK = 64;     // block size (m)
export const ROAD = 16;      // road width (m)
export const P = BLOCK + ROAD;
export const SIZE = N * P;   // road centre lines at 0, P, 2P … SIZE
export const LANE = 3.6;     // lane offset from road centre (drive on the right)

export const roadC = i => i * P;
/** Block (i,j) spans between road i and i+1 in x, j and j+1 in z. */
export const blockRect = (i, j) => ({ x0: roadC(i) + ROAD / 2, x1: roadC(i + 1) - ROAD / 2, z0: roadC(j) + ROAD / 2, z1: roadC(j + 1) - ROAD / 2 });

export const HOME_BLOCK = [0, 0];
export const HOSPITAL_BLOCK = [4, 3];
export const PARK_BLOCKS = [[2, 2], [1, 4], [4, 0]];
export const MALL_BLOCK = [3, 1];
// shop-front places: block and which side of it faces the street
export const SHOPS = [
  { id: 'salon', name: 'Salon Najat', sub: 'Coiffure · حلاقة', block: [1, 0], color: '#ff7eb6' },
  { id: 'cafe', name: 'Café La Corniche', sub: 'Café · Pâtisserie', block: [2, 5], color: '#ffb057' },
  { id: 'market', name: 'Marché Express', sub: 'Supermarché · سوق', block: [0, 2], color: '#e8443a' },
];

export function generateCity(seed = 36) {
  const rng = mulberry32(seed);
  const buildings = [], palms = [], colliders = [], lamps = [];
  const isPark = (i, j) => PARK_BLOCKS.some(([a, b]) => a === i && b === j);
  const PALETTE = [0xf4efe6, 0xefe6d6, 0xe9dcc4, 0xf6f1ea, 0xd9c2a3, 0xe5b99a, 0xcfd9d6, 0xf0e2cf];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const r = blockRect(i, j);
    if (i === HOSPITAL_BLOCK[0] && j === HOSPITAL_BLOCK[1]) continue; // hospital built separately
    if (i === MALL_BLOCK[0] && j === MALL_BLOCK[1]) continue;         // the mall too
    if (isPark(i, j)) {
      for (let k = 0; k < 9; k++) palms.push({ x: r.x0 + 6 + rng() * (BLOCK - 12), z: r.z0 + 6 + rng() * (BLOCK - 12), h: 7 + rng() * 5 });
      continue;
    }
    const home = i === HOME_BLOCK[0] && j === HOME_BLOCK[1];
    const cx = (i + 0.5) / N - 0.5, cz = (j + 0.5) / N - 0.5, downtown = 1 - Math.min(1, Math.hypot(cx, cz) * 1.8);
    // 2×2 lots per block
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const lx0 = r.x0 + a * BLOCK / 2 + 3, lz0 = r.z0 + b * BLOCK / 2 + 3, ls = BLOCK / 2 - 6;
      const w = ls * (0.7 + rng() * 0.3), d = ls * (0.7 + rng() * 0.3);
      const h = home && a === 0 && b === 0 ? 7 : 6 + rng() * 10 + downtown * (18 + rng() * 30);
      const x0 = lx0 + (a ? ls - w : 0), z0 = lz0 + (b ? ls - d : 0);
      const bld = { x0, x1: x0 + w, z0, z1: z0 + d, h, color: PALETTE[Math.floor(rng() * PALETTE.length)], arches: rng() < 0.5, awning: rng() < 0.35 ? [0x1f9e93, 0xd8432f, 0x2b5d8a, 0xf0ad4e][Math.floor(rng() * 4)] : 0 };
      buildings.push(bld); colliders.push({ x0, x1: x0 + w, z0, z1: z0 + d });
    }
  }
  // palms + lamps along the Corniche (last avenue, beach side) and the central boulevard
  for (let x = 6; x < SIZE; x += 14) { palms.push({ x, z: SIZE + ROAD / 2 + 3, h: 9 + rng() * 3 }); lamps.push({ x: x + 7, z: SIZE + ROAD / 2 + 1.2 }); }
  for (let z = 10; z < SIZE; z += 18) palms.push({ x: roadC(3) + (z % 36 < 18 ? -ROAD / 2 - 2 : ROAD / 2 + 2), z, h: 8 + rng() * 2 });

  // street furniture: trees in kerbside pits, benches facing the road, bins — every non-park block
  const trees = [], benches = [], bins = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (isPark(i, j) || (i === HOSPITAL_BLOCK[0] && j === HOSPITAL_BLOCK[1])) continue;
    const r = blockRect(i, j);
    const isMall = i === MALL_BLOCK[0] && j === MALL_BLOCK[1];
    // four sides: start point, direction along the side, outward normal
    for (const [sx, sz, dx, dz, nx, nz] of [[r.x0, r.z0, 1, 0, 0, -1], [r.x0, r.z1, 1, 0, 0, 1], [r.x0, r.z0, 0, 1, -1, 0], [r.x1, r.z0, 0, 1, 1, 0]]) {
      for (let t = 9 + rng() * 3; t < BLOCK - 8; t += 9 + rng() * 4) {
        const x = sx + dx * t - nx * 0.75, z = sz + dz * t - nz * 0.75, roll = rng();
        if (i === HOME_BLOCK[0] && j === HOME_BLOCK[1] && nx === 1 && Math.abs(z - (r.z0 + 10)) < 6) continue; // keep the front door clear
        if (isMall && nz === 1) continue; // car park entrance
        if (roll < 0.62) { const h = 4.5 + rng() * 2.5; trees.push({ x, z, h, s: 0.8 + rng() * 0.5 }); colliders.push({ x0: x - 0.25, x1: x + 0.25, z0: z - 0.25, z1: z + 0.25, tree: true }); }
        else if (roll < 0.78) benches.push({ x: sx + dx * t - nx * 2.6, z: sz + dz * t - nz * 2.6, yaw: Math.atan2(nx, nz) });
        else bins.push({ x, z });
      }
    }
  }
  // Dar Lbida Mall: one big building with its car park on the south side
  const mr = blockRect(...MALL_BLOCK);
  const mall = { x0: mr.x0 + 5, x1: mr.x1 - 5, z0: mr.z0 + 5, z1: mr.z1 - 20, h: 17 };
  colliders.push({ x0: mall.x0, x1: mall.x1, z0: mall.z0, z1: mall.z1 });
  const places = [{ id: 'mall', name: 'Dar Lbida Mall', sub: 'Shopping · Food court', color: '#c08cff', x: (mall.x0 + mall.x1) / 2, z: mall.z1 + 2, park: { x: (mall.x0 + mall.x1) / 2 - 14, z: mall.z1 + 9 } }];
  // shops on the street side (+z face) of the southernmost building of their block
  for (const sh of SHOPS) {
    const r = blockRect(...sh.block);
    const b = buildings.filter(b => b.x0 >= r.x0 && b.x1 <= r.x1 && b.z0 >= r.z0 && b.z1 <= r.z1).sort((a, c) => c.z1 - a.z1)[0];
    const x = (b.x0 + Math.min(b.x1, b.x0 + 14)) / 2;
    b.shopFront = sh.id;
    places.push({ ...sh, x, z: b.z1 + 1.4, face: { x, z: b.z1, w: Math.min(12, b.x1 - b.x0 - 1) }, park: { x, z: r.z1 + 2.4 } });
  }
  // keep shop doorways clear of street trees
  const clear = t => places.some(p => Math.abs(t.x - p.x) < 4 && Math.abs(t.z - p.z) < 4);
  for (let k = trees.length - 1; k >= 0; k--) if (clear(trees[k])) trees.splice(k, 1);
  for (let k = colliders.length - 1; k >= 0; k--) if (colliders[k].tree && clear({ x: (colliders[k].x0 + colliders[k].x1) / 2, z: (colliders[k].z0 + colliders[k].z1) / 2 })) colliders.splice(k, 1);

  const hb = blockRect(...HOSPITAL_BLOCK);
  const hospital = {
    rect: hb,
    tower: { x0: hb.x0 + 14, x1: hb.x1 - 4, z0: hb.z0 + 4, z1: hb.z0 + 30, h: 34 },
    wing: { x0: hb.x0 + 4, x1: hb.x1 - 4, z0: hb.z0 + 30, z1: hb.z1 - 12, h: 9 },
    // entrance faces the avenue on the +z side of the block
    entrance: { x: (hb.x0 + hb.x1) / 2, z: hb.z1 - 12 + 3.2 }, // door of the entrance pavilion (3.2 m in front of the wing)
    parking: { x: (hb.x0 + hb.x1) / 2 - 12, z: hb.z1 - 5 }
  };
  colliders.push(hospital.tower, hospital.wing, { x0: hospital.entrance.x - 6.5, x1: hospital.entrance.x + 6.5, z0: hb.z1 - 12, z1: hb.z1 - 12 + 3.2 });
  const hr = blockRect(...HOME_BLOCK);
  const home = { car: { x: hr.x1 + ROAD / 2 - LANE, z: hr.z0 + 10, heading: 0 }, door: { x: hr.x1 - 3, z: hr.z0 + 10 } };
  return { buildings, palms, lamps, colliders, hospital, home, trees, benches, bins, mall, places };
}

// ---- road graph (intersections) for GPS
export const nodeKey = (i, j) => i + ',' + j;
export function nearestNode(x, z) {
  const c = v => Math.max(0, Math.min(N, Math.round(v / P)));
  return [c(x), c(z)];
}
/** Shortest path on the grid by BFS: list of [i,j] intersections. */
export function route(from, to) {
  const q = [from], prev = { [nodeKey(...from)]: null };
  while (q.length) {
    const [i, j] = q.shift();
    if (i === to[0] && j === to[1]) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, k = nodeKey(a, b);
      if (a < 0 || b < 0 || a > N || b > N || k in prev) continue;
      prev[k] = [i, j]; q.push([a, b]);
    }
  }
  const path = []; let cur = to;
  while (cur) { path.unshift(cur); cur = prev[nodeKey(...cur)]; }
  return path[0][0] === from[0] && path[0][1] === from[1] ? path : [];
}
/** Is a point on a road surface (not inside a block)? */
export function onRoad(x, z) {
  const mx = ((x % P) + P) % P, mz = ((z % P) + P) % P;
  return mx < ROAD / 2 || mx > P - ROAD / 2 || mz < ROAD / 2 || mz > P - ROAD / 2;
}
