// Sea and lakes. Depth comes from the terrain height texture, giving turquoise shallows and moving shore foam.
import * as THREE from 'three';
import { atmosphereGLSL } from './materials.js';

export function createWater(data, heightTex, sky, q, time) {
  const p = sky.p, vec = (c) => `vec3(${[c.r ?? c.x, c.g ?? c.y, c.b ?? c.z].map((n) => n.toFixed(4)).join(', ')})`, arena = data.id === 'arena';
  const make = (level) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uH: { value: heightTex }, uLevel: { value: level } },
    vertexShader: `varying vec3 vP;\n#include <fog_pars_vertex>\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec3 vP; uniform float uTime; uniform sampler2D uH; uniform float uLevel;
      ${q.pbr || q.water ? '' : ''}#include <common>
      #ifndef USE_FOG
      ${atmosphereGLSL(p)}
      #endif
      #include <fog_pars_fragment>
      float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 nd(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); float a = h2(i), b = h2(i + vec2(1, 0)), c = h2(i + vec2(0, 1)), d = h2(i + vec2(1, 1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
      void main() {
        vec2 w = vP.xz; vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; float fade = 1.0 / (1.0 + dist * 0.012);
        vec2 g = nd(w * 0.16 + vec2(uTime * 0.25, uTime * 0.13)).yz * 0.10 + nd(w * 0.45 - vec2(uTime * 0.33, -uTime * 0.21)).yz * 0.11; ${q.water ? 'g += nd(w * 1.5 + vec2(-uTime * 0.6, uTime * 0.5)).yz * 0.10 * fade + nd(w * 4.1 + uTime * 0.8).yz * 0.05 * fade * fade;' : ''}
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y)); vec2 uv = (w / ${(data.half * 2).toFixed(1)}) * ${(data.grid / (data.grid + 1)).toFixed(6)} + 0.5; float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float bed = mix(-9.0, texture2D(uH, uv + N.xz * 0.0006).r, inside), depth = max(uLevel - bed, 0.0);
        vec3 shallow = vec3(0.10, 0.52, 0.50), mid = vec3(0.015, 0.21, 0.27), deep = vec3(0.004, 0.055, 0.10); vec3 body = mix(shallow, mid, smoothstep(0.2, 3.2, depth)); body = mix(body, deep, smoothstep(2.5, 9.0, depth));
        float sunl = ${(0.35 + p.dir.y * 0.75).toFixed(3)}; body *= sunl * 1.1 * mix(vec3(1.0), ${vec(p.glow)}, 0.25);
        float F = 0.025 + 0.975 * pow(1.0 - max(dot(N, V), 0.0), 5.0); F *= mix(0.62, 1.0, fade); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 skyc = mix(horizonColor(R), ${vec(p.zenith)}, 1.0 - exp(-R.y * 3.0));
        vec3 c = mix(body, skyc, F); float s = max(dot(R, ${vec(p.dir)}), 0.0); c += ${vec(p.glow)} * (pow(s, 380.0) * 6.0 + pow(s, 60.0) * 0.22);
        float n = nd(w * 0.8 + uTime * 0.18).x * 0.6 + nd(w * 2.3 - uTime * 0.25).x * 0.4; float wave = sin(depth * 5.5 - uTime * 1.35 + n * 3.2) * 0.5 + 0.5; float foam = smoothstep(0.95, 0.0, depth) * smoothstep(0.42, 0.75, wave * 0.55 + n * 0.62) + smoothstep(0.16, 0.0, depth) * 0.75; foam += smoothstep(0.74, 0.86, n) * 0.12 * smoothstep(0.3, 3.0, depth) * fade;
        c = mix(c, vec3(0.92, 0.96, 0.95) * (0.35 + sunl * 0.65), clamp(foam, 0.0, 0.92)); float al = clamp(max(smoothstep(0.0, 1.1, depth) * 0.94, max(foam, F)), 0.0, 1.0) * smoothstep(0.0, 0.07, depth + foam * 0.05);
        gl_FragColor = vec4(c, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const out = []; if (!arena) { const g = new THREE.CircleGeometry(2600, 48); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, make(0)); m.renderOrder = 2; out.push(m); }
  for (const l of data.lakes || []) if (l.level > 0) { const g = new THREE.CircleGeometry(l.r + (arena ? 1 : 9), 40); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, make(l.level)); m.position.set(l.x, l.level, l.z); m.renderOrder = 2; out.push(m); } return out;
}
