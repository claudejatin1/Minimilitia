// Player profiles, progression and friends in one JSON file. Every device gets a guest profile; adding a username
// and password makes it usable on other devices. Secrets are stored hashed only.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanName } from '../shared/net/Lobby.js';
import { levelFor } from '../shared/sim/modes.js';

const sha = (s) => createHash('sha256').update(s).digest('hex'), ID = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', hashPw = (p, salt) => scryptSync(p, salt, 32).toString('hex');
const fresh = () => ({ matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, dmg: 0, heads: 0, best: 0, wk: {} });
export class Accounts {
  constructor(dir) { this.file = join(dir, 'accounts.json'); mkdirSync(dir, { recursive: true }); this.p = new Map(); this.byToken = new Map(); this.byUser = new Map(); this.on = new Map(); if (existsSync(this.file)) try { for (const a of JSON.parse(readFileSync(this.file, 'utf8'))) this.index(a); } catch (e) { console.error('accounts file unreadable, starting empty:', e.message); renameSync(this.file, this.file + '.bad-' + Date.now()); } this.timer = setInterval(() => this.flush(), 15000); this.timer.unref?.(); }
  index(a) { this.p.set(a.id, a); for (const t of a.tokens) this.byToken.set(t, a); if (a.user) this.byUser.set(a.user.toLowerCase(), a); }
  flush() { if (!this.dirty) return; this.dirty = false; const old = Date.now() - 60 * 864e5; const keep = [...this.p.values()].filter((a) => a.user || a.stats.matches || a.seen > old); writeFileSync(this.file + '.tmp', JSON.stringify(keep)); renameSync(this.file + '.tmp', this.file); }
  issue(a) { const t = randomBytes(24).toString('hex'), h = sha(t); a.tokens.push(h); while (a.tokens.length > 8) this.byToken.delete(a.tokens.shift()); this.byToken.set(h, a); this.dirty = true; return t; }
  hello(c, o) {
    let a = typeof o.token === 'string' && o.token.length === 48 ? this.byToken.get(sha(o.token)) : null, token = a ? o.token : null; if (!a) { let id; do { id = Array.from(randomBytes(7), (b) => ID[b % 32]).join(''); } while (this.p.has(id)); a = { id, name: c.name, look: c.look, xp: 0, stats: fresh(), hist: [], friends: [], req: [], tokens: [], made: Date.now(), seen: Date.now() }; this.p.set(id, a); token = this.issue(a); }
    this.bind(c, a, token); if (cleanName(o.name)) a.name = c.name; a.look = c.look; this.dirty = true; this.me(c, token);
  }
  bind(c, a, token) { if (c.uid && c.uid !== a.id) this.offline(c); c.uid = a.id; c.level = levelFor(a.xp).level; c.token = sha(token || c.uid + 'x'); a.seen = Date.now(); if (!this.on.has(a.id)) this.on.set(a.id, new Set()); this.on.get(a.id).add(c); this.tellFriends(a); }
  me(c, token) { const a = this.p.get(c.uid); if (!a) return; c.send(JSON.stringify({ t: 'me', id: a.id, user: a.user || null, name: a.name, look: a.look, xp: a.xp, ...levelFor(a.xp), stats: a.stats, hist: a.hist, ...(token ? { token } : {}), friends: this.friends(a), req: a.req.map((id) => this.brief(id)).filter(Boolean) })); }
  brief(id) { const a = this.p.get(id); if (!a) return null; const s = this.on.get(id), c = s && [...s][0]; return { id, name: a.name, lv: levelFor(a.xp).level, on: s?.size ? (c.room ? 2 : 1) : 0, room: c?.room && c.room.phase !== undefined ? c.room.code : null }; }
  friends(a) { return a.friends.map((id) => this.brief(id)).filter(Boolean); }
  tellFriends(a) { for (const id of a.friends) for (const c of this.on.get(id) || []) c.send(JSON.stringify({ t: 'friends', l: this.friends(this.p.get(id)) })); }
  offline(c) { const s = this.on.get(c.uid); if (!s) return; s.delete(c); if (!s.size) this.on.delete(c.uid); const a = this.p.get(c.uid); if (a) this.tellFriends(a); }
  presence(c) { const a = this.p.get(c.uid); if (a) this.tellFriends(a); } save(c) { const a = this.p.get(c.uid); if (a) { a.look = c.look; a.name = c.name; this.dirty = true; } }
  message(c, o, lobby) {
    const a = this.p.get(c.uid); if (!a) return false; const say = (m, x = {}) => c.send(JSON.stringify({ t: 'note', m, ...x })), slow = () => { const n = Date.now(); c.tries = (c.tries || []).filter((t) => n - t < 60000); c.tries.push(n); return c.tries.length > 6; };
    switch (o.t) {
      case 'name': { const n = cleanName(o.name); if (n) { c.name = a.name = n; this.dirty = true; this.me(c); } return true; }
      case 'register': { const u = String(o.user || ''), p = String(o.pass || ''); if (slow()) return say('Too many attempts. Wait a minute.', { bad: 1 }), true; if (a.user) return say('This profile already has a login.', { bad: 1 }), true; if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return say('Usernames need 3 to 16 letters, numbers or underscores.', { bad: 1 }), true; if (p.length < 8 || p.length > 128) return say('Passwords need at least 8 characters.', { bad: 1 }), true; if (this.byUser.has(u.toLowerCase())) return say('That username is taken.', { bad: 1 }), true; const salt = randomBytes(16).toString('hex'); a.user = u; a.salt = salt; a.pw = hashPw(p, salt); this.byUser.set(u.toLowerCase(), a); this.dirty = true; say('Profile secured. You can now sign in on other devices.'); this.me(c); return true; }
      case 'login': { if (slow()) return say('Too many attempts. Wait a minute.', { bad: 1 }), true; const b = this.byUser.get(String(o.user || '').toLowerCase()), h = hashPw(String(o.pass || '').slice(0, 128), b?.salt || '0'.repeat(32)); if (!b || !timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(b.pw, 'hex'))) return say('Wrong username or password.', { bad: 1 }), true; if (c.room) return say('Leave the match first.', { bad: 1 }), true; const t = this.issue(b); this.bind(c, b, t); c.name = b.name; c.look = b.look; this.me(c, t); say('Signed in.'); return true; }
      case 'fadd': { const b = this.p.get(String(o.id || '').toUpperCase().trim()) || this.byUser.get(String(o.id || '').toLowerCase().trim()); if (!b || b === a) return say('No player with that ID.', { bad: 1 }), true; if (a.friends.includes(b.id)) return say('Already friends.'), true; if (a.req.includes(b.id)) this.link(a, b); else if (!b.req.includes(a.id) && b.req.length < 50) { b.req.push(a.id); for (const k of this.on.get(b.id) || []) this.me(k); } say('Request sent to ' + b.name + '.'); this.dirty = true; return true; }
      case 'faccept': { const b = this.p.get(o.id); if (b && a.req.includes(b.id)) this.link(a, b); return true; } case 'fdeny': a.req = a.req.filter((x) => x !== o.id); this.dirty = true; this.me(c); return true;
      case 'fremove': { const b = this.p.get(o.id); a.friends = a.friends.filter((x) => x !== o.id); if (b) b.friends = b.friends.filter((x) => x !== a.id); this.dirty = true; this.me(c); return true; }
      case 'finvite': { if (!c.room || !a.friends.includes(o.id)) return true; for (const k of this.on.get(o.id) || []) k.send(JSON.stringify({ t: 'invite', from: a.name, code: c.room.code, mode: c.room.modeId })); say('Invite sent.'); return true; } case 'profile': this.me(c); return true;
    } void lobby; return false;
  }
  link(a, b) { for (const [x, y] of [[a, b], [b, a]]) { if (!x.friends.includes(y.id) && x.friends.length < 100) x.friends.push(y.id); x.req = x.req.filter((q) => q !== y.id); for (const k of this.on.get(x.id) || []) this.me(k); } this.dirty = true; }
  /** Progress is written from the server's own match results, never from what a client claims. */
  results(rows, room) { for (const r of rows) { const a = r.uid && this.p.get(r.uid); if (!a) continue; const s = a.stats; s.matches++; s.wins += r.won; s.kills += r.k; s.deaths += r.d; s.assists += r.a; s.dmg += r.dmg; s.heads += r.hs; s.best = Math.max(s.best, r.k); if (r.fav) s.wk[r.fav] = (s.wk[r.fav] || 0) + r.k; a.xp += r.xp; a.hist.unshift({ m: room.modeId, map: room.mapId, k: r.k, d: r.d, a: r.a, w: r.won, p: r.place, at: Date.now() }); a.hist.length = Math.min(a.hist.length, 20); this.dirty = true; for (const c of this.on.get(a.id) || []) { c.level = levelFor(a.xp).level; this.me(c); } } }
}
