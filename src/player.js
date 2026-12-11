// Movement, jumping, swimming, the first/third person camera, mouse targeting and interaction
import * as THREE from 'three';
import { G, emit, clamp, lerp, wrapAngle } from './util.js';
import { C, S } from './game.js';
import { terrainHeight, collide, nodes, WATER, inWater, solidAt } from './world.js';
import { animateCharacter, setFirstPerson } from './model.js';
import { enemies, npcs, setTarget, tabTarget, useAbility, startGather, lootLeft, dist, inCombat } from './combat.js';
import { sfx } from './audio.js';
import * as FX from './fx.js';

export const keys = {};
let cam;
G.camYaw = 0; G.camPitch = 0.25; G.camDist = 7; G.fp = false;
let wantDist = 7, lastDist = 7, vy = 0, grounded = true, autorun = false, stepT = 0, swim = false;
const drag = { l: false, r: false, x: 0, y: 0, moved: 0, locked: false };

export function initPlayer(camera) { cam = camera; }
export function placePlayer(x, z, yaw) {
  const me = G.me;
  me.pos.set(x, terrainHeight(x, z), z); me.yaw = yaw; G.camYaw = yaw; vy = 0;
  for (const n of nodes) n.obj.traverse(o => { o.userData.node = n; });
}
export function setView(fp) {
  G.fp = fp;
  if (fp) { lastDist = Math.max(3, wantDist); wantDist = 0; } else wantDist = lastDist || 7;
  setFirstPerson(G.me.model, fp);
  emit('view', fp);
}

// ---------- input ----------
export function onKey(code, down) {
  keys[code] = down;
  if (!down) return;
  if (code === 'Space') jump();
  if (code === 'KeyR' || code === 'NumLock') autorun = !autorun;
  if ((code === 'KeyW' || code === 'KeyS') && autorun) autorun = false;
  if (code === 'Tab') tabTarget();
  if (code === 'KeyV') setView(!G.fp);
  if (code === 'KeyF') interactNearest();
  if (code === 'KeyT' && G.target) { G.autoAttack = true; }
}
function jump() {
  const me = G.me; if (!me || me.dead) return;
  if (swim) { vy = 4; return; }
  if (!grounded) return;
  vy = 8.2; grounded = false; sfx('jump');
  me.model.anim.emote = null;
}
export function onMouseDown(e) {
  if (e.button === 0) drag.l = true; else if (e.button === 2) drag.r = true; else return;
  drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0;
}
export function onMouseMove(e) {
  if (!drag.l && !drag.r) return;
  const dx = e.movementX || 0, dy = e.movementY || 0;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 5 && !drag.locked && !document.pointerLockElement) {
    drag.locked = true;
    try { const p = e.target.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (err) { }
  }
  const s = 0.0032 * G.settings.sens;
  G.camYaw -= dx * s;
  G.camPitch = clamp(G.camPitch + dy * s * (G.settings.invertY ? -1 : 1), -1.2, 1.35);
  if (drag.r || G.fp) G.me.yaw = G.camYaw;
}
export function onMouseUp(e) {
  const click = drag.moved < 5;
  const btn = e.button;
  if (btn === 0) drag.l = false; else if (btn === 2) drag.r = false;
  if (!drag.l && !drag.r && document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) { } drag.locked = false; }
  if (!drag.l && !drag.r) drag.locked = false;
  if (click && (btn === 0 || btn === 2)) clickPick(e.clientX, e.clientY, btn === 2);
}
export function onWheel(e) {
  if (G.fp && e.deltaY > 0) { setView(false); wantDist = 2.5; return; }
  wantDist = clamp(wantDist + Math.sign(e.deltaY) * Math.max(0.6, wantDist * 0.15), 0, 22);
  if (wantDist < 1.2) { if (!G.fp) setView(true); } else lastDist = wantDist;
}

// ---------- picking ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function clickPick(x, y, interact) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const objs = [];
  for (const e of enemies) if (e.model.root.visible) objs.push(e.model.root);
  for (const n of npcs) objs.push(n.model.root);
  for (const r of G.remotes.values()) if (r.model) objs.push(r.model.root);
  for (const n of nodes) if (n.alive) objs.push(n.obj);
  const hits = ray.intersectObjects(objs, true);
  let ent = null, node = null;
  for (const h of hits) { const u = h.object.userData; if (u.node) { node = u.node; break; } if (u.ent) { ent = u.ent; break; } }
  if (ent) {
    setTarget(ent);
    if (interact) interactWith(ent);
  } else if (node && interact) interactWith(node);
  else if (!interact && !node) { /* clicking the ground keeps the target, like most MMOs */ }
}
export function interactWith(o) {
  const me = G.me; if (me.dead) return;
  if (o.kind === 'enemy') {
    if (o.dead) {
      if (dist(o, me) > 5) return emit('err', 'Too far away.');
      if (lootLeft(o)) emit('openLoot', o);
      else if (o.skinnable) startGather({ kind: 'skin', e: o, x: o.pos.x, z: o.pos.z, y: o.pos.y, alive: true });
      return;
    }
    G.autoAttack = true;
    return;
  }
  if (o.kind === 'npc') { if (dist(o, me) > 6) return emit('err', 'Too far away.'); emit('talk', o); return; }
  if (o.kind === 'remote') return;
  if (o.kind && o.obj) { if (Math.hypot(o.x - me.pos.x, o.z - me.pos.z) > 5) return emit('err', 'Too far away.'); startGather(o); }
}
export function nearestInteract() {
  const me = G.me; let best = null, bd = 4.5;
  for (const n of npcs) { const d = dist(n, me); if (d < bd + 1.5) { bd = d - 1.5; best = n; } }
  for (const e of enemies) if (e.dead && (lootLeft(e) || e.skinnable)) { const d = dist(e, me); if (d < bd) { bd = d; best = e; } }
  for (const n of nodes) if (n.alive) { const d = Math.hypot(n.x - me.pos.x, n.z - me.pos.z) - 0.6; if (d < bd) { bd = d; best = n; } }
  return best;
}
function interactNearest() { const o = nearestInteract(); if (o) interactWith(o); else if (G.target && G.target.kind === 'enemy' && !G.target.dead) G.autoAttack = true; }
export function cast(id) { useAbility(id); }

// ---------- per frame ----------
const _c = new THREE.Vector3(), _h = new THREE.Vector3(), _look = new THREE.Vector3();
export function updatePlayer(dt) {
  const me = G.me, P = me.model;
  const typing = G.typing;
  let f = 0, s = 0, turn = 0;
  // A/D turn the hero (the camera follows); Q/E strafe. Holding the right mouse button, A/D strafe instead.
  const steer = drag.r || G.fp;
  if (!typing && !me.dead && !G.ui) {
    if (keys.KeyW || keys.ArrowUp || autorun || (drag.l && drag.r)) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyQ) s -= 1;
    if (keys.KeyE) s += 1;
    if (keys.KeyA || keys.ArrowLeft) { if (steer) s -= 1; else turn += 1; }
    if (keys.KeyD || keys.ArrowRight) { if (steer) s += 1; else turn -= 1; }
    s = clamp(s, -1, 1);
  }
  if (turn) { me.yaw += turn * dt * 2.8; if (!drag.l) G.camYaw = me.yaw; }
  // after looking around with the left mouse button, the camera swings back behind you as you move
  else if (!drag.l && !drag.r && (f || s || G.followCam)) {
    const d = wrapAngle(me.yaw - G.camYaw);
    G.camYaw += d * Math.min(1, dt * (f || s ? 4 : 2.5));
    G.followCam = Math.abs(d) > 0.01 && G.followCam;
  }
  if (me.dead) autorun = false;
  const moving = (f || s) && !me.dash;
  G.moving = !!moving || !grounded;
  if (moving && P.anim.emote) P.anim.emote = null;
  swim = inWater(me.pos.x, me.pos.z) && me.pos.y < WATER - 0.6;
  let spd = S.speed * (f < 0 ? 0.55 : 1) * (swim && !G.fly ? 0.6 : 1) * (G.speedMul || 1) * (G.fly ? 2 : 1);
  let mx = 0, mz = 0;
  if (moving) {
    // you move relative to where your hero faces; steering with the mouse turns the hero to the camera
    if (drag.r || G.fp) me.yaw = G.camYaw;
    const yaw = me.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let vx = fx * f + rx * s, vz = fz * f + rz * s; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
    mx = vx * spd; mz = vz * spd;
  }
  const p = { x: me.pos.x + mx * dt, z: me.pos.z + mz * dt };
  if (!G.fly) collide(p, me.r);
  me.pos.x = p.x; me.pos.z = p.z;
  const g = terrainHeight(me.pos.x, me.pos.z);
  if (G.fly) {
    // game master flight: Space rises, X sinks
    const up = (keys.Space ? 1 : 0) - (keys.KeyX ? 1 : 0);
    me.pos.y = Math.max(g, me.pos.y + up * 12 * (G.speedMul || 1) * dt); vy = 0; grounded = me.pos.y <= g + 0.05; swim = false;
  } else if (swim) {
    const surf = WATER - 1.25;
    vy = lerp(vy, 0, dt * 3); me.pos.y += vy * dt; me.pos.y = lerp(me.pos.y, surf, dt * 4);
    if (me.pos.y < g) me.pos.y = g;
    grounded = true;
    if (Math.random() < dt * 4 && moving) FX.burst(me.pos.x, WATER, me.pos.z, 3, [0.9, 0.95, 1], { normal: true, speed: 1.5, grav: 4, size: 0.2, alpha: 0.6 });
  } else {
    vy -= 24 * dt; me.pos.y += vy * dt;
    if (me.pos.y <= g) { if (!grounded && vy < -12) { G.shake = 0.15; sfx('step'); } me.pos.y = g; vy = 0; grounded = true; }
    else if (me.pos.y > g + 0.25) grounded = false;
    if (grounded && me.pos.y < g + 0.25) me.pos.y = g;
  }
  if (me.vy) { vy = me.vy; me.vy = 0; grounded = false; }
  stepT -= dt * Math.hypot(mx, mz);
  if (stepT < 0 && grounded && !swim) { stepT = 2.2; sfx('step'); }
  P.root.position.copy(me.pos); P.root.rotation.y = me.yaw;
  // local velocity for the walk cycle
  const lf = mx * Math.sin(me.yaw) + mz * Math.cos(me.yaw), ls = mx * Math.cos(me.yaw) - mz * Math.sin(me.yaw);
  animateCharacter(P, { spd: lf, side: -ls, air: !grounded && !swim, casting: G.cast && G.cast.kind === 'spell' && C.cls !== 'ranger', aiming: me.aim || (G.cast && C.cls === 'ranger' ? 1 : 0), dead: me.dead, combat: inCombat() && !moving }, dt);
  if (swim) { P.hips.position.y -= 0.0; P.spine.rotation.x = 0.9; }
  updateCamera(dt);
}
function turnTo(a, b, k) { const d = wrapAngle(b - a); return a + clamp(d, -k, k); }

function updateCamera(dt) {
  const me = G.me, P = me.model;
  G.camDist = lerp(G.camDist, wantDist, Math.min(1, dt * 10));
  const eye = me.h * 0.93;
  if (G.fp && G.camDist < 0.6) {
    P.head.getWorldPosition(_h);
    if (me.dead) _h.set(me.pos.x, me.pos.y + 0.5, me.pos.z);
    cam.position.set(_h.x + Math.sin(G.camYaw) * 0.12, _h.y + 0.05, _h.z + Math.cos(G.camYaw) * 0.12);
    _look.set(cam.position.x + Math.sin(G.camYaw) * Math.cos(G.camPitch), cam.position.y - Math.sin(G.camPitch), cam.position.z + Math.cos(G.camYaw) * Math.cos(G.camPitch));
    cam.lookAt(_look);
  } else {
    const d = Math.max(1.2, G.camDist);
    _c.set(me.pos.x, me.pos.y + eye, me.pos.z);
    let cx = _c.x - Math.sin(G.camYaw) * Math.cos(G.camPitch) * d, cy = _c.y + Math.sin(G.camPitch) * d, cz = _c.z - Math.cos(G.camYaw) * Math.cos(G.camPitch) * d;
    // keep the camera out of the ground: pull it in where hills block the view
    let k = 1;
    for (let i = 1; i <= 12; i++) { const t = i / 12; const x = lerp(_c.x, cx, t), y = lerp(_c.y, cy, t), z = lerp(_c.z, cz, t); if (y < terrainHeight(x, z) + 0.35 || solidAt(x, z, y)) { k = Math.min(k, (i - 1) / 12); break; } }
    if (k < 1) { k = Math.max(0.15, k); cx = lerp(_c.x, cx, k); cy = lerp(_c.y, cy, k); cz = lerp(_c.z, cz, k); }
    cy = Math.max(cy, terrainHeight(cx, cz) + 0.35);
    cam.position.set(cx, cy, cz);
    // look slightly over the shoulder
    _look.set(_c.x, _c.y + 0.15, _c.z);
    cam.lookAt(_look);
  }
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt); const k = G.shake * 0.25; cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; }
}
export const isGrounded = () => grounded;
export const isSwimming = () => swim;
