// Runs the same authoritative server code inside the browser, so solo matches against bots need no network.
import { Lobby } from '@shared/net/Lobby.js';
import { buildWorld } from '@shared/world/WorldData.js';
import { initPhysics } from '@shared/sim/PhysicsWorld.js';
const worlds = {}; let conn = null, prev = 0; const queue = [];
const lobby = new Lobby({ world: (id) => (worlds[id] ??= buildWorld(id)), offline: true });
onmessage = (e) => { if (e.data && e.data.pause !== undefined) { paused = e.data.pause; return; } if (conn) lobby.message(conn, e.data); else queue.push(e.data); };
let paused = false;
await initPhysics(); conn = lobby.connect({ send: (d) => (typeof d === 'string' ? postMessage(d) : postMessage(d, [d])), close() {} }); postMessage('{"t":"open"}'); for (const m of queue) lobby.message(conn, m); prev = performance.now();
setInterval(() => { const t = performance.now(); if (!paused) lobby.update((t - prev) / 1000); prev = t; }, 8);
