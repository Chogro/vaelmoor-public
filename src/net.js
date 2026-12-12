// Online: everyone on this page shares one room. Each player publishes their own state in presence
// (position, look, chat, party messages); nobody is in charge. Enemies are simulated on each computer,
// and party members share their hits, kills and heals so a group fights the same creatures.
import * as THREE from 'three';
import { G, emit, clamp, lerp, esc } from './util.js';
import { C, S } from './game.js';
import { RACES, CLASSES, hostileFactions, SLOTS, MINIONS, MINION_KEYS } from './data.js';
import { W, terrainHeight } from './world.js';
import { buildCharacter, animateCharacter, applyGear, buildCreature, animateCreature } from './model.js';
import { remoteHit, remoteKill, healSelf, setTarget } from './combat.js';

export const PROTO = 2; // 2: Paragon level, Greater Rift zones and party rift sharing
const MYID = Math.random().toString(36).slice(2, 10);
G.myId = MYID;
let ROOM = null, scene = null, seq = 0, sendT = 0, lastKey = '';
const my = { ch: [], hi: [], kl: [], he: [], iv: null, ac: null, pt: null, pm: null, em: null };
const seen = new Map(); // pid -> last seen sequence per list
export const net = { state: 'checking', party: [], online: [] };
G.netState = net;

export async function initNet(sc) {
  scene = sc;
  try {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (local && !window.claude) await new Promise(res => { const s = document.createElement('script'); s.src = 'netmock.js'; s.onload = s.onerror = res; document.head.appendChild(s); });
    // the Windows app brings its own peer-to-peer room (netpeer.js) in place of claude.ai's
    if (window.vmDesktop) {
      for (let i = 0; i < 25 && !window.vmRoom; i++) await new Promise(r => setTimeout(r, 100));
      if (!window.vmRoom) { net.state = 'off'; emit('net'); return; }
      ROOM = window.vmRoom; G.netRoom = ROOM; net.state = 'on'; emit('net'); return;
    }
    for (let i = 0; i < 25 && !(window.claude && window.claude.use); i++) await new Promise(r => setTimeout(r, 200));
    if (!window.claude?.use) { net.state = 'off'; emit('net'); return; }
    const r = await window.claude.use('room');
    if (!r) { net.state = 'off'; emit('net'); return; }
    ROOM = r; G.netRoom = r; net.state = 'on'; emit('net');
  } catch (e) { net.state = 'off'; emit('net'); }
}
const fac = () => RACES[C.race].fac;
// where I am for other players: the zone, or my own Greater Rift (so only my party there sees me)
const zk = () => G.zoneKey || W.zone;
G.netParty = () => ({ inParty: !!my.pt, leader: my.pt === MYID });
function gearCode() { return SLOTS.filter(s => C.equip[s]).map(s => [s, C.equip[s].type, C.equip[s].col, C.equip[s].q]); }
function push(list, item, max = 6) { list.push(item); while (list.length > max) list.shift(); }

// ---------- outgoing ----------
function presence(full) {
  if (!ROOM || !C || !G.me) return;
  const me = G.me;
  const p = {
    v: PROTO, id: MYID, n: C.name, r: C.race, c: C.cls, l: C.level, z: zk(), f: fac(), pl: C.paragon ? C.paragon.level : 0,
    ...(G.riftNet ? G.riftNet.presence(!!my.pt) : {}),
    p: [Math.round(me.pos.x * 10), Math.round(me.pos.y * 10), Math.round(me.pos.z * 10), Math.round(me.yaw * 100)],
    a: [Math.round((me.model.anim.spd || 0) * 10), G.cast && G.cast.kind === 'spell' ? 1 : 0, me.dead ? 1 : 0, me.model.anim.emote || '', me.model.anim.atk > 0.5 ? 1 : 0, me.aim ? 1 : 0],
    hp: Math.round(C.hp / S.maxHp * 100), rs: Math.round(C.res), lk: [C.look.skin, C.look.hair, C.look.hairStyle, C.look.body], gr: gearCode(),
    mn: (G.minions || []).slice(0, 32).map(m => [MINION_KEYS.indexOf(m.type), Math.round(m.pos.x * 10), Math.round(m.pos.z * 10), Math.round(m.yaw * 100), m.model.anim.spd > 0.3 ? 1 : 0, m.model.anim.atk > 0.5 ? 1 : 0]),
    ch: my.ch, hi: my.hi, kl: my.kl, he: my.he, iv: my.iv, ac: my.ac, pt: my.pt, pm: my.pm, tg: G.target && G.target.kind === 'enemy' ? G.target.id : null,
  };
  const key = JSON.stringify(p);
  if (key === lastKey && !full) return;
  lastKey = key;
  ROOM.presence(p).catch(() => { });
}
export function leaveWorld() { for (const r of G.remotes.values()) syncMinions(r, []); if (ROOM) ROOM.presence({ gro: null, grs: null, gra: null, mn: null, v: null, id: null, n: null, p: null, z: null, ch: null, hi: null, kl: null, he: null, iv: null, ac: null, pt: null, pm: null, gr: null, lk: null, a: null }).catch(() => { }); for (const r of G.remotes.values()) if (r.model) scene.remove(r.model.root); G.remotes.clear(); my.pt = null; my.pm = null; net.party = []; emit('party'); }

G.net = {
  hit(id, dmg, thr) { if (my.pt) push(my.hi, [++seq, id, Math.round(dmg), Math.round(thr)], 10); },
  kill(id) { if (my.pt) push(my.kl, [++seq, id], 8); },
  heal(pid, v, ab = 0) { if (pid) push(my.he, [++seq, pid, Math.round(v), Math.round(ab)], 8); },
};
export function sendChat(chan, text, to = null) {
  text = String(text).slice(0, 200);
  push(my.ch, [++seq, chan, text, to], 5);
  emit('chat', { chan, from: C.name, gm: !!G.isAdmin, text, fac: fac(), self: true, to: to ? (findPeer(to)?.n || '') : '' });
}
export function sendEmote(name) { push(my.ch, [++seq, 'e', name, null], 5); }
export function invite(pid) {
  const r = G.remotes.get(pid); if (!r) return;
  if (hostileFactions(fac(), r.fac)) return emit('sys', `${r.name} is of a hostile faction.`);
  if (my.pt && my.pt !== MYID) return emit('sys', 'Only the party leader can invite.');
  if (r.pt) return emit('sys', `${r.name} is already in a party.`);
  if ((my.pm || []).length >= 4) return emit('sys', 'Your party is full (5 players).');
  my.iv = [++seq, pid];
  emit('sys', `You invite ${r.name} to your party.`);
}
export function acceptInvite(pid) {
  const r = G.remotes.get(pid); if (!r) return emit('sys', 'That player is gone.');
  // start the grace period now: the leader needs a moment to see us accept before we check their roster
  my.ac = [++seq, pid]; my.pt = pid; my.pm = null; my.joinT = performance.now(); my.joinOk = false;
  emit('sys', `You join ${r.name}'s party.`);
}
export function leaveParty() {
  if (!my.pt) return;
  emit('sys', my.pt === MYID ? 'You disband your party.' : 'You leave the party.');
  my.pt = null; my.pm = null; net.party = []; for (const r of G.remotes.values()) r.party = false; emit('party');
}
export function kick(pid) { if (my.pt !== MYID || !my.pm) return; my.pm = my.pm.filter(x => x !== pid); if (!my.pm.length) { my.pt = null; my.pm = null; } }
export const isLeader = () => my.pt === MYID;
export const inParty = () => !!my.pt;
export function findPeer(nameOrId) { const k = String(nameOrId).toLowerCase(); for (const r of G.remotes.values()) if (r.pid === nameOrId || r.name.toLowerCase() === k) return r; return null; }

// ---------- incoming ----------
const GIB = 'abcdeghiklmnoprstuvwyz';
function garble(t) { let h = 0; return t.replace(/[a-z]+/gi, w => { h = (h * 31 + w.length) % 997; return Array.from(w, (_, i) => GIB[(h + i * 7 + w.charCodeAt(0)) % GIB.length]).join(''); }); }
// New messages from a player since we last looked. The first sight of a player replays nothing, but it
// must still set the starting point (0 when they have sent nothing yet), or their first message is lost.
function fresh(pid, list, k) {
  const key = pid + k, first = !seen.has(key), last = seen.get(key) ?? 0;
  const items = Array.isArray(list) ? list.filter(x => Array.isArray(x) && typeof x[0] === 'number') : [];
  seen.set(key, items.reduce((m, x) => Math.max(m, x[0] | 0), last));
  return first ? [] : items.filter(x => x[0] > last);
}
function onPeers() {
  if (!ROOM || !C) return;
  const now = performance.now();
  const peers = ROOM.peers();
  const alive = new Set();
  net.online = [];
  for (const pe of peers) {
    const q = pe.presence;
    if (pe.sameTab || !q || q.v !== PROTO || q.id === MYID || typeof q.id !== 'string' || typeof q.n !== 'string') continue;
    const pid = q.id; alive.add(pid);
    let r = G.remotes.get(pid);
    if (!r) {
      r = { kind: 'remote', pid, pos: new THREE.Vector3(), tp: new THREE.Vector3(), yaw: 0, h: 1.8, r: 0.4, model: null, gk: '' };
      G.remotes.set(pid, r);
      fresh(pid, q.ch, 'ch'); fresh(pid, q.hi, 'hi'); fresh(pid, q.kl, 'kl'); fresh(pid, q.he, 'he');
      seen.set(pid + 'iv', Array.isArray(q.iv) ? q.iv[0] : -1); seen.set(pid + 'ac', Array.isArray(q.ac) ? q.ac[0] : -1);
    }
    r.name = String(q.n).slice(0, 18); r.level = clamp(q.l | 0, 1, 420); r.race = RACES[q.r] ? q.r : 'valeborn'; r.cls = CLASSES[q.c] ? q.c : 'bulwark'; r.paragon = clamp(q.pl | 0, 0, 10000);
    r.fac = RACES[r.race].fac; r.zone = q.z; r.hp = clamp(q.hp | 0, 0, 100); r.res = q.rs | 0; r.pt = typeof q.pt === 'string' ? q.pt : null; r.pm = Array.isArray(q.pm) ? q.pm : null;
    // the GM tag comes from claude.ai's own stamp on the sender (pe.by), which presence cannot fake
    r.gm = !!(G.ownerId && pe.by && pe.by === G.ownerId) || (G.gmPids && (G.gmPids.get(pid) || 0) > Date.now());
    r.hostile = hostileFactions(fac(), r.fac); r.dead = Array.isArray(q.a) && q.a[2] === 1; r.seen = now; r.tg = q.tg;
    if (Array.isArray(q.p)) { r.tp.set(q.p[0] / 10, q.p[1] / 10, q.p[2] / 10); r.tyaw = q.p[3] / 100; }
    r.anim = Array.isArray(q.a) ? q.a : [0, 0, 0, '', 0, 0];
    net.online.push({ gm: r.gm, pid, name: r.name, level: r.level, cls: r.cls, race: r.race, fac: r.fac, zone: r.zone, pt: r.pt });
    // model in my zone only
    const here = r.zone === zk();
    const gk = JSON.stringify([q.lk, q.gr]);
    if (here && (!r.model || gk !== r.gk)) {
      const lk = Array.isArray(q.lk) ? q.lk : [];
      const R = RACES[r.race];
      const look = { race: r.race, skin: typeof lk[0] === 'string' && /^#[0-9a-f]{6}$/i.test(lk[0]) ? lk[0] : R.skins[0], hair: typeof lk[1] === 'string' && /^#[0-9a-f]{6}$/i.test(lk[1]) ? lk[1] : R.hairs[0], hairStyle: clamp(lk[2] | 0, 0, 4), body: lk[3] ? 1 : 0, mask: !!CLASSES[r.cls]?.mask };
      const gear = {}, wp = {};
      for (const g of Array.isArray(q.gr) ? q.gr : []) {
        if (!Array.isArray(g) || !SLOTS.includes(g[0]) || typeof g[2] !== 'string' || !/^#[0-9a-f]{6}$/i.test(g[2])) continue;
        const it = { type: String(g[1]), col: g[2], q: clamp(g[3] | 0, 0, 5) };
        if (g[0] === 'main' || g[0] === 'off') wp[g[0]] = it; else gear[g[0]] = it;
      }
      if (r.model && r.look && r.look.race === look.race && r.look.skin === look.skin && r.look.hair === look.hair && r.look.hairStyle === look.hairStyle && r.look.body === look.body && r.look.mask === look.mask) applyGear(r.model, gear, wp);
      else {
        if (r.model) scene.remove(r.model.root);
        r.model = buildCharacter(look, gear, wp); scene.add(r.model.root);
        r.model.root.traverse(o => { o.userData.ent = r; });
        r.pos.copy(r.tp);
      }
      r.look = look; r.gk = gk; r.h = 1.85 * R.body.h;
    } else if (!here && r.model) { scene.remove(r.model.root); r.model = null; r.gk = ''; }
    syncMinions(r, here && Array.isArray(q.mn) ? q.mn.slice(0, 32) : []);
    // chat
    for (const m of fresh(pid, q.ch, 'ch')) {
      const [, chan, text, to] = m; if (typeof text !== 'string') continue;
      if (G.isMuted?.(r.name) && chan !== 'e') continue;
      if (chan === 'e') { if (r.model && ['dance', 'wave', 'cheer', 'sit'].includes(text)) { r.model.anim.emote = text; r.model.anim.emoteT = 0; } emit('chat', { chan: 'e', from: r.name, text, fac: r.fac }); continue; }
      if (chan === 'w' && to !== MYID) continue;
      if (chan === 'p' && !(my.pt && r.pt === my.pt)) continue;
      if (chan === 's' && r.zone !== zk()) continue;
      emit('chat', { chan, from: r.name, pid, gm: r.gm, text: chan === 's' && r.hostile ? garble(text) : text, fac: r.fac, lvl: r.level });
    }
    // party invites and accepts
    if (Array.isArray(q.iv) && q.iv[1] === MYID && q.iv[0] !== seen.get(pid + 'iv')) { seen.set(pid + 'iv', q.iv[0]); if (!my.pt && !r.hostile) emit('invite', r); }
    if (Array.isArray(q.ac) && q.ac[1] === MYID && q.ac[0] !== seen.get(pid + 'ac')) {
      seen.set(pid + 'ac', q.ac[0]);
      if (!my.pt || my.pt === MYID) { my.pt = MYID; my.pm = [...(my.pm || []).filter(x => x !== pid), pid].slice(0, 4); emit('sys', `${r.name} joins the party.`); }
    }
    // party combat sharing (same zone)
    const mate = my.pt && r.pt === my.pt;
    for (const h of fresh(pid, q.hi, 'hi')) if (mate && r.zone === zk()) remoteHit(h[1], clamp(+h[2] || 0, 0, 1e9), clamp(+h[3] || 0, 0, 1e9), pid);
    for (const k of fresh(pid, q.kl, 'kl')) if (mate && r.zone === zk()) remoteKill(k[1]);
    // the party leader's Greater Rift: an invitation, or the rift we are in together
    if (my.pt && pid === my.pt && pid !== MYID && G.riftNet && !r.hostile) G.riftNet.leader(q, r);
    for (const h of fresh(pid, q.he, 'he')) if (h[1] === MYID && r.zone === zk() && !r.hostile && G.me && !G.me.dead) {
      if (h[2] > 0) healSelf(clamp(+h[2], 0, S.maxHp)); if (h[3] > 0) G.me.absorb = Math.max(G.me.absorb, clamp(+h[3], 0, S.maxHp));
    }
  }
  // drop players who left
  for (const [pid, r] of G.remotes) if (!alive.has(pid)) { syncMinions(r, []); if (r.model) scene.remove(r.model.root); G.remotes.delete(pid); if (G.target === r) setTarget(null); }
  // party roster: the leader's list is the truth
  if (my.pt) {
    if (my.pt === MYID) { my.pm = (my.pm || []).filter(x => alive.has(x) && G.remotes.get(x).pt === MYID); if (!my.pm.length && !G.remotes.size) { } }
    else {
      const L = G.remotes.get(my.pt);
      // until the leader's roster shows us, wait up to 12 s for it (their acceptance can take a few seconds to arrive)
      if (L && L.pt === my.pt && Array.isArray(L.pm) && L.pm.includes(MYID)) my.joinOk = true;
      const grace = !my.joinOk && performance.now() - (my.joinT || 0) < 12000;
      if (!L || (!grace && (L.pt !== my.pt || !L.pm || !L.pm.includes(MYID)))) { emit('sys', L ? 'You have been removed from the party.' : 'Your party has disbanded.'); my.pt = null; }
    }
  }
  if (my.pt && !my.joinT) my.joinT = performance.now();
  if (!my.pt) { my.joinT = 0; my.joinOk = false; }
  const party = [];
  for (const r of G.remotes.values()) { r.party = !!my.pt && (r.pt === my.pt || r.pid === my.pt) && (my.pt !== MYID || (my.pm || []).includes(r.pid)); if (r.party) party.push(r); }
  const key = party.map(r => r.pid + r.hp + r.level + r.zone + r.dead).join(',') + my.pt;
  if (key !== net.pk) { net.pk = key; net.party = party; emit('party'); }
}
// another summoner's minions: rebuilt only when their kinds change, then they glide like players
function syncMinions(r, list) {
  r.mins = r.mins || [];
  const ok = list.filter(m => Array.isArray(m) && MINION_KEYS[m[0] | 0]);
  while (r.mins.length > ok.length) scene.remove(r.mins.pop().model.root);
  ok.forEach((m, i) => {
    const type = MINION_KEYS[m[0] | 0];
    let o = r.mins[i];
    if (!o || o.type !== type) { if (o) scene.remove(o.model.root); const model = buildCreature({ ...MINIONS[type] }); scene.add(model.root); o = r.mins[i] = { type, model, pos: model.root.position, tp: new THREE.Vector3(m[1] / 10, 0, m[2] / 10), yaw: 0 }; o.pos.copy(o.tp); }
    o.tp.set(+m[1] / 10 || 0, 0, +m[2] / 10 || 0); o.tyaw = +m[3] / 100 || 0; o.mv = m[4] === 1; o.atk = m[5] === 1;
  });
}
// remote characters glide toward their reported positions
export function updateNet(dt) {
  if (!ROOM || !C || !G.me) return;
  sendT -= dt;
  if (sendT <= 0) { sendT = 0.12; presence(); onPeers(); }
  for (const r of G.remotes.values()) {
    for (const o of r.mins || []) {
      if (o.pos.distanceTo(o.tp) > 20) o.pos.copy(o.tp); else o.pos.lerp(o.tp, Math.min(1, dt * 8));
      o.pos.y = terrainHeight(o.pos.x, o.pos.z);
      o.yaw += Math.atan2(Math.sin(o.tyaw - o.yaw), Math.cos(o.tyaw - o.yaw)) * Math.min(1, dt * 10); o.model.root.rotation.y = o.yaw;
      if (o.atk && o.model.anim.atk <= 0) { o.model.anim.atk = 1; o.model.anim.atkDur = 0.4; }
      animateCreature(o.model, { spd: o.mv ? 6 : 0 }, dt);
    }
    if (!r.model) continue;
    const far = r.pos.distanceTo(r.tp);
    if (far > 20) r.pos.copy(r.tp); else r.pos.lerp(r.tp, Math.min(1, dt * 9));
    r.yaw += Math.atan2(Math.sin(r.tyaw - r.yaw), Math.cos(r.tyaw - r.yaw)) * Math.min(1, dt * 10);
    r.pos.y = Math.max(r.pos.y, terrainHeight(r.pos.x, r.pos.z) - 2);
    r.model.root.position.copy(r.pos); r.model.root.rotation.y = r.yaw;
    const a = r.anim;
    if (a[4] && r.model.anim.atk <= 0) { r.model.anim.atk = 1; r.model.anim.atkKind = 0; r.model.anim.atkDur = 0.4; }
    animateCharacter(r.model, { spd: (a[0] || 0) / 10, casting: a[1] === 1, dead: a[2] === 1, aiming: a[5] ? 1 : 0 }, dt);
    if (typeof a[3] === 'string' && a[3] && r.model.anim.emote !== a[3] && ['dance', 'sit', 'wave', 'cheer'].includes(a[3])) { r.model.anim.emote = a[3]; r.model.anim.emoteT = 0; }
    if (!a[3] && r.model.anim.emote === 'sit') r.model.anim.emote = null;
  }
}
export { esc, lerp };
