# HTML 열기 시험(브라우저·웹앱 경로) — python3 t/html/mk.py, node build.mjs 후 python3 t/html/run.py → t/out/html_*.png
import asyncio, json, os, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(ROOT, 't', 'out'); os.makedirs(OUT, exist_ok=True)
def J(*a): print(json.dumps(a, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 950}, accept_downloads=True)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1;localStorage.setItem('pdv.seen','true');}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        acc = await pg.get_attribute('#fileIn', 'accept')
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(1) .b-pick2')
        await (await fc.value).set_files([os.path.join(HERE, '보고서.html'), os.path.join(HERE, '옛한글.htm')]); await pg.wait_for_timeout(1200)
        toast = await pg.inner_text('#toast'); await pg.wait_for_timeout(4000)
        st = await pg.evaluate("""(async () => PDV.panes.filter(P => P.t?.doc).map(P => ({ name: P.t.name, pages: P.t.doc.numPages, conv: !!P.t.entry.conv, kind: P.t.entry.kind })))()""")
        txt = await pg.evaluate("""(async () => { const out = []; for (const P of PDV.panes.filter(P => P.t?.doc)) { const tc = await (await P.t.doc.getPage(1)).getTextContent(); out.push(tc.items.map(i => i.str).join('').slice(0, 300)); } return out; })()""")
        await pg.screenshot(path=os.path.join(OUT, 'html_web.png'))
        ow = await pg.evaluate("(() => { const e = PDV.panes[0].t.entry; return !!(e && !e.isNew && !e.img && !e.conv && (e.native || e.handle?.createWritable)); })()")
        async with pg.expect_download() as dl:
            await pg.evaluate("(() => { const P = PDV.panes[0]; P.t.dirty = true; return P.save(false); })()")
        d = await dl.value
        rec = await pg.evaluate("PDV.S.recent.map(e => e.name + (e.bytes ? ' (bytes!)' : ''))")
        cards = await pg.evaluate("[...document.querySelectorAll('#fstrip .fs-c')].map(c => c.innerText.replace(/\\s+/g, ' '))")
        J({'accept_has_html': '.html' in acc, 'state': st, 'text': txt, 'toast': toast, 'canOverwrite': ow, 'saved_as': d.suggested_filename, 'recent': rec, 'cards': cards, 'errors': errs})
        await b.close()
asyncio.run(main())
