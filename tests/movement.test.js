import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld } from '../shared/world/WorldData.js'; import { initPhysics, physicsFor } from '../shared/sim/PhysicsWorld.js';
import { createMover, stepMover } from '../shared/sim/movement.js'; import { BTN, DT, MODE } from '../shared/constants.js';
await initPhysics();
const W = buildWorld('island'), P = physicsFor(W);
const run = (p, n, c, ev) => { for (let i = 0; i < n; i++) stepMover(p, { b: 0, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, ...(typeof c === 'function' ? c(i, p) : c) }, DT, P, null, ev); return p; };

test('height field in physics matches the sampled terrain', () => {
  for (const [x, z] of [[100.7, -41.1], [-300, 50], [33.3, -71.7], [-120.4, 333.1], [151, 80]]) { const h = 200 - P.cast(x, 200, z, 0, -1, 0, 400); const t = W.heightAt(x, z); assert.ok(h >= t - 0.02, `${x},${z}: ${h} vs ${t}`); if (h - t < 0.3) assert.ok(Math.abs(h - t) < 0.02); }
});
test('running covers ground at the configured speed and stays on the terrain', () => {
  const p = createMover(95, W.heightAt(95, -30) + 0.1, -30); run(p, 60, { mz: 1 }); assert.ok(p.ground); assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - 5.2) < 0.4, String(Math.hypot(p.vx, p.vz)));
});
test('jump, double jump and jetpack', () => {
  const y0 = W.heightAt(95, -30), p = createMover(95, y0 + 0.05, -30); run(p, 5, {}); let top = 0; run(p, 40, (i, q) => { top = Math.max(top, q.y - y0); return { b: i === 1 || i === 14 ? BTN.JUMP : 0 }; }); assert.ok(top > 2 && top < 4, `double jump ${top}`);
  run(p, 60, {}); assert.ok(p.ground); top = 0; run(p, 120, (i, q) => { top = Math.max(top, q.y - y0); return { b: BTN.JET }; }); assert.ok(top > 9 && top < 30, `jet ${top}`); assert.ok(p.fuel < 0.05);
});
test('every ladder can be climbed', () => {
  assert.ok(W.ladders.length > 8);
  for (const L of W.ladders) { const yaw = Math.atan2(L.nx, L.nz), p = createMover(L.x + L.nx * 0.5, L.y0 + 0.2, L.z + L.nz * 0.5, yaw); let ok = false; run(p, 260, (i, q) => { ok ||= q.y > L.y1 - 0.2 && q.ground; return { mz: ok ? 0 : 1 }; }); assert.ok(ok, `ladder ${JSON.stringify(L)} reached ${p.y}`); }
});
test('stairs lead to the first floor of a town house', () => {
  const house = W.nodes.map((n) => n).filter((n) => n.tag === 'stair'); let ok = 0, n = 0;
  for (let i = 0; i + 2 < house.length; i++) { const [a, m, t] = [house[i].p, house[i + 1].p, house[i + 2].p]; if (t[1] - a[1] < 1 || Math.abs((a[1] + t[1]) / 2 - m[1]) > 0.1 || Math.hypot(a[0] - t[0], a[2] - t[2]) > 11) continue; n++; const p = createMover(a[0], a[1] + 0.1, a[2], Math.atan2(-(t[0] - a[0]), -(t[2] - a[2]))); run(p, 130, (k, q) => ({ mz: q.y > t[1] - 0.25 ? 0 : 1 })); if (p.y > t[1] - 0.4) ok++; else console.log('stair blocked', a.map((v) => v.toFixed(1)), t.map((v) => v.toFixed(1)), p.y.toFixed(1)); }
  assert.ok(ok === n, `${ok}/${n} stairs climbable`);
});
test('swimming floats at the surface', () => { const p = createMover(-20, -1.5, 440); run(p, 90, {}); assert.equal(p.mode, MODE.SWIM); assert.ok(Math.abs(p.y + 1.3) < 0.35, String(p.y)); });
test('vaulting onto a sandbag wall', () => {
  const s = W.props.find((q) => q.type === 'sandbags' && Math.abs(q.p[0] - 40) < 60 && q.p[2] < -180), n = [Math.sin(s.yaw), Math.cos(s.yaw)], p = createMover(s.p[0] + n[0] * 1.4, s.p[1] + 0.05, s.p[2] + n[1] * 1.4, s.yaw); let v = 0; const ev = {}; run(p, 40, (i) => ({ mz: 1, b: i === 8 ? BTN.JUMP : 0 }), ev); assert.ok(ev.vault, 'vaulted');
});
