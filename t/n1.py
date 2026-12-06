import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1800,'height':1000}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read','clipboard-write'])
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined;")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        st = lambda: pg.evaluate("[PDV.panes.length, PDV.panes.map(p=>p.t&&p.t.doc?p.t.name:'-'), document.querySelector('#pcount .pcn').textContent, document.querySelector('#panes').className, document.querySelector('#panes').style.gridTemplateColumns]")
        J({'start': await st()})
        # open 3 files at once into pane 1 -> pane1 gets tab, rest auto-expand
        await pg.click('.pane:nth-child(1) .b-more'); await pg.click('.pane:nth-child(1) [data-m=newtab]')
        await pg.set_input_files('#fileIn', [F+'청구항_보정전.pdf', F+'청구항_보정후.pdf', F+'한글_청구항.pdf']); await pg.wait_for_timeout(3500)
        J({'afterMulti': await st(), 'pnos': await pg.eval_on_selector_all('.pno', 'e=>e.map(x=>x.textContent)')})
        await pg.screenshot(path='t/n1a.png')
        # + button -> 5 panes, grid layout
        await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(400)
        await pg.click('[data-lay=g]'); await pg.wait_for_timeout(900)
        J({'grid': await st(), 'lastSpan': await pg.evaluate("PDV.panes[4].el.style.gridColumn")})
        await pg.screenshot(path='t/n1b.png')
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(600)
        # splitter drag
        sp = await pg.evaluate("(()=>{const r=document.querySelectorAll('.split')[0].getBoundingClientRect();return [r.left+3,r.top+r.height/2]})()")
        await pg.mouse.move(sp[0], sp[1]); await pg.mouse.down(); await pg.mouse.move(sp[0]+120, sp[1], steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        J({'sizes': await pg.evaluate("PDV.S.sizes.map(v=>+v.toFixed(2))")})
        await pg.dblclick('.split >> nth=0'); await pg.wait_for_timeout(200)
        J({'sizesReset': await pg.evaluate("PDV.S.sizes")})
        # sync across panes
        await pg.evaluate("PDV.panes.forEach(p=>p.doc&&(p.view.scrollTop=0))"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(100)
        await pg.evaluate("PDV.panes[0].view.scrollTop=500"); await pg.wait_for_timeout(400)
        J({'sync': await pg.evaluate("PDV.panes.map(p=>p.doc?Math.round(p.view.scrollTop):null)")})
        await pg.keyboard.press('s')
        # terms counts per pane
        await pg.evaluate("PDV.addTerm('래치 핀'); PDV.addTerm('hinge')"); await pg.wait_for_timeout(1500)
        J({'termRows': await pg.eval_on_selector_all('#termpanel .tr1', 'e=>e.map(x=>x.innerText.replace(/\\n/g," "))')})
        await pg.screenshot(path='t/n1c.png')
        await pg.click('#termpanel [data-tp=close]')
        # compare pane 2 vs pane 3 (보정전 -> 보정후)
        await pg.click('#b-compare'); await pg.wait_for_timeout(300)
        J({'cmpOpts': await pg.eval_on_selector_all('#ca option', 'e=>e.map(x=>x.textContent)')})
        await pg.select_option('#ca', '1'); await pg.select_option('#cb', '2'); await pg.click('#dlg input[value=claims]'); await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(2000)
        J({'cmp': await pg.evaluate("[PDV.S.cmp.Pa.i, PDV.S.cmp.Pb.i, PDV.S.cmp.changes.length, document.querySelector('#cmpbar .cb-t').innerText]")})
        await pg.screenshot(path='t/n1d.png')
        await pg.click('#cmpbar [data-c=end]')
        # labels in several panes -> table with 3 citations
        await pg.evaluate('''(()=>{const P=PDV.panes; const mk=(k,label,txt)=>{const t=P[k].t; t.hls.push({id:'x'+k+label,page:0,rects:[[60,700,300,712]],rgb:[255,225,77],k:'hl',text:txt,note:'',label,ref:null,mod:false}); P[k].redrawAll(t);}; mk(0,'1','본원 구성1'); mk(1,'1','인용1 대응'); mk(2,'1','인용2 대응'); mk(3,'1','인용3 대응'); mk(0,'2','본원 구성2'); mk(3,'2','인용3 구성2'); })()''')
        rows = await pg.evaluate("PDV.tableRows(0,{lab:true,term:false,unl:false}).then(r=>({names:r.names, rows:r.rows.map(x=>[x.key, ...x.cells.map(c=>c.join('|').slice(0,20))])}))")
        J({'table': rows})
        await pg.click('#b-table'); await pg.wait_for_timeout(1500); await pg.screenshot(path='t/n1e.png')
        async with pg.expect_download() as dl:
            await pg.click('#dlg .dlg-btns button:nth-child(2)')
        d = await dl.value; await d.save_as('t/table5.xlsx')
        # remove middle pane (pane 2), check reindex
        await pg.evaluate("PDV.removePane(PDV.panes[1])"); await pg.wait_for_timeout(400)
        if await pg.is_visible('#dlg'): await pg.click('#dlg .btn.pri')
        await pg.wait_for_timeout(800)
        J({'afterRemove': await st(), 'pnos': await pg.eval_on_selector_all('.pno', 'e=>e.map(x=>x.textContent)'), 'splits': await pg.evaluate("document.querySelectorAll('.split').length")})
        # keyboard ] cycles
        await pg.click('.pane:nth-child(1) .view'); await pg.keyboard.press(']'); await pg.keyboard.press(']')
        J({'active': await pg.evaluate("PDV.S.active")})
        # single layout with switcher
        await pg.click('[data-lay="1"]'); await pg.wait_for_timeout(500)
        J({'single': [await pg.is_visible('#pswitch'), await pg.eval_on_selector_all('#pswitch button', 'e=>e.map(x=>x.textContent+(x.getAttribute("aria-pressed")==="true"?"*":""))'), await pg.evaluate("[...document.querySelectorAll('.pane')].filter(e=>e.offsetParent).length")]})
        await pg.click('#pswitch [data-ps="0"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='t/n1f.png')
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
