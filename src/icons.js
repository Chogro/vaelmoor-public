// Icons drawn on canvases: abilities, items, materials and talents
const cache = new Map();
const S = 64;
function bg(x, col) {
  const g = x.createRadialGradient(S * 0.35, S * 0.3, 4, S / 2, S / 2, S * 0.75);
  g.addColorStop(0, shade(col, 0.55)); g.addColorStop(1, shade(col, -0.65));
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 4; x.strokeRect(0, 0, S, S);
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1.5; x.strokeRect(3, 3, S - 6, S - 6);
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (k > 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
const P = (x, pts, fill = true) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); fill ? x.fill() : x.stroke(); };
const G = {
  sword(x) { P(x, [32, 6, 37, 14, 37, 40, 27, 40, 27, 14]); x.fillRect(19, 40, 26, 5); x.fillRect(29, 45, 6, 12); },
  dagger(x) { P(x, [32, 10, 38, 22, 35, 40, 29, 40, 26, 22]); x.fillRect(22, 40, 20, 4); x.fillRect(29, 44, 6, 10); },
  axe(x) { x.fillRect(29, 10, 6, 46); x.beginPath(); x.moveTo(35, 14); x.quadraticCurveTo(56, 14, 54, 34); x.quadraticCurveTo(44, 26, 35, 30); x.fill(); },
  mace(x) { x.fillRect(29, 26, 6, 30); x.beginPath(); x.arc(32, 20, 11, 0, 7); x.fill(); },
  staff(x) { x.save(); x.translate(32, 32); x.rotate(0.6); x.fillRect(-3, -24, 6, 50); x.beginPath(); x.arc(0, -25, 8, 0, 7); x.fill(); x.restore(); },
  bow(x) { x.lineWidth = 5; x.beginPath(); x.arc(14, 32, 26, -1.1, 1.1); x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.moveTo(26, 9); x.lineTo(26, 55); x.stroke(); },
  shield(x) { x.beginPath(); x.moveTo(32, 8); x.lineTo(52, 15); x.quadraticCurveTo(52, 44, 32, 57); x.quadraticCurveTo(12, 44, 12, 15); x.closePath(); x.fill(); },
  tome(x) { x.fillRect(16, 12, 32, 40); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(20, 16, 4, 32); },
  burst(x) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = i % 2 ? 12 : 26; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a - 0.2) * 8, 32 + Math.sin(a - 0.2) * 8); x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); x.lineTo(32 + Math.cos(a + 0.2) * 8, 32 + Math.sin(a + 0.2) * 8); x.fill(); } },
  star(x) { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 - 1.57, r = i % 2 ? 10 : 24; p.push(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } P(x, p); },
  flame(x) { x.beginPath(); x.moveTo(32, 6); x.bezierCurveTo(50, 24, 52, 40, 42, 52); x.quadraticCurveTo(32, 60, 22, 52); x.bezierCurveTo(12, 40, 18, 28, 26, 22); x.quadraticCurveTo(28, 32, 32, 34); x.quadraticCurveTo(26, 20, 32, 6); x.fill(); },
  frost(x) { x.lineWidth = 4; x.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI; x.beginPath(); x.moveTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24); x.lineTo(32 - Math.cos(a) * 24, 32 - Math.sin(a) * 24); x.stroke(); } },
  heart(x) { x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 34, 14, 8, 32, 22); x.bezierCurveTo(50, 8, 60, 34, 32, 54); x.fill(); },
  cross(x) { x.fillRect(27, 10, 10, 44); x.fillRect(14, 22, 36, 10); },
  leaf(x) { x.beginPath(); x.moveTo(12, 52); x.quadraticCurveTo(14, 12, 52, 12); x.quadraticCurveTo(52, 50, 12, 52); x.fill(); },
  wind(x) { x.lineWidth = 4; x.lineCap = 'round'; [[14, 0], [22, 12], [16, 24]].forEach(([y0, o]) => { x.beginPath(); x.moveTo(10 + o * 0.3, y0 + 8); x.quadraticCurveTo(40, y0, 50, y0 + 10); x.stroke(); }); },
  skull(x) { x.beginPath(); x.arc(32, 28, 16, 0, 7); x.fill(); x.fillRect(24, 38, 16, 12); x.fillStyle = 'rgba(0,0,0,.7)'; x.beginPath(); x.arc(26, 28, 4, 0, 7); x.arc(38, 28, 4, 0, 7); x.fill(); },
  poison(x) { x.beginPath(); x.moveTo(32, 8); x.quadraticCurveTo(50, 34, 46, 42); x.arc(32, 42, 14, 0, Math.PI); x.quadraticCurveTo(14, 34, 32, 8); x.fill(); },
  eye(x) { x.beginPath(); x.moveTo(8, 32); x.quadraticCurveTo(32, 10, 56, 32); x.quadraticCurveTo(32, 54, 8, 32); x.fill(); x.fillStyle = 'rgba(0,0,0,.75)'; x.beginPath(); x.arc(32, 32, 8, 0, 7); x.fill(); },
  arrow(x) { x.lineWidth = 4; x.beginPath(); x.moveTo(12, 52); x.lineTo(50, 14); x.stroke(); P(x, [54, 10, 40, 14, 50, 24]); },
  arrows(x) { x.lineWidth = 3; for (const o of [-10, 0, 10]) { x.beginPath(); x.moveTo(14 + o, 54); x.lineTo(46 + o, 18); x.stroke(); P(x, [50 + o, 14, 38 + o, 18, 46 + o, 26]); } },
  rain(x) { x.lineWidth = 3; for (let i = 0; i < 6; i++) { const px = 12 + i * 8, py = 10 + (i % 2) * 12; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 4, py + 22); x.stroke(); } },
  potion(x) { x.fillRect(27, 8, 10, 12); x.beginPath(); x.arc(32, 38, 16, 0, 7); x.fill(); },
  flask(x) { x.fillRect(27, 6, 10, 10); P(x, [26, 16, 38, 16, 52, 52, 12, 52]); },
  food(x) { x.beginPath(); x.ellipse(32, 38, 22, 12, 0, 0, 7); x.fill(); x.fillRect(30, 10, 4, 22); },
  ore(x) { P(x, [14, 44, 22, 22, 38, 14, 52, 28, 48, 48, 28, 54]); },
  bar(x) { P(x, [10, 40, 20, 26, 54, 26, 44, 40]); P(x, [10, 40, 44, 40, 44, 48, 10, 48]); },
  gem(x) { P(x, [32, 8, 52, 26, 32, 56, 12, 26]); },
  herb(x) { x.lineWidth = 3; x.beginPath(); x.moveTo(32, 56); x.lineTo(32, 20); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.ellipse(32 + s * 10, 30, 9, 5, s * 0.6, 0, 7); x.fill(); } x.beginPath(); x.arc(32, 16, 7, 0, 7); x.fill(); },
  hide(x) { P(x, [12, 18, 24, 10, 40, 10, 52, 18, 48, 34, 54, 50, 32, 56, 10, 50, 16, 34]); },
  cloth(x) { for (let i = 0; i < 4; i++) x.fillRect(12, 14 + i * 10, 40, 6); },
  meat(x) { x.beginPath(); x.ellipse(28, 30, 18, 14, 0.5, 0, 7); x.fill(); x.fillRect(40, 38, 6, 16); },
  fish(x) { x.beginPath(); x.ellipse(28, 32, 18, 10, 0, 0, 7); x.fill(); P(x, [44, 32, 56, 22, 56, 42]); },
  vial(x) { x.fillRect(26, 10, 12, 42); },
  pick(x) { x.lineWidth = 5; x.beginPath(); x.moveTo(16, 54); x.lineTo(40, 22); x.stroke(); x.beginPath(); x.moveTo(20, 14); x.quadraticCurveTo(40, 10, 54, 30); x.stroke(); },
  anvil(x) { P(x, [10, 20, 54, 20, 48, 30, 40, 30, 40, 42, 50, 52, 14, 52, 24, 42, 24, 30, 16, 30]); },
  needle(x) { x.lineWidth = 3; x.beginPath(); x.moveTo(14, 52); x.lineTo(50, 12); x.stroke(); x.beginPath(); x.arc(30, 36, 14, 0, 4); x.stroke(); },
  pot(x) { x.beginPath(); x.arc(32, 36, 18, 0, Math.PI); x.fill(); x.fillRect(12, 30, 40, 6); },
  head(x) { x.beginPath(); x.arc(32, 34, 18, Math.PI, 0); x.fill(); x.fillRect(14, 34, 36, 10); },
  shoulders(x) { x.beginPath(); x.arc(18, 36, 12, Math.PI, 0); x.arc(46, 36, 12, Math.PI, 0); x.fill(); },
  chest(x) { P(x, [16, 12, 26, 16, 38, 16, 48, 12, 54, 24, 46, 28, 46, 54, 18, 54, 18, 28, 10, 24]); },
  hands(x) { x.fillRect(18, 24, 28, 28); for (let i = 0; i < 4; i++) x.fillRect(18 + i * 7, 12, 5, 14); },
  legs(x) { P(x, [18, 10, 46, 10, 48, 56, 36, 56, 32, 26, 28, 56, 16, 56]); },
  feet(x) { P(x, [18, 10, 32, 10, 32, 40, 54, 44, 54, 54, 18, 54]); },
  neck(x) { x.lineWidth = 3; x.beginPath(); x.arc(32, 22, 16, 0.2, Math.PI - 0.2); x.stroke(); P(x, [32, 38, 40, 46, 32, 56, 24, 46]); },
  ring(x) { x.lineWidth = 6; x.beginPath(); x.arc(32, 36, 14, 0, 7); x.stroke(); P(x, [32, 10, 40, 20, 32, 26, 24, 20]); },
  fist(x) { x.beginPath(); x.roundRect(14, 22, 36, 26, 8); x.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 3; i++) x.fillRect(24 + i * 9, 22, 2, 12); x.fillStyle = '#fff6e0'; x.beginPath(); x.roundRect(10, 30, 12, 18, 5); x.fill(); x.fillRect(22, 46, 22, 10); },
  coin(x) { x.beginPath(); x.arc(32, 32, 18, 0, 7); x.fill(); },
  dot(x) { x.beginPath(); x.arc(32, 32, 14, 0, 7); x.fill(); },
};
export function icon(kind, col = '#6a5a3a') {
  const key = kind + col;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  bg(x, col);
  x.fillStyle = '#fff6e0'; x.strokeStyle = '#fff6e0';
  x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 4; x.shadowOffsetY = 2;
  (G[kind] || G.dot)(x);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
const MOD_ICON = { mdmg: 'skull', mhp: 'heart', pri: 'star', sta: 'heart', crit: 'eye', crd: 'skull', haste: 'wind', vers: 'shield', dmg: 'sword', heal: 'cross', armor: 'shield', dodge: 'wind', regen: 'potion', leech: 'heart', dot: 'poison', aoe: 'burst', cdr: 'star', speed: 'feet', threat: 'skull', absorb: 'shield', resist: 'shield', hp: 'heart' };
export const modIcon = mod => { const k = Object.keys(mod)[0] || ''; return k.startsWith('a.') ? 'burst' : MOD_ICON[k] || 'dot'; };
export const slotIcon = { head: 'head', shoulders: 'shoulders', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'feet', neck: 'neck', ring: 'ring', main: 'sword', off: 'shield' };
