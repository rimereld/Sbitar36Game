// Procedural facades for Dar Lbida's mid-rise buildings.
// Each style is painted once on a canvas: colour, a height map (turned into a normal map, so window
// recesses, frames and mouldings catch the sun), and a roughness map (glass is glossy, so it
// reflects the sky through the scene's environment map). One tile = 4 bays × 2 floors (12.8 × 6.4 m).
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

export const BAY = 3.2, FLOOR = 3.2, SHOP_H = 4.2;
export const TILE_W = 4 * BAY, TILE_H = 2 * FLOOR;
const W = 1024, H = 512, U = 256; // px per bay / floor

function layers(w = W, h = H) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const col = mk(), hgt = mk(), rgh = mk();
  const C = col.getContext('2d'), Hc = hgt.getContext('2d'), R = rgh.getContext('2d');
  Hc.fillStyle = 'rgb(128,128,128)'; Hc.fillRect(0, 0, w, h);
  R.fillStyle = 'rgb(235,235,235)'; R.fillRect(0, 0, w, h);
  // paint the same rectangle on all three layers: colour, height (0..255), roughness (0..255)
  const rect = (x, y, ww, hh, color, height = null, rough = null) => {
    if (color) { C.fillStyle = color; C.fillRect(x, y, ww, hh); }
    if (height !== null) { Hc.fillStyle = `rgb(${height},${height},${height})`; Hc.fillRect(x, y, ww, hh); }
    if (rough !== null) { R.fillStyle = `rgb(${rough},${rough},${rough})`; R.fillRect(x, y, ww, hh); }
  };
  return { col, hgt, rgh, C, Hc, R, rect, w, h };
}

function plaster(L, base, rng) {
  L.C.fillStyle = base; L.C.fillRect(0, 0, L.w, L.h);
  for (let i = 0; i < 9000; i++) { L.C.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${rng() * 0.05})`; L.C.fillRect(rng() * L.w, rng() * L.h, 2 + rng() * 3, 2 + rng() * 3); }
  for (let i = 0; i < 2600; i++) { const v = 118 + rng() * 20 | 0; L.Hc.fillStyle = `rgb(${v},${v},${v})`; L.Hc.fillRect(rng() * L.w, rng() * L.h, 2, 2); }
}
function glass(L, x, y, w, h, rng, lit = 0) {
  const g = L.C.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#9fb3c4'); g.addColorStop(0.45, '#56697a'); g.addColorStop(1, '#2b3641');
  L.C.fillStyle = g; L.C.fillRect(x, y, w, h);
  if (lit) { L.C.fillStyle = `rgba(255,214,150,${0.25 + rng() * 0.3})`; L.C.fillRect(x, y + h * 0.35, w, h * 0.65); }
  if (rng() < 0.55) { L.C.fillStyle = `rgba(240,236,226,${0.55 + rng() * 0.3})`; L.C.fillRect(x, y, w, h * (0.15 + rng() * 0.35)); } // curtains
  L.rect(x, y, w, h, null, 50, 25);
}
function streak(L, x, y, w, len, rng) { // rain stain under a sill
  const g = L.C.createLinearGradient(0, y, 0, y + len); g.addColorStop(0, 'rgba(60,50,40,.22)'); g.addColorStop(1, 'rgba(60,50,40,0)');
  L.C.fillStyle = g; L.C.fillRect(x + w * 0.2 + rng() * w * 0.2, y, w * 0.35, len);
}

const STYLES = {
  // Casablanca Art Deco: tall framed windows, mouldings, wrought-iron balconies, pilasters
  deco(L, rng) {
    plaster(L, '#f6f2ea', rng);
    for (let f = 0; f < 2; f++) {
      const y0 = f * U;
      L.rect(0, y0 + U - 18, W, 18, '#ece5d8', 175, 240); L.rect(0, y0 + U - 20, W, 2, 'rgba(0,0,0,.18)', 200);
      for (let b = 0; b < 4; b++) {
        const x0 = b * U;
        L.rect(x0, y0, 14, U - 18, '#efe8dc', 160); // pilaster
        L.rect(x0 + 62, y0 + 30, 132, 178, '#e3dccd', 165, 220);   // frame
        glass(L, x0 + 72, y0 + 40, 112, 160, rng, rng() < 0.15);
        L.rect(x0 + 126, y0 + 40, 4, 160, '#e9e3d6', 150); L.rect(x0 + 72, y0 + 96, 112, 4, '#e9e3d6', 150);
        L.rect(x0 + 56, y0 + 206, 144, 8, '#dad2c2', 190); // sill
        streak(L, x0 + 60, y0 + 214, 140, 40, rng);
        if ((b + f) % 2 === 0) { // balcony: slab + railing
          L.rect(x0 + 40, y0 + 214, 176, 10, '#d8d0c0', 230, 230);
          L.C.fillStyle = '#26282a'; L.Hc.fillStyle = 'rgb(215,215,215)';
          L.C.fillRect(x0 + 40, y0 + 150, 176, 5); L.Hc.fillRect(x0 + 40, y0 + 150, 176, 5);
          for (let k = 0; k <= 16; k++) { L.C.fillRect(x0 + 40 + k * 11, y0 + 150, 3, 64); L.Hc.fillRect(x0 + 40 + k * 11, y0 + 150, 3, 64); }
          L.C.strokeStyle = '#26282a'; L.C.lineWidth = 2; for (let k = 0; k < 4; k++) { L.C.beginPath(); L.C.arc(x0 + 62 + k * 44, y0 + 184, 12, 0, 7); L.C.stroke(); }
        }
      }
    }
  },
  // Residential block: shutters, air conditioners, satellite dishes, laundry
  shutters(L, rng, shutter = '#2f6f73') {
    plaster(L, '#f3ece0', rng);
    for (let f = 0; f < 2; f++) {
      const y0 = f * U;
      L.rect(0, y0 + U - 10, W, 10, '#e8dfcf', 165);
      for (let b = 0; b < 4; b++) {
        const x0 = b * U, wx = x0 + 78, wy = y0 + 48, ww = 100, wh = 136, mode = rng();
        L.rect(wx - 8, wy - 8, ww + 16, wh + 16, '#e7dfd0', 160);
        glass(L, wx, wy, ww, wh, rng, rng() < 0.12);
        const louvre = (x, y, w, h) => { L.rect(x, y, w, h, shutter, 175, 200); L.C.fillStyle = 'rgba(0,0,0,.25)'; for (let k = y + 6; k < y + h; k += 9) L.C.fillRect(x + 3, k, w - 6, 2); L.Hc.fillStyle = 'rgb(150,150,150)'; for (let k = y + 6; k < y + h; k += 9) L.Hc.fillRect(x + 3, k, w - 6, 2); };
        if (mode < 0.35) { louvre(wx, wy, ww / 2 - 1, wh); louvre(wx + ww / 2 + 1, wy, ww / 2 - 1, wh); } // closed
        else if (mode < 0.7) { louvre(wx - 54, wy, 50, wh); louvre(wx + ww + 4, wy, 50, wh); }      // open
        else louvre(wx, wy, ww, wh * (0.3 + rng() * 0.4));                                            // roller half down
        L.rect(wx - 12, wy + wh + 8, ww + 24, 8, '#d9d0bf', 200);
        streak(L, wx - 10, wy + wh + 16, ww + 20, 46, rng);
        if (rng() < 0.4) { // air conditioner under the window
          const ax = x0 + (rng() < 0.5 ? 18 : 196), ay = y0 + 150;
          L.rect(ax, ay, 46, 34, '#dcdcd8', 215, 140); L.C.strokeStyle = '#8a8a86'; L.C.lineWidth = 2; L.C.beginPath(); L.C.arc(ax + 30, ay + 17, 11, 0, 7); L.C.stroke();
          L.C.fillStyle = 'rgba(70,60,50,.25)'; L.C.fillRect(ax + 20, ay + 34, 3, 60);
        }
        if (rng() < 0.18) { // satellite dish
          const sx = x0 + 30 + rng() * 30, sy = y0 + 30; L.C.fillStyle = '#e9e9e6'; L.C.beginPath(); L.C.ellipse(sx, sy, 20, 24, -0.4, 0, 7); L.C.fill();
          L.Hc.fillStyle = 'rgb(220,220,220)'; L.Hc.beginPath(); L.Hc.ellipse(sx, sy, 20, 24, -0.4, 0, 7); L.Hc.fill(); L.C.fillStyle = '#888'; L.C.fillRect(sx - 2, sy + 18, 4, 16);
        }
        if (rng() < 0.12) { // laundry line
          L.C.strokeStyle = '#555'; L.C.lineWidth = 1; L.C.beginPath(); L.C.moveTo(wx - 10, wy + wh + 4); L.C.lineTo(wx + ww + 10, wy + wh + 4); L.C.stroke();
          for (let k = 0; k < 4; k++) { L.C.fillStyle = ['#c84a3a', '#f1f1f1', '#3a6ea5', '#e8c547'][(k + b) % 4]; L.C.fillRect(wx + k * 26, wy + wh + 4, 18, 22 + rng() * 14); }
        }
      }
    }
  },
  // Modern apartments/offices: ribbon windows over concrete spandrels
  modern(L, rng) {
    plaster(L, '#e9e7e2', rng);
    for (let f = 0; f < 2; f++) {
      const y0 = f * U;
      L.rect(0, y0, W, 70, '#dedbd4', 175, 235); L.rect(0, y0 + 68, W, 3, 'rgba(0,0,0,.2)', 200);
      glass(L, 0, y0 + 74, W, 176, rng, 0);
      for (let k = 0; k < 16; k++) { if (rng() < 0.2) { L.C.fillStyle = 'rgba(255,214,150,.35)'; L.C.fillRect(k * 64, y0 + 120, 64, 130); } }
      for (let k = 0; k <= 16; k++) L.rect(k * 64 - 3, y0 + 74, 6, 176, '#7d8488', 165, 90);
      L.rect(0, y0 + 248, W, 8, '#d0ccc4', 195);
    }
  },
};

/** Shop fronts for the ground floor: signboards, glazing, roller shutters, a door. Tile = 4 shops. */
const SHOPS = [
  ['PHARMACIE', '#1f8a4c', 'صيدلية'], ['CAFÉ DU PORT', '#7a3b22', 'مقهى'], ['BOULANGERIE', '#b5651d', 'مخبزة'], ['HANOUT', '#2b5d8a', 'حانوت'],
  ['TÉLÉBOUTIQUE', '#d8432f', ''], ['PÂTISSERIE', '#c05a8a', 'حلويات'], ['OPTIQUE', '#1d6f73', ''], ['LIBRAIRIE', '#5b4a8a', 'مكتبة'],
  ['SNACK', '#e0a020', ''], ['COIFFEUR', '#333a40', 'حلاق'], ['BANQUE', '#16486b', 'بنك'], ['QUINCAILLERIE', '#6b4630', ''],
];
function shopTile(rng, offset) {
  const SH = Math.round(U * SHOP_H / BAY), L = layers(W, SH);
  plaster(L, '#ddd5c6', rng);
  for (let b = 0; b < 4; b++) {
    const x0 = b * U, [name, color, ar] = SHOPS[(offset + b) % SHOPS.length];
    L.rect(x0 + 6, 18, U - 12, 58, color, 190, 160);
    L.C.fillStyle = '#fff'; L.C.font = `700 ${name.length > 11 ? 24 : 30}px Rubik, Arial, sans-serif`; L.C.textAlign = 'center'; L.C.textBaseline = 'middle';
    L.C.fillText(name, x0 + U / 2, ar ? 38 : 47); if (ar) { L.C.font = '600 20px Arial, sans-serif'; L.C.fillText(ar, x0 + U / 2, 62); }
    if (name === 'PHARMACIE') { L.C.fillStyle = '#3ce07a'; L.C.fillRect(x0 + 18, 34, 26, 8); L.C.fillRect(x0 + 27, 25, 8, 26); }
    const closed = rng() < 0.3;
    if (closed) { L.rect(x0 + 14, 90, U - 28, SH - 96, '#8d9296', 160, 150); L.C.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 94; y < SH - 6; y += 7) L.C.fillRect(x0 + 14, y, U - 28, 2); if (rng() < 0.5) { L.C.fillStyle = 'rgba(30,30,30,.5)'; L.C.font = '700 22px Arial'; L.C.fillText('à louer', x0 + U / 2, SH / 2 + 30); } }
    else {
      const g = L.C.createLinearGradient(0, 90, 0, SH); g.addColorStop(0, '#5d7182'); g.addColorStop(1, '#2a2f33'); L.C.fillStyle = g; L.C.fillRect(x0 + 14, 90, U - 28, SH - 96);
      L.C.fillStyle = 'rgba(255,205,140,.35)'; L.C.fillRect(x0 + 20, 130, U - 40, SH - 140); // warm interior
      for (let k = 0; k < 6; k++) { L.C.fillStyle = ['#e8c547', '#c84a3a', '#3a6ea5', '#f1f1f1'][k % 4]; L.C.fillRect(x0 + 30 + k * 32, SH - 60 - rng() * 40, 18, 30); } // goods
      L.rect(x0 + 14, 90, U - 28, SH - 96, null, 60, 25);
      L.rect(x0 + U / 2 - 30, 100, 60, SH - 106, '#3a3f44', 70, 60); // door
      L.rect(x0 + 14, 88, U - 28, 6, '#555b60', 175); L.rect(x0 + U / 2 - 3, 100, 6, SH - 106, '#555b60', 150);
    }
    L.rect(x0, 0, 8, SH, '#cfc6b5', 175);
  }
  L.rect(0, SH - 6, W, 6, '#8c8578', 140);
  return L;
}

function normalFrom(hgt, strength = 3) {
  const w = hgt.width, h = hgt.height, src = hgt.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = out.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const nx = -dx, ny = dy, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * w + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (nz / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
function texture(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function material(L, color) {
  return new THREE.MeshStandardMaterial({
    color, map: texture(L.col, true), normalMap: texture(normalFrom(L.hgt), false), normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: texture(L.rgh, false), roughness: 1, metalness: 0.04, envMapIntensity: 1.2
  });
}

let built = null;
function build() {
  const rng = mulberry32(3636);
  const mk = (style, ...a) => { const L = layers(); STYLES[style](L, rng, ...a); return L; };
  built = {
    upper: [mk('deco'), mk('shutters', '#2f6f73'), mk('shutters', '#3b6ea5'), mk('shutters', '#6b4a2f'), mk('modern')],
    shops: [shopTile(rng, 0), shopTile(rng, 4), shopTile(rng, 8)],
    mats: new Map(),
  };
}
/** Material for a building's upper floors (style index, tint) and its shop-front ground floor. */
export function facadeMaterials(styleIdx, shopIdx, tint) {
  if (!built) build();
  const k = styleIdx + '|' + shopIdx + '|' + tint;
  if (!built.mats.has(k)) {
    const up = built.upper[styleIdx % built.upper.length], sh = built.shops[shopIdx % built.shops.length];
    // share textures between tints: clone the base material, change the colour only
    const base = built.mats.get('u' + styleIdx) || built.mats.set('u' + styleIdx, material(up, 0xffffff)).get('u' + styleIdx);
    const sbase = built.mats.get('s' + shopIdx) || built.mats.set('s' + shopIdx, material(sh, 0xffffff)).get('s' + shopIdx);
    const u = base.clone(); u.color = new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.35);
    built.mats.set(k, { upper: u, shop: sbase });
  }
  return built.mats.get(k);
}
export const STYLE_COUNT = 5;
