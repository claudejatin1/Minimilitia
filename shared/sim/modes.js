// Match rules. Everything a mode needs is data, so new modes do not need new code paths.
export const MODES = {
  tdm: { name: 'Team Deathmatch', blurb: 'Two squads, first to the kill target', teams: 2, max: 10, limit: 50, time: 480, respawn: 4, maps: ['town', 'port', 'factory', 'base', 'arena'], loadout: 1, jet: 1, bots: 10 },
  ffa: { name: 'Free For All', blurb: 'Everyone for themselves', teams: 0, max: 16, limit: 25, time: 480, respawn: 3, maps: ['town', 'port', 'factory', 'base', 'arena'], loadout: 1, jet: 1, bots: 10 },
  arena: { name: 'Mini Militia Arena', blurb: 'Jetpack chaos with weapon pickups', teams: 0, max: 8, limit: 20, time: 360, respawn: 2.5, maps: ['arena'], pickups: 1, jet: 2, bots: 6 },
  br: { name: 'Battle Royale', blurb: 'Drop in, gear up, outlast everyone', teams: 0, max: 50, limit: 0, time: 1200, respawn: 0, maps: ['island'], loot: 1, zone: 1, jet: 0.35, bots: 24, vehicles: 1 },
  squad: { name: 'Squad Royale', blurb: 'Battle royale in teams of four', teams: 12, teamSize: 4, max: 48, limit: 0, time: 1200, respawn: 0, maps: ['island'], loot: 1, zone: 1, jet: 0.35, bots: 24, vehicles: 1 },
};
export const MAPS = { town: { name: 'Palmera', world: 'island', region: 'town' }, port: { name: 'Cargo Port', world: 'island', region: 'port' }, factory: { name: 'Ironworks', world: 'island', region: 'factory' }, base: { name: 'Fort Kestrel', world: 'island', region: 'base' }, arena: { name: 'Quarry Foundry', world: 'arena' }, island: { name: 'Kestrel Island', world: 'island' } };
export const ZONE = [ // seconds to wait, seconds to shrink, next radius, damage per second outside
  { wait: 75, shrink: 50, r: 270, dps: 0.8 }, { wait: 50, shrink: 40, r: 160, dps: 1.6 }, { wait: 40, shrink: 32, r: 90, dps: 3.2 }, { wait: 30, shrink: 28, r: 45, dps: 6 }, { wait: 25, shrink: 22, r: 18, dps: 9 }, { wait: 15, shrink: 25, r: 0.5, dps: 13 },
];
export const ZONE_START = 500;
export const TEAM_NAMES = ['Blue', 'Red']; export const SKILLS = ['Beginner', 'Normal', 'Advanced', 'Expert'];
export const DEFAULT_LOADOUT = { primary: 'm416', secondary: 'ump', pistol: 'p92', att: { m416: { sight: 'reddot' } }, thr: ['frag', 'smoke'], skin: 0 };
/** Zone circle at time t (ms). */
export function zoneAt(z, t) { if (!z) return null; const k = t <= z.t0 ? 0 : t >= z.t1 ? 1 : (t - z.t0) / (z.t1 - z.t0); return { x: z.x + (z.nx - z.x) * k, z: z.z + (z.nz - z.z) * k, r: z.r + (z.nr - z.r) * k }; }
export const levelFor = (xp) => { let l = 1, need = 400; while (xp >= need && l < 100) { xp -= need; l++; need = 400 + l * 90; } return { level: l, into: xp, need }; };
