// Room directory and matchmaking. Used by the Node server and, with no accounts, by the offline worker.
import { GameRoom, cleanLook } from '../sim/GameRoom.js';
import { MODES, MAPS } from '../sim/modes.js';
import { PROTOCOL } from './protocol.js';
import { TICK } from '../constants.js';
import { clamp } from '../math.js';

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
export class Lobby {
  /** o: { world(id), accounts?, maxRooms, random(), offline } */
  constructor(o) { Object.assign(this, { world: o.world, accounts: o.accounts || null, maxRooms: o.maxRooms || 40, random: o.random || Math.random, offline: !!o.offline }); this.rooms = new Map(); this.clients = new Set(); this.n = 0; this.acc = 0; this.load = 0; }
  code() { let c; do { c = ''; for (let i = 0; i < 5; i++) c += CODE[(this.random() * CODE.length) | 0]; } while (this.rooms.has(c)); return c; }
  /** conn: { send(data), close() } and is given .client fields after hello. */
  connect(conn) { conn.name = 'Player'; conn.look = null; conn.loadout = null; conn.room = null; conn.token = this.code() + this.code(); this.clients.add(conn); return conn; }
  say(c, o) { c.send(JSON.stringify(o)); }
  disconnect(c) { this.clients.delete(c); if (c.room) { const r = c.room; r.leave(c); c.room = null; this.sweep(r); } this.accounts?.offline(c); }
  sweep(r) { if (!r.humans) { r.emptyAt ??= Date.now(); } else r.emptyAt = null; }
  create({ mode, map, bots, skill, priv, quick, time }) {
    if (this.rooms.size >= this.maxRooms) return null; const M = MODES[mode]; if (!M) return null; const mp = M.maps.includes(map) ? map : M.maps[(this.random() * M.maps.length) | 0], code = this.code();
    const r = new GameRoom({ id: code, code, mode, map: mp, world: this.world(MAPS[mp].world), bots: clamp(bots ?? M.bots, 0, M.max), skill: clamp(skill ?? 1, 0, 3), priv, seed: (this.random() * 2 ** 31) | 0, time: ['day', 'sunset', 'morning'].includes(time) ? time : ['day', 'day', 'sunset', 'morning'][(this.random() * 4) | 0], onEnd: (rows, room) => this.accounts?.results(rows, room) }); r.quick = !!quick; this.rooms.set(code, r); return r;
  }
  enter(c, r) { if (c.room) this.exit(c); r.emptyAt = null; const p = r.join(c); if (!p) return this.say(c, { t: 'err', m: 'That room is full.' }); c.room = r; this.accounts?.presence(c); }
  exit(c) { const r = c.room; if (!r) return; const p = c.player; r.leave(c); if (p && r.players.get(p.id) === p && !p.client) { if (p.alive) { r.exitVehicle(p, true); if (r.mode.zone) r.kill(p, null, 'left', false); } r.remove(p); } c.room = null; c.player = null; r.fillBots(); this.sweep(r); this.accounts?.presence(c); }
  find(mode, map) { let best = null; for (const r of this.rooms.values()) { if (r.priv || r.modeId !== mode || (map && r.mapId !== map)) continue; const h = r.humans, open = r.count < r.mode.max || [...r.players.values()].some((p) => p.bot); if (!open || !h || (r.mode.zone && r.phase !== 'lobby')) continue; if (!best || h > best.humans) best = r; } return best; }

  message(c, data) {
    if (typeof data !== 'string') { if (c.room) return c.room.input(c, data); return true; } let o; try { o = JSON.parse(data); } catch { return false; } if (!o || typeof o.t !== 'string') return false;
    switch (o.t) {
      case 'hello': { if (o.v !== PROTOCOL) { this.say(c, { t: 'err', m: 'The game was updated. Reload the page.', fatal: 1 }); return true; } if (cleanName(o.name)) c.name = cleanName(o.name); c.look = cleanLook(o.look) || cleanLook({}); c.loadout = o.loadout; if (this.accounts) this.accounts.hello(c, o); else this.say(c, { t: 'me', offline: 1 }); if (o.resume && c.token) for (const r of this.rooms.values()) if ([...r.players.values()].some((p) => p.token === c.token && !p.client)) { this.enter(c, r); break; } return true; }
      case 'quick': { if (!MODES[o.mode]) return false; const r = this.find(o.mode, MAPS[o.map] ? o.map : null) || this.create({ mode: o.mode, map: o.map, bots: o.bots, skill: o.skill, quick: o.quick, time: o.time }); if (!r) this.say(c, { t: 'err', m: 'The server is full right now. Try again in a minute.' }); else this.enter(c, r); return true; }
      case 'create': { const r = MODES[o.mode] && this.create({ mode: o.mode, map: o.map, bots: o.bots, skill: o.skill, priv: true, time: o.time }); if (!r) this.say(c, { t: 'err', m: 'Could not create the room.' }); else this.enter(c, r); return true; }
      case 'join': { const r = this.rooms.get(String(o.code || '').toUpperCase().trim()); if (!r) this.say(c, { t: 'err', m: 'No room with that code.' }); else if (r !== c.room) this.enter(c, r); return true; }
      case 'quit': this.exit(c); this.say(c, { t: 'bye' }); return true; case 'rooms': this.say(c, { t: 'rooms', online: this.clients.size, l: [...this.rooms.values()].filter((r) => !r.priv && r.humans).slice(0, 30).map((r) => ({ code: r.code, mode: r.modeId, map: r.mapId, h: r.humans, n: r.count, max: r.mode.max, p: r.phase })) }); return true;
      case 'look': c.look = cleanLook(o.l) || c.look; c.room?.msg(c, o); this.accounts?.save(c); return true; case 'loadout': c.loadout = o.l; c.room?.msg(c, o); return true; case 'ping': if (!c.room) { this.say(c, { t: 'pong', c: o.c, s: 0 }); return true; } break;
    }
    if (this.accounts?.message(c, o, this)) return true; if (c.room) c.room.msg(c, o); return true;
  }
  /** Advances every room by real time in fixed ticks. */
  update(dt) { this.acc = Math.min(this.acc + dt, 0.25); while (this.acc >= 1 / TICK) { this.acc -= 1 / TICK; for (const [id, r] of this.rooms) { if (r.emptyAt && Date.now() - r.emptyAt > (r.priv ? 120000 : 50000)) { this.rooms.delete(id); continue; } if (r.humans || (r.emptyAt && [...r.players.values()].some((p) => !p.bot))) try { r.step(); } catch (e) { console.error('room', id, e); this.rooms.delete(id); r.emit({ t: 'err', m: 'The match hit an error and was closed.' }); for (const c of [...r.clients]) { c.room = null; c.player = null; this.say(c, { t: 'bye' }); } } } } }
}
