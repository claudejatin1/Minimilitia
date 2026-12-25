// Player preferences, saved on the device.
import { PRESETS } from '../render/quality.js';
import { DEFAULT_LOADOUT } from '@shared/sim/modes.js';
import { DEFAULT_LOOK } from '../render/Character.js';

export const DEFAULTS = {
  name: '', token: '', look: { ...DEFAULT_LOOK }, loadout: structuredClone(DEFAULT_LOADOUT), mode: 'tdm', map: '', skill: 1, stats: { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, dmg: 0, heads: 0, best: 0, wk: {} }, xp: 0, hist: [],
  sens: 1, adsSens: 0.75, scopeSens: 0.55, touchSens: 1, invertY: false, aimAssist: 0.5, autoFire: false, autoPickup: true, autoReload: true, gyro: false, gyroSens: 1, adsToggle: true, crouchToggle: true, aimView: 'fpp', shake: 1, minimapRotate: true, cross: { color: '#ffffff', size: 1, dot: true, gap: 1 }, vibrate: true, fov: 72, damageNumbers: true,
  quality: 'auto', autoQuality: '', fps: 0, scale: 0, dynamic: true, shadows: '', textures: '', effects: '', viewDist: 1, aa: '', grass: '', showFps: false, master: 0.8, music: 0.5, effectsVol: 1, uiVol: 0.8, hud: null, left: false, btnScale: 1, btnAlpha: 0.75, seenTips: false,
};
const KEY = 'battleultimate.v1'; let data; try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { data = {}; }
export const S = { ...structuredClone(DEFAULTS), ...data }; for (const k of ['look', 'cross', 'stats']) S[k] = { ...DEFAULTS[k], ...data[k] };
let t; export const save = () => { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } }, 150); };
const LV = { off: 0, low: 1, medium: 2, high: 3 };
/** Merges the chosen preset with the player's individual overrides. */
export function resolveQuality() {
  const id = S.quality === 'auto' ? S.autoQuality || 'medium' : S.quality, q = { id, ...PRESETS[id] }; if (S.shadows) { const k = LV[S.shadows]; q.shadow = [0, 512, 1024, 2048][k]; q.shadowRange = [0, 30, 45, 65][k]; } if (S.textures) { const k = LV[S.textures]; q.tex = [256, 256, 512, 1024][k]; } if (S.effects) q.particles = [0.25, 0.4, 0.8, 1.2][LV[S.effects]];
  if (S.grass) { q.grass = LV[S.grass]; q.veg = Math.max(q.veg, 0.4); } if (S.aa) q.aa = S.aa === 'on'; q.view *= S.viewDist; if (S.scale) q.scale = S.scale; if (S.fps) q.fps = S.fps; return q;
}
export const audioLevels = () => ({ master: S.master, music: S.music, effects: S.effectsVol });
