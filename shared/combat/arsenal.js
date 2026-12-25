// Weapon handling as a pure step function. The server runs it for everyone and each client runs it for its own
// player, so firing, reloading and swapping feel instant while the server keeps the final word.
import { WEAPONS, statsFor, AMMO } from './weapons.js';
import { THROWS, THROW_TIME, THROW_RELEASE, HEALS, PACKS } from './items.js';
import { BTN, MODE } from '../constants.js';
import { mulberry32, clamp } from '../math.js';

export const SWAP_TIME = 0.42;
export function createArsenal() {
  return { slots: [null, null, null], cur: 0, ammo: {}, heals: {}, thr: {}, atts: {}, vest: null, helmet: null, pack: 0,
    cd: 0, reloadT: 0, swapT: 0, burst: 0, spray: 0, heat: 0, seq: 0, thrT: 0, thrKind: '', arm: 0, adsT: 0, healT: 0, healId: '', prev: 0, dry: 0, infinite: 0 };
}
/** Numbers the server sends for reconciliation, in wire order. */
export const ARS_FIELDS = ['cd', 'reloadT', 'swapT', 'heat', 'thrT', 'adsT', 'healT'];
export const giveWeapon = (id, att = {}, mag) => ({ id, att, mag: mag ?? statsFor(id, att).mag, mode: 0 });
export const current = (a) => a.slots[a.cur];
export const statsOf = (a, i = a.cur) => (a.slots[i] ? statsFor(a.slots[i].id, a.slots[i].att) : null);
export const canUseGun = (m) => m.mode !== MODE.SWIM && m.mode !== MODE.LADDER && m.mode !== MODE.VAULT && m.mode !== MODE.DEAD && !m.chute;
export const maxAmmo = (a, k) => Math.round(AMMO[k].max * PACKS[a.pack].cap);

/** Current cone half angle in degrees. */
export function spreadOf(a, s, m) {
  let v = s.spr[0] + (s.spr[1] - s.spr[0]) * a.adsT; const st = m.stance === 2 ? 0.55 : m.stance === 1 ? 0.75 : 1, sp = clamp(Math.hypot(m.vx, m.vz) / 6, 0, 1.3);
  v = v * st + s.spr[2] * sp * (1 - 0.55 * a.adsT) + a.heat * (1 - 0.35 * a.adsT); if (!m.ground && m.mode !== MODE.VEHICLE) v += s.spr[2] * (m.mode === MODE.JET ? 0.7 : 1) * (1 - 0.4 * a.adsT) + 0.25; return v;
}
/** Directions of every pellet for shot `seq` of player `id`; identical on both sides. */
export function pelletDirs(id, seq, yaw, pitch, spread, n) {
  const r = mulberry32((id * 7919 + seq * 104729) >>> 0), out = [], cp = Math.cos(pitch), f = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], R = [Math.cos(yaw), 0, -Math.sin(yaw)], U = [Math.sin(yaw) * Math.sin(pitch), cp, Math.cos(yaw) * Math.sin(pitch)];
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, k = Math.tan((spread * Math.PI) / 180) * Math.sqrt(r()), x = Math.cos(a) * k, y = Math.sin(a) * k, d = [f[0] + R[0] * x + U[0] * y, f[1] + U[1] * y, f[2] + R[2] * x + U[2] * y], l = Math.hypot(...d); out.push([d[0] / l, d[1] / l, d[2] / l]); } return out;
}
/**
 * Advances weapon state by one tick. cmd adds { sl: wanted slot, th: throwable id } to the movement command.
 * hooks: { fire(stats, seq, spread, shotIndex), dry(), reload(), swap(), release(kind), healed(id) } - all optional.
 */
export function stepArsenal(a, cmd, m, dt, hooks) {
  const b = cmd.b, down = (k) => (b & k) !== 0, hit = (k) => (b & k) !== 0 && (a.prev & k) === 0, ok = canUseGun(m) && !cmd.driver;
  a.cd = Math.max(0, a.cd - dt); a.swapT = Math.max(0, a.swapT - dt);
  // healing is interrupted by shooting, throwing or sprinting
  if (a.healT > 0) { if (down(BTN.FIRE) || down(BTN.THROW) || (down(BTN.SPRINT) && cmd.mz > 0.4) || !a.heals[a.healId]) { a.healT = 0; a.healId = ''; } else if ((a.healT -= dt) <= 0) { const id = a.healId; a.healT = 0; a.healId = ''; if (!a.infinite) a.heals[id]--; hooks?.healed?.(id); } }
  if (cmd.sl !== a.cur && a.slots[cmd.sl] && a.thrT <= 0) { a.cur = cmd.sl; a.swapT = SWAP_TIME; a.reloadT = 0; a.burst = 0; a.heat = 0; a.spray = 0; hooks?.swap?.(); }
  const w = a.slots[a.cur], s = w ? statsFor(w.id, w.att) : null;
  const ads = down(BTN.ADS) && ok && a.swapT <= 0 && a.thrT <= 0 && s; a.adsT = clamp(a.adsT + (ads ? dt : -dt * 1.25) / (s?.ads || 0.2), 0, 1);
  // throwables: hold to aim, let go to throw
  if (a.thrT > 0) { const before = a.thrT; a.thrT = Math.max(0, a.thrT - dt); if (THROW_TIME - before < THROW_RELEASE && THROW_TIME - a.thrT >= THROW_RELEASE) { a.thr[a.thrKind] = Math.max(0, (a.thr[a.thrKind] || 0) - 1); hooks?.release?.(a.thrKind); } }
  else if (a.arm) { if (!down(BTN.THROW)) { a.arm = 0; if (a.thr[a.thrKind] > 0 && ok) a.thrT = THROW_TIME; } }
  else if (hit(BTN.THROW) && ok && THROWS[cmd.th] && a.thr[cmd.th] > 0) { a.arm = 1; a.thrKind = cmd.th; a.reloadT = 0; }
  const busy = a.swapT > 0 || a.thrT > 0 || a.arm || a.healT > 0;
  if (s) {
    const res = a.infinite ? 999 : a.ammo[s.ammo] || 0;
    if (a.reloadT > 0) { if (busy || !ok) a.reloadT = 0; else if ((a.reloadT -= dt) <= 0) { a.reloadT = 0; const n = Math.min(s.mag - w.mag, res); w.mag += n; if (!a.infinite) a.ammo[s.ammo] = res - n; hooks?.loaded?.(); } }
    else if ((hit(BTN.RELOAD) || (w.mag <= 0 && a.cd <= 0.05 && down(BTN.FIRE)) || (w.mag <= 0 && a.cd <= 0 && cmd.auto)) && w.mag < s.mag && res > 0 && !busy && ok) { a.reloadT = s.reload; a.burst = 0; hooks?.reload?.(s); }
    const mode = s.modes[w.mode % s.modes.length] || 'single', trig = hit(BTN.FIRE), hold = down(BTN.FIRE); if (!hold) a.spray = 0;
    if (mode === 'burst' && trig && a.cd <= 0 && !a.burst) a.burst = s.burst; if (mode !== 'burst') a.burst = 0;
    const want = mode === 'auto' ? hold : mode === 'burst' ? a.burst > 0 : trig || (hold && a.queue); a.queue = mode === 'single' && trig && a.cd > 0 && a.cd < 0.12 ? 1 : a.queue && hold && a.cd > 0 ? 1 : 0;
    if (want && !busy && ok && a.reloadT <= 0 && a.cd <= 1e-6) {
      if (w.mag > 0) {
        const sp = spreadOf(a, s, m); w.mag--; a.seq = (a.seq + 1) & 0xffff; a.queue = 0; a.cd += s.interval; if (a.burst > 0) { a.burst--; if (!a.burst) a.cd += s.burstGap; } hooks?.fire?.(s, a.seq, sp, a.spray); a.spray++; a.heat = Math.min(a.heat + s.spr[3], s.spr[3] * 9);
      } else { a.burst = 0; if (trig) hooks?.dry?.(); }
    }
    a.heat = Math.max(0, a.heat - dt * (a.cd > 0 ? 0.35 : 2.6));
  }
  a.prev = b;
}
/** Speed factor from the weapon in hand. */
export const gunSpeed = (a) => { const w = current(a); return w ? WEAPONS[w.id].mob : 1.08; };
export function startHeal(a, id, hp, boost) { const h = HEALS[id]; if (!h || !(a.heals[id] > 0) || a.healT > 0 || (h.hp && hp >= h.cap) || (h.boost && boost >= 100)) return false; a.healT = h.time; a.healId = id; a.reloadT = 0; return true; }

/** Adds an item from the ground. Returns { left, drop }: what did not fit, and what was swapped out. */
export function takeItem(a, it, slot = -1) {
  const drop = []; switch (it.k) {
    case 'w': { const def = WEAPONS[it.id], i = def.slot === 'pistol' ? 2 : slot >= 0 && slot < 2 ? slot : !a.slots[0] ? 0 : !a.slots[1] ? 1 : a.cur < 2 ? a.cur : 0, old = a.slots[i]; if (old) drop.push({ k: 'w', id: old.id, n: 1, mag: old.mag, att: old.att }); a.slots[i] = { id: it.id, att: { ...it.att }, mag: it.mag ?? 0, mode: 0 }; if (a.cur === i) { a.swapT = SWAP_TIME; a.reloadT = 0; a.burst = 0; } return { left: 0, drop, slot: i }; }
    case 'a': { const room = Math.max(0, maxAmmo(a, it.id) - (a.ammo[it.id] || 0)), n = Math.min(room, it.n); a.ammo[it.id] = (a.ammo[it.id] || 0) + n; return { left: it.n - n, drop }; }
    case 'h': { const room = Math.max(0, Math.round(HEALS[it.id].max * PACKS[a.pack].cap) - (a.heals[it.id] || 0)), n = Math.min(room, it.n); a.heals[it.id] = (a.heals[it.id] || 0) + n; return { left: it.n - n, drop }; }
    case 'g': { const room = Math.max(0, THROWS[it.id].max - (a.thr[it.id] || 0)), n = Math.min(room, it.n); a.thr[it.id] = (a.thr[it.id] || 0) + n; return { left: it.n - n, drop }; }
    case 't': { const room = Math.max(0, 3 - (a.atts[it.id] || 0)), n = Math.min(room, it.n); a.atts[it.id] = (a.atts[it.id] || 0) + n; return { left: it.n - n, drop }; }
    case 'v': case 'm': { const f = it.k === 'v' ? 'vest' : 'helmet', cur = a[f]; if (cur && (cur.lv > it.id || (cur.lv === it.id && cur.dur >= (it.dur ?? 1e9)))) return { left: 1, drop }; if (cur) drop.push({ k: it.k, id: cur.lv, n: 1, dur: cur.dur }); a[f] = { lv: it.id, dur: it.dur ?? null }; return { left: 0, drop }; }
    case 'p': if (a.pack >= it.id) return { left: 1, drop }; if (a.pack) drop.push({ k: 'p', id: a.pack, n: 1 }); a.pack = it.id; return { left: 0, drop };
  } return { left: it.n, drop };
}
