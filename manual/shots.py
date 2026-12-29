"""Takes the screenshots for the user manual from the real app build and records where the numbered callouts go.
Run after a UI change:  python3 manual/shots.py   (needs dist/local built first)
Writes manual/img/*.webp and manual/shots.json.  The manual text itself is in manual/manual.html."""
import asyncio, json, os, io
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'dist/local/PDF 듀얼뷰어.html').replace(' ', '%20')
T = os.path.join(ROOT, 't/folder/')
OUT = os.path.join(ROOT, 'manual/img'); os.makedirs(OUT, exist_ok=True)
W, H, DSF = 1920, 1000, 2
SHOTS = {}

def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DSF, locale='ko-KR')
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1;localStorage.setItem('pdv.pmode','true')}")   # the manual shows the patent-mode tool band
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))

        async def R(sel):
            return await pg.evaluate("s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}}", sel)

        async def shot(name, clip, marks=(), maxw=1600):
            """clip: {x,y,w,h} in CSS px. marks: (n, rect, where) where = 'below' (badge under the picture, x at the element centre) or 'c'/'l'/'r'/'t' (badge on the picture)."""
            clip = {k: round(v) for k, v in clip.items()}
            clip['w'] = min(clip['w'], W - clip['x']); clip['h'] = min(clip['h'], H - clip['y'])
            png = await pg.screenshot(clip={'x': clip['x'], 'y': clip['y'], 'width': clip['w'], 'height': clip['h']})
            im = Image.open(io.BytesIO(png)).convert('RGB')
            if im.width > maxw: im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
            im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=84, method=6)
            ms = []
            for n, r, where in marks:
                if not r: continue
                cx, cy = r['x'] + r['w'] / 2, r['y'] + r['h'] / 2
                x = {'l': r['x'], 'r': r['x'] + r['w']}.get(where, cx); y = r['y'] if where == 't' else cy
                ms.append({'n': n, 'x': round((x - clip['x']) / clip['w'] * 100, 2), 'y': round((y - clip['y']) / clip['h'] * 100, 2), 'below': where == 'below'})
            SHOTS[name] = {'w': im.width, 'h': im.height, 'cw': clip['w'], 'marks': ms}
            J({'shot': name, 'size': [im.width, im.height], 'marks': len(ms)})

        async def sel_text(pane, page, start, end_frac=1.0, chars=None):
            box = await pg.evaluate("""([pane,page,start])=>{const s=[...document.querySelectorAll(`section.pane:nth-of-type(${pane}) .page[data-i="${page}"] .textLayer span`)].find(x=>x.textContent.includes(start)); if(!s) return null;
              const t=s.textContent, i=t.indexOf(start), r=document.createRange(); r.setStart(s.firstChild,i); r.setEnd(s.firstChild,i+start.length); const q=r.getBoundingClientRect(); return [q.left,q.top,q.width,q.height]}""", [pane, page, start])
            if not box: J({'missing': start}); return
            x, y, w, h = box
            await pg.mouse.move(x + 1, y + h / 2); await pg.mouse.down(); await pg.mouse.move(x + w * end_frac - 1, y + h / 2, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(250)

        await pg.goto(URL); await pg.wait_for_timeout(3000)
        await pg.add_style_tag(content='#toast{display:none!important} *{caret-color:transparent!important}')

        # --- documents: 예시A / 예시B (samples) + two Korean claim sets in panes 3-4
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(300)
        await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(400)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(3) .b-pick2')
        await (await fc.value).set_files([T + '청구항_보정후.pdf', T + '한글_청구항.pdf']); await pg.wait_for_timeout(3000)
        # marks on 예시B to pair with 예시A's 1 and 2
        await sel_text(2, 0, 'The clamp includes a hook that engages a notch on the opposite hinge plate.')
        await pg.wait_for_timeout(200)
        await pg.click('#selpop .sw[data-c="1"]'); await pg.wait_for_timeout(200)
        hb = await pg.evaluate("(()=>{const e=[...document.querySelectorAll('section.pane:nth-of-type(2) .hb.hl')].pop().getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})()")
        await pg.mouse.click(*hb); await pg.wait_for_timeout(200)
        await pg.fill('#hlpop .lbl', '1'); await pg.fill('#hlpop .memo', '후크는 수동으로 돌려야 함 — 스프링 없음'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await sel_text(2, 0, 'The hinge plates rotate about a common pivot.')
        await pg.click('#selpop .sw[data-c="0"]'); await pg.wait_for_timeout(200)
        hb = await pg.evaluate("(()=>{const e=[...document.querySelectorAll('section.pane:nth-of-type(2) .hb.hl')].pop().getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})()")
        await pg.mouse.click(*hb); await pg.wait_for_timeout(200)
        await pg.fill('#hlpop .lbl', '2'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await sel_text(1, 0, 'compression spring 50')
        await pg.click('#selpop [data-k="ul"]'); await pg.click('#selpop .sw[data-c="2"]'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Escape')

        # --- top bar (two halves) with numbered items
        tb = await R('header.top') or await R('.top')
        items = ['#b-folder', '.seg[aria-label="화면 배치"]', '#pcount', '#b-sides', '#b-sync', '#swatches', '#kinds', '#b-mtext', '#b-marea', '#b-undo', '#b-compare', '#b-terms', '#b-table', '#b-tabs', '#b-sharp', '#b-night', '#b-help']
        rects = [await R(s) for s in items]
        split = (rects[7]['x'] - 6)
        await shot('topbar1', {'x': 0, 'y': tb['y'], 'w': split, 'h': tb['h']}, [(k + 1, r, 'below') for k, r in enumerate(rects[:7])])
        await shot('topbar2', {'x': split, 'y': tb['y'], 'w': W - split, 'h': tb['h']}, [(k + 8, r, 'below') for k, r in enumerate(rects[7:])])

        # --- overview in the default layout (본원 고정 + 바꿔 보기)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(1500)
        await pg.evaluate("PDV.panes[0].go(0); PDV.panes[1].go(0)"); await pg.wait_for_timeout(500)
        pane1, pane2, strip = await R('section.pane:nth-of-type(1)'), None, await R('#fstrip')
        pane2 = await pg.evaluate("(()=>{const r=PDV.S.fpane.el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()")
        side1 = await R('section.pane:nth-of-type(1) .side')
        head1 = await R('section.pane:nth-of-type(1) .pbar')
        view1 = await R('section.pane:nth-of-type(1) .view')
        await shot('overview', {'x': 0, 'y': 0, 'w': W, 'h': H}, [
            (1, {'x': 200, 'y': tb['y'], 'w': 1, 'h': tb['h']}, 'c'), (2, {**head1, 'w': 60}, 'r'), (3, {**side1, 'h': 200}, 'c'),
            (4, {'x': view1['x'] + view1['w'] / 2, 'y': view1['y'] + 140, 'w': 1, 'h': 1}, 'c'),
            (5, {'x': pane2['x'] + pane2['w'] / 2, 'y': pane2['y'] + 260, 'w': 1, 'h': 1}, 'c'), (6, {**strip, 'y': strip['y'] + 60, 'h': 40}, 'c')], maxw=2000)

        # --- update notice (the bar the Windows app shows when a new version is out)
        await pg.evaluate("PDV.showUpdateBar({latest:'1.7.1', current:'1.7.0', notes:'- 예시'})"); await pg.wait_for_timeout(200)
        ub = await R('#updbar')
        await shot('update', {'x': 0, 'y': 0, 'w': W, 'h': ub['y'] + ub['h'] + 90})
        await pg.evaluate("document.querySelector('#updbar').hidden = true"); await pg.wait_for_timeout(200)

        # --- the strip of other panes
        await shot('strip', {'x': strip['x'] - 300, 'y': strip['y'], 'w': strip['w'] + 300, 'h': 560})

        # --- pane header (pane 1 in the default layout is wide enough to show every button)
        head = await R('section.pane:nth-of-type(1) .pbar')
        hitems = ['.pno', '.b-side', '.fbtn', '.grp.nav', '.grp.zoom', '.b-rot', '.b-find', '.b-save', '.b-print', '.b-more']
        hr = [await R('section.pane:nth-of-type(1) ' + s) for s in hitems]
        right = hr[-1]['x'] + hr[-1]['w'] + 8
        await shot('panehead', {'x': head['x'], 'y': head['y'], 'w': right - head['x'], 'h': head['h']}, [(k + 1, r, 'below') for k, r in enumerate(hr)])

        # --- side panel: highlight list, number/claim chips
        await pg.click('section.pane:nth-of-type(1) .tabs [data-t="hls"]'); await pg.wait_for_timeout(500)
        side = await R('section.pane:nth-of-type(1) .side')
        await shot('hllist', {'x': side['x'], 'y': side['y'], 'w': side['w'] + 520, 'h': 420})
        await pg.click('section.pane:nth-of-type(1) .tabs [data-t="toc"]'); await pg.wait_for_timeout(500)
        await shot('toc', {'x': side['x'], 'y': side['y'], 'w': side['w'] + 520, 'h': 480})
        await pg.click('section.pane:nth-of-type(1) .tabs [data-t="thumbs"]'); await pg.wait_for_timeout(300)

        # --- selection popup and highlight popup
        await sel_text(1, 0, 'a second hinge plate 20 rotatable about a pivot')
        sp = await R('#selpop')
        await shot('selpop', {'x': sp['x'] - 330, 'y': sp['y'] - 110, 'w': sp['w'] + 360, 'h': sp['h'] + 130})
        await pg.keyboard.press('Escape'); await pg.mouse.click(5, 300); await pg.wait_for_timeout(200)
        hb = await pg.evaluate("(()=>{const e=document.querySelector('section.pane:nth-of-type(1) .page[data-i=\"0\"] .hb.hl').getBoundingClientRect();return [e.left+e.width*0.6,e.top+e.height/2]})()")
        await pg.mouse.click(*hb); await pg.wait_for_timeout(300)
        hp = await R('#hlpop')
        await shot('hlpop', {'x': hp['x'] - 40, 'y': hp['y'] - 70, 'w': hp['w'] + 80, 'h': hp['h'] + 90}, [
            (1, await R('#hlpop .swr'), 'l'), (2, await R('#hlpop .lbl'), 'l'), (3, await R('#hlpop .memo'), 'l'), (4, await R('#hlpop [data-a=del]'), 'l')])
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # --- search across panes
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('hinge plate'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
        await shot('search', {'x': 0, 'y': 44, 'w': W, 'h': 520})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # --- drag to reorder (mid-drag), side by side
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(800)
        g = await R('section.pane:nth-of-type(3) .pno'); r0 = await R('section.pane:nth-of-type(1)')
        await pg.mouse.move(g['x'] + 5, g['y'] + 5); await pg.mouse.down(); await pg.mouse.move(g['x'] - 20, g['y'] + 8, steps=3)
        await pg.mouse.move(r0['x'] + 120, r0['y'] + 300, steps=12); await pg.wait_for_timeout(250)
        await shot('dragpane', {'x': 0, 'y': 44, 'w': W, 'h': 420})
        await pg.keyboard.press('Escape'); await pg.mouse.up(); await pg.wait_for_timeout(300)

        # --- terms
        await pg.click('#b-terms'); await pg.wait_for_timeout(300)
        for term in ['hinge plate', 'latch pin', 'notch']:
            await pg.fill('#termpanel .tp-in', term); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(800)
        await shot('terms', {'x': 0, 'y': 44, 'w': W, 'h': 600})
        await pg.click('#termpanel [data-tp=close]'); await pg.wait_for_timeout(200)
        await pg.evaluate("PDV.S.termsOn=false"); await pg.evaluate("document.querySelector('#termpanel .tp-on').click()")
        await pg.wait_for_timeout(300)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(800)

        # --- comparison table
        await pg.click('#b-table'); await pg.wait_for_timeout(1500)
        d = await R('#dlg')
        await shot('table', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # --- print dialog
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Control+p'); await pg.wait_for_timeout(400)
        d = await R('#dlg')
        await shot('print', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # --- merge dialog
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=merge]'); await pg.wait_for_timeout(400)
        d = await R('#dlg')
        await shot('merge', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # --- compare: claims before/after amendment in panes 3 and 4
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(600)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(4) .b-more'); await pg.click('section.pane:nth-of-type(4) [data-m=newtab]')
        await (await fc.value).set_files([T + '청구항_보정전.pdf']); await pg.wait_for_timeout(2500)
        await pg.evaluate("PDV.movePane(PDV.panes[3], 0)"); await pg.wait_for_timeout(500)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(1200)
        J({'cmpPanes': await pg.evaluate("PDV.panes.map(P=>P.t&&P.t.name)")})
        await pg.click('#b-compare'); await pg.wait_for_timeout(300)
        await pg.select_option('#ca', index=1) if False else None
        names = await pg.evaluate("[...document.querySelectorAll('#ca option')].map(o=>o.textContent)")
        J({'ca': names})
        ia = next(k for k, n in enumerate(names) if '보정전' in n); ib = next(k for k, n in enumerate(names) if '보정후' in n)
        await pg.select_option('#ca', index=ia); await pg.select_option('#cb', index=ib)
        d = await R('#dlg')
        await shot('comparedlg', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(2500)
        await shot('compare', {'x': 0, 'y': 0, 'w': W, 'h': 620})
        await pg.evaluate("PDV.endCompare()"); await pg.wait_for_timeout(300)

        # --- OCR on a scanned page
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=newtab]')
        await (await fc.value).set_files([T + '스캔_청구항.pdf']); await pg.wait_for_timeout(2500)
        await shot('scannotice', {'x': 0, 'y': 44, 'w': W // 2, 'h': 300})
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=ocr]'); await pg.wait_for_timeout(400)
        d = await R('#dlg')
        await shot('ocr', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # --- 스캔 문서 선명하게: a gazette-style scan at 100 % screen scaling, option off vs on (side by side)
        c1 = await b.new_context(viewport={'width': 1694, 'height': 1000}, device_scale_factor=1, locale='ko-KR')
        await c1.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        p1 = await c1.new_page(); await p1.goto(URL); await p1.wait_for_timeout(2500)
        await p1.click('section.pane >> nth=1 >> .b-more'); await p1.click('section.pane >> nth=1 >> [data-m=newtab]')
        await p1.set_input_files('#fileIn', [os.path.join(ROOT, 't/scan/공보스캔_컬러.pdf')]); await p1.wait_for_timeout(3000)
        r = await p1.evaluate("(()=>{const r=PDV.panes[1].t.pages[0].el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width}})()")
        cl = {'x': round(r['x'] + 20), 'y': round(r['y'] + 20), 'width': 400, 'height': 300}
        on = Image.open(io.BytesIO(await p1.screenshot(clip=cl))).convert('RGB')
        await p1.keyboard.press('d'); await p1.wait_for_timeout(1500)
        off = Image.open(io.BytesIO(await p1.screenshot(clip=cl))).convert('RGB')
        await c1.close()
        from PIL import ImageDraw, ImageFont
        f = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 30)
        im = Image.new('RGB', (2 * 800 + 24, 600 + 52), (238, 240, 244)); d = ImageDraw.Draw(im)
        for k, (x, lab, col) in enumerate([(off, '끔', (110, 116, 128)), (on, '켬', (232, 62, 140))]):
            im.paste(x.resize((800, 600), Image.NEAREST), (k * 824, 52)); d.text((k * 824 + 8, 6), lab, font=f, fill=col)
        im.save(os.path.join(OUT, 'sharp.webp'), 'WEBP', quality=88, method=6)
        SHOTS['sharp'] = {'w': im.width, 'h': im.height, 'cw': 824, 'marks': []}
        J({'shot': 'sharp', 'size': [im.width, im.height]})

        # --- phone (iPhone-sized, web app build behaviour): one-row top band, panes stacked, install hint bar
        c2 = await b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR',
            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')
        await c2.add_init_script("window.showOpenFilePicker=undefined; delete window.showDirectoryPicker; localStorage.clear(); window.PDV_WEB=true")
        p2 = await c2.new_page(); await p2.goto(URL); await p2.wait_for_timeout(6000)
        await p2.screenshot(path=os.path.join(OUT, '_phone.png')); await c2.close()
        Image.open(os.path.join(OUT, '_phone.png')).convert('RGB').save(os.path.join(OUT, 'phone.webp'), 'WEBP', quality=86, method=6); os.remove(os.path.join(OUT, '_phone.png'))
        SHOTS['phone'] = {'w': 780, 'h': 1560, 'cw': 390, 'marks': []}
        J({'shot': 'phone'})

        # --- tab close / restore panel
        await pg.evaluate("void PDV.closeTabs([PDV.panes[1].t])"); await pg.wait_for_timeout(500)
        if await pg.is_visible('#dlg'): await pg.click('#dlg .btn.pri')
        await pg.wait_for_timeout(600)
        await pg.click('#b-tabs'); await pg.wait_for_timeout(400)
        tp = await R('#tabpanel')
        await shot('tabpanel', {'x': tp['x'] - 10, 'y': tp['y'] - 50, 'w': tp['w'] + 20, 'h': tp['h'] + 60})
        await pg.keyboard.press('Escape')

        # --- empty pane
        await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(500)
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(800)
        e = await pg.evaluate("(()=>{const r=PDV.panes[PDV.panes.length-1].el.querySelector('.drop').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()")
        await shot('empty', {'x': e['x'] - 40, 'y': e['y'] - 30, 'w': e['w'] + 80, 'h': e['h'] + 60})

        # --- mail (.eml): body in pane 1, PDF·picture attachments as cards, then a hwpx preview and the attachment list
        c3 = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DSF, locale='ko-KR')
        await c3.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; localStorage.setItem('pdv.seen','true'); localStorage.setItem('pdv.pmode','true')")
        p3 = await c3.new_page(); p3.on('pageerror', lambda e: errs.append('PE mail ' + str(e)))
        await p3.goto(URL); await p3.wait_for_timeout(2500)
        await p3.add_style_tag(content='#toast{display:none!important}')
        async with p3.expect_file_chooser() as fc:
            await p3.click('section.pane:nth-of-type(1) .b-pick2')
        await (await fc.value).set_files(os.path.join(ROOT, 't/mail/견적요청_첨부여러개.eml'))
        async def idle(pgx):
            for _ in range(120):
                await pgx.wait_for_timeout(400)
                if not await pgx.evaluate("PDV.panes.some(P => !P.loadEl.hidden)"): break
            await pgx.wait_for_timeout(1200)
        await idle(p3)
        await p3.evaluate("(() => { const M = [...PDV.MAILS.values()][0]; return PDV.openAtts(M, M.atts.filter(a => /hwpx$/.test(a.name))); })()"); await idle(p3)
        await p3.evaluate("(() => { const P = PDV.panes.find(q => q.t?.entry?.kind === 'hwp'); document.querySelector(`#fstrip .fs-c[data-ps=\"${P.i}\"]`).click(); })()"); await p3.wait_for_timeout(1500)
        await p3.evaluate("document.querySelector('#fstrip .fs-prev')?.scrollIntoView({ block: 'end' })"); await p3.wait_for_timeout(400)
        async def R3(sel): return await p3.evaluate("s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}}", sel)
        pg_keep = pg; pg = p3
        top = (await R3('section.pane'))['y']
        await shot('mail', {'x': 0, 'y': top, 'w': W, 'h': H - top}, [(1, await R3('section.pane:nth-of-type(1) .notice [data-n=matt]'), 'l'), (2, await R3('#fstrip .fs-c[data-ps="1"] .fs-kind'), 'r'), (3, await R3('#fstrip .fs-prev'), 'r')])
        await p3.click('section.pane:nth-of-type(1) .notice [data-n=matt]'); await p3.wait_for_timeout(500)
        d = await R3('#dlg')
        await shot('mailatt', {'x': d['x'] - 10, 'y': d['y'] - 10, 'w': d['w'] + 20, 'h': d['h'] + 20})
        await p3.keyboard.press('Escape'); pg = pg_keep; await c3.close()

        # --- 명세서 도면 나눠 보기: spec on the left, drawings-only copy with numeral name tags on the right (특허 업무 모드 → automatic)
        spec = os.path.join(ROOT, 't/spec/명세서_자체.pdf')
        if not os.path.exists(spec): import subprocess; subprocess.run(['python3', os.path.join(ROOT, 't/spec/mk.py')], check=True)
        c4 = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DSF, locale='ko-KR')
        await c4.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; localStorage.setItem('pdv.seen','true'); localStorage.setItem('pdv.pmode','true')")
        p4 = await c4.new_page(); p4.on('pageerror', lambda e: errs.append('PE spec ' + str(e)))
        await p4.goto(URL); await p4.wait_for_timeout(2500)
        await p4.add_style_tag(content='#toast{display:none!important}')
        async with p4.expect_file_chooser() as fc:
            await p4.click('section.pane:nth-of-type(1) .b-pick2')
        await (await fc.value).set_files(spec)
        for _ in range(300):
            await p4.wait_for_timeout(400)
            if await p4.evaluate("PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)"): break
        await p4.wait_for_timeout(1200)
        async def R4(sel): return await p4.evaluate("s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}}", sel)
        pg_keep = pg; pg = p4
        top = (await R4('section.pane'))['y']
        await shot('specsplit', {'x': 0, 'y': top, 'w': W, 'h': H - top}, [(1, await R4('section.pane:nth-of-type(2) .notice [data-n=sp-list]'), 'c'), (2, await R4('section.pane:nth-of-type(2) .nleg .nl-h'), 'l'), (3, await R4('section.pane:nth-of-type(2) .notice .nmode'), 'c')])
        pg = pg_keep; await c4.close()

        # shortcuts shown in the app's help
        await pg.click('#b-help'); await pg.wait_for_timeout(300)
        SHOTS['_keys'] = await pg.evaluate("[...document.querySelectorAll('#dlg table.keys tr')].map(r=>[r.cells[0].innerText,r.cells[1].innerText])")
        await pg.keyboard.press('Escape')
        J({'errors': errs})
        await b.close()
    with open(os.path.join(ROOT, 'manual/shots.json'), 'w') as f: json.dump(SHOTS, f, ensure_ascii=False, indent=1)

asyncio.run(main())
