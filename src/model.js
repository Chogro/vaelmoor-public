// Characters and creatures built from shaped primitives, with procedural animation
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RACES, FACTIONS } from './data.js';
import { textures } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, makeNoise } from './util.js';

const geoCache = {};
const gc = (k, f) => geoCache[k] || (geoCache[k] = f());
// limbs are smooth tapered capsules with a slight muscle swell, hanging down from their joint
const V2 = (x, y) => new THREE.Vector2(Math.max(0.0001, x), y);
const limbGeo = (r0, r1, len) => gc(`limb${r0}_${r1}_${len}`, () => {
  const p = [];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; p.push(V2(Math.cos(a) * r1, -len + Math.sin(a) * r1 * 0.7)); }
  for (let i = 1; i < 12; i++) { const t = i / 12, sw = Math.sin(Math.PI * clamp((t - 0.3) / 0.65, 0, 1)) * 0.1; p.push(V2(lerp(r1, r0, t) * (1 + sw), -len + t * len)); }
  for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push(V2(Math.cos(a) * r0, Math.sin(a) * r0 * 0.7)); }
  const g = new THREE.LatheGeometry(p, 24); g.computeVertexNormals(); return g;
});
const ballGeo = r => gc('ball' + r, () => new THREE.SphereGeometry(r, 32, 24));
const rbox = (w, h, d, r = 0.02) => gc(`rb${w}_${h}_${d}_${r}`, () => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.2, h / 2.2, d / 2.2)));
// rounded, slightly lumpy boulders for golems and stone creatures
const boulder = (r, seed) => gc(`bd${r}_${seed}`, () => { const g = new THREE.IcosahedronGeometry(r, 4), n = makeNoise(seed + 9), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + n(v.x * 3 / r + seed, v.z * 3 / r + v.y * 2 / r) * 0.14 + n(v.x * 8 / r, v.y * 8 / r) * 0.035; v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; });
const torsoGeo = (slender) => gc('torso' + slender, () => {
  const p = slender
    ? [[0.001, -0.03], [0.17, 0], [0.185, 0.08], [0.15, 0.2], [0.155, 0.3], [0.18, 0.42], [0.19, 0.5], [0.18, 0.58], [0.11, 0.645], [0.04, 0.66]]
    : [[0.001, -0.03], [0.165, 0], [0.18, 0.08], [0.16, 0.2], [0.175, 0.3], [0.21, 0.42], [0.225, 0.5], [0.21, 0.58], [0.12, 0.645], [0.05, 0.665]];
  // run a smooth curve through the profile so the body has no facets
  const curve = new THREE.CatmullRomCurve3(p.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  const pts = curve.getPoints(40).map(v => V2(v.x, v.y));
  const g = new THREE.LatheGeometry(pts, 48);
  g.scale(1.12, 1, 0.74); g.computeVertexNormals(); return g;
});
const shellGeo = (slender, k) => gc('shell' + slender + k, () => { const g = torsoGeo(slender).clone(); g.scale(k, 1.0, k * 1.06); g.translate(0, 0.005, 0); return g; });

const matCache = new Map();
function mat(key, f) { if (!matCache.has(key)) matCache.set(key, f()); return matCache.get(key); }
function skinMat(col, race) {
  const R = RACES[race] || {};
  return mat('skin' + col + race, () => {
    if (R.body?.crystal) return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.2, emissive: col, emissiveIntensity: 0.18, sheen: 0.5, sheenColor: new THREE.Color(R.body.glow) });
    if (R.body?.fur) return new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, map: textures().cloth });
    return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color('#ffccaa'), sheenRoughness: 0.6 });
  });
}
// armor surfaces: plate and mail are metal, leather is waxed hide, cloth is woven
export function gearMat(type, col) {
  return mat('g' + type + col, () => {
    const t = textures();
    if (type === 'plate') return new THREE.MeshStandardMaterial({ color: col, metalness: 0.85, roughness: 0.42, normalMap: t.metalN, normalScale: new THREE.Vector2(0.35, 0.35) });
    if (type === 'mail') return new THREE.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.55, normalMap: t.clothN, normalScale: new THREE.Vector2(1.2, 1.2) });
    if (type === 'leather') return new THREE.MeshStandardMaterial({ color: col, metalness: 0, roughness: 0.68, normalMap: t.barkN, normalScale: new THREE.Vector2(0.25, 0.25) });
    if (type === 'gold') return new THREE.MeshStandardMaterial({ color: col, metalness: 1, roughness: 0.25 });
    if (type === 'wood') return new THREE.MeshStandardMaterial({ color: col, map: t.wood, roughness: 0.8 });
    if (type === 'glow') return new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.2, roughness: 0.2 });
    return new THREE.MeshStandardMaterial({ color: col, metalness: 0, roughness: 0.9, map: t.cloth, normalMap: t.clothN });
  });
}
const eyeMat = (glow) => mat('eye' + glow, () => glow ? new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 3 }) : new THREE.MeshStandardMaterial({ color: '#141010', roughness: 0.45 }));
const hairMat = col => mat('hair' + col, () => new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.05, map: textures().cloth }));

function mesh(geo, m, parent, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; }
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// ---------- weapons ----------
export function weaponMesh(type, col = '#c8c8d0', q = 2) {
  const g = new THREE.Group();
  const metal = gearMat('plate', col), wood = gearMat('wood', '#7a5434'), grip = gearMat('leather', '#3a2416'), gold = gearMat('gold', '#d8b050');
  const glowC = ['#888888', '#ffffff', '#4aff4a', '#4a9aff', '#c06aff', '#ff9a2a'][q] || '#ffffff';
  // a blade drawn as a 2D outline and extruded with a soft bevel, so edges catch the light
  const blade = (pts, depth, bev) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 16 }); e.translate(0, 0, -depth / 2); e.computeVertexNormals(); return e; };
  const wrap = (y0, y1, r) => { for (let y = y0; y <= y1; y += 0.025) mesh(new THREE.TorusGeometry(r, 0.004, 8, 20).rotateX(Math.PI / 2), grip, g, 0, y, 0); };
  if (type === 'sword') {
    mesh(blade([[-0.032, 0.12], [0.032, 0.12], [0.028, 0.86], [0, 0.98], [-0.028, 0.86]], 0.006, 0.004), metal, g);
    mesh(rbox(0.012, 0.6, 0.012, 0.005), gearMat('plate', '#555b66'), g, 0, 0.45, 0.0);
    mesh(rbox(0.24, 0.035, 0.05, 0.014), gold, g, 0, 0.1, 0);
    for (const s of [-1, 1]) mesh(ballGeo(0.02), gold, g, s * 0.12, 0.1, 0);
    mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.2, 20), grip, g, 0, 0, 0); wrap(-0.08, 0.08, 0.022);
    mesh(ballGeo(0.034), gold, g, 0, -0.115, 0);
  } else if (type === 'axe') {
    mesh(limbGeo(0.026, 0.03, 0.85).clone().translate(0, 0.72, 0), wood, g);
    const s = new THREE.Shape(); s.moveTo(0, 0.07); s.bezierCurveTo(0.1, 0.12, 0.2, 0.2, 0.27, 0.05); s.bezierCurveTo(0.3, -0.05, 0.29, -0.15, 0.25, -0.2); s.bezierCurveTo(0.18, -0.08, 0.08, -0.07, 0, -0.07); s.closePath();
    const head = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 24 }); head.translate(0.02, 0.6, -0.009); head.computeVertexNormals();
    mesh(head, metal, g); mesh(rbox(0.06, 0.12, 0.05, 0.015), metal, g, 0.01, 0.6, 0); wrap(-0.1, 0.08, 0.03);
  } else if (type === 'mace') {
    mesh(limbGeo(0.024, 0.028, 0.6).clone().translate(0, 0.5, 0), wood, g); wrap(-0.08, 0.1, 0.027);
    const hd = mesh(ballGeo(0.075), metal, g, 0, 0.6, 0);
    for (let i = 0; i < 8; i++) { const f = mesh(rbox(0.016, 0.12, 0.07, 0.006), metal, hd); f.rotation.y = i * Math.PI / 4; f.position.set(Math.sin(i * Math.PI / 4) * 0.05, 0, Math.cos(i * Math.PI / 4) * 0.05); }
    mesh(new THREE.ConeGeometry(0.03, 0.07, 16), metal, hd, 0, 0.09, 0);
  } else if (type === 'dagger') {
    mesh(blade([[-0.024, 0.1], [0.024, 0.1], [0.018, 0.36], [0, 0.47], [-0.018, 0.36]], 0.005, 0.003), metal, g);
    mesh(rbox(0.12, 0.022, 0.038, 0.01), gold, g, 0, 0.09, 0);
    mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.13, 16), grip, g, 0, 0.02, 0); wrap(-0.03, 0.07, 0.018);
    mesh(ballGeo(0.022), gold, g, 0, -0.055, 0);
  } else if (type === 'staff') {
    // a gently bent shaft with a cage of gold around a glowing orb
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.52, 0), new THREE.Vector3(0.015, 0.1, 0), new THREE.Vector3(-0.01, 0.7, 0), new THREE.Vector3(0.02, 1.2, 0)]);
    mesh(new THREE.TubeGeometry(curve, 40, 0.026, 14), wood, g);
    for (let i = 0; i < 4; i++) { const c = mesh(new THREE.TorusGeometry(0.075, 0.01, 10, 32, Math.PI * 1.25), gold, g, 0.02, 1.27, 0); c.rotation.set(0, i * Math.PI / 2, 0.55); }
    mesh(new THREE.TorusGeometry(0.035, 0.01, 10, 24).rotateX(Math.PI / 2), gold, g, 0.02, 1.2, 0);
    const orb = mesh(new THREE.IcosahedronGeometry(0.065, 5), gearMat('glow', glowC), g, 0.02, 1.29, 0); orb.castShadow = false; g.userData.orb = orb;
  } else if (type === 'bow') {
    // a recurve limb traced as a tube
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 - 1, y = t * 0.62; pts.push(new THREE.Vector3(-0.2 * (1 - t * t) + 0.05 * Math.pow(Math.abs(t), 6) * 2, y, 0)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.017, 10), wood, g, 0.08, 0, 0);
    const sm = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.22, 6), gearMat('cloth', '#eeeeee'), g, 0.18, 0, 0); g.userData.string = sm;
    mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 16), grip, g, -0.115, 0, 0); 
  } else if (type === 'shield') {
    const d = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 64, 1); d.rotateX(Math.PI / 2); d.scale(0.85, 1.12, 1);
    // dome the face a little
    const p = d.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > 0) p.setZ(i, z + 0.035 * (1 - (x * x + y * y) / 0.08)); } d.computeVertexNormals();
    mesh(d, gearMat('plate', col), g);
    mesh(new THREE.TorusGeometry(0.262, 0.018, 12, 80).scale(0.85, 1.12, 1), gold, g, 0, 0, 0.02);
    mesh(new THREE.SphereGeometry(0.065, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), gold, g, 0, 0, 0.055);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mesh(ballGeo(0.012), gold, g, Math.cos(a) * 0.2, Math.sin(a) * 0.24, 0.045); }
  } else if (type === 'fist') {
    // a cestus: a padded wrap around the hand with a metal knuckle plate and studs
    mesh(rbox(0.11, 0.12, 0.075, 0.025), gearMat('leather', '#4a2e1a'), g, 0, -0.05, 0);
    mesh(rbox(0.12, 0.045, 0.09, 0.014), metal, g, 0, -0.1, 0.008);
    for (let i = 0; i < 4; i++) { const c = mesh(new THREE.ConeGeometry(0.013, 0.042, 12), gold, g, -0.042 + i * 0.028, -0.115, 0.04); c.rotation.x = Math.PI / 2 + 0.25; }
    mesh(new THREE.TorusGeometry(0.05, 0.01, 8, 28).rotateX(Math.PI / 2), gold, g, 0, 0.012, 0);
    mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 28).rotateX(Math.PI / 2), gold, g, 0, -0.035, 0);
  } else if (type === 'tome') {
    mesh(rbox(0.2, 0.26, 0.065, 0.012), gearMat('leather', col), g);
    mesh(rbox(0.19, 0.245, 0.05, 0.006), gearMat('cloth', '#f0e6d0'), g, 0.008, 0, 0);
    for (const s of [-1, 1]) for (const t of [-1, 1]) mesh(rbox(0.035, 0.035, 0.07, 0.008), gold, g, s * 0.09, t * 0.115, 0);
    const gem = mesh(new THREE.OctahedronGeometry(0.03, 2), gearMat('glow', glowC), g, 0, 0, 0.036); gem.castShadow = false;
  }
  return g;
}

// ---------- humanoid ----------
// look: { race, skin, hair, hairStyle, body (0 broad, 1 slender) }, gear: { slot: {type, col} }, weapons
export function buildCharacter(look, gear = {}, weapons = {}) {
  const R = RACES[look.race] || RACES.valeborn, B = R.body;
  const h = B.h, w = B.w * (look.body ? 0.9 : 1), slender = look.body ? 1 : 0;
  const root = new THREE.Group();
  const fig = grp(root); // the whole body, so the root can turn while the figure leans
  const skin = skinMat(look.skin || R.skins[0], look.race);
  const legLen = 0.92 * h;
  const hips = grp(fig, 0, legLen, 0);
  const spine = grp(hips);
  const P = { root, fig, hips, spine, h, w, look, race: look.race, parts: {} };
  // torso and clothes shell
  P.torso = mesh(torsoGeo(slender), skin, spine); P.torso.scale.set(w, h, w);
  P.shell = mesh(shellGeo(slender, 1.06), gearMat('cloth', '#7a6a4a'), spine); P.shell.scale.set(w, h, w);
  P.belt = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 40).scale(1.12, 1, 0.78), gearMat('leather', '#3a2616'), spine, 0, 0.02 * h, 0); P.belt.scale.set(w * 1.06, 1, w * 1.06);
  P.skirt = mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.55, 40, 4, true).scale(1.1, 1, 0.85), gearMat('cloth', '#555'), spine, 0, -0.26 * h, 0); P.skirt.scale.set(w, h, w); P.skirt.visible = false;
  P.skirt.material = P.skirt.material.clone(); P.skirt.material.side = THREE.DoubleSide;
  // neck and head
  const neck = grp(spine, 0, 0.64 * h, 0);
  mesh(limbGeo(0.055, 0.06, 0.12), skin, neck, 0, 0.1, 0).scale.set(w, 1, w);
  const hs = 1 + (1 - h) * 0.45;
  const head = grp(neck, 0, 0.17 * h, 0.01); head.scale.setScalar(hs * h);
  P.head = head; P.neck = neck;
  const skull = mesh(ballGeo(0.115), skin, head, 0, 0.0, 0); skull.scale.set(0.92, 1.05, 1);
  const jaw = mesh(ballGeo(0.09), skin, head, 0, -0.06, 0.025); jaw.scale.set(0.95, 0.75, 1);
  if (B.fur) { const snout = mesh(new THREE.ConeGeometry(0.05, 0.12, 10).rotateX(Math.PI / 2), skin, head, 0, -0.04, 0.12); snout.scale.set(1, 0.8, 1); mesh(ballGeo(0.018), eyeMat(), head, 0, -0.035, 0.18); }
  else mesh(new THREE.ConeGeometry(0.02, 0.05, 6).rotateX(Math.PI / 2 - 0.3), skin, head, 0, -0.01, 0.115);
  for (const s of [-1, 1]) {
    const e = mesh(ballGeo(0.015), eyeMat(B.glow), head, s * 0.04, 0.014, 0.106); e.scale.set(1, B.glow ? 0.6 : 0.9, 0.55); e.castShadow = false;
    if (!B.fur && !B.crystal) { const br = mesh(new THREE.BoxGeometry(0.045, 0.01, 0.02), hairMat(look.hair || R.hairs[0]), head, s * 0.043, 0.048, 0.103); br.rotation.z = -s * 0.15; br.castShadow = false; }
    if (B.ears === 'long') { const ear = mesh(new THREE.ConeGeometry(0.03, 0.2, 6), skin, head, s * 0.11, 0.03, -0.01); ear.rotation.set(-0.5, 0, -s * 1.15); }
    else if (B.ears === 'fox') { const ear = mesh(new THREE.ConeGeometry(0.05, 0.13, 4), skin, head, s * 0.07, 0.13, -0.01); ear.rotation.z = -s * 0.3; }
    else mesh(ballGeo(0.025), skin, head, s * 0.11, 0.0, -0.005).scale.set(0.5, 1, 0.8);
    if (B.tusks) { const t = mesh(new THREE.ConeGeometry(0.014, 0.07, 6), gearMat('leather', '#f0e8d0'), head, s * 0.045, -0.06, 0.08); t.rotation.set(-0.3, 0, s * 0.2); }
  }
  // hair
  P.hairG = grp(head);
  const hairM = hairMat(look.hair || R.hairs[0]);
  const style = look.hairStyle ?? 0;
  if (B.crystal) {
    for (let i = 0; i < 5; i++) { const c = mesh(new THREE.ConeGeometry(0.03, 0.18 + (i % 2) * 0.08, 5), gearMat('glow', look.hair || R.hairs[0]), P.hairG, (i - 2) * 0.035, 0.12, -0.03 - Math.abs(i - 2) * 0.02); c.rotation.x = -0.4; c.castShadow = false; }
  } else if (style !== 4) {
    const cap = mesh(new THREE.SphereGeometry(0.123, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, P.hairG, 0, 0.012, -0.012); cap.scale.set(0.96, 1.04, 1.08); cap.rotation.x = -0.5;
    if (style === 1) mesh(rbox(0.22, 0.3, 0.07, 0.03), hairM, P.hairG, 0, -0.11, -0.085);
    if (style === 2) { const t = mesh(limbGeo(0.035, 0.02, 0.28), hairM, P.hairG, 0, 0.03, -0.12); t.rotation.x = 0.5; }
    if (style === 3) { cap.visible = false; mesh(new THREE.BoxGeometry(0.035, 0.09, 0.24), hairM, P.hairG, 0, 0.11, -0.01); }
  }
  if (look.mask) { // the Plague Doctor's beaked mask and round lenses
    const bone = gearMat('leather', '#d8ceb4'), glass = new THREE.MeshPhysicalMaterial({ color: '#1a2a1a', roughness: 0.05, metalness: 0.2, clearcoat: 1 });
    const beak = mesh(new THREE.ConeGeometry(0.045, 0.22, 20), bone, head, 0, -0.04, 0.17); beak.rotation.x = Math.PI / 2 + 0.35;
    for (const s of [-1, 1]) { mesh(new THREE.TorusGeometry(0.026, 0.008, 10, 24), gearMat('gold', '#8a6a3a'), head, s * 0.045, 0.018, 0.107); const l = mesh(new THREE.CircleGeometry(0.024, 20), glass, head, s * 0.045, 0.018, 0.109); l.castShadow = false; }
  }
  if (B.beard || look.beard) { const bd = mesh(new THREE.ConeGeometry(0.075, 0.2, 10), hairM, head, 0, -0.14, 0.06); bd.rotation.x = Math.PI + 0.25; }
  // helm sits over the hair
  P.helm = grp(head);
  // arms
  P.arms = [];
  for (const s of [-1, 1]) {
    const sh = grp(spine, s * 0.215 * w, 0.565 * h, 0);
    const pad = grp(sh);
    mesh(ballGeo(0.065 * Math.max(w, 1)), skin, sh);
    const ua = mesh(limbGeo(0.06 * w, 0.05 * w, 0.3 * h), skin, sh);
    const sleeve = mesh(limbGeo(0.068 * w, 0.058 * w, 0.31 * h), gearMat('cloth', '#7a6a4a'), sh);
    const el = grp(sh, 0, -0.3 * h, 0);
    mesh(ballGeo(0.05 * w), skin, el);
    const fa = mesh(limbGeo(0.05 * w, 0.038 * w, 0.26 * h), skin, el);
    const glove = mesh(limbGeo(0.055 * w, 0.044 * w, 0.12 * h), gearMat('leather', '#5a3a22'), el, 0, -0.14 * h, 0); glove.visible = false;
    const guard = mesh(limbGeo(0.056 * w, 0.046 * w, 0.15 * h), gearMat('plate', '#888888'), el, 0, -0.005, 0); guard.visible = false;
    const hand = grp(el, 0, -0.27 * h, 0);
    const hm = mesh(rbox(0.07 * w, 0.075, 0.035, 0.016), skin, hand, 0, -0.035, 0);
    const fing = mesh(rbox(0.066 * w, 0.055, 0.03, 0.013), skin, hand, 0, -0.085, 0.006); fing.rotation.x = 0.35;
    const thumb = mesh(limbGeo(0.011, 0.009, 0.04), skin, hand, -s * 0.032 * w, -0.03, 0.014); thumb.rotation.z = s * 0.6;
    const sock = grp(hand, 0, -0.05, 0.01); // weapons are held here
    P.arms.push({ s, sh, el, hand, sock, ua, fa, hm, fing, thumb, sleeve, glove, pad, guard });
  }
  // legs
  P.legs = [];
  for (const s of [-1, 1]) {
    const hp = grp(hips, s * 0.1 * w, 0, 0);
    const th = mesh(limbGeo(0.085 * w, 0.065 * w, 0.46 * h), gearMat('cloth', '#5a4a3a'), hp);
    const kn = grp(hp, 0, -0.46 * h, 0);
    mesh(ballGeo(0.064 * w), th.material, kn);
    const shin = mesh(limbGeo(0.062 * w, 0.045 * w, 0.42 * h), th.material, kn);
    const boot = mesh(limbGeo(0.066 * w, 0.06 * w, 0.2 * h), gearMat('leather', '#3a2616'), kn, 0, -0.24 * h, 0);
    const ft = grp(kn, 0, -0.44 * h, 0);
    const foot = mesh(rbox(0.1 * w, 0.075, 0.25, 0.03), boot.material, ft, 0, -0.02, 0.05);
    P.legs.push({ s, hp, kn, ft, th, shin, boot, foot });
  }
  if (B.tail) {
    const tg = grp(hips, 0, -0.05, -0.12); P.tail = tg;
    const t1 = mesh(limbGeo(0.07, 0.09, 0.3), skin, tg); t1.rotation.x = -2.2;
    mesh(ballGeo(0.08), gearMat('cloth', '#f4efe6'), tg, 0, 0.12, -0.28);
  }
  if (B.crystal) for (const s of [-1, 1]) { const c = mesh(new THREE.OctahedronGeometry(0.06), gearMat('glow', B.glow), spine, s * 0.17 * w, 0.68 * h, -0.08); c.castShadow = false; c.userData.float = s; (P.float || (P.float = [])).push(c); }
  P.weap = { main: null, off: null };
  P.anim = { phase: 0, atk: 0, atkDur: 0.45, atkKind: 0, cast: 0, bow: 0, dead: 0, air: 0, emote: null, emoteT: 0, lean: 0, spd: 0, turn: 0 };
  applyGear(P, gear, weapons);
  return P;
}

const BASE_SHIRT = '#7a6a4a', BASE_PANTS = '#5a4a3a';
export function applyGear(P, gear = {}, weapons = {}) {
  const R = RACES[P.race] || RACES.valeborn;
  const ch = gear.chest, lg = gear.legs, ft = gear.feet, hd = gear.hands, sh = gear.shoulders, he = gear.head;
  const chestM = ch ? gearMat(ch.type, ch.col) : gearMat('cloth', BASE_SHIRT);
  P.shell.material = chestM;
  P.shell.scale.setScalar(1); P.shell.scale.set(P.w * (ch && ch.type === 'plate' ? 1.06 : 1), P.h, P.w * (ch && ch.type === 'plate' ? 1.08 : 1));
  P.skirt.visible = !!ch && ch.type === 'cloth';
  if (P.skirt.visible) { P.skirt.material.color.set(ch.col); }
  for (const a of P.arms) {
    a.sleeve.material = ch ? (ch.type === 'plate' || ch.type === 'mail' ? gearMat(ch.type, ch.col) : chestM) : gearMat('cloth', BASE_SHIRT);
    a.glove.visible = !!hd; if (hd) a.glove.material = gearMat(hd.type, hd.col);
    a.guard.visible = !!ch && (ch.type === 'plate' || ch.type === 'mail'); if (a.guard.visible) a.guard.material = gearMat(ch.type, ch.col);
    a.hm.material = hd ? gearMat(hd.type === 'plate' ? 'plate' : 'leather', hd.col) : skinMat(P.look.skin || R.skins[0], P.race);
    a.fing.material = a.thumb.material = a.hm.material;
    a.pad.clear();
    if (sh) {
      const m = gearMat(sh.type, sh.col), big = sh.type === 'plate' ? 1.35 : sh.type === 'mail' ? 1.15 : 1;
      const p = mesh(new THREE.SphereGeometry(0.1 * big, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), m, a.pad, a.s * 0.02, 0.02, 0); p.scale.set(1.1 * P.w, 0.85, 1.05);
      if (sh.type === 'plate') { const sp = mesh(new THREE.ConeGeometry(0.03, 0.12, 6), m, a.pad, a.s * 0.04, 0.11, 0); sp.rotation.z = -a.s * 0.4; }
    }
  }
  for (const l of P.legs) {
    const lm = lg ? gearMat(lg.type, lg.col) : gearMat('cloth', BASE_PANTS);
    l.th.material = lm; l.shin.material = lm; l.kn.children[0].material = lm;
    const bm = ft ? gearMat(ft.type, ft.col) : gearMat('leather', '#3a2616');
    l.boot.material = bm; l.foot.material = bm;
  }
  P.helm.clear();
  P.hairG.visible = true;
  if (he) {
    const m = gearMat(he.type, he.col);
    if (he.type === 'plate') {
      mesh(new THREE.SphereGeometry(0.135, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.62), m, P.helm, 0, 0.01, 0).scale.set(0.98, 1.05, 1.08);
      mesh(new THREE.BoxGeometry(0.03, 0.12, 0.05), m, P.helm, 0, -0.03, 0.12);
      mesh(new THREE.BoxGeometry(0.03, 0.08, 0.2), m, P.helm, 0, 0.15, -0.01);
      P.hairG.visible = false;
    } else if (he.type === 'mail') {
      mesh(new THREE.SphereGeometry(0.13, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.78), m, P.helm, 0, 0.0, -0.01).scale.set(1, 1.05, 1.05); P.hairG.visible = false;
    } else {
      const hood = mesh(new THREE.SphereGeometry(0.14, 40, 28, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.7), m, P.helm, 0, 0.0, -0.015); hood.rotation.y = Math.PI; hood.scale.set(1, 1.08, 1.1);
      hood.material = m; P.hairG.visible = false;
      if (he.type === 'cloth') { const tip = mesh(new THREE.ConeGeometry(0.06, 0.16, 8), m, P.helm, 0, 0.08, -0.13); tip.rotation.x = -1.1; }
    }
  }
  // weapons
  const set = (slot, w, sock) => {
    if (P.weap[slot]) { P.weap[slot].parent?.remove(P.weap[slot]); P.weap[slot] = null; }
    if (!w) return;
    const m = weaponMesh(w.type, w.col, w.q); P.weap[slot] = m; m.userData.type = w.type;
    sock.add(m);
    if (w.type === 'shield') { m.position.set(0.06 * -1, 0.12, 0.02); m.rotation.set(0, -Math.PI / 2, 0); }
    else if (w.type === 'tome') { m.position.set(0, -0.02, 0.06); m.rotation.set(-0.2, 0, 0); }
    else if (w.type === 'bow') { m.rotation.set(0, Math.PI / 2, 0); }
    else if (w.type === 'fist') { m.position.set(0, 0.015, 0); }
    else { m.rotation.set(Math.PI / 2, 0, 0); m.position.set(0, -0.02, 0.0); }
  };
  const L = P.arms[0], Rr = P.arms[1];
  if (weapons.main?.type === 'bow') { set('main', null, Rr.sock); set('off', weapons.main, L.sock); }
  else { set('main', weapons.main, Rr.sock); set('off', weapons.off, weapons.off?.type === 'shield' ? L.el : L.sock); if (P.weap.off && weapons.off.type === 'shield') { P.weap.off.position.set(-0.07, -0.16, 0); P.weap.off.rotation.set(0, -Math.PI / 2, 0); } }
  P.twoH = weapons.main?.type === 'staff';
  P.bow = weapons.main?.type === 'bow';
}
export function setFirstPerson(P, on) { P.head.visible = !on; if (P.float) P.float.forEach(c => c.visible = !on); }

// ---------- humanoid animation ----------
// st: { spd (m/s forward, negative backward), side, air, casting, dead, combat }
export function animateCharacter(P, st, dt) {
  const A = P.anim;
  const sp = Math.hypot(st.spd || 0, st.side || 0);
  A.spd = lerp(A.spd, sp, Math.min(1, dt * 10));
  const run = clamp(A.spd / 6.5, 0, 1.2);
  A.phase += dt * (A.spd > 0.2 ? 2.2 + A.spd * 1.05 : 0) * (st.spd < -0.1 ? -1 : 1);
  const ph = A.phase, t = performance.now() / 1000;
  A.dead = lerp(A.dead, st.dead ? 1 : 0, Math.min(1, dt * (st.dead ? 4 : 8)));
  A.air = lerp(A.air, st.air ? 1 : 0, Math.min(1, dt * 10));
  if (A.atk > 0) A.atk = Math.max(0, A.atk - dt / A.atkDur);
  A.cast = lerp(A.cast, st.casting ? 1 : 0, Math.min(1, dt * 10));
  A.bow = lerp(A.bow, (st.aiming || 0), Math.min(1, dt * 12));
  if (A.emote && (sp > 0.3 || st.casting || A.atk > 0 || st.dead)) A.emote = null;
  if (A.emote) A.emoteT += dt;
  const breathe = Math.sin(t * 2.1) * 0.012;
  const walk = A.spd > 0.2 ? 1 : 0;
  const strafe = st.side ? clamp(st.side / Math.max(0.1, sp), -1, 1) : 0;
  // hips bob and lean
  P.hips.position.y = 0.92 * P.h + (walk ? Math.abs(Math.sin(ph)) * 0.05 * run - 0.03 * run : breathe * 0.5) - A.air * 0.05;
  P.spine.rotation.x = 0.12 * run * (st.spd < 0 ? -0.5 : 1) + A.cast * -0.05 + (st.combat && !walk ? 0.08 : 0);
  P.spine.rotation.y = walk ? Math.sin(ph) * 0.08 * run : 0;
  P.spine.rotation.z = walk ? Math.sin(ph) * 0.02 : 0;
  // legs
  for (const l of P.legs) {
    const o = l.s > 0 ? 0 : Math.PI, sw = Math.sin(ph + o);
    let tx = walk ? sw * (0.45 + 0.35 * run) * (1 - Math.abs(strafe) * 0.5) : 0, tz = walk ? strafe * sw * 0.3 : 0;
    let kn = walk ? Math.max(0, -Math.cos(ph + o)) * (0.4 + 0.8 * run) + 0.08 : 0.04;
    tx -= A.air * 0.6; kn += A.air * 1.0;
    if (st.combat && !walk) { tx += l.s * 0.12; kn += 0.15; }
    l.hp.rotation.x = -tx; l.hp.rotation.z = tz + (st.combat && !walk ? l.s * 0.06 : 0);
    l.kn.rotation.x = kn;
    l.ft.rotation.x = -kn * 0.4 + tx * 0.2;
  }
  // arms
  const [La, Ra] = P.arms;
  for (const a of P.arms) {
    const o = a.s > 0 ? Math.PI : 0;
    const sw = walk ? Math.sin(ph + o) * (0.35 + 0.4 * run) : Math.sin(t * 2.1) * 0.02;
    a.sh.rotation.set(sw, 0, a.s * (0.12 + (st.combat ? 0.1 : 0)));
    a.el.rotation.set(-0.25 - (walk ? 0.4 * run : 0) - (st.combat ? 0.5 : 0), 0, 0);
    a.hand.rotation.set(0, 0, 0);
  }
  if (P.twoH && !A.cast) { Ra.sh.rotation.x = -0.3; Ra.el.rotation.x = -1.1; La.sh.rotation.x = -0.5; La.sh.rotation.z = 0.3; La.el.rotation.x = -1.3; }
  // spell casting: both hands raised forward
  if (A.cast > 0.01) {
    const k = A.cast, wob = Math.sin(t * 9) * 0.05;
    for (const a of P.arms) { a.sh.rotation.x = lerp(a.sh.rotation.x, -1.25 + wob, k); a.sh.rotation.z = lerp(a.sh.rotation.z, -a.s * 0.25, k); a.el.rotation.x = lerp(a.el.rotation.x, -0.5, k); }
  }
  // bow: left arm points at the target, right arm draws
  if (P.bow && (A.bow > 0.01 || st.combat)) {
    const k = Math.max(A.bow, st.combat ? 0.35 : 0);
    La.sh.rotation.x = lerp(La.sh.rotation.x, -1.5, k); La.sh.rotation.z = lerp(La.sh.rotation.z, 0.25, k); La.el.rotation.x = lerp(La.el.rotation.x, 0, k);
    Ra.sh.rotation.x = lerp(Ra.sh.rotation.x, -1.5, k); Ra.sh.rotation.z = lerp(Ra.sh.rotation.z, 0.6 * A.bow, k); Ra.el.rotation.x = lerp(Ra.el.rotation.x, -2.2 * A.bow, k);
    P.spine.rotation.y = lerp(P.spine.rotation.y, -0.5 * k, k);
  }
  // melee swing: wind up, then a fast diagonal cut
  if (A.atk > 0) {
    const p = 1 - A.atk, kind = A.atkKind;
    const wind = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
    const cut = p < 0.35 ? 0 : Math.min(1, (p - 0.35) / 0.25);
    const arm = kind === 2 ? La : Ra;
    if (kind === 3 || kind === 4) { // shield bash or punch forward: 3 is the left arm, 4 the right
      const pa = kind === 3 ? La : Ra;
      pa.sh.rotation.x = -1.4 * wind - 0.6; pa.el.rotation.x = -0.2;
      P.spine.rotation.y = (kind === 3 ? 0.4 : -0.4) * wind;
    } else {
      arm.sh.rotation.x = lerp(-2.6 * wind, 0.3, cut * (1 - wind)); arm.sh.rotation.z = arm.s * (0.5 - 0.7 * cut);
      arm.el.rotation.x = -0.9 * wind - 0.1;
      P.spine.rotation.y += (cut - wind) * 0.45 * -arm.s;
      P.spine.rotation.x += cut * 0.12;
    }
  }
  // emotes
  if (A.emote === 'wave') { Ra.sh.rotation.set(0, 0, 2.6); Ra.el.rotation.set(0, 0, 0); Ra.el.rotation.z = Math.sin(A.emoteT * 9) * 0.5; if (A.emoteT > 2.5) A.emote = null; }
  if (A.emote === 'dance') {
    const d = A.emoteT * 6;
    P.hips.position.y += Math.abs(Math.sin(d)) * 0.08 - 0.04; P.spine.rotation.z = Math.sin(d) * 0.18; P.spine.rotation.y = Math.sin(d * 0.5) * 0.4;
    for (const a of P.arms) { a.sh.rotation.set(-0.3, 0, a.s * (2.2 + Math.sin(d + a.s) * 0.6)); a.el.rotation.x = -1 + Math.sin(d * 2) * 0.4; }
    for (const l of P.legs) { l.hp.rotation.x = -Math.max(0, Math.sin(d + (l.s > 0 ? 0 : Math.PI))) * 0.5; l.kn.rotation.x = Math.max(0, Math.sin(d + (l.s > 0 ? 0 : Math.PI))) * 1.0; }
  }
  if (A.emote === 'sit') {
    P.hips.position.y = 0.32 * P.h;
    for (const l of P.legs) { l.hp.rotation.x = -1.45; l.hp.rotation.z = l.s * 0.25; l.kn.rotation.x = 1.6; }
    for (const a of P.arms) { a.sh.rotation.x = -0.6; a.el.rotation.x = -0.6; }
  }
  if (A.emote === 'cheer') { const k = Math.abs(Math.sin(A.emoteT * 6)); for (const a of P.arms) { a.sh.rotation.set(0, 0, a.s * (2.7 - k * 0.3)); a.el.rotation.x = -0.2; } P.hips.position.y += k * 0.06; if (A.emoteT > 2.5) A.emote = null; }
  // death: topple backwards
  if (A.dead > 0.001) { P.fig.rotation.x = -A.dead * 1.5; P.fig.position.y = A.dead * 0.25 * P.h; P.fig.position.z = -A.dead * 0.3; }
  else { P.fig.rotation.x = 0; P.fig.position.y = 0; P.fig.position.z = 0; }
  if (P.tail) P.tail.rotation.y = Math.sin(t * 2.5) * 0.3 + (walk ? Math.sin(ph) * 0.3 : 0);
  if (P.float) P.float.forEach((c, i) => { c.position.y = 0.7 * P.h + Math.sin(t * 2 + i * 2) * 0.03; c.rotation.y = t * 1.5; });
  const orb = P.weap.main?.userData.orb; if (orb) orb.scale.setScalar(1 + A.cast * 0.6 + Math.sin(t * 4) * 0.08);
}
export function playAttack(P, kind = 0, dur = 0.45) { P.anim.atk = 1; P.anim.atkKind = kind; P.anim.atkDur = dur; }

// ---------- creatures ----------
function creatureMat(def) {
  const t = textures();
  return mat('cr' + def.col + def.kind, () => def.kind === 'golem'
    ? new THREE.MeshStandardMaterial({ color: def.col, roughness: 0.9, normalMap: t.stoneN, map: t.stone })
    : new THREE.MeshStandardMaterial({ color: def.col, roughness: def.kind === 'spider' ? 0.45 : 0.95, map: def.kind === 'spider' ? null : t.cloth, normalMap: def.kind === 'spider' ? t.metalN : t.clothN }));
}
export function buildCreature(def) {
  if (def.kind === 'humanoid') {
    const race = def.race || (def.boss ? 'grimtusk' : def.archer ? 'vulpin' : def.caster ? 'duskborn' : ['valeborn', 'grimtusk', 'stoneborn'][def.name.length % 3]);
    const R = RACES[race];
    const col = def.col;
    const P = buildCharacter({ race, skin: def.skin || R.skins[def.name.length % R.skins.length], hair: R.hairs[1], hairStyle: def.name.length % 4, body: def.body || 0 },
      { chest: { type: def.armor || (def.cloth ? 'leather' : 'plate'), col }, legs: { type: def.armor || 'leather', col: def.legs || '#3a2a1e' }, feet: { type: 'leather', col: '#2a1a10' }, head: def.helm ? { type: def.helm, col: def.helmCol || col } : def.boss ? { type: 'plate', col: '#3a3a3a' } : def.caster ? { type: 'cloth', col } : null, shoulders: def.boss || def.pads ? { type: 'plate', col: def.pads || '#2a2a2a' } : null },
      { main: { type: def.weapon || 'sword', col: '#9a9aa0', q: def.boss ? 4 : 1 } });
    P.kind = 'humanoid';
    if (def.size !== 1) P.root.scale.setScalar(def.size);
    return P;
  }
  const root = new THREE.Group(), body = grp(root), M = creatureMat(def), P = { root, fig: body, kind: def.kind, def, anim: { phase: Math.random() * 6, atk: 0, atkDur: 0.5, dead: 0, spd: 0 }, legs: [] };
  const s = def.size || 1;
  if (def.kind === 'quad') {
    const bulk = def.bulk || 1, cat = def.cat ? 1 : 0;
    const hipY = 0.62 * s;
    P.hips = grp(body, 0, hipY, 0);
    const torso = mesh(new THREE.CapsuleGeometry(0.24 * bulk * s, 0.55 * s, 12, 28).rotateX(Math.PI / 2), M, P.hips, 0, 0.06 * s, 0);
    torso.scale.set(cat ? 0.8 : 1, 1, 1);
    const head = grp(P.hips, 0, 0.18 * s, 0.56 * s); P.head = head;
    mesh(ballGeo(0.17 * s * (bulk > 1.3 ? 1.2 : 1)), M, head);
    const sn = mesh(new THREE.CylinderGeometry(0.07 * s, 0.12 * s, 0.26 * s, 10).rotateX(Math.PI / 2), M, head, 0, -0.04 * s, 0.17 * s);
    if (def.tusks) for (const k of [-1, 1]) { const t = mesh(new THREE.ConeGeometry(0.025 * s, 0.14 * s, 6), gearMat('leather', '#efe6cc'), head, k * 0.08 * s, -0.04 * s, 0.26 * s); t.rotation.set(-0.6, 0, k * 0.4); }
    for (const k of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.05 * s, 0.13 * s, 4), M, head, k * 0.09 * s, 0.15 * s, -0.02); ear.rotation.z = -k * 0.25;
      const e = mesh(ballGeo(0.022 * s), eyeMat('#ffcc44'), head, k * 0.08 * s, 0.05 * s, 0.13 * s); e.castShadow = false;
    }
    void sn;
    const tail = grp(P.hips, 0, 0.12 * s, -0.5 * s); P.tail = tail;
    const tm = mesh(limbGeo(0.05 * s, 0.025 * s, (cat ? 0.6 : 0.35) * s), M, tail); tm.rotation.x = cat ? 2.2 : 2.5;
    for (const [lx, lz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const hp = grp(P.hips, lx * 0.15 * s * bulk, 0, lz * 0.33 * s);
      mesh(limbGeo(0.075 * s * bulk, 0.05 * s, 0.33 * s), M, hp);
      const kn = grp(hp, 0, -0.33 * s, 0);
      mesh(limbGeo(0.045 * s, 0.035 * s, 0.3 * s), M, kn);
      mesh(ballGeo(0.045 * s), M, kn, 0, -0.3 * s, 0.03 * s);
      P.legs.push({ hp, kn, lx, lz });
    }
    P.h = hipY + 0.3 * s;
  } else if (def.kind === 'spider') {
    const crab = def.crab;
    P.hips = grp(body, 0, 0.45 * s, 0);
    mesh(ballGeo(0.2 * s), M, P.hips, 0, 0, 0.2 * s).scale.set(1.1, 0.7, 1);
    if (!crab) mesh(ballGeo(0.32 * s), M, P.hips, 0, 0.08 * s, -0.25 * s).scale.set(1, 0.8, 1.2);
    else mesh(ballGeo(0.4 * s), M, P.hips, 0, 0.0, 0).scale.set(1.3, 0.45, 1);
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) { const e = mesh(ballGeo(0.025 * s), eyeMat('#ff3020'), P.hips, k * (0.04 + i * 0.025) * s, 0.08 * s, 0.37 * s); e.castShadow = false; }
    for (let i = 0; i < (crab ? 3 : 4); i++) for (const k of [-1, 1]) {
      const hp = grp(P.hips, k * 0.15 * s, 0, (0.28 - i * 0.16) * s); hp.rotation.y = k * (Math.PI / 2 - (i - 1.5) * 0.4);
      const up = mesh(limbGeo(0.03 * s, 0.025 * s, 0.4 * s), M, hp); up.rotation.x = -1.0;
      const kn = grp(hp, 0, 0.26 * s, 0.31 * s);
      mesh(limbGeo(0.025 * s, 0.01 * s, 0.55 * s), M, kn).rotation.x = 0.35;
      P.legs.push({ hp, kn, i, k });
    }
    if (def.tail || crab) for (const k of [-1, 1]) { // pincers
      const pg = grp(P.hips, k * 0.18 * s, 0.0, 0.42 * s);
      mesh(limbGeo(0.04 * s, 0.03 * s, 0.25 * s), M, pg).rotation.x = -1.6;
      mesh(new THREE.ConeGeometry(0.07 * s, 0.2 * s, 6).rotateX(Math.PI / 2), M, pg, 0, 0, 0.32 * s);
      (P.claws || (P.claws = [])).push(pg);
    }
    if (def.tail) { // scorpion tail arching forward
      const tg = grp(P.hips, 0, 0.1 * s, -0.45 * s); P.tail = tg;
      let par = tg;
      for (let i = 0; i < 5; i++) { const seg = grp(par, 0, i ? 0.16 * s : 0, 0); seg.rotation.x = -0.5; mesh(ballGeo(0.08 * s * (1 - i * 0.1)), M, seg); par = seg; }
      mesh(new THREE.ConeGeometry(0.04 * s, 0.16 * s, 6), gearMat('glow', '#ff6a1a'), par, 0, 0.12 * s, 0).rotation.x = 0.6;
    }
    P.h = 0.6 * s;
  } else if (def.kind === 'golem') {
    P.hips = grp(body, 0, 1.0 * s, 0);
    const tor = mesh(boulder(0.55 * s, 3), M, P.hips, 0, 0.55 * s, 0); tor.scale.set(1.15, 1, 0.8);
    const head = grp(P.hips, 0, 1.15 * s, 0.1 * s); P.head = head;
    mesh(boulder(0.24 * s, 3), M, head);
    const cm = gearMat('glow', def.crystal || '#9ad8ff');
    for (const k of [-1, 1]) { const e = mesh(ballGeo(0.05 * s), cm, head, k * 0.09 * s, 0.02, 0.2 * s); e.castShadow = false; }
    for (let i = 0; i < 6; i++) { const c = mesh(new THREE.OctahedronGeometry(0.1 * s + (i % 3) * 0.04 * s), cm, P.hips, Math.cos(i * 2.4) * 0.35 * s, (0.7 + (i % 3) * 0.25) * s, -0.3 * s + Math.sin(i * 2.4) * 0.15 * s); c.rotation.set(i, i * 0.7, 0); c.castShadow = false; }
    P.arms = [];
    for (const k of [-1, 1]) {
      const sh = grp(P.hips, k * 0.72 * s, 0.85 * s, 0);
      mesh(boulder(0.22 * s, 3), M, sh);
      mesh(boulder(0.2 * s, 3), M, sh, 0, -0.42 * s, 0).scale.set(1, 1.6, 1);
      mesh(boulder(0.26 * s, 3), M, sh, 0, -0.85 * s, 0.05 * s);
      P.arms.push({ sh, k });
    }
    for (const k of [-1, 1]) {
      const hp = grp(P.hips, k * 0.3 * s, 0.05 * s, 0);
      mesh(boulder(0.22 * s, 3), M, hp, 0, -0.3 * s, 0).scale.set(1, 1.7, 1);
      const kn = grp(hp, 0, -0.6 * s, 0);
      mesh(boulder(0.24 * s, 3), M, kn, 0, -0.2 * s, 0.05 * s).scale.set(1.1, 0.8, 1.3);
      P.legs.push({ hp, kn, lx: k, lz: 0 });
    }
    P.h = 2.4 * s;
  } else if (def.kind === 'wisp') {
    P.hips = grp(body, 0, 1.5, 0);
    const c = new THREE.Color(def.col);
    const core = mesh(new THREE.IcosahedronGeometry(0.22, 4), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 }), P.hips); core.castShadow = false;
    const halo = mesh(new THREE.IcosahedronGeometry(0.42, 4), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }), P.hips); halo.castShadow = false;
    P.orbs = [];
    for (let i = 0; i < 4; i++) { const o = mesh(ballGeo(0.06), core.material, P.hips); o.castShadow = false; P.orbs.push(o); }
    P.h = 2;
  }
  return P;
}
export function animateCreature(P, st, dt) {
  if (P.kind === 'humanoid') return animateCharacter(P, st, dt);
  const A = P.anim, t = performance.now() / 1000;
  A.spd = lerp(A.spd, st.spd || 0, Math.min(1, dt * 8));
  A.phase += dt * (2 + A.spd * 1.6);
  A.dead = lerp(A.dead, st.dead ? 1 : 0, Math.min(1, dt * 5));
  if (A.atk > 0) A.atk = Math.max(0, A.atk - dt / A.atkDur);
  const mv = A.spd > 0.2 ? 1 : 0, ph = A.phase, s = P.def.size || 1;
  const atk = A.atk > 0 ? Math.sin((1 - A.atk) * Math.PI) : 0;
  if (P.kind === 'quad') {
    P.hips.position.y = 0.62 * s + (mv ? Math.abs(Math.sin(ph * 2)) * 0.04 * s : Math.sin(t * 2) * 0.008);
    P.hips.rotation.x = -atk * 0.25;
    if (P.head) { P.head.rotation.x = atk * 0.5 + (mv ? Math.sin(ph * 2) * 0.05 : Math.sin(t * 0.7) * 0.05); P.head.position.z = 0.56 * s + atk * 0.12 * s; }
    for (const l of P.legs) { const o = (l.lx * l.lz > 0 ? 0 : Math.PI); const sw = mv ? Math.sin(ph + o) : 0; l.hp.rotation.x = sw * 0.6; l.kn.rotation.x = mv ? Math.max(0, Math.cos(ph + o)) * 0.7 : 0; }
    if (P.tail) P.tail.rotation.y = Math.sin(t * 3) * 0.3;
  } else if (P.kind === 'spider') {
    P.hips.position.y = 0.45 * s + (mv ? Math.sin(ph * 4) * 0.02 : 0);
    for (const l of P.legs) { const o = (l.i + (l.k > 0 ? 1 : 0)) % 2 ? 0 : Math.PI; l.hp.rotation.x = mv ? Math.sin(ph * 2 + o) * 0.3 : Math.sin(t + l.i) * 0.03; l.hp.rotation.z = mv ? Math.max(0, Math.cos(ph * 2 + o)) * 0.3 * l.k : 0; }
    if (P.claws) P.claws.forEach((c, i) => c.rotation.x = -atk * 0.8 + Math.sin(t * 2 + i) * 0.05);
    if (P.tail) P.tail.rotation.x = -atk * 0.6 + Math.sin(t * 1.5) * 0.05;
    P.hips.rotation.x = -atk * 0.2;
  } else if (P.kind === 'golem') {
    P.hips.position.y = 1.0 * s + (mv ? Math.abs(Math.sin(ph)) * 0.06 * s : Math.sin(t * 1.3) * 0.02 * s);
    for (const l of P.legs) l.hp.rotation.x = mv ? Math.sin(ph + (l.lx > 0 ? 0 : Math.PI)) * 0.45 : 0;
    for (const a of P.arms) a.sh.rotation.x = (mv ? Math.sin(ph + (a.k > 0 ? Math.PI : 0)) * 0.35 : 0) - atk * (a.k > 0 ? 2.2 : 0.4);
    P.hips.rotation.y = mv ? Math.sin(ph) * 0.06 : 0;
  } else if (P.kind === 'wisp') {
    P.hips.position.y = 1.5 + Math.sin(t * 2.2 + ph) * 0.15;
    P.orbs.forEach((o, i) => { const a = t * 2.4 + i * Math.PI / 2; o.position.set(Math.cos(a) * 0.5, Math.sin(a * 1.3) * 0.25, Math.sin(a) * 0.5); });
    P.hips.scale.setScalar(1 + atk * 0.4);
  }
  if (A.dead > 0.001) { P.fig.rotation.z = A.dead * (P.kind === 'wisp' ? 0 : 1.5); P.fig.position.y = -A.dead * (P.kind === 'golem' ? 0.5 : 0.15) * s; if (P.kind === 'wisp') P.fig.scale.setScalar(1 - A.dead * 0.9); }
  else { P.fig.rotation.z = 0; P.fig.position.y = 0; P.fig.scale.setScalar(1); }
}
export function factionCol(f) { return FACTIONS[f]?.col || '#ffffff'; }
