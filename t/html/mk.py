# HTML 열기 시험용 파일 만들기 — python3 t/html/mk.py → t/html/*.html (git에 올리지 않음)
#   보고서.html: 스타일·표·인라인 SVG·옆 폴더 그림(보고서_files/로고.png)·스크립트로 쓰는 문단·바깥 주소 그림
#   옛한글.htm: euc-kr 인코딩, 머리 없는 간단한 문서
#   sub/보안.html: 윈도우 앱 경로에서 폴더 밖 그림·파일 fetch·웹 fetch가 막히는지
import os, struct, zlib
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('보고서_files', exist_ok=True)
def png(w, h, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    ck = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ck(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ck(b'IDAT', zlib.compress(raw)) + ck(b'IEND', b'')
open('보고서_files/로고.png', 'wb').write(png(120, 40, (255, 46, 126)))
open('보고서.html', 'w', encoding='utf-8').write('''<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>주간 업무 보고서 (예시)</title>
<style>
body{font-family:'Malgun Gothic','Noto Sans CJK KR',sans-serif;margin:0;color:#14232c}
header{background:linear-gradient(135deg,#06222e,#0f4a5e);color:#fff;padding:28px 36px;border-radius:0 0 18px 18px}
header h1{margin:0 0 6px;font-size:26px} header p{margin:0;opacity:.8}
.wrap{padding:24px 36px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:0 0 20px}
.card{border:1px solid #d5e3ea;border-radius:12px;padding:14px 16px;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.card b{display:block;font-size:28px;color:#ff2e7e}.badge{display:inline-block;padding:2px 10px;border-radius:99px;background:#dff1f7;color:#0f4a5e;font-size:12px}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e3ecf0;padding:8px 10px;text-align:left}th{background:#f2f8fa}tr:nth-child(even) td{background:#fafcfd}
</style></head><body>
<header><img src="보고서_files/로고.png" alt="로고" style="float:right;border-radius:6px"><h1>주간 업무 보고서</h1><p>가상 예시 · 2026년 12월 넷째 주</p></header>
<div class="wrap">
<div class="cards"><div class="card">초안 작성<b>6건</b><span class="badge">명세서</span></div><div class="card">의견서 제출<b>3건</b><span class="badge">OA</span></div><div class="card">출원<b>4건</b><span class="badge">특허·디자인</span></div></div>
<h2>처리 현황</h2>
<table><tr><th>구분</th><th>사건</th><th>상태</th><th>기한</th></tr>
<tr><td>명세서</td><td>가상 사건 A — 접이식 거치대</td><td>초안 송부</td><td>12.28</td></tr>
<tr><td>OA</td><td>가상 사건 B — 영상 분석 장치</td><td>검토보고서 작성</td><td>01.05</td></tr>
<tr><td>출원</td><td>가상 사건 C — 친환경 포장 용기</td><td>출원 완료</td><td>—</td></tr></table>
<h2>월별 추이</h2>
<svg width="520" height="160" viewBox="0 0 520 160"><rect x="0" y="0" width="520" height="160" fill="#f7fbfc"/>
<g fill="#0f4a5e"><rect x="30" y="80" width="50" height="60"/><rect x="110" y="60" width="50" height="80"/><rect x="190" y="40" width="50" height="100"/><rect x="270" y="70" width="50" height="70"/></g>
<rect x="350" y="20" width="50" height="120" fill="#ff2e7e"/><text x="30" y="155" font-size="12">9월 · 10월 · 11월 · 12월 · 이번 달</text></svg>
<h2>메모</h2><p id="js">스크립트가 실행되지 않으면 이 문장이 그대로 보입니다.</p>
<p>바깥 주소 그림: <img src="https://example.com/chart.png" width="160" height="40" alt="바깥 그림"></p>
<script>document.getElementById('js').textContent = '이 문장은 스크립트가 쓴 문장입니다 (윈도우 앱에서만 보임).';</script>
</div></body></html>''')
open('옛한글.htm', 'wb').write('<html><head><meta http-equiv="Content-Type" content="text/html; charset=euc-kr"></head><body><h1>euc-kr 문서</h1><p>한글 인코딩이 euc-kr인 옛 웹 문서입니다. 글자가 깨지지 않아야 합니다.</p></body></html>'.encode('euc-kr'))
os.makedirs('sub', exist_ok=True)
open('sub/보안.html', 'w', encoding='utf-8').write('''<!doctype html><meta charset="utf-8"><body><h1>보안 시험</h1>
<p>옆 폴더 밖 그림: <img src="../보고서_files/로고.png" onload="document.getElementById('r1').textContent='상위폴더그림=열림'" onerror="document.getElementById('r1').textContent='상위폴더그림=막힘'"></p><p id="r1">상위폴더그림=?</p>
<p id="r2">파일fetch=?</p><p id="r3">웹fetch=?</p>
<script>
fetch('../보고서.html').then(r=>r.text()).then(t=>{document.getElementById('r2').textContent='파일fetch=열림 '+t.length}).catch(e=>{document.getElementById('r2').textContent='파일fetch=막힘'});
fetch('https://registry.npmjs.org/').then(r=>{document.getElementById('r3').textContent='웹fetch=열림 '+r.status}).catch(e=>{document.getElementById('r3').textContent='웹fetch=막힘'});
</script></body>''')
print('ok')
