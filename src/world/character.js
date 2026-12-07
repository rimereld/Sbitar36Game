// Procedural, animated 3D humanoid built from primitives — no external models needed.
// Every doctor, nurse, patient and pedestrian is one of these with a different look.
import * as THREE from 'three';

const geoCache = {};
const G = (key, make) => (geoCache[key] ||= make());
const matCache = {};
const M = (color, opts = {}) => {
  const k = color + JSON.stringify(opts);
  return (matCache[k] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts }));
};

const SKIN = [0xf1c9a5, 0xe0ac85, 0xc68a62, 0xa8704a, 0x8a5a3b];
export const LOOKS = {
  // doctors
  imane: { skin: SKIN[1], top: 0x1f9e93, pants: 0x1f9e93, hair: 0x1b1210, hijab: 0x1d2d5a, shoes: 0xffffff },
  hamza: { skin: SKIN[2], top: 0x22407a, pants: 0x22407a, hair: 0x120c0a, beard: true, shoes: 0x222222, cap: 0x22407a },
  nora: { skin: SKIN[1], top: 0x2f8f5b, pants: 0x2f8f5b, hair: 0x3a2214, curls: true, coat: true, shoes: 0xeeeeee },
  mehdi: { skin: SKIN[1], top: 0x7a2236, pants: 0x7a2236, hair: 0x9a9a9a, beard: true, glasses: true, shoes: 0x333333 },
  // story NPCs
  khadija: { skin: SKIN[2], top: 0x7fb6e0, pants: 0x7fb6e0, hair: 0x1a1210, hijab: 0xf2f2f2, shoes: 0xffffff },
  chief: { skin: SKIN[1], top: 0x2a2f3a, pants: 0x2a2f3a, hair: 0xd8d8d8, coat: true, tie: 0x7a1f2b, shoes: 0x1a1a1a },
  reda: { skin: SKIN[2], top: 0x4a5a6a, pants: 0x2d3e63, hair: 0x120c0a, shoes: 0xdddddd },
  fatima: { skin: SKIN[1], top: 0x8b5a7c, pants: 0x5a3a52, hair: 0x1a1210, hijab: 0xb5476b, dress: true, shoes: 0x3a2a22 },
  abdellah: { skin: SKIN[3], top: 0xcfc5ae, pants: 0xcfc5ae, hair: 0xeeeeee, beard: true, beardColor: 0xeeeeee, dress: true, cap: 0x7a5a3a, shoes: 0x6a4a2a },
  inspector: { skin: SKIN[1], top: 0x1e2a44, pants: 0x1e2a44, hair: 0x15100c, tie: 0x9aa9c4, shoes: 0x111111 },
  paramedic: { skin: SKIN[2], top: 0xe8542f, pants: 0x1d2a3a, hair: 0x120c0a, shoes: 0x111111 }
};

export function randomLook(rng = Math.random) {
  const r = a => a[Math.floor(rng() * a.length)];
  const f = rng() < 0.5;
  return {
    skin: r(SKIN), top: r([0xd9534f, 0x3a7bd5, 0xf0ad4e, 0x5cb85c, 0xeeeeee, 0x333a44, 0x9b59b6, 0x16a085, 0xe67e22]),
    pants: r([0x2d3e63, 0x333333, 0x6b5b45, 0xcfc5ae, 0x1d2a3a]), hair: r([0x120c0a, 0x2a1a10, 0x4a3020, 0x888888]),
    hijab: f && rng() < 0.5 ? r([0xb5476b, 0x2b5d8a, 0xe8d9b5, 0x3c3c3c, 0x7a9a5a]) : null,
    dress: f && rng() < 0.4, beard: !f && rng() < 0.4, curls: f && rng() < 0.3, shoes: r([0x222222, 0xdddddd, 0x6a4a2a])
  };
}

function part(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; }
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

export class Character {
  constructor(look = {}, opts = {}) {
    const L = { skin: SKIN[1], top: 0x3a7bd5, pants: 0x333333, hair: 0x120c0a, shoes: 0x222222, ...look };
    this.look = L;
    this.root = new THREE.Group();
    this.body = pivot(this.root, 0, 0, 0); // tilts for lying down
    const sk = M(L.skin), top = M(L.top), pants = M(L.pants), hair = M(L.hair), shoe = M(L.shoes);
    const s = opts.scale || 1;
    this.root.scale.setScalar(s);

    this.hips = pivot(this.body, 0, 0.95, 0);
    this.hips.add(part(G('hip', () => new THREE.BoxGeometry(0.34, 0.16, 0.2)), pants, 0, 0, 0));
    this.torso = pivot(this.hips, 0, 0.06, 0);
    this.torso.add(part(G('torso', () => new THREE.CapsuleGeometry(0.17, 0.32, 4, 10)), top, 0, 0.26, 0));
    this.torso.children[0].scale.set(1.1, 1, 0.72);
    if (L.coat) this.torso.add(part(G('coat', () => new THREE.CylinderGeometry(0.2, 0.25, 0.85, 10, 1, true)), M(0xf4f6f6, { side: THREE.DoubleSide }), 0, 0.12, 0));
    if (L.coat) this.torso.children.at(-1).scale.set(1, 1, 0.72);
    if (L.dress) this.hips.add(part(G('dress', () => new THREE.CylinderGeometry(0.2, 0.3, 0.8, 10, 1, true)), M(L.top, { side: THREE.DoubleSide }), 0, -0.36, 0));
    if (L.tie) this.torso.add(part(G('tie', () => new THREE.BoxGeometry(0.05, 0.28, 0.02)), M(L.tie), 0, 0.33, 0.125));

    // head
    this.neck = pivot(this.torso, 0, 0.55, 0);
    this.neck.add(part(G('neck', () => new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8)), sk, 0, 0.03, 0));
    this.head = pivot(this.neck, 0, 0.17, 0);
    this.head.add(part(G('head', () => new THREE.SphereGeometry(0.115, 16, 12)), sk));
    this.head.children[0].scale.set(0.92, 1.08, 1);
    const eyeM = M(0x1a1a1a);
    for (const x of [-0.04, 0.04]) this.head.add(part(G('eye', () => new THREE.SphereGeometry(0.014, 6, 6)), eyeM, x, 0.015, 0.1));
    this.head.add(part(G('nose', () => new THREE.ConeGeometry(0.018, 0.05, 6)), sk, 0, -0.01, 0.115));
    this.head.children.at(-1).rotation.x = Math.PI / 2;
    this.mouth = part(G('mouth', () => new THREE.BoxGeometry(0.05, 0.008, 0.01)), M(0x6a2a2a), 0, -0.055, 0.105);
    this.head.add(this.mouth);
    if (L.hijab) {
      const hm = M(L.hijab);
      this.head.add(part(G('hijab', () => new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)), hm, 0, 0.01, -0.01));
      const drape = part(G('drape', () => new THREE.CylinderGeometry(0.12, 0.2, 0.22, 12, 1, true)), M(L.hijab, { side: THREE.DoubleSide }), 0, -0.13, -0.01);
      this.head.add(drape);
      const face = part(G('hijabBack', () => new THREE.SphereGeometry(0.13, 12, 10, Math.PI * 0.75, Math.PI * 1.5)), hm, 0, -0.01, -0.01);
      this.head.add(face);
    } else {
      const cap = part(G(L.curls ? 'curls' : 'hair', () => new THREE.SphereGeometry(L.curls ? 0.14 : 0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), hair, 0, L.curls ? 0.02 : 0.02, -0.012);
      this.head.add(cap);
      if (L.curls) this.head.add(part(G('bun', () => new THREE.SphereGeometry(0.08, 10, 8)), hair, 0, 0.06, -0.12));
    }
    if (L.cap) this.head.add(part(G('capHat', () => new THREE.CylinderGeometry(0.115, 0.12, 0.08, 14)), M(L.cap), 0, 0.09, 0));
    if (L.beard) {
      const bm = M(L.beardColor || L.hair);
      const b = part(G('beard', () => new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.4)), bm, 0, -0.012, 0.012);
      this.head.add(b);
    }
    if (L.glasses) {
      const gm = M(0x222222, { metalness: 0.4 });
      for (const x of [-0.042, 0.042]) { const r = part(G('lens', () => new THREE.TorusGeometry(0.025, 0.005, 6, 12)), gm, x, 0.015, 0.11); this.head.add(r); }
    }

    // arms
    const armGeo = G('arm', () => new THREE.CapsuleGeometry(0.048, 0.2, 4, 8));
    const handGeo = G('hand', () => new THREE.SphereGeometry(0.045, 8, 6));
    const sleeve = L.coat ? M(0xf4f6f6) : top;
    this.arms = [-1, 1].map(side => {
      const sh = pivot(this.torso, side * 0.23, 0.46, 0);
      sh.add(part(armGeo, sleeve, 0, -0.14, 0));
      const el = pivot(sh, 0, -0.29, 0);
      el.add(part(armGeo, sk, 0, -0.13, 0));
      el.add(part(handGeo, sk, 0, -0.28, 0));
      return { sh, el, side };
    });
    // legs
    const legGeo = G('leg', () => new THREE.CapsuleGeometry(0.065, 0.32, 4, 8));
    const footGeo = G('foot', () => new THREE.BoxGeometry(0.1, 0.07, 0.22));
    this.legs = [-1, 1].map(side => {
      const hp = pivot(this.hips, side * 0.1, -0.04, 0);
      hp.add(part(legGeo, pants, 0, -0.21, 0));
      const kn = pivot(hp, 0, -0.43, 0);
      kn.add(part(legGeo, pants, 0, -0.2, 0));
      kn.add(part(footGeo, shoe, 0, -0.44, 0.05));
      return { hp, kn, side };
    });

    this.state = 'idle';
    this.t = Math.random() * 10;
    this.speed = 0; // m/s, drives walk cadence
    this.talking = false;
    this.cprPhase = 0;
    this.pose = {};
  }

  set(state) { this.state = state; }

  /** Smoothly approach target joint angles. */
  _ang(obj, axis, target, k) { obj.rotation[axis] += (target - obj.rotation[axis]) * k; }

  update(dt) {
    this.t += dt;
    const t = this.t, k = Math.min(1, dt * 12);
    const [aL, aR] = this.arms, [lL, lR] = this.legs;
    let hipsY = 0.95, torsoX = 0, bodyX = 0, bodyY = 0, headX = 0, headY = 0;
    const A = {
      lsx: 0, lsz: 0.08, lex: 0, rsx: 0, rsz: 0.08, rex: 0,
      llx: 0, lkx: 0, rlx: 0, rkx: 0
    };
    const st = this.state;
    if (st === 'walk' || st === 'run') {
      const run = st === 'run', f = (run ? 9 : 6.2) * Math.max(0.6, Math.min(1.6, this.speed / (run ? 4.5 : 1.6)));
      const w = Math.sin(t * f), amp = run ? 0.9 : 0.55;
      A.llx = w * amp; A.rlx = -w * amp;
      A.lkx = Math.max(0, -Math.cos(t * f)) * (run ? 1.3 : 0.7); A.rkx = Math.max(0, Math.cos(t * f)) * (run ? 1.3 : 0.7);
      A.lsx = -w * amp * 0.8; A.rsx = w * amp * 0.8; A.lex = -0.3 - (run ? 0.9 : 0); A.rex = -0.3 - (run ? 0.9 : 0);
      hipsY = 0.95 + Math.abs(Math.sin(t * f)) * (run ? 0.06 : 0.03);
      torsoX = run ? 0.18 : 0.04;
    } else if (st === 'idle' || st === 'talk') {
      const b = Math.sin(t * 1.6);
      A.lsx = b * 0.03; A.rsx = -b * 0.03; A.lex = -0.1; A.rex = -0.1;
      headY = Math.sin(t * 0.4) * 0.15;
      if (st === 'talk') {
        A.rsx = -0.5 + Math.sin(t * 3.1) * 0.35; A.rsz = 0.25; A.rex = -1.1 + Math.sin(t * 4.3) * 0.3;
        A.lsx = -0.2 + Math.sin(t * 2.3 + 1) * 0.2; A.lex = -0.6;
        headX = Math.sin(t * 2.7) * 0.08; headY = Math.sin(t * 1.3) * 0.2;
      }
    } else if (st === 'wave') {
      A.rsx = -2.8; A.rsz = 0.3 + Math.sin(t * 8) * 0.35; A.rex = -0.3;
    } else if (st === 'sit') {
      hipsY = 0.5; A.llx = 1.5; A.rlx = 1.5; A.lkx = 1.5; A.rkx = 1.5; A.lsx = -0.4; A.rsx = -0.4; A.lex = -0.6; A.rex = -0.6;
      headY = Math.sin(t * 0.5) * 0.2;
    } else if (st === 'kneel' || st === 'cpr') {
      hipsY = 0.52; A.llx = -0.2; A.rlx = -0.2; A.lkx = 1.75; A.rkx = 1.75;
      torsoX = st === 'cpr' ? 0.75 + this.cprPhase * 0.18 : 0.35;
      A.lsx = -1.0; A.rsx = -1.0; A.lsz = -0.22; A.rsz = -0.22; A.lex = 0; A.rex = 0;
      hipsY -= this.cprPhase * 0.03; headX = 0.4;
    } else if (st === 'lie') {
      bodyX = -Math.PI / 2; hipsY = 0.95; A.lsz = 0.3; A.rsz = -0.3; headY = 0.4;
    } else if (st === 'drive') {
      hipsY = 0.5; A.llx = 1.4; A.rlx = 1.4; A.lkx = 1.3; A.rkx = 1.3; A.lsx = -1.1; A.rsx = -1.1; A.lex = -0.4; A.rex = -0.4;
    }
    this._ang(aL.sh, 'x', A.lsx, k); this._ang(aL.sh, 'z', -A.lsz, k); this._ang(aL.el, 'x', A.lex, k);
    this._ang(aR.sh, 'x', A.rsx, k); this._ang(aR.sh, 'z', A.rsz, k); this._ang(aR.el, 'x', A.rex, k);
    this._ang(lL.hp, 'x', -A.llx, k); this._ang(lL.kn, 'x', A.lkx, k);
    this._ang(lR.hp, 'x', -A.rlx, k); this._ang(lR.kn, 'x', A.rkx, k);
    this._ang(this.torso, 'x', torsoX, k);
    this._ang(this.head, 'x', headX, k); this._ang(this.head, 'y', headY, k);
    this._ang(this.body, 'x', bodyX, k);
    this.hips.position.y += (hipsY - this.hips.position.y) * k;
    this.body.position.y = st === 'lie' ? 0.12 : 0;
    this.body.position.z = st === 'lie' ? 0.95 : 0;
    // breathing + mouth flap while talking
    this.torso.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    this.mouth.scale.y = this.talking ? 1 + Math.abs(Math.sin(t * 14)) * 4 : 1;
    void bodyY;
  }
}

import { hasModel, ModelCharacter, MODELS, buildAutoRig } from './models.js';

/**
 * A realistic AI-generated model, rigged automatically in code, driven by exactly the same
 * animation code as the procedural body (walk, run, talk, kneel, CPR, sit, lie, wave).
 */
export class RiggedCharacter {
  constructor(key) {
    const R = buildAutoRig(key);
    this.root = new THREE.Group();
    this.body = R.body; this.hips = R.hips; this.torso = R.torso; this.neck = R.neck; this.head = R.head;
    // procedural animation expects arms[0]/legs[0] on the -x side
    this.arms = [R.arms[0], R.arms[1]].map(a => ({ sh: a.sh, el: a.el, side: a.sg }));
    this.legs = R.legs;
    this.mouth = new THREE.Object3D();
    this.root.add(R.mesh);
    this.state = 'idle'; this.t = Math.random() * 10; this.speed = 0; this.talking = false; this.cprPhase = 0;
  }
}
RiggedCharacter.prototype.set = Character.prototype.set;
RiggedCharacter.prototype._ang = Character.prototype._ang;
RiggedCharacter.prototype.update = Character.prototype.update;

/** Realistic model if one exists for this key (see world/models.js), otherwise the procedural body. */
// story characters played by the realistic street models
const ALIAS = { reda: 'ped1', fatima: 'ped6', abdellah: 'ped3', inspector: 'ped5' };
export const PED_MODELS = ['ped1', 'ped2', 'ped3', 'ped4', 'ped5', 'ped6'];
/** A random passer-by: a realistic mocap-animated model when available, procedural otherwise. */
export function randomPerson(rng = Math.random) {
  const have = PED_MODELS.filter(hasModel);
  return have.length ? makePerson(have[Math.floor(rng() * have.length)]) : new Character(randomLook(rng));
}
export function makePerson(key, look) {
  if (key && !hasModel(key) && hasModel(ALIAS[key])) key = ALIAS[key];
  if (key && hasModel(key)) {
    if (MODELS[key].rigged) return new ModelCharacter(key);  // Mixamo-rigged with animation clips
    try { return new RiggedCharacter(key); } catch (e) { console.warn('auto-rig failed', key, e); return new ModelCharacter(key); }
  }
  return new Character(look || LOOKS[key] || {});
}
