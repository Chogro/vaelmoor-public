// Player accounts: an account name and a password, on top of the claude.ai sign-in.
// The password itself is never stored: only a salted PBKDF2 hash, kept in this person's private data
// (data/users/<id>/account, which no other player can read) and in this browser.
// The Admin role is never read from saved data or from the password: it is granted only when claude.ai
// confirms this viewer owns the game.
import { G, esc } from './util.js';
import { cloudInfo } from './game.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const LS = 'vaelmoor.account.v1', SS = 'vaelmoor.unlocked.v1';
export const account = { name: null, created: 0, salt: null, hash: null, iter: 0 };
const roleOf = () => (G.isAdmin ? 'Admin' : 'Player');
export const accountRole = roleOf;
export const isUnlocked = () => { try { return sessionStorage.getItem(SS) === (account.name || '').toLowerCase(); } catch (e) { return false; } };
function setUnlocked() { try { sessionStorage.setItem(SS, account.name.toLowerCase()); } catch (e) { } }

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashPw(pw, saltB64, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: iter }, key, 256);
  return b64(bits);
}
function sameHash(a, b) { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export async function loadAccount() {
  let local = null, remote = null;
  try { local = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { }
  const c = cloudInfo();
  if (c) { try { const s = await c.db.doc(c.col + '/account').get(); if (s.exists) remote = s.data(); } catch (e) { } }
  const best = [local, remote].filter(a => a && typeof a.name === 'string').sort((a, b) => (b.t || 0) - (a.t || 0))[0];
  if (best) Object.assign(account, { name: best.name.slice(0, 16), created: best.created || 0, salt: best.salt || null, hash: best.hash || null, iter: best.iter || 0 });
  return account.name ? account : null;
}
async function saveAccount() {
  const d = { acct: true, name: account.name, created: account.created, salt: account.salt, hash: account.hash, iter: account.iter, t: Date.now() };
  try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) { }
  const c = cloudInfo();
  if (c) { try { await c.db.doc(c.col + '/account').set(d); } catch (e) { } }
}

// mode: 'create' (new account, or set a password on an old one), 'login', 'rename', 'reset'
export function showAccountScreen(onDone, mode = 'create') {
  G.mode = 'lobby';
  $('sel').classList.add('hidden'); $('cc').classList.add('hidden'); $('acct').classList.remove('hidden');
  const login = mode === 'login', rename = mode === 'rename';
  $('acctTitle').textContent = login ? 'Log in' : rename ? 'Change account name' : mode === 'reset' ? 'Choose a new password' : account.name ? 'Set your password' : 'Create your account';
  $('acctRole').innerHTML = login ? `Welcome back${account.name ? ', <b>' + esc(account.name) + '</b>' : ''}.` : G.isAdmin
    ? '<b style="color:#ff9a5a">This is the Admin account.</b> claude.ai confirms you own Vaelmoor, so this account gets the game master panel, the hidden Summoner class and a GM tag other players can see.'
    : 'This is a Player account. Your heroes, gear and progress belong to it.';
  $('acctNote').textContent = login ? '' : cloudInfo() ? 'Only a scrambled fingerprint of your password is saved, in your private account data. Nobody else can read it, and your account follows you to any device where you are signed in to claude.ai.' : window.vmDesktop ? 'Your account and heroes are saved on this computer.' : 'You are not signed in to claude.ai here, so this account is kept in this browser only.';
  const name = $('acctName'), pw = $('acctPass'), pw2 = $('acctPass2');
  name.value = account.name && (login || rename || mode === 'reset' || account.name) ? account.name : ''; pw.value = ''; pw2.value = '';
  name.disabled = mode === 'reset';
  $('acctPassRow').classList.toggle('hidden', rename);
  $('acctPass2Row').classList.toggle('hidden', login || rename);
  $('acctForgot').classList.toggle('hidden', !login);
  $('acctErr').textContent = '';
  for (const i of [name, pw, pw2]) i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('acctGo').click(); };
  $('acctBack').classList.toggle('hidden', !rename);
  $('acctBack').onclick = () => { $('acct').classList.add('hidden'); onDone(); };
  $('acctForgot').onclick = () => showAccountScreen(onDone, 'reset');
  $('acctGo').textContent = login ? 'Log in' : 'Continue';
  const err = t => { $('acctErr').textContent = t; sfx('deny'); };
  $('acctGo').onclick = async () => {
    const n = name.value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) return err('Usernames are 3 to 16 letters, numbers or underscores.');
    $('acctGo').disabled = true;
    try {
      if (login) {
        if (n.toLowerCase() !== account.name.toLowerCase()) return err('That username does not match this account.');
        const h = await hashPw(pw.value, account.salt, account.iter);
        if (!sameHash(h, account.hash)) { pw.value = ''; return err('Wrong password.'); }
      } else if (rename) {
        account.name = n; await saveAccount();
      } else {
        if (pw.value.length < 8) return err('Passwords need at least 8 characters.');
        if (pw.value !== pw2.value) return err('The two passwords do not match.');
        const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
        account.iter = 210000; account.salt = salt; account.hash = await hashPw(pw.value, salt, account.iter);
        account.name = n; if (!account.created) account.created = Date.now();
        await saveAccount();
      }
    } catch (e) { return err('Something went wrong. Please try again.'); }
    finally { $('acctGo').disabled = false; pw.value = ''; pw2.value = ''; }
    setUnlocked(); sfx('quest');
    $('acct').classList.add('hidden');
    onDone();
  };
  setTimeout(() => (login ? pw : name).focus(), 50);
}
export function logOutAccount() { try { sessionStorage.removeItem(SS); } catch (e) { } }
// the account line on the hero select screen
export function renderAccountBar(onRename, onLogout) {
  const el = $('acctBar'); if (!el) return;
  el.innerHTML = `Account <b>${esc(account.name || '')}</b> <span class="role ${G.isAdmin ? 'adm' : ''}">${roleOf()}</span> <button class="btn sm" id="acctRename">Change name</button> <button class="btn sm" id="acctOut">Log out</button>`;
  $('acctRename').onclick = onRename;
  $('acctOut').onclick = onLogout;
}
