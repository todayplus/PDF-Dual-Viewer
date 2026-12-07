import asyncio, json, subprocess, os
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E + '/node_modules/electron/dist/electron'
async def main():
    proc = subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', EL, E, '--no-sandbox', '--remote-debugging-port=9333'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        await asyncio.sleep(14)
        async with async_playwright() as p:
            b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
            pg = [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
            await pg.wait_for_timeout(1500)
            await pg.click('#b-help'); await pg.wait_for_timeout(300)
            title = await pg.inner_text('#dlg h2'); first = await pg.evaluate("[...document.querySelectorAll('#dlg table.keys tr')].slice(0,3).map(r=>r.innerText.replace(/\\s+/g,' '))")
            await pg.click('#dlg .dlg-btns button:has-text("사용설명서 열기")'); await pg.wait_for_timeout(3000)
            urls = [pp.url.split('/')[-1] for c in b.contexts for pp in c.pages]
            man = [pp for c in b.contexts for pp in c.pages if pp.url.endswith('manual.html')]
            info = {'title': title, 'first': first, 'pages': urls}
            if man: info['manualTitle'] = await man[0].title(); info['imgs'] = await man[0].evaluate("[...document.images].filter(i=>i.naturalWidth>0).length")
            print(json.dumps(info, ensure_ascii=False))
            await b.close()
    finally:
        os.killpg(proc.pid, 9)
asyncio.run(main())
