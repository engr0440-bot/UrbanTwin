import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
const here = p => new URL(p, import.meta.url).pathname;
const src = f => readFileSync(here('./src/' + f), 'utf8');
const parts = ['brief.js', 'core.js', 'lod.js', 'data.js', 'chunks.js', 'ground.js', 'engine.js', 'gesture.js', 'controls.js', 'ui.js', 'search.js', 'show.js', 'tour.js', 'app.js', 'ai.js', 'boot.js'].filter(f => existsSync(here('./src/' + f)));
const body = parts.map(src).join('\n');
const used = [...new Set([...body.matchAll(/THREE\.([A-Za-z0-9_]+)/g)].map(m => m[1]))].sort();
const addons = { earcut: null };
const core = used.filter(n => !(n in addons));
const entry = `export { ${core.join(', ')} } from 'three';\nexport { default as earcut } from 'earcut';\n`;
mkdirSync(here('./dist/data'), { recursive: true });
writeFileSync(here('./dist/three-entry.js'), entry);
const res = await build({ entryPoints: [here('./dist/three-entry.js')], bundle: true, format: 'iife', globalName: 'THREE', minify: true, write: false, target: 'es2020', legalComments: 'none', absWorkingDir: here('.') });
const three = '/* three.js r170 (MIT) and earcut (ISC) — bundled subset */\n' + res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
// the logo lives once in the page as an SVG symbol; the tab icon is the same SVG, with a 32-px PNG for browsers without SVG icons
const logoSvg = 'data:image/svg+xml,' + encodeURIComponent(src('logo.svg').trim());
const favicon = 'data:image/png;base64,' + src('favicon_b64.txt').trim();
const app = ("(() => {\n'use strict';\n" + body + '\n})();').replace(/<\/script/gi, '<\\/script');
const html = src('index.html').replace('__CSS__', () => src('style.css')).replace('__THREE__', () => three).replace('__INTRO__', () => src('intro.js')).replace('__APP__', () => app).replace('__LOGOSVG__', () => logoSvg).replace('__FAVICON__', () => favicon);
writeFileSync(here('./dist/index.html'), html);
// the page's own fonts (style.css asks for them by relative address; the worker keeps them for offline)
const fonts = readdirSync(here('./fonts')).filter(f => f.endsWith('.woff2')).sort();
// the installable app: its manifest, icons and service worker (brief.js first, then the worker; the version names its cache)
const ver = createHash('sha1').update(html).digest('hex').slice(0, 10);
const sw = `/* UrbanTwin service worker ${ver} */\n` + src('brief.js') + '\n' + src('sw.js').replace("'ut-__VERSION__'", `'ut-${ver}'`).replace('...__FONTS__', fonts.map(f => `'./fonts/${f}'`).join(', '));
const icons = readdirSync(here('./icons')).filter(f => f.endsWith('.png'));
mkdirSync(here('./dist/icons'), { recursive: true });
mkdirSync(here('./dist/fonts'), { recursive: true });
for (const f of readdirSync(here('./fonts'))) copyFileSync(here('./fonts/' + f), here('./dist/fonts/' + f));
for (const dir of process.argv.includes('--root') ? ['./dist/', './'] : ['./dist/']) {
  writeFileSync(here(dir + 'sw.js'), sw);
  writeFileSync(here(dir + 'manifest.webmanifest'), src('manifest.webmanifest'));
  if (dir !== './') for (const f of icons) copyFileSync(here('./icons/' + f), here(dir + 'icons/' + f));
}
if (process.argv.includes('--root')) writeFileSync(here('./index.html'), html);
let n = 0;
if (existsSync(here('./data'))) for (const f of readdirSync(here('./data'))) if (/\.(json|png|webp)$/.test(f)) { copyFileSync(here('./data/' + f), here('./dist/data/' + f)); n++; }
console.log('three members:', used.length, '| three KB:', (three.length / 1024).toFixed(0), '| app KB:', (app.length / 1024).toFixed(0), '| html KB:', (html.length / 1024).toFixed(0), '| data files:', n);
