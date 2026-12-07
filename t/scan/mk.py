# Synthetic gazette-like scans for the "스캔 문서 선명하게" feature (text is invented, not a real gazette)
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
import io, os
D = os.path.dirname(os.path.abspath(__file__))
SANS = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
SERIF = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc'
BODY = ('본 발명은 설치가 쉽고 진동 흡수 성능이 향상된 패널유닛에 관한 것으로, 예시용으로 지어낸 문장이다. '
        '본 발명의 일 실시예에 따르면, 패널의 테두리에 결합되는 완충부재와, 패널 사이에 배치되는 연결레일 및 '
        '연결레일의 홈에 끼워지는 고정클립이 구비됨에 따라, 진동과 소음이 줄어들고 시공 시간이 단축될 수 있다. '
        '상기 패널은 금속판 또는 복합판으로 이루어지고, 상기 연결레일은 길이 방향을 따라 연장된 수용홈을 포함하며, '
        '상기 수용홈에는 배선이 수용될 수 있다. 이 문서는 화면 표시 시험을 위한 가상의 공보 예시이다.')
def wrap(d, text, font, width):
    out, line = [], ''
    for ch in text:
        if d.textlength(line + ch, font=font) > width: out.append(line); line = ch
        else: line += ch
    return out + [line]
def page(dpi, kind):
    W, H = round(210 / 25.4 * dpi), round(297 / 25.4 * dpi)
    im = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im)
    pt = lambda p: round(p / 72 * dpi)
    f8, f9, f13 = ImageFont.truetype(SERIF, pt(8)), ImageFont.truetype(SERIF, pt(9.5)), ImageFont.truetype(SANS, pt(12))
    L, R = pt(56), W - pt(56); y = pt(60)
    if kind == 'front':
        d.text((L + pt(40), y), '(19) 대한민국특허청(KR)', font=f13, fill=0); d.text((W // 2 + pt(30), y), '(45) 공고일자   2025년01월15일', font=f8, fill=0)
        y += pt(18); d.text((W // 2 + pt(30), y), '(11) 등록번호   10-1234567', font=f8, fill=0)
        d.text((L + pt(40), y + pt(4)), '(12) 등록특허공보(B1)', font=f13, fill=0)
        y += pt(14); d.text((W // 2 + pt(30), y), '(24) 등록일자   2025년01월10일', font=f8, fill=0)
        y += pt(20); d.line((L, y, R, y), fill=0, width=pt(1.2)); y += pt(8)
        for s in ['(51) 국제특허분류(Int. Cl.)', '     E04F 13/08 (2006.01)  E04B 1/98 (2006.01)', '(52) CPC특허분류', '     E04F 13/0805 (2013.01)', '(21) 출원번호      10-2024-0001234', '(22) 출원일자      2024년03월11일', '     심사청구일자  2024년03월11일', '(56) 선행기술조사문헌', '     KR101111111 B1*', '     *는 심사관에 의하여 인용된 문헌']:
            d.text((L, y), s, font=f8, fill=0); y += pt(11)
        y += pt(6); d.text((L, y), '전체 청구항 수 : 총  3  항', font=f8, fill=0); d.text((R - pt(90), y), '심사관 :   홍길동', font=f8, fill=0)
        y += pt(12); d.line((L, y, R, y), fill=0, width=pt(.8)); y += pt(3)
        d.text((L, y), '(54) 발명의 명칭  진동 흡수 구조를 갖는 패널유닛 및 이를 포함하는 벽체', font=f8, fill=0); y += pt(12)
        d.line((L, y, R, y), fill=0, width=pt(.8)); y += pt(6)
        d.text((L, y), '(57) 요  약', font=f9, fill=0); y += pt(16)
        for s in wrap(d, BODY, f8, R - L): d.text((L, y), s, font=f8, fill=0); y += pt(12)
        y += pt(8); d.text((L, y), '대 표 도 - 도1', font=f8, fill=0)
        # a simple line drawing like the representative figure
        x0, y0 = W // 2 - pt(90), y + pt(70)
        d.polygon([(x0, y0), (x0 + pt(180), y0 - pt(40)), (x0 + pt(200), y0 + pt(110)), (x0 + pt(20), y0 + pt(150))], outline=0, width=pt(.9))
        d.line((x0, y0 - pt(8), x0 + pt(180), y0 - pt(48)), fill=0, width=pt(.9))
        for k, n in enumerate(['101', '105', '109', '111', '103', '107']): d.text((x0 + pt(30 + 30 * k), y0 - pt(70) + pt(18 * (k % 3))), n, font=f8, fill=0)
    else:
        for para in range(9):
            d.text((L, y), f'[{para + 31:04d}]', font=f9, fill=0); y += pt(15)
            for s in wrap(d, BODY, f9, R - L): d.text((L + pt(14), y), s, font=f9, fill=0); y += pt(15)
            y += pt(6)
            if y > H - pt(90): break
        d.text((W // 2 - pt(10), H - pt(50)), '- 3 -', font=f8, fill=0)
    return im.point(lambda v: 0 if v < 140 else 255, '1')   # bitonal, like a fax-style gazette scan
def scan_pdf(name, dpi, ocr=False):
    c = canvas.Canvas(os.path.join(D, name), pagesize=(595.28, 841.89))
    pdfmetrics.registerFont(UnicodeCIDFont('HYSMyeongJo-Medium'))
    for kind in ['front', 'body']:
        im = page(dpi, kind); b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0)
        from reportlab.lib.utils import ImageReader
        c.drawImage(ImageReader(b), 0, 0, 595.28, 841.89)
        if ocr:   # invisible OCR text layer, like a scanner's searchable PDF
            t = c.beginText(60, 780); t.setTextRenderMode(3); t.setFont('HYSMyeongJo-Medium', 9)
            for s in [BODY[i:i + 40] for i in range(0, len(BODY), 40)]: t.textLine(s)
            c.drawText(t)
        c.showPage()
    c.save()
def vector_pdf(name):
    c = canvas.Canvas(os.path.join(D, name), pagesize=(595.28, 841.89))
    pdfmetrics.registerFont(UnicodeCIDFont('HYSMyeongJo-Medium'))
    # page 1: text + small figure image (should NOT count as a scan)
    c.setFont('HYSMyeongJo-Medium', 10)
    for k, s in enumerate([BODY[i:i + 42] for i in range(0, len(BODY), 42)] * 3): c.drawString(60, 780 - 15 * k, s)
    fig = Image.new('L', (600, 400), 255); ImageDraw.Draw(fig).rectangle((40, 40, 560, 360), outline=0, width=6)
    b = io.BytesIO(); fig.save(b, 'PNG'); b.seek(0)
    from reportlab.lib.utils import ImageReader
    c.drawImage(ImageReader(b), 150, 120, 300, 200); c.showPage()
    # page 2: full-page light background image with real visible text on top (letterhead) — NOT a scan
    bg = Image.new('L', (400, 566), 246); b = io.BytesIO(); bg.save(b, 'PNG'); b.seek(0)
    c.drawImage(ImageReader(b), 0, 0, 595.28, 841.89); c.setFont('HYSMyeongJo-Medium', 10)
    for k, s in enumerate([BODY[i:i + 42] for i in range(0, len(BODY), 42)] * 4): c.drawString(60, 780 - 15 * k, s)
    c.showPage(); c.save()
def color_pdf(name):   # colour JPEG scan: blue headings, yellowish paper
    im = page(300, 'front').convert('RGB'); d = ImageDraw.Draw(im); pt = lambda p: round(p / 72 * 300); f13 = ImageFont.truetype(SANS, pt(12)); L = pt(56)
    d.rectangle((L + pt(40), pt(60), L + pt(260), pt(110)), fill='white')
    d.text((L + pt(40), pt(60)), '(19) 대한민국특허청(KR)', font=f13, fill=(40, 80, 200)); d.text((L + pt(40), pt(82)), '(12) 등록특허공보(B1)', font=f13, fill=(40, 80, 200))
    Image.blend(im, Image.new('RGB', im.size, (250, 246, 232)), 0.25).save(os.path.join(D, name), resolution=300, quality=60)
def onebit_pdf(name):  # 1-bit CCITT pages, the usual gazette scan format
    ims = [page(300, 'front'), page(300, 'body')]; ims[0].save(os.path.join(D, name), save_all=True, append_images=ims[1:], resolution=300)
color_pdf('공보스캔_컬러.pdf'); onebit_pdf('공보스캔_1bit.pdf')
scan_pdf('공보스캔_300dpi.pdf', 300); scan_pdf('공보스캔_200dpi.pdf', 200); scan_pdf('공보스캔_OCR.pdf', 300, ocr=True); vector_pdf('일반_그림배경.pdf')
