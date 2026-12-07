# v1.10.0 PWA: share via real form-POST navigation, offline rendering, new-version flow (auto when idle, bar when a doc is open)
import asyncio, json, subprocess, sys, shutil, time, re
from playwright.async_api import async_playwright
ROOT = '/home/claude/pdfapp'; WEB = '/tmp/pdvweb2'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
def bump(v):
    f = f'{WEB}/PDF-Dual-Viewer/sw.js'; s = open(f).read(); s = re.sub(r"const VERSION = \"[^\"]+\"", f'const VERSION = "{v}"', s); open(f, 'w').write(s)
async def main():
    shutil.rmtree(WEB, ignore_errors=True); shutil.copytree(f'{ROOT}/dist/web', f'{WEB}/PDF-Dual-Viewer')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '-d', WEB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); URL = 'http://localhost:8766/PDF-Dual-Viewer/'
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            ctx = await b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
            await pg.goto(URL); await pg.wait_for_timeout(4000)
            await pg.evaluate("navigator.serviceWorker.ready")
            # 1) idle (only sample docs) + new version -> switches by itself and reloads
            bump('9.9.1')
            await pg.evaluate("PDV.PWA.reg.update()")
            await pg.wait_for_timeout(5000)
            J({'idleUpdate': await pg.evaluate("(async()=>Object.keys(Object.fromEntries((await caches.keys()).map(k=>[k,1]))))()"), 'bar': await pg.evaluate("!document.querySelector('#updbar').hidden")})
            # 2) share sheet: a POST navigation with a PDF (like Android's share target)
            await pg.evaluate("""()=>{const f=document.createElement('form'); f.method='post'; f.action='share'; f.enctype='multipart/form-data'; f.id='sf'; f.innerHTML='<input type=file name=pdf multiple>'; document.body.append(f);}""")
            await pg.set_input_files('#sf input', [f'{ROOT}/t/scan/공보스캔_1bit.pdf', f'{ROOT}/t/scan/일반_그림배경.pdf'])
            async with pg.expect_navigation():
                await pg.evaluate("document.getElementById('sf').submit()")
            await pg.wait_for_timeout(5000)
            J({'shared': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name))"), 'url': pg.url})
            # 3) a real document open + new version -> bar with 새로고침
            bump('9.9.2')
            await pg.evaluate("PDV.PWA.reg.update()"); await pg.wait_for_timeout(4000)
            J({'busyUpdate': {'bar': await pg.evaluate("document.querySelector('#updbar').hidden ? null : document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')"), 'docs': await pg.evaluate("PDV.panes.map(P=>P.tabs.length)")}})
            await pg.screenshot(path='t/pwa_update.png', clip={'x': 0, 'y': 0, 'width': 412, 'height': 260})
            async with pg.expect_navigation():
                await pg.click('#updbar [data-w=reload]')
            await pg.wait_for_timeout(3500)
            J({'afterReload': await pg.evaluate("(async()=>(await caches.keys()))()")})
            # 4) offline: open the samples in an empty pane and check pages are drawn (worker + cmaps from cache)
            await ctx.set_offline(True)
            await pg.reload(); await pg.wait_for_timeout(3000)
            await pg.click('section.pane >> nth=0 >> .b-sample'); await pg.wait_for_timeout(4000)
            J({'offlineSamples': await pg.evaluate("PDV.panes.map(P=>[P.t?.name, P.t?.pages?.filter(p=>p.canvas).length, P.t?.pages?.[0]?.tlEl?.textContent?.length||0])")})
            await ctx.set_offline(False)
            J({'errors': errs})
            await b.close()
    finally:
        srv.terminate()
asyncio.run(main())
