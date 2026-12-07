// Pure geometry helpers for operating-field paths (normalised 0..1 coordinates).
export const lerp = (a, b, t) => a + (b - a) * t;
export const add = (p, v, s) => [p[0] + v[0] * s, p[1] + v[1] * s];

export function circ(cx, cy, rx, ry, n) {
  const o = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    o.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
  }
  return o;
}

/** Zig-zag across the line a→b: the path a running stitch follows. */
export function zig(a, b, n, amp) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  const px = (-dy / L) * amp, py = (dx / L) * amp, o = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = i % 2 ? 1 : -1;
    o.push([a[0] + dx * t + px * s, a[1] + dy * t + py * s]);
  }
  return o;
}

/** Resample a polyline into evenly spaced checkpoints the player must visit. */
export function resample(p, sp = 0.012) {
  const o = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / sp));
    for (let k = 1; k <= n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  return o.map(q => ({ x: q[0], y: q[1], v: false }));
}
