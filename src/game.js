// The hero: stats, levels, items, bags, quests and saves
import { G, emit, clamp, pick, ri, rr } from './util.js';
import { CLASSES, RACES, ZONES, CREATURES, QUAL, SLOTS, SLOT_M, ARMOR_M, WEAPONS, PIECE, PREFIX, SUFFIX, MATS, CONSUM, PROFS, MAX_LEVEL, scale, xpNeed, mobXp, PARAGON_MAX, PARAGON_CATS, paragonNeed, paragonPointsIn } from './data.js';
import { treeMods, addMods, pointsAt, passivePointsAt, talentTree, PASSIVE_VERSION } from './trees.js';

export let C = null;       // the playing character's saved state
export const S = {};       // derived stats
export const BAG_SIZE = 30;
let uidN = Date.now() % 1e6;
const uid = () => (++uidN).toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- items ----------
const ARMOR_ORDER = ['cloth', 'leather', 'mail', 'plate'];
export const canWearType = (cls, type) => {
  if (type === 'jewel') return true;
  if (WEAPONS[type]) { const K = CLASSES[cls]; return K.weapons.includes(type) || K.off.includes(type); }
  return ARMOR_ORDER.indexOf(type) <= ARMOR_ORDER.indexOf(CLASSES[cls].armor);
};
const ARMOR_COLS = {
  plate: ['#b8bcc4', '#8a8f9a', '#c8a870', '#9aa8b8', '#7a6a5a', '#c0c8d8'], mail: ['#8a9098', '#6a7078', '#a08a5a', '#5a7a6a', '#7a6a8a'],
  leather: ['#6a4a2a', '#4a3020', '#7a5a3a', '#3a3a2a', '#5a2a1a', '#2a2a30'], cloth: ['#5a3a7a', '#2a4a8a', '#8a2a2a', '#e0d8c0', '#2a6a5a', '#3a2a5a', '#b8a060'],
};
const QCOL = { 3: { plate: '#7aa0d8', mail: '#5a8ab8', leather: '#2a4a6a', cloth: '#2a5ab8' }, 4: { plate: '#9a6ad8', mail: '#7a4ab8', leather: '#4a2a6a', cloth: '#6a2ab8' } };
export function makeItem(slot, opt = {}) {
  const ilvl = Math.max(1, opt.ilvl || 1), q = opt.q ?? 2, cls = opt.cls;
  let type = opt.type;
  if (!type) {
    if (slot === 'main') type = cls ? pick(CLASSES[cls].weapons) : pick(['sword', 'axe', 'mace', 'dagger', 'staff', 'bow', 'fist']);
    else if (slot === 'off') type = cls && CLASSES[cls].off.length ? pick(CLASSES[cls].off) : pick(['shield', 'tome', 'fist']);
    else if (slot === 'neck' || slot === 'ring') type = 'jewel';
    else type = cls ? CLASSES[cls].armor : pick(ARMOR_ORDER);
  }
  let stat = opt.stat;
  if (!stat) stat = type === 'jewel' ? 'any' : cls ? CLASSES[cls].pri : pick(['str', 'agi', 'int']);
  if (stat === 'any' && type !== 'jewel') stat = cls ? CLASSES[cls].pri : 'str';
  const Q = QUAL[q], sc = scale(ilvl), sm = SLOT_M[slot] || 1;
  const budget = sc * 4.2 * sm * Q.m * (WEAPONS[type]?.hands === 2 ? 1.6 : 1);
  const st = {};
  if (q > 0) {
    st.pri = Math.max(1, Math.round(budget * 0.45)); st.sta = Math.max(1, Math.round(budget * 0.35));
    if (q >= 2) { const secs = ['crit', 'haste', 'vers']; const a = pick(secs); st[a] = Math.max(1, Math.round(budget * (q >= 3 ? 0.28 : 0.2))); if (q >= 3) { const b = pick(secs.filter(x => x !== a)); st[b] = Math.max(1, Math.round(budget * 0.16)); } }
  }
  const it = { uid: uid(), slot, type, ilvl, q, stat, st, lvl: Math.max(1, ilvl - 2) };
  if (ARMOR_M[type]) it.armor = Math.round(sc * ARMOR_M[type] * sm * 5 * (0.9 + Q.m * 0.1));
  if (type === 'shield') it.armor = Math.round(sc * 18 * (0.9 + Q.m * 0.1));
  if (WEAPONS[type]?.speed) { it.speed = WEAPONS[type].speed; it.dps = +(2.6 * sc * Q.m * (WEAPONS[type].hands === 2 ? 1.4 : 1)).toFixed(1); }
  it.col = opt.col || (q >= 3 && QCOL[Math.min(q, 4)] && QCOL[Math.min(q, 4)][type]) || (ARMOR_COLS[type] ? pick(ARMOR_COLS[type]) : type === 'shield' ? pick(['#7a2a2a', '#2a3a7a', '#3a5a2a', '#6a5a3a']) : type === 'tome' ? pick(['#5a2a2a', '#2a2a5a', '#3a2a1a']) : pick(['#c0c4cc', '#a8acb4', '#d0b890']));
  it.name = opt.name || itemName(it);
  it.price = Math.max(1, Math.round(sc * 3 * sm * Q.m * (q + 1)));
  if (opt.crafted) it.crafted = true;
  return it;
}
function itemName(it) {
  const base = WEAPONS[it.type] ? WEAPONS[it.type].name : it.type === 'jewel' ? PIECE[it.slot].any : PIECE[it.slot][it.type];
  const pre = PREFIX[clamp(Math.floor(it.ilvl / 8) + (it.q >= 3 ? 1 : 0), 0, PREFIX.length - 1)];
  const suf = it.q >= 2 && SUFFIX[it.stat] ? ' ' + pick(SUFFIX[it.stat]) : '';
  return (it.q === 0 ? 'Tattered ' : it.q === 1 ? '' : pre + ' ') + base + suf;
}
export function randomLoot(lvl, cls, qBoost = 0) {
  const r = Math.random() * 100 - qBoost;
  const q = r < 22 ? 0 : r < 52 ? 1 : r < 88 ? 2 : r < 98.5 ? 3 : 4;
  const slot = pick(SLOTS.filter(s => cls && s === 'off' ? CLASSES[cls].off.length : true));
  return makeItem(slot, { ilvl: lvl + ri(-1, 1), q: Math.max(q, qBoost > 20 ? 2 : 0), cls: Math.random() < 0.75 ? cls : null });
}
export function itemStatFor(it, cls) { return it.stat === 'any' || it.stat === CLASSES[cls].pri; }

// ---------- character creation ----------
export function newChar(o) {
  const K = CLASSES[o.cls];
  const c = {
    id: uid(), name: o.name, race: o.race, cls: o.cls, look: o.look, level: 1, xp: 0, gold: 0,
    zone: RACES[o.race].zone, pos: null, yaw: 0, hp: null, res: null,
    equip: {}, bag: new Array(BAG_SIZE).fill(null), mats: {}, talents: {}, passives: [], passVer: PASSIVE_VERSION, profs: {}, quests: {}, buffs: [], bars: [],
    played: 0, created: Date.now(), t: Date.now(), v: 1,
  };
  const st = { cls: o.cls, ilvl: 1, q: 1 };
  c.equip.chest = makeItem('chest', st); c.equip.legs = makeItem('legs', st); c.equip.feet = makeItem('feet', st);
  c.equip.main = makeItem('main', { ...st, type: K.start.main });
  if (K.start.off) c.equip.off = makeItem('off', { ...st, type: K.start.off });
  c.bag[0] = { con: 'bread', n: 5 };
  c.bag[1] = { con: 'hpot1', n: 2 };
  c.bars = K.abil.map(a => ({ a: a.id }));
  return c;
}
export function setChar(c) {
  C = c;
  if (!C.bag || C.bag.length !== BAG_SIZE) C.bag = Object.assign(new Array(BAG_SIZE).fill(null), C.bag || []);
  for (const k of ['mats', 'talents', 'profs', 'quests', 'equip']) C[k] = C[k] || {};
  C.passives = C.passives || []; C.buffs = C.buffs || []; C.bars = C.bars || [];
  C.paragon = C.paragon || { level: 0, xp: 0, pts: {} }; C.paragon.pts = C.paragon.pts || {};
  C.gr = C.gr || { unlocked: 1, best: 0 };
  // a hero saved on an older passive tree layout gets every passive point back to spend again
  if ((C.passVer || 1) !== PASSIVE_VERSION) { if (C.passives.length) G.passRefund = C.passives.length; C.passives = []; C.passVer = PASSIVE_VERSION; }
  recalc();
  if (C.hp == null) C.hp = S.maxHp;
  if (C.res == null) C.res = RES0();
}
const RES0 = () => ({ rage: 0, mana: 100, energy: 100, focus: 100 })[CLASSES[C.cls].res];

// ---------- stats ----------
export function buffMods() {
  const m = {};
  for (const b of C.buffs) if (b.mod) addMods(m, b.mod, 100);
  return m;
}
export function recalc() {
  if (!C) return;
  const K = CLASSES[C.cls], R = RACES[C.race], L = C.level, sc = scale(L);
  const m = treeMods(C.cls, C.talents, C.passives);
  if (R.bonus) addMods(m, R.bonus, 100);
  // consumable buffs use fractions (0.1 = 10%), crit and haste in points
  for (const b of C.buffs) if (b.mod) for (const k in b.mod) m[k] = (m[k] || 0) + (k === 'crit' || k === 'haste' ? b.mod[k] : b.mod[k] * 100);
  for (const b of (G.auras || [])) if (b.mod) addMods(m, b.mod, 1);
  // Paragon points: flat primary stat and stamina, percentages for the rest
  const PG = (C.paragon && C.paragon.pts) || {};
  for (const cat of PARAGON_CATS) for (const st of cat.stats) if (!st.flat && PG[st.id]) m[st.id] = (m[st.id] || 0) + PG[st.id] * st.per;
  let pri = 10 * sc, sta = 10 * sc, armor = 0, crit = 0, haste = 0, vers = 0, wdps = 1.5 * sc, wspeed = K.swing;
  for (const s of SLOTS) {
    const it = C.equip[s]; if (!it) continue;
    if (it.st.pri && itemStatFor(it, C.cls)) pri += it.st.pri;
    sta += it.st.sta || 0; crit += it.st.crit || 0; haste += it.st.haste || 0; vers += it.st.vers || 0;
    armor += it.armor || 0;
    if (s === 'main' && it.dps) { wdps = it.dps; wspeed = it.speed; }
  }
  S.mods = m;
  pri += (PG.pri || 0) * 10; sta += (PG.sta || 0) * 10;
  S.pri = Math.round(pri * (1 + (m.pri || 0) / 100));
  S.sta = Math.round(sta * (1 + (m.sta || 0) / 100));
  S.maxHp = Math.round(S.sta * 10 * (1 + (m.hp || 0) / 100) * (K.role === 'Tank' ? 1.3 : 1));
  S.armor = Math.round(armor * (1 + (m.armor || 0) / 100));
  S.dr = clamp(S.armor / (S.armor + 45 * sc), 0, 0.75);
  S.crit = 5 + crit / (2 * sc) + (m.crit || 0);
  S.haste = haste / (2 * sc) + (m.haste || 0);
  S.vers = vers / (2 * sc) + (m.vers || 0);
  S.dodge = 3 + (m.dodge || 0) + (C.cls === 'shade' ? 5 : 0);
  S.wdps = wdps; S.wspeed = wspeed;
  S.power = S.pri * 1.5 + wdps * 4;
  S.dmgMul = (1 + (m.dmg || 0) / 100) * (1 + S.vers / 100);
  S.healMul = (1 + (m.heal || 0) / 100) * (1 + S.vers / 100);
  S.taken = (1 - (m.resist || 0) / 100) * (1 - S.vers / 200);
  S.speed = 7 * (1 + (m.speed || 0) / 100) * (1 + (R.bonus?.speed || 0));
  S.regenMul = 1 + (m.regen || 0) / 100;
  S.cdMul = 1 / (1 + (m.cdr || 0) / 100);
  S.hasteMul = 1 / (1 + S.haste / 100);
  S.leech = (m.leech || 0) / 100; S.dot = 1 + (m.dot || 0) / 100; S.aoe = 1 + (m.aoe || 0) / 100; S.crd = 2 + (m.crd || 0) / 100;
  S.absorb = 1 + (m.absorb || 0) / 100; S.threat = 1 + (m.threat || 0) / 100;
  S.mdmg = 1 + (m.mdmg || 0) / 100; S.mhp = 1 + (m.mhp || 0) / 100;
  S.goldFind = 1 + (m.gold || 0) / 100;
  S.res = CLASSES[C.cls].res;
  S.ilvl = Math.round(SLOTS.reduce((s, k) => s + (C.equip[k]?.ilvl || 0), 0) / SLOTS.length);
  if (C.hp != null) C.hp = Math.min(C.hp, S.maxHp);
  emit('stats');
}
export const abilMod = id => (S.mods && S.mods['a.' + id] || 0) / 100;

// ---------- experience ----------
export const talentFree = () => pointsAt(C.level) - Object.values(C.talents).reduce((a, b) => a + b, 0);
export const passiveFree = () => passivePointsAt(C.level) - C.passives.length; // two passive points per level
export function gainXp(n, why) {
  if (G.world && G.world.until > Date.now() && n > 0) n *= G.world.xp || 1;
  n = Math.round(n);
  if (!(n > 0) || !Number.isFinite(n)) return;
  if (C.level >= MAX_LEVEL) return gainParagonXp(n, why);
  C.xp += n;
  emit('xp', n, why);
  while (C.level < MAX_LEVEL && C.xp >= xpNeed(C.level)) {
    C.xp -= xpNeed(C.level); C.level++;
    recalc(); C.hp = S.maxHp;
    emit('level', C.level);
  }
  if (C.level >= MAX_LEVEL) { const extra = C.xp; C.xp = 0; if (extra > 0) gainParagonXp(extra, why, true); }
}
// ---------- Paragon ----------
export function gainParagonXp(n, why, quiet) {
  const P = C.paragon; if (P.level >= PARAGON_MAX || !(n > 0) || !Number.isFinite(n)) return;
  P.xp += n; if (!quiet) emit('xp', n, why, true);
  let up = 0;
  while (P.level < PARAGON_MAX && P.xp >= paragonNeed(P.level)) { P.xp -= paragonNeed(P.level); P.level++; up++; }
  if (P.level >= PARAGON_MAX) P.xp = 0;
  if (up) { recalc(); emit('paragon', P.level, up); }
}
export const paragonEarned = ci => paragonPointsIn(C.paragon.level, ci);
export const paragonSpent = ci => PARAGON_CATS[ci].stats.reduce((s, st) => s + (C.paragon.pts[st.id] || 0), 0);
export const paragonFree = ci => paragonEarned(ci) - paragonSpent(ci);
export const paragonFreeAll = () => [0, 1, 2, 3].reduce((s, ci) => s + paragonFree(ci), 0);
// add (or with a negative n, take back) up to |n| points; caps and free points limit it. Returns the change.
export function paragonAdd(ci, id, n) {
  const st = PARAGON_CATS[ci].stats.find(s => s.id === id); if (!st) return 0;
  const cur = C.paragon.pts[id] || 0;
  const k = n > 0 ? Math.min(n, paragonFree(ci), st.cap ? st.cap - cur : Infinity) : Math.max(n, -cur);
  if (!k) return 0;
  C.paragon.pts[id] = cur + k; recalc();
  return k;
}
export function paragonReset(ci) { for (const st of PARAGON_CATS[ci].stats) delete C.paragon.pts[st.id]; recalc(); }
export function mobXpFor(mlvl, elite) {
  const d = mlvl - C.level;
  if (d <= -6) return 0;
  return mobXp(mlvl) * clamp(1 + d * 0.1, 0.3, 1.4) * (elite ? 3 : 1);
}

// ---------- bags ----------
export function addItem(it) {
  if (it.con) {
    const st = C.bag.find(b => b && b.con === it.con);
    if (st) { st.n += it.n || 1; emit('bag'); return true; }
  }
  const i = C.bag.indexOf(null);
  if (i < 0) { emit('msg', 'Your bags are full.', 'warn'); return false; }
  C.bag[i] = it.con ? { con: it.con, n: it.n || 1 } : it;
  emit('bag');
  return true;
}
export const countCon = id => C.bag.reduce((s, b) => s + (b && b.con === id ? b.n : 0), 0);
export function useConFromBag(id, n = 1) {
  for (let i = 0; i < C.bag.length && n > 0; i++) { const b = C.bag[i]; if (b && b.con === id) { const k = Math.min(n, b.n); b.n -= k; n -= k; if (b.n <= 0) C.bag[i] = null; } }
  emit('bag');
}
export function addMat(id, n = 1) { C.mats[id] = (C.mats[id] || 0) + n; emit('bag'); }
export function addGold(n) { C.gold = Math.max(0, Math.round(C.gold + n)); emit('gold'); }
export function fmtMoney(c) {
  c = Math.max(0, Math.round(c));
  const g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
  return (g ? g + 'g ' : '') + (g || s ? s + 's ' : '') + k + 'c';
}
export function equipFromBag(i) {
  const it = C.bag[i]; if (!it || it.con) return false;
  if (!canWearType(C.cls, it.type)) { emit('msg', `You cannot use ${it.type} items.`, 'warn'); return false; }
  if (it.lvl > C.level) { emit('msg', `You must be level ${it.lvl} to use that.`, 'warn'); return false; }
  let slot = it.slot;
  const old = C.equip[slot] || null;
  C.equip[slot] = it; C.bag[i] = old;
  // a two-handed weapon frees the off hand; an off-hand item needs a one-handed weapon
  if (slot === 'main' && WEAPONS[it.type]?.hands === 2 && C.equip.off) { const j = C.bag.indexOf(null); if (j >= 0) { C.bag[j] = C.equip.off; delete C.equip.off; } }
  if (slot === 'off' && C.equip.main && WEAPONS[C.equip.main.type]?.hands === 2) { const j = C.bag.indexOf(null); if (j >= 0) { C.bag[j] = C.equip.main; delete C.equip.main; } }
  recalc(); emit('gear'); emit('bag');
  return true;
}
export function unequip(slot) {
  const it = C.equip[slot]; if (!it) return;
  const i = C.bag.indexOf(null); if (i < 0) { emit('msg', 'Your bags are full.', 'warn'); return; }
  C.bag[i] = it; delete C.equip[slot];
  recalc(); emit('gear'); emit('bag');
}

// ---------- buffs from consumables ----------
export function addBuff(id, mod, dur, extra = {}) {
  C.buffs = C.buffs.filter(b => b.id !== id && !(extra.kind && b.kind === extra.kind));
  C.buffs.push({ id, mod, t: dur, max: dur, ...extra });
  recalc();
}
export function tickBuffs(dt) {
  let ch = false;
  for (let i = C.buffs.length - 1; i >= 0; i--) { const b = C.buffs[i]; b.t -= dt; if (b.t <= 0) { C.buffs.splice(i, 1); ch = true; emit('msg', `${b.name || 'A blessing'} fades.`); } }
  if (ch) recalc();
}

// ---------- quests ----------
const DROP = { quad: 'Pelt', spider: 'Venom Gland', humanoid: 'Stolen Insignia', golem: 'Core Shard', wisp: 'Wisp Essence' };
const qCache = {};
export function zoneQuests(zid) {
  if (qCache[zid]) return qCache[zid];
  const Z = ZONES[zid], f = Z.foes.map(k => ({ k, ...CREATURES[k] })), boss = CREATURES[Z.boss], T = Z.town;
  const it = i => `${f[i].name.split(' ').slice(-1)[0]} ${DROP[f[i].kind]}`;
  const L = [
    { id: 'trade', giver: 'quest2', lvl: 1, name: 'A Trade of Your Own', text: `Every hero of ${T} needs a trade. Speak with the profession trainer by the square; they can teach you to gather and craft.`, obj: [{ type: 'talk', npc: 'trainer', n: 1, label: 'Speak with the profession trainer' }], xp: 0.5 },
    { id: 'q1', giver: 'quest', lvl: 1, name: `Trouble Beyond ${T}`, text: `The ${f[0].name}s have grown bold and are stalking the roads. Thin their numbers so the farmers can work.`, obj: [{ type: 'kill', foe: f[0].k, n: 6, label: `${f[0].name}s slain` }], xp: 1 },
    { id: 'q2', giver: 'quest', req: ['q1'], lvl: 3, name: `${f[1].name} Trophies`, text: `The quartermaster pays well for ${it(1).toLowerCase()}s. Bring me six from the ${f[1].name}s east of the road.`, obj: [{ type: 'collect', foe: f[1].k, item: it(1), n: 6, chance: 0.6, label: it(1) + 's' }], xp: 1.2 },
    { id: 'q3', giver: 'quest2', req: ['trade'], lvl: 3, name: 'Lost Supplies', text: `A supply wagon was overturned near the ${f[1].name} grounds. Recover the crates scattered around it.`, obj: [{ type: 'gather', node: 'crate', n: 6, label: 'Supply crates recovered' }], xp: 1.1 },
    { id: 'q4', giver: 'quest2', req: ['q3'], lvl: 5, name: `Break the ${f[2].name}s`, text: `The ${f[2].name}s raid our caravans from their camp in the hills. Strike first.`, obj: [{ type: 'kill', foe: f[2].k, n: 8, label: `${f[2].name}s slain` }], xp: 1.3 },
    { id: 'q5', giver: 'quest2', req: ['q4'], lvl: 6, name: 'Cut Off the Head', text: `The ${f[2].name}s answer to a brute who calls himself their captain. End him.`, obj: [{ type: 'kill', foe: f[2].k + '_elite', n: 1, label: `${f[2].name} Captain slain` }], xp: 2, elite: true },
    { id: 'q6', giver: 'quest', req: ['q2'], lvl: 7, name: `The ${f[3].name} Nest`, text: `The ${f[3].name}s carry something we can use. Bring back ${it(3).toLowerCase()}s, six of them.`, obj: [{ type: 'collect', foe: f[3].k, item: it(3), n: 6, chance: 0.6, label: it(3) + 's' }], xp: 1.4 },
    { id: 'q7', giver: 'quest', req: ['q6'], lvl: 9, name: `Stone and Fury`, text: `${f[4].name}s guard the old ways beyond the ridge. Shatter eight of them.`, obj: [{ type: 'kill', foe: f[4].k, n: 8, label: `${f[4].name}s destroyed` }], xp: 1.5 },
    { id: 'q8', giver: 'quest', req: ['q7', 'q5'], lvl: 11, name: `The Doom of ${ZONES[zid].name.split(' ')[0]}`, text: `${boss.name} stirs in its lair at the edge of the land. Gather your allies and bring it down.`, obj: [{ type: 'kill', foe: Z.boss, n: 1, label: `${boss.name} defeated` }], xp: 3, boss: true },
    { id: 'q9', giver: 'quest', req: ['q8'], lvl: 11, name: 'Wider Horizons', text: `You have done ${T} a great service. Speak with the flight master; other lands of the realm need heroes too.`, obj: [{ type: 'talk', npc: 'flight', n: 1, label: 'Speak with the flight master' }], xp: 1 },
  ];
  for (const q of L) { q.zone = zid; q.uid = zid + ':' + q.id; }
  qCache[zid] = L;
  return L;
}
export const questById = uid => { const [z, id] = uid.split(':'); return zoneQuests(z).find(q => q.id === id); };
export function questState(q) { return C.quests[q.uid]; }
export function questAvailable(q) { return !C.quests[q.uid] && C.level >= q.lvl - 2 && (q.req || []).every(r => C.quests[q.zone + ':' + r]?.s === 'done'); }
export function acceptQuest(q) { C.quests[q.uid] = { s: 'active', c: q.obj.map(() => 0) }; emit('quest', q, 'accept'); }
export function questReady(q) { const s = C.quests[q.uid]; return s && s.s === 'active' && q.obj.every((o, i) => s.c[i] >= o.n); }
export function questRewardXp(q) { return Math.round(mobXp(Math.max(q.lvl, Math.min(C.level, q.lvl + 2))) * 9 * q.xp); }
export function questRewardGold(q) { return Math.round(scale(q.lvl) * 60 * q.xp); }
export function questChoices(q) {
  if (q.rewards) return q.rewards;
  const sl = pick(['head', 'shoulders', 'hands', 'legs', 'feet', 'neck', 'ring', 'main']);
  const q2 = q.boss ? 3 : q.elite ? 3 : 2;
  q.rewards = [makeItem(sl, { ilvl: q.lvl + 1, q: q2, cls: C.cls }), makeItem(pick(['chest', 'legs', 'hands', 'feet']), { ilvl: q.lvl + 1, q: q2, cls: C.cls }), makeItem(pick(['ring', 'neck', 'head', 'shoulders']), { ilvl: q.lvl + 1, q: q2, cls: C.cls })];
  if (q.boss) q.rewards[0] = makeItem('main', { ilvl: q.lvl + 2, q: 4, cls: C.cls });
  return q.rewards;
}
export function completeQuest(q, choice) {
  const s = C.quests[q.uid]; s.s = 'done';
  gainXp(questRewardXp(q), 'quest'); addGold(questRewardGold(q));
  if (q.id !== 'trade' && q.id !== 'q9' && choice) addItem(choice);
  q.rewards = null;
  emit('quest', q, 'done');
}
export function questProgress(type, key, n = 1) {
  for (const uid in C.quests) {
    const s = C.quests[uid]; if (s.s !== 'active') continue;
    const q = questById(uid); if (!q) continue;
    q.obj.forEach((o, i) => {
      if (o.type !== type || s.c[i] >= o.n) return;
      if ((type === 'kill' && o.foe === key) || (type === 'gather' && o.node === key) || (type === 'talk' && o.npc === key)) { s.c[i] = Math.min(o.n, s.c[i] + n); emit('quest', q, 'progress', o, s.c[i]); }
      if (type === 'collect' && o.foe === key && Math.random() < o.chance) { s.c[i] = Math.min(o.n, s.c[i] + 1); emit('quest', q, 'progress', o, s.c[i]); }
    });
  }
}

// ---------- professions ----------
export const primaryProfs = () => Object.keys(C.profs).filter(p => !PROFS[p].secondary);
export function learnProf(p) {
  if (C.profs[p]) return false;
  if (!PROFS[p].secondary && primaryProfs().length >= 2) { emit('msg', 'You already know two primary professions. Unlearn one first.', 'warn'); return false; }
  C.profs[p] = { skill: 1 }; emit('prof'); emit('msg', `You have learned ${PROFS[p].name}.`, 'lvl'); questProgress('talk', 'trainer'); return true;
}
export function unlearnProf(p) { delete C.profs[p]; emit('prof'); }
export function skillUp(p, diff) {
  const pr = C.profs[p]; if (!pr || pr.skill >= 450) return;
  // orange always gives a point, yellow usually, green sometimes, grey never
  const ch = diff >= 0 ? 1 : diff >= -15 ? 0.75 : diff >= -30 ? 0.35 : 0;
  if (Math.random() < ch) { pr.skill++; emit('msg', `Your skill in ${PROFS[p].name} has increased to ${pr.skill}.`, 'lvl'); emit('prof'); }
}

// ---------- saves ----------
const LS = 'vaelmoor.chars.v1';
export function localChars() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } }
export function storeLocal(list) { try { localStorage.setItem(LS, JSON.stringify(list)); } catch (e) { } }
export function serialize() {
  if (!C) return null;
  C.t = Date.now();
  return JSON.parse(JSON.stringify(C));
}
let cloud = null, cloudBusy = false, cloudPend = null, cloudT = 0;
export async function connectCloud() {
  try {
    if (window.vmDesktop) return null; // the Windows app saves on this computer only
    for (let i = 0; i < 25 && !(window.claude && window.claude.use); i++) await new Promise(r => setTimeout(r, 200));
    if (!window.claude?.use) return null;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return null;
    const id = await user.id(); if (!id) return null;
    cloud = { db, col: 'data/users/' + id };
    const snap = await Promise.race([db.collection(cloud.col).get(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);
    return snap.docs.map(d => d.data()).filter(d => d && d.id && d.name);
  } catch (e) { return null; }
}
export function cloudWrite(data, force) {
  if (!cloud) return;
  cloudPend = data;
  if (cloudBusy || (!force && Date.now() - cloudT < 25000)) return;
  cloudBusy = true; cloudT = Date.now();
  const d = cloudPend; cloudPend = null;
  cloud.db.doc(cloud.col + '/' + d.id).set(d).catch(() => { }).finally(() => { cloudBusy = false; if (cloudPend) setTimeout(() => cloudWrite(cloudPend, true), 3000); });
}
export function cloudDelete(id) { if (cloud) cloud.db.doc(cloud.col + '/' + id).delete().catch(() => { }); }
export function saveChar(force) {
  const d = serialize(); if (!d) return;
  const list = localChars().filter(c => c.id !== d.id); list.push(d); storeLocal(list);
  cloudWrite(d, force);
}
export function deleteChar(id) { storeLocal(localChars().filter(c => c.id !== id)); cloudDelete(id); }
export const hasCloud = () => !!cloud;
export const cloudInfo = () => cloud;
export function noteMats(id) { return MATS[id]?.name || CONSUM[id]?.name || id; }
export { rr };
