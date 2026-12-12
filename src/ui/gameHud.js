// The open-world HUD shared by every gameplay scene, plus the smartphone (P / Esc), mission
// briefings and the "mission complete" screen. One instance lives for the whole game.
import { clock } from '../core/career.js';
import { levelFor, levelProgress, titleFor, grant } from '../core/progress.js';
import { ITEMS, KIT, NOTES } from '../data/items.js';
import { PEOPLE } from '../data/story.js';
import { art } from '../core/art.js';
import { audio } from '../core/audio.js';
import { newVitals, starsLit, cooling, MAX_HEAT } from '../core/vitals.js';

const PLAY = new Set(['home', 'garage', 'city', 'place', 'hospital']);
const ICON = {
  missions: '<svg viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7l5 5-5 5-5-5z" fill="currentColor"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M12 22s7-7.5 7-13a7 7 0 1 0-14 0c0 5.5 7 13 7 13z" fill="currentColor"/><circle cx="12" cy="9" r="2.6" fill="#0b1416"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2.5" fill="currentColor"/><path d="M9 7V5h6v2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 10v7M8.5 13.5h7" stroke="#0b1416" stroke-width="2.2"/></svg>',
  profile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.2" fill="currentColor"/><path d="M3.5 21c1-4.6 4.4-7 8.5-7s7.5 2.4 8.5 7z" fill="currentColor"/></svg>',
  contacts: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" fill="currentColor"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9 4.7v-2.4l-2.4-.6-.6-1.5 1.3-2.1-1.7-1.7-2.1 1.3-1.5-.6L13.4 3h-2.4l-.6 2.4-1.5.6-2.1-1.3-1.7 1.7 1.3 2.1-.6 1.5L3 10.8v2.4l2.4.6.6 1.5-1.3 2.1 1.7 1.7 2.1-1.3 1.5.6.6 2.4h2.4l.6-2.4 1.5-.6 2.1 1.3 1.7-1.7-1.3-2.1.6-1.5z" fill="currentColor"/></svg>',
  // rounded five-point star with a cut-out core, so lit and unlit read clearly at small sizes
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.7 5.9 6.4.7-4.8 4.4 1.3 6.4L12 16.8 6.4 20l1.3-6.4L2.9 9.2l6.4-.7z" stroke-linejoin="round"/><circle cx="12" cy="11.8" r="2.3"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" fill="currentColor"/><path d="M12 10.2v5.2M9.4 12.8h5.2" stroke="#0b1416" stroke-width="2.2"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2.5 20 5.6v6c0 5-3.5 8.6-8 10-4.5-1.4-8-5-8-10v-6z" fill="currentColor"/><path d="M12 6v12" stroke="#0b1416" stroke-width="1.6" opacity=".55"/></svg>',
  exit: '<svg viewBox="0 0 24 24"><path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 7l5 5-5 5M20 12H9" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
};

export class GameHud {
  constructor(game) {
    this.game = game;
    this.el = document.createElement('div'); this.el.className = 'ghud';
    this.el.innerHTML = `
      <div class="gh-mission"><div class="gh-kind"><i class="gh-diamond"></i><span class="gh-code">MAIN MISSION</span></div><b class="gh-title"></b>
        <div class="gh-obj"><i class="gh-dot"></i><span class="gh-objt"></span><em class="gh-dist"></em></div><small class="gh-hint"></small></div>
      <div class="gh-status"><div class="gh-heat" title="Heat: reckless driving draws attention">${Array.from({ length: MAX_HEAT }, () => `<i>${ICON.star}</i>`).join('')}</div><div class="gh-time"></div><div class="gh-cash"></div>
        <div class="gh-lvl"><span class="gh-lvn"></span><div class="gh-xp"><i></i></div></div><div class="gh-rep"><small>Reputation</small><div class="gh-repbar"><i></i></div></div></div>
      <div class="gh-vitals"><div class="gh-bar gh-hp"><i class="gh-ic">${ICON.heart}</i><div class="gh-track"><b></b><u></u></div></div>
        <div class="gh-bar gh-ar"><i class="gh-ic">${ICON.shield}</i><div class="gh-track"><b></b></div></div></div>
      <button class="gh-phonebtn" title="Phone (P)">${ICON.missions}<span>P</span></button>
      <div class="gh-phone"><div class="ph-notch"></div><div class="ph-bar"><span class="ph-clock"></span><span>▂▄▆ ▮</span></div><div class="ph-body"></div><div class="ph-home"></div></div>
      <div class="gh-overlay"></div>`;
    document.body.appendChild(this.el);
    this.$ = s => this.el.querySelector(s);
    this.$('.gh-phonebtn').onclick = () => this.togglePhone();
    this.$('.ph-home').onclick = () => this.app('home');
    this.phoneOpen = false;
  }

  // ------------------------------------------------------------------ HUD
  update(dt) {
    const g = this.game, play = PLAY.has(g.sceneName) && g.career && g.shift;
    this.el.classList.toggle('on', !!play);
    if (!play) { if (this.phoneOpen) this.togglePhone(false); document.body.classList.remove('heat-on'); return; }
    const c = g.career, sh = g.shift, m = sh.mission, o = g.missions.current();
    this.$('.gh-code').textContent = m ? (m.done ? 'FREE ROAM' : `MAIN MISSION · ${m.code}`) : 'FREE ROAM';
    this.$('.gh-title').textContent = m && !m.done ? m.title : 'Your day, your way';
    const hint = g.scene?.hud?.querySelector?.('.hobj')?.textContent || '';
    this.$('.gh-objt').textContent = o ? o.text : (hint || 'Press P for your phone · M for the map');
    this.$('.gh-hint').textContent = o && hint && hint !== o.text ? hint : '';
    const d = g.scene?.hudDistance?.();
    this.$('.gh-dist').textContent = d != null ? `${Math.round(d)} m` : '';
    this.$('.gh-time').textContent = clock(sh.clock);
    this.$('.gh-cash').textContent = `${c.money.toLocaleString('fr-MA')} MAD`;
    const xp = c.xp || 0, lvl = levelFor(xp);
    this.$('.gh-lvn').textContent = `LV ${lvl} · ${titleFor(lvl)}`;
    this.$('.gh-xp i').style.width = `${Math.round(levelProgress(xp) * 100)}%`;
    this.$('.gh-repbar i').style.width = `${c.rep}%`;
    // interaction prompts: show the key as a keycap ("E · Enter" → [E] Enter)
    const pr = g.scene?.hud?.querySelector?.('.prompt');
    if (pr && /^[A-Z] · /.test(pr.textContent)) { const t = pr.textContent; pr.innerHTML = `<kbd>${t[0]}</kbd>${t.slice(4)}`; }
    this.updateVitals(sh.vitals ||= newVitals(), dt, !!g.scene?.hud?.querySelector?.('.minimap'));
    if (this.phoneOpen) this.$('.ph-clock').textContent = clock(sh.clock);
  }
  /** Health, armor and the heat stars. hasMap: lift the bars above the scene's minimap. */
  updateVitals(v, dt, hasMap) {
    this.el.classList.toggle('gh-hasmap', hasMap);
    const hp = this.$('.gh-hp'), track = hp.querySelector('.gh-track');
    track.querySelector('b').style.width = `${v.health}%`;
    // the pale "lag" bar trails behind fresh damage so a hit is readable at a glance
    this.lagHp = Math.max(v.health, (this.lagHp ?? v.health) - 30 * dt);
    track.querySelector('u').style.width = `${this.lagHp}%`;
    hp.classList.toggle('low', v.health < 30);
    if (v.health < (this.lastHp ?? v.health) - 0.5) { hp.classList.remove('hit'); void hp.offsetWidth; hp.classList.add('hit'); }
    this.lastHp = v.health;
    this.$('.gh-ar .gh-track b').style.width = `${v.armor}%`;
    this.$('.gh-ar').classList.toggle('empty', v.armor < 1);
    const lit = starsLit(v), heat = this.$('.gh-heat');
    heat.querySelectorAll('i').forEach((s, i) => s.classList.toggle('lit', i < lit));
    heat.classList.toggle('rising', v.rising > 0);
    heat.classList.toggle('cooling', cooling(v));
    heat.classList.toggle('hot', lit > 0);
    document.body.classList.toggle('heat-on', lit > 0);
    if (lit > (this.lastStars ?? 0)) audio.tick?.();
    this.lastStars = lit;
  }
  flashObjective() { const el = this.$('.gh-mission'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); audio.chime?.(); }

  // ------------------------------------------------------------------ full-screen moments
  overlay(html) { const o = this.$('.gh-overlay'); o.innerHTML = html; o.classList.add('on'); return o; }
  closeOverlay() { const o = this.$('.gh-overlay'); o.classList.remove('on'); setTimeout(() => { if (!o.classList.contains('on')) o.innerHTML = ''; }, 500); }
  /** Mission briefing card. Resolves when the player starts. */
  briefing(m) {
    const o = this.overlay(`<div class="mb"><div class="mb-code"><i class="gh-diamond"></i>${m.code}</div><h1>${m.title}</h1><p>${m.intro}</p>
      <ol>${m.objectives.map(x => `<li>${x.text}</li>`).join('')}</ol>
      <div class="mb-rw"><span>+${m.reward.xp} XP</span><span>+${m.reward.rep} reputation</span><span>+${m.reward.money} MAD</span></div><button class="pri">Start mission</button></div>`);
    return new Promise(r => o.querySelector('button').onclick = () => { audio.unlock?.(); this.closeOverlay(); r(); });
  }
  missionComplete(m, res) {
    audio.fanfare?.();
    const o = this.overlay(`<div class="mc"><small>${m.code}</small><h1>MISSION COMPLETE</h1><h2>${m.title}</h2>
      <div class="mc-rw"><b>+${m.reward.xp} XP</b><b>+${m.reward.rep} reputation</b><b>+${m.reward.money} MAD</b></div>
      ${res.levelUp ? `<div class="mc-lv">Level up! You are now level ${res.level} · ${titleFor(res.level)}</div>` : ''}<small class="mc-cont">Click to continue</small></div>`);
    o.classList.add('mc-on');
    const close = () => { o.classList.remove('mc-on'); this.closeOverlay(); };
    o.onclick = close; setTimeout(close, 5200);
  }
  levelToast(text) { const t = document.createElement('div'); t.className = 'gh-xptoast'; t.textContent = text; this.el.appendChild(t); setTimeout(() => t.remove(), 2600); }
  reward(r, why) { const res = grant(this.game.career, r); this.levelToast(`${why} · +${r.xp || 0} XP`); if (res.levelUp) this.levelToast(`Level up! Level ${res.level} · ${titleFor(res.level)}`); this.game.save(); return res; }

  // ------------------------------------------------------------------ smartphone
  togglePhone(force) {
    const open = force ?? !this.phoneOpen; if (open === this.phoneOpen) return;
    if (open && !PLAY.has(this.game.sceneName)) return;
    this.phoneOpen = open; this.$('.gh-phone').classList.toggle('on', open); open ? audio.notify?.() : audio.tick?.();
    if (open) this.app('home');
  }
  app(name) {
    const g = this.game, c = g.career, sh = g.shift, b = this.$('.ph-body'), wall = art('phone-wallpaper');
    this.$('.gh-phone').style.backgroundImage = wall ? `linear-gradient(rgba(5,12,16,.35),rgba(5,12,16,.75)),url('${wall}')` : '';
    const back = '<button class="ph-back">‹ Back</button>';
    if (name === 'home') {
      b.innerHTML = `<div class="ph-brand"><svg viewBox="0 0 60 20"><path d="M0 10h14l3-7 5 14 4-11 3 4h31" fill="none" stroke="#5dffa8" stroke-width="2"/></svg><b>SBITAR 36</b></div>
        <div class="ph-grid">${[['missions', 'Missions'], ['map', 'Map'], ['bag', 'Inventory'], ['profile', 'Profile'], ['contacts', 'Contacts'], ['settings', 'Settings'], ['exit', 'Exit']].map(([k, n]) => `<button class="ph-app" data-a="${k}"><i>${ICON[k]}</i><span>${n}</span></button>`).join('')}</div>`;
      b.querySelectorAll('.ph-app').forEach(x => x.onclick = () => { audio.tick?.(); this.app(x.dataset.a); });
      return;
    }
    if (name === 'missions') {
      const m = sh.mission, todo = g.scene?.todayList?.() || (sh.errands || []).map(e => ({ title: e.title, done: e.done, place: e.place }));
      b.innerHTML = `${back}<h3>Missions</h3>${m ? `<div class="ph-card"><small>${m.code}${m.done ? ' · complete' : ''}</small><b>${m.title}</b><ul class="ph-obj">${m.objectives.map(o => `<li class="${o.done ? 'done' : ''}">${o.text}</li>`).join('')}</ul></div>` : ''}
        <h4>Today in Dar Lbida</h4><ul class="ph-list">${todo.map(t => `<li class="${t.done ? 'done' : ''}"><span>${t.title}</span>${!t.done && t.place ? `<button data-p="${t.place}">GPS</button>` : ''}</li>`).join('')}</ul>`;
      b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => this.setGps(x.dataset.p));
    }
    if (name === 'map') {
      const pl = this.places();
      b.innerHTML = `${back}<h3>Map</h3>${g.sceneName === 'city' ? '<button class="ph-wide pri" data-big>Open full map (M)</button>' : '<p class="ph-mut">Pick a destination. The route appears when you’re out in the city.</p>'}
        <ul class="ph-list">${pl.map(p => `<li><i style="background:${p.color}"></i><span>${p.name}</span><button data-p="${p.id}" class="${sh.waypoint?.id === p.id ? 'on' : ''}">${sh.waypoint?.id === p.id ? 'GPS on' : 'GPS'}</button></li>`).join('')}</ul>`;
      b.querySelector('[data-big]')?.addEventListener('click', () => { this.togglePhone(false); g.scene.map?.open(); });
      b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { this.setGps(x.dataset.p); this.app('map'); });
    }
    if (name === 'bag') {
      const inv = this.inventory(), sheet = art('inventory-sheet');
      b.innerHTML = `${back}<h3>Inventory</h3><div class="ph-inv">${inv.map((it, i) => `<button data-i="${i}" class="ph-it">${it.sheet != null && sheet ? `<i style="background-image:url('${sheet}');background-position:${(it.sheet % 3) * 50}% ${Math.floor(it.sheet / 3) * 50}%"></i>` : `<i class="ph-emo">${it.emoji || '▣'}</i>`}<span>${it.name}</span>${it.n > 1 ? `<em>×${it.n}</em>` : ''}</button>`).join('') || '<p class="ph-mut">Empty. Your stethoscope and badge are on your desk at home.</p>'}</div><div class="ph-detail"></div>`;
      b.querySelectorAll('.ph-it').forEach(x => x.onclick = () => { const it = inv[+x.dataset.i]; b.querySelectorAll('.ph-it').forEach(y => y.classList.toggle('sel', y === x)); this.itemDetail(it); });
    }
    if (name === 'profile') {
      const xp = c.xp || 0, lvl = levelFor(xp), pic = art('avatar-' + c.avatar);
      const bar = (label, v) => `<div class="ph-stat"><span>${label}</span><b>${Math.round(v)}</b><div><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div></div>`;
      b.innerHTML = `${back}<div class="ph-prof">${pic ? `<img src="${pic}">` : ''}<div><b>Dr. ${c.avatar[0].toUpperCase() + c.avatar.slice(1)}</b><small>LV ${lvl} · ${titleFor(lvl)}</small><small>${xp} XP · day ${c.day}</small></div></div>
        ${bar('Reputation', c.rep)}${bar('Medical knowledge', c.knowledge || 0)}${bar('Fitness', c.fitness ?? 50)}${bar('Level progress', levelProgress(xp) * 100)}
        <div class="ph-kv"><span>Savings</span><b>${c.money} MAD</b><span>Missions completed</span><b>${c.missionsDone || 0}</b><span>Best operations</span><b>${Object.entries(c.best || {}).map(([k, v]) => `${k} ${'★'.repeat(v)}`).join(' · ') || '—'}</b></div>`;
    }
    if (name === 'contacts') {
      const keys = ['khadija', 'chief', 'reda', 'fatima', 'abdellah'].filter(k => PEOPLE[k]);
      const LINES = { khadija: 'Doctor! Don’t forget to eat something today.', chief: 'I’m in a meeting. If it’s urgent, be in theatre, not on the phone.', reda: 'Salma says hello! Coffee soon, I insist.', fatima: 'Omar is sleeping well. Thank you again, doctor.', abdellah: 'The sea was calm this morning. I owe you a fish, doctor.' };
      b.innerHTML = `${back}<h3>Contacts</h3><ul class="ph-list">${keys.map(k => `<li>${art(PEOPLE[k].art) ? `<img class="ph-av" src="${art(PEOPLE[k].art)}">` : ''}<span>${PEOPLE[k].name}<small>${'♥'.repeat(Math.max(0, Math.min(5, 2 + (c.trust?.[k] || 0))))}</small></span><button data-k="${k}">Call</button></li>`).join('')}</ul><p class="ph-call"></p>`;
      b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { const k = x.dataset.k; b.querySelector('.ph-call').textContent = `${PEOPLE[k].name.split(',')[0]}: “${LINES[k]}”`; audio.speak?.(LINES[k], PEOPLE[k].voice); });
    }
    if (name === 'settings') {
      const q = g.quality;
      b.innerHTML = `${back}<h3>Settings</h3><h4>Graphics</h4><div class="ph-seg">${['Low', 'Medium', 'High'].map((n, i) => `<button data-q="${i}" class="${q.level === i && !q.auto ? 'on' : ''}">${n}</button>`).join('')}<button data-q="auto" class="${q.auto ? 'on' : ''}">Auto</button></div>
        <h4>Controls</h4><button class="ph-wide" data-cam>${g.input.cameraOn ? 'Webcam hand tracking: on' : 'Turn on webcam hand tracking'}</button>
        <p class="ph-mut">WASD move · Shift run · E interact · M map · P phone · H horn · Space handbrake · G graphics</p><button class="ph-wide" data-save>Save game</button>`;
      b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => { if (x.dataset.q === 'auto') q.auto = true; else { q.auto = false; q.level = +x.dataset.q; } g.applyQuality(); this.app('settings'); });
      b.querySelector('[data-cam]').onclick = async e => { const t = e.target; t.textContent = 'Starting…'; try { await g.input.enableCamera(s => t.textContent = s); t.textContent = 'Webcam hand tracking: on'; } catch (err) { t.textContent = err.message || 'Camera unavailable'; } };
      b.querySelector('[data-save]').onclick = e => { g.save(); e.target.textContent = 'Saved ✓'; };
    }
    if (name === 'exit') {
      b.innerHTML = `${back}<h3>Leave the game?</h3><p class="ph-mut">Your career is saved at the start of every day and after every operation.</p><button class="ph-wide pri" data-x>Save and quit to the title screen</button>`;
      b.querySelector('[data-x]').onclick = () => { g.save(); this.togglePhone(false); g.go('title'); };
    }
    b.querySelector('.ph-back')?.addEventListener('click', () => this.app('home'));
  }
  places() {
    const g = this.game, C = g.cityLayout, H = C.hospital;
    const ICON2 = { mall: '#c08cff', salon: '#ff7eb6', cafe: '#ffb057', market: '#e8443a' };
    return [{ id: 'hospital', name: 'Sbitar 36', color: '#ff5a5a', x: H.entrance.x, z: H.entrance.z + 2, park: H.parking },
      ...C.places.map(p => ({ ...p, color: ICON2[p.id] || p.color })),
      { id: 'home', name: 'Home', color: '#5fa8ff', x: C.home.door.x, z: C.home.door.z, park: C.home.car }];
  }
  setGps(id) {
    const p = this.places().find(x => x.id === id); if (!p) return;
    this.game.shift.waypoint = { id: p.id, name: p.name, color: p.color, x: p.x, z: p.z, park: p.park || null };
    audio.tick?.(); this.levelToast(`GPS set: ${p.name}`);
  }
  inventory() {
    const c = this.game.career, out = [];
    if (c.kit) for (const k of KIT) out.push({ id: k, ...ITEMS[k], n: 1 });
    const counts = {}; for (const id of c.inv || []) counts[id] = (counts[id] || 0) + 1;
    const NAMES = { groceries: 'Weekly groceries', breakfast: 'Bread, eggs and amlou', cereal: 'Box of cereal', tuna: 'Tins of tuna', soda: 'Cold drinks', fruit: 'Fresh fruit', tea: 'Green tea and mint', shirt: 'Linen shirt', scarf: 'Silk scarf (gift)', shoes: 'Leather shoes', 'argan-box': 'Argan oil gift box', perfume: 'Orange-blossom perfume', medicine: 'Hajj Abdellah’s medicine', kit: 'First-aid kit', water: 'Water' };
    const EMO = { groceries: '🛒', breakfast: '🥖', cereal: '🥣', tuna: '🥫', soda: '🥤', fruit: '🍊', tea: '🍵', shirt: '👔', scarf: '🧣', shoes: '👞', 'argan-box': '🎁', perfume: '🌸', medicine: '💊', kit: '🩹' };
    for (const [id, n] of Object.entries(counts)) if (NAMES[id] && !ITEMS[id]) out.push({ id, name: NAMES[id], emoji: EMO[id], n, desc: 'Bought in Dar Lbida.' });
    return out;
  }
  itemDetail(it) {
    const d = this.$('.ph-detail'), c = this.game.career;
    d.innerHTML = `<b>${it.name}</b><p>${it.desc}</p>${it.use ? `<button class="ph-wide">${it.use}</button>` : ''}<p class="ph-res"></p>`;
    const btn = d.querySelector('button'); if (!btn) return;
    btn.onclick = () => {
      const res = d.querySelector('.ph-res');
      if (it.id === 'stethoscope') { audio.tone?.(70, 0.12, 0.25); setTimeout(() => audio.tone?.(60, 0.1, 0.2), 260); res.textContent = 'Lub-dub. Your own heart, a little fast: first-week nerves.'; }
      if (it.id === 'bp') res.textContent = `${112 + Math.round(Math.random() * 12)}/${72 + Math.round(Math.random() * 8)} mmHg. All good.`;
      if (it.id === 'thermo') res.textContent = '36.8 °C. No fever.';
      if (it.id === 'notebook') res.textContent = NOTES[Math.floor(Math.random() * NOTES.length)];
      if (it.id === 'water') { const today = this.game.shift.day; if (c.drank === today) res.textContent = 'Already had plenty today.'; else { c.drank = today; this.reward({ xp: 5, fitness: 2 }, 'Hydrated'); res.textContent = 'Refreshing. Fitness +2'; } }
    };
  }
}
