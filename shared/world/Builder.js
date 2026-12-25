// Records the static world as a list of simple parts. The physics module turns parts into colliders and the
// client turns the same parts into textured, merged geometry, so what you see is what you hit.
import { quatYXZ, rotateQ, mulberry32 } from '../math.js';
import { M } from './materials.js';

export const SOLID = 1, VISIBLE = 2, DETAIL = 4, GLOW = 8, NOCAST = 16;
const mulQ = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

export class Builder {
  constructor(seed = 1) {
    this.rnd = mulberry32(seed);
    this.parts = []; this.ladders = []; this.loot = []; this.nodes = []; this.entities = []; this.spawns = []; this.vehicles = []; this.lights = []; this.signs = []; this.footprints = []; this.props = []; this.covers = [];
    this.stack = []; this.o = { x: 0, y: 0, z: 0, yaw: 0, q: [0, 0, 0, 1] };
  }
  range(a, b) { return a + (b - a) * this.rnd(); }
  pick(a) { return a[(this.rnd() * a.length) | 0]; }
  chance(p) { return this.rnd() < p; }
  /** Runs fn inside a local frame at x,y,z turned by yaw. */
  at(x, y, z, yaw, fn) {
    const p = this.world(x, y, z), w = this.o.yaw + yaw;
    this.stack.push(this.o); this.o = { x: p[0], y: p[1], z: p[2], yaw: w, q: quatYXZ(w) };
    fn(); this.o = this.stack.pop();
  }
  world(x, y, z) { const r = rotateQ(this.o.q, x, y, z); return [this.o.x + r[0], this.o.y + r[1], this.o.z + r[2]]; }
  part(s, x, y, z, hx, hy, hz, m, t, o = {}) {
    const q = o.rx || o.rz || o.ry ? mulQ(this.o.q, quatYXZ(o.ry || 0, o.rx || 0, o.rz || 0)) : this.o.q;
    const p = { s, p: this.world(x, y, z), h: [hx, hy, hz], q, m, t: t ?? 0xffffff, f: o.f ?? (SOLID | VISIBLE) };
    if (o.top !== undefined) p.top = o.top;     // cylinder: top radius
    if (o.uv) p.uv = o.uv;
    this.parts.push(p); return p;
  }
  /** Box given by centre and full size. */
  box(x, y, z, sx, sy, sz, m, t, o) { return this.part('b', x, y, z, sx / 2, sy / 2, sz / 2, m, t, o); }
  /** Box standing on y. */
  on(x, y, z, sx, sy, sz, m, t, o) { return this.box(x, y + sy / 2, z, sx, sy, sz, m, t, o); }
  /** Non-colliding trim. */
  trim(x, y, z, sx, sy, sz, m, t, o) { return this.box(x, y, z, sx, sy, sz, m, t, { ...o, f: (o?.f ?? VISIBLE) }); }
  /** Vertical cylinder standing on y (use rx/rz to tip it over). */
  cyl(x, y, z, r, h, m, t, o = {}) { return this.part('c', x, y + h / 2, z, r, h / 2, r, m, t, o); }
  /** Triangular prism (gable): width x, height y, depth z, standing on y. */
  prism(x, y, z, w, h, d, m, t, o) { return this.part('p', x, y + h / 2, z, w / 2, h / 2, d / 2, m, t, o); }
  sphere(x, y, z, r, m, t, o = {}) { return this.part('s', x, y, z, r, o.ry2 ?? r, r, m, t, o); }
  hidden(x, y, z, sx, sy, sz, o) { return this.box(x, y, z, sx, sy, sz, M.concrete, 0xffffff, { ...o, f: SOLID }); }

  node(x, y, z, tag) { this.nodes.push({ p: this.world(x, y, z), tag }); }
  lootAt(x, y, z, tier = 1) { this.loot.push({ p: this.world(x, y, z), tier }); }
  spawn(x, y, z, team = -1) { this.spawns.push({ p: this.world(x, y, z), yaw: this.o.yaw, team }); }
  cover(x, y, z) { this.covers.push(this.world(x, y, z)); }
  light(x, y, z, c = 0xffd9a0, r = 9) { this.lights.push({ p: this.world(x, y, z), c, r }); }
  sign(x, y, z, yaw, w, h, text, fg = '#f4efe0', bg = '#2d3b2f') { this.signs.push({ p: this.world(x, y, z), yaw: this.o.yaw + yaw, w, h, text, fg, bg }); }
  vehicle(x, y, z, yaw, type) { this.vehicles.push({ p: this.world(x, y, z), yaw: this.o.yaw + yaw, type }); }
  /** Instanced decorative/solid prop drawn by the client from its own detailed mesh. */
  prop(type, x, y, z, yaw = 0, scale = 1, tint = 0xffffff) { this.props.push({ type, p: this.world(x, y, z), yaw: this.o.yaw + yaw, scale, tint }); }
  /** Ladder whose climber stands on the +z side, facing -z. */
  ladder(x, y, z, h, yaw = 0) {
    this.at(x, y, z, yaw, () => {
      const n = rotateQ(this.o.q, 0, 0, 1), b = this.world(0, 0, 0.42);
      this.ladders.push({ x: b[0], z: b[2], y0: b[1], y1: b[1] + h, nx: n[0], nz: n[2] });
      for (const s of [-0.26, 0.26]) this.trim(s, h / 2 + 0.45, 0, 0.06, h + 0.9, 0.06, M.panel, 0x8a8f8c);
      for (let i = 0.3; i < h; i += 0.34) this.trim(0, i, 0, 0.5, 0.045, 0.045, M.panel, 0x9aa09c, { f: VISIBLE | DETAIL });
    });
  }
  /** Breakable or switchable thing with its own collider: glass, crate, barrel, door. */
  entity(kind, x, y, z, sx, sy, sz, o = {}) {
    const e = { id: this.entities.length, kind, p: this.world(x, y, z), h: [sx / 2, sy / 2, sz / 2], q: this.o.q, yaw: this.o.yaw, ...o };
    this.entities.push(e); return e;
  }
  footprint(w, d) { this.footprints.push({ x: this.o.x, z: this.o.z, w: w / 2, d: d / 2, yaw: this.o.yaw }); }
}
