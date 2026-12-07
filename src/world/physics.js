// Pure movement + collision maths shared by cars and people. Unit-tested.

/** Push a circle (o.x,o.z,r) out of axis-aligned boxes {x0,x1,z0,z1}. Returns impact depth. */
export function collideBoxes(o, r, boxes) {
  let hit = 0;
  for (const b of boxes) {
    if (o.x < b.x0 - r || o.x > b.x1 + r || o.z < b.z0 - r || o.z > b.z1 + r) continue;
    const cx = Math.max(b.x0, Math.min(o.x, b.x1)), cz = Math.max(b.z0, Math.min(o.z, b.z1));
    let dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d < 1e-6) { // centre inside the box: exit along the shallowest side
      const opts = [[o.x - b.x0, -1, 0], [b.x1 - o.x, 1, 0], [o.z - b.z0, 0, -1], [b.z1 - o.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
      o.x += opts[1] * (opts[0] + r); o.z += opts[2] * (opts[0] + r); hit = Math.max(hit, r); continue;
    }
    const push = r - d; o.x += (dx / d) * push; o.z += (dz / d) * push; hit = Math.max(hit, push);
  }
  return hit;
}

/** Separate two circles; returns overlap (0 if none). Moves only `a` unless both movable. */
export function collideCircle(a, ra, b, rb, moveB = false) {
  const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), min = ra + rb;
  if (d >= min || d < 1e-6) return 0;
  const push = min - d, nx = dx / d, nz = dz / d;
  if (moveB) { a.x += nx * push / 2; a.z += nz * push / 2; b.x -= nx * push / 2; b.z -= nz * push / 2; }
  else { a.x += nx * push; a.z += nz * push; }
  return push;
}

/**
 * Car model with real momentum (a simplified "bicycle model").
 * The body can point one way while the car still slides another: tyres pull the sideways
 * velocity back to zero (grip), the handbrake removes rear grip so the car drifts.
 * heading 0 = facing +z. ctl = { throttle, brake, steer(-1..1), handbrake }. mods.speed scales top speed.
 * Sets c.speed (forward m/s), c.slip (sideways m/s), c.vx/c.vz (world velocity), c.yaw (rad/s).
 */
export function stepCar(c, ctl, dt, mods = {}) {
  const max = 30 * (mods.speed || 1);
  if (c.vx === undefined) { c.vx = Math.sin(c.heading) * (c.speed || 0); c.vz = Math.cos(c.heading) * (c.speed || 0); }
  let fx = Math.sin(c.heading), fz = Math.cos(c.heading), rx = -fz, rz = fx;
  let vf = c.vx * fx + c.vz * fz, vr = c.vx * rx + c.vz * rz;
  // longitudinal: engine, brakes, rolling + air drag
  if (ctl.throttle) vf += 14 * dt * (1 - Math.max(0, vf) / max);
  if (ctl.brake) { if (vf > 0.5) vf -= 28 * dt; else vf = Math.max(-8, vf - 8 * dt); }
  if (!ctl.throttle && !ctl.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (2.5 + Math.abs(vf) * 0.08) * dt);
  if (ctl.handbrake) vf *= Math.pow(0.6, dt);
  // steering: yaw rate from wheelbase and steering angle; less lock at speed for stability
  const steer = (ctl.steer || 0) * 0.6 / (1 + Math.abs(vf) / 22);
  let yaw = (vf * Math.tan(steer)) / 2.7;
  if (ctl.handbrake) yaw *= 1.5;
  c.heading += yaw * dt;
  // momentum carries over in world space; re-project on the new heading
  const wx = fx * vf + rx * vr, wz = fz * vf + rz * vr;
  fx = Math.sin(c.heading); fz = Math.cos(c.heading); rx = -fz; rz = fx;
  vf = wx * fx + wz * fz; vr = wx * rx + wz * rz;
  vr *= Math.exp(-(ctl.handbrake ? 1.6 : 9) * dt); // tyre grip kills the slide
  c.vx = fx * vf + rx * vr; c.vz = fz * vf + rz * vr;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.speed = vf; c.slip = vr; c.yaw = yaw;
  return c;
}

/** Bounce a moving body off whatever pushed it: remove the velocity going into the wall. */
export function bounce(c, before, restitution = 0.25) {
  const dx = c.x - before.x, dz = c.z - before.z, L = Math.hypot(dx, dz);
  if (L < 1e-5 || c.vx === undefined) return 0;
  const nx = dx / L, nz = dz / L, vn = c.vx * nx + c.vz * nz;
  if (vn >= 0) return 0;
  c.vx -= (1 + restitution) * vn * nx; c.vz -= (1 + restitution) * vn * nz;
  c.speed = c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
  return -vn;
}

/** On-foot movement relative to the camera yaw. */
export function stepWalker(p, move, camYaw, dt, run) {
  const len = Math.hypot(move.x, move.z);
  if (len < 0.05) { p.speed = Math.max(0, p.speed - 12 * dt); return p; }
  const mx = move.x / len, mz = move.z / len;
  // camera looks along -forward; forward vector from yaw
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = -fz, rz = fx;
  const dx = fx * -mz + rx * mx, dz = fz * -mz + rz * mx;
  const target = Math.atan2(dx, dz);
  let d = target - p.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
  p.heading += d * Math.min(1, dt * 12);
  const top = run ? 5.2 : 2.2;
  p.speed += (top - p.speed) * Math.min(1, dt * 8);
  p.x += dx * p.speed * dt; p.z += dz * p.speed * dt;
  return p;
}
