# 그림 파일 열기 시험 — python3 t/img/mk.py, node build.mjs 후 python3 t/img/run.py → t/img/out/*.png, 결과 JSON
# 그림 7개(jpg·png·gif·bmp·webp·G4 TIFF 3쪽·LZW TIFF)를 한꺼번에 열고, 쪽 수·쪽 크기·카드 표시·저장 이름·최근 목록·다시 열기를 확인한다.
import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
FILES = ['도면1.jpg', '캡처.png', '그림.gif', '그림.bmp', '그림.webp', '도면_G4_3쪽.tif', '컬러_LZW.tif']
def J(x): print(json.dumps(x, ensure_ascii=False))

async def idle(pg, n=240):
    for _ in range(n):
        await pg.wait_for_timeout(500)
        if not await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden || P.tabs.some(t => t.loading))"): return
    raise SystemExit('timeout')

STATE = '''async () => {
  const out = [];
  for (const P of PDV.panes) {
    const t = P.t; if (!t?.doc) { out.push({ i: P.i + 1, name: null }); continue; }
    const pg = await t.doc.getPage(1), v = pg.view;
    out.push({ i: P.i + 1, name: t.name, pages: t.doc.numPages, pt: [Math.round(v[2] - v[0]), Math.round(v[3] - v[1])], img: !!t.entry.img, kind: t.entry.kind || '', dirty: !!t.dirty });
  }
  return { panes: out, cards: [...document.querySelectorAll('#fstrip .fs-c')].map(c => c.innerText.replace(/\\s+/g, ' ').trim()),
    recent: PDV.S.recent.map(e => ({ name: e.name, bytes: !!e.bytes, make: !!e.make })), toast: document.querySelector('#toast').textContent };
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined; window.showDirectoryPicker=undefined; localStorage.setItem('pdv.seen','true');")
        pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.type + ': ' + m.text[:300]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        acc = await pg.get_attribute('#fileIn', 'accept')
        await pg.click('section.pane:nth-of-type(1) .b-pick2')
        await pg.set_input_files('#fileIn', [os.path.join(HERE, f) for f in FILES])
        await idle(pg); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=os.path.join(OUT, 'open_all.png'))
        st = await pg.evaluate(STATE)
        J({'accept': acc, 'state': st, 'errors': errs[:12]})
        # TIFF 3쪽 창을 오른쪽에 크게
        k = next(x['i'] for x in st['panes'] if x['name'] and 'G4' in x['name'])
        await pg.evaluate(f"document.querySelector('#fstrip .fs-c[data-ps=\"{k-1}\"]')?.click()"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=os.path.join(OUT, 'tiff_g4.png'))
        # 저장: 그림은 덮어쓰지 않고 '이름_표시.pdf'로 새로
        ow = await pg.evaluate("(() => { const t = PDV.panes[0].t; return { name: t.name, canOverwrite: !!(t.entry && !t.entry.isNew && !t.entry.img && (t.entry.native || t.entry.handle?.createWritable)) }; })()")
        async with pg.expect_download() as dl:
            await pg.evaluate("PDV.panes[0].save(true)")
        d = await dl.value; path = os.path.join(OUT, d.suggested_filename); await d.save_as(path)
        head = open(path, 'rb').read(5)
        await pg.wait_for_timeout(800)
        after = await pg.evaluate("(() => { const t = PDV.panes[0].t; return { name: t.name, img: !!t.entry.img, dirty: t.dirty }; })()")
        J({'overwrite_check': ow, 'saved': d.suggested_filename, 'head': head.decode('latin1'), 'after_save': after})
        # 같은 그림 다시 열기(최근 목록 항목은 그림 그대로, 변환 PDF를 들고 있지 않음) → 이미 열린 탭으로 전환
        st2 = await pg.evaluate(STATE)
        J({'recent': st2['recent']})
        n_before = await pg.evaluate("PDV.panes.reduce((a, P) => a + P.tabs.length, 0)")
        await pg.evaluate("PDV.panes[1].open(PDV.S.recent.find(e => e.name === '캡처.png'))"); await idle(pg)
        n_after = await pg.evaluate("PDV.panes.reduce((a, P) => a + P.tabs.length, 0)")
        # 탭을 닫고 최근 목록에서 다시 열면 다시 변환되어 열림
        await pg.evaluate("(async () => { const P = PDV.panes[1]; await P.closeTab(P.t, true); })()"); await pg.wait_for_timeout(500)
        await pg.evaluate("PDV.panes[1].open(PDV.S.recent.find(e => e.name === '캡처.png'))"); await idle(pg)
        re = await pg.evaluate("(() => { const t = PDV.panes[1].t; return t?.doc ? { name: t.name, pages: t.doc.numPages, img: !!t.entry.img } : null; })()")
        J({'tabs_before': n_before, 'tabs_after_same': n_after, 'reopened': re, 'errors': errs[:12]})
        await b.close()

asyncio.run(main())
