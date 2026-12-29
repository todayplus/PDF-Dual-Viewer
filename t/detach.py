# 창 꺼내기(새 창) 시험 — 브라우저 경로. node build.mjs 후 python3 t/detach.py → t/out/detach_*.png
# 카드를 앱 밖으로 끌어 놓기, 저장 안 한 표시가 따라가는지, 카드 메뉴 '새 창으로 꺼내기', 새 창의 탭을 다시 끌어 꺼내기
import asyncio, json, os, glob, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PDFS = sorted(glob.glob(os.path.join(HERE, 'folder', '**', '*.pdf'), recursive=True))[:3]
def J(*a): print(json.dumps(a, ensure_ascii=False))
ST = """() => ({ n: PDV.panes.length, docs: PDV.panes.map(P => P.tabs.filter(t => t.doc).map(t => t.name + (t.dirty ? '*' : '') + '(' + t.hls.length + ')')),
  closed: PDV.S.closed.length, toast: document.querySelector('#toast').textContent })"""
async def wait_docs(pg, n, s=20):
    for _ in range(s * 4):
        if not await pg.evaluate("!!window.PDV"): await pg.wait_for_timeout(250); continue
        if await pg.evaluate("PDV.panes.reduce((a, P) => a + P.tabs.filter(t => t.doc).length, 0)") >= n and not await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)"): return True
        await pg.wait_for_timeout(250)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1;localStorage.setItem('pdv.seen','true');}")
        errs = []
        def hook(pg): pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        pg = await ctx.new_page(); hook(pg)
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(300)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(1) .b-pick2')
        await (await fc.value).set_files(PDFS); await wait_docs(pg, 3)
        await pg.click('#b-marea'); await pg.wait_for_timeout(200)          # 창 2에 영역 표시 하나(저장 안 함)
        pb = await pg.locator('section.pane:nth-of-type(2) .page[data-i="0"]').bounding_box()
        await pg.mouse.move(pb['x'] + 60, pb['y'] + 80); await pg.mouse.down(); await pg.mouse.move(pb['x'] + 220, pb['y'] + 140, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(500)
        await pg.click('#b-marea'); await pg.wait_for_timeout(200)
        J('start', await pg.evaluate(ST))
        # 1) 카드 2를 앱 밖으로 끌어 놓기 → 새 창
        c = pg.locator('#fstrip .fs-c[data-ps="1"]'); bx = await c.bounding_box()
        await pg.mouse.move(bx['x'] + 40, bx['y'] + 60); await pg.mouse.down()
        await pg.mouse.move(bx['x'] + 20, bx['y'] + 80, steps=4)
        await pg.mouse.move(1340, bx['y'] + 90, steps=8)            # 창 밖(오른쪽)
        tear = await pg.evaluate("document.documentElement.classList.contains('tearing')")
        await pg.screenshot(path=os.path.join(OUT, 'detach_tearing.png'))
        async with ctx.expect_page(timeout=10000) as np_:
            await pg.mouse.up()
        w2 = await np_.value; hook(w2)
        await w2.wait_for_load_state(); await w2.wait_for_timeout(1500); await wait_docs(w2, 1); await pg.wait_for_timeout(800)
        J('tearing banner', tear, 'url2', w2.url.split('/')[-1][:60])
        J('origin after drag-out', await pg.evaluate(ST)); J('new window', await w2.evaluate(ST))
        await w2.screenshot(path=os.path.join(OUT, 'detach_new.png'))
        # 2) 카드 메뉴로 꺼내기 (마지막 카드 → 빈 창으로 남음)
        await pg.locator('#fstrip .fs-c[data-ps="1"]').click(button='right'); await pg.wait_for_timeout(200)
        async with ctx.expect_page(timeout=10000) as np2:
            await pg.click('#cardmenu [data-cm=detach]')
        w3 = await np2.value; hook(w3); await w3.wait_for_load_state(); await w3.wait_for_timeout(1500); await wait_docs(w3, 1); await pg.wait_for_timeout(800)
        J('origin after menu', await pg.evaluate(ST)); J('window 3', await w3.evaluate(ST))
        # 3) 새 창(w2)의 탭을 앱 밖으로 끌어 꺼내기
        async with w2.expect_file_chooser() as fc2:                  # 탭을 하나 더 열어 탭 줄이 보이게
            await w2.keyboard.press('Control+o')
        await (await fc2.value).set_files(PDFS[0]); await wait_docs(w2, 2)
        tb = w2.locator('.tb1').first
        if await tb.count() and await tb.is_visible():
            tbx = await tb.bounding_box()
            await w2.mouse.move(tbx['x'] + 30, tbx['y'] + 10); await w2.mouse.down(); await w2.mouse.move(tbx['x'] + 50, tbx['y'] + 30, steps=4)
            await w2.mouse.move(tbx['x'] + 40, -60, steps=8)
            async with ctx.expect_page(timeout=10000) as np3:
                await w2.mouse.up()
            w4 = await np3.value; hook(w4); await w4.wait_for_load_state(); await w4.wait_for_timeout(1500); await wait_docs(w4, 1); await w2.wait_for_timeout(600)
            J('w2 after tab tear-off', await w2.evaluate(ST)), J('window 4', await w4.evaluate(ST))
        else:
            J('tab bar hidden in w2 (single tab)')
        # 4) 꺼낸 창의 설정이 원래 창 배치를 바꾸지 않았는지
        J('LS npanes/layout', await pg.evaluate("[localStorage.getItem('pdv.npanes'), localStorage.getItem('pdv.layout')]"))
        J('errors', errs)
        await b.close()
asyncio.run(main())
