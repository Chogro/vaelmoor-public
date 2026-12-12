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
T.duelist = [
  ['Gladiator', '#e0a04a', [['Crowd Pleaser', { dmg: 0.8 }], ['Riposte Mastery', { 'a.riposte': 4 }], ['Showstopper', { 'a.flourish': 4 }], ['Bloodied Blade', { crd: 2.5 }], ['Killer Pace', { haste: 0.4 }], ['Arena Veteran', { crit: 0.3 }], ['Twin Fangs', { 'a.whirl': 4, aoe: 1 }], ['Thrill of Battle', { leech: 0.3 }]], ['Champion of the Pit', { dmg: 0.6, crit: 0.12 }]],
  ['Iron Will', '#8aa0c0', [['Scarred Hide', { armor: 2 }], ['Pit-Hardened', { sta: 1 }], ['Parry Mastery', { 'a.parry': 4 }], ['Intimidation', { threat: 4, 'a.roar': 3 }], ['Stand Firm', { resist: 0.4 }], ['Second Breath', { hp: 0.8 }], ['Unflinching', { vers: 0.4 }], ['Guarded Stance', { dodge: 0.4 }]], ['Unbowed', { resist: 0.5, sta: 0.6 }]],
  ['Footwork', '#6ad0a0', [['Light Feet', { speed: 0.6 }], ['Lunge Mastery', { 'a.lunge': 4, cdr: 0.5 }], ['Sidestep', { dodge: 0.5 }], ['Battle Rhythm', { regen: 3 }], ['Quick Recovery', { cdr: 0.6 }], ['Feint', { crit: 0.3 }], ['Momentum', { haste: 0.35 }], ['Pressure', { dmg: 0.6 }]], ['Dance of Blades', { haste: 0.25, dodge: 0.15 }]],
];
T.plaguedoctor = [
  ['Pestilence', '#8adf4a', [['Virulence', { dot: 2 }], ['Miasma Mastery', { 'a.miasma': 5 }], ['Dart Mastery', { 'a.dart': 4 }], ['Contagion', { aoe: 2 }], ['Necrotic Touch', { dmg: 0.7 }], ['Fever Pitch', { crit: 0.3 }], ['Field of Rot', { 'a.field': 5 }], ['Putrefaction', { crd: 2 }]], ['Bringer of Plagues', { dot: 1.5, dmg: 0.4 }]],
  ['Remedies', '#5ad8c8', [['Bitter Cure', { heal: 1 }], ['Tonic Mastery', { 'a.tonic': 5 }], ['Leech Craft', { 'a.leech': 4, leech: 0.2 }], ['Herbal Lore', { regen: 3 }], ['Thick Gloves', { armor: 2.5 }], ['Steady Hands', { haste: 0.4 }], ['Field Medic', { hp: 0.6 }], ['Vital Draughts', { sta: 0.8 }]], ['Master Apothecary', { heal: 0.8, regen: 1 }]],
  ['Hexes', '#b07aff', [['Rat King', { mdmg: 2.5, 'a.rats': 3 }], ['Swarm Hunger', { mdmg: 2 }], ['Hex Ward', { resist: 0.35 }], ['Dark Bargain', { leech: 0.35 }], ['Curse Weaver', { vers: 0.4 }], ['Fetid Swarm', { mhp: 3 }], ['Ritual Focus', { cdr: 0.5 }], ['Spirit Mask', { absorb: 3 }]], ['Lord of Vermin', { mdmg: 2, vers: 0.3 }]],
];
T.pugilist = [
  ['Brawler', '#ff8a4a', [['Iron Knuckles', { dmg: 0.8 }], ['Jab Mastery', { 'a.jab': 4 }], ['Knockout Power', { 'a.haymaker': 4 }], ['Bruiser', { crd: 2.5 }], ['Fast Hands', { haste: 0.45 }], ['Find the Chin', { crit: 0.3 }], ['Flurry Mastery', { 'a.flurry': 4 }], ['Blood in the Ring', { leech: 0.3 }]], ['Undisputed Champion', { dmg: 0.6, crit: 0.12 }]],
  ['Iron Body', '#c0c8d8', [['Conditioning', { sta: 1 }], ['Iron Body Mastery', { 'a.ironbody': 4 }], ['Toughened Skin', { armor: 2 }], ['Roll With It', { dodge: 0.45 }], ['Iron Chin', { resist: 0.4 }], ['Second Wind', { hp: 0.6 }], ['Inner Calm', { regen: 3 }], ['Grit', { vers: 0.4 }]], ['Living Weapon', { resist: 0.4, sta: 0.6 }]],
  ['Ringcraft', '#5ad8ff', [['Bob and Weave', { dodge: 0.5 }], ['Uppercut Mastery', { 'a.uppercut': 4, cdr: 0.4 }], ['Stomp Mastery', { 'a.stomp': 4, aoe: 1.5 }], ['Light on Your Feet', { speed: 0.6 }], ['Combination', { haste: 0.3 }], ['Counterpunch', { crit: 0.3 }], ['Ring Generalship', { cdr: 0.5 }], ['Chi Flow', { regen: 3.5 }]], ['Way of the Fist', { haste: 0.25, dmg: 0.4 }]],
];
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
// ---------- the passive tree ----------
// 8,000 nodes, and every hero gets 838 points (two per level, 2 to 420): about a tenth of the tree, so
// builds really differ. Roads run out from the centre; clusters of small nodes ring a notable along the
// way; keystones (big bonus, real drawback) wait at the ends of branches. "Attuned" nodes give each class
// its own bonus. Bump PASSIVE_VERSION whenever the layout changes: heroes on an older layout get their
// points back once.
export const PASSIVE_VERSION = 3;
export const PASSIVE_NODES = 8000;
export const passivePointsAt = L => 2 * Math.max(0, Math.min(L, MAX_LEVEL) - 1);
export const PASSIVE_TOTAL = passivePointsAt(MAX_LEVEL); // 838
const SECT = [
  { name: 'Power', col: '#ff7a4a', smalls: [['pri', 0.5]], adj: ['Savage', 'Mighty', 'Brutal', 'Titanic', 'Ruthless', 'Fierce', 'Iron', 'Raging'], noun: ['Force', 'Grip', 'Onslaught', 'Strength', 'Fury', 'Momentum', 'Might', 'Wrath'],
    notables: [{ pri: 1.5, dmg: 0.5 }, { pri: 2 }, { pri: 1.25, crd: 1.5 }, { pri: 1.5, armor: 1 }, { pri: 1.25, speed: 0.5 }, { pri: 1, dmg: 1 }],
    keys: [['Colossal Might', { pri: 12, speed: -3 }], ['Berserker\'s Oath', { dmg: 10, resist: -4 }], ['Juggernaut', { pri: 8, armor: 8, haste: -4 }], ['Reckless Abandon', { crd: 20, armor: -10 }], ['Giant\'s Blood', { pri: 10, sta: 5, speed: -5 }], ['Endless Rage', { dmg: 6, leech: 1, hp: -6 }]] },
  { name: 'Vitality', col: '#6adf5a', smalls: [['sta', 0.6], ['hp', 0.4]], adj: ['Stalwart', 'Hale', 'Deep', 'Enduring', 'Living', 'Rooted', 'Hearty', 'Ancient'], noun: ['Heart', 'Roots', 'Constitution', 'Lifeblood', 'Vigour', 'Oak', 'Spirit', 'Blood'],
    notables: [{ sta: 2 }, { hp: 1.5, armor: 1 }, { sta: 1.25, leech: 0.25 }, { sta: 1.5, regen: 1.5 }, { hp: 2 }, { sta: 1.5, resist: 0.25 }],
    keys: [['Unbreakable', { sta: 15, dmg: -3 }], ['Blood Pact', { hp: 10, leech: 1, heal: -6 }], ['Undying', { sta: 8, resist: 3, speed: -4 }], ['Mountain\'s Heart', { sta: 20, haste: -5 }], ['Regenerator', { regen: 25, hp: 5, dmg: -3 }], ['Martyr', { hp: 12, absorb: 10, dmg: -5 }]] },
  { name: 'Precision', col: '#ffd24a', smalls: [['crit', 0.2], ['crd', 0.75]], adj: ['Keen', 'Deadly', 'Lethal', 'Exact', 'Piercing', 'Cruel', 'Steady', 'Hawk\'s'], noun: ['Eye', 'Edge', 'Instinct', 'Aim', 'Strike', 'Mark', 'Focus', 'Precision'],
    notables: [{ crit: 0.75, crd: 1.5 }, { crd: 3 }, { crit: 1 }, { crit: 0.6, dmg: 0.5 }, { crd: 2, crit: 0.25 }, { crit: 0.5, aoe: 1 }],
    keys: [['Death\'s Edge', { crit: 6, sta: -4 }], ['Perfect Aim', { crd: 25, crit: -3 }], ['Executioner\'s Creed', { crit: 3, crd: 10, hp: -5 }], ['Precise Ruin', { crit: 8, haste: -4 }], ['Sniper\'s Patience', { crd: 30, speed: -4 }], ['Lucky Strikes', { crit: 5, crd: 5, sta: -6 }]] },
  { name: 'Celerity', col: '#5ad8ff', smalls: [['haste', 0.2], ['speed', 0.15], ['cdr', 0.15]], adj: ['Swift', 'Fleeting', 'Quick', 'Restless', 'Nimble', 'Racing', 'Flowing', 'Wild'], noun: ['Wind', 'Step', 'Current', 'Tempo', 'Stride', 'Rush', 'Flow', 'Pace'],
    notables: [{ haste: 0.75, speed: 0.5 }, { cdr: 1, haste: 0.25 }, { speed: 1.25 }, { haste: 0.5, dodge: 0.3 }, { speed: 0.75, dmg: 0.5 }, { cdr: 1.25 }],
    keys: [['Timeless', { haste: 6, cdr: 4, armor: -6 }], ['Lightning Reflexes', { dodge: 6, haste: 3, sta: -5 }], ['Eternal Motion', { speed: 10, cdr: 6, pri: -4 }], ['Haste of the Wind', { haste: 10, sta: -6 }], ['Quick Study', { cdr: 12, dmg: -4 }], ['Phase Runner', { speed: 15, dodge: 4, armor: -8 }]] },
  { name: 'Warding', col: '#9a9aff', smalls: [['armor', 0.75], ['dodge', 0.15], ['resist', 0.15]], adj: ['Stone', 'Warded', 'Unyielding', 'Guarded', 'Bastion', 'Shrouded', 'Faithful', 'Mirrored'], noun: ['Hide', 'Wall', 'Aegis', 'Ward', 'Shell', 'Guard', 'Bulwark', 'Veil'],
    notables: [{ armor: 3 }, { dodge: 0.75 }, { resist: 0.6, absorb: 2 }, { armor: 2, resist: 0.3 }, { dodge: 0.6, speed: 0.3 }, { absorb: 3 }],
    keys: [['Bastion of Ages', { resist: 5, armor: 10, dmg: -4 }], ['Iron Reflexes', { armor: 20, dodge: -5 }], ['Arcane Shell', { absorb: 25, hp: -6 }], ['Unwavering Stance', { resist: 8, speed: -5 }], ['Mirror Ward', { absorb: 20, dodge: 3, sta: -5 }], ['Fortress', { armor: 30, haste: -6 }]] },
  { name: 'Spirit', col: '#e07aff', smalls: [['heal', 0.5], ['regen', 1], ['dot', 0.75], ['aoe', 0.75], ['leech', 0.06]], adj: ['Lingering', 'Blooming', 'Cascading', 'Hungering', 'Spreading', 'Radiant', 'Withering', 'Soulful'], noun: ['Fate', 'Spring', 'Harvest', 'Rot', 'Bloom', 'Cascade', 'Font', 'Grace'],
    notables: [{ regen: 3, heal: 1 }, { dot: 2.5 }, { aoe: 2.5, dmg: 0.5 }, { leech: 0.3, dmg: 0.5 }, { heal: 2, regen: 1 }, { dot: 1.5, aoe: 1 }],
    keys: [['Soul Siphon', { leech: 3, heal: -5 }], ['Eternal Bloom', { heal: 15, dmg: -5 }], ['Wildfire Heart', { aoe: 20, dot: 10, crit: -3 }], ['Chain Reaction', { aoe: 30, crit: -3 }], ['Lifeweaver', { heal: 20, leech: 1, dmg: -6 }], ['Slow Death', { dot: 30, haste: -4 }]] },
];
// Attuned nodes: the same places in the tree, but each class finds its own bonus there.
const ATTUNE = {
  bulwark: [['Shield Master', { 'a.slam': 15, threat: 10 }], ['Unyielding Bulwark', { armor: 8, resist: 1 }], ['Thunder Lord', { 'a.clap': 20, aoe: 4 }], ['Last Bastion', { hp: 6, 'a.wind2': 20 }], ['Reckless Charge', { 'a.charge': 25, cdr: 3 }], ['Bleeding Edge', { 'a.rend': 20, dot: 5 }], ['Iron Wall', { 'a.wall': 20, absorb: 6 }], ['Warlord\'s Presence', { dmg: 3, sta: 3 }]],
  mender: [['Dawnbringer', { heal: 6, crit: 1 }], ['Radiant Smite', { 'a.smite': 20 }], ['Holy Inferno', { 'a.flame': 20, dot: 5 }], ['Everbloom', { 'a.renew': 20, dot: 4 }], ['Aegis of Light', { 'a.ward': 25, absorb: 8 }], ['Hallowed Chorus', { 'a.hallow': 20 }], ['Judgement Day', { 'a.nova': 20, aoe: 4 }], ['Font of Grace', { regen: 12, heal: 3 }]],
  arcanist: [['Pyromaniac', { 'a.fire': 20, crd: 4 }], ['Glacial Spike', { 'a.lance': 25 }], ['Deep Freeze', { 'a.nova': 25 }], ['Brand Lord', { 'a.brand': 25 }], ['Blinkstorm', { 'a.blink': 30, cdr: 4 }], ['Cataclysm', { 'a.pyro': 20, aoe: 5 }], ['Arcane Surge', { haste: 3, regen: 8 }], ['Spellweaver', { dmg: 4, crit: 1 }]],
  shade: [['Assassin\'s Mark', { 'a.cut': 20, crit: 1 }], ['Evisceration', { 'a.evis': 20, crd: 6 }], ['Venom Master', { 'a.tox': 25, dot: 5 }], ['Shadow Walker', { 'a.step': 30, speed: 3 }], ['Untouchable', { 'a.evade': 20, dodge: 3 }], ['Blade Storm', { 'a.fan': 20, aoe: 5 }], ['Cold Steel', { crd: 8 }], ['Opportunist', { dmg: 4, haste: 1 }]],
  ranger: [['Dead Eye', { 'a.aimed': 20, crd: 5 }], ['Steady Aim', { 'a.steady': 25, regen: 6 }], ['Serpent Lord', { 'a.serpent': 25, dot: 5 }], ['Arrow Storm', { 'a.multi': 20, aoe: 5 }], ['Escape Artist', { 'a.leap': 25, speed: 3 }], ['Hail of Arrows', { 'a.volley': 25 }], ['Hawk Eye', { crit: 2 }], ['Wild Hunt', { dmg: 4, haste: 1 }]],
  duelist: [['Crowd Favourite', { 'a.flourish': 20, crd: 5 }], ['Counter Fighter', { 'a.riposte': 20, dodge: 2 }], ['Arena Roar', { 'a.roar': 25, threat: 10 }], ['Pounce', { 'a.lunge': 25 }], ['Steel Parry', { 'a.parry': 20, armor: 5 }], ['Whirlwind', { 'a.whirl': 20, aoe: 5 }], ['Blood Sport', { leech: 1, dmg: 2 }], ['Pit Champion', { dmg: 3, sta: 3 }]],
  plaguedoctor: [['Black Death', { 'a.miasma': 25, dot: 5 }], ['Plague Darts', { 'a.dart': 20 }], ['Leech Lord', { 'a.leech': 25, leech: 0.8 }], ['Apothecary', { 'a.tonic': 25, heal: 4 }], ['Blight Field', { 'a.field': 25, aoe: 5 }], ['Rat King\'s Court', { 'a.rats': 30, mdmg: 10 }], ['Pestilent Aura', { dot: 6, resist: 1 }], ['Grim Physician', { dmg: 2, heal: 2, regen: 4 }]],
  pugilist: [['Endless Flurry', { 'a.flurry': 25 }], ['Knockout Artist', { 'a.haymaker': 25, crd: 5 }], ['Quick Jabs', { 'a.jab': 20, haste: 1 }], ['Glass Jaw', { 'a.uppercut': 25, crit: 1 }], ['Iron Skin', { 'a.ironbody': 20, armor: 6 }], ['Ground Breaker', { 'a.stomp': 25, aoe: 5 }], ['Chi Mastery', { regen: 12 }], ['Champion\'s Heart', { dmg: 3, sta: 3 }]],
};
const ATTUNE_GENERIC = [['Wanderer\'s Gift', { dmg: 2, sta: 2 }]];
// what a node does for a given class (attuned nodes differ by class; every other node is the same for all)
export function passiveEffect(n, cls) {
  if (n.attune === undefined) return { name: n.name, mod: n.mod };
  const L = ATTUNE[cls] || ATTUNE_GENERIC, [name, mod] = L[n.attune % L.length];
  return { name, mod, attuned: true };
}

const sectorOf = a => Math.floor(((a + Math.PI / 6) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 3)) % 6;
const localOf = a => ((a + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) / (Math.PI / 3);
let PT = null;
export function passiveTree() {
  if (PT) return PT;
  const rng = mulberry32(90210), TARGET = PASSIVE_NODES + 1; // +1: the start
  const R_MAX = 4700, STEP = 58, MIND = 40, KEY_MIN_R = 1300, KEY_GAP = 700, ATTUNED = 96;
  const nodes = [], QUOTA = Math.ceil(PASSIVE_NODES / 6) + 8, secCount = [0, 0, 0, 0, 0, 0];
  const secAt = (x, y) => sectorOf(Math.atan2(y, x));
  // spatial hash so placement checks stay fast with thousands of nodes
  const CS = 80, grid = new Map(), gk = (gx, gy) => (gx + 2000) * 4096 + (gy + 2000);
  const near = (x, y, r) => {
    const gx = Math.floor(x / CS), gy = Math.floor(y / CS);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = grid.get(gk(gx + i, gy + j)); if (l) for (const o of l) if ((o.x - x) ** 2 + (o.y - y) ** 2 < r * r) return o; }
    return null;
  };
  const add = (x, y, p) => {
    const n = { id: nodes.length, x, y, adj: [], ...p }; nodes.push(n);
    if (nodes.length > 1) secCount[secAt(x, y)]++;
    const k = gk(Math.floor(x / CS), Math.floor(y / CS)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n);
    return n;
  };
  const link = (a, b) => { if (a === b || a.adj.includes(b.id)) return; a.adj.push(b.id); b.adj.push(a.id); };
  // a small node takes its section's stat; near a section border it may take the neighbour's
  const small = (x, y) => {
    const a = Math.atan2(y, x), loc = localOf(a); let s = sectorOf(a);
    if ((loc < 0.1 || loc > 0.9) && rng() < 0.5) s = (s + (loc < 0.1 ? 5 : 1)) % 6;
    const S = SECT[s], [k, v] = S.smalls[Math.floor(rng() * S.smalls.length)];
    return { s, col: S.col, name: S.name, mod: { [k]: v } };
  };
  let notableN = 0, attunedN = 0, clusterN = 0;
  const notable = (x, y) => {
    const s = sectorOf(Math.atan2(y, x)), S = SECT[s], i = notableN++;
    // every fifth cluster heart (until there are enough) is attuned: a different bonus for every class
    if (clusterN++ % 3 === 1 && attunedN < ATTUNED) return { s, col: '#ffffff', name: 'Attuned Shrine', mod: {}, attune: attunedN++ };
    return { s, col: S.col, notable: true, name: `${S.adj[i % S.adj.length]} ${S.noun[Math.floor(i / S.adj.length) % S.noun.length]}`, mod: S.notables[i % S.notables.length] };
  };
  const keysUsed = [0, 0, 0, 0, 0, 0], keystones = [];
  const tryKeystone = n => {
    if (n.notable || n.key || n.attune !== undefined || n.start) return false;
    const r = Math.hypot(n.x, n.y); if (r < KEY_MIN_R) return false;
    const s = sectorOf(Math.atan2(n.y, n.x)); if (keysUsed[s] >= 6) return false;
    if (keystones.some(k => (k.x - n.x) ** 2 + (k.y - n.y) ** 2 < KEY_GAP * KEY_GAP)) return false;
    const [nm, md] = SECT[s].keys[keysUsed[s]++];
    Object.assign(n, { s, col: SECT[s].col, key: true, name: nm, mod: md }); keystones.push(n);
    return true;
  };
  // a cluster: a notable (or attuned shrine) inside a ring of small nodes, entered from the road
  const cluster = (from, a, side) => {
    const k = 6 + Math.floor(rng() * 3);
    if (nodes.length + k + 1 > TARGET) return;
    const px = Math.cos(a + side * Math.PI / 2), py = Math.sin(a + side * Math.PI / 2);
    const cx = from.x + px * 112 + Math.cos(a) * 15, cy = from.y + py * 112 + Math.sin(a) * 15;
    if (Math.hypot(cx, cy) > R_MAX || near(cx, cy, 70) || secCount[secAt(cx, cy)] + k + 1 > QUOTA) return false;
    const pos = []; for (let i = 0; i < k; i++) { const t = i / k * Math.PI * 2; pos.push([cx + Math.cos(t) * 54, cy + Math.sin(t) * 54]); }
    if (pos.some(([x, y]) => near(x, y, 36))) return false;
    const c = add(cx, cy, notable(cx, cy));
    const theme = small(cx, cy); // the whole ring shares one stat
    const ring = pos.map(([x, y]) => add(x, y, { ...theme, mod: { ...theme.mod } }));
    ring.forEach((n, i) => { link(n, ring[(i + 1) % k]); if (i % 2 === 0) link(n, c); });
    const byDist = [...ring].sort((p, q) => ((p.x - from.x) ** 2 + (p.y - from.y) ** 2) - ((q.x - from.x) ** 2 + (q.y - from.y) ** 2));
    link(byDist[0], from); if (rng() < 0.5) link(byDist[1], from);
    return true;
  };

  const start = add(0, 0, { start: true, name: 'Wayfarer\'s Heart', mod: {} });
  const inner = [];
  for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2 + 0.05, x = Math.cos(t) * 95, y = Math.sin(t) * 95; const n = add(x, y, small(x, y)); link(start, n); inner.push(n); }
  inner.forEach((n, i) => link(n, inner[(i + 1) % 12]));
  // roads: 24 trunks run to the rim; branches split off them and end in keystones or notables
  const tips = [];
  for (let t = 0; t < 12; t++) {
    const a = Math.floor(t / 2) * Math.PI / 3 + (t % 2 ? 0.27 : -0.27);
    const gap = n => Math.abs(Math.atan2(Math.sin(Math.atan2(n.y, n.x) - a), Math.cos(Math.atan2(n.y, n.x) - a))); // angle difference, wrapping past 180 degrees
    const from = inner.reduce((b, n) => gap(n) < gap(b) ? n : b, inner[0]);
    tips.push({ from, a, len: 0, plan: 1e9, next: 4 + Math.floor(rng() * 4), trunk: true, home: sectorOf(a) });
  }
  while (tips.length && nodes.length < TARGET) {
    const tp = tips.shift();
    let a = tp.a + (rng() - 0.5) * 0.22;
    if (tp.trunk) { const ra = Math.atan2(tp.from.y, tp.from.x); a += Math.atan2(Math.sin(ra - a), Math.cos(ra - a)) * 0.12; } // trunks keep heading outward
    tp.a = a;
    let x = 0, y = 0, ok = false;
    for (const da of tp.trunk ? [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9] : [0, 0.25, -0.25]) {
      x = tp.from.x + Math.cos(a + da) * STEP; y = tp.from.y + Math.sin(a + da) * STEP;
      // a road stays inside its own section, so no section can be walled off by its neighbours
      const r = Math.hypot(x, y);
      if (r <= R_MAX && !near(x, y, MIND) && (r < 200 || secAt(x, y) === tp.home) && secCount[secAt(x, y)] < QUOTA) { ok = true; a += da; break; }
    }
    if (!ok || tp.len >= tp.plan) {
      if (tp.len >= 6 && !tryKeystone(tp.from) && tp.len >= 8 && rng() < 0.35 && !tp.from.key) { const s = sectorOf(Math.atan2(tp.from.y, tp.from.x)), S = SECT[s], i = notableN++; Object.assign(tp.from, { s, col: S.col, notable: true, name: `${S.adj[i % S.adj.length]} ${S.noun[Math.floor(i / S.adj.length) % S.noun.length]}`, mod: S.notables[i % S.notables.length] }); }
      continue;
    }
    const n = add(x, y, small(x, y)); link(tp.from, n); tp.from = n; tp.len++;
    if (--tp.next <= 0) {
      tp.next = 3 + Math.floor(rng() * 5);
      const side = rng() < 0.5 ? 1 : -1;
      if (rng() < 0.8 && !cluster(n, a, side)) cluster(n, a, -side);
      if (Math.hypot(n.x, n.y) > 260 && rng() < 0.55 && tips.length < 600) tips.push({ from: n, a: a + (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.45), len: 0, plan: 10 + Math.floor(rng() * 26), next: 3 + Math.floor(rng() * 4), home: tp.home });
    }
    tips.push(tp);
  }
  // top up to exactly TARGET with short spurs off the roads
  for (let pass = 0; pass < 40 && nodes.length < TARGET; pass++) {
    const short = [0, 1, 2, 3, 4, 5].filter(s => secCount[s] < QUOTA - 8);
    const pool = nodes.filter(b => !b.start && !b.key && b.adj.length <= 4 && (short.length ? short.includes(secAt(b.x, b.y)) : true));
    for (let tries = 0; nodes.length < TARGET && tries < 20000; tries++) {
    const b = pool[Math.floor(rng() * pool.length)];
    if (!b || b.adj.length > 4 || (short.length && secCount[secAt(b.x, b.y)] >= QUOTA - 8)) continue;
    const t = rng() * Math.PI * 2, x = b.x + Math.cos(t) * STEP, y = b.y + Math.sin(t) * STEP;
    if (Math.hypot(x, y) > R_MAX || near(x, y, MIND)) continue;
    link(b, add(x, y, small(x, y)));
    }
  }
  // any section still short of six keystones takes them at its farthest dead ends
  for (let s = 0; s < 6; s++) {
    const ends = nodes.filter(n => !n.start && n.adj.length === 1 && sectorOf(Math.atan2(n.y, n.x)) === s).sort((p, q) => Math.hypot(q.x, q.y) - Math.hypot(p.x, p.y));
    for (const n of ends) { if (keysUsed[s] >= 6) break; tryKeystone(n); }
  }
  // a few side links between neighbouring roads give alternative routes
  for (const n of nodes) {
    if (n.start || n.key) continue;
    const gx = Math.floor(n.x / CS), gy = Math.floor(n.y / CS);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get(gk(gx + i, gy + j)) || []) {
      if (o.id <= n.id || o.key || o.start || n.adj.includes(o.id)) continue;
      const d = Math.hypot(o.x - n.x, o.y - n.y);
      if (d < 72 && rng() < 0.12) link(n, o);
    }
  }
  // join any island back to the nearest reachable node
  for (let pass = 0; pass < 200; pass++) {
    const seen = new Set([0]), q = [0];
    while (q.length) { const c = q.pop(); for (const a of nodes[c].adj) if (!seen.has(a)) { seen.add(a); q.push(a); } }
    const lost = nodes.find(n => !seen.has(n.id)); if (!lost) break;
    let best = nodes[0], bd = 1e18;
    for (const j of seen) { const o = nodes[j]; const d = (o.x - lost.x) ** 2 + (o.y - lost.y) ** 2; if (d < bd) { bd = d; best = o; } }
    link(lost, best);
  }
  PT = { nodes, count: nodes.length - 1, sect: SECT, outer: R_MAX };
  return PT;
}
export function canPassive(alloc, id) {
  const t = passiveTree(), n = t.nodes[id];
  if (!n || n.start || alloc.has(id)) return false;
  return n.adj.some(a => a === 0 || alloc.has(a));
}
// the cheapest route from what you already have to a node: the nodes you would still need to take, in order
export function passivePath(alloc, id) {
  const t = passiveTree(); if (!t.nodes[id] || t.nodes[id].start || alloc.has(id)) return [];
  const prev = new Map(), q = [0, ...alloc]; for (const s of q) prev.set(s, -1);
  for (let i = 0; i < q.length; i++) {
    const c = q[i]; if (c === id) break;
    for (const a of t.nodes[c].adj) if (!prev.has(a)) { prev.set(a, c); q.push(a); }
  }
  if (!prev.has(id)) return [];
  const path = []; for (let c = id; c !== -1 && !alloc.has(c) && c !== 0; c = prev.get(c)) path.unshift(c);
  return path;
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
  for (const id of passives) { const n = pt.nodes[id]; if (n) addMods(m, passiveEffect(n, cls).mod, 1); }
  return m;
}
