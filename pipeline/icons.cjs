// app icons from src/logo.svg on the app's petrol: any-purpose icons, a maskable one with the logo inside the safe circle,
// the iPhone home-screen icon, and a white silhouette badge for Android's status bar. Run: node pipeline/icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..'), svg = fs.readFileSync(path.join(root, 'src/logo.svg'), 'utf8');
const ICONS = [['icon-192.png', 192, 0.62, '#0F2A38', false], ['icon-512.png', 512, 0.62, '#0F2A38', false], ['maskable-512.png', 512, 0.46, '#0F2A38', false], ['apple-touch-icon.png', 180, 0.62, '#0F2A38', false], ['badge-96.png', 96, 0.8, 'transparent', true]];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, s, k, bg, mono] of ICONS) {
    const art = mono ? svg.replace(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="#FFFFFF"') : svg;
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<html><body style="margin:0;width:${s}px;height:${s}px;display:grid;place-items:center;background:${bg}"><div style="width:${Math.round(s * k)}px;height:${Math.round(s * k)}px">${art.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`);
    await p.screenshot({ path: path.join(root, 'icons', name), omitBackground: bg === 'transparent' });
  }
  await b.close();
  console.log('icons:', ICONS.map(i => i[0]).join(', '));
})();
