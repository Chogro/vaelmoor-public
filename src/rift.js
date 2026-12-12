// Greater Rifts: an arena that keeps throwing monster packs at you, a progress bar, a Rift Guardian at 100%,
// and a 15-minute clock. Rift monsters are always level 420 and never scale with Paragon; only the rift
// level (1 to 150) makes them tougher.
// Parties run rifts together: the leader's game is in charge of the rift (which monsters exist, progress,
// the clock and the Guardian) and publishes it; every member's game mirrors that, and hits, kills and
// heals are shared as everywhere else. If the leader leaves, whoever is still inside carries on alone.
import { G, on, emit, clamp, rr, ri, pick, mulberry32 } from './util.js';
import { GR_MAX, GR_TIME, RIFT_PROGRESS, RIFT_FOES, RIFT_BOSSES, CREATURES, ZONES, ZONE_IDS, MAX_LEVEL, SLOTS, grXp, grItemLevel, grLegendary, mobXp, scale } from './data.js';
import { C, S, gainXp, addGold, addItem, makeItem, fmtMoney } from './game.js';
import { W, terrainHeight, inWater } from './world.js';
import { enemies, spawnRiftEnemy, removeEnemy } from './combat.js';
import * as FX from './fx.js';
import { sfx } from './audio.js';

export const R = { active: false };
G.rift = R;
const CKEYS = Object.keys(CREATURES);
const inRift = () => R.active && W.zone === 'rift';
const authority = () => inRift() && !R.leader;
export const riftZoneKey = () => 'rift-' + R.id;

// ---------- opening, joining and leaving ----------
// dress the shared rift zone: a homeland's look, darkened, and a seeded mix of monsters from every land
export function prepareRiftZone(info) {
  const base = ZONES[ZONE_IDS.includes(info.look) ? info.look : ZONE_IDS[0]].look;
  const rng = mulberry32(info.seed);
  const Z = ZONES.rift;
  Z.seed = info.seed; Z.name = `Greater Rift ${info.gr}`; Z.sub = `Greater Rift · level ${info.gr}`;
  Z.look = { ...base, fog: '#2a1f3a', dusk: 1, glow: 1, flowers: base.flowers, sun: 0.24 };
  const foes = []; while (foes.length < 6) { const k = RIFT_FOES[Math.floor(rng() * RIFT_FOES.length)]; if (!foes.includes(k)) foes.push(k); }
  Z.foes = foes; Z.boss = RIFT_BOSSES[Math.floor(rng() * RIFT_BOSSES.length)];
}
function begin(info, leader) {
  const me = G.me;
  Object.assign(R, { active: true, id: info.id, gr: info.gr, seed: info.seed, look: info.look, leader: leader || null, leaderPid: leader || null, arrived: false, leaderName: info.leaderName || '',
    timeLeft: GR_TIME, progress: 0, guardian: false, done: false, ok: false, rewarded: false, next: 0, spawnT: 2, heardAt: performance.now(),
    returnTo: R.active ? R.returnTo : { zone: W.zone === 'rift' ? C.zone : W.zone, x: me.pos.x, z: me.pos.z }, seen: new Map() });
  prepareRiftZone(info);
  emit('travel', 'rift', { x: rr(-3, 3), z: rr(-3, 3) });
}
export function openRift(gr) {
  if (C.level < MAX_LEVEL) return emit('err', `Greater Rifts open at level ${MAX_LEVEL}.`);
  gr = clamp(gr | 0, 1, Math.min(GR_MAX, C.gr.unlocked));
  if (G.netParty && G.netParty().inParty && !G.netParty().leader) return emit('err', 'Only your party leader can open a Greater Rift.');
  begin({ id: (G.myId || 'solo') + '-' + Date.now().toString(36), gr, seed: (Math.random() * 1e9) | 0, look: pick(ZONE_IDS) }, null);
  emit('msg', `You open Greater Rift ${gr}. Fill the bar, slay the Guardian, and beat the clock!`, 'quest');
}
export function joinRift(info) {
  if (C.level < MAX_LEVEL) return emit('err', `Greater Rifts open at level ${MAX_LEVEL}.`);
  begin(info, info.pid);
  emit('msg', `You enter ${info.leaderName}'s Greater Rift ${info.gr}.`, 'quest');
}
export function leaveRift() {
  if (!R.active) return;
  const back = R.returnTo || { zone: C.zone };
  R.active = false;
  emit('travel', ZONES[back.zone] && !ZONES[back.zone].rift ? back.zone : C.zone, back.x !== undefined ? { x: back.x, z: back.z } : null);
}

// ---------- the run ----------
function players() {
  const list = [G.me];
  for (const r of G.remotes.values()) if (r.party && r.zone === riftZoneKey() && r.model) list.push(r);
  return list;
}
function spawnPack() {
  const anchor = pick(players()), rng = Math.random;
  for (let t = 0; t < 8; t++) {
    const a = rng() * Math.PI * 2, d = rr(28, 52), cx = anchor.pos.x + Math.cos(a) * d, cz = anchor.pos.z + Math.sin(a) * d;
    if (Math.hypot(cx, cz) > 205 || terrainHeight(cx, cz) < 0.6 || inWater(cx, cz)) continue;
    const elite = rng() < 0.12, key = pick(ZONES.rift.foes), n = elite ? 4 : ri(3, 6);
    for (let k = 0; k < n; k++) {
      const x = cx + rr(-5, 5), z = cz + rr(-5, 5);
      spawnRiftEnemy(`R${R.id}-${R.next++}`, key, x, z, { elite: elite && k === 0 }, R.gr);
    }
    return;
  }
}
function spawnGuardian() {
  R.guardian = true;
  const me = G.me, x = me.pos.x + Math.sin(me.yaw) * 14, z = me.pos.z + Math.cos(me.yaw) * 14;
  spawnRiftEnemy(`R${R.id}-G`, ZONES.rift.boss, x, z, { guardian: true }, R.gr);
  emit('riftAnnounce', 'The Rift Guardian has appeared!'); sfx('roar'); G.shake = 0.5;
}
function complete(ok) {
  if (R.done) return;
  R.done = true; R.ok = ok;
  if (R.rewarded) return;
  R.rewarded = true;
  const gr = R.gr, tl = Math.max(0, R.timeLeft);
  gainXp(mobXp(MAX_LEVEL) * 30 * grXp(gr), 'rift');
  addGold(Math.round(scale(MAX_LEVEL) * 120 * (1 + gr / 10) * (S.goldFind || 1)));
  const n = 2 + (gr >= 40 ? 1 : 0) + (gr >= 90 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const it = makeItem(pick(SLOTS), { ilvl: grItemLevel(gr), q: Math.random() < grLegendary(gr) ? 5 : 4, cls: C.cls });
    if (addItem(it)) emit('msg', `You receive ${it.name}.`, 'loot', it);
  }
  let msg = `Greater Rift ${gr} complete`;
  if (ok) {
    const up = tl > GR_TIME / 2 ? 3 : tl > GR_TIME / 4 ? 2 : 1;
    C.gr.best = Math.max(C.gr.best || 0, gr);
    const before = C.gr.unlocked;
    C.gr.unlocked = clamp(Math.max(C.gr.unlocked, gr + up), 1, GR_MAX);
    msg += ` with ${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')} to spare!` + (C.gr.unlocked > before ? ` Greater Rift ${C.gr.unlocked} is now open to you.` : '');
  } else msg += ', but too late to unlock higher rifts.';
  emit('riftAnnounce', msg); emit('msg', msg, 'quest'); sfx('level');
  FX.levelUpFx(G.me.pos.x, G.me.pos.y, G.me.pos.z);
}
on('kill', e => {
  if (!e.rift || !inRift()) return;
  if (e.guardian) { if (authority()) complete(R.timeLeft > 0); return; }
  if (authority() && !R.guardian) R.progress = Math.min(RIFT_PROGRESS, R.progress + (e.elite ? 6 : 1));
});
export function updateRift(dt) {
  if (!inRift()) return;
  if (authority()) {
    if (!R.done) R.timeLeft -= dt;
    if (R.progress >= RIFT_PROGRESS && !R.guardian && !R.done) spawnGuardian();
    if (!R.guardian && !R.done) {
      const live = enemies.filter(e => e.rift && !e.dead).length;
      R.spawnT -= dt;
      if (live < 22 && R.spawnT <= 0) { R.spawnT = 1.1; spawnPack(); }
    }
    // monsters far from everyone and not fighting are recycled, so packs keep coming where you are
    const ps = players();
    for (const e of [...enemies]) if (e.rift && !e.dead && !e.guardian && !e.threat.size && ps.every(p => p.pos.distanceTo(e.pos) > 115)) removeEnemy(e);
  } else {
    // the leader's silence is timed from when we actually arrive (loading into the rift can take a while)
    if (!R.arrived) { R.arrived = true; R.heardAt = performance.now(); }
    if (performance.now() - R.heardAt > 12000) {
      R.leader = null; // the leader left: carry on alone (our own monsters get ids that cannot clash with theirs)
      R.next = Math.max(R.next, 100000);
      emit('msg', 'Your party leader has left the rift. You carry on alone.', 'warn');
    }
  }
}
// death inside a rift: back to the start, and the clock loses five seconds
G.riftRespawn = me => riftRespawn(me);
export function riftRespawn(me) {
  me.pos.set(rr(-3, 3), terrainHeight(0, 0), rr(-3, 3));
  if (authority()) R.timeLeft -= 5;
}

// ---------- sharing a rift with the party (net.js calls these) ----------
G.riftNet = {
  presence(inParty) {
    // field names must not clash with the rest of the presence message (rs there is the resource bar)
    if (!authority() || !inParty) return { gro: null, grs: null, gra: null };
    const ps = G.me.pos, alive = enemies.filter(e => e.rift && !e.dead).sort((a, b) => a.pos.distanceTo(ps) - b.pos.distanceTo(ps)).slice(0, 36);
    return {
      gro: { id: R.id, gr: R.gr, seed: R.seed, look: R.look },
      grs: { id: R.id, p: Math.round(R.progress), t: Math.round(R.timeLeft), g: R.guardian ? 1 : 0, d: R.done ? (R.ok ? 2 : 1) : 0 },
      gra: alive.map(e => [e.id.split('-').pop(), CKEYS.indexOf(e.baseKey), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), (e.elite ? 1 : 0) | (e.guardian ? 2 : 0)]),
    };
  },
  // a party leader's rift: offer it, or follow it if we are inside
  leader(q, r) {
    const rf = q.gro, rs = q.grs;
    if (rf && typeof rf.id === 'string' && !(R.active && R.id === rf.id) && R.offered !== rf.id) {
      R.offered = rf.id;
      emit('riftInvite', { id: rf.id, gr: clamp(rf.gr | 0, 1, GR_MAX), seed: rf.seed | 0, look: rf.look, pid: r.pid, leaderName: r.name });
    }
    if (!inRift() || !rs || rs.id !== R.id) return;
    if (R.leader !== r.pid) {
      // the leader we gave up on is back: follow them again
      if (r.pid !== R.leaderPid || R.done) return;
      R.leader = r.pid; emit('msg', `${r.name} is back. You follow their rift again.`, 'quest');
    }
    R.heardAt = performance.now();
    R.progress = clamp(+rs.p || 0, 0, RIFT_PROGRESS); R.timeLeft = +rs.t || 0; R.guardian = !!rs.g;
    if (rs.d && !R.done) complete(rs.d === 2);
    if (!Array.isArray(q.gra)) return;
    const want = new Set();
    for (const a of q.gra) {
      if (!Array.isArray(a)) continue;
      const id = `R${R.id}-${a[0]}`, key = CKEYS[a[1] | 0];
      want.add(id);
      if (!key || enemies.some(e => e.id === id)) continue;
      spawnRiftEnemy(id, key, (+a[2] || 0) / 10, (+a[3] || 0) / 10, { elite: !!(a[4] & 1), guardian: !!(a[4] & 2) }, R.gr);
    }
    const now = performance.now();
    for (const e of [...enemies]) if (e.rift && !e.dead && !want.has(e.id) && now - (e.bornAt || 0) > 4000) removeEnemy(e);
  },
};
export { fmtMoney };
