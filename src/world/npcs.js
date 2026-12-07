// City life. Traffic follows lanes, turns at junctions and obeys the lights.
// Pedestrians are driven by a behaviour tree: walk the block, wait for the green man,
// cross at the zebra, get out of the way of cars, react to the horn.
import * as THREE from 'three';
import { N, ROAD, LANE, roadC, blockRect } from './cityGen.js';
import { Character, randomLook, randomPerson } from './character.js';
import { CarFleet, spinWheels } from './vehicles.js';
import { canGo, canWalk } from './trafficLights.js';
import { selector, sequence, cond, act, R, S } from '../ai/bt.js';
import { mulberry32 } from '../core/rng.js';

const CAR_COLORS = [0xf2f2f2, 0x1b1b1b, 0xb0b8c0, 0xd8432f, 0x2b5d8a, 0xe8c547, 0x1f9e93, 0x6b2b3b];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // +x, +z, -x, -z
const axisOf = d => (d % 2 === 0 ? 'x' : 'z');
const right = d => [-DIRS[d][1], DIRS[d][0]];
const STOP = ROAD / 2 + 4; // stop line distance from the junction centre (before the zebra)

/** Lane geometry (pure): entry point before node (i,j) travelling d, exit point after it travelling d. */
export function laneEntry(i, j, d) { const f = DIRS[d], r = right(d); return [roadC(i) - f[0] * STOP + r[0] * LANE, roadC(j) - f[1] * STOP + r[1] * LANE]; }
export function laneExit(i, j, d) { const f = DIRS[d], r = right(d); return [roadC(i) + f[0] * STOP + r[0] * LANE, roadC(j) + f[1] * STOP + r[1] * LANE]; }
const inGrid = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;

function bezier(p0, c, p1, t) { const u = 1 - t; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]; }
function makeSeg(kind, p0, p1, c, meta) {
  let len = 0;
  if (c) { let prev = p0; for (let k = 1; k <= 12; k++) { const p = bezier(p0, c, p1, k / 12); len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; } }
  else len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  return { kind, p0, p1, c, len, ...meta };
}
function segAt(seg, s) {
  const t = Math.min(1, Math.max(0, s / seg.len));
  if (!seg.c) return { x: seg.p0[0] + (seg.p1[0] - seg.p0[0]) * t, z: seg.p0[1] + (seg.p1[1] - seg.p0[1]) * t, h: Math.atan2(seg.p1[0] - seg.p0[0], seg.p1[1] - seg.p0[1]) };
  const a = bezier(seg.p0, seg.c, seg.p1, t), b = bezier(seg.p0, seg.c, seg.p1, Math.min(1, t + 0.02)), a2 = t >= 0.98 ? bezier(seg.p0, seg.c, seg.p1, 0.98) : a;
  return { x: a[0], z: a[1], h: t >= 0.98 ? Math.atan2(a[0] - a2[0], a[1] - a2[1]) : Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

export class Traffic {
  constructor(scene, count = 30, seed = 7) {
    const rng = this.rng = mulberry32(seed);
    this.cars = []; this.fleet = new CarFleet(scene, count);
    for (let k = 0; k < count; k++) {
      let i, j, d;
      do { i = Math.floor(rng() * (N + 1)); j = Math.floor(rng() * (N + 1)); d = Math.floor(rng() * 4); } while (!inGrid(i + DIRS[d][0], j + DIRS[d][1]));
      const taxi = rng() < 0.3; // Casablanca's red petits taxis
      const m = this.fleet.add(taxi ? 0xc8211f : CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)], rng() < 0.15 ? 'van' : 'sedan');
      const car = { mesh: m, v: 0, max: 10 + rng() * 5, x: 0, z: 0, h: 0, wait: 0 };
      this.roadSeg(car, i, j, d); car.s = rng() * car.seg.len;
      this.cars.push(car);
    }
  }
  /** Road segment from node (i,j) to the next node in direction d. */
  roadSeg(car, i, j, d) { const ni = i + DIRS[d][0], nj = j + DIRS[d][1]; car.seg = makeSeg('road', laneExit(i, j, d), laneEntry(ni, nj, d), null, { to: [ni, nj], d }); car.s = 0; }
  /** Pick straight / right / left at node and build the crossing curve. */
  crossSeg(car) {
    const [i, j] = car.seg.to, d = car.seg.d, rnd = this.rng();
    const opts = [[d, 0.6], [(d + 1) % 4, 0.25], [(d + 3) % 4, 0.15]].filter(([nd]) => inGrid(i + DIRS[nd][0], j + DIRS[nd][1]));
    let pickD = opts[0][0], acc = 0, tot = opts.reduce((a, o) => a + o[1], 0);
    for (const [nd, w] of opts) { acc += w / tot; if (rnd <= acc) { pickD = nd; break; } }
    const p0 = laneEntry(i, j, d), p1 = laneExit(i, j, pickD);
    const c = pickD === d ? null : (DIRS[d][0] !== 0 ? [p1[0], p0[1]] : [p0[0], p1[1]]);
    car.seg = makeSeg('cross', p0, p1, c, { node: [i, j], d: pickD }); car.s = 0;
  }
  /** obstacles: [{x,z,gap?}] the player car, the player on foot, ambulance, pedestrians crossing. */
  update(dt, obstacles, t) {
    for (const car of this.cars) {
      const f = [Math.sin(car.h), Math.cos(car.h)];
      let limit = car.max;
      const brakeFor = (ox, oz, gap) => {
        const dx = ox - car.x, dz = oz - car.z, ahead = dx * f[0] + dz * f[1], side = Math.abs(dx * f[1] - dz * f[0]);
        if (ahead > 0 && ahead < gap + 8 && side < 2.3) limit = Math.min(limit, Math.max(0, (ahead - gap * 0.55) * 1.2));
      };
      for (const o of obstacles) brakeFor(o.x, o.z, o.gap || 9);
      for (const o of this.cars) if (o !== car) brakeFor(o.x, o.z, 8);
      // red light: stop at the line
      if (car.seg.kind === 'road') {
        const left = car.seg.len - car.s, [ni, nj] = car.seg.to;
        if (!canGo(ni, nj, axisOf(car.seg.d), t) && left < 30) limit = Math.min(limit, Math.max(0, left - 0.5) * 0.9);
      }
      if (limit < 0.3 && car.v < 0.5) car.wait += dt; else car.wait = 0;
      if (car.wait > 6 && car.seg.kind === 'cross') limit = 4; // never deadlock inside a junction
      const a = limit > car.v ? 3.5 : -9;
      car.v = Math.max(0, Math.min(limit > car.v ? limit : car.v, car.v + a * dt));
      if (limit < car.v) car.v = Math.max(limit, car.v - 9 * dt);
      car.s += car.v * dt;
      if (car.s >= car.seg.len) {
        const over = car.s - car.seg.len;
        if (car.seg.kind === 'road') this.crossSeg(car); else this.roadSeg(car, car.seg.node[0], car.seg.node[1], car.seg.d);
        car.s = over;
      }
      const p = segAt(car.seg, car.s);
      car.x = p.x; car.z = p.z; car.h = p.h;
      const g = car.mesh.group; g.position.set(p.x, 0, p.z); g.rotation.y = p.h;
      spinWheels(car.mesh.wheels, car.v, dt);
    }
    this.fleet.update();
  }
  honkedAt(x, z) { for (const c of this.cars) if (Math.hypot(c.x - x, c.z - z) < 14) c.wait = 0; }
}

// ---------------------------------------------------------------- pedestrians
const cornerPos = (i, j, cx, cz) => { const r = blockRect(i, j); return [cx ? r.x1 - 1.5 : r.x0 + 1.5, cz ? r.z1 - 1.5 : r.z0 + 1.5]; };

const pedTree = selector(
  // 1. danger: a fast car close by → jump out of the way
  sequence(cond((p, c) => p.fleeT > 0 || c.danger(p)), act((p, c) => {
    if (p.fleeT <= 0) { const k = c.nearestCar(p); const dx = p.x - k.x, dz = p.z - k.z, L = Math.hypot(dx, dz) || 1; p.fx = dx / L; p.fz = dz / L; p.fleeT = 1.1; }
    p.fleeT -= c.dt; p.move(p.fx, p.fz, 4.2, 'run'); return R;
  })),
  // 2. already on the zebra → keep crossing (hurry on amber)
  sequence(cond(p => p.mode === 'cross'), act((p, c) => p.walkTo(c.canWalk(p) ? 1.45 : 2.6, () => { p.mode = 'walk'; p.block = p.next.block; p.corner = p.next.corner; }))),
  // 3. waiting at the kerb → cross on the green man, otherwise wait
  sequence(cond(p => p.mode === 'wait'), selector(
    sequence(cond((p, c) => c.canWalk(p) && p.waitT > 0.6), act(p => { p.mode = 'cross'; p.tx = p.next.x; p.tz = p.next.z; return S; })),
    act((p, c) => { p.waitT += c.dt; p.idle(); return R; }))),
  // 4. walking along the block
  act((p, c) => p.walkTo(1.15 + p.pace, () => c.chooseNext(p)))
);

export class Pedestrians {
  constructor(scene, count = 26, seed = 11) {
    const rng = this.rng = mulberry32(seed);
    this.people = [];
    for (let k = 0; k < count; k++) {
      const i = Math.floor(rng() * N), j = Math.floor(rng() * N), cx = rng() < 0.5 ? 1 : 0, cz = rng() < 0.5 ? 1 : 0;
      const ch = randomPerson(rng); scene.add(ch.root);
      const [x, z] = cornerPos(i, j, cx, cz);
      const p = { ch, x, z, h: 0, block: [i, j], corner: [cx, cz], mode: 'walk', fleeT: 0, waitT: 0, pace: rng() * 0.4, tx: x, tz: z, kind: 'walk' };
      this.attach(p); this.chooseNext(p);
      this.people.push(p);
    }
    for (let k = 0; k < 6; k++) { // chatting pairs outside cafés
      const i = Math.floor(rng() * N), j = Math.floor(rng() * N), r = blockRect(i, j), x = r.x0 + 6 + rng() * 48, z = r.z1 - 1.2;
      for (let m = 0; m < 2; m++) {
        const ch = randomPerson(rng); ch.set(m ? 'talk' : 'idle'); ch.talking = !!m;
        ch.root.position.set(x + m * 1.2, 0.18, z); ch.root.rotation.y = m ? -Math.PI / 2 : Math.PI / 2; scene.add(ch.root);
        this.people.push({ ch, kind: 'chat', x: x + m * 1.2, z, t: rng() * 5 });
      }
    }
  }
  attach(p) {
    p.move = (dx, dz, sp, anim) => { const L = Math.hypot(dx, dz) || 1; p.x += (dx / L) * sp * this.dt; p.z += (dz / L) * sp * this.dt; p.h = Math.atan2(dx, dz); p.ch.speed = sp; p.ch.set(anim); };
    p.idle = () => { p.ch.speed = 0; p.ch.set('idle'); };
    p.walkTo = (sp, onArrive) => {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { onArrive(); return S; }
      p.move(dx, dz, sp, sp > 2 ? 'run' : 'walk'); return R;
    };
  }
  /** At a corner: walk on around the block, or queue to cross to the next block. */
  chooseNext(p) {
    const [i, j] = p.block, [cx, cz] = p.corner, rng = this.rng;
    const cross = [];
    const ni = i + (cx ? 1 : -1), nj = j + (cz ? 1 : -1);
    if (ni >= 0 && ni < N) cross.push({ block: [ni, j], corner: [1 - cx, cz], node: [i + cx, j + cz], roadAxis: 'z' });
    if (nj >= 0 && nj < N) cross.push({ block: [i, nj], corner: [cx, 1 - cz], node: [i + cx, j + cz], roadAxis: 'x' });
    if (cross.length && rng() < 0.35) {
      const c = cross[Math.floor(rng() * cross.length)]; const [x, z] = cornerPos(...c.block, ...c.corner);
      p.next = { ...c, x, z }; p.mode = 'wait'; p.waitT = 0;
      p.h = Math.atan2(x - p.x, z - p.z); return;
    }
    const along = rng() < 0.5 ? [1 - cx, cz] : [cx, 1 - cz];
    p.corner = along; [p.tx, p.tz] = cornerPos(i, j, ...along); p.mode = 'walk';
  }
  /** focus: where the camera is; cars: [{x,z,v}] moving vehicles. Returns pedestrians on crossings (for traffic). */
  update(dt, focus, cars, t) {
    this.dt = dt;
    const ctx = {
      dt,
      canWalk: p => canWalk(p.next.node[0], p.next.node[1], p.next.roadAxis, t),
      nearestCar: p => cars.reduce((b, c) => (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? c : b), cars[0]),
      danger: p => cars.some(c => Math.abs(c.v) > 4 && Math.hypot(c.x - p.x, c.z - p.z) < (c.r || 5)),
      chooseNext: p => this.chooseNext(p)
    };
    const crossing = [];
    for (const p of this.people) {
      const dist = Math.hypot(p.x - focus.x, p.z - focus.z), far = dist > 95;
      // level of detail: people are ~20 parts each, so only nearby ones draw shadows
      const shad = dist < 38; if (p.shad !== shad) { p.shad = shad; p.ch.root.traverse(o => { if (o.isMesh) o.castShadow = shad; }); }
      if (p.kind === 'chat') {
        p.t += dt; if (p.t > 4) { p.t = 0; p.ch.talking = !p.ch.talking; p.ch.set(p.ch.talking ? 'talk' : 'idle'); }
        p.ch.root.visible = !far; if (!far) p.ch.update(dt); continue;
      }
      pedTree(p, ctx);
      if (p.mode === 'cross') crossing.push({ x: p.x, z: p.z, gap: 7 });
      p.ch.root.position.set(p.x, p.mode === 'cross' ? 0.02 : 0.18, p.z); p.ch.root.rotation.y = p.h;
      p.ch.root.visible = !far;
      if (!far) p.ch.update(dt);
    }
    return crossing;
  }
  /** Horn: everyone nearby jumps. */
  honk(x, z) { for (const p of this.people) if (p.kind !== 'chat' && Math.hypot(p.x - x, p.z - z) < 16) { const L = Math.hypot(p.x - x, p.z - z) || 1; p.fx = (p.x - x) / L; p.fz = (p.z - z) / L; p.fleeT = 0.8; } }
}
