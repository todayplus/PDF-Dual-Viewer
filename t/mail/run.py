# 메일(.eml) 열기 시험 — node build.mjs 후 python3 t/mail/run.py [메일이름] → t/mail/out/*.png, 결과 JSON
import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
def J(x): print(json.dumps(x, ensure_ascii=False))

STATE = '''() => ({
  panes: PDV.panes.map(P => ({ i: P.i + 1, name: P.t?.doc ? P.t.name : null, tabs: P.tabs.length, pages: P.t?.pages.length || 0, notice: P.notice.hidden ? '' : P.notice.innerText.replace(/\\s+/g, ' ').trim() })),
  cards: [...document.querySelectorAll('#fstrip .fs-c')].map(c => c.innerText.replace(/\\s+/g, ' ').trim()),
  toast: document.querySelector('#toast').textContent,
})'''

async def main(names):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined; window.showDirectoryPicker=undefined; localStorage.setItem('pdv.seen','true');")
        for n in names:
            pg = await ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.type + ': ' + m.text[:300]))
            await pg.goto(URL); await pg.wait_for_timeout(2500)
            await pg.click('section.pane:nth-of-type(1) .b-pick2')
            await pg.set_input_files('#fileIn', os.path.join(HERE, n))
            for _ in range(120):
                await pg.wait_for_timeout(500)
                busy = await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)")
                if not busy: break
            await pg.wait_for_timeout(1500)
            tag = os.path.splitext(n)[0]
            await pg.screenshot(path=os.path.join(OUT, f'{tag}_1.png'))
            st = await pg.evaluate(STATE)
            body = await pg.evaluate('''() => { const t = PDV.panes[0].t; if (!t?.doc) return null; return { pages: t.pages.length, text: [...PDV.panes[0].el.querySelectorAll('.page[data-i="0"] .textLayer span')].map(s => s.textContent).join('|').slice(0, 600) }; }''')
            mails = await pg.evaluate("[...PDV.MAILS.values()].map(M => ({ subject: M.subject, from: M.from, to: M.to, atts: M.atts.map(a => `${a.name} [${a.kind}/${a.mode}${a.small ? '/small' : ''}] ${a.size}`), blocked: M.blocked }))")
            J({'mail': n, 'state': st, 'body': body, 'mails': mails, 'errors': errs[:12]})
            if '--save' in sys.argv:
                b64 = await pg.evaluate("(() => { const u = PDV.panes[0].t.bytes; let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); })()")
                import base64; open(os.path.join(OUT, f'{tag}_body.pdf'), 'wb').write(base64.b64decode(b64))
            if '--prev' in sys.argv:
                await pg.evaluate("void PDV.attDialog([...PDV.MAILS.values()][0])"); await pg.wait_for_timeout(600)
                await pg.screenshot(path=os.path.join(OUT, f'{tag}_dlg.png'))
                for k in await pg.evaluate("[...PDV.MAILS.values()][0].atts.filter(a => a.mode === 'prev').map(a => a.i)"):
                    await pg.check(f'#ma{k}')
                await pg.click('#dlg .dlg-btns .pri')
                for _ in range(240):
                    await pg.wait_for_timeout(500)
                    if not await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)"): break
                await pg.wait_for_timeout(1500)
                st = await pg.evaluate(STATE); J({'after': st, 'errors': errs[:12]})
                for P in range(2, len(st['panes']) + 1):
                    await pg.evaluate(f"document.querySelector('#fstrip .fs-c[data-ps=\"{P-1}\"]')?.click()"); await pg.wait_for_timeout(1500)
                    await pg.screenshot(path=os.path.join(OUT, f'{tag}_p{P}.png'))
            await pg.close()
        await b.close()

asyncio.run(main([a for a in sys.argv[1:] if not a.startswith('--')] or ['구형_EUC-KR_헤더.eml']))
