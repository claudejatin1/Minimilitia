// Third-person shoulder camera with collision, first-person sights, scopes, vehicle chase and spectating.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapAngle } from '@shared/math.js';
import { MODE } from '@shared/constants.js';

const V = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
export class CameraRig {
  constructor(aspect, fov) { this.cam = new THREE.PerspectiveCamera(fov, aspect, 0.06, 2600); this.base = fov; this.dist = 2.7; this.side = 1; this.sideK = 1; this.h = 1.5; this.fp = 0; this.shakeT = 0; this.zoom = 1; this.kick = [0, 0]; this.hit = 2.7; this.focus = new THREE.Vector3(); }
  swap() { this.side = -this.side; }
  /** s: { x, y, z, yaw, pitch, stance, mode, adsK, sight, fpp, scoped, zoom, veh, dead } */
  update(dt, s, phys, ents, shake, scale = 1) {
    const cam = this.cam; this.sideK = damp(this.sideK, this.side, 11, dt); const wantH = s.dead ? 0.9 : s.mode === MODE.SWIM ? 1.45 : s.stance === 2 ? 0.52 : s.stance === 1 || s.mode === MODE.SLIDE ? 1.12 : 1.56; this.h = damp(this.h, wantH, 12, dt); const fpT = s.fpp && s.adsK > 0 ? smooth(0.15, 0.9, s.adsK) : 0; this.fp = fpT; E.set(s.pitch, s.yaw, 0); cam.quaternion.setFromEuler(E);
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), veh = s.veh, back = veh ? 6.4 + Math.min(2, Math.abs(s.speed || 0) * 0.07) : s.dead ? 3.6 : lerp(2.75, 1.45, s.fpp ? 0 : s.adsK) + (s.chute ? 3.5 : 0) + (s.jet ? 0.7 : 0), side = veh || s.dead ? 0 : lerp(0.52, 0.46, s.adsK) * this.sideK, up = veh ? 1.5 : 0.16; this.dist = damp(this.dist, back, 8, dt);
    const px = s.x, py = s.y + this.h, pz = s.z, bx = sn * cp, by = -sp, bz = cs * cp; // pivot over the shoulder, found by a short sideways ray so walls never swallow it
    let sx = side; if (side) { const d = phys.cast(px, py + up, pz, cs * Math.sign(side), 0, -sn * Math.sign(side), Math.abs(side) + 0.22, ents); sx = Math.sign(side) * Math.min(Math.abs(side), Math.max(0, d - 0.22)); } const ox = px + cs * sx, oy = py + up, oz = pz - sn * sx; let d = this.dist; for (const [u, w] of [[0, 0], [0.16, 0.1], [-0.16, 0.1], [0, -0.14]]) d = Math.min(d, phys.cast(ox + cs * u, oy + w, oz - sn * u, bx, by, bz, this.dist + 0.25, ents) - 0.22); d = Math.max(0.3, d); this.hit = d < this.hit ? d : damp(this.hit, d, 6, dt);
    V.set(ox + bx * this.hit, oy + by * this.hit, oz + bz * this.hit); const floor = phys.data.heightAt(V.x, V.z) + 0.18; if (V.y < floor && s.y > floor - 3) V.y = floor;
    if (fpT > 0) { const fx = -sn * cp, fz = -cs * cp, ex = px + fx * 0.05 + cs * 0.03 * this.sideK, ey = s.y + s.eye, ez = pz + fz * 0.05 - sn * 0.03 * this.sideK; V.x = lerp(V.x, ex, fpT); V.y = lerp(V.y, ey, fpT); V.z = lerp(V.z, ez, fpT); } cam.position.copy(V); this.tight = this.hit < 0.85 && fpT < 0.5;
    if (shake > 0.004) { this.shakeT += dt * 34; const k = shake * scale; cam.position.x += Math.sin(this.shakeT * 1.1) * 0.07 * k; cam.position.y += Math.sin(this.shakeT * 1.7 + 1) * 0.08 * k; cam.rotateZ(Math.sin(this.shakeT * 0.9) * 0.028 * k); cam.rotateX(Math.sin(this.shakeT * 1.3 + 2) * 0.016 * k); }
    const wantZ = s.adsK > 0 ? lerp(1, s.zoom || 1.25, smooth(0.1, 1, s.adsK)) : 1; this.zoom = damp(this.zoom, wantZ, 22, dt); const f0 = this.base * (s.sprint ? 1.05 : 1) * (veh ? 1 + Math.min(0.12, Math.abs(s.speed || 0) * 0.005) : 1); this.fovS = damp(this.fovS || f0, f0, 6, dt); const fov = (2 * Math.atan(Math.tan((this.fovS * Math.PI) / 360) / this.zoom) * 180) / Math.PI; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); this.focus.set(px, py, pz);
  }
}
void clamp; void wrapAngle;
