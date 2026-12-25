// GPU grass: a fixed set of tufts wraps around the camera; the vertex shader plants them on the terrain.
import * as THREE from 'three';
const LEVEL = { 1: [30, 3600], 2: [46, 9500], 3: [64, 20000] };
export class Grass {
  constructor(data, heightTex, ctrl, map, q, time, cam) {
    const [R, n] = LEVEL[q.grass], g = new THREE.InstancedBufferGeometry(), P = [], U = [], N = [], I = [];
    for (let k = 0; k < 2; k++) { const a = k * 1.57 + 0.4, c = Math.cos(a) * 0.62, s = Math.sin(a) * 0.62, b = P.length / 3; P.push(-c, 0, -s, c, 0, s, c, 0.62, s, -c, 0.62, -s); U.push(0, 1, 0.42, 1, 0.42, 0, 0, 0); for (let i = 0; i < 4; i++) N.push(0, 1, 0); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = Math.random() * R * 2; o[i * 4 + 1] = Math.random() * R * 2; o[i * 4 + 2] = Math.random(); o[i * 4 + 3] = Math.random(); } g.setAttribute('aOff', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide }), S = (data.half * 2).toFixed(1), tx = (data.grid / (data.grid + 1)).toFixed(6);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: time, uCam: cam, uH: { value: heightTex }, uCtrl: { value: ctrl } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aOff; uniform float uTime; uniform vec3 uCam; uniform sampler2D uH; uniform sampler2D uCtrl; varying vec3 vTone;\n float hh(vec2 p) { return texture2D(uH, p / ${S} * ${tx} + 0.5).r; }`)
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x = uv.x + floor(aOff.w * 3.0) * 0.19;')
        .replace('#include <begin_vertex>', `vec2 L = vec2(${(R * 2).toFixed(1)}); vec2 w = mod(aOff.xy - uCam.xz, L) - L * 0.5 + uCam.xz; float y = hh(w); float sl = abs(hh(w + vec2(1.2, 0.0)) - y) + abs(hh(w + vec2(0.0, 1.2)) - y); vec4 ct = texture2D(uCtrl, w / ${S} + 0.5);
          float d = distance(w, uCam.xz) / ${R.toFixed(1)}; float k = (1.0 - smoothstep(0.7, 1.0, d)) * step(max(ct.r, max(ct.g, ct.b)), 0.18) * step(sl, 0.85) * smoothstep(2.6, 3.6, y) * (1.0 - smoothstep(34.0, 46.0, y)) * step(aOff.z, 0.45 + 0.55 * ct.a);
          float pn = sin(w.x * 0.21) * sin(w.y * 0.17 + 1.3); k *= 0.75 + 0.45 * aOff.w + 0.3 * pn; float a = aOff.z * 6.283; vec3 transformed = vec3(position.x * cos(a) - position.z * sin(a), position.y, position.x * sin(a) + position.z * cos(a)) * k; float wv = sin(uTime * 1.9 + w.x * 0.35 + w.y * 0.28) * 0.10 + sin(uTime * 4.1 + w.x * 1.3) * 0.03; transformed.x += wv * position.y * 1.6; transformed.z += wv * position.y; transformed += vec3(w.x, y - 0.05, w.y); vTone = mix(vec3(0.62, 0.70, 0.46), vec3(1.12, 1.05, 0.68), clamp(position.y * 1.5 + pn * 0.25, 0.0, 1.0));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTone;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = q.grass > 1; this.mesh.matrixAutoUpdate = false;
  }
  update() {}
}
