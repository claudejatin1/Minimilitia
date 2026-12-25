// Another player, drawn a little in the past between two server snapshots.
import * as THREE from 'three';
import { Character } from '../render/Character.js';
import { createWeapon } from '../render/WeaponModels.js';
import { lerp, lerpAngle, clamp, damp } from '@shared/math.js';
import { MODE } from '@shared/constants.js';
import { F } from '@shared/net/protocol.js';
import { WEAPONS } from '@shared/combat/weapons.js';
import { seatPos, VEHICLES } from '@shared/sim/vehicles.js';

export const TEAM_COLORS = [0x3f9bff, 0xff5a4a]; const P = [0, 0, 0];
export class Remote {
  constructor(game, info) { this.g = game; this.info = info; this.buf = []; this.s = null; this.alive = !!info.al; this.last = 0; this.vx = 0; this.vz = 0; this.fireT = 0; this.reload = -1; this.swap = -1; this.throwing = -1; this.skip = 0; this.make(); }
  make() { const i = this.info, acc = i.team >= 0 && this.g.mode.teams === 2 ? TEAM_COLORS[i.team] : 0xd98a2b; this.ch = new Character(this.g.q, i.look, acc); this.ch.setGear(i.gear); this.ch.group.visible = false; this.g.scene.add(this.ch.group); this.setWeapon(i.w); }
  setWeapon(w) { this.info.w = w; this.ch.setWeapon(w ? createWeapon(w.id, w.att, this.g.gunMat(this.info.skin)) : null); this.swap = 0; }
  setInfo(i) { const lk = JSON.stringify(i.look) !== JSON.stringify(this.info.look) || i.team !== this.info.team; this.info = { ...this.info, ...i }; if (lk) this.ch.setLook(i.look, i.team >= 0 && this.g.mode.teams === 2 ? TEAM_COLORS[i.team] : undefined); this.ch.setGear(i.gear); }
  push(t, s) { const B = this.buf; if (B.length && t <= B[B.length - 1].t) return; const l = B[B.length - 1]; if (l && Math.hypot(l.x - s.x, l.z - s.z) > 14) B.length = 0; B.push({ t, ...s }); if (B.length > 14) B.shift(); this.last = t; this.hp = s.hp; }
  spawn(o) { this.alive = true; this.deadT = 0; this.buf.length = 0; this.ch.setGear(o.g); this.setWeapon(o.w); this.push(this.g.srvNow - 5, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: 0, stance: 0, mode: 0, ground: true, f: F.ALIVE, weapon: o.w?.id, hp: 100, veh: -1, seat: 0 }); }
  die(dir) { this.alive = false; this.dir = dir; this.deadT = 0; }
  shoot(stats) { this.fireT = 0.28; this.ch.fire(Math.min(1, 0.35 + stats.rec[0] * 0.22)); }
  sample(time) {
    const B = this.buf; if (!B.length) return null; let i = B.length - 1; while (i > 0 && B[i].t > time) i--; const a = B[i], b = B[Math.min(B.length - 1, i + 1)], span = b.t - a.t, k = span > 0 ? clamp((time - a.t) / span, 0, 1) : 0, s = (this.s ??= {}); s.x = lerp(a.x, b.x, k); s.y = lerp(a.y, b.y, k); s.z = lerp(a.z, b.z, k); s.yaw = lerpAngle(a.yaw, b.yaw, k); s.pitch = lerp(a.pitch, b.pitch, k); if (span > 0) { s.vx = (b.x - a.x) / (span / 1000); s.vy = (b.y - a.y) / (span / 1000); s.vz = (b.z - a.z) / (span / 1000); } else { s.vx = (s.vx || 0) * 0.9; s.vz = (s.vz || 0) * 0.9; s.vy = 0; } const n = k > 0.5 ? b : a; s.stance = n.stance; s.mode = n.mode; s.ground = n.ground; s.f = n.f; s.veh = n.veh; s.seat = n.seat; s.weapon = n.weapon; return s;
  }
  update(dt, time, cam, frame) {
    const s = this.sample(time), ch = this.ch; if (!s) { ch.group.visible = false; return; } const stale = this.g.srvNow - this.last > 1500; if (!this.alive) { this.deadT += dt; if (this.deadT > 9) { ch.group.visible = false; return; } } else if (stale) { ch.group.visible = false; return; }
    const veh = s.veh >= 0 ? this.g.vehicles.get(s.veh) : null; if (veh?.s) { seatPos({ ...veh.s, type: veh.type }, s.seat, P); s.x = P[0]; s.y = P[1]; s.z = P[2]; s.mode = MODE.VEHICLE; } const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z); if (d > this.g.view * 1.05) { ch.group.visible = false; return; }
    ch.group.visible = true; ch.group.position.set(s.x, s.y, s.z); ch.lod(d, false); this.dist = d; this.fireT -= dt; const every = d > 140 ? 4 : d > 70 ? 2 : 1; this.acc = (this.acc || 0) + dt; if (every > 1 && (frame + this.info.id) % every) return; dt = this.acc; this.acc = 0;
    const r = (f, k, dur) => { if (s.f & f) this[k] = this[k] < 0 ? 0 : Math.min(1, this[k] + dt / dur); else this[k] = -1; }; r(F.RELOAD, 'reload', (WEAPONS[s.weapon]?.reload || 2) * 0.96); r(F.THROW, 'throwing', 0.75); if (this.swap >= 0 && (this.swap += dt / 0.42) > 1) this.swap = -1; this.vx = damp(this.vx, s.vx, 14, dt); this.vz = damp(this.vz, s.vz, 14, dt);
    ch.update(dt, { vx: this.alive ? this.vx : 0, vz: this.vz, vy: s.vy, yaw: s.yaw + (s.mode === MODE.VEHICLE && s.seat === 0 && veh?.s ? veh.s.yaw - s.yaw : 0), pitch: s.pitch, stance: s.stance, mode: s.mode, ads: (s.f & F.ADS) !== 0, firing: this.fireT > 0, reload: this.reload, swap: this.swap, throwing: this.throwing, heal: s.f & F.HEAL ? 1 : 0, dead: !this.alive, deathDir: this.dir, seat: s.mode === MODE.VEHICLE ? s.seat : -1, bike: veh && VEHICLES[veh.type].bike, steer: veh?.s?.steer });
    if (this.alive) this.g.bodySounds(this, s, ch, d, dt);
  }
  pose() { return this.alive ? this.s : null; }
  get pos() { return this.s || this.buf[this.buf.length - 1] || { x: 0, y: -99, z: 0 }; }
  dispose() { this.ch.dispose(); }
}
void THREE;
