# 오른쪽 카드 목록 오른쪽 클릭 메뉴(닫기) 시험 — node build.mjs 후 python3 t/cardmenu.py → t/out/cardmenu_*.png, 결과 줄
# 문서는 t/img/mk.py가 만든 그림과 t/scan·t/folder의 PDF를 씀
import asyncio, json, os, glob, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PDFS = sorted(glob.glob(os.path.join(HERE, 'folder', '**', '*.pdf'), recursive=True) + glob.glob(os.path.join(HERE, 'scan', '*.pdf')))[:6]
def J(*a): print(json.dumps(a, ensure_ascii=False))

STATE = """() => ({ n: PDV.panes.length, right: PDV.S.fpane ? PDV.S.fpane.i + 1 : null, active: PDV.S.active + 1,
  cards: [...document.querySelectorAll('#fstrip .fs-c')].map(c => c.querySelector('.fs-nm').textContent + (c.classList.contains('on') ? '*' : '')),
  stripHidden: document.querySelector('#fstrip').hidden, menu: !document.querySelector('#cardmenu').hidden,
  dlg: document.querySelector('#dlg').open ? document.querySelector('#dlg').innerText.slice(0, 80) : '' })"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1;localStorage.setItem('pdv.seen','true');}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(300)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(1) .b-pick2')
        await (await fc.value).set_files(PDFS[:5]); await pg.wait_for_timeout(4000)
        async def card(k): return pg.locator(f'#fstrip .fs-c[data-ps="{k}"]')
        async def st(tag): s = await pg.evaluate(STATE); J(tag, s); return s
        await st('start')
        # 1) 보이지 않는 카드(창 4) 닫기 — 오른쪽(창 2)은 그대로
        await (await card(3)).click(button='right'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(OUT, 'cardmenu_menu.png'))
        J('menu items', await pg.evaluate("[...document.querySelectorAll('#cardmenu button')].map(b=>b.innerText.replace(/\\n/g,' / '))"))
        await pg.click('#cardmenu [data-cm=doc]'); await pg.wait_for_timeout(800); s = await st('closed pane4 (not shown)')
        assert s['n'] == 4 and s['right'] == 2, s
        # 2) 보고 있는 카드 닫기 → 다른 카드가 오른쪽에
        await (await card(1)).click(button='right'); await pg.click('#cardmenu [data-cm=doc]'); await pg.wait_for_timeout(800); s = await st('closed shown card')
        assert s['n'] == 3 and s['right'] is not None, s
        # 3) 다시 열기
        await (await card(1)).click(button='right'); await pg.click('#cardmenu [data-cm=undo]'); await pg.wait_for_timeout(1500); s = await st('undo')
        assert s['n'] == 4, s
        # 4) 저장 안 한 표시가 있는 문서 닫기 → 확인 창
        await pg.evaluate("(() => { const P = PDV.S.fpane; P.t.dirty = true; })()")
        k = await pg.evaluate("PDV.S.fpane.i")
        await (await card(k)).click(button='right'); await pg.click('#cardmenu [data-cm=doc]'); await pg.wait_for_timeout(500); s = await st('dirty → dialog')
        assert s['dlg'], s
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400); s = await st('dialog cancelled')
        assert s['n'] == 4, s
        await pg.evaluate("PDV.S.fpane.t.dirty = false")
        # 5) 한 창에 탭 2개 → 메뉴 항목
        await pg.evaluate("(async () => { const P = PDV.panes[1], q = PDV.panes[2]; await P.open(q.t.entry); })()"); await pg.wait_for_timeout(1500)
        await (await card(1)).click(button='right'); await pg.wait_for_timeout(200)
        J('multi-tab menu', await pg.evaluate("[...document.querySelectorAll('#cardmenu button')].map(b=>b.innerText.replace(/\\n/g,' / '))"))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); await st('esc closes menu')
        # 6) 키보드: 카드에 초점 + Shift+F10
        await (await card(2)).focus(); await pg.keyboard.press('Shift+F10'); await pg.wait_for_timeout(200)
        J('keyboard menu', await pg.evaluate("({ open: !document.querySelector('#cardmenu').hidden, focus: document.activeElement.dataset.cm, left: document.querySelector('#cardmenu').style.left })"))
        await pg.keyboard.press('ArrowDown'); J('arrow', await pg.evaluate("document.activeElement.dataset.cm")); await pg.keyboard.press('Escape')
        # 7) 다른 카드 모두 닫기
        await (await card(2)).click(button='right'); await pg.click('#cardmenu [data-cm=others]'); await pg.wait_for_timeout(1200); s = await st('others closed')
        assert s['n'] == 2, s
        # 8) 마지막 카드 → 빈 창으로 남음 → 빈 창 닫기
        await (await card(1)).click(button='right'); await pg.click('#cardmenu [data-cm=doc]'); await pg.wait_for_timeout(800); s = await st('last card → empty')
        assert s['n'] == 2 and s['cards'] and s['cards'][0].startswith('빈 창'), s
        await pg.screenshot(path=os.path.join(OUT, 'cardmenu_empty.png'))
        await (await card(1)).click(button='right'); await pg.click('#cardmenu [data-cm=pane]'); await pg.wait_for_timeout(800); s = await st('empty pane closed')
        assert s['n'] == 1, s
        J('errors', errs)
        await b.close()

asyncio.run(main())
