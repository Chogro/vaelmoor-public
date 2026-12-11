// Run with Electron (npm run icon): draws Vaelmoor's emblem (a gold V over a violet shield and a sword)
// and saves it as build/icon.png for the installer, the taskbar and the window.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ADMIN = process.argv.includes('admin');
const draw = `(() => {
  const ADMIN = ${ADMIN};
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  // shield
  x.beginPath(); x.moveTo(256, 28); x.lineTo(462, 92); x.bezierCurveTo(462, 300, 380, 420, 256, 488); x.bezierCurveTo(132, 420, 50, 300, 50, 92); x.closePath();
  let g = x.createLinearGradient(0, 28, 0, 488); g.addColorStop(0, ADMIN ? '#9a1a1a' : '#5a2a9a'); g.addColorStop(1, ADMIN ? '#2a0606' : '#1a0c34'); x.fillStyle = g; x.fill();
  x.lineWidth = 22; g = x.createLinearGradient(0, 28, 0, 488); g.addColorStop(0, '#ffe7a8'); g.addColorStop(0.5, '#c9a15a'); g.addColorStop(1, '#7a5a2a'); x.strokeStyle = g; x.stroke();
  // sword behind the letter
  x.save(); x.translate(256, 250); x.rotate(-0.0);
  x.fillStyle = '#d8dce6'; x.beginPath(); x.moveTo(-14, -190); x.lineTo(14, -190); x.lineTo(14, 120); x.lineTo(0, 160); x.lineTo(-14, 120); x.closePath(); x.globalAlpha = 0.35; x.fill(); x.globalAlpha = 1; x.restore();
  // the V
  x.font = '900 300px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 18; x.shadowOffsetY = 8;
  g = x.createLinearGradient(0, 120, 0, 400); g.addColorStop(0, '#fff3c8'); g.addColorStop(0.55, '#e0b860'); g.addColorStop(1, '#8a6224'); x.fillStyle = g;
  x.fillText('V', 256, 268);
  x.shadowBlur = 0; x.shadowOffsetY = 0; x.lineWidth = 6; x.strokeStyle = '#3a2408'; x.strokeText('V', 256, 268);
  if (ADMIN) { // a ribbon across the foot of the shield
    x.fillStyle = '#1a1206'; x.fillRect(70, 372, 372, 74); x.strokeStyle = '#e0b860'; x.lineWidth = 6; x.strokeRect(70, 372, 372, 74);
    x.font = '800 58px Georgia, serif'; x.fillStyle = '#ffd98a'; x.fillText('ADMIN', 256, 411);
  }
  return c.toDataURL('image/png');
})()`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('data:text/html,<!DOCTYPE html><title>icon</title>');
  const url = await w.webContents.executeJavaScript(draw);
  const out = path.join(__dirname, '..', 'build', 'icon.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('Saved', out);
  app.quit();
});
