// Realistic character models (AI-generated with Artlist · Tripo, optionally rigged in Mixamo).
//
// Drop files in src/models/<key>/ — <key> is a doctor id (imane, hamza, nora, mehdi) or an
// NPC look (khadija, chief, reda, fatima, abdellah, inspector, paramedic):
//   src/models/imane/model.glb          ← static model straight from Artlist (works, gently animated)
//   src/models/imane/character.fbx      ← Mixamo "with skin" export (rigged)
//   src/models/imane/walk.fbx, run.fbx, idle.fbx, talk.fbx, kneel.fbx, cpr.fbx, wave.fbx, sit.fbx …
// Animation files are matched to game states by their file name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const files = import.meta.glob('../models/**/*.{glb,gltf,fbx}', { eager: true, query: '?url', import: 'default' });
const STATE_WORDS = { idle: ['idle', 'breath', 'stand'], walk: ['walk'], run: ['run', 'jog'], talk: ['talk', 'convers', 'explain', 'argu', 'agree', 'headshake'], kneel: ['kneel'], cpr: ['cpr', 'compress', 'chest', 'pump'], wave: ['wave', 'waving'], sit: ['sit', 'seat'], lie: ['lie', 'lying', 'sleep', 'dying', 'dead'], drive: ['driv'] };
const FALLBACK = { talk: 'idle', kneel: 'idle', cpr: 'kneel', wave: 'idle', sit: 'idle', drive: 'sit', run: 'walk', lie: null };
// Optional per-model fixes if a generated model faces the wrong way.
const YAW = {};

export const MODELS = {};
const byKey = {};
for (const [path, url] of Object.entries(files)) {
  const m = /models\/([^/]+)\/([^/]+)\.(glb|gltf|fbx)$/i.exec(path) || /models\/([^/.]+)\.(glb|gltf|fbx)$/i.exec(path);
  if (!m) continue;
  const key = m[1], name = m[3] ? m[2].toLowerCase() : 'model', ext = (m[3] || m[2]).toLowerCase();
  (byKey[key] ||= []).push({ name, ext, url });
}
export const modelKeys = () => Object.keys(byKey);

function load(f) {
  return new Promise((res, rej) => (f.ext === 'fbx' ? new FBXLoader() : new GLTFLoader()).load(f.url, o => res(f.ext === 'fbx' ? { scene: o, animations: o.animations } : o), undefined, rej));
}
function stateFor(name) {
  for (const [st, words] of Object.entries(STATE_WORDS)) if (words.some(w => name.includes(w))) return st;
  return null;
}

/** Load every model found in src/models. Call once at boot. */
export async function preloadModels(onProgress = () => {}) {
  const keys = Object.keys(byKey); let n = 0;
  for (const key of keys) {
    const list = byKey[key];
    const main = list.find(f => /character|model|skin|mesh/.test(f.name)) || list[0];
    try {
      const base = await load(main);
      const clips = {};
      for (const c of base.animations || []) { const st = stateFor(c.name.toLowerCase()) || stateFor(main.name); if (st && !clips[st]) clips[st] = c; }
      for (const f of list) {
        if (f === main) continue;
        const st = stateFor(f.name); if (!st) continue;
        try { const a = await load(f); if (a.animations?.[0]) clips[st] = a.animations[0]; } catch (e) { console.warn('animation', f.url, e); }
      }
      // walk/run mocap travels forward: keep the hips in place (the game moves the character)
      for (const c of Object.values(clips)) for (const tr of c.tracks) if (/Hips\.position$/.test(tr.name)) {
        const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
      }
      const scene = base.scene;
      let rigged = false;
      scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.side = THREE.FrontSide; } if (o.isSkinnedMesh) rigged = true; });
      const box = new THREE.Box3().setFromObject(scene), h = box.max.y - box.min.y || 1;
      MODELS[key] = { scene, clips, rigged: rigged && Object.keys(clips).length > 0, scale: 1.74 / h, minY: box.min.y };
    } catch (e) { console.warn('model', key, e); }
    onProgress(++n / keys.length, key);
  }
}
export const hasModel = key => !!MODELS[key];

/** Same interface as the procedural Character: root, set(state), update(dt), speed, talking, cprPhase. */
export class ModelCharacter {
  constructor(key) {
    const M = MODELS[key];
    this.M = M; this.root = new THREE.Group();
    this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.body = SkeletonUtils.clone(M.scene);
    this.body.scale.setScalar(M.scale); this.body.position.y = -M.minY * M.scale; this.body.rotation.y = YAW[key] || 0;
    this.pivot.add(this.body);
    this.state = 'idle'; this.speed = 0; this.talking = false; this.cprPhase = 0; this.t = Math.random() * 5;
    if (M.rigged) {
      this.mixer = new THREE.AnimationMixer(this.body); this.actions = {};
      for (const [st, clip] of Object.entries(M.clips)) { const a = this.mixer.clipAction(clip); if (['kneel', 'sit', 'lie'].includes(st)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } this.actions[st] = a; }
      this.current = null; this.play('idle');
    }
  }
  clipFor(st) { let s = st, guard = 0; while (s && !this.actions[s] && guard++ < 4) s = FALLBACK[s]; return s && this.actions[s] ? s : null; }
  play(st) {
    const s = this.clipFor(st); if (!s || s === this.current) return;
    const next = this.actions[s]; next.reset(); if (next.loop === THREE.LoopRepeat) next.time = Math.random() * next.getClip().duration; next.fadeIn(0.25).play(); // desync crowds
    if (this.current) this.actions[this.current].fadeOut(0.25);
    this.current = s;
  }
  set(st) { this.state = st; if (this.mixer) this.play(st); }
  update(dt) {
    this.t += dt;
    const st = this.state, t = this.t, p = this.pivot;
    if (this.mixer) {
      const a = this.actions[this.current];
      if (a && (this.current === 'walk' || this.current === 'run')) a.timeScale = Math.max(0.6, Math.min(1.6, this.speed / (this.current === 'run' ? 4.5 : 1.6)));
      if (a && this.current === 'cpr') a.timeScale = 1;
      this.mixer.update(dt);
      // no lie/cpr clip: pose the whole body
      // poses without a recorded clip: lie, kneel, CPR, sit, drive
      const lie = st === 'lie' && !this.actions.lie;
      const low = ['kneel', 'cpr', 'sit', 'drive'].includes(st) && !this.actions[st];
      const k = Math.min(1, dt * 8);
      const ty = lie ? 0.15 : low ? -0.5 - (st === 'cpr' ? this.cprPhase * 0.05 : 0) : 0;
      const tx = lie ? -Math.PI / 2 : low ? (st === 'cpr' ? 0.5 : st === 'kneel' ? 0.25 : 0) : 0;
      p.position.y += (ty - p.position.y) * k; p.rotation.x += (tx - p.rotation.x) * k; p.position.z = lie ? 0.9 : 0;
      return;
    }
    // static model: subtle life so it doesn't look frozen
    let y = 0, rx = 0, rz = 0, sy = 1;
    if (st === 'walk' || st === 'run') { const f = st === 'run' ? 11 : 7; y = Math.abs(Math.sin(t * f)) * (st === 'run' ? 0.07 : 0.035); rz = Math.sin(t * f) * 0.04; rx = st === 'run' ? 0.12 : 0.03; }
    else if (st === 'talk') { rz = Math.sin(t * 2.3) * 0.03; rx = Math.sin(t * 3.1) * 0.02; }
    else if (st === 'kneel' || st === 'cpr' || st === 'sit') { y = -0.45; rx = st === 'cpr' ? 0.45 + this.cprPhase * 0.1 : 0.2; sy = 0.92; }
    else if (st === 'wave') rz = Math.sin(t * 6) * 0.05;
    else sy = 1 + Math.sin(t * 2) * 0.006;
    if (st === 'lie') { p.rotation.set(-Math.PI / 2, 0, 0); p.position.set(0, 0.15, 0.9); return; }
    p.position.set(0, y, 0); p.rotation.set(rx, 0, rz); p.scale.set(1, sy, 1);
  }
}

// ---------------------------------------------------------------------------
// Automatic rigging for static A-pose models (what Artlist/Tripo produces).
// Body landmarks come from standard human proportions measured on the mesh;
// each vertex is skinned to one or two bones with smooth blends at the joints.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Prepare a skinned geometry + landmark data once per model key. */
export function prepareAutoRig(key) {
  const M = MODELS[key];
  if (M.auto) return M.auto;
  let mesh = null; M.scene.updateMatrixWorld(true);
  M.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  const geo = mesh.geometry.clone(); geo.applyMatrix4(mesh.matrixWorld);
  // Face +z: find which horizontal axis is thin (depth) and which side the nose is on.
  geo.computeBoundingBox();
  let bb = geo.boundingBox;
  const depthIsX = bb.max.x - bb.min.x < bb.max.z - bb.min.z;
  const pos = geo.attributes.position, H0 = bb.max.y - bb.min.y;
  let front = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = (pos.getY(i) - bb.min.y) / H0;
    if (y > 0.88 && y < 0.94) front += depthIsX ? pos.getX(i) : pos.getZ(i);
  }
  if (depthIsX) geo.rotateY(front > 0 ? -Math.PI / 2 : Math.PI / 2); else if (front < 0) geo.rotateY(Math.PI);
  geo.computeBoundingBox(); bb = geo.boundingBox;
  const H = bb.max.y - bb.min.y;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const s = 0.95 / (0.52 * H); geo.scale(s, s, s); // hips land at y = 0.95, like the procedural body
  const h = H * s, p = geo.attributes.position;

  // landmarks
  const hipY = 0.52 * h, kneeY = 0.28 * h, neckY = 0.855 * h, shY = 0.815 * h, shX = 0.1 * h;
  const tip = [null, null]; // furthest lateral point per side = hand
  let legX = [0, 0], legN = [0, 0];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), sd = x > 0 ? 1 : 0;
    if (y > 0.3 * h && y < 0.8 * h && (!tip[sd] || Math.abs(x) > Math.abs(tip[sd][0]))) tip[sd] = [x, y, p.getZ(i)];
    if (y < 0.06 * h) { legX[sd] += x; legN[sd]++; }
  }
  legX = legX.map((v, k) => (legN[k] ? v / legN[k] : (k ? 1 : -1) * 0.05 * h));
  const sides = [0, 1].map(k => {
    const sg = k ? 1 : -1, S = new THREE.Vector3(sg * shX, shY, 0), T = new THREE.Vector3(...(tip[k] || [sg * 0.3 * h, 0.42 * h, 0]));
    const E = S.clone().lerp(T, 0.46), dir = T.clone().sub(S);
    return { sg, S, T, E, dir, len: dir.length(), ang: Math.atan2(Math.abs(T.x - S.x), S.y - T.y) };
  });
  // skin weights. Bone order: 0 body,1 hips,2 torso,3 neck,4 head,5 shRestL,6 shL,7 elL,8 shRestR,9 shR,10 elR,11 hpL,12 knL,13 hpR,14 knR
  const idx = new Uint16Array(p.count * 4), wts = new Float32Array(p.count * 4), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let a = 2, b = 2, w = 1; // bone a with weight w, bone b with 1-w
    const sd = sides[v.x > 0 ? 1 : 0], rel = v.clone().sub(sd.S), t = rel.dot(sd.dir) / (sd.len * sd.len);
    const dPerp = rel.clone().sub(sd.dir.clone().multiplyScalar(t)).length();
    const shB = v.x > 0 ? 9 : 6, elB = v.x > 0 ? 10 : 7;
    if (t > 0.1 && t < 1.15 && dPerp < 0.085 * h && v.y > 0.3 * h) {
      const we = smooth(0.4, 0.52, t);
      if (we > 0 && we < 1) { a = elB; b = shB; w = we; }
      else if (we >= 1) { a = elB; w = 1; }
      else { a = shB; b = 2; w = smooth(0.1, 0.24, t); }
    } else if (v.y > neckY - 0.02 * h) {
      a = 4; b = 2; w = smooth(neckY - 0.02 * h, neckY + 0.025 * h, v.y);
    } else if (v.y > hipY) {
      a = 2; b = 1; w = smooth(hipY, hipY + 0.07 * h, v.y);
    } else {
      const hp = v.x > 0 ? 13 : 11, kn = v.x > 0 ? 14 : 12;
      const wk = 1 - smooth(kneeY - 0.035 * h, kneeY + 0.035 * h, v.y);
      if (wk > 0.001) { a = kn; b = hp; w = wk; }
      else { a = hp; b = 1; w = 1 - smooth(hipY - 0.06 * h, hipY + 0.005 * h, v.y) * 0.6; }
    }
    idx[i * 4] = a; idx[i * 4 + 1] = b; wts[i * 4] = w; wts[i * 4 + 1] = 1 - w;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  return (M.auto = { geo, mat: mesh.material, h, hipY, kneeY, neckY, shY, sides, legX });
}

/** Build a fresh skeleton for one instance. Returns the joint objects the animator drives. */
export function buildAutoRig(key) {
  const A = prepareAutoRig(key), B = () => new THREE.Bone();
  const body = B(), hips = B(), torso = B(), neck = B(), head = B();
  const torsoY = A.hipY + 0.04 * A.h;
  hips.position.set(0, A.hipY, 0); body.add(hips);
  torso.position.set(0, torsoY - A.hipY, 0); hips.add(torso);
  neck.position.set(0, A.neckY - torsoY, 0); torso.add(neck);
  head.position.set(0, 0.04 * A.h, 0); neck.add(head);
  const arms = A.sides.map(sd => {
    const rest = B(); rest.position.set(sd.S.x, sd.S.y - torsoY, 0); torso.add(rest);
    const sh = B(); rest.add(sh);
    const el = B(); el.position.copy(sd.E.clone().sub(sd.S)); sh.add(el);
    return { rest, sh, el, sg: sd.sg, ang: sd.ang };
  });
  const legs = A.legX.map(x => {
    const hp = B(); hp.position.set(x, -0.01 * A.h, 0); hips.add(hp);
    const kn = B(); kn.position.set(0, A.kneeY - A.hipY + 0.01 * A.h, 0); hp.add(kn);
    return { hp, kn };
  });
  const bones = [body, hips, torso, neck, head, arms[0].rest, arms[0].sh, arms[0].el, arms[1].rest, arms[1].sh, arms[1].el, legs[0].hp, legs[0].kn, legs[1].hp, legs[1].kn];
  const mesh = new THREE.SkinnedMesh(A.geo, A.mat);
  mesh.add(body); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  // bring the arms down from the A-pose so they hang naturally
  for (const a of arms) a.rest.rotation.z = a.sg > 0 ? -a.ang * 0.92 : a.ang * 0.92;
  return { mesh, body, hips, torso, neck, head, arms, legs };
}
