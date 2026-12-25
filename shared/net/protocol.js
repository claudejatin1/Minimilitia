// Binary messages for the hot path (inputs and snapshots). Everything else travels as small JSON events.
import { MOVER_FIELDS } from '../sim/movement.js';
import { ARS_FIELDS } from '../combat/arsenal.js';
import { VEH_FIELDS } from '../sim/vehicles.js';
import { WIDS } from '../combat/weapons.js';
import { THROW_IDS } from '../combat/items.js';
import { clamp, wrapAngle } from '../math.js';

export const PROTOCOL = 3, SNAP = 1, INPUT = 2;
class Writer {
  constructor(n = 4096) { this.b = new ArrayBuffer(n); this.v = new DataView(this.b); this.o = 0; }
  need(n) { if (this.o + n > this.b.byteLength) { const nb = new ArrayBuffer(Math.max(this.b.byteLength * 2, this.o + n)); new Uint8Array(nb).set(new Uint8Array(this.b)); this.b = nb; this.v = new DataView(nb); } }
  u8(x) { this.need(1); this.v.setUint8(this.o, x); this.o += 1; } i8(x) { this.need(1); this.v.setInt8(this.o, x); this.o += 1; }
  u16(x) { this.need(2); this.v.setUint16(this.o, x); this.o += 2; } i16(x) { this.need(2); this.v.setInt16(this.o, clamp(Math.round(x), -32768, 32767)); this.o += 2; }
  u32(x) { this.need(4); this.v.setUint32(this.o, x >>> 0); this.o += 4; } f32(x) { this.need(4); this.v.setFloat32(this.o, x); this.o += 4; }
  done() { return this.b.slice(0, this.o); }
}
class Reader {
  constructor(b) { this.v = b instanceof ArrayBuffer ? new DataView(b) : new DataView(b.buffer, b.byteOffset, b.byteLength); this.o = 0; }
  get left() { return this.v.byteLength - this.o; }
  u8() { return this.v.getUint8(this.o++); } i8() { return this.v.getInt8(this.o++); } u16() { const x = this.v.getUint16(this.o); this.o += 2; return x; } i16() { const x = this.v.getInt16(this.o); this.o += 2; return x; }
  u32() { const x = this.v.getUint32(this.o); this.o += 4; return x; } f32() { const x = this.v.getFloat32(this.o); this.o += 4; return x; }
}
const ANG = 10000, qa = (a) => clamp(Math.round(wrapAngle(a) * ANG), -31416, 31416);
/** Rounds a command to exactly what the wire carries, so prediction and server agree bit for bit. */
export function quantize(c) { c.mx = clamp(Math.round(c.mx * 100), -100, 100) / 100; c.mz = clamp(Math.round(c.mz * 100), -100, 100) / 100; for (const k of ['yaw', 'pitch', 'ay', 'ap']) c[k] = qa(c[k]) / ANG; return c; }
export function encodeInput(cmds) { const w = new Writer(8 + cmds.length * 22); w.u8(INPUT); w.u8(cmds.length); for (const c of cmds) { w.u16(c.seq); w.u16(c.b); w.i8(Math.round(c.mx * 100)); w.i8(Math.round(c.mz * 100)); w.i16(c.yaw * ANG); w.i16(c.pitch * ANG); w.i16(c.ay * ANG); w.i16(c.ap * ANG); w.u32(c.vt); w.u8((c.sl & 3) | (c.auto ? 4 : 0) | (Math.max(0, THROW_IDS.indexOf(c.th)) << 4)); } return w.done(); }
/** Returns validated commands, or null when the message is malformed. */
export function decodeInput(buf) {
  const r = new Reader(buf); if (r.left < 2 || r.u8() !== INPUT) return null; const n = r.u8(); if (n > 12 || r.left !== n * 19) return null; const out = [];
  for (let i = 0; i < n; i++) { const c = { seq: r.u16(), b: r.u16(), mx: clamp(r.i8() / 100, -1, 1), mz: clamp(r.i8() / 100, -1, 1), yaw: r.i16() / ANG, pitch: r.i16() / ANG, ay: r.i16() / ANG, ap: r.i16() / ANG, vt: r.u32() }, k = r.u8(); c.sl = Math.min(2, k & 3); c.auto = (k & 4) !== 0; c.th = THROW_IDS[(k >> 4) & 3]; out.push(c); } return out;
}
export const F = { ADS: 1, RELOAD: 2, SWAP: 4, THROW: 8, HEAL: 16, ALIVE: 32, SPRINT: 64, CHUTE: 128 };
const PX = 50, PY = 50;
function putPlayer(w, p, showHp) { const m = p.m, a = p.a, g = a.slots[a.cur]; w.u8(p.id); w.i16(m.x * PX); w.i16(m.y * PY); w.i16(m.z * PX); w.i16(qa(m.yaw)); w.i8((m.pitch / 1.6) * 127); w.u8(m.stance | (m.mode << 2) | (m.ground ? 64 : 0)); w.u8((a.adsT > 0.3 ? F.ADS : 0) | (a.reloadT > 0 ? F.RELOAD : 0) | (a.swapT > 0 ? F.SWAP : 0) | (a.thrT > 0 ? F.THROW : 0) | (a.healT > 0 ? F.HEAL : 0) | (p.alive ? F.ALIVE : 0) | (m.chute ? F.CHUTE : 0)); w.u8(g ? WIDS.indexOf(g.id) + 1 : 0); w.u8(showHp ? Math.ceil(p.hp) : 255); w.u8(p.veh ? p.veh.id + 1 : 0); w.u8(p.veh ? p.veh.seat : 0); }
function getPlayer(r) { const o = { id: r.u8(), x: r.i16() / PX, y: r.i16() / PY, z: r.i16() / PX, yaw: r.i16() / ANG, pitch: (r.i8() / 127) * 1.6 }, s = r.u8(), f = r.u8(), g = r.u8(); o.stance = s & 3; o.mode = (s >> 2) & 15; o.ground = (s & 64) !== 0; o.f = f; o.weapon = g ? WIDS[g - 1] : null; o.hp = r.u8(); o.veh = r.u8() - 1; o.seat = r.u8(); return o; }

/** s = { tick, ack, self: player|null, vehicle, players, vehicles, shots, team } */
export function encodeSnap(s) {
  const w = new Writer(1024); w.u8(SNAP); w.u32(s.tick); w.u16(s.ack); const p = s.self; w.u8(p ? 1 : 0);
  if (p) {
    const m = p.m, a = p.a, g = a.slots[a.cur]; for (const k of MOVER_FIELDS) w.f32(m[k]); w.u8(m.stance); w.u8(m.mode); w.u8(m.jumps | (m.ground ? 8 : 0) | (m.chute ? 16 : 0) | (m.vault ? 32 : 0) | (p.alive ? 64 : 0)); w.i16(m.ladder); w.u16(m.prev); if (m.vault) { const v = m.vault; for (const k of ['t', 'd', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1']) w.f32(v[k]); }
    w.u8(a.cur); w.u8(g ? Math.min(255, g.mag) : 0); w.u16(a.seq); w.u8(Math.min(255, a.spray)); w.u8(a.burst | (a.arm ? 8 : 0) | (a.queue ? 16 : 0)); w.u16(a.prev); for (const k of ARS_FIELDS) w.f32(a[k]);
    w.u8(Math.ceil(p.hp)); w.u8(Math.round(p.boost)); w.u8(a.vest ? Math.min(255, Math.ceil(a.vest.dur)) : 0); w.u8(a.helmet ? Math.min(255, Math.ceil(a.helmet.dur)) : 0); w.u8(p.veh ? p.veh.id + 1 : 0); w.u8(p.veh ? p.veh.seat : 0); if (s.vehicle) { w.u8(1); for (const k of VEH_FIELDS) w.f32(s.vehicle[k]); w.u8(s.vehicle.ground); } else w.u8(0);
  }
  w.u8(s.players.length); for (const q of s.players) putPlayer(w, q, !p || s.spectator || (s.team >= 0 && q.team === s.team));
  w.u8(s.vehicles.length); for (const v of s.vehicles) { w.u8(v.id); w.i16(v.x * PX); w.i16(v.y * PY); w.i16(v.z * PX); w.i16(qa(v.yaw)); w.i8(v.pitch * 80); w.i8(v.roll * 80); w.i8(clamp(v.speed * 3, -127, 127)); w.i8(v.steer * 100); w.u8(Math.ceil((v.hp / v.maxHp) * 100)); }
  w.u8(Math.min(255, s.shots.length)); for (const q of s.shots.slice(0, 255)) { w.u8(q.id); w.u8(q.w); w.u16(q.seq); w.i16(qa(q.yaw)); w.i16(q.pitch * ANG); w.u8(Math.min(255, Math.round(q.spread * 20))); w.i16(q.x * PX); w.i16(q.y * PY); w.i16(q.z * PX); w.u8(q.silent ? 1 : 0); }
  return w.done();
}
export function decodeSnap(buf) {
  const r = new Reader(buf); if (r.u8() !== SNAP) return null; const s = { tick: r.u32(), ack: r.u16(), self: null, players: [], vehicles: [], shots: [] };
  if (r.u8()) {
    const m = {}, a = {}, o = (s.self = { m, a }); for (const k of MOVER_FIELDS) m[k] = r.f32(); m.stance = r.u8(); m.mode = r.u8(); const f = r.u8(); m.jumps = f & 7; m.ground = !!(f & 8); m.chute = f & 16 ? 1 : 0; o.alive = !!(f & 64); m.ladder = r.i16(); m.prev = r.u16(); m.vault = null; if (f & 32) { m.vault = {}; for (const k of ['t', 'd', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1']) m.vault[k] = r.f32(); }
    a.cur = r.u8(); o.mag = r.u8(); a.seq = r.u16(); a.spray = r.u8(); const g = r.u8(); a.burst = g & 7; a.arm = g & 8 ? 1 : 0; a.queue = g & 16 ? 1 : 0; a.prev = r.u16(); for (const k of ARS_FIELDS) a[k] = r.f32(); o.hp = r.u8(); o.boost = r.u8(); o.vest = r.u8(); o.helmet = r.u8(); o.veh = r.u8() - 1; o.seat = r.u8(); if (r.u8()) { o.vehicle = {}; for (const k of VEH_FIELDS) o.vehicle[k] = r.f32(); o.vehicle.ground = r.u8(); }
  }
  let n = r.u8(); while (n--) s.players.push(getPlayer(r)); n = r.u8(); while (n--) s.vehicles.push({ id: r.u8(), x: r.i16() / PX, y: r.i16() / PY, z: r.i16() / PX, yaw: r.i16() / ANG, pitch: r.i8() / 80, roll: r.i8() / 80, speed: r.i8() / 3, steer: r.i8() / 100, hp: r.u8() / 100 });
  n = r.u8(); while (n--) s.shots.push({ id: r.u8(), w: r.u8(), seq: r.u16(), yaw: r.i16() / ANG, pitch: r.i16() / ANG, spread: r.u8() / 20, x: r.i16() / PX, y: r.i16() / PY, z: r.i16() / PX, silent: r.u8() }); return s;
}
