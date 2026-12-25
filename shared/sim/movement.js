// Deterministic character controller, run by the server for everyone and by each client for itself (prediction).
import { MOVE as V, BODY, BTN, MODE, STANCE } from '../constants.js';
import { clamp, smooth } from '../math.js';

export function createMover(x = 0, y = 0, z = 0, yaw = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, stance: 0, mode: MODE.GROUND, ground: true, fuel: 1, jumps: 0, slideT: 0, slideCd: 0, landT: 0, coyote: 0, prev: 0, vault: null, ladder: -1, ladderCd: 0, speedMul: 1, jetMul: 1, moving: 0, chute: 0 };
}
/** Fields the server sends for reconciliation, in wire order. */
export const MOVER_FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'fuel', 'slideT', 'slideCd', 'landT', 'coyote', 'ladderCd'];
export function copyMover(a, b) { for (const k in b) a[k] = k === 'vault' && b.vault ? { ...b.vault } : b[k]; return a; }

const tmp = { x: 0, y: 0, z: 0, ground: false };

/**
 * Advances one tick. cmd = { b: buttons, mx, mz (-1..1 strafe/forward), yaw, pitch }.
 * ev (optional) collects events: { jump, land, slide, vault, splash }.
 */
export function stepMover(p, cmd, dt, phys, ents, ev) {
  const b = cmd.b, down = (k) => (b & k) !== 0, hit = (k) => (b & k) !== 0 && (p.prev & k) === 0;
  p.yaw = cmd.yaw; p.pitch = clamp(cmd.pitch, -1.5, 1.5);
  let mx = clamp(cmd.mx, -1, 1), mz = clamp(cmd.mz, -1, 1); const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const mag = Math.min(ml, 1), s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  // forward is -z at yaw 0
  const wx = mx * c - mz * s, wz = -mx * s - mz * c;
  p.moving = mag;
  p.slideCd = Math.max(0, p.slideCd - dt); p.landT = Math.max(0, p.landT - dt); p.ladderCd = Math.max(0, p.ladderCd - dt);
  const world = phys.data, water = world.waterAt(p.x, p.z);

  if (p.vault) {
    const v = p.vault; v.t += dt; const k = clamp(v.t / v.d, 0, 1), up = smooth(0, 0.62, k), fw = smooth(0.35, 1, k);
    p.x = v.x0 + (v.x1 - v.x0) * fw; p.z = v.z0 + (v.z1 - v.z0) * fw; p.y = v.y0 + (v.y1 - v.y0) * up; p.mode = MODE.VAULT; p.vx = wx * 3; p.vz = wz * 3; p.vy = 0;
    if (k >= 1) { p.vault = null; p.ground = true; p.mode = MODE.GROUND; } p.prev = b; return p;
  }

  // ladders
  if (p.ladder < 0 && p.ladderCd <= 0) {
    for (let i = 0; i < world.ladders.length; i++) {
      const L = world.ladders[i]; if (Math.abs(p.x - L.x) > 0.75 || Math.abs(p.z - L.z) > 0.75 || p.y < L.y0 - 0.6 || p.y > L.y1 + 0.3) continue;
      const into = -(wx * L.nx + wz * L.nz), atTop = p.y > L.y1 - 0.5;
      if ((into > 0.45 && !atTop && mag > 0.3) || (hit(BTN.USE) && !atTop)) { p.ladder = i; p.vy = 0; break; }
    }
    if (p.ladder < 0) for (let i = 0; i < world.ladders.length; i++) { // stepping backwards off the top onto the ladder
      const L = world.ladders[i]; if (Math.abs(p.y - L.y1) < 0.5 && Math.hypot(p.x - (L.x - L.nx * 0.8), p.z - (L.z - L.nz * 0.8)) < 0.8 && hit(BTN.USE)) { p.ladder = i; p.x = L.x; p.z = L.z; p.y = L.y1 - 0.7; break; }
    }
  }
  if (p.ladder >= 0) {
    const L = world.ladders[p.ladder]; p.mode = MODE.LADDER; p.stance = 0; p.ground = false; p.x += (L.x - p.x) * Math.min(1, dt * 14); p.z += (L.z - p.z) * Math.min(1, dt * 14);
    const face = -(-s * L.nx - c * L.nz) >= -0.2 ? 1 : -1, v = (mz || 0) * face * (p.pitch < -0.75 ? -1 : 1) * V.ladder; p.vx = p.vz = 0; p.vy = v; p.y += v * dt;
    if (hit(BTN.JUMP)) { p.ladder = -1; p.ladderCd = 0.5; p.vx = L.nx * 4; p.vz = L.nz * 4; p.vy = 3.5; p.mode = MODE.AIR; }
    else if (p.y >= L.y1 - 0.05) { p.ladder = -1; p.ladderCd = 0.6; p.vault = { t: 0, d: 0.35, x0: p.x, y0: p.y, z0: p.z, x1: L.x - L.nx * 1.15, y1: L.y1 + 0.06, z1: L.z - L.nz * 1.15 }; }
    else if (p.y <= L.y0 && v < 0) { p.ladder = -1; p.ladderCd = 0.4; p.y = L.y0; }
    p.prev = b; return p;
  }

  // stance changes need headroom
  const swim = p.y < water - 1.18; let want = down(BTN.PRONE) ? 2 : down(BTN.CROUCH) ? 1 : 0; if (swim) want = 0;
  if (hit(BTN.CROUCH) && p.ground && down(BTN.SPRINT) && mz > 0.4 && p.slideCd <= 0 && Math.hypot(p.vx, p.vz) > 5.2) { p.slideT = V.slideTime; p.slideCd = V.slideCooldown + V.slideTime; const sp = Math.hypot(p.vx, p.vz); p.vx = (p.vx / sp) * V.slideSpeed; p.vz = (p.vz / sp) * V.slideSpeed; if (ev) ev.slide = 1; }
  if (p.slideT > 0) { p.slideT = down(BTN.CROUCH) && p.ground ? Math.max(0, p.slideT - dt) : 0; want = 1; }
  if (want !== p.stance) { if (want > p.stance || phys.fits(p.x, p.y, p.z, want, ents)) p.stance = want; else if (p.stance === 2 && want === 0 && phys.fits(p.x, p.y, p.z, 1, ents)) p.stance = 1; }

  if (swim) {
    const k = V.swim * (down(BTN.SPRINT) ? 1.35 : 1), depth = water - 1.3 - p.y; p.mode = MODE.SWIM; p.ground = false; p.jumps = 0; p.slideT = 0;
    const dive = mz > 0.2 && p.pitch < -0.5 ? p.pitch * 1.6 : 0;
    const up = down(BTN.JUMP) || down(BTN.JET) ? 3 : dive || clamp(depth * 3, -1.5, 2.2); const f = Math.min(1, dt * 5);
    p.vx += (wx * k - p.vx) * f; p.vz += (wz * k - p.vz) * f; p.vy += (up - p.vy) * f;
    // hop out when pushing against a bank or a jetty
    if (down(BTN.JUMP) && depth < 0.25) { p.vy = 5.4; p.mode = MODE.AIR; if (tryVault(p, wx, wz, phys, ents, ev)) { p.prev = b; return p; } }
  } else {
    const sprint = down(BTN.SPRINT) && mz > 0.35 && p.stance === 0 && !down(BTN.ADS) && !(down(BTN.FIRE));
    let max = p.stance === 2 ? V.prone : p.stance === 1 ? V.crouch : sprint ? V.sprint : V.run; if (down(BTN.ADS)) max *= p.stance ? 0.8 : V.adsMul; if (mz < -0.1) max *= 0.82; if (p.landT > 0) max *= 0.45; max *= p.speedMul;
    if (p.y < water - 0.35) max *= 0.7;
    const jet = down(BTN.JET) && !p.chute && p.jetMul > 0 && p.fuel > 0.012 && p.stance !== 2;
    if (p.ground) {
      p.coyote = 0.1; p.jumps = 0;
      if (p.slideT > 0) { const f = Math.exp(-1.15 * dt); p.vx *= f; p.vz *= f; p.mode = MODE.SLIDE; }
      else { accel(p, wx * max * 1, wz * max * 1, V.accel, V.friction, dt); p.mode = MODE.GROUND; }
      p.fuel = Math.min(1, p.fuel + V.jetRegen * p.jetMul * dt);
    } else {
      p.coyote -= dt; airAccel(p, wx, wz, mag, jet ? V.jetAirAccel : V.airAccel, jet ? V.jetMaxSide : Math.max(V.run, Math.min(Math.hypot(p.vx, p.vz), 9.4)), dt); p.mode = jet ? MODE.JET : MODE.AIR; p.slideT = 0;
      if (!down(BTN.JET)) p.fuel = Math.min(1, p.fuel + V.jetRegenAir * p.jetMul * dt);
    }
    if (hit(BTN.JUMP)) {
      if (p.stance === 2) { /* get up first */ } else if (tryVault(p, wx, wz, phys, ents, ev)) { p.prev = b; return p; }
      else if (p.ground || p.coyote > 0) { p.vy = V.jump; p.ground = false; p.coyote = 0; p.jumps = 1; p.slideT = 0; if (ev) ev.jump = 1; }
      else if (p.jumps < 2) { p.vy = Math.max(p.vy, V.doubleJump); p.jumps = 2; p.vx += wx * 1.6; p.vz += wz * 1.6; if (ev) ev.jump = 2; }
    }
    // auto-mantle: pushing into a ledge while airborne
    if (!p.ground && mag > 0.5 && p.vy < 3.2 && !jet && down(BTN.JUMP) && tryVault(p, wx, wz, phys, ents, ev)) { p.prev = b; return p; }
    if (jet) { p.fuel = Math.max(0, p.fuel - (V.jetBurn / p.jetMul) * dt); p.vy = Math.min(p.vy + (V.jetThrust * (p.vy < 0 ? 1.35 : 1)) * dt, Math.max(p.vy, V.jetMaxUp)); p.ground = false; p.mode = MODE.JET; if (p.vy > V.jetMaxUp) p.vy -= 12 * dt; }
    if (!p.ground) p.vy = Math.max(p.vy - V.gravity * dt, -V.terminal); else p.vy = Math.min(p.vy, 0);
  }

  if (p.chute) { // parachute insertion: strong air control, gentle landing
    const dive = p.pitch < -0.6 && p.y - Math.max(water, world.heightAt(p.x, p.z)) > 26 ? 1 : 0, sp = dive ? 15 : 12, fall = dive ? -17 : -7.5, f = Math.min(1, dt * 2.2); p.vx += (wx * sp - p.vx) * f; p.vz += (wz * sp - p.vz) * f; p.vy += (fall - p.vy) * f; p.mode = MODE.AIR; p.fuel = 1; p.stance = 0;
    p.ground = false; if (swim) p.chute = 0;
  }
  const wasGround = p.ground, vy = p.vy, snap = wasGround && p.vy <= 0;
  phys.move(p.x, p.y, p.z, p.stance, p.vx * dt, snap ? -0.06 : p.vy * dt, p.vz * dt, snap, ents, tmp);
  const sp0 = Math.hypot(p.vx, p.vz); let mxd = tmp.x, mzd = tmp.z; const climbed = tmp.y;
  p.x += tmp.x; p.y += tmp.y; p.z += tmp.z;
  if (snap && climbed > 0.004) { // sliding along a slope shortens the step: spend the remainder so stairs do not feel like mud
    const rx = p.vx * dt - tmp.x, rz = p.vz * dt - tmp.z;
    if (Math.hypot(rx, rz) > sp0 * dt * 0.12) { phys.move(p.x, p.y, p.z, p.stance, rx, -0.02, rz, true, ents, tmp); p.x += tmp.x; p.y += tmp.y; p.z += tmp.z; mxd += tmp.x; mzd += tmp.z; }
  }
  const ax = mxd / dt, az = mzd / dt;
  if (sp0 > 0.05 && !(snap && climbed > 0.004 && Math.hypot(ax, az) > sp0 * 0.4)) { const sp1 = Math.hypot(ax, az); if (sp1 < sp0 * 0.93) { p.vx = ax; p.vz = az; } }
  const floor = world.heightAt(p.x, p.z); if (p.y < floor - 0.02 && !underBunker(world, p)) { p.y = floor; tmp.ground = true; }
  if (!swim) {
    if (tmp.ground && p.vy <= 0.01) {
      if (!wasGround) { if (ev) ev.land = p.chute ? Math.min(6, -vy) : -vy; if (-vy > V.hardLanding * 0.72 && !p.chute) p.landT = 0.38; p.chute = 0; }
      p.ground = true; p.vy = 0;
    } else if (p.vy > 0 && tmp.y < p.vy * dt * 0.5) { p.vy = 0; p.ground = false; } else p.ground = false;
  } else if (tmp.ground && p.vy < 0) p.vy = 0;
  const lim = world.half - 6; p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
  if (world.bounds) { p.x = clamp(p.x, -world.bounds.x, world.bounds.x); p.z = clamp(p.z, -world.bounds.z, world.bounds.z); if (p.y > world.bounds.top) { p.y = world.bounds.top; p.vy = Math.min(p.vy, 0); } }
  p.prev = b; return p;
}
const underBunker = () => false;

function accel(p, tx, tz, a, fr, dt) {
  const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz); if (d < 1e-4) return;
  const step = Math.min(d, (Math.hypot(tx, tz) < 0.01 ? Math.max(fr * Math.hypot(p.vx, p.vz), 14) : a) * dt); p.vx += (dx / d) * step; p.vz += (dz / d) * step;
}
function airAccel(p, wx, wz, mag, a, max, dt) {
  if (mag < 0.05) { const f = Math.exp(-0.5 * dt); p.vx *= f; p.vz *= f; return; }
  p.vx += wx * a * dt; p.vz += wz * a * dt; const sp = Math.hypot(p.vx, p.vz); if (sp > max) { p.vx *= max / sp; p.vz *= max / sp; }
}
function tryVault(p, wx, wz, phys, ents, ev) {
  let dx = wx, dz = wz; const l = Math.hypot(dx, dz); if (l < 0.3) return false; dx /= l; dz /= l;
  // an obstacle ahead between knee and head height
  let near = 9; for (const h of [0.45, 0.95, 1.5]) near = Math.min(near, phys.cast(p.x, p.y + h, p.z, dx, 0, dz, 1.0, ents));
  if (near >= 0.98) return false;
  const reach = near + 0.42, top = p.y + 2.25, d = phys.cast(p.x + dx * reach, top, p.z + dz * reach, 0, -1, 0, 2.2, ents), y = top - d, rise = y - p.y;
  if (d < 0.03 || rise < 0.42 || rise > 2.12) return false;
  if (phys.cast(p.x, p.y + 1.2, p.z, 0, 1, 0, Math.max(0.05, rise + 0.7 - 1.2 + BODY.h[1] - 0.6), ents) < Math.max(0.05, rise + 0.7 - 1.2 + BODY.h[1] - 0.6)) return false;
  // thin obstacles are vaulted over, deep ones are climbed onto
  let tx = p.x + dx * (near + 0.62), tz = p.z + dz * (near + 0.62), ty = y + 0.04;
  const stand = phys.fits(tx, ty, tz, 0, ents); if (!stand && !phys.fits(tx, ty, tz, 1, ents)) return false;
  p.vault = { t: 0, d: 0.3 + rise * 0.16, x0: p.x, y0: p.y, z0: p.z, x1: tx, y1: ty, z1: tz }; if (!stand) p.stance = 1;
  p.vy = 0; p.jumps = 1; if (ev) ev.vault = 1; return true;
}
export const eyeHeight = (p) => (p.mode === MODE.SWIM ? 1.5 : BODY.eye[p.stance]);
