// World control every copy of the game obeys: world events, mutes, announcements, kicks and the GM tag.
// This part only LISTENS; the panel that sends commands lives in admin.js (owner editions only).
//  - On claude.ai only the owner may send on the "admin" room topic (claude.ai enforces it and stamps the
//    sender's account on every message), and events and mutes are kept in the owner-only db doc live/world.
//  - In the Windows app there is no claude.ai, so anyone could send. There every command must carry a
//    signature from the Vaelmoor Admin key; the public half of that key is below and only verifies.
import { G, on, emit, esc, clamp } from './util.js';
import { chatLine, refreshWin } from './ui.js';
import { sfx } from './audio.js';

export const gm = { ownerId: null, db: null, room: null, live: null };
G.world = { xp: 1, loot: 1, until: 0, mutes: {}, label: '' };
G.gmPids = new Map(); // desktop: peer id -> time its GM proof expires
export const worldMul = k => (G.world.until > Date.now() ? G.world[k] || 1 : 1);
G.isMuted = name => { const t = G.world.mutes[String(name).toLowerCase()]; return !!t && t > Date.now(); };
G.mutedFor = name => Math.max(0, Math.ceil(((G.world.mutes[String(name).toLowerCase()] || 0) - Date.now()) / 60000));
export const isDesktop = () => !!window.vmDesktop;

// ---------- signatures (Windows app) ----------
const ADMIN_PUBLIC_KEY = { kty: 'EC', crv: 'P-256', x: 'KuegoeUuJlwNc4Kp8pDsQxsrKV7Epeub8grt5QVi58k', y: '1KZfOxVjdt7ABaJB2I8noVj8Y0p_F61jk4BtdbrYSRM', ext: true };
let pubKey = null;
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const seenSigs = new Set();
const MAX_AGE = 15 * 60 * 1000; // a command older than this (or from too far in the future) is refused
export async function verifySigned(d) {
  try {
    if (!d || typeof d !== 'object' || !d.p || typeof d.s !== 'string' || typeof d.p !== 'object') return null;
    if (seenSigs.has(d.s)) return null;
    if (!pubKey) pubKey = await crypto.subtle.importKey('jwk', ADMIN_PUBLIC_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, unb64(d.s), new TextEncoder().encode(JSON.stringify(d.p)));
    if (!ok) return null;
    if (d.p.t !== 'live' && Math.abs(Date.now() - (+d.p.ts || 0)) > MAX_AGE) return null;
    seenSigs.add(d.s); if (seenSigs.size > 500) seenSigs.clear();
    return d.p;
  } catch (e) { return null; }
}

// ---------- applying commands ----------
const LIVE_KEY = 'vaelmoor.live.v1';
export function applyLive(d, fromSigned) {
  if (!d || typeof d !== 'object') return;
  // in the app a newer signed state replaces an older one; a replay of an old one is ignored
  if (fromSigned && gm.live && (+d.ts || 0) < (+gm.live.ts || 0)) return;
  gm.live = d;
  G.world.xp = clamp(+d.xp || 1, 1, 5); G.world.loot = clamp(+d.loot || 1, 1, 5); G.world.until = +d.until || 0;
  G.world.label = typeof d.label === 'string' ? d.label.slice(0, 60) : '';
  G.world.mutes = d.mutes && typeof d.mutes === 'object' ? d.mutes : {};
  if (typeof d.owner === 'string') { gm.ownerId = d.owner; G.ownerId = d.owner; }
  if (isDesktop()) { try { localStorage.setItem(LIVE_KEY, JSON.stringify(d)); } catch (e) { } }
  emit('worldEvent');
  refreshWin('admin');
}
export function announce(text) {
  const el = document.getElementById('announce');
  el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  chatLine('c-ann', `[Announcement] ${esc(text)}`, 'all'); sfx('quest');
}
function obey(d, signed) {
  if (d.t === 'ann' && typeof d.text === 'string') announce(d.text.slice(0, 200));
  if (d.t === 'kick' && d.id === G.myId) emit('kicked', typeof d.why === 'string' ? d.why.slice(0, 120) : '');
  if (d.t === 'live' && d.d) applyLive(d.d, signed);
  if (d.t === 'gm' && signed && typeof d.id === 'string') G.gmPids.set(d.id, Date.now() + 90000);
}

export async function initGM() {
  for (let i = 0; i < 60 && !G.netRoom; i++) await new Promise(r => setTimeout(r, 250));
  gm.room = G.netRoom || null;
  if (isDesktop()) { try { const s = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); if (s) applyLive(s); } catch (e) { } }
  if (gm.room) gm.room.on('admin', async m => {
    const d = m && m.data; if (!d || typeof d !== 'object') return;
    if (isDesktop()) { const p = await verifySigned(d); if (p) obey(p, true); return; }
    // claude.ai: only the owner can send here; when we know the owner's account, check its stamp too
    if (gm.ownerId && m.by && m.by !== gm.ownerId) return;
    obey(d, false);
  });
  if (!isDesktop()) {
    try {
      const db = await window.claude?.use?.('db');
      if (db) { gm.db = db; db.doc('live/world').onSnapshot(s => { if (s.exists) applyLive(s.data()); }, () => { }); }
    } catch (e) { }
  }
}
on('worldEvent', () => {
  const el = document.getElementById('evBanner'); if (!el) return;
  const act = G.world.until > Date.now();
  el.classList.toggle('hidden', !act);
  if (act) el.textContent = `${G.world.label || 'World event'}: ${G.world.xp > 1 ? G.world.xp + 'x XP ' : ''}${G.world.loot > 1 ? G.world.loot + 'x loot' : ''}`;
});
setInterval(() => emit('worldEvent'), 30000);
