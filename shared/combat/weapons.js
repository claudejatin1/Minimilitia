// Every weapon and attachment. Client prediction, the server, bots and the UI all read this one table.
// dmg per bullet, rpm, reload s, vel m/s, drop = gravity multiplier, range [full damage until, minimum from], min = damage share at long range,
// rec [vertical deg, horizontal deg, pattern sway], spr [hip, ads, moving extra, per-shot bloom] in degrees, ads s, mob = movement multiplier.
const W = (id, name, cls, o) => ({ id, name, cls, slot: 'primary', head: 2, limb: 0.8, pellets: 1, modes: ['auto'], muzzle: 1, sight: 1, magz: 1, grip: 0, stock: 0, drop: 1, min: 0.55, zoom: 1.25, shots: 0.0, ...o });
const LIST = [
  W('m416', 'M416', 'ar', { ammo: '556', dmg: 26, rpm: 700, reload: 2.1, mag: 30, vel: 880, range: [70, 260], rec: [0.62, 0.2, 0.7], spr: [1.7, 0.12, 0.9, 0.16], ads: 0.22, mob: 0.97, modes: ['auto', 'single'], grip: 1, stock: 1 }),
  W('akm', 'AKM', 'ar', { ammo: '762', dmg: 32, rpm: 600, reload: 2.5, mag: 30, vel: 715, range: [65, 240], rec: [0.92, 0.36, 1.1], spr: [2.0, 0.16, 1.1, 0.2], ads: 0.25, mob: 0.95, modes: ['auto', 'single'] }),
  W('scar', 'SCAR-L', 'ar', { ammo: '556', dmg: 27, rpm: 625, reload: 2.2, mag: 30, vel: 870, range: [70, 260], rec: [0.6, 0.17, 0.6], spr: [1.7, 0.12, 0.9, 0.15], ads: 0.24, mob: 0.96, modes: ['auto', 'single'], grip: 1 }),
  W('aug', 'AUG', 'ar', { ammo: '556', dmg: 26, rpm: 680, reload: 2.6, mag: 30, vel: 940, range: [80, 280], rec: [0.55, 0.15, 0.5], spr: [1.9, 0.1, 0.8, 0.14], ads: 0.24, mob: 0.96, modes: ['auto', 'single'], grip: 1 }),
  W('m16', 'M16A4', 'ar', { ammo: '556', dmg: 28, rpm: 800, reload: 2.2, mag: 30, vel: 990, range: [90, 320], rec: [0.55, 0.16, 0.5], spr: [1.8, 0.08, 0.9, 0.14], ads: 0.23, mob: 0.96, modes: ['burst', 'single'], burst: 3, burstGap: 0.17, stock: 1 }),
  W('groza', 'Groza', 'ar', { ammo: '762', dmg: 31, rpm: 750, reload: 2.7, mag: 30, vel: 715, range: [55, 210], rec: [0.85, 0.3, 0.9], spr: [1.8, 0.16, 0.8, 0.2], ads: 0.22, mob: 0.96, modes: ['auto', 'single'], rare: 1 }),
  W('ump', 'UMP45', 'smg', { ammo: '9mm', dmg: 25, rpm: 600, reload: 2.2, mag: 25, vel: 400, range: [32, 130], rec: [0.42, 0.13, 0.5], spr: [1.2, 0.2, 0.5, 0.13], ads: 0.18, mob: 1.02, modes: ['auto', 'burst', 'single'], burst: 3, burstGap: 0.14, grip: 1 }),
  W('vector', 'Vector', 'smg', { ammo: '9mm', dmg: 20, rpm: 1100, reload: 2.1, mag: 19, vel: 380, range: [22, 100], rec: [0.4, 0.16, 0.6], spr: [1.2, 0.2, 0.5, 0.1], ads: 0.17, mob: 1.03, modes: ['auto', 'burst', 'single'], burst: 2, burstGap: 0.1, grip: 1, stock: 1 }),
  W('uzi', 'UZI', 'smg', { ammo: '9mm', dmg: 18, rpm: 1200, reload: 2.0, mag: 32, vel: 380, range: [18, 85], rec: [0.36, 0.2, 0.8], spr: [1.3, 0.3, 0.45, 0.1], ads: 0.16, mob: 1.05, stock: 1 }),
  W('mp5', 'MP5', 'smg', { ammo: '9mm', dmg: 23, rpm: 800, reload: 2.1, mag: 30, vel: 400, range: [28, 120], rec: [0.36, 0.12, 0.45], spr: [1.1, 0.18, 0.5, 0.11], ads: 0.17, mob: 1.03, modes: ['auto', 'burst', 'single'], burst: 3, burstGap: 0.12, grip: 1 }),
  W('awm', 'AWM', 'sniper', { ammo: '300', dmg: 105, rpm: 36, reload: 4.0, mag: 5, vel: 945, range: [250, 700], rec: [3.6, 0.5, 0], spr: [5.5, 0.015, 3, 0], ads: 0.42, mob: 0.88, modes: ['single'], head: 2.5, bolt: 1, scope: 'x8', rare: 1, min: 0.8 }),
  W('kar98', 'Kar98k', 'sniper', { ammo: '762', dmg: 80, rpm: 42, reload: 3.6, mag: 5, vel: 760, range: [180, 550], rec: [3.0, 0.4, 0], spr: [5, 0.02, 3, 0], ads: 0.36, mob: 0.92, modes: ['single'], head: 2.5, bolt: 1, scope: 'x4', min: 0.75 }),
  W('m24', 'M24', 'sniper', { ammo: '762', dmg: 84, rpm: 40, reload: 3.8, mag: 5, vel: 790, range: [200, 600], rec: [3.1, 0.4, 0], spr: [5, 0.018, 3, 0], ads: 0.38, mob: 0.91, modes: ['single'], head: 2.5, bolt: 1, scope: 'x6', min: 0.78 }),
  W('mini14', 'Mini14', 'dmr', { ammo: '556', dmg: 42, rpm: 330, reload: 2.8, mag: 20, vel: 990, range: [140, 450], rec: [1.25, 0.3, 0.3], spr: [3.2, 0.04, 2, 0.12], ads: 0.29, mob: 0.94, modes: ['single'], head: 2.2, scope: 'x3', min: 0.7 }),
  W('s12k', 'S12K', 'shotgun', { ammo: '12g', dmg: 11, pellets: 9, rpm: 200, reload: 2.8, mag: 5, vel: 350, range: [9, 38], rec: [2.4, 0.8, 0], spr: [3.0, 2.3, 0.6, 0.4], ads: 0.22, mob: 0.96, modes: ['single'], head: 1.4, limb: 0.9, min: 0.2 }),
  W('s686', 'S686', 'shotgun', { ammo: '12g', dmg: 14, pellets: 10, rpm: 260, reload: 2.6, mag: 2, vel: 370, range: [11, 42], rec: [3.4, 1, 0], spr: [2.7, 2.1, 0.5, 0.3], ads: 0.22, mob: 0.97, modes: ['single'], head: 1.4, limb: 0.9, min: 0.2, magz: 0 }),
  W('s1897', 'S1897', 'shotgun', { ammo: '12g', dmg: 14, pellets: 10, rpm: 72, reload: 3.4, mag: 5, vel: 360, range: [12, 44], rec: [3.2, 0.8, 0], spr: [2.6, 1.9, 0.5, 0], ads: 0.24, mob: 0.96, modes: ['single'], head: 1.4, limb: 0.9, pump: 1, min: 0.2, magz: 0 }),
  W('dp28', 'DP-28', 'lmg', { ammo: '762', dmg: 30, rpm: 550, reload: 4.4, mag: 47, vel: 715, range: [80, 280], rec: [0.66, 0.24, 0.6], spr: [2.4, 0.16, 1.5, 0.12], ads: 0.33, mob: 0.87, magz: 0 }),
  W('m249', 'M249', 'lmg', { ammo: '556', dmg: 26, rpm: 800, reload: 5.6, mag: 100, vel: 915, range: [75, 270], rec: [0.56, 0.26, 0.7], spr: [2.6, 0.18, 1.7, 0.1], ads: 0.36, mob: 0.84, rare: 1, magz: 0 }),
  W('p92', 'P92', 'pistol', { slot: 'pistol', ammo: '9mm', dmg: 22, rpm: 420, reload: 1.5, mag: 15, vel: 380, range: [20, 80], rec: [0.75, 0.2, 0.3], spr: [1.2, 0.35, 0.4, 0.25], ads: 0.13, mob: 1.06, modes: ['single'], zoom: 1.12 }),
  W('p1911', 'P1911', 'pistol', { slot: 'pistol', ammo: '9mm', dmg: 28, rpm: 340, reload: 1.5, mag: 7, vel: 260, range: [20, 75], rec: [1.05, 0.25, 0.3], spr: [1.2, 0.35, 0.4, 0.3], ads: 0.13, mob: 1.06, modes: ['single'], zoom: 1.12 }),
  W('deagle', 'Desert Eagle', 'pistol', { slot: 'pistol', ammo: '762', dmg: 48, rpm: 210, reload: 1.9, mag: 7, vel: 450, range: [30, 110], rec: [2.5, 0.5, 0.3], spr: [1.8, 0.4, 0.7, 0.6], ads: 0.16, mob: 1.03, modes: ['single'], zoom: 1.15, rare: 1 }),
  W('crossbow', 'Crossbow', 'special', { ammo: 'bolt', dmg: 95, rpm: 30, reload: 2.4, mag: 1, vel: 130, range: [90, 200], rec: [0.8, 0.2, 0], spr: [2.0, 0.05, 1, 0], ads: 0.28, mob: 0.97, modes: ['single'], head: 2.2, muzzle: 0, magz: 0, scope: 'x2', silent: 1, min: 0.85, rare: 1 }),
  W('rocket', 'Rocket Launcher', 'special', { ammo: 'rocket', dmg: 130, rpm: 30, reload: 3.6, mag: 1, vel: 62, range: [300, 301], rec: [3.5, 0.8, 0], spr: [2.6, 0.2, 1.4, 0], ads: 0.42, mob: 0.84, modes: ['single'], head: 1, limb: 1, muzzle: 0, sight: 0, magz: 0, splash: 5.6, drop: 0.25, min: 1, rare: 2 }),
];
export const WEAPONS = Object.fromEntries(LIST.map((w, i) => [w.id, Object.assign(w, { n: i })])); export const WEAPON_LIST = LIST; export const WIDS = LIST.map((w) => w.id);
export const CLASS_NAME = { ar: 'Assault rifle', smg: 'SMG', sniper: 'Sniper rifle', dmr: 'Marksman rifle', shotgun: 'Shotgun', lmg: 'LMG', pistol: 'Pistol', special: 'Special' };
export const AMMO = { '556': { name: '5.56 mm', stack: 60, max: 240 }, '762': { name: '7.62 mm', stack: 60, max: 200 }, '9mm': { name: '9 mm', stack: 60, max: 260 }, '300': { name: '.300 Magnum', stack: 10, max: 30 }, '12g': { name: '12 Gauge', stack: 16, max: 50 }, bolt: { name: 'Bolts', stack: 6, max: 20 }, rocket: { name: 'Rockets', stack: 1, max: 4 } };

// slot: sight | muzzle | mag | grip | stock. Values multiply the base stat.
export const ATTACH = {
  reddot: { name: 'Red dot', slot: 'sight', zoom: 1.35 }, holo: { name: 'Holographic', slot: 'sight', zoom: 1.4 }, x2: { name: '2x scope', slot: 'sight', zoom: 2, ads: 1.05 }, x3: { name: '3x scope', slot: 'sight', zoom: 3, ads: 1.1 }, x4: { name: '4x scope', slot: 'sight', zoom: 4, ads: 1.15 }, x6: { name: '6x scope', slot: 'sight', zoom: 6, ads: 1.2, not: ['smg', 'shotgun'] }, x8: { name: '8x scope', slot: 'sight', zoom: 8, ads: 1.25, only: ['sniper', 'dmr'] },
  suppressor: { name: 'Suppressor', slot: 'muzzle', silent: 1, vel: 0.95, not: ['shotgun', 'lmg'] }, compensator: { name: 'Compensator', slot: 'muzzle', recV: 0.88, recH: 0.72, not: ['pistol'] }, flashhider: { name: 'Flash hider', slot: 'muzzle', recV: 0.92, recH: 0.92, flash: 0, not: ['pistol'] },
  extmag: { name: 'Extended mag', slot: 'mag', mag: 1.34 }, quickmag: { name: 'Quickdraw mag', slot: 'mag', reload: 0.72 },
  vgrip: { name: 'Vertical grip', slot: 'grip', recV: 0.84 }, agrip: { name: 'Angled grip', slot: 'grip', recH: 0.76, ads: 0.9 }, tstock: { name: 'Tactical stock', slot: 'stock', recV: 0.92, sprMul: 0.86, bloom: 0.8 },
};
export const ATT_IDS = Object.keys(ATTACH); export const ATT_SLOTS = ['sight', 'muzzle', 'mag', 'grip', 'stock'];
const FIELD = { sight: 'sight', muzzle: 'muzzle', mag: 'magz', grip: 'grip', stock: 'stock' };
export function canAttach(wid, att) { const w = WEAPONS[wid], a = ATTACH[att]; if (!w || !a || !w[FIELD[a.slot]]) return false; if (a.only && !a.only.includes(w.cls)) return false; if (a.not?.includes(w.cls)) return false; if (w.cls === 'pistol' && a.slot === 'sight' && a.zoom > 1.5) return false; return true; }
const cache = new Map();
/** Final stats after attachments. att = { sight, muzzle, mag, grip, stock }. The result is shared, treat it as read-only. */
export function statsFor(wid, att = {}) {
  const key = wid + '|' + ATT_SLOTS.map((s) => att[s] || '').join('|'); let r = cache.get(key); if (r) return r;
  const w = WEAPONS[wid]; r = { ...w, rec: [...w.rec], spr: [...w.spr], flash: 1, silent: w.silent || 0 }; if (w.scope && !att.sight) r.zoom = ATTACH[w.scope].zoom;
  for (const s of ATT_SLOTS) { const a = ATTACH[att[s]]; if (!a || !canAttach(wid, att[s])) continue; if (a.zoom) r.zoom = a.zoom; if (a.ads) r.ads *= a.ads; if (a.recV) r.rec[0] *= a.recV; if (a.recH) r.rec[1] *= a.recH; if (a.silent) r.silent = 1; if (a.flash === 0) r.flash = 0; if (a.vel) r.vel *= a.vel; if (a.mag) r.mag = Math.round(w.mag * a.mag); if (a.reload) r.reload *= a.reload; if (a.sprMul) { r.spr[0] *= a.sprMul; r.spr[1] *= a.sprMul; } if (a.bloom) r.spr[3] *= a.bloom; }
  r.interval = 60 / r.rpm; r.sightId = att.sight && canAttach(wid, att.sight) ? att.sight : w.scope || null; r.scoped = r.zoom >= 2; cache.set(key, r); return r;
}
/** Damage share after distance falloff. */
export const falloff = (s, d) => (d <= s.range[0] ? 1 : d >= s.range[1] ? s.min : 1 - (1 - s.min) * ((d - s.range[0]) / (s.range[1] - s.range[0])));
/** Learnable recoil: climb with a weapon-specific sway. Returns [pitch, yaw] in radians for shot n of a spray. */
export function recoilAt(s, n) { const v = s.rec[0] * (n === 0 ? 1 : n < 4 ? 1.15 : n < 12 ? 0.95 : 0.72), seed = s.n * 1.7, h = s.rec[1] * (Math.sin(n * 0.55 + seed) * (0.6 + s.rec[2]) + Math.sin(n * 1.9 + seed * 2) * 0.4); return [(v * Math.PI) / 180, (h * Math.PI) / 180]; }
