// Serves the built client and hosts matches over WebSocket on the same port.
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import express from 'express';
import { WebSocketServer } from 'ws';
import { Lobby } from '../shared/net/Lobby.js';
import { buildWorld } from '../shared/world/WorldData.js';
import { initPhysics } from '../shared/sim/PhysicsWorld.js';
import { Accounts } from './Accounts.js';

const root = fileURLToPath(new URL('..', import.meta.url)), PORT = Number(process.env.PORT) || 3000, dist = join(root, 'dist');
await initPhysics();
const worlds = {}, world = (id) => (worlds[id] ??= buildWorld(id)); world('island'); world('arena');
export const accounts = new Accounts(process.env.DATA_DIR || join(root, 'data'));
export const lobby = new Lobby({ world, accounts, maxRooms: Number(process.env.MAX_ROOMS) || 30, random: () => randomInt(2 ** 40) / 2 ** 40 });

const app = express(); app.disable('x-powered-by');
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });
app.get('/health', (req, res) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.json({ ok: true, players: lobby.clients.size, rooms: lobby.rooms.size, load: Math.round(lobby.load * 100) }); });
// Scripts and styles are compressed once and kept in memory: 9 MB of code travels as about 2.5 MB.
const zipped = new Map(); app.get(/^\/assets\/[\w.-]+\.(js|css)$/, (req, res, next) => { const f = join(dist, 'assets', basename(req.path)); if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '') || !existsSync(f)) return next(); if (!zipped.has(f)) zipped.set(f, gzipSync(readFileSync(f), { level: 7 })); res.set({ 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=31536000, immutable', Vary: 'Accept-Encoding' }).type(extname(f)).send(zipped.get(f)); });
if (existsSync(dist)) { app.use('/assets', express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y' })); app.use(express.static(dist, { maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); } })); } else app.get('/', (req, res) => res.type('text').send('The client is not built yet. Run "npm run build", or "npm run dev" while developing.'));

const server = http.createServer(app), wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192, perMessageDeflate: false }), perIp = new Map(), MAX_IP = Number(process.env.MAX_PER_IP) || 16;
wss.on('connection', (ws, req) => {
  // Render passes through several proxies and puts the visitor first; the later entries are shared by everyone.
  const ip = (process.env.TRUST_PROXY || process.env.RENDER ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress, n = (perIp.get(ip) || 0) + 1; perIp.set(ip, n); const done = () => { const k = perIp.get(ip) - 1; k > 0 ? perIp.set(ip, k) : perIp.delete(ip); };
  if (n > MAX_IP) { ws.close(1013, 'Too many connections'); ws.on('close', done); return; } ws.binaryType = 'arraybuffer';
  const c = lobby.connect({ send: (d) => { if (ws.readyState !== 1) return; if (typeof d !== 'string' && ws.bufferedAmount > 200000) return; if (ws.bufferedAmount > 4e6) return ws.terminate(); ws.send(d); }, close: () => ws.close() }); let bin = 90, txt = 40, last = Date.now(), bad = 0; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (d, isBin) => { const t = Date.now(), dt = (t - last) / 1000; last = t; bin = Math.min(90, bin + dt * 62); txt = Math.min(40, txt + dt * 14); if ((isBin ? --bin : --txt) < 0) { if (++bad > 200) ws.close(1008, 'Rate limit'); return; } let ok = false; try { ok = lobby.message(c, isBin ? d : Buffer.from(d).toString('utf8')); } catch (e) { console.error('message', e); } if (ok === false && ++bad > 40) ws.close(1008, 'Bad messages'); });
  ws.on('close', () => { done(); lobby.disconnect(c); }); ws.on('error', () => {});
});
const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 20000);
let prev = performance.now(); const loop = setInterval(() => { const t = performance.now(); lobby.update((t - prev) / 1000); prev = t; lobby.load += ((performance.now() - t) / (1000 / 60) - lobby.load) * 0.02; }, 1000 / 60);
server.listen(PORT, () => { console.log(`BattleUltimate server on http://localhost:${PORT}`); if (!process.env.RENDER) for (const l of Object.values(networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) console.log(`  same Wi-Fi: http://${a.address}:${PORT}`); });
export function stop() { clearInterval(loop); clearInterval(beat); clearInterval(accounts.timer); accounts.flush(); for (const ws of wss.clients) ws.terminate(); server.close(); }
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { stop(); process.exit(0); });
