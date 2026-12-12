// Zones: terrain with splatted PBR layers, sky and clouds, water, wind-blown grass and trees, towns and camps
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, makeNoise, mulberry32, clamp, lerp, smoothstep } from './util.js';
import { ZONES, FACTIONS, zoneFaction } from './data.js';
import { terrainTextures, textures, boxGeo } from './textures.js';

export const SIZE = 480, SEG = 240, HALF = SIZE / 2, CELL = SIZE / SEG, GW = SEG + 1, WATER = 0, BOUND = 222;
export const H = new Float32Array(GW * GW);
export const SPL = new Float32Array(GW * GW * 4);
export const W = { night: 0, zone: null, Z: null };
const zoneObjs = [];
const own = o => { zoneObjs.push(o); return o; };

// ---------- noise & height ----------
let N1, N2, N3, LK, CAMPS, PATHS, look;
function fbm(x, z, o) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * N1(x * f, z * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }
function ridged(x, z) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(N2(x * f, z * f))); n += a; a *= 0.5; f *= 2.1; } return s / n; }
function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }
export function pathDist(x, z) { let d = 1e9; for (const p of PATHS) d = Math.min(d, segDist(x, z, p[0], p[1], p[2], p[3])); return d; }
const TOWN_H = 5;
function rawHeight(x, z) {
  const L = look, r = Math.hypot(x, z);
  let h = 4 + fbm(x * 0.0055, z * 0.0055, 5) * 13 * L.hills + (ridged(x * 0.011, z * 0.011) - 0.5) * 7 * L.hills;
  if (L.mesa) { const m = fbm(x * 0.004 + 9, z * 0.004 - 3, 3); const t = smoothstep(0.05, 0.4, m); h += Math.floor(t * 3 + smoothstep(0.3, 0.7, (t * 3) % 1)) * 7; }
  const coastX = L.coast ? x + fbm(z * 0.01, 7, 2) * 30 : -1e9;
  if (!L.coast || coastX < 70) h += smoothstep(182, 236, r) * (26 + ridged(x * 0.018, z * 0.018) * 40) * (L.coast ? 1 - smoothstep(30, 70, coastX) : 1);
  if (L.coast) h = lerp(h, -9, smoothstep(85, 165, coastX));
  // lake
  const dl = Math.hypot(x - LK.x, z - LK.z) + N3(x * 0.03, z * 0.03) * 7;
  h = lerp(h, -4.5, 1 - smoothstep(LK.r * 0.45, LK.r * 1.12, dl));
  // town and camps sit on level ground
  for (const c of CAMPS) { const d = Math.hypot(x - c.x, z - c.z); h = lerp(h, Math.max(h * 0.6 + c.h * 0.4, 1.5), (1 - smoothstep(10, 22, d)) * 0.8); }
  h = lerp(TOWN_H + N3(x * 0.05, z * 0.05) * 0.25, h, smoothstep(34, 54, r));
  // roads are a little smoother than the land around them
  const pd = pathDist(x, z);
  if (pd < 8) h = lerp(h, h * 0.85 + TOWN_H * 0.15, 1 - smoothstep(2, 8, pd));
  return h;
}
export function terrainHeight(x, z) {
  const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  const ix = clamp(Math.floor(fx), 0, SEG - 1), iz = clamp(Math.floor(fz), 0, SEG - 1);
  const tx = clamp(fx - ix, 0, 1), tz = clamp(fz - iz, 0, 1);
  const a = H[iz * GW + ix], b = H[iz * GW + ix + 1], c = H[(iz + 1) * GW + ix], d = H[(iz + 1) * GW + ix + 1];
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}

// ---------- collision ----------
const HC = 16, hash = new Map(), EMPTY = [];
const hk = (ix, iz) => (ix + 512) * 2048 + (iz + 512);
export function addCollider(c) {
  const r = c.box ? Math.hypot(c.hx, c.hz) : c.r;
  for (let ix = Math.floor((c.x - r) / HC); ix <= Math.floor((c.x + r) / HC); ix++)
    for (let iz = Math.floor((c.z - r) / HC); iz <= Math.floor((c.z + r) / HC); iz++) { const k = hk(ix, iz); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(c); }
  return c;
}
const nearColliders = (x, z) => hash.get(hk(Math.floor(x / HC), Math.floor(z / HC))) || EMPTY;
export const groundAt = (x, z) => terrainHeight(x, z);
export function collide(p, r) {
  const l = nearColliders(p.x, p.z);
  let hit = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c.box) {
      const dx = p.x - c.x, dz = p.z - c.z;
      let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const cx = clamp(lx, -c.hx, c.hx), cz = clamp(lz, -c.hz, c.hz);
      const ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d > 1e-5) { const k = (r - d) / d; lx += ex * k; lz += ez * k; }
      else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) lx = Math.sign(lx || 1) * (c.hx + r); else lz = Math.sign(lz || 1) * (c.hz + r); }
      p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c; hit = true;
    } else {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; }
    }
  }
  const rr = Math.hypot(p.x, p.z);
  if (rr > BOUND) { p.x *= BOUND / rr; p.z *= BOUND / rr; }
  return hit;
}
export const inWater = (x, z) => terrainHeight(x, z) < WATER - 0.9;
// is a point inside a solid thing (buildings, big rocks, stalls)? used to keep the camera out of walls
export function solidAt(x, z, y) {
  const l = nearColliders(x, z);
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c.camH !== undefined && y > c.camH) continue;
    if (c.box) { const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx && Math.abs(lz) < c.hz) return true; }
    else if (c.r > 0.8 && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
  }
  return false;
}

// ---------- layout ----------
function layout(id) {
  const Z = ZONES[id], r = mulberry32(Z.seed * 977);
  // a Greater Rift is open ground: no lake, no camps, no roads
  if (Z.rift) { LK = { x: 9999, z: 9999, r: 1 }; CAMPS = []; PATHS = []; return; }
  const base = r() * Math.PI * 2;
  LK = { x: Math.cos(base + Math.PI) * 112, z: Math.sin(base + Math.PI) * 112, r: 36 };
  if (Z.look.coast) LK = { x: -120, z: 120, r: 26 };
  CAMPS = [];
  for (let i = 0; i < 5; i++) {
    let a = base + i * 1.22 + 0.4, d = 74 + i * 25;
    for (let t = 0; t < 12; t++) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - LK.x, z - LK.z) > LK.r + 24 && !(Z.look.coast && x > 60)) break; a += 0.35; }
    CAMPS.push({ i, x: Math.cos(a) * d, z: Math.sin(a) * d, h: 0, lvl: [1 + i * 2, 3 + i * 2] });
  }
  let ba = base + 5 * 1.22 + 0.5;
  for (let t = 0; t < 14; t++) { const x = Math.cos(ba) * 176, z = Math.sin(ba) * 176; if (Math.hypot(x - LK.x, z - LK.z) > LK.r + 30 && !(Z.look.coast && x > 50)) break; ba += 0.3; }
  CAMPS.push({ i: 5, x: Math.cos(ba) * 176, z: Math.sin(ba) * 176, h: 0, lvl: [12, 12], boss: true });
  PATHS = CAMPS.map(c => [0, 0, c.x, c.z]);
  // camps take the height of the land under them, measured without the camp itself
  const saved = CAMPS; CAMPS = [];
  for (const c of saved) c.h = rawHeight(c.x, c.z);
  CAMPS = saved;
}

// ---------- terrain mesh ----------
function buildTerrain(scene, tex) {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const h = rawHeight(pos.getX(i), pos.getZ(i)); pos.setY(i, h); H[i] = h; }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, splat = new Float32Array(pos.count * 4);
  const L = look;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), ny = nrm.getY(i);
    const n = N3(x * 0.02, z * 0.02), n2 = N1(x * 0.06 + 3, z * 0.06);
    let rock = smoothstep(0.86, 0.7, ny) + smoothstep(14, 30, h) * 0.5 * (L.snow ? 0 : 1);
    let dirt = (1 - smoothstep(2.2, 4.5, pathDist(x, z) + n * 2)) + smoothstep(0.35, 0.7, n2) * 0.4;
    for (const c of CAMPS) dirt += (1 - smoothstep(8, 16, Math.hypot(x - c.x, z - c.z) + n * 3)) * 0.9;
    let top = 0;
    if (L.snow) top = 0.65 + smoothstep(0.75, 0.95, ny) * 0.6 + n * 0.3;
    else if (L.mesa) top = smoothstep(-0.2, 0.4, n) * 0.8;
    else top = smoothstep(0.15, 0.55, n) * 0.55;
    top += (1 - smoothstep(0.6, 2.2, h)) * 1.6; // beaches and lake shores
    if (h < -0.3) { dirt += 1; top *= 0.6; }
    const r0 = Math.hypot(x, z);
    if (r0 < 30) dirt += (1 - smoothstep(14, 30, r0)) * 0.7;
    rock = clamp(rock, 0, 1.2); dirt = clamp(dirt, 0, 1.1); top = clamp(top, 0, 1.4);
    let grass = clamp(1.05 - rock - dirt * 0.8 - top * 0.6, 0, 1);
    const s = grass + dirt + rock + top + 1e-4;
    splat[i * 4] = grass / s; splat[i * 4 + 1] = dirt / s; splat[i * 4 + 2] = rock / s; splat[i * 4 + 3] = top / s;
    SPL.set([grass / s, dirt / s, rock / s, top / s], i * 4);
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, normalMap: tex.normals[0], map: tex.maps[0] });
  const U = { tL0: { value: tex.maps[0] }, tL1: { value: tex.maps[1] }, tL2: { value: tex.maps[2] }, tL3: { value: tex.maps[3] }, tN0: { value: tex.normals[0] }, tN1: { value: tex.normals[1] }, tN2: { value: tex.normals[2] }, tN3: { value: tex.normals[3] } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 splat; varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vSplat = splat; vWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `uniform sampler2D tL0, tL1, tL2, tL3, tN0, tN1, tN2, tN3; varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;
      vec4 tri(sampler2D t, float s){ vec3 b = pow(abs(vWN), vec3(4.0)); b /= (b.x+b.y+b.z); return texture2D(t, vWP.zy*s)*b.x + texture2D(t, vWP.xz*s)*b.y + texture2D(t, vWP.xy*s)*b.z; }
      vec4 layer(sampler2D t, float s){ return mix(texture2D(t, vWP.xz*s), texture2D(t, vWP.xz*s*0.27 + 0.31), 0.38); }
      vec4 blendW(vec4 hts){ vec4 w = vSplat * (0.35 + hts); float m = max(max(w.x,w.y),max(w.z,w.w)) - 0.18; w = max(w - m, 0.0); return w / (w.x+w.y+w.z+w.w+1e-4); }
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 c0 = layer(tL0, 0.21), c1 = layer(tL1, 0.17), c2 = tri(tL2, 0.08), c3 = layer(tL3, 0.13);
        vec4 hts = vec4(dot(c0.rgb, vec3(0.33)), dot(c1.rgb, vec3(0.33)) + 0.1, dot(c2.rgb, vec3(0.33)) + 0.15, dot(c3.rgb, vec3(0.33)));
        vec4 sw = blendW(hts);
        vec3 alb = c0.rgb*sw.x + c1.rgb*sw.y + c2.rgb*sw.z + c3.rgb*sw.w;
        float far = smoothstep(40.0, 160.0, length(vWP - cameraPosition));
        alb *= mix(1.0, 0.92, far);
        diffuseColor.rgb *= alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - sw.w * 0.25 * ' + (look.snow ? '1.0' : '0.0') + ' + sw.z * 0.02;')
      .replace('#include <normal_fragment_maps>', `
        vec3 mn = (texture2D(tN0, vWP.xz*0.21).xyz*2.0-1.0)*sw.x + (texture2D(tN1, vWP.xz*0.17).xyz*2.0-1.0)*sw.y + (tri(tN2, 0.08).xyz*2.0-1.0)*sw.z + (texture2D(tN3, vWP.xz*0.13).xyz*2.0-1.0)*sw.w;
        mn.xy *= 0.9; normal = normalize(tbn * mn);`);
  };
  mat.customProgramCacheKey = () => 'terrain' + (look.snow ? 's' : '');
  const mesh = own(new THREE.Mesh(geo, mat));
  mesh.receiveShadow = true;
  scene.add(mesh);
  W.terrain = mesh;
  // height & grass mask for the GPU grass
  const data = new Float32Array(GW * GW * 4);
  for (let i = 0; i < GW * GW; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const g = splat[i * 4] * (H[i] > 0.6 ? 1 : 0) * (Math.hypot(x, z) < 16 ? 0.25 : 1);
    data[i * 4] = H[i]; data[i * 4 + 1] = g; data[i * 4 + 2] = clamp(N1(x * 0.015, z * 0.015) * 0.5 + 0.5, 0, 1); data[i * 4 + 3] = splat[i * 4 + 3];
  }
  const ht = new THREE.DataTexture(data, GW, GW, THREE.RGBAFormat, THREE.FloatType);
  ht.needsUpdate = true;
  W.heightTex = own(ht);
}

// distant ring of mountains past the edge of the zone so the horizon is never empty
function buildHorizon(scene) {
  const seg = 160, rings = 8, pos = [], col = [], idx = [];
  const rc = new THREE.Color(look.rock), tc = new THREE.Color(look.snow ? '#ffffff' : look.rock).lerp(new THREE.Color('#ffffff'), look.snow ? 0 : 0.15);
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, R = 250 + j * 70, x = Math.cos(a) * R, z = Math.sin(a) * R;
    let h = (ridged(x * 0.004, z * 0.004) * 90 + 10) * smoothstep(0, 2, j) * (1 - j / rings * 0.4);
    if (look.coast && x > 40) h = -6;
    pos.push(x, h - 6, z);
    const c = rc.clone().lerp(tc, smoothstep(50, 90, h)); col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = own(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: false })));
  scene.add(m);
}

// ---------- sky (built once) ----------
let skyBuilt = false;
function buildSky(scene, renderer) {
  if (skyBuilt) return; skyBuilt = true;
  const sky = new Sky(); sky.scale.setScalar(4000); scene.add(sky);
  const u = sky.material.uniforms; u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
  W.sky = sky; W.skyU = u;
  const envSky = new Sky(); envSky.material = sky.material; envSky.scale.setScalar(50);
  W.envScene = new THREE.Scene(); W.envScene.add(envSky);
  W.pmrem = new THREE.PMREMGenerator(renderer); W.envT = 99;
  const sun = new THREE.DirectionalLight(0xffffff, 3.5);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -60; sc.right = sc.top = 60; sc.near = 1; sc.far = 500;
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2;
  scene.add(sun, sun.target); W.sun = sun;
  W.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x5d5040, 0.6); scene.add(W.hemi);
  scene.fog = new THREE.FogExp2(0xaec3d6, 0.0024);
  // stars
  const sp = [], rng = mulberry32(5);
  for (let i = 0; i < 2600; i++) { const t = rng() * Math.PI * 2, y = rng() * 0.95 + 0.05, r = Math.sqrt(1 - y * y); sp.push(Math.cos(t) * r * 1900, y * 1900, Math.sin(t) * r * 1900); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  W.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdde6ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  W.stars.renderOrder = 2; scene.add(W.stars);
  W.moon = new THREE.Mesh(new THREE.SphereGeometry(34, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.3, 2.6), fog: false, transparent: true }));
  W.moon.renderOrder = 3; scene.add(W.moon);
  // drifting cloud layer: a dome shaded with moving noise
  const cg = new THREE.SphereGeometry(1800, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  W.cloudU = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uCover: { value: 0.5 } };
  W.clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    uniforms: W.cloudU, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform vec3 uSun; uniform vec3 uCol; uniform vec3 uShade; uniform float uCover; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fb(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
      void main(){
        if (vD.y < 0.02) discard;
        vec2 p = vD.xz / (vD.y + 0.12) * 1.6 + vec2(uTime*0.006, uTime*0.0025);
        float d = fb(p); float d2 = fb(p + uSun.xz*0.06);
        float c = smoothstep(uCover, uCover + 0.32, d);
        float lit = clamp(0.55 + (d - d2) * 3.5, 0.0, 1.2);
        vec3 col = mix(uShade, uCol, lit);
        float a = c * smoothstep(0.02, 0.22, vD.y) * 0.92;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  W.clouds.renderOrder = 1; scene.add(W.clouds);
}

// ---------- water ----------
function buildWater(scene) {
  const tx = textures();
  const wg = new THREE.PlaneGeometry(SIZE * 3, SIZE * 3, 1, 1); wg.rotateX(-Math.PI / 2);
  tx.waterN.repeat.set(1, 1);
  const wm = new THREE.MeshStandardMaterial({ color: look.water, roughness: 0.04, metalness: 0.0, normalMap: tx.waterN, transparent: true });
  const U = { uTime: { value: 0 }, uH: { value: W.heightTex }, uDeep: { value: new THREE.Color(look.water).multiplyScalar(0.35) }, uShal: { value: new THREE.Color(look.water).lerp(new THREE.Color('#9fe8e0'), 0.45) } };
  W.waterU = U;
  wm.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime; uniform sampler2D uH; uniform vec3 uDeep; uniform vec3 uShal; varying vec3 vWP;
      float terr(vec2 p){ vec2 uv = (p + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)}; if (uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) return -12.0; return texture2D(uH, uv * ${(SEG / GW).toFixed(5)} + ${(0.5 / GW).toFixed(5)}).r; }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float depth = max(0.0, -terr(vWP.xz));
        float sh = smoothstep(0.0, 4.5, depth);
        diffuseColor.rgb = mix(uShal, uDeep, sh);
        float foam = (1.0 - smoothstep(0.0, 0.22, depth)) * (0.6 + 0.4*sin(uTime*1.7 + vWP.x*0.7 + vWP.z*0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), foam * 0.5);
        diffuseColor.a = mix(0.55, 0.94, sh) + foam*0.3;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 n1 = texture2D(normalMap, vWP.xz*0.035 + vec2(uTime*0.012, uTime*0.008)).xyz*2.0-1.0;
        vec3 n2 = texture2D(normalMap, vWP.xz*0.09 - vec2(uTime*0.02, -uTime*0.011)).xyz*2.0-1.0;
        vec3 mn = normalize(vec3(n1.xy + n2.xy, n1.z*n2.z)); mn.xy *= 0.55;
        normal = normalize(tbn * mn);`);
  };
  const water = own(new THREE.Mesh(wg, wm));
  water.position.y = WATER; water.receiveShadow = true; water.renderOrder = 5;
  scene.add(water); W.water = water;
}

// ---------- grass (GPU placed around the camera, lit and shadowed like everything else) ----------
const windU = { value: 0 };
export function setGrassCount(n) { if (W.grass) W.grass.geometry.instanceCount = Math.min(n, W.grassMax); }
function buildGrass(scene, count) {
  const S = 110;
  const g = new THREE.InstancedBufferGeometry();
  const w = 0.06;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.75, 0.35, 0.02, w * 0.75, 0.35, 0.02, -w * 0.4, 0.7, 0.06, w * 0.4, 0.7, 0.06, 0, 1, 0.12], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(21).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  const off = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { off[i * 3] = Math.random() * S; off[i * 3 + 1] = Math.random(); off[i * 3 + 2] = Math.random() * S; }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  g.instanceCount = count; W.grassMax = count;
  const c1 = new THREE.Color(look.grass).multiplyScalar(0.55), c2 = new THREE.Color(look.grass2), c3 = new THREE.Color(look.snow ? '#dfe8f0' : look.grass2).lerp(new THREE.Color('#ffffff'), look.snow ? 0 : 0.1);
  const U = { uTime: windU, uCam: { value: new THREE.Vector3() }, uH: { value: W.heightTex }, uSize: { value: S }, uBase: { value: c1 }, uTip: { value: c2 }, uTop: { value: c3 }, uTall: { value: look.mesa ? 0.6 : look.snow ? 0.5 : 1 } };
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uTime; uniform vec3 uCam; uniform sampler2D uH; uniform float uSize; uniform vec3 uBase; uniform vec3 uTip; uniform vec3 uTop; uniform float uTall;
      attribute vec3 aOff; varying vec3 vGC;
      vec4 hs(vec2 p){ vec2 f = (p + ${HALF.toFixed(1)}) / ${CELL.toFixed(4)}; vec2 i = floor(f); vec2 t = f - i;
        vec4 a = texture2D(uH, (i + 0.5)/${GW.toFixed(1)}), b = texture2D(uH, (i + vec2(1.5,0.5))/${GW.toFixed(1)}), c = texture2D(uH, (i + vec2(0.5,1.5))/${GW.toFixed(1)}), d = texture2D(uH, (i + 1.5)/${GW.toFixed(1)});
        return mix(mix(a,b,t.x), mix(c,d,t.x), t.y); }
      ` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0,1.0,0.0);')
      .replace('#include <begin_vertex>', `
        vec2 c = uCam.xz;
        vec2 p = mod(aOff.xz - c + uSize*0.5, uSize) + c - uSize*0.5;
        vec4 h = hs(p);
        float d = length(p - c);
        float rnd = aOff.y;
        float fade = (1.0 - smoothstep(uSize*0.32, uSize*0.49, d)) * smoothstep(0.25, 0.6, h.g + fract(rnd*5.7)*0.2);
        float s = (0.45 + rnd*0.6) * fade * uTall;
        float a = rnd * 43.7;
        vec3 v = position; v.y *= s * (0.8 + fract(rnd*7.3)*0.7); v.x *= max(s, 0.001) * 1.2;
        float ca = cos(a), sa = sin(a);
        vec3 r = vec3(v.x*ca - v.z*sa, v.y, v.x*sa + v.z*ca);
        float bend = position.y * position.y;
        float gust = sin(uTime*0.6 + p.x*0.02 + p.y*0.015)*0.5 + 0.5;
        float wv = sin(uTime*1.9 + p.x*0.16 + p.y*0.12)*(0.35 + gust*0.6) + sin(uTime*3.7 + p.x*0.6 + p.y*0.4)*0.18;
        r.x += wv * 0.25 * bend * s; r.z += wv * 0.14 * bend * s;
        vec3 transformed = vec3(p.x, h.r - 0.04, p.y) + r;
        vec2 dp = transformed.xz - uCam.xz; float pd = length(dp);
        transformed.xz += (dp / max(pd, 0.001)) * max(0.0, 1.0 - pd) * 0.6 * bend;
        vec3 tip = mix(uTip, uTop, h.a * 0.8);
        vGC = mix(uBase * (0.75 + h.b*0.5), tip * (0.8 + h.b*0.4), position.y) * (0.85 + fract(rnd*13.1)*0.3);`);
    sh.fragmentShader = 'varying vec3 vGC;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vGC;');
  };
  mat.customProgramCacheKey = () => 'grass';
  const mesh = own(new THREE.Mesh(g, mat));
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  scene.add(mesh); W.grass = mesh; W.grassU = U;
}

// ---------- trees ----------
function windify(mat, amt, key) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float wph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
      #else
        float wph = 0.0;
      #endif
      float wk = max(position.y - 1.5, 0.0) * ${amt.toFixed(3)};
      transformed.x += (sin(uTime * 1.3 + wph) + sin(uTime * 3.1 + wph * 2.0 + position.y) * 0.25) * wk;
      transformed.z += cos(uTime * 1.1 + wph * 1.3) * wk * 0.7;`);
  };
  mat.customProgramCacheKey = () => 'wind' + key;
  return mat;
}
// leaf cards around a crown, normals bent outward from its centre so canopies light softly
function cards(n, cx, cy, cz, rx, ry, rz, size, rng, droop = 0, sizeY = 1) {
  const gs = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(size, size * sizeY);
    const u = rng() * 2 - 1, t = rng() * Math.PI * 2, rr = Math.sqrt(1 - u * u), k = Math.cbrt(rng()) * 0.9 + 0.1;
    g.rotateX(rng() * Math.PI - droop); g.rotateY(rng() * Math.PI * 2); g.rotateZ((rng() - 0.5) * 0.8);
    g.translate(cx + Math.cos(t) * rr * rx * k, cy + u * ry * k, cz + Math.sin(t) * rr * rz * k);
    gs.push(g);
  }
  const m = mergeGeometries(gs), p = m.attributes.position, nn = m.attributes.normal;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) - cx, (p.getY(i) - cy) * 0.7 + 0.25 * ry, p.getZ(i) - cz).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  return m;
}
function branchGeo(segs) {
  const gs = [];
  for (const [x0, y0, z0, x1, y1, z1, r0, r1] of segs) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, 7, 3, true); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * L * 0.5);
    gs.push(g);
  }
  return mergeGeometries(gs);
}
function treeKinds() {
  const r = mulberry32(99), K = {};
  K.oak = { trunk: branchGeo([[0, 0, 0, 0.1, 3.4, 0, 0.42, 0.28], [0.1, 3.0, 0, 1.6, 4.6, 0.3, 0.2, 0.08], [0.1, 3.2, 0, -1.4, 4.8, -0.5, 0.2, 0.08], [0.1, 3.4, 0, 0.3, 5.6, 1.3, 0.18, 0.07], [0.1, 3.3, 0, -0.2, 5.5, -1.4, 0.16, 0.06]]),
    leaf: mergeGeometries([cards(26, 0, 5.2, 0, 2.6, 1.7, 2.6, 2.2, r), cards(12, 1.4, 4.6, 0.3, 1.4, 1.1, 1.4, 1.9, r), cards(12, -1.3, 4.8, -0.5, 1.4, 1.1, 1.4, 1.9, r)]), tex: 'leaf', r: 0.45 };
  K.birch = { trunk: branchGeo([[0, 0, 0, 0.05, 5.2, 0, 0.22, 0.12], [0.05, 3.2, 0, 0.9, 4.8, 0.2, 0.08, 0.04], [0.05, 3.8, 0, -0.8, 5.4, -0.2, 0.08, 0.04]]), leaf: cards(30, 0, 5.4, 0, 1.6, 2.2, 1.6, 1.7, r), tex: 'leaf', bark: '#e8e4dc', r: 0.3 };
  const pine = [];
  for (let i = 0; i < 6; i++) { const y = 2 + i * 1.05, rad = 2.4 - i * 0.36; pine.push(cards(10 - i, 0, y, 0, rad, 0.35, rad, 2.1 - i * 0.18, r, 0.9, 1.2)); }
  K.pine = { trunk: branchGeo([[0, 0, 0, 0, 8.2, 0, 0.36, 0.06]]), leaf: mergeGeometries(pine), tex: 'needle', r: 0.4 };
  K.dead = { trunk: branchGeo([[0, 0, 0, 0.3, 3.6, 0, 0.36, 0.2], [0.3, 2.6, 0, 1.8, 4.2, 0.4, 0.14, 0.04], [0.3, 3.0, 0, -1.2, 4.6, -0.6, 0.13, 0.04], [0.3, 3.6, 0, 0.6, 5.4, -0.2, 0.12, 0.03], [1.0, 3.4, 0.2, 1.6, 3.4, 1.2, 0.07, 0.02]]), leaf: null, r: 0.4 };
  const fr = [];
  for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(1.1, 3.6, 1, 6); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) + 1.8; p.setXYZ(k, p.getX(k), -y * y * 0.12, y); } g.rotateY(i / 9 * Math.PI * 2); g.translate(0.9, 6.6, 0); fr.push(g); }
  const frond = mergeGeometries(fr); frond.computeVertexNormals();
  K.palm = { trunk: branchGeo([[0, 0, 0, 0.4, 2.4, 0, 0.3, 0.24], [0.4, 2.4, 0, 0.8, 4.6, 0, 0.24, 0.2], [0.8, 4.6, 0, 0.9, 6.7, 0, 0.2, 0.17]]), leaf: frond, tex: 'needle', r: 0.35 };
  return K;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
export const trees = [];
function okSpot(x, z, minH = 0.8) {
  const h = terrainHeight(x, z), r = Math.hypot(x, z);
  if (h < minH || r > BOUND + 8) return false;
  if (r < 48 || pathDist(x, z) < 6) return false;
  for (const c of CAMPS) if (Math.hypot(x - c.x, z - c.z) < (c.boss ? 22 : 16)) return false;
  const s = Math.abs(terrainHeight(x + 1, z) - terrainHeight(x - 1, z)) + Math.abs(terrainHeight(x, z + 1) - terrainHeight(x, z - 1));
  return s < 1.6;
}
function buildTrees(scene, rng) {
  const tx = textures(), K = treeKinds();
  const kinds = [look.tree, look.tree2].filter((v, i, a) => a.indexOf(v) === i);
  const want = Math.round(1500 * look.trees);
  const spots = { [kinds[0]]: [], [kinds[1] || kinds[0]]: [] };
  for (let i = 0; i < want * 4 && spots[kinds[0]].length + (spots[kinds[1]] || []).length < want; i++) {
    const x = (rng() - 0.5) * SIZE * 1.02, z = (rng() - 0.5) * SIZE * 1.02;
    const dens = smoothstep(-0.25, 0.35, N1(x * 0.009 + 40, z * 0.009)) * (look.sparse ? 0.45 : 1);
    if (rng() > dens || !okSpot(x, z)) continue;
    const k = kinds.length > 1 && N2(x * 0.006, z * 0.006) > 0.15 ? kinds[1] : kinds[0];
    spots[k].push([x, z, 0.75 + rng() * 0.6, rng() * Math.PI * 2]);
  }
  for (const k in spots) {
    const list = spots[k], T = K[k];
    if (!list.length) continue;
    const bark = new THREE.MeshStandardMaterial({ map: tx.bark, normalMap: tx.barkN, color: T.bark || (look.snow ? '#8a7a6a' : '#a08a70'), roughness: 0.95 });
    windify(bark, 0.012, 'b');
    const tm = own(new THREE.InstancedMesh(T.trunk, bark, list.length)); tm.castShadow = true; tm.receiveShadow = true;
    let lm = null;
    if (T.leaf) {
      const lt = tx[T.tex];
      const lmat = new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, color: '#ffffff' });
      if (look.glow) { lmat.emissive = new THREE.Color(look.leaf[0]); lmat.emissiveIntensity = 0.25; lmat.emissiveMap = lt; }
      windify(lmat, 0.035, 'l' + (look.glow ? 'g' : ''));
      lm = own(new THREE.InstancedMesh(T.leaf, lmat, list.length)); lm.castShadow = true; lm.receiveShadow = true;
      lm.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: 0.45 });
    }
    list.forEach(([x, z, s, a], i) => {
      const y = terrainHeight(x, z) - 0.15;
      _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set((rng() - 0.5) * 0.08, a, (rng() - 0.5) * 0.08)), _s.set(s, s * (0.9 + rng() * 0.25), s));
      tm.setMatrixAt(i, _m);
      if (lm) { lm.setMatrixAt(i, _m); _c.set(look.leaf[(rng() * look.leaf.length) | 0]).multiplyScalar(0.85 + rng() * 0.3); lm.setColorAt(i, _c); }
      addCollider({ x, z, r: T.r * s });
      trees.push({ x, z, s, k });
    });
    scene.add(tm); if (lm) scene.add(lm);
  }
}

// ---------- rocks, crystals, flowers ----------
export function rockGeo(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), n = makeNoise(seed), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const k = 1 + n(_v.x * 1.2 + _v.y, _v.z * 1.2 - _v.y) * 0.32 + n(_v.x * 3.1, _v.z * 3.1 + _v.y * 2) * 0.09;
    _v.multiplyScalar(k); _v.y *= 0.7; p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  g.computeVertexNormals();
  return g;
}
let rockMat = null;
export function rockMaterial() {
  if (rockMat) return rockMat;
  const t = W.ttex;
  rockMat = new THREE.MeshStandardMaterial({ roughness: 0.9, color: '#ffffff' });
  rockMat.onBeforeCompile = sh => {
    sh.uniforms.tR = { value: t.maps[2] }; sh.uniforms.tRN = { value: t.normals[2] }; sh.uniforms.tT = { value: t.maps[3] };
    sh.vertexShader = 'varying vec3 vWP2; varying vec3 vWN2;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 wp2 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp2 = instanceMatrix * wp2;
      #endif
      vWP2 = (modelMatrix * wp2).xyz; vWN2 = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = `uniform sampler2D tR, tRN, tT; varying vec3 vWP2; varying vec3 vWN2;
      vec4 tp(sampler2D t, float s){ vec3 b = pow(abs(vWN2), vec3(4.0)); b /= (b.x+b.y+b.z); return texture2D(t, vWP2.zy*s)*b.x + texture2D(t, vWP2.xz*s)*b.y + texture2D(t, vWP2.xy*s)*b.z; }
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec3 rc = tp(tR, 0.25).rgb; float up = smoothstep(0.55, 0.9, normalize(vWN2).y); rc = mix(rc, texture2D(tT, vWP2.xz*0.3).rgb, up * ${look.snow ? '0.9' : '0.25'}); diffuseColor.rgb *= rc;`)
      .replace('#include <normal_fragment_maps>', 'vec3 mn = tp(tRN, 0.25).xyz*2.0-1.0; normal = normalize(tbn * mn);');
  };
  rockMat.normalMap = t.normals[2];
  rockMat.customProgramCacheKey = () => 'rock' + (look.snow ? 's' : '');
  return rockMat;
}
function buildRocks(scene, rng) {
  const geos = [rockGeo(1), rockGeo(2), rockGeo(3)];
  const per = [[], [], []];
  for (let i = 0; i < 1400 && per[0].length + per[1].length + per[2].length < 380; i++) {
    const x = (rng() - 0.5) * SIZE, z = (rng() - 0.5) * SIZE;
    if (!okSpot(x, z, -3) && !(Math.hypot(x, z) > 60 && pathDist(x, z) > 5 && rng() < 0.3)) continue;
    if (Math.hypot(x, z) < 46) continue;
    per[(rng() * 3) | 0].push([x, z, 0.4 + rng() ** 2.5 * 3.5, rng() * 6.3]);
  }
  geos.forEach((g, k) => {
    const im = own(new THREE.InstancedMesh(g, rockMaterial(), per[k].length));
    im.castShadow = im.receiveShadow = true;
    per[k].forEach(([x, z, s, a], i) => {
      const y = terrainHeight(x, z) - s * 0.25;
      _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rng() * 0.4, a, rng() * 0.4)), _s.set(s * (0.8 + rng() * 0.5), s * (0.7 + rng() * 0.5), s * (0.8 + rng() * 0.5)));
      im.setMatrixAt(i, _m);
      if (s > 0.9) addCollider({ x, z, r: s * 0.85 });
    });
    scene.add(im);
  });
  // crystal clusters on the Lumari coast and in the twilight glade
  if (look.crystals || look.glow) {
    const cg = mergeGeometries([0, 1, 2, 3, 4].map(i => { const g = new THREE.CylinderGeometry(0, 0.28, 1.6 + i * 0.3, 6, 1); g.translate(0, 0.8 + i * 0.15, 0); g.rotateZ((i - 2) * 0.28); g.rotateY(i * 1.3); return g; }));
    const col = new THREE.Color(look.crystals ? '#9ff0ff' : '#b080ff');
    const cm = own(new THREE.InstancedMesh(cg, new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0, transmission: 0, clearcoat: 1 }), 90));
    for (let i = 0; i < 90; i++) {
      let x, z, t = 0; do { x = (rng() - 0.5) * SIZE * 0.9; z = (rng() - 0.5) * SIZE * 0.9; t++; } while (!okSpot(x, z, 0.3) && t < 30);
      const s = 0.6 + rng() * 1.4;
      _m.compose(_v.set(x, terrainHeight(x, z) - 0.2, z), _q.setFromEuler(_e.set(0, rng() * 6, 0)), _s.set(s, s, s)); cm.setMatrixAt(i, _m);
    }
    cm.castShadow = true; scene.add(cm);
  }
  // flowers
  if (look.flowers.length) {
    const fg = mergeGeometries([new THREE.PlaneGeometry(0.22, 0.22).rotateX(-1.2).translate(0, 0.32, 0.04), new THREE.PlaneGeometry(0.22, 0.22).rotateX(-1.2).rotateY(2.1).translate(0.08, 0.26, -0.04), new THREE.CylinderGeometry(0.008, 0.01, 0.32, 3).translate(0, 0.16, 0)]);
    const n = 2600, fm = own(new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: look.glow ? '#ffffff' : '#000000', emissiveIntensity: look.glow ? 0.5 : 0 }), n));
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const x = (rng() - 0.5) * SIZE * 0.95, z = (rng() - 0.5) * SIZE * 0.95;
      if (N3(x * 0.05, z * 0.05) < 0.25 || !okSpot(x, z, 0.8)) continue;
      const s = 0.7 + rng() * 0.8;
      _m.compose(_v.set(x, terrainHeight(x, z) - 0.03, z), _q.setFromEuler(_e.set(0, rng() * 6.3, 0)), _s.set(s, s, s)); fm.setMatrixAt(k, _m);
      _c.set(look.flowers[(rng() * look.flowers.length) | 0]); fm.setColorAt(k, _c); k++;
    }
    fm.count = k; scene.add(fm);
  }
}

// ---------- towns ----------
export const spots = {};
const mats = {};
function townMats(Z) {
  const t = textures(), L = Z.look;
  const roofCol = new THREE.Color(L.roof);
  const faction = FACTIONS[zoneFaction(W.zone)];
  return {
    plaster: new THREE.MeshStandardMaterial({ map: t.plaster, normalMap: t.plasterN, roughness: 0.95, color: L.build === 'hut' ? '#c89a6a' : L.build === 'elven' ? '#b8b0d8' : L.build === 'crystal' ? '#f0f4ff' : '#ffffff' }),
    stone: new THREE.MeshStandardMaterial({ map: t.stone, normalMap: t.stoneN, roughness: 0.9, color: L.build === 'elven' ? '#7a7498' : '#a39d92' }),
    wood: new THREE.MeshStandardMaterial({ map: t.wood, normalMap: t.woodN, roughness: 0.85, color: L.build === 'elven' ? '#6a5a8a' : '#ffffff' }),
    roof: new THREE.MeshStandardMaterial({ map: t.roof, normalMap: t.roofN, roughness: 0.75, color: roofCol }),
    win: new THREE.MeshStandardMaterial({ color: '#2a1a0a', emissive: L.glow ? '#b080ff' : '#ffb050', emissiveIntensity: 1.2, roughness: 0.3 }),
    banner: new THREE.MeshStandardMaterial({ color: faction.col, roughness: 0.8, side: THREE.DoubleSide, map: t.cloth }),
    metal: new THREE.MeshStandardMaterial({ color: '#8a8070', metalness: 0.85, roughness: 0.35 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d8b050', metalness: 1, roughness: 0.25 }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.5) }),
    hide: new THREE.MeshStandardMaterial({ map: t.cloth, normalMap: t.clothN, color: '#a87a52', roughness: 0.95 }),
    crystal: new THREE.MeshPhysicalMaterial({ color: '#9ff0ff', emissive: '#4fc8e8', emissiveIntensity: 0.8, roughness: 0.1, clearcoat: 1 }),
  };
}
function addMesh(parent, geo, mat, x, y, z, ry = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
function gableRoof(w, d, h, over = 0.5) {
  const g = new THREE.BufferGeometry(), W2 = w / 2 + over, D2 = d / 2 + over;
  const v = [-W2, 0, -D2, W2, 0, -D2, 0, h, -D2, -W2, 0, D2, W2, 0, D2, 0, h, D2];
  const p = [0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2, 0, 1, 2, 3, 5, 4];
  const pos = [], uv = [];
  const sl = Math.hypot(W2, h);
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    const j = p[i + k]; pos.push(v[j * 3], v[j * 3 + 1], v[j * 3 + 2]);
    uv.push(v[j * 3 + 2] * 0.5, (Math.abs(v[j * 3]) < 0.01 ? sl : sl - Math.abs(v[j * 3]) / W2 * sl) * 0.5);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
function house(parent, M, style, x, z, ry, w, d, floors = 1) {
  const g = new THREE.Group(); g.position.set(x, TOWN_H - 0.2, z); g.rotation.y = ry; parent.add(g);
  const hgt = 3.2 * floors;
  if (style === 'hut') {
    const r = Math.max(w, d) / 2;
    addMesh(g, new THREE.CylinderGeometry(r, r * 1.05, 2.8, 16, 1), M.plaster, 0, 1.4, 0);
    addMesh(g, new THREE.ConeGeometry(r * 1.35, 3.2, 16, 1), M.hide, 0, 4.4, 0);
    addMesh(g, boxGeo(1.4, 2.1, 0.3), M.wood, 0, 1.05, r * 0.98);
    for (let i = 0; i < 5; i++) addMesh(g, new THREE.CylinderGeometry(0.06, 0.08, 2.2, 5), M.wood, Math.cos(i * 1.3) * 0.3, 6.1, Math.sin(i * 1.3) * 0.3).rotation.z = (i - 2) * 0.25;
    addCollider({ x, z, r: r + 0.2 });
    return g;
  }
  const wallMat = style === 'stone' || style === 'crystal' ? M.stone : M.plaster;
  addMesh(g, boxGeo(w + 0.4, 0.6, d + 0.4), M.stone, 0, 0.3, 0);
  addMesh(g, boxGeo(w, hgt, d, 0.35), wallMat, 0, 0.6 + hgt / 2, 0);
  if (style === 'timber') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(g, boxGeo(0.28, hgt, 0.28), M.wood, sx * w / 2, 0.6 + hgt / 2, sz * d / 2);
    for (let f = 0; f <= floors; f++) { addMesh(g, boxGeo(w + 0.1, 0.22, 0.22), M.wood, 0, 0.6 + f * 3.2, d / 2 + 0.02); addMesh(g, boxGeo(w + 0.1, 0.22, 0.22), M.wood, 0, 0.6 + f * 3.2, -d / 2 - 0.02); }
    for (const sx of [-0.3, 0.3]) { const b = addMesh(g, boxGeo(0.18, 3.4, 0.18), M.wood, sx * w, 0.6 + 1.6, d / 2 + 0.03); b.rotation.z = sx > 0 ? 0.6 : -0.6; }
  }
  if (style === 'elven' || style === 'crystal') {
    const t = addMesh(g, new THREE.CylinderGeometry(1.1, 1.3, hgt + 3, 10), wallMat, w / 2, 0.6 + (hgt + 3) / 2, -d / 2);
    addMesh(g, new THREE.ConeGeometry(1.6, 4.5, 10), style === 'crystal' ? M.crystal : M.roof, w / 2, 0.6 + hgt + 3 + 2.25, -d / 2);
    addCollider({ x: x + Math.cos(-ry) * (w / 2) - Math.sin(-ry) * (-d / 2), z: z + Math.sin(-ry) * (w / 2) + Math.cos(-ry) * (-d / 2), r: 1.3 });
    void t;
  }
  const roof = addMesh(g, gableRoof(w, d, style === 'stone' ? 2.4 : 3.2, 0.6), M.roof, 0, 0.6 + hgt, 0);
  roof.rotation.y = Math.PI / 2;
  // gable ends
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, style === 'stone' ? 2.4 : 3.2, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); tri.computeVertexNormals();
  void tri;
  addMesh(g, boxGeo(1.3, 2.3, 0.2), M.wood, 0, 0.6 + 1.15, d / 2 + 0.06);
  for (const sx of [-1, 1]) for (let f = 0; f < floors; f++) addMesh(g, boxGeo(0.9, 1.0, 0.12), M.win, sx * w * 0.3, 0.6 + f * 3.2 + 1.9, d / 2 + 0.05, 0, false);
  for (const sx of [-1, 1]) addMesh(g, boxGeo(0.12, 1.0, 0.9), M.win, sx * (w / 2 + 0.05), 0.6 + 1.9, 0, 0, false);
  if (style !== 'crystal') addMesh(g, boxGeo(0.8, 2.2, 0.8), M.stone, -w * 0.3, 0.6 + hgt + 2, -d * 0.2);
  const c = Math.cos(-ry), s = Math.sin(-ry);
  addCollider({ box: true, x, z, hx: w / 2 + 0.3, hz: d / 2 + 0.3, c: Math.cos(ry), s: Math.sin(ry) });
  void c; void s;
  return g;
}
const lamps = [];
function buildTown(scene, Z) {
  const M = townMats(Z); Object.assign(mats, M);
  const g = own(new THREE.Group()); scene.add(g);
  const style = Z.look.build;
  // plaza
  const plaza = addMesh(g, new THREE.CylinderGeometry(15, 15.4, 0.4, 48), M.stone, 0, TOWN_H - 0.05, 0, 0, false);
  plaza.material = M.stone.clone(); plaza.material.map = M.stone.map.clone(); plaza.material.map.repeat.set(5, 5); plaza.material.map.needsUpdate = true;
  // centrepiece: a brazier on a plinth with the faction banner
  addMesh(g, new THREE.CylinderGeometry(1.6, 2, 1.2, 12), M.stone, 0, TOWN_H + 0.6, 0);
  addMesh(g, new THREE.CylinderGeometry(1.1, 0.7, 0.6, 12), M.metal, 0, TOWN_H + 1.5, 0);
  W.fires = [{ x: 0, y: TOWN_H + 1.9, z: 0, s: 1.6 }];
  addCollider({ x: 0, z: 0, r: 2.1, camH: TOWN_H + 2.2 });
  const fl = new THREE.PointLight(0xff9a40, 30, 22, 1.6); fl.position.set(0, TOWN_H + 3, 0); g.add(fl); lamps.push({ L: fl, base: 30, fire: true });
  // buildings in a ring around the plaza, doors facing in
  const R = mulberry32(Z.seed);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + 0.2;
    if (i === 2 || i === 6) continue; // gaps for roads
    const d = 24 + R() * 4, w = 7 + R() * 3, dd = 6 + R() * 2;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    house(g, M, style, x, z, -a - Math.PI / 2, w, dd, R() < 0.35 && style !== 'hut' ? 2 : 1);
  }
  // banners and lamps around the plaza
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 14, z = Math.sin(a) * 14;
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), M.wood, x, TOWN_H + 2.3, z);
    if (i % 2) {
      const b = addMesh(g, new THREE.PlaneGeometry(1, 2.2, 1, 6), M.banner, x, TOWN_H + 3.1, z, -a); b.position.x += Math.cos(a + Math.PI / 2) * 0.55; b.position.z += Math.sin(a + Math.PI / 2) * 0.55; b.userData.flag = 1; W.flags.push(b);
    } else {
      addMesh(g, boxGeo(0.4, 0.5, 0.4), M.win, x, TOWN_H + 4.7, z, 0, false);
      const L = new THREE.PointLight(Z.look.glow ? 0xb080ff : 0xffb060, 0, 14, 1.8); L.position.set(x, TOWN_H + 4.5, z); g.add(L); lamps.push({ L, base: 9 });
    }
    addCollider({ x, z, r: 0.25 });
  }
  // market stalls and crates
  for (let i = 0; i < 3; i++) {
    const a = 0.9 + i * 0.45, x = Math.cos(a) * 10, z = Math.sin(a) * 10;
    const s = new THREE.Group(); s.position.set(x, TOWN_H, z); s.rotation.y = -a + Math.PI / 2; g.add(s);
    addMesh(s, boxGeo(2.4, 0.9, 1.1), M.wood, 0, 0.45, 0);
    for (const sx of [-1.1, 1.1]) addMesh(s, new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5), M.wood, sx, 1.2, -0.45);
    const aw = addMesh(s, new THREE.PlaneGeometry(2.6, 1.4), M.banner, 0, 2.2, -0.1); aw.rotation.x = -1.1;
    addCollider({ x, z, r: 1.3, camH: TOWN_H + 2.6 });
  }
  // NPC spots around the plaza, in front of buildings
  const sp = (a, d) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) });
  Object.assign(spots, { quest: sp(0.25, 6.5), quest2: sp(3.6, 6.5), vendor: sp(1.35, 8.3), trainer: sp(4.6, 9), flight: sp(5.5, 11.5), inn: sp(2.6, 9), rift: sp(0.8, 12.5) });
}

// ---------- camps ----------
function buildCamps(scene, Z, rng) {
  const M = mats, g = own(new THREE.Group()); scene.add(g);
  for (const c of CAMPS) {
    const y = terrainHeight(c.x, c.z);
    if (c.boss) {
      // ring of standing stones around the boss arena
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, x = c.x + Math.cos(a) * 15, z = c.z + Math.sin(a) * 15;
        const s = addMesh(g, boxGeo(1.4, 5 + rng() * 2, 1), M.stone, x, terrainHeight(x, z) + 2.4, z, a); s.rotation.z = (rng() - 0.5) * 0.15; addCollider({ x, z, r: 0.9 });
      }
      continue;
    }
    if (c.i === 0 || c.i === 3) continue; // beast dens have no structures
    // tents and a campfire
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + rng(), x = c.x + Math.cos(a) * 8, z = c.z + Math.sin(a) * 8;
      const t = addMesh(g, new THREE.ConeGeometry(2, 2.6, 4, 1), M.hide, x, terrainHeight(x, z) + 1.2, z, rng() * 3);
      t.scale.set(1, 1, 1.4); addCollider({ x, z, r: 1.8 });
    }
    addMesh(g, new THREE.TorusGeometry(0.8, 0.22, 6, 10).rotateX(Math.PI / 2), M.stone, c.x, y + 0.15, c.z);
    W.fires.push({ x: c.x, y: y + 0.3, z: c.z, s: 0.9 });
  }
}

// ---------- gathering nodes (ore, herbs, fishing schools) and quest objects ----------
export const nodes = [];
const nodeGeo = {};
function buildNodes(scene, Z, rng) {
  nodes.length = 0;
  const ore = new THREE.MeshStandardMaterial({ color: '#c87a4a', metalness: 0.9, roughness: 0.35, emissive: '#5a2a10', emissiveIntensity: 0.4 });
  const gem = new THREE.MeshPhysicalMaterial({ color: '#ffcf3a', emissive: '#a87010', emissiveIntensity: 0.6, roughness: 0.1, clearcoat: 1 });
  nodeGeo.rock = rockGeo(77, 1); nodeGeo.nug = new THREE.OctahedronGeometry(0.22, 0);
  const herbCols = { herb1: '#f2d23a', herb2: '#6a8a3a', herb3: '#9ad8ff' };
  const mk = (kind, x, z, extra = {}) => {
    const y = terrainHeight(x, z), grp = new THREE.Group(); grp.position.set(x, kind === 'fish' ? WATER + 0.05 : y, z);
    if (kind === 'ore') {
      const r = new THREE.Mesh(nodeGeo.rock, rockMaterial()); r.scale.set(1.1, 0.9, 1.1); r.castShadow = r.receiveShadow = true; grp.add(r);
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(nodeGeo.nug, i === 0 ? gem : ore); const a = i * 0.9; m.position.set(Math.cos(a) * 0.75, 0.2 + (i % 3) * 0.2, Math.sin(a) * 0.75); m.rotation.set(i, i * 2, 0); grp.add(m); }
      addCollider({ x, z, r: 1 });
    } else if (kind === 'herb') {
      const col = new THREE.Color(herbCols[extra.mat]);
      const stem = new THREE.MeshStandardMaterial({ color: '#3a6a2a', side: THREE.DoubleSide, roughness: 0.8 });
      const fl = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, side: THREE.DoubleSide });
      for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.6), stem); l.position.set(Math.cos(i) * 0.12, 0.3, Math.sin(i) * 0.12); l.rotation.set(0.3 * Math.cos(i), i, 0.3 * Math.sin(i)); grp.add(l); }
      for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), fl); f.position.set(Math.cos(i * 1.6) * 0.16, 0.55 + i * 0.05, Math.sin(i * 1.6) * 0.16); grp.add(f); }
    } else if (kind === 'fish') {
      const rm = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dff', transparent: true, opacity: 0.4, depthWrite: false }));
      grp.add(rm); grp.userData.ring = rm;
    } else if (kind === 'crate') {
      const c = new THREE.Mesh(boxGeo(0.9, 0.7, 0.7), mats.wood); c.position.y = 0.35; c.castShadow = true; grp.add(c);
      const lid = new THREE.Mesh(boxGeo(0.95, 0.12, 0.75), mats.metal); lid.position.y = 0.72; grp.add(lid);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 0.6) })); gl.position.y = 1.1; grp.add(gl); grp.userData.glow = gl;
    }
    scene.add(own(grp));
    const n = { kind, x, z, y: grp.position.y, obj: grp, alive: true, t: 0, ...extra };
    nodes.push(n);
    return n;
  };
  const place = (kind, count, test, extra) => {
    for (let i = 0, k = 0; i < count * 40 && k < count; i++) {
      const x = (rng() - 0.5) * SIZE * 0.88, z = (rng() - 0.5) * SIZE * 0.88;
      if (!test(x, z)) continue;
      if (nodes.some(o => Math.hypot(o.x - x, o.z - z) < 14)) continue;
      mk(kind, x, z, typeof extra === 'function' ? extra(x, z) : extra); k++;
    }
  };
  place('ore', 26, (x, z) => okSpot(x, z, 0.8) && (terrainHeight(x, z) > 7 || rng() < 0.3), { mat: 'ore1' });
  place('herb', 34, (x, z) => okSpot(x, z, 0.8), (x, z) => ({ mat: Z.look.snow ? (rng() < 0.6 ? 'herb3' : 'herb2') : terrainHeight(x, z) < 3 ? 'herb2' : rng() < 0.2 ? 'herb3' : 'herb1' }));
  place('fish', 7, (x, z) => terrainHeight(x, z) < -2 && Math.hypot(x, z) < BOUND - 10, { mat: 'fish1' });
  // quest supply crates near the second camp
  const c = CAMPS[1];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, d = 12 + (i % 3) * 5; mk('crate', c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, { quest: true }); }
}
export function setNode(n, alive) { n.alive = alive; n.obj.visible = alive; n.t = alive ? 0 : n.kind === 'crate' ? 40 : 90; }

// the rift entrance: a ring of glowing pillars where you arrive and return after a fall
function buildRiftEntrance(scene) {
  const g = own(new THREE.Group()); scene.add(g);
  const stone = new THREE.MeshStandardMaterial({ color: '#2a2436', roughness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ color: '#c890ff', emissive: '#a060ff', emissiveIntensity: 2.2, roughness: 0.3 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 11, z = Math.sin(a) * 11, y = terrainHeight(x, z);
    const p = new THREE.Mesh(boxGeo(1.2, 6, 1.2), stone); p.position.set(x, y + 3, z); p.rotation.y = -a; p.castShadow = true; g.add(p);
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glow); c.position.set(x, y + 6.8, z); g.add(c);
    addCollider({ x, z, r: 0.9 });
  }
  const L = new THREE.PointLight(0xb070ff, 40, 30, 1.6); L.position.set(0, terrainHeight(0, 0) + 5, 0); g.add(L);
  W.fires = [];
}

// ---------- build / tear down ----------
export async function buildZone(id, scene, renderer, quality, step = async () => {}) {
  for (const o of zoneObjs) { scene.remove(o); o.traverse?.(c => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.dispose()); }); if (o.dispose) o.dispose(); }
  zoneObjs.length = 0; hash.clear(); trees.length = 0; lamps.length = 0; rockMat = null;
  W.zone = id; W.Z = ZONES[id]; W.flags = []; W.fires = [];
  look = ZONES[id].look;
  N1 = makeNoise(ZONES[id].seed); N2 = makeNoise(ZONES[id].seed + 1); N3 = makeNoise(ZONES[id].seed + 2);
  layout(id);
  W.camps = CAMPS; W.lake = LK;
  buildSky(scene, renderer);
  await step('Shaping the land…', 0.2);
  W.ttex = terrainTextures(look, ZONES[id].seed);
  buildTerrain(scene, W.ttex);
  buildHorizon(scene);
  await step('Filling the lakes…', 0.35);
  buildWater(scene);
  const rng = mulberry32(ZONES[id].seed * 31);
  buildTrees(scene, rng);
  await step('Raising the forests…', 0.5);
  buildRocks(scene, rng);
  if (ZONES[id].rift) { nodes.length = 0; buildRiftEntrance(scene); }
  else {
    buildTown(scene, ZONES[id]);
    buildCamps(scene, ZONES[id], rng);
    buildNodes(scene, ZONES[id], rng);
  }
  buildGrass(scene, quality === 'low' ? 26000 : quality === 'medium' ? 60000 : quality === 'high' ? 110000 : 160000);
  W.envT = 99;
}

// ---------- time of day, weather and wind ----------
const _sd = new THREE.Vector3(), cTmp = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color();
const cNight = new THREE.Color(0x0b1322), cSet = new THREE.Color(0xd09a78);
export function dayTime() { return (Date.now() / 1000 / 2400 + 0.3) % 1; } // one day lasts 40 minutes, the same for everyone
export function updateWorld(dt, cam, scene) {
  if (!W.Z) return;
  let tod = G.todOverride ?? dayTime();
  if (look.dusk) tod = 0.235 + Math.sin(G.t * 0.01) * 0.008; // the glade lives in an endless dusk
  G.tod = tod;
  const ang = (tod - 0.25) * Math.PI * 2;
  _sd.set(Math.cos(ang), Math.sin(ang), 0.38).normalize();
  const sy = _sd.y, dayF = smoothstep(-0.12, 0.16, sy);
  W.night = 1 - dayF; W.sunDir = _sd;
  W.skyU.sunPosition.value.copy(_sd);
  W.skyU.rayleigh.value = lerp(3.2, look.mesa ? 0.9 : 1.3, smoothstep(0, 0.5, sy));
  W.skyU.turbidity.value = lerp(10, look.mesa ? 8 : 3.5, smoothstep(0, 0.5, sy));
  W.sky.position.copy(cam.position);
  const L = W.sun, p = cam.position, px = Math.round(p.x / 4) * 4, pz = Math.round(p.z / 4) * 4;
  if (sy > -0.04) {
    L.position.set(px + _sd.x * 200, p.y + _sd.y * 200, pz + _sd.z * 200);
    const warm = smoothstep(0, 0.45, sy);
    L.color.setRGB(1, lerp(0.55, 0.95, warm), lerp(0.32, 0.86, warm));
    L.intensity = 3.0 * smoothstep(-0.04, 0.2, sy);
    if (look.dusk) { L.color.setRGB(0.85, 0.6, 1); L.intensity = 1.6; }
  } else {
    L.position.set(px - _sd.x * 200, p.y - _sd.y * 200, pz - _sd.z * 200);
    L.color.setRGB(0.55, 0.66, 1); L.intensity = 0.6 * smoothstep(-0.04, -0.25, sy);
  }
  L.target.position.set(px, p.y, pz);
  W.hemi.intensity = lerp(0.25, 0.5, dayF);
  scene.environmentIntensity = lerp(0.15, 0.42, dayF);
  W.hemi.color.set(0xbcd4ff).lerp(cNight, W.night * 0.6);
  W.hemi.groundColor.set(look.grass).multiplyScalar(lerp(0.15, 0.6, dayF));
  const sunset = clamp(1 - Math.abs(sy) / 0.28, 0, 1);
  cA.set(look.fog); cTmp.copy(cNight).lerp(cA, dayF).lerp(cSet, sunset * 0.45 * smoothstep(-0.2, 0, sy));
  if (look.dusk) cTmp.set('#2a2650');
  scene.fog.color.copy(cTmp);
  scene.fog.density = lerp(0.0042, look.mesa ? 0.0022 : 0.0016, dayF) + (look.dusk ? 0.003 : 0) + (look.snow ? 0.0008 : 0);
  W.stars.material.opacity = Math.max(W.night * W.night, look.dusk ? 0.6 : 0);
  W.stars.position.copy(p);
  W.moon.position.set(p.x - _sd.x * 1700, p.y - Math.abs(_sd.y) * 1700 * (look.dusk ? -0.3 : 1) + (look.dusk ? 500 : 0), p.z - _sd.z * 1700);
  W.moon.material.opacity = Math.max(smoothstep(0.2, 0.7, W.night), look.dusk ? 1 : 0);
  W.clouds.position.copy(p);
  const cu = W.cloudU; cu.uTime.value = G.t; cu.uSun.value.copy(_sd); cu.uCover.value = look.mesa ? 0.62 : look.snow ? 0.42 : 0.5;
  cB.setRGB(1, lerp(0.6, 0.97, smoothstep(0, 0.4, sy)), lerp(0.5, 0.95, smoothstep(0, 0.4, sy))).multiplyScalar(lerp(0.08, 1.35, dayF));
  cu.uCol.value.copy(cB); cu.uShade.value.copy(cB).multiplyScalar(0.55).lerp(cTmp, 0.3);
  G.renderer.toneMappingExposure = lerp(1.15, 0.6, dayF) * (look.dusk ? 1.35 : 1) * (G.exposureMul || 1);
  if (mats.win) mats.win.emissiveIntensity = lerp(0.4, 2.8, Math.max(W.night, look.dusk ? 1 : 0));
  for (const l of lamps) l.L.intensity = l.fire ? l.base * (0.85 + Math.sin(G.t * 13) * 0.06 + Math.random() * 0.12) : l.base * Math.max(W.night, look.dusk ? 1 : 0) * 1.6;
  windU.value = G.t;
  if (W.waterU) W.waterU.uTime.value = G.t;
  if (W.grassU) W.grassU.uCam.value.copy(p);
  for (const f of W.flags) f.rotation.y += Math.sin(G.t * 2 + f.position.x) * 0.002;
  for (const n of nodes) {
    if (!n.alive) { n.t -= dt; if (n.t <= 0) setNode(n, true); continue; }
    if (n.kind === 'fish') { const r = n.obj.userData.ring; const k = (G.t * 0.5 + n.x) % 1; r.scale.setScalar(0.5 + k); r.material.opacity = 0.5 * (1 - k); }
    if (n.kind === 'crate') n.obj.userData.glow.position.y = 1.1 + Math.sin(G.t * 3 + n.x) * 0.1;
  }
  W.envT += dt;
  if (W.envT > 4 && G.settings.quality !== 'low') {
    W.envT = 0;
    const rt = W.pmrem.fromScene(W.envScene, 0, 0.1, 200);
    if (W.envRT) W.envRT.dispose();
    W.envRT = rt; scene.environment = rt.texture;
  }
}
