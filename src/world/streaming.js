// World streaming: content is split into cells/zones. Near ones are loaded and drawn,
// far ones are hidden (cheap) or fully unloaded from memory (heavy zones, like the district).
export class Streamer {
  constructor() { this.cells = []; this.zones = []; this.stats = { visible: 0, loaded: 0 }; }
  /** A light cell: always in memory, only drawn when near. */
  addCell(obj, x, z, radius = 420) { this.cells.push({ obj, x, z, radius }); }
  /** A heavy zone: load() → Promise<state>, unload(state). Hysteresis avoids thrashing. */
  addZone(z) { this.zones.push({ ...z, state: null, loading: false }); }
  update(p) {
    let vis = 0;
    for (const c of this.cells) { const on = Math.hypot(c.x - p.x, c.z - p.z) < c.radius; if (c.obj.visible !== on) c.obj.visible = on; vis += on; }
    for (const z of this.zones) {
      const d = Math.hypot(z.x - p.x, z.z - p.z);
      if (d < z.loadRadius && !z.state && !z.loading) {
        z.loading = true;
        z.load().then(s => { z.state = s; z.loading = false; }).catch(e => { console.warn('stream', e); z.loading = false; });
      } else if (d > z.unloadRadius && z.state) { z.unload(z.state); z.state = null; }
    }
    this.stats = { visible: vis, cells: this.cells.length, zonesLoaded: this.zones.filter(z => z.state).length };
  }
}
