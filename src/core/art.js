// AI-generated art lives in src/art (fetched with `npm run art`).
// Vite inlines whatever is there; missing files fall back to drawn placeholders.
const files = import.meta.glob('../art/*.{png,jpg,jpeg,webp}', { eager: true, query: '?url', import: 'default' });
const byName = {};
for (const [k, v] of Object.entries(files)) byName[k.split('/').pop().replace(/\.\w+$/, '')] = v;

export const art = name => byName[name] || null;

/** <img> for a portrait, or a coloured initials badge when the art is missing. */
export function portrait(name, label, cls = 'portrait') {
  const u = art(name);
  if (u) return `<img class="${cls}" src="${u}" alt="${label}">`;
  const ini = label.replace(/^(Dr\.|Mr\.|Mrs\.|Hajj)\s*/, '').split(/\s+/).map(w => w[0]).slice(0, 2).join('');
  return `<div class="${cls} ph" aria-label="${label}"><span>${ini}</span></div>`;
}
export function bg(name, fallback) {
  const u = art(name);
  return u ? `background-image:linear-gradient(rgba(3,18,17,.25),rgba(3,18,17,.55)),url("${u}")` : `background:${fallback}`;
}
