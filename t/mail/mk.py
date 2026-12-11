# 메일(.eml) 기능 시험용 메일 만들기 — python3 t/mail/mk.py [견적서.hwpx]
#  1. 견적요청_첨부여러개.eml : UTF-8 HTML(+cid 그림, 외부 그림, 추적 픽셀) + PDF·JPG·TIF·DOCX·HWPX·PPTX·XLSX·TXT(EUC-KR)·HWP(표시 불가)·작은 아이콘 첨부
#  2. 구형_EUC-KR_헤더.eml  : 제목·첨부 이름을 인코딩 없이 EUC-KR로 보낸 옛 방식 메일, 본문 ks_c_5601-1987 base64
#  3. 전달_메일첨부.eml      : 텍스트 메일 + 다른 메일(.eml)을 첨부로 전달
#  4. 뉴스레터_넓은표.eml    : 720px 고정 폭 표·두 단·숨은 미리보기 문구·긴 본문(여러 쪽)
import io, os, sys, base64
from email.message import EmailMessage
from email.headerregistry import Address
from email.utils import format_datetime
from datetime import datetime, timezone, timedelta
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
KST = timezone(timedelta(hours=9))
FONT = next((p for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 'C:/Windows/Fonts/malgun.ttf'] if os.path.exists(p)), None)

def font(sz):
    return ImageFont.truetype(FONT, sz) if FONT else ImageFont.load_default()

def png_logo():
    im = Image.new('RGB', (360, 90), '#1f3b4d'); d = ImageDraw.Draw(im)
    d.text((18, 22), '청암 특허 · 견적 안내', fill='white', font=font(30))
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()

def jpg_photo():
    im = Image.new('RGB', (1600, 1200), '#cfe3f0'); d = ImageDraw.Draw(im)
    for k in range(12): d.ellipse((100 + k * 110, 300 + (k % 3) * 120, 260 + k * 110, 460 + (k % 3) * 120), fill=(40 + k * 15, 120, 200 - k * 10))
    d.text((80, 80), '현장 사진 (시험용)', fill='#06222e', font=font(72))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=88, dpi=(150, 150)); return b.getvalue()

def tif_drawing():
    pages = []
    for n in (1, 2):
        im = Image.new('L', (2480, 3508), 255); d = ImageDraw.Draw(im)
        d.rectangle((300, 400, 2180, 2600), outline=0, width=8)
        d.line((300, 400, 2180, 2600), fill=0, width=6); d.ellipse((900, 1200, 1580, 1880), outline=0, width=8)
        d.text((1050, 2900), f'【도 {n}】', fill=0, font=font(110))
        for k, lab in enumerate(['100', '110', '120']): d.text((2250, 700 + k * 600), lab, fill=0, font=font(80))
        pages.append(im.convert('1'))
    b = io.BytesIO(); pages[0].save(b, 'TIFF', compression='group4', dpi=(300, 300), save_all=True, append_images=pages[1:]); return b.getvalue()

def docx_file():
    import docx
    from docx.shared import Pt
    doc = docx.Document()
    doc.add_heading('명세서 초안 — 항균 흡입 모듈', 1)
    p = doc.add_paragraph('【0001】 본 발명은 '); r = p.add_run('항균 필터'); r.bold = True; p.add_run('를 구비한 흡입 모듈에 관한 것이다.')
    doc.add_paragraph('【0002】 종래의 흡입 장치는 필터 교체 주기가 짧고, 세균 번식을 막기 어렵다는 문제가 있었다.')
    for t in ['하우징', '항균 필터', '팬 모듈']: doc.add_paragraph(t, style='List Bullet')
    for t in ['제1 단계', '제2 단계']: doc.add_paragraph(t, style='List Number')
    tb = doc.add_table(rows=3, cols=3); tb.style = 'Table Grid'
    for i, row in enumerate([['구성', '도면부호', '비고'], ['하우징', '100', '알루미늄'], ['필터', '110', '은 나노 코팅']]):
        for j, v in enumerate(row): tb.cell(i, j).text = v
    doc.add_page_break()
    doc.add_paragraph('【청구항 1】 하우징; 상기 하우징 내부에 배치되는 항균 필터; 및 팬 모듈;을 포함하는 흡입 모듈.')
    b = io.BytesIO(); doc.save(b); return b.getvalue()

def pptx_file():
    from pptx import Presentation
    from pptx.util import Inches, Pt
    pr = Presentation(); pr.slide_width = Inches(13.333); pr.slide_height = Inches(7.5)
    s = pr.slides.add_slide(pr.slide_layouts[0]); s.shapes.title.text = '특허 출원 전략 보고'; s.placeholders[1].text = '2026. 12. 11. 청암국제특허'
    s = pr.slides.add_slide(pr.slide_layouts[1]); s.shapes.title.text = '검토 결과'
    tf = s.placeholders[1].text_frame; tf.text = '신규성: 인용발명 1과 구성 차이 있음'
    for t in ['진보성: 결합 동기 약함', '권리범위: 종속항 3개 보강']: tf.add_paragraph().text = t
    s.shapes.add_picture(io.BytesIO(png_logo()), Inches(8.5), Inches(5.6), width=Inches(4))
    s = pr.slides.add_slide(pr.slide_layouts[5]); s.shapes.title.text = '비용 비교'
    rows, cols = 3, 3; t = s.shapes.add_table(rows, cols, Inches(1), Inches(2), Inches(11), Inches(2)).table
    for i, row in enumerate([['항목', '국내', 'PCT'], ['관납료', '46,000원', '1,580,000원'], ['대리인 수수료', '1,200,000원', '2,500,000원']]):
        for j, v in enumerate(row): t.cell(i, j).text = v
    b = io.BytesIO(); pr.save(b); return b.getvalue()

def xlsx_file():
    import openpyxl
    from datetime import date
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = '견적'
    ws.append(['항목', '수량', '단가', '금액', '기한'])
    ws.append(['출원료', 1, 46000, '=B2*C2', date(2026, 12, 31)])
    ws.append(['우선심사', 1, 200000, '=B3*C3', date(2027, 1, 15)])
    ws.append(['합계', None, None, 246000, None])
    ws.merge_cells('A5:E5'); ws['A5'] = '부가세 별도'
    for c in ('C2', 'C3', 'D4'): ws[c].number_format = '#,##0'
    for c in ('E2', 'E3'): ws[c].number_format = 'yyyy-mm-dd'
    ws.column_dimensions['A'].width = 18
    ws2 = wb.create_sheet('메모'); ws2['A1'] = '두 번째 시트'
    b = io.BytesIO(); wb.save(b); return b.getvalue()

def addr(name, user, dom): return Address(name, user, dom)

def mail1(hwpx):
    m = EmailMessage()
    m['Subject'] = '[청암] 항균 흡입 모듈 견적 및 자료 송부의 건'
    m['From'] = addr('전민배 대표', 'ceo', 'crs-korea.example')
    m['To'] = addr('우재규 변리사', 'jkwoo', 'cheongam.example')
    m['Cc'] = addr('신진아 팀장', 'team', 'cheongam.example')
    m['Date'] = format_datetime(datetime(2026, 12, 10, 15, 20, tzinfo=KST))
    m.set_content('텍스트로만 보는 분을 위한 본문입니다.\n견적과 자료를 보내 드립니다.')
    html = '''<html><head><style>.box{border:1px solid #c9d1d9;padding:10px 14px;border-radius:6px;background:#f6fbff}
    td.k{background:#eef3f7;font-weight:bold}</style></head><body style="font-size:14px">
    <p><img src="cid:logo@crs" alt="로고" width="360" height="90"></p>
    <p>우재규 변리사님, 안녕하세요.<br>요청하신 <b>견적서</b>와 <span style="color:#c43d3d">도면·명세서 초안</span>을 첨부로 보내 드립니다.</p>
    <div class="box"><table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse">
    <tr><td class="k">사건번호</td><td>SP26-144</td></tr><tr><td class="k">기한</td><td>2026. 12. 31.</td></tr></table></div>
    <ul><li>명세서 초안 (워드)</li><li>도면 (TIFF, 2쪽)</li><li>견적서 (한글 hwpx)</li></ul>
    <p>자세한 내용은 <a href="https://example.com/case">사건 페이지</a>를 보세요.</p>
    <p><img src="https://tracker.example.com/banner.png" alt="배너" width="400" height="60"></p>
    <img src="https://tracker.example.com/open.gif" width="1" height="1">
    <p style="color:#5b6b78;font-size:12px">-- <br>CRS KOREA 전민배 드림</p></body></html>'''
    m.add_alternative(html, subtype='html')
    m.get_payload()[1].add_related(png_logo(), maintype='image', subtype='png', cid='<logo@crs>', filename='image001.png')
    pdf = open(os.path.join(ROOT, 't', 'etest', 'doc1.pdf'), 'rb').read()
    m.add_attachment(pdf, maintype='application', subtype='pdf', filename='인용발명1_KR10-2020-0012345.pdf')
    m.add_attachment(jpg_photo(), maintype='image', subtype='jpeg', filename='현장사진.jpg')
    m.add_attachment(tif_drawing(), maintype='image', subtype='tiff', filename='도면_G4.tif')
    m.add_attachment(docx_file(), maintype='application', subtype='vnd.openxmlformats-officedocument.wordprocessingml.document', filename='명세서초안.docx')
    if hwpx: m.add_attachment(hwpx, maintype='application', subtype='haansofthwpx', filename='견적서.hwpx')
    m.add_attachment(pptx_file(), maintype='application', subtype='vnd.openxmlformats-officedocument.presentationml.presentation', filename='보고자료.pptx')
    m.add_attachment(xlsx_file(), maintype='application', subtype='vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename='비용표.xlsx')
    m.add_attachment('메모: 담당자 연락처 010-0000-0000\n두 번째 줄 - 한글 EUC-KR 텍스트'.encode('euc-kr'), maintype='text', subtype='plain', filename='메모.txt')
    m.add_attachment(b'HWP Document File\x00' + bytes(200), maintype='application', subtype='x-hwp', filename='구형양식.hwp')
    icon = Image.new('RGB', (24, 24), '#2c8f63'); b = io.BytesIO(); icon.save(b, 'PNG')
    m.add_attachment(b.getvalue(), maintype='image', subtype='png', filename='icon.png')
    return m.as_bytes()

def mail2():
    body = '<html><body><p>안녕하세요. <b>옛 메일 시스템</b>에서 보낸 메일입니다.</p><p>첨부: 견적서.pdf</p></body></html>'.encode('cp949')
    pdf = open(os.path.join(ROOT, 't', 'etest', 'doc2.pdf'), 'rb').read()
    b = b'----=_NextPart_000_0001'
    parts = [
        b'From: =?ks_c_5601-1987?B?' + base64.b64encode('김선태'.encode('cp949')) + b'?= <kim@iotrust.example>',
        b'To: jkwoo@cheongam.example',
        b'Subject: ' + '[아이오트러스트] 견적 문의드립니다'.encode('cp949'),
        b'Date: Tue, 08 Dec 2026 09:05:00 +0900',
        b'MIME-Version: 1.0',
        b'Content-Type: multipart/mixed; boundary="' + b[2:] + b'"',
        b'', b'This is a multi-part message in MIME format.', b'',
        b, b'Content-Type: text/html; charset="ks_c_5601-1987"', b'Content-Transfer-Encoding: base64', b'',
        base64.encodebytes(body).strip(), b'',
        b, b'Content-Type: application/pdf; name="' + '견적서.pdf'.encode('cp949') + b'"', b'Content-Transfer-Encoding: base64',
        b'Content-Disposition: attachment; filename="' + '견적서.pdf'.encode('cp949') + b'"', b'',
        base64.encodebytes(pdf).strip(), b'',
        b + b'--', b'']
    return b'\r\n'.join(parts)

def mail3(inner):
    m = EmailMessage()
    m['Subject'] = 'FW: 견적 문의드립니다'
    m['From'] = addr('우재규', 'jkwoo', 'cheongam.example')
    m['To'] = addr('최시준', 'choi', 'cheongam.example')
    m['Date'] = format_datetime(datetime(2026, 12, 9, 10, 0, tzinfo=KST))
    m.set_content('아래 메일을 첨부로 전달합니다.\n\n확인 부탁드립니다.')
    m.add_attachment(inner, maintype='application', subtype='octet-stream', filename='원본메일.eml')
    return m.as_bytes()

def mail4():
    m = EmailMessage()
    m['Subject'] = '[뉴스레터] 12월 지식재산 소식 — 심사 처리기간 단축 안내'
    m['From'] = addr('지식재산 소식', 'news', 'ip-news.example')
    m['To'] = 'jkwoo@cheongam.example'
    m['Date'] = format_datetime(datetime(2026, 12, 1, 8, 0, tzinfo=KST))
    m.set_content('HTML 메일입니다.')
    paras = ''.join(f'<p style="margin:0 0 12px;font-size:15px;line-height:1.7;color:#333">{k}. 심사 처리기간 단축 시범사업 안내 — 우선심사 신청 요건이 일부 완화되어, 출원인은 선행기술조사 결과를 첨부하면 평균 {k + 2}개월 안에 결과를 받을 수 있습니다. 자세한 기준은 지식재산처 고시를 참고하세요.</p>' for k in range(1, 41))
    html = f'''<!DOCTYPE html><html><head><style>.btn{{display:inline-block;padding:12px 22px;background:#ff2e7e;color:#fff!important;border-radius:6px;text-decoration:none;font-weight:bold}}
    @media (max-width:600px){{.wrap{{width:100%!important}}}}</style></head><body style="margin:0;background:#eef2f5">
    <div style="display:none;max-height:0;overflow:hidden">미리보기 문구 — 이 글은 화면에 보이면 안 됩니다</div>
    <table width="100%" bgcolor="#eef2f5" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table class="wrap" width="720" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #d5dde3">
    <tr><td style="background:#06222e;padding:28px 32px;color:#fff"><h1 style="margin:0;font-size:26px">지식재산 소식 12월호</h1><div style="opacity:.8;font-size:13px;margin-top:6px">구독해 주셔서 감사합니다</div></td></tr>
    <tr><td style="padding:28px 32px"><table width="100%"><tr><td width="50%" valign="top" style="padding-right:12px"><h2 style="font-size:18px;color:#1f3b4d">왼쪽 단</h2><p>두 단 배치 시험입니다. 왼쪽 단의 글이 길어지면 줄이 바뀌어야 합니다.</p></td>
    <td width="50%" valign="top" style="padding-left:12px;border-left:3px solid #ff2e7e"><h2 style="font-size:18px;color:#1f3b4d">오른쪽 단</h2><p>오른쪽 단 글입니다. <a class="btn" href="https://example.com">자세히 보기</a></p></td></tr></table>
    <ol><li>첫째 항목</li><li>둘째 항목</li><li>셋째 항목</li></ol>{paras}</td></tr>
    <tr><td style="background:#f6f8fa;padding:16px 32px;font-size:12px;color:#7a8794">수신 거부는 <a href="https://example.com/unsub">여기</a>를 누르세요.</td></tr></table></td></tr></table></body></html>'''
    m.add_alternative(html, subtype='html')
    return m.as_bytes()

if __name__ == '__main__':
    hw = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else None
    out = {'견적요청_첨부여러개.eml': mail1(hw), '구형_EUC-KR_헤더.eml': mail2()}
    out['전달_메일첨부.eml'] = mail3(out['구형_EUC-KR_헤더.eml'])
    out['뉴스레터_넓은표.eml'] = mail4()
    for n, data in out.items():
        open(os.path.join(HERE, n), 'wb').write(data); print(n, len(data))
