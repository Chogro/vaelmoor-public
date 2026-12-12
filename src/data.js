// Game data: factions, races, classes, abilities, zones, creatures, items and professions
export const MAX_LEVEL = 420;
// one curve drives player power, gear and creatures so fights feel the same at every level
export const scale = L => 1 + (L - 1) * 0.25 + ((L - 1) / 40) ** 2;
export const xpNeed = L => Math.round(160 * L ** 1.42 + 240);
export const mobXp = L => Math.round(40 + 14 * L ** 1.32);

export const FACTIONS = {
  concord: { name: 'The Dawn Concord', short: 'Concord', col: '#5b9bff', crest: 'sun', desc: 'Kingdoms of river and mountain, sworn to the old oaths of the dawn.' },
  covenant: { name: 'The Ember Covenant', short: 'Covenant', col: '#ff5a3c', crest: 'flame', desc: 'Clans forged in hardship, bound by fire and the promise of a new age.' },
  accord: { name: 'The Wayfarer Accord', short: 'Accord', col: '#55cf8a', crest: 'leaf', desc: 'Free peoples of shore and wood who trade with both sides and kneel to neither.' },
};
// the Accord is neutral: its members may group with anyone
export const hostileFactions = (a, b) => (a === 'concord' && b === 'covenant') || (a === 'covenant' && b === 'concord');

export const RACES = {
  valeborn: { name: 'Valeborn', fac: 'concord', zone: 'brightmeadow', desc: 'Hardy farmers and knights of the river valleys. Adaptable and steady.',
    body: { h: 1, w: 1 }, skins: ['#f1c7a5', '#d9a47c', '#b07a52', '#7a5034', '#ffd9bd'], hairs: ['#2b1d12', '#6b4423', '#c79a52', '#a33a1c', '#ddd2c0', '#111'], bonus: { sta: 0.03, pri: 0.02 }, trait: '+3% stamina, +2% primary stat' },
  stoneborn: { name: 'Stoneborn', fac: 'concord', zone: 'frostholm', desc: 'Stout mountain folk who carve their halls in living granite.',
    body: { h: 0.8, w: 1.3, beard: 1 }, skins: ['#e9b998', '#c98f6c', '#a86f4f', '#8e5a3e'], hairs: ['#3b2415', '#b45f2a', '#e0c084', '#9a9a9a', '#f0f0f0'], bonus: { armor: 0.08, sta: 0.02 }, trait: '+8% armor, +2% stamina' },
  grimtusk: { name: 'Grimtusk', fac: 'covenant', zone: 'scorchgulch', desc: 'Towering tusked warriors of the red badlands. Fierce and proud.',
    body: { h: 1.16, w: 1.32, tusks: 1 }, skins: ['#6f8a4a', '#5a7540', '#8a8f5a', '#7a6a58', '#4f6b5a'], hairs: ['#111', '#2a1a10', '#5a1d12', '#777'], bonus: { pri: 0.04 }, trait: '+4% primary stat' },
  duskborn: { name: 'Duskborn', fac: 'covenant', zone: 'umbral', desc: 'Long-lived shadow-touched folk of the twilight glades.',
    body: { h: 1.08, w: 0.88, ears: 'long', glow: '#c48cff' }, skins: ['#8f86b6', '#6f6797', '#b2a7c9', '#5b5079', '#7d93b5'], hairs: ['#e8e4f6', '#2a2340', '#7a52b8', '#3c7bd0', '#111'], bonus: { crit: 2 }, trait: '+2% critical strike' },
  vulpin: { name: 'Vulpin', fac: 'accord', zone: 'amberwood', desc: 'Quick, clever fox-folk who roam the autumn woods as traders and scouts.',
    body: { h: 0.86, w: 0.9, ears: 'fox', tail: 1, fur: 1 }, skins: ['#d9772e', '#b9561e', '#e8e2d6', '#8a8a8a', '#3a2a22'], hairs: ['#f4efe6', '#2a1a10', '#d9772e', '#555'], bonus: { haste: 2, speed: 0.03 }, trait: '+2% haste, +3% run speed' },
  lumari: { name: 'Lumari', fac: 'accord', zone: 'glimmer', desc: 'Crystal-skinned wanderers born where starlight met the tide.',
    body: { h: 1.02, w: 0.95, crystal: 1, glow: '#7ff0ff' }, skins: ['#9fd8e8', '#b9b2f0', '#8fe0c0', '#e0c0f0', '#c8e8ff'], hairs: ['#7ff0ff', '#ff9ff0', '#b0ff9f', '#fff09f'], bonus: { heal: 0.04, regen: 0.1 }, trait: '+4% healing, +10% resource regeneration' },
};
export const HAIR_STYLES = ['Short', 'Long', 'Tail', 'Crest', 'Bald'];

// ---------- classes & abilities ----------
// coef multiplies the hero's power; dot/hot spread coef over dur seconds
export const CLASSES = {
  bulwark: { name: 'Bulwark', role: 'Tank', col: '#c79c6e', armor: 'plate', pri: 'str', res: 'rage', weapons: ['sword', 'axe', 'mace'], off: ['shield'], start: { main: 'sword', off: 'shield' },
    desc: 'An armored guardian who draws enemies in and endures their fury. Fills the tank role.', swing: 2.4, auto: 'melee',
    abil: [
      { id: 'slam', name: 'Shield Slam', lvl: 1, icon: 'shield', cd: 6, cost: 0, gen: 15, coef: 1.5, range: 5, threat: 3, desc: 'Bash the target with your shield, generating 15 rage and great threat.' },
      { id: 'rend', name: 'Rending Blow', lvl: 2, icon: 'sword', cost: 20, coef: 1.1, range: 5, dot: { coef: 1.0, dur: 9, name: 'Rend' }, desc: 'A cruel cut that bleeds the target over 9 seconds.' },
      { id: 'clap', name: 'Thunderclap', lvl: 4, icon: 'burst', cd: 8, cost: 25, coef: 0.8, aoe: 8, slow: 0.4, slowDur: 6, threat: 2, desc: 'Strike the ground, damaging and slowing all nearby enemies.' },
      { id: 'charge', name: 'Charge', lvl: 6, icon: 'wind', cd: 15, cost: 0, gen: 20, range: 25, minRange: 6, charge: 1, stun: 1.5, desc: 'Rush to an enemy, stunning it and generating 20 rage. Usable out of melee range.' },
      { id: 'wall', name: 'Shield Wall', lvl: 8, icon: 'shield', cd: 60, cost: 0, self: { dr: 0.5, dur: 8, name: 'Shield Wall' }, gcd: 0, desc: 'Reduce all damage taken by 50% for 8 seconds.' },
      { id: 'wind2', name: 'Second Wind', lvl: 10, icon: 'heart', cd: 90, cost: 0, selfHeal: 0.3, gcd: 0, desc: 'Instantly recover 30% of your health.' },
    ] },
  mender: { name: 'Mender', role: 'Healer', col: '#f2e7b0', armor: 'cloth', pri: 'int', res: 'mana', weapons: ['mace', 'staff'], off: ['tome'], start: { main: 'mace', off: 'tome' },
    desc: 'A channeler of radiant light who mends allies and smites the wicked. Fills the healer role.', swing: 2.6, auto: 'melee',
    abil: [
      { id: 'smite', name: 'Radiant Bolt', lvl: 1, icon: 'star', cast: 1.5, cost: 8, coef: 1.4, range: 35, bolt: [3, 2.6, 1.2], desc: 'Hurl a bolt of light at an enemy.' },
      { id: 'mend', name: 'Mending Light', lvl: 1, icon: 'heart', cast: 1.8, cost: 14, heal: 2.6, range: 40, friendly: 1, desc: 'Heal a friendly target (or yourself) for a large amount.' },
      { id: 'flame', name: 'Sacred Flame', lvl: 2, icon: 'flame', cost: 10, range: 35, dot: { coef: 2.0, dur: 12, name: 'Sacred Flame' }, desc: 'Burn an enemy with holy fire over 12 seconds.' },
      { id: 'renew', name: 'Renewal', lvl: 4, icon: 'leaf', cost: 12, range: 40, friendly: 1, hot: { coef: 3.0, dur: 12, name: 'Renewal' }, desc: 'Heal a friendly target over 12 seconds.' },
      { id: 'ward', name: 'Ward of Light', lvl: 6, icon: 'shield', cd: 12, cost: 15, range: 40, friendly: 1, absorb: 2.4, desc: 'Shield a friendly target, absorbing damage for 15 seconds.' },
      { id: 'hallow', name: 'Hallowed Ground', lvl: 8, icon: 'cross', cd: 20, cost: 25, partyHeal: 1.7, aoe: 20, desc: 'Heal yourself and every party member within 20 yards.' },
      { id: 'nova', name: 'Judgement Nova', lvl: 10, icon: 'burst', cd: 12, cost: 18, coef: 1.0, aoe: 9, desc: 'Radiant energy erupts from you, damaging all nearby enemies.' },
    ] },
  arcanist: { name: 'Arcanist', role: 'Damage', col: '#7ab8ff', armor: 'cloth', pri: 'int', res: 'mana', weapons: ['staff', 'dagger'], off: ['tome'], start: { main: 'staff' },
    desc: 'A scholar of flame and frost who unleashes devastating spells from range.', swing: 2.6, auto: 'melee',
    abil: [
      { id: 'fire', name: 'Firebolt', lvl: 1, icon: 'flame', cast: 2.0, cost: 10, coef: 2.1, range: 35, bolt: [4, 1.6, 0.4], desc: 'Launch a bolt of fire.' },
      { id: 'lance', name: 'Frost Lance', lvl: 2, icon: 'frost', cost: 8, coef: 1.0, range: 35, slow: 0.5, slowDur: 5, bolt: [1, 2.4, 4], desc: 'An instant shard of ice that slows the target by 50%.' },
      { id: 'nova', name: 'Frost Nova', lvl: 4, icon: 'frost', cd: 20, cost: 12, coef: 0.4, aoe: 9, root: 4, desc: 'Freeze all nearby enemies in place for 4 seconds.' },
      { id: 'brand', name: 'Ember Brand', lvl: 6, icon: 'burst', cost: 14, range: 35, dot: { coef: 2.2, dur: 10, name: 'Ember Brand', blast: 1.2 }, desc: 'Brand an enemy with fire; when it fades it explodes, hitting enemies around it.' },
      { id: 'blink', name: 'Blink', lvl: 8, icon: 'wind', cd: 15, cost: 6, blink: 15, gcd: 0, desc: 'Teleport 15 yards forward.' },
      { id: 'pyro', name: 'Pyroclasm', lvl: 10, icon: 'flame', cd: 12, cast: 3.0, cost: 22, coef: 4.2, range: 35, splash: 5, bolt: [5, 1.4, 0.3], desc: 'A huge ball of fire that also burns enemies near the target.' },
    ] },
  shade: { name: 'Shade', role: 'Damage', col: '#f5e663', armor: 'leather', pri: 'agi', res: 'energy', weapons: ['dagger', 'sword'], off: ['dagger'], start: { main: 'dagger', off: 'dagger' },
    desc: 'A swift blade in the dark who builds combo points and finishes foes with lethal strikes.', swing: 1.8, auto: 'melee',
    abil: [
      { id: 'cut', name: 'Sinister Cut', lvl: 1, icon: 'dagger', cost: 40, coef: 1.25, range: 5, combo: 1, desc: 'A vicious strike. Awards 1 combo point.' },
      { id: 'evis', name: 'Eviscerate', lvl: 2, icon: 'skull', cost: 35, coef: 0.9, range: 5, finisher: 1, desc: 'Finishing move: damage grows with each combo point spent.' },
      { id: 'tox', name: 'Toxic Blade', lvl: 4, icon: 'poison', cost: 30, coef: 0.5, range: 5, combo: 1, dot: { coef: 1.8, dur: 12, name: 'Toxin' }, desc: 'Poison the target over 12 seconds. Awards 1 combo point.' },
      { id: 'step', name: 'Shadowstep', lvl: 6, icon: 'eye', cd: 20, cost: 0, range: 25, step: 1, gcd: 0, desc: 'Step through the shadows to appear behind your target.' },
      { id: 'evade', name: 'Evasion', lvl: 8, icon: 'wind', cd: 60, cost: 0, self: { dodge: 50, dur: 10, name: 'Evasion' }, gcd: 0, desc: 'Dodge 50% of attacks for 10 seconds.' },
      { id: 'fan', name: 'Fan of Knives', lvl: 10, icon: 'arrows', cost: 35, coef: 0.75, aoe: 9, combo: 1, desc: 'Throw knives at every enemy around you. Awards 1 combo point.' },
    ] },
  ranger: { name: 'Ranger', role: 'Damage', col: '#9fd36b', armor: 'mail', pri: 'agi', res: 'focus', weapons: ['bow'], off: [], start: { main: 'bow' },
    desc: 'A keen-eyed archer who strikes from afar and never lets prey close the distance.', swing: 2.2, auto: 'ranged',
    abil: [
      { id: 'steady', name: 'Steady Shot', lvl: 1, icon: 'arrow', cast: 1.3, cost: 0, gen: 12, coef: 1.1, range: 38, arrow: 1, desc: 'A careful shot that restores 12 focus.' },
      { id: 'aimed', name: 'Aimed Shot', lvl: 2, icon: 'eye', cast: 2.0, cost: 35, coef: 2.6, range: 38, arrow: 1, desc: 'A powerful aimed shot.' },
      { id: 'serpent', name: 'Serpent Arrow', lvl: 4, icon: 'poison', cost: 15, coef: 0.3, range: 38, arrow: 1, dot: { coef: 2.0, dur: 12, name: 'Serpent Venom' }, desc: 'Venom that damages the target over 12 seconds.' },
      { id: 'multi', name: 'Multi-Shot', lvl: 6, icon: 'arrows', cd: 6, cost: 30, coef: 0.9, range: 38, splash: 10, arrow: 1, desc: 'Fire arrows at your target and up to 4 enemies near it.' },
      { id: 'leap', name: 'Disengage', lvl: 8, icon: 'wind', cd: 15, cost: 0, leap: -14, gcd: 0, desc: 'Leap backwards, away from danger.' },
      { id: 'volley', name: 'Volley', lvl: 10, icon: 'rain', cd: 20, cost: 40, range: 38, volley: { coef: 3.2, dur: 6, r: 8 }, desc: 'Rain arrows on the area around your target for 6 seconds.' },
    ] },
};
// ---------- three more classes: Duelist, Plague Doctor and Pugilist ----------
CLASSES.duelist = { name: 'Duelist', role: 'Bruiser', col: '#e0703a', armor: 'mail', pri: 'str', res: 'rage', combo: 1, weapons: ['sword', 'axe'], off: ['axe', 'sword', 'shield'], start: { main: 'sword', off: 'axe' },
  desc: 'A pit fighter who wades in with a blade in each hand, mixing the Bulwark\'s grit with the Shade\'s killing combinations. Can hold enemies off allies in a pinch.', swing: 2.2, auto: 'melee',
  abil: [
    { id: 'riposte', name: 'Riposte Strike', lvl: 1, icon: 'sword', cost: 0, gen: 12, coef: 1.25, range: 5, combo: 1, desc: 'A quick counter-cut that builds 12 rage and 1 combo point.' },
    { id: 'flourish', name: 'Gladiator\'s Flourish', lvl: 2, icon: 'burst', cost: 30, coef: 0.95, range: 5, finisher: 1, desc: 'Finishing move: a crowd-pleasing flurry whose damage grows with each combo point spent.' },
    { id: 'roar', name: 'Taunting Roar', lvl: 4, icon: 'skull', cd: 10, cost: 10, coef: 0.4, aoe: 8, threat: 4, desc: 'Bellow a challenge, damaging nearby enemies and drawing their attention to you.' },
    { id: 'lunge', name: 'Lunge', lvl: 6, icon: 'wind', cd: 14, cost: 0, gen: 15, range: 20, minRange: 5, charge: 1, chargeCoef: 1.1, stun: 1, desc: 'Leap at an enemy and strike as you land, stunning it briefly and building 15 rage.' },
    { id: 'parry', name: 'Parry Stance', lvl: 8, icon: 'shield', cd: 45, cost: 0, self: { dodge: 40, dr: 0.2, dur: 8, name: 'Parry Stance' }, gcd: 0, desc: 'Turn aside 40% of attacks and take 20% less damage for 8 seconds.' },
    { id: 'whirl', name: 'Whirling Blades', lvl: 10, icon: 'arrows', cost: 25, coef: 0.9, aoe: 6, combo: 1, desc: 'Spin with both blades, cutting every enemy around you. Awards 1 combo point.' },
  ] };
CLASSES.plaguedoctor = { name: 'Plague Doctor', role: 'Damage / Healer', col: '#9adf5a', armor: 'leather', pri: 'int', res: 'mana', mask: 1, weapons: ['staff', 'dagger'], off: ['tome'], start: { main: 'staff' },
  desc: 'A masked witch doctor who spreads rot and fever, bleeds enemies to heal themself, brews bitter cures for allies and calls up swarms of plague rats.', swing: 2.6, auto: 'melee',
  abil: [
    { id: 'dart', name: 'Plague Dart', lvl: 1, icon: 'poison', cast: 1.5, cost: 8, coef: 1.2, range: 35, bolt: [0.8, 2.4, 0.4], dot: { coef: 0.6, dur: 6, name: 'Fever' }, desc: 'Flick a poisoned dart that also leaves a lingering fever.' },
    { id: 'miasma', name: 'Miasma', lvl: 2, icon: 'poison', cost: 10, range: 35, dot: { coef: 2.4, dur: 12, name: 'Miasma' }, desc: 'Choke an enemy in foul vapours for 12 seconds.' },
    { id: 'leech', name: 'Leech Swarm', lvl: 4, icon: 'heart', cd: 10, cost: 14, coef: 0.9, range: 30, splash: 6, drain: 0.5, bolt: [1.6, 0.3, 0.3], desc: 'Loose leeches on an enemy and those near it; half the damage they deal heals you.' },
    { id: 'tonic', name: 'Bitter Tonic', lvl: 6, icon: 'potion', cost: 14, range: 40, friendly: 1, hot: { coef: 3.0, dur: 12, name: 'Bitter Tonic' }, desc: 'A foul-tasting cure that heals a friendly target over 12 seconds.' },
    { id: 'field', name: 'Pestilence Field', lvl: 8, icon: 'rain', cd: 18, cost: 25, range: 35, volley: { coef: 3.0, dur: 8, r: 7, col: [0.6, 2.2, 0.3] }, desc: 'Seed the ground around your target with plague, hurting every enemy inside for 8 seconds.' },
    { id: 'rats', name: 'Rat Swarm', lvl: 10, icon: 'skull', cd: 30, cost: 20, swarm: { kind: 'rat', n: 4, dur: 18 }, desc: 'Call up four plague rats that fight beside you for 18 seconds.' },
  ] };
CLASSES.pugilist = { name: 'Pugilist', role: 'Damage', col: '#ffb04a', armor: 'leather', pri: 'agi', res: 'chi', combo: 1, weapons: ['fist'], off: ['fist'], start: { main: 'fist', off: 'fist' },
  desc: 'A bare-knuckle master who fights with fist weapons on both hands, chaining fast jabs into crushing finishers.', swing: 1.6, auto: 'melee', fists: 1,
  abil: [
    { id: 'jab', name: 'Jab', lvl: 1, icon: 'fist', cost: 25, coef: 1.0, range: 5, combo: 1, desc: 'A lightning jab. Awards 1 combo point.' },
    { id: 'haymaker', name: 'Haymaker', lvl: 2, icon: 'burst', cost: 35, coef: 1.0, range: 5, finisher: 1, desc: 'Finishing move: a wild swing whose damage grows with each combo point spent.' },
    { id: 'flurry', name: 'Flurry of Blows', lvl: 4, icon: 'fist', cost: 40, coef: 1.9, hits: 5, range: 5, combo: 1, desc: 'Five rapid punches. Awards 1 combo point.' },
    { id: 'uppercut', name: 'Rising Uppercut', lvl: 6, icon: 'fist', cd: 15, cost: 20, coef: 1.3, range: 5, stun: 2, desc: 'A rising blow that stuns the target for 2 seconds.' },
    { id: 'ironbody', name: 'Iron Body', lvl: 8, icon: 'shield', cd: 45, cost: 0, self: { dr: 0.3, dodge: 10, dur: 10, name: 'Iron Body' }, gcd: 0, desc: 'Steel yourself: take 30% less damage and dodge 10% more for 10 seconds.' },
    { id: 'stomp', name: 'Earthshaker Stomp', lvl: 10, icon: 'burst', cd: 12, cost: 30, coef: 1.0, aoe: 8, slow: 0.4, slowDur: 5, desc: 'Stamp the ground, damaging and slowing every enemy around you.' },
  ] };
// the summoner's minion kinds (hp and dmg are multipliers, range 0 = melee)
export const MINIONS = {
  knight: { name: 'Bone Knight', kind: 'humanoid', race: 'duskborn', skin: '#d8d4c4', col: '#4a4652', armor: 'plate', legs: '#3a3640', helm: 'plate', helmCol: '#5a5662', pads: '#2a2630', body: 1, weapon: 'sword', size: 0.95, hp: 1.3, dmg: 1, range: 0, speed: 7.5 },
  wolf: { name: 'Spirit Wolf', kind: 'quad', col: '#6aa8e8', size: 0.85, hp: 0.8, dmg: 1.15, range: 0, speed: 10 },
  imp: { name: 'Ember Imp', kind: 'golem', col: '#3a1a10', crystal: '#ff6a1a', size: 0.42, hp: 0.5, dmg: 1.2, range: 16, bolt: [4, 1.4, 0.3], speed: 8 },
  archer: { name: 'Shade Archer', kind: 'humanoid', race: 'duskborn', skin: '#3a3050', col: '#2a2040', armor: 'leather', helm: 'cloth', helmCol: '#1a1428', body: 1, weapon: 'bow', archer: 1, size: 0.95, hp: 0.6, dmg: 1.1, range: 18, arrow: 1, speed: 7.5 },
  golem: { name: 'Stone Guardian', kind: 'golem', col: '#6a6a7a', crystal: '#b080ff', size: 0.85, hp: 2.4, dmg: 0.7, range: 0, speed: 6, taunt: 1 },
  wisp: { name: 'Frost Wisp', kind: 'wisp', col: '#9ff0ff', size: 0.7, hp: 0.5, dmg: 1, range: 16, bolt: [1, 2.4, 4], slow: 1, speed: 8 },
  rat: { name: 'Plague Rat', kind: 'quad', col: '#5a4a32', size: 0.42, hp: 0.35, dmg: 0.7, range: 0, poison: 1, speed: 9.5 },
  spider: { name: 'Void Spider', kind: 'spider', col: '#4a2a6a', size: 0.7, hp: 0.9, dmg: 1, range: 0, poison: 1, speed: 8.5 },
};
export const MINION_KEYS = Object.keys(MINIONS).filter(k => k !== 'rat');
export const ALL_MINION_KEYS = Object.keys(MINIONS);
// 1 minion at level 1, 20 at level 420
export const minionCap = L => 1 + Math.floor((Math.min(L, MAX_LEVEL) - 1) * 19 / (MAX_LEVEL - 1));
export const RES = {
  rage: { name: 'Rage', col: '#d83a2e', start: 0, regen: -2, max: 100 },
  mana: { name: 'Mana', col: '#2f7bff', start: 100, regen: 2.2, max: 100 },
  energy: { name: 'Energy', col: '#ffd52e', start: 100, regen: 10, max: 100 },
  focus: { name: 'Focus', col: '#ff9f2e', start: 100, regen: 5, max: 100 },
  chi: { name: 'Chi', col: '#5affc8', start: 100, regen: 9, max: 100 },
};
export const ARMOR_OF = { plate: 'Plate', mail: 'Mail', leather: 'Leather', cloth: 'Cloth' };

// ---------- zones (one starting zone per race) ----------
// creature kinds: quad, spider, humanoid, golem, wisp. beast = skinnable
export const CREATURES = {
  wolf: { name: 'Meadow Wolf', kind: 'quad', beast: 1, col: '#7b6a58', size: 1, speed: 6.5 },
  boar: { name: 'Bristleback Boar', kind: 'quad', beast: 1, col: '#6a4632', size: 1.05, tusks: 1, speed: 5.5, bulk: 1.3 },
  bandit: { name: 'Hedge Bandit', kind: 'humanoid', col: '#6b3b2a', size: 1, cloth: 1, weapon: 'sword' },
  spider: { name: 'Burrow Spider', kind: 'spider', beast: 1, col: '#3b3228', size: 1, speed: 6 },
  golemM: { name: 'Mossback Golem', kind: 'golem', col: '#6f7a5a', size: 1.2, ore: 1, speed: 4 },
  gorrak: { name: 'Gorrak the Bandit King', kind: 'humanoid', col: '#7a1f18', size: 1.45, weapon: 'axe', boss: 1 },
  fwolf: { name: 'Frostfang Wolf', kind: 'quad', beast: 1, col: '#c9d3dc', size: 1.05, speed: 6.5 },
  bear: { name: 'Snowpelt Bear', kind: 'quad', beast: 1, col: '#e6e2d8', size: 1.6, bulk: 1.5, speed: 5 },
  raider: { name: 'Frostmane Raider', kind: 'humanoid', col: '#3e5a78', size: 1.05, weapon: 'axe', cloth: 1 },
  rime: { name: 'Rime Golem', kind: 'golem', col: '#9fc4dc', size: 1.3, ore: 1, crystal: '#bfe8ff', speed: 4 },
  ispider: { name: 'Icefang Spider', kind: 'spider', beast: 1, col: '#aac4d8', size: 1.1, speed: 6 },
  hrimgar: { name: 'Hrimgar the Glacier Heart', kind: 'golem', col: '#8fbfe0', size: 2.4, crystal: '#dff6ff', boss: 1 },
  jackal: { name: 'Dust Jackal', kind: 'quad', beast: 1, col: '#b8894e', size: 0.9, speed: 7 },
  scorp: { name: 'Scorch Scorpion', kind: 'spider', beast: 1, col: '#9a3a1e', size: 1.2, tail: 1, speed: 5.5 },
  reaver: { name: 'Sandreaver', kind: 'humanoid', col: '#c8a060', size: 1, weapon: 'sword', cloth: 1 },
  ember: { name: 'Ember Golem', kind: 'golem', col: '#3a2a26', size: 1.3, crystal: '#ff6a1a', ore: 1, speed: 4 },
  vulture: { name: 'Carrion Hound', kind: 'quad', beast: 1, col: '#5a4a3a', size: 1, speed: 6.5 },
  pyrax: { name: 'Pyrax the Cinder Tyrant', kind: 'golem', col: '#2a1a16', size: 2.5, crystal: '#ff4a0a', boss: 1 },
  stalker: { name: 'Gloom Stalker', kind: 'quad', beast: 1, col: '#3a3150', size: 1.05, cat: 1, speed: 7 },
  wisp: { name: 'Shadow Wisp', kind: 'wisp', col: '#a070ff', size: 1, speed: 5 },
  nspider: { name: 'Nightweb Spider', kind: 'spider', beast: 1, col: '#2a2238', size: 1.15, speed: 6 },
  cultist: { name: 'Hollow Cultist', kind: 'humanoid', col: '#2a2040', size: 1, weapon: 'staff', cloth: 1, caster: [0.8, 0.4, 2] },
  shard: { name: 'Duskshard Construct', kind: 'golem', col: '#2e2840', size: 1.2, crystal: '#b080ff', ore: 1, speed: 4 },
  veyra: { name: 'Veyra the Moonless', kind: 'humanoid', col: '#1e1630', size: 1.35, weapon: 'staff', boss: 1, caster: [1, 0.4, 3] },
  rboar: { name: 'Ridgeback Boar', kind: 'quad', beast: 1, col: '#7a4a2a', size: 1.05, tusks: 1, bulk: 1.3, speed: 5.5 },
  lynx: { name: 'Amber Lynx', kind: 'quad', beast: 1, col: '#c8843a', size: 0.95, cat: 1, speed: 7 },
  tspider: { name: 'Thornback Spider', kind: 'spider', beast: 1, col: '#5a4a1a', size: 1.1, speed: 6 },
  poacher: { name: 'Hollow Poacher', kind: 'humanoid', col: '#4a5a2a', size: 1, weapon: 'bow', cloth: 1, archer: 1 },
  brute: { name: 'Bramble Brute', kind: 'golem', col: '#5a3a1e', size: 1.35, crystal: '#9adf4a', ore: 1, speed: 4 },
  grumble: { name: 'Old Grumblebark', kind: 'golem', col: '#4a3020', size: 2.6, crystal: '#ffb040', boss: 1 },
  crab: { name: 'Shellback Crab', kind: 'spider', beast: 1, col: '#c84a3a', size: 1, crab: 1, speed: 5 },
  cwisp: { name: 'Glimmer Wisp', kind: 'wisp', col: '#7ff0ff', size: 1, speed: 5 },
  lurker: { name: 'Reef Lurker', kind: 'quad', beast: 1, col: '#3a6a6a', size: 1.1, speed: 6 },
  tide: { name: 'Tidecaller Zealot', kind: 'humanoid', col: '#1e5a7a', size: 1, weapon: 'staff', cloth: 1, caster: [0.3, 1.6, 3] },
  sgolem: { name: 'Prism Golem', kind: 'golem', col: '#6a7a9a', size: 1.3, crystal: '#ff9ff0', ore: 1, speed: 4 },
  thalassa: { name: 'Thalassa the Prism Queen', kind: 'golem', col: '#4a5a8a', size: 2.5, crystal: '#9ff0ff', boss: 1 },
};

// biome look and the camps; camp levels climb with distance from town. Each zone covers levels 1 to 12.
export const ZONES = {
  brightmeadow: { name: 'Brightmeadow Vale', race: 'valeborn', town: 'Ashford', seed: 11, sub: 'Valeborn homeland',
    look: { grass: '#5d8a2e', grass2: '#9aa83a', dirt: '#7a5e3e', rock: '#8a8478', top: '#5d8a2e', fog: '#b9cde0', water: '#2a6a7a', leaf: ['#4e7a24', '#6a8f2a', '#3f6a1e'], tree: 'oak', tree2: 'pine', trees: 1, hills: 1, sun: 0.33, flowers: ['#f2e66a', '#ffffff', '#d85a8a'], build: 'timber', roof: '#8a3a2a' },
    foes: ['wolf', 'boar', 'bandit', 'spider', 'golemM'], boss: 'gorrak' },
  frostholm: { name: 'Frostholm Reach', race: 'stoneborn', town: 'Kharum Gate', seed: 22, sub: 'Stoneborn homeland',
    look: { grass: '#e8eef4', grass2: '#c8d4dc', dirt: '#8a8f94', rock: '#6f747a', top: '#f4f8fc', fog: '#d4e0ec', water: '#3a6a8a', leaf: ['#2a4a3a', '#33503f', '#22402f'], tree: 'pine', tree2: 'pine', trees: 0.9, hills: 1.6, snow: 1, sun: 0.3, flowers: [], build: 'stone', roof: '#4a5a6a' },
    foes: ['fwolf', 'ispider', 'raider', 'bear', 'rime'], boss: 'hrimgar' },
  scorchgulch: { name: 'Scorchgulch Badlands', race: 'grimtusk', town: "Gor'thak", seed: 33, sub: 'Grimtusk homeland',
    look: { grass: '#a8743a', grass2: '#c89a52', dirt: '#b8683a', rock: '#9a4a2a', top: '#c88a4a', fog: '#e8c49a', water: '#3a7a6a', leaf: ['#6a7a2a', '#8a8a3a', '#5a6a2a'], tree: 'dead', tree2: 'palm', trees: 0.35, hills: 1.3, mesa: 1, sun: 0.36, flowers: ['#e8a03a'], build: 'hut', roof: '#8a3a1a', sparse: 1 },
    foes: ['jackal', 'scorp', 'reaver', 'vulture', 'ember'], boss: 'pyrax' },
  umbral: { name: 'Umbral Glade', race: 'duskborn', town: 'Nightbloom', seed: 44, sub: 'Duskborn homeland',
    look: { grass: '#2e3a5a', grass2: '#4a3a6a', dirt: '#3a2e40', rock: '#4a4a5a', top: '#2e3a5a', fog: '#3a3a6a', water: '#2a2a5a', leaf: ['#5a3a8a', '#3a4a8a', '#7a4aa0'], tree: 'oak', tree2: 'pine', trees: 1.2, hills: 0.9, dusk: 1, sun: 0.235, flowers: ['#8affff', '#c48cff'], build: 'elven', roof: '#3a2a6a', glow: 1 },
    foes: ['stalker', 'wisp', 'nspider', 'cultist', 'shard'], boss: 'veyra' },
  amberwood: { name: 'Amberwood Hollow', race: 'vulpin', town: 'Thistledown', seed: 55, sub: 'Vulpin homeland',
    look: { grass: '#8a7a2a', grass2: '#b8862a', dirt: '#6a4a2a', rock: '#7a7060', top: '#8a7a2a', fog: '#e0c8a0', water: '#3a5a4a', leaf: ['#d86a1a', '#e8a02a', '#b8401a', '#c8c02a'], tree: 'birch', tree2: 'oak', trees: 1.3, hills: 1, sun: 0.3, flowers: ['#ffffff', '#e8402a'], build: 'timber', roof: '#5a6a2a' },
    foes: ['rboar', 'lynx', 'poacher', 'tspider', 'brute'], boss: 'grumble' },
  glimmer: { name: 'Glimmering Strand', race: 'lumari', town: 'Prismhaven', seed: 66, sub: 'Lumari homeland',
    look: { grass: '#4a9a5a', grass2: '#8ac07a', dirt: '#e0d0a0', rock: '#8a8aa0', top: '#4a9a5a', fog: '#c8e8f0', water: '#1a7a9a', leaf: ['#3a9a5a', '#5ab06a', '#2a8a6a'], tree: 'palm', tree2: 'oak', trees: 0.7, hills: 0.8, coast: 1, crystals: 1, sun: 0.34, flowers: ['#ff9ff0', '#9ff0ff'], build: 'crystal', roof: '#5a8ac0' },
    foes: ['crab', 'cwisp', 'tide', 'lurker', 'sgolem'], boss: 'thalassa' },
};
export const ZONE_IDS = Object.keys(ZONES);
export const zoneFaction = z => ZONES[z].race ? RACES[ZONES[z].race].fac : 'accord';

// ---------- items ----------
export const QUAL = [
  { name: 'Poor', col: '#9d9d9d', m: 0.6 }, { name: 'Common', col: '#ffffff', m: 0.8 }, { name: 'Uncommon', col: '#1eff00', m: 1 },
  { name: 'Rare', col: '#0070dd', m: 1.25 }, { name: 'Epic', col: '#a335ee', m: 1.55 }, { name: 'Legendary', col: '#ff8000', m: 2 },
];
export const SLOTS = ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet', 'neck', 'ring', 'main', 'off'];
export const SLOT_NAME = { head: 'Head', shoulders: 'Shoulders', chest: 'Chest', hands: 'Hands', legs: 'Legs', feet: 'Feet', neck: 'Neck', ring: 'Ring', main: 'Main hand', off: 'Off hand' };
export const SLOT_M = { head: 1, shoulders: 0.75, chest: 1, hands: 0.75, legs: 1, feet: 0.75, neck: 0.6, ring: 0.6, main: 1, off: 0.6 };
export const ARMOR_M = { cloth: 1, leather: 2, mail: 3.2, plate: 4.8 };
export const WEAPONS = {
  sword: { name: 'Sword', speed: 2.4, hands: 1 }, axe: { name: 'Axe', speed: 2.6, hands: 1 }, mace: { name: 'Mace', speed: 2.6, hands: 1 },
  dagger: { name: 'Dagger', speed: 1.8, hands: 1 }, fist: { name: 'Cestus', speed: 1.7, hands: 1 }, staff: { name: 'Staff', speed: 3, hands: 2 }, bow: { name: 'Bow', speed: 2.6, hands: 2 },
  shield: { name: 'Shield', off: 1 }, tome: { name: 'Tome', off: 1 },
};
export const PIECE = {
  head: { cloth: 'Hood', leather: 'Cowl', mail: 'Coif', plate: 'Helm' },
  shoulders: { cloth: 'Mantle', leather: 'Shoulderpads', mail: 'Spaulders', plate: 'Pauldrons' },
  chest: { cloth: 'Robe', leather: 'Jerkin', mail: 'Hauberk', plate: 'Breastplate' },
  hands: { cloth: 'Gloves', leather: 'Grips', mail: 'Gauntlets', plate: 'Handguards' },
  legs: { cloth: 'Leggings', leather: 'Breeches', mail: 'Legguards', plate: 'Legplates' },
  feet: { cloth: 'Slippers', leather: 'Boots', mail: 'Sabatons', plate: 'Greatboots' },
  neck: { any: 'Pendant' }, ring: { any: 'Band' },
};
export const PREFIX = ['Worn', 'Sturdy', 'Fine', 'Polished', 'Runed', 'Gleaming', 'Ancient', 'Exalted'];
export const SUFFIX = { str: ['of the Bear', 'of Might', 'of the Bastion'], agi: ['of the Fox', 'of the Falcon', 'of Swiftness'], int: ['of the Owl', 'of Insight', 'of the Sage'] };

// ---------- professions ----------
export const PROFS = {
  mining: { name: 'Mining', kind: 'gather', icon: 'pick', desc: 'Gather ore and gems from mineral veins. Feeds Smithing and Jewelcrafting.' },
  herbalism: { name: 'Herbalism', kind: 'gather', icon: 'leaf', desc: 'Pick herbs in the wild. Feeds Alchemy.' },
  skinning: { name: 'Skinning', kind: 'gather', icon: 'hide', desc: 'Skin slain beasts for hides. Feeds Leatherworking.' },
  smithing: { name: 'Smithing', kind: 'craft', icon: 'anvil', desc: 'Forge plate armor, weapons and shields.' },
  leatherworking: { name: 'Leatherworking', kind: 'craft', icon: 'hide', desc: 'Craft leather and mail armor and bows.' },
  tailoring: { name: 'Tailoring', kind: 'craft', icon: 'needle', desc: 'Sew cloth armor and tomes from cloth found on humanoids.' },
  alchemy: { name: 'Alchemy', kind: 'craft', icon: 'flask', desc: 'Brew potions, elixirs and flasks. Flasks last an hour and survive death.' },
  jewelcrafting: { name: 'Jewelcrafting', kind: 'craft', icon: 'gem', desc: 'Cut gems and craft rings and pendants.' },
  cooking: { name: 'Cooking', kind: 'craft', icon: 'pot', secondary: 1, desc: 'Cook food that grants a Well Fed bonus. Anyone can learn it.' },
  fishing: { name: 'Fishing', kind: 'gather', icon: 'fish', secondary: 1, desc: 'Fish from schools in open water. Anyone can learn it.' },
};
export const PRIMARY_PROF_MAX = 2;
export const PROF_MAX = 450;
// materials live in a separate reagent bag
export const MATS = {
  ore1: { name: 'Copperite Ore', col: '#c87a4a', icon: 'ore', price: 4 },
  bar1: { name: 'Copperite Bar', col: '#e09a5a', icon: 'bar', price: 10 },
  gem1: { name: 'Rough Sunstone', col: '#ffcf3a', icon: 'gem', price: 18 },
  gemc1: { name: 'Cut Sunstone', col: '#ffe06a', icon: 'gem', price: 40 },
  stone1: { name: 'Rough Stone', col: '#9a9a9a', icon: 'ore', price: 2 },
  herb1: { name: 'Sunpetal', col: '#f2d23a', icon: 'herb', price: 4 },
  herb2: { name: 'Mireroot', col: '#6a8a3a', icon: 'herb', price: 5 },
  herb3: { name: 'Frostbloom', col: '#9ad8ff', icon: 'herb', price: 8 },
  hide1: { name: 'Thin Hide', col: '#a8784a', icon: 'hide', price: 4 },
  leather1: { name: 'Cured Leather', col: '#8a5a32', icon: 'hide', price: 10 },
  cloth1: { name: 'Linen Scrap', col: '#d8ccb0', icon: 'cloth', price: 3 },
  bolt1: { name: 'Bolt of Linen', col: '#efe4c8', icon: 'cloth', price: 8 },
  meat1: { name: 'Raw Beast Meat', col: '#c84a4a', icon: 'meat', price: 2 },
  fish1: { name: 'Silverscale Trout', col: '#a8c8d8', icon: 'fish', price: 3 },
  vial: { name: 'Crystal Vial', col: '#c8f0ff', icon: 'vial', price: 1, vendor: 1 },
  spice: { name: 'Wayfarer Spices', col: '#d8642a', icon: 'herb', price: 1, vendor: 1 },
  thread: { name: 'Coarse Thread', col: '#e8e0c8', icon: 'cloth', price: 1, vendor: 1 },
  flux: { name: 'Smelting Flux', col: '#8ab8c8', icon: 'ore', price: 2, vendor: 1 },
};
// consumables: potions (instant, shared 60s cooldown), elixirs (30 min), flasks (60 min, persist through death), food
export const CONSUM = {
  hpot1: { name: 'Minor Healing Potion', q: 1, icon: 'potion', col: '#e8322a', kind: 'potion', heal: 0.35, desc: 'Instantly restores 35% of your health.', price: 12 },
  mpot1: { name: 'Minor Mana Potion', q: 1, icon: 'potion', col: '#3a6aff', kind: 'potion', mana: 0.45, desc: 'Instantly restores 45% of your mana, rage, energy or focus.', price: 12 },
  elix1: { name: 'Elixir of Minor Might', q: 2, icon: 'potion', col: '#ff9a2a', kind: 'elixir', buff: { pri: 0.08 }, dur: 1800, desc: '+8% primary stat for 30 minutes.', price: 30 },
  elix2: { name: 'Elixir of Fortitude', q: 2, icon: 'potion', col: '#4ad85a', kind: 'elixir', buff: { sta: 0.1 }, dur: 1800, desc: '+10% stamina for 30 minutes.', price: 30 },
  flask1: { name: 'Flask of the Unbroken', q: 3, icon: 'flask', col: '#5ad8ff', kind: 'flask', buff: { sta: 0.15, armor: 0.1 }, dur: 3600, desc: '+15% stamina and +10% armor for 1 hour. Persists through death.', price: 80 },
  flask2: { name: 'Flask of Wildfire', q: 3, icon: 'flask', col: '#ff5a2a', kind: 'flask', buff: { dmg: 0.1, crit: 3 }, dur: 3600, desc: '+10% damage and +3% critical strike for 1 hour. Persists through death.', price: 80 },
  flask3: { name: 'Flask of Still Waters', q: 3, icon: 'flask', col: '#c89aff', kind: 'flask', buff: { heal: 0.12, regen: 0.3 }, dur: 3600, desc: '+12% healing and +30% resource regeneration for 1 hour. Persists through death.', price: 80 },
  food1: { name: 'Grilled Trout', q: 1, icon: 'food', col: '#d8a85a', kind: 'food', buff: { sta: 0.06 }, dur: 1800, desc: 'Well Fed: +6% stamina for 30 minutes. Eat out of combat.', price: 6 },
  food2: { name: 'Spiced Beast Skewer', q: 1, icon: 'food', col: '#c85a3a', kind: 'food', buff: { pri: 0.05 }, dur: 1800, desc: 'Well Fed: +5% primary stat for 30 minutes. Eat out of combat.', price: 6 },
  food3: { name: 'Hearty Wayfarer Stew', q: 2, icon: 'food', col: '#a86a3a', kind: 'food', buff: { pri: 0.05, sta: 0.05, haste: 2 }, dur: 1800, desc: 'Well Fed: +5% primary, +5% stamina, +2% haste for 30 minutes.', price: 14 },
  bread: { name: 'Traveler\'s Bread', q: 1, icon: 'food', col: '#e0c080', kind: 'regen', desc: 'Restores health and mana quickly while you sit and eat out of combat.', price: 2, vendor: 1 },
};
// recipes: skill = level learned; crafting gives skill until the recipe turns grey (skill + 40)
// item recipes make gear one quality above what drops at that level, so crafting is worth the effort
export const RECIPES = [
  { id: 'r_bar1', prof: 'smithing', skill: 1, name: 'Smelt Copperite', mats: { ore1: 2, flux: 1 }, out: { mat: 'bar1', n: 1 } },
  { id: 'r_sw1', prof: 'smithing', skill: 10, name: 'Copperite Longsword', mats: { bar1: 6, leather1: 1 }, out: { gear: 'main', type: 'sword', ilvl: 12, q: 3, stat: 'str' } },
  { id: 'r_ax1', prof: 'smithing', skill: 15, name: 'Copperite Waraxe', mats: { bar1: 6, stone1: 2 }, out: { gear: 'main', type: 'axe', ilvl: 12, q: 3, stat: 'str' } },
  { id: 'r_mc1', prof: 'smithing', skill: 20, name: 'Copperite Mace', mats: { bar1: 6, gem1: 1 }, out: { gear: 'main', type: 'mace', ilvl: 12, q: 3, stat: 'int' } },
  { id: 'r_dg1', prof: 'smithing', skill: 25, name: 'Copperite Stiletto', mats: { bar1: 4, leather1: 1 }, out: { gear: 'main', type: 'dagger', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_fist1', prof: 'smithing', skill: 22, name: 'Copperite Knuckles', mats: { bar1: 5, leather1: 1 }, out: { gear: 'main', type: 'fist', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_sh1', prof: 'smithing', skill: 30, name: 'Copperite Kite Shield', mats: { bar1: 8 }, out: { gear: 'off', type: 'shield', ilvl: 12, q: 3, stat: 'str' } },
  { id: 'r_ph1', prof: 'smithing', skill: 35, name: 'Copperite Helm', mats: { bar1: 6 }, out: { gear: 'head', type: 'plate', ilvl: 12, q: 3, stat: 'str' } },
  { id: 'r_pc1', prof: 'smithing', skill: 45, name: 'Copperite Breastplate', mats: { bar1: 10 }, out: { gear: 'chest', type: 'plate', ilvl: 13, q: 3, stat: 'str' } },
  { id: 'r_pl1', prof: 'smithing', skill: 55, name: 'Copperite Legplates', mats: { bar1: 9 }, out: { gear: 'legs', type: 'plate', ilvl: 13, q: 3, stat: 'str' } },
  { id: 'r_ps1', prof: 'smithing', skill: 65, name: 'Copperite Pauldrons', mats: { bar1: 7, gemc1: 1 }, out: { gear: 'shoulders', type: 'plate', ilvl: 14, q: 3, stat: 'str' } },
  { id: 'r_lea1', prof: 'leatherworking', skill: 1, name: 'Cure Leather', mats: { hide1: 2, spice: 1 }, out: { mat: 'leather1', n: 1 } },
  { id: 'r_lh1', prof: 'leatherworking', skill: 10, name: 'Trailblazer Cowl', mats: { leather1: 5, thread: 1 }, out: { gear: 'head', type: 'leather', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_lc1', prof: 'leatherworking', skill: 20, name: 'Trailblazer Jerkin', mats: { leather1: 8, thread: 2 }, out: { gear: 'chest', type: 'leather', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_bow1', prof: 'leatherworking', skill: 25, name: 'Hornwood Recurve', mats: { leather1: 5, bar1: 2, thread: 2 }, out: { gear: 'main', type: 'bow', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_fist2', prof: 'leatherworking', skill: 30, name: 'Brawler\'s Handwraps', mats: { leather1: 5, bar1: 1, thread: 2 }, out: { gear: 'off', type: 'fist', ilvl: 12, q: 3, stat: 'agi' } },
  { id: 'r_mc2', prof: 'leatherworking', skill: 35, name: 'Ringlink Hauberk', mats: { leather1: 6, bar1: 4 }, out: { gear: 'chest', type: 'mail', ilvl: 13, q: 3, stat: 'agi' } },
  { id: 'r_ml1', prof: 'leatherworking', skill: 45, name: 'Ringlink Legguards', mats: { leather1: 6, bar1: 3 }, out: { gear: 'legs', type: 'mail', ilvl: 13, q: 3, stat: 'agi' } },
  { id: 'r_ll1', prof: 'leatherworking', skill: 55, name: 'Trailblazer Breeches', mats: { leather1: 7, thread: 2 }, out: { gear: 'legs', type: 'leather', ilvl: 13, q: 3, stat: 'agi' } },
  { id: 'r_lf1', prof: 'leatherworking', skill: 65, name: 'Pathfinder Boots', mats: { leather1: 6, gemc1: 1 }, out: { gear: 'feet', type: 'leather', ilvl: 14, q: 3, stat: 'agi' } },
  { id: 'r_bolt1', prof: 'tailoring', skill: 1, name: 'Bolt of Linen', mats: { cloth1: 3 }, out: { mat: 'bolt1', n: 1 } },
  { id: 'r_th1', prof: 'tailoring', skill: 10, name: 'Embroidered Hood', mats: { bolt1: 4, thread: 1 }, out: { gear: 'head', type: 'cloth', ilvl: 12, q: 3, stat: 'int' } },
  { id: 'r_tc1', prof: 'tailoring', skill: 20, name: 'Embroidered Robe', mats: { bolt1: 7, thread: 2 }, out: { gear: 'chest', type: 'cloth', ilvl: 12, q: 3, stat: 'int' } },
  { id: 'r_tome1', prof: 'tailoring', skill: 30, name: 'Bound Spellbook', mats: { bolt1: 4, leather1: 1, gem1: 1 }, out: { gear: 'off', type: 'tome', ilvl: 12, q: 3, stat: 'int' } },
  { id: 'r_tl1', prof: 'tailoring', skill: 40, name: 'Embroidered Leggings', mats: { bolt1: 6, thread: 2 }, out: { gear: 'legs', type: 'cloth', ilvl: 13, q: 3, stat: 'int' } },
  { id: 'r_st1', prof: 'tailoring', skill: 50, name: 'Woven Starstaff', mats: { bolt1: 5, bar1: 3, gemc1: 1 }, out: { gear: 'main', type: 'staff', ilvl: 13, q: 3, stat: 'int' } },
  { id: 'r_tm1', prof: 'tailoring', skill: 60, name: 'Embroidered Mantle', mats: { bolt1: 6, gemc1: 1 }, out: { gear: 'shoulders', type: 'cloth', ilvl: 14, q: 3, stat: 'int' } },
  { id: 'r_hp1', prof: 'alchemy', skill: 1, name: 'Minor Healing Potion', mats: { herb1: 2, vial: 1 }, out: { con: 'hpot1', n: 2 } },
  { id: 'r_mp1', prof: 'alchemy', skill: 10, name: 'Minor Mana Potion', mats: { herb2: 2, vial: 1 }, out: { con: 'mpot1', n: 2 } },
  { id: 'r_el1', prof: 'alchemy', skill: 25, name: 'Elixir of Minor Might', mats: { herb1: 2, herb2: 2, vial: 1 }, out: { con: 'elix1', n: 1 } },
  { id: 'r_el2', prof: 'alchemy', skill: 35, name: 'Elixir of Fortitude', mats: { herb2: 3, herb3: 1, vial: 1 }, out: { con: 'elix2', n: 1 } },
  { id: 'r_fl1', prof: 'alchemy', skill: 50, name: 'Flask of the Unbroken', mats: { herb2: 4, herb3: 3, gem1: 1, vial: 1 }, out: { con: 'flask1', n: 1 } },
  { id: 'r_fl2', prof: 'alchemy', skill: 55, name: 'Flask of Wildfire', mats: { herb1: 5, herb3: 3, gem1: 1, vial: 1 }, out: { con: 'flask2', n: 1 } },
  { id: 'r_fl3', prof: 'alchemy', skill: 60, name: 'Flask of Still Waters', mats: { herb1: 3, herb2: 3, herb3: 3, vial: 1 }, out: { con: 'flask3', n: 1 } },
  { id: 'r_cut1', prof: 'jewelcrafting', skill: 1, name: 'Cut Sunstone', mats: { gem1: 1 }, out: { mat: 'gemc1', n: 1 } },
  { id: 'r_rg1', prof: 'jewelcrafting', skill: 10, name: 'Copperite Band', mats: { bar1: 2, gemc1: 1 }, out: { gear: 'ring', type: 'jewel', ilvl: 12, q: 3, stat: 'any' } },
  { id: 'r_nk1', prof: 'jewelcrafting', skill: 25, name: 'Sunstone Pendant', mats: { bar1: 2, gemc1: 2 }, out: { gear: 'neck', type: 'jewel', ilvl: 13, q: 3, stat: 'any' } },
  { id: 'r_rg2', prof: 'jewelcrafting', skill: 50, name: 'Radiant Sunstone Ring', mats: { bar1: 3, gemc1: 3 }, out: { gear: 'ring', type: 'jewel', ilvl: 15, q: 4, stat: 'any' } },
  { id: 'r_fd1', prof: 'cooking', skill: 1, name: 'Grilled Trout', mats: { fish1: 1, spice: 1 }, out: { con: 'food1', n: 2 } },
  { id: 'r_fd2', prof: 'cooking', skill: 15, name: 'Spiced Beast Skewer', mats: { meat1: 2, spice: 1 }, out: { con: 'food2', n: 2 } },
  { id: 'r_fd3', prof: 'cooking', skill: 40, name: 'Hearty Wayfarer Stew', mats: { meat1: 2, fish1: 1, herb1: 1, spice: 1 }, out: { con: 'food3', n: 2 } },
];

// ---------- endgame: Paragon levels and Greater Rifts ----------
// Past level 420, experience goes into Paragon levels (up to 10,000). Each Paragon level gives one point,
// cycling through Core, Offense, Defense and Utility like Diablo 3. Points can be moved freely.
export const PARAGON_MAX = 10000;
export const paragonNeed = p => Math.round(mobXp(MAX_LEVEL) * (20 + p * 0.6)); // about 20 level-420 kills at first
export const PARAGON_CATS = [
  { id: 'core', name: 'Core', col: '#e0c070', stats: [
    { id: 'pri', name: 'Primary stat', per: 10, cap: 0, flat: true }, { id: 'sta', name: 'Stamina', per: 10, cap: 0, flat: true },
    { id: 'speed', name: 'Movement speed', per: 0.5, cap: 50, unit: '%' }, { id: 'regen', name: 'Resource regeneration', per: 1, cap: 50, unit: '%' }] },
  { id: 'off', name: 'Offense', col: '#ff7a5a', stats: [
    { id: 'haste', name: 'Haste', per: 0.2, cap: 50, unit: '%' }, { id: 'cdr', name: 'Cooldown reduction', per: 0.2, cap: 50, unit: '%' },
    { id: 'crit', name: 'Critical strike chance', per: 0.1, cap: 50, unit: '%' }, { id: 'crd', name: 'Critical damage', per: 1, cap: 50, unit: '%' }] },
  { id: 'def', name: 'Defense', col: '#7aa8ff', stats: [
    { id: 'hp', name: 'Maximum health', per: 0.5, cap: 50, unit: '%' }, { id: 'armor', name: 'Armor', per: 0.5, cap: 50, unit: '%' },
    { id: 'resist', name: 'Damage reduction', per: 0.1, cap: 50, unit: '%' }, { id: 'dodge', name: 'Dodge', per: 0.1, cap: 50, unit: '%' }] },
  { id: 'util', name: 'Utility', col: '#7ae08a', stats: [
    { id: 'aoe', name: 'Area damage', per: 1, cap: 50, unit: '%' }, { id: 'leech', name: 'Life on hit', per: 0.02, cap: 50, unit: '% of damage' },
    { id: 'gold', name: 'Gold find', per: 1, cap: 50, unit: '%' }, { id: 'dot', name: 'Damage over time', per: 1, cap: 50, unit: '%' }] },
];
// points a category has earned by a Paragon level (category ci gets levels ci+1, ci+5, ci+9, ...)
export const paragonPointsIn = (level, ci) => level - 1 >= ci ? Math.floor((level - 1 - ci) / 4) + 1 : 0;

// Greater Rifts 1 to 150. Rift monsters are always level 420 and never scale with Paragon:
// only the rift level makes them tougher (about 60x health and 15x damage at GR 150).
export const GR_MAX = 150, GR_TIME = 15 * 60, RIFT_PROGRESS = 160;
export const grHp = gr => 1.028 ** (gr - 1);
export const grDmg = gr => 1.0185 ** (gr - 1);
export const grXp = gr => 1 + gr * 0.15;
export const grItemLevel = gr => MAX_LEVEL + Math.min(30, Math.floor(gr / 5)); // 420, rising to 450
export const grLegendary = gr => Math.min(0.6, 0.08 + gr * 0.0035); // chance a rift reward is Legendary
export const RIFT_FOES = Object.keys(CREATURES).filter(k => !CREATURES[k].boss);
export const RIFT_BOSSES = Object.keys(CREATURES).filter(k => CREATURES[k].boss);
// the rift arena: borrows a homeland's look each time a rift opens (filled in by rift.js); never in the flight list
ZONES.rift = { name: 'Greater Rift', race: null, town: 'the Rift', seed: 777, sub: 'Greater Rift', rift: true, look: ZONES.umbral.look, foes: RIFT_FOES.slice(0, 5), boss: RIFT_BOSSES[0] };
