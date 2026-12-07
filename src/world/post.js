// Post-processing: soft bloom on bright things (lamps, signs, sunset, chrome) + SMAA anti-aliasing.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function makeComposer(renderer, scene, camera, { bloom = 0.35, threshold = 0.85 } = {}) {
  const size = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio();
  const c = new EffectComposer(renderer);
  c.addPass(new RenderPass(scene, camera));
  const b = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), bloom, 0.6, threshold);
  c.addPass(b);
  const smaa = new SMAAPass(size.x * pr, size.y * pr);
  c.addPass(smaa);
  c.addPass(new OutputPass());
  c.setPixelRatio(pr); c.setSize(size.x, size.y);
  return { composer: c, resize(w, h) { c.setSize(w, h); b.setSize(w / 2, h / 2); }, render() { c.render(); }, dispose() { c.dispose(); } };
}
