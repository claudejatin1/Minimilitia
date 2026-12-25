// Loads and caches everything heavy, so a second match on the same map starts at once.
import { buildWorld } from '@shared/world/WorldData.js';
import { initPhysics, physicsFor } from '@shared/sim/PhysicsWorld.js';
import { loadTextureArrays, loadCutout } from '../render/Textures.js';
import { loadSoldier } from '../render/Character.js';
const worlds = new Map(), tex = new Map(), once = {}; export const lazy = (k, f) => (once[k] ??= f().catch((e) => { delete once[k]; throw e; }));
export const nextFrame = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
export async function loadCore() { return lazy('soldier', loadSoldier); }
export async function loadTextures(q, progress) { const key = q.tex + (q.normals ? 'n' : ''); if (!tex.has(key)) { for (const [k, t] of tex) { t.then((x) => { x.alb.dispose(); x.nrm?.dispose(); }); tex.delete(k); } const p = loadTextureArrays(q.tex, q.normals, q.aniso, progress); tex.set(key, p); p.catch(() => tex.delete(key)); } return tex.get(key); }
export const loadCutouts = () => lazy('cut', async () => ({ foliage: await loadCutout('foliage.webp'), grass: await loadCutout('grass.webp') }));
export async function loadWorld(id) { await lazy('phys', initPhysics); if (!worlds.has(id)) { await nextFrame(); const w = buildWorld(id); await nextFrame(); worlds.set(id, { w, phys: physicsFor(w) }); } return worlds.get(id); }
