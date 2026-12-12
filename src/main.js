// Boot, renderer and post-processing, hero select, entering the world, travel and the main loop
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { G, on, emit, clamp } from './util.js';
import { RACES, ZONES, CLASSES } from './data.js';
import { C, S, setChar, recalc, localChars, storeLocal, saveChar, deleteChar, connectCloud, tickBuffs } from './game.js';
import { buildZone, updateWorld, setGrassCount, W, spots, terrainHeight } from './world.js';
import { initFx, updateFx, setParticleScale, fire, clearFx, levelUpFx } from './fx.js';
import { initCombat, spawnZone, makePlayer, updateCombat, updateEnemies, updateNPCs, setTarget, restoreMinions, dismissMinions, saveMinions } from './combat.js';
import { initPlayer, placePlayer, updatePlayer, onKey, onMouseDown, onMouseMove, onMouseUp, onWheel, keys, setView } from './player.js';
import { initUI, updateHUD, hudVisible, renderBars, renderTracker, windowKey, pressSlot, loadSettings, zoneBanner, closeAll, resetChat, sys } from './ui.js';
import { initNet, updateNet, leaveWorld } from './net.js';
import { initLobby, renderLobby, showSelect, showCreate, gearOf } from './create.js';
import { initAudio, updateAudio, sfx, setVolumes } from './audio.js';
import { initAdmin, toggleAdmin } from './admin.js';
import { R as RIFT, updateRift, riftZoneKey } from './rift.js';
import { initEndgameUI, updateEndgameHUD } from './endgame-ui.js';
import { loadAccount, showAccountScreen, renderAccountBar, account, isUnlocked, logOutAccount } from './account.js';

Object.assign(G.settings, { quality: 'high', sens: 1, fov: 70, vol: 0.8, music: 0.4, invertY: false, scale: 1 });
const $ = id => document.getElementById(id);
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
function progress(txt, k) { $('loadTxt').textContent = txt; $('loadBar').style.width = (k * 100) + '%'; }
let renderer, scene, camera, composer, bloom, grade, smaa, gtao = null, clock;
const QUAL = {
  ultra: { pr: 2, shadow: 4096, grass: 160000, bloom: true, ao: true, aa: true },
  high: { pr: 1.5, shadow: 4096, grass: 110000, bloom: true, ao: false, aa: true },
  medium: { pr: 1, shadow: 2048, grass: 60000, bloom: true, ao: false, aa: true },
  low: { pr: 0.75, shadow: 1024, grass: 26000, bloom: false, ao: false, aa: false },
};
G.mode = 'boot';

async function boot() {
  loadSettings();
  progress('Lighting the forges…', 0.05);
  await frame();
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (e) { progress('Your browser could not start WebGL, which Vaelmoor needs. Try another browser or turn on hardware acceleration.', 0); return; }
  G.renderer = renderer;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); G.scene = scene;
  camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.08, 5000); G.camera = camera;
  scene.add(camera);
  initFx(scene); initCombat(scene); initPlayer(camera); initUI(); initEndgameUI(); initLobby(renderer);
  progress('Polishing the starlight…', 0.2);
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  try { const m = await import('three/addons/postprocessing/GTAOPass.js'); gtao = new m.GTAOPass(scene, camera, innerWidth, innerHeight); gtao.updateGtaoMaterial({ radius: 0.6, distanceFallOff: 1, thickness: 1, scale: 1.2 }); gtao.blendIntensity = 0.85; composer.addPass(gtao); } catch (e) { gtao = null; }
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uLow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uLow; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = dot(c.rgb, vec3(0.299,0.587,0.114));
        c.rgb = mix(vec3(l), c.rgb, 1.1 - uLow*0.8);
        c.rgb = (c.rgb - 0.5) * 1.05 + 0.5;
        c.rgb *= vec3(1.02, 1.0, 0.97);
        vec2 d = vUv - 0.5; float v = smoothstep(0.9, 0.3, length(d * vec2(1.1, 1.0)));
        c.rgb *= mix(0.7, 1.0, v);
        c.rgb += (h(vUv * 917.0 + uTime) - 0.5) * 0.012;
        gl_FragColor = vec4(c.rgb, 1.0);
      }`,
  });
  composer.addPass(grade);
  smaa = new SMAAPass(innerWidth, innerHeight); composer.addPass(smaa);
  onResize(); addEventListener('resize', onResize);
  on('settings', () => { applyQuality(); camera.fov = G.settings.fov; camera.updateProjectionMatrix(); setVolumes(); });
  bindInput();
  if (location.hostname === 'localhost' || location.search.includes('vmtest')) window.__v = { G, C: () => C, S, W, scene, camera, renderer, keys, enter: enterWorld, travel, setChar };
  initNet(scene); initAdmin();
  progress('Reading the hall of heroes…', 0.6);
  await frame();
  $('loading').classList.add('hidden');
  clock = new THREE.Clock();
  loop();
  await toSelect();
}
function applyQuality() {
  const q = QUAL[G.settings.quality] || QUAL.high;
  const pr = Math.min(devicePixelRatio || 1, q.pr) * (G.settings.scale || 1);
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  if (W.sun) { W.sun.castShadow = true; if (W.sun.shadow.mapSize.x !== q.shadow) { W.sun.shadow.mapSize.set(q.shadow, q.shadow); if (W.sun.shadow.map) { W.sun.shadow.map.dispose(); W.sun.shadow.map = null; } } }
  bloom.enabled = q.bloom; if (gtao) gtao.enabled = q.ao; smaa.enabled = q.aa;
  setGrassCount(q.grass);
  onResize();
}
function onResize() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  setParticleScale(h * renderer.getPixelRatio(), camera.fov);
}

// ---------- hero select ----------
let cloudChars = null, cloudTried = false;
async function heroList() {
  const local = localChars();
  if (!cloudTried) { cloudTried = true; cloudChars = await connectCloud(); }
  const map = new Map();
  for (const c of [...local, ...(cloudChars || [])]) { const o = map.get(c.id); if (!o || (c.t || 0) > (o.t || 0)) map.set(c.id, c); }
  const list = [...map.values()].filter(c => c && c.name && RACES[c.race] && CLASSES[c.cls]);
  storeLocal(list);
  return list;
}
async function toSelect() {
  G.mode = 'lobby';
  hudVisible(false);
  $('sel').classList.remove('hidden');
  $('selList').innerHTML = '<p class="dim">Gathering your heroes…</p>';
  const list = await heroList();
  // wait briefly for the owner check so the admin account is recognised on its first visit
  for (let i = 0; i < 20 && G.isAdmin === undefined; i++) await new Promise(r => setTimeout(r, 150));
  if (!account.name) await loadAccount();
  // new players create an account; older accounts without a password set one; everyone else logs in once per session
  if (!account.name || !account.hash) { showAccountScreen(() => toSelect(), 'create'); return; }
  if (!isUnlocked()) { showAccountScreen(() => toSelect(), 'login'); return; }
  renderAccountBar(() => showAccountScreen(() => toSelect(), 'rename'), () => { logOutAccount(); toSelect(); });
  const note = cloudChars ? 'Heroes are saved to your account and follow you to any device.' : 'Heroes are saved in this browser.';
  showSelect(list, note, c => enterWorld(c), () => showCreate(list, c => { saveLocalNew(c); enterWorld(c); }, () => toSelect()), c => { deleteChar(c.id); if (cloudChars) cloudChars = cloudChars.filter(x => x.id !== c.id); toSelect(); });
}
function saveLocalNew(c) { const l = localChars().filter(x => x.id !== c.id); l.push(c); storeLocal(l); }

// ---------- entering the world ----------
async function enterWorld(save) {
  initAudio();
  $('sel').classList.add('hidden'); $('cc').classList.add('hidden');
  $('loading').classList.remove('hidden');
  G.mode = 'loading';
  setChar(JSON.parse(JSON.stringify(save)));
  if (!C.bars.some(b => b && b.c)) { C.bars[10] = { c: 'hpot1' }; C.bars[11] = { c: 'bread' }; }
  if (!ZONES[C.zone] || ZONES[C.zone].rift) C.zone = RACES[C.race].zone;
  RIFT.active = false; G.zoneKey = null;
  await loadZone(C.zone);
  const [g, w] = gearOf(C);
  makePlayer({ ...C.look, race: C.race }, g, w);
  if (C.pos && C.pos[0] != null) placePlayer(C.pos[0], C.pos[2], C.yaw || 0);
  else { const a = 5.6, x = Math.cos(a) * 5, z = Math.sin(a) * 5; placePlayer(x, z, Math.atan2(spots.quest.x - x, spots.quest.z - z)); }
  setView(false);
  recalc();
  restoreMinions();
  resetChat();
  $('loading').classList.add('hidden');
  hudVisible(true); renderBars(); renderTracker();
  G.mode = 'world';
  zoneBanner(W.Z.name, `${W.Z.sub} · ${RACES[W.Z.race].name} lands`);
  sys(`Welcome to Vaelmoor, ${C.name}. Press Enter to chat, F to talk to townsfolk, and look for the gold ! above their heads.`);
  if (!Object.keys(C.quests).length) sys('Your first steps: speak with the Quartermaster and the Warden near the brazier.');
  if (G.passRefund) { sys(`The passive tree has grown to 8,000 nodes and you now earn two passive points per level. Your passive points have been refunded: press P to spend them on a new build.`); G.passRefund = 0; }
  saveChar(true);
}
async function loadZone(zone) {
  progress('Shaping ' + ZONES[zone].name + '…', 0.1);
  await frame();
  clearFx();
  await buildZone(zone, scene, renderer, G.settings.quality, async (t, k) => { progress(t, k); await frame(); });
  spawnZone();
  progress('Waking the creatures of the wild…', 0.85); await frame();
  applyQuality();
  updateWorld(0, camera, scene);
  renderer.compile(scene, camera);
  progress('Ready', 1); await frame();
}
async function travel(zone, at) {
  if (!ZONES[zone]) return;
  saveChar();
  G.mode = 'loading';
  $('loading').classList.remove('hidden');
  closeAll(); setTarget(null);
  const me = G.me; scene.remove(me.model.root);
  const rift = zone === 'rift';
  await loadZone(zone);
  // a rift is never saved as your zone: closing the game inside one puts you back where you came from
  if (!rift) C.zone = zone;
  G.zoneKey = rift ? riftZoneKey() : null;
  scene.add(me.model.root);
  if (at) placePlayer(at.x, at.z, 0); else placePlayer(spots.flight.x * 0.6, spots.flight.z * 0.6, Math.atan2(-spots.flight.x, -spots.flight.z));
  $('loading').classList.add('hidden');
  G.mode = 'world';
  zoneBanner(W.Z.name, rift ? `${RIFT.leader ? 'With ' + RIFT.leaderName + '\'s party · ' : ''}15 minutes on the clock` : `${W.Z.sub} · ${RACES[W.Z.race].name} lands`);
  saveChar(true);
}
on('travel', (z, at) => travel(z, at));
// the game master removed us from the world
on('kicked', async why => { if (G.mode !== 'world') return; saveMinions(); dismissMinions(); saveChar(true); leaveWorld(); hudVisible(false); closeAll(); G.me && scene.remove(G.me.model.root); await toSelect(); document.getElementById('selCloud').textContent = why || 'You were removed from the world.'; });
on('logout', async () => { saveMinions(); dismissMinions(); saveChar(true); leaveWorld(); hudVisible(false); closeAll(); G.me && scene.remove(G.me.model.root); await toSelect(); });
on('level', () => { if (G.me) levelUpFx(G.me.pos.x, G.me.pos.y, G.me.pos.z); });
on('gear', () => { if (G.me) { const [g, w] = gearOf(C); import('./model.js').then(m => m.applyGear(G.me.model, g, w)); } });

// ---------- input ----------
function bindInput() {
  const cv = $('c');
  addEventListener('mousemove', e => { if (G.mode === 'world') onMouseMove(e); });
  cv.addEventListener('mousedown', e => { if (G.mode !== 'world') return; cv.focus(); onMouseDown(e); });
  addEventListener('mouseup', e => { if (G.mode === 'world') onMouseUp(e); });
  cv.addEventListener('wheel', e => { if (G.mode === 'world') { e.preventDefault(); onWheel(e); } }, { passive: false });
  addEventListener('contextmenu', e => { if (G.mode === 'world' || e.target.id === 'c') e.preventDefault(); });
  addEventListener('keydown', e => {
    if (G.mode !== 'world') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'Slash'].includes(e.code)) e.preventDefault();
    const c = e.code;
    if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(c)) return;
    const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
    const di = digits.indexOf(c);
    if (di >= 0) { if (e.shiftKey && di < 6) pressSlot(12 + di); else pressSlot(di); return; }
    if (c === 'F10') { e.preventDefault(); toggleAdmin(); return; }
    if (windowKey(c)) return;
    onKey(c, true);
  });
  addEventListener('keyup', e => onKey(e.code, false));
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'world') saveChar(true); });
  addEventListener('pagehide', () => { if (G.mode === 'world') saveChar(true); });
  setInterval(() => { if (G.mode === 'world') { if (G.me && !W.Z.rift) { C.pos = [+G.me.pos.x.toFixed(2), +G.me.pos.y.toFixed(2), +G.me.pos.z.toFixed(2)]; C.yaw = G.me.yaw; } saveChar(); } }, 15000);
}

// ---------- loop ----------
let fireT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.t += dt;
  if (G.mode === 'lobby') { renderLobby(dt); return; }
  if (G.mode !== 'world') return;
  updatePlayer(dt);
  camera.updateMatrixWorld();
  updateCombat(dt);
  updateRift(dt);
  updateEnemies(dt, camera);
  updateNPCs(dt);
  updateNet(dt);
  tickBuffs(dt);
  C.played = (C.played || 0) + dt;
  if (G.me && !W.Z.rift) { C.pos = [G.me.pos.x, G.me.pos.y, G.me.pos.z]; C.yaw = G.me.yaw; }
  updateWorld(dt, camera, scene);
  fireT += dt;
  for (const f of W.fires || []) { if (camera.position.distanceTo(new THREE.Vector3(f.x, f.y, f.z)) < 90) fire(f.x, f.y, f.z, f.s); }
  updateFx(dt, camera);
  updateHUD(dt, camera);
  updateEndgameHUD();
  updateAudio(dt, W.night, false);
  grade.uniforms.uTime.value = G.t % 100;
  grade.uniforms.uLow.value = G.me.dead ? 1 : clamp(1 - C.hp / S.maxHp / 0.3, 0, 1);
  composer.render();
}
boot().catch(e => { console.error(e); progress('Something went wrong while loading: ' + e.message, 0); $('loading').classList.remove('hidden'); });
