import asyncio, json, os
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        pg = await ctx.new_page()
        errs=[]
        pg.on('console', lambda m: m.type in ('error','warning') and errs.append(m.text[:200]))
        pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        hc = lambda: pg.evaluate("[document.querySelector('#pA .hcount').textContent, document.querySelector('#pB .hcount').textContent]")
        # 1 text selection -> popover -> color
        box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0001]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        x,y,w,h = box
        await pg.mouse.move(x+3, y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w*0.6, y+h/2, steps=8); await pg.mouse.up()
        await pg.wait_for_timeout(200)
        J({'selpop_visible': await pg.is_visible('#selpop'), 'sel': await pg.evaluate('getSelection().toString()')})
        await pg.click('#selpop .sw[data-c="2"]'); await pg.wait_for_timeout(200)
        J({'after_color': await hc(), 'last': await pg.evaluate("(h=>({t:h.text,rects:h.rects.length,rgb:h.rgb}))(PDV.panes[0].hls.at(-1))")})
        # 2 highlighter mode
        await pg.keyboard.press('h')
        box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0004]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        x,y,w,h = box
        await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+200, y+h*2.5, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(250)
        J({'h_mode': await hc(), 'last': await pg.evaluate("(h=>({t:h.text,rects:h.rects.length}))(PDV.panes[0].hls.at(-1))")})
        await pg.keyboard.press('h')
        # 3 area mode
        await pg.keyboard.press('a')
        pr = await pg.evaluate("(()=>{const r=document.querySelector('#pA .page[data-i=\"0\"]').getBoundingClientRect();return [r.left,r.top]})()")
        await pg.mouse.move(pr[0]+60, pr[1]+520); await pg.mouse.down(); await pg.mouse.move(pr[0]+400, pr[1]+560, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
        J({'area': await hc(), 'last': await pg.evaluate("(h=>({t:h.text,area:h.area}))(PDV.panes[0].hls.at(-1))")})
        await pg.keyboard.press('a')
        await pg.screenshot(path='t/s2.png')
        # 4 click existing highlight -> popover, memo, recolor
        hb = await pg.evaluate("(()=>{const r=document.querySelector('#pA .page[data-i=\"0\"] .hb').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        await pg.mouse.click(hb[0], hb[1]); await pg.wait_for_timeout(200)
        J({'hlpop': await pg.is_visible('#hlpop'), 'ptxt': await pg.inner_text('#hlpop .ptxt')})
        await pg.fill('#hlpop .memo', '메모 테스트: 대비 필요'); await pg.click('#hlpop .sw[data-c="3"]'); await pg.wait_for_timeout(150)
        J({'cur': await pg.evaluate("(c=>({note:c.h.note,rgb:c.h.rgb,mod:c.h.mod,ref:c.h.ref}))(PDV.S.hlCur)"), 'dirty': await pg.evaluate("PDV.panes[0].dirty")})
        await pg.keyboard.press('Escape')
        # 5 undo / redo
        n0 = (await hc())[0]
        await pg.click('#pA .view'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(100)
        await pg.keyboard.press('Control+z'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(100)
        n1 = (await hc())[0]
        await pg.keyboard.press('Control+y'); await pg.keyboard.press('Control+y'); await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(100)
        J({'undo': [n0, n1, (await hc())[0]]})
        # 6 search in B
        await pg.click('#pB .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('notch'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(700)
        J({'search': await pg.inner_text('#pB .scount'), 'marks': await pg.evaluate("document.querySelectorAll('#pB .qm').length")})
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        J({'search2': await pg.inner_text('#pB .scount'), 'curpage': await pg.evaluate('PDV.panes[1].cur')})
        await pg.screenshot(path='t/s3.png')
        await pg.keyboard.press('Escape')
        # 7 sync scroll
        await pg.evaluate("PDV.panes[0].view.scrollTop=0; PDV.panes[1].view.scrollTop=0")
        await pg.wait_for_timeout(200)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(100)
        await pg.evaluate("PDV.panes[0].view.scrollTop=700"); await pg.wait_for_timeout(300)
        J({'sync': await pg.evaluate("[PDV.S.sync, PDV.panes[0].view.scrollTop, PDV.panes[1].view.scrollTop, PDV.panes[0].getPos(), PDV.panes[1].getPos()]")})
        await pg.keyboard.press('s')
        # 8 build -> reopen in B
        r = await pg.evaluate('''async () => { const P=PDV.panes[0]; const b=await P.build(); const n=P.hls.length; await PDV.panes[1].open({name:'saved_test.pdf', bytes:b.out, sample:true}); const Q=PDV.panes[1]; return {n, made:b.made.length, reopened:Q.hls.length, notes:Q.hls.map(h=>h.note).filter(Boolean), refs:Q.hls.map(h=>h.ref), size:b.out.length, enc:Q.encrypted, noImport:Q.noImport}; }''')
        J({'reopen': r})
        await pg.wait_for_timeout(1500)
        J({'textsB': await pg.evaluate("PDV.panes[1].hls.map(h=>h.text.slice(0,40))")})
        await pg.screenshot(path='t/s4.png')
        # 9 download save path (no picker)
        await pg.evaluate("window.showSaveFilePicker = undefined")
        async with pg.expect_download() as dl:
            await pg.click('#pA .view'); await pg.keyboard.press('Control+s')
        d = await dl.value; await d.save_as('t/downloaded.pdf')
        J({'downloaded': d.suggested_filename, 'size': os.path.getsize('t/downloaded.pdf'), 'dirtyAfter': await pg.evaluate('PDV.panes[0].dirty')})
        # 10 zoom & rotate
        await pg.click('#pA .b-zin'); await pg.click('#pA .b-zin'); await pg.wait_for_timeout(600)
        await pg.click('#pA .b-rot'); await pg.wait_for_timeout(900)
        J({'zoom': await pg.evaluate("[PDV.panes[0].scale, PDV.panes[0].fit, PDV.panes[0].rot, document.querySelector('#pA .zsel').value]")})
        await pg.screenshot(path='t/s5.png')
        print('ERRORS', errs[:12])
        await b.close()
asyncio.run(main())
