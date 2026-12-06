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
const put = (html, libs) => html.replace('<!--LIBS-->', () => libs).replace('<!--APP-->', () => `{\n${app}\n}`);

// single offline file
const localLibs = [
  `<script>${pdflib}</script>`, `<script>${dmp}</script>`, `<script>${tess}</script>`,
  `<script type="module">${pdfjs}</script>`,
  `<script>window.__PDV_ASSETS__=${JSON.stringify(assets)};</script>`,
].join('\n');
const local = put(shell, localLibs);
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
fs.writeFileSync('dist/artifact/index.html', put(shell, `<script src="lib/pdf-lib.min.js"></script>\n<script src="lib/dmp.js"></script>\n<script type="module" src="lib/pdfjs.js"></script>`));

for (const f of [localOut, 'dist/artifact/index.html']) console.log(f, (fs.statSync(f).size / 1048576).toFixed(2) + ' MB');
