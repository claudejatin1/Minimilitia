// Draws a map built by shared/world: terrain with LOD, merged building chunks, instanced props, water and grass.
import * as THREE from 'three';
import { Mesher } from './Mesher.js';
import { worldMaterial, terrainMaterial, foliageMaterial } from './materials.js';
import { buildProp, PROP_MESH, PLANTS } from './propMeshes.js';
import { PROPS } from '@shared/world/propData.js';
import { DETAIL, VISIBLE, NOCAST } from '@shared/world/Builder.js';
import { M } from '@shared/world/materials.js';
import { quatYXZ, clamp } from '@shared/math.js';
import { createWater } from './Water.js';
import { Grass } from './Grass.js';

const CH = 32, STATIC = 60, mat4 = new THREE.Matrix4(), v = new THREE.Vector3(), q4 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
export class WorldView {
  constructor(scene, renderer, data, tex, cut, sky, q) {
    Object.assign(this, { scene, renderer, data, tex, cut, sky, q }); this.group = new THREE.Group(); scene.add(this.group); this.time = { value: 0 }; this.cam = { value: new THREE.Vector3() };
    this.heightTex = this.makeHeightTex(); this.ctrl = this.makeControl(); this.wmat = worldMaterial(tex, q);
    this.buildTerrain(); this.buildStatic(); this.buildProps(); this.buildEntities(); this.buildSigns();
    this.water = createWater(data, this.heightTex, sky, q, this.time); this.group.add(...this.water);
    if (q.grass) { this.grass = new Grass(data, this.heightTex, this.ctrl, cut.grass, q, this.time, this.cam); this.group.add(this.grass.mesh); }
    this.lights = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffd9a0, 0, 12, 1.6); this.group.add(l); return l; }); this.lightT = 0; this.cullT = 0;
  }
  makeHeightTex() { const d = this.data, s = d.grid + 1, a = new Uint16Array(s * s); for (let i = 0; i < a.length; i++) a[i] = THREE.DataUtils.toHalfFloat(d.H[i]); const t = new THREE.DataTexture(a, s, s, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
  /** R road, G dirt, B paving (0.6) or concrete (1), A = 1 - forest density. */
  makeControl() {
    const d = this.data, S = d.id === 'arena' ? 256 : 1024, k = S / (d.half * 2), cv = (fn) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.setTransform(k, 0, 0, k, S / 2, S / 2); fn(x); return x.getImageData(0, 0, S, S).data; };
    const rect = (x, s, m = 0) => x.fillRect(s.x - s.w / 2 - m, s.z - s.d / 2 - m, s.w + 2 * m, s.d + 2 * m), line = (x, r, w) => { x.beginPath(); r.pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.stroke(); };
    const main = cv((x) => {
      x.globalCompositeOperation = 'lighten';
      for (const s of d.sites) { if (s.ground === 'concrete') { x.fillStyle = '#0000ff'; rect(x, s, -1); } if (s.ground === 'paving') { x.fillStyle = '#000099'; rect(x, s, -3); } if (s.ground === 'dirt') { x.fillStyle = '#00c800'; rect(x, s, -2); } }
      const a = d.sites.find((s) => s.id === 'airport'); if (a) { x.fillStyle = '#0000ff'; x.fillRect(a.x - 52, a.z - 125, 62, 262); x.fillStyle = '#ff0000'; x.fillRect(a.x + 10, a.z - 163, 28, 326); for (const z of [-110, 0, 110]) x.fillRect(a.x - 14, a.z + z - 6, 30, 12); }
      const t = d.sites.find((s) => s.id === 'town'); if (t) { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; for (const [px, pz, w, h] of [[-40, 34, 16, 14], [40, 34, 15, 12], [-41, -32, 14, 12], [40, -33, 12, 10]]) { x.beginPath(); x.ellipse(t.x + px, t.z + pz, w, h, 0, 0, 7); x.fill(); } x.globalCompositeOperation = 'lighten'; }
      for (const r of d.roads) { x.strokeStyle = r.kind === 'asphalt' ? '#ff0000' : '#00ff00'; line(x, r, r.w); }
      for (const f of d.footprints) { x.save(); x.translate(f.x, f.z); x.rotate(-f.yaw); x.fillStyle = '#00a000'; x.fillRect(-f.w - 1.2, -f.d - 1.2, f.w * 2 + 2.4, f.d * 2 + 2.4); x.restore(); }
      if (d.id === 'arena') { x.fillStyle = '#00d000'; for (const [px, pz, r] of [[0, 0, 24], [-36, 0, 17], [36, 0, 17], [18, 22, 9], [-18, -22, 9], [20, -24, 8], [-22, 24, 9]]) { x.beginPath(); x.ellipse(px, pz, r, r * 0.7, 0, 0, 7); x.fill(); } }
    });
    const forest = cv((x) => { if (!d.forest) return; const g = x.createRadialGradient(d.forest.x, d.forest.z, d.forest.r * 0.45, d.forest.x, d.forest.z, d.forest.r); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(-d.half, -d.half, d.half * 2, d.half * 2); for (const p of d.props) if (p.type === 'oak' || p.type === 'pine') { x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(p.p[0], p.p[2], 2.6, 0, 7); x.fill(); } });
    const out = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { out[i * 4] = main[i * 4]; out[i * 4 + 1] = main[i * 4 + 1]; out[i * 4 + 2] = main[i * 4 + 2]; out[i * 4 + 3] = 255 - forest[i * 4]; }
    const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; this.ctrlData = { data: out, S }; return t;
  }
  buildTerrain() {
    const d = this.data, n = d.grid / CH; this.tmat = terrainMaterial(this.tex, this.q, this.ctrl, d.half); this.terrain = []; this.tIndex = {};
    for (let cz = 0; cz < n; cz++) for (let cx = 0; cx < n; cx++) {
      let lo = 1e9, hi = -1e9; for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) { const h = d.H[(cz * CH + j) * (d.grid + 1) + cx * CH + i]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi < -5) continue; const m = new THREE.Mesh(undefined, this.tmat); m.receiveShadow = true; m.castShadow = hi - lo > 12; m.matrixAutoUpdate = false;
      const W = CH * d.cell, x = (cx + 0.5) * W - d.half, z = (cz + 0.5) * W - d.half, box = new THREE.Box3(new THREE.Vector3(x - W / 2, lo - 4, z - W / 2), new THREE.Vector3(x + W / 2, hi, z + W / 2)); this.terrain.push({ m, cx, cz, x, z, lod: -1, geo: {}, sph: box.getBoundingSphere(new THREE.Sphere()), box }); this.group.add(m);
    }
  }
  terrainGeo(t, step) {
    if (t.geo[step]) return t.geo[step]; const d = this.data, s = d.grid + 1, n = CH / step, p = [], nr = [], H = (i, j) => d.H[clamp(j, 0, s - 1) * s + clamp(i, 0, s - 1)];
    const put = (i, j, drop) => { const gi = t.cx * CH + i, gj = t.cz * CH + j; p.push(gi * d.cell - d.half, H(gi, gj) - drop, gj * d.cell - d.half); const nx = H(gi - 1, gj) - H(gi + 1, gj), nz = H(gi, gj - 1) - H(gi, gj + 1), l = Math.hypot(nx, 2 * d.cell, nz); nr.push((nx / l) * 127, ((2 * d.cell) / l) * 127, (nz / l) * 127, 0); };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) put(i * step, j * step, 0);
    const edge = []; for (let i = 0; i <= n; i++) edge.push([i, 0]); for (let j = 1; j <= n; j++) edge.push([n, j]); for (let i = n - 1; i >= 0; i--) edge.push([i, n]); for (let j = n - 1; j >= 0; j--) edge.push([0, j]); for (const [i, j] of edge) put(i * step, j * step, 1.2 * step);
    if (!this.tIndex[step]) { const id = [], w = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const b = w * w; edge.forEach(([i, j], k) => { if (k === edge.length - 1) return; const [i2, j2] = edge[k + 1], a = j * w + i, c = j2 * w + i2; id.push(a, c, b + k, c, b + k + 1, b + k); }); this.tIndex[step] = new THREE.BufferAttribute(new Uint16Array(id), 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nr), 4, true)); g.setIndex(this.tIndex[step]); g.boundingSphere = t.sph; g.boundingBox = t.box; return (t.geo[step] = g);
  }
  buildStatic() {
    const chunks = new Map(); this.statics = [];
    for (const p of this.data.parts) { if (!(p.f & VISIBLE)) continue; const det = p.f & DETAIL ? 1 : 0, k = `${Math.floor(p.p[0] / STATIC)},${Math.floor(p.p[2] / STATIC)},${det}`; let c = chunks.get(k); if (!c) chunks.set(k, (c = new Mesher())); c.part(p); }
    for (const [k, c] of chunks) { const g = c.geometry(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.wmat), det = k.endsWith('1'); m.castShadow = !det; m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.statics.push({ m, det, s: g.boundingSphere }); }
  }
  buildProps() {
    const d = this.data, cells = new Map(); this.inst = []; this.depthMats = {};
    const keep = d.props.filter((p, i) => !(p.type === 'bush' || p.type === 'fern') || ((i * 0.618) % 1) < this.q.veg);
    for (const p of keep) { const plant = !!PLANTS[p.type], C = plant ? 48 : 96, k = `${p.type}|${Math.floor(p.p[0] / C)}|${Math.floor(p.p[2] / C)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    const geo = {}, fol = (this.fol = foliageMaterial(this.cut.foliage, this.q, this.time)); this.plantGeo = {};
    for (const [k, list] of cells) {
      const type = k.split('|')[0], plant = PLANTS[type]; let parts;
      if (plant) { geo[type] ??= (() => { const b = plant(this.q.plants), out = []; if (b.m) out.push([b.m.geometry(), this.wmat]); out.push([b.c.geometry(), fol]); return out; })(); this.plantGeo[type] = geo[type]; parts = geo[type]; } else parts = geo[type] ??= [[buildProp(type), this.wmat]];
      const def = PROPS[type], small = type === 'bush' || type === 'fern', max = plant ? (small ? this.q.plantDist * 0.8 : this.q.plantDist) : def.near ? 45 : def.far ? this.q.view * 0.8 : this.q.prop;
      const meshes = parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => { const qq = quatYXZ(p.yaw); im.setMatrixAt(i, mat4.compose(v.set(...p.p), q4.set(...qq), one.clone().multiplyScalar(p.scale))); if (!plant) im.setColorAt(i, new THREE.Color(p.tint)); }); im.castShadow = !small && !def.near && type !== 'fence'; im.receiveShadow = !plant || m === this.wmat; im.computeBoundingSphere(); im.matrixAutoUpdate = false; im.visible = false; this.group.add(im); return im; });
      this.inst.push({ meshes, s: meshes[0].boundingSphere, max, plant: plant && !small });
    }
    this.buildImpostors(keep.filter((p) => PLANTS[p.type] && p.type !== 'bush' && p.type !== 'fern'));
  }
  /** Distant trees: one camera-facing quad per tree, textured by photographing the real model once. */
  buildImpostors(list) {
    const types = [...new Set(list.map((p) => p.type))], R = 256; this.imps = []; if (!types.length) return;
    const rt = new THREE.WebGLRenderTarget(R * types.length, R, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60), dims = {}, r = this.renderer, tm = r.toneMapping, old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(); const unlit = new THREE.MeshBasicMaterial({ map: this.cut.foliage, alphaTest: 0.35, side: THREE.DoubleSide }), bark = new THREE.MeshBasicMaterial({ color: 0x5b4632 });
    unlit.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAo; varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = aAo;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vAo; diffuseColor.a = 1.0;'); };
    r.toneMapping = THREE.NoToneMapping; r.setClearColor(0x4d6633, 0); r.setRenderTarget(rt); r.clear(); const ac = r.autoClear; r.autoClear = false;
    types.forEach((t, i) => { sc.clear(); const box = new THREE.Box3(); for (const [g, m] of this.plantGeo[t]) { g.computeBoundingBox(); box.union(g.boundingBox); sc.add(new THREE.Mesh(g, m === this.wmat ? bark : unlit)); } const h = box.max.y + 0.2, w = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z); dims[t] = [w, h]; cam.left = -w; cam.right = w; cam.bottom = -0.2; cam.top = h; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); rt.viewport.set(i * R, 0, R, R); r.setRenderTarget(rt); r.render(sc, cam); });
    r.setRenderTarget(null); r.toneMapping = tm; r.setClearColor(old, oa); r.autoClear = ac; this.impRT = rt;
    const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.4 }); mat.onBeforeCompile = (s) => {
      s.uniforms.uCam = this.cam; s.uniforms.uNear = { value: this.q.plantDist - 6 };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCam; uniform float uNear;').replace('#include <beginnormal_vertex>', 'vec3 ipos = instanceMatrix[3].xyz; vec2 tc = uCam.xz - ipos.xz; float dl = length(tc); tc /= max(dl, 0.01); vec3 objectNormal = normalize(vec3(tc.x * 0.5, 0.75, tc.y * 0.5));').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
        .replace('#include <project_vertex>', 'float sc = length(instanceMatrix[0].xyz) * step(uNear, dl); vec3 wp = ipos + vec3(tc.y, 0.0, -tc.x) * position.x * sc + vec3(0.0, position.y * sc, 0.0); vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', '').replace('#include <shadowmap_vertex>', '');
    };
    const cells = new Map(); for (const p of list) { const k = `${p.type}|${Math.floor(p.p[0] / 240)}|${Math.floor(p.p[2] / 240)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    for (const [k, l] of cells) { const t = k.split('|')[0], i = types.indexOf(t), [w, h] = dims[t], n = types.length, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-w, -0.2, 0, w, -0.2, 0, w, h, 0, -w, h, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([i / n, 0, (i + 1) / n, 0, (i + 1) / n, 1, i / n, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); const im = new THREE.InstancedMesh(g, mat, l.length); l.forEach((p, j) => im.setMatrixAt(j, mat4.compose(v.set(...p.p), q4.identity(), one.clone().multiplyScalar(p.scale)))); im.computeBoundingSphere(); im.boundingSphere.radius += 12; im.matrixAutoUpdate = false; this.group.add(im); this.imps.push({ m: im, s: im.boundingSphere }); }
  }
  buildEntities() {
    const E = this.data.entities, by = (k) => E.filter((e) => e.kind === k); this.entSlot = []; this.doors = [];
    const glassMat = new THREE.MeshPhongMaterial({ color: 0x9fc4cc, transparent: true, opacity: 0.32, shininess: 120, specular: 0xffffff, depthWrite: false });
    const make = (list, g, m, size, shadow, tint) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((e, i) => { const mm = new THREE.Matrix4().compose(v.set(...e.p), q4.set(...e.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw2 || 0)), size(e)); im.setMatrixAt(i, mm); if (tint) im.setColorAt(i, new THREE.Color(tint)); this.entSlot[e.id] = { im, i, mm }; }); im.castShadow = shadow; im.receiveShadow = shadow; im.frustumCulled = false; this.group.add(im); };
    make(by('glass'), new THREE.BoxGeometry(1, 1, 1), glassMat, (e) => new THREE.Vector3(e.h[0] * 2, e.h[1] * 2, e.h[2] * 2), false);
    const c = new Mesher(); c.mat(M.planks, 0xd0ad78).box(0.455, 0.455, 0.455); c.mat(M.planks, 0xa9865a); for (const s of [-1, 1]) for (const t of [-1, 1]) { c.box(0.5, 0.055, 0.03, 0, t * 0.445, s * 0.47, 0.008).box(0.055, 0.5, 0.03, t * 0.445, 0, s * 0.471, 0.008).box(0.03, 0.055, 0.5, s * 0.47, t * 0.445, 0, 0.008).box(0.03, 0.5, 0.055, s * 0.471, 0, t * 0.445, 0.008).box(0.5, 0.03, 0.055, 0, s * 0.471, t * 0.445, 0.008); } for (const s of [-1, 1]) c.push(0, 0, s * 0.468, 0, 0, 0.785).box(0.56, 0.05, 0.02).pop(); make(by('crate'), c.geometry(), this.wmat, () => one, true, 0xffffff);
    const bg = buildProp('barrel'); bg.translate(0, -0.45, 0); make(by('barrel'), bg, this.wmat, () => one, true, 0xc8361f);
    for (const e of by('door')) { const w = e.h[0], h = e.h[1], d = new Mesher(); d.mat(M.planks, e.tint).box(w, h, 0.03, w, 0, 0, 0.008); for (const y of [-0.45, 0.5]) d.box(w * 0.7, h * 0.32, 0.045, w, y, 0, 0.012); d.mat(M.panel, 0xd4b46a); for (const s of [-1, 1]) d.push(w * 1.82, -0.05, s * 0.07).sphere(0.035, 0, 0, 0, 8).pop(); const m = new THREE.Mesh(d.geometry(), this.wmat), g = new THREE.Group(); g.position.set(...e.p); g.quaternion.set(...e.q); const piv = new THREE.Group(); piv.position.x = -w; piv.add(m); g.add(piv); m.castShadow = m.receiveShadow = true; this.group.add(g); const o = { g, piv, a: e.open ? 1.65 : 0, t: e.open ? 1.65 : 0, p: e.p }; piv.rotation.y = o.a; this.doors[e.id] = o; }
  }
  setEntity(id, on) { const s = this.entSlot[id]; if (s) { s.im.setMatrixAt(s.i, on ? s.mm : mat4.makeScale(0, 0, 0)); s.im.instanceMatrix.needsUpdate = true; } const d = this.doors[id]; if (d) d.t = on ? 0 : 1.65; }
  buildSigns() {
    this.signs = this.data.signs.map((s) => { const c = document.createElement('canvas'), h = 96; c.height = h; c.width = Math.min(1024, Math.round((h * s.w) / s.h)); const x = c.getContext('2d'); x.fillStyle = s.bg; x.fillRect(0, 0, c.width, h); x.strokeStyle = s.fg; x.globalAlpha = 0.55; x.lineWidth = 3; x.strokeRect(6, 6, c.width - 12, h - 12); x.globalAlpha = 1; x.fillStyle = s.fg; let fs = 56; do x.font = `700 ${fs}px "Rajdhani", "Arial Narrow", sans-serif`; while (x.measureText(s.text).width > c.width - 34 && (fs -= 3) > 12); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.text, c.width / 2, h / 2 + 3); x.globalCompositeOperation = 'multiply'; for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(120,95,70,${Math.random() * 0.22})`; x.beginPath(); x.ellipse(Math.random() * c.width, Math.random() * h, Math.random() * 60, Math.random() * 12, 0, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.q.aniso; const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshLambertMaterial({ map: t })); m.position.set(...s.p); m.rotation.y = s.yaw; this.group.add(m); return m; });
  }
  update(camera, dt, view) {
    this.time.value += dt; const c = camera.position; this.cam.value.copy(c); this.view = view;
    for (const d of this.doors) if (d && Math.abs(d.t - d.a) > 0.01) { d.a += (d.t - d.a) * Math.min(1, dt * 9); d.piv.rotation.y = d.a; }
    if ((this.cullT -= dt) <= 0) {
      this.cullT = 0.2; const far = view ?? this.q.view, k = far / this.q.view, D = (s) => Math.hypot(c.x - s.center.x, c.z - s.center.z) - s.radius;
      for (const t of this.terrain) { const d = Math.max(0, Math.hypot(Math.max(Math.abs(c.x - t.x) - 40, 0), Math.max(Math.abs(c.z - t.z) - 40, 0))); const s = d < this.q.view * 0.14 ? 1 : d < this.q.view * 0.32 ? 2 : d < this.q.view * 0.7 ? 4 : 8; if (t.lod !== s) { t.lod = s; t.m.geometry = this.terrainGeo(t, s); } t.m.visible = d < far * 1.25 + 60; }
      for (const s of this.statics) s.m.visible = D(s.s) < (s.det ? this.q.detail * k : far); for (const s of this.inst) { const on = D(s.s) < s.max * (s.plant ? this.vegCut ?? 1 : k); for (const m of s.meshes) m.visible = on; } for (const s of this.imps) s.m.visible = D(s.s) < far; for (const s of this.signs) s.visible = s.position.distanceTo(c) < this.q.prop * 1.4;
    }
    this.grass?.update(c);
    if (this.lights.length && (this.lightT -= dt) <= 0) { this.lightT = 0.35; const near = this.data.lights.map((l) => [Math.hypot(l.p[0] - c.x, (l.p[1] - c.y) * 1.5, l.p[2] - c.z), l]).sort((a, b) => a[0] - b[0]); this.lights.forEach((L, i) => { const n = near[i]; if (n && n[0] < 40) { L.position.set(...n[1].p); L.color.setHex(n[1].c); L.distance = n[1].r * 1.3; L.intensity = 14; } else L.intensity = 0; }); }
  }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { const m = o.material; if (m.map && m.map !== this.cut.foliage && m.map !== this.cut.grass) m.map.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.dispose?.(); }); for (const t of this.terrain) for (const g of Object.values(t.geo)) g.dispose(); this.heightTex.dispose(); this.ctrl.dispose(); this.impRT?.dispose(); }
}
