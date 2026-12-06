import asyncio, json, os
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read','clipboard-write'])
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined;")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        # compare-list location labels on claims docs (open as tabs)
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=newtab]'); await pg.set_input_files('#fileIn', F+'청구항_보정전.pdf'); await pg.wait_for_timeout(1500)
        await pg.click('section.pane:nth-of-type(2) .b-more'); await pg.click('section.pane:nth-of-type(2) [data-m=newtab]'); await pg.set_input_files('#fileIn', F+'청구항_보정후.pdf'); await pg.wait_for_timeout(1500)
        await pg.evaluate("PDV.runCompare('claims')"); await pg.wait_for_timeout(1200)
        await pg.click('#cmpbar [data-c=list]'); await pg.wait_for_timeout(500)
        J({'places': await pg.eval_on_selector_all('#dlg .clist tbody td:nth-child(2)', 'e=>e.map(x=>x.textContent)')})
        await pg.click('#dlg .dlg-btns button:first-child'); await pg.click('#cmpbar [data-c=end]')
        # switch back to sample tabs
        await pg.click('section.pane:nth-of-type(1) .tabbar [data-tab]:first-child'); await pg.click('section.pane:nth-of-type(2) .tabbar [data-tab]:first-child'); await pg.wait_for_timeout(600)
        J({'tabsA': await pg.eval_on_selector_all('section.pane:nth-of-type(1) .tb1', 'e=>e.map(x=>x.textContent+(x.classList.contains("on")?"*":""))'), 'curA': await pg.inner_text('section.pane:nth-of-type(1) .fname')})
        # table: label a B highlight "1" to pair with A label 1
        x,y,w,h = await pg.evaluate('''() => { const s=[...document.querySelectorAll('section.pane:nth-of-type(2) .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0012]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w*0.95, y+h/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(200)
        await pg.click('#selpop .sw[data-c="0"]'); await pg.wait_for_timeout(200)
        hb = await pg.evaluate("(()=>{const r=document.querySelector('section.pane:nth-of-type(2) .page[data-i=\"0\"] .hb').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        await pg.mouse.click(hb[0], hb[1]); await pg.wait_for_timeout(200)
        await pg.fill('#hlpop .lbl', '1'); await pg.fill('#hlpop .memo', '수동 후크 — 스프링 없음'); await pg.keyboard.press('Escape')
        await pg.evaluate("PDV.addTerm('notch')"); await pg.wait_for_timeout(800)
        rows = await pg.evaluate("PDV.tableRows(0,{lab:true,term:true,unl:false}).then(r=>r.rows.map(x=>[x.key, ...x.cells.map(c=>c.join(' || ').slice(0,60)), x.note]))")
        J({'rows': rows})
        await pg.click('#b-table'); await pg.wait_for_timeout(1200); await pg.screenshot(path='t/f4a.png')
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(400)
        clip = await pg.evaluate("navigator.clipboard.read().then(async items=>{const out={}; for (const it of items) for (const t of it.types) out[t]=(await (await it.getType(t)).text()).slice(0,160); return out;})")
        J({'clip': clip})
        await pg.click('#b-table'); await pg.wait_for_timeout(1000)
        async with pg.expect_download() as dl:
            await pg.click('#dlg .dlg-btns button:nth-child(2)')
        d = await dl.value; await d.save_as('t/table.xlsx'); J({'xlsx': d.suggested_filename})
        # extract pages 1-2 of A via thumbnails ctrl-click
        await pg.click('section.pane:nth-of-type(1) .tabs [data-t=thumbs]')
        await pg.click('section.pane:nth-of-type(1) .th[data-i="0"]', modifiers=['Control']); await pg.click('section.pane:nth-of-type(1) .th[data-i="2"]', modifiers=['Control']); await pg.wait_for_timeout(200)
        J({'thbar': await pg.inner_text('section.pane:nth-of-type(1) .thbar')})
        await pg.click('section.pane:nth-of-type(1) .thbar [data-ta=extract]'); await pg.wait_for_timeout(300)
        J({'extractInput': await pg.input_value('#dlg .dlg-in')})
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(2000)
        J({'extracted': await pg.evaluate("[PDV.panes[0].t.name, PDV.panes[0].t.pages.length, PDV.panes[0].t.hls.length, PDV.panes[0].t.dirty]")})
        # merge all open docs
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=merge]'); await pg.wait_for_timeout(300)
        J({'mergeList': await pg.eval_on_selector_all('#dlg .mrow', 'e=>e.map(x=>x.innerText.replace(/\\n/g," "))')})
        await pg.screenshot(path='t/f4b.png')
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(3000)
        J({'merged': await pg.evaluate("[PDV.panes[0].t.name, PDV.panes[0].t.pages.length, PDV.panes[0].t.hls.length]")})
        async with pg.expect_download() as dl:
            await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Control+s')
        d = await dl.value; await d.save_as('t/merged.pdf'); J({'mergedSaved': d.suggested_filename, 'dirty': await pg.evaluate('PDV.panes[0].t.dirty')})
        await pg.screenshot(path='t/f4c.png')
        # close tab
        n0 = await pg.evaluate("PDV.panes[0].tabs.length"); await pg.click('section.pane:nth-of-type(1) .tb1.on [data-x]'); await pg.wait_for_timeout(400)
        J({'closeTab': [n0, await pg.evaluate("PDV.panes[0].tabs.length")]})
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
