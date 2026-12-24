# HTML 열기 시험(윈도우 앱 경로) — 임시 폴더에서 `npm i electron@45.6.1` 후
#   ELECTRON_BIN=<그 폴더>/node_modules/electron/dist/electron python3 t/html/electron.py t/html/보고서.html [t/html/sub/보안.html]
#   xvfb로 앱(electron/)을 띄워 원격 디버깅으로 열린 문서의 쪽·글자·제작 프로그램을 출력하고 /tmp/e_shot.png를 찍는다
import asyncio, json, subprocess, time, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BIN = os.environ.get('ELECTRON_BIN', '/tmp/etest/node_modules/electron/dist/electron')
files = [os.path.abspath(f) for f in sys.argv[1:]]
env = dict(os.environ, ELECTRON_ENABLE_LOGGING='1')
proc = subprocess.Popen(['xvfb-run', '-a', '-s', '-screen 0 1400x950x24', BIN, '--no-sandbox', '--remote-debugging-port=9333', ROOT + '/electron', *files],
                        stdout=open('/tmp/e.log', 'w'), stderr=subprocess.STDOUT, env=env)
async def main():
    await asyncio.sleep(8)
    async with async_playwright() as p:
        for _ in range(20):
            try: b = await p.chromium.connect_over_cdp('http://localhost:9333'); break
            except Exception: await asyncio.sleep(1)
        pg = None
        for c in b.contexts:
            for q in c.pages:
                if 'index.html' in q.url and await q.evaluate("!!window.PDV"): pg = q
        print('page', pg and pg.url)
        await pg.evaluate("localStorage.setItem('pdv.seen','true')")
        for _ in range(60):
            await asyncio.sleep(1)
            n = await pg.evaluate("PDV.panes.filter(P => P.t?.doc).length")
            busy = await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)")
            if n >= len(files) and not busy: break
        st = await pg.evaluate("""(async () => { const out = []; for (const P of PDV.panes.filter(P => P.t?.doc)) { const tc = await (await P.t.doc.getPage(1)).getTextContent(); const m = await P.t.doc.getMetadata();
           out.push({ name: P.t.name, pages: P.t.doc.numPages, conv: !!P.t.entry.conv, native: P.t.entry.native, fp: P.t.fp, producer: m.info.Producer, sheet: !!P.t.sheet, text: tc.items.map(i => i.str).join(' ').slice(0, 260) }); } return out; })()""")
        print(json.dumps(st, ensure_ascii=False, indent=1))
        await pg.screenshot(path='/tmp/e_shot.png')
        await b.close()
try: asyncio.run(main())
finally:
    proc.terminate(); time.sleep(1); subprocess.run(['pkill', '-f', 'remote-debugging-port=9333'])
