// Texture-array layers. Order must match tools/gen_textures.py.
export const M = {
  concrete: 0, plaster: 1, brick: 2, corrugated: 3, panel: 4, planks: 5, rooftile: 6, asphalt: 7, dirt: 8, grass: 9, sand: 10, rock: 11,
  gravel: 12, tiles: 13, stone: 14, container: 15, rust: 16, fabric: 17, parquet: 18, paving: 19, bark: 20, window: 21, litter: 22, cliff: 23,
};
/** Metres covered by one repeat of each layer. */
export const TILE = [4, 4, 1.7, 2.4, 2.4, 1.6, 2.2, 4, 3.5, 3, 4, 5, 2, 2.4, 2.4, 2.4, 3, 1.4, 2, 2.6, 1.5, 3, 3, 9];
const surf = { hard: 'concrete', metal: 'metal', wood: 'wood', soft: 'dirt', sand: 'sand' };
export const SURFACE = ['hard', 'hard', 'hard', 'metal', 'metal', 'wood', 'hard', 'hard', 'soft', 'soft', 'sand', 'hard', 'soft', 'hard', 'hard', 'metal', 'metal', 'soft', 'wood', 'hard', 'wood', 'metal', 'soft', 'hard'].map((k) => surf[k]);
