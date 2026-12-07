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
};
// one version for the app, the installer and the manual: electron/package.json
const VERSION = JSON.parse(fs.readFileSync('electron/package.json', 'utf8')).version;
const MANUAL_NAME = `PDF 듀얼뷰어 사용설명서 v${VERSION}.html`;
const meta = manual => `<script>window.PDV_VERSION=${JSON.stringify(VERSION)};window.PDV_MANUAL=${JSON.stringify(manual)};</script>`;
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

for (const f of [localOut, 'dist/artifact/index.html']) console.log(f, (fs.statSync(f).size / 1048576).toFixed(2) + ' MB');
