// Builds the island height field. Identical on client and server; heights are rounded to 1 cm so that
// tiny floating-point differences between JavaScript engines cannot desynchronise physics.
import { fbm, ridged, noise2, smooth, clamp, lerp, polyDist } from '../math.js';
import { HALF, CELL, GRID, SITES, RIVER, LAKES, ROADS } from './islandLayout.js';

const S = GRID + 1;

function coastRadius(a) {
  return 402 + 22 * Math.sin(a * 2 + 0.6) + 15 * Math.sin(a * 3 - 1.1) + 11 * Math.sin(a * 5 + 2) + 6 * Math.sin(a * 9);
}
function baseHeight(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), edge = coastRadius(a) + (fbm(x / 38, z / 38, 3, 5) - 0.5) * 34 - r;
  // cliffs on the north-west coast, gentle beaches elsewhere
  const cliff = smooth(0.35, 0.9, Math.cos(a + 2.35)), width = lerp(104, 24, cliff);
  const mask = smooth(-34, width, edge);
  let h = 7.5 + (fbm(x / 150, z / 150, 4, 1) - 0.4) * 24 + (fbm(x / 34, z / 34, 3, 2) - 0.5) * 3;
  const md = Math.hypot((x + 225) / 1.15, z + 232);
  const m = smooth(185, 12, md);
  h += m * 62 + m * smooth(0.02, 0.4, m) * (ridged(x / 92, z / 92, 5, 9) - 0.35) * 78;
  h += smooth(78, 6, Math.hypot(x - 150, z - 48)) * 29;              // Hawk Hill
  h += smooth(70, 0, Math.hypot(x + 20, z - 150)) * 9;               // rolling grassland
  h += smooth(80, 0, Math.hypot(x - 60, z + 330)) * 14;              // northern headland
  const land = Math.max(h, 1.6);
  const under = -9 + 3 * noise2(x / 40, z / 40, 7);
  return mask < 0.42 ? lerp(under, 0.35, mask / 0.42) : lerp(0.35, land, smooth(0.42, 1, mask) ** 1.5);
}
/** Signed distance outside a site's rectangle. */
const rectDist = (s, x, z) => Math.hypot(Math.max(Math.abs(x - s.x) - s.w / 2, 0), Math.max(Math.abs(z - s.z) - s.d / 2, 0));

export function buildIslandTerrain() {
  const H = new Float32Array(S * S);
  const at = (x, z) => sampleGrid(H, x, z);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) H[j * S + i] = baseHeight(i * CELL - HALF, j * CELL - HALF);

  for (const s of SITES) {
    const blend = s.id === 'hill' || s.id === 'peak' ? 16 : 46;
    forRect(s.x, s.z, s.w / 2 + blend, s.d / 2 + blend, (k, x, z) => { H[k] = lerp(s.h, H[k], smooth(1.5, blend, rectDist(s, x, z) + (noise2(x / 17, z / 17, 4) - 0.5) * 14 * smooth(0, 12, rectDist(s, x, z)))); });
  }
  // Roads: smooth the height along the line, then blend the terrain towards it
  for (const r of ROADS) {
    let h = r.pts.map(([x, z]) => at(x, z));
    for (let n = 0; n < 14; n++) h = h.map((v, i) => (i === 0 || i === h.length - 1 ? v : (h[i - 1] + v * 2 + h[i + 1]) / 4));
    r.h = h.map((v) => Math.max(v, 2.4));
  }
  for (const r of ROADS) {
    const xs = r.pts.map((p) => p[0]), zs = r.pts.map((p) => p[1]), m = r.w / 2 + 14;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    forRect((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + m, (z1 - z0) / 2 + m, (k, x, z) => {
      const p = polyDist(r.pts, x, z);
      if (p.d > m || SITES.some((s) => rectDist(s, x, z) < 1)) return;
      H[k] = lerp(lerp(r.h[p.i], r.h[Math.min(p.i + 1, r.h.length - 1)], p.t), H[k], smooth(r.w / 2 + 0.8, m, p.d));
    });
  }
  for (const l of LAKES) forRect(l.x, l.z, l.r + 26, l.r + 26, (k, x, z) => {
    const d = Math.hypot(x - l.x, z - l.z) + (noise2(x / 9, z / 9, 3) - 0.5) * 7;
    const bowl = l.level - 3.2 * smooth(l.r, l.r * 0.35, d), rim = Math.max(H[k], l.level + 0.7);
    H[k] = d < l.r ? bowl : lerp(l.level, rim, smooth(l.r, l.r + 15, d));
  });
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF;
    if (x < -90 || x > 160 || z < -62) continue;
    const p = polyDist(RIVER.pts, x, z), w = RIVER.half + (noise2(x / 14, z / 14, 8) - 0.5) * 4;
    if (p.d < w + 15) { const k = j * S + i; H[k] = Math.min(H[k], lerp(-2.7, Math.max(H[k], 1), smooth(w * 0.55, w + 15, p.d))); }
  }
  // Bunker pit: a sunken floor that the bunker's roof and earth mound cover
  const b = SITES.find((s) => s.id === 'bunker');
  forRect(b.x, b.z, 15, 11.3, (k) => { H[k] = b.h - 5.4; });
  forRect(b.x - 10, b.z, 2.6, 15.1, (k) => { H[k] = b.h - 5.4; });   // trenches for the two entrance stairs
  for (let k = 0; k < H.length; k++) H[k] = Math.round(H[k] * 100) / 100;
  return H;

  function forRect(cx, cz, hx, hz, fn) {
    const i0 = clamp(Math.ceil((cx - hx + HALF) / CELL), 0, GRID), i1 = clamp(Math.floor((cx + hx + HALF) / CELL), 0, GRID);
    const j0 = clamp(Math.ceil((cz - hz + HALF) / CELL), 0, GRID), j1 = clamp(Math.floor((cz + hz + HALF) / CELL), 0, GRID);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * S + i, i * CELL - HALF, j * CELL - HALF);
  }
}

/** Height on the exact triangle that the mesh and the physics height field use. */
export function sampleGrid(H, x, z, half = HALF, cell = CELL) {
  const n = Math.round((half * 2) / cell), s = n + 1;
  const gx = clamp((x + half) / cell, 0, n - 1e-4), gz = clamp((z + half) / cell, 0, n - 1e-4), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * s + i;
  const a = H[k], b = H[k + 1], c = H[k + s], d = H[k + s + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export const islandWater = (x, z) => {
  for (const l of LAKES) if (l.level > 0 && Math.hypot(x - l.x, z - l.z) < l.r + 6) return l.level;
  return 0;
};
