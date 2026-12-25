// Body shapes, hit tests, grenade flight: geometry shared by the server and by client-side effects.
import { MODE, BODY } from '../constants.js';
import { lerp, lerpAngle } from '../math.js';

/** Capsules in the character's own frame: [part, radius, forward/up of A, forward/up of B]. */
const STAND = [['head', 0.145, 0.03, 1.66, 0.05, 1.7], ['body', 0.225, 0, 1.0, 0.02, 1.36], ['limb', 0.17, 0, 0.14, 0, 0.84]];
const SHAPES = {
  stand: STAND, crouch: [['head', 0.15, 0.13, 1.18, 0.15, 1.22], ['body', 0.235, 0, 0.58, 0.08, 0.92], ['limb', 0.25, -0.08, 0.22, 0.1, 0.42]],
  prone: [['head', 0.15, 0.42, 0.42, 0.46, 0.44], ['body', 0.21, -0.42, 0.18, 0.18, 0.3], ['limb', 0.15, -1.25, 0.12, -0.5, 0.14]],
  swim: [['head', 0.16, 0.34, 1.32, 0.38, 1.36], ['body', 0.23, -0.35, 1.0, 0.18, 1.18], ['limb', 0.16, -1.1, 0.98, -0.4, 1.0]],
  slide: [['head', 0.16, -0.22, 0.98, -0.2, 1.02], ['body', 0.23, -0.12, 0.42, -0.18, 0.78], ['limb', 0.17, 0, 0.25, 0.7, 0.2]],
  sit: [['head', 0.16, -0.02, 1.2, 0, 1.24], ['body', 0.24, 0, 0.55, 0, 0.92], ['limb', 0.17, 0.1, 0.45, 0.5, 0.3]],
};
export const shapeOf = (mode, stance) => (mode === MODE.SWIM ? SHAPES.swim : mode === MODE.SLIDE ? SHAPES.slide : mode === MODE.VEHICLE ? SHAPES.sit : stance === 2 ? SHAPES.prone : stance === 1 ? SHAPES.crouch : SHAPES.stand);

/** Ray (origin o, unit dir d, length max) against a capsule a-b of radius r: distance or -1. */
export function rayCapsule(ox, oy, oz, dx, dy, dz, max, ax, ay, az, bx, by, bz, r) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az, a = 1, b = dx * ux + dy * uy + dz * uz, c = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz, D = a * c - b * b;
  let s = D < 1e-7 ? 0 : (b * e - c * d) / D, t = c < 1e-9 ? 0 : (e + s * b) / c; if (t < 0) { t = 0; s = -d; } else if (t > 1) { t = 1; s = b - d; } if (s < 0) s = 0; if (s > max) s = max;
  const px = wx + dx * s - ux * t, py = wy + dy * s - uy * t, pz = wz + dz * s - uz * t, q = px * px + py * py + pz * pz; if (q > r * r) return -1; return Math.max(0, s - Math.sqrt(r * r - q));
}
/** Nearest body part hit, or null. pose = { x, y, z, yaw, mode, stance }. */
export function hitBody(pose, ox, oy, oz, dx, dy, dz, max) {
  const cx = pose.x - ox, cy = pose.y + 0.9 - oy, cz = pose.z - oz, k = cx * dx + cy * dy + cz * dz; if (k < -2 || k > max + 2) return null; const ex = cx - dx * k, ey = cy - dy * k, ez = cz - dz * k; if (ex * ex + ey * ey + ez * ez > 3.4) return null;
  const fx = -Math.sin(pose.yaw), fz = -Math.cos(pose.yaw); let best = null; for (const [part, r, f0, y0, f1, y1] of shapeOf(pose.mode, pose.stance)) { const t = rayCapsule(ox, oy, oz, dx, dy, dz, max, pose.x + fx * f0, pose.y + y0, pose.z + fz * f0, pose.x + fx * f1, pose.y + y1, pose.z + fz * f1, r); if (t >= 0 && (!best || t < best.t)) best = { t, part }; } return best;
}
/** Ring buffer of past poses, used to rewind targets to what the shooter saw. */
export class History {
  constructor(n = 20) { this.a = Array.from({ length: n }, () => ({ t: -1e9, x: 0, y: 0, z: 0, yaw: 0, mode: 0, stance: 0 })); this.i = 0; }
  push(t, m) { const e = this.a[(this.i = (this.i + 1) % this.a.length)]; e.t = t; e.x = m.x; e.y = m.y; e.z = m.z; e.yaw = m.yaw; e.mode = m.mode; e.stance = m.stance; }
  at(t, out) { const n = this.a.length; let hi = this.a[this.i]; if (t >= hi.t) return Object.assign(out, hi); for (let k = 1; k < n; k++) { const lo = this.a[(this.i - k + n) % n]; if (lo.t < -1e8) break; if (lo.t <= t) { const f = (t - lo.t) / (hi.t - lo.t || 1); out.x = lerp(lo.x, hi.x, f); out.y = lerp(lo.y, hi.y, f); out.z = lerp(lo.z, hi.z, f); out.yaw = lerpAngle(lo.yaw, hi.yaw, f); out.mode = lo.mode; out.stance = lo.stance; return out; } hi = lo; } return Object.assign(out, hi); }
}
export const eyePos = (m, out = [0, 0, 0]) => { out[0] = m.x; out[1] = m.y + (m.mode === MODE.SWIM ? 1.5 : m.mode === MODE.VEHICLE ? 1.15 : m.mode === MODE.SLIDE ? 0.95 : BODY.eye[m.stance]); out[2] = m.z; return out; };

/** One step of a thrown object with bounces. g = { x,y,z,vx,vy,vz,rest }. Returns the impact surface or null. */
export function stepThrown(g, dt, phys, ents) {
  if (g.rest) return null; g.vy -= 15.5 * dt; let left = dt, hitS = null; for (let k = 0; k < 3 && left > 1e-4; k++) {
    const sp = Math.hypot(g.vx, g.vy, g.vz); if (sp < 0.02) break; const dx = g.vx / sp, dy = g.vy / sp, dz = g.vz / sp, h = phys.raycast(g.x, g.y, g.z, dx, dy, dz, sp * left + 0.06, ents); if (!h) { g.x += g.vx * left; g.y += g.vy * left; g.z += g.vz * left; break; }
    hitS = h; const t = Math.max(0, h.t - 0.06), n = h.nx * g.vx + h.ny * g.vy + h.nz * g.vz; g.x += dx * t; g.y += dy * t; g.z += dz * t; const e = 0.42; g.vx -= (1 + e) * n * h.nx; g.vy -= (1 + e) * n * h.ny; g.vz -= (1 + e) * n * h.nz; const fr = h.ny > 0.6 ? 0.72 : 0.88; g.vx *= fr; g.vz *= fr; left -= t / sp; if (h.ny > 0.6 && Math.hypot(g.vx, g.vy, g.vz) < 0.9) { g.rest = 1; g.vx = g.vy = g.vz = 0; break; }
  }
  const f = phys.data.heightAt(g.x, g.z); if (g.y < f) g.y = f + 0.04; const w = phys.data.waterAt(g.x, g.z); if (g.y < w) { g.vx *= 0.9; g.vz *= 0.9; g.vy *= 0.85; } return hitS;
}
export const throwVel = (yaw, pitch, speed, m) => { const p = Math.min(1.35, pitch + 0.17), c = Math.cos(p); return [-Math.sin(yaw) * c * speed + m.vx * 0.5, Math.sin(p) * speed + Math.max(0, m.vy * 0.3), -Math.cos(yaw) * c * speed + m.vz * 0.5]; };
