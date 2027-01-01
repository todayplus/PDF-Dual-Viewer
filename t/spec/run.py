# 되돌리기 단추 + 명세서 도면 나눠 보기 시험 — node build.mjs; python3 t/spec/mk.py; python3 t/spec/run.py → t/out/spec_*.png, 결과 줄
import asyncio, json, os, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
OUT = os.path.join(ROOT, 't', 'out'); os.makedirs(OUT, exist_ok=True)
F = lambda n: os.path.join(HERE, n)
def J(*a): print(json.dumps(a, ensure_ascii=False), flush=True)

STATE = """() => PDV.panes.map(P => ({ i: P.i + 1, tabs: P.tabs.map(t => t.name + (t === P.t ? '*' : '') + (t.dirty ? '●' : '')),
  pages: P.t?.pages.length || 0, notice: P.notice.hidden ? '' : P.notice.innerText.replace(/\\s+/g, ' ').slice(0, 140),
  tags: P.t ? [...P.t.pagesEl.querySelectorAll('.ntag, .nbox')].map(x => x.dataset.c + '=' + x.dataset.name) : [] }))"""
MODE = lambda P, m: f"PDV.panes[{P}].notice.querySelector('[data-n=\"sp-m:{m}\"]').click()"

async def wait(pg, js, s=60):
    for _ in range(s * 4):
        try:
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(250)
    return False

async def fresh(ctx, pmode):
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
    await pg.goto(URL); await wait(pg, '!!window.PDV', 20)
    for _ in range(5):          # the mode is read when the app starts: set it, reload, and check that it took
        await pg.wait_for_timeout(500)
        async with pg.expect_navigation():
            await pg.evaluate(f"localStorage.setItem('pdv.pmode', '{str(pmode).lower()}'); location.reload()")
        await wait(pg, '!!window.PDV', 20); await pg.wait_for_timeout(800)
        if await pg.evaluate("PDV.S.pmode") == pmode: break
    assert await pg.evaluate("PDV.S.pmode") == pmode
    return pg, errs

async def pick(pg, files, pane=1):
    async with pg.expect_file_chooser() as fc:
        await pg.evaluate(f"PDV.panes[{pane - 1}].el.querySelector('.b-pick2, .b-pick').click()")
    await (await fc.value).set_files(files)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showDirectoryPicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1;localStorage.setItem('pdv.seen','true');}")

        # ---- 0) 부호의 설명 해석 (단위 시험) ----
        pg, errs = await fresh(ctx, False)
        cases = {
            'kr colon': '【부호의 설명】\n100: 도어 개폐 장치 110: 하우징\n120 : 구동 모터, 130: 감속기\n140a, 140b: 제1·제2 회전 암 S110: 감지 단계\n【청구범위】 【청구항 1】 하우징 10: 무시',
            'kr range': '부호의 설명\n10: 본체 21~23: 롤러 30a~30c: 핀\n청구범위',
            'kr gazette (등록공보)': '부호의 설명\n[0073] 10:터널 20:차량\n30:물체 110:차량 촬영부\n140:조사영역부\n150;제어부 160:통신부\n270:관리서버\n등록특허 10-1339456\n- 8 -',
            'kr sub-numbers': '【부호의 설명】\n115b : 향기장치\n115b-1 : 카트리지 시스템\n115b-2 : 분사 노즐\n100-1 : 보조 장치\n10-12 : 롤러\n【청구범위】',
            'kr para no + info codes': '【부호의 설명】\n【0097】100 : 도로 유고 검지 및 알림 시스템\n101 : 영상촬영부\n701 : 구동부\ni1 : 촬영이미지정보들\ni3 : 유고 상황임이 판정된 차량의 차량정보\nV : 차량(C)의 속도\n【청구범위】',
            'kr para no on every entry': '【부호의 설명】\n【0131】\n100 : 문서 비교 표시 장치\n【0132】\n110 : 문서 관리부\n【0133】\n120 : 화면 구성부\n【청구범위】',
            'jp': '【符号の説明】\n１０ 本体 ２０ 蓋 ３０ ヒンジ\n【特許請求の範囲】',
            'en list': 'REFERENCE SIGNS LIST\n10 housing\n12 hinge plate\n14 shaft\n16 spring\nCLAIMS\n1. A device',
            'en colon': 'List of Reference Numerals\n10: housing; 12: hinge plate; 14: shaft\nWhat is claimed is:',
        }
        for k, v in cases.items(): J('signList', k, await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", v))
        J('signsFromBody ko', await pg.evaluate("s => Object.fromEntries(PDV.signsFromBody(s))", '상기 회전 암(140)은 하우징(110)에 결합된다. 회전 암(140)은 구동 모터(120)에 연결되는 회전 암(140)이다. 하우징(110) 내부에 구동 모터(120)가 있다. 제1 롤러(31)는 회전한다.'))
        J('signsFromBody en', await pg.evaluate("s => Object.fromEntries(PDV.signsFromBody(s))", 'The hinge plate 12 is mounted on the base frame 20. The hinge plate 12 rotates about the pivot pin 22, and the pivot pin 22 is fixed to the base frame 20. The gap is about 10 mm. In 2019, see FIG. 3 and claim 4.'))
        sl = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['kr colon'])
        assert sl.get('110') == '하우징' and sl.get('120') == '구동 모터' and sl.get('140a') == '제1·제2 회전 암' and sl.get('S110') == '감지 단계' and '10' not in sl, sl
        sr = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['kr range']); assert sr.get('22') == '롤러' and sr.get('30b') == '핀', sr
        se = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['en list']); assert se == {'10': 'housing', '12': 'hinge plate', '14': 'shaft', '16': 'spring'}, se
        sj = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['jp']); assert sj.get('20') == '蓋', sj
        sg = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['kr gazette (등록공보)'])
        assert sg.get('20') == '차량' and sg.get('140') == '조사영역부' and sg.get('150') == '제어부' and sg.get('270') == '관리서버' and sg.get('10') == '터널', sg
        sn = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['kr sub-numbers'])
        assert sn.get('115b') == '향기장치' and sn.get('115b-1') == '카트리지 시스템' and sn.get('115b-2') == '분사 노즐' and sn.get('100-1') == '보조 장치' and sn.get('11') == '롤러' and '1' not in sn, sn
        sk = await pg.evaluate("s => Object.fromEntries(PDV.signList(s))", cases['kr para no + info codes'])
        assert sk.get('100') == '도로 유고 검지 및 알림 시스템' and sk.get('701') == '구동부' and sk.get('i1') == '촬영이미지정보들' and sk.get('V') == '차량(C)의 속도', sk

        # ---- 1) 되돌리기·다시 단추 ----
        await pick(pg, [F('EP_reference.pdf')]); await wait(pg, "PDV.panes[0].t?.doc && PDV.panes[0].loadEl.hidden")
        btn = "() => ['#b-undo', '#b-redo'].map(s => { const b = document.querySelector(s); return (b.disabled ? 'off' : 'on') + ' | ' + b.title; })"
        J('undo buttons (fresh)', await pg.evaluate(btn))
        await pg.click('#b-marea')
        box = await pg.locator('section.pane >> nth=0').locator('.page >> nth=0').bounding_box()
        for k in range(2):
            await pg.mouse.move(box['x'] + 80 + k * 120, box['y'] + 120); await pg.mouse.down(); await pg.mouse.move(box['x'] + 160 + k * 120, box['y'] + 180, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await pg.click('#b-marea')
        n = "PDV.panes[0].t.hls.length"
        J('after 2 area marks', await pg.evaluate(n), await pg.evaluate(btn))
        await pg.click('#b-undo'); await pg.wait_for_timeout(200); a1 = await pg.evaluate(n)
        await pg.click('#b-undo'); await pg.wait_for_timeout(200); a2 = await pg.evaluate(n)
        J('undo ×2', a1, a2, await pg.evaluate(btn))
        await pg.click('#b-redo'); await pg.wait_for_timeout(200); r1 = await pg.evaluate(n)
        J('redo', r1, await pg.evaluate(btn), await pg.evaluate("document.querySelector('#toast')?.innerText || ''"))
        assert (a1, a2, r1) == (1, 0, 1)
        # a note field focused but not changed leaves a no-op step: undo skips it
        await pg.evaluate("(() => { const P = PDV.panes[0]; P.snap('메모 고치기'); })()")
        await pg.click('#b-undo'); await pg.wait_for_timeout(200); J('undo skips no-op', await pg.evaluate(n)); assert await pg.evaluate(n) == 0
        await pg.screenshot(path=os.path.join(OUT, 'spec_undo.png'), clip={'x': 0, 'y': 0, 'width': 1500, 'height': 60})
        # EP: 벡터 도면 → 글자층의 부호로 이름표
        info = await pg.evaluate("(async () => { const t = PDV.panes[0].t; t.specP = null; const I = await PDV.specScan(t); return { body: I.body, draw: I.draw, from: I.from, map: Object.fromEntries(I.map) }; })()")
        J('EP scan', info); assert info['draw'] == [2] and info['map'].get('12') == 'hinge plate'
        await pg.evaluate("PDV.panes[0].el.querySelector('.b-more').click()"); await pg.wait_for_timeout(150)
        await pg.evaluate("PDV.panes[0].el.querySelector('[data-m=spec]').click()")
        await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 30); await pg.wait_for_timeout(500)
        s = await pg.evaluate(STATE); J('EP split', s)
        assert any('EP_reference (도면).pdf*' in x for P in s for x in P['tabs']) and sorted(s[1]['tags']) == sorted(['10=housing', '12=hinge plate', '14=shaft', '16=spring']), s
        await pg.screenshot(path=os.path.join(OUT, 'spec_ep.png'))
        # 색 상자(기본): 부호마다 색 상자 + 오른쪽 범례
        lg = await pg.evaluate("""(() => { const P = PDV.panes[1], L = P.el.querySelector('.nleg'), v = P.view.getBoundingClientRect(), r = L.getBoundingClientRect();
          return { mode: PDV.SPEC.mode, shown: !L.hidden, rightOfView: r.left >= v.right - 1, rows: [...L.querySelectorAll('.nl-row')].map(x => x.innerText.replace(/\\s+/g, ' ')),
            hues: [...new Set([...P.t.pagesEl.querySelectorAll('.nbox')].map(b => b.style.getPropertyValue('--h')))].length, boxes: P.t.pagesEl.querySelectorAll('.nbox').length, tags: P.t.pagesEl.querySelectorAll('.ntag').length }; })()""")
        bx = await pg.evaluate("(() => Object.fromEntries(['14', '16'].map(c => { const b = PDV.panes[1].t.pagesEl.querySelector('.nbox[data-c=\"' + c + '\"]').getBoundingClientRect(); return [c, [+b.width.toFixed(1), +b.height.toFixed(1)]]; })))()")
        J('upright 14 / sideways 16 (vector text turned a quarter): box w,h', bx); assert bx['14'][0] > bx['14'][1] and bx['16'][1] > bx['16'][0], bx
        J('color boxes + key', lg); assert lg['mode'] == 'box' and lg['shown'] and lg['rightOfView'] and lg['boxes'] == 4 and lg['tags'] == 0 and lg['hues'] == 4 and lg['rows'] == ['10 housing', '12 hinge plate', '14 shaft', '16 spring'], lg
        # 범례 줄에 마우스 → 그 부호 상자 강조, 상자에 마우스 → 범례 줄 강조
        await pg.locator('section.pane >> nth=1').locator('.nl-row[data-c="12"]').hover(); await pg.wait_for_timeout(150)
        h1 = await pg.evaluate("[...PDV.panes[1].t.pagesEl.querySelectorAll('.nbox.on')].map(b => b.dataset.c)")
        await pg.locator('section.pane >> nth=1').locator('.nbox[data-c="14"]').hover(); await pg.wait_for_timeout(150)
        h2 = await pg.evaluate("[[...PDV.panes[1].el.querySelectorAll('.nl-row.on')].map(b => b.dataset.c), [...PDV.panes[1].t.pagesEl.querySelectorAll('.nbox.on')].map(b => b.dataset.c)]")
        J('hover key/box', h1, h2); assert h1 == ['12'] and h2 == [['14'], ['14']]
        await pg.screenshot(path=os.path.join(OUT, 'spec_ep_box.png'))
        # 상자를 누르면 본문에서 찾기
        await pg.locator('section.pane >> nth=1').locator('.nbox[data-c="12"]').first.click(); await pg.wait_for_timeout(800)
        J('box click → search in source', await pg.evaluate("({ q: PDV.panes[0].sq.value, n: PDV.panes[0].t.search.m.length, bar: !PDV.panes[0].sbar.hidden })"))
        assert await pg.evaluate("PDV.panes[0].t.search.m.length") > 5
        # 표시 방식: 이름표 / 끄기 / 색 상자
        cnt = "[PDV.panes[1].t.pagesEl.querySelectorAll('.nbox').length, PDV.panes[1].t.pagesEl.querySelectorAll('.ntag').length, !PDV.panes[1].el.querySelector('.nleg').hidden, PDV.panes[1].el.querySelector('.nmode .pri')?.textContent]"
        res = {}
        for m in ['tag', 'off', 'box']:
            await pg.evaluate(MODE(1, m)); await pg.wait_for_timeout(300); res[m] = await pg.evaluate(cnt)
        J('modes', res, await pg.evaluate("localStorage.getItem('pdv.ntagMode')"))
        assert res == {'tag': [0, 4, False, '이름표'], 'off': [0, 0, False, '끄기'], 'box': [4, 0, True, '색 상자']}, res
        # 이름표를 누르면 본문에서 찾기
        await pg.evaluate(MODE(1, 'tag')); await pg.wait_for_timeout(300)
        await pg.locator('section.pane >> nth=1').locator('.ntag[data-c="14"]').first.click(); await pg.wait_for_timeout(800)
        J('tag click → search', await pg.evaluate("PDV.panes[0].sq.value")); assert 'shaft' in await pg.evaluate("PDV.panes[0].sq.value")
        # 부호 목록
        await pg.evaluate("PDV.panes[1].notice.querySelector('[data-n=sp-list]').click()"); await pg.wait_for_timeout(300)
        J('list dialog', await pg.evaluate("document.querySelector('#dlg').innerText.replace(/\\s+/g,' ').slice(0,300)"))
        await pg.screenshot(path=os.path.join(OUT, 'spec_list.png')); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        # 확대해도 이름표 자리 유지 (퍼센트 위치)
        await pg.evaluate("PDV.panes[1].setScale(1.6)"); await pg.wait_for_timeout(600)
        J('zoomed tag font', await pg.evaluate("getComputedStyle(PDV.panes[1].t.pagesEl.querySelector('.ntag')).fontSize"))
        await pg.evaluate(MODE(1, 'box')); await pg.wait_for_timeout(200)
        J('errors', errs); assert not errs
        await pg.close()

        # ---- 2) 특허 업무 모드: 명세서 하나를 열면 자동으로 나눔 (래스터 그림은 숫자 글자 인식, 눕힌 그림 포함) ----
        pg, errs = await fresh(ctx, True)
        await pick(pg, [F('명세서_자체.pdf')])
        ok = await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 120); await pg.wait_for_timeout(600)
        s = await pg.evaluate(STATE); J('auto split (pmode)', ok, s)
        dp = next(P for P in s if any('(도면)' in x for x in P['tabs']))
        assert dp['pages'] == 3, dp
        tags = set(dp['tags']); J('tags', sorted(tags))
        assert {'110=하우징', '120=구동 모터', '130=감속기', '140=회전 암', '150=센서', '150-1=감지 소자', '160=지주부'} <= tags, tags
        # tags do not sit on each other (이름표 방식에서)
        P2 = await pg.evaluate("PDV.panes.findIndex(P => P.t?.entry?.spec)")
        await pg.evaluate(MODE(P2, 'tag')); await pg.wait_for_timeout(300)
        ov = await pg.evaluate("""(() => { const P = PDV.panes.find(P => P.t?.entry?.spec), out = []; for (const pe of P.t.pagesEl.querySelectorAll('.page')) { const r = [...pe.querySelectorAll('.ntag')].map(x => x.getBoundingClientRect());
          for (let a = 0; a < r.length; a++) for (let b = a + 1; b < r.length; b++) { const A = r[a], B = r[b], w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 2 && h > 2) out.push([a, b, Math.round(w), Math.round(h)]); } } return out; })()""")
        J('tag overlaps', ov); assert not ov, ov
        await pg.evaluate(MODE(P2, 'box')); await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(OUT, 'spec_auto.png'))
        # 쪽마다 스크린샷 (래스터·벡터·눕힌 그림)
        for k in range(3):
            await pg.evaluate(f"(() => {{ const P = PDV.panes.find(P => P.t?.entry?.spec); P.go({k}); }})()"); await pg.wait_for_timeout(700)
            P2 = await pg.evaluate("PDV.panes.findIndex(P => P.t?.entry?.spec)")
            await pg.locator('section.pane').nth(P2).screenshot(path=os.path.join(OUT, f'spec_auto_p{k + 1}.png'))
        sp = await pg.evaluate("(() => { const s = PDV.panes.find(P => P.t?.entry?.spec).t.entry.spec; return { extra: s.extra, n170: Object.fromEntries(s.map)['170'] }; })()")
        J('name from the text (not in 부호의 설명)', sp); assert sp == {'extra': ['170'], 'n170': '지지대'}, sp
        J('dirty? (view only)', await pg.evaluate("PDV.panes.find(P => P.t?.entry?.spec).t.dirty"))
        assert not await pg.evaluate("PDV.panes.find(P => P.t?.entry?.spec).t.dirty")
        # 같은 파일을 다시 열면 새로 만들지 않고 그 탭으로
        await pg.evaluate("(async () => { const P = PDV.panes[0]; await PDV.specSplit(P, P.t); })()"); await pg.wait_for_timeout(500)
        J('again → no duplicate', await pg.evaluate("PDV.panes.reduce((a, P) => a + P.tabs.filter(t => t.entry?.spec).length, 0)"))
        # 캐시: 도면 탭을 닫고 다시 나누면 글자 인식 없이 바로
        await pg.evaluate("(async () => { const P = PDV.panes.find(P => P.t?.entry?.spec); await P.closeTab(P.t, true); })()"); await pg.wait_for_timeout(300)
        t0 = await pg.evaluate("performance.now()")
        await pg.evaluate("(async () => { const P = PDV.panes[0]; await PDV.specSplit(P, P.t); })()")
        await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 30)
        J('cached re-split ms', round(await pg.evaluate("performance.now()") - t0), len((await pg.evaluate(STATE))[1]['tags']))
        J('errors', errs); assert not errs
        await pg.close()

        # ---- 3) 일반 모드: 공보(KIPRIS 형식) → 알림의 '도면 나눠 보기' ----
        pg, errs = await fresh(ctx, False)
        await pick(pg, [F('공개특허_KIPRIS.pdf')])
        await wait(pg, "PDV.panes[0].t?.specInfo", 30); await pg.wait_for_timeout(300)
        s = await pg.evaluate(STATE); J('kipris notice', s[0]['notice'], await pg.evaluate("(() => { const I = PDV.panes[0].t.specInfo; return { body: I.body, draw: I.draw, from: I.from, map: Object.fromEntries(I.map) }; })()"))
        assert '도면 나눠 보기' in s[0]['notice']
        await pg.evaluate("PDV.panes[0].notice.querySelector('[data-n=sp-split]').click()")
        await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 120); await pg.wait_for_timeout(500)
        s = await pg.evaluate(STATE); J('kipris split', s)
        tags = set(s[1]['tags']); assert {'10=본체', '20=커버', '30=힌지', '40=손잡이', '50=탄성 부재'} <= tags, tags
        # 도면3: 가는 세리프 숫자(공보 그림) — 120을 170으로 읽거나 한 자리에 두 부호를 겹쳐 붙이지 않음
        p3 = await pg.evaluate("[...PDV.panes[1].t.pages[2].el.querySelectorAll('.nbox')].map(b => b.dataset.c).sort()")
        J('serif drawing codes', p3); assert p3 == ['120', '120', '120', '170', '260', '270'], p3
        await pg.locator('section.pane').nth(1).screenshot(path=os.path.join(OUT, 'spec_kipris.png'))
        J('errors', errs); assert not errs
        await pg.close()

        # ---- 4) 목록 없는 영문(US) / 일반 문서 ----
        pg, errs = await fresh(ctx, True)
        J('pmode/auto', await pg.evaluate("[PDV.S.pmode, PDV.SPEC.auto]"))
        await pick(pg, [F('US_nolist.pdf')])
        await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 120); await pg.wait_for_timeout(500)
        s = await pg.evaluate(STATE); J('US (names from body)', s)
        sp = await pg.evaluate("Object.fromEntries(PDV.panes.find(P => P.t?.entry?.spec).t.entry.spec.map)"); J('US map', sp)
        assert sp.get('12') == 'hinge plate' and sp.get('20') == 'base frame' and '10' not in sp
        await pg.evaluate("(async () => { for (const P of PDV.panes) for (const t of [...P.tabs]) await P.closeTab(t, true); })()"); await pg.wait_for_timeout(300)
        await pick(pg, [F('일반문서.pdf')]); await wait(pg, "PDV.panes[0].t?.doc && PDV.panes[0].loadEl.hidden"); await pg.wait_for_timeout(2500)
        s = await pg.evaluate(STATE); J('plain report (no split)', s)
        assert not any('(도면)' in x for P in s for x in P['tabs']) and '명세서' not in s[0]['notice']
        J('errors', errs); assert not errs
        await pg.close()

        # ---- 5) 특허 문서(HLT, 서식작성기 한글 Lite) → PDF, 특허 업무 모드면 도면 나눠 보기 ----
        pg, errs = await fresh(ctx, True)
        await pick(pg, [F('명세서_서식작성기.hlt')])
        await wait(pg, "PDV.panes.some(P => P.t?.entry?.spec && P.t.ntag && !P.t.ntag.run)", 120); await pg.wait_for_timeout(500)
        s = await pg.evaluate(STATE); J('HLT', s)
        src = await pg.evaluate("""(async () => { const t = PDV.panes[0].t, txt = []; for (let i = 0; i < t.pages.length; i++) { const p = await t.doc.getPage(i + 1), c = await p.getTextContent(); txt.push(c.items.map(x => x.str).join(' ')); }
          return { name: t.name, kind: t.entry.kind, conv: !!t.entry.conv, pages: t.pages.length, first: txt[0].slice(0, 160), all: txt.join(' | ') }; })()""")
        J('HLT pdf', {k: v for k, v in src.items() if k != 'all'})
        allt = src['all'].replace(' ', '')
        assert src['kind'] == 'hlt' and src['conv'] and src['name'] == '명세서_서식작성기.hlt'
        assert '【발명의설명】' in allt and '【0001】본발명은표시장치에관한것이다.' in allt and '표시장치및방법{DISPLAYAPPARATUSANDMETHOD}' in allt
        assert '덮개(20)는본체(10)의위쪽을' in allt, 'a line wrap of the writer (bare CR LF) runs on'
        para = [int(x) for x in __import__('re').findall(r'【(\d{4})】', src['all'])]
        J('HLT paragraph numbers', para[:3], para[-3:]); assert para == list(range(1, len(para) + 1)) and len(para) == 1 + 6 + 2 + 10 + 4
        sp = await pg.evaluate("(() => { const x = PDV.panes.find(P => P.t?.entry?.spec).t; return { map: Object.fromEntries(x.entry.spec.map), from: x.entry.spec.from, pages: x.pages.length }; })()")
        J('HLT spec', sp); assert sp['map'] == {'10': '본체', '20': '덮개', '30': '손잡이', '40': '경첩'} and sp['from'] == 'list' and sp['pages'] == 2
        tags = sorted(set(x.split('=')[0] for P in s for x in P['tags'])); J('HLT drawing codes', tags); assert tags == ['10', '20', '30', '40'], tags
        pn = await pg.evaluate("""(async () => { const t = PDV.panes[0].t, out = []; for (let i = 0; i < t.pages.length; i++) { const c = await (await t.doc.getPage(i + 1)).getTextContent(); const s = c.items.map(x => x.str).join(''); out.push(/【청구범위】|【요약서】|【도 \\d+】/.exec(s)?.[0] || ''); } return out; })()""")
        J('HLT page starts', pn); assert pn.count('【청구범위】') == 1 and pn[-2:] == ['【도 1】', '【도 2】'] and '【요약서】' in pn
        await pg.screenshot(path=os.path.join(OUT, 'spec_hlt.png'))
        import base64
        b64 = base64.b64encode(open(F('명세서_서식작성기.hlt'), 'rb').read()).decode()
        att = await pg.evaluate("""async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          const out = await PDV.mailDebug.attachmentPdf({ name: '명세서.hlt', mime: 'application/octet-stream', bytes: u8 }, { title: '명세서.hlt' });
          const d = await PDFLib.PDFDocument.load(out); return { head: String.fromCharCode(...out.subarray(0, 5)), pages: d.getPageCount() }; }""", b64)
        J('HLT mail attachment', att); assert att == {'head': '%PDF-', 'pages': 7}
        bad = await pg.evaluate("""async () => { try { await PDV.mailDebug.attachmentPdf({ name: '깨진.hlt', bytes: new Uint8Array(500) }, {}); return 'no error'; } catch (e) { return e.message; } }""")
        J('HLT not a HAN Lite file', bad); assert 'HLT' in bad
        J('errors', errs); assert not errs
        await b.close()
        print('ALL OK')
asyncio.run(main())
