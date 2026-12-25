// Assembles a complete map: terrain, buildings, props, loot points, spawns, ladders and navigation seeds.
// buildWorld('island') and buildWorld('arena') return the same structure on client and server.
import { Builder, VISIBLE } from './Builder.js';
import * as K from './buildings.js';
import { M } from './materials.js';
import { buildIslandTerrain, sampleGrid, islandWater } from './terrain.js';
import { HALF, CELL, SITES, RIVER, LAKES, ROADS, FOREST, PLACES, ARENAS } from './islandLayout.js';
import { PROPS } from './propData.js';
import { polyDist, noise2, fbm, smooth, clamp, hash2, resample } from '../math.js';

const cache = new Map();
export function buildWorld(id) { if (!cache.has(id)) cache.set(id, id === 'arena' ? buildArena() : buildIsland()); return cache.get(id); }

function finish(id, b, H, half, cell, water, extra) {
  const heightAt = (x, z) => sampleGrid(H, x, z, half, cell);
  return { id, H, half, cell, grid: Math.round((half * 2) / cell), heightAt, waterAt: water, parts: b.parts, props: b.props, ladders: b.ladders, loot: b.loot, nodes: b.nodes, entities: b.entities, spawns: b.spawns, vehicles: b.vehicles, lights: b.lights, signs: b.signs, footprints: b.footprints, covers: b.covers, roads: [], lakes: [], sites: [], places: [], ...extra };
}

function buildIsland() {
  const H = buildIslandTerrain(), b = new Builder(2024), hAt = (x, z) => sampleGrid(H, x, z);
  const site = Object.fromEntries(SITES.map((s) => [s.id, s]));
  const inSite = (id, fn) => { const s = site[id]; b.at(s.x, s.h, s.z, 0, fn); };
  const fenceLine = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3), yaw = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.prop('fence', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, yaw, L / n / 3); } };

  inSite('base', () => {
    b.at(-8, 0, -22, 0, () => K.headquarters(b));
    for (const [x, z, y] of [[38, -30, 0], [38, -14, 0], [-46, -30, 0]]) b.at(x, 0, z, y, () => K.barracks(b));
    b.at(-44, 0, 8, Math.PI / 2, () => K.warehouse(b, { w: 26, d: 16, h: 6.4, tint: 0x8a9a7c, roof: 0x8f9a88, sign: 'MOTOR POOL', signBg: '#39452f' }));
    b.at(46, 0, 14, 0, () => K.warehouse(b, { w: 24, d: 15, h: 6, tint: 0x9aa48e, sign: 'ARMORY', signBg: '#39452f' }));
    for (const [x, z, r] of [[-64, -42, 0.7], [64, -42, -0.7], [-64, 42, 2.4], [64, 42, -2.4], [12, 40, 3.1]]) b.at(x, 0, z, r + Math.PI, () => K.watchtower(b, 7));
    fenceLine(-68, 46, -8, 46); fenceLine(8, 46, 68, 46); fenceLine(68, 46, 68, 22); fenceLine(68, 6, 68, -46); fenceLine(68, -46, 8, -46); fenceLine(-8, -46, -68, -46); fenceLine(-68, -46, -68, 2); fenceLine(-68, 16, -68, 46);
    for (const [x, z, y] of [[-6, 38, 0.1], [6, 38, -0.1], [-3, 34, 0], [20, 6, 1.5], [-20, 4, 1.4], [10, 20, 0.3], [-12, 24, -0.2]]) b.prop('jersey', x, 0, z, y);
    for (const [x, z, y] of [[-8, 43, 0.4], [8, 43, -0.4], [0, 2, 0], [2.3, 2, 0], [22, 26, 1.2], [-24, 30, 0.8], [-18, -8, 1.57], [20, -8, 1.57], [0, 14, 0.1]]) { b.prop('sandbags', x, 0, z, y); b.cover(x, 0, z - 1.1); }
    b.prop('tank', 14, 0, 28, 0.6, 1, 0x6f7a55); b.prop('tank', -18, 0, 14, 2.4, 1, 0x7d7a58); b.prop('heli', 24, 0, -44 + 30, 0.9, 1, 0x64704f); b.prop('wreckTruck', -22, 0, 38, 1.7, 1, 0x6d7552); b.prop('flag', 4, 0, -8, 0);
    for (const [x, z] of [[-14, 10], [16, 14], [30, 34], [-34, 36], [56, 0]]) K.crateStack(b, x, z, 3, x);
    for (const x of [-30, -10, 12, 32]) b.prop('streetlight', x, 0, 32, x > 0 ? 0 : Math.PI);
    b.vehicle(-24, 0, 22, 0.3, 'jeep'); b.vehicle(28, 0, 24, 1.2, 'pickup'); b.sign(-11, 2, 46.3, 0, 4, 1.2, 'RESTRICTED AREA', '#ffd34d', '#7d2a20');
    for (const [x, z, t] of [[-50, 38, 0], [-30, 40, 0], [-60, 20, 0], [-58, -8, 0], [54, -38 + 78, 1], [36, 40, 1], [60, 30, 1], [58, -4, 1]]) b.spawn(x, 0, z, t);
    for (const [x, z, t] of [[26, 0, 2], [-26, 16, 2], [0, 26, 2], [18, 36, 1], [-6, -40, 1], [56, -20, 1]]) b.lootAt(x, 0, z, t);
  });

  inSite('airport', () => {
    // runway and apron are painted into the terrain; markings are thin decals
    for (let z = -140; z <= 140; z += 14) b.trim(24, 0.05, z, 0.8, 0.02, 7, M.plaster, 0xf4f1e6, { f: VISIBLE });
    for (const e of [-1, 1]) for (let i = -4; i <= 4; i++) if (i) b.trim(24 + i * 2.5, 0.05, e * 152, 1.3, 0.02, 12, M.plaster, 0xf4f1e6, { f: VISIBLE });
    b.at(-28, 0, -96, Math.PI / 2, () => K.hangar(b, { tint: 0x9fb3a8, sign: 'HANGAR 1' })); b.at(-28, 0, -62, Math.PI / 2, () => K.hangar(b, { tint: 0xb4a892, sign: 'HANGAR 2' }));
    b.at(-32, 0, 10, Math.PI / 2, () => K.controlTower(b));
    b.at(-30, 0, 46, Math.PI / 2, () => K.house(b, { w: 22, d: 11, floors: 2, flat: true, tint: 0xe9e2cd, sign: 'KESTREL AIRFIELD', signBg: '#27506b' }));
    b.at(-34, 0, 96, Math.PI / 2, () => K.warehouse(b, { w: 28, d: 17, h: 6.6, tint: 0xc27a4a, sign: 'AIR CARGO' }));
    b.prop('plane', 2, 0, 58, -Math.PI / 2 - 0.25, 1, 0xdfe3df); b.prop('plane', 22, 0, -84, 0.35, 0.8, 0xb7c0a8); b.prop('heli', 0, 0, -20, 2, 1, 0xb5563a); b.prop('heli', 4, 0, 118, 0.6, 1, 0x64704f);
    for (const [x, z, y] of [[-8, 26, 0], [-8, -30, 1.4], [8, 6, 0.4], [40, -20, 1.2], [38, 60, 0.3], [6, -60, 0], [10, 90, 1], [36, -110, 1.5], [36, 120, 1.4], [14, 30, 0.9]]) { b.prop(b.pick(['jersey', 'sandbags']), x, 0, z, y); b.cover(x, 0, z + 1.2); }
    for (const [x, z] of [[-6, -44], [-10, 72], [44, 10], [12, -110], [40, 90], [-14, 128]]) K.crateStack(b, x, z, 3, z);
    for (let z = -150; z <= 150; z += 30) for (const x of [9, 39]) b.cyl(x, 0, z, 0.09, 0.3, M.panel, 0xffcf5a, { f: VISIBLE });
    for (const [x, z] of [[-12, -34], [-12, 30], [-12, 78], [-12, 130]]) b.prop('streetlight', x, 0, z, 0);
    for (const [x, z, y, t] of [[-8, 140, 1.4, 0x2f6f8f], [-8, 144, 1.5, 0xb5452e], [-14, -128, 0.2, 0x3f7d4f]]) K.container(b, x, 0, z, y, { t, open: z > 0 ? 0 : 1 });
    b.at(46, 0, -140, -1.6, () => K.watchtower(b, 8)); b.at(46, 0, 145, -1.6, () => K.watchtower(b, 8));
    b.vehicle(-12, 0, 0, 0, 'jeep'); b.vehicle(-10, 0, 110, 1.5, 'buggy'); b.vehicle(12, 0, -40, 3, 'motorcycle');
    for (const [x, z, t] of [[-4, -10, 1], [26, 30, 1], [20, -60, 1], [4, 78, 2], [30, 110, 1], [44, -60, 1]]) b.lootAt(x, 0, z, t);
    for (const [x, z] of [[-10, -46], [44, 40], [10, 130]]) b.spawn(x, 0, z);
  });

  inSite('town', () => {
    const H1 = [
      [-50, -44, 0, { floors: 2, flat: false }], [-32, -46, 0, { floors: 1, w: 11, flat: false }], [-14, -45, 0, { floors: 2, flat: true, tint: 0x6fb7b4 }],
      [-52, -18, Math.PI / 2, { floors: 2, flat: false, tint: 0xf3ead6 }], [-52, 22, Math.PI / 2, { floors: 2, flat: true, tint: 0xe6c77a }], [-50, 46, Math.PI, { floors: 1, flat: false }],
      [-30, 47, Math.PI, { floors: 2, flat: true, brick: true }], [18, 48, Math.PI, { floors: 2, flat: false, tint: 0xa9c3d9 }], [38, 48, Math.PI, { floors: 1, flat: false }], [54, 42, -Math.PI / 2, { floors: 2, flat: true }],
      [54, 18, -Math.PI / 2, { floors: 2, flat: false, tint: 0xdfa58f }], [54, -22, -Math.PI / 2, { floors: 1, flat: false }], [40, -46, 0, { floors: 2, flat: true, tint: 0xf0d9b0 }], [20, -46, 0, { floors: 2, flat: false, brick: true }],
      [-26, -18, 0, { w: 14, d: 10, floors: 2, flat: true, shop: 0xd85a30, tint: 0x5fb3b0, sign: 'CAFE PALMERA', signBg: '#1f5c5c' }], [24, -20, 0, { w: 14, d: 10, floors: 2, flat: true, shop: 0x2f7f8c, tint: 0xf0d3a0, sign: 'GENERAL STORE' }],
      [-24, 22, Math.PI, { w: 14, d: 10, floors: 2, flat: false, shop: 0x4f7d45, tint: 0xe9b79c, sign: 'PHARMACY', signBg: '#2f6b45' }], [25, 23, Math.PI, { w: 13, d: 9.5, floors: 2, flat: true, shop: 0xc98a2b, tint: 0xb9cfa5, sign: 'MECHANIC', signBg: '#5a4a2a' }],
    ];
    for (const [x, z, y, o] of H1) b.at(x, 0, z, y, () => K.house(b, o));
    for (const [x, z, t] of [[-5, 12, 0xe2602f], [5, -8, 0xd9482b], [-7, -9, 0xe58a2f]]) b.at(x, 0, z, x, () => K.canopy(b, 3.3, t));
    // plaza fountain
    b.cyl(6, 0, 12, 2.6, 0.55, M.stone, 0xffffff); b.cyl(6, 0.5, 12, 2.3, 0.08, M.window, 0x8fd0dc); b.cyl(6, 0.4, 12, 0.5, 1.7, M.stone, 0xffffff, { top: 0.32 }); b.cyl(6, 2, 12, 1.1, 0.25, M.stone, 0xffffff, { top: 1.25 });
    for (const [x, z, y] of [[-38, 4, 0.1], [12, 3, 1.7], [40, 3, 1.5], [3, 34, 0.2], [-10, 40, 0.1], [2, -34, 3.2]]) b.prop('wreck', x, 0, z, y, 1, b.pick([0x7f8f86, 0xa5573a, 0xc9b98f, 0x4d6a78]));
    for (const [x, z, y] of [[-14, 6, 1.5], [14, -4, 1.4], [-2, 26, 0], [3, -26, 0], [34, 8, 1.2], [-36, -4, 1.4], [38, -8, 1.5], [-6, -36, 0.2]]) { b.prop('sandbags', x, 0, z, y); b.cover(x, 0, z); }
    for (const [x, z] of [[-40, 34], [40, -34], [-38, -34], [40, 32], [10, 38]]) { K.crateStack(b, x, z, 3, z); b.prop('dumpster', x + 4, 0, z, x, 1, 0x4f7a5c); }
    for (const [x, z] of [[-14, -4], [12, 9], [-40, 10], [40, -4], [1.5, -40], [1.5, 42]]) b.prop('streetlight', x, 0, z, x);
    for (const [x, z] of [[-10, 18], [12, -13], [-11, -14], [0, 5], [11, 18], [-60, 4], [60, 2], [-2, 56], [30, 36]]) b.prop('palm', x, 0, z, x, b.range(0.85, 1.15));
    for (let i = 0; i < 26; i++) { const x = b.range(-62, 62), z = b.range(-56, 56); if (Math.abs(x) > 6 && Math.abs(z - 4) > 5 && !b.footprints.some((f) => inFoot(f, b.o.x + x, b.o.z + z, 1.2))) b.prop('bush', x, 0, z, x, b.range(0.7, 1.2)); }
    b.vehicle(16, 0, 8, 1.6, 'buggy'); b.vehicle(-30, 0, 6, -1.6, 'pickup'); b.vehicle(0, 0, 46, 0, 'motorcycle');
    b.entity('barrel', -16, 0.45, 13, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' }); b.entity('barrel', 32, 0.45, -12, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' });
    for (const [x, z, t] of [[-62, -52, 0], [-60, -30, 0], [-62, 36, 0], [-62, 6, 0], [-40, -54, 0], [62, 52, 1], [62, 30, 1], [62, -8, 1], [62, -44, 1], [46, 55, 1]]) b.spawn(x, 0, z, t);
    for (const [x, z, t] of [[0, 20, 1], [-14, 30, 1], [30, 0, 1], [-34, -8, 1], [12, -34, 2]]) b.lootAt(x, 0, z, t);
  });

  inSite('factory', () => {
    b.at(-8, 0, -14, 0, () => { K.warehouse(b, { w: 40, d: 24, h: 8, saw: true, tint: 0xa87355, sign: 'KESTREL IRONWORKS', signBg: '#5b2e22' }); for (const [x, z] of [[4, -6], [9, -6], [14, 2], [4, 3]]) b.prop('machine', x, 0, z, 0, 1, 0x5e8a80); K.pipe(b, -4, 5.6, -8, 18, -8, 0.3); K.pipe(b, 0, 5, 10.5, 18, 10.5, 0.22, 0x6d8d86); });
    b.at(28, 0, -34, 0, () => K.chimney(b)); b.at(36, 0, -28, 0, () => K.chimney(b));
    for (const [x, z, h] of [[30, 8, 10], [36.5, 8, 10], [33, 14, 7]]) b.at(x, 0, z, 0, () => K.silo(b, 2.8, h, 0xc3b8a4)); K.pipe(b, 18, 4.5, -8, 30, 8, 0.28);
    b.at(-28, 0, 24, 0, () => K.house(b, { w: 16, d: 10, floors: 2, flat: true, brick: true, sign: 'OFFICE' }));
    for (const [x, z, y, o] of [[6, 20, 0, { open: 2 }], [6, 24, 0, {}], [-2, 32, 1.57, {}], [20, 30, 0.4, { open: 1 }], [40, -4, 1.57, {}], [-40, -8, 1.57, {}]]) K.container(b, x, 0, z, y, o);
    b.on(20, 0, 22, 1.4, 3.2, 9, M.rust, 0xd8c8b8); K.stairs(b, 17.4, 0, 27, 1.6, 5, 3.2, 0, M.panel, 0x8c9692); b.box(18.4, 3.1, 21, 3.4, 0.2, 2.6, M.panel, 0x8c9692);
    for (const [x, z] of [[12, 8], [-14, 12], [40, 24], [-38, 8], [-6, 38]]) K.crateStack(b, x, z, 4, x);
    for (const [x, z] of [[16, 6], [17, 7], [-20, 6], [24, -10], [38, 18]]) b.entity('barrel', x, 0.45, z, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' });
    for (const [x, z, y] of [[-20, 36, 0.2], [32, 34, 1.3], [-42, 26, 1.2]]) b.prop('wreckTruck', x, 0, z, y, 1, 0x9a6a45);
    for (const [x, z, y] of [[0, 14, 0], [14, 14, 0.4], [-12, 18, 0.2], [28, 24, 1.5], [-34, 14, 1.4]]) { b.prop('jersey', x, 0, z, y); b.cover(x, 0, z + 1); }
    b.vehicle(10, 0, 34, 1.2, 'pickup'); for (const [x, z, t] of [[-44, 38, 0], [-44, 4, 0], [-30, 38, 0], [-44, -30, 0], [44, 38, 1], [44, -16, 1], [44, 16, 1], [20, -38, 1]]) b.spawn(x, 0, z, t); for (const [x, z, t] of [[26, 0, 1], [-20, 8, 1], [2, 28, 2], [36, 30, 1]]) b.lootAt(x, 0, z, t);
  });

  inSite('warehouse', () => {
    b.at(-18, 0, -14, 0, () => K.warehouse(b, { w: 30, d: 18, tint: 0x5f8f9a, sign: 'DEPOT A' })); b.at(24, 0, 12, Math.PI, () => K.warehouse(b, { w: 28, d: 17, tint: 0xc49a4a, sign: 'DEPOT B', signBg: '#6b4a1f' })); b.at(-26, 0, 20, Math.PI, () => K.barracks(b, { tint: 0xc9a582 }));
    for (const [x, z, y] of [[6, -4, 0.3], [22, -16, 1.4], [30, -20, 0], [36, -8, 0.5]]) K.container(b, x, 0, z, y, { open: x === 22 ? 2 : 0 });
    for (const [x, z] of [[4, 6], [-2, 2], [14, -22], [40, 26]]) K.crateStack(b, x, z, 3, x); b.prop('wreckTruck', 2, 0, 24, 0.5, 1, 0x8f5a3f); b.vehicle(8, 0, 14, 0, 'jeep'); for (const [x, z] of [[-40, 6], [40, -2]]) b.prop('streetlight', x, 0, z, x);
    b.entity('barrel', 10, 0.45, 0, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' }); b.lootAt(12, 0, -10, 1); b.lootAt(0, 0, 12, 1); b.spawn(0, 0, 28); b.spawn(42, 0, -26);
  });

  inSite('yard', () => {
    b.at(8, 0, 4, Math.PI / 2, () => K.crane(b));
    const rows = [[-44, -26], [-34, -26], [-24, -26], [-44, -20], [-24, -20], [-40, -4], [-33, -4], [-40, 1.5], [-26, 1.5], [-44, 16], [-37, 16], [-28, 18], [-44, 24], [-30, 25], [26, -26], [34, -26], [42, -26], [26, -20], [42, -20], [30, -6], [38, -6], [30, 0], [44, 2], [26, 14], [33, 14], [42, 16], [30, 22], [38, 24], [-12, -28], [-4, -28], [-10, 28], [2, 28], [-14, 12], [-14, -10], [20, -10], [20, 8]];
    rows.forEach(([x, z], i) => { const yaw = i % 5 === 3 ? Math.PI / 2 : 0, open = i % 4 === 1 ? (i % 8 === 1 ? 2 : 1) : 0; K.container(b, x, 0, z, yaw, { open }); if (!open && i % 3 !== 2) { K.container(b, x + (i % 2) * 0.5, 2.62, z, yaw + (i % 7 === 0 ? 0.08 : 0)); if (i % 9 === 0) K.container(b, x, 5.24, z, yaw); else { b.lootAt(x, 5.24, z, 2); b.node(x, 5.3, z, 'in'); } } });
    b.at(-4, 0, -12, 0, () => K.house(b, { w: 11, d: 8, floors: 2, flat: true, tint: 0xd9d2bd, sign: 'PORT AUTHORITY', signBg: '#27506b' }));
    b.on(0, -5, 41, 118, 5.4, 5, M.concrete, 0xcfcabb); for (let x = -54; x <= 54; x += 12) b.cyl(x, 0.4, 42.4, 0.25, 0.6, M.rust, 0xffffff);
    for (const [x, z] of [[-8, 2], [16, 18], [16, -18], [-20, 8], [34, 8]]) K.crateStack(b, x, z, 3, z); for (const [x, z] of [[-18, 0], [22, 0], [0, 20], [-34, 9]]) b.entity('barrel', x, 0.45, z, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' });
    for (const [x, z, y] of [[-20, 32, 0.1], [14, 33, -0.1], [36, 33, 0]]) b.prop('sandbags', x, 0, z, y); b.at(-54, 0, 34, 2.5, () => K.watchtower(b, 7)); b.at(54, 0, -34, -0.6, () => K.watchtower(b, 7));
    b.vehicle(-18, 0, -34, 1.5, 'pickup'); for (const [x, z] of [[-20, -15], [16, 26], [-50, 8], [50, -10]]) b.prop('streetlight', x, 0, z, x);
    for (const [x, z, t] of [[-54, -30, 0], [-54, -8, 0], [-54, 12, 0], [-52, 28, 0], [-36, 34, 0], [54, 30, 1], [54, 8, 1], [54, -14, 1], [50, -33, 1], [40, 34, 1]]) b.spawn(x, 0, z, t); for (const [x, z, t] of [[0, 8, 2], [-20, 20, 1], [24, 30, 1], [36, -13, 1]]) b.lootAt(x, 0, z, t);
  });

  inSite('training', () => {
    const T = { m: M.planks, t: 0xd0b386 };
    b.at(18, 0, -10, 0, () => { // roofless shoot house
      K.shell(b, 24, 18, 0, 2.7, { f: [{ kind: 'door', at: -8, w: 1.6 }, { kind: 'win', at: 5, w: 1.6 }], b: [{ kind: 'door', at: 7, w: 1.6 }], l: [{ kind: 'win', at: 0, w: 2 }], r: [{ kind: 'door', at: 3, w: 1.6 }] }, T, T, 0.18);
      K.wall(b, -4, 9, -4, -9, 0, 2.7, [{ kind: 'gap', at: 4, w: 1.5 }, { kind: 'gap', at: 14, w: 1.5 }], T, T, 0.18); K.wall(b, 4, 9, 4, -9, 0, 2.7, [{ kind: 'gap', at: 9, w: 1.5 }], T, T, 0.18); K.wall(b, -4, 0, 4, 0, 0, 2.7, [{ kind: 'gap', at: 2, w: 1.4 }], T, T, 0.18); K.wall(b, 4, -2, 12, -2, 0, 2.7, [{ kind: 'gap', at: 5, w: 1.4 }], T, T, 0.18);
      for (const [x, z] of [[-8, 5], [-8, -5], [0, 5], [0, -5], [8, 4], [8, -5]]) { b.node(x, 0.1, z, 'in'); b.lootAt(x + 1, 0, z, 1); b.prop('target', x - 1.5, 0, z, b.range(0, 6)); } b.node(-8, 0.1, 11, 'door'); b.node(7, 0.1, -11, 'door');
    });
    for (let i = 0; i < 6; i++) { b.prop('target', -34 + i * 4, 0, -32, 0); b.on(-34 + i * 4, 0, -2, 3, 0.9, 0.15, M.planks, 0xc2a679); } for (let i = 0; i < 5; i++) b.on(-30 + i * 5, 0, 14, 3.4, 0.7 + i * 0.35, 0.25, M.planks, 0xb99a6a);
    for (let i = 0; i < 5; i++) b.prop('tires', -32 + i * 1, 0, 24 + (i % 2), 0); b.on(-6, 0, 26, 0.4, 2.8, 8, M.brick, 0xffffff); K.stairs(b, 4, 0, 32, 2, 5, 3, 0, M.planks, 0xd0b386); b.on(4, 0, 24.5, 4, 3, 5, M.planks, 0xb99a6a);
    b.at(38, 0, 30, -2.2, () => K.watchtower(b, 7)); b.at(34, 0, 16, 0, () => K.canopy(b, 3.4, 0x6d7a4f)); for (const [x, z, y] of [[-14, 6, 0.2], [-22, 8, 1.4], [16, 14, 0.2], [24, 26, 0.7], [-36, 14, 1.5]]) { b.prop('sandbags', x, 0, z, y); b.cover(x, 0, z + 1); }
    K.crateStack(b, 12, 24, 3, 0); K.crateStack(b, -38, -14, 3, 1); b.vehicle(-14, 0, 32, 1.4, 'buggy'); b.lootAt(-20, 0, 0, 1); b.lootAt(4, 3, 24, 2); b.spawn(-38, 0, 30); b.spawn(36, 0, -32); b.sign(-20, 2.6, 34, 0, 5, 1, 'BOOT CAMP', '#f3ead2', '#3c4a2f'); b.on(-22.2, 0, 33.9, 0.14, 3, 0.14, M.planks, 0xa58a63); b.on(-17.8, 0, 33.9, 0.14, 3, 0.14, M.planks, 0xa58a63);
  });
  inSite('bunker', () => { K.bunker(b); b.spawn(16, 0, 18); b.prop('wreckTruck', 18, 0, 6, 0.4, 1, 0x6d7552); });
  inSite('fort', () => { K.fort(b); b.spawn(0, 0, 27); b.vehicle(12, 0, 29, 1.6, 'motorcycle'); for (const [x, z] of [[-14, 27], [16, 27], [33, 10], [-33, -8]]) b.prop('palm', x, 0, z, x); });
  inSite('hill', () => { K.observationPost(b); b.prop('sandbags', -6, 0, 6, 0.4); b.prop('sandbags', 5, 0, 6.6, -0.3); b.prop('flag', -7, 0, -5); b.vehicle(7, 0, -7, 0.4, 'motorcycle'); });
  inSite('peak', () => { b.at(-5, 0, 3, Math.PI * 0.75, () => K.observationPost(b)); b.at(4, 0, -6, 0, () => K.radarDish(b)); b.spawn(8, 0, 8); });

  // bridges wherever a road crosses the river
  const bridges = [];
  ROADS.forEach((r, ri) => {
    let best = null; r.pts.forEach((p, i) => { const q = polyDist(RIVER.pts, p[0], p[1]); if (q.d < 6 && (!best || q.d < best.d)) best = { d: q.d, i }; });
    if (!best) return;
    const i = best.i, a = r.pts[Math.max(0, i - 4)], c = r.pts[Math.min(r.pts.length - 1, i + 4)], yaw = Math.atan2(c[0] - a[0], c[1] - a[1]), h = Math.max(r.h[i], 4), p = r.pts[i];
    let L0 = 14, L1 = 14; while (L0 < 40 && hAt(p[0] - Math.sin(yaw) * L0, p[1] - Math.cos(yaw) * L0) < h - 0.12) L0++; while (L1 < 40 && hAt(p[0] + Math.sin(yaw) * L1, p[1] + Math.cos(yaw) * L1) < h - 0.12) L1++;
    const mid = (L1 - L0) / 2, L = L0 + L1 + 5, x = p[0] + Math.sin(yaw) * mid, z = p[1] + Math.cos(yaw) * mid; bridges.push({ x, z, yaw, L, y: h + 0.04 });
    b.at(x, h + 0.04, z, yaw, () => { K.bridge(b, L, 8.6, ri === 2 ? 1 : 0); for (const e of [-1, 1]) b.box(0, -0.75, e * (L / 2 + 3.6), 8.4, 0.5, 8, M.asphalt, 0xffffff, { rx: e * 0.17 }); b.prop('wreck', 1.6, 0, 4, 0.5, 1, 0x8f5a3f); b.prop('sandbags', -2, 0, -5, 0.1); b.lootAt(-2, 0, 2, 1); });
  });
  const nearRoad = (x, z, m) => ROADS.some((r) => polyDist(r.pts, x, z).d < r.w / 2 + m);
  // roadside furniture
  ROADS.forEach((r) => { if (r.kind !== 'asphalt') return; for (let i = 6; i < r.pts.length - 4; i += 8) { const [x, z] = r.pts[i], [nx, nz] = r.pts[i + 1], a = Math.atan2(nx - x, nz - z), s = i % 16 ? 1 : -1, px = x + Math.cos(a) * s * 5, pz = z - Math.sin(a) * s * 5, y = hAt(px, pz); if (y < 2 || bridges.some((q) => Math.hypot(q.x - px, q.z - pz) < 26) || SITES.some((q) => Math.abs(px - q.x) < q.w / 2 + 2 && Math.abs(pz - q.z) < q.d / 2 + 2)) continue; b.prop('streetlight', px, y - 0.05, pz, a + (s > 0 ? Math.PI : 0)); if (i % 24 === 6) { b.prop('wreck', x, hAt(x, z), z, a + 0.7, 1, b.pick([0x7f8f86, 0xa5573a, 0x4d6a78])); b.lootAt(x + 2.5, hAt(x + 2.5, z), z, 1); } } });

  // beach dressing
  for (let i = 0; i < 90; i++) { const a = b.range(0, Math.PI * 2); let r = 470; while (r > 240 && hAt(Math.cos(a) * r, Math.sin(a) * r) < 0.9) r -= 2; const x = Math.cos(a) * r, z = Math.sin(a) * r, y = hAt(x, z); if (y > 2.6 || SITES.some((s) => Math.abs(x - s.x) < s.w / 2 + 6 && Math.abs(z - s.z) < s.d / 2 + 8)) continue; if (i % 9 === 0) { b.prop('boat', x, y - 0.1, z, a, 1, b.pick([0x3b7f8f, 0xc2573a, 0xe5d9b8])); b.lootAt(Math.cos(a) * (r - 3), hAt(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3)), Math.sin(a) * (r - 3), 2); } else if (i % 9 === 3) b.prop('umbrella', x * 0.985, hAt(x * 0.985, z * 0.985), z * 0.985, a, 1, b.pick([0xe2602f, 0x2f9aa0, 0xf0c24a])); if (i % 5 === 0) b.spawn(x * 0.97, hAt(x * 0.97, z * 0.97), z * 0.97); }

  // vegetation and rocks: jittered grid, density from biome noise
  const step = 6.2;
  for (let gz = -HALF + 20; gz < HALF - 20; gz += step) for (let gx = -HALF + 20; gx < HALF - 20; gx += step) {
    const i = Math.round(gx * 10), j = Math.round(gz * 10), x = gx + hash2(i, j, 1) * step, z = gz + hash2(i, j, 2) * step, y = hAt(x, z);
    if (y < 1.3) { if (y > -2.2 && hash2(i, j, 9) > 0.94 && polyDist(RIVER.pts, x, z).d > 22) b.prop(hash2(i, j, 3) > 0.5 ? 'rockA' : 'rockB', x, y - 0.3, z, hash2(i, j, 4) * 6.3, 1 + hash2(i, j, 5) * 2.4, 0xb3a591); continue; }
    const slope = Math.hypot(hAt(x + 1.5, z) - y, hAt(x, z + 1.5) - y) / 1.5, q = hash2(i, j, 3), s = 0.8 + hash2(i, j, 5) * 0.55, yaw = hash2(i, j, 4) * 6.283;
    if (SITES.some((t) => Math.abs(x - t.x) < t.w / 2 + 3 && Math.abs(z - t.z) < t.d / 2 + 3) || nearRoad(x, z, 2.4) || bridges.some((t) => Math.hypot(t.x - x, t.z - z) < t.L / 2 + 5)) continue;
    if (y < islandWater(x, z) + 0.5) continue;
    const forest = smooth(FOREST.r, FOREST.r * 0.55, Math.hypot(x - FOREST.x, z - FOREST.z)), clump = fbm(x / 55, z / 55, 3, 77);
    if (slope > 0.75) { if (q > 0.86) b.prop(q > 0.93 ? 'rockA' : 'rockB', x, y - 0.35, z, yaw, s * (1 + hash2(i, j, 6) * 1.6), 0xc9bda6); continue; }
    if (y < 4.2 && y < 3.2 + clump * 2) { if (q > 0.9) b.prop('palm', x, y - 0.1, z, yaw, s); else if (q > 0.86) b.prop('fern', x, y, z, yaw, s); continue; }
    if (y > 34) { if (q > 0.88) b.prop('pine', x, y - 0.1, z, yaw, s); else if (q > 0.83) b.prop('rockA', x, y - 0.3, z, yaw, s * 1.3, 0xc9bda6); continue; }
    const dens = 0.05 + forest * 0.62 + smooth(0.52, 0.72, clump) * 0.34;
    if (q < dens) { const k = hash2(i, j, 7), pine = forest > 0.2 ? k < 0.55 : y > 20 ? k < 0.7 : k < 0.12; b.prop(pine ? 'pine' : k > 0.93 ? 'palm' : 'oak', x, y - 0.12, z, yaw, s * (forest > 0.3 ? 1.12 : 1)); }
    else if (q < dens + 0.09) b.prop('bush', x, y - 0.05, z, yaw, s); else if (q < dens + 0.13) b.prop('fern', x, y, z, yaw, s); else if (q > 0.984) b.prop(hash2(i, j, 8) > 0.5 ? 'rockA' : 'rockB', x, y - 0.3, z, yaw, s * 1.2, 0xc4b9a2);
  }
  // field loot so open country is worth crossing
  for (let i = 0; i < 130; i++) { const x = b.range(-360, 360), z = b.range(-360, 360), y = hAt(x, z); if (y > 1.5 && !SITES.some((s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2) && y > islandWater(x, z)) b.lootAt(x, y, z, 1); if (i % 4 === 0 && y > 2 && y < 40 && y > islandWater(x, z)) b.spawn(x, y, z); }

  return finish('island', b, H, HALF, CELL, islandWater, { roads: ROADS, lakes: LAKES, river: RIVER, sites: SITES, places: [...SITES.map((s) => ({ name: s.name, x: s.x, z: s.z })), ...PLACES], forest: FOREST, regions: ARENAS, bridges, name: 'Kestrel Island' });
}
function inFoot(f, x, z, m) { const c = Math.cos(f.yaw), s = Math.sin(f.yaw), dx = x - f.x, dz = z - f.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < f.w + m && Math.abs(lz) < f.d + m; }

/** Compact jetpack arena: a quarry foundry with stacked platforms and two bases. */
function buildArena() {
  const half = 90, cell = 2.5, n = (half * 2) / cell, s = n + 1, H = new Float32Array(s * s), b = new Builder(77), X = 52, Z = 36;
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
    const x = i * cell - half, z = j * cell - half, e = Math.max(Math.abs(x) - X, Math.abs(z) - Z), pool = Math.hypot(x / 1.5, z);
    let h = 3 + (fbm(x / 26, z / 26, 3, 4) - 0.5) * 1.6 + smooth(18, 50, Math.abs(x)) * 2.5;
    h = pool < 11 ? 3 - 4.2 * smooth(11, 6, pool) : h; if (e > -3) h += smooth(-3, 9, e) * (19 + 12 * noise2(x / 13, z / 13, 6)) + smooth(6, 34, e) * 10 * fbm(x / 20, z / 20, 3, 9);
    const fd = Math.max(0, Math.hypot(Math.max(0, Math.abs(Math.abs(x) - 44) - 8), Math.max(0, Math.abs(z) - 12))); h += (5.4 - h) * smooth(4, 0, fd); // level ground under both team bases
    H[j * s + i] = Math.round(h * 100) / 100;
  }
  const hAt = (x, z) => sampleGrid(H, x, z, half, cell), wood = { m: M.planks, t: 0xc7a878 }, met = { m: M.panel, t: 0x8fa39b };
  const plat = (x, y, z, w, d, m = M.panel, t = 0x9aa89f, legs = true) => {
    b.on(x, y - 0.3, z, w, 0.3, d, m, t); b.trim(x, y - 0.15, z + d / 2 + 0.03, w + 0.1, 0.36, 0.08, M.panel, 0xd9942f); b.trim(x, y - 0.15, z - d / 2 - 0.03, w + 0.1, 0.36, 0.08, M.panel, 0xd9942f); b.trim(x + w / 2 + 0.03, y - 0.15, z, 0.08, 0.36, d, M.panel, 0xd9942f); b.trim(x - w / 2 - 0.03, y - 0.15, z, 0.08, 0.36, d, M.panel, 0xd9942f);
    if (legs) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = x + sx * (w / 2 - 0.5), pz = z + sz * (d / 2 - 0.5), g = hAt(px, pz); b.on(px, g - 0.5, pz, 0.36, y - g + 0.3, 0.36, M.panel, 0x6b7672); }
    b.node(x, y + 0.1, z, 'jet'); b.lootAt(x, y, z, 2);
  };
  // central tower over the pool
  b.cyl(0, -2, 0, 3.4, 8, M.stone, 0xffffff, { top: 3 }); b.on(0, 6, 0, 12, 0.4, 9, M.concrete, 0xd3cfc0); b.lootAt(0, 6.4, 0, 3); b.node(0, 6.5, 0, 'jet');
  b.at(0, 6.4, 0, 0, () => { for (const [x, z] of [[-5, 0], [5, 0]]) b.on(x, 0, z, 0.5, 1.1, 5, M.concrete, 0xc8c4b5); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.on(sx * 3, 0, sz * 3, 0.4, 5, 0.4, M.panel, 0xb0573a); b.on(0, 5, 0, 8, 0.3, 8, M.panel, 0x8fa39b); b.node(0, 5.4, 0, 'jet'); b.lootAt(0, 5.3, 0, 3); });
  for (const e of [-1, 1]) b.box(e * 11, 6.1, 0, 10.5, 0.24, 2.4, M.planks, 0xc7a878);
  for (const e of [-1, 1]) {
    plat(e * 20, 6.2, 0, 8, 8); plat(e * 14, 9.5, 18, 9, 5); plat(e * 14, 9.5, -18, 9, 5); plat(e * 30, 11, -10, 7, 6); plat(e * 30, 11, 12, 7, 6); plat(e * 4, 13.5, e * 24, 8, 5);
    // team base
    b.at(e * 44, hAt(e * 44, 0) + 0.1, 0, e > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
      b.box(0, -1, 0, 20, 2, 13, M.concrete, 0xc4c0b2); K.shell(b, 18, 11, 0, 3.6, { f: [{ kind: 'gap', at: -5, w: 2.6, y1: 2.8 }, { kind: 'gap', at: 5, w: 2.6, y1: 2.8 }, { kind: 'gap', at: 0, w: 3, y0: 1.1, y1: 2.2 }], b: [], l: [{ kind: 'gap', at: 1, w: 2.4, y1: 2.8 }], r: [{ kind: 'gap', at: 1, w: 2.4, y1: 2.8 }] }, { m: M.brick, t: 0xffffff }, { m: M.plaster, t: e > 0 ? 0xd9a48f : 0x9fc0d2 }, 0.4);
      K.slab(b, 18.6, 11.6, 3.7, [-1.4, 1.4, -4.8, -2.2], M.concrete, 0xd3cfc0, 0.3); K.parapet(b, 18.6, 11.6, 3.7, 1, M.brick, 0xffffff, [{ side: 'f', at: 0, w: 3 }]); b.on(0, 0, -3.5, 1.6, 1.3, 1.6, M.planks, 0xc7a878);
      b.trim(0, 3.2, 5.9, 18.4, 0.5, 0.12, M.panel, e > 0 ? 0xd8452f : 0x2f7fd0); for (const x of [-6, 0, 6]) b.node(x, 0.1, 1, 'in'); b.node(-5, 0.1, 7, 'door'); b.node(5, 0.1, 7, 'door'); b.node(0, 3.8, 1, 'jet'); b.lootAt(-7, 0, -3, 2); b.lootAt(7, 0, -3, 2); b.lootAt(5, 3.7, 2, 2); b.light(0, 3, 0, e > 0 ? 0xff9a7a : 0x8fc8ff, 11);
      for (const x of [-7, -3.5, 3.5, 7]) b.spawn(x, 0, -1, e > 0 ? 1 : 0); for (const x of [-6, 6]) b.spawn(x, 3.75, 0, e > 0 ? 1 : 0);
    });
    for (const [x, z, y, o] of [[e * 26, 24, 0.3, { open: 2 }], [e * 28, -24, 1.4, {}], [e * 9, 28, 0, {}], [e * 12, -28, 0.2, { open: 2 }]]) K.container(b, x, hAt(x, z), z, y, o);
    for (const [x, z] of [[e * 18, 13], [e * 32, 2], [e * 20, -12], [e * 38, 20], [e * 38, -20]]) b.at(x, hAt(x, z) - 0.04, z, 0, () => { K.crateStack(b, 0, 0, 3, x); b.lootAt(1.8, 0, 1.4, 1); });
    for (const [x, z, y] of [[e * 14, 8, 1.2], [e * 26, -6, 1.5], [e * 33, 14, 1.4], [e * 22, 30, 0]]) { b.prop('sandbags', x, hAt(x, z) - 0.05, z, y); b.cover(x, hAt(x, z), z); }
    b.entity('barrel', e * 24, hAt(e * 24, 6) + 0.45, 6, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' }); b.entity('barrel', e * 10, hAt(e * 10, -22) + 0.45, -22, 0.6, 0.9, 0.6, { hp: 40, surf: 'metal' });
    b.ladder(e * 20, hAt(e * 20, 4.6) - 0.2, 4.25, 6.3 - hAt(e * 20, 4.6), 0);
    for (const [x, z] of [[e * 8, 30], [e * 34, -28], [e * 34, 28]]) b.spawn(x, hAt(x, z) + 0.1, z);
  }
  for (let i = 0; i < 260; i++) { const x = b.range(-86, 86), z = b.range(-84, 84), y = hAt(x, z), e = Math.max(Math.abs(x) - X, Math.abs(z) - Z), sl = Math.hypot(hAt(x + 1.5, z) - y, hAt(x, z + 1.5) - y); if (e > 8 && sl < 1.6) b.prop(b.pick(['pine', 'oak', 'palm', 'bush']), x, y - 0.2, z, x, b.range(0.8, 1.2)); else if (e < -2 && y > 2.6 && b.chance(0.35) && !b.footprints.length) b.prop(b.pick(['bush', 'fern', 'fern', 'rockA']), x, y - 0.1, z, x, b.range(0.4, 0.8), 0xc9bda6); else if (e > -1 && b.chance(0.5)) b.prop(b.pick(['rockA', 'rockB']), x, y - 0.4, z, x, b.range(1, 2.6), 0xc9bda6); }
  return finish('arena', b, H, half, cell, (x, z) => (Math.hypot(x / 1.5, z) < 13 ? 2.2 : -50), { sites: [], lakes: [{ x: 0, z: 0, r: 17, level: 2.2 }], places: [{ name: 'Blue Base', x: -44, z: 0 }, { name: 'Red Base', x: 44, z: 0 }], regions: {}, bounds: { x: X + 1, z: Z + 1, top: 26 }, name: 'Quarry Foundry' });
}
