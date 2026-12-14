// The HUD, chat, and every window: character, bags, spellbook, talents, passives, professions, quests, map, social, NPCs
import * as THREE from 'three';
import { G, on, emit, esc, clamp } from './util.js';
import { PARAGON_MAX, paragonNeed } from './data.js';
import { CLASSES, RACES, FACTIONS, ZONES, ZONE_IDS, RES, QUAL, SLOTS, SLOT_NAME, WEAPONS, MATS, CONSUM, PROFS, RECIPES, PRIMARY_PROF_MAX, CREATURES, zoneFaction, hostileFactions, xpNeed, MAX_LEVEL, scale } from './data.js';
import { C, S, recalc, equipFromBag, unequip, addGold, addItem, addMat, fmtMoney, countCon, zoneQuests, questAvailable, questReady, acceptQuest, completeQuest, questChoices, questRewardXp, questRewardGold, questProgress, questById, talentFree, passiveFree, learnProf, unlearnProf, skillUp, makeItem, canWearType, itemStatFor, primaryProfs, BAG_SIZE } from './game.js';
import { hasUnlock, talentTree, passiveTree, canTalent, canUntalent, canPassive, canUnpassive, passivePath, passiveEffect, modText, branchSpent, tierReq, POINTS_TOTAL, PASSIVE_TOTAL } from './trees.js';
import { useAbility, useConsumable, setTarget, takeLoot, lootLeft, releaseSpirit, abilityDef, inCombat, cds, ui as cui, dist, enemies, npcs } from './combat.js';
import { interactWith, nearestInteract } from './player.js';
import { sendChat, sendEmote, invite, acceptInvite, leaveParty, kick, isLeader, inParty, findPeer, net } from './net.js';
import { icon, modIcon, slotIcon } from './icons.js';
import { W, H as HT, SPL, GW, SIZE, HALF, nodes, spots } from './world.js';
import { sfx, setVolumes } from './audio.js';

const $ = id => document.getElementById(id);
const tipEl = () => $('tip');
let HUD = false;
// a zone's name, or "Greater Rift" for a player inside one
const zoneLabel = z => ZONES[z]?.name || (String(z || '').startsWith('rift-') ? 'Greater Rift' : '');
export function hudVisible(v) { HUD = v; $('hud').classList.toggle('hidden', !v); if (!v) closeAll(); }

// ---------- settings ----------
const SKEY = 'vaelmoor.settings.v1';
export function loadSettings() { try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { } }
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(G.settings)); } catch (e) { } emit('settings'); }

// ---------- tooltips ----------
let tipSrc = null;
function showTip(html, ev) { const t = tipEl(); t.innerHTML = html; t.classList.remove('hidden'); moveTip(ev); }
function moveTip(ev) {
  const t = tipEl(); if (t.classList.contains('hidden')) return;
  const w = t.offsetWidth, h = t.offsetHeight;
  let x = ev.clientX + 16, y = ev.clientY + 16;
  if (x + w > innerWidth - 6) x = ev.clientX - w - 12;
  if (y + h > innerHeight - 6) y = innerHeight - h - 6;
  t.style.left = x + 'px'; t.style.top = Math.max(6, y) + 'px';
}
export function hideTip() { tipEl().classList.add('hidden'); tipSrc = null; }
document.addEventListener('mouseover', ev => { const e = ev.target.closest('[data-tip]'); if (!e) { if (tipSrc) hideTip(); return; } if (tipSrc === e) return; tipSrc = e; const h = tipFor(e.dataset.tip); if (h) showTip(h, ev); else hideTip(); });
document.addEventListener('mousemove', moveTip);
function tipFor(k) {
  const [t, a, b] = k.split('|');
  if (t === 'bag') { const it = C.bag[+a]; return it ? (it.con ? conTip(it.con, it.n) : itemTip(it, true)) : null; }
  if (t === 'eq') { const it = C.equip[a]; return it ? itemTip(it) : `<div class="tn">${SLOT_NAME[a]}</div><div class="d">Empty</div>`; }
  if (t === 'ab') return abilTip(a);
  if (t === 'con') return conTip(a);
  if (t === 'mat') return `<div class="tn">${esc(MATS[a].name)}</div><div class="d">Material${MATS[a].vendor ? ', sold by provisioners' : ''}</div><div class="d">Sells for ${fmtMoney(MATS[a].price)}</div>`;
  if (t === 'bar') { const s = C.bars[+a]; return s ? (s.a ? abilTip(s.a) : conTip(s.c)) : null; }
  if (t === 'tal') return talTip(a);
  if (t === 'loot') { const e = G.loot; const it = e && e.loot[+a]; return it ? (it.mat ? tipFor('mat|' + it.mat) : it.con ? conTip(it.con, it.n) : itemTip(it, true)) : null; }
  if (t === 'rew') { const it = curRewards && curRewards[+a]; return it ? itemTip(it, true) : null; }
  if (t === 'rec') return recipeTip(a);
  if (t === 'aura') return b ? `<div class="tn">${esc(a)}</div><div class="d">${esc(b)}</div>` : `<div class="tn">${esc(a)}</div>`;
  if (t === 'txt') return `<div>${esc(a)}</div>`;
  return null;
}
const minionCapOf = () => 1 + Math.floor((Math.min(C.level, MAX_LEVEL) - 1) * 19 / (MAX_LEVEL - 1));
const STAT = { str: 'Strength', agi: 'Agility', int: 'Intellect', any: 'Primary stat' };
export function itemTip(it, compare) {
  const Q = QUAL[it.q];
  let h = `<div class="tn" style="color:${Q.col}">${esc(it.name)}</div>`;
  if (it.crafted) h += `<div class="y">Crafted</div>`;
  h += `<div class="w">Item level ${it.ilvl}</div>`;
  const tname = WEAPONS[it.type] ? WEAPONS[it.type].name + (WEAPONS[it.type].hands === 2 ? ', two-handed' : '') : it.type === 'jewel' ? 'Jewelry' : it.type[0].toUpperCase() + it.type.slice(1);
  h += `<div class="w">${SLOT_NAME[it.slot]} <span class="d">· ${tname}</span></div>`;
  if (it.dps) h += `<div class="w">${it.dps} damage per second · ${it.speed.toFixed(1)} speed</div>`;
  if (it.armor) h += `<div class="w">${it.armor} armor</div>`;
  if (it.st.pri) h += `<div class="${C && !itemStatFor(it, C.cls) ? 'd' : 'w'}">+${it.st.pri} ${STAT[it.stat]}</div>`;
  if (it.st.sta) h += `<div class="w">+${it.st.sta} Stamina</div>`;
  for (const [k, n] of [['crit', 'Critical strike'], ['haste', 'Haste'], ['vers', 'Versatility']]) if (it.st[k]) h += `<div class="g">+${it.st[k]} ${n}</div>`;
  if (C && !canWearType(C.cls, it.type)) h += `<div class="r">Your class cannot use this</div>`;
  if (C && it.lvl > 1) h += `<div class="${it.lvl > C.level ? 'r' : 'w'}">Requires level ${it.lvl}</div>`;
  h += `<div class="d">Sells for ${fmtMoney(it.price)}</div>`;
  if (compare && C) { const cur = C.equip[it.slot]; if (cur) h += `<hr><div class="d">Equipped: <span style="color:${QUAL[cur.q].col}">${esc(cur.name)}</span> (item level ${cur.ilvl})</div>`; }
  return h;
}
function conTip(id, n) { const c = CONSUM[id]; return `<div class="tn" style="color:${QUAL[c.q].col}">${esc(c.name)}${n > 1 ? ' <span class="w">x' + n + '</span>' : ''}</div><div class="y">${c.kind === 'flask' ? 'Flask' : c.kind === 'elixir' ? 'Elixir' : c.kind === 'potion' ? 'Potion' : 'Food'}</div><div class="g">Use: ${esc(c.desc)}</div><div class="d">Sells for ${fmtMoney(c.price)}</div>`; }
function abilTip(id) {
  const a = abilityDef(id); if (!a) return null;
  const R = RES[CLASSES[C.cls].res];
  let h = `<div class="tn">${esc(a.name)}</div>`;
  const bits = [];
  if (a.cost) bits.push(`${a.cost} ${R.name.toLowerCase()}`); if (a.gen) bits.push(`+${a.gen} ${R.name.toLowerCase()}`);
  if (a.range) bits.push(a.range <= 5 ? 'Melee range' : `${a.range} yard range`);
  h += `<div class="w">${bits.join(' · ')}</div>`;
  h += `<div class="w">${a.cast ? a.cast + ' second cast' : 'Instant'}${a.cd ? ` · ${a.cd} second cooldown` : ''}</div>`;
  h += `<div class="y">${esc(a.desc)}</div>`;
  if (C.level < a.lvl) h += `<div class="r">Learned at level ${a.lvl}</div>`;
  if (a.talent && !hasUnlock(C.cls, C.talents, a.talent)) h += `<div class="r">Requires the Army of the Damned talent (Necromancy, row 6)</div>`;
  if (a.summon || a.mass) h += `<div class="d">Minions: ${G.minions ? G.minions.filter(m => !m.temp).length : 0} of ${minionCapOf()}</div>`;
  return h;
}
function talTip(id) {
  const tree = talentTree(C.cls), n = tree.byId[id]; if (!n) return null;
  const r = C.talents[id] || 0;
  const nm = k => abilityDef(k)?.name || k;
  let h = `<div class="tn" style="color:${n.col}">${esc(n.name)}</div><div class="w">Rank ${r} of ${n.max}</div>`;
  if (r) h += `<div class="g">Now: ${modText(n.mod, r, nm)}</div>`;
  if (r < n.max) h += `<div class="y">Next rank: ${modText(n.mod, r + 1, nm)}</div>`;
  const need = tierReq(n.t), have = branchSpent(tree, C.talents, n.b), bn = tree.branches[n.b].name;
  if (have < need) h += `<div class="r">Locked: this row needs ${need} points in ${bn} (you have ${have}). The earliest level for that is ${need + 1}.</div>`;
  else if (n.t < 10) { const nx = tierReq(n.t + 1); h += `<div class="d">Next row: ${nx} points in ${bn}${have >= nx ? ' (unlocked)' : `, reachable from level ${nx + 1}`}.</div>`; }
  h += `<div class="d">${n.cap ? 'Capstone. ' : ''}Row ${n.t + 1} of ${bn}.</div>`;
  h += `<div class="d">Left click to learn, right click to unlearn</div>`;
  return h;
}

// ---------- windows ----------
const wins = {};
// bring a window to the front. Only open windows are restacked, into a small band starting at 31, so
// windows never climb above the tooltip (z 100) or the full-screen menus (z 40), however often they are clicked.
function raise(el) {
  const open = Object.values(wins).map(o => o.el).filter(e => e !== el && !e.classList.contains('hidden'))
    .sort((a, b) => (+a.style.zIndex || 30) - (+b.style.zIndex || 30));
  open.push(el);
  open.forEach((e, i) => { e.style.zIndex = Math.min(39, 31 + i); });
}
export function win(id, title, w, build, opts = {}) {
  let o = wins[id];
  if (!o) {
    const el = document.createElement('div'); el.className = 'win hidden'; el.id = 'w_' + id;
    el.style.width = `min(${w}px, calc(100vw - 24px))`;
    if (opts.h) el.style.height = `min(${opts.h}px, calc(100vh - 40px))`;
    el.innerHTML = `<header><h2>${title}</h2><button class="x" aria-label="Close">×</button></header><div class="body"></div>`;
    $('wins').appendChild(el);
    el.querySelector('.x').onclick = () => closeWin(id);
    el.addEventListener('mousedown', () => raise(el));
    const hd = el.querySelector('header');
    hd.addEventListener('mousedown', ev => {
      if (ev.target.closest('button')) return;
      const r = el.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      const mv = e => { el.style.left = clamp(e.clientX - dx, 0, innerWidth - 80) + 'px'; el.style.top = clamp(e.clientY - dy, 0, innerHeight - 40) + 'px'; el.style.transform = 'none'; };
      const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); };
      addEventListener('mousemove', mv); addEventListener('mouseup', up);
    });
    o = wins[id] = { el, body: el.querySelector('.body'), build, title: el.querySelector('h2'), opts };
    el.style.left = opts.left ?? `calc(50% - min(${w}px, calc(100vw - 24px)) / 2)`; el.style.top = opts.top ?? '60px';
  }
  o.build = build;
  return o;
}
export function openWin(id) { const o = wins[id]; if (!o) return; o.el.classList.remove('hidden'); raise(o.el); o.build(o.body); sfx('click'); }
export function closeWin(id) { const o = wins[id]; if (!o || o.el.classList.contains('hidden')) return false; o.el.classList.add('hidden'); hideTip(); if (o.opts.onClose) o.opts.onClose(); return true; }
const isOpen = id => wins[id] && !wins[id].el.classList.contains('hidden');
function refresh(id) { if (isOpen(id)) wins[id].build(wins[id].body); }
export const refreshWin = refresh;
function toggle(id) { if (isOpen(id)) closeWin(id); else openWin(id); }
export function closeAll() { let any = false; for (const k in wins) if (closeWin(k)) any = true; return any; }

// ---------- HUD setup ----------
const CHAT_TABS = [['all', 'All'], ['p', 'Party'], ['w', 'Whispers'], ['sys', 'System']];
let chatTab = 'all';
const chatLines = [];
export function initUI() {
  // action bar slots
  const keysTxt = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
  $('ab1').innerHTML = keysTxt.map((k, i) => `<div class="slot" data-slot="${i}" data-tip="bar|${i}"><span class="kb">${k}</span></div>`).join('');
  $('ab2').innerHTML = [1, 2, 3, 4, 5, 6].map((k, i) => `<div class="slot" data-slot="${12 + i}" data-tip="bar|${12 + i}"><span class="kb">⇧${k}</span></div>`).join('');
  for (const s of document.querySelectorAll('#bars .slot')) {
    const i = +s.dataset.slot;
    s.addEventListener('click', () => pressSlot(i));
    s.draggable = true;
    s.addEventListener('dragstart', ev => { const b = C.bars[i]; if (!b) { ev.preventDefault(); return; } ev.dataTransfer.setData('text/plain', b.a ? 'a:' + b.a : 'c:' + b.c); ev.dataTransfer.setData('from', String(i)); dragFrom = i; });
    s.addEventListener('dragend', ev => { if (ev.dataTransfer.dropEffect === 'none' && dragFrom === i) { C.bars[i] = null; renderBars(); } dragFrom = -1; });
    s.addEventListener('dragover', ev => ev.preventDefault());
    s.addEventListener('drop', ev => { ev.preventDefault(); const d = ev.dataTransfer.getData('text/plain'); if (!d) return; const [k, v] = d.split(':'); const prev = C.bars[i]; C.bars[i] = k === 'a' ? { a: v } : { c: v }; if (dragFrom >= 0 && dragFrom !== i) C.bars[dragFrom] = prev; dragFrom = -2; renderBars(); });
  }
  // micro menu
  const M = [['C', 'char', 'Character (C)'], ['B', 'bags', 'Bags (B)'], ['U', 'book', 'Spellbook (U)'], ['N', 'talents', 'Talents (N)'], ['P', 'passive', 'Passive tree (P)'], ['G', 'paragon', 'Paragon (G)'], ['K', 'prof', 'Professions (K)'], ['L', 'quests', 'Quest log (L)'], ['M', 'map', 'Map (M)'], ['O', 'social', 'Social and party (O)'], ['☰', 'menu', 'Game menu (Esc)']];
  $('menu').innerHTML = M.map(([k, id, t]) => `<button data-w="${id}" data-tip="txt|${t}" aria-label="${t}">${k}</button>`).join('');
  $('menu').onclick = ev => { const b = ev.target.closest('button'); if (b) toggle(b.dataset.w); };
  on('adminReady', () => { if ($('menu').querySelector('[data-w="admin"]')) return; $('menu').insertAdjacentHTML('afterbegin', `<button data-w="admin" data-tip="txt|Game master panel (F10). Only you can see this." aria-label="Game master panel" style="color:#ff9a5a">★</button>`); });
  // chat
  $('chatTabs').innerHTML = CHAT_TABS.map(([k, n]) => `<button data-t="${k}" class="${k === chatTab ? 'sel' : ''}">${n}</button>`).join('');
  $('chatTabs').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; chatTab = b.dataset.t; for (const x of $('chatTabs').children) x.classList.toggle('sel', x === b); renderChat(); };
  const ci = $('chatIn');
  ci.addEventListener('focus', () => { G.typing = true; });
  ci.addEventListener('blur', () => { G.typing = false; });
  ci.addEventListener('keydown', ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') { const t = ci.value.trim(); ci.value = ''; if (t) chatCommand(t); ci.blur(); }
    if (ev.key === 'Escape') { ci.value = ''; ci.blur(); }
  });
  $('chatLog').addEventListener('click', ev => { const n = ev.target.closest('.nm'); if (n && n.dataset.n) { ci.value = '/w ' + n.dataset.n + ' '; ci.focus(); } });
  $('btnRelease').onclick = () => { releaseSpirit(); $('death').classList.add('hidden'); };
  $('mm').addEventListener('click', () => toggle('map'));
  buildWindows();
  bindEvents();
}

// ---------- chat ----------
const CH_NAME = { g: 'General', s: 'Say', p: 'Party', w: 'Whisper' };
export function chatLine(cls, html, chan) {
  chatLines.push({ cls, html, chan });
  if (chatLines.length > 200) chatLines.shift();
  if (chatTab === 'all' || chatTab === chan) appendLine(cls, html);
}
function appendLine(cls, html) { const L = $('chatLog'); const d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; L.appendChild(d); while (L.children.length > 200) L.firstChild.remove(); L.scrollTop = L.scrollHeight; }
function renderChat() { $('chatLog').innerHTML = ''; for (const l of chatLines) if (chatTab === 'all' || chatTab === l.chan) appendLine(l.cls, l.html); }
const sys = t => chatLine('c-sys', esc(t), 'sys');
let lastWhisper = null;
function chatCommand(t) {
  if (!t.startsWith('/')) return say('g', t);
  const [cmd0, ...rest] = t.slice(1).split(' '); const cmd = cmd0.toLowerCase(); const arg = rest.join(' ');
  if (['s', 'say'].includes(cmd)) return say('s', arg);
  if (['p', 'party'].includes(cmd)) { if (!inParty()) return sys('You are not in a party.'); return say('p', arg); }
  if (['g', 'general', '1'].includes(cmd)) return say('g', arg);
  if (['w', 'whisper', 'tell', 't'].includes(cmd)) { const [n, ...m] = arg.split(' '); const r = findPeer(n); if (!r) return sys(`No player named ${n} is online.`); lastWhisper = r.name; return sendChat('w', m.join(' '), r.pid); }
  if (cmd === 'r') { if (!lastWhisper) return sys('Nobody has whispered you.'); const r = findPeer(lastWhisper); if (!r) return sys(`${lastWhisper} is offline.`); return sendChat('w', arg, r.pid); }
  if (['invite', 'inv'].includes(cmd)) { const r = findPeer(arg.trim()); if (!r) return sys(`No player named ${arg} is online.`); return invite(r.pid); }
  if (['leave', 'leaveparty'].includes(cmd)) return leaveParty();
  if (['dance', 'wave', 'cheer', 'sit'].includes(cmd)) { const a = G.me.model.anim; a.emote = cmd; a.emoteT = 0; sendEmote(cmd); chatLine('c-e', `You ${cmd === 'sit' ? 'sit down' : cmd}.`, 'all'); return; }
  if (cmd === 'roll') { const n = Math.floor(Math.random() * 100) + 1; return say('s', `rolls ${n} (1-100)`); }
  if (cmd === 'who') { const l = net.online; return sys(l.length ? `${l.length} other player${l.length > 1 ? 's' : ''} online: ` + l.map(o => `${o.name} (${o.level} ${CLASSES[o.cls].name}, ${zoneLabel(o.zone) || '?'})`).join(', ') : 'No other players are online right now.'); }
  if (['help', '?'].includes(cmd)) return sys('Commands: /s say, /p party, /g general, /w name message, /r reply, /invite name, /leave, /who, /roll, /dance, /wave, /cheer, /sit');
  sys('Unknown command. Type /help.');
}
function say(chan, text) { if (!text) return; if (G.isMuted?.(C.name)) return sys(`You are muted by the game master for ${G.mutedFor(C.name)} more minutes.`); if (net.state !== 'on' && chan !== 's') { sys(window.vmDesktop ? 'You are not connected to the online world right now.' : 'Online chat is not available here. Open Vaelmoor from its claude.ai link to talk with other players.'); } sendChat(chan, text); }
function fmtChat(m) {
  const fcol = FACTIONS[m.fac]?.col || '#fff';
  const nm = `${m.gm ? '<span class="gm">GM</span>' : ''}<span class="nm" data-n="${esc(m.from)}" style="color:${m.self ? '#fff' : fcol}">${esc(m.from)}</span>`;
  if (m.chan === 'e') return [`c-e`, `${nm} ${m.text === 'sit' ? 'sits down' : esc(m.text) + 's'}.`];
  if (m.chan === 'w') { if (!m.self) lastWhisper = m.from; return ['c-w', m.self ? `To ${esc(m.to)}: ${esc(m.text)}` : `${nm} whispers: ${esc(m.text)}`]; }
  return ['c-' + m.chan, `[${CH_NAME[m.chan]}] ${nm}: ${esc(m.text)}`];
}

// ---------- events ----------
function bindEvents() {
  on('chat', m => { const [cls, html] = fmtChat(m); chatLine(cls, html, m.chan === 'e' ? 'all' : m.chan === 'g' || m.chan === 's' ? 'all' : m.chan); });
  on('sys', t => sys(t));
  on('msg', (t, kind, it) => {
    if (kind === 'loot' && it && !it.con) chatLine('c-loot', `You receive <span style="color:${QUAL[it.q].col}">[${esc(it.name)}]</span>.`, 'sys');
    else chatLine(kind === 'warn' ? 'c-sys' : kind === 'lvl' ? 'c-loot' : kind === 'quest' ? 'c-sys' : 'c-loot', esc(t), 'sys');
  });
  on('err', t => { $('err').textContent = t; errT = 2; });
  on('xp', (n, why, para) => { if (n > 0 && G.me) chatLine('c-xp', `You gain ${n.toLocaleString('en-US')} ${para ? 'Paragon ' : ''}experience${why === 'quest' ? ' from the quest' : why === 'rift' ? ' for completing the rift' : ''}.`, 'sys'); });
  on('level', L => {
    sys(`Congratulations, you have reached level ${L}! You gained a talent point and two passive points.`); sfx('level');
    for (const a of CLASSES[C.cls].abil) if (a.lvl === L) { sys(`You have learned a new ability: ${a.name}.`); if (!C.bars.some(b => b && b.a === a.id)) { const i = C.bars.findIndex((b, k) => !b && k < 10); if (i >= 0) C.bars[i] = { a: a.id }; } }
    renderBars(); dots();
  });
  on('quest', (q, kind, o, n) => {
    if (kind === 'accept') sys(`Quest accepted: ${q.name}`);
    if (kind === 'progress') { chatLine('c-sys', `${esc(o.label)}: ${n}/${o.n}`, 'sys'); $('err').textContent = ''; showCenter(`${o.label}: ${n}/${o.n}`); if (questReady(q)) { sys(`${q.name} is ready to turn in.`); sfx('quest'); } }
    if (kind === 'done') { sys(`Quest complete: ${q.name}`); sfx('quest'); }
    renderTracker(); refresh('quests');
  });
  on('bag', () => { refresh('bags'); refresh('prof'); refresh('vendor'); renderBars(); });
  on('gear', () => { refresh('char'); refresh('bags'); });
  on('stats', () => refresh('char'));
  on('gold', () => { refresh('bags'); refresh('vendor'); });
  on('prof', () => { refresh('prof'); refresh('trainer'); });
  on('talk', n => openNpc(n));
  on('openLoot', e => openLoot(e));
  on('loot', e => { if (G.loot === e) { if (!lootLeft(e)) closeWin('loot'); else refresh('loot'); } });
  on('death', () => { $('death').classList.remove('hidden'); });
  on('respawn', () => $('death').classList.add('hidden'));
  on('target', () => { tAuraKey = ''; });
  on('party', () => { renderParty(); refresh('social'); });
  on('net', () => refresh('social'));
  on('invite', r => {
    const el = $('invite'); el.classList.remove('hidden');
    el.innerHTML = `<div style="margin-bottom:10px"><b style="color:${FACTIONS[r.fac].col}">${esc(r.name)}</b> (level ${r.level} ${CLASSES[r.cls].name}) invites you to a party.</div><button class="btn" id="invY">Accept</button> <button class="btn red" id="invN">Decline</button>`;
    $('invY').onclick = () => { acceptInvite(r.pid); el.classList.add('hidden'); };
    $('invN').onclick = () => el.classList.add('hidden');
    sfx('quest');
  });
}
let errT = 0, centerT = 0;
function showCenter(t) { $('prompt').dataset.c = t; centerT = 2.2; }

// ---------- action bars ----------
let dragFrom = -1;
export function renderBars() {
  if (!C) return;
  for (const s of document.querySelectorAll('#bars .slot')) {
    const i = +s.dataset.slot, b = C.bars[i];
    s.classList.toggle('empty', !b);
    let img = '', ct = '';
    if (b && b.a) { const a = abilityDef(b.a); if (a) img = icon(a.icon, CLASSES[C.cls].col); }
    if (b && b.c && CONSUM[b.c]) { img = icon(CONSUM[b.c].icon, CONSUM[b.c].col); ct = countCon(b.c); }
    s.style.backgroundImage = img ? `url(${img})` : '';
    let c = s.querySelector('.ct'); if (!c) { c = document.createElement('span'); c.className = 'ct'; s.appendChild(c); }
    c.textContent = ct === '' ? '' : ct;
    if (!s.querySelector('.cd')) { const d = document.createElement('div'); d.className = 'cd'; s.appendChild(d); const t = document.createElement('div'); t.className = 'cdt'; s.appendChild(t); }
  }
}
export function pressSlot(i) {
  const b = C.bars[i]; if (!b) return;
  const el = document.querySelector(`#bars .slot[data-slot="${i}"]`); if (el) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 120); }
  if (b.a) useAbility(b.a); else if (b.c) useConsumable(b.c);
}
function updateBars() {
  const [g, gm] = cui.gcd(); const pc = cui.potion();
  for (const s of document.querySelectorAll('#bars .slot')) {
    const b = C.bars[+s.dataset.slot]; const cd = s.querySelector('.cd'), ct = s.querySelector('.cdt'); if (!cd) continue;
    let left = 0, max = 1, lock = false, nores = false, far = false;
    if (b && b.a) {
      const a = abilityDef(b.a);
      if (a) {
        lock = C.level < a.lvl || !!(a.talent && !hasUnlock(C.cls, C.talents, a.talent));
        const c = cds[a.id] || 0;
        if (c > 0) { left = c; max = a.cd * S.cdMul; } else if (g > 0 && a.gcd !== 0) { left = g; max = gm; }
        nores = (a.cost || 0) > C.res;
        const t = G.target;
        if (t && t.kind === 'enemy' && !t.dead && a.range && !a.aoe && !a.friendly) far = dist(t, G.me) - t.r > a.range;
      }
    } else if (b && b.c && CONSUM[b.c]?.kind === 'potion' && pc > 0) { left = pc; max = 60; }
    cd.style.setProperty('--a', left > 0 ? (left / max * 360) + 'deg' : '0deg');
    ct.textContent = left > 1.5 ? Math.ceil(left) : '';
    // always pass a real true/false: toggle(name, undefined) flips the class every frame
    s.classList.toggle('locked', !!lock); s.classList.toggle('nores', !lock && !!nores && left <= 0); s.classList.toggle('far', !lock && !nores && !!far);
  }
}

// ---------- frames ----------
const reaction = e => e.kind === 'enemy' ? 'hostile' : e.kind === 'npc' ? 'friend' : e.hostile ? 'hostileP' : 'friendP';
function setBar(el, v, max, txt) { el.querySelector('i').style.transform = `scaleX(${clamp(v / Math.max(1, max), 0, 1)})`; const s = el.querySelector('span'); if (s) s.textContent = txt ?? `${Math.round(v)} / ${Math.round(max)}`; }
let tAuraKey = '';
function updateFrames() {
  const K = CLASSES[C.cls], R = RES[K.res];
  const pp = $('pPort'); pp.style.background = `radial-gradient(circle at 40% 35%, ${K.col}, #1a1410)`;
  if (pp.dataset.l != C.level) { pp.innerHTML = `${esc(C.name[0])}<i>${C.level}</i>`; pp.dataset.l = C.level; }
  $('pName').textContent = C.name;
  setBar($('pHp'), C.hp, S.maxHp);
  const rb = $('pRes'); rb.querySelector('i').style.background = `linear-gradient(${R.col}, ${R.col}88)`; setBar(rb, C.res, R.max);
  const comboCls = C.cls === 'shade' || !!K.combo;
  const cb = $('combo'); cb.classList.toggle('hidden', !comboCls);
  if (comboCls) { const n = G.me.comboOn === G.target ? G.me.combo || 0 : 0; if (cb.dataset.n != n) { cb.dataset.n = n; cb.innerHTML = [0, 1, 2, 3, 4].map(i => `<b class="${i < n ? 'on' : ''}"></b>`).join(''); } }
  const t = G.target, tf = $('tf');
  tf.classList.toggle('hidden', !t);
  if (t) {
    const isE = t.kind === 'enemy', isR = t.kind === 'remote';
    const col = isE ? '#ff5a4a' : t.kind === 'npc' ? '#7aff7a' : t.hostile ? '#ff5a4a' : FACTIONS[t.fac]?.col || '#9ad';
    $('tName').innerHTML = `<span style="color:${col}">${esc(t.name)}</span>${isE && (t.elite || t.boss) ? ' <span style="color:#ffd76a">' + (t.boss ? '(Boss)' : '(Elite)') + '</span>' : ''}${t.title ? ' <span class="dim">&lt;' + esc(t.title) + '&gt;</span>' : ''}`;
    const tp = $('tPort'); tp.classList.toggle('elite', !!(t.elite || t.boss));
    const lvl = isE ? t.level : isR ? t.level : '';
    const pk = (t.name || '') + lvl;
    if (tp.dataset.k !== pk) { tp.dataset.k = pk; tp.innerHTML = `${esc((t.name || '?')[0])}${lvl !== '' ? `<i>${lvl}</i>` : ''}`; tp.style.background = `radial-gradient(circle at 40% 35%, ${isR ? CLASSES[t.cls].col : isE ? '#7a2a1a' : '#2a6a2a'}, #120e0a)`; }
    const hb = $('tHp');
    hb.className = 'bar thp' + (isE ? '' : ' friend');
    if (isE) setBar(hb, Math.max(0, t.hp), t.maxHp, t.dead ? 'Dead' : `${Math.max(0, Math.round(t.hp))} / ${t.maxHp}`);
    else if (isR) setBar(hb, t.hp, 100, t.dead ? 'Dead' : t.hp + '%');
    else setBar(hb, 1, 1, '');
    const cbar = $('tcast'); const casting = isE && t.castT > 0; cbar.classList.toggle('hidden', !casting); if (casting) cbar.querySelector('i').style.transform = `scaleX(${1 - t.castT / 1.6})`;
    const ak = isE ? t.auras.map(a => a.name + Math.ceil(a.t)).join() + (t.slowT > 0) + (t.rootT > 0) + (t.stunT > 0) : '';
    if (ak !== tAuraKey) {
      tAuraKey = ak;
      $('tAuras').innerHTML = isE ? t.auras.map(a => `<div class="aura" style="background-image:url(${icon('poison', '#6a3a8a')})" data-tip="aura|${esc(a.name)}"><span>${Math.ceil(a.t)}</span></div>`).join('') + (t.slowT > 0 ? `<div class="aura" style="background-image:url(${icon('frost', '#2a5a8a')})" data-tip="aura|Slowed"></div>` : '') + (t.rootT > 0 ? `<div class="aura" style="background-image:url(${icon('frost', '#3a7aaa')})" data-tip="aura|Rooted"></div>` : '') + (t.stunT > 0 ? `<div class="aura" style="background-image:url(${icon('star', '#8a7a2a')})" data-tip="aura|Stunned"></div>` : '') : '';
    }
  }
}
function renderParty() {
  const P = net.party;
  $('party').innerHTML = P.map(r => `<div class="pm ${G.target === r ? 'tgt' : ''}" data-pid="${esc(r.pid)}"><div class="fname"><span style="color:${CLASSES[r.cls].col}">${esc(r.name)}</span> <span class="dim">${r.level}${r.zone !== W.zone ? ' · ' + esc(zoneLabel(r.zone) || 'away') : ''}</span>${isLeader() && r.pid ? '' : ''}</div><div class="bar hp sm"><i style="transform:scaleX(${r.hp / 100})"></i></div></div>`).join('');
  for (const d of $('party').children) d.onclick = () => { const r = G.remotes.get(d.dataset.pid); if (r) setTarget(r); renderParty(); };
}
let buffKey = '';
function updateBuffs() {
  const list = [...G.auras.map(a => ({ n: a.name, t: a.t, ic: a.icon || 'star', col: a.col || '#5a5a8a' })), ...C.buffs.map(b => ({ n: b.name || CONSUM[b.id]?.name, t: b.t, ic: b.icon || 'flask', col: b.col || '#5a5a8a', d: CONSUM[b.id]?.desc }))];
  const fm = t => t > 90 ? Math.ceil(t / 60) + 'm' : Math.ceil(t) + 's';
  const k = list.map(b => b.n + fm(b.t)).join();
  if (k === buffKey) return; buffKey = k;
  $('buffs').innerHTML = list.map(b => `<div class="buff" style="background-image:url(${icon(b.ic, b.col)})" data-tip="aura|${esc(b.n)}|${esc(b.d || '')}"><span>${fm(b.t)}</span></div>`).join('');
}
// ---------- quest tracker ----------
export function renderTracker() {
  if (!C) return;
  const act = Object.keys(C.quests).filter(k => C.quests[k].s === 'active').map(questById).filter(Boolean);
  $('qt').innerHTML = act.slice(0, 6).map(q => {
    const s = C.quests[q.uid];
    return `<div class="qh">${esc(q.name)}${questReady(q) ? ' <span style="color:#8aff8a">(Complete)</span>' : ''}</div>` + q.obj.map((o, i) => `<div class="qo ${s.c[i] >= o.n ? 'ok' : ''}">${esc(o.label)}${o.n > 1 ? `: ${s.c[i]}/${o.n}` : ''}</div>`).join('');
  }).join('');
  dots();
}
function dots() {
  if (!C) return;
  const b = n => document.querySelector(`#menu [data-w="${n}"]`);
  b('talents')?.classList.toggle('dot', talentFree() > 0);
  b('passive')?.classList.toggle('dot', passiveFree() > 0);
}

// ---------- nameplates ----------
const plates = new Map();
const _p = new THREE.Vector3();
function updatePlates(cam) {
  const used = new Set();
  const me = G.me;
  const show = (o, key, html, y, sel, hpk) => {
    _p.set(o.pos.x, o.pos.y + y, o.pos.z).project(cam);
    if (_p.z > 1 || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1) return;
    let p = plates.get(key);
    if (!p) { p = document.createElement('div'); p.className = 'plate'; $('plates').appendChild(p); plates.set(key, { el: p, h: '' }); p = plates.get(key); }
    if (p.h !== html) { p.el.innerHTML = html; p.h = html; }
    if (hpk !== undefined) { const i = p.el.querySelector('.b i'); if (i) i.style.transform = `scaleX(${hpk})`; }
    const d = o.pos.distanceTo(cam.position), sc = clamp(14 / d, 0.55, 1.1);
    p.el.style.transform = `translate(${(_p.x * 0.5 + 0.5) * innerWidth}px,${(-_p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%) scale(${sc})`;
    p.el.classList.toggle('sel', !!sel);
    used.add(key);
  };
  for (const e of enemies) {
    if (!e.model.root.visible || dist(e, me) > 50) continue;
    const sel = G.target === e;
    if (e.dead) { if ((e.loot && lootLeft(e)) || e.skinnable) show(e, e.id, `<div class="n" style="color:#ffd76a">${lootLeft(e) ? 'Loot' : 'Skin'}</div>`, 0.9, sel); continue; }
    const diff = e.level - C.level, lc = diff >= 5 ? '#ff3a2a' : diff >= 3 ? '#ff8a2a' : diff >= -2 ? '#ffe03a' : diff >= -5 ? '#4aff4a' : '#9a9a9a';
    const dmg = e.hp < e.maxHp || sel;
    show(e, e.id, `<div class="n" style="color:#ff6a5a">${esc(e.name)} <span style="color:${lc}">${e.level}${e.elite ? '+' : ''}${e.boss ? ' ☠' : ''}</span></div>${dmg ? '<div class="b"><i></i></div>' : ''}`, e.h + 0.45, sel, Math.max(0, e.hp / e.maxHp));
  }
  for (const n of npcs) {
    if (dist(n, me) > 40) continue;
    const mk = npcMarker(n);
    show(n, 'npc' + n.role, `${mk ? `<div class="mk ${mk[1]}">${mk[0]}</div>` : ''}<div class="n" style="color:#7aff7a">${esc(n.name)}</div><div class="t">&lt;${esc(n.title)}&gt;</div>`, n.h + 0.35, G.target === n);
  }
  for (const r of G.remotes.values()) {
    if (!r.model || dist(r, me) > 60) continue;
    const col = r.party ? '#8ab8ff' : r.hostile ? '#ff5a4a' : FACTIONS[r.fac].col;
    show(r, 'r' + r.pid, `<div class="n" style="color:${col}">${r.gm ? '<span class="gm">GM</span>' : ''}${esc(r.name)} <span class="dim">${r.level}</span></div>${r.party ? '<div class="b"><i style="background:#3fd04a"></i></div>' : ''}`, r.h + 0.4, G.target === r, r.hp / 100);
  }
  for (const [k, p] of plates) if (!used.has(k)) { p.el.remove(); plates.delete(k); }
}
function npcMarker(n) {
  const Q = zoneQuests(W.zone);
  if (Q.some(q => q.giver === n.role && questReady(q))) return ['?', 'q'];
  if (Q.some(q => q.obj.some((o, i) => o.type === 'talk' && o.npc === n.role && C.quests[q.uid]?.s === 'active' && C.quests[q.uid].c[i] < o.n))) return ['?', 'q'];
  if (Q.some(q => q.giver === n.role && questAvailable(q))) return ['!', 'q'];
  if (Q.some(q => q.giver === n.role && C.quests[q.uid]?.s === 'active')) return ['?', 'g'];
  return null;
}

// ---------- minimap and world map ----------
let mapImg = null, mapZone = null;
function buildMapImage() {
  const Z = W.Z, L = Z.look, N = 384;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N);
  const cols = [L.grass, L.dirt, L.rock, L.top].map(h => new THREE.Color(h));
  const wc = new THREE.Color(L.water);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gx = Math.round(i / (N - 1) * (GW - 1)), gz = Math.round(j / (N - 1) * (GW - 1)), k = gz * GW + gx;
    const h = HT[k], sl = (HT[Math.min(k + 1, HT.length - 1)] - h) * 0.15;
    let r = 0, g = 0, b = 0;
    for (let l = 0; l < 4; l++) { const w = SPL[k * 4 + l]; r += cols[l].r * w; g += cols[l].g * w; b += cols[l].b * w; }
    const sh = clamp(0.85 + sl + h * 0.012, 0.5, 1.3);
    if (h < -0.6) { const d = clamp(-h / 6, 0, 1); r = wc.r * (1.4 - d * 0.6); g = wc.g * (1.4 - d * 0.6); b = wc.b * (1.4 - d * 0.6); }
    else { r *= sh; g *= sh; b *= sh; }
    const p = (j * N + i) * 4; img.data[p] = Math.pow(clamp(r, 0, 1), 1 / 2.2) * 255; img.data[p + 1] = Math.pow(clamp(g, 0, 1), 1 / 2.2) * 255; img.data[p + 2] = Math.pow(clamp(b, 0, 1), 1 / 2.2) * 255; img.data[p + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // town ring
  x.strokeStyle = 'rgba(255,220,150,.8)'; x.lineWidth = 2; x.beginPath(); x.arc(N / 2, N / 2, 30 / SIZE * N, 0, 7); x.stroke();
  mapImg = c; mapZone = W.zone;
}
const w2m = (v, N) => (v + HALF) / SIZE * N;
function activeCamps() {
  const out = new Set();
  const Z = W.Z;
  for (const uid in C.quests) {
    const s = C.quests[uid]; if (s.s !== 'active') continue;
    const q = questById(uid); if (!q || q.zone !== W.zone) continue;
    q.obj.forEach((o, i) => { if (s.c[i] >= o.n) return; const k = (o.foe || '').replace('_elite', ''); const fi = Z.foes.indexOf(k); if (fi >= 0) out.add(fi); if (k === Z.boss) out.add(5); if (o.node === 'crate') out.add(1); });
  }
  return out;
}
function drawMinimap() {
  if (mapZone !== W.zone) buildMapImage();
  const cv = $('mm'), x = cv.getContext('2d'), N = cv.width, me = G.me;
  const R = 70; // metres shown from the centre
  const sc = N / 2 / R;
  x.save(); x.clearRect(0, 0, N, N);
  x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, 7); x.clip();
  x.fillStyle = '#0b1014'; x.fillRect(0, 0, N, N);
  x.translate(N / 2, N / 2); x.rotate(G.camYaw + Math.PI);
  const ms = mapImg.width / SIZE;
  x.drawImage(mapImg, (-me.pos.x - HALF) * sc, (-me.pos.z - HALF) * sc, SIZE * sc, SIZE * sc);
  void ms;
  const dot = (wx, wz, col, r = 5, shape) => { const px = (wx - me.pos.x) * sc, pz = (wz - me.pos.z) * sc; if (px * px + pz * pz > (N / 2) ** 2) return; x.fillStyle = col; x.beginPath(); if (shape === 'd') { x.moveTo(px, pz - r); x.lineTo(px + r, pz); x.lineTo(px, pz + r); x.lineTo(px - r, pz); } else x.arc(px, pz, r, 0, 7); x.fill(); };
  const camps = activeCamps();
  for (const ci of camps) { const c = W.camps[ci]; const px = (c.x - me.pos.x) * sc, pz = (c.z - me.pos.z) * sc; x.fillStyle = 'rgba(255,210,0,.18)'; x.strokeStyle = 'rgba(255,210,0,.7)'; x.lineWidth = 2; x.beginPath(); x.arc(px, pz, 20 * sc, 0, 7); x.fill(); x.stroke(); }
  for (const n of nodes) if (n.alive && ((n.kind === 'ore' && C.profs.mining) || (n.kind === 'herb' && C.profs.herbalism) || (n.kind === 'fish' && C.profs.fishing) || n.kind === 'crate')) dot(n.x, n.z, n.kind === 'ore' ? '#ff9a4a' : n.kind === 'herb' ? '#7aff5a' : n.kind === 'crate' ? '#ffd200' : '#8ad8ff', 6, 'd');
  for (const e of enemies) if (!e.dead && dist(e, me) < R) dot(e.pos.x, e.pos.z, e.boss ? '#ff00ff' : e.elite ? '#ffaa00' : '#ff3a2a', e.boss ? 8 : 5);
  for (const n of npcs) { const mk = npcMarker(n); dot(n.pos.x, n.pos.z, mk ? '#ffd200' : '#7aff7a', mk ? 7 : 5); }
  for (const r of G.remotes.values()) if (r.model) dot(r.pos.x, r.pos.z, r.party ? '#5aa0ff' : r.hostile ? '#ff4a4a' : '#e8e8e8', 6);
  x.restore();
  // player arrow
  x.save(); x.translate(N / 2, N / 2); x.rotate(-(me.yaw - G.camYaw));
  x.fillStyle = '#ffe9a0'; x.strokeStyle = '#000'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.fill(); x.stroke();
  x.restore();
  // north marker
  const a = G.camYaw + Math.PI;
  x.fillStyle = '#ffd76a'; x.font = '800 22px Nunito Sans'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('N', N / 2 + Math.sin(-a + Math.PI) * (N / 2 - 16) * -1, N / 2 - Math.cos(-a + Math.PI) * (N / 2 - 16) * -1);
}
function drawMap(cv) {
  if (mapZone !== W.zone) buildMapImage();
  const x = cv.getContext('2d'), N = cv.width;
  x.drawImage(mapImg, 0, 0, N, N);
  const camps = activeCamps();
  x.font = '700 13px Nunito Sans'; x.textAlign = 'center';
  W.camps.forEach((c, i) => {
    const px = w2m(c.x, N), pz = w2m(c.z, N);
    const foe = c.boss ? CREATURES[W.Z.boss] : CREATURES[W.Z.foes[i]];
    x.fillStyle = camps.has(i) ? 'rgba(255,210,0,.25)' : 'rgba(0,0,0,.25)'; x.strokeStyle = camps.has(i) ? '#ffd200' : 'rgba(255,255,255,.4)'; x.lineWidth = 2;
    x.beginPath(); x.arc(px, pz, 20 / SIZE * N, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3;
    const t = `${foe.name.split(' ').slice(-1)[0]}s (${c.lvl[0]}${c.lvl[1] !== c.lvl[0] ? '-' + c.lvl[1] : ''})`;
    x.strokeText(c.boss ? foe.name + ' (12)' : t, px, pz - 26); x.fillText(c.boss ? foe.name + ' (12)' : t, px, pz - 26);
  });
  x.font = '400 18px Marcellus SC'; x.strokeStyle = '#000'; x.lineWidth = 4; x.fillStyle = '#ffe9b0';
  x.strokeText(W.Z.town, N / 2, N / 2 - 40 / SIZE * N); x.fillText(W.Z.town, N / 2, N / 2 - 40 / SIZE * N);
  for (const r of G.remotes.values()) if (r.zone === W.zone) { x.fillStyle = r.party ? '#5aa0ff' : '#eee'; x.beginPath(); x.arc(w2m(r.pos.x, N), w2m(r.pos.z, N), 5, 0, 7); x.fill(); }
  const me = G.me, px = w2m(me.pos.x, N), pz = w2m(me.pos.z, N);
  x.save(); x.translate(px, pz); x.rotate(Math.PI - me.yaw); x.fillStyle = '#ffe9a0'; x.strokeStyle = '#000'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.fill(); x.stroke(); x.restore();
}

// ---------- windows content ----------
let curRewards = null, rewardPick = -1, vendorOpen = false;
function buildWindows() {
  win('char', 'Character', 620, b => {
    const K = CLASSES[C.cls], R = RES[K.res];
    const slot = s => { const it = C.equip[s]; return `<div class="slot ${it ? '' : 'empty'}" data-eq="${s}" data-tip="eq|${s}" style="background-image:url(${it ? icon(slotIcon[s], it.col) : icon(slotIcon[s], '#2a2a2a')});${it ? `box-shadow:inset 0 0 0 2px ${QUAL[it.q].col}` : ''}"></div>`; };
    const L = ['head', 'shoulders', 'chest', 'hands', 'legs'], Rr = ['feet', 'neck', 'ring', 'main', 'off'];
    const pri = STAT[K.pri];
    b.innerHTML = `<div class="row" style="margin-bottom:8px"><div class="crest" style="background:${K.col}">${esc(C.name[0])}</div><div><div class="ttl" style="font-size:20px">${esc(C.name)}</div><div class="dim">Level ${C.level} ${RACES[C.race].name} ${K.name} · <span style="color:${FACTIONS[RACES[C.race].fac].col}">${FACTIONS[RACES[C.race].fac].name}</span></div></div></div>
      <div class="doll"><div class="col">${L.map(slot).join('')}</div>
      <div class="stats">
        <div class="h">Attributes</div>
        <span>Health</span><b>${S.maxHp}</b><span>${R.name}</span><b>${R.max}</b>
        <span>${pri}</span><b>${S.pri}</b><span>Stamina</span><b>${S.sta}</b>
        <span>Armor</span><b>${S.armor} (${(S.dr * 100).toFixed(1)}%)</b><span>Attack and spell power</span><b>${Math.round(S.power)}</b>
        <div class="h">Enhancements</div>
        <span>Critical strike</span><b>${S.crit.toFixed(1)}%</b><span>Haste</span><b>${S.haste.toFixed(1)}%</b>
        <span>Versatility</span><b>${S.vers.toFixed(1)}%</b><span>Dodge</span><b>${S.dodge.toFixed(1)}%</b>
        <span>Movement speed</span><b>${Math.round(S.speed / 7 * 100)}%</b><span>Average item level</span><b>${S.ilvl}</b>
        <div class="h">Racial trait</div><span style="grid-column:1/-1" class="dim">${esc(RACES[C.race].trait)}</span>
      </div><div class="col">${Rr.map(slot).join('')}</div></div>
      <p class="dim" style="font-size:12.5px;margin-bottom:0">Click a slot to take an item off. Right-click items in your bags to wear them.</p>`;
    for (const e of b.querySelectorAll('[data-eq]')) e.onclick = () => { unequip(e.dataset.eq); hideTip(); };
  });
  win('bags', 'Bags', 360, b => {
    const tab = b.dataset.tab || 'items';
    const head = `<div class="tabs"><button data-t="items" class="${tab === 'items' ? 'sel' : ''}">Items</button><button data-t="mats" class="${tab === 'mats' ? 'sel' : ''}">Reagent bag</button></div>`;
    let body = '';
    if (tab === 'items') {
      body = `<div class="grid">${C.bag.map((it, i) => {
        if (!it) return `<div class="slot empty" data-bi="${i}"></div>`;
        if (it.con) { const c = CONSUM[it.con]; return `<div class="slot" data-bi="${i}" data-tip="bag|${i}" draggable="true" data-drag="c:${it.con}" style="background-image:url(${icon(c.icon, c.col)});box-shadow:inset 0 0 0 2px ${QUAL[c.q].col}"><span class="ct">${it.n}</span></div>`; }
        return `<div class="slot" data-bi="${i}" data-tip="bag|${i}" style="background-image:url(${icon(slotIcon[it.slot], it.col)});box-shadow:inset 0 0 0 2px ${QUAL[it.q].col}"></div>`;
      }).join('')}</div>`;
    } else {
      const ids = Object.keys(C.mats).filter(k => C.mats[k] > 0);
      body = ids.length ? `<div class="mats">${ids.map(k => `<div class="mat" data-tip="mat|${k}" data-mat="${k}"><div class="ico" style="width:28px;height:28px;background-image:url(${icon(MATS[k].icon, MATS[k].col)})"></div><span style="flex:1">${esc(MATS[k].name)}</span><b>${C.mats[k]}</b></div>`).join('')}</div>` : '<p class="dim">Materials you gather and loot are stored here, without taking bag space.</p>';
    }
    b.innerHTML = head + body + `<div class="row" style="margin-top:10px;justify-content:space-between"><b style="color:#ffd76a">${fmtMoney(C.gold)}</b><span class="dim" style="font-size:12px">${C.bag.filter(Boolean).length}/${BAG_SIZE} slots</span></div><p class="dim" style="font-size:12px;margin:6px 0 0">Right-click to use or wear${vendorOpen ? ', or sell to the vendor' : ''}. Drag potions and food onto your action bar. Alt + right-click destroys an item.</p>`;
    for (const t of b.querySelectorAll('.tabs button')) t.onclick = () => { b.dataset.tab = t.dataset.t; refresh('bags'); };
    for (const e of b.querySelectorAll('[data-bi]')) {
      const i = +e.dataset.bi;
      e.oncontextmenu = ev => { ev.preventDefault(); bagUse(i, ev.altKey); };
      e.ondblclick = () => bagUse(i);
      if (e.dataset.drag) e.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', e.dataset.drag); dragFrom = -1; });
    }
    for (const e of b.querySelectorAll('[data-mat]')) e.oncontextmenu = ev => { ev.preventDefault(); if (vendorOpen) { const k = e.dataset.mat, n = C.mats[k]; addGold(MATS[k].price * n); C.mats[k] = 0; sfx('coin'); emit('bag'); } };
  }, { left: 'calc(100% - 380px)', top: '120px' });
  win('book', 'Spellbook', 460, b => {
    const K = CLASSES[C.cls];
    b.innerHTML = `<p class="dim" style="margin-top:0">${esc(K.name)} abilities. Drag one onto your action bar.</p><div class="list">${K.abil.map(a => `<div class="it" draggable="true" data-drag="a:${a.id}" data-tip="ab|${a.id}" style="${C.level < a.lvl ? 'opacity:.5' : ''}"><div class="ico" style="background-image:url(${icon(a.icon, K.col)})"></div><div style="flex:1"><b>${esc(a.name)}</b><div class="dim" style="font-size:12.5px">${C.level < a.lvl ? 'Learned at level ' + a.lvl : esc(a.desc)}</div></div></div>`).join('')}</div>`;
    for (const e of b.querySelectorAll('[data-drag]')) e.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', e.dataset.drag); dragFrom = -1; });
  });
  win('talents', 'Talents', 900, b => {
    const tree = talentTree(C.cls), K = CLASSES[C.cls];
    const spent = Object.values(C.talents).reduce((a, x) => a + x, 0);
    let h = `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span><b style="color:#ffd76a">${talentFree()}</b> points to spend · ${spent} of ${POINTS_TOTAL} spent</span><span class="dim" style="font-size:12.5px">One point per level from 2 to ${MAX_LEVEL}. The tree fills exactly at level ${MAX_LEVEL}.</span><button class="btn sm red" id="talReset">Reset (${fmtMoney(C.level * 50)})</button></div><div class="talents">`;
    tree.branches.forEach((br, bi) => {
      h += `<div class="branch"><h3 style="color:${br.col}">${esc(br.name)} <span class="dim" style="font-size:13px">${branchSpent(tree, C.talents, bi)}</span></h3>`;
      for (let t = 0; t <= 10; t++) {
        const ns = tree.nodes.filter(n => n.b === bi && n.t === t);
        const need = tierReq(t), okRow = branchSpent(tree, C.talents, bi) >= need;
        h += `<div class="tier">${t ? `<span class="rq ${okRow ? 'ok' : ''}" title="">${need} pts<br>lvl ${need + 1}+</span>` : ''}` + ns.map(n => {
          const r = C.talents[n.id] || 0, open = branchSpent(tree, C.talents, bi) >= tierReq(n.t);
          return `<div class="tnode ${n.cap ? 'cap' : ''} ${!open ? 'lock' : r >= n.max ? 'max' : r ? 'part' : ''}" data-tal="${n.id}" data-tip="tal|${n.id}" style="background-image:url(${icon(modIcon(n.mod), n.col)})"><span>${r}/${n.max}</span></div>`;
        }).join('') + `</div>`;
      }
      h += `</div>`;
    });
    b.innerHTML = h + `</div>`;
    for (const e of b.querySelectorAll('[data-tal]')) {
      const id = e.dataset.tal;
      e.onclick = () => { if (canTalent(tree, C.talents, id, talentFree())) { C.talents[id] = (C.talents[id] || 0) + 1; recalc(); sfx('click'); refresh('talents'); dots(); tipSrc = null; } else sfx('deny'); };
      e.oncontextmenu = ev => { ev.preventDefault(); if (canUntalent(tree, C.talents, id)) { C.talents[id]--; if (!C.talents[id]) delete C.talents[id]; recalc(); refresh('talents'); dots(); tipSrc = null; } else sfx('deny'); };
    }
    $('talReset').onclick = () => { const cost = C.level * 50; if (C.gold < cost) return emit('err', 'Not enough money.'); addGold(-cost); C.talents = {}; recalc(); refresh('talents'); dots(); };
    void K;
  });
  win('passive', 'Passive tree', 980, b => {
    b.style.padding = '0'; b.style.position = 'relative'; b.style.height = '100%';
    b.innerHTML = `<canvas id="ptCanvas"></canvas><div style="position:absolute;left:12px;top:10px;max-width:calc(100% - 190px);pointer-events:none;text-shadow:0 1px 3px #000;background:rgba(10,12,16,.86);border:1px solid #2e2618;border-radius:8px;padding:6px 10px"><div id="ptHead"></div><span class="dim" style="font-size:12.5px">Shared by every class, but the <b style="color:${CLASSES[C.cls].col}">diamond</b> Attuned shrines give each class its own power. Hover a node to see its path and cost; click to take the whole path; right-click to refund. Drag to pan, scroll to zoom.</span><div class="row" style="margin-top:6px;pointer-events:auto"><input id="ptSearch" placeholder="Search: crit, leech, Flurry…" style="width:200px;font-size:14px;padding:4px 8px" autocomplete="off"><span id="ptCount" class="dim" style="font-size:12.5px"></span><button class="btn sm" id="ptCenter">Center</button></div></div><button class="btn sm red" id="ptReset" style="position:absolute;right:12px;top:10px">Reset (${fmtMoney(C.level * 50)})</button>`;
    setupPassive(b.querySelector('#ptCanvas'));
    $('ptReset').onclick = () => { const cost = C.level * 50; if (C.gold < cost) return emit('err', 'Not enough money.'); addGold(-cost); C.passives = []; recalc(); refresh('passive'); dots(); };
  }, { h: 720, top: '30px' });
  win('prof', 'Professions', 760, b => {
    const known = Object.keys(C.profs);
    if (!known.length) { b.innerHTML = `<p>You have no professions yet. Visit the <b>Profession Trainer</b> in town to learn up to ${PRIMARY_PROF_MAX} primary professions, plus Cooking and Fishing.</p>`; return; }
    let sel = b.dataset.sel; if (!known.includes(sel)) sel = known.find(p => PROFS[p].kind === 'craft') || known[0];
    b.dataset.sel = sel;
    let h = `<div style="display:grid;grid-template-columns:220px 1fr;gap:14px"><div>`;
    for (const p of known) { const P = PROFS[p], s = C.profs[p].skill; h += `<div class="it ${p === sel ? 'sel' : ''}" data-p="${p}" style="padding:6px 8px;border-radius:7px;cursor:pointer;border:1px solid ${p === sel ? '#7a5f33' : 'transparent'}"><div class="row"><div class="ico" style="width:28px;height:28px;background-image:url(${icon(P.icon, '#5a4a2a')})"></div><b>${P.name}</b></div><div class="bar sm" style="margin-top:4px"><i style="background:linear-gradient(#5ad85a,#2a7a2a);transform:scaleX(${s / 450})"></i></div><div class="dim" style="font-size:12px">${s} / 450 · ${P.kind === 'gather' ? 'Gathering' : 'Crafting'}</div></div>`; }
    h += `</div><div>`;
    const P = PROFS[sel];
    if (P.kind === 'gather') {
      h += `<h3 class="ttl" style="margin:0 0 6px">${P.name}</h3><p>${esc(P.desc)}</p><p class="dim">${sel === 'mining' ? 'Look for orange-glinting rock veins; they show on your minimap as orange diamonds.' : sel === 'herbalism' ? 'Herbs glow softly in the grass; they show on your minimap as green diamonds.' : sel === 'skinning' ? 'After looting a slain beast, interact with its body again to skin it.' : 'Find rings of ripples on open water; they show on your minimap as blue diamonds.'} Skill rises as you gather. Starting zones teach up to about 90.</p>`;
    } else {
      const recs = RECIPES.filter(r => r.prof === sel);
      let rs = b.dataset.rec; if (!recs.some(r => r.id === rs)) rs = recs.find(r => r.skill <= C.profs[sel].skill)?.id;
      b.dataset.rec = rs;
      h += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="list" style="max-height:420px;overflow:auto">`;
      for (const r of recs) { const known = r.skill <= C.profs[sel].skill; const d = diffClass(r, C.profs[sel].skill); h += `<div class="recipe ${r.id === rs ? 'sel' : ''} ${known ? d : 'd-x'}" data-r="${r.id}" data-tip="rec|${r.id}" style="${known ? '' : 'opacity:.55'}">${esc(r.name)}${known ? ` <span class="dim" style="font-weight:400">(${craftable(r)})</span>` : ` <span class="dim" style="font-weight:400">skill ${r.skill}</span>`}</div>`; }
      h += `</div><div>`;
      const r = recs.find(x => x.id === rs);
      if (r) {
        const out = r.out;
        const oi = out.mat ? icon(MATS[out.mat].icon, MATS[out.mat].col) : out.con ? icon(CONSUM[out.con].icon, CONSUM[out.con].col) : icon(slotIcon[out.gear], '#4a6a9a');
        h += `<div class="row"><div class="ico" style="background-image:url(${oi})"></div><b style="font-size:16px">${esc(r.name)}</b></div>`;
        h += `<p class="dim" style="font-size:13px">${out.gear ? `Crafted ${QUAL[out.q].name.toLowerCase()} ${SLOT_NAME[out.gear].toLowerCase()} (${out.type}), item level ${out.ilvl}. Crafted gear is stronger than anything that drops at its level.` : out.con ? esc(CONSUM[out.con].desc) + (out.n > 1 ? ` Makes ${out.n}.` : '') : `Makes ${out.n} ${MATS[out.mat].name}.`}</p>`;
        h += `<div class="lab">Reagents</div>` + Object.entries(r.mats).map(([m, n]) => `<div class="reag" data-tip="mat|${m}"><div class="ico" style="width:24px;height:24px;background-image:url(${icon(MATS[m].icon, MATS[m].col)})"></div><span style="flex:1">${esc(MATS[m].name)}</span><b style="color:${(C.mats[m] || 0) >= n ? '#8aff8a' : '#ff6a5a'}">${C.mats[m] || 0}/${n}</b></div>`).join('');
        h += `<div class="row" style="margin-top:10px"><button class="btn" id="craft1" ${craftable(r) ? '' : 'disabled'}>Craft</button><button class="btn" id="craftAll" ${craftable(r) > 1 ? '' : 'disabled'}>Craft all (${craftable(r)})</button></div><p class="dim" style="font-size:12px">${MATS.vial.name}, spices, thread and flux are sold by provisioners.</p>`;
      }
      h += `</div></div>`;
    }
    b.innerHTML = h + `</div></div>`;
    for (const e of b.querySelectorAll('[data-p]')) e.onclick = () => { b.dataset.sel = e.dataset.p; refresh('prof'); };
    for (const e of b.querySelectorAll('[data-r]')) e.onclick = () => { b.dataset.rec = e.dataset.r; refresh('prof'); };
    const r = RECIPES.find(x => x.id === b.dataset.rec);
    if ($('craft1')) $('craft1').onclick = () => craft(r, 1);
    if ($('craftAll')) $('craftAll').onclick = () => craft(r, craftable(r));
  });
  win('quests', 'Quest log', 560, b => {
    const act = Object.keys(C.quests).filter(k => C.quests[k].s === 'active').map(questById).filter(Boolean);
    const done = Object.keys(C.quests).filter(k => C.quests[k].s === 'done').length;
    b.innerHTML = act.length ? act.map(q => `<div style="margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #2e2618"><div class="row" style="justify-content:space-between"><b class="ttl" style="font-size:17px;color:#ffd76a">${esc(q.name)}</b><span class="dim">Level ${q.lvl} · ${esc(ZONES[q.zone].name)}</span></div><p style="margin:4px 0;color:#d6cdb8">${esc(q.text)}</p>${q.obj.map((o, i) => `<div class="${C.quests[q.uid].c[i] >= o.n ? 'g' : ''}" style="color:${C.quests[q.uid].c[i] >= o.n ? '#8aff8a' : '#e9dfc9'}">• ${esc(o.label)}${o.n > 1 ? `: ${C.quests[q.uid].c[i]}/${o.n}` : ''}</div>`).join('')}<button class="btn sm red" data-ab="${q.uid}" style="margin-top:6px">Abandon</button></div>`).join('') + `<p class="dim">${done} quests completed.</p>` : `<p>No active quests. Look for <b style="color:#ffd200">!</b> above townsfolk.</p><p class="dim">${done} quests completed.</p>`;
    for (const e of b.querySelectorAll('[data-ab]')) e.onclick = () => { delete C.quests[e.dataset.ab]; renderTracker(); refresh('quests'); };
  });
  win('map', 'Map', 640, b => {
    b.innerHTML = `<div class="ttl" style="font-size:18px;margin-bottom:6px">${esc(W.Z.name)} <span class="dim" style="font-size:14px">· ${esc(W.Z.sub)} · levels 1 to 12</span></div><canvas id="mapC" width="600" height="600"></canvas><p class="dim" style="font-size:12.5px;margin:6px 0 0">Gold circles mark places your quests send you. The town of ${esc(W.Z.town)} lies at the centre.</p>`;
    drawMap($('mapC'));
  });
  win('social', 'Social', 560, b => {
    const on = net.state === 'on';
    let h = `<div class="lab">Party</div>`;
    if (inParty()) {
      h += `<div class="list">` + [{ name: C.name + ' (you)', level: C.level, cls: C.cls, me: 1 }, ...net.party].map(r => `<div class="it"><b style="color:${CLASSES[r.cls].col}">${esc(r.name)}</b><span class="dim">${r.level} ${CLASSES[r.cls].name}${r.zone && r.zone !== W.zone ? ' · ' + esc(zoneLabel(r.zone) || '') : ''}</span><span style="flex:1"></span>${isLeader() && !r.me ? `<button class="btn sm red" data-kick="${esc(r.pid)}">Remove</button>` : ''}</div>`).join('') + `</div><button class="btn sm red" id="btnLeave" style="margin-top:6px">${isLeader() ? 'Disband party' : 'Leave party'}</button>`;
      h += `<p class="dim" style="font-size:12.5px">Party members in the same zone share kills, quest credit and healing. Type /p to talk to your party.</p>`;
    } else h += `<p class="dim">You are not in a party. Invite someone from the list below, or type /invite name.</p>`;
    h += `<div class="lab" style="margin-top:10px">Players online</div>`;
    if (!on) h += `<p class="dim">${net.state === 'checking' ? 'Connecting…' : window.vmDesktop ? 'Could not reach the online world. Check your internet connection, then restart Vaelmoor.' : 'Online play needs Vaelmoor opened from its claude.ai link while signed in. Share the link with friends so they can join you.'}</p>`;
    else if (!net.online.length) h += `<p class="dim">Nobody else is online right now. ${window.vmDesktop ? 'Friends who install Vaelmoor join the same world automatically.' : 'Share this page\'s link with friends so they can create heroes and join you.'}</p>`;
    else h += `<div class="list">` + net.online.map(o => `<div class="it"><span class="crest" style="width:26px;height:26px;font-size:12px;background:${FACTIONS[o.fac].col}">${esc(o.name[0])}</span>${o.gm ? '<span class="gm">GM</span>' : ''}<b style="color:${CLASSES[o.cls].col}">${esc(o.name)}</b><span class="dim">${o.level} ${RACES[o.race].name} ${CLASSES[o.cls].name} · ${esc(zoneLabel(o.zone) || '')}</span><span style="flex:1"></span><button class="btn sm" data-wh="${esc(o.name)}">Whisper</button>${!hostileFactions(RACES[C.race].fac, o.fac) && !o.pt ? `<button class="btn sm" data-inv="${esc(o.pid)}">Invite</button>` : ''}</div>`).join('') + `</div>`;
    b.innerHTML = h;
    for (const e of b.querySelectorAll('[data-wh]')) e.onclick = () => { $('chatIn').value = '/w ' + e.dataset.wh + ' '; $('chatIn').focus(); };
    for (const e of b.querySelectorAll('[data-inv]')) e.onclick = () => invite(e.dataset.inv);
    for (const e of b.querySelectorAll('[data-kick]')) e.onclick = () => kick(e.dataset.kick);
    if ($('btnLeave')) $('btnLeave').onclick = () => { leaveParty(); refresh('social'); };
  });
  win('menu', 'Game menu', 460, b => {
    const s = G.settings;
    b.innerHTML = `<div class="slider"><span>Graphics quality</span><select id="sQ"><option value="ultra">Ultra</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select><span></span></div>
      <div class="slider"><span>Render scale</span><input type="range" id="sRS" min="0.5" max="1" step="0.05"><span id="vRS"></span></div>
      <div class="slider"><span>Mouse sensitivity</span><input type="range" id="sSens" min="0.3" max="2.5" step="0.05"><span id="vSens"></span></div>
      <div class="slider"><span>Field of view</span><input type="range" id="sFov" min="55" max="100" step="1"><span id="vFov"></span></div>
      <div class="slider"><span>Master volume</span><input type="range" id="sVol" min="0" max="1" step="0.05"><span id="vVol"></span></div>
      <div class="slider"><span>Music</span><input type="range" id="sMus" min="0" max="1" step="0.05"><span id="vMus"></span></div>
      <label class="row" style="margin:8px 0"><input type="checkbox" id="sInv"> Invert mouse look</label>
      <div class="lab">Controls</div>
      <p class="dim" style="font-size:13px;line-height:1.55;margin-top:2px"><kbd>W</kbd><kbd>S</kbd> move · <kbd>A</kbd><kbd>D</kbd> turn (the camera follows) · <kbd>Q</kbd><kbd>E</kbd> strafe · hold right mouse to steer with the mouse · <kbd>Space</kbd> jump · <kbd>R</kbd> autorun · hold left mouse to look around · mouse wheel zooms · <kbd>V</kbd> first/third person · <kbd>Tab</kbd> next enemy · <kbd>1</kbd>–<kbd>=</kbd> abilities · <kbd>F</kbd> or right-click to talk, loot, gather and attack · <kbd>Enter</kbd> chat · <kbd>C</kbd> <kbd>B</kbd> <kbd>U</kbd> <kbd>N</kbd> <kbd>P</kbd> <kbd>K</kbd> <kbd>L</kbd> <kbd>M</kbd> <kbd>O</kbd> windows</p>
      <div class="row" style="margin-top:10px"><button class="btn" id="mResume">Resume</button><button class="btn red" id="mLogout">Log out to hero select</button></div>`;
    const bind = (id, key, fmt) => { const e = $(id); e.value = s[key]; const v = $('v' + id.slice(1)); if (v) v.textContent = fmt(s[key]); e.oninput = () => { s[key] = +e.value; if (v) v.textContent = fmt(s[key]); saveSettings(); setVolumes(); }; };
    $('sQ').value = s.quality; $('sQ').onchange = () => { s.quality = $('sQ').value; saveSettings(); };
    bind('sRS', 'scale', v => Math.round(v * 100) + '%'); bind('sSens', 'sens', v => v.toFixed(2)); bind('sFov', 'fov', v => v + '°'); bind('sVol', 'vol', v => Math.round(v * 100) + '%'); bind('sMus', 'music', v => Math.round(v * 100) + '%');
    $('sInv').checked = s.invertY; $('sInv').onchange = () => { s.invertY = $('sInv').checked; saveSettings(); };
    $('mResume').onclick = () => closeWin('menu');
    $('mLogout').onclick = () => { closeWin('menu'); emit('logout'); };
  });
  win('npc', 'NPC', 520, () => { });
  win('vendor', 'Provisioner', 440, () => { }, { onClose: () => { vendorOpen = false; refresh('bags'); } });
  win('trainer', 'Profession Trainer', 560, () => { });
  win('flight', 'Flight Master', 520, () => { });
  win('loot', 'Loot', 320, () => { }, { left: 'calc(50% + 120px)', top: '30%' });
}
function bagUse(i, destroy) {
  const it = C.bag[i]; if (!it) return;
  if (destroy) { C.bag[i] = null; emit('msg', `You destroy ${it.con ? CONSUM[it.con].name : it.name}.`, 'warn'); emit('bag'); hideTip(); return; }
  if (vendorOpen) { const price = it.con ? CONSUM[it.con].price * it.n : it.price; addGold(price); C.bag[i] = null; sfx('coin'); emit('msg', `Sold for ${fmtMoney(price)}.`); emit('bag'); hideTip(); return; }
  if (it.con) useConsumable(it.con); else equipFromBag(i);
  hideTip();
}

// ---------- crafting ----------
function diffClass(r, s) { const d = r.skill + 10 - s; return d >= 0 ? 'd-o' : d >= -15 ? 'd-y' : d >= -30 ? 'd-g' : 'd-x'; }
function craftable(r) { let n = 999; for (const [m, k] of Object.entries(r.mats)) n = Math.min(n, Math.floor((C.mats[m] || 0) / k)); return n; }
function recipeTip(id) { const r = RECIPES.find(x => x.id === id); if (!r) return null; const o = r.out; if (o.con) return conTip(o.con); if (o.mat) return tipFor('mat|' + o.mat); return `<div class="tn" style="color:${QUAL[o.q].col}">${esc(r.name)}</div><div class="w">Item level ${o.ilvl} ${SLOT_NAME[o.gear]}, ${o.type}</div><div class="y">Requires ${PROFS[r.prof].name} ${r.skill}</div>`; }
function craft(r, n) {
  if (!r || n <= 0 || G.cast) return;
  if (inCombat()) return emit('err', 'You are in combat.');
  const one = () => {
    if (craftable(r) <= 0) return;
    G.cast = { kind: 'craft', t: 0, max: 1.4, label: r.name, done: () => {
      if (craftable(r) <= 0) return;
      for (const [m, k] of Object.entries(r.mats)) C.mats[m] -= k;
      const o = r.out;
      if (o.mat) addMat(o.mat, o.n);
      else if (o.con) addItem({ con: o.con, n: o.n });
      else { const stat = o.stat === 'any' ? 'any' : o.stat; const it = makeItem(o.gear, { ilvl: o.ilvl, q: o.q, type: o.type === 'jewel' ? 'jewel' : o.type, stat, crafted: true, name: r.name }); addItem(it); emit('msg', `You create ${it.name}.`, 'loot', it); }
      skillUp(r.prof, r.skill + 10 - C.profs[r.prof].skill);
      sfx(r.prof === 'smithing' ? 'mine' : 'pickup');
      emit('bag');
      if (--n > 0 && craftable(r) > 0) setTimeout(one, 100);
    } };
    emit('cast');
  };
  one();
}

// ---------- NPCs ----------
let npcCur = null;
function openNpc(n) {
  npcCur = n;
  questProgress('talk', n.role);
  const o = wins.npc; o.title.textContent = n.name;
  o.build = b => {
    const Q = zoneQuests(W.zone);
    const ready = Q.filter(q => q.giver === n.role && questReady(q));
    const avail = Q.filter(q => q.giver === n.role && questAvailable(q));
    const act = Q.filter(q => q.giver === n.role && C.quests[q.uid]?.s === 'active' && !questReady(q));
    const greet = { quest: `Well met, ${C.name}. ${W.Z.town} needs every able hand these days.`, quest2: `Keep your blade sharp, traveler. The wilds grow restless.`, vendor: `Vials, spices, thread and bread! Fair prices for fair folk.`, trainer: `A trade will serve you well: gather what the land offers, or craft what heroes need.`, flight: `My mounts can carry you to any friendly land in the realm.`, rift: `The rifts tear open onto places that should not be, ${C.name}. Step through, cut down what waits there, and face its Guardian before the rift closes.`, inn: `Rest your bones, ${C.name}. You'll wake here if the wilds get the better of you.`, guard: `Move along, ${C.name}. Nothing with fangs gets past these gates while I stand watch. If something chases you, run to us.` }[n.role];
    let h = `<div class="dim" style="margin-bottom:4px">&lt;${esc(n.title)}&gt;</div><div class="qtext">${esc(greet)}</div><div class="list" style="margin-top:10px">`;
    for (const q of ready) h += `<div class="opt" data-q="${q.uid}"><span class="mk" style="color:#ffd200">?</span>${esc(q.name)}</div>`;
    for (const q of avail) h += `<div class="opt" data-q="${q.uid}"><span class="mk" style="color:#ffd200">!</span>${esc(q.name)} <span class="dim">(level ${q.lvl})</span></div>`;
    for (const q of act) h += `<div class="opt" data-q="${q.uid}"><span class="mk" style="color:#9a9a9a">?</span>${esc(q.name)}</div>`;
    if (n.role === 'vendor') h += `<div class="opt" data-act="vendor"><span class="mk">◆</span>Let me browse your goods.</div>`;
    if (n.role === 'trainer') h += `<div class="opt" data-act="trainer"><span class="mk">◆</span>Teach me a profession.</div>`;
    if (n.role === 'flight') h += `<div class="opt" data-act="flight"><span class="mk">◆</span>Show me where I can fly.</div>`;
    if (n.role === 'rift') h += `<div class="opt" data-act="rift"><span class="mk" style="color:#c890ff">◆</span>Open a Greater Rift.</div>`;
    if (n.role === 'inn') h += `<div class="opt" data-act="inn"><span class="mk">◆</span>Buy a hot meal (restores health and mana).</div>`;
    b.innerHTML = h + `</div>`;
    for (const e of b.querySelectorAll('[data-q]')) e.onclick = () => openQuest(questById(e.dataset.q));
    for (const e of b.querySelectorAll('[data-act]')) e.onclick = () => {
      const a = e.dataset.act;
      if (a === 'vendor') openVendor(n); if (a === 'trainer') openTrainer(); if (a === 'flight') openFlight();
      if (a === 'rift') { emit('openRiftWin'); return; }
      if (a === 'inn') { const cost = Math.round(scale(C.level) * 5); if (C.gold < cost) return emit('err', 'Not enough money.'); addGold(-cost); C.hp = S.maxHp; if (CLASSES[C.cls].res !== 'rage') C.res = 100; emit('msg', 'You feel refreshed.'); }
    };
  };
  openWin('npc');
}
function openQuest(q) {
  const o = wins.npc; const s = C.quests[q.uid];
  curRewards = q.id === 'trade' || q.id === 'q9' ? [] : questChoices(q); rewardPick = curRewards.length ? -1 : 0;
  o.build = b => {
    const ready = questReady(q), active = s && s.s === 'active';
    let h = `<div class="qtext"><h3>${esc(q.name)}</h3>${esc(q.text)}<div style="margin-top:8px"><b>${ready ? 'You have done what was asked.' : 'Objectives'}</b>${q.obj.map((ob, i) => `<div>• ${esc(ob.label)}${ob.n > 1 ? ` (${active ? C.quests[q.uid].c[i] : 0}/${ob.n})` : ''}</div>`).join('')}</div>`;
    h += `<div style="margin-top:8px"><b>Rewards</b>: ${questRewardXp(q)} experience, ${fmtMoney(questRewardGold(q))}</div>`;
    if (curRewards.length) h += `<div style="margin-top:4px">Choose one:</div><div class="rew">${curRewards.map((it, i) => `<div class="it ${rewardPick === i ? 'sel' : ''}" data-rw="${i}" data-tip="rew|${i}"><div class="ico" style="width:26px;height:26px;background-image:url(${icon(slotIcon[it.slot], it.col)})"></div><span style="color:${it.q >= 3 ? '#0050b0' : it.q === 4 ? '#7020b0' : '#107010'}">${esc(it.name)}</span></div>`).join('')}</div>`;
    h += `</div><div class="row" style="margin-top:10px">`;
    if (!s) h += `<button class="btn" id="qAcc">Accept</button>`;
    else if (ready) h += `<button class="btn" id="qDone" ${curRewards.length && rewardPick < 0 ? 'disabled' : ''}>Complete quest</button>`;
    h += `<button class="btn" id="qBack">Back</button></div>`;
    b.innerHTML = h;
    for (const e of b.querySelectorAll('[data-rw]')) e.onclick = () => { rewardPick = +e.dataset.rw; o.build(b); };
    if ($('qAcc')) $('qAcc').onclick = () => { acceptQuest(q); questProgress('talk', npcCur.role); renderTracker(); openNpc(npcCur); };
    if ($('qDone')) $('qDone').onclick = () => { if (C.bag.indexOf(null) < 0 && curRewards.length) return emit('err', 'Your bags are full.'); completeQuest(q, curRewards[rewardPick]); renderTracker(); openNpc(npcCur); };
    $('qBack').onclick = () => openNpc(npcCur);
  };
  o.build(o.body);
}
const VENDOR = [['mat', 'vial', 5], ['mat', 'spice', 5], ['mat', 'thread', 5], ['mat', 'flux', 5], ['con', 'bread', 1]];
function openVendor() {
  vendorOpen = true;
  const o = wins.vendor;
  o.build = b => {
    b.innerHTML = `<div class="list">${VENDOR.map(([k, id, n], i) => { const d = k === 'mat' ? MATS[id] : CONSUM[id]; const price = d.price * 4 * n; return `<div class="it" data-buy="${i}" data-tip="${k}|${id}"><div class="ico" style="background-image:url(${icon(d.icon, d.col)})"></div><div style="flex:1"><b>${esc(d.name)}</b>${n > 1 ? ` <span class="dim">x${n}</span>` : ''}</div><b style="color:#ffd76a">${fmtMoney(price)}</b></div>`; }).join('')}</div>
      <div class="row" style="margin-top:10px;justify-content:space-between"><b style="color:#ffd76a">You have ${fmtMoney(C.gold)}</b><button class="btn sm" id="sellGrey">Sell grey items</button></div><p class="dim" style="font-size:12.5px">Right-click items in your bags to sell them. Right-click a material in the reagent bag to sell the stack.</p>`;
    for (const e of b.querySelectorAll('[data-buy]')) e.onclick = () => { const [k, id, n] = VENDOR[+e.dataset.buy]; const d = k === 'mat' ? MATS[id] : CONSUM[id]; const price = d.price * 4 * n; if (C.gold < price) { emit('err', 'Not enough money.'); sfx('deny'); return; } if (k === 'mat') addMat(id, n); else if (!addItem({ con: id, n })) return; addGold(-price); sfx('coin'); };
    $('sellGrey').onclick = () => { let t = 0; C.bag.forEach((it, i) => { if (it && !it.con && it.q === 0) { t += it.price; C.bag[i] = null; } }); if (t) { addGold(t); sfx('coin'); emit('msg', `Sold grey items for ${fmtMoney(t)}.`); emit('bag'); } };
  };
  openWin('vendor'); openWin('bags');
}
function openTrainer() {
  const o = wins.trainer;
  o.build = b => {
    const prim = primaryProfs().length;
    b.innerHTML = `<p class="dim" style="margin-top:0">You may know ${PRIMARY_PROF_MAX} primary professions (${prim} known). Cooking and Fishing are secondary and free for everyone. Gathering pairs well with crafting: Mining with Smithing or Jewelcrafting, Herbalism with Alchemy, Skinning with Leatherworking.</p><div class="list">${Object.entries(PROFS).map(([k, P]) => {
      const has = !!C.profs[k];
      return `<div class="it"><div class="ico" style="background-image:url(${icon(P.icon, P.secondary ? '#3a5a6a' : '#5a4a2a')})"></div><div style="flex:1"><b>${P.name}</b> <span class="dim">${P.secondary ? 'Secondary' : 'Primary'}${has ? ' · skill ' + C.profs[k].skill : ''}</span><div class="dim" style="font-size:12.5px">${esc(P.desc)}</div></div>${has ? `<button class="btn sm red" data-un="${k}">Unlearn</button>` : `<button class="btn sm" data-learn="${k}" ${!P.secondary && prim >= PRIMARY_PROF_MAX ? 'disabled' : ''}>Learn</button>`}</div>`;
    }).join('')}</div>`;
    for (const e of b.querySelectorAll('[data-learn]')) e.onclick = () => { learnProf(e.dataset.learn); sfx('quest'); };
    for (const e of b.querySelectorAll('[data-un]')) e.onclick = () => { if (e.dataset.arm) { unlearnProf(e.dataset.un); } else { e.dataset.arm = 1; e.textContent = 'Lose all skill?'; } };
  };
  openWin('trainer');
}
function openFlight() {
  const o = wins.flight, myF = RACES[C.race].fac;
  o.build = b => {
    b.innerHTML = `<p class="dim" style="margin-top:0">Fly to the homelands of your faction's peoples and of the neutral Wayfarer Accord. Every starting zone covers levels 1 to 12.</p><div class="list">${ZONE_IDS.map(z => {
      const Z = ZONES[z], f = zoneFaction(z), ok = !hostileFactions(myF, f), here = z === W.zone, cost = Math.round(scale(C.level) * 30);
      return `<div class="it" style="${ok ? '' : 'opacity:.45'}"><span class="crest" style="width:30px;height:30px;font-size:13px;background:${FACTIONS[f].col}">${esc(Z.name[0])}</span><div style="flex:1"><b>${esc(Z.name)}</b><div class="dim" style="font-size:12.5px">${esc(Z.sub)} · ${FACTIONS[f].short}${ok ? '' : ' · hostile territory'}</div></div>${here ? '<span class="dim">You are here</span>' : ok ? `<button class="btn sm" data-fly="${z}">Fly (${fmtMoney(cost)})</button>` : ''}</div>`;
    }).join('')}</div>`;
    for (const e of b.querySelectorAll('[data-fly]')) e.onclick = () => { const cost = Math.round(scale(C.level) * 30); if (C.gold < cost) return emit('err', 'Not enough money.'); addGold(-cost); closeAll(); questProgress('talk', 'flight'); emit('travel', e.dataset.fly); };
  };
  openWin('flight');
}
function openLoot(e) {
  G.loot = e;
  const o = wins.loot;
  o.build = b => {
    if (!lootLeft(e)) { b.innerHTML = '<p class="dim">Empty.</p>'; return; }
    b.innerHTML = `<div class="list">${e.coin > 0 ? `<div class="it" data-l="coin"><div class="ico" style="background-image:url(${icon('coin', '#a8822a')})"></div><b style="color:#ffd76a">${fmtMoney(e.coin)}</b></div>` : ''}${e.loot.map((it, i) => {
      const nm = it.mat ? MATS[it.mat].name : it.con ? CONSUM[it.con].name : it.name, col = it.mat ? '#fff' : it.con ? QUAL[CONSUM[it.con].q].col : QUAL[it.q].col;
      const ic = it.mat ? icon(MATS[it.mat].icon, MATS[it.mat].col) : it.con ? icon(CONSUM[it.con].icon, CONSUM[it.con].col) : icon(slotIcon[it.slot], it.col);
      return `<div class="it" data-l="${i}" data-tip="loot|${i}"><div class="ico" style="background-image:url(${ic})"></div><b style="color:${col}">${esc(nm)}${it.n > 1 ? ' x' + it.n : ''}</b></div>`;
    }).join('')}</div><button class="btn sm" id="lootAll" style="margin-top:8px">Take all</button>`;
    for (const x of b.querySelectorAll('[data-l]')) x.onclick = () => { takeLoot(e, x.dataset.l === 'coin' ? 'coin' : +x.dataset.l); hideTip(); };
    $('lootAll').onclick = () => { if (e.coin > 0) takeLoot(e, 'coin'); while (e.loot.length) { const n = e.loot.length; takeLoot(e, 0); if (e.loot.length === n) break; } };
  };
  openWin('loot');
}

// ---------- passive tree canvas ----------
function setupPassive(cv) {
  const pt = passiveTree(), taken = new Set(C.passives), K = CLASSES[C.cls];
  let zoom = 0.3, ox = 0, oy = 0, hover = null, dragging = false, moved = 0, path = [], query = '', hits = new Set();
  const dpr = devicePixelRatio || 1;
  const fit = () => { const r = cv.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr; draw(); };
  const sx = n => cv.width / 2 + (n.x * zoom + ox) * dpr, sy = n => cv.height / 2 + (n.y * zoom + oy) * dpr;
  const effect = n => passiveEffect(n, C.cls);
  const head = () => { const h = $('ptHead'); if (h) h.innerHTML = `<b style="color:#ffd76a">${passiveFree()}</b> points to spend · ${C.passives.length} of ${PASSIVE_TOTAL} spent · ${pt.count.toLocaleString('en-US')} nodes`; };
  function draw() {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 40 * dpr;
    x.clearRect(0, 0, W, H);
    const pos = new Float32Array(pt.nodes.length * 2);
    for (const n of pt.nodes) { pos[n.id * 2] = sx(n); pos[n.id * 2 + 1] = sy(n); }
    const vis = id => { const px = pos[id * 2], py = pos[id * 2 + 1]; return px > -pad && py > -pad && px < W + pad && py < H + pad; };
    const onP = new Set(path);
    // roads: one batched stroke per style instead of one per line
    const lines = (test, col, w) => {
      x.beginPath();
      for (const n of pt.nodes) for (const a of n.adj) if (a > n.id && (vis(n.id) || vis(a)) && test(n.id, a)) { x.moveTo(pos[n.id * 2], pos[n.id * 2 + 1]); x.lineTo(pos[a * 2], pos[a * 2 + 1]); }
      x.strokeStyle = col; x.lineWidth = w; x.stroke();
    };
    const has = id => id === 0 || taken.has(id);
    lines((a, b) => !(has(a) && has(b)), '#3a3428', Math.max(1, 2.5 * zoom) * dpr);
    if (path.length) lines((a, b) => (onP.has(a) || has(a)) && (onP.has(b) || has(b)) && (onP.has(a) || onP.has(b)), 'rgba(140,220,255,.9)', Math.max(1.5, 3.5 * zoom) * dpr);
    lines((a, b) => has(a) && has(b), '#e8c060', Math.max(1.5, 3.5 * zoom) * dpr);
    // nodes
    const tiny = zoom < 0.16, free = passiveFree();
    for (const n of pt.nodes) {
      if (!vis(n.id)) continue;
      const px = pos[n.id * 2], py = pos[n.id * 2 + 1], on = has(n.id);
      const big = n.start || n.key || n.notable || n.attune !== undefined;
      if (tiny && !big && !on && !hits.has(n.id) && !onP.has(n.id)) { x.fillStyle = '#4a4030'; x.fillRect(px - dpr, py - dpr, 2 * dpr, 2 * dpr); continue; }
      const r = (n.start ? 22 : n.key ? 19 : n.attune !== undefined ? 14 : n.notable ? 12 : 6.5) * dpr * Math.max(zoom, n.key || n.attune !== undefined ? 0.5 : 0.4);
      const can = !on && free > 0 && canPassive(taken, n.id);
      const col = n.attune !== undefined ? K.col : n.col || '#e8c060';
      x.beginPath();
      if (n.attune !== undefined) { x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath(); }
      else x.arc(px, py, r, 0, 7);
      x.fillStyle = on ? col : onP.has(n.id) ? '#1d3a48' : '#14161a'; x.fill();
      x.lineWidth = (n.key ? 3.5 : n.attune !== undefined ? 3 : 1.6) * dpr;
      x.strokeStyle = on ? '#fff3c8' : onP.has(n.id) ? '#8ad8ff' : can ? '#ffd76a' : n.notable || n.key || n.attune !== undefined ? col : '#4a4030';
      x.stroke();
      if (hits.has(n.id)) { x.lineWidth = 2.5 * dpr; x.strokeStyle = '#7aff7a'; x.beginPath(); x.arc(px, py, r + 5 * dpr, 0, 7); x.stroke(); }
      if (hover === n) { x.lineWidth = 2.5 * dpr; x.strokeStyle = '#fff'; x.beginPath(); x.arc(px, py, r + 4 * dpr, 0, 7); x.stroke(); }
    }
    // section names
    x.font = `${Math.max(12, 30 * zoom) * dpr}px Marcellus SC`; x.textAlign = 'center'; x.fillStyle = 'rgba(255,240,200,.5)';
    pt.sect.forEach((s, i) => { const a = i * Math.PI / 3; for (const k of [0.32, 0.75]) x.fillText(s.name, sx({ x: Math.cos(a) * pt.outer * k, y: 0 }), sy({ x: 0, y: Math.sin(a) * pt.outer * k })); });
  }
  const pick = ev => {
    const r = cv.getBoundingClientRect(), mx = (ev.clientX - r.left - r.width / 2 - ox) / zoom, my = (ev.clientY - r.top - r.height / 2 - oy) / zoom;
    let best = null, bd = 1e18;
    for (const n of pt.nodes) { const d = (n.x - mx) ** 2 + (n.y - my) ** 2; if (d < bd) { bd = d; best = n; } }
    const reach = (best && (best.key ? 26 : best.notable || best.attune !== undefined ? 20 : 13)) / Math.min(1, zoom);
    return Math.sqrt(bd) < Math.max(reach, 8 / zoom) ? best : null;
  };
  const tipFor = n => {
    if (n.start) return `<div class="tn" style="color:#e8c060">${esc(n.name)}</div><div class="d">Every path begins here.</div>`;
    const e = effect(n), on = taken.has(n.id);
    let h = `<div class="tn" style="color:${n.attune !== undefined ? K.col : n.col || '#e8c060'}">${esc(e.name)}${n.key ? ' <span class="y">(Keystone)</span>' : n.notable ? ' <span class="y">(Notable)</span>' : ''}</div>`;
    if (n.attune !== undefined) h += `<div class="y">Attuned to the ${esc(K.name)}: every class finds a different power here.</div>`;
    h += `<div class="g">${modText(e.mod, 1, k => abilityDef(k)?.name || k)}</div>`;
    if (on) h += `<div class="d">Taken. Right-click to refund.</div>`;
    else if (path.length) h += `<div class="${path.length <= passiveFree() ? 'w' : 'r'}">Costs ${path.length} point${path.length > 1 ? 's' : ''} to reach (you have ${passiveFree()}). Click to take the whole path.</div>`;
    return h;
  };
  cv.onmousedown = () => { dragging = true; moved = 0; };
  cv.onmousemove = ev => {
    if (dragging && (ev.buttons & 1)) { ox += ev.movementX; oy += ev.movementY; moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); draw(); return; }
    const n = pick(ev);
    if (n !== hover) {
      hover = n; path = n && !n.start && !taken.has(n.id) ? passivePath(taken, n.id) : [];
      draw(); if (n) showTip(tipFor(n), ev); else hideTip();
    } else moveTip(ev);
  };
  addEventListener('mouseup', () => { dragging = false; });
  const changed = () => { C.passives = [...taken]; recalc(); dots(); head(); path = hover && !taken.has(hover.id) ? passivePath(taken, hover.id) : []; draw(); if (hover) showTip(tipFor(hover), { clientX: lastX, clientY: lastY }); };
  let lastX = 0, lastY = 0; cv.addEventListener('mousemove', ev => { lastX = ev.clientX; lastY = ev.clientY; });
  cv.onclick = ev => {
    if (moved > 4) return;
    const n = pick(ev); if (!n || n.start || taken.has(n.id)) return;
    const p = passivePath(taken, n.id);
    if (!p.length) return sfx('deny');
    if (p.length > passiveFree()) { emit('err', `That needs ${p.length} points; you have ${passiveFree()}.`); return sfx('deny'); }
    for (const id of p) taken.add(id);
    sfx('click'); changed();
  };
  cv.oncontextmenu = ev => { ev.preventDefault(); const n = pick(ev); if (!n) return; if (canUnpassive(taken, n.id)) { taken.delete(n.id); changed(); } else sfx('deny'); };
  cv.onwheel = ev => {
    ev.preventDefault();
    const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left - r.width / 2, my = ev.clientY - r.top - r.height / 2;
    const z2 = clamp(zoom * (ev.deltaY < 0 ? 1.15 : 0.87), 0.05, 2.2);
    ox = mx - (mx - ox) * z2 / zoom; oy = my - (my - oy) * z2 / zoom; zoom = z2; // zoom toward the mouse
    draw();
  };
  cv.onmouseleave = () => { hover = null; path = []; hideTip(); draw(); };
  // search: match names and effects (as this class sees them)
  const search = $('ptSearch'), count = $('ptCount');
  search.oninput = () => {
    query = search.value.trim().toLowerCase(); hits = new Set();
    if (query.length >= 2) for (const n of pt.nodes) { if (n.start) continue; const e = effect(n); if (e.name.toLowerCase().includes(query) || modText(e.mod, 1, k => abilityDef(k)?.name || k).toLowerCase().includes(query)) hits.add(n.id); }
    count.textContent = query.length >= 2 ? `${hits.size} match${hits.size === 1 ? '' : 'es'}` : '';
    draw();
  };
  search.onkeydown = ev => ev.stopPropagation();
  $('ptCenter').onclick = () => { zoom = 0.3; ox = 0; oy = 0; draw(); };
  head();
  requestAnimationFrame(fit);
}

// ---------- per-frame HUD ----------
export function windowKey(code) {
  const map = { KeyC: 'char', KeyB: 'bags', KeyU: 'book', KeyN: 'talents', KeyP: 'passive', KeyK: 'prof', KeyL: 'quests', KeyM: 'map', KeyO: 'social', KeyG: 'paragon' };
  if (map[code]) { toggle(map[code]); return true; }
  if (code === 'Escape') {
    if ($('invite') && !$('invite').classList.contains('hidden')) { $('invite').classList.add('hidden'); return true; }
    if (G.cast) { G.cast = null; emit('cast'); return true; }
    if (closeAll()) return true;
    if (G.target) { setTarget(null); return true; }
    openWin('menu'); return true;
  }
  if (code === 'Enter') { $('chatIn').focus(); return true; }
  if (code === 'Slash') { $('chatIn').value = '/'; $('chatIn').focus(); return true; }
  return false;
}
let mmT = 0;
export function updateHUD(dt, cam) {
  if (!HUD || !C || !G.me) return;
  updateFrames(); updateBars(); updateBuffs();
  // cast bar
  const cb = $('castBar'), c = G.cast;
  cb.classList.toggle('hidden', !c);
  if (c) { cb.querySelector('i').style.transform = `scaleX(${clamp(c.t / c.max, 0, 1)})`; cb.querySelector('span').textContent = `${c.label} ${Math.max(0, c.max - c.t).toFixed(1)}`; }
  // xp
  const need = xpNeed(C.level);
  // past level 420 the bar shows Paragon progress
  const pg = C.paragon, pneed = paragonNeed(pg ? pg.level : 0), pmax = pg && pg.level >= PARAGON_MAX;
  $('xp').querySelector('i').style.transform = `scaleX(${C.level >= MAX_LEVEL ? (pmax ? 1 : pg.xp / pneed) : C.xp / need})`;
  $('xp').querySelector('span').textContent = C.level >= MAX_LEVEL ? (pmax ? `Paragon ${PARAGON_MAX.toLocaleString('en-US')} (maximum)` : `Paragon ${pg.level.toLocaleString('en-US')} · ${pg.xp.toLocaleString('en-US')} / ${pneed.toLocaleString('en-US')}`) : `Level ${C.level} · ${C.xp} / ${need} experience`;
  // errors and prompts
  if (errT > 0) { errT -= dt; if (errT <= 0) $('err').textContent = ''; }
  let pr = '';
  if (centerT > 0) { centerT -= dt; pr = $('prompt').dataset.c; }
  else if (!G.me.dead && !G.cast) {
    const n = nearestInteract();
    if (n) pr = n.kind === 'npc' ? `F  Talk to ${n.name}` : n.kind === 'enemy' ? (lootLeft(n) ? 'F  Loot' : 'F  Skin') : n.kind === 'ore' ? 'F  Mine Copperite' : n.kind === 'herb' ? 'F  Gather ' + MATS[n.mat].name : n.kind === 'fish' ? 'F  Fish' : n.kind === 'crate' ? 'F  Open supply crate' : '';
  }
  if ($('prompt').textContent !== pr) $('prompt').textContent = pr;
  $('hurt').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${clamp((1 - C.hp / S.maxHp) * 0.9 - 0.25, 0, 0.6) + (G.hurtT > 0 ? 0.25 : 0)})`;
  if (G.hurtT > 0) G.hurtT -= dt;
  $('cross').classList.toggle('hidden', !G.fp);
  updatePlates(cam);
  mmT -= dt;
  if (mmT <= 0) {
    mmT = 0.06; drawMinimap();
    $('zoneName').textContent = W.Z.name;
    const t = G.tod, hh = Math.floor(t * 24), mm = Math.floor((t * 24 - hh) * 60);
    $('clock').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    $('onl').textContent = net.state === 'on' ? `${net.online.length + 1} online` : net.state === 'off' ? 'Offline' : '';
    if (isOpen('map')) drawMap($('mapC'));
  }
}
export function zoneBanner(a, b) { const z = $('zoneText'); z.querySelector('.a').textContent = a; z.querySelector('.b').textContent = b; z.classList.remove('show'); void z.offsetWidth; z.classList.add('show'); }
export function resetChat() { chatLines.length = 0; renderChat(); }
export { sys, renderParty };
