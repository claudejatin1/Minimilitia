// Computer players. A bot only ever produces the same command a human client would send, so it obeys the same
// movement, ammunition, recoil and damage rules. Skill changes reaction time, aim error and decision making.
import { BTN, MODE } from '../constants.js';
import { clamp, wrapAngle, lerp } from '../math.js';
import { WEAPONS } from '../combat/weapons.js';
import { statsOf, current } from '../combat/arsenal.js';
import { eyePos } from './ballistics.js';
import { navFor } from './NavGraph.js';
import { zoneAt } from './modes.js';

const SKILL = [ // reaction s, aim error rad, error settle /s, turn rad/s, sight m, burst discipline, strafe, grenades, headshots
  { react: 0.85, err: 0.105, settle: 0.7, turn: 3.2, sight: 65, strafe: 0.25, nade: 0.04, head: 0.04 }, { react: 0.5, err: 0.062, settle: 1.2, turn: 5, sight: 95, strafe: 0.55, nade: 0.12, head: 0.12 },
  { react: 0.3, err: 0.036, settle: 1.9, turn: 7.5, sight: 130, strafe: 0.8, nade: 0.22, head: 0.24 }, { react: 0.18, err: 0.02, settle: 3, turn: 11, sight: 180, strafe: 1, nade: 0.32, head: 0.4 },
];
const NAMES = ['Falcon', 'Mako', 'Cinder', 'Rook', 'Jackal', 'Sable', 'Onyx', 'Viper', 'Kodiak', 'Ember', 'Dingo', 'Talon', 'Bishop', 'Raptor', 'Comet', 'Hazel', 'Lynx', 'Moss', 'Nomad', 'Orca', 'Pike', 'Quill', 'Raven', 'Slate', 'Tundra', 'Umbra', 'Wasp', 'Yeti', 'Zephyr', 'Badger', 'Cobra', 'Drift', 'Echo', 'Flint', 'Gecko', 'Hornet', 'Ibex', 'Jinx', 'Kite', 'Lotus', 'Magpie', 'Nettle', 'Otter', 'Puma', 'Quartz', 'Rhino', 'Sparrow', 'Thorn', 'Urchin', 'Vulture'];
export const botName = (i) => NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (1 + Math.floor(i / NAMES.length)) : '');
const E = [0, 0, 0], T = [0, 0, 0];

export class Bot {
  constructor(room, p, skill) { this.r = room; this.p = p; this.k = SKILL[skill]; this.skill = skill; this.nav = navFor(room.world, room.phys); this.reset(); this.think = Math.random() * 0.25; }
  reset() { this.path = null; this.pi = 0; this.goal = null; this.enemy = null; this.seen = 0; this.lastSeen = -1e9; this.lastPos = null; this.err = [0, 0]; this.stuck = 0; this.px = 0; this.pz = 0; this.side = 1; this.sideT = 0; this.fireT = 0; this.pauseT = 0; this.jumpT = 0; this.jet = 0; this.heard = null; this.blind = 0; this.stance = 0; this.repath = 0; this.nadeT = 6 + Math.random() * 8; this.holdNade = 0; this.lootT = 0; this.avoid = new Map(); }
  /** Called by the room when something loud happens or damage arrives. */
  hear(x, y, z, d) { const m = this.p.m, q = Math.hypot(x - m.x, z - m.z); if (q < d && !this.enemy && this.r.rnd() < 0.5) this.heard = { p: [x + (this.r.rnd() - 0.5) * 8, y, z + (this.r.rnd() - 0.5) * 8], t: this.r.time }; }
  hurt(att) { if (att && att !== this.p && att.alive) { this.alert = { p: att, t: this.r.time }; if (!this.enemy) { this.lastPos = [att.m.x, att.m.y, att.m.z]; this.lastSeen = this.r.time; } } }
  visible(q) { const r = this.r, m = this.p.m; eyePos(m, E); eyePos(q.m, T); if (r.smokeBlocks(E, T)) return false; return r.phys.visible(E[0], E[1], E[2], T[0], T[1] - 0.12, T[2], r.ents) || r.phys.visible(E[0], E[1], E[2], q.m.x, q.m.y + 0.75, q.m.z, r.ents); }

  sense() {
    const r = this.r, p = this.p, m = p.m, now = r.time; if (this.blind > now) { this.enemy = null; return; } let best = null, bs = 1e9; const sight = this.k.sight * (r.mode.zone ? 0.62 : 1) * (p.a.adsT > 0.5 ? 1.35 : 1);
    for (const q of r.players.values()) { if (q === p || !q.alive || r.sameTeam(p, q) || q.prot > now) continue; const dx = q.m.x - m.x, dz = q.m.z - m.z, d = Math.hypot(dx, dz); if (d > sight) continue; const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - m.yaw)), known = this.enemy === q || (this.alert?.p === q && now - this.alert.t < 2500); if (!known && off > (d < 9 ? 1.9 : 1.05)) continue; if (!known && q.m.stance === 2 && d > sight * 0.45) continue; const s = d * (this.enemy === q ? 0.6 : 1) * (known ? 0.7 : 1); if (s < bs) { if (!this.visible(q)) continue; bs = s; best = q; } }
    if (best) { if (this.enemy !== best) { const a = this.r.rnd() * 6.28; this.seen = now; const e = this.k.err * (1.4 + this.r.rnd()); this.err = [Math.cos(a) * e, Math.sin(a) * e * 0.6]; this.head = this.r.rnd() < this.k.head; } this.enemy = best; this.lastSeen = now; this.lastPos = [best.m.x, best.m.y, best.m.z]; } else if (this.enemy) { this.enemy = null; this.err = [this.err[0] * 1.5, this.err[1] * 1.5]; }
  }
  go(x, y, z, kind) { const n = this.nav, m = this.p.m; const a = n.start(m.x, m.y, m.z), b = n.nearest(x, y, z, 16); this.goal = { p: [x, y, z], kind }; if (a < 0 && b >= 0) { const q = this.r.rnd() * 6.28; this.wig = { x: Math.cos(q), z: Math.sin(q), t: this.r.time + 1100 }; this.path = null; this.goal = null; this.repath = this.r.time + 1000; return true; } if (a < 0 || b < 0) { this.path = [[x, y, z, 'out']]; this.pi = 0; return b >= 0; } const path = n.path(a, b); this.path = path || [[x, y, z, 'out']]; if (path && (kind === 'loot' || kind === 'exact')) this.path.push([x, y, z, 'in']); this.pi = 0; if (this.path.length > 1) { const q = this.path[0], w = this.path[1]; if (Math.hypot(q[0] - m.x, q[2] - m.z) + Math.hypot(q[0] - w[0], q[2] - w[2]) > Math.hypot(w[0] - m.x, w[2] - m.z) + 3) this.pi = 0; } this.stuck = 0; return !!path; }

  plan() {
    const r = this.r, p = this.p, m = p.m, a = p.a, now = r.time, rnd = () => r.rnd(); if (this.repath > now) return; this.repath = now + 400 + rnd() * 500; const z = zoneAt(r.zone, now + 18000), out = z && Math.hypot(m.x - z.x, m.z - z.z) > z.r * 0.92;
    if (out && this.goal?.kind !== 'zone') { const an = rnd() * 6.28, d = z.r * (0.2 + rnd() * 0.5), x = z.x + Math.cos(an) * d, q = z.z + Math.sin(an) * d; const i = this.nav.nearest(x, r.world.heightAt(x, q), q, 40); if (i >= 0) return void this.go(...this.nav.pos(i), 'zone'); }
    if (this.path && this.goal?.kind === 'zone') return;
    const armed = a.slots.some(Boolean); if (!armed && r.items.size && this.goal?.kind !== 'loot') { this.path = null; this.lootT = 0; this.heard = null; }
    if (armed && p.hp < 45 && now - this.lastSeen < 5000 && this.goal?.kind !== 'cover' && this.lastPos && rnd() < 0.35 + this.skill * 0.18) return void this.hide();
    if (armed && this.lastPos && now - this.lastSeen < 9000 && !this.enemy) { if (this.goal?.kind !== 'chase') { const s = statsOf(a); if (s && !s.scoped) this.go(...this.lastPos, 'chase'); } if (this.goal?.kind === 'chase') return; }
    if (this.heard && now - this.heard.t < 4000 && !this.path) { const h = this.heard; this.heard = null; return void this.go(...h.p, 'noise'); }
    if (r.items.size && (!this.path || this.goal?.kind === 'roam' || this.goal?.kind === 'cover') && this.lootT < now) { this.lootT = now + 900; const it = this.wantItem(); if (it) { if (this.go(it.x, it.y, it.z, 'loot')) { if (this.goal) this.goal.item = it.id; return; } this.avoid.set(it.id, now + 60000); } }
    if (!this.path) {
      if (r.mode.zone) { for (let i = 0; i < 6; i++) { const an = rnd() * 6.28, d = 25 + rnd() * 90; let x = m.x + Math.cos(an) * d, q = m.z + Math.sin(an) * d; if (z) { const k = Math.hypot(x - z.x, q - z.z); if (k > z.r * 0.85) { x = z.x + ((x - z.x) / k) * z.r * 0.7; q = z.z + ((q - z.z) / k) * z.r * 0.7; } } const n = this.nav.nearest(x, r.world.heightAt(x, q), q, 20); if (n >= 0) return void this.go(...this.nav.pos(n), 'roam'); } }
      else { // deathmatch: drift towards where people are
        const foes = [...r.players.values()].filter((q) => q.alive && q !== p && !r.sameTeam(p, q)); if (foes.length && rnd() < 0.55) { const q = foes[(rnd() * foes.length) | 0]; return void this.go(q.m.x + (rnd() - 0.5) * 22, q.m.y, q.m.z + (rnd() - 0.5) * 22, 'roam'); } const c = r.roamPoints[(rnd() * r.roamPoints.length) | 0]; if (c) this.go(...c, 'roam'); }
    }
  }
  hide() { const m = this.p.m, l = this.lastPos, r = this.r; let best = null, bs = 1e9; this.nav.around(m.x, m.z, 22, (i) => { if (this.nav.comp[i] !== this.nav.main || r.rnd() < 0.4) return; const q = this.nav.pos(i), d = Math.hypot(q[0] - m.x, q[2] - m.z); if (d > 22 || d < 2 || d > bs) return; if (r.phys.visible(q[0], q[1] + 1.1, q[2], l[0], l[1] + 1.4, l[2], r.ents)) return; best = q; bs = d; }); if (best) this.go(...best, 'cover'); }
  wantItem() {
    const p = this.p, a = p.a, m = p.m, r = this.r; let best = null, bs = 0; const guns = a.slots.filter(Boolean), rng = guns.length ? 45 : 110; for (const it of r.items.values()) { const d = Math.hypot(it.x - m.x, it.z - m.z); if (d > rng || Math.abs(it.y - m.y) > (guns.length ? 5 : 9) || (this.avoid.get(it.id) || 0) > r.time) continue; const v = this.value(it, a); if (v <= 0) continue; const s = v / (d + 9 + Math.abs(it.y - m.y) * 3); if (s > bs) { bs = s; best = it; } } return best;
  }
  value(it, a) { switch (it.k) { case 'w': { const w = WEAPONS[it.i]; if (w.slot === 'pistol') return a.slots[2] || a.slots[0] ? 0 : 60; if (!a.slots[0]) return 110; if (!a.slots[1]) return 55; return 0; } case 'a': return a.slots.some((s) => s && WEAPONS[s.id].ammo === it.i) && (a.ammo[it.i] || 0) < 90 ? 45 : 0; case 'v': return (a.vest?.lv || 0) < it.i ? 28 + it.i * 9 : 0; case 'm': return (a.helmet?.lv || 0) < it.i ? 26 + it.i * 9 : 0; case 'p': return a.pack < it.i ? 14 : 0; case 'h': return (a.heals[it.i] || 0) < 2 ? 18 : 0; case 'g': return (a.thr[it.i] || 0) < 2 ? 12 : 0; case 't': return 0; } return 0; }

  /** Builds this tick's command. */
  step(dt) {
    const r = this.r, p = this.p, m = p.m, a = p.a, k = this.k, now = r.time, rnd = () => r.rnd(); const c = { seq: 0, b: 0, mx: 0, mz: 0, yaw: m.yaw, pitch: m.pitch, ay: 0, ap: 0, vt: now, sl: a.cur, th: 'frag', auto: true };
    if (r.phase !== 'live') { c.ay = c.yaw; c.ap = c.pitch; return c; } const near = r.nearHuman(p); this.think -= dt; if (this.think <= 0) { this.think = near ? 0.13 + rnd() * 0.06 : 0.45; this.sense(); this.plan(); }
    let ty = m.yaw, tp = 0, wx = 0, wz = 0, run = true; const s = statsOf(a), e = this.enemy && this.enemy.alive ? this.enemy : null, g = current(a);
    // --- choose a gun that has ammunition and fits the distance
    const res = (w) => (a.ammo[WEAPONS[w.id].ammo] || 0) > 0 || a.infinite; if (a.swapT <= 0 && (!g || (g.mag === 0 && a.cd <= 0 && (!res(g) || (e && a.reloadT > 0.8 && now > (this.swT || 0)))))) { for (const i of [0, 1, 2]) { const w = a.slots[i]; if (w && i !== a.cur && (w.mag > 0 || (!g && res(w)) || (g && !res(g) && res(w)))) { c.sl = i; this.swT = now + 4000; break; } } }
    if (m.chute) { const q = this.dropAt || (this.dropAt = this.pickDrop()); ty = Math.atan2(-(q[0] - m.x), -(q[1] - m.z)); const d = Math.hypot(q[0] - m.x, q[1] - m.z); wx = -Math.sin(ty) * Math.min(1, d / 6); wz = -Math.cos(ty) * Math.min(1, d / 6); tp = d < 25 ? -1.1 : -0.2; }
    else {
      // --- movement along the path
      if (this.path && this.pi < this.path.length) {
        const q = this.path[this.pi], dx = q[0] - m.x, dz = q[2] - m.z, d = Math.hypot(dx, dz), up = q[1] - m.y, last = this.pi === this.path.length - 1; ty = d > 0.3 ? Math.atan2(-dx, -dz) : m.yaw; wx = dx / (d || 1); wz = dz / (d || 1);
        if (q[3] === 'ladderTop' && up > 1.5) { const L = r.world.ladders.find((l) => Math.hypot(l.x - m.x, l.z - m.z) < 2.6 && l.y1 > m.y + 1); if (L) { ty = Math.atan2(L.nx, L.nz); wx = L.x - m.x; wz = L.z - m.z; if (Math.hypot(wx, wz) < 0.5 || m.mode === MODE.LADDER) { wx = -L.nx; wz = -L.nz; } const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; } }
        else if (q[3] === 'jet' && up > 1.3 && m.mode !== MODE.LADDER) { run = false; if (m.fuel > 0.9 || this.jet) { this.jet = m.fuel > 0.03 ? 1 : 0; c.b |= BTN.JET; if (up > 0.2 && m.vy > -1 && up > 2.4) { wx *= 0.12; wz *= 0.12; } } else { wx = wz = 0; } } else this.jet = 0;
        if (m.y > q[1] + 1 && q[3] === 'jet') this.jet = 0;
        if (d < (last ? 0.9 : 1.15) && Math.abs(up) < (q[3] === 'stair' ? 0.95 : 1.7)) { this.pi++; this.jet = 0; if (last) this.arrive(); }
        this.under = d < 0.9 && Math.abs(up) > 1 && q[3] !== 'jet' && q[3] !== 'ladderTop' ? (this.under || 0) + dt : 0; if (this.under > 0.9) { this.under = 0; const g0 = this.goal; if (g0?.item) { if ((this.miss = (this.miss || 0) + 1) > 1) { this.avoid.set(g0.item, now + 60000); this.miss = 0; } } this.path = null; this.repath = 0; }
        // open doors in the way, hop when stuck, give up when really stuck
        const moved = Math.hypot(m.x - this.px, m.z - this.pz); this.stuck = moved < 0.9 * dt && m.mode !== MODE.LADDER && !(c.b & BTN.JET) && Math.hypot(wx, wz) > 0.4 ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.8); if (this.stuck > 0.25 && this.doorT !== r.tick) { const door = r.doorNear(m, 1.9, 0); if (door) { r.useDoor(door, p); this.stuck = 0; } } if (this.stuck > 0.45 && this.jumpT < now) { c.b |= BTN.JUMP; this.jumpT = now + 700; } if (this.stuck > 1.9) { if (this.goal?.item) this.avoid.set(this.goal.item, now + 45000); this.path = null; this.stuck = 0; this.repath = 0; const q2 = rnd() * 6.28; this.wig = { x: Math.cos(q2), z: Math.sin(q2), t: now + 600 }; }
      } else if (this.path) this.arrive(); if (this.wig && this.wig.t > now) { wx = this.wig.x; wz = this.wig.z; } this.px = m.x; this.pz = m.z;
      if (m.mode === MODE.SWIM) c.b |= BTN.JUMP * (this.stuck > 0.2 ? 1 : 0);
      // --- fighting
      const st = Math.exp(-k.settle * dt); if (e && s) {
        eyePos(m, E); eyePos(e.m, T); const dx = e.m.x - m.x, dz = e.m.z - m.z, d = Math.hypot(dx, dz), tof = d / s.vel, lead = tof * (0.35 + this.skill * 0.22), vx = e.veh ? e.veh.v.vx : e.m.vx, vz = e.veh ? e.veh.v.vz : e.m.vz, ax = e.m.x + vx * lead - E[0], az = e.m.z + vz * lead - E[2], ayy = (this.head ? T[1] + 0.06 : T[1] - 0.42) - E[1] + 0.5 * 9.8 * s.drop * tof * tof; const drift = Math.sin(now * 0.0017 + p.id * 2) * k.err * 0.45; this.err[0] *= st; this.err[1] *= st;
        ty = Math.atan2(-ax, -az) + this.err[0] + drift; tp = Math.atan2(ayy, Math.hypot(ax, az)) + this.err[1] + Math.cos(now * 0.0023 + p.id) * k.err * 0.3; const settled = now - this.seen > k.react * 1000, on = Math.abs(wrapAngle(ty - m.yaw)) < 0.05 + 1.1 / Math.max(6, d), opt = s.cls === 'shotgun' ? 9 : s.cls === 'smg' ? 16 : s.scoped ? 70 : 30;
        run = false; if (d > 14 && s.cls !== 'shotgun') c.b |= BTN.ADS; const inR = d < s.range[1] * 0.9 && !(s.cls === 'shotgun' && d > 26) && !(s.splash && d < 7);
        if (settled && on && inR && this.pauseT < now && (s.cls !== 'sniper' || a.adsT > 0.85)) { c.b |= (s.modes[g.mode % s.modes.length] === 'single' || s.modes[0] === 'burst') ? ((r.tick + p.id) % (this.skill > 1 ? 3 : 5) < 2 ? BTN.FIRE : 0) : BTN.FIRE; this.fireT += dt; if (this.fireT > (d < 12 ? 1.6 : d < 35 ? 0.6 : 0.3) * (0.7 + rnd() * 0.6)) { this.fireT = 0; this.pauseT = now + (d < 12 ? 90 : 320) * (1.6 - this.skill * 0.3); } }
        if (this.sideT < now) { this.side = rnd() < 0.5 ? -1 : 1; this.sideT = now + 500 + rnd() * 1100; this.stance = rnd() < 0.22 && d > 18 ? 1 : 0; if (this.skill > 1 && d < 14 && rnd() < 0.3) c.b |= BTN.JUMP; }
        if (this.goal?.kind !== 'cover' && this.goal?.kind !== 'zone') { const adv = clamp((d - opt) / 14, -1, 1), str = k.strafe * this.side, n = [dx / d, dz / d]; wx = n[0] * adv - n[1] * str; wz = n[1] * adv + n[0] * str; const tx = m.x + wx * 1.4, tz = m.z + wz * 1.4; if (r.world.heightAt(tx, tz) < m.y - 3 && r.phys.cast(tx, m.y + 0.6, tz, 0, -1, 0, 4, r.ents) > 3.4) { wx = wz = 0; } if (this.stance) c.b |= BTN.CROUCH; } this.path && this.goal?.kind === 'roam' && (this.path = null);
        if (r.mode.jet > 1 && m.fuel > 0.6 && rnd() < 0.02) this.hop = now + 500; if (this.hop > now) c.b |= BTN.JET;
      } else {
        this.fireT = 0; if (!s) { /* unarmed: watch where you are going */ } else if (this.lastPos && now - this.lastSeen < 2600) { ty = Math.atan2(-(this.lastPos[0] - m.x), -(this.lastPos[2] - m.z)); run = false; } else if (this.alert && now - this.alert.t < 1200) ty = Math.atan2(-(this.alert.p.m.x - m.x), -(this.alert.p.m.z - m.z));
        if (g && s && g.mag < s.mag * 0.6 && now - this.lastSeen > 1500 && a.reloadT <= 0) c.b |= BTN.RELOAD; if (a.reloadT > 0) run = false;
        if (now - this.lastSeen > 3500 && a.healT <= 0 && p.hp < 70) { const h = p.hp < 65 && a.heals.firstaid ? 'firstaid' : a.heals.medkit ? 'medkit' : p.hp < 75 && a.heals.bandage ? 'bandage' : null; if (h) r.heal(p, h); } if (a.healT > 0) { run = false; if (this.goal?.kind !== 'zone') wx = wz = 0; }
        // flush out an enemy who ducked behind something
        const l = this.lastPos; if (l && now - this.lastSeen > 700 && now - this.lastSeen < 4500 && this.nadeT < now && a.thr.frag > 0) { const d = Math.hypot(l[0] - m.x, l[2] - m.z); this.nadeT = now + 9000; if (d > 9 && d < 34 && rnd() < k.nade * 2) this.holdNade = now + 480; }
        if (this.holdNade && l) { const d = Math.hypot(l[0] - m.x, l[2] - m.z); ty = Math.atan2(-(l[0] - m.x), -(l[2] - m.z)); tp = clamp(0.5 * Math.asin(clamp((15.5 * d) / 306, 0, 1)) - 0.17, -0.3, 0.8); if (now < this.holdNade) c.b |= BTN.THROW; else if (now > this.holdNade + 500) this.holdNade = 0; }
      }
    }
    const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; } const tr = k.turn * dt * (e ? 1 : 0.7), dy = wrapAngle(ty - m.yaw); c.yaw = wrapAngle(m.yaw + clamp(dy * (e ? 0.35 + this.skill * 0.12 : 0.22), -tr, tr)); c.pitch = m.pitch + clamp((tp - m.pitch) * 0.35, -tr, tr); c.ay = c.yaw; c.ap = c.pitch; const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); c.mx = wx * cs - wz * sn; c.mz = -(wx * sn + wz * cs); if (run && c.mz > 0.6 && !(c.b & (BTN.FIRE | BTN.ADS)) && (this.path?.length > 3 || r.mode.zone)) c.b |= BTN.SPRINT; void lerp; return c;
  }
  arrive() { const r = this.r, g = this.goal; this.path = null; this.repath = Math.min(this.repath, r.time + 120); if (g?.item) { const it = r.items.get(g.item); if (it && Math.hypot(it.x - this.p.m.x, it.z - this.p.m.z) < 2.6 && Math.abs(it.y - this.p.m.y) < 2.4) r.pickup(this.p, it.id); else if (it) this.avoid.set(it.id, r.time + 40000); } if (g?.kind === 'chase') this.lastPos = null; }
/** Landing spot near loot that few other bots have picked, so the fighting builds up instead of starting at once. */
  pickDrop() { const r = this.r, l = r.world.loot, m = this.p.m, taken = []; for (const o of r.players.values()) if (o.bot?.dropAt) taken.push(o.bot.dropAt); let best = [m.x, m.z], bs = -1; for (let i = 0; i < 24; i++) { const q = l[(r.rnd() * l.length) | 0].p; if (Math.hypot(q[0] - m.x, q[2] - m.z) > 300) continue; let near = 90; for (const t of taken) near = Math.min(near, Math.hypot(t[0] - q[0], t[1] - q[2])); if (near > bs) { bs = near; best = [q[0] + (r.rnd() - 0.5) * 8, q[2] + (r.rnd() - 0.5) * 8]; } } return best; }
}
