import asyncio, json, subprocess, os, sys
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E + '/node_modules/electron/dist/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def launch(env_extra, args=()):
    env = dict(os.environ, **env_extra)
    return subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', EL, E, *args, '--no-sandbox', '--remote-debugging-port=9333'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, env=env)
async def page(p):
    b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
    return b, [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
async def main(mode):
    async with async_playwright() as p:
        if mode == 'nofile':
            proc = await launch({'PDV_FAKE_VERSION': '1.6.0'}, ['/home/claude/pdfapp/t/folder/청구항_보정전.pdf'])
            try:
                await asyncio.sleep(12); b, pg = await page(p); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.wait_for_timeout(6000)
                J({'bar': await pg.evaluate("!document.querySelector('#updbar').hidden && document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')")})
                await pg.click('#updbar [data-u=notes]'); await pg.wait_for_timeout(300)
                J({'notes': (await pg.inner_text('#dlg'))[:200]}); await pg.keyboard.press('Escape')
                await pg.click('#updbar [data-u=go]'); await pg.wait_for_timeout(300)
                J({'confirm': (await pg.inner_text('#dlg'))[:300]})
                await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(4000)
                J({'after': await pg.evaluate("document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')"), 'closedList': await pg.evaluate("PDV.S.closed.map(r=>r.name)"), 'reopenFlag': await pg.evaluate("localStorage.getItem('pdv.updReopen')"), 'tabs': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name))"), 'errors': errs})
                await pg.click('#b-help'); await pg.wait_for_timeout(300)
                J({'helpBtns': await pg.eval_on_selector_all('#dlg .dlg-btns button', 'e=>e.map(x=>x.textContent)'), 'autoBox': await pg.is_checked('#h-upd')})
                await pg.click('#dlg .dlg-btns button:has-text("업데이트 확인")'); await pg.wait_for_timeout(3000)
                J({'manualCheckBar': await pg.evaluate("!document.querySelector('#updbar').hidden")})
                await b.close()
            finally: os.killpg(proc.pid, 9)
        elif mode == 'uptodate':
            proc = await launch({})
            try:
                await asyncio.sleep(12); b, pg = await page(p)
                await pg.wait_for_timeout(6000)
                J({'version': await pg.evaluate('window.PDV_VERSION'), 'barHidden': await pg.evaluate("document.querySelector('#updbar').hidden"), 'check': await pg.evaluate("PDV.checkUpdate(false).then(i=>i&&{current:i.current,latest:i.latest,newer:i.newer,exe:!!i.exe})")})
                await b.close()
            finally: os.killpg(proc.pid, 9)
asyncio.run(main(sys.argv[1]))
