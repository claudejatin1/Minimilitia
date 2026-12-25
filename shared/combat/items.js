// Items that are not guns: healing, armour, throwables, and the loot tables.
import { WEAPON_LIST, WEAPONS, ATTACH, AMMO, canAttach } from './weapons.js';

export const HEALS = {
  bandage: { name: 'Bandage', time: 2.6, hp: 12, cap: 75, max: 10, color: 0xe8e2d4 }, firstaid: { name: 'First aid kit', time: 5, hp: 75, cap: 75, max: 3, color: 0xd94b40 }, medkit: { name: 'Medkit', time: 7, hp: 100, cap: 100, max: 2, color: 0xffffff },
  drink: { name: 'Energy drink', time: 2.6, boost: 40, max: 6, color: 0x3f9be0 }, painkiller: { name: 'Painkillers', time: 4, boost: 60, max: 4, color: 0xf0a83a },
};
/** Boost heals over time and gives a small speed bonus above 50. */
export const BOOST = { decay: 0.75, heal: 1.1, speedAt: 50, speed: 1.05 };
export const VESTS = [null, { name: 'Police vest', cut: 0.3, dur: 120 }, { name: 'Military vest', cut: 0.4, dur: 170 }, { name: 'Commando vest', cut: 0.52, dur: 230 }];
export const HELMETS = [null, { name: 'Motor helmet', cut: 0.28, dur: 80 }, { name: 'Combat helmet', cut: 0.38, dur: 130 }, { name: 'Tactical helmet', cut: 0.5, dur: 200 }];
export const PACKS = [{ cap: 1 }, { name: 'Small backpack', cap: 1.35 }, { name: 'Field backpack', cap: 1.7 }, { name: 'Expedition backpack', cap: 2.1 }];
export const THROWS = {
  frag: { name: 'Frag grenade', fuse: 3.2, radius: 7.2, dmg: 125, max: 4, color: 0x4d5a36 }, smoke: { name: 'Smoke grenade', fuse: 1.6, radius: 5.2, last: 16, max: 4, color: 0x8b949a },
  flash: { name: 'Flashbang', fuse: 1.7, radius: 16, last: 3.4, max: 3, color: 0xcfd3d4 }, molotov: { name: 'Molotov', fuse: 4, radius: 3.6, last: 8, dps: 17, max: 3, color: 0x7c4a22, impact: 1 },
};
export const THROW_IDS = Object.keys(THROWS), HEAL_IDS = Object.keys(HEALS);
export const THROW_SPEED = 17.5, THROW_TIME = 0.75, THROW_RELEASE = 0.36;

/** Item kinds on the ground: w weapon, a ammo, t attachment, h heal, g grenade, v vest, m helmet, p backpack, c care crate. */
export const itemName = (it) => ({ w: () => WEAPONS[it.id].name, a: () => AMMO[it.id].name, t: () => ATTACH[it.id].name, h: () => HEALS[it.id].name, g: () => THROWS[it.id].name, v: () => `${VESTS[it.id].name} Lv.${it.id}`, m: () => `${HELMETS[it.id].name} Lv.${it.id}`, p: () => `${PACKS[it.id].name} Lv.${it.id}`, c: () => 'Supplies' })[it.k]?.() ?? '?';
export const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic']; export const RARITY_COLOR = ['#c8d0d4', '#6fcf6a', '#4aa8ff', '#c77dff'];
export function rarityOf(it) { switch (it.k) { case 'w': { const w = WEAPONS[it.id]; return w.rare === 2 ? 3 : w.rare ? 3 : w.cls === 'sniper' ? 2 : w.cls === 'pistol' ? 0 : 1; } case 'v': case 'm': case 'p': return it.id; case 't': return ['x8', 'x6', 'suppressor'].includes(it.id) ? 3 : ['x4', 'extmag', 'compensator'].includes(it.id) ? 2 : 1; case 'h': return it.id === 'medkit' ? 2 : it.id === 'firstaid' ? 1 : 0; default: return 0; } }

/** Editable loot weights. Tier 0 = ordinary house, 1 = military or industrial, 2 = high-risk spots and crates. */
export const LOOT = {
  kind: [{ w: 34, a: 13, h: 19, g: 9, t: 11, v: 5, m: 5, p: 4 }, { w: 36, a: 10, h: 14, g: 9, t: 16, v: 6, m: 6, p: 3 }, { w: 38, a: 6, h: 11, g: 9, t: 20, v: 7, m: 7, p: 2 }],
  cls: [{ ar: 20, smg: 26, shotgun: 18, pistol: 24, sniper: 4, dmr: 4, lmg: 2, special: 2 }, { ar: 34, smg: 20, shotgun: 11, pistol: 9, sniper: 9, dmr: 9, lmg: 5, special: 3 }, { ar: 36, smg: 10, shotgun: 5, pistol: 3, sniper: 20, dmr: 10, lmg: 9, special: 7 }],
  level: [[70, 26, 4], [38, 46, 16], [8, 42, 50]],
  heal: { bandage: 40, firstaid: 16, medkit: 5, drink: 24, painkiller: 15 }, thr: { frag: 38, smoke: 28, flash: 16, molotov: 18 },
};
const pick = (table, r) => { let t = 0; for (const k in table) t += table[k]; let x = r() * t; for (const k in table) if ((x -= table[k]) < 0) return k; return Object.keys(table)[0]; };
/** Rolls the contents of one loot spot: usually one item, a gun always comes with ammunition. */
export function rollLoot(tier, r) {
  const k = pick(LOOT.kind[tier], r), lvl = () => { const L = LOOT.level[tier]; return +pick({ 1: L[0], 2: L[1], 3: L[2] }, r); };
  if (k === 'w') { const cls = pick(LOOT.cls[tier], r), opts = WEAPON_LIST.filter((w) => w.cls === cls && (!w.rare || r() < (tier === 2 ? 0.9 : tier === 1 ? 0.35 : 0.12))), w = opts[Math.floor(r() * opts.length)] || WEAPONS.ump; const att = {}; if (tier && r() < 0.3 * tier) { const o = Object.keys(ATTACH).filter((a) => canAttach(w.id, a)); if (o.length) { const a = o[Math.floor(r() * o.length)]; att[ATTACH[a].slot] = a; } } return [{ k: 'w', id: w.id, n: 1, mag: w.mag, att }, { k: 'a', id: w.ammo, n: AMMO[w.ammo].stack }]; }
  if (k === 'a') { const id = pick({ '556': 30, '762': 28, '9mm': 26, '12g': 12, '300': 4 }, r); return [{ k: 'a', id, n: AMMO[id].stack }]; }
  if (k === 'h') { const id = pick(LOOT.heal, r); return [{ k: 'h', id, n: id === 'bandage' ? 3 : 1 }]; } if (k === 'g') return [{ k: 'g', id: pick(LOOT.thr, r), n: 1 }];
  if (k === 't') { const ids = Object.keys(ATTACH), id = ids[Math.floor(r() * ids.length)]; return [{ k: 't', id, n: 1 }]; } return [{ k, id: lvl(), n: 1 }];
}
