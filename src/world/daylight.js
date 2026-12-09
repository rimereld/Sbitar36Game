// Day/night cycle: what the sky, sun, fog and street lamps look like at any minute of the day.
// Pure data (no three.js) so it can be unit tested; env.js applies it to the scene.

/** Keyframes through a Dar Lbida day. t = minutes after midnight, el = sun elevation (0 horizon, 1 overhead). */
export const KEYS = [
  { t: 0,    el: -0.5,  top: 0x050a1c, mid: 0x0f1a36, bottom: 0x1a2440, sun: 0x8fa8ff, sunI: 0.35, hemiSky: 0x3a4a7a, hemiGround: 0x15121a, hemiI: 0.35, fog: [90, 480],  lamps: 1 },
  { t: 330,  el: -0.12, top: 0x101a3a, mid: 0x3a3a62, bottom: 0x6a4a5a, sun: 0x9aa8e8, sunI: 0.4,  hemiSky: 0x56628f, hemiGround: 0x2a2228, hemiI: 0.5,  fog: [100, 520], lamps: 1 },
  { t: 405,  el: 0.06,  top: 0x34477f, mid: 0xf2906c, bottom: 0xffc896, sun: 0xffb27a, sunI: 1.8,  hemiSky: 0xaec2f0, hemiGround: 0x7a5a44, hemiI: 0.95, fog: [110, 580], lamps: 0.3 },
  { t: 470,  el: 0.18,  top: 0x3a4f8f, mid: 0xf08a6a, bottom: 0xffd2a0, sun: 0xffd6a8, sunI: 2.6,  hemiSky: 0xbcd4ff, hemiGround: 0x8a6a4a, hemiI: 1.1,  fog: [120, 620], lamps: 0 },
  { t: 600,  el: 0.55,  top: 0x2f5fae, mid: 0x9cc4ea, bottom: 0xe6eef2, sun: 0xfff2dc, sunI: 3.0,  hemiSky: 0xcfe2ff, hemiGround: 0x9a8064, hemiI: 1.2,  fog: [160, 760], lamps: 0 },
  { t: 780,  el: 0.85,  top: 0x2a5fb4, mid: 0x9ccaf0, bottom: 0xeef2f2, sun: 0xfff8ec, sunI: 3.2,  hemiSky: 0xd6e8ff, hemiGround: 0xa08868, hemiI: 1.25, fog: [170, 800], lamps: 0 },
  { t: 1020, el: 0.4,   top: 0x30589e, mid: 0xb2c8de, bottom: 0xf2e2c4, sun: 0xffe6c0, sunI: 2.8,  hemiSky: 0xc8dcff, hemiGround: 0x9a7a58, hemiI: 1.15, fog: [150, 720], lamps: 0 },
  { t: 1125, el: 0.12,  top: 0x3a4a8a, mid: 0xf2845e, bottom: 0xffc78a, sun: 0xffb070, sunI: 2.3,  hemiSky: 0xb4c4f0, hemiGround: 0x8a6044, hemiI: 1.0,  fog: [120, 620], lamps: 0.2 },
  { t: 1185, el: 0.0,   top: 0x24305e, mid: 0xb0566a, bottom: 0xe8946a, sun: 0xff8a5a, sunI: 1.1,  hemiSky: 0x7a84b8, hemiGround: 0x4a3434, hemiI: 0.7,  fog: [110, 560], lamps: 0.8 },
  { t: 1260, el: -0.2,  top: 0x0a1230, mid: 0x1e2850, bottom: 0x3a3456, sun: 0x8fa8ff, sunI: 0.4,  hemiSky: 0x40508a, hemiGround: 0x1a161e, hemiI: 0.4,  fog: [95, 500],  lamps: 1 },
];

const DAY = 1440;
const lerp = (a, b, k) => a + (b - a) * k;
function lerpHex(a, b, k) {
  const ch = s => [(a >> s) & 255, (b >> s) & 255];
  return [16, 8, 0].reduce((o, s) => { const [x, y] = ch(s); return o | (Math.round(lerp(x, y, k)) << s); }, 0);
}

/** Look of the world at `min` minutes after midnight (any number; wraps around the day). */
export function daylightAt(min) {
  const m = ((min % DAY) + DAY) % DAY;
  let i = KEYS.length - 1;
  while (i > 0 && KEYS[i].t > m) i--;
  const a = KEYS[i], b = KEYS[(i + 1) % KEYS.length];
  const span = ((b.t - a.t + DAY) % DAY) || DAY;
  const raw = ((m - a.t + DAY) % DAY) / span;
  const k = raw * raw * (3 - 2 * raw); // smoothstep so transitions ease in and out
  const el = lerp(a.el, b.el, k);
  // the sun rises in the east (+x), crosses south and sets over the sea (-x); at night the moon takes over the same light
  const day = el > -0.02;
  const az = day ? Math.PI * Math.min(1, Math.max(0, (m - 400) / (1190 - 400))) : Math.PI * 0.3;
  const lightEl = day ? Math.max(0.06, el) : 0.35; // keep a usable shadow angle at dawn/dusk and by moonlight
  const r = Math.sqrt(1 - lightEl * lightEl);
  return {
    minutes: m,
    elevation: el,
    isNight: !day,
    sunDir: [Math.cos(az) * r, lightEl, 0.8 * Math.sin(az) * r + 0.2],
    skySunDir: [Math.cos(az) * Math.sqrt(1 - Math.min(0.99, el * el)), el, 0.8 * Math.sin(az) + 0.2],
    top: lerpHex(a.top, b.top, k), mid: lerpHex(a.mid, b.mid, k), bottom: lerpHex(a.bottom, b.bottom, k),
    sunColor: lerpHex(a.sun, b.sun, k), sunIntensity: lerp(a.sunI, b.sunI, k),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, k), hemiGround: lerpHex(a.hemiGround, b.hemiGround, k), hemiIntensity: lerp(a.hemiI, b.hemiI, k),
    fogNear: lerp(a.fog[0], b.fog[0], k), fogFar: lerp(a.fog[1], b.fog[1], k),
    lamps: lerp(a.lamps, b.lamps, k),
  };
}

/** Minutes from a "HH:MM" string (for the ?time= test switch), or null. */
export function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}
