// Loads the tileable layers into two texture arrays so the whole world can share one material.
import * as THREE from 'three';
const LAYERS = 24, BASE = import.meta.env.BASE_URL + 'textures/';

async function bitmap(url) {
  for (let k = 0; ; k++) { try { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); return await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { if (k >= 2) throw e; await new Promise((s) => setTimeout(s, 400 << k)); } }
}
/** size: 256, 512 or 1024 texels per layer. normals = false skips the normal/roughness array on low-end devices. */
export async function loadTextureArrays(size, normals, aniso, onProgress) {
  const dir = size > 512 ? 1024 : 512, cv = document.createElement('canvas'); cv.width = cv.height = size;
  const cx = cv.getContext('2d', { willReadFrequently: true }); let done = 0; const total = LAYERS * (normals ? 2 : 1);
  const make = async (suffix, srgb) => {
    const data = new Uint8Array(size * size * 4 * LAYERS), queue = Array.from({ length: LAYERS }, (_, i) => i);
    await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) { const i = queue.shift(), b = await bitmap(`${BASE}${dir}/${String(i).padStart(2, '0')}_${suffix}.webp`); cx.drawImage(b, 0, 0, size, size); b.close(); data.set(cx.getImageData(0, 0, size, size).data, i * size * size * 4); onProgress?.(++done / total); } }));
    const t = new THREE.DataArrayTexture(data, size, size, LAYERS); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    t.onUpdate = () => { t.image.data = null; }; // the pixels live on the GPU from here on
    return t;
  };
  const alb = await make('c', true), nrm = normals ? await make('n', false) : null; return { alb, nrm };
}
export async function loadCutout(name, aniso = 4) {
  const t = new THREE.Texture(await bitmap(BASE + name)); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; t.premultiplyAlpha = false; t.needsUpdate = true; return t;
}
