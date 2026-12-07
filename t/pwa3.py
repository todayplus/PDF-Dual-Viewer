# iPhone: no install prompt in Safari -> after a few seconds a bar offers "설치 방법" with the Safari steps
import asyncio, json, subprocess, sys, shutil, time
from playwright.async_api import async_playwright
ROOT = '/home/claude/pdfapp'; WEB = '/tmp/pdvweb3'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    shutil.rmtree(WEB, ignore_errors=True); shutil.copytree(f'{ROOT}/dist/web', f'{WEB}/PDF-Dual-Viewer')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767', '-d', WEB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')
            await ctx.add_init_script("delete window.showDirectoryPicker")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
            await pg.goto('http://localhost:8767/PDF-Dual-Viewer/'); await pg.wait_for_timeout(5500)
            J({'bar': await pg.evaluate("document.querySelector('#updbar').hidden ? null : document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')"), 'nofolder': await pg.evaluate("document.documentElement.classList.contains('nofolder')")})
            await pg.click('#updbar [data-w=install]'); await pg.wait_for_timeout(500)
            J({'dialog': await pg.evaluate("[...document.querySelectorAll('.pwa-steps li')].map(l=>l.innerText)")})
            await pg.screenshot(path='t/pwa_ios.png')
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
            await pg.click('#updbar [data-w=later]') if await pg.evaluate("!document.querySelector('#updbar').hidden") else None
            await pg.reload(); await pg.wait_for_timeout(5500)
            J({'barAgainAfterLater': await pg.evaluate("!document.querySelector('#updbar').hidden"), 'pwaAsk': await pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('pwaAsk'))")})
            J({'errors': errs}); await b.close()
    finally: srv.terminate()
asyncio.run(main())
