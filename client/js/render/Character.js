// Animated soldier. Locomotion comes from skeletal clips through THREE.AnimationMixer; aiming, reloading, climbing,
// swimming, prone and driving are layered on top with inverse kinematics so hands always stay on the weapon.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODE } from '@shared/constants.js';
import { clamp, wrapAngle, damp, smooth } from '@shared/math.js';

export const CAMOS = [
  { id: 'forest', name: 'Forest', c: [0x5c6642, 0x3a4229, 0x7f7a55, 0x2a2a20] }, { id: 'desert', name: 'Desert', c: [0xc2a67a, 0x9a7c55, 0xdcc8a0, 0x7a6448] },
  { id: 'urban', name: 'Urban', c: [0x7d858a, 0x545b60, 0xa9afb1, 0x33383c] }, { id: 'night', name: 'Nightfall', c: [0x2f3640, 0x1e232b, 0x465160, 0x14171c] },
  { id: 'crimson', name: 'Crimson', c: [0x8a2f2a, 0x5a1d1c, 0xb8564a, 0x2b1614] }, { id: 'arctic', name: 'Arctic', c: [0xdfe5e8, 0xb4bfc6, 0xf6f8f8, 0x8b98a1] },
  { id: 'ocean', name: 'Tidal', c: [0x2d7f92, 0x1c5262, 0x57b0ba, 0x12323e] }, { id: 'sunset', name: 'Sunburst', c: [0xd9762f, 0xa44a1f, 0xefb055, 0x4a2414] },
];
export const SKINS = [0xf0c7a4, 0xd9a57e, 0xb98059, 0x8d5a3b, 0x5e3b27]; export const HAIRS = [0x1d1713, 0x4a3222, 0x8c6239, 0xc9a266, 0x9a9a98, 0x7f2c1d];
export const HEADS = ['helmet3', 'cap', 'beret', 'hair_short', 'hair_bun']; export const DEFAULT_LOOK = { camo: 0, skin: 1, hair: 0, head: 0, face: 1, gear: 0 };
const GEAR = [0x6b6a4c, 0x9c8562, 0x4a5056, 0x2c3036, 0x4c5a3a];

let lib;
export async function loadSoldier() {
  if (lib) return lib; const base = import.meta.env.BASE_URL, g = await new GLTFLoader().loadAsync(base + 'models/soldier.glb'), meshes = {}; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (o.isSkinnedMesh) meshes[o.name] = o; }); const first = meshes.body, bones = first.skeleton.bones; const tex = (u, srgb) => new Promise((r) => new THREE.TextureLoader().load(base + u, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; r(t); }));
  const [camo, cloth] = await Promise.all([tex('textures/camo.webp'), tex('textures/cloth.webp')]); const root = bones.find((b) => b.name === 'DEF-hips').parent; root.updateMatrixWorld(true);
  const rest = {}; for (const b of bones) rest[b.name] = b.getWorldQuaternion(new THREE.Quaternion());
  lib = { meshes, bones, inverses: first.skeleton.boneInverses, clips: Object.fromEntries(g.animations.map((a) => [a.name, a])), rigRoot: root, rest, camo, cloth, geo: new Map() }; return lib;
}
function mergeParts(names) {
  const key = names.join('+'); if (lib.geo.has(key)) return lib.geo.get(key); const gs = names.map((n) => lib.meshes[n]?.geometry).filter(Boolean), nv = gs.reduce((a, g) => a + g.attributes.position.count, 0), ni = gs.reduce((a, g) => a + g.index.count, 0), out = new THREE.BufferGeometry();
  const spec = [['position', 3, Float32Array], ['normal', 3, Float32Array], ['uv', 2, Float32Array], ['skinIndex', 4, Uint8Array], ['skinWeight', 4, Uint8Array, true], ['_pal', 1, Uint8Array]];
  for (const [k, n, T, norm] of spec) { const a = new T(nv * n); let o = 0; for (const g of gs) { const s = g.attributes[k]; const st = s.data ? s.data.stride : n, of = s.offset || 0, arr = s.data ? s.data.array : s.array; for (let i = 0; i < s.count; i++) for (let c = 0; c < n; c++) a[o++] = arr[i * st + of + c]; } out.setAttribute(k === '_pal' ? 'aPal' : k, new THREE.BufferAttribute(a, n, !!norm)); }
  const id = new Uint16Array(ni); let o = 0, b = 0; for (const g of gs) { for (let i = 0; i < g.index.count; i++) id[o++] = g.index.array[i] + b; b += g.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(id, 1)); out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); lib.geo.set(key, out); return out;
}
export function soldierMaterial(q) {
  const pal = Array.from({ length: 16 }, () => new THREE.Vector4(1, 1, 1, 0)), tones = [new THREE.Color(), new THREE.Color(), new THREE.Color()], rim = { value: new THREE.Vector4(0, 0, 0, 0) }, hit = { value: 0 };
  const m = q.pbr ? new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMapIntensity: 0.9 }) : new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPal: { value: pal }, uTone: { value: tones }, uCamo: { value: lib.camo }, uCloth: { value: lib.cloth }, uRim: rim, uHit: hit });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPal; uniform vec4 uPal[16]; varying vec4 vPal; varying vec2 vU; varying float vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\n int pi = int(aPal + 0.5); vPal = uPal[pi]; vU = uv; vId = aPal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPal; varying vec2 vU; varying float vId; uniform vec3 uTone[3]; uniform sampler2D uCamo; uniform sampler2D uCloth; uniform vec4 uRim; uniform float uHit;')
      .replace('#include <map_fragment>', `vec3 cm = texture2D(uCamo, vU * 0.62).rgb, cl = texture2D(uCloth, vU * 0.8).rgb; vec3 base = vPal.rgb; float ca = clamp(vPal.a, 0.0, 1.0); vec3 cc = mix(mix(mix(base, uTone[0], cm.r), uTone[1], cm.g), uTone[2], cm.b); base = mix(base, cc, ca); float id = floor(vId + 0.5); float fabric = (id >= 1.0 && id <= 4.0) || id == 7.0 || id == 12.0 ? 1.0 : 0.0; base *= 1.0 + (cl.b - 0.5) * 0.35 * fabric; diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = id == 11.0 ? 0.08 : id == 8.0 ? 0.42 : id == 0.0 ? 0.52 : id == 13.0 ? 0.15 : id == 5.0 || id == 6.0 ? 0.6 : 0.88;')
      .replace('#include <normal_fragment_maps>', q.pbr ? 'if (fabric > 0.5) { vec3 cn = cl * 2.0 - 1.0; normal = normalize(normal + (viewMatrix * vec4(cn.x * 0.42, cn.y * 0.3, cn.x * 0.2, 0.0)).xyz); }' : '')
      .replace('#include <emissivemap_fragment>', 'float rimk = pow(1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0), 2.6); totalEmissiveRadiance += uRim.rgb * uRim.a * rimk + diffuseColor.rgb * 0.045 + vec3(1.0, 0.25, 0.15) * uHit * 0.5;');
  };
  m.customProgramCacheKey = () => 'soldier' + (q.pbr ? 1 : 0); m.userData = { pal, tones, rim, hit }; return m;
}
const col = new THREE.Color(); const setPal = (p, i, hex, camo = 0, k = 1) => { col.setHex(hex); p[i].set(col.r * k, col.g * k, col.b * k, camo); };
export function dress(mat, look, accent) {
  const { pal, tones } = mat.userData, C = CAMOS[look.camo % CAMOS.length].c, G = GEAR[look.gear % GEAR.length]; tones.forEach((t, i) => t.setHex(C[i + 1]));
  setPal(pal, 0, SKINS[look.skin % SKINS.length]); setPal(pal, 1, C[0], 1); setPal(pal, 2, C[0], 1, 0.92); setPal(pal, 3, G); setPal(pal, 4, G, 0, 0.86); setPal(pal, 5, 0x3a2f27); setPal(pal, 6, 0x35352f); setPal(pal, 7, G, 0, 0.95); setPal(pal, 8, 0x1c1e20); setPal(pal, 9, accent ?? 0xd98a2b); setPal(pal, 10, HAIRS[look.hair % HAIRS.length]); setPal(pal, 11, 0x26343f); setPal(pal, 12, G, 0, 0.62); setPal(pal, 13, 0xf2f0ea); setPal(pal, 14, SKINS[look.skin % SKINS.length], 0, 0.72); pal[14].x *= 1.18; setPal(pal, 15, 0x33352f);
}

const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), RX = V(1, 0, 0);
const t1 = Q(), t2 = Q(), t3 = Q(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), M = new THREE.Matrix4();
const N = { hips: 'DEF-hips', s1: 'DEF-spine001', s2: 'DEF-spine002', s3: 'DEF-spine003', neck: 'DEF-neck', head: 'DEF-head' }; for (const s of 'LR') Object.assign(N, { ['sh' + s]: 'DEF-shoulder' + s, ['ua' + s]: 'DEF-upper_arm' + s, ['fa' + s]: 'DEF-forearm' + s, ['ha' + s]: 'DEF-hand' + s, ['th' + s]: 'DEF-thigh' + s, ['si' + s]: 'DEF-shin' + s, ['fo' + s]: 'DEF-foot' + s, ['to' + s]: 'DEF-toe' + s });
const basis = (y, z) => { a3.copy(y).normalize(); a4.copy(z).addScaledVector(a3, -z.dot(a3)).normalize(); a2.crossVectors(a3, a4); return Q().setFromRotationMatrix(M.makeBasis(a2, a3, a4)); };

export class Character {
  constructor(q, look = DEFAULT_LOOK, accent = 0xd98a2b) {
    this.q = q; this.group = new THREE.Group(); this.inner = new THREE.Group(); this.inner.rotation.y = Math.PI; this.group.add(this.inner);
    const map = new Map(), clone = (o) => { const c = o.clone(false); map.set(o, c); for (const k of o.children) if (k.isBone) c.add(clone(k)); return c; }; this.rig = clone(lib.rigRoot); this.inner.add(this.rig);
    this.bones = lib.bones.map((b) => map.get(b)); this.skeleton = new THREE.Skeleton(this.bones, lib.inverses); this.b = {}; for (const [k, n] of Object.entries(N)) { this.b[k] = this.bones.find((x) => x.name === n); if (!this.b[k]) throw new Error('bone ' + n); } this.fingers = this.bones.filter((x) => /f_|thumb/.test(x.name));
    this.mat = soldierMaterial(q); this.body = this.mesh(); this.headM = this.mesh(); this.far = this.mesh(); this.far.visible = false; this.look = look; this.accent = accent; this.gearKey = ''; this.setGear({ helmet: 0, vest: 0, pack: 0, jet: 1 }); this.setLook(look, accent);
    this.mixer = new THREE.AnimationMixer(this.rig); this.act = {}; for (const k of ['idle', 'walk', 'jog', 'sprint', 'crouch', 'jump']) { const a = (this.act[k] = this.mixer.clipAction(lib.clips[k])); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); } this.act.jump.paused = true; this.act.jump.time = 0.46; const d = (this.act.death = this.mixer.clipAction(lib.clips.death)); d.setLoop(THREE.LoopOnce); d.clampWhenFinished = true;
    this.phase = 0; this.w = { idle: 1, walk: 0, jog: 0, sprint: 0, crouch: 0, jump: 0 }; this.lower = 0; this.aimW = 0; this.recoil = 0; this.recoilUp = 0; this.pitch = 0; this.lie = 0; this.sit = 0; this.stepSide = 0; this.t = Math.random() * 9; this.flinch = 0; this.weapon = null; this.gun = new THREE.Group(); this.inner.add(this.gun); this.restFingers(); this.landK = 0; this.deadT = 0; this.throwK = 0;
  }
  mesh() { const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.mat); m.bind(this.skeleton, new THREE.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6); this.inner.add(m); return m; }
  setGear(g) {
    const L = this.look, head = g.helmet ? 'helmet' + g.helmet : HEADS[L.head % HEADS.length], hairs = /helmet|beret/.test(head) || head === 'cap' ? 'hair_short' : head, key = [g.helmet, g.vest, g.pack, g.jet, L.head, L.face].join(); if (key === this.gearKey) return; this.gearKey = key; this.gear = g;
    const body = ['body', g.vest ? 'vest' + g.vest : 'vest1', g.pack ? 'pack' + g.pack : g.jet ? 'jet' : 'pack1'], hd = ['head', hairs, ...(head !== hairs ? [head] : []), ...(L.face === 1 ? ['mask'] : L.face === 2 ? ['glasses'] : L.face === 3 ? ['mask', 'glasses'] : [])];
    this.body.geometry = mergeParts(body); this.headM.geometry = mergeParts(hd); this.far.geometry = mergeParts([...body, ...hd].map((n) => n + '_lod1'));
  }
  setLook(look, accent) { this.look = look; if (accent !== undefined) this.accent = accent; dress(this.mat, look, this.accent); const g = this.gear; this.gearKey = ''; this.setGear(g); }
  setWeapon(model) { if (this.weapon === model) return; if (this.weapon) this.gun.remove(this.weapon.group); this.weapon = model; if (model) this.gun.add(model.group); }
  restFingers() { // curl once: clips do not touch the fingers
    for (const f of this.fingers) { const L = /L$/.test(f.name), th = /thumb/.test(f.name), k = +f.name.match(/0(\d)/)[1], r = lib.rest[f.name], axis = V(0, 0, L ? -1 : 1).applyQuaternion(t1.copy(r).invert()); if (th) axis.copy(V(k === 1 ? -0.9 : 0, L ? 1 : -1, k === 1 ? (L ? -0.6 : 0.6) : 0)).applyQuaternion(t1); f.quaternion.multiply(t2.setFromAxisAngle(axis.normalize(), th ? [0.55, 0.45, 0.5][k - 1] : [0.75, 1.15, 0.75][k - 1])); }
  }
  lod(dist, fp) { const far = dist > this.q.charFar && !fp; this.far.visible = far; this.body.visible = !far; this.headM.visible = !far && !fp; const sh = dist < this.q.shadowRange * 1.3; this.body.castShadow = this.far.castShadow = sh; }
  fire(k) { this.recoil = Math.min(1.4, this.recoil + k); this.recoilUp = Math.min(1.2, this.recoilUp + k * 0.6); }

  // --- model-space helpers -------------------------------------------------
  /** Sets a bone's model-space rotation given its parent's. */
  put(bone, parentQ, q) { bone.quaternion.copy(t1.copy(parentQ).invert()).multiply(q); return q; }
  aim(name, dir, twistFrom) { // swing from the rest pose so the limb's own axis points along dir
    const r = lib.rest[N[name]]; a1.set(0, 1, 0).applyQuaternion(r); return Q().setFromUnitVectors(a1, a2.copy(dir).normalize()).multiply(twistFrom ?? r);
  }
  posOf(name) { return this.mp[name]; }
  chain() { // model-space rotations and positions of the trunk after the mixer has run
    const q = (this.mq = {}), p = (this.mp = {}), b = this.b, rq = this.rig.quaternion, step = (k, par, pq, pp) => { q[k] = Q().copy(pq).multiply(b[k].quaternion); p[k] = V().copy(b[k].position).applyQuaternion(pq).add(pp); void par; };
    q.root = rq.clone(); p.root = V(); step('hips', 'root', q.root, p.root); step('s1', 'hips', q.hips, p.hips); step('s2', 's1', q.s1, p.s1); step('s3', 's2', q.s2, p.s2); step('neck', 's3', q.s3, p.s3); step('head', 'neck', q.neck, p.neck); for (const s of 'LR') step('sh' + s, 's3', q.s3, p.s3);
  }
  ik(side, target, handQ, pole, w = 1) {
    const b = this.b, S = V().copy(b['ua' + side].position).applyQuaternion(this.mq['sh' + side]).add(this.mp['sh' + side]), L1 = 0.274, L2 = 0.273, d = V().subVectors(target, S); let D = d.length(); const mx = L1 + L2 - 0.004; if (D > mx) { d.multiplyScalar(mx / D); D = mx; } if (D < 0.08) { d.setLength(0.08); D = 0.08; }
    const dir = d.clone().normalize(), ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), h = Math.sqrt(1 - ca * ca) * L1, pl = V().copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), E = V().copy(S).addScaledVector(dir, ca * L1).addScaledVector(pl, h), T = V().copy(S).add(d);
    const uq = this.aim('ua' + side, a4.subVectors(E, S).clone()), fq = this.aim('fa' + side, V().subVectors(T, E)); const blend = (bone, pq, q) => { const old = Q().copy(pq).multiply(bone.quaternion), r = w >= 1 ? q : old.slerp(q, w); this.put(bone, pq, r); return r; };
    const u = blend(b['ua' + side], this.mq['sh' + side], uq), f = blend(b['fa' + side], u, fq); if (handQ) blend(b['ha' + side], f, handQ); return E;
  }
  /** Hand rotation with fingers along `f` and the palm facing `p`. */
  hand(side, f, p) { const r = lib.rest[N['ha' + side]], inv = t1.copy(r).invert(), pl = V(0, -1, 0).applyQuaternion(inv), local = basis(V(0, 1, 0), pl); return basis(f, p).multiply(local.invert()); }

  /**
   * s: { vx, vz (world), yaw, pitch, stance, mode, ads, firing, reload 0..1 | -1, swap 0..1 | -1, throwing 0..1 | -1, heal, dead, seat, ground, sprint }
   * fpGun: optional { p, q } in inner space that pins the weapon to the first-person camera.
   */
  update(dt, s, fpGun) {
    this.t += dt; const g = this.group; g.rotation.y = s.yaw; const b = this.b;
    if (s.dead) return this.updateDeath(dt, s);
    if (this.deadT > 0) { this.deadT = 0; this.act.death.stop(); this.gun.visible = true; this.inner.position.set(0, 0, 0); this.inner.rotation.set(0, Math.PI, 0); }
    // --- locomotion weights
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), fwd = -(s.vx * sn + s.vz * cs), right = s.vx * cs - s.vz * sn, sp = Math.hypot(fwd, right), air = s.mode === MODE.AIR || s.mode === MODE.JET || s.mode === MODE.VAULT, W = { idle: 0, walk: 0, jog: 0, sprint: 0, crouch: 0, jump: 0 };
    let back = false, turn = 0; if (sp > 0.25 && !air) { turn = Math.atan2(-right, fwd); if (Math.abs(turn) > 1.85) { back = true; turn = wrapAngle(turn + Math.PI); } turn = clamp(turn, -1.35, 1.35); } this.lower = damp(this.lower, turn, 11, dt);
    let rate = 1; const special = s.mode === MODE.SWIM || s.mode === MODE.LADDER || s.mode === MODE.VEHICLE;
    if (air) W.jump = 1; else if (special || s.stance === 2) W.idle = 1; else if (s.stance === 1 && s.mode !== MODE.SLIDE) { const m = clamp(sp / 1.2, 0, 1); W.crouch = 1 - 0.42 * m; W.jog = 0.42 * m; rate = m > 0.05 ? clamp(sp / 2.9, 0.35, 1.5) : 0; }
    else if (s.mode === MODE.SLIDE) W.crouch = 1; else { const wk = smooth(0.15, 0.9, sp) * (1 - smooth(1.3, 3.2, sp)), jg = smooth(1.3, 3.2, sp) * (1 - smooth(5.7, 6.9, sp)), sr = smooth(5.7, 6.9, sp); W.walk = wk; W.jog = jg; W.sprint = sr; W.idle = Math.max(0, 1 - wk - jg - sr); const nat = (wk * 1.06 + jg * 5.84 + sr * 8.87) / Math.max(0.001, wk + jg + sr); rate = nat > 0.01 ? clamp(sp / nat, 0, 2.1) : 0; }
    const cyc = 1 / (W.walk * 1.333 + W.jog * 0.917 + W.sprint * 0.667 + W.crouch * 2 + (W.idle + W.jump) * 1); this.phase = (this.phase + dt * rate * cyc * (back ? -1 : 1) + 10) % 1;
    const kf = 1 - Math.exp(-13 * dt); for (const k in W) { this.w[k] += (W[k] - this.w[k]) * kf; const a = this.act[k]; a.setEffectiveWeight(this.w[k] < 0.004 ? 0 : this.w[k]); if (k !== 'idle' && k !== 'jump') a.time = this.phase * a.getClip().duration; } if (s.stance === 1 && sp < 0.3) this.act.crouch.time = 0.12;
    this.mixer.update(dt); if (rate === 0 || !(sp > 0.25)) { /* idle keeps breathing through its own clip */ }
    // foot-fall events for audio
    const side = this.phase < 0.5 ? 0 : 1; this.footfall = side !== this.stepSide && sp > 0.8 && !air && !special; this.stepSide = side;

    this.lie = damp(this.lie, s.stance === 2 ? 1 : 0, 9, dt); this.landK = damp(this.landK, s.landed ? 1 : 0, s.landed ? 25 : 7, dt); this.pitch = damp(this.pitch, s.pitch, 26, dt); this.recoil *= Math.exp(-15 * dt); this.recoilUp *= Math.exp(-9 * dt); this.flinch *= Math.exp(-9 * dt);
    this.inner.position.y = 0; const swim = s.mode === MODE.SWIM; this.swimK = damp(this.swimK || 0, swim ? 1 : 0, 7, dt); const rx = b.hips;
    this.chain(); const q = this.mq;
    // --- whole-body poses
    if (this.lie > 0.02 || this.swimK > 0.02) { const k = Math.max(this.lie, this.swimK * 0.86), tilt = t2.setFromAxisAngle(RX, 1.45 * k); const flat = Q().copy(tilt).multiply(lib.rest[N.hips]); q.hips.slerp(flat, k); this.put(rx, q.root, q.hips); const hy = 0.9 * (1 - k) + (this.swimK > this.lie ? 0.98 : 0.16) * k; this.mp.hips.y = hy; this.mp.hips.z = 0.42 * k * -1; rx.position.copy(a1.copy(this.mp.hips).applyQuaternion(t1.copy(q.root).invert())); this.legsProne(k, s, sp); }
    if (s.mode === MODE.VEHICLE) this.sitPose(s); else if (s.mode === MODE.SLIDE) this.slidePose(); else if (s.mode === MODE.LADDER) this.ladderLegs(s); else if (s.mode === MODE.JET) this.jetLegs(s, fwd, right);
    if (this.landK > 0.03 && !special) { this.inner.position.y = -0.13 * this.landK; }
    // turn the hips towards the direction of travel, keep the chest on target
    if (Math.abs(this.lower) > 0.01 && this.lie < 0.5 && !special) { q.hips.premultiply(t2.setFromAxisAngle(UP, this.lower)); this.put(rx, q.root, q.hips); }
    const sprinting = this.w.sprint > 0.5 && !s.ads && !s.firing, busy = s.reload >= 0 || s.throwing >= 0 || s.swap >= 0; const want = s.mode === MODE.LADDER || swim || (s.seat === 0) ? 0 : s.ads || s.firing || busy ? 1 : sprinting ? 0.0 : 0.62; this.aimW = damp(this.aimW, want, want > this.aimW ? 17 : 8, dt); const A = this.aimW;
    const px = this.lie > 0.3 ? this.pitch * 0.6 : this.pitch, blade = -0.38 * (1 - this.lie) * (this.weapon?.long === false ? 0.3 : 1), chestYaw = blade * A; const ups = this.lie * 0.62 + this.swimK * 0.3; const kk = s.mode === MODE.VEHICLE ? 0.9 : 0.25 + 0.65 * Math.max(A, 0.45);
    const spine = (name, par, py, k) => { const tgt = Q().setFromAxisAngle(UP, chestYaw * k).multiply(t2.setFromAxisAngle(RX, (-px * 0.8 + 0.07 + this.flinch * 0.1) * k * (this.lie > 0.5 ? 0 : 1) + (this.lie > 0.02 || this.swimK > 0.02 ? 1.45 * Math.max(this.lie, this.swimK * 0.86) - ups * k * (this.lie > this.swimK ? 1.25 : 0.7) : 0))).multiply(lib.rest[N[name]]); const cur = Q().copy(q[par]).multiply(b[name].quaternion); cur.slerp(tgt, Math.max(kk, this.lie)); q[name] = this.put(b[name], q[par], cur); this.mp[name] = V().copy(b[name].position).applyQuaternion(q[par]).add(this.mp[par]); void py; };
    spine('s1', 'hips', 0, 0.3); spine('s2', 's1', 0, 0.65); spine('s3', 's2', 0, 1);
    for (const x of 'LR') { q['sh' + x] = Q().copy(q.s3).multiply(b['sh' + x].quaternion.copy(lib.meshes.body.skeleton ? this.restLocal('sh' + x, 's3') : b['sh' + x].quaternion)); this.mp['sh' + x] = V().copy(b['sh' + x].position).applyQuaternion(q.s3).add(this.mp.s3); }
    // head looks where the player looks
    this.mp.neck = V().copy(b.neck.position).applyQuaternion(q.s3).add(this.mp.s3); const look = Q().setFromAxisAngle(UP, 0).multiply(t2.setFromAxisAngle(RX, clamp(-this.pitch, -0.9, 0.9) * 0.9 + (s.ads ? 0.1 : 0))); if (s.ads) look.multiply(t3.setFromAxisAngle(V(0, 0, 1), 0.16)); q.neck = this.put(b.neck, q.s3, Q().copy(q.s3).multiply(this.restLocal('neck', 's3')).slerp(look.clone().multiply(lib.rest[N.neck]), 0.5)); this.put(b.head, q.neck, look.multiply(lib.rest[N.head]));
    this.weaponPose(dt, s, A, sprinting, fpGun);
  }
  restLocal(name, par) { this.rl ??= {}; return (this.rl[name] ??= Q().copy(lib.rest[N[par]]).invert().multiply(lib.rest[N[name]])); }

  weaponPose(dt, s, A, sprinting, fp) {
    const q = this.mq, chest = this.mp.s3, W = this.weapon, gun = this.gun; const lad = s.mode === MODE.LADDER, swim = s.mode === MODE.SWIM, drive = s.seat === 0;
    if (lad || swim || drive || !W) { gun.visible = !!W && !drive && !swim; if (W && lad) { gun.position.set(0.02, chest.y - 0.02, chest.z - 0.24); gun.quaternion.setFromEuler(new THREE.Euler(-0.9, Math.PI / 2, 0)); } return this.freeHands(s, lad, swim, drive); }
    gun.visible = true; const S = V().copy(this.b.uaR.position).applyQuaternion(q.shR).add(this.mp.shR), long = W.long, px = this.lie > 0.5 ? this.pitch * 0.8 : this.pitch;
    // aimed: stock in the shoulder, barrel along the view direction
    const r = this.recoil, sway = Math.sin(this.t * 1.7) * 0.006, aimQ = Q().setFromAxisAngle(UP, sway * 0.6).multiply(t2.setFromAxisAngle(RX, -px - this.recoilUp * 0.075 + sway)), aimP = V(long ? 0.055 : 0.13, long ? 0.02 : 0.055, long ? 0.02 : 0.3).add(V(0, W.stockDrop || 0, 0)); if (long) aimP.addScaledVector(V(0, 0, 1), W.stock); aimP.z -= r * 0.045; aimP.applyQuaternion(t3.setFromAxisAngle(RX, -px)); aimP.add(S).add(V(long ? 0.015 : 0.05, 0.0, 0.0));
    // relaxed: barrel low across the body; sprint: tucked high
    const bob = Math.sin(this.phase * Math.PI * 4) * 0.018, sk = this.w.sprint; const lowQ = Q().setFromEuler(new THREE.Euler(long ? 0.62 - sk * 1.05 : 0.7, long ? 0.78 - sk * 0.12 : 0.35, 0, 'YXZ')), lowP = V(-0.09 + bob * sk, (long ? -0.165 : -0.2) + bob + sk * 0.02, long ? 0.21 : 0.26).add(chest); lowP.y += 0.0; if (s.mode === MODE.VEHICLE) lowP.y += 0.05;
    const Aw = smooth(0, 1, A), P = lowP.lerp(aimP, Aw), G = lowQ.slerp(aimQ, Aw);
    if (s.swap >= 0) { const k = Math.sin(clamp(s.swap, 0, 1) * Math.PI); P.y -= 0.26 * k; P.x -= 0.05 * k; G.multiply(t1.setFromAxisAngle(RX, 0.95 * k)); }
    let rl = 0; if (s.reload >= 0) { rl = smooth(0, 0.14, s.reload) * (1 - smooth(0.86, 1, s.reload)); G.multiply(t1.setFromAxisAngle(V(0, 0, 1), -0.42 * rl)).multiply(t2.setFromAxisAngle(RX, -0.22 * rl)); P.y -= 0.05 * rl; P.z += 0.02 * rl; }
    if (s.throwing >= 0) { const k = Math.sin(clamp(s.throwing, 0, 1) * Math.PI); P.y -= 0.16 * k; G.multiply(t1.setFromAxisAngle(RX, 0.7 * k)); }
    if (fp) { P.copy(fp.p); G.copy(fp.q); if (rl || s.reload >= 0) { G.multiply(t1.setFromAxisAngle(V(0, 0, 1), -0.5 * rl)); P.y -= 0.045 * rl; } }
    gun.position.copy(P); gun.quaternion.copy(G); const at = (v) => V(v[0], v[1], v[2]).applyQuaternion(G).add(P), dir = (x, y, z) => V(x, y, z).applyQuaternion(G);
    // right hand on the grip: fingers wrap forward, palm facing in
    const rh = at([-0.022, 0.012 - 0.0, -0.075]), rq = this.hand('R', dir(0.18, -0.30, 1).normalize(), dir(1, 0.05, -0.1)); this.ik('R', rh, rq, V(-0.55, -1, -0.25).applyQuaternion(t1.setFromAxisAngle(RX, this.lie * 0.2)));
    // left hand: fore-end, magazine while reloading, or the grenade arc
    let lt = at([0.03, W.fore[1] - (fp ? 0.062 : 0.028), W.fore[2] - 0.055]), lf = dir(-0.35, 0.28, 1).normalize(), lp = dir(-0.45, 1, -0.1); if (!long) { lt = at([0.034, -0.02, -0.05]); lf = dir(-0.35, -0.2, 1).normalize(); lp = dir(-1, 0.1, 0); }
    W.setReload(s.reload); if (s.reload >= 0) { const k = s.reload, m = at([W.magPos[0] + 0.02, W.magPos[1] - 0.075, W.magPos[2] - 0.05]), pouch = V(0.12, 1.12, 0.17).add(V(0, chest.y - 1.315, chest.z + 0.005)), bolt = at([0.05, 0.05, W.bolt ?? 0.02]); const path = [[0, lt], [0.16, m], [0.24, m], [0.42, pouch], [0.5, pouch], [0.68, m], [0.74, m], [0.84, bolt], [0.9, bolt], [1, lt]]; let i = 0; while (i < path.length - 2 && k > path[i + 1][0]) i++; lt = V().lerpVectors(path[i][1], path[i + 1][1], smooth(path[i][0], path[i + 1][0], k)); const hk = smooth(0.05, 0.16, k) * (1 - smooth(0.9, 1, k)); lf.lerp(dir(-0.75, 0.55, 0.35), hk).normalize(); lp.lerp(dir(-0.6, 0.4, -0.9), hk); }
    if (s.throwing >= 0) { const k = clamp(s.throwing, 0, 1), wind = smooth(0, 0.4, k) * (1 - smooth(0.45, 0.7, k)), rel = smooth(0.42, 0.62, k) * (1 - smooth(0.75, 1, k)); const base = V().copy(this.mp.shL); lt = lt.multiplyScalar(Math.max(0, 1 - wind - rel)).addScaledVector(V(0.3, 0.32, -0.28).add(base), wind).addScaledVector(V(0.1, 0.18, 0.52).add(base), rel); lf.lerp(V(0, 1, 0.2), Math.min(1, wind + rel)).normalize(); lp.lerp(V(0, 0, 1), Math.min(1, wind + rel)); }
    if (s.heal > 0) { lt = V().copy(chest).add(V(0.06 + Math.sin(this.t * 9) * 0.05, -0.14, 0.24)); lf.set(-0.8, 0.1, 0.4).normalize(); lp.set(0, 0, -1); }
    this.ik('L', lt, this.hand('L', lf, lp), V(0.75, -1, -0.1));
  }
  freeHands(s, lad, swim, drive) {
    const c = this.mp.s3, t = this.t; if (lad) { const k = (this.ladK = ((this.ladK || 0) + (s.vy || 0) * 0.016 * 1.4) % 1), h = (o) => { const f = (((k + o) % 1) + 1) % 1; return f < 0.5 ? f * 2 : 2 - f * 2; }; for (const [x, sg, o] of [['L', 1, 0], ['R', -1, 0.5]]) this.ik(x, V(sg * 0.2, c.y + 0.02 + 0.38 * h(o), 0.36), this.hand(x, V(0, 1, 0.3), V(0, 0, 1)), V(sg * 0.8, -1, -0.2)); }
    else if (swim) { for (const [x, sg] of [['L', 1], ['R', -1]]) { const f = ((t * 0.75) % 1), out = smooth(0.25, 0.75, f), reach = 0.52 - 0.42 * out; this.ik(x, V(sg * (0.1 + 0.46 * Math.sin(out * Math.PI)), c.y + 0.02 - 0.1 * Math.sin(out * Math.PI), c.z + reach + 0.12), this.hand(x, V(sg * 0.2, 0, 1), V(sg * 0.5, -0.8, 0)), V(sg, -0.4, 0)); } }
    else if (drive) { const st = s.steer || 0; for (const [x, sg] of [['L', 1], ['R', -1]]) this.ik(x, V(sg * 0.17, c.y - 0.2 + sg * st * 0.09, c.z + 0.4), this.hand(x, V(-sg * 0.3, 0.4, 1).normalize(), V(-sg * 0.7, -0.5, 0.3)), V(sg * 0.9, -1, 0)); }
  }
  leg(side, thigh, shin, footPitch = 0) { const h = this.mq.hips, tq = this.aim('th' + side, thigh), sq = this.aim('si' + side, shin); this.put(this.b['th' + side], h, tq); this.put(this.b['si' + side], tq, sq); this.put(this.b['fo' + side], sq, Q().setFromAxisAngle(RX, footPitch).multiply(lib.rest[N['fo' + side]])); }
  legsProne(k, s, sp) { const swim = this.swimK > this.lie, ph = swim ? this.t * 7 : this.phase * Math.PI * 2, a = swim ? 0.32 : clamp(sp, 0, 1.2) * 0.28; if (sp > 0.1 && !swim) this.phase = (this.phase + 0.012 * sp) % 1; for (const [x, sg] of [['L', 1], ['R', -1]]) { const w = Math.sin(ph) * sg, th = V(sg * (0.16 + (swim ? 0 : 0.1)), swim ? w * a : 0.02, -1), sh = V(sg * 0.1, swim ? w * a * 0.6 + 0.1 : 0.03 + Math.max(0, w) * a, -1); const old = [this.b['th' + x], this.b['si' + x], this.b['fo' + x]].map((o) => o.quaternion.clone()); this.leg(x, th, sh, 1.2); [this.b['th' + x], this.b['si' + x], this.b['fo' + x]].forEach((o, i) => o.quaternion.copy(old[i].slerp(o.quaternion, k))); } }
  sitPose(s) { const bike = s.bike, y = bike ? 0.62 : 0.42; this.mq.hips.copy(t2.setFromAxisAngle(RX, bike ? 0.32 : -0.12)).multiply(lib.rest[N.hips]); this.put(this.b.hips, this.mq.root, this.mq.hips); this.mp.hips.set(0, y, 0); this.b.hips.position.copy(a1.copy(this.mp.hips).applyQuaternion(t1.copy(this.mq.root).invert())); for (const [x, sg] of [['L', 1], ['R', -1]]) this.leg(x, V(sg * (bike ? 0.35 : 0.14), bike ? -0.42 : 0.1, 1), V(sg * 0.05, -1, bike ? -0.35 : 0.42), bike ? 0.1 : -0.25); }
  slidePose() { this.mq.hips.copy(t2.setFromAxisAngle(RX, -0.62)).multiply(lib.rest[N.hips]); this.put(this.b.hips, this.mq.root, this.mq.hips); this.mp.hips.set(0, 0.3, -0.18); this.b.hips.position.copy(a1.copy(this.mp.hips).applyQuaternion(t1.copy(this.mq.root).invert())); this.leg('L', V(0.12, -0.05, 1), V(0.05, -0.2, 1), -0.5); this.leg('R', V(-0.35, 0.35, 0.9), V(0.1, -1, -0.15), 0.2); }
  ladderLegs(s) { const k = this.ladK || 0, h = (o) => { const f = (((k + o) % 1) + 1) % 1; return f < 0.5 ? f * 2 : 2 - f * 2; }; for (const [x, sg, o] of [['L', 1, 0.5], ['R', -1, 0]]) { const u = h(o); this.leg(x, V(sg * 0.15, -1 + u * 0.75, 0.25 + u * 0.75), V(sg * 0.02, -1, -0.12 - u * 0.25), 0.15); } void s; }
  jetLegs(s, f, r) { const w = Math.sin(this.t * 5) * 0.05, lean = clamp(f * 0.05, -0.3, 0.34); this.mq.hips.premultiply(t2.setFromAxisAngle(RX, lean)).premultiply(t3.setFromAxisAngle(V(0, 0, 1), clamp(r * 0.03, -0.25, 0.25))); this.put(this.b.hips, this.mq.root, this.mq.hips); this.leg('L', V(0.12, -1, 0.35 - lean + w), V(0.05, -1, -0.5 - lean), 0.7); this.leg('R', V(-0.12, -1, -0.02 - lean - w), V(-0.05, -1, -0.62 - lean), 0.8); }
  updateDeath(dt, s) {
    if (this.deadT === 0) { this.act.death.reset().play(); this.act.death.setEffectiveWeight(1); this.w = { idle: 0, walk: 0, jog: 0, sprint: 0, crouch: 0, jump: 0 }; for (const k in this.w) this.act[k].setEffectiveWeight(0); this.fall = { x: s.deathDir?.[0] || 0, z: s.deathDir?.[1] || 0 }; this.act.death.timeScale = 1.35; }
    this.deadT += dt; this.mixer.update(dt); const k = 1 - Math.exp(-3.2 * this.deadT), slide = V(this.fall.x, 0, this.fall.z).multiplyScalar(0.9 * k).applyAxisAngle(UP, -this.group.rotation.y); this.inner.position.copy(slide); this.inner.rotation.set(0, Math.PI + (this.fall.x || this.fall.z ? 0.35 * Math.sin(this.deadT * 2) * Math.exp(-this.deadT) : 0), 0);
    if (this.weapon) { const q = clamp(this.deadT * 1.8, 0, 1); this.gun.position.set(-0.35 - 0.2 * q, Math.max(0.05, 1.2 - 5 * this.deadT * this.deadT), 0.35 + 0.25 * q); this.gun.quaternion.setFromEuler(new THREE.Euler(0, 0.6, 1.55 * q)); }
  }
  /** World position of the muzzle. */
  muzzle(out) { const W = this.weapon; if (!W) return out.copy(this.group.position).setY(this.group.position.y + 1.3); this.gun.updateWorldMatrix(true, false); return out.set(0, W.sightY ? W.boreY : 0.03, W.muzzleZ).applyMatrix4(this.gun.matrixWorld); }
  dispose() { this.group.parent?.remove(this.group); this.mat.dispose(); this.skeleton.dispose(); }
}
