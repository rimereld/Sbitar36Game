// "Anfa Towers" business district: a real 3D city model (SketchUp → OBJ → glTF, textures restored),
// streamed in when you approach and unloaded from memory when you leave.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const files = import.meta.glob('../district/*', { eager: true, query: '?url', import: 'default' });
const F = n => Object.entries(files).find(([k]) => k.endsWith('/' + n))?.[1];
const TEX = {
  facade_5: 'facade_5.jpg', facade_6: 'facade_5.jpg', NEWFACADE: 'NEWFACADE.jpg', NEWFACADE_1: 'NEWFACADE.jpg',
  Asphalt_A01_100cm: 'Asphalt_A01_100cm.jpg', Concrete_Flooring_H01_2m: 'Concrete_Flooring_H01_2m.jpg', Concrete_Flooring_H01_2m_1: 'Concrete_Flooring_H01_2m.jpg',
  Concrete_Flooring_I01_2m: 'Concrete_Flooring_I01_2m.jpg', Grass_C_200cm: 'Grass_C_200cm.jpg', Soil_B01_200cm: 'Soil_B01_200cm.jpg', Tiles_G_200cm: 'Tiles_G_200cm.jpg',
  AM113_072_Washingtonia_filifera: 'AM113_072_Washingtonia_filifera.jpg', AM113_072_Washingtonia_filifera_1: 'AM113_072_Washingtonia_filifera_1.png'
};
const COLORS = { Glass_Window_Neutral: [0x6f8fa6, 0.15, 0.6, 0.55], Glass_Coated_Black_2: [0x1a2430, 0.1, 0.8, 0.8], Metal_Painted_Bumpy_Yellow_5cm: [0xe0b030, 0.5, 0.4], Metal_Painted_Bumpy_Yellow_5cm_1: [0xe0b030, 0.5, 0.4], Metal_Painted_Bumpy_Red_5cm: [0xb02a20, 0.5, 0.4], Metal_Painted_Bumpy_Red_5cm_1: [0xb02a20, 0.5, 0.4], Aluminum_Anodized_DarkGray_1: [0x55595e, 0.4, 0.7], _Charcoal_2: [0x333333, 0.8, 0], vLightGray: [0xcccccc, 0.8, 0], FrontColor: [0xeeeeee, 0.8, 0] };

export const DISTRICT = { x: -104, z: 240 }; // centre in city coordinates (west of the grid, across avenue 0)
export const hasDistrict = () => !!F('district.glb');

export function districtZone(scene, colliders) {
  return {
    x: DISTRICT.x, z: DISTRICT.z, loadRadius: 380, unloadRadius: 520,
    async load() {
      const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
      const [gltf, cols] = await Promise.all([loader.loadAsync(F('district.glb')), fetch(F('district-colliders.json')).then(r => r.json())]);
      const tl = new THREE.TextureLoader(), texCache = {};
      const tex = name => texCache[name] ||= (() => { const t = tl.load(F(name)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
      const root = gltf.scene; root.position.set(DISTRICT.x, 0, DISTRICT.z);
      root.traverse(o => {
        if (!o.isMesh) return;
        const n = o.material.name, file = TEX[n], c = COLORS[n];
        if (file) o.material = new THREE.MeshStandardMaterial({ name: n, map: tex(file), roughness: /Glass|FACADE|facade/.test(n) ? 0.55 : 0.9, metalness: 0, alphaTest: file.endsWith('.png') ? 0.5 : 0, side: file.endsWith('.png') ? THREE.DoubleSide : THREE.FrontSide });
        else if (c) o.material = new THREE.MeshStandardMaterial({ name: n, color: c[0], roughness: c[1], metalness: c[2], transparent: c[3] !== undefined, opacity: c[3] ?? 1 });
        o.castShadow = !/Asphalt|Grass|Soil|Concrete|Tiles/.test(n); o.receiveShadow = true;
      });
      scene.add(root);
      const added = cols.colliders.map(([x0, z0, x1, z1]) => ({ x0: x0 + DISTRICT.x, z0: z0 + DISTRICT.z, x1: x1 + DISTRICT.x, z1: z1 + DISTRICT.z, district: true }));
      colliders.push(...added);
      return { root, texCache };
    },
    unload(s) {
      scene.remove(s.root);
      s.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      Object.values(s.texCache).forEach(t => t.dispose());
      for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].district) colliders.splice(i, 1);
    }
  };
}
