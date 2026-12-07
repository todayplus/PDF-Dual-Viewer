# v1.10.0 PWA: installability, service worker cache, offline start, share target, pinch zoom, phone top bar, update flow
# run:  python3 t/pwa1.py   (serves dist/web on http://localhost:8765 — localhost counts as a secure context)
import asyncio, json, base64, subprocess, sys, os, shutil, time
from playwright.async_api import async_playwright
ROOT = '/home/claude/pdfapp'
WEB = '/tmp/pdvweb'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    shutil.rmtree(WEB, ignore_errors=True); shutil.copytree(f'{ROOT}/dist/web', f'{WEB}/PDF-Dual-Viewer')   # same sub-path as GitHub Pages
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', WEB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); URL = 'http://localhost:8765/PDF-Dual-Viewer/'
    pdf = base64.b64encode(open(f'{ROOT}/t/scan/일반_그림배경.pdf', 'rb').read()).decode()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                      user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
            await pg.goto(URL); await pg.wait_for_timeout(4000)
            cdp = await ctx.new_cdp_session(pg)
            man = await cdp.send('Page.getAppManifest')
            inst = await cdp.send('Page.getInstallabilityErrors')
            J({'manifestErrors': man.get('errors'), 'installability': inst.get('installabilityErrors'), 'manifestUrl': man.get('url')})
            sw = await pg.evaluate("(async()=>{const r=await navigator.serviceWorker.ready; return {scope:r.scope, active:!!r.active, ctl:!!navigator.serviceWorker.controller}})()")
            J({'sw': sw})
            await pg.wait_for_timeout(2500)
            J({'caches': await pg.evaluate("(async()=>{const o={}; for (const k of await caches.keys()) o[k]=(await (await caches.open(k)).keys()).map(r=>r.url.replace(location.origin,'')).length; return o})()")})
            J({'topbarH': await pg.evaluate("Math.round(document.querySelector('header.top').getBoundingClientRect().height)"),
               'topScroll': await pg.evaluate("(()=>{const t=document.querySelector('header.top');return [t.scrollWidth,t.clientWidth]})()"),
               'nofolder': await pg.evaluate("document.documentElement.classList.contains('nofolder')"),
               'web': await pg.evaluate("window.PDV_WEB===true"), 'docs': await pg.evaluate("PDV.panes.map(P=>P.t?.name)")})
            await pg.screenshot(path='t/pwa_phone.png')
            # --- pinch zoom with two fingers (CDP touch events) on pane 1
            P0 = await pg.evaluate("(()=>{const v=PDV.panes[0].view.getBoundingClientRect();return {x:v.left+v.width/2,y:v.top+v.height/2,s:PDV.panes[0].t.scale}})()")
            x, y = P0['x'], P0['y']
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x - 40, 'y': y, 'id': 1}, {'x': x + 40, 'y': y, 'id': 2}]})
            for k in range(1, 9):
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x - 40 - 10 * k, 'y': y, 'id': 1}, {'x': x + 40 + 10 * k, 'y': y, 'id': 2}]})
                await pg.wait_for_timeout(30)
            mid = await pg.evaluate("PDV.panes[0].t.pagesEl.style.transform")
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            await pg.wait_for_timeout(1200)
            J({'pinch': {'before': round(P0['s'], 3), 'during': mid, 'after': await pg.evaluate("+PDV.panes[0].t.scale.toFixed(3)"), 'fit': await pg.evaluate("PDV.panes[0].t.fit"), 'pageZoom': await pg.evaluate("visualViewport.scale")}})
            # --- share target: POST a PDF to ./share like the Android share sheet, then open the redirect
            r = await pg.evaluate("""async (b64)=>{const u8=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); const fd=new FormData(); fd.append('pdf', new File([u8],'공유받은_문서.pdf',{type:'application/pdf'})); const r=await fetch('share',{method:'POST',body:fd}); return [r.status, r.redirected, r.url.replace(location.origin,'')]}""", pdf)
            J({'sharePost': r})
            await pg.goto(URL + '?share=1'); await pg.wait_for_timeout(4000)
            J({'afterShare': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name))"), 'url': pg.url, 'left': await pg.evaluate("(async()=>(await (await caches.open('pdv-share')).keys()).length)()")})
            # --- offline start
            await ctx.set_offline(True)
            await pg.reload(); await pg.wait_for_timeout(4000)
            J({'offline': {'title': await pg.title(), 'docs': await pg.evaluate("PDV.panes.map(P=>[P.t?.name, P.t?.pages?.filter(p=>p.canvas).length])"), 'ver': await pg.evaluate("window.PDV_VERSION")}})
            await ctx.set_offline(False)
            # --- help dialog has the install button
            await pg.click('#b-help'); await pg.wait_for_timeout(400)
            J({'helpButtons': await pg.evaluate("[...document.querySelectorAll('.dlg button, dialog button')].map(b=>b.textContent.trim()).filter(Boolean)")})
            await pg.keyboard.press('Escape')
            J({'errors': errs})
            await b.close()
    finally:
        srv.terminate()
asyncio.run(main())
