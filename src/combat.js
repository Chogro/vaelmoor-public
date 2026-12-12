// Enemies, NPCs, abilities, auras, damage, loot and gathering
import * as THREE from 'three';
import { G, emit, on, clamp, rr, ri, pick, mulberry32, wrapAngle } from './util.js';
import { CLASSES, CREATURES, ZONES, RES, CONSUM, MATS, PROFS, RACES, scale, MINIONS, MINION_KEYS, ALL_MINION_KEYS, minionCap, MAX_LEVEL, grHp, grDmg, grXp, grItemLevel, grLegendary } from './data.js';
import { hasUnlock } from './trees.js';
import { C, S, recalc, gainXp, mobXpFor, addGold, addItem, addMat, randomLoot, makeItem, questProgress, abilMod, useConFromBag, addBuff, skillUp, countCon } from './game.js';
import { terrainHeight, collide, W, nodes, setNode, spots, inWater, WATER } from './world.js';
import { buildCharacter, buildCreature, animateCharacter, animateCreature, playAttack } from './model.js';
import * as FX from './fx.js';
import { sfx } from './audio.js';

let scene;
export const enemies = [], npcs = [];
G.enemies = enemies; G.npcs = npcs; G.remotes = G.remotes || new Map();
G.auras = []; // timed combat buffs on the player
export const cds = {};
G.cds = cds;
let gcd = 0, gcdMax = 1, swingT = 0, combatT = 0, potionCd = 0, eatT = 0;
export const ui = { gcd: () => [gcd, gcdMax], potion: () => potionCd };

export function initCombat(sc) { scene = sc; }

// ---------- spawning ----------
function enemyStats(lvl, elite, boss) {
  const sc = scale(lvl);
  return { maxHp: Math.round(55 * sc * (elite ? 4 : 1) * (boss ? 16 : 1)), dmg: 7 * sc * (elite ? 1.6 : 1) * (boss ? 2 : 1) };
}
function makeEnemy(i, key, lvl, x, z, opt = {}) {
  const def = { ...CREATURES[key] };
  if (opt.elite) { def.size = (def.size || 1) * 1.3; def.name = def.name.replace(/s$/, '') + ' Captain'; }
  const P = buildCreature(def);
  const y = terrainHeight(x, z);
  P.root.position.set(x, y, z);
  scene.add(P.root);
  P.root.traverse(o => { if (o.isMesh) o.userData.ent = true; });
  const st = enemyStats(lvl, opt.elite, def.boss);
  const e = {
    id: W.zone + ':' + i, key: opt.elite ? key + '_elite' : key, baseKey: key, def, name: def.name, level: lvl, elite: !!opt.elite, boss: !!def.boss,
    pos: P.root.position, home: new THREE.Vector3(x, y, z), yaw: Math.random() * 6.28, model: P, h: (P.h || 1.8) * (def.kind === 'humanoid' ? def.size : 1), r: def.kind === 'golem' ? 0.9 * def.size : def.kind === 'quad' ? 0.6 * def.size : 0.5 * def.size,
    hp: st.maxHp, maxHp: st.maxHp, dmg: st.dmg, state: 'idle', threat: new Map(), swingT: 1, castT: 0, auras: [], slowT: 0, slowK: 0, rootT: 0, stunT: 0,
    dead: false, respawn: 0, wander: rr(2, 8), wanderTo: null, kind: 'enemy', camp: opt.camp, beast: !!def.beast, casterSpell: def.caster, archer: def.archer, mech: 0, mechT: 8, adds: false,
  };
  P.root.userData.ent = e;
  P.root.traverse(o => { o.userData.ent = e; });
  enemies.push(e);
  return e;
}
const NPC_ROLE = {
  quest: { title: 'Quartermaster' }, quest2: { title: 'Warden' }, vendor: { title: 'Provisioner' }, trainer: { title: 'Profession Trainer' }, flight: { title: 'Flight Master' }, inn: { title: 'Innkeeper' }, rift: { title: 'Riftwarden' },
};
const NPC_NAMES = {
  valeborn: ['Captain Merrow', 'Warden Elsie Thorn', 'Tobin Haywright', 'Master Corwin', 'Skymaster Hale', 'Old Bessa', 'Riftwarden Aldous'],
  stoneborn: ['Thane Durgrim', 'Warden Helga Ironvein', 'Bram Copperpot', 'Master Orla Deepforge', 'Skymaster Kordi', 'Mother Brunhild', 'Riftwarden Brokk'],
  grimtusk: ['Warchief Ragna', 'Warden Throk', 'Grezza the Trader', 'Master Urgal', 'Windrider Mok', 'Old Gruna', 'Riftwarden Zuga'],
  duskborn: ['Lady Ysolde', 'Warden Caelith', 'Sethra Moonmarket', 'Master Ilvaris', 'Nightwing Aelor', 'Mistress Vael', 'Riftwarden Nyxa'],
  vulpin: ['Elder Rusk', 'Warden Pippa Quickpaw', 'Fennick the Peddler', 'Master Tamsin', 'Gliderkeeper Wren', 'Granny Bramble', 'Riftwarden Sorrel'],
  lumari: ['Prism-Keeper Aule', 'Warden Seraphine', 'Tidetrader Nim', 'Master Coralis', 'Skymaster Lyr', 'Hostess Ondine', 'Riftwarden Iridia'],
};
export function spawnZone() {
  for (const e of enemies) scene.remove(e.model.root);
  for (const n of npcs) scene.remove(n.model.root);
  enemies.length = 0; npcs.length = 0; guards.clear(); G.target = null; G.loot = null;
  if (ZONES[W.zone].rift) return; // a Greater Rift fills itself with monsters as you go (rift.js)
  const Z = ZONES[W.zone], rng = mulberry32(Z.seed * 101);
  let i = 0;
  W.camps.forEach((c, ci) => {
    if (c.boss) { makeEnemy(i++, Z.boss, 12, c.x, c.z, { camp: ci }); return; }
    const key = Z.foes[ci];
    for (let k = 0; k < 8; k++) {
      const a = rng() * Math.PI * 2, d = 3 + rng() * 15;
      makeEnemy(i++, key, c.lvl[0] + Math.floor(rng() * (c.lvl[1] - c.lvl[0] + 1)), c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, { camp: ci });
    }
    if (ci === 2) makeEnemy(i++, key, c.lvl[1] + 1, c.x, c.z, { camp: ci, elite: true });
  });
  // wandering beasts between the camps
  for (let k = 0; k < 10; k++) {
    const a = rng() * Math.PI * 2, d = 60 + rng() * 80, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (terrainHeight(x, z) < 0.5) continue;
    const ci = clamp(Math.floor((d - 60) / 25), 0, 3);
    makeEnemy(i++, Z.foes[ci === 2 ? 0 : ci], 2 + ci * 2, x, z, { camp: -1 });
  }
  // town folk
  const race = Z.race, names = NPC_NAMES[race];
  ['quest', 'quest2', 'vendor', 'trainer', 'flight', 'inn', 'rift'].forEach((role, k) => {
    const sp = spots[role]; if (!sp) return;
    const R = RACES[race];
    const P = buildCharacter({ race, skin: R.skins[k % R.skins.length], hair: R.hairs[(k + 1) % R.hairs.length], hairStyle: k % 4, body: k % 2 },
      { chest: { type: k % 2 ? 'cloth' : 'leather', col: ['#5a3a7a', '#2a4a6a', '#7a5a2a', '#3a5a3a', '#6a2a2a', '#4a4a6a', '#3a1a5a'][k] }, legs: { type: 'leather', col: '#3a2a1e' }, feet: { type: 'leather', col: '#2a1a10' }, shoulders: role === 'quest2' ? { type: 'plate', col: '#8a8f9a' } : null, head: role === 'quest2' ? { type: 'plate', col: '#8a8f9a' } : null },
      { main: role === 'quest2' ? { type: 'sword', col: '#c0c4cc', q: 2 } : role === 'trainer' ? { type: 'mace', col: '#a08a5a', q: 1 } : null });
    const y = terrainHeight(sp.x, sp.z);
    P.root.position.set(sp.x, y, sp.z); P.root.rotation.y = sp.yaw;
    scene.add(P.root);
    const n = { kind: 'npc', role, name: names[k], title: NPC_ROLE[role].title, pos: P.root.position, yaw: sp.yaw, model: P, h: 1.9 * R.body.h, r: 0.5, idle: rr(0, 5) };
    P.root.traverse(o => { o.userData.ent = n; });
    npcs.push(n);
  });
  spawnGuards(race);
}

// ---------- town guards ----------
// Guards stand at the town gates and around the plaza. Any hostile creature that comes within TOWN_R of the
// town centre is cut down: guards run to it, strike hard, then walk back to their post.
export const TOWN_R = 52;
const GUARD_TITLE = { concord: 'Dawnguard', covenant: 'Emberguard', accord: 'Wayward Sentinel' };
function spawnGuards(race) {
  const R = RACES[race], fac = R.fac, Z = ZONES[W.zone];
  const col = { concord: '#c8ccd6', covenant: '#5a3a30', accord: '#4a6a4a' }[fac], trim = { concord: '#3a5aa0', covenant: '#8a2a1a', accord: '#2a5a3a' }[fac];
  const posts = [];
  for (const gi of [2, 6]) { const a = gi / 8 * Math.PI * 2 + 0.2; for (const s of [-1, 1]) posts.push({ a: a + s * 0.13, d: 34, out: true }); }
  posts.push({ a: 0.95, d: 17 }, { a: 4.1, d: 17 }, { a: 2.3, d: 42, out: true }, { a: 5.3, d: 42, out: true });
  posts.forEach((p, k) => {
    const x = Math.cos(p.a) * p.d, z = Math.sin(p.a) * p.d;
    const P = buildCharacter({ race, skin: R.skins[k % R.skins.length], hair: R.hairs[k % R.hairs.length], hairStyle: 0, body: 0 },
      { chest: { type: 'plate', col }, legs: { type: 'plate', col }, feet: { type: 'plate', col: '#3a3a3a' }, hands: { type: 'plate', col }, shoulders: { type: 'plate', col: trim }, head: { type: 'plate', col } },
      { main: { type: k % 3 === 2 ? 'axe' : 'sword', col: '#d0d4dc', q: 3 }, off: { type: 'shield', col: trim, q: 3 } });
    P.root.scale.setScalar(1.08);
    const y = terrainHeight(x, z); P.root.position.set(x, y, z);
    const yaw = p.out ? Math.atan2(x, z) : Math.atan2(-x, -z);
    P.root.rotation.y = yaw; scene.add(P.root);
    const n = { kind: 'npc', role: 'guard', name: `${Z.town} ${GUARD_TITLE[fac]}`, title: 'Town Guard', pos: P.root.position, yaw, home: { x, z, yaw }, model: P, h: 2 * R.body.h, r: 0.5, idle: rr(0, 5), gid: 'g' + k, tgt: null, swingT: 0 };
    P.root.traverse(o => { o.userData.ent = n; });
    npcs.push(n); guards.set(n.gid, n);
  });
}
const guards = new Map();
const nearTown = e => Math.hypot(e.pos.x, e.pos.z) < TOWN_R;
function updateGuard(n, dt) {
  let t = n.tgt;
  if (t && (t.dead || Math.hypot(t.pos.x, t.pos.z) > TOWN_R + 18)) { t = n.tgt = null; }
  if (!t) {
    let bd = 70;
    for (const e of enemies) { if (e.dead || !nearTown(e)) continue; const d = dist(e, n); if (d < bd) { bd = d; t = e; } }
    n.tgt = t;
    if (t) { t.threat.set(n.gid, 1e6); if (t.state !== 'chase') t.state = 'chase'; }
  }
  let spd = 0;
  if (t) {
    const dx = t.pos.x - n.pos.x, dz = t.pos.z - n.pos.z, d = Math.hypot(dx, dz);
    n.yaw = turn(n.yaw, Math.atan2(dx, dz), dt * 10);
    if (d > t.r + 1.6) { spd = 8; const p = { x: n.pos.x + Math.sin(n.yaw) * spd * dt, z: n.pos.z + Math.cos(n.yaw) * spd * dt }; collide(p, 0.45); n.pos.x = p.x; n.pos.z = p.z; }
    else {
      n.swingT -= dt;
      if (n.swingT <= 0) {
        n.swingT = 1.3; playAttack(n.model, Math.random() < 0.3 ? 3 : 0, 0.45);
        setTimeout(() => {
          if (t.dead) return;
          const v = Math.round(t.maxHp * (t.boss ? 0.05 : t.elite ? 0.14 : 0.36));
          t.hp -= v; t.threat.set(n.gid, 1e6);
          FX.floatText(String(v), t.pos.x, t.pos.y + t.h + 0.3, t.pos.z, 'dot'); FX.sparks(t.pos.x, t.pos.y + t.h * 0.6, t.pos.z);
          if (dist(n, G.me) < 40) sfx('hit');
          if (t.hp <= 0) killEnemy(t, false);
          emit('thp', t);
        }, 200);
      }
    }
  } else {
    const dx = n.home.x - n.pos.x, dz = n.home.z - n.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.4) { spd = 3.5; n.yaw = turn(n.yaw, Math.atan2(dx, dz), dt * 6); n.pos.x += Math.sin(n.yaw) * spd * dt; n.pos.z += Math.cos(n.yaw) * spd * dt; }
    else n.yaw = turn(n.yaw, n.home.yaw, dt * 2);
  }
  n.pos.y = terrainHeight(n.pos.x, n.pos.z);
  n.model.root.rotation.y = n.yaw;
  animateCharacter(n.model, { spd, combat: !!t }, dt);
}

// ---------- the player entity ----------
export function makePlayer(look, gear, weapons) {
  if (G.me?.model) scene.remove(G.me.model.root);
  const P = buildCharacter({ ...look, mask: !!CLASSES[C.cls].mask }, gear, weapons);
  scene.add(P.root);
  const me = { kind: 'player', name: C.name, pos: P.root.position, yaw: C.yaw || 0, model: P, h: 1.85 * RACES[C.race].body.h, r: 0.4, auras: [], absorb: 0, dead: false, combo: 0, comboOn: null };
  G.me = me;
  return me;
}
// the game master's spawn: a one-off creature that never respawns
// a Greater Rift monster: always level 420 (never scaled by Paragon); only the rift level makes it tougher
export function spawnRiftEnemy(id, key, x, z, opt, gr) {
  if (enemies.some(e => e.id === id)) return null;
  const def = CREATURES[key]; if (!def) return null;
  const e = makeEnemy(0, key, MAX_LEVEL, x, z, { camp: -3, elite: !!opt.elite && !def.boss });
  e.id = id; e.rift = true; e.guardian = !!opt.guardian; e.noRespawn = true; e.respawn = 1e9; e.bornAt = performance.now(); e.aggroR = 24;
  e.maxHp = e.hp = Math.round(e.maxHp * grHp(gr)); e.dmg *= grDmg(gr);
  if (e.guardian) e.name = 'Rift Guardian ' + e.name;
  return e;
}
export function removeEnemy(e) { const i = enemies.indexOf(e); if (i < 0) return; scene.remove(e.model.root); enemies.splice(i, 1); if (G.target === e) setTarget(null); }
export function adminSpawn(key, lvl, x, z) { const e = makeEnemy(8000 + Math.floor(Math.random() * 99999), key, lvl, x, z, { camp: -2 }); e.noRespawn = true; e.respawn = 1e9; return e; }
export const inCombat = () => combatT > 0;
export function setCombat() { combatT = 5; }

// ---------- targeting ----------
export function setTarget(e) { G.target = e; emit('target', e); }
const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
export function tabTarget() {
  const me = G.me, list = enemies.filter(e => !e.dead && dist(e, me) < 40);
  if (!list.length) return;
  const fwd = new THREE.Vector3(Math.sin(G.camYaw ?? me.yaw), 0, Math.cos(G.camYaw ?? me.yaw));
  list.sort((a, b) => score(a) - score(b));
  function score(e) { const dx = e.pos.x - me.pos.x, dz = e.pos.z - me.pos.z, d = Math.hypot(dx, dz); const dot = (dx * fwd.x + dz * fwd.z) / (d || 1); return d * (dot > 0.3 ? 1 : 3); }
  const cur = list.indexOf(G.target);
  setTarget(list[(cur + 1) % list.length]);
}

// ---------- damage helpers ----------
function roll(base, isHeal) {
  const crit = Math.random() * 100 < S.crit;
  let v = base * (isHeal ? S.healMul : S.dmgMul) * rr(0.92, 1.08);
  if (crit) v *= S.crd;
  return [Math.max(1, Math.round(v)), crit];
}
const powerOf = (coef, id) => coef * S.power * 0.8 * (1 + abilMod(id));
export function hitEnemy(e, amount, crit, opt = {}) {
  if (e.dead) return;
  e.hp -= amount;
  const thr = amount * (opt.threat || 1) * S.threat * (C.cls === 'bulwark' ? 2.2 : 1);
  e.threat.set('me', (e.threat.get('me') || 0) + thr);
  e.tagged = true;
  if (e.state === 'idle' || e.state === 'return') aggro(e);
  setCombat();
  FX.floatText(crit ? amount + '!' : String(amount), e.pos.x, e.pos.y + e.h + 0.3, e.pos.z, (crit ? 'crit ' : '') + (opt.dot ? 'dot' : 'dmg'));
  if (!opt.dot) { if (e.def.kind === 'golem' || e.def.kind === 'wisp') FX.sparks(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z, e.def.kind === 'wisp' ? [2, 1, 4] : [3, 2.2, 1.2]); else FX.blood(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z); }
  if (S.leech > 0) healSelf(amount * S.leech, true);
  if (CLASSES[C.cls].res === 'rage' && !opt.dot && !opt.noRage) gainRes(opt.auto ? 6 : 0);
  G.net?.hit(e.id, amount, thr);
  if (e.hp <= 0) killEnemy(e, true);
  emit('thp', e);
}
function aggro(e, who = 'me') {
  e.state = 'chase';
  if (!e.threat.has(who)) e.threat.set(who, 1);
  // pull nearby friends from the same camp
  if (e.camp >= 0) for (const o of enemies) if (o !== e && !o.dead && o.state === 'idle' && o.camp === e.camp && o.pos.distanceTo(e.pos) < 6) { o.state = 'chase'; o.threat.set(who, 0.5); }
}
export function killEnemy(e, byMe, fromNet) {
  if (e.dead) return;
  e.dead = true; e.hp = 0; e.state = 'dead'; e.auras = []; e.threat.clear();
  e.respawn = e.boss ? 300 : e.elite ? 180 : rr(45, 70);
  if (e.boss || e.elite) sfx('roar'); else sfx('death');
  if (byMe && !fromNet) G.net?.kill(e.id);
  if (G.target === e && !e.tagged) setTarget(null);
  // credit: we must have hit it, or be grouped with whoever did and close by
  const near = e.pos.distanceTo(G.me.pos) < 70;
  if ((e.tagged || (fromNet && near)) && !G.me.dead) {
    gainXp(mobXpFor(e.level, e.elite || e.boss) * (e.boss ? 4 : 1) * (e.rift && G.rift && G.rift.active ? grXp(G.rift.gr) : 1), 'kill');
    questProgress('kill', e.key); questProgress('collect', e.baseKey);
    e.loot = makeLoot(e);
    e.skinnable = e.beast && !!C.profs.skinning;
    if (e.loot.length || e.coin) FX.burst(e.pos.x, e.pos.y + 0.5, e.pos.z, 12, [2.6, 2.1, 0.6], { speed: 2, grav: -1, size: 0.12, life: 1.2 });
  }
  emit('kill', e);
}
function makeLoot(e) {
  const L = [], lvl = e.rift && G.rift ? grItemLevel(G.rift.gr) : e.level, lm = G.world && G.world.until > Date.now() ? G.world.loot || 1 : 1;
  e.coin = lm * Math.round(scale(lvl) * rr(4, 9) * (e.boss ? 20 : e.elite ? 5 : 1) * (e.def.kind === 'humanoid' ? 1.6 : 1));
  const gearCh = e.boss ? 1 : e.elite ? 1 : 0.14;
  e.coin = Math.round(e.coin * (S.goldFind || 1));
  for (let k = 0; k < lm; k++) if (Math.random() < gearCh) L.push(randomLoot(lvl, C.cls, e.boss ? 40 : e.elite ? 25 : 0));
  // rift gear can come out Legendary; the deeper the rift, the likelier
  if (e.rift && G.rift) for (let k = 0; k < L.length; k++) if (L[k].slot && Math.random() < grLegendary(G.rift.gr)) L[k] = makeItem(L[k].slot, { ilvl: lvl, q: 5, cls: C.cls });
  if (e.boss) L.push(randomLoot(lvl + 1, C.cls, 35));
  const k = e.def.kind;
  if (k === 'humanoid' && Math.random() < 0.55) L.push({ mat: 'cloth1', n: ri(1, 3) });
  if (e.beast && Math.random() < 0.5) L.push({ mat: 'meat1', n: ri(1, 2) });
  if (k === 'golem') { L.push({ mat: 'stone1', n: ri(1, 3) }); if (Math.random() < 0.35) L.push({ mat: 'ore1', n: ri(1, 2) }); if (Math.random() < 0.08) L.push({ mat: 'gem1', n: 1 }); }
  if (k === 'wisp' && Math.random() < 0.4) L.push({ mat: 'herb3', n: 1 });
  if (Math.random() < 0.06) L.push({ con: 'hpot1', n: 1 });
  return L;
}
export function takeLoot(e, idx) {
  if (!e.loot) return;
  if (idx === 'coin') { addGold(e.coin); sfx('coin'); emit('msg', `You loot ${fmtCoin(e.coin)}.`); e.coin = 0; }
  else {
    const it = e.loot[idx]; if (!it) return;
    if (it.mat) { addMat(it.mat, it.n); emit('msg', `You receive ${MATS[it.mat].name}${it.n > 1 ? ' x' + it.n : ''}.`); }
    else if (!addItem(it)) return;
    else emit('msg', `You receive ${it.con ? CONSUM[it.con].name : it.name}.`, 'loot', it);
    e.loot.splice(idx, 1); sfx('pickup');
  }
  emit('loot', e);
}
const fmtCoin = c => { const g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100; return (g ? g + ' gold ' : '') + (s ? s + ' silver ' : '') + (k ? k + ' copper' : ''); };
export const lootLeft = e => e.loot && (e.loot.length || e.coin > 0);

// party members' hits and kills arrive from the network
export function remoteHit(id, dmg, threat, pid) {
  const e = enemies.find(o => o.id === id); if (!e || e.dead) return;
  e.hp -= dmg; e.threat.set(pid, (e.threat.get(pid) || 0) + threat);
  if (e.state === 'idle' || e.state === 'return') aggro(e, pid);
  if (e.hp <= 1) e.hp = 1; // the attacker's own client reports the kill
  emit('thp', e);
}
export function remoteKill(id) { const e = enemies.find(o => o.id === id); if (e && !e.dead) killEnemy(e, false, true); }

// ---------- player health and resources ----------
export function healSelf(v, quiet) {
  if (G.me.dead) return;
  const before = C.hp; C.hp = Math.min(S.maxHp, C.hp + v);
  if (!quiet && C.hp > before) FX.floatText('+' + Math.round(C.hp - before), G.me.pos.x, G.me.pos.y + G.me.h + 0.2, G.me.pos.z, 'heal');
}
export function gainRes(v) { const R = RES[S.res]; C.res = clamp(C.res + v, 0, R.max); }
export function damagePlayer(amount, src, magic) {
  const me = G.me; if (me.dead || G.godMode) return;
  if (!magic && Math.random() * 100 < S.dodge + auraVal('dodge')) { FX.floatText('Dodge', me.pos.x, me.pos.y + me.h, me.pos.z, 'miss'); return; }
  let v = amount * (magic ? 1 : 1 - S.dr) * S.taken * (1 - auraVal('dr'));
  v = Math.max(1, Math.round(v * rr(0.9, 1.1)));
  if (me.absorb > 0) { const k = Math.min(me.absorb, v); me.absorb -= k; v -= k; if (k) FX.floatText('Absorb ' + Math.round(k), me.pos.x, me.pos.y + me.h, me.pos.z, 'miss'); }
  if (v <= 0) return;
  C.hp -= v; setCombat(); G.hurtT = 0.4;
  if (S.res === 'rage') gainRes(v / S.maxHp * 60);
  FX.floatText('-' + v, me.pos.x, me.pos.y + me.h * 0.8, me.pos.z, 'hurt');
  sfx('hurt');
  cancelCast(true);
  eatT = 0;
  if (C.hp <= 0) die();
}
function die() {
  const me = G.me; C.hp = 0; me.dead = true; G.cast = null;
  for (const e of enemies) { e.threat.delete('me'); if (e.threat.size === 0 && e.state === 'chase') e.state = 'return'; }
  G.auras = []; me.absorb = 0;
  C.buffs = C.buffs.filter(b => b.kind === 'flask'); recalc(); // flasks survive death, everything else is lost
  sfx('death'); emit('death');
}
export function releaseSpirit() {
  const me = G.me; me.dead = false;
  C.hp = Math.round(S.maxHp * 0.5); C.res = S.res === 'rage' ? 0 : 60;
  if (W.Z && W.Z.rift && G.riftRespawn) { G.riftRespawn(me); emit('msg', 'You return to the rift entrance. The clock loses five seconds.', 'warn'); emit('respawn'); return; }
  me.pos.set(spots.inn.x + 1.5, terrainHeight(spots.inn.x, spots.inn.z) + 0.1, spots.inn.z + 1.5);
  emit('msg', 'You return to town, shaken but alive.', 'quest'); emit('respawn');
}
const auraVal = k => G.auras.reduce((s, a) => s + (a[k] || 0), 0);
export function addAura(a) { G.auras = G.auras.filter(x => x.name !== a.name); G.auras.push(a); recalc(); emit('auras'); }

// ---------- abilities ----------
export function abilityDef(id) { return CLASSES[C.cls].abil.find(a => a.id === id); }
export function canUse(a, quiet) {
  const me = G.me;
  const fail = m => { if (!quiet) { emit('err', m); sfx('deny'); } return false; };
  if (me.dead) return fail('You are dead.');
  if (C.level < a.lvl) return fail(`Learned at level ${a.lvl}.`);
  if (a.talent && !hasUnlock(C.cls, C.talents, a.talent)) return fail('Learn the Army of the Damned talent first.');
  if ((a.summon || a.mass) && permMinions() >= minionCap(C.level)) return fail(`You already command ${minionCap(C.level)} minions, your limit at level ${C.level}.`);
  if (cds[a.id] > 0) return fail('That ability is not ready yet.');
  if (a.gcd !== 0 && gcd > 0) return false;
  if (G.cast) return false;
  const cost = a.cost || 0;
  if (cost > C.res) return fail(`Not enough ${RES[S.res].name.toLowerCase()}.`);
  if (a.finisher && (me.combo || 0) < 1) return fail('That requires combo points.');
  const needsEnemy = (a.coef || a.dot || a.charge || a.step || a.volley || a.finisher) && !a.aoe;
  if (needsEnemy) {
    const t = G.target;
    if (!t || t.kind !== 'enemy' || t.dead) return fail('You have no target.');
    const d = dist(t, me) - t.r;
    if (d > (a.range || 5)) return fail('Out of range.');
    if (a.minRange && d < a.minRange) return fail('Too close.');
  }
  if (a.friendly && G.target && G.target.kind === 'remote') {
    if (dist(G.target, me) > (a.range || 40)) return fail('Out of range.');
  }
  return true;
}
export function useAbility(id) {
  const a = abilityDef(id); if (!a) return;
  if (!canUse(a)) return;
  G.me.model.anim.emote = null; eatT = 0;
  const tgt = a.friendly ? (G.target && G.target.kind === 'remote' && !G.target.hostile ? G.target : G.me) : G.target;
  if (a.cast) {
    if (G.moving) { emit('err', 'You cannot cast while moving.'); sfx('deny'); return; }
    G.cast = { kind: 'spell', a, t: 0, max: a.cast * S.hasteMul, tgt, label: a.name };
    gcd = gcdMax = Math.max(0.75, 1 * S.hasteMul);
    if (S.res === 'focus' || C.cls === 'ranger') G.me.aim = 1;
    emit('cast');
    return;
  }
  execute(a, tgt);
  if (a.gcd !== 0) gcd = gcdMax = Math.max(0.75, 1 * S.hasteMul);
}
export function cancelCast(pushback) {
  if (!G.cast) return;
  if (pushback && G.cast.kind === 'spell') { G.cast.t = Math.max(0, G.cast.t - 0.3); return; }
  if (G.cast.kind !== 'spell' && pushback) { G.cast = null; emit('cast'); return; }
  if (!pushback) { G.cast = null; emit('cast'); }
}
const _f = new THREE.Vector3(), _t = new THREE.Vector3();
function handPos(out) { const m = G.me.model, h = m.arms[1].hand; h.getWorldPosition(out); return out; }
function execute(a, tgt) {
  const me = G.me, K = CLASSES[C.cls];
  C.res -= a.cost || 0;
  if (a.gen) gainRes(a.gen);
  if (a.cd) cds[a.id] = a.cd * S.cdMul;
  const t = tgt;
  if (t && t !== me && t.pos) me.yaw = Math.atan2(t.pos.x - me.pos.x, t.pos.z - me.pos.z);
  const fin = a.finisher ? (me.combo || 0) : 1;
  if (a.finisher) { me.combo = 0; }
  const strike = () => {
    if (!t || t.dead) return;
    if (a.coef && !a.aoe) {
      // some strikes land as several quick hits (Flurry of Blows); the total stays the ability's coefficient
      const n = a.hits || 1;
      for (let k = 0; k < n; k++) setTimeout(() => {
        if (t.dead) return;
        const [v, crit] = roll(powerOf(a.coef * fin / n, a.id));
        hitEnemy(t, v, crit, { threat: a.threat || 1 });
        if (a.drain) healSelf(v * a.drain, true);
        if (crit) sfx('crit'); else sfx('hit');
        if (n > 1) playAttack(me.model, k % 2 ? 3 : 4, 0.18);
      }, k * 140);
      if (a.splash) for (const o of enemies) if (o !== t && !o.dead && o.pos.distanceTo(t.pos) < a.splash) { const [v2, c2] = roll(powerOf(a.coef * 0.6 * S.aoe, a.id)); hitEnemy(o, v2, c2); if (a.drain) healSelf(v2 * a.drain, true); }
    }
    if (a.dot) addDot(t, a);
    if (a.slow) { t.slowT = a.slowDur; t.slowK = a.slow; }
    if (a.stun) t.stunT = a.stun;
    if (a.combo) { if (me.comboOn !== t) { me.comboOn = t; me.combo = 0; } me.combo = Math.min(5, me.combo + a.combo); }
  };
  // visuals per kind of ability
  if (a.bolt || a.arrow) {
    handPos(_f);
    if (a.arrow) { me.aim = 1; setTimeout(() => { me.aim = 0; }, 250); }
    else playAttack(me.model, 3, 0.35);
    const targets = [t];
    FX.shoot({ from: _f.clone(), to: t, arrow: !!a.arrow, col: a.bolt || [1, 1, 1], size: a.id === 'pyro' ? 0.32 : 0.16, trail: a.bolt, light: a.bolt ? new THREE.Color(a.bolt[0] / 4, a.bolt[1] / 4, a.bolt[2] / 4) : null, onHit: () => { strike(); if (a.bolt) { FX.burst(t.pos.x, t.pos.y + t.h * 0.6, t.pos.z, 18, a.bolt, { speed: 4, size: 0.18, grav: 1 }); } } });
    if (a.id === 'multi') for (const o of enemies) if (o !== t && !o.dead && o.pos.distanceTo(t.pos) < a.splash && targets.length < 5) { targets.push(o); FX.shoot({ from: _f.clone(), to: o, arrow: true, onHit: () => { const [v2, c2] = roll(powerOf(a.coef, a.id) * S.aoe); hitEnemy(o, v2, c2); } }); }
    sfx(a.arrow ? 'swing' : a.bolt[2] > 2 ? 'frost' : 'fire');
    if (a.id === 'multi') return; // its splash is handled above
    return;
  }
  if (a.charge && t) {
    const d = dist(t, me), dir = _t.set(t.pos.x - me.pos.x, 0, t.pos.z - me.pos.z).normalize();
    me.dash = { vx: dir.x * 38, vz: dir.z * 38, t: Math.max(0, (d - t.r - 1.2) / 38) };
    FX.dust(me.pos.x, me.pos.y, me.pos.z, 14);
    setTimeout(() => { if (!t.dead) { t.stunT = a.stun; aggro(t); if (a.chargeCoef) { const [v, crit] = roll(powerOf(a.chargeCoef, a.id)); hitEnemy(t, v, crit, { threat: 2, noRage: true }); } else hitEnemy(t, 1, false, { threat: 6, noRage: true }); playAttack(me.model, a.chargeCoef ? 0 : 3, 0.4); sfx('heavy'); } }, me.dash.t * 1000 + 30);
    return;
  }
  if (a.step && t) {
    const bx = t.pos.x - Math.sin(t.yaw) * (t.r + 0.8), bz = t.pos.z - Math.cos(t.yaw) * (t.r + 0.8);
    FX.burst(me.pos.x, me.pos.y + 1, me.pos.z, 20, [0.6, 0.3, 1.2], { speed: 3, size: 0.3, grav: -1 });
    me.pos.set(bx, terrainHeight(bx, bz), bz); me.yaw = t.yaw;
    FX.burst(bx, me.pos.y + 1, bz, 20, [0.6, 0.3, 1.2], { speed: 3, size: 0.3, grav: -1 });
    return;
  }
  if (a.blink) {
    const yaw = me.yaw, p = { x: me.pos.x + Math.sin(yaw) * a.blink, z: me.pos.z + Math.cos(yaw) * a.blink };
    FX.burst(me.pos.x, me.pos.y + 1, me.pos.z, 26, [1.6, 1.2, 4], { speed: 4, size: 0.25 });
    collide(p, 0.4); me.pos.set(p.x, terrainHeight(p.x, p.z), p.z); me.vy = 0;
    FX.burst(me.pos.x, me.pos.y + 1, me.pos.z, 26, [1.6, 1.2, 4], { speed: 4, size: 0.25 }); sfx('zap');
    return;
  }
  if (a.leap) { me.dash = { vx: Math.sin(me.yaw) * a.leap * 2.2, vz: Math.cos(me.yaw) * a.leap * 2.2, t: 0.45 }; me.vy = 7; FX.dust(me.pos.x, me.pos.y, me.pos.z, 12); sfx('jump'); return; }
  if (a.self) { addAura({ name: a.self.name, t: a.self.dur, max: a.self.dur, dr: a.self.dr || 0, dodge: a.self.dodge || 0, icon: a.icon, col: K.col }); FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, 2.5, 0.6, [1.5, 1.5, 2.5]); sfx('heal'); return; }
  if (a.selfHeal) { healSelf(S.maxHp * a.selfHeal * S.healMul); FX.healFx(me.pos.x, me.pos.y, me.pos.z); sfx('heal'); return; }
  if (a.heal || a.hot || a.absorb) {
    const T = t || me;
    playAttack(me.model, 3, 0.35);
    if (a.heal) { const [v, crit] = roll(powerOf(a.heal, a.id), true); healTarget(T, v, crit); }
    if (a.hot) { const tot = powerOf(a.hot.coef, a.id) * S.healMul * S.dot; if (T === me) addHot(a.hot.name, tot, a.hot.dur); else G.net?.heal(T.pid, Math.round(tot * 0.5)); }
    if (a.absorb) { const v = Math.round(powerOf(a.absorb, a.id) * S.absorb); if (T === me) { me.absorb = v; addAura({ name: 'Ward of Light', t: 15, max: 15, icon: 'shield', col: '#f2e7b0', absorbAura: 1 }); } else G.net?.heal(T.pid, 0, v); }
    FX.healFx(T.pos.x, T.pos.y, T.pos.z, a.absorb ? [2.6, 2.4, 1] : [1.6, 2.6, 0.8]); sfx('heal');
    return;
  }
  if (a.partyHeal) {
    const [v, crit] = roll(powerOf(a.partyHeal, a.id), true);
    healTarget(me, v, crit);
    for (const r of G.remotes.values()) if (r.party && dist(r, me) < a.aoe) healTarget(r, v, crit);
    FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, a.aoe, 0.8, [2.4, 2.2, 1]); sfx('heal');
    return;
  }
  if (a.volley && t) {
    const cx = t.pos.x, cz = t.pos.z, per = powerOf(a.volley.coef, a.id) / (a.volley.dur * 2);
    const vc = a.volley.col || [1.5, 1.4, 1];
    FX.ring(cx, terrainHeight(cx, cz), cz, a.volley.r, a.volley.r, a.volley.dur, a.volley.col || [1, 1.6, 0.6], { hold: true, alpha: 0.6 });
    for (let k = 1; k <= a.volley.dur * 2; k++) setTimeout(() => {
      if (a.volley.col) for (let j = 0; j < 10; j++) FX.nrm(cx + rr(-a.volley.r, a.volley.r), terrainHeight(cx, cz) + 0.3, cz + rr(-a.volley.r, a.volley.r), rr(-0.3, 0.3), rr(0.4, 1), rr(-0.3, 0.3), 1.6, 0.6, 1.8, vc[0] * 0.3, vc[1] * 0.3, vc[2] * 0.3, 0.5, -0.1, 0.5);
      else for (let j = 0; j < 6; j++) FX.add(cx + rr(-a.volley.r, a.volley.r), terrainHeight(cx, cz) + 8, cz + rr(-a.volley.r, a.volley.r), 0, -30, 0, 0.3, 0.12, 0.05, vc[0], vc[1], vc[2], 1, 0, 0);
      for (const o of enemies) if (!o.dead && Math.hypot(o.pos.x - cx, o.pos.z - cz) < a.volley.r) { const [v, c] = roll(per * S.aoe); hitEnemy(o, v, c, { dot: true }); }
    }, k * 500);
    sfx('swing');
    return;
  }
  if (a.aoe) {
    playAttack(me.model, a.id === 'fan' ? 0 : 3, 0.4);
    const col = a.id === 'clap' ? [2.4, 2, 1.2] : a.id === 'nova' && C.cls === 'arcanist' ? [1, 2.4, 4] : a.id === 'nova' ? [3, 2.6, 1] : [2, 2, 2];
    FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, a.aoe, 0.5, col);
    FX.burst(me.pos.x, me.pos.y + 0.5, me.pos.z, 40, col, { speed: a.aoe * 1.5, flat: true, size: 0.2, grav: 0 });
    for (const o of enemies) if (!o.dead && dist(o, me) < a.aoe + o.r) {
      if (a.coef) { const [v, crit] = roll(powerOf(a.coef, a.id) * S.aoe); hitEnemy(o, v, crit, { threat: a.threat || 1 }); }
      if (a.slow) { o.slowT = a.slowDur; o.slowK = a.slow; }
      if (a.root) o.rootT = a.root;
      if (a.combo && G.target === o) { if (me.comboOn !== o) { me.comboOn = o; me.combo = 0; } me.combo = Math.min(5, me.combo + 1); }
    }
    sfx(a.id === 'nova' && C.cls === 'arcanist' ? 'frost' : 'slam');
    return;
  }
  if (a.summon) { spawnMinion(a.summon); saveMinions(); sfx('heal'); return; }
  if (a.mass) { const n = minionCap(C.level) - permMinions(); for (let i = 0; i < n; i++) spawnMinion(MINION_KEYS[(i + minions.length) % MINION_KEYS.length]); saveMinions(); sfx('roar'); FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, 8, 0.9, [1.4, 0.6, 2.6]); return; }
  if (a.army) { for (let i = 0; i < a.army; i++) spawnMinion(MINION_KEYS[i % MINION_KEYS.length], 30); sfx('roar'); G.shake = 0.4; FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, 12, 1.2, [2.6, 0.6, 0.8]); emit('msg', 'The Army of the Damned answers your call!', 'quest'); return; }
  if (a.swarm) { for (let i = 0; i < a.swarm.n; i++) spawnMinion(a.swarm.kind, a.swarm.dur); sfx('growl'); FX.ring(me.pos.x, me.pos.y, me.pos.z, 0.5, 5, 0.7, [0.6, 2, 0.4]); return; }
  if (a.pact) { for (const m of minions) { m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.4 * (1 + abilMod(a.id))); FX.healFx(m.pos.x, m.pos.y, m.pos.z, [1.6, 0.6, 2.6]); } healSelf(S.maxHp * 0.1); sfx('heal'); return; }
  // plain melee strike (fist fighters punch, alternating hands)
  playAttack(me.model, K.fists ? (Math.random() < 0.5 ? 3 : 4) : a.id === 'slam' ? 3 : 0, 0.4);
  sfx('swing');
  setTimeout(strike, 180);
}
export function healTarget(T, v, crit) {
  if (T === G.me) healSelf(v);
  else { G.net?.heal(T.pid, v); FX.floatText((crit ? '+' + v + '!' : '+' + v), T.pos.x, T.pos.y + T.h + 0.2, T.pos.z, 'heal'); }
  if (C.cls === 'mender') for (const e of enemies) if (e.threat.has('me')) e.threat.set('me', e.threat.get('me') + v * 0.3);
}
function addDot(e, a) {
  const tot = powerOf(a.dot.coef, a.id) * S.dot, ticks = a.dot.dur;
  e.auras = e.auras.filter(x => x.name !== a.dot.name);
  e.auras.push({ name: a.dot.name, t: a.dot.dur, tick: 1, per: tot / ticks, blast: a.dot.blast ? powerOf(a.dot.blast, a.id) : 0, col: a.bolt || [0.6, 2.4, 0.4] });
}
function addHot(name, tot, dur) { G.auras = G.auras.filter(x => x.name !== name); G.auras.push({ name, t: dur, max: dur, tick: 1, hot: tot / dur, icon: 'leaf', col: '#7ae08a' }); emit('auras'); }

// ---------- consumables ----------
export function useConsumable(id) {
  const c = CONSUM[id]; if (!c || countCon(id) <= 0) return;
  const me = G.me; if (me.dead) return;
  if (c.kind === 'potion') {
    if (potionCd > 0) { emit('err', 'Potions are on cooldown.'); return; }
    potionCd = 60;
    if (c.heal) healSelf(S.maxHp * c.heal);
    if (c.mana) gainRes(RES[S.res].max * c.mana);
    FX.healFx(me.pos.x, me.pos.y, me.pos.z, c.heal ? [3, 0.8, 0.6] : [0.8, 1.2, 3]);
  } else if (c.kind === 'regen' || c.kind === 'food') {
    if (inCombat()) { emit('err', 'You cannot eat in combat.'); return; }
    if (c.kind === 'regen') { eatT = 12; me.model.anim.emote = 'sit'; me.model.anim.emoteT = 0; }
    else { addBuff(id, c.buff, c.dur, { name: 'Well Fed', kind: 'food', icon: 'food', col: c.col }); eatT = 6; me.model.anim.emote = 'sit'; }
  } else {
    addBuff(id, c.buff, c.dur, { name: c.name, kind: c.kind, icon: c.icon, col: c.col });
    FX.healFx(me.pos.x, me.pos.y, me.pos.z, [2.4, 1.6, 3]);
  }
  useConFromBag(id, 1); sfx('heal'); emit('auras');
}

// ---------- gathering and interaction casts ----------
export function startGather(n) {
  const me = G.me;
  if (G.cast || me.dead) return;
  if (inCombat() && n.kind !== 'crate') { emit('err', 'You are in combat.'); return; }
  const need = { ore: 'mining', herb: 'herbalism', fish: 'fishing', skin: 'skinning' }[n.kind];
  if (need && !C.profs[need]) { emit('err', `Requires ${PROFS[need].name}. Visit the profession trainer.`); sfx('deny'); return; }
  if (n.kind === 'crate' && !Object.keys(C.quests).some(k => { const q = C.quests[k]; return q.s === 'active' && k.endsWith(':q3'); })) { emit('err', 'You have no use for this right now.'); return; }
  const time = n.kind === 'fish' ? 4 : n.kind === 'crate' ? 1.5 : 2.2;
  G.cast = { kind: 'gather', node: n, t: 0, max: time, label: { ore: 'Mining', herb: 'Herb Gathering', fish: 'Fishing', crate: 'Opening', skin: 'Skinning' }[n.kind] };
  me.model.anim.emote = null;
  emit('cast');
}
function finishGather(n) {
  const me = G.me;
  if (n.kind === 'skin') {
    const e = n.e; e.skinnable = false; e.skinned = true;
    addMat('hide1', ri(1, 3)); if (Math.random() < 0.5) addMat('meat1', 1);
    skillUp('skinning', 20 + e.level * 5 - C.profs.skinning.skill);
    emit('msg', 'You skin the beast.'); sfx('chop'); emit('loot', e);
    return;
  }
  if (!n.alive) return;
  if (n.kind === 'crate') { questProgress('gather', 'crate'); setNode(n, false); sfx('chest'); return; }
  const prof = { ore: 'mining', herb: 'herbalism', fish: 'fishing' }[n.kind];
  const sk = C.profs[prof].skill;
  if (n.kind === 'ore') { addMat('ore1', ri(2, 4)); if (Math.random() < 0.25) addMat('stone1', ri(1, 2)); if (Math.random() < 0.12) addMat('gem1', 1); sfx('mine'); FX.sparks(n.x, n.y + 0.6, n.z); }
  if (n.kind === 'herb') { addMat(n.mat, ri(1, 3)); sfx('pickup'); }
  if (n.kind === 'fish') { addMat('fish1', ri(1, 2)); sfx('splash'); FX.burst(n.x, WATER + 0.2, n.z, 20, [0.8, 0.9, 1], { normal: true, speed: 3, grav: 9, size: 0.15 }); if (Math.random() < 0.6) return skillUp(prof, 60 - sk); }
  emit('msg', `You gather ${MATS[n.kind === 'ore' ? 'ore1' : n.kind === 'herb' ? n.mat : 'fish1'].name}.`);
  skillUp(prof, 60 - sk);
  setNode(n, false);
  void me;
}

// ---------- per-frame combat ----------
let tickAcc = 0;
export function updateCombat(dt) {
  const me = G.me; if (!me) return;
  gcd = Math.max(0, gcd - dt); potionCd = Math.max(0, potionCd - dt);
  for (const k in cds) if (cds[k] > 0) cds[k] = Math.max(0, cds[k] - dt);
  if (combatT > 0) { combatT -= dt; if (combatT <= 0) emit('combat', false); }
  const fighting = enemies.some(e => e.threat.has('me') && !e.dead);
  if (fighting) { if (combatT <= 0) emit('combat', true); combatT = Math.max(combatT, 1); }
  // casting
  const c = G.cast;
  if (c) {
    if (G.moving && c.kind !== 'eat') { G.cast = null; emit('cast'); emit('err', 'Interrupted.'); }
    else {
      c.t += dt;
      if (c.kind === 'spell') { const h = handPos(_f); FX.swirl(h.x, h.y, h.z, c.a.bolt || [2.4, 2.2, 1], 1); }
      if (c.t >= c.max) {
        G.cast = null; emit('cast');
        if (c.kind === 'spell') {
          const a = c.a, t = c.tgt;
          const needT = a.coef || a.dot || a.volley;
          if (!needT || a.friendly || (t && !t.dead && dist(t, me) - t.r <= (a.range || 5) + 3)) execute(a, t);
          else emit('err', 'Your target is gone.');
          me.aim = 0;
        } else if (c.kind === 'gather') finishGather(c.node);
        else if (c.kind === 'craft') c.done();
      }
    }
  }
  // resources
  const R = RES[S.res];
  if (S.res === 'rage') { if (!fighting) C.res = Math.max(0, C.res - 2 * dt); }
  else C.res = Math.min(R.max, C.res + R.regen * S.regenMul * dt * (S.res === 'mana' && !fighting ? 2.5 : 1));
  // health regeneration and eating
  if (!me.dead) {
    if (eatT > 0) { eatT -= dt; if (!fighting) { C.hp = Math.min(S.maxHp, C.hp + S.maxHp * 0.08 * dt); if (S.res === 'mana') C.res = Math.min(100, C.res + 8 * dt); } if (eatT <= 0 && me.model.anim.emote === 'sit') me.model.anim.emote = null; }
    else if (!fighting && combatT <= 0) C.hp = Math.min(S.maxHp, C.hp + S.maxHp * 0.015 * dt);
  }
  // auras on the player
  for (let i = G.auras.length - 1; i >= 0; i--) {
    const a = G.auras[i]; a.t -= dt;
    if (a.hot) { a.acc = (a.acc || 0) + dt; if (a.acc >= 1) { a.acc -= 1; healSelf(a.hot); } }
    if (a.absorbAura && me.absorb <= 0) a.t = 0;
    if (a.t <= 0) { G.auras.splice(i, 1); if (a.absorbAura) me.absorb = 0; recalc(); emit('auras'); }
  }
  // auto attack
  const t = G.target;
  swingT -= dt;
  if (G.autoAttack && t && t.kind === 'enemy' && !t.dead && !me.dead && !G.cast) {
    const K = CLASSES[C.cls], d = dist(t, me) - t.r;
    const ranged = K.auto === 'ranged';
    if ((ranged ? d <= 38 : d <= 2.6) && swingT <= 0 && (!G.moving || !ranged)) {
      swingT = S.wspeed * S.hasteMul;
      const [v, crit] = roll(S.power * 0.6 * S.wspeed / 2.4);
      me.yaw = Math.atan2(t.pos.x - me.pos.x, t.pos.z - me.pos.z);
      if (ranged) { handPos(_f); me.aim = 1; setTimeout(() => { me.aim = 0; }, 200); FX.shoot({ from: _f.clone(), to: t, arrow: true, onHit: () => hitEnemy(t, v, crit, { auto: true }) }); sfx('swing'); }
      else { playAttack(me.model, K.fists ? (Math.random() < 0.5 ? 3 : 4) : Math.random() < 0.5 || !C.equip.off || C.equip.off.type === 'shield' || C.equip.off.type === 'tome' ? 0 : 2, Math.min(0.45, S.wspeed * 0.3)); sfx('swing'); setTimeout(() => { if (!t.dead) { hitEnemy(t, v, crit, { auto: true }); sfx(crit ? 'crit' : 'hit'); } }, 160); }
    }
  }
  if (t && t.dead && !lootLeft(t) && !t.skinnable) { setTarget(null); G.autoAttack = false; }
  // dots on enemies: tick once a second
  tickAcc += dt;
  const tick = tickAcc >= 1; if (tick) tickAcc -= 1;
  for (const e of enemies) {
    if (e.dead) continue;
    for (let i = e.auras.length - 1; i >= 0; i--) {
      const a = e.auras[i]; a.t -= dt;
      if (tick) { const [v, crit] = roll(a.per); hitEnemy(e, v, crit, { dot: true }); FX.burst(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z, 6, a.col, { speed: 1.5, size: 0.15, grav: -1 }); if (e.dead) break; }
      if (a.t <= 0) {
        e.auras.splice(i, 1);
        if (a.blast) { FX.burst(e.pos.x, e.pos.y + 1, e.pos.z, 40, [4, 1.6, 0.3], { speed: 6, size: 0.3 }); FX.flash(0xff7020, 20, 12, e.pos.x, e.pos.y + 1, e.pos.z, 0.4); sfx('boom'); for (const o of enemies) if (!o.dead && o.pos.distanceTo(e.pos) < 6) { const [v, c] = roll(a.blast * S.aoe); hitEnemy(o, v, c); } }
      }
    }
  }
  updateMinions(dt);
  // dashing (charge, leap)
  if (me.dash) { const d = me.dash; const k = Math.min(dt, d.t); const p = { x: me.pos.x + d.vx * k, z: me.pos.z + d.vz * k }; collide(p, 0.4); me.pos.x = p.x; me.pos.z = p.z; d.t -= dt; if (d.t <= 0) me.dash = null; }
}

// ---------- enemy AI ----------
const _d = new THREE.Vector3();
function pickTarget(e) {
  let best = null, bv = -1;
  for (const [who, v] of e.threat) {
    if (minionMap.has(who)) { if (v > bv) { bv = v; best = who; } continue; }
    if (who[0] === 'g' && guards.has(who)) { if (v > bv) { bv = v; best = who; } continue; }
    if (who === 'me') { if (G.me.dead) continue; } else { const r = G.remotes.get(who); if (!r || r.dead || r.zone !== (G.zoneKey || W.zone)) { e.threat.delete(who); continue; } }
    if (v > bv) { bv = v; best = who; }
  }
  if (!best) return null;
  return best === 'me' ? G.me : minionMap.get(best) || guards.get(best) || G.remotes.get(best);
}
export function updateEnemies(dt, cam) {
  const me = G.me;
  for (const e of enemies) {
    const P = e.model;
    if (e.dead) {
      e.respawn -= dt;
      if (e.respawn <= 0 && (e.forceRespawn || P.root.position.distanceTo(me.pos) > 30)) { // respawn out of sight
        e.forceRespawn = false;
        e.dead = false; e.hp = e.maxHp; e.state = 'idle'; e.loot = null; e.coin = 0; e.tagged = false; e.skinnable = false; e.skinned = false; e.mech = 0; e.adds = false;
        e.pos.copy(e.home); P.root.visible = true; e.auras = [];
        if (G.target === e) setTarget(null);
      }
      if (e.respawn < -1e9) P.root.visible = false;
      animateCreature(P, { dead: true }, dt);
      continue;
    }
    const dme = dist(e, me);
    if (dme > 160) { P.root.visible = false; continue; }
    P.root.visible = true;
    e.stunT = Math.max(0, e.stunT - dt); e.rootT = Math.max(0, e.rootT - dt); e.slowT = Math.max(0, e.slowT - dt);
    let spd = 0;
    if (e.state === 'idle') {
      // aggro on sight; much lower level hostiles leave you alone
      const rad = e.aggroR || clamp(10 + (e.level - C.level) * 1.2, 4, 20) * (e.boss ? 1.4 : 1);
      if (!me.dead && dme < rad && Math.abs(me.pos.y - e.pos.y) < 8 && !G.stealth) { aggro(e); e.threat.set('me', 1); sfx(e.def.kind === 'quad' ? 'growl' : 'growl'); }
      else {
        e.wander -= dt;
        if (e.wander <= 0) { e.wander = rr(4, 12); const a = rr(0, 6.28), d = rr(0, 6); e.wanderTo = e.camp >= 0 ? { x: e.home.x + Math.cos(a) * d, z: e.home.z + Math.sin(a) * d } : { x: e.pos.x + Math.cos(a) * 8, z: e.pos.z + Math.sin(a) * 8 }; }
        if (e.wanderTo) { const dx = e.wanderTo.x - e.pos.x, dz = e.wanderTo.z - e.pos.z, d = Math.hypot(dx, dz); if (d > 0.5 && !inWater(e.wanderTo.x, e.wanderTo.z)) { spd = 1.6; e.yaw = turn(e.yaw, Math.atan2(dx, dz), dt * 4); move(e, spd, dt); } else e.wanderTo = null; }
      }
    } else if (e.state === 'chase') {
      const tgt = pickTarget(e);
      const leash = e.pos.distanceTo(e.home) > (e.boss ? 40 : 55);
      if (!tgt || leash) { e.state = 'return'; e.threat.clear(); }
      else {
        const dx = tgt.pos.x - e.pos.x, dz = tgt.pos.z - e.pos.z, d = Math.hypot(dx, dz);
        const ranged = e.casterSpell || e.archer;
        const reach = ranged ? 20 : e.r + (tgt.r || 0.4) + 1.3;
        if (!e.stunT) e.yaw = turn(e.yaw, Math.atan2(dx, dz), dt * 8);
        if (d > reach && !e.stunT && !e.rootT && !e.castT) { spd = (e.def.speed || 6) * (e.slowT ? 1 - e.slowK : 1) * (e.boss ? 0.85 : 1); move(e, spd, dt); }
        else if (!e.stunT) {
          e.swingT -= dt;
          if (e.castT > 0) {
            e.castT -= dt;
            if (e.castT <= 0) { const col = e.casterSpell; _d.set(e.pos.x, e.pos.y + e.h * 0.8, e.pos.z); FX.shoot({ from: _d.clone(), to: tgt, col, trail: col, size: 0.2, onHit: () => { if (tgt === me) damagePlayer(e.dmg * 1.4, e, true); else if (tgt.kind === 'minion') damageMinion(tgt, e.dmg * 1.4); } }); }
          } else if (e.swingT <= 0) {
            e.swingT = e.boss ? 1.6 : 2.0;
            if (e.casterSpell && d > 4) { e.castT = 1.6; playAttack(P, 3, 1.6); }
            else if (e.archer) { _d.set(e.pos.x, e.pos.y + e.h * 0.7, e.pos.z); FX.shoot({ from: _d.clone(), to: tgt, arrow: true, onHit: () => { if (tgt === me) damagePlayer(e.dmg, e); else if (tgt.kind === 'minion') damageMinion(tgt, e.dmg); } }); playAttack(P, 0, 0.4); }
            else { playAttack(P, 0, 0.5); setTimeout(() => { if (e.dead) return; if (tgt === me && dist(e, me) < reach + 1.5) damagePlayer(e.dmg, e); else if (tgt.kind === 'minion' && dist(e, tgt) < reach + 1.5) damageMinion(tgt, e.dmg); }, 250); }
          }
        }
        if (e.boss) bossMechanics(e, tgt, dt);
      }
    } else if (e.state === 'return') {
      const dx = e.home.x - e.pos.x, dz = e.home.z - e.pos.z, d = Math.hypot(dx, dz);
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3 * dt); e.auras = [];
      if (d < 1) { e.state = 'idle'; e.hp = e.maxHp; e.tagged = false; }
      else { e.yaw = turn(e.yaw, Math.atan2(dx, dz), dt * 8); spd = (e.def.speed || 6) * 1.3; move(e, spd, dt); }
    }
    P.root.rotation.y = e.yaw;
    e.pos.y = e.def.kind === 'wisp' ? terrainHeight(e.pos.x, e.pos.z) : Math.max(terrainHeight(e.pos.x, e.pos.z), WATER - 1.2);
    animateCreature(P, { spd, dead: false, combat: e.state === 'chase' }, dt);
  }
  void cam;
}
function bossMechanics(e, tgt, dt) {
  e.mechT -= dt;
  if (e.mechT <= 0) {
    e.mechT = e.hp < e.maxHp * 0.3 ? 6 : 9;
    // telegraphed slam: get out of the red circle
    const x = tgt.pos.x, z = tgt.pos.z, r = 6;
    FX.telegraph(x, z, r, 2.4);
    emit('msg', `${e.name} prepares to slam the ground!`, 'warn');
    setTimeout(() => {
      if (e.dead) return;
      FX.burst(x, terrainHeight(x, z) + 0.3, z, 60, [3, 1.4, 0.5], { speed: 9, flat: true, size: 0.4 }); FX.flash(0xff6020, 40, 20, x, terrainHeight(x, z) + 1, z, 0.5); sfx('slam'); G.shake = 0.6;
      if (!G.me.dead && Math.hypot(G.me.pos.x - x, G.me.pos.z - z) < r) damagePlayer(e.dmg * 3.2, e, true);
    }, 2400);
  }
  if (!e.adds && e.hp < e.maxHp * 0.5) {
    e.adds = true; emit('msg', `${e.name} calls for aid!`, 'warn');
    const Z = ZONES[W.zone];
    for (let k = 0; k < 2; k++) { const a = rr(0, 6.28), ax = e.pos.x + Math.cos(a) * 6, az = e.pos.z + Math.sin(a) * 6;
      // in a rift the helpers are rift monsters, and only the game running the rift summons them
      if (e.rift) { if (G.rift && G.rift.leader) continue; const ra = spawnRiftEnemy(`${e.id}-a${k}${Date.now() % 100000}`, Z.foes[4], ax, az, {}, G.rift ? G.rift.gr : 1); if (ra) { ra.state = 'chase'; ra.threat.set('me', 1); } continue; }
      const add = makeEnemy(9000 + Math.floor(Math.random() * 999), Z.foes[4], 10, ax, az, { camp: -2 }); add.state = 'chase'; add.threat.set('me', 1); add.respawn = -1e10; add.noRespawn = true; }
  }
}
function turn(a, b, k) { const d = wrapAngle(b - a); return a + clamp(d, -k, k); }
function move(e, spd, dt) {
  const p = { x: e.pos.x + Math.sin(e.yaw) * spd * dt, z: e.pos.z + Math.cos(e.yaw) * spd * dt };
  collide(p, e.r * 0.7);
  if (!inWater(p.x, p.z) || e.def.kind === 'wisp') { e.pos.x = p.x; e.pos.z = p.z; }
}
// enemies spawned as adds never come back
on('kill', e => { if (e.noRespawn) setTimeout(() => { const i = enemies.indexOf(e); if (i >= 0 && !lootLeft(e)) { scene.remove(e.model.root); enemies.splice(i, 1); } }, 60000); });

// ---------- NPCs ----------
export function updateNPCs(dt) {
  for (const n of npcs) {
    if (n.role === 'guard') { updateGuard(n, dt); continue; }
    const me = G.me;
    const d = me ? dist(n, me) : 99;
    if (d < 7 && me) n.yaw = turn(n.yaw, Math.atan2(me.pos.x - n.pos.x, me.pos.z - n.pos.z), dt * 3);
    n.model.root.rotation.y = n.yaw;
    n.idle -= dt; if (n.idle < 0) { n.idle = rr(8, 20); if (d < 12 && Math.random() < 0.5) { n.model.anim.emote = 'wave'; n.model.anim.emoteT = 0; } }
    animateCharacter(n.model, { spd: 0 }, dt);
  }
}
export { dist };

// ---------- the summoner's minions ----------
// Damage is shared out: each minion hits for power * 0.25 / sqrt(minions), so 20 minions are about 4.5 times
// the damage of one, which keeps a full host in line with the other classes' talents and gear.
export const minions = []; G.minions = minions;
const minionMap = new Map();
let mid = 0;
export const permMinions = () => minions.filter(m => !m.temp).length;
function minionHit(m) { return S.power * 0.25 / Math.sqrt(Math.max(1, minions.length)) * m.def.dmg * 1.6 * S.mdmg; }
export function spawnMinion(type, temp = 0, quiet = false) {
  const def = MINIONS[type]; if (!def || !G.me) return null; void ALL_MINION_KEYS;
  const P = buildCreature({ ...def });
  const me = G.me, a = Math.random() * 6.28, d = 1.5 + Math.random() * 2;
  const x = me.pos.x + Math.cos(a) * d, z = me.pos.z + Math.sin(a) * d, y = terrainHeight(x, z);
  P.root.position.set(x, y, z); scene.add(P.root);
  const m = { kind: 'minion', key: 'm' + (++mid), type, def, name: def.name, model: P, pos: P.root.position, yaw: me.yaw, h: (P.h || 1.8) * (def.kind === 'humanoid' ? def.size : 1), r: 0.45 * def.size, swingT: Math.random(), tgt: null, temp, slot: 0 };
  m.maxHp = Math.round(S.maxHp * 0.35 * def.hp * S.mhp); m.hp = m.maxHp;
  P.root.traverse(o => { o.userData.ent = m; });
  minions.push(m); minionMap.set(m.key, m); minions.forEach((o, i) => o.slot = i);
  if (!quiet) { FX.burst(x, y + 0.8, z, 30, temp ? [2.6, 0.6, 0.6] : [1.4, 0.6, 2.6], { speed: 3, size: 0.25, grav: -1 }); FX.ring(x, y, z, 0.2, 1.6, 0.5, [1.4, 0.6, 2.6]); }
  return m;
}
function removeMinion(m, fx) {
  const i = minions.indexOf(m); if (i < 0) return;
  minions.splice(i, 1); minionMap.delete(m.key); scene.remove(m.model.root);
  for (const e of enemies) e.threat.delete(m.key);
  minions.forEach((o, k) => o.slot = k);
  if (fx) FX.burst(m.pos.x, m.pos.y + 0.8, m.pos.z, 24, [0.8, 0.4, 1.4], { speed: 3, size: 0.3, grav: -1, normal: true });
}
export function dismissMinions() { for (const m of [...minions]) removeMinion(m); }
export function saveMinions() { if (C) C.minions = minions.filter(m => !m.temp).map(m => m.type); }
export function restoreMinions() { dismissMinions(); if (!C || C.cls !== 'summoner') return; for (const t of (C.minions || []).slice(0, minionCap(C.level))) spawnMinion(t, 0, true); }
function damageMinion(m, v) {
  if (!minionMap.has(m.key)) return;
  v = Math.round(v * (m.def.taunt ? 0.6 : 0.85));
  m.hp -= v; FX.floatText('-' + v, m.pos.x, m.pos.y + m.h, m.pos.z, 'dot');
  if (m.hp <= 0) { removeMinion(m, true); if (!m.temp) { saveMinions(); emit('msg', `Your ${m.name} has fallen.`, 'warn'); } }
}
function minionTarget(m) {
  const me = G.me, t = G.target;
  if (t && t.kind === 'enemy' && !t.dead && (G.autoAttack || inCombat()) && dist(t, me) < 45) return t;
  let best = null, bd = 30;
  for (const e of enemies) { if (e.dead) continue; let mine = e.threat.has('me'); if (!mine) for (const k of e.threat.keys()) if (minionMap.has(k)) { mine = true; break; } if (!mine) continue; const d = dist(e, me); if (d < bd) { bd = d; best = e; } }
  return best;
}
function updateMinions(dt) {
  if (!minions.length) return;
  const me = G.me, n = minions.length;
  for (const m of [...minions]) {
    if (m.temp) { m.temp -= dt; if (m.temp <= 0) { removeMinion(m, true); continue; } }
    const def = m.def, P = m.model;
    let spd = 0, t = me.dead ? null : minionTarget(m);
    if (t) {
      const dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z, d = Math.hypot(dx, dz);
      const reach = def.range ? def.range - 2 : t.r + m.r + 0.9;
      m.yaw = turn(m.yaw, Math.atan2(dx, dz), dt * 10);
      if (d > reach) { spd = def.speed; move(m, spd, dt); }
      else {
        m.swingT -= dt;
        if (m.swingT <= 0) {
          m.swingT = 1.6 * S.hasteMul * (0.9 + Math.random() * 0.2);
          const [v, crit] = roll(minionHit(m));
          const land = () => {
            if (t.dead) return;
            hitEnemy(t, v, crit, { threat: 0.15, noRage: true, dot: false });
            t.threat.set(m.key, (t.threat.get(m.key) || 0) + v * (def.taunt ? 5 : 1.3));
            if (def.slow) { t.slowT = 2; t.slowK = 0.3; }
            if (def.poison && !t.auras.some(a => a.name === 'Void Venom')) t.auras.push({ name: 'Void Venom', t: 5, tick: 1, per: v * 0.2, blast: 0, col: [0.9, 0.3, 1.6] });
          };
          if (def.range) { _d.set(m.pos.x, m.pos.y + m.h * 0.7, m.pos.z); FX.shoot({ from: _d.clone(), to: t, arrow: !!def.arrow, col: def.bolt || [1, 1, 1], trail: def.bolt, size: 0.13, onHit: land }); playAttack(P, 3, 0.4); }
          else { playAttack(P, 0, 0.4); setTimeout(land, 180); }
        }
      }
    } else {
      // follow in rings behind the summoner
      const k = Math.floor(m.slot / 8), j = m.slot % 8, per = Math.min(8, n - k * 8);
      const ang = me.yaw + Math.PI + (j - (per - 1) / 2) * 0.42, rad = 2.6 + k * 1.9;
      const tx = me.pos.x + Math.sin(ang) * rad, tz = me.pos.z + Math.cos(ang) * rad;
      const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
      if (d > 45) { m.pos.x = tx; m.pos.z = tz; }
      else if (d > 0.6) { spd = Math.min(def.speed * (d > 8 ? 1.6 : 1), Math.max(S.speed * 1.15, d * 3)); m.yaw = turn(m.yaw, Math.atan2(dx, dz), dt * 8); move(m, spd, dt); }
      else m.yaw = turn(m.yaw, me.yaw, dt * 4);
    }
    m.pos.y = terrainHeight(m.pos.x, m.pos.z);
    P.root.rotation.y = m.yaw;
    animateCreature(P, { spd, combat: !!t, aiming: def.archer && t ? 1 : 0 }, dt);
  }
}
