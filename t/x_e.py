import asyncio, json, subprocess, os, shutil
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E + '/node_modules/electron/dist/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def launch(args):
    proc = subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', EL, E, *args, '--no-sandbox', '--remote-debugging-port=9333'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    await asyncio.sleep(9); return proc
async def page(p):
    b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
    return b, [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
async def main():
    os.makedirs('/tmp/xe', exist_ok=True)
    for f in ('청구항_보정전.pdf', '청구항_보정후.pdf'): shutil.copy('/home/claude/pdfapp/t/folder/' + f, '/tmp/xe/' + f)
    async with async_playwright() as p:
        proc = await launch(['/tmp/xe/청구항_보정전.pdf', '/tmp/xe/청구항_보정후.pdf'])
        try:
            b, pg = await page(p); await pg.wait_for_timeout(2500)
            await pg.evaluate("PDV.panes[1].go(0)")
            await pg.evaluate("PDV.closeTabs(PDV.panes.flatMap(P=>P.tabs))"); await pg.wait_for_timeout(800)
            J({'closed1': await pg.evaluate("PDV.S.closed.map(r=>[r.name,r.pi,r.entry.native])")})
            await pg.evaluate("setTimeout(()=>window.close(),50)"); await asyncio.sleep(4)
            J({'exitedNormally': proc.poll() is not None})
        finally:
            try: os.killpg(proc.pid, 9)
            except Exception: pass
        await asyncio.sleep(2)
        proc = await launch([])
        try:
            b, pg = await page(p); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.wait_for_timeout(2500)
            J({'afterRestart': await pg.evaluate("PDV.S.closed.map(r=>[r.name,r.pi])"), 'badge': await pg.inner_text('#b-tabs .nb')})
            await pg.click('#b-tabs'); await pg.click('#tabpanel [data-xa=restall]'); await pg.wait_for_timeout(3000)
            J({'restored': await pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>t.name))"), 'errors': errs})
            await b.close()
        finally: os.killpg(proc.pid, 9)
asyncio.run(main())
