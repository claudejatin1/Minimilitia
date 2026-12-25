// Accumulates simple shapes into one indexed geometry. Used for the static world, props, vehicles and weapons.
import * as THREE from 'three';
import { TILE } from '@shared/world/materials.js';

const V = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
export class Mesher {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.l = []; this.i = []; this.m = new THREE.Matrix4(); this.stack = []; this.col = [1, 1, 1]; this.layer = 0; this.glow = 0; this.shade = 1; }
  get count() { return this.p.length / 3; }
  mat(layer, tint = 0xffffff, glow = 0) { this.layer = layer; this.glow = glow; this.col = [((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255]; return this; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  frame(p, q) { this.m.compose(V.set(p[0], p[1], p[2]), Q.set(q[0], q[1], q[2], q[3]), S1); return this; }
  vert(x, y, z, nx, ny, nz, u, v, sh = 1) {
    V.set(x, y, z).applyMatrix4(this.m); N.set(nx, ny, nz).transformDirection(this.m);
    const k = this.shade * sh; this.p.push(V.x, V.y, V.z); this.n.push(N.x, N.y, N.z); this.uv.push(u, v); this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.l.push(this.layer, this.glow);
    return this.count - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Box of half extents, optionally with chamfered edges. */
  box(hx, hy, hz, x = 0, y = 0, z = 0, bevel = 0, uvo = null) {
    const t = 1 / TILE[this.layer]; if (bevel > 0) return this.bevelBox(hx, hy, hz, x, y, z, Math.min(bevel, hx * 0.98, hy * 0.98, hz * 0.98));
    const f = (nx, ny, nz, ax, ay, az, bx, by, bz, w, h) => { const sh = ny < -0.5 ? 0.7 : 1, u0 = (uvo ? uvo[0] : x + z) * t, v0 = (uvo ? uvo[1] : y) * t, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, r]) => this.vert(x + nx * hx + ax * s * w + bx * r * h, y + ny * hy + ay * s * w + by * r * h, z + nz * hz + az * s * w + bz * r * h, nx, ny, nz, u0 + s * w * t, v0 + r * h * t, sh)); this.quad(...q); };
    f(0, 0, 1, 1, 0, 0, 0, 1, 0, hx, hy); f(0, 0, -1, -1, 0, 0, 0, 1, 0, hx, hy); f(1, 0, 0, 0, 0, -1, 0, 1, 0, hz, hy); f(-1, 0, 0, 0, 0, 1, 0, 1, 0, hz, hy); f(0, 1, 0, 1, 0, 0, 0, 0, -1, hx, hz); f(0, -1, 0, 1, 0, 0, 0, 0, 1, hx, hz);
    return this;
  }
  bevelBox(hx, hy, hz, x, y, z, b) {
    const t = 1 / TILE[this.layer], ax = [hx, hy, hz], inn = [hx - b, hy - b, hz - b], id = {};
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3; id[a + ',' + s] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const o = [0, 0, 0], n = [0, 0, 0]; o[a] = s * ax[a]; o[u] = p * inn[u]; o[v] = q * inn[v]; n[a] = 0.86 * s; n[u] = p * 0.36; n[v] = q * 0.36; return this.vert(x + o[0], y + o[1], z + o[2], n[0], n[1], n[2], (o[a === 0 ? 2 : 0] + x) * t, (o[a === 1 ? 2 : 1] + y) * t); }); const f = id[a + ',' + s]; s > 0 ? this.quad(f[0], f[1], f[2], f[3]) : this.quad(f[3], f[2], f[1], f[0]); }
    const g = (a, s, p, q) => id[a + ',' + s][p < 0 ? (q < 0 ? 0 : 3) : q < 0 ? 1 : 2];
    const tri = (i, j, k, cx, cy, cz) => { const P = (m) => [this.p[m * 3], this.p[m * 3 + 1], this.p[m * 3 + 2]], A = P(i), B = P(j), C = P(k), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], o = V.set(cx, cy, cz).transformDirection(this.m); n[0] * o.x + n[1] * o.y + n[2] * o.z > 0 ? this.i.push(i, j, k) : this.i.push(i, k, j); };
    for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [-1, 1]) for (const r of [-1, 1]) { const e = [0, 0, 0]; e[a] = s; e[u] = r; const A = g(a, s, r, -1), B = g(a, s, r, 1), C = g(u, r, 1, s), D = g(u, r, -1, s); tri(A, B, C, ...e); tri(A, C, D, ...e); } }
    for (const X of [-1, 1]) for (const Y of [-1, 1]) for (const Z of [-1, 1]) tri(g(0, X, Y, Z), g(1, Y, Z, X), g(2, Z, X, Y), X, Y, Z);
    return this;
  }
  /** Lathe-style tube along local y: rings = [[radius, y], ...]. */
  lathe(rings, seg = 14, capTop = true, capBot = true, sx = 1, sz = 1, a0 = 0, a1 = Math.PI * 2) {
    const t = 1 / TILE[this.layer]; let prev = null, len = 0; const R = Math.max(...rings.map((r) => r[0]));
    rings.forEach(([r, y], k) => {
      const [pr, py] = rings[Math.max(0, k - 1)], [nr, ny] = rings[Math.min(rings.length - 1, k + 1)]; let dx = ny - py, dy = pr - nr; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; if (k) len += Math.hypot(r - pr, y - py);
      const row = []; for (let s = 0; s <= seg; s++) { const a = a0 + (s / seg) * (a1 - a0), c = Math.cos(a), n = Math.sin(a); row.push(this.vert(c * r * sx, y, n * r * sz, c * dx / sx, dy, n * dx / sz, (-(a - a0) * R) * t, len * t)); }
      if (prev) for (let s = 0; s < seg; s++) this.quad(prev[s], row[s], row[s + 1], prev[s + 1]); prev = row;
    });
    const cap = (r, y, d) => { if (r < 0.002) return; const o = this.vert(0, y, 0, 0, d, 0, 0, 0, d < 0 ? 0.7 : 1); let q = null; for (let s = 0; s <= seg; s++) { const a = a0 + (s / seg) * (a1 - a0), v = this.vert(Math.cos(a) * r * sx, y, Math.sin(a) * r * sz, 0, d, 0, Math.cos(a) * r * t, Math.sin(a) * r * t, d < 0 ? 0.7 : 1); if (q !== null) d > 0 ? this.i.push(o, v, q) : this.i.push(o, q, v); q = v; } };
    if (capBot) cap(rings[0][0], rings[0][1], -1); if (capTop) cap(rings[rings.length - 1][0], rings[rings.length - 1][1], 1); return this;
  }
  cyl(r0, r1, y0, y1, seg = 14, capT = true, capB = true) { return this.lathe([[r0, y0], [r1, y1]], seg, capT, capB); }
  /** Cylinder between two points. */
  rod(a, b, r, seg = 8, r1 = r) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), S1)); this.cyl(r, r1, 0, L, seg); return this.pop(); }
  sphere(r, x = 0, y = 0, z = 0, seg = 12, sy = 1, sx = 1, sz = 1, from = 0, to = 1) { const rings = [], n = Math.max(4, seg >> 1); for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (from + (to - from) * (i / n)) * Math.PI; rings.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * sy]); } this.push(x, y, z); this.lathe(rings, seg, false, false, sx, sz); return this.pop(); }
  /** Extrudes a 2D outline (x, y; counter-clockwise) along z between z0 and z1, with a bevel. */
  extrude(pts, z0, z1, bevel = 0) {
    const t = 1 / TILE[this.layer], flat = THREE.ShapeUtils.area(pts.map((p) => new THREE.Vector2(...p))) < 0 ? [...pts].reverse() : pts, n = flat.length, w = (z1 - z0) / 2, b = Math.min(bevel, w * 0.9);
    const inset = flat.map((p, i) => { const a = flat[(i + n - 1) % n], c = flat[(i + 1) % n], e1 = [p[0] - a[0], p[1] - a[1]], e2 = [c[0] - p[0], c[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1, nx = -(e1[1] / l1 + e2[1] / l2), ny = e1[0] / l1 + e2[0] / l2, l = Math.hypot(nx, ny) || 1; return [p[0] + (nx / l) * b, p[1] + (ny / l) * b]; });
    const tris = THREE.ShapeUtils.triangulateShape(inset.map((p) => new THREE.Vector2(...p)), []);
    for (const s of [-1, 1]) { const z = s > 0 ? z1 : z0, id = inset.map((p) => this.vert(p[0], p[1], z, 0, 0, s, p[0] * t, p[1] * t)); for (const [a, c, d] of tris) s > 0 ? this.i.push(id[a], id[c], id[d]) : this.i.push(id[a], id[d], id[c]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = flat[i], c = flat[j], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l; this.quad(this.vert(a[0], a[1], z1 - b, nx, ny, 0, z1 * t, 0), this.vert(a[0], a[1], z0 + b, nx, ny, 0, z0 * t, 0), this.vert(c[0], c[1], z0 + b, nx, ny, 0, z0 * t, l * t), this.vert(c[0], c[1], z1 - b, nx, ny, 0, z1 * t, l * t)); if (b) for (const s of [-1, 1]) { const zo = s > 0 ? z1 - b : z0 + b, zi = s > 0 ? z1 : z0, k = 0.7, A = this.vert(a[0], a[1], zo, nx * k, ny * k, s * k, 0, 0), B = this.vert(c[0], c[1], zo, nx * k, ny * k, s * k, l * t, 0), C = this.vert(inset[j][0], inset[j][1], zi, nx * k, ny * k, s * k, l * t, b * t), D = this.vert(inset[i][0], inset[i][1], zi, nx * k, ny * k, s * k, 0, b * t); s > 0 ? this.quad(A, B, C, D) : this.quad(B, A, D, C); } }
    return this;
  }
  part(p) {
    this.frame(p.p, p.q).mat(p.m, p.t, p.f & 8 ? 1 : 0); const [a, b, c] = p.h;
    if (p.s === 'b') { const uvo = [p.p[0] * 0.71 + p.p[2] * 0.71, p.p[1]]; this.box(a, b, c, 0, 0, 0, 0, uvo); }
    else if (p.s === 'c') this.cyl(a, p.top ?? a, -b, b, a > 1.5 ? 24 : a > 0.4 ? 16 : 10);
    else if (p.s === 's') this.sphere(a, 0, 0, 0, 20);
    else this.extrude([[-a, -b], [a, -b], [0, b]], -c, c);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.count, u8 = (a, k) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, a[i] * k + 0.5)); return o; };
    const nn = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127);
    const c4 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) c4[i * 4 + k] = Math.min(255, this.c[i * 3 + k] * 255 + 0.5); c4[i * 4 + 3] = 255; }
    const l4 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { l4[i * 4] = this.l[i * 2]; l4[i * 4 + 1] = this.l[i * 2 + 1] * 255; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('aTint', new THREE.BufferAttribute(c4, 4, true)); g.setAttribute('aLayer', new THREE.BufferAttribute(l4, 4, false));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); return g;
  }
}
