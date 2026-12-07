// "DIA Tower Bridge": two 140 m glass towers joined by a 390 m bridge, standing in the bay off the
// Corniche. A user-supplied 3ds Max model (OBJ → glTF, reduced from 694k to 233k triangles). Its
// original materials were only wireframe colours, so each part gets a real material here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SIZE, ROAD } from './cityGen.js';

const url = Object.values(import.meta.glob('../landmark/tower-bridge.glb', { eager: true, query: '?url', import: 'default' }))[0];
export const LANDMARK = { x: SIZE / 2, z: SIZE + ROAD / 2 + 130, len: 395 };
export const hasLandmark = () => !!url;

// wireframe colour → what that part is
const LOOK = {
  wire_087225143: { color: 0x6d8a96, metalness: 0.75, roughness: 0.12, envMapIntensity: 1.6 }, // tower curtain wall
  wire_196088225: { color: 0x2f353c, metalness: 0.3, roughness: 0.35 },  // podium
  wire_227153153: { color: 0xe9e6df, roughness: 0.6 },                 // concrete caps
  wire_177088027: { color: 0xb9b2a5, roughness: 0.85 },                // bridge piers
  wire_028028177: { color: 0xa4acb2, metalness: 0.6, roughness: 0.35 }, // deck + railings
  wire_085028177: { color: 0x4d6b80, metalness: 0.6, roughness: 0.15 }, // glass canopies
  wire_228184153: { color: 0xd8ccb6, roughness: 0.9 },                 // plazas
  wire_225143087: { color: 0xcfd3d7, metalness: 0.7, roughness: 0.3 },  // crown
  wire_176026026: { color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 2.5 }, // aircraft warning lights
  wire_008061138: { color: 0x24384a, metalness: 0.4, roughness: 0.3 },
};
const DEFAULT = { color: 0xe2e2df, roughness: 0.6, metalness: 0.1 };

/** Fog at half density for this material, so the landmark stays on the skyline from inside the city. */
export function lightFog(m) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('smoothstep( fogNear, fogFar, vFogDepth )', 'smoothstep( fogNear, fogFar * 1.9, vFogDepth )'); };
  m.customProgramCacheKey = () => 'lightfog';
}

export async function loadLandmark(scene) {
  if (!url) return null;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const mats = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const n = o.material.name;
    o.material = mats[n] ||= (() => { const m = new THREE.MeshStandardMaterial({ ...(LOOK[n] || DEFAULT), side: THREE.DoubleSide, name: n }); lightFog(m); return m; })();
    o.castShadow = false; o.receiveShadow = false; // far outside the sun's shadow box anyway
  });
  const root = new THREE.Group(); root.name = 'tower-bridge'; root.add(gltf.scene);
  root.position.set(LANDMARK.x, -2.2, LANDMARK.z); // piers stand in the water
  scene.add(root);
  // warning lights blink like the real thing
  const red = mats.wire_176026026;
  if (red) root.userData.tick = t => { red.emissiveIntensity = Math.sin(t * 3) > 0.2 ? 3 : 0.2; };
  return root;
}
