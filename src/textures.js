// Procedural, tileable textures drawn on canvases (no image downloads)
import * as THREE from 'three';
import { mulberry32, lerp, clamp } from './util.js';

export function tileNoise(S, oct, seed, base = 4, gain = 0.55) {
  const rng = mulberry32(seed);
  const out = new Float32Array(S * S);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const P = base << o;
    if (P > S) break;
    const lat = new Float32Array(P * P);
    for (let i = 0; i < lat.length; i++) lat[i] = rng();
    const sc = P / S;
    for (let y = 0; y < S; y++) {
      const fy = y * sc, iy = fy | 0; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
      const y1 = (iy + 1) % P;
      for (let x = 0; x < S; x++) {
        const fx = x * sc, ix = fx | 0; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
        const x1 = (ix + 1) % P;
        out[y * S + x] += lerp(lerp(lat[iy * P + ix], lat[iy * P + x1], tx), lerp(lat[y1 * P + ix], lat[y1 * P + x1], tx), ty) * amp;
      }
    }
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
// cellular noise: distance to nearest feature point (tileable)
export function cells(S, n, seed) {
  // one jittered feature point per grid cell; only the 3x3 neighbouring cells are searched
  const rng = mulberry32(seed), g = Math.max(2, Math.round(Math.sqrt(n))), cs = S / g, pts = [];
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) pts.push([(i + rng()) * cs, (j + rng()) * cs, rng()]);
  const out = new Float32Array(S * S), id = new Float32Array(S * S), e = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, k = 0;
    const cx = Math.floor(x / cs), cy = Math.floor(y / cs);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const p = pts[((cy + oy + g) % g) * g + ((cx + ox + g) % g)];
      let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
      if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy;
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; k = p[2]; } else if (d < d2) d2 = d;
    }
    const i = y * S + x;
    out[i] = Math.sqrt(d1); id[i] = k; e[i] = Math.sqrt(d2) - Math.sqrt(d1);
  }
  return { d: out, id, e };
}
const hex = c => { const v = new THREE.Color(c); return [v.r * 255, v.g * 255, v.b * 255]; };
export function canvasTex(S, fill, srgb = true, alpha = false) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const p = fill(x, y, y * S + x);
    d[i] = clamp(p[0], 0, 255); d[i + 1] = clamp(p[1], 0, 255); d[i + 2] = clamp(p[2], 0, 255); d[i + 3] = alpha ? clamp(p[3], 0, 255) : 255;
  }
  ctx.putImageData(img, 0, 0);
  return wrapTex(c, srgb);
}
export function wrapTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
export function normalTex(S, h, strength) {
  return canvasTex(S, (x, y) => {
    const xl = (x - 1 + S) % S, xr = (x + 1) % S, yu = (y - 1 + S) % S, yd = (y + 1) % S;
    const dx = (h[y * S + xr] - h[y * S + xl]) * strength;
    const dy = (h[yd * S + x] - h[yu * S + x]) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  }, false);
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// four terrain layers for a biome: 0 grass, 1 dirt, 2 rock, 3 top (sand, snow or meadow)
export function terrainTextures(look, seed) {
  const S = 512, out = { maps: [], normals: [] };
  const g1 = hex(look.grass), g2 = hex(look.grass2), dt = hex(look.dirt), rk = hex(look.rock), tp = hex(look.top);
  // grass: dense streaky blades
  {
    const n = tileNoise(S, 6, seed + 1, 4), f = tileNoise(S, 3, seed + 2, 64, 0.7), m = tileNoise(S, 3, seed + 3, 8);
    const h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) h[i] = f[i] * 0.7 + n[i] * 0.3;
    out.maps.push(canvasTex(S, (x, y, i) => { const c = mix3(g1, g2, clamp((m[i] - 0.4) * 2.2, 0, 1)); const k = 0.62 + h[i] * 0.62; return [c[0] * k, c[1] * k, c[2] * k]; }));
    out.normals.push(normalTex(S, h, 5));
  }
  // dirt with pebbles
  {
    const n = tileNoise(S, 6, seed + 4, 4), c = cells(S, 260, seed + 5);
    const h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) { const peb = clamp(1 - c.d[i] / 7, 0, 1) * (c.id[i] > 0.55 ? 1 : 0); h[i] = n[i] * 0.6 + peb * 0.6; }
    out.maps.push(canvasTex(S, (x, y, i) => { const k = 0.6 + n[i] * 0.6 + (h[i] - n[i] * 0.6) * 0.5; return [dt[0] * k, dt[1] * k, dt[2] * k]; }));
    out.normals.push(normalTex(S, h, 7));
  }
  // rock: cracked plates with strata
  {
    const n = tileNoise(S, 6, seed + 6, 4), c = cells(S, 48, seed + 7);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, crack = clamp(c.e[i] / 5, 0, 1), strata = Math.sin(y / S * Math.PI * 2 * 9 + n[i] * 6) * 0.08;
      h[i] = crack * (0.65 + n[i] * 0.5) + strata;
    }
    out.maps.push(canvasTex(S, (x, y, i) => { const k = 0.48 + h[i] * 0.5 + c.id[i] * 0.16; return [rk[0] * k, rk[1] * k, rk[2] * k]; }));
    out.normals.push(normalTex(S, h, 9));
  }
  // top layer: fine grains (sand or snow) with drift ripples
  {
    const n = tileNoise(S, 6, seed + 8, 8), r = tileNoise(S, 3, seed + 9, 4);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; h[i] = n[i] * 0.4 + Math.sin((x + y * 0.4) / S * Math.PI * 2 * 14 + r[i] * 9) * 0.12; }
    out.maps.push(canvasTex(S, (x, y, i) => { const k = 0.82 + h[i] * 0.4; return [tp[0] * k, tp[1] * k, tp[2] * k]; }));
    out.normals.push(normalTex(S, h, 4));
  }
  return out;
}

const cache = {};
export function textures() {
  if (cache.done) return cache;
  // bark
  {
    const S = 256, n = tileNoise(S, 5, 41, 4), v = tileNoise(S, 3, 42, 16);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; h[i] = Math.abs(Math.sin(x / S * Math.PI * 2 * 7 + n[i] * 8)) ** 0.6 * 0.7 + v[i] * 0.3; }
    cache.bark = canvasTex(S, (x, y, i) => { const g = 0.4 + h[i] * 0.6; return [g * 150, g * 120, g * 95]; });
    cache.barkN = normalTex(S, h, 9);
  }
  // stone blocks
  {
    const S = 256, n = tileNoise(S, 5, 21, 4), n2 = tileNoise(S, 2, 22, 8);
    const h = new Float32Array(S * S), tint = new Float32Array(S * S);
    const rows = 6, rh = S / rows;
    for (let y = 0; y < S; y++) {
      const row = Math.floor(y / rh), off = (row % 2) * 0.5, ly = y - row * rh;
      for (let x = 0; x < S; x++) {
        const bw = S / 3, bx = ((x / bw + off) % 1) * bw;
        const edge = Math.min(ly, rh - ly, bx, bw - bx);
        const i = y * S + x;
        h[i] = clamp(edge / 3.2, 0, 1) * (0.75 + n[i] * 0.4);
        const bi = row * 7 + Math.floor(x / bw + off);
        tint[i] = 0.85 + ((bi * 2654435761 >>> 0) % 1000) / 1000 * 0.3;
      }
    }
    cache.stone = canvasTex(S, (x, y, i) => { const m = h[i] > 0.2 ? 1 : 0.55; const g = (0.6 + n[i] * 0.45) * 215 * tint[i] * m; const moss = clamp((n2[i] - 0.6) * 4, 0, 1) * 0.5; return [g * (1 - moss * 0.45), g * (1 - moss * 0.1), g * (1 - moss * 0.55) * 0.97]; });
    cache.stoneN = normalTex(S, h, 5);
  }
  // wood planks
  {
    const S = 256, n = tileNoise(S, 4, 31, 4);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; const grain = Math.sin(y * 0.12 + n[i] * 9 + Math.floor(x / 32) * 3) * 0.5 + 0.5; h[i] = (x % 32 < 2 ? 0 : 1) * (0.7 + grain * 0.3); }
    cache.wood = canvasTex(S, (x, y, i) => { const g = h[i] * (0.65 + n[i] * 0.5); return [g * 165, g * 120, g * 82]; });
    cache.woodN = normalTex(S, h, 3);
  }
  // roof shingles (white, tinted per town)
  {
    const S = 256, n = tileNoise(S, 4, 51, 4);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, row = Math.floor(y / 21), ly = (y % 21) / 21; const bx = (x + (row % 2) * 16) % 32; h[i] = (0.4 + ly * 0.6) * (bx < 1.5 ? 0.3 : 1) * (0.85 + n[i] * 0.3); }
    cache.roof = canvasTex(S, (x, y, i) => { const g = h[i] * (0.75 + n[i] * 0.4) * 255; return [g, g, g]; });
    cache.roofN = normalTex(S, h, 4);
  }
  // plaster
  {
    const S = 128, n = tileNoise(S, 5, 61, 4);
    cache.plaster = canvasTex(S, (x, y, i) => { const g = 0.84 + n[i] * 0.2; return [g * 236, g * 226, g * 204]; });
    cache.plasterN = normalTex(S, n, 2.5);
  }
  // fabric weave and hammered metal for characters
  {
    const S = 128, n = tileNoise(S, 4, 81, 8);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; h[i] = (Math.sin(x * 1.6) * Math.sin(y * 1.6) * 0.5 + 0.5) * 0.4 + n[i] * 0.6; }
    cache.cloth = canvasTex(S, (x, y, i) => { const g = (0.82 + h[i] * 0.25) * 255; return [g, g, g]; });
    cache.clothN = normalTex(S, h, 3);
    const m = tileNoise(S, 5, 91, 4), c = cells(S, 40, 92);
    const hm = new Float32Array(S * S);
    for (let i = 0; i < hm.length; i++) hm[i] = c.d[i] / 14 * 0.5 + m[i] * 0.5;
    cache.metalN = normalTex(S, hm, 2.2);
    cache.metalR = canvasTex(S, (x, y, i) => { const g = (0.3 + m[i] * 0.5) * 255; return [g, g, g]; }, false);
  }
  // water ripples (normal only)
  {
    const S = 256, n = tileNoise(S, 5, 71, 8), n2 = tileNoise(S, 4, 72, 4);
    const h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.6 + n2[i] * 0.4;
    cache.waterN = normalTex(S, h, 7);
  }
  // leaf cluster card: many leaves on transparent ground (white, tinted by the material)
  {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), r = mulberry32(17);
    for (let i = 0; i < 230; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.42, px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d;
      const l = 0.55 + r() * 0.45;
      x.fillStyle = `rgb(${l * 255 | 0},${l * 255 | 0},${l * 245 | 0})`;
      x.save(); x.translate(px, py); x.rotate(r() * Math.PI * 2);
      x.beginPath(); x.ellipse(0, 0, 5 + r() * 5, 11 + r() * 7, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -12); x.lineTo(0, 12); x.stroke();
      x.restore();
    }
    cache.leaf = wrapTex(c, true);
    cache.leaf.wrapS = cache.leaf.wrapT = THREE.ClampToEdgeWrapping;
    // pine needles: a fan of thin strokes
    const c2 = document.createElement('canvas'); c2.width = c2.height = S;
    const y = c2.getContext('2d');
    for (let i = 0; i < 520; i++) {
      const t = r(), px = S / 2 + (r() - 0.5) * S * 0.9 * (1 - t * 0.3), py = S * 0.08 + t * S * 0.84;
      const l = 0.5 + r() * 0.5;
      y.strokeStyle = `rgb(${l * 255 | 0},${l * 255 | 0},${l * 255 | 0})`; y.lineWidth = 2;
      y.beginPath(); y.moveTo(px, py); y.lineTo(px + (r() - 0.5) * 14, py + 10 + r() * 12); y.stroke();
    }
    cache.needle = wrapTex(c2, true);
    cache.needle.wrapS = cache.needle.wrapT = THREE.ClampToEdgeWrapping;
  }
  cache.done = true;
  return cache;
}

export function boxGeo(w, h, d, uvs = 0.5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] * uvs, uv.getY(i) * dims[f][1] * uvs); }
  return g;
}
