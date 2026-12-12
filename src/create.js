// Hero select and hero creation, shown on a lit stage in front of the character
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G, esc, clamp, on } from './util.js';
import { RACES, CLASSES, FACTIONS, ZONES, HAIR_STYLES } from './data.js';
import { buildCharacter, animateCharacter, playAttack } from './model.js';
import { newChar, makeItem } from './game.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
export const lobby = { scene: null, cam: null, model: null, rot: 0.35, t: 0 };
let renderer;
export function initLobby(r) {
  renderer = r;
  const sc = new THREE.Scene(); lobby.scene = sc;
  const pm = new THREE.PMREMGenerator(r);
  sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.22;
  sc.background = new THREE.Color('#0b0f16'); sc.fog = new THREE.Fog('#0b0f16', 6, 16);
  lobby.cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 60);
  lobby.cam.position.set(0, 1.25, 5.2); lobby.cam.lookAt(0, 1.0, 0);
  const key = new THREE.DirectionalLight('#ffe2b8', 2.3); key.position.set(2.5, 4, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  const ks = key.shadow.camera; ks.left = ks.bottom = -3; ks.right = ks.top = 3; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  sc.add(key);
  lobby.rim = new THREE.DirectionalLight('#7ab0ff', 2.6); lobby.rim.position.set(-3, 2.5, -3); sc.add(lobby.rim);
  sc.add(new THREE.HemisphereLight('#8090b0', '#201810', 0.6));
  // stage: a stone dais ringed with a bronze band, and a glow behind
  const stone = new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.75, metalness: 0.05 });
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 0.3, 64), stone); dais.position.y = -0.15; dais.receiveShadow = true; sc.add(dais);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.035, 8, 96), new THREE.MeshStandardMaterial({ color: '#c9a15a', metalness: 1, roughness: 0.3 })); band.rotation.x = Math.PI / 2; band.position.y = 0.0; sc.add(band);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: '#15181e', roughness: 0.4, metalness: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.3; floor.receiveShadow = true; sc.add(floor);
  lobby.glow = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshBasicMaterial({ color: '#5b9bff', transparent: true, opacity: 0.18, depthWrite: false }));
  lobby.glow.position.set(0, 1.6, -3); sc.add(lobby.glow);
  // drifting motes
  const n = 260, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 9; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = -Math.random() * 6 + 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lobby.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd9a0', size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  sc.add(lobby.motes);
  // drag to turn the hero
  let drag = false;
  addEventListener('mousedown', e => { if (G.mode !== 'lobby' || e.target.id !== 'c') return; drag = true; });
  addEventListener('mouseup', () => { drag = false; });
  addEventListener('mousemove', e => { if (drag && G.mode === 'lobby') lobby.rot += e.movementX * 0.01; });
}
function setTint(fac) { const c = FACTIONS[fac]?.col || '#5b9bff'; lobby.glow.material.color.set(c); lobby.rim.color.set(c).lerp(new THREE.Color('#ffffff'), 0.3); }
function showModel(look, gear, weapons, cls) {
  if (lobby.model) lobby.scene.remove(lobby.model.root);
  const P = buildCharacter({ ...look, mask: !!CLASSES[cls]?.mask }, gear, weapons); lobby.model = P; lobby.scene.add(P.root);
  lobby.cls = cls; lobby.flourish = 0.8;
  // frame shorter and taller races alike
  const h = RACES[look.race].body.h;
  lobby.cam.position.set(0, 0.6 + h * 0.65, 3.4 + h * 1.9); lobby.cam.lookAt(0, h * 0.95, 0);
}
export function renderLobby(dt) {
  lobby.t += dt;
  if (lobby.model) {
    lobby.model.root.rotation.y = lobby.rot + Math.sin(lobby.t * 0.4) * 0.1;
    if (lobby.flourish > 0) { lobby.flourish -= dt; if (lobby.flourish <= 0) playAttack(lobby.model, lobby.cls === 'bulwark' ? 3 : 0, 0.6); }
    animateCharacter(lobby.model, { spd: 0, casting: false, combat: false }, dt);
  }
  const p = lobby.motes.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.12; if (y > 4) y = 0; p.setY(i, y); }
  p.needsUpdate = true;
  lobby.cam.aspect = innerWidth / innerHeight; lobby.cam.updateProjectionMatrix();
  renderer.toneMappingExposure = 1.0;
  renderer.render(lobby.scene, lobby.cam);
}
// starter gear seen on the stage
function starterGear(cls) {
  const K = CLASSES[cls], st = { cls, ilvl: 1, q: 1 };
  const g = { chest: makeItem('chest', st), legs: makeItem('legs', st), feet: makeItem('feet', st) };
  const w = { main: makeItem('main', { ...st, type: K.start.main }) };
  if (K.start.off) w.off = makeItem('off', { ...st, type: K.start.off });
  return [g, w];
}
export function gearOf(c) {
  const gear = {}, wp = {};
  for (const s in c.equip) { const it = c.equip[s]; if (!it) continue; const v = { type: it.type, col: it.col, q: it.q }; if (s === 'main' || s === 'off') wp[s] = v; else gear[s] = v; }
  return [gear, wp];
}

// ---------- select ----------
let selIdx = 0, delArm = false;
export function showSelect(list, cloudNote, onEnter, onCreate, onDelete) {
  G.mode = 'lobby';
  $('sel').classList.remove('hidden'); $('cc').classList.add('hidden');
  list.sort((a, b) => (b.t || 0) - (a.t || 0));
  selIdx = clamp(selIdx, 0, Math.max(0, list.length - 1));
  const draw = () => {
    $('selList').innerHTML = list.length ? list.map((c, i) => `<div class="charRow ${i === selIdx ? 'sel' : ''}" data-i="${i}"><div class="crest" style="background:${CLASSES[c.cls].col}">${esc(c.name[0])}</div><div><div class="nm">${esc(c.name)}</div><div class="dim" style="font-size:13px">Level ${c.level} ${RACES[c.race].name} ${CLASSES[c.cls].name}<br><span style="color:${FACTIONS[RACES[c.race].fac].col}">${FACTIONS[RACES[c.race].fac].short}</span> · ${esc(ZONES[c.zone]?.name || '')}</div></div></div>`).join('') : '<p class="dim">You have no heroes yet. Create one to begin.</p>';
    $('selCloud').textContent = cloudNote || '';
    for (const r of $('selList').children) if (r.dataset.i) { r.onclick = () => { selIdx = +r.dataset.i; delArm = false; draw(); preview(); }; r.ondblclick = () => onEnter(list[selIdx]); }
    $('btnEnter').disabled = !list.length; $('btnDel').disabled = !list.length;
    $('btnDel').textContent = delArm ? `Delete ${list[selIdx]?.name}? Click again` : 'Delete';
  };
  const preview = () => { const c = list[selIdx]; if (!c) { if (lobby.model) lobby.scene.remove(lobby.model.root); lobby.model = null; return; } const [g, w] = gearOf(c); showModel({ ...c.look, race: c.race }, g, w, c.cls); setTint(RACES[c.race].fac); };
  draw(); preview();
  $('btnEnter').onclick = () => { if (list[selIdx]) { sfx('quest'); onEnter(list[selIdx]); } };
  $('btnNewChar').onclick = () => onCreate();
  $('btnDel').onclick = () => { if (!list[selIdx]) return; if (!delArm) { delArm = true; draw(); return; } delArm = false; onDelete(list[selIdx]); };
  if (!list.length) onCreate();
}

// ---------- create ----------
let refreshCC = () => { };
on('adminReady', () => refreshCC());
const st = { fac: 'concord', race: 'valeborn', cls: 'bulwark', skin: 0, hair: 0, hs: 0, body: 0 };
export function showCreate(existing, onDone, onBack) {
  G.mode = 'lobby';
  $('sel').classList.add('hidden'); $('cc').classList.remove('hidden');
  const upd = () => {
    const R = RACES[st.race], F = FACTIONS[st.fac];
    $('ccFac').innerHTML = Object.entries(FACTIONS).map(([k, f]) => `<div class="facTab ${k === st.fac ? 'sel' : ''}" data-f="${k}" style="color:${f.col}">${f.short}</div>`).join('');
    $('ccFacDesc').innerHTML = `<b style="color:${F.col}">${F.name}</b>. ${esc(F.desc)}${st.fac === 'accord' ? ' Neutral: may group with either side.' : ''}`;
    $('ccRace').innerHTML = Object.entries(RACES).filter(([, r]) => r.fac === st.fac).map(([k, r]) => `<div class="card ${k === st.race ? 'sel' : ''}" data-r="${k}"><b>${r.name}</b><small>${esc(r.trait)}</small></div>`).join('');
    $('ccRaceDesc').textContent = R.desc;
    // the Summoner is hidden: only the game's owner sees it
    if (CLASSES[st.cls].hidden && !G.isAdmin) st.cls = 'bulwark';
    $('ccClass').innerHTML = Object.entries(CLASSES).filter(([, c]) => !c.hidden || G.isAdmin).map(([k, c]) => `<div class="card ${k === st.cls ? 'sel' : ''}" data-c="${k}" style="${k === st.cls ? 'border-color:' + c.col : ''}"><b style="color:${c.col}">${c.name}${c.hidden ? ' <span style="font-size:11px;color:#ff9a5a">(hidden, only you)</span>' : ''}</b><small>${c.role} · ${c.armor[0].toUpperCase() + c.armor.slice(1)} armor</small></div>`).join('');
    const K = CLASSES[st.cls];
    $('ccClassDesc').innerHTML = `${esc(K.desc)} <span class="dim">Uses ${K.res === 'rage' ? 'rage, built by fighting' : K.res === 'energy' ? 'energy and combo points' : K.res === 'focus' ? 'focus' : 'mana'}.</span>`;
    $('ccSkin').innerHTML = R.skins.map((c, i) => `<button class="${i === st.skin ? 'sel' : ''}" data-s="${i}" style="background:${c}" aria-label="Skin ${i + 1}"></button>`).join('');
    $('ccHair').innerHTML = R.hairs.map((c, i) => `<button class="${i === st.hair ? 'sel' : ''}" data-h="${i}" style="background:${c}" aria-label="Hair colour ${i + 1}"></button>`).join('');
    $('ccHs').textContent = R.body.crystal ? 'Crystal crest' : HAIR_STYLES[st.hs];
    $('ccB0').style.borderColor = st.body ? '' : '#ffd982'; $('ccB1').style.borderColor = st.body ? '#ffd982' : '';
    $('ccZone').innerHTML = `You will begin in <b>${esc(ZONES[R.zone].name)}</b>, the ${R.name} homeland.`;
    for (const e of $('ccFac').children) e.onclick = () => { st.fac = e.dataset.f; st.race = Object.keys(RACES).find(k => RACES[k].fac === st.fac); st.skin = st.hair = 0; sfx('click'); upd(); model(); };
    for (const e of $('ccRace').children) e.onclick = () => { st.race = e.dataset.r; st.skin = st.hair = 0; sfx('click'); upd(); model(); };
    for (const e of $('ccClass').children) e.onclick = () => { st.cls = e.dataset.c; sfx('click'); upd(); model(); };
    for (const e of $('ccSkin').children) e.onclick = () => { st.skin = +e.dataset.s; upd(); model(); };
    for (const e of $('ccHair').children) e.onclick = () => { st.hair = +e.dataset.h; upd(); model(); };
  };
  const look = () => { const R = RACES[st.race]; return { race: st.race, skin: R.skins[st.skin], hair: R.hairs[st.hair], hairStyle: st.hs, body: st.body }; };
  const model = () => { const [g, w] = starterGear(st.cls); showModel(look(), g, w, st.cls); setTint(st.fac); };
  $('ccHsP').onclick = () => { st.hs = (st.hs + HAIR_STYLES.length - 1) % HAIR_STYLES.length; upd(); model(); };
  $('ccHsN').onclick = () => { st.hs = (st.hs + 1) % HAIR_STYLES.length; upd(); model(); };
  $('ccB0').onclick = () => { st.body = 0; upd(); model(); };
  $('ccB1').onclick = () => { st.body = 1; upd(); model(); };
  $('ccBack').onclick = () => onBack();
  $('ccName').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('ccGo').click(); };
  $('ccGo').onclick = () => {
    let n = $('ccName').value.trim();
    if (CLASSES[st.cls].hidden && !G.isAdmin) { $('ccErr').textContent = 'That class is not available.'; return; }
    if (!/^[A-Za-z][A-Za-z']{1,15}$/.test(n)) { $('ccErr').textContent = 'Names are 2 to 16 letters (an apostrophe is allowed).'; return; }
    n = n[0].toUpperCase() + n.slice(1).toLowerCase();
    if (existing.some(c => c.name.toLowerCase() === n.toLowerCase())) { $('ccErr').textContent = 'You already have a hero with that name.'; return; }
    $('ccErr').textContent = '';
    sfx('level');
    onDone(newChar({ name: n, race: st.race, cls: st.cls, look: look() }));
  };
  upd(); model();
  refreshCC = () => { if (!$('cc').classList.contains('hidden')) upd(); };
  setTimeout(() => $('ccName').focus(), 50);
}
