// Sky dome, sun light and image-based lighting for the three times of day.
import * as THREE from 'three';
import { atmosphereGLSL } from './materials.js';

const lin = (h) => new THREE.Color(h);
export const TIMES = {
  day: { el: 0.86, az: 0.9, sun: 0xfff0d6, sunI: 3.5, amb: 0xbcd8f2, gnd: 0x8b7d5c, ambI: 1.05, zenith: 0x2467b0, horizon: 0xa9c9de, glow: 0xffe3b0, glowAmt: 0.45, cloud: 0xffffff, dens: 0.00115, exp: 1.02 },
  sunset: { el: 0.24, az: 2.5, sun: 0xffb06a, sunI: 3.5, amb: 0xa2a4cc, gnd: 0x7a5c4c, ambI: 0.95, zenith: 0x35548f, horizon: 0xe8a57c, glow: 0xff8d3c, glowAmt: 0.8, cloud: 0xffd0a8, dens: 0.0014, exp: 1.08 },
  morning: { el: 0.42, az: -0.7, sun: 0xffe0b0, sunI: 3.4, amb: 0xb4d0ea, gnd: 0x83785c, ambI: 1.05, zenith: 0x3a7cba, horizon: 0xc6d3d2, glow: 0xffd08a, glowAmt: 0.65, cloud: 0xfff2de, dens: 0.0017, exp: 1.05 },
};
export function skyParams(time) {
  const t = TIMES[time] || TIMES.day, dir = new THREE.Vector3(Math.cos(t.el) * Math.sin(t.az), Math.sin(t.el), Math.cos(t.el) * Math.cos(t.az));
  return { ...t, dir, horizon: lin(t.horizon), glow: lin(t.glow), zenith: lin(t.zenith), cloud: lin(t.cloud) };
}
export class Sky {
  constructor(scene, renderer, p, q) {
    this.p = p; this.time = { value: 0 };
    const c = (o) => `vec3(${o.r.toFixed(4)}, ${o.g.toFixed(4)}, ${o.b.toFixed(4)})`, d = `vec3(${p.dir.x.toFixed(5)}, ${p.dir.y.toFixed(5)}, ${p.dir.z.toFixed(5)})`;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: this.time },
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uTime; ${atmosphereGLSL(p)}
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < ${q.pbr ? 5 : 3}; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
        void main() { vec3 d = normalize(vD); float s = max(dot(d, ${d}), 0.0), y = max(d.y, 0.0);
          vec3 c = mix(horizonColor(d), ${c(p.zenith)}, 1.0 - exp(-y * 3.4)); c += ${c(p.glow)} * (pow(s, 24.0) * 0.16 + pow(s, 220.0) * 0.6); c += vec3(1.0, 0.93, 0.8) * smoothstep(0.9994, 0.9998, s) * 22.0;
          if (d.y > 0.015) { vec2 q = d.xz / (d.y + 0.12) * 1.1 + uTime * 0.004; float f = fbm(q), g = fbm(q + ${d}.xz * 0.16); float a = smoothstep(0.47, 0.78, f) * smoothstep(0.015, 0.2, d.y); float lit = clamp(0.72 + (f - g) * 2.6, 0.35, 1.25); vec3 cc = ${c(p.cloud)} * lit * (1.0 + pow(s, 8.0) * 0.7); c = mix(c, mix(cc, horizonColor(d), 0.22), a * 0.88); }
          gl_FragColor = vec4(c, 1.0); #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace('1.0); #include', '1.0);\n#include'),
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);
    this.sun = new THREE.DirectionalLight(p.sun, p.sunI); this.sun.target = new THREE.Object3D(); scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(p.amb, p.gnd, q.pbr ? p.ambI * 0.75 : p.ambI * 1.7); scene.add(this.hemi);
    if (q.pbr) { const s = new THREE.Scene(), m = this.mesh.clone(); s.add(m); const g = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.gnd).multiplyScalar(0.8) })); g.rotation.x = -Math.PI / 2; g.position.y = -4; s.add(g); const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(s, 0, 0.1, 100).texture; pm.dispose(); scene.environment = this.env; scene.environmentIntensity = 0.62; }
    scene.fog = new THREE.FogExp2(p.horizon, p.dens * q.fog);
  }
  shadows(size, range) {
    const L = this.sun; if (L.shadow.map) { L.shadow.map.dispose(); L.shadow.map = null; } L.castShadow = size > 0; if (!size) return; this.range = range;
    L.shadow.mapSize.set(size, size); const c = L.shadow.camera; c.left = c.bottom = -range; c.right = c.top = range; c.near = 1; c.far = 420; c.updateProjectionMatrix(); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.05 * (range / 60) * (2048 / size); L.shadow.radius = 2.2;
  }
  update(cam, focus, dt) {
    this.time.value += dt; const L = this.sun, r = this.range || 60, texel = (r * 2) / (L.shadow.mapSize.x || 1024);
    // keep the shadow frustum on a texel grid so edges do not crawl while moving
    const f = focus.clone(); const m = new THREE.Matrix4().lookAt(this.p.dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(); f.applyMatrix4(inv); f.x = Math.round(f.x / texel) * texel; f.y = Math.round(f.y / texel) * texel; f.applyMatrix4(m);
    L.target.position.copy(f); L.position.copy(f).addScaledVector(this.p.dir, 200); L.target.updateMatrixWorld();
  }
}
