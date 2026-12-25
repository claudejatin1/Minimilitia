// Developer page: renders fixed viewpoints without the game loop, for visual checks.
import * as THREE from 'three';
import { buildWorld } from '@shared/world/WorldData.js';
import { loadTextureArrays, loadCutout } from '../render/Textures.js';
import { installAtmosphere } from '../render/materials.js';
import { Sky, skyParams } from '../render/Sky.js';
import { WorldView } from '../render/WorldView.js';
import { PRESETS } from '../render/quality.js';
const P = new URLSearchParams(location.search), q = { ...PRESETS[P.get('q') || 'high'] }, r = new THREE.WebGLRenderer({ antialias: q.aa, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping;
const sp = skyParams(P.get('t') || 'day'); r.toneMappingExposure = sp.exp; installAtmosphere(sp); const scene = new THREE.Scene(), sky = new Sky(scene, r, sp, q); sky.shadows(q.shadow, q.shadowRange);
const tex = await loadTextureArrays(q.tex, q.normals, q.aniso), cut = { foliage: await loadCutout('foliage.webp'), grass: await loadCutout('grass.webp') };
const w = buildWorld(P.get('m') || 'island'), t0 = performance.now(), view = new WorldView(scene, r, w, tex, cut, sky, q); console.log('view build ms', performance.now() - t0 | 0);
const cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3000);
window.shot = (x, y, z, tx, ty, tz, abs) => { if (!abs) { y += w.heightAt(x, z); ty += w.heightAt(tx, tz); } cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); const f = new THREE.Vector3(tx, ty, tz).sub(cam.position).setLength(Math.min(q.shadowRange * 0.6, cam.position.distanceTo(new THREE.Vector3(tx, ty, tz)))).add(cam.position); view.cullT = view.lightT = 0; view.update(cam, 0.3); sky.update(cam, f, 0.3); r.render(scene, cam); return JSON.stringify(r.info.render); };
Object.assign(window, { THREE, scene, r, cam, w, view, ready: 1 });
