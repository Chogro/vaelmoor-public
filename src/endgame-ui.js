// Endgame windows and HUD: the Paragon window (G), the Riftwarden's Greater Rift window, the rift clock
// and progress bar, and party rift invitations.
import { G, on, emit, esc, clamp } from './util.js';
import { PARAGON_CATS, PARAGON_MAX, paragonNeed, GR_MAX, GR_TIME, RIFT_PROGRESS, grHp, grDmg, grXp, grItemLevel, grLegendary, MAX_LEVEL } from './data.js';
import { C, paragonFree, paragonAdd, paragonReset, paragonFreeAll } from './game.js';
import { win, openWin, closeWin, refreshWin, sys } from './ui.js';
import { R, openRift, joinRift, leaveRift } from './rift.js';
import { W } from './world.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const big = n => Math.round(n).toLocaleString('en-US');
const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function initEndgameUI() {
  win('paragon', 'Paragon', 900, buildParagon);
  win('rift', 'Greater Rift', 500, buildRift);
  $('riftLeave').onclick = () => {
    const b = $('riftLeave');
    if (!R.done && !b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Abandon the rift? Click again'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Leave rift'; }, 3000); return; }
    delete b.dataset.arm; b.textContent = 'Leave rift'; leaveRift();
  };
  dot();
}
const dot = () => document.querySelector('#menu [data-w="paragon"]')?.classList.toggle('dot', C && C.level >= MAX_LEVEL && paragonFreeAll() > 0);

// ---------- Paragon ----------
function buildParagon(b) {
  const P = C.paragon;
  if (C.level < MAX_LEVEL) { b.innerHTML = `<p>Paragon levels begin at level ${MAX_LEVEL}. From then on, all your experience goes into Paragon levels, up to ${big(PARAGON_MAX)}, and each one gives a point to spend here.</p>`; return; }
  const need = paragonNeed(P.level);
  let h = `<div class="row" style="justify-content:space-between"><div><b class="ttl" style="font-size:22px;color:#ffd76a">Paragon ${big(P.level)}</b> <span class="dim">of ${big(PARAGON_MAX)}</span></div><div class="dim">${P.level >= PARAGON_MAX ? 'Maximum Paragon level' : `${big(P.xp)} / ${big(need)} experience to the next level`}</div></div>
    <p class="dim" style="font-size:13px;margin:6px 0 10px">Each Paragon level gives one point, in turn to Core, Offense, Defense and Utility. Click + to add a point (Shift: 10, Ctrl: 100) and − to take one back. Moving points is free.</p><div class="pgrid">`;
  PARAGON_CATS.forEach((cat, ci) => {
    h += `<div class="pcat"><h3 style="color:${cat.col}">${cat.name}</h3><div class="pfree">${big(paragonFree(ci))} point${paragonFree(ci) === 1 ? '' : 's'} to spend</div>`;
    for (const st of cat.stats) {
      const n = P.pts[st.id] || 0, val = st.flat ? `+${big(n * st.per)}` : `+${+(n * st.per).toFixed(2)}${st.unit}`;
      h += `<div class="pst"><div style="flex:1"><b>${st.name}</b><div class="dim">${val} · ${st.cap ? `${n}/${st.cap}` : `${big(n)} pts, no cap`}</div></div><button class="btn sm" data-pm="${ci}|${st.id}|-1" aria-label="Remove a point from ${st.name}">−</button><button class="btn sm" data-pm="${ci}|${st.id}|1" aria-label="Add a point to ${st.name}">+</button></div>`;
    }
    h += `<button class="btn sm red" data-pr="${ci}" style="margin-top:8px">Reset ${cat.name}</button></div>`;
  });
  b.innerHTML = h + '</div>';
  for (const e of b.querySelectorAll('[data-pm]')) e.onclick = ev => {
    const [ci, id, dir] = e.dataset.pm.split('|'), k = (ev.ctrlKey ? 100 : ev.shiftKey ? 10 : 1) * +dir;
    if (paragonAdd(+ci, id, k)) { sfx('click'); refreshWin('paragon'); dot(); } else sfx('deny');
  };
  for (const e of b.querySelectorAll('[data-pr]')) e.onclick = () => { paragonReset(+e.dataset.pr); refreshWin('paragon'); dot(); };
}
on('paragon', (lvl, up) => { sys(`Paragon level ${big(lvl)}! ${up > 1 ? up + ' points' : 'A point'} to spend: press G.`); sfx('level'); dot(); refreshWin('paragon'); });

// ---------- the Riftwarden's window ----------
let pick = null;
function buildRift(b) {
  const max = Math.min(GR_MAX, C.gr.unlocked);
  if (pick === null || pick > max) pick = max;
  const party = G.netParty ? G.netParty() : { inParty: false };
  const can = C.level >= MAX_LEVEL && (!party.inParty || party.leader);
  b.innerHTML = `<p style="margin-top:0">Fill the progress bar by slaying monsters, then defeat the Rift Guardian before ${clock(GR_TIME)} runs out to unlock higher rifts. Monsters are level ${MAX_LEVEL}; only the rift level makes them stronger.</p>
    <div class="row"><label for="grPick"><b>Rift level</b></label><input type="range" id="grPick" min="1" max="${max}" value="${pick}" style="flex:1"><input type="number" id="grNum" min="1" max="${max}" value="${pick}" style="width:80px"></div>
    <div class="stats" style="margin-top:10px">
      <span>Monster health</span><b>×${grHp(pick).toFixed(1)}</b><span>Monster damage</span><b>×${grDmg(pick).toFixed(1)}</b>
      <span>Experience</span><b>×${grXp(pick).toFixed(2)}</b><span>Reward item level</span><b>${grItemLevel(pick)}</b>
      <span>Legendary chance per item</span><b>${Math.round(grLegendary(pick) * 100)}%</b><span>Highest cleared in time</span><b>${C.gr.best || '—'}</b>
      <span>Highest unlocked</span><b>${max} of ${GR_MAX}</b>
    </div>
    <p class="dim" style="font-size:12.5px">${party.inParty ? (party.leader ? 'Your party will be invited to join you.' : 'Only your party leader can open a rift; they will invite you.') : 'You can also run rifts with a party: the leader opens it and the others are invited in.'}</p>
    <button class="btn big" id="grOpen" ${can ? '' : 'disabled'}>${C.level < MAX_LEVEL ? `Reach level ${MAX_LEVEL} to enter` : `Open Greater Rift ${pick}`}</button>`;
  const set = v => { pick = clamp(v | 0, 1, max); refreshWin('rift'); };
  $('grPick').oninput = e => set(e.target.value);
  $('grNum').onchange = e => set(e.target.value);
  $('grNum').onkeydown = e => e.stopPropagation();
  $('grOpen').onclick = () => { closeWin('rift'); closeWin('npc'); openRift(pick); };
}
on('openRiftWin', () => openWin('rift'));

// ---------- invitations and announcements ----------
let invitedTo = null;
on('riftInvite', info => {
  const el = $('invite'); el.classList.remove('hidden'); invitedTo = info.id;
  el.innerHTML = `<div style="margin-bottom:10px"><b>${esc(info.leaderName)}</b> opened <b style="color:#c890ff">Greater Rift ${info.gr}</b>.</div><button class="btn" id="riftY">Enter rift</button> <button class="btn red" id="riftN">Not now</button>`;
  $('riftY').onclick = () => { el.classList.add('hidden'); joinRift(info); };
  $('riftN').onclick = () => el.classList.add('hidden');
  sfx('quest');
});
on('riftAnnounce', text => { const el = $('announce'); el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); });

// ---------- rift HUD ----------
export function updateEndgameHUD() {
  const show = !!(R.active && W.Z && W.Z.rift);
  if (invitedTo && R.active && R.id === invitedTo) { $('invite').classList.add('hidden'); invitedTo = null; }
  const hud = $('riftHud'); hud.classList.toggle('hidden', !show);
  if (!show) return;
  const k = R.guardian ? 1 : R.progress / RIFT_PROGRESS;
  hud.querySelector('.rt').innerHTML = `Greater Rift ${R.gr} · <span style="color:${R.timeLeft <= 0 ? '#ff6a5a' : R.timeLeft < 120 ? '#ffb35a' : '#fff'}">${R.timeLeft <= 0 ? 'Time is up' : clock(R.timeLeft)}</span>`;
  const bar = $('riftBar');
  bar.querySelector('i').style.transform = `scaleX(${clamp(k, 0, 1)})`;
  bar.querySelector('span').textContent = R.done ? (R.ok ? 'Rift complete!' : 'Rift complete (too late to unlock more)') : R.guardian ? 'Slay the Rift Guardian!' : `${Math.floor(k * 100)}%`;
  if (R.done && $('riftLeave').textContent !== 'Leave rift' && !$('riftLeave').dataset.arm) $('riftLeave').textContent = 'Leave rift';
}
