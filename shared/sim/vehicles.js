// Arcade vehicle model shared by the server and the driver's prediction.
import { BTN } from '../constants.js';
import { clamp, wrapAngle, quatYXZ, rotateQ } from '../math.js';

// seats: [x, y, z, driver?]; body: half extents and centre height for bullets and collision
export const VEHICLES = {
  jeep: { name: 'Jeep', hp: 420, max: 22, rev: 8, acc: 9.5, grip: 7, turn: 1.75, base: 1.42, track: 0.8, r: 0.42, half: [0.95, 0.72, 2.05], cy: 0.95, seats: [[-0.42, 0.42, 0.1], [0.42, 0.42, 0.1], [-0.42, 0.42, 0.98], [0.42, 0.42, 0.98]], ball: 0.98 },
  pickup: { name: 'Pickup', hp: 500, max: 20.5, rev: 7.5, acc: 8, grip: 6.5, turn: 1.55, base: 1.62, track: 0.84, r: 0.43, half: [0.98, 0.75, 2.45], cy: 0.98, seats: [[-0.42, 0.42, -0.32], [0.42, 0.42, -0.32], [-0.45, 0.62, 1.35], [0.45, 0.62, 1.35]], ball: 1.0 },
  buggy: { name: 'Buggy', hp: 280, max: 27, rev: 8, acc: 13, grip: 5.6, turn: 2.1, base: 1.3, track: 0.86, r: 0.42, half: [0.95, 0.6, 1.8], cy: 0.8, seats: [[-0.32, 0.24, 0.2], [0.32, 0.24, 0.2]], ball: 0.92 },
  motorcycle: { name: 'Motorcycle', hp: 170, max: 31, rev: 5, acc: 15, grip: 7.5, turn: 2.35, base: 0.78, track: 0, r: 0.33, half: [0.32, 0.55, 1.1], cy: 0.7, bike: 1, seats: [[0, 0.2, 0.12], [0, 0.26, 0.62]], ball: 0.62 },
};
export const VEH_FIELDS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vy', 'vz', 'speed', 'steer', 'spin'];
export const createVehicle = (id, type, p, yaw) => ({ id, type, x: p[0], y: p[1] + 0.3, z: p[2], yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0, steer: 0, spin: 0, hp: VEHICLES[type].hp, seats: VEHICLES[type].seats.map(() => 0), ground: 0, air: 0, dead: 0 });
const tmp = { x: 0, y: 0, z: 0, ground: false };
/** cmd: { mx, mz, b } or null when nobody drives. ev.crash receives the impact speed. */
export function stepVehicle(v, cmd, dt, phys, ents, ev) {
  const d = VEHICLES[v.type], s = Math.sin(v.yaw), c = Math.cos(v.yaw), fx = -s, fz = -c, rx = c, rz = -s, thr = cmd ? clamp(cmd.mz, -1, 1) : 0, st = cmd ? clamp(cmd.mx, -1, 1) : 0, hb = cmd && cmd.b & BTN.JUMP, boost = cmd && cmd.b & BTN.SPRINT ? 1.12 : 1, water = phys.data.waterAt(v.x, v.z), deep = water - v.y;
  let fwd = v.vx * fx + v.vz * fz, lat = v.vx * rx + v.vz * rz; v.steer += clamp(st - v.steer, -dt * 5, dt * 5);
  if (v.ground) {
    const max = d.max * boost * (deep > 0.4 ? 0.35 : 1), up = Math.sin(v.pitch); if (thr > 0.05) fwd += (fwd < 0 ? 20 : d.acc * boost * thr * Math.max(0, 1 - fwd / max)) * dt; else if (thr < -0.05) fwd -= (fwd > 0.5 ? 17 : d.acc * 0.7 * Math.max(0, 1 + fwd / d.rev)) * -thr * dt; else fwd *= Math.exp(-(cmd ? 0.55 : 2.2) * dt);
    fwd -= up * 8.5 * dt; if (hb) fwd *= Math.exp(-1.9 * dt); if (!cmd && Math.abs(fwd) < 0.6) fwd = 0; if (deep > 0.8) fwd *= Math.exp(-3 * dt); lat *= Math.exp(-(hb ? 1.6 : d.grip) * dt);
    const k = clamp(Math.abs(fwd) / 5, 0, 1) * (1 - 0.5 * clamp(Math.abs(fwd) / d.max, 0, 1)); v.yaw = wrapAngle(v.yaw - v.steer * d.turn * k * Math.sign(fwd || 1) * (hb ? 1.4 : 1) * dt);
  }
  v.vx = fx * fwd + rx * lat; v.vz = fz * fwd + rz * lat; v.vy = Math.max(-35, v.vy - 19.5 * dt); if (deep > 0) v.vy += Math.min(deep, 1.4) * 21 * dt - v.vy * 2 * dt; const sp0 = Math.hypot(v.vx, v.vz), B = d.ball, cy = B + 0.12;
  phys.moveBall(v.x, v.y + cy, v.z, v.vx * dt, v.vy * dt, v.vz * dt, ents, tmp); v.x += tmp.x; v.y += tmp.y; v.z += tmp.z; const ax = tmp.x / dt, az = tmp.z / dt, sp1 = Math.hypot(ax, az); if (sp1 < sp0 * 0.8 && sp0 > 1.5) { if (ev && sp0 - sp1 > 6) ev.crash = sp0 - sp1; v.vx = ax * 0.8; v.vz = az * 0.8; }
  // rest the wheels on the ground
  const g = (lx, lz) => { const x = v.x + rx * lx - fx * lz, z = v.z + rz * lx - fz * lz, y0 = v.y + 1.1; return y0 - phys.cast(x, y0, z, 0, -1, 0, 3.4, ents); }; const F = d.track ? [g(-d.track, -d.base), g(d.track, -d.base)] : [g(0, -d.base)], R = d.track ? [g(-d.track, d.base), g(d.track, d.base)] : [g(0, d.base)], fy = (F[0] + (F[1] ?? F[0])) / 2, ry = (R[0] + (R[1] ?? R[0])) / 2, gy = Math.max((fy + ry) / 2, Math.min(fy, ry) + 0.1);
  v.ground = v.y <= gy + 0.16 ? 1 : 0; if (v.ground) { if (v.y < gy || v.vy <= 0) { v.y += (gy - v.y) * Math.min(1, dt * 18); if (ev && v.vy < -9) ev.land = -v.vy; v.vy = Math.max(v.vy, 0); } }
  const lim = phys.data.half - 14; v.x = clamp(v.x, -lim, lim); v.z = clamp(v.z, -lim, lim); const kp = Math.min(1, dt * (v.ground ? 11 : 2)), tp = v.ground ? Math.atan2(fy - ry, d.base * 2) : clamp(v.vy * 0.02, -0.4, 0.3), tr = d.bike ? -v.steer * clamp(Math.abs(fwd) / 14, 0, 1) * 0.55 : v.ground ? Math.atan2((F[0] + R[0]) - (F[1] + R[1]), d.track * 4) * -1 : 0; v.pitch += (clamp(tp, -0.7, 0.7) - v.pitch) * kp; v.roll += (clamp(tr, -0.6, 0.6) - v.roll) * kp;
  v.speed = fwd; v.spin = (v.spin + (fwd * dt) / d.r) % 628; return v;
}
export function seatPos(v, i, out = [0, 0, 0]) { const s = VEHICLES[v.type].seats[i], r = rotateQ(quatYXZ(v.yaw, v.pitch, v.roll), s[0], s[1], s[2]); out[0] = v.x + r[0]; out[1] = v.y + r[1]; out[2] = v.z + r[2]; return out; }
/** Ray against the body box: distance or -1. */
export function hitVehicle(v, ox, oy, oz, dx, dy, dz, max) {
  const d = VEHICLES[v.type], q = quatYXZ(v.yaw, v.pitch, v.roll), iq = [-q[0], -q[1], -q[2], q[3]], o = rotateQ(iq, ox - v.x, oy - v.y, oz - v.z), r = rotateQ(iq, dx, dy, dz); o[1] -= d.cy; let t0 = 0, t1 = max; for (let i = 0; i < 3; i++) { if (Math.abs(r[i]) < 1e-7) { if (Math.abs(o[i]) > d.half[i]) return -1; continue; } let a = (-d.half[i] - o[i]) / r[i], b = (d.half[i] - o[i]) / r[i]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1; } return t0;
}
