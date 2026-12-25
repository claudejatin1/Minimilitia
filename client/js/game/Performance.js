// Frame pacing, dynamic resolution, step-by-step degradation, device benchmark and post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { S, resolveQuality } from '../core/settings.js';
import { ORDER } from '../render/quality.js';
import { clamp } from '@shared/math.js';

export class Performance {
  constructor(renderer) { this.r = renderer; this.last = 0; this.ft = 16.7; this.avg = 16.7; this.worst = 16.7; this.level = 0; this.scale = 1; this.bad = 0; this.good = 0; this.wait = 7; this.hist = []; this.apply(resolveQuality()); }
  /** Base pixel ratio: full scale means native resolution, capped at 2x because more is invisible on a phone. */
  get base() { return Math.min(window.devicePixelRatio || 1, 2); }
  apply(q) { this.q = q; this.level = 0; this.scale = S.scale || q.scale; this.cap = S.fps || q.fps; this.resize(); }
  resize() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.max(0.3, this.base * this.scale)); this.r.setSize(w, h); this.comp?.setPixelRatio(this.r.getPixelRatio()); this.comp?.setSize(w, h); }
  /** True when a new frame is due under the chosen frame-rate cap. */
  due(now) { const min = 1000 / this.cap; if (this.last && now - this.last < min - 1.8) return 0; const dt = this.last ? now - this.last : 16.7; this.last = this.last && dt < min * 2 ? Math.max(this.last + min, now - 3) : now; if (this.cap >= 120) this.last = now; const real = now - (this.t0 || now - 16.7); this.t0 = now; return real; }
  /** Feeds one real frame time. game may be null in menus. */
  sample(ms, game) {
    if (ms > 400) return; this.ft = ms; this.avg += (ms - this.avg) * 0.05; this.hist.push(ms); if (this.hist.length > 120) this.hist.shift(); if (!game || !S.dynamic) return; const target = 1000 / this.cap, s = ms / 1000; if (this.avg > target * 1.18 + 0.8) { this.bad += s; this.good = 0; } else if (this.avg < target * 1.06 + 0.5) { this.good += s; this.bad = Math.max(0, this.bad - s); } else this.bad = Math.max(0, this.bad - s * 0.5);
    if (this.bad > 1.6) { this.bad = 0; if (this.tried && performance.now() - this.tried < 9000) this.wait = Math.min(60, this.wait * 2); this.down(game); } else if (this.good > this.wait) { this.good = 0; this.up(game); }
  }
  down(g) { const min = Math.min(this.scale, this.q.minScale); if (this.scale > min + 0.01 && !S.scale) { this.scale = Math.max(min, this.scale - 0.08); this.resize(); } else if (this.level < 7) { this.level++; this.steps(g); } }
  up(g) { this.tried = performance.now(); const max = S.scale || this.q.scale; if (this.level > 0) { this.level--; this.steps(g); } else if (this.scale < max - 0.01) { this.scale = Math.min(max, this.scale + 0.06); this.resize(); } }
  /** Graphics only: resolution first, then shadows, particles, view distance and vegetation. Gameplay is untouched. */
  steps(g) { const l = this.level, q = this.q; if (!g?.sky) return; const sz = l >= 2 ? 0 : l >= 1 ? q.shadow >> 1 : q.shadow; if (this.sz !== sz) { this.sz = sz; g.sky.shadows(sz >= 512 ? sz : l >= 1 && l < 2 && q.shadow ? 512 : 0, q.shadowRange); } g.fx.q.particles = q.particles * (l >= 3 ? 0.45 : 1); this.noPost = l >= 3; g.view = q.view * (l >= 5 ? 0.55 : l >= 4 ? 0.75 : 1); if (g.wv.grass?.mesh) g.wv.grass.mesh.visible = l < 6; g.wv.vegCut = l >= 7 ? 0.6 : 1; }
  render(scene, cam) {
    const q = this.q, r = this.r, post = (q.bloom || q.ao) && !this.noPost; if (!post) { r.setRenderTarget(null); r.render(scene, cam); return; }
    if (!this.comp || this.cq !== q.id + q.aa) { this.comp?.dispose(); const sz = r.getSize(new THREE.Vector2()).multiplyScalar(r.getPixelRatio()), rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples: q.aa ? 4 : 0 }), c = (this.comp = new EffectComposer(r, rt)); c.setPixelRatio(r.getPixelRatio()); this.rp = new RenderPass(scene, cam); c.addPass(this.rp); if (q.ao) { this.gt = new GTAOPass(scene, cam, sz.x, sz.y); this.gt.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 10, screenSpaceRadius: false }); this.gt.blendIntensity = 0.85; c.addPass(this.gt); } else this.gt = null; if (q.bloom) c.addPass(new UnrealBloomPass(sz.clone().multiplyScalar(0.5), 0.16, 0.6, 1.0)); c.addPass(new OutputPass()); c.setSize(innerWidth, innerHeight); this.cq = q.id + q.aa; }
    this.rp.scene = scene; this.rp.camera = cam; if (this.gt) { this.gt.scene = scene; this.gt.camera = cam; } this.comp.render();
  }
  stats() { const h = [...this.hist].sort((a, b) => a - b), fps = 1000 / this.avg; return { fps: Math.round(1000 / Math.max(1, h[h.length >> 1] || this.avg)), avg: fps, ms: this.avg, low: 1000 / (h[Math.floor(h.length * 0.98)] || this.avg), scale: this.scale, level: this.level, calls: this.r.info.render.calls, tris: this.r.info.render.triangles }; }
}
/** Renders a fixed scene and measures how long the graphics chip needs, then picks a preset. */
export async function benchmark(renderer, scene, cam) {
  const gl = renderer.getContext(), px = new Uint8Array(4), pr = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2()); renderer.setPixelRatio(1); renderer.setSize(1280, 720, false); const run = () => { const t = performance.now(); renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }; for (let i = 0; i < 4; i++) { run(); await new Promise((r) => setTimeout(r, 0)); } const t = []; for (let i = 0; i < 14; i++) { t.push(run()); if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0)); if (t.reduce((a, b) => a + b, 0) > 900) break; } renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y); t.sort((a, b) => a - b); const ms = t[t.length >> 1];
  let c0 = performance.now(), x = 0; for (let i = 0; i < 3e6; i++) x += Math.sqrt(i ^ x); const cpu = performance.now() - c0; void x; const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4, ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''), touch = matchMedia('(pointer: coarse)').matches; let k = ms > 24 ? 0 : ms > 13 ? 1 : ms > 6.5 ? 2 : ms > 3 ? 3 : 4; if (mem <= 2 || cpu > 90) k = Math.min(k, 0); else if (mem <= 3 || cores <= 4 && touch) k = Math.min(k, 1); else if (mem <= 4) k = Math.min(k, 2); if (touch) k = Math.min(k, 3); if (/swiftshader|llvmpipe|software/i.test(gpu)) k = 0; else if (/mali-(4|t|g3|g5[12])|adreno.*(3|4|50|51)\d\b|powervr.*(rogue|ge8)/i.test(gpu)) k = Math.min(k, 1); void clamp; return { id: ORDER[k], ms, cpu, mem, cores, gpu };
}
