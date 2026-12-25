// Hand-authored layout of Kestrel Island: sites, roads, river, lakes and hills.
// Coordinates are metres, x east, z south, y up. Sea level is y = 0.
import { resample } from '../math.js';

export const HALF = 480;      // half extent of the terrain square
export const CELL = 2.5;      // terrain cell size
export const GRID = (HALF * 2) / CELL;

export const SITES = [
  { id: 'base', name: 'Fort Kestrel', x: 40, z: -215, w: 140, d: 96, h: 14, ground: 'concrete' },
  { id: 'airport', name: 'Airfield', x: 285, z: 20, w: 108, d: 330, h: 9, ground: 'none' },
  { id: 'town', name: 'Palmera', x: -150, z: 75, w: 136, d: 124, h: 8, ground: 'paving' },
  { id: 'factory', name: 'Ironworks', x: -45, z: 250, w: 96, d: 86, h: 7, ground: 'concrete' },
  { id: 'warehouse', name: 'Depot', x: 165, z: 178, w: 92, d: 66, h: 7, ground: 'concrete' },
  { id: 'yard', name: 'Cargo Port', x: 190, z: 300, w: 116, d: 76, h: 3.6, ground: 'concrete' },
  { id: 'training', name: 'Boot Camp', x: 172, z: -160, w: 88, d: 74, h: 12, ground: 'dirt' },
  { id: 'bunker', name: 'Bunker 9', x: -85, z: -120, w: 46, d: 42, h: 17, ground: 'dirt' },
  { id: 'fort', name: 'Old Fort', x: -272, z: 252, w: 78, d: 68, h: 9, ground: 'paving' },
  { id: 'hill', name: 'Hawk Hill', x: 150, z: 48, w: 22, d: 22, h: 37, ground: 'dirt' },
  { id: 'peak', name: 'Radar Peak', x: -165, z: -150, w: 24, d: 22, h: 62, ground: 'dirt' },
];
export const FOREST = { x: -305, z: 55, r: 125 };
export const PLACES = [
  { name: 'Whisper Woods', x: FOREST.x, z: FOREST.z }, { name: 'South Beach', x: -110, z: 372 },
  { name: 'Mirror Lake', x: -218, z: 172 }, { name: 'Greenfields', x: 95, z: -40 }, { name: 'Mt. Kestrel', x: -235, z: -240 },
];
export const RIVER = { pts: resample([[-62, -32], [-28, -10], [6, 14], [42, 76], [56, 165], [60, 250], [92, 340], [112, 450]], 6), half: 9 };
export const LAKES = [
  { x: -66, z: -36, r: 20, level: 0 },
  { x: -218, z: 172, r: 30, level: 3 },
  { x: 118, z: -72, r: 27, level: 6 },
];
export const ROADS = [
  { w: 7, kind: 'asphalt', pts: [[40, -168], [26, -110], [34, -45], [74, 14], [92, 90], [128, 142], [150, 178], [166, 235], [186, 268]] },
  { w: 7, kind: 'asphalt', pts: [[34, -45], [-20, -28], [-52, 22], [-84, 58], [-150, 75], [-212, 82]] },
  { w: 7, kind: 'asphalt', pts: [[-150, 75], [-148, 138], [-118, 200], [-92, 240], [-45, 250], [10, 240], [58, 236], [112, 246], [150, 285]] },
  { w: 7, kind: 'asphalt', pts: [[108, -205], [135, -185], [172, -160], [214, -112], [246, -60], [250, 20], [250, 130], [212, 172], [165, 178]] },
  { w: 4.5, kind: 'dirt', pts: [[-28, -205], [-60, -165], [-85, -120], [-108, -66], [-132, -10], [-150, 40]] },
  { w: 4.5, kind: 'dirt', pts: [[-212, 82], [-262, 96], [-292, 140], [-286, 190], [-272, 222]] },
  { w: 4, kind: 'dirt', pts: [[78, 20], [112, 12], [146, 14], [172, 36], [160, 52]] },
  { w: 4, kind: 'dirt', pts: [[-85, -120], [-118, -122], [-140, -136], [-160, -142]] },
  { w: 4.5, kind: 'dirt', pts: [[-118, 200], [-150, 262], [-205, 262], [-236, 252]] },
].map((r) => ({ ...r, pts: resample(r.pts, 5) }));

/** Regions used as compact play areas for the deathmatch modes. */
export const ARENAS = {
  town: { name: 'Palmera', x: -150, z: 75, r: 92 },
  base: { name: 'Fort Kestrel', x: 40, z: -215, r: 98 },
  port: { name: 'Cargo Port', x: 180, z: 292, r: 86 },
  factory: { name: 'Ironworks', x: -45, z: 250, r: 78 },
};
