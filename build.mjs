// Builds three variants from src/:
//   dist/local/PDF 듀얼뷰어.html — one offline file (libs, PDF worker, CJK cmaps, OCR engine + kor/eng data inlined)
//   dist/artifact/               — index.html + lib/*.js for the hosted artifact
//   electron/app/index.html      — same single file, loaded by the Windows app
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const NM = 'node_modules';
const rd = p => fs.readFileSync(p, 'utf8');
const exportToGlobal = (code, target) => {
  const at = code.lastIndexOf('export{');
  if (at < 0) throw new Error('no export block');
  const end = code.indexOf('}', at);
  const body = code.slice(at + 7, end).split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^(\S+)\s+as\s+(\S+)$/); return m ? `${JSON.stringify(m[2])}:${m[1]}` : `${JSON.stringify(s)}:${s}`;
  });
  return code.slice(0, at) + `${target}={${body.join(',')}};` + code.slice(end + 1).replace(/^;/, '');
};
const pdfjs = exportToGlobal(rd(`${NM}/pdfjs-dist/build/pdf.min.mjs`), 'globalThis.pdfjsLib');
const worker = exportToGlobal(rd(`${NM}/pdfjs-dist/build/pdf.worker.min.mjs`), 'self.pdfjsWorker');
const pdflib = rd(`${NM}/pdf-lib/dist/pdf-lib.min.js`);
const dmp = `(function(){var module={exports:{}},exports=module.exports;\n${rd(`${NM}/diff-match-patch/index.js`)}\n;window.diff_match_patch=module.exports;})();`;
const tess = rd(`${NM}/tesseract.js/dist/tesseract.min.js`);
const tessWorker = rd(`${NM}/tesseract.js/dist/worker.min.js`);
const BUG = 'return"string"==typeof t?t:t.data})).join("+")';
if (tessWorker.split(BUG).length !== 2) throw new Error('tesseract worker patch point not found');
// tesseract.js passes the language bytes instead of the language code to Init when langs are given as {code,data}
const ocrEngine = rd(`${NM}/tesseract.js-core/tesseract-core-simd-lstm.wasm.js`) + '\n;\n' + tessWorker.replace(BUG, 'return"string"==typeof t?t:t.code})).join("+")');
// mail (.eml) and attachment previews, loaded only when a mail is opened: pako (inflate, for UTIF), UTIF (TIFF), JSZip, docx-preview, postal-mime
// postal-mime ships CommonJS modules: wrap them with a tiny require() so the bundle is one classic script that sets self.PostalMime
const cjsBundle = (dir, entry, globalName) => {
  const mods = fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => `${JSON.stringify('./' + f)}:function(module,exports,require){${rd(path.join(dir, f)).replace(/^\/\/# sourceMappingURL=.*$/gm, '')}\n}`);
  return `(function(){var M={${mods.join(',')}},C={};function R(k){if(C[k])return C[k].exports;var m=C[k]={exports:{}};M[k].call(m.exports,m,m.exports,R);return m.exports;}self.${globalName}=R(${JSON.stringify('./' + entry)});})();`;
};
const mailLib = [
  rd(`${NM}/pako/dist/pako_inflate.min.js`),
  rd(`${NM}/utif/UTIF.js`),
  rd(`${NM}/jszip/dist/jszip.min.js`),
  rd(`${NM}/docx-preview/dist/docx-preview.min.js`).replace(/^\/\/# sourceMappingURL=.*$/gm, ''),
  cjsBundle(`${NM}/postal-mime/dist/cjs`, 'postal-mime.js', 'PostalMime'),
].join('\n;\n');
const cmapDir = `${NM}/pdfjs-dist/cmaps`;
const cmaps = {};
for (const f of fs.readdirSync(cmapDir)) if (f.endsWith('.bcmap')) cmaps[f.slice(0, -6)] = fs.readFileSync(path.join(cmapDir, f)).toString('base64');
const app = fs.readdirSync('src/js').filter(f => f.endsWith('.js')).sort().map(f => rd(path.join('src/js', f))).join('\n');
const shell = rd('src/index.html');

for (const [n, c] of Object.entries({ pdfjs, pdflib, dmp, tess, app })) if (/<\/script|<!--/i.test(c)) throw new Error('unsafe sequence in ' + n);
const gzb = buf => zlib.gzipSync(buf, { level: 9 }).toString('base64');
const assets = {
  worker: gzb(Buffer.from(worker)),
  cmaps: gzb(Buffer.from(JSON.stringify(cmaps))),
  ocrEngine: gzb(Buffer.from(ocrEngine)),
  ocrKor: fs.readFileSync(`${NM}/@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz`).toString('base64'),
  ocrEng: fs.readFileSync(`${NM}/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`).toString('base64'),
  mailLib: gzb(Buffer.from(mailLib)),
};
// one version for the app, the installer and the manual: electron/package.json
const VERSION = JSON.parse(fs.readFileSync('electron/package.json', 'utf8')).version;
const MANUAL_NAME = `PDF 듀얼뷰어 사용설명서 v${VERSION}.html`;
// open-source notices for 도움말 → 오픈소스 라이선스: licenses/oss.json + license texts (node_modules or licenses/third_party)
const OSS = (() => {
  const spec = JSON.parse(rd('licenses/oss.json'));
  const texts = {}, keyOf = new Map();
  const LICS = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENSE-MIT'];
  const list = spec.list.map(e => {
    const p = e.pkg ? JSON.parse(rd(`${NM}/${e.pkg}/package.json`)) : {};
    const file = e.file ? (e.file.startsWith('pkg:') ? `${NM}/${e.pkg}/${e.file.slice(4)}` : e.file) : LICS.map(f => `${NM}/${e.pkg}/${f}`).find(f => fs.existsSync(f));
    if (!file || !fs.existsSync(file)) throw new Error(`licenses/oss.json: no license text for ${e.name}`);
    const t = rd(file).replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
    let k = keyOf.get(t); if (!k) { k = 't' + keyOf.size; keyOf.set(t, k); texts[k] = t; }
    const license = (e.license || (typeof p.license === 'string' ? p.license : '')).replace(/^\((.*)\)$/, '$1');
    if (!license) throw new Error(`licenses/oss.json: no license name for ${e.name}`);
    return { name: e.name, version: e.version || p.version || '', license, in: e.in || '', url: e.url || '', note: e.note || '', t: k };
  });
  return { list, texts, electron: JSON.parse(rd('electron/package.json')).devDependencies?.electron || '' };
})();
const OSS_JSON = JSON.stringify(OSS).replace(/</g, '\\u003c');
const meta = manual => `<script>window.PDV_VERSION=${JSON.stringify(VERSION)};window.PDV_MANUAL=${JSON.stringify(manual)};window.PDV_OSS=${OSS_JSON};</script>`;
const put = (html, libs, manual = null) => html.replace('<!--LIBS-->', () => meta(manual) + '\n' + libs).replace('<!--APP-->', () => `{\n${app}\n}`);

// single offline file
const localLibs = [
  `<script>${pdflib}</script>`, `<script>${dmp}</script>`, `<script>${tess}</script>`,
  `<script type="module">${pdfjs}</script>`,
  `<script>window.__PDV_ASSETS__=${JSON.stringify(assets)};</script>`,
].join('\n');
const local = put(shell, localLibs, MANUAL_NAME);
fs.mkdirSync('dist/local', { recursive: true });
const localOut = 'dist/local/PDF 듀얼뷰어.html';
fs.writeFileSync(localOut, local);
fs.mkdirSync('electron/app', { recursive: true });
fs.writeFileSync('electron/app/index.html', local);

// hosted artifact
fs.rmSync('dist/artifact', { recursive: true, force: true });
fs.mkdirSync('dist/artifact/lib', { recursive: true });
fs.writeFileSync('dist/artifact/lib/pdfjs.js', pdfjs);
fs.writeFileSync('dist/artifact/lib/pdf-lib.min.js', pdflib);
fs.writeFileSync('dist/artifact/lib/dmp.js', dmp);
fs.writeFileSync('dist/artifact/lib/tesseract.min.js', tess);
for (const [k, v] of Object.entries(assets)) fs.writeFileSync(`dist/artifact/lib/${k}.js`, `(self.__PDV_ASSETS__=self.__PDV_ASSETS__||{})[${JSON.stringify(k)}]=${JSON.stringify(v)};`);
fs.writeFileSync('dist/artifact/index.html', put(shell, `<script src="lib/pdf-lib.min.js"></script>\n<script src="lib/dmp.js"></script>\n<script type="module" src="lib/pdfjs.js"></script>`, 'manual.html'));

// ---------- user manual: manual/manual.html + screenshots (manual/shots.py) + version + changelog + shortcut list ----------
{
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const shots = JSON.parse(fs.readFileSync('manual/shots.json', 'utf8'));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const sprite = shell.match(/<svg width="0" height="0"[\s\S]*?<\/svg>/)[0];
  const ui = fs.readFileSync('src/js/50-ui.js', 'utf8');
  const rowsSrc = ui.slice(ui.indexOf('/*HELP*/') + 8, ui.indexOf('/*END*/'));
  const rows = new Function(`return ${rowsSrc}`)();
  const keyCell = k => /[가-힣]/.test(k) && !/Ctrl|Shift/.test(k) ? `<b>${esc(k)}</b>` : k.split(' / ').map(x => `<kbd>${esc(x)}</kbd>`).join(' / ');
  const keys = rows.map(([k, v, only]) => `<tr><td class="k">${keyCell(k)}</td><td>${esc(v)}${only ? ' <small>(윈도우 앱)</small>' : ''}</td></tr>`).join('\n');
  const log = JSON.parse(fs.readFileSync('manual/changelog.json', 'utf8'));
  if (log[0]?.v !== VERSION) throw new Error(`manual/changelog.json has no entry for v${VERSION} — add one at the top`);
  const changelog = log.map(e => `<h4><span class="ver">v${esc(e.v)}</span>${e.date ? `<small>${esc(e.date)}</small>` : ''}</h4><ul>${e.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('\n');
  const fig = (name, cap) => {
    const sh = shots[name]; if (!sh) throw new Error('no screenshot: ' + name);
    const img = fs.readFileSync(`manual/img/${name}.webp`).toString('base64');
    const below = sh.marks.some(m => m.below), mw = sh.cw && sh.cw < 900 ? ` style="max-width:${Math.round(sh.cw * 1.15)}px"` : '';
    return `<figure class="fig"><div class="shot${below ? ' below' : ''}"${mw}><img src="data:image/webp;base64,${img}" alt="${esc(cap)}" width="${sh.w}" height="${sh.h}" loading="lazy">`
      + sh.marks.map(m => `<span class="mk${m.below ? ' b' : ''}" style="left:${m.x}%;top:${m.y}%">${m.n}</span>`).join('') + `</div><figcaption>${cap}</figcaption></figure>`;
  };
  let man = fs.readFileSync('manual/manual.html', 'utf8')
    .replace('{{SPRITE}}', () => sprite).replace('{{KEYS}}', () => keys).replace('{{CHANGELOG}}', () => changelog)
    .replace(/\{\{FIG ([a-z0-9]+)\|([^}]*)\}\}/g, (_, n, c) => fig(n, c))
    .replace(/\{\{VERSION\}\}/g, VERSION).replace(/\{\{DATE\}\}/g, today);
  const left = man.match(/\{\{[^}]*\}\}/); if (left) throw new Error('manual placeholder left: ' + left[0]);
  fs.rmSync('dist/manual', { recursive: true, force: true }); fs.mkdirSync('dist/manual', { recursive: true });
  for (const f of fs.readdirSync('dist/local')) if (f.includes('사용설명서')) fs.rmSync(`dist/local/${f}`);
  for (const out of [`dist/manual/${MANUAL_NAME}`, `dist/local/${MANUAL_NAME}`, 'electron/app/manual.html', 'dist/artifact/manual.html']) fs.writeFileSync(out, man);
  console.log(`dist/manual/${MANUAL_NAME}`, (Buffer.byteLength(man) / 1048576).toFixed(2) + ' MB');
}

// web (PWA) build for GitHub Pages: the hosted files + manifest, service worker and icons.
// Installable on phones, tablets and PCs; works offline once opened. Only this build sets window.PDV_WEB.
{
  fs.rmSync('dist/web', { recursive: true, force: true });
  fs.cpSync('dist/artifact', 'dist/web', { recursive: true });
  fs.cpSync('src/pwa/icons', 'dist/web/icons', { recursive: true });
  fs.copyFileSync('src/pwa/manifest.webmanifest', 'dist/web/manifest.webmanifest');
  const head = [
    '<link rel="manifest" href="manifest.webmanifest">',
    '<meta name="theme-color" content="#06222e">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="PDF 듀얼뷰어">',
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
    "<script>window.PDV_WEB=true;addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.PDV_BIP=e;});</script>",
  ].join('\n');
  const idx = fs.readFileSync('dist/artifact/index.html', 'utf8');
  if (!idx.includes('</head>')) throw new Error('no </head> in index');
  fs.writeFileSync('dist/web/index.html', idx.replace('</head>', () => head + '\n</head>'));
  const icons = fs.readdirSync('dist/web/icons').map(f => `icons/${f}`);
  const core = ['./', 'manifest.webmanifest', 'lib/pdf-lib.min.js', 'lib/dmp.js', 'lib/pdfjs.js', 'lib/worker.js', 'lib/cmaps.js', ...icons];
  const lazy = ['lib/tesseract.min.js', 'lib/ocrEngine.js', 'lib/ocrKor.js', 'lib/ocrEng.js', 'lib/mailLib.js', 'manual.html'];
  for (const f of [...core, ...lazy]) if (f !== './' && !fs.existsSync(`dist/web/${f}`)) throw new Error('PWA cache list: missing ' + f);
  const sw = fs.readFileSync('src/pwa/sw.js', 'utf8').replace("'__VERSION__'", JSON.stringify(VERSION)).replace('__CORE__', JSON.stringify(core)).replace('__LAZY__', JSON.stringify(lazy));
  if (/__[A-Z]+__/.test(sw)) throw new Error('sw.js placeholder left');
  fs.writeFileSync('dist/web/sw.js', sw);
  fs.writeFileSync('dist/web/.nojekyll', '');
  fs.writeFileSync('dist/web/404.html', '<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./"><title>PDF 듀얼뷰어</title><a href="./">PDF 듀얼뷰어로 이동</a>');
}

for (const f of [localOut, 'dist/artifact/index.html', 'dist/web/index.html']) console.log(f, (fs.statSync(f).size / 1048576).toFixed(2) + ' MB');
