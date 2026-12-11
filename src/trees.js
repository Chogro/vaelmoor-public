// Talent trees (one per class) and the shared passive tree.
// Both are sized so the last point lands at level 420: one talent and one passive point per level from 2 to 420.
import { MAX_LEVEL } from './data.js';
import { mulberry32 } from './util.js';

export const POINTS_TOTAL = MAX_LEVEL - 1; // 419 of each
export const pointsAt = L => Math.max(0, L - 1);

export const MOD_NAME = {
  pri: ['% primary stat', 1], sta: ['% stamina', 1], crit: ['% critical strike', 1], crd: ['% critical damage', 1], haste: ['% haste', 1],
  vers: ['% versatility', 1], dmg: ['% damage', 1], heal: ['% healing', 1], armor: ['% armor', 1], dodge: ['% dodge', 1], regen: ['% resource regeneration', 1],
  leech: ['% of damage dealt returned as health', 1], dot: ['% periodic damage and healing', 1], aoe: ['% area damage', 1], cdr: ['% faster cooldowns', 1],
  speed: ['% movement speed', 1], mdmg: ['% minion damage', 1], mhp: ['% minion health', 1], threat: ['% threat', 1], absorb: ['% shields', 1], resist: ['% less damage taken', 1], hp: ['% maximum health', 1],
};
export function modText(m, ranks = 1, abil) {
  return Object.entries(m).map(([k, v]) => {
    const val = +(v * ranks).toFixed(2);
    if (k.startsWith('a.')) return `+${val}% damage and healing of ${abil ? abil(k.slice(2)) : k.slice(2)}`;
    return `${val > 0 ? '+' : ''}${val}${MOD_NAME[k] ? MOD_NAME[k][0] : ' ' + k}`;
  }).join(', ');
}

// ---------- talent trees ----------
// each branch: [name, color, [ [talent name, mods per rank], ... ], capstone [name, mods per rank]]
const T = {
  bulwark: [
    ['Bastion', '#6aa0e0', [['Iron Skin', { armor: 2 }], ['Unyielding', { sta: 1 }], ['Shield Mastery', { 'a.slam': 3 }], ['Bulwark Stance', { resist: 0.4 }], ['Indomitable', { hp: 0.8 }], ['Last Stand', { absorb: 2 }], ['Taunting Presence', { threat: 4 }], ['Stoneform', { armor: 1.5, sta: 0.5 }]], ['Living Fortress', { resist: 0.5, sta: 0.6 }]],
    ['Warlord', '#e06a4a', [['Brutal Strikes', { dmg: 0.8 }], ['Deep Wounds', { 'a.rend': 4 }], ['Thundering Clap', { 'a.clap': 4 }], ['Battle Trance', { haste: 0.4 }], ['Cruelty', { crit: 0.3 }], ['Bloodthirst', { leech: 0.3 }], ['Executioner', { crd: 2 }], ['Sweeping Blows', { aoe: 2 }]], ['Avatar of War', { dmg: 0.6, crit: 0.15 }]],
    ['Vanguard', '#e0c04a', [['Swift Charge', { 'a.charge': 4, cdr: 0.5 }], ['Relentless', { regen: 3 }], ['Hardened Resolve', { vers: 0.4 }], ['Second Breath', { 'a.wind2': 4 }], ['Fleet Foot', { speed: 0.6 }], ['Rallying Cry', { hp: 0.5 }], ['Endless Rage', { regen: 2, cdr: 0.4 }], ['Tactician', { cdr: 0.6 }]], ['Unstoppable', { vers: 0.5, cdr: 0.3 }]],
  ],
  mender: [
    ['Radiance', '#f2e07a', [['Brilliance', { heal: 1 }], ['Swift Mending', { 'a.mend': 4 }], ['Inner Light', { regen: 3 }], ['Grace', { haste: 0.4 }], ['Blessed Ward', { absorb: 3 }], ['Divine Favor', { crit: 0.3 }], ['Hallowed Echo', { 'a.hallow': 5 }], ['Serenity', { cdr: 0.5 }]], ['Avatar of Dawn', { heal: 0.8, crit: 0.12 }]],
    ['Renewal', '#7ae08a', [['Lasting Light', { dot: 2 }], ['Evergreen', { 'a.renew': 5 }], ['Gentle Touch', { heal: 0.6 }], ['Life Bloom', { hp: 0.6 }], ['Tranquility', { regen: 2.5 }], ['Wellspring', { vers: 0.4 }], ['Verdant Soul', { sta: 0.8 }], ['Sanctuary', { resist: 0.3 }]], ['Eternal Spring', { dot: 1.5, heal: 0.4 }]],
    ['Judgement', '#ff9a4a', [['Searing Light', { dmg: 0.8 }], ['Holy Fire', { 'a.flame': 5 }], ['Wrath', { 'a.smite': 4 }], ['Zeal', { haste: 0.35 }], ['Burning Faith', { crd: 2 }], ['Nova Mastery', { 'a.nova': 5, aoe: 1 }], ['Penance', { leech: 0.3 }], ['Fervor', { crit: 0.3 }]], ['Hand of Judgement', { dmg: 0.6, heal: 0.3 }]],
  ],
  arcanist: [
    ['Pyromancy', '#ff6a2a', [['Kindling', { 'a.fire': 4 }], ['Ignite', { dot: 2 }], ['Combustion', { crd: 2.5 }], ['Hot Streak', { crit: 0.35 }], ['Brand Mastery', { 'a.brand': 5 }], ['Conflagration', { aoe: 2 }], ['Pyroclast', { 'a.pyro': 4 }], ['Burning Soul', { dmg: 0.6 }]], ['Living Flame', { dmg: 0.6, crd: 1 }]],
    ['Cryomancy', '#6ac8ff', [['Ice Shards', { 'a.lance': 5 }], ['Permafrost', { 'a.nova': 5 }], ['Frozen Core', { armor: 2.5, sta: 0.5 }], ['Shatter', { crit: 0.35 }], ['Glacial Focus', { haste: 0.4 }], ['Cold Snap', { cdr: 0.6 }], ['Ice Barrier', { absorb: 3, resist: 0.2 }], ['Winter\'s Grasp', { vers: 0.4 }]], ['Heart of Winter', { vers: 0.5, crit: 0.12 }]],
    ['Arcana', '#c08aff', [['Arcane Mind', { pri: 1 }], ['Mana Font', { regen: 3.5 }], ['Quickened Casting', { haste: 0.5 }], ['Blink Mastery', { 'a.blink': 4, speed: 0.4 }], ['Spellweaving', { dmg: 0.7 }], ['Arcane Ward', { hp: 0.6 }], ['Presence of Mind', { cdr: 0.5 }], ['Mana Shield', { resist: 0.35 }]], ['Archmage', { pri: 0.8, haste: 0.2 }]],
  ],
  shade: [
    ['Assassination', '#8adf4a', [['Lethality', { crd: 2.5 }], ['Venomous Wounds', { 'a.tox': 5 }], ['Vile Poisons', { dot: 2 }], ['Cold Blood', { crit: 0.35 }], ['Murderous Intent', { 'a.evis': 4 }], ['Blood Price', { leech: 0.35 }], ['Seal Fate', { dmg: 0.6 }], ['Ruthlessness', { regen: 2.5 }]], ['Deathmark', { dmg: 0.6, crit: 0.15 }]],
    ['Outlaw', '#e0b04a', [['Sinister Edge', { 'a.cut': 4 }], ['Blade Flurry', { aoe: 2.5, 'a.fan': 3 }], ['Adrenaline', { haste: 0.45 }], ['Combat Potency', { regen: 3 }], ['Dual Wield Mastery', { dmg: 0.7 }], ['Riposte', { dodge: 0.4 }], ['Restless Blades', { cdr: 0.6 }], ['Killing Spree', { crit: 0.3 }]], ['Roll the Bones', { haste: 0.25, dmg: 0.5 }]],
    ['Subtlety', '#9a7aff', [['Shadow Dance', { 'a.step': 4, cdr: 0.4 }], ['Elusiveness', { dodge: 0.5 }], ['Night Cloak', { resist: 0.35 }], ['Fleet Shadow', { speed: 0.6 }], ['Umbral Edge', { vers: 0.4 }], ['Deepening Shadows', { 'a.evade': 4 }], ['Hidden Blades', { crd: 2 }], ['Shadow Skin', { sta: 0.8 }]], ['Master of Shadows', { vers: 0.5, dodge: 0.15 }]],
  ],
  ranger: [
    ['Marksmanship', '#e0d04a', [['Careful Aim', { 'a.aimed': 4 }], ['Steady Hands', { 'a.steady': 4 }], ['Sniper Training', { crd: 2.5 }], ['Lethal Shots', { crit: 0.35 }], ['Trueshot', { dmg: 0.7 }], ['Rapid Fire', { haste: 0.45 }], ['Piercing Shots', { dot: 1.5 }], ['Deadeye', { pri: 0.8 }]], ['Unerring Eye', { dmg: 0.6, crit: 0.12 }]],
    ['Survival', '#8adf6a', [['Serpent\'s Bite', { 'a.serpent': 5 }], ['Barrage', { 'a.multi': 4, aoe: 1.5 }], ['Rain of Arrows', { 'a.volley': 5 }], ['Natural Mending', { leech: 0.3 }], ['Thick Hide', { armor: 2.5 }], ['Wilderness Lore', { sta: 0.9 }], ['Toxic Arrows', { dot: 2 }], ['Hunter\'s Grit', { vers: 0.4 }]], ['Apex Predator', { vers: 0.5, aoe: 1 }]],
    ['Pathfinding', '#6ab8e0', [['Swift Feet', { speed: 0.7 }], ['Disengage Mastery', { 'a.leap': 4, cdr: 0.5 }], ['Focused Breathing', { regen: 3.5 }], ['Evasive Roll', { dodge: 0.45 }], ['Camouflage', { resist: 0.35 }], ['Endurance', { hp: 0.6 }], ['Trailblazer', { haste: 0.3, speed: 0.3 }], ['Keen Senses', { crit: 0.3 }]], ['Wind Walker', { haste: 0.3, speed: 0.4 }]],
  ],
};
// talents that unlock an ability instead of (or as well as) a bonus
const SPECIAL = {};
export const hasUnlock = (cls, talents, key) => { const s = SPECIAL[cls]; if (!s) return false; for (const id in s) if (s[id].unlock === key && talents[id] > 0) return true; return false; };
const ROMAN = ['', ' II', ' III', ' IV'];
const TIERS = 10;
const treeCache = {};
// tier t holds 2 talents of 2+t ranks; a tier opens after 5*t points in its branch; capstones soak the rest
export function talentTree(cls) {
  if (treeCache[cls]) return treeCache[cls];
  const branches = T[cls];
  const nodes = [];
  branches.forEach(([bname, col, pool, cap], b) => {
    const used = {};
    for (let t = 0; t < TIERS; t++) for (let k = 0; k < 2; k++) {
      const [n, mod] = pool[(t * 2 + k) % pool.length];
      used[n] = (used[n] || 0) + 1;
      nodes.push({ id: `${b}_${t}_${k}`, b, t, k, name: n + ROMAN[used[n] - 1], mod, max: 2 + t, col });
    }
    nodes.push({ id: `${b}_cap`, b, t: TIERS, k: 0.5, name: cap[0], mod: cap[1], max: 0, col, cap: true });
  });
  const sp = SPECIAL[cls] || {};
  for (const n of nodes) if (sp[n.id]) Object.assign(n, sp[n.id]);
  const used = nodes.reduce((s, n) => s + n.max, 0);
  const caps = nodes.filter(n => n.cap);
  let left = POINTS_TOTAL - used;
  caps.forEach((c, i) => { c.max = Math.floor(left / (caps.length - i)); left -= c.max; });
  const tree = { cls, branches: branches.map(([name, col]) => ({ name, col })), nodes, byId: Object.fromEntries(nodes.map(n => [n.id, n])) };
  treeCache[cls] = tree;
  return tree;
}
// a row opens once the rows above it hold enough points; the first row holds 4, so each row asks 4 more
export const tierReq = t => t * 4;
export function branchSpent(tree, alloc, b) { let s = 0; for (const n of tree.nodes) if (n.b === b) s += alloc[n.id] || 0; return s; }
export function canTalent(tree, alloc, id, free) {
  const n = tree.byId[id]; if (!n || free <= 0) return false;
  if ((alloc[id] || 0) >= n.max) return false;
  return branchSpent(tree, alloc, n.b) >= tierReq(n.t);
}
// refunding a rank must not leave a higher tier without its requirement
export function canUntalent(tree, alloc, id) {
  const n = tree.byId[id]; if (!n || !(alloc[id] > 0)) return false;
  const a = { ...alloc, [id]: alloc[id] - 1 };
  for (const m of tree.nodes) if (m.b === n.b && (a[m.id] || 0) > 0) {
    let below = 0; for (const o of tree.nodes) if (o.b === n.b && o.t < m.t) below += a[o.id] || 0;
    if (below < tierReq(m.t)) return false;
  }
  return true;
}

// ---------- passive tree ----------
const SECT = [
  { name: 'Power', col: '#ff7a4a', smalls: [['pri', 1]], notables: [['Overwhelming Force', { pri: 3, dmg: 1 }], ['Titan\'s Grip', { pri: 4 }], ['Raw Talent', { pri: 2.5, crd: 3 }]], key: ['Colossal Might', { pri: 12, speed: -3 }] },
  { name: 'Vitality', col: '#6adf5a', smalls: [['sta', 1.2], ['hp', 0.8]], notables: [['Heart of Oak', { sta: 4 }], ['Iron Constitution', { hp: 3, armor: 2 }], ['Second Life', { sta: 2.5, leech: 0.5 }]], key: ['Unbreakable', { sta: 15, dmg: -3 }] },
  { name: 'Precision', col: '#ffd24a', smalls: [['crit', 0.4], ['crd', 1.5]], notables: [['Eagle Eye', { crit: 1.5, crd: 3 }], ['Exploit Weakness', { crd: 6 }], ['Killer Instinct', { crit: 2 }]], key: ['Death\'s Edge', { crit: 6, sta: -4 }] },
  { name: 'Celerity', col: '#5ad8ff', smalls: [['haste', 0.4], ['speed', 0.3], ['cdr', 0.3]], notables: [['Quicksilver', { haste: 1.5, speed: 1 }], ['Flowing Time', { cdr: 2, haste: 0.5 }], ['Windrunner', { speed: 2.5 }]], key: ['Timeless', { haste: 6, cdr: 4, armor: -6 }] },
  { name: 'Warding', col: '#9a9aff', smalls: [['armor', 1.5], ['dodge', 0.3], ['resist', 0.3]], notables: [['Stone Hide', { armor: 6 }], ['Phantom Step', { dodge: 1.5 }], ['Aegis', { resist: 1.2, absorb: 4 }]], key: ['Bastion of Ages', { resist: 5, armor: 10, dmg: -4 }] },
  { name: 'Spirit', col: '#e07aff', smalls: [['heal', 1], ['regen', 2], ['dot', 1.5], ['aoe', 1.5], ['leech', 0.12]], notables: [['Wellspring', { regen: 6, heal: 2 }], ['Lingering Fate', { dot: 5 }], ['Cascade', { aoe: 5, dmg: 1 }]], key: ['Soul Siphon', { leech: 3, heal: -5 }] },
];
// ring sizes add up to exactly 419 nodes
const RINGS = [12, 18, 26, 32, 38, 44, 50, 56, 64, 79];
let PT = null;
export function passiveTree() {
  if (PT) return PT;
  const rng = mulberry32(4242);
  const nodes = [{ id: 0, x: 0, y: 0, r: 0, start: true, name: 'Wayfarer\'s Heart', mod: {}, adj: [] }];
  const rings = [[0]];
  RINGS.forEach((cnt, ri) => {
    const r = ri + 1, R = 70 + r * 62, off = (ri % 2) * Math.PI / cnt + 0.08;
    const ids = [];
    for (let i = 0; i < cnt; i++) {
      const a = off + i / cnt * Math.PI * 2;
      const s = Math.floor(((a + Math.PI / 6) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 3)) % 6;
      const S = SECT[s];
      const n = { id: nodes.length, ring: r, a, x: Math.cos(a) * R, y: Math.sin(a) * R, s, col: S.col, adj: [] };
      // the middle of each sector on the outer ring is its keystone; notables sit every few nodes from ring 3 out
      const local = ((a + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) / (Math.PI / 3);
      if (r === RINGS.length && Math.abs(local - 0.5) < 0.5 / cnt * 6 && !nodes.some(o => o.key && o.s === s)) { n.key = true; n.name = S.key[0]; n.mod = S.key[1]; }
      else if (r >= 3 && (i + r) % 5 === 0) { const [nm, md] = S.notables[(i + r) % S.notables.length]; n.notable = true; n.name = nm; n.mod = md; }
      else { const [k, v] = S.smalls[Math.floor(rng() * S.smalls.length)]; n.mod = { [k]: v }; n.name = S.name; }
      nodes.push(n); ids.push(n.id);
    }
    rings.push(ids);
  });
  const link = (a, b) => { if (a === b || nodes[a].adj.includes(b)) return; nodes[a].adj.push(b); nodes[b].adj.push(a); };
  for (const id of rings[1]) link(0, id);
  for (let r = 1; r < rings.length; r++) {
    const ring = rings[r];
    for (let i = 0; i < ring.length; i++) {
      const n = nodes[ring[i]], m = nodes[ring[(i + 1) % ring.length]];
      // walls between sectors on alternate rings make the tree branch instead of being a solid web
      const wall = n.s !== m.s && r % 3 !== 0;
      if (!wall && !(r > 2 && (i % 7 === 3) && r % 2 === 1)) link(n.id, m.id);
      if (r > 1) {
        let best = -1, bd = 1e9;
        for (const j of rings[r - 1]) { const o = nodes[j]; const d = (o.x - n.x) ** 2 + (o.y - n.y) ** 2; if (d < bd) { bd = d; best = j; } }
        if (i % 2 === 0 || n.notable || n.key) link(n.id, best);
      }
    }
  }
  // join any island back to the nearest reachable node
  for (let pass = 0; pass < 20; pass++) {
    const seen = new Set([0]), q = [0];
    while (q.length) { const c = q.pop(); for (const a of nodes[c].adj) if (!seen.has(a)) { seen.add(a); q.push(a); } }
    const lost = nodes.find(n => !seen.has(n.id));
    if (!lost) break;
    let best = 0, bd = 1e12;
    for (const j of seen) { const o = nodes[j]; const d = (o.x - lost.x) ** 2 + (o.y - lost.y) ** 2; if (d < bd) { bd = d; best = j; } }
    link(lost.id, best);
  }
  PT = { nodes, count: nodes.length - 1, sect: SECT };
  return PT;
}
export function canPassive(alloc, id) {
  const t = passiveTree(), n = t.nodes[id];
  if (!n || n.start || alloc.has(id)) return false;
  return n.adj.some(a => a === 0 || alloc.has(a));
}
// a node can be refunded only if every other taken node still connects to the start
export function canUnpassive(alloc, id) {
  if (!alloc.has(id)) return false;
  const t = passiveTree(), rest = new Set(alloc); rest.delete(id);
  const seen = new Set([0]), q = [0];
  while (q.length) { const c = q.pop(); for (const a of t.nodes[c].adj) if (rest.has(a) && !seen.has(a)) { seen.add(a); q.push(a); } }
  for (const a of rest) if (!seen.has(a)) return false;
  return true;
}

export function addMods(into, mod, k = 1) { for (const key in mod) into[key] = (into[key] || 0) + mod[key] * k; return into; }
export function treeMods(cls, talents, passives) {
  const m = {};
  const tree = talentTree(cls);
  for (const id in talents) { const n = tree.byId[id]; if (n) addMods(m, n.mod, talents[id]); }
  const pt = passiveTree();
  for (const id of passives) { const n = pt.nodes[id]; if (n) addMods(m, n.mod, 1); }
  return m;
}
