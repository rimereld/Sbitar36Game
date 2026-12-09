// The open city: walk to your car, drive to Sbitar 36 with GPS, handle roadside emergencies.
import * as THREE from 'three';
import { N, SIZE, ROAD, LANE, P, roadC, nearestNode, route } from '../world/cityGen.js';
import { buildCity, makeMarker } from '../world/cityBuild.js';
import { addSky, addReflections } from '../world/env.js';
import { Character, LOOKS, randomLook, makePerson, randomPerson } from '../world/character.js';
import { makeCar, makeAmbulance, spinWheels } from '../world/vehicles.js';
import { carById, makeRealCar } from '../world/carModels.js';
import { Traffic, Pedestrians } from '../world/npcs.js';
import { TrafficLights } from '../world/trafficLights.js';
import { Streamer } from '../world/streaming.js';
import { districtZone, hasDistrict, DISTRICT } from '../world/district.js';
import { newVitals, damage, addHeat, tickVitals } from '../core/vitals.js';
import { collideBoxes, collideCircle, stepCar, stepWalker, bounce } from '../world/physics.js';
import { clock, applyEffects } from '../core/career.js';
import { avatarById } from '../data/avatars.js';
import { PEOPLE, ROADSIDE } from '../data/story.js';
import { Dialogue } from '../ui/dialogue.js';
import { makeComposer } from '../world/post.js';
import { CprUI } from '../cpr/cprUI.js';
import { audio } from '../core/audio.js';
import { loadLandmark, LANDMARK } from '../world/landmark.js';
import { CityMap } from '../ui/cityMap.js';
import { parseTime } from '../world/daylight.js';

/** Built once and reused every morning (keeps traffic and people alive between days). */
export function getWorld(game) {
  if (game.cache.city) return game.cache.city;
  const scene = new THREE.Scene(), city = game.cityLayout;
  const env = addSky(scene);
  addReflections(scene, game.renderer, 0.3);
  const cityGroup = buildCity(scene, city);
  const traffic = new Traffic(scene), peds = new Pedestrians(scene), lights = new TrafficLights(scene);
  const streamer = new Streamer();
  for (const cell of cityGroup.userData.cells) streamer.addCell(cell, cell.userData.x, cell.userData.z, 430);
  if (hasDistrict()) streamer.addZone(districtZone(scene, city.colliders));
  const world = { scene, env, traffic, peds, lights, streamer, city, clockT: 0, crossing: [], hospitalFx: cityGroup.userData.hospital, lampMat: cityGroup.userData.lampMat };
  loadLandmark(scene).then(r => { world.landmark = r; }); // Tower Bridge in the bay, loads in the background
  return (game.cache.city = world);
}

export class CityScene {
  constructor(game, params = {}) { this.game = game; this.params = params; }

  mount(root) {
    const g = this.game, W = getWorld(g);
    Object.assign(this, W);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2000);
    this.avatar = avatarById(g.career.avatar);
    root.append(g.renderer.domElement);
    root.insertAdjacentHTML('beforeend', `<div class="hud">
      <div class="hud-top"><div class="compass"><div class="cstrip"></div><i class="cmark"></i><span class="cdist"></span></div></div>
      <div class="hud-tl"><b class="hday"></b><span class="hclock"></span> <span class="money"></span><p class="hobj"></p></div>
      <canvas class="minimap" width="200" height="200"></canvas>
      <div class="hud-br"><b class="spd">0</b><span>km/h</span></div>
      <div class="prompt"></div><div class="toast"></div>
      <div class="keys">WASD move · Shift run · <kbd>E</kbd> interact · <kbd>M</kbd> map &amp; GPS · Space handbrake · <kbd>H</kbd> horn · drag to look</div></div>`);
    this.hud = root.querySelector('.hud');
    this.mm = this.hud.querySelector('.minimap').getContext('2d');
    this.dlg = new Dialogue(root);

    // per-day objects live in their own group so they can be removed on unmount
    this.dayGroup = new THREE.Group(); this.scene.add(this.dayGroup);
    this.me = makePerson(this.avatar.id); this.dayGroup.add(this.me.root);
    const realCar = carById(g.career.car);
    const carM = realCar ? makeRealCar(realCar.id) : makeCar(this.avatar.car); this.carMesh = carM; this.dayGroup.add(carM.group);
    this.carMods = { speed: (this.avatar.mods.speed || 1) * (realCar?.mods.speed || 1) };
    const H = this.city.home;
    this.car = { x: H.car.x, z: H.car.z, heading: H.car.heading, speed: 0 };
    this.p = { x: H.door.x, z: H.door.z, heading: Math.PI / 2, speed: 0 };
    this.mode = 'foot'; this.steerVis = 0;
    this.yaw = -Math.PI / 2; this.camPos = new THREE.Vector3(this.p.x - 6, 3, this.p.z);
    this.drag = null;
    this.hospital = this.city.hospital;
    this.parkMarker = makeMarker(0x3dff9a); this.parkMarker.position.set(this.hospital.parking.x, 0, this.hospital.parking.z); this.dayGroup.add(this.parkMarker);
    this.doorMarker = makeMarker(0x5fd8ff); this.doorMarker.position.set(this.hospital.entrance.x, 0.2, this.hospital.entrance.z + 2.2); this.dayGroup.add(this.doorMarker);
    this.routePts = []; this.routeT = 0; this.toastT = 0; this.crashT = 0; this.t = 0;
    // places you can go: GPS destinations on the map, entrances you can walk into
    const C = this.city, ICON = { mall: '🛍', salon: '✂', cafe: '☕', market: '🛒' };
    this.places = [
      { id: 'hospital', name: 'Sbitar 36', icon: '✚', color: '#ff5a5a', x: this.hospital.entrance.x, z: this.hospital.entrance.z + 2, park: this.hospital.parking },
      ...C.places.map(p => ({ ...p, icon: ICON[p.id] })),
      { id: 'home', name: 'Home', icon: '⌂', color: '#5fa8ff', x: C.home.door.x, z: C.home.door.z, park: C.home.car },
      { id: 'beach', name: 'Corniche beach', icon: '≈', color: '#3fc1e0', x: SIZE / 2, z: SIZE + ROAD / 2 + 18 },
    ];
    this.placeMarkers = C.places.map(p => { const m = makeMarker(new THREE.Color(p.color).getHex()); m.position.set(p.x, 0.2, p.z); m.scale.setScalar(0.7); this.dayGroup.add(m); return m; });
    this.map = new CityMap(this.hud, {
      city: C, places: this.places,
      player: () => this.mode === 'car' ? { x: this.car.x, z: this.car.z, heading: this.car.heading } : { x: this.p.x, z: this.p.z, heading: this.yaw + Math.PI },
      waypoint: () => g.shift.waypoint || null,
      onPick: p => { g.shift.waypoint = { id: p.id, name: p.name, color: p.color, x: p.x, z: p.z, park: p.park || null }; audio.tick(); this.toast(`GPS set: ${p.name}`); },
      today: () => ({ clock: g.shift.clock, money: g.career.money, missions: this.todayList() }),
    });
    this.hud.querySelector('.minimap').style.pointerEvents = 'auto'; this.hud.querySelector('.minimap').style.cursor = 'pointer';
    this.hud.querySelector('.minimap').onclick = () => this.map.open();
    if (!g.shift.waypoint && !g.shift.arrival) { const h = this.places[0]; g.shift.waypoint = { id: h.id, name: h.name, color: h.color, x: h.x, z: h.z, park: h.park }; }

    const shift = g.shift;
    shift.vitals ||= newVitals();
    this.setupRoadside(shift.roadside);
    this.hud.querySelector('.hday').textContent = shift.title;
    this.objective(this.mode === 'foot' ? 'Get in your car' : '');
    this.onPointer = e => { if (this.mode !== 'foot' || g.input.cameraOn) return; if (e.type === 'pointerdown' && e.target === g.renderer.domElement) this.drag = e.clientX; if (e.type === 'pointerup') this.drag = null; if (e.type === 'pointermove' && this.drag !== null) { this.yaw -= (e.clientX - this.drag) * 0.006; this.drag = e.clientX; } };
    ['pointerdown', 'pointermove', 'pointerup'].forEach(t => addEventListener(t, this.onPointer));
    this.resize();
    const st = g.cityState;
    if (this.params.resume && st) {
      Object.assign(this.car, st.car); const pl = this.places.find(p => p.id === this.params.resume) || st.p;
      this.p.x = pl.x; this.p.z = pl.z + 0.8; this.p.heading = 0; this.yaw = Math.PI; this.camPos.set(this.p.x, 2.6, this.p.z + 5);
      this.mode = 'foot'; audio.unlock();
    } else if (this.params.inCar) { this.mode = 'car'; audio.unlock(); this.toast('Out of the garage. Press M to open the map and choose where to go.', 4000); } else this.intro();
  }

  async intro() {
    this.mode = 'intro';
    const s = this.game.shift;
    this.hud.insertAdjacentHTML('beforeend', `<div class="card intro"><h2>${s.title}</h2><p>${s.morning}</p><p class="mut">Shift starts at 08:00. It’s ${clock(s.clock)}.</p><button class="pri">Let’s go</button></div>`);
    const card = this.hud.querySelector('.intro');
    await new Promise(r => card.querySelector('button').onclick = r);
    audio.unlock(); card.remove(); this.mode = 'foot';
  }

  setupRoadside(kind) {
    this.event = null;
    if (!kind || this.game.shift.roadsideResolved) return;
    // place the emergency on the route from home to the hospital, on the sidewalk
    const from = nearestNode(this.car.x, this.car.z), to = nearestNode(this.hospital.parking.x, this.hospital.parking.z);
    const path = route(from, to), k = Math.max(1, Math.floor(path.length / 2));
    const a = path[k - 1], b = path[k];
    const mx = (roadC(a[0]) + roadC(b[0])) / 2, mz = (roadC(a[1]) + roadC(b[1])) / 2, alongX = a[1] === b[1];
    const side = ROAD / 2 + 2.2;
    const pos = alongX ? { x: mx, z: mz + side } : { x: mx + side, z: mz };
    const def = ROADSIDE[kind] || ROADSIDE.random;
    const victim = def.victim ? makePerson(PEOPLE[def.victim].look) : randomPerson();
    victim.set('lie'); victim.root.position.set(pos.x, 0.18, pos.z); victim.root.rotation.y = alongX ? Math.PI / 2 : 0; this.dayGroup.add(victim.root);
    const crowd = [0, 1, 2].map(i => {
      const c = randomPerson(); const ang = 2.3 + i * 0.85;
      c.root.position.set(pos.x + Math.cos(ang) * 2.6, 0.18, pos.z + Math.sin(ang) * 2.6);
      c.root.lookAt(pos.x, 0.18, pos.z); c.set(i === 0 ? 'wave' : 'idle'); this.dayGroup.add(c.root); return c;
    });
    const marker = makeMarker(0xffc145); marker.position.set(pos.x, 0.18, pos.z); this.dayGroup.add(marker);
    // ambulance stopping point: nearest lane on the road beside the victim
    const stop = alongX ? { x: pos.x - 6, z: mz + LANE, heading: Math.PI / 2 } : { x: mx + LANE, z: pos.z + 6, heading: Math.PI };
    this.event = { kind, def, pos, victim, crowd, marker, stop, state: 'waiting', alongX, seen: false };
  }

  objective(t) { this.hud.querySelector('.hobj').textContent = t; }
  toast(t, ms = 2600) { const el = this.hud.querySelector('.toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this.toastT); this.toastT = setTimeout(() => el.classList.remove('on'), ms); }
  prompt(t) { const el = this.hud.querySelector('.prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); }

  resize() { const r = this.game.renderer, w = innerWidth, h = innerHeight; r.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (!this.post || this.postPR !== r.getPixelRatio()) { this.post?.dispose(); this.post = makeComposer(r, this.scene, this.camera); this.postPR = r.getPixelRatio(); } else this.post.resize(w, h); }

  target() {
    const e = this.event, sh = this.game.shift;
    if (e && e.state === 'waiting' && e.seen) return { x: e.pos.x, z: e.pos.z, label: 'Emergency', color: '#ffc145' };
    const wp = sh.waypoint || { id: 'home', ...this.places.find(p => p.id === 'home') };
    const f = this.mode === 'car' ? this.car : this.p;
    const usePark = wp.park && (this.mode === 'car' || Math.hypot(f.x - wp.park.x, f.z - wp.park.z) > 40);
    return { x: usePark ? wp.park.x : wp.x, z: usePark ? wp.park.z : wp.z, label: wp.name, color: wp.color || '#ffe066' };
  }
  /** Today's to-do list: the hospital shift plus errands, each tied to a place. */
  hudDistance() { const t = this.target(), f = this.mode === 'car' ? this.car : this.p; return Math.hypot(t.x - f.x, t.z - f.z); }
  todayList() {
    const sh = this.game.shift, col = id => this.places.find(p => p.id === id)?.color || '#fff';
    const shiftDone = sh.missions.every(m => m.result);
    return [
      { place: 'hospital', title: sh.arrival ? `Your shift at Sbitar 36 (${sh.missions.filter(m => m.result).length}/${sh.missions.length} patients)` : 'Work your shift at Sbitar 36 · from 08:00', why: sh.arrival ? 'Patients are waiting in theatre.' : 'Arriving late costs reputation.', done: shiftDone, color: col('hospital') },
      ...sh.errands.map(e => ({ place: e.place, title: e.title, why: e.why, done: e.done, color: col(e.place) })),
      { place: 'home', title: 'Go home and sleep when you’re done', why: 'Ends the day.', done: false, color: col('home') },
    ];
  }

  update(dt) {
    const g = this.game, inp = g.input, sh = g.shift;
    this.t += dt;
    if (this.mode !== 'intro' && !sh.arrival) sh.clock += dt / 2; // one game minute every two seconds
    const lateNow = !sh.arrival && sh.clock > 8 * 60;
    this.hud.querySelector('.hclock').textContent = clock(sh.clock) + (sh.arrival ? '' : lateNow ? ' · late for your shift!' : ' · shift at 08:00');
    this.hud.querySelector('.hclock').classList.toggle('late', lateNow);
    this.hud.querySelector('.money').textContent = `· ${g.career.money} MAD`;
    if (inp.tapped('KeyM') && this.mode !== 'cpr' && !this.dlg.active) this.map.toggle();
    if (this.map.isOpen && inp.tapped('Escape')) this.map.close();
    if (this.map.isOpen) { this.map.draw(); }
    const busy = this.dlg.active || this.mode === 'intro' || this.map.isOpen;
    const me = this.me, car = this.car;
    const focus = this.mode === 'car' ? car : this.p;

    if (this.mode === 'foot' && !busy) {
      const mv = { x: (inp.key('KeyD', 'ArrowRight') ? 1 : 0) - (inp.key('KeyA', 'ArrowLeft') ? 1 : 0), z: (inp.key('KeyS', 'ArrowDown') ? 1 : 0) - (inp.key('KeyW', 'ArrowUp') ? 1 : 0) };
      const run = inp.key('ShiftLeft', 'ShiftRight');
      stepWalker(this.p, mv, this.yaw, dt, run);
      collideBoxes(this.p, 0.35, this.city.colliders);
      collideCircle(this.p, 0.35, car, 1.7);
      me.speed = this.p.speed; me.set(this.p.speed > 3 ? 'run' : this.p.speed > 0.3 ? 'walk' : 'idle');
      if (this.p.speed > 0.3 && this.drag === null) { let d = this.p.heading + Math.PI - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 2.2); }
      me.root.visible = true; me.root.position.set(this.p.x, this.onSidewalk(this.p) ? 0.18 : 0.02, this.p.z); me.root.rotation.y = this.p.heading;
      this.interactFoot(inp);
    } else if (this.mode === 'car' && !busy) {
      const ctl = { throttle: inp.key('KeyW', 'ArrowUp'), brake: inp.key('KeyS', 'ArrowDown'), steer: (inp.key('KeyA', 'ArrowLeft') ? 1 : 0) - (inp.key('KeyD', 'ArrowRight') ? 1 : 0), handbrake: inp.key('Space') };
      const before = { x: car.x, z: car.z }, v0 = car.speed;
      stepCar(car, ctl, dt, this.carMods);
      this.accel = (car.speed - v0) / dt;
      if (inp.tapped('KeyH')) { audio.horn(); this.peds.honk(car.x, car.z); this.traffic.honkedAt(car.x, car.z); }
      this.steerVis += ((ctl.steer || 0) * 0.45 - this.steerVis) * Math.min(1, dt * 8);
      const pre = { x: car.x, z: car.z };
      collideBoxes(car, 1.9, this.city.colliders);
      let hitCar = false;
      for (const t of this.traffic.cars) if (collideCircle(car, 2, t, 2) > 0.2) { t.v = 0; hitCar = true; }
      const impact = bounce(car, pre);
      let crash = impact > 7;
      car.x = Math.max(-210, Math.min(SIZE + 40, car.x)); car.z = Math.max(-40, Math.min(SIZE + ROAD / 2 + 30, car.z));
      if (crash && this.crashT <= 0) {
        this.crashT = 2; audio.buzz(); g.career.money = Math.max(0, g.career.money - 50); this.toast('Crash! Repairs cost 50 MAD. Drive carefully, doctor.');
        if (damage(sh.vitals, (impact - 5) * 3)) this.blackout();
        addHeat(sh.vitals, hitCar ? 1 : 0.3);
      }
      // brushing past someone on foot at speed draws attention fast
      if (Math.abs(car.speed) > 6) for (const p of this.peds.people) {
        if ((p.nearT || 0) > this.t || Math.hypot(p.x - car.x, p.z - car.z) > 2.2) continue;
        p.nearT = this.t + 4; addHeat(sh.vitals, 1.5); audio.buzz(); this.toast('That was close! Watch the pedestrians.');
      }
      audio.setEngine(Math.min(1, Math.abs(car.speed) / 30));
      audio.setSkid(Math.max(0, Math.abs(car.slip || 0) - 2.5) / 6);
      me.root.visible = false;
      if (inp.tapped('KeyE') && Math.abs(car.speed) < 2) this.exitCar();
      this.interactCar();
    }
    this.crashT -= dt;
    tickVitals(sh.vitals, busy ? 0 : dt, { inCar: this.mode === 'car', speedKmh: Math.abs(car.speed) * 3.6 });
    this.carMesh.group.position.set(car.x, 0, car.z); this.carMesh.group.rotation.y = car.heading; spinWheels(this.carMesh.wheels, car.speed, dt);
    // body roll in corners, pitch under braking/acceleration
    const g0 = this.carMesh.group; g0.rotation.order = 'YXZ';
    const roll = Math.max(-0.08, Math.min(0.08, -(car.yaw || 0) * Math.abs(car.speed) * 0.006 - (car.slip || 0) * 0.01));
    const pitch = Math.max(-0.05, Math.min(0.05, -(this.accel || 0) * 0.003));
    g0.rotation.z += (roll - g0.rotation.z) * Math.min(1, dt * 6); g0.rotation.x += (pitch - g0.rotation.x) * Math.min(1, dt * 6);
    for (const s of this.carMesh.steer || []) s.rotation.y = this.steerVis || 0;
    if (this.cpr) { this.cpr.update(dt); me.cprPhase *= Math.exp(-dt * 14); me.set(this.cpr.sim.phase.startsWith('compress') ? 'cpr' : 'kneel'); }
    me.update(dt);

    // world life
    this.clockT += dt;
    this.game.cache.city?.landmark?.userData.tick?.(this.clockT);
    this.game.cache.city?.hospitalFx?.tick(this.clockT);
    const obstacles = [{ x: car.x, z: car.z }, ...this.crossing]; if (this.mode !== 'car') obstacles.push({ x: this.p.x, z: this.p.z, gap: 6 });
    if (this.amb) obstacles.push({ x: this.amb.x, z: this.amb.z });
    this.lights.update(this.clockT);
    this.traffic.update(dt, obstacles, this.clockT);
    const movers = [{ x: car.x, z: car.z, v: car.speed, r: Math.abs(car.speed) > 2 ? 6 : 2.2 }, ...this.traffic.cars.map(c => ({ x: c.x, z: c.z, v: c.v, r: 4 }))];
    this.game.cache.city.crossing = this.crossing = this.peds.update(dt, focus, movers, this.clockT);
    this.streamer.update(focus);
    if (this.event) { this.event.victim.update(dt); this.event.crowd.forEach(c => c.update(dt)); this.event.marker.tick(dt); this.updateEvent(dt); }
    this.parkMarker.tick(dt); this.doorMarker.tick(dt);
    const toHosp = sh.waypoint?.id === 'hospital';
    if (Math.hypot(focus.x - this.hospital.parking.x, focus.z - this.hospital.parking.z) < 22) g.missions.event('drive');
    this.parkMarker.visible = toHosp && this.mode === 'car'; this.doorMarker.visible = this.mode === 'foot' && Math.hypot(this.p.x - this.hospital.entrance.x, this.p.z - this.hospital.entrance.z) < 60;
    this.placeMarkers.forEach(m => { m.tick(dt); m.visible = Math.hypot(m.position.x - focus.x, m.position.z - focus.z) < 70; });
    const wp = sh.waypoint;
    if (wp && (wp.id === 'pin' || wp.id === 'beach') && Math.hypot(focus.x - wp.x, focus.z - wp.z) < 12) { this.toast(`You’ve arrived: ${wp.name}`); sh.waypoint = null; }
    this.updateAmbulance(dt);
    this.env.follow(focus);
    // day/night follows the game clock; ?time=21:30 in the URL pins it for testing the look
    this.timeOverride ??= parseTime(new URLSearchParams(location.search).get('time'));
    this.env.setTime(this.timeOverride ?? sh.clock, { lampMat: this.lampMat });
    this.updateCamera(dt);
    this.drawHud(dt);
  }

  onSidewalk(p) { const mx = ((p.x % P) + P) % P, mz = ((p.z % P) + P) % P; return !(mx < ROAD / 2 || mx > P - ROAD / 2 || mz < ROAD / 2 || mz > P - ROAD / 2) && p.x > 0 && p.z > 0 && p.x < SIZE && p.z < SIZE; }

  interactFoot(inp) {
    const car = this.car, dCar = Math.hypot(this.p.x - car.x, this.p.z - car.z);
    const e = this.event, dEv = e && e.state === 'waiting' ? Math.hypot(this.p.x - e.pos.x, this.p.z - e.pos.z) : 99;
    const H = this.hospital, dDoor = Math.hypot(this.p.x - H.entrance.x, this.p.z - (H.entrance.z + 2));
    if (dEv < 3) { this.prompt('E · Help the man'); if (inp.tapped('KeyE')) this.startCpr(); }
    else if (dDoor < 3.2) { this.prompt('E · Enter Sbitar 36'); if (inp.tapped('KeyE')) this.enterHospital(); }
    else if (this.nearPlace()) { const pl = this.nearPlace(); this.prompt(pl.id === 'home' ? 'E · Go home and sleep (ends the day)' : `E · Enter ${pl.name}`); if (inp.tapped('KeyE')) pl.id === 'home' ? this.goHome() : this.enterPlace(pl.id); }
    else if (dCar < 3.2) { this.prompt('E · Get in the car'); if (inp.tapped('KeyE')) this.enterCar(); }
    else this.prompt('');
    if (this.objectiveFor() !== this.lastObj) { this.lastObj = this.objectiveFor(); this.objective(this.lastObj); }
  }
  interactCar() {
    const H = this.hospital, d = Math.hypot(this.car.x - H.parking.x, this.car.z - H.parking.z);
    const e = this.event, dEv = e && e.state === 'waiting' ? Math.hypot(this.car.x - e.pos.x, this.car.z - e.pos.z) : 99;
    if (dEv < 14) this.prompt(Math.abs(this.car.speed) < 2 ? 'E · Get out and help' : 'Stop the car!');
    else if (d < 9) this.prompt(Math.abs(this.car.speed) < 2 ? 'E · Park here and get out' : 'Slow down to park');
    else { const wp = this.game.shift.waypoint, dw = wp ? Math.hypot(this.car.x - (wp.park || wp).x, this.car.z - (wp.park || wp).z) : 99;
      this.prompt(dw < 14 && wp.id !== 'pin' && wp.id !== 'beach' ? (Math.abs(this.car.speed) < 2 ? `E · Park and walk into ${wp.name}` : `Arriving at ${wp.name}, slow down`) : ''); }
    if (this.objectiveFor() !== this.lastObj) { this.lastObj = this.objectiveFor(); this.objective(this.lastObj); }
  }
  objectiveFor() {
    const e = this.event, sh = this.game.shift;
    if (e && e.state === 'waiting' && e.seen) return 'Someone collapsed on the sidewalk. Help him!';
    const wp = sh.waypoint, left = this.todayList().filter(m => !m.done && m.place !== 'home').length;
    if (wp) return `GPS: ${wp.name}${this.mode === 'foot' && Math.hypot(this.p.x - wp.x, this.p.z - wp.z) < 25 ? ' · walk to the entrance' : ''}`;
    return left ? `${left} thing${left > 1 ? 's' : ''} left to do today · press M to plan` : 'All done. Press M and head home to sleep.';
  }
  nearPlace() { return this.places.find(p => p.id !== 'hospital' && p.id !== 'beach' && Math.hypot(this.p.x - p.x, this.p.z - p.z) < 2.8); }
  /** Health ran out: the paramedics patch you up and send the bill. */
  blackout() {
    const v = this.game.shift.vitals, c = this.game.career;
    v.health = 50; v.heat = 0; c.money = Math.max(0, c.money - 150);
    this.toast('You blacked out. The paramedics patched you up: 150 MAD.', 4200);
  }
  saveState() { this.game.cityState = { car: { x: this.car.x, z: this.car.z, heading: this.car.heading, speed: 0 }, p: { x: this.p.x, z: this.p.z } }; }
  enterPlace(id) {
    this.saveState(); audio.setEngine(-1); audio.stopSiren(); audio.tick();
    if (this.game.shift.waypoint?.id === id) this.game.shift.waypoint = null;
    this.game.go('place', { kind: id });
  }
  goHome() { audio.setEngine(-1); audio.stopSiren(); this.game.missions.event('home'); this.game.go('summary'); }
  enterCar() { this.mode = 'car'; this.prompt(''); audio.unlock(); audio.carDoor(); }
  exitCar() {
    this.mode = 'foot'; audio.setEngine(-1); audio.setSkid(0); audio.carDoor(); this.car.vx = this.car.vz = 0; this.car.speed = 0;
    const side = this.car.heading + Math.PI / 2;
    this.p.x = this.car.x + Math.sin(side) * 2.2; this.p.z = this.car.z + Math.cos(side) * 2.2; this.p.heading = this.car.heading; this.yaw = this.car.heading + Math.PI;
  }

  // ---- roadside emergency
  updateEvent() {
    const e = this.event, f = this.mode === 'car' ? this.car : this.p, d = Math.hypot(f.x - e.pos.x, f.z - e.pos.z);
    if (e.state !== 'waiting') return;
    if (!e.seen && d < 45) { e.seen = true; this.toast('Bystander: “' + e.def.intro[0].text + '”', 5000); audio.speak(e.def.intro[0].text, PEOPLE.bystander.voice); }
    if (e.seen && d > 160) { // drove away
      e.state = 'missed'; e.marker.visible = false; this.game.shift.roadsideResolved = true;
      if (e.kind === 'abdellah') applyEffects(this.game.career, { flag: 'missedAbdellah', rep: -3 });
      this.toast('You drove past. Someone else will have to help him…');
    }
  }
  startCpr() {
    const e = this.event; e.state = 'cpr'; this.mode = 'cpr'; this.prompt(''); e.marker.visible = false;
    e.crowd[0].set('talk'); e.crowd[0].talking = true;
    const ang = e.alongX ? 0 : Math.PI / 2;
    // kneel at the victim's side, facing them
    const sx = e.pos.x + (e.alongX ? 0 : -0.75), sz = e.pos.z + (e.alongX ? -0.75 : 0);
    this.p.x = sx; this.p.z = sz; this.me.root.position.set(sx, 0.18, sz); this.me.root.rotation.y = e.alongX ? 0 : Math.PI / 2; this.me.root.visible = true;
    this.me.set('kneel'); void ang;
    this.cpr = new CprUI(this.hud, this.game.input, () => { this.me.cprPhase = 1; }, (ok, sim) => this.endCpr(ok, sim));
    this.cpr.onShock = () => { e.victim.root.position.y = 0.45; setTimeout(() => e.victim.root.position.y = 0.18, 140); };
  }
  endCpr(ok) {
    const e = this.event; this.cpr.destroy(); this.cpr = null; e.state = 'ambulance'; this.me.set('kneel'); this.game.shift.roadsideResolved = true;
    e.crowd[0].talking = false; e.crowd[0].set('idle');
    this.game.shift.excused = true;
    if (e.kind === 'abdellah') applyEffects(this.game.career, ok ? { flag: 'savedAbdellah', rep: 6 } : { flag: 'helpedAbdellah', rep: 3 });
    else applyEffects(this.game.career, { rep: ok ? 4 : 2 });
    this.cprOk = ok;
    this.toast(ok ? 'Pulse is back! Keep him on his side until the ambulance arrives.' : 'No pulse yet. Keep going, the ambulance is coming.', 3500);
    // ambulance drives in from 140 m back along the road
    const s = e.stop, back = 140, hx = Math.sin(s.heading), hz = Math.cos(s.heading);
    const m = makeAmbulance(); this.dayGroup.add(m.group);
    this.amb = { mesh: m, x: s.x - hx * back, z: s.z - hz * back, heading: s.heading, speed: 16, phase: 'arrive', t: 0 };
  }
  updateAmbulance(dt) {
    const a = this.amb; if (!a) return;
    const e = this.event, s = e.stop; a.t += dt;
    a.mesh.flash(this.t);
    const dist = Math.hypot(a.x - s.x, a.z - s.z);
    const fx = this.mode === 'car' ? this.car : this.p;
    audio.setSiren(Math.max(0, 1 - Math.hypot(a.x - fx.x, a.z - fx.z) / 220));
    if (a.phase === 'arrive') {
      a.speed = Math.min(16, Math.max(0, dist * 0.9));
      if (dist < 0.6) { a.speed = 0; a.phase = 'paramedic'; this.spawnParamedic(); }
    } else if (a.phase === 'leave') {
      a.speed = Math.min(20, a.speed + dt * 6);
      if (Math.hypot(a.x - s.x, a.z - s.z) > 220) { this.dayGroup.remove(a.mesh.group); this.amb = null; audio.stopSiren(); return; }
    }
    a.x += Math.sin(a.heading) * a.speed * dt; a.z += Math.cos(a.heading) * a.speed * dt;
    a.mesh.group.position.set(a.x, 0, a.z); a.mesh.group.rotation.y = a.heading; spinWheels(a.mesh.wheels, a.speed, dt);
    if (this.medic) this.updateMedic(dt);
  }
  spawnParamedic() {
    const a = this.amb, e = this.event, side = a.heading - Math.PI / 2;
    const m = makePerson('paramedic'); m.root.position.set(a.x + Math.sin(side) * 1.6, 0.02, a.z + Math.cos(side) * 1.6); this.dayGroup.add(m.root);
    this.medic = { ch: m, x: m.root.position.x, z: m.root.position.z, phase: 'walk', tx: e.pos.x + (e.alongX ? 0 : 0.8), tz: e.pos.z + (e.alongX ? 0.8 : 0) };
  }
  async updateMedic(dt) {
    const md = this.medic, ch = md.ch;
    ch.update(dt);
    if (md.phase !== 'walk') return;
    const dx = md.tx - md.x, dz = md.tz - md.z, d = Math.hypot(dx, dz);
    if (d > 0.3) { md.x += (dx / d) * 2.4 * dt; md.z += (dz / d) * 2.4 * dt; ch.speed = 2.4; ch.set('run'); ch.root.rotation.y = Math.atan2(dx, dz); ch.root.position.set(md.x, 0.18, md.z); return; }
    md.phase = 'talk'; ch.set('kneel'); this.me.set('idle');
    this.me.root.rotation.y = Math.atan2(md.x - this.p.x, md.z - this.p.z);
    this.dlg.onSpeaker = who => { ch.talking = who === 'paramedic'; ch.set(who === 'paramedic' ? 'talk' : 'kneel'); };
    await this.dlg.play(this.event.def.after(this.cprOk));
    this.dlg.onSpeaker = null;
    // load the patient and leave
    this.event.victim.root.visible = false; ch.root.visible = false; this.medic = null;
    this.event.crowd.forEach(c => c.set('idle'));
    this.amb.phase = 'leave'; this.event.state = 'done'; this.mode = 'foot';
    this.toast('Back on the road. The hospital is waiting.');
  }

  enterHospital() {
    const sh = this.game.shift; this.game.missions.event('enter'); sh.arrival ||= sh.clock; audio.setEngine(-1); audio.stopSiren(); this.saveState();
    if (sh.waypoint?.id === 'hospital') sh.waypoint = null;
    this.game.go('hospital');
  }

  updateCamera(dt) {
    const cam = this.camera, k = 1 - Math.pow(0.0015, dt);
    let pos, look;
    if (this.mode === 'car') {
      const c = this.car, fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      pos = new THREE.Vector3(c.x - fx * 9.5, 3.8, c.z - fz * 9.5); look = new THREE.Vector3(c.x + fx * 6, 1.3, c.z + fz * 6);
      cam.fov += (62 + Math.abs(c.speed) * 0.45 - cam.fov) * k; cam.updateProjectionMatrix();
    } else if (this.mode === 'cpr' || this.medic || (this.event && this.event.state === 'ambulance' && this.amb && this.amb.phase === 'arrive')) {
      const e = this.event; pos = new THREE.Vector3(e.pos.x + 3.6, 2.6, e.pos.z + 3.2); look = new THREE.Vector3(e.pos.x, 0.5, e.pos.z);
    } else {
      const p = this.p; pos = new THREE.Vector3(p.x + Math.sin(this.yaw) * 5.2, 2.4, p.z + Math.cos(this.yaw) * 5.2); look = new THREE.Vector3(p.x, 1.5, p.z);
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
    }
    this.camPos.lerp(pos, k); cam.position.copy(this.camPos); cam.lookAt(look);
  }

  drawHud(dt) {
    const g = this.game, f = this.mode === 'car' ? this.car : this.p, tgt = this.target(), hd = this.mode === 'car' ? this.car.heading : this.yaw + Math.PI;
    this.hud.querySelector('.spd').textContent = Math.round(Math.abs(this.car.speed) * 3.6);
    this.hud.querySelector('.hud-br').style.opacity = this.mode === 'car' ? 1 : 0;
    // compass
    const bearing = Math.atan2(tgt.x - f.x, tgt.z - f.z); let rel = bearing - hd; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const mk = this.hud.querySelector('.cmark'); mk.style.left = `${50 - (rel / Math.PI) * 50 * 1.6}%`; mk.style.background = tgt.color; mk.style.display = Math.abs(rel) < 1.6 ? 'block' : 'none';
    this.hud.querySelector('.cdist').textContent = `${tgt.label} · ${Math.round(Math.hypot(tgt.x - f.x, tgt.z - f.z))} m`;
    const strip = this.hud.querySelector('.cstrip'), deg = ((hd * 180) / Math.PI + 360) % 360;
    strip.style.backgroundPositionX = `${-deg * 2}px`;
    // GPS route
    this.routeT -= dt;
    if (this.routeT <= 0) {
      this.routeT = 0.4;
      const pth = route(nearestNode(f.x, f.z), nearestNode(tgt.x, tgt.z));
      this.routePts = [[f.x, f.z], ...pth.map(([i, j]) => [roadC(i), roadC(j)]), [tgt.x, tgt.z]];
    }
    // minimap (rotates with you, like a satnav)
    const c = this.mm, S = 200, sc = 0.62, cosH = Math.cos(hd), sinH = Math.sin(hd);
    const T = (x, z) => { const rx = x - f.x, rz = z - f.z; return [S / 2 + (rx * -cosH + rz * sinH) * sc, S / 2 - (rx * sinH + rz * cosH) * sc]; };
    c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#c9b48f'; c.fillRect(0, 0, S, S);
    const sea = [T(-500, SIZE + ROAD / 2 + 30), T(SIZE + 500, SIZE + ROAD / 2 + 30), T(SIZE + 500, SIZE + 900), T(-500, SIZE + 900)];
    c.fillStyle = '#3f8fb0'; c.beginPath(); sea.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.fill();
    { const a = T(LANDMARK.x - LANDMARK.len / 2, LANDMARK.z), b = T(LANDMARK.x + LANDMARK.len / 2, LANDMARK.z); c.strokeStyle = '#d9dde0'; c.lineWidth = 2; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
      for (const dx of [-120, 120]) { const t = T(LANDMARK.x + dx, LANDMARK.z); c.fillStyle = '#e8eef2'; c.fillRect(t[0] - 3, t[1] - 3, 6, 6); } }
    c.strokeStyle = '#4a4c52'; c.lineWidth = ROAD * sc; c.lineCap = 'butt';
    for (let i = 0; i <= N; i++) { c.beginPath(); c.moveTo(...T(roadC(i), -10)); c.lineTo(...T(roadC(i), SIZE + 10)); c.stroke(); c.beginPath(); c.moveTo(...T(-10, roadC(i))); c.lineTo(...T(SIZE + 10, roadC(i))); c.stroke(); }
    if (hasDistrict()) { // Anfa Towers district: footprint + buildings
      const q = [[-90, -142], [90, -142], [90, 142], [-90, 142]].map(([x, z]) => T(DISTRICT.x + x, DISTRICT.z + z));
      c.fillStyle = '#b9b2a2'; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.fill();
      c.fillStyle = '#6d6a66';
      for (const b of this.city.colliders) if (b.district) { const r = [T(b.x0, b.z0), T(b.x1, b.z0), T(b.x1, b.z1), T(b.x0, b.z1)]; c.beginPath(); r.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.fill(); }
    }
    c.strokeStyle = tgt.color; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); this.routePts.forEach((p, i) => i ? c.lineTo(...T(...p)) : c.moveTo(...T(...p))); c.stroke();
    const [hx, hy] = T(this.hospital.parking.x, this.hospital.parking.z); c.fillStyle = '#fff'; c.fillRect(hx - 8, hy - 8, 16, 16); c.fillStyle = '#d82f2f'; c.fillRect(hx - 2, hy - 6, 4, 12); c.fillRect(hx - 6, hy - 2, 12, 4);
    if (this.event && this.event.state === 'waiting') { const [ex, ey] = T(this.event.pos.x, this.event.pos.z); c.fillStyle = '#ffc145'; c.beginPath(); c.arc(ex, ey, 7, 0, 7); c.fill(); c.fillStyle = '#000'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('!', ex, ey + 4); }
    if (this.amb) { const [ax, ay] = T(this.amb.x, this.amb.z); c.fillStyle = Math.floor(this.t * 6) % 2 ? '#3060ff' : '#ff3030'; c.beginPath(); c.arc(ax, ay, 5, 0, 7); c.fill(); }
    if (this.mode !== 'car') { const [cx, cy] = T(this.car.x, this.car.z); c.fillStyle = '#' + this.avatar.car.toString(16).padStart(6, '0'); c.fillRect(cx - 4, cy - 6, 8, 12); }
    c.restore();
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(S / 2, S / 2 - 9); c.lineTo(S / 2 + 7, S / 2 + 7); c.lineTo(S / 2, S / 2 + 3); c.lineTo(S / 2 - 7, S / 2 + 7); c.closePath(); c.fill(); c.stroke();
    void g;
  }

  render() { this.post && this.game.quality.level === 2 ? this.post.render() : this.game.renderer.render(this.scene, this.camera); }

  destroy() {
    ['pointerdown', 'pointermove', 'pointerup'].forEach(t => removeEventListener(t, this.onPointer)); audio.stopSkid();
    this.scene.remove(this.dayGroup); this.post?.dispose(); this.dlg.destroy(); this.cpr?.destroy(); audio.setEngine(-1); audio.stopSiren();
  }
}
