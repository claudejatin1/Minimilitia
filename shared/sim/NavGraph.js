// Walkable graph for bots: hand-placed nodes inside buildings plus an outdoor lattice, linked by clearance rays.
import { mulberry32 } from '../math.js';
const cache = new Map();
export function navFor(world, phys) { if (!cache.has(world.id)) cache.set(world.id, new NavGraph(world, phys)); return cache.get(world.id); }

export class NavGraph {
  constructor(w, phys) {
    this.w = w; this.phys = phys; const P = []; this.tags = []; const add = (x, y, z, t) => { P.push(x, y, z); this.tags.push(t); }; for (const n of w.nodes) add(n.p[0], n.p[1], n.p[2], n.tag); this.authored = this.tags.length;
    // doors never block planning: bots open them on the way
    const kinds = w.entities.map((e) => e.kind), ents = (this.ents = { active: (id) => kinds[id] !== 'door' }), S = w.id === 'arena' ? 5 : 9, lim = w.bounds ? null : w.half - 40, bx = w.bounds ? w.bounds.x - 1 : lim, bz = w.bounds ? w.bounds.z - 1 : lim, r = mulberry32(5);
    for (let z = -bz; z <= bz; z += S) for (let x = -bx; x <= bx; x += S) { const px = x + (r() - 0.5) * S * 0.4, pz = z + (r() - 0.5) * S * 0.4, h = w.heightAt(px, pz); if (h < w.waterAt(px, pz) - 0.7) continue; const top = h + 1.9, d = phys.cast(px, top, pz, 0, -1, 0, 2.6, ents), y = top - d; if (y > h + 1.2 || !phys.fits(px, y + 0.06, pz, 0, ents)) continue; add(px, y, pz, 'out'); }
    this.P = new Float32Array(P); this.n = this.tags.length; this.G = 10; this.grid = new Map(); for (let i = 0; i < this.n; i++) { const k = this.key(P[i * 3], P[i * 3 + 2]); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(i); }
    this.adj = Array.from({ length: this.n }, () => []); this.build(); this.gs = new Float32Array(this.n); this.from = new Int32Array(this.n); this.mark = new Int32Array(this.n); this.stamp = 0; this.component();
  }
  key(x, z) { return (Math.floor(x / this.G) + 500) * 1000 + Math.floor(z / this.G) + 500; }
  around(x, z, r, fn) { const c = Math.ceil(r / this.G); for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) { const l = this.grid.get(this.key(x + a * this.G, z + b * this.G)); if (l) for (const i of l) fn(i); } }
  build() {
    const P = this.P, T = this.tags, link = (a, b, c) => { this.adj[a].push([b, c]); };
    for (let i = 0; i < this.n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], out = T[i] === 'out', R = out ? (this.w.id === 'arena' ? 7.6 : 13.6) : 8.5, c = []; this.around(x, z, R, (j) => { if (j === i || (T[j] === 'out' && out && j < i)) return; const dx = P[j * 3] - x, dz = P[j * 3 + 2] - z, dy = P[j * 3 + 1] - y, d = Math.hypot(dx, dz); if (d > R || Math.abs(dy) > Math.max(0.6, d * 0.95)) return; if (!out && T[j] !== 'out' && j < i) return; if (out && T[j] !== 'out') return; c.push([d, j]); });
      c.sort((a, b) => a[0] - b[0]); let k = 0; for (const [d, j] of c) { if (k > (out ? 5 : 9)) break; if (this.walk(i, j, out && T[j] === 'out')) { const e = Math.hypot(d, P[j * 3 + 1] - y); link(i, j, e); link(j, i, e); k++; } }
    }
    for (let i = 0; i < this.n; i++) if (T[i] === 'ladder') { let best = -1, bd = 4; for (let j = 0; j < this.authored; j++) if (T[j] === 'ladderTop') { const d = Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 2] - P[i * 3 + 2]); if (d < bd && P[j * 3 + 1] > P[i * 3 + 1]) { bd = d; best = j; } } if (best >= 0) { link(i, best, (P[best * 3 + 1] - P[i * 3 + 1]) * 2 + 4); } }
    // jetpack hops onto platforms, and dropping back down
    for (let i = 0; i < this.n; i++) if (T[i] === 'jet') { const c = []; this.around(P[i * 3], P[i * 3 + 2], 17, (j) => { const dy = P[i * 3 + 1] - P[j * 3 + 1], d = Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 2] - P[i * 3 + 2]); if (j !== i && dy > 0.9 && dy < 11 && d < 16 && d > 1.5) c.push([d + dy, j, dy]); }); c.sort((a, b) => a[0] - b[0]); for (const [d, j, dy] of c.slice(0, 14)) { const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2], tx = P[i * 3], ty = P[i * 3 + 1] + 1.6, tz = P[i * 3 + 2]; if (this.phys.cast(x, y + 0.5, z, 0, 1, 0, dy + 1.6, this.ents) < dy + 1.5 || !this.phys.visible(x, ty + 0.4, z, tx, ty, tz, this.ents)) continue; link(j, i, d * 1.5 + 6); link(i, j, d); } }
  }
  /** Can a person walk in a straight line from node a to node b? */
  walk(a, b, open) { const P = this.P; return this.clear(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], open); }
  clear(ax, ay, az, bx, by, bz, open) {
    const ph = this.phys, e = this.ents, dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz); if (d < 0.3) return Math.abs(by - ay) < 0.8; const nx = (-dz / d) * 0.27, nz = (dx / d) * 0.27;
    if (!ph.visible(ax, ay + 1.35, az, bx, by + 1.35, bz, e) || !ph.visible(ax + nx, ay + 0.75, az + nz, bx + nx, by + 0.75, bz + nz, e) || !ph.visible(ax - nx, ay + 0.75, az - nz, bx - nx, by + 0.75, bz - nz, e)) return false;
    const n = Math.max(1, Math.ceil(d / (open ? 3 : 0.9))); let y = ay; for (let i = 1; i <= n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t; if (open) { const h = this.w.heightAt(x, z), line = ay + (by - ay) * t; if (Math.abs(h - line) > 1.1 || h < this.w.waterAt(x, z) - 0.9) return false; continue; } const g = y + 0.8 - ph.cast(x, y + 0.8, z, 0, -1, 0, 2.2, e); if (y - g > 1.2 || g - y > 0.75) return false; y = g; } return open || Math.abs(y - by) < 0.8;
  }
  component() { const c = (this.comp = new Int32Array(this.n).fill(-1)); let k = 0; this.sizes = []; for (let i = 0; i < this.n; i++) { if (c[i] >= 0) continue; const st = [i]; c[i] = k; let s = 0; while (st.length) { const q = st.pop(); s++; for (const [j] of this.adj[q]) if (c[j] < 0) { c[j] = k; st.push(j); } } this.sizes.push(s); k++; } this.main = this.sizes.indexOf(Math.max(...this.sizes)); }
  nearest(x, y, z, r = 14, mainOnly = true) { let b = -1, bd = 1e9; this.around(x, z, r, (i) => { if (mainOnly && this.comp[i] !== this.main) return; const d = Math.hypot(this.P[i * 3] - x, this.P[i * 3 + 2] - z) + Math.abs(this.P[i * 3 + 1] - y) * 2.5; if (d < bd) { bd = d; b = i; } }); return b; }
  /** Closest node that can be walked to directly from a standing position. */
  start(x, y, z) { const c = []; this.around(x, z, 16, (i) => { if (this.comp[i] !== this.main) return; const d = Math.hypot(this.P[i * 3] - x, this.P[i * 3 + 2] - z), dy = Math.abs(this.P[i * 3 + 1] - y); if (d < 16 && dy < 0.8 + d) c.push([d + dy * 2.5, i]); }); c.sort((a, b) => a[0] - b[0]); for (const [, i] of c.slice(0, 7)) if (this.clear(x, y + 0.05, z, this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2], false)) return i; return -1; }
  pos(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  /** A* over the graph. Returns points [x, y, z, tag] or null. */
  path(a, b, maxExpand = 6000) {
    if (a < 0 || b < 0) return null; if (a === b) return [[...this.pos(b), this.tags[b]]]; const P = this.P, st = ++this.stamp, H = [], g = this.gs, bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], h = (i) => Math.hypot(P[i * 3] - bx, P[i * 3 + 1] - by, P[i * 3 + 2] - bz) * 1.04, push = (f, i) => { let c = H.length; H.push([f, i]); while (c) { const p = (c - 1) >> 1; if (H[p][0] <= H[c][0]) break; [H[p], H[c]] = [H[c], H[p]]; c = p; } }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let c = 0; for (;;) { let k = c * 2 + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1][0] < H[k][0]) k++; if (H[k][0] >= H[c][0]) break; [H[k], H[c]] = [H[c], H[k]]; c = k; } } return t; };
    g[a] = 0; this.mark[a] = st; this.from[a] = -1; push(h(a), a); let n = 0; while (H.length && n++ < maxExpand) { const [f, i] = pop(); if (i === b) { const o = []; for (let k = b; k >= 0; k = this.from[k]) o.push([...this.pos(k), this.tags[k]]); return o.reverse(); } if (f - h(i) > g[i] + 0.05) continue; for (const [j, c] of this.adj[i]) { const ng = g[i] + c; if (this.mark[j] !== st || ng < g[j] - 1e-4) { this.mark[j] = st; g[j] = ng; this.from[j] = i; push(ng + h(j), j); } } } return null;
  }
}
