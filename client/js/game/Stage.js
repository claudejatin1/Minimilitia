// The 3D scene behind the menus: your own soldier on the beach fort platform, holding the loadout weapon.
import * as THREE from 'three';
import { Character } from '../render/Character.js';
import { createWeapon, weaponMaterial } from '../render/WeaponModels.js';
import { installAtmosphere, worldMaterial } from '../render/materials.js';
import { Sky, skyParams } from '../render/Sky.js';
import { WorldView } from '../render/WorldView.js';
import { loadCore, loadTextures, loadCutouts, loadWorld, nextFrame } from './Assets.js';
import { damp } from '@shared/math.js';
import { S, resolveQuality } from '../core/settings.js';

const SPOT = { x: -146, z: 153, yaw: 2.6 };
export class Stage {
  constructor(renderer) { this.r = renderer; this.yaw = 0; this.view = 'home'; this.t = 0; this.cx = 0; this.guns = []; }
  async load(progress) {
    const q = (this.q = resolveQuality()); progress(0.05, 'Loading soldier'); const [lib, tex, cut] = await Promise.all([loadCore(), loadTextures(q, (k) => progress(0.08 + k * 0.5, 'Loading textures')), loadCutouts()]); this.lib = lib; progress(0.62, 'Raising the island'); await nextFrame(); const { w, phys } = await loadWorld('island'); progress(0.82, 'Planting palms'); await nextFrame(); const sp = (this.sp = skyParams('sunset')); this.scene = new THREE.Scene(); this.phys = phys; this.w = w; this.install(); this.sky = new Sky(this.scene, this.r, sp, q); this.sky.shadows(Math.min(q.shadow, 2048), 14); this.wv = new WorldView(this.scene, this.r, w, tex, cut, this.sky, q); this.vmat = worldMaterial(tex, q); this.cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 2600); this.place(); this.ch = new Character(q, S.look, 0xd98a2b); this.scene.add(this.ch.group); this.ch.group.position.set(this.p[0], this.p[1], this.p[2]); this.refresh(); this.update(0.1); progress(0.95, 'Almost there'); await nextFrame();
  }
  install() { installAtmosphere(this.sp); this.r.toneMappingExposure = this.sp.exp; this.r.shadowMap.enabled = this.q.shadow > 0; }
  place() { const s = Stage.spot || SPOT, y = this.w.heightAt(s.x, s.z), g = this.phys.raycast(s.x, y + 1.4, s.z, 0, -1, 0, 4, null); this.p = [s.x, g ? y + 1.4 - g.t : y, s.z]; this.base = s.yaw; }
  refresh() { if (!this.ch) return; const L = S.loadout; this.ch.setLook(S.look, 0xd98a2b); this.ch.setGear({ helmet: S.look.head === 0 ? 3 : 0, vest: 1 + (S.look.gear % 3), pack: 1 + (S.look.gear % 3), jet: 0 }); const id = this.showGun || L.primary; const m = (this.guns[L.skin] ??= weaponMaterial(this.q, this.lib.camo, L.skin)), key = id + L.skin + JSON.stringify(L.att[id] || {}); if (key !== this.key) { this.key = key; this.ch.setWeapon(createWeapon(id, L.att[id] || {}, m)); this.swap = 0; } }
  setView(v) { this.view = v; if (v !== 'loadout') { this.showGun = null; this.refresh(); } }
  drag(dx) { this.yaw += dx * 0.008; this.held = 2; }
  update(dt) {
    if (!this.ch) return; this.t += dt; if (this.swap >= 0 && (this.swap += dt / 0.5) > 1) this.swap = -1; if ((this.held = (this.held || 0) - dt) < 0) this.yaw *= Math.exp(-dt * 1.6); const V = { home: [4.7, 1.12, 0.0, 1.05], wide: [6.2, 1.5, 0.05, 1.05], look: [3.9, 1.12, 0.03, 1.0], face: [1.75, 1.6, 0.05, 1.52], loadout: [2.6, 1.42, 0.02, 1.25] }[this.view] || [4.6, 1.25, 0, 1.05]; const C = (this.c ??= [...V]); for (let i = 0; i < 4; i++) C[i] = damp(C[i], V[i], 5, dt); const a = this.base + Math.sin(this.t * 0.12) * 0.05, [x, y, z] = this.p; const off = { home: 0.04, look: -0.42, face: -0.24, loadout: -0.4, wide: 0 }[this.view] ?? 0; this.cx = damp(this.cx, off, 5, dt); const sx = Math.sin(a), sz = Math.cos(a), k = innerWidth / innerHeight; this.cam.position.set(x + sx * C[0], y + C[1], z + sz * C[0]); const lat = this.cx * C[0] * 0.5 * Math.min(1.4, k * 0.6); this.cam.lookAt(x + sz * lat, y + C[3], z - sx * lat); this.cam.position.x += sz * lat; this.cam.position.z -= sx * lat; this.cam.updateMatrixWorld();
    this.ch.lod(1, false); this.ch.update(dt, { vx: 0, vz: 0, vy: 0, yaw: a + Math.PI + 0.42 + this.yaw, pitch: 0, stance: 0, mode: 0, ads: false, firing: false, reload: -1, swap: this.swap ?? -1, throwing: -1, heal: 0, dead: false, seat: -1 }); this.f ??= new THREE.Vector3(); this.f.set(x, y + 1, z); this.wv.update(this.cam, dt, Math.min(700, this.q.view)); this.sky.update(this.cam, this.f, dt);
  }
  resize(w, h) { if (this.cam) { this.cam.aspect = w / h; this.cam.fov = w / h < 1 ? 44 : 32; this.cam.updateProjectionMatrix(); } }
  dispose() { this.ch?.dispose(); this.wv?.dispose(); this.sky?.env?.dispose(); this.sky?.sun.shadow.map?.dispose(); this.scene?.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); this.ch = null; }
}
