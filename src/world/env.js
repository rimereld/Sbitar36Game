// Golden-hour sky dome, sun and fog shared by outdoor scenes.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { daylightAt } from './daylight.js';

/** Soft studio reflections so car paint, glass and chrome look real. */
export function addReflections(scene, renderer, intensity = 0.55) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = intensity;
  pm.dispose();
}

export function addSky(scene, { top = 0x3a4f8f, mid = 0xf08a6a, bottom = 0xffd2a0, sunDir = new THREE.Vector3(-0.6, 0.18, 0.8) } = {}) {
  const geo = new THREE.SphereGeometry(1400, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bottom: { value: new THREE.Color(bottom) }, sun: { value: sunDir.clone().normalize() }, glow: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sun; uniform float glow; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(bottom, mid, smoothstep(-0.05, 0.08, h));
      float s = max(dot(vP, sun), 0.0); c += (vec3(1.0,0.75,0.45) * pow(s, 400.0) * 2.0 + vec3(1.0,0.6,0.35) * pow(s, 8.0) * 0.35) * glow;
      gl_FragColor = vec4(c, 1.0); }`
  });
  const sky = new THREE.Mesh(geo, mat); sky.renderOrder = -1; scene.add(sky);
  scene.fog = new THREE.Fog(mid, 120, 620);
  const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x8a6a4a, 1.1); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffd6a8, 2.6);
  sunL.position.copy(sunDir).multiplyScalar(200);
  sunL.castShadow = true;
  sunL.shadow.mapSize.set(2048, 2048);
  const sc = sunL.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 500;
  sunL.shadow.bias = -0.0005;
  scene.add(sunL, sunL.target);
  const dir = sunDir.clone().normalize(), last = new THREE.Vector3();
  return {
    sky, sun: sunL, hemi, sunDir: dir,
    follow(p) { last.set(p.x, 0, p.z); sky.position.set(p.x, 0, p.z); sunL.position.set(p.x + dir.x * 200, dir.y * 200 + 40, p.z + dir.z * 200); sunL.target.position.set(p.x, 0, p.z); },
    /** Day/night cycle: move the sun and recolour sky, light, fog and street lamps for `minutes` after midnight. */
    setTime(minutes, { lampMat } = {}) {
      const d = daylightAt(minutes), u = mat.uniforms;
      u.top.value.setHex(d.top); u.mid.value.setHex(d.mid); u.bottom.value.setHex(d.bottom);
      u.sun.value.set(...d.skySunDir).normalize(); u.glow.value = Math.min(1, Math.max(0, d.elevation * 8 + 0.6));
      dir.set(...d.sunDir).normalize();
      sunL.color.setHex(d.sunColor); sunL.intensity = d.sunIntensity;
      hemi.color.setHex(d.hemiSky); hemi.groundColor.setHex(d.hemiGround); hemi.intensity = d.hemiIntensity;
      scene.fog.color.setHex(d.mid); scene.fog.near = d.fogNear; scene.fog.far = d.fogFar;
      this.envBase ??= scene.environmentIntensity ?? 1;
      scene.environmentIntensity = this.envBase * Math.min(1.1, d.hemiIntensity / 1.1); // reflections dim at night too
      if (lampMat) lampMat.emissiveIntensity = 0.15 + d.lamps * 2.6;
      this.follow(last);
      return d;
    }
  };
}

/** Small canvas texture helper. */
export function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Text sign as a textured plane. */
export function signMesh(text, { w = 8, h = 2, bg = '#1f9e93', fg = '#ffffff', font = '700 120px Rubik, Arial, sans-serif', sub = null } = {}) {
  const tex = canvasTex(1024, Math.round(1024 * h / w), (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = font; c.fillText(text, W / 2, sub ? H * 0.38 : H / 2);
    if (sub) { c.font = '500 64px Rubik, Arial, sans-serif'; c.fillText(sub, W / 2, H * 0.75); }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }));
}
