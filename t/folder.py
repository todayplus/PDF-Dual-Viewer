import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.add_init_script("localStorage.setItem('pdv.seen','true'); window.showDirectoryPicker=undefined;")
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.screenshot(path='t/empty.png')
        await pg.click('#b-folder')
        await pg.set_input_files('#dirIn', '/home/claude/pdfapp/t/folder')
        await pg.wait_for_timeout(500)
        J({'menuOpen': await pg.is_visible('#pA .fmenu'), 'items': await pg.eval_on_selector_all('#pA .fi', 'els=>els.map(e=>e.innerText.replace(/\\n/g," | "))')})
        await pg.screenshot(path='t/menu.png')
        await pg.fill('#pA .ffilter', '한글'); await pg.wait_for_timeout(100)
        await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
        J({'opened': await pg.inner_text('#pA .fname'), 'spans': await pg.evaluate("[...document.querySelectorAll('#pA .page[data-i=\"0\"] .textLayer span')].map(s=>s.textContent).slice(0,8)")})
        await pg.click('#pA .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('래치핀'); await pg.wait_for_timeout(900)
        J({'search': await pg.inner_text('#pA .scount'), 'marks': await pg.evaluate("document.querySelectorAll('#pA .qm').length")})
        await pg.fill('#pA .sq', '식별번호 0012'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(600)
        J({'search2': await pg.inner_text('#pA .scount')})
        await pg.screenshot(path='t/korean.png')
        # open second in other pane via its dropdown
        await pg.click('#pB .fbtn'); await pg.wait_for_timeout(200)
        J({'menuB': await pg.eval_on_selector_all('#pB .fi', 'els=>els.map(e=>e.innerText.replace(/\\n/g," | "))')})
        await pg.click('#pB .fi >> text=plain.pdf'); await pg.wait_for_timeout(1500)
        J({'B': await pg.inner_text('#pB .fname'), 'errs': errs[:8]})
        await b.close()
asyncio.run(main())
