// Shared shaders: textured world, terrain blending, foliage and atmospheric fog.
import * as THREE from 'three';

const f = (n) => Number(n).toFixed(5), v3 = (c) => `vec3(${f(c.r ?? c.x)}, ${f(c.g ?? c.y)}, ${f(c.b ?? c.z)})`;
/** Sky and fog share one colour function so that distant hills melt into the horizon. Call before creating materials. */
export function installAtmosphere(sky) {
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  varying vec3 vFogRay; uniform vec3 fogColor;
  #ifdef FOG_EXP2
  uniform float fogDensity;
  #else
  uniform float fogNear; uniform float fogFar;
  #endif
  ${atmosphereGLSL(sky)}
  #endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  { float d = length(vFogRay); vec3 r = vFogRay / max(d, 1e-3);
    #ifdef FOG_EXP2
    float dens = fogDensity;
    #else
    float dens = 0.0015;
    #endif
    float hy = max(cameraPosition.y, 0.0), k = 0.018; float hf = exp(-k * hy) * (abs(r.y) > 1e-3 ? (1.0 - exp(-k * r.y * d)) / (k * r.y * d) : 1.0);
    float fogF = 1.0 - exp(-pow(dens * d * clamp(hf, 0.0, 1.6), 1.35)); gl_FragColor.rgb = mix(gl_FragColor.rgb, horizonColor(r), clamp(fogF, 0.0, 1.0)); }
  #endif`;
}
export const atmosphereGLSL = (s) => `
  vec3 horizonColor(vec3 r) { float s = max(dot(normalize(r), ${v3(s.dir)}), 0.0); return mix(${v3(s.horizon)}, ${v3(s.glow)}, pow(s, 6.0) * ${f(s.glowAmt)}); }`;

export function quality(mat, q) { return q.pbr ? new THREE.MeshStandardMaterial(mat) : new THREE.MeshLambertMaterial(Object.fromEntries(Object.entries(mat).filter(([k]) => k !== 'roughness' && k !== 'metalness' && k !== 'envMapIntensity'))); }

const BUMP = `
  vec3 arrayNormal(vec3 nr, vec2 uv, vec3 pos, vec3 n, float k) { vec2 xy = (nr.xy * 2.0 - 1.0) * k; vec3 q0 = dFdx(pos), q1 = dFdy(pos); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 a = cross(q1, n), b = cross(n, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float m = max(dot(T, T), dot(B, B)); float sc = m == 0.0 ? 0.0 : inversesqrt(m); return normalize(T * (xy.x * sc) + B * (xy.y * sc) + n); }`;

/** Material for all buildings, props and vehicles: texture-array layer and tint come from vertex attributes. */
export function worldMaterial(tex, q, opt = {}) {
  const m = quality({ roughness: 1, metalness: 0, envMapIntensity: opt.env ?? 1, side: opt.side ?? THREE.FrontSide }, q), nrm = q.pbr && tex.nrm;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAlb = { value: tex.alb }; if (nrm) s.uniforms.uNrm = { value: tex.nrm };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTint; attribute vec4 aLayer; varying vec2 vUvA; varying vec4 vTintA; varying float vLay; varying float vGlow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vUvA = uv; vTintA = vec4(aTint.rgb * aTint.rgb, 1.0); vLay = aLayer.x; vGlow = aLayer.y / 255.0;\n#ifdef USE_INSTANCING_COLOR\n vTintA.rgb *= mix(vec3(1.0), instanceColor.rgb, aLayer.z > 0.0 ? 0.0 : 1.0);\n#endif`)
      .replace('#include <color_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uAlb; ${nrm ? 'uniform sampler2DArray uNrm;' : ''} varying vec2 vUvA; varying vec4 vTintA; varying float vLay; varying float vGlow; ${nrm ? BUMP : ''}`)
      .replace('#include <map_fragment>', `float lay = floor(vLay + 0.5); vec3 tA = texture(uAlb, vec3(vUvA, lay)).rgb; diffuseColor.rgb *= tA * vTintA.rgb; ${nrm ? 'vec3 nrA = texture(uNrm, vec3(vUvA, lay)).rgb;' : ''}`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', nrm ? 'float roughnessFactor = nrA.b;' : '#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', nrm ? 'normal = arrayNormal(nrA, vUvA, -vViewPosition, normal, 1.0);' : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTintA.rgb * vGlow * 2.6;');
  };
  m.customProgramCacheKey = () => 'world' + (nrm ? 1 : 0) + (opt.key || ''); return m;
}

/** Ground: chooses grass, sand, rock, forest floor, road and paving per pixel from height, slope and the control map. */
export function terrainMaterial(tex, q, ctrl, half) {
  const m = quality({ roughness: 1, metalness: 0, envMapIntensity: 0.7 }, q), nrm = q.pbr && tex.nrm;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAlb = { value: tex.alb }; if (nrm) s.uniforms.uNrm = { value: tex.nrm }; s.uniforms.uCtrl = { value: ctrl };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uAlb; uniform sampler2D uCtrl; ${nrm ? 'uniform sampler2DArray uNrm;' : ''} varying vec3 vW; varying vec3 vWN; ${nrm ? BUMP : ''}
      float hsh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
      vec4 ct = texture2D(uCtrl, vW.xz / ${f(half * 2)} + 0.5); float n1 = vn(vW.xz * 0.09), n2 = vn(vW.xz * 0.41), slope = 1.0 - normalize(vWN).y;
      float wRock = smoothstep(0.17, 0.30, slope + (n2 - 0.5) * 0.09), wSand = smoothstep(3.1, 1.7, vW.y + (n1 - 0.5) * 2.2) * step(vW.y, 6.0);
      float best = 1.0 - wSand; float lA = 9.0, lB = 10.0, w = wSand; vec3 tint = mix(vec3(0.66, 0.76, 0.56), vec3(0.98, 0.90, 0.64), n1 * 0.75 + n2 * 0.25);
      float wF = ct.a < 0.999 ? (1.0 - ct.a) : 0.0; float bare = smoothstep(0.63, 0.78, vn(vW.xz * 0.055 + 7.0)) * 0.75 + smoothstep(30.0, 70.0, vW.y) * 0.4;
      if (w < 0.5 && wF > 0.02) { lB = 22.0; w = wF; } else if (w < 0.02 && bare > 0.02) { lB = 8.0; w = clamp(bare, 0.0, 1.0); }
      if (wRock > 0.01) { if (wRock > 0.5 || w < wRock) { if (w > 0.5) lA = lB; lB = 23.0; w = wRock; } }
      float road = max(ct.r, max(ct.g, ct.b)); if (road > 0.02) { if (w > 0.5) lA = lB; lB = ct.r >= ct.g && ct.r >= ct.b ? 7.0 : ct.g >= ct.b ? 8.0 : 0.0; if (ct.b > ct.r && ct.b > ct.g && ct.b < 0.8) lB = ct.b > 0.0 ? 19.0 : 0.0; w = smoothstep(0.25, 0.75, road + (n2 - 0.5) * 0.45); }
      vec2 side = abs(vWN.x) > abs(vWN.z) ? vW.zy : vW.xy; vec2 uA = lA > 22.5 ? side / 9.0 : vW.xz / 3.4, uB = lB > 22.5 ? side / 9.0 : vW.xz / (lB == 7.0 || lB == 0.0 ? 4.6 : 3.1);
      vec3 cA = texture(uAlb, vec3(uA, lA)).rgb, cB = texture(uAlb, vec3(uB, lB)).rgb; float lum = dot(cB, vec3(0.33)) - dot(cA, vec3(0.33)); w = clamp((w - 0.5) * 2.2 + 0.5 + lum * 0.7 * (1.0 - abs(w * 2.0 - 1.0)), 0.0, 1.0);
      vec3 far = texture(uAlb, vec3(vW.xz / 27.0, lA)).rgb; if (lA == 9.0) { cA = mix(cA, far, 0.35) * tint * 1.12; } if (lB == 22.0) cB *= 1.1;
      diffuseColor.rgb *= mix(cA, cB, w) * (0.86 + 0.28 * n1); float wet = smoothstep(0.75, 0.1, vW.y); diffuseColor.rgb *= mix(1.0, 0.62, wet);
      ${nrm ? 'vec3 nrA = mix(texture(uNrm, vec3(uA, lA)).rgb, texture(uNrm, vec3(uB, lB)).rgb, w); vec2 uvB = w > 0.5 ? uB : uA;' : ''}`)
      .replace('#include <roughnessmap_fragment>', nrm ? 'float roughnessFactor = nrA.b * mix(1.0, 0.45, wet);' : '#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', nrm ? 'normal = arrayNormal(nrA, uvB, -vViewPosition, normal, 0.9);' : '');
  };
  m.customProgramCacheKey = () => 'terrain' + (nrm ? 1 : 0); return m;
}

/** Alpha-tested leaves with wind sway and fake translucency. */
export function foliageMaterial(map, q, time, opt = {}) {
  const m = quality({ map, alphaTest: opt.alphaTest ?? 0.42, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.6 }, q);
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aSway; varying float vAo; attribute float aAo;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vAo = aAo;
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3].xyz);
      #else
      vec3 ip = vec3(0.0);
      #endif
      float ph = uTime * 1.5 + ip.x * 0.17 + ip.z * 0.13; transformed.x += (sin(ph) + 0.35 * sin(ph * 2.7 + position.y)) * aSway; transformed.z += cos(ph * 0.8 + position.x * 0.6) * aSway * 0.7;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vAo;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection = gl_FrontFacing \? 1.0 : - 1.0;/, 'float faceDirection = 1.0;'))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.10;');
  };
  m.customProgramCacheKey = () => 'foliage'; return m;
}
