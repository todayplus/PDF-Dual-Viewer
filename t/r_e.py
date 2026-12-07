import asyncio, json, subprocess, time, os
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E + '/node_modules/electron/dist/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    env = dict(os.environ)
    proc = subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1600x1000x24', EL, E, '/home/claude/pdfapp/t/folder/청구항_보정전.pdf', '/home/claude/pdfapp/t/folder/청구항_보정후.pdf', '--no-sandbox', '--remote-debugging-port=9333'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, env=env)
    try:
        await asyncio.sleep(14)
        async with async_playwright() as p:
            b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
            pg = [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
            errs = []; pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
            await pg.wait_for_timeout(2500)
            names = lambda: pg.evaluate("PDV.panes.map(p=>p.t&&p.t.doc?p.t.name:'-')")
            J({'printFn': await pg.evaluate("typeof window.pdvNative.print"), 'native': await pg.evaluate('!!window.pdvNative'), 'moveBefore': await pg.evaluate('!!Element.prototype.moveBefore'), 'start': await names()})
            g = await pg.evaluate("(()=>{const r=PDV.panes[1].el.querySelector('.pno').getBoundingClientRect();return [r.left+5,r.top+5]})()")
            r0 = await pg.evaluate("(()=>{const r=PDV.panes[0].el.getBoundingClientRect();return [r.left+60,(r.top+r.bottom)/2]})()")
            await pg.mouse.move(*g); await pg.mouse.down(); await pg.mouse.move(g[0] - 20, g[1] + 5, steps=3); await pg.mouse.move(*r0, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(800)
            J({'afterDrag': await names(), 'pno': await pg.eval_on_selector_all('#panes > section.pane .pno', 'e=>e.map(x=>x.textContent)'), 'errors': errs})
            await b.close()
    finally:
        os.killpg(proc.pid, 9)
asyncio.run(main())
