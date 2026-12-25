// Rapier wrapper for one static map. A single instance is shared by every room on that map: characters and
// vehicles are kinematic queries against it, and doors or breakables are filtered per room through `ents`.
import RAPIER from '@dimforge/rapier3d-compat';
import { SOLID } from '../world/Builder.js';
import { PROPS } from '../world/propData.js';
import { SURFACE } from '../world/materials.js';
import { quatYXZ, rotateQ } from '../math.js';
import { BODY } from '../constants.js';

let ready;
export const initPhysics = () => (ready ??= RAPIER.init());
const G_WORLD = 0x00010001, G_NONE = 0x00020000, Q_WORLD = 0x00010001;
const cache = new Map();
export function physicsFor(world) { if (!cache.has(world.id)) cache.set(world.id, new PhysicsWorld(world)); return cache.get(world.id); }

export class PhysicsWorld {
  constructor(data) {
    this.data = data;
    const w = (this.w = new RAPIER.World({ x: 0, y: 0, z: 0 })), R = RAPIER;
    this.info = new Map();     // collider handle -> { surf, ent, thin }
    const add = (desc, p, q, info) => {
      desc.setTranslation(p[0], p[1], p[2]).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }).setCollisionGroups(G_WORLD);
      const c = w.createCollider(desc); this.info.set(c.handle, info); return c;
    };
    // height field: Rapier wants column-major heights with rows along z
    const n = data.grid, s = n + 1, h = new Float32Array(s * s);
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) h[i * s + j] = data.H[j * s + i];
    this.terrain = add(R.ColliderDesc.heightfield(n, n, h, { x: data.half * 2, y: 1, z: data.half * 2 }), [0, 0, 0], [0, 0, 0, 1], { surf: 'terrain' });
    for (const p of data.parts) {
      if (!(p.f & SOLID)) continue;
      const [a, b, c] = p.h; let d;
      if (p.s === 'b') d = R.ColliderDesc.cuboid(a, b, c);
      else if (p.s === 'c') d = Math.abs(a - c) < 0.01 && (p.top === undefined || p.top > a * 0.7) ? R.ColliderDesc.cylinder(b, a) : R.ColliderDesc.cone(b, a);
      else if (p.s === 's') d = R.ColliderDesc.ball(a);
      else d = R.ColliderDesc.convexHull(new Float32Array([-a, -b, -c, a, -b, -c, 0, b, -c, -a, -b, c, a, -b, c, 0, b, c]));
      add(d, p.p, p.q, { surf: SURFACE[p.m] });
    }
    for (const p of data.props) {
      const def = PROPS[p.type], q = quatYXZ(p.yaw), k = p.scale, info = { surf: def.surf || 'concrete' };
      for (const [x, y, z, a, b, c] of def.box || []) { const o = rotateQ(q, x * k, y * k, z * k); add(R.ColliderDesc.cuboid(a * k, b * k, c * k), [p.p[0] + o[0], p.p[1] + o[1], p.p[2] + o[2]], q, info); }
      for (const [x, y, z, r, hh] of def.cyl || []) { const o = rotateQ(q, x * k, y * k, z * k); add(R.ColliderDesc.cylinder(hh * k, r * k), [p.p[0] + o[0], p.p[1] + o[1], p.p[2] + o[2]], q, info); }
    }
    for (const e of data.entities) add(R.ColliderDesc.cuboid(...e.h), e.p, e.q, { surf: e.surf || (e.kind === 'glass' ? 'glass' : 'wood'), ent: e });
    // query capsules for the three stances and one ball for vehicles; parked far away and invisible to queries
    this.caps = BODY.h.map((ht) => w.createCollider(R.ColliderDesc.capsule(ht / 2 - BODY.r, BODY.r).setTranslation(0, -500, 0).setCollisionGroups(G_NONE)));
    this.ball = w.createCollider(R.ColliderDesc.ball(0.95).setTranslation(0, -500, 0).setCollisionGroups(G_NONE));
    const kcc = (step, slope) => { const c = w.createCharacterController(0.03); c.setMaxSlopeClimbAngle(slope); c.setMinSlopeSlideAngle(slope); if (step) c.enableAutostep(step, 0.15, false); c.setApplyImpulsesToDynamicBodies(false); return c; };
    this.kcc = kcc(0.45, 0.92); this.kccV = kcc(0.5, 0.95);
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    w.step();
  }
  filter(ents) { return (c) => { const e = this.info.get(c.handle)?.ent; return !e || (ents ? ents.active(e.id) : !e.open); }; }
  /** First hit along a unit direction: { t, nx, ny, nz, surf, ent } or null. */
  raycast(x, y, z, dx, dy, dz, max, ents) {
    const r = this.ray; r.origin.x = x; r.origin.y = y; r.origin.z = z; r.dir.x = dx; r.dir.y = dy; r.dir.z = dz;
    const h = this.w.castRayAndGetNormal(r, max, true, undefined, Q_WORLD, undefined, undefined, this.filter(ents));
    if (!h) return null;
    const i = this.info.get(h.collider.handle), n = h.normal;
    return { t: h.timeOfImpact, nx: n.x, ny: n.y, nz: n.z, surf: i.surf, ent: i.ent };
  }
  /** Distance along the ray, or max when nothing is hit. Cheaper than raycast. */
  cast(x, y, z, dx, dy, dz, max, ents) {
    const r = this.ray; r.origin.x = x; r.origin.y = y; r.origin.z = z; r.dir.x = dx; r.dir.y = dy; r.dir.z = dz;
    const h = this.w.castRay(r, max, true, undefined, Q_WORLD, undefined, undefined, this.filter(ents)); return h ? h.timeOfImpact : max;
  }
  visible(ax, ay, az, bx, by, bz, ents) { const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); return L < 0.05 || this.cast(ax, ay, az, dx / L, dy / L, dz / L, L, ents) >= L - 0.02; }
  /** Slides a standing capsule (feet at x,y,z) by d; writes the allowed motion to `out`. */
  move(x, y, z, stance, dx, dy, dz, snap, ents, out) {
    const c = this.caps[stance], k = this.kcc; c.setTranslation({ x, y: y + BODY.h[stance] / 2 + 0.03, z });
    if (snap) k.enableSnapToGround(0.42); else k.disableSnapToGround();
    k.computeColliderMovement(c, { x: dx, y: dy, z: dz }, undefined, Q_WORLD, this.filter(ents));
    const m = k.computedMovement(); out.x = m.x; out.y = m.y; out.z = m.z; out.ground = k.computedGrounded();
    return out;
  }
  moveBall(x, y, z, dx, dy, dz, ents, out) {
    this.ball.setTranslation({ x, y, z }); this.kccV.disableSnapToGround();
    this.kccV.computeColliderMovement(this.ball, { x: dx, y: dy, z: dz }, undefined, Q_WORLD, this.filter(ents));
    const m = this.kccV.computedMovement(); out.x = m.x; out.y = m.y; out.z = m.z; out.ground = this.kccV.computedGrounded(); return out;
  }
  /** True when a body in this stance fits at the feet position. */
  fits(x, y, z, stance, ents) {
    const h = BODY.h[stance], s = this.fitShapes ??= BODY.h.map((q) => new RAPIER.Capsule(Math.max(0.01, q / 2 - BODY.r - 0.03), BODY.r - 0.05));
    return !this.w.intersectionWithShape({ x, y: y + h / 2 + 0.07, z }, { x: 0, y: 0, z: 0, w: 1 }, s[stance], undefined, Q_WORLD, undefined, undefined, this.filter(ents));
  }
}
