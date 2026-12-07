import asyncio, json, base64
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
B = {n: base64.b64encode(open(F + n, 'rb').read()).decode() for n in ['청구항_보정전.pdf', '청구항_보정후.pdf', '한글_청구항.pdf', '스캔_청구항.pdf']}
B['big.pdf'] = base64.b64encode(open('/home/claude/pdfapp/t/big.pdf', 'rb').read()).decode()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1760, 'height': 1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.evaluate("window.__B = " + json.dumps(B))
        names = lambda: pg.evaluate("PDV.panes.map(P=>(P===PDV.S.fpane?'>':'')+P.tabs.map(t=>t.name.replace('.pdf','')).join('+'))")
        async def drop(files, where, hover_only=False, shot=None):
            """where: ('gap', k) = above card k (0-based) / ('mid', k) = middle of card k / ('add',) = the add box"""
            y = await pg.evaluate("""([w,k])=>{const cs=[...document.querySelectorAll('#fstrip .fs-c')];
               if(w==='add'){const a=document.querySelector('#fstrip .fs-add');a.scrollIntoView({block:'nearest'});const r=a.getBoundingClientRect();return r.top+r.height/2}
               cs[k].scrollIntoView({block:'nearest'}); const r=cs[k].getBoundingClientRect(); return w==='mid'? r.top+r.height/2 : r.top+5}""", [where[0], where[1] if len(where) > 1 else 0])
            x = await pg.evaluate("(()=>{const r=document.querySelector('#fstrip').getBoundingClientRect();return r.left+r.width/2})()")
            res = await pg.evaluate("""async ([files,x,y,hover])=>{
               const dt=new DataTransfer(); for(const n of files){const s=atob(__B[n]);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);dt.items.add(new File([u],n,{type:'application/pdf'}));}
               const el=document.elementFromPoint(x,y), o={bubbles:true,cancelable:true,clientX:x,clientY:y,dataTransfer:dt};
               el.dispatchEvent(new DragEvent('dragenter',o)); el.dispatchEvent(new DragEvent('dragover',o));
               const st={mark:!document.querySelector('#dmark').hidden, card:[...document.querySelectorAll('#fstrip .fs-c.dtgt')].map(c=>c.dataset.ps), stripHi:document.querySelector('#fstrip').classList.contains('fdrag')};
               if(!hover) el.dispatchEvent(new DragEvent('drop',o)); return st}""", [files, x, y, hover_only])
            if shot: await pg.screenshot(path=shot)
            await pg.wait_for_timeout(2500)
            return res
        J({'start': await names(), 'strip': await pg.evaluate("[!document.querySelector('#fstrip').hidden, [...document.querySelectorAll('#fstrip .fs-c, #fstrip .fs-add')].map(e=>e.className)]")})
        # 1) onto the add box -> new pane 3
        r = await drop(['청구항_보정전.pdf'], ('add',))
        J({'addBox': r, 'after': await names()})
        # 2) two files above card 3 (pane 3) -> new panes 3 and 4, old pane 3 becomes 5
        r = await drop(['청구항_보정후.pdf', '한글_청구항.pdf'], ('gap', 1), shot='t/s3a.png')
        J({'gapTwo': r, 'after': await names()})
        # 3) middle of card for pane 2 -> tab in pane 2
        r = await drop(['스캔_청구항.pdf'], ('mid', 0))
        J({'midTab': r, 'after': await names()})
        # 4) fill up to 6 panes, then drop in a gap -> opens as a tab (no 7th pane)
        r = await drop(['big.pdf'], ('add',))
        J({'sixth': await names(), 'addBoxNow': await pg.evaluate("document.querySelector('#fstrip .fs-add').className")})
        r = await drop(['청구항_보정전.pdf'], ('gap', 2))
        J({'whenFull': r, 'after': await names(), 'n': await pg.evaluate('PDV.panes.length')})
        # 5) hover only, then leave: highlight cleared
        await drop(['청구항_보정전.pdf'], ('gap', 0), hover_only=True)
        await pg.evaluate("(()=>{const st=document.querySelector('#fstrip');st.dispatchEvent(new DragEvent('dragleave',{bubbles:true,relatedTarget:document.body}))})()")
        J({'leaveClears': await pg.evaluate("[document.querySelector('#fstrip').classList.contains('fdrag'), !document.querySelector('#dmark').hidden]")})
        J({'errors': errs})
        await b.close()
asyncio.run(main())
