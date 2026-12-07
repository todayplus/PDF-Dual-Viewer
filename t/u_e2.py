import asyncio, json, subprocess, os, shutil, time
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E + '/node_modules/electron/dist/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def launch(env_extra, args=()):
    return subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', EL, E, *args, '--no-sandbox', '--remote-debugging-port=9333'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, env=dict(os.environ, **env_extra))
async def page(p):
    b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
    return b, [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
async def main():
    os.makedirs('/tmp/ue', exist_ok=True)
    for f in ('청구항_보정전.pdf', '청구항_보정후.pdf'): shutil.copy('/home/claude/pdfapp/t/folder/' + f, '/tmp/ue/' + f)
    async with async_playwright() as p:
        proc = await launch({'PDV_FAKE_VERSION': '1.6.1', 'PDV_UPDATE_DRYRUN': '1'}, ['/tmp/ue/청구항_보정전.pdf', '/tmp/ue/청구항_보정후.pdf'])
        try:
            await asyncio.sleep(12); b, pg = await page(p); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.wait_for_timeout(6000)
            # an unsaved mark in pane 2 so we can see it come back
            await pg.evaluate("PDV.panes[1].addHls([{page:0,rects:[[72,700,300,712]],rgb:[255,224,77],text:'mark before update'}])")
            await pg.wait_for_timeout(800)
            J({'bar': await pg.evaluate("document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')"), 'open': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name+(t.dirty?'*':'')))")})
            await pg.click('#updbar [data-u=go]'); await pg.wait_for_timeout(300)
            await pg.click('#dlg .btn.pri')
            t0 = time.time(); seen = []
            for _ in range(240):
                await pg.wait_for_timeout(1000)
                txt = await pg.evaluate("document.querySelector('#updbar').innerText.replace(/\\s+/g,' ')")
                if not seen or seen[-1] != txt: seen.append(txt)
                if '확인했습니다' in txt or '못했습니다' in txt: break
            J({'progress': [s for s in seen][:3] + ['…'] + seen[-2:], 'seconds': round(time.time() - t0), 'reopenFlag': await pg.evaluate("localStorage.getItem('pdv.updReopen')"), 'errors': errs})
            await pg.evaluate("PDV.panes.forEach(P=>P.tabs.forEach(t=>t.dirty=false)); setTimeout(()=>window.close(),50)"); await asyncio.sleep(5)
        finally:
            try: os.killpg(proc.pid, 9)
            except Exception: pass
        dl = '/tmp/PDFDualViewer-update/PDF-Dual-Viewer-Setup-1.7.0.exe'
        J({'downloaded': os.path.exists(dl) and os.path.getsize(dl)})
        await asyncio.sleep(2)
        proc = await launch({})   # "new version" starts: should reopen what was open
        try:
            await asyncio.sleep(12); b, pg = await page(p)
            await pg.wait_for_timeout(5000)
            J({'afterRestart': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name+'['+t.hls.length+(t.dirty?'!':'')+']'))"), 'flagCleared': await pg.evaluate("localStorage.getItem('pdv.updReopen')"), 'version': await pg.evaluate('window.PDV_VERSION'), 'bar': await pg.evaluate("document.querySelector('#updbar').hidden")})
            await b.close()
        finally: os.killpg(proc.pid, 9)
asyncio.run(main())
