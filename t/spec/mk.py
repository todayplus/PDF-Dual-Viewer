# 명세서 도면 나눠 보기 시험 문서 만들기 — python3 t/spec/mk.py → t/spec/*.pdf
#  A 명세서_자체.pdf   : 우리 사무소 명세서 형식(【부호의 설명】 "100: …", 【도면】 【도 1】 그림(래스터) + 【도 2】 SVG(벡터 글자) + 【도 3】 옆으로 눕힌 그림)
#  B 공개특허_KIPRIS.pdf: 공보 형식(머리글 '공개특허 10-…', 쪽 번호, '부호의 설명' 괄호 없음, 도면1·도면2 그림)
#  C EP_reference.pdf   : 영문 REFERENCE SIGNS LIST(콜론 없음) + FIG. 1 벡터 도면
#  D US_nolist.pdf      : 영문, 부호 목록 없음 — 본문 'the hinge plate 12'에서 이름 추출
#  E 일반문서.pdf        : 'Figure 1'이 있는 일반 보고서 — 명세서로 보면 안 됨
#  F 명세서_서식작성기.hlt: 지식재산처 서식작성기 문서(한글 Lite) — 작성기 줄바꿈이 든 문단, 쪽 나눔, 【부호의 설명】, 【도 1】·【도 2】 TIFF 그림
import os, asyncio, urllib.parse, struct, zlib, io
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
KFONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'

SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'
def thin_serif(path):
    """a gazette-style drawing: small Times-like numerals with hairline strokes, drawn large and shrunk (grey, broken-up strokes)"""
    big = Image.new('L', (2400, 1800), 255); d = ImageDraw.Draw(big); f = ImageFont.truetype(SERIF, 50)
    d.rectangle([200, 200, 2000, 1600], outline=0, width=4)
    for (num, x, y) in [('120', 420, 330), ('120', 1500, 330), ('120', 420, 1250), ('170', 1500, 1250), ('260', 900, 800), ('270', 1300, 800)]:
        d.rectangle([x - 160, y - 10, x - 60, y + 60], outline=0, width=3); d.line([(x - 60, y + 25), (x - 8, y + 25)], fill=0, width=3)
        d.rounded_rectangle([x - 4, y - 4, x + 96, y + 58], radius=10, outline=0, width=2); d.text((x + 6, y + 2), num, font=f, fill=0)
    big.resize((1200, 900), Image.LANCZOS).save(path)

def drawing(path, parts, size=(1500, 1300), rotate=False, touch=(), words=()):
    """boxes with leader lines and numerals, like a patent drawing (black on white)"""
    im = Image.new('L', size, 255); d = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, 40)
    W, H = size
    d.rectangle([150, 150, W - 300, H - 250], outline=0, width=5)
    for k, (num, box) in enumerate(parts):
        x1, y1, x2, y2 = box
        d.rectangle([x1, y1, x2, y2], outline=0, width=4)
        lx, ly = x2 + 40 + (k % 2) * 30, y1 - 40
        d.line([(x2 - 10, y1 + 10), (lx + (7 if num in touch else 0), ly + 24)], fill=0, width=3)   # touch: the leader line runs into the numeral
        d.text((lx + 6, ly), num, font=f, fill=0)
    kf = ImageFont.truetype(KFONT, 40)
    for (x, y, txt) in words: d.text((x, y), txt, font=kf if any(ord(ch) > 0x3000 for ch in txt) else f, fill=0)   # labels in the drawing: 후행 차량, i1, i3
    if rotate: im = im.rotate(90 if rotate is True else rotate, expand=True)     # True: top of the figure at the left edge of the sheet; -90: at the right edge
    im.save(path)

PAGE_CSS = """@page{size:A4;margin:22mm 20mm}body{font:11pt/1.65 'Noto Sans CJK KR','Noto Sans CJK JP',sans-serif;color:#000}
p{margin:0;text-align:justify}h{display:block;font-weight:700;font-size:12pt;margin-top:4pt}.pb{break-before:page}
img{display:block;margin:6mm auto;width:150mm}svg{display:block;margin:6mm auto}"""

def kr_body(n=10):
    s = []
    for k in range(n):
        s.append('도 1을 참조하면, 본 발명의 일 실시예에 따른 도어 개폐 장치(100)는 하우징(110), 구동 모터(120), 감속기(130), 회전 암(140) 및 센서(150)를 포함할 수 있다. '
                 '하우징(110)은 구동 모터(120)를 수용할 수 있다. 구동 모터(120)의 회전력은 감속기(130)를 거쳐 회전 암(140)에 전달될 수 있다. 상기 회전 암(140)은 도어를 밀어 열 수 있고, '
                 '센서(150)는 회전 암(140)의 각도를 감지할 수 있다. 하우징(110)은 지지대(170)에 고정될 수 있다. 일 실시예에 있어서, 감속기(130)는 유성 기어열일 수 있다. 다른 예로서, 감속기(130)는 웜 기어일 수도 있다.')
    return ''.join(f'<p>{x}</p>' for x in s)

def html_A():
    svg = ('<svg width="150mm" height="110mm" viewBox="0 0 600 440" xmlns="http://www.w3.org/2000/svg" font-family="DejaVu Sans" font-size="20">'
           '<rect x="40" y="40" width="420" height="340" fill="none" stroke="#000" stroke-width="3"/>'
           '<rect x="90" y="100" width="140" height="90" fill="none" stroke="#000" stroke-width="2"/><line x1="230" y1="110" x2="300" y2="70" stroke="#000"/><text x="305" y="72">120</text>'
           '<rect x="260" y="220" width="150" height="100" fill="none" stroke="#000" stroke-width="2"/><line x1="410" y1="230" x2="480" y2="200" stroke="#000"/><text x="485" y="205">130</text>'
           '<line x1="460" y1="60" x2="520" y2="40" stroke="#000"/><text x="525" y="45">110</text></svg>')
    return f"""<!doctype html><meta charset="utf-8"><title>명세서</title><style>{PAGE_CSS}</style>
<h>【발명의 설명】</h><h>【발명의 명칭】</h><p>도어 개폐 장치 및 방법{{DOOR OPENING APPARATUS AND METHOD}}</p>
<h>【기술분야】</h><p>본 발명은 도어 개폐 장치에 관한 것이다.</p>
<h>【발명을 실시하기 위한 구체적인 내용】</h>{kr_body()}
<h>【부호의 설명】</h><p>【0050】100 : 도어 개폐 장치</p><p>110 : 하우징</p><p>120: 구동 모터 130: 감속기</p><p>140: 회전 암 150: 센서 150-1: 감지 소자 160: 지주부</p><p>S110: 감지 단계</p><p>i1 : 감지 정보</p><p>V : 회전 속도</p>
<h>【청구범위】</h><h>【청구항 1】</h><p>하우징; 상기 하우징에 수용되는 구동 모터; 및 상기 구동 모터에 연결되는 회전 암을 포함하는 도어 개폐 장치.</p>
<h>【요약서】</h><h>【요약】</h><p>도어 개폐 장치가 개시된다.</p><h>【대표도】</h><p>도 1</p>
<h class="pb">【도면】</h><h>【도 1】</h><img src="d1.png">
<h class="pb">【도 2】</h>{svg}
<h class="pb">【도 3】</h><img src="d3.png" style="width:120mm">"""

def html_B():
    hdr = '<div style="position:fixed;top:-14mm;left:0;right:0;font-size:9pt">공개특허 10-2023-0012345</div>'
    body = ''.join(f'<p>본체(10)는 커버(20)와 힌지(30)로 연결될 수 있다. 커버(20)에는 손잡이(40)가 형성될 수 있다. 상기 힌지(30)는 탄성 부재(50)를 포함할 수 있다.</p>' for _ in range(12))
    return f"""<!doctype html><meta charset="utf-8"><title>공보</title><style>{PAGE_CSS}</style>{hdr}
<p>(19) 대한민국특허청(KR) (12) 공개특허공보(A)</p><p>(54) 발명의 명칭 접이식 보관함</p><p>(57) 요 약 접이식 보관함이 개시된다.</p>
<p class="pb">명 세 서</p><p>청구범위</p><p>청구항 1 본체; 커버; 및 힌지를 포함하는 보관함.</p><p>발명의 설명</p>{body}
<p>부호의 설명</p><p>10 : 본체 20 : 커버</p><p>30 : 힌지 40 : 손잡이</p><p>50 : 탄성 부재</p><p>120 : 스캐너 170 : 관리서버</p><p>260 : 통신부 270 : 서버</p>
<p class="pb">도면</p><p>도면1</p><img src="b1.png"><p class="pb">도면2</p><img src="b2.png"><p class="pb">도면3</p><img src="b3.png" style="width:165mm">"""

def html_C():
    body = ''.join('<p>As shown in FIG. 1, the device comprises a housing 10, a hinge plate 12 attached to the housing 10, and a shaft 14 passing through the hinge plate 12. A spring 16 biases the shaft 14.</p>' for _ in range(14))
    svg = ('<svg width="150mm" height="120mm" viewBox="0 0 600 480" xmlns="http://www.w3.org/2000/svg" font-family="DejaVu Sans" font-size="20">'
           '<rect x="40" y="40" width="400" height="360" fill="none" stroke="#000" stroke-width="3"/><text x="470" y="50">10</text><line x1="440" y1="60" x2="465" y2="48" stroke="#000"/>'
           '<rect x="100" y="120" width="160" height="60" fill="none" stroke="#000"/><text x="290" y="120">12</text>'
           '<circle cx="180" cy="290" r="40" fill="none" stroke="#000"/><text x="240" y="300">14</text><text x="120" y="380" transform="rotate(-90 120 380)">16</text>'
           '<text x="250" y="460" font-size="24">FIG. 1</text></svg>')
    return f"""<!doctype html><meta charset="utf-8"><title>EP</title><style>{PAGE_CSS}</style>
<p><b>DESCRIPTION</b></p>{body}<p><b>REFERENCE SIGNS LIST</b></p><p>10 housing</p><p>12 hinge plate</p><p>14 shaft</p><p>16 spring</p>
<p><b>CLAIMS</b></p><p>1. A device comprising a housing and a hinge plate.</p><div class="pb">{svg}</div>"""

def html_D():
    body = ''.join('<p>Referring to FIG. 1, the hinge plate 12 is mounted on the base frame 20. The hinge plate 12 rotates about the pivot pin 22 while the base frame 20 stays fixed. The gap is about 10 mm.</p>' for _ in range(14))
    return f"""<!doctype html><meta charset="utf-8"><title>US</title><style>{PAGE_CSS}</style>
<p><b>BRIEF DESCRIPTION OF THE DRAWINGS</b></p><p>FIG. 1 is a side view.</p>{body}<p>What is claimed is:</p><p>1. A hinge comprising a plate.</p>
<div class="pb" style="text-align:center">FIG. 1<img src="u1.png"></div>"""

def html_E():
    body = ''.join('<p>The quarterly report shows revenue growth in all regions. Figure 1 summarises the sales of 2023 and 2024 by region and product line.</p>' for _ in range(12))
    return f"""<!doctype html><meta charset="utf-8"><title>Report</title><style>{PAGE_CSS}</style>{body}<div class="pb" style="text-align:center">Figure 1<img src="u1.png"></div>"""

def wrap(s, w=76, first=70):
    """the writer's layout: lines of about w columns (Hangul 2, others 1), a bare CR LF between them"""
    out, cur, n, lim = [], '', 0, first
    for ch in s:
        c = 2 if ord(ch) > 0x7f else 1
        if n + c > lim: out.append(cur); cur, n, lim = '', 0, w
        cur += ch; n += c
    return '\r\n'.join(out + [cur])

def hlt_F(path):
    """a patent document as the office's writer keeps it: 'HAN Lite Document' head (264 bytes) + one raw deflate stream:
       identifier table (with NULs) · NUL · CP949 text (0x15 CR LF ends a paragraph, FF CR LF breaks the page, '_' = a picture) ·
       end mark · pictures (height, width, 12 zero bytes, byte length, TIFF)"""
    body_p = '표시 장치(10)는 본체(10), 덮개(20) 및 손잡이(30)를 포함할 수 있고, 덮개(20)는 본체(10)의 위쪽을 덮을 수 있으며, 손잡이(30)는 덮개(20)에 고정될 수 있다.'
    paras = ['【발명의 설명】', '【발명의 명칭】', '표시 장치 및 방법{DISPLAY APPARATUS AND METHOD}', '【기술분야】', '본 발명은 표시 장치에 관한 것이다.',
             '【발명의 배경이 되는 기술】'] + [body_p * 2] * 6 + ['【도면의 간단한 설명】', '도 1은 표시 장치의 사시도이다.', '도 2는 표시 장치의 분해도이다.',
             '【발명을 실시하기 위한 구체적인 내용】'] + [body_p * 3] * 10 + ['【부호의 설명】', '10 : 본체', '20 : 덮개', '30 : 손잡이', '40 : 경첩',
             '\x0c【청구범위】', '【청구항 1】', '본체;', '상기 본체의 위쪽을 덮는 덮개; 및', '상기 덮개에 고정되는 손잡이;', '를 포함하는 표시 장치.',
             '\x0c【요약서】', '【요약】', '본 발명은 표시 장치에 관한 것이다.', '【대표도】', '도 1', '\x0c【도면】', '【도 1】', '_', '\x0c【도 2】', '_']
    txt = ''
    for q in paras:
        pb = q.startswith('\x0c'); q = q.lstrip('\x0c')
        txt += ('\x0c\r\n' if pb else '') + wrap(q) + '\x15\r\n'
    table = b''.join(('【' + n + '】').encode('cp949').ljust(0x43, b'\0') for n in ['발명의 설명', '발명의 명칭', '기술분야', '청구범위'])
    pics = b''
    for parts in ([('10', (200, 200, 900, 700)), ('20', (300, 260, 600, 480))], [('30', (240, 300, 600, 560)), ('40', (700, 640, 1050, 900))]):
        drawing(os.path.join(HERE, '_f.png'), parts, size=(1400, 1100))
        im = Image.open(os.path.join(HERE, '_f.png')).convert('RGB'); bio = io.BytesIO(); im.save(bio, 'TIFF'); tif = bio.getvalue()
        w, h = 425, round(425 * im.height / im.width)
        pics += b'\0' * 40 + struct.pack('<II', h, w) + b'\0' * 12 + struct.pack('<I', len(tif)) + tif
    os.remove(os.path.join(HERE, '_f.png'))
    body = b'\0' * 44 + table + b'\0\xff\xff\xff\xff\0G\0\0' + txt.encode('cp949') + b'~`!@#$%^&*()-+|=-TeCfMt\r\n\x01\0\0\0' + b'\0' * 64 + pics
    co = zlib.compressobj(9, zlib.DEFLATED, -15); z = co.compress(body) + co.flush()
    head = b'HAN Lite Document\0\0\0'.ljust(0x24, b'\0') + '특허 출원서의 명세서등 서식'.encode('cp949').ljust(0x72, b'\0') + '대한민국 특허청'.encode('cp949').ljust(0x39, b'\0') + b'2026-08-20'
    open(path, 'wb').write(head.ljust(0x108, b'\0') + z + b'2\x0e\x859\x1b\x1d\xa9\x02')

async def main():
    drawing(os.path.join(HERE, 'd1.png'), [('110', (220, 260, 700, 600)), ('140', (760, 330, 1000, 520)), ('150', (300, 760, 620, 950))], touch=('150',),
            words=[(330, 972, '후행 차량'), (520, 972, '160'), (760, 640, 'i1, i3'), (820, 860, '150-1')])   # 160 right after Hangul words (read as one word), i1 next to i3
    drawing(os.path.join(HERE, 'd3.png'), [('120', (220, 260, 650, 560)), ('130', (720, 640, 1080, 900))], size=(1600, 1150), rotate=True)
    drawing(os.path.join(HERE, 'b1.png'), [('10', (220, 260, 820, 900)), ('20', (300, 330, 600, 520))])
    drawing(os.path.join(HERE, 'b2.png'), [('30', (240, 300, 600, 560)), ('40', (700, 700, 1050, 950)), ('50', (260, 760, 560, 1000))], rotate=-90)   # set sideways the other way (turned clockwise)
    thin_serif(os.path.join(HERE, 'b3.png'))
    hlt_F(os.path.join(HERE, '명세서_서식작성기.hlt')); print('명세서_서식작성기.hlt')
    drawing(os.path.join(HERE, 'u1.png'), [('12', (220, 260, 700, 600)), ('20', (760, 330, 1050, 520))])
    files = {'명세서_자체.pdf': html_A(), '공개특허_KIPRIS.pdf': html_B(), 'EP_reference.pdf': html_C(), 'US_nolist.pdf': html_D(), '일반문서.pdf': html_E()}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = await b.new_page()
        for name, html in files.items():
            hp = os.path.join(HERE, '_tmp.html'); open(hp, 'w').write(html)
            await pg.goto('file://' + urllib.parse.quote(hp)); await pg.wait_for_timeout(400)
            foot = '<div style="font-size:8pt;width:100%;text-align:center">- <span class="pageNumber"></span> -</div>' if 'KIPRIS' in name else '<div></div>'
            await pg.pdf(path=os.path.join(HERE, name), format='A4', display_header_footer=True, header_template='<div></div>', footer_template=foot, margin={'top': '22mm', 'bottom': '22mm', 'left': '20mm', 'right': '20mm'})
            print(name)
        os.remove(os.path.join(HERE, '_tmp.html')); await b.close()
asyncio.run(main())
