// Parametric architecture. Every function works in the builder's current local frame:
// origin on the finished floor at the middle of the plan, +z is the front.
import { M } from './materials.js';
import { VISIBLE, DETAIL, GLOW, SOLID } from './Builder.js';

const VD = VISIBLE | DETAIL;
export const FLOOR = 3.1;

/** Wall from (x0,z0) to (x1,z1); outside is on the left-hand +z side when walking front, right, back, left. */
export function wall(b, x0, z0, x1, z1, y, h, ops, out, inn, th = 0.26, trim = 0xe9e4d6) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  b.at(x0, y, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
    const slab = (xa, xb, ya, yb) => {
      const w = xb - xa, hh = yb - ya; if (w < 0.02 || hh < 0.02) return;
      const cx = (xa + xb) / 2, cy = (ya + yb) / 2;
      b.hidden(cx, cy, -th / 2, w, hh, th);
      b.trim(cx, cy, -th * 0.3, w, hh, th * 0.6, out.m, out.t); b.trim(cx, cy, -th * 0.8, w, hh, th * 0.4, inn.m, inn.t);
    };
    let x = 0;
    for (const o of [...ops].sort((p, q) => p.at - q.at)) {
      const a = o.at - o.w / 2, c = o.at + o.w / 2, y0 = o.y0 ?? (o.kind === 'win' ? 1.0 : 0), y1 = o.y1 ?? 2.25;
      slab(x, a, 0, h); slab(a, c, 0, y0); slab(a, c, y1, h); x = c;
      if (o.kind === 'gap') continue;
      const f = 0.09, zc = -th / 2, dz = th + 0.08, my = (y0 + y1) / 2;
      b.trim(a + f / 2, my, zc, f, y1 - y0, dz, M.planks, trim); b.trim(c - f / 2, my, zc, f, y1 - y0, dz, M.planks, trim);
      b.trim(o.at, y1 - f / 2, zc, o.w, f, dz, M.planks, trim);
      if (o.kind === 'win') {
        b.trim(o.at, y0 - 0.03, 0.03, o.w + 0.24, 0.09, th * 0.6 + 0.16, M.concrete, 0xd8d4c8);
        if (b.chance(0.42)) {
          b.entity('glass', o.at, my, zc, o.w - 2 * f, y1 - y0 - f, 0.03, { hp: 1 });
          b.trim(o.at, my, zc, 0.05, y1 - y0, 0.06, M.planks, trim, { f: VD });
        } else if (b.chance(0.3)) for (const [dy, r] of [[-0.25, 0.12], [0.2, -0.09]]) b.box(o.at, my + dy, 0.03, o.w + 0.3, 0.2, 0.04, M.planks, 0xc9b28f, { rz: r });
        if (o.shutter) for (const s of [-1, 1]) b.trim(o.at + s * (o.w / 2 + 0.27), my, 0.04, 0.5, y1 - y0, 0.05, M.planks, o.shutter, { f: VD });
      }
      if (o.door) b.entity('door', o.at, y1 / 2, zc, o.w - 2 * f, y1 - f, 0.07, { tint: o.door, open: b.chance(0.6), surf: 'wood' });
      if (o.awning) { b.box(o.at, y1 + 0.45, 0.75, o.w + 1.0, 0.07, 1.6, M.fabric, o.awning, { rx: 0.32 }); }
    }
    slab(x, L, 0, h);
  });
}

/** Four walls of a w x d box. ops = { f, r, b, l } opening lists, positions measured from the wall's middle. */
export function shell(b, w, d, y, h, ops, out, inn, th, trim) {
  const c = (list, L) => (list || []).map((o) => ({ ...o, at: o.at + L / 2 }));
  wall(b, -w / 2, d / 2, w / 2, d / 2, y, h, c(ops.f, w), out, inn, th, trim); wall(b, w / 2, d / 2, w / 2, -d / 2, y, h, c(ops.r, d), out, inn, th, trim);
  wall(b, w / 2, -d / 2, -w / 2, -d / 2, y, h, c(ops.b, w), out, inn, th, trim); wall(b, -w / 2, -d / 2, -w / 2, d / 2, y, h, c(ops.l, d), out, inn, th, trim);
}

/** Horizontal slab with its top at y; hole = [x0, x1, z0, z1]. */
export function slab(b, w, d, y, hole, m, t, th = 0.22) {
  const bx = (x0, x1, z0, z1) => { if (x1 - x0 > 0.03 && z1 - z0 > 0.03) b.box((x0 + x1) / 2, y - th / 2, (z0 + z1) / 2, x1 - x0, th, z1 - z0, m, t); };
  if (!hole) return bx(-w / 2, w / 2, -d / 2, d / 2);
  const [a, c, e, g] = hole;
  bx(-w / 2, a, -d / 2, d / 2); bx(c, w / 2, -d / 2, d / 2); bx(a, c, -d / 2, e); bx(a, c, g, d / 2);
}

/** Straight stair climbing towards -z from (x, y, z). */
export function stairs(b, x, y, z, w, run, rise, yaw = 0, m = M.concrete, t = 0xd6d2c6, rail = true) {
  b.at(x, y, z, yaw, () => {
    const a = Math.atan2(rise, run), L = Math.hypot(rise, run);
    b.box(0, rise / 2 - 0.1 / Math.cos(a), -run / 2, w, 0.2, L, m, t, { rx: a, f: SOLID | VISIBLE });
    const n = Math.round(rise / 0.2);
    for (let i = 0; i < n; i++) b.trim(0, (i + 0.5) * rise / n - 0.02, -(i + 0.5) * run / n, w, rise / n + 0.04, run / n + 0.02, m, t);
    if (rail) for (const s of [-1, 1]) { b.trim(s * (w / 2 - 0.03), rise / 2 + 0.92, -run / 2, 0.05, 0.05, L, M.panel, 0x55605c, { rx: a, f: VD }); for (let i = 0; i <= 4; i++) b.trim(s * (w / 2 - 0.03), (i / 4) * rise + 0.45, -(i / 4) * run, 0.04, 0.95, 0.04, M.panel, 0x55605c, { f: VD }); }
    b.node(0, 0.1, 0.7, 'stair'); b.node(0, rise / 2, -run / 2, 'stair'); b.node(0, rise + 0.1, -run - 0.6, 'stair');
  });
}

export function gableRoof(b, w, d, y, rise, m, t, gable, over = 0.45) {
  // ridge runs along x
  const half = d / 2 + over, a = Math.atan2(rise, d / 2), L = half / Math.cos(a), drop = over * Math.tan(a);
  for (const s of [-1, 1]) b.box(0, y + (rise - drop) / 2 + 0.08, s * half / 2, w + over * 2, 0.16, L, m, t, { rx: s * a });
  b.trim(0, y + rise + 0.13, 0, w + over * 2, 0.14, 0.3, m, t);
  b.at(0, y, 0, Math.PI / 2, () => { for (const s of [-1, 1]) b.prism(0, 0, s * (w / 2 - 0.13), d, rise, 0.26, gable.m, gable.t); });
  for (const s of [-1, 1]) b.trim(0, y - drop + 0.02, s * (half + 0.02), w + over * 2, 0.14, 0.12, M.panel, 0xcfc9bb, { f: VD });
}

export function parapet(b, w, d, y, h, m, t, gaps = []) {
  for (const [x, z, sx, sz, id] of [[0, d / 2 - 0.12, w, 0.24, 'f'], [0, -d / 2 + 0.12, w, 0.24, 'b'], [w / 2 - 0.12, 0, 0.24, d - 0.48, 'r'], [-w / 2 + 0.12, 0, 0.24, d - 0.48, 'l']]) {
    const g = gaps.find((q) => q.side === id);
    if (!g) { b.on(x, y, z, sx, h, sz, m, t); b.trim(x, y + h + 0.04, z, sx + 0.1, 0.09, sz + 0.1, M.concrete, 0xe3dfd2); continue; }
    const alongX = sx > sz, L = alongX ? sx : sz, a0 = -L / 2, a1 = g.at - g.w / 2, a2 = g.at + g.w / 2;
    for (const [p, q] of [[a0, a1], [a2, L / 2]]) if (q - p > 0.1) alongX ? b.on((p + q) / 2, y, z, q - p, h, sz, m, t) : b.on(x, y, (p + q) / 2, sx, h, q - p, m, t);
  }
}
function foundation(b, w, d, m = M.concrete, t = 0xbcb8ac) { b.box(0, -0.72, 0, w + 0.4, 1.4, d + 0.4, m, t); b.footprint(w + 0.6, d + 0.6); }
function grid(b, w, d, y, step = 3.2, m = 1.0) {
  const nx = Math.max(1, Math.round((w - 2 * m) / step)), nz = Math.max(1, Math.round((d - 2 * m) / step));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) b.node(-w / 2 + m + (i * (w - 2 * m)) / nx, y + 0.1, -d / 2 + m + (j * (d - 2 * m)) / nz, 'in');
}

const HOUSE_TINTS = [0xf0d9b0, 0x8fc7c0, 0xe8b49a, 0xf3ead6, 0xb9cfa5, 0xe6c77a, 0xa9c3d9, 0xdfa58f];
/** Town house: 1-2 storeys, furnished, with balcony, stairs and gable or roof terrace. */
export function house(b, o = {}) {
  const w = o.w ?? 10, d = o.d ?? 8.5, n = o.floors ?? 2, tint = o.tint ?? b.pick(HOUSE_TINTS), flat = o.flat ?? b.chance(0.45);
  const out = { m: o.brick ? M.brick : M.plaster, t: o.brick ? 0xffffff : tint }, inn = { m: M.plaster, t: b.pick([0xe9dfca, 0xcfd9d2, 0xe6cdb8]) }, sh = b.pick([0x3f6f73, 0x7a4a33, 0x4b6a43, 0x35506b]);
  foundation(b, w, d);
  slab(b, w, d, 0.02, null, b.pick([M.tiles, M.parquet]), 0xffffff, 0.2);
  const sx = w / 2 - 0.95, run = 4.3, z0 = d / 2 - 1.3; // stair hugs the right wall and climbs towards the back
  const hole = [sx - 0.72, w / 2 - 0.26, z0 - run - 0.05, z0 - 0.6];
  const top = flat ? n : n - 1; // storeys that a stair must reach
  for (let f = 0; f < n; f++) {
    const y = f * FLOOR, win = (at, ww = 1.25) => ({ kind: 'win', at, w: ww, y0: 0.95, y1: 2.2, shutter: b.chance(0.6) ? sh : 0 });
    const ops = f === 0
      ? { f: [{ kind: 'door', at: -0.6, w: 1.35, y1: 2.25, door: sh, awning: o.shop ? undefined : 0 }, win(-w / 2 + 1.5), win(w / 2 - 2.6)], b: [{ kind: 'door', at: 1.2, w: 1.3, y1: 2.25, door: 0x7a5a3c }, win(-w / 2 + 2.4)], l: [win(-1.6), win(1.8)], r: [win(-d / 2 + 1.2, 0.9)] }
      : { f: [{ kind: 'door', at: -0.6, w: 1.5, y1: 2.25 }, win(-w / 2 + 1.5), win(w / 2 - 2.2)], b: [win(-w / 2 + 2.4), win(w / 2 - 2.4)], l: [win(-1.6), win(1.8)], r: [win(-d / 2 + 1.2, 0.9)] };
    if (o.shop && f === 0) ops.f = [{ kind: 'door', at: -0.4, w: 1.6, y1: 2.35 }, { kind: 'win', at: -w / 2 + 2, w: 2.4, y0: 0.7, y1: 2.35, awning: o.shop }, { kind: 'win', at: w / 2 - 2.4, w: 2.4, y0: 0.7, y1: 2.35, awning: o.shop }];
    shell(b, w, d, y, FLOOR, ops, out, inn);
    if (f > 0) { slab(b, w - 0.3, d - 0.3, y, hole, M.parquet, 0xffffff); b.trim(0, y - 0.1, d / 2 + 0.03, w + 0.16, 0.22, 0.1, M.concrete, 0xe9e4d6); b.trim(0, y - 0.1, -d / 2 - 0.03, w + 0.16, 0.22, 0.1, M.concrete, 0xe9e4d6); }
    if (f < top) { stairs(b, sx, y, z0, 1.25, run, FLOOR, 0, M.planks, 0xd9c3a0); }
    if (f > 0 || flat) { const g = f > 0 ? y : 0; if (g) b.on(hole[0] - 0.05, g, (hole[2] + hole[3]) / 2, 0.07, 0.95, hole[3] - hole[2], M.planks, 0xc8b08c); }
    // partition and furniture
    const px = -w / 2 + 3.9; // side rooms on the left
    wall(b, px, d / 2 - 0.26, px, -d / 2 + 0.26, y, FLOOR - 0.22, [{ kind: 'gap', at: d / 2 - 0.2 + (f ? 1.1 : -1.1), w: 1.35, y1: 2.2 }], inn, inn, 0.16);
    furnish(b, w, d, y, px, f);
    b.node(-w / 2 + 1.9, y + 0.1, d / 2 - 1.6, 'in'); b.node(-w / 2 + 1.9, y + 0.1, -d / 2 + 1.6, 'in'); b.node(-w / 2 + 1.9, y + 0.1, f ? -1 : 1, 'in'); b.node(px + 1, y + 0.1, f ? -1 : 1, 'in');
    b.node(-0.6, y + 0.1, d / 2 - 1.3, 'in'); b.node(0.8, y + 0.1, -d / 2 + 1.3, 'in'); b.node(0.7, y + 0.1, 0, 'in');
    if (f === 0) { b.node(-0.6, 0.1, d / 2 + 1.6, 'door'); b.node(-1.2, 0.1, -d / 2 - 1.6, 'door'); }
    b.lootAt(-w / 2 + 1.6, y, -d / 2 + 1.5, 1); b.lootAt(-0.2, y, -d / 2 + 1.6, 1); if (f) b.lootAt(0.4, y, d / 2 - 1.8, 2);
    if (f === 1) { // balcony
      b.box(-0.6, y - 0.1, d / 2 + 0.85, 4.2, 0.2, 1.7, M.concrete, 0xdcd6c6);
      b.on(-0.6, y, d / 2 + 1.64, 4.2, 0.95, 0.07, M.panel, 0x4c5a58); for (const s of [-1, 1]) { b.on(-0.6 + s * 2.06, y, d / 2 + 0.85, 0.07, 0.95, 1.6, M.panel, 0x4c5a58); b.on(-0.6 + s * 1.9, -0.1, d / 2 + 1.55, 0.18, y - 0.1, 0.18, M.plaster, 0xeee7d6); }
      b.node(-0.6, y + 0.1, d / 2 + 0.85, 'in');
    }
  }
  const y = n * FLOOR;
  b.light(0.7, FLOOR - 0.5, 0, 0xffd9a0, 8);
  if (flat) {
    slab(b, w, d, y, hole, M.concrete, 0xcfcabb); parapet(b, w, d, y, 0.9, out.m, out.t);
    b.on(hole[0] - 0.05, y, (hole[2] + hole[3]) / 2, 0.12, 0.9, hole[3] - hole[2], M.plaster, tint);
    b.prop('acunit', -w / 2 + 1.6, y, -d / 2 + 1.5, 0.3); b.lootAt(-1.4, y, 0.8, 2); grid(b, w - 3, d - 0.6, y, 3);
  } else { slab(b, w - 0.3, d - 0.3, y, null, M.planks, 0xcbb797, 0.12); gableRoof(b, w, d, y, 2.1, M.rooftile, o.roof ?? b.pick([0xd8693f, 0xc4573a, 0xb8714a, 0x9fae9e]), out); }
  if (o.sign) b.sign(0, 2.95, d / 2 + 0.06, 0, 4.4, 0.7, o.sign, '#fff4dc', o.signBg ?? '#8a3b2a');
}
function furnish(b, w, d, y, px, f) {
  if (f % 2 === 0) { b.prop('table', -w / 2 + 1.5, y, d / 2 - 1.3, 0); b.prop('chair', -w / 2 + 2.6, y, d / 2 - 1.5, 2.2); b.prop('sofa', 0.4, y, -d / 2 + 0.85, 0, 1, 0x9c6b55); b.prop('shelf', -w / 2 + 0.6, y, -1.6, Math.PI / 2); }
  else { b.prop('bed', -w / 2 + 0.95, y, d / 2 - 1.5, 0, 1, 0x8fa3ab); b.prop('desk', -w / 2 + 1.3, y, -d / 2 + 0.75, 0); b.prop('locker', px + 0.55, y, -d / 2 + 0.6, 0, 1, 0xa88b6a); }
}

/** Long single-storey barracks. */
export function barracks(b, o = {}) {
  const w = 20, d = 8, out = { m: M.planks, t: o.tint ?? 0x9fae8b }, inn = { m: M.planks, t: 0xd8c8a8 };
  foundation(b, w, d); slab(b, w, d, 0.02, null, M.planks, 0xb9a98c, 0.2);
  const wins = [-8, -5, 5, 8].map((at) => ({ kind: 'win', at, w: 1.3 }));
  shell(b, w, d, 0, 3, { f: [...wins, { kind: 'door', at: 0, w: 1.8, y1: 2.3 }], b: [...wins, { kind: 'win', at: 0, w: 1.4 }], l: [{ kind: 'door', at: 0, w: 1.4, y1: 2.3, door: 0x5a6a4e }], r: [{ kind: 'door', at: 0, w: 1.4, y1: 2.3, door: 0x5a6a4e }] }, out, inn);
  gableRoof(b, w, d, 3, 1.9, M.corrugated, 0x8d9a86, out, 0.6);
  for (let i = -4; i <= 4; i++) { if (!i) continue; b.prop('bed', i * 2.05, 0, -2.8, 0, 1, 0x6e7c5a); if (Math.abs(i) > 1) b.prop(i % 2 ? 'locker' : 'bed', i * 2.05, 0, 2.7, Math.PI, 1, 0x71805e); }
  for (const x of [-6.6, 6.6]) b.trim(x, 2.95, 0, 0.18, 0.2, d, M.planks, 0xb08f66);
  for (const x of [-8.6, -5, -1.5, 1.5, 5, 8.6]) b.node(x, 0.1, 0, 'in');
  b.node(0, 0.1, 2.4, 'in'); b.node(0, 0.1, 5.6, 'door'); b.node(-11.4, 0.1, 0, 'door'); b.node(11.4, 0.1, 0, 'door');
  b.lootAt(-7, 0, 0.3, 2); b.lootAt(3, 0, -0.4, 2); b.lootAt(7.6, 0, 0.4, 1); b.light(0, 2.6, 0);
}

/** Three-storey concrete command block with roof access. */
export function headquarters(b) {
  const w = 22, d = 13, H = 3.4, out = { m: M.concrete, t: 0xd9d6c4 }, inn = { m: M.plaster, t: 0xb9c4b2 };
  foundation(b, w, d); slab(b, w, d, 0.02, null, M.tiles, 0xffffff, 0.2);
  const run = 4.8, hole = [-w / 2 + 0.3, -w / 2 + 1.95, -run / 2 - 0.1, run / 2 - 0.5], holeR = [w / 2 - 1.95, w / 2 - 0.3, -run / 2 - 0.1, run / 2 - 0.5];
  for (let f = 0; f < 3; f++) {
    const y = f * H, W = [-8.6, -5.4, 5.4, 8.6].map((at) => ({ kind: 'win', at, w: 1.9, y0: 0.95, y1: 2.35 }));
    const side = [{ kind: 'win', at: -4.4, w: 1.6 }, { kind: 'win', at: 4.4, w: 1.6 }];
    shell(b, w, d, y, H, { f: [...W, { kind: f ? 'win' : 'door', at: 0, w: 3, y0: f ? 0.95 : 0, y1: 2.5 }], b: [...W, { kind: f ? 'win' : 'door', at: 0, w: 1.8, y0: f ? 0.95 : 0, y1: 2.3 }], l: side, r: side }, out, inn, 0.32);
    if (f) slab(b, w - 0.4, d - 0.4, y, f === 1 ? hole : holeR, M.tiles, 0xe8e8e0);
    const L = f % 2 === 0;
    stairs(b, L ? -w / 2 + 1.1 : w / 2 - 1.1, y, run / 2, 1.45, run, H, 0, M.concrete, 0xc9c6ba);
    if (f) b.on(f === 1 ? hole[1] + 0.05 : holeR[0] - 0.05, y, (hole[2] + hole[3]) / 2, 0.08, 1, hole[3] - hole[2], M.panel, 0x5d6a5f);
    for (const x of [-3.4, 3.4]) wall(b, x, d / 2 - 0.32, x, -d / 2 + 0.32, y, H - 0.2, [{ kind: 'gap', at: 3.2, w: 1.5, y1: 2.3 }, { kind: 'gap', at: 9, w: 1.5, y1: 2.3 }], inn, inn, 0.18);
    b.trim(0, y + H - 0.12, d / 2 + 0.06, w + 0.3, 0.34, 0.2, M.concrete, 0xeeeadb); b.trim(0, y + H - 0.12, -d / 2 - 0.06, w + 0.3, 0.34, 0.2, M.concrete, 0xeeeadb);
    b.prop('desk', -6.8, y, 3.8, 0.2); b.prop('desk', 6.6, y, -3.9, 3); b.prop('locker', -5, y, -5.7, 0, 1, 0x6b7a68); b.prop('shelf', 5, y, -5.8, 0); b.prop('table', 0, y, f ? 0 : -2.2, Math.PI / 2); b.prop('chair', 1.2, y, f ? 0.4 : -2, 1.4);
    grid(b, w, d, y, 3.4, 1.5); if (f === 0) { b.node(0, 0.1, d / 2 + 1.6, 'door'); b.node(0, 0.1, -d / 2 - 1.6, 'door'); }
    b.lootAt(-6, y, 0.5, 2); b.lootAt(6, y, 1.5, 3); b.lootAt(0.6, y, -4.6, 2); b.light(0, y + 2.9, 0, 0xfff0cc, 9);
  }
  const y = 3 * H; slab(b, w, d, y, hole, M.concrete, 0xbdb9ad); parapet(b, w, d, y, 1, M.concrete, 0xd9d6c4);
  b.on(hole[1] + 0.08, y, (hole[2] + hole[3]) / 2, 0.12, 1, hole[3] - hole[2], M.concrete, 0xd9d6c4);
  for (const x of [2, 5]) b.prop('acunit', x, y, -3.6, 0); b.cyl(8.5, y, 3.5, 0.09, 6, M.panel, 0xb7bcb8); b.trim(8.5, y + 5, 3.5, 1.7, 0.05, 0.05, M.panel, 0xb7bcb8); b.trim(8.5, y + 4.2, 3.5, 0.05, 0.05, 1.3, M.panel, 0xb7bcb8);
  b.lootAt(3, y, 2, 3); grid(b, w - 4, d - 1, y, 4); b.cover(0, y, d / 2 - 1);
  b.box(0, 2.9, d / 2 + 1.5, 6, 0.22, 3, M.concrete, 0xe4e0d0); for (const s of [-1, 1]) b.cyl(s * 2.6, 0, d / 2 + 2.6, 0.2, 2.8, M.concrete, 0xe4e0d0);
  b.sign(0, 3.35, d / 2 + 3.03, 0, 5.2, 0.62, 'FORT KESTREL  COMMAND', '#f7f1d8', '#33432f');
}

/** Big steel shed: warehouse or factory hall with mezzanine, columns and roller-door openings. */
export function warehouse(b, o = {}) {
  const w = o.w ?? 30, d = o.d ?? 18, h = o.h ?? 7, tint = o.tint ?? 0x7fa0a8, out = { m: M.corrugated, t: tint }, inn = { m: M.corrugated, t: 0xc6cbc6 }, base = { m: M.brick, t: 0xffffff };
  foundation(b, w, d); slab(b, w, d, 0.02, null, M.concrete, 0xc8c5bb, 0.2);
  const big = (at) => ({ kind: 'gap', at, w: 4.4, y1: 4 }), door = (at) => ({ kind: 'door', at, w: 1.4, y1: 2.3, door: 0x9a4b2f });
  const lo = { f: [big(-w / 4), big(w / 4), door(0)], b: [big(w / 6), door(-w / 3)], l: [door(0)], r: [big(0)] };
  const cut = (l) => l.map((q) => ({ ...q, y1: Math.min(q.y1, 1.1), y0: 0, kind: 'gap' }));
  shell(b, w + 0.12, d + 0.12, 0, 1.1, { f: cut(lo.f), b: cut(lo.b), l: cut(lo.l), r: cut(lo.r) }, base, base, 0.4);
  const up = (l) => l.map((q) => ({ ...q, y1: q.y1 - 1.1, y0: 0, door: 0, kind: 'gap' })), clerestory = (L) => { const r = []; for (let x = -L / 2 + 2.5; x < L / 2 - 1.5; x += 4) r.push({ kind: 'win', at: x, w: 2.6, y0: h - 2.4, y1: h - 1.5 }); return r; };
  // lower band with door openings, upper band with clerestory windows
  shell(b, w, d, 1.1, 3.1, { f: up(lo.f), b: up(lo.b), l: up(lo.l), r: up(lo.r) }, out, inn, 0.2); shell(b, w, d, 4.2, h - 4.2, { f: clerestory(w).map((q) => ({ ...q, y0: q.y0 - 3.4, y1: q.y1 - 3.4 })), b: clerestory(w).map((q) => ({ ...q, y0: q.y0 - 3.4, y1: q.y1 - 3.4 })), l: [], r: [] }, out, inn, 0.2);
  if (o.saw) { const n = Math.round(w / 7.5), s = w / n; b.at(0, h, 0, Math.PI / 2, () => { for (let i = 0; i < n; i++) { const c = -w / 2 + (i + 0.5) * s; const a = Math.atan2(2.4, s); b.box(0, 1.2, c, d + 0.6, 0.16, Math.hypot(2.4, s), M.corrugated, 0x9a8f80, { rx: a }); b.box(0, 1.2, c - s / 2, d, 2.2, 0.08, M.window, 0xbfd4da); for (const e of [-1, 1]) b.trim(e * (d / 2 - 0.1), 0.5, c, 0.2, 1.4, s, M.corrugated, tint); } }); }
  else gableRoof(b, w, d, h, 2.6, M.corrugated, o.roof ?? 0xa7b0ac, out, 0.6);
  for (let x = -w / 2 + 5; x < w / 2 - 3; x += 5) { for (const s of [-1, 1]) b.on(x, 0, s * (d / 2 - 0.45), 0.3, h, 0.34, M.panel, 0xb0573a); b.trim(x, h - 0.1, 0, 0.24, 0.4, d - 0.6, M.panel, 0xb0573a); }
  // mezzanine on the left third
  const mw = w * 0.3, my = 3.4, mx = -w / 2 + mw / 2 + 0.2;
  b.box(mx, my - 0.12, 0, mw, 0.24, d - 0.6, M.planks, 0xb7a68a); for (const z of [-d / 3, 0, d / 3]) b.on(mx + mw / 2 - 0.2, 0, z, 0.26, my - 0.2, 0.26, M.panel, 0xb0573a);
  b.on(mx + mw / 2, my, 2.2, 0.06, 1, d - 5.6, M.panel, 0xd9a42f); stairs(b, mx + mw / 2 + 0.85, 0, d / 2 - 2.2 - 0.0, 1.4, 5, my, 0, M.panel, 0x8f9793);
  b.at(mx + mw / 2 + 0.85, my, d / 2 - 7.9, 0, () => { b.box(0, -0.12, 0, 1.6, 0.24, 1.4, M.planks, 0xb7a68a); });
  for (const z of [-d / 2 + 2, 0, d / 2 - 2]) { b.node(mx - 1.6, my + 0.1, z, 'in'); b.node(mx + 1.6, my + 0.1, z, 'in'); } b.node(mx + mw / 2 - 0.7, my + 0.1, d / 2 - 7.9, 'stair');
  b.lootAt(mx, my, -2, 2); b.lootAt(mx - 2, my, d / 2 - 2.6, 3); b.prop('desk', mx - 1.5, my, -d / 2 + 1.6, 0); b.prop('shelf', mx + 1.5, my, -d / 2 + 0.7, 0);
  grid(b, w, d, 0, 4.2, 1.8);
  for (const at of [-w / 4, w / 4, 0]) b.node(at, 0.1, d / 2 + 2, 'door'); b.node(-w / 6, 0.1, -d / 2 - 2, 'door'); b.node(w / 2 + 2, 0.1, 0, 'door'); b.node(-w / 2 - 1.8, 0.1, 0, 'door');
  b.lootAt(w / 4, 0, -d / 4, 2); b.lootAt(2, 0, d / 4, 1); b.lootAt(w / 2 - 3, 0, -d / 2 + 3, 2);
  b.light(-w / 5, h - 0.8, 0, 0xffe6bd, 13); b.light(w / 4, h - 0.8, 0, 0xffe6bd, 13);
  if (o.sign) b.sign(0, 5.4, d / 2 + 0.08, 0, 6.5, 1.1, o.sign, '#f3ead2', o.signBg ?? '#294a52');
}
export function crateStack(b, x, z, n = 3, yaw = 0) {
  b.at(x, 0, z, yaw, () => { for (let i = 0; i < n; i++) b.entity('crate', (i % 2) * 1.15 - 0.5, 0.5 + (i > 1 ? 1.01 : 0), i > 1 ? 0.1 : 0, 1, 1, 1, { hp: 60, surf: 'wood', yaw2: b.range(-0.1, 0.1) }); b.cover(0, 0, 1.2); });
}

/** Arched aircraft hangar, open at the front. */
export function hangar(b, o = {}) {
  const w = 26, d = 26, R = 13.2, n = 10; foundation(b, w, d); slab(b, w, d, 0.02, null, M.concrete, 0xc5c2b6, 0.2);
  b.at(0, 0, 0, 0, () => {
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI, L = (Math.PI * R) / n + 0.12; b.box(Math.cos(a) * R, Math.sin(a) * R * 0.74, 0, 0.2, L * (0.74 + 0.26 * Math.abs(Math.sin(a))), d, M.corrugated, o.tint ?? 0x9db0a4, { rz: Math.atan2(Math.sin(a) * 0.74, Math.cos(a)) * 1 }); }
    for (const z of [-d / 2 + 0.4, 0, d / 2 - 0.3]) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI, r = R - 0.3; b.trim(Math.cos(a) * r, Math.sin(a) * r * 0.74, z, 0.3, (Math.PI * r) / n + 0.1, 0.24, M.panel, 0xb35c38, { rz: Math.atan2(Math.sin(a) * 0.74, Math.cos(a)) }); }
  });
  const out = { m: M.corrugated, t: o.tint ?? 0x9db0a4 }; wall(b, R - 0.4, -d / 2 + 0.2, -R + 0.4, -d / 2 + 0.2, 0, 4.2, [{ kind: 'door', at: 5, w: 1.6, y1: 2.4 }, { kind: 'win', at: 12.8, w: 3, y0: 1.2, y1: 2.6 }, { kind: 'win', at: 20, w: 3, y0: 1.2, y1: 2.6 }], out, out, 0.2);
  b.box(0, 5.6, -d / 2 + 0.1, 21.5, 2.8, 0.2, out.m, out.t); b.box(0, 8.1, -d / 2 + 0.1, 14, 2.3, 0.2, out.m, out.t);
  grid(b, w - 3, d, 0, 4.6, 2); b.node(0, 0.1, d / 2 + 3, 'door'); b.node(R - 5.4, 0.1, -d / 2 - 2, 'door');
  b.prop('shelf', -10.6, 0, -8, Math.PI / 2); b.prop('machine', 10, 0, -9, 0, 1, 0x708a7d); b.prop('barrel', 10.6, 0, -4, 0, 1, 0x9e4530); b.prop('milcrate', -10.4, 0, -3, 1.5); crateStack(b, -9.5, 5, 3, 0.4);
  b.lootAt(-7, 0, -9, 3); b.lootAt(7, 0, -6, 2); b.lootAt(8, 0, 6, 2); b.light(0, 8, 0, 0xffeccc, 15);
  if (o.sign) b.sign(0, 9.2, -d / 2 - 0.05, Math.PI, 5, 1.2, o.sign);
}

/** Air-traffic control tower: enclosed stair core and a glazed cab. */
export function controlTower(b) {
  const w = 7, d = 7, H = 3.3, n = 4, out = { m: M.concrete, t: 0xe6e2d4 }, inn = { m: M.plaster, t: 0xc7cfc8 }; foundation(b, w, d); slab(b, w, d, 0.02, null, M.tiles, 0xffffff, 0.2);
  const run = 4.4;
  for (let f = 0; f < n; f++) {
    const y = f * H, right = f % 2 === 0, hole = [right ? 1.75 : -3.24, right ? 3.24 : -1.75, -run / 2 - 0.1, run / 2 - 0.5], prev = [right ? -3.24 : 1.75, right ? -1.75 : 3.24, hole[2], hole[3]];
    shell(b, w, d, y, H, { f: f ? [{ kind: 'win', at: 0, w: 1.4 }] : [{ kind: 'door', at: 0, w: 1.5, y1: 2.3 }], b: [{ kind: 'win', at: 0, w: 1.4 }], l: [], r: [] }, out, inn);
    if (f) slab(b, w - 0.3, d - 0.3, y, prev, M.concrete, 0xcac6ba);
    stairs(b, right ? 2.5 : -2.5, y, run / 2, 1.35, run, H, 0, M.panel, 0x8c9692);
    b.node(0, y + 0.1, 2, 'in'); b.node(0, y + 0.1, -2.2, 'in'); b.trim(0, y + H - 0.1, 0, w + 0.24, 0.16, d + 0.24, M.concrete, 0xc05a3a); b.lootAt(0, y, -1, f > 1 ? 2 : 1);
  }
  const y = n * H, W = 10; b.node(0, 0.1, d / 2 + 1.6, 'door');
  slab(b, W, W, y, [-3.24, -1.75, -run / 2 - 0.1, run / 2 - 0.5], M.parquet, 0xc9c0ad, 0.3); b.on(-1.68, y, -0.3, 0.08, 1, run - 0.4, M.panel, 0x59655f);
  const cab = { m: M.panel, t: 0xe8e4d4 }; shell(b, W, W, y, 1.05, {}, cab, cab, 0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.on(sx * (W / 2 - 0.12), y + 1.05, sz * (W / 2 - 0.12), 0.22, 1.75, 0.22, M.panel, 0x4c5653);
  for (let k = 0; k < 4; k++) b.at(0, y + 1.92, 0, (k * Math.PI) / 2, () => { for (const x of [-2.4, 2.4]) if (b.chance(0.6)) b.entity('glass', x, 0, W / 2 - 0.12, 4.4, 1.7, 0.03, { hp: 1 }); b.trim(0, 0, W / 2 - 0.12, 0.14, 1.75, 0.14, M.panel, 0x4c5653); });
  b.box(0, y + 2.95, 0, W + 1.4, 0.3, W + 1.4, M.concrete, 0xe6e2d4); b.trim(0, y + 3.2, 0, W + 0.4, 0.3, W + 0.4, M.panel, 0xc05a3a); b.cyl(2, y + 3.3, 2, 0.06, 4.5, M.panel, 0xc9ccc8); b.sphere(-2, y + 4.1, -1.5, 0.9, M.plaster, 0xffffff);
  b.prop('desk', 2.4, y, 4.1, Math.PI); b.prop('desk', 4.1, y, 0, -Math.PI / 2); b.prop('chair', 2.4, y, 3, 0.4); b.lootAt(2.6, y, -2.6, 3); b.lootAt(-3.4, y, 3.4, 3); b.light(0, y + 2.6, 0, 0xfff2d8, 9);
  for (const [x, z] of [[0.5, 3], [3.4, 0], [0, -3.6], [-0.4, -0.6], [-4, 0]]) b.node(x, y + 0.1, z, 'in');
}

export function watchtower(b, h = 7) {
  b.footprint(4, 4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.on(sx * 1.55, -0.8, sz * 1.55, 0.24, h + 0.8, 0.24, M.planks, 0xa58a63);
  for (let y = 0.6; y < h - 1.4; y += 2.4) for (let k = 0; k < 4; k++) b.at(0, y + 1.1, 0, (k * Math.PI) / 2, () => { const a = Math.atan2(2.2, 3.1); if (k !== 0) for (const s of [-1, 1]) b.trim(0, 0, 1.55, 3.8, 0.12, 0.07, M.planks, 0x94795a, { rz: s * a }); });
  b.on(0.0, h - 0.2, -0.35, 4.2, 0.2, 3.5, M.planks, 0xc2a679); b.on(-1.3, h - 0.2, 1.75, 1.6, 0.2, 0.7, M.planks, 0xc2a679); b.on(1.3, h - 0.2, 1.75, 1.6, 0.2, 0.7, M.planks, 0xc2a679);
  for (let k = 1; k < 4; k++) b.at(0, h, 0, (k * Math.PI) / 2, () => { b.on(0, 0, 2.02, 4.2, 1.05, 0.1, M.planks, 0xb09468); b.trim(0, 0.5, 2.1, 4.2, 0.12, 0.08, M.planks, 0x8a7050); });
  for (const s of [-1, 1]) b.on(s * 1.4, h, 2.02, 1.4, 1.05, 0.1, M.planks, 0xb09468);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.on(sx * 1.95, h, sz * 1.95, 0.14, 2.5, 0.14, M.planks, 0xa58a63);
  for (const s of [-1, 1]) b.box(0, h + 2.85, s * 1.25, 5, 0.1, 2.75, M.corrugated, 0x86917f, { rx: s * 0.32 });
  b.ladder(0, 0, 2.02, h, 0); b.lootAt(-1, h, -1, 3); b.node(0, 0.1, 3.0, 'ladder'); b.node(0, h + 0.1, 0.6, 'ladderTop');
}

const CONT = [0xb5452e, 0x2f6f8f, 0x3f7d4f, 0xc98a2b, 0x7d7f83, 0x8b3f5c, 0xd9d3c3];
/** Shipping container; open ones can be walked through. */
export function container(b, x, y, z, yaw, o = {}) {
  const L = 6.1, W = 2.44, H = 2.6, t = o.t ?? b.pick(CONT);
  b.at(x, y, z, yaw, () => {
    if (!o.open) { b.on(0, 0, 0, L, H, W, M.container, t); if (y < 0.1) b.cover(0, 0, 2); }
    else {
      b.on(0, 0, 0, L, 0.14, W, M.planks, 0x9d8a6b); b.on(0, H - 0.1, 0, L, 0.1, W, M.container, t); for (const s of [-1, 1]) b.on(0, 0.1, s * (W / 2 - 0.05), L, H - 0.2, 0.1, M.container, t);
      if (o.open === 1) b.on(-L / 2 + 0.05, 0.1, 0, 0.1, H - 0.2, W, M.container, t);
      for (const s of [-1, 1]) if (s > 0 || o.open === 2) { b.at((s * L) / 2, 0, W / 2, s * 0.35, () => b.on(s * 0.55, 0.1, 0.03, 1.15, H - 0.2, 0.06, M.container, t)); b.node(s * (L / 2 + 1.4), 0.15, 0, 'door'); }
      b.node(-1.8, 0.2, 0, 'in'); b.node(1.6, 0.2, 0, 'in'); b.lootAt(-1.7, 0.14, 0.2, 2);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.trim(sx * (L / 2 - 0.07), H / 2, sz * (W / 2 - 0.05), 0.18, H + 0.05, 0.18, M.panel, t);
    for (const s of [-1, 1]) for (const q of [0.06, H - 0.04]) b.trim(0, q, s * (W / 2 + 0.01), L, 0.14, 0.08, M.panel, t);
  });
}
/** Gantry crane over the yard; the cab platform is reachable by ladder. */
export function crane(b) {
  const span = 26, h = 12, t = 0xe0a02c;
  for (const s of [-1, 1]) { for (const z of [-3.4, 3.4]) b.on((s * span) / 2, 0, z, 0.7, h, 0.7, M.panel, t); b.box((s * span) / 2, h * 0.45, 0, 0.45, 0.45, 6.8, M.panel, t); b.box((s * span) / 2, 0.35, 0, 1, 0.5, 8.6, M.panel, 0x4e5557); b.trim((s * span) / 2, h * 0.7, 0, 0.25, 8, 0.25, M.panel, t, { rx: 0.9 }); }
  for (const z of [-1.5, 1.5]) b.box(0, h + 0.45, z, span + 10, 0.9, 0.55, M.panel, t);
  b.box(0, h + 0.05, 0, span + 10, 0.1, 2.5, M.panel, 0x737b78); b.on(-4, h + 0.9, 0, 3, 1.6, 3.2, M.panel, 0xd8d4c4); b.trim(5, h - 2, 0, 0.08, 4, 0.08, M.panel, 0x333333); b.box(5, h - 4.2, 0, 3.4, 0.4, 2.2, M.panel, t);
  b.ladder(span / 2 + 0.55, 0, -0.2, h + 0.1, Math.PI / 2); b.node(span / 2 + 1.5, 0.1, -0.2, 'ladder'); b.node(span / 2 - 1.2, h + 0.2, 0, 'ladderTop'); b.node(1, h + 0.2, 0, 'in'); b.lootAt(3, h + 0.1, 0, 3);
}

/** Half-buried bunker: floor 5.2 m below grade, covered by a concrete roof and an earth mound. */
export function bunker(b) {
  const w = 26, d = 18, D = 5.2, out = { m: M.concrete, t: 0xb9b6a6 }, inn = { m: M.concrete, t: 0xa7b0a2 };
  b.footprint(34, 27);
  b.at(0, -D, 0, 0, () => {
    b.box(0, -0.1, 0, w + 3, 0.26, d + 3, M.tiles, 0xb8bbb0);
    shell(b, w, d, 0.02, 3.2, { f: [{ kind: 'gap', at: -10, w: 2, y1: 2.7 }], b: [{ kind: 'gap', at: 10, w: 2, y1: 2.7 }], l: [], r: [] }, inn, inn, 0.5);
    // corridors and rooms
    wall(b, -w / 2 + 0.5, 1.8, w / 2 - 0.5, 1.8, 0, 3.2, [{ kind: 'gap', at: 2.6, w: 1.8, y1: 2.4 }, { kind: 'gap', at: 12.5, w: 1.6, y1: 2.4 }, { kind: 'gap', at: 21, w: 1.6, y1: 2.4 }], inn, inn, 0.3);
    wall(b, -w / 2 + 0.5, -1.8, w / 2 - 0.5, -1.8, 0, 3.2, [{ kind: 'gap', at: 2.6, w: 1.8, y1: 2.4 }, { kind: 'gap', at: 9, w: 1.6, y1: 2.4 }, { kind: 'gap', at: 19, w: 1.6, y1: 2.4 }], inn, inn, 0.3);
    for (const x of [-7, 4]) { wall(b, x, 8.5, x, 1.8, 0, 3.2, x === 4 ? [{ kind: 'gap', at: 3.4, w: 1.5, y1: 2.3 }] : [], inn, inn, 0.3); wall(b, x, -1.8, x, -8.5, 0, 3.2, x === 4 ? [{ kind: 'gap', at: 3.4, w: 1.5, y1: 2.3 }] : [], inn, inn, 0.3); }
    for (const x of [-11, -4, 3, 10]) { b.trim(x, 3.05, 0, 0.9, 0.08, 0.18, M.plaster, 0xfff1cf, { f: VISIBLE | GLOW }); b.light(x, 2.7, 0, 0xffd894, 9); }
    for (const [x, z] of [[-1, 5], [9, 5], [-1, -5], [9, -5]]) { b.trim(x, 3.05, z, 0.9, 0.08, 0.18, M.plaster, 0xffe9bd, { f: VISIBLE | GLOW }); b.light(x, 2.7, z, 0xffcf87, 8); b.lootAt(x + 1.4, 0, z, 3); }
    for (const s of [-1, 1]) b.trim(0, 2.75, s * 1.5, w - 1, 0.16, 0.16, M.rust, 0xffffff);
    b.prop('bed', -5.6, 0, 7, 0, 1, 0x66745a); b.prop('bed', -3.6, 0, 7, 0, 1, 0x66745a); b.prop('locker', 1, 0, 8, Math.PI); b.prop('desk', 7, 0, 7.7, Math.PI); b.prop('shelf', 11.7, 0, 5, -Math.PI / 2); b.prop('milcrate', 11, 0, -6.4, 0.3); b.prop('milcrate', 9, 0, -7.6, 0); b.prop('machine', -4.4, 0, -6.6, 0, 1, 0x6b7d72); b.prop('shelf', 1, 0, -8, 0); b.prop('barrel', 2.8, 0, -7.6, 0, 1, 0x7a4a2e);
    for (const x of [-10, -4, 2.6, 8, 11.5]) b.node(x, 0.1, 0, 'in'); for (const [x, z] of [[-10, 3.4], [-10, 6.5], [0, 3.4], [-1, 6], [8.6, 3.4], [9, 6], [-10, -3.4], [-10, -6.5], [-3.4, -3.4], [-2, -6], [6.5, -3.4], [8, -6]]) b.node(x, 0.1, z, 'in');
  });
  // stairs up to the surface at both left corners, through the front and back walls
  for (const s of [-1, 1]) b.at(-10, -D, s * 9.2, s > 0 ? Math.PI : 0, () => {
    stairs(b, 0, 0, 0, 2, 7.2, D + 0.05, 0, M.concrete, 0xb5b2a4, false);
    for (const q of [-1, 1]) b.on(q * 1.2, -0.2, -4.1, 0.4, D + 1.25, 8.6, M.concrete, 0xbab7a7);
    b.node(0, D + 0.15, -9.4, 'door');
  });
  // roof, blast lip and earth mound
  b.box(0, -1.68, 0, 31, 0.6, 18.4, M.concrete, 0xaeb09f); b.box(0, -0.72, 0, 31, 1.4, 18.4, M.grass, 0xffffff);
  b.box(3.65, -0.72, 0, 24.5, 1.4, 27, M.grass, 0xffffff); b.box(-13.35, -0.72, 0, 3.9, 1.4, 36.4, M.grass, 0xffffff);
  for (const s of [-1, 1]) { b.box(-6.6, -0.72, s * 15.8, 4, 1.4, 4.8, M.grass, 0xffffff); b.box(-10, -0.5, s * 17.6, 3, 1, 2.6, M.concrete, 0xb5b2a4); }
  b.at(3, 0, 0, 0, () => { shell(b, 9, 7, 0, 2.7, { f: [{ kind: 'gap', at: 0, w: 5, y0: 1.1, y1: 1.9 }], b: [{ kind: 'door', at: 0, w: 1.6, y1: 2.2 }], l: [{ kind: 'gap', at: 0, w: 3, y0: 1.1, y1: 1.9 }], r: [{ kind: 'gap', at: 0, w: 3, y0: 1.1, y1: 1.9 }] }, out, inn, 0.55); b.box(0, 2.95, 0, 10, 0.5, 8, M.concrete, 0xaeb09f); b.lootAt(1.5, 0, 1, 2); for (const [x, z] of [[0, 0], [2.6, 1.6], [-2.6, 1.6], [0, -5]]) b.node(x, 0.1, z, 'in'); });
  for (const x of [-6, 11]) b.cyl(x, 0, -4, 0.35, 1.3, M.rust, 0xffffff);
  b.sign(-10, 1.35, 17.45, 0, 1.9, 0.5, 'BUNKER 9', '#f0c94a', '#23251f');
}

/** Coastal stone fort in ruins: ramparts, corner towers and a broken keep. */
export function fort(b) {
  const w = 56, d = 46, st = { m: M.stone, t: 0xffffff }, H = 4.6, T = 3;
  const seg = (x0, z0, x1, z1, gaps) => wall(b, x0, z0, x1, z1, -1, H + 1, gaps.map((g) => ({ kind: 'gap', y0: 1, y1: 4.2, ...g })), st, st, T);
  seg(-w / 2, d / 2, w / 2, d / 2, [{ at: w / 2, w: 5 }]); seg(w / 2, d / 2, w / 2, -d / 2, [{ at: 14, w: 3 }]); seg(w / 2, -d / 2, -w / 2, -d / 2, [{ at: 36, w: 3.4 }]); seg(-w / 2, -d / 2, -w / 2, d / 2, []);
  const merlon = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); b.at(x0, H, z0, Math.atan2(-(z1 - z0), x1 - x0), () => { for (let x = 1; x < L - 1; x += 2.4) if (b.chance(0.82)) b.on(x, 0, -0.35, 1.3, b.range(0.7, 1.15), 0.6, M.stone, 0xf2ead8); }); };
  merlon(-w / 2, d / 2, w / 2, d / 2); merlon(w / 2, d / 2, w / 2, -d / 2); merlon(w / 2, -d / 2, -w / 2, -d / 2); merlon(-w / 2, -d / 2, -w / 2, d / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = (sx * w) / 2, z = (sz * d) / 2, h = sx > 0 && sz > 0 ? 7.6 : 5.6; b.cyl(x, -1, z, 4.2, h + 1, M.stone, 0xffffff, { top: 3.9 }); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; if (b.chance(0.85)) b.at(x + Math.cos(a) * 3.5, h, z + Math.sin(a) * 3.5, -a, () => b.on(0, 0, 0, 0.6, 1.1, 1.05, M.stone, 0xf2ead8)); } b.lootAt(x - sx * 1, h, z, 3); b.node(x - sx * 1.6, h + 0.1, z - sz * 1.6, 'in'); }
  // stairs up to the ramparts
  stairs(b, -w / 2 + T + 1, 0, 8, 2, 6.6, H, 0, M.stone, 0xffffff, false); stairs(b, w / 2 - T - 1, 0, -8, 2, 6.6, H, Math.PI, M.stone, 0xffffff, false);
  b.box(-w / 2 + T + 1, H - 0.2, -0.0, 2, 0.4, 3, M.stone, 0xffffff); b.box(w / 2 - T - 1, H - 0.2, 0, 2, 0.4, 3, M.stone, 0xffffff);
  for (let x = -w / 2 + 5; x <= w / 2 - 5; x += 5.8) for (const s of [-1, 1]) b.node(x, H + 0.1, s * (d / 2 - 1.7), 'in'); for (let z = -d / 2 + 5; z <= d / 2 - 5; z += 5.8) for (const s of [-1, 1]) b.node(s * (w / 2 - 1.7), H + 0.1, z, 'in');
  // keep
  b.at(-4, 0, -6, 0, () => {
    shell(b, 15, 11, 0, 4, { f: [{ kind: 'gap', at: 0, w: 2.4, y1: 2.8 }, { kind: 'gap', at: -5, w: 1, y0: 1.1, y1: 2.4 }, { kind: 'gap', at: 5, w: 1, y0: 1.1, y1: 2.4 }], b: [{ kind: 'gap', at: -4, w: 2, y1: 2.8 }], l: [{ kind: 'gap', at: 0, w: 1.1, y0: 1.1, y1: 2.4 }], r: [{ kind: 'gap', at: 0, w: 2, y1: 2.8 }] }, st, st, 0.8);
    slab(b, 15, 11, 4, [4.5, 6.6, -4.5, 1.6], M.planks, 0xc4a77c, 0.3); stairs(b, 5.6, 0, 2.2, 1.7, 5.6, 4, 0, M.stone, 0xffffff, false); parapet(b, 15, 11, 4, 1.1, M.stone, 0xf6eedd); grid(b, 15, 11, 0, 4, 2); b.lootAt(-5, 0, -3, 3); b.lootAt(-3, 0, 3, 2); b.lootAt(-4, 4, 0, 3); for (const [x, z] of [[-5, 3], [-5, -3], [1, 3], [1, -3]]) b.node(x, 4.1, z, 'in'); b.node(0, 0.1, 7.2, 'door'); b.node(9.4, 0.1, 0, 'door');
  });
  for (const [x, z, h, l] of [[14, 8, 2.2, 7], [18, -10, 1.6, 5], [-17, 13, 1.3, 6], [10, 15, 1.1, 5]]) { b.at(x, 0, z, b.range(0, 3), () => { b.on(0, -0.3, 0, l, h + 0.3, 0.8, M.stone, 0xeee4d0); b.on(l * 0.38, -0.3, 0, l * 0.25, h + 1.1, 0.8, M.stone, 0xeee4d0); b.cover(0, 0, 1.3); }); }
  for (let i = 0; i < 9; i++) b.prop(b.pick(['rockA', 'rockB']), b.range(-22, 22), -0.35, b.range(-4, 18), b.range(0, 6), b.range(0.35, 0.7), 0xd9cdb4);
}

/** Hexagonal market canopy, like the orange-roofed stalls in the concept art. */
export function canopy(b, r = 3.6, tint = 0xe2602f) {
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.cyl(Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86, 0.09, 2.6, M.planks, 0x9a7a55); }
  b.part('c', 0, 3.35, 0, r * 1.12, 0.85, r * 1.12, M.fabric, tint, { top: 0.12 }); b.part('c', 0, 2.5, 0, r * 1.14, 0.1, r * 1.14, M.fabric, 0xf2e2c0, { f: VISIBLE });
  b.prop('table', -1, 0, 0.6, 0.2); b.prop('milcrate', 1.2, 0, -0.5, 0.8); b.lootAt(0, 0, 1.2, 1); b.node(0, 0.1, 0, 'in');
}

export function observationPost(b) {
  const out = { m: M.stone, t: 0xf2ecdc }, inn = { m: M.planks, t: 0xcdb892 }; foundation(b, 8, 7); slab(b, 8, 7, 0.02, null, M.planks, 0xbfa57d, 0.2);
  shell(b, 8, 7, 0, 3, { f: [{ kind: 'win', at: -2, w: 2, y0: 1, y1: 2 }, { kind: 'win', at: 2, w: 2, y0: 1, y1: 2 }], b: [{ kind: 'door', at: 0, w: 1.4, y1: 2.3 }], l: [{ kind: 'win', at: 0, w: 2.4, y0: 1, y1: 2 }], r: [{ kind: 'win', at: 0, w: 2.4, y0: 1, y1: 2 }] }, out, inn, 0.35);
  slab(b, 9, 8, 3.2, null, M.planks, 0xb99d73, 0.2); parapet(b, 9, 8, 3.2, 0.95, M.planks, 0xb09468, [{ side: 'r', at: 0, w: 1.2 }]); b.ladder(4.62, 0, 0, 3.2, Math.PI / 2);
  b.prop('table', 0, 0, 1.4, 0); b.prop('locker', -3.2, 0, -2.8, 0); b.lootAt(1.6, 0, -1, 3); b.lootAt(-2, 3.2, 1, 3); for (const x of [-2, 2]) b.node(x, 0.1, 0.4, 'in'); b.node(0, 0.1, -1.6, 'in'); b.node(0, 0.1, -5, 'door'); b.node(5.7, 0.1, 0, 'ladder'); b.node(2.8, 3.3, 0, 'ladderTop'); b.node(-2, 3.3, 0, 'in');
}
export function radarDish(b) { b.on(0, -1, 0, 4, 3, 4, M.concrete, 0xd4d0c2); b.cyl(0, 2, 0, 0.7, 2.5, M.panel, 0xd8dad4); b.part('c', 0.6, 5.6, 0, 3.4, 0.7, 3.4, M.panel, 0xeceee8, { rz: -0.9, top: 0.7 }); b.trim(2.1, 7.4, 0, 0.1, 3.4, 0.1, M.panel, 0x9aa09c, { rz: -0.9 }); b.sphere(9, 3.2, 3, 3.4, M.plaster, 0xffffff); b.on(9, -1, 3, 4.4, 1.6, 4.4, M.concrete, 0xd4d0c2); }

/** Road bridge of length L along local z, deck top at y = 0. */
export function bridge(b, L, w = 8.5, style = 0) {
  b.box(0, -0.35, 0, w, 0.7, L, M.asphalt, 0xffffff);
  for (const s of [-1, 1]) { b.on((s * w) / 2 - s * 0.55, 0, 0, 1.1, 0.16, L, M.concrete, 0xd8d4c6); if (style) { b.box((s * w) / 2, 2.6, 0, 0.3, 0.3, L * 0.7, M.panel, 0x6f8f84); for (let z = -L * 0.35; z <= L * 0.35 + 0.1; z += L * 0.1) { b.box((s * w) / 2, 1.3, z, 0.22, 2.6, 0.22, M.panel, 0x6f8f84); if (z < L * 0.34) b.trim((s * w) / 2, 1.3, z + L * 0.05, 0.14, Math.hypot(2.6, L * 0.1), 0.14, M.panel, 0x6f8f84, { rx: (s) * Math.atan2(L * 0.1, 2.6) }); } } b.on((s * w) / 2, 0, 0, 0.3, 0.95, L, M.stone, 0xf0e8d6); b.trim((s * w) / 2, 1, 0, 0.44, 0.12, L, M.concrete, 0xe8e2d2); }
  for (let z = -L / 2 + 6; z <= L / 2 - 5; z += 9) b.box(0, -5.2, z, w - 1.4, 9.2, 1.5, M.stone, 0xdad0bb);
  for (let z = -L / 2; z <= L / 2; z += 6) b.node(1.8, 0.1, z, 'road');
}
export function chimney(b) { b.cyl(0, -1, 0, 2, 25, M.brick, 0xffffff, { top: 1.35 }); b.cyl(0, 21, 0, 1.62, 1.6, M.plaster, 0xc9472e, { top: 1.55 }); }
export function silo(b, r = 2.6, h = 9, t = 0xb8c0bb) { b.cyl(0, 0, 0, r, h, M.panel, t); b.part('c', 0, h + 0.7, 0, r + 0.08, 0.7, r + 0.08, M.panel, t, { top: 0.4 }); for (const y of [2, 5, 8]) b.part('c', 0, y, 0, r + 0.06, 0.1, r + 0.06, M.panel, 0x79827e, { f: VISIBLE }); }
export function pipe(b, x0, y, z0, x1, z1, r = 0.25, t = 0xb0643c) { const L = Math.hypot(x1 - x0, z1 - z0); b.at((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), () => b.part('c', 0, 0, 0, r, L / 2, r, M.panel, t, { rx: Math.PI / 2 })); }
