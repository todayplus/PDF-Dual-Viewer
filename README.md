# PDF 듀얼뷰어 (PDF-Dual-Viewer) v1.18.0

특허 실무용 로컬 PDF 뷰어. 본원과 인용발명 여러 건을 나란히 띄워 놓고 하이라이트·비교·대비표 작업을 한다.

## 기능

- 메일(.eml) 열기 (v1.14.0): 본문을 제목·보낸 사람·날짜·첨부 목록과 함께 PDF로 바꿔 열고(글자 선택·검색·형광 표시 가능), PDF·그림(jpg·png·gif·bmp·webp·TIFF 도면) 첨부는 바로 새 카드로, 한글(hwpx)·워드·파워포인트·엑셀·텍스트·html·첨부 메일은 첨부 목록에서 골라 미리보기 카드로. 구형 hwp·doc 등은 저장하거나 윈도우 앱에서 원본 프로그램으로 열기. 외부 이미지·추적 그림은 불러오지 않음
- 메일 옆에 자동 저장 (v1.14.1): eml을 열면 본문 PDF는 같은 폴더에, 첨부는 그 안의 ‘이메일첨부파일’ 폴더에 저장. 다시 열어도 복사본을 만들지 않음(본문 PDF는 파일 ID로, 첨부는 내용 비교로 알아봄)
- 메일 저장 방식 (v1.14.2): 본문 PDF와 첨부를 따로 ‘자동 저장 · 매번 묻기 · 저장 안 함’으로 고르고, 다시 바꿀 때까지 유지. ‘매번 묻기’ 창에서 ‘이 선택을 기억’으로 고정. 도움말 창이나 더보기 → ‘메일 저장 방식’에서 바꿈
- 그림 파일 열기 (v1.15.0): jpg·png·gif·bmp·webp·tif(여러 쪽 TIFF 도면 포함)를 PDF로 바꿔 열기. 영역 형광·메모·비교·대비표·글자 인식은 PDF와 같고, 저장하면 그림은 그대로 두고 ‘이름_표시.pdf’를 새로 만든다. 윈도우 앱은 그림의 ‘연결 프로그램’ 목록에만 추가한다.
- 그림 확대 화질 (v1.15.1): 그림에서 만든 PDF에 /Interpolate를 넣어 확대 시 계단 대신 부드럽게(캔버스 imageSmoothingQuality high), ‘스캔 문서 선명하게’는 밝기 기준 보정 + 확대 배율에 맞춘 언샤프 마스크. 저해상도 그림은 OCR 때 1.5~2배로 키워 읽는다.
- 카드 닫기 메뉴 (v1.16.0): 오른쪽 카드 목록에서 카드를 오른쪽 클릭(길게 누르기·Shift+F10) → 이 문서(탭) 닫기·이 창 닫기·다른 카드 모두 닫기·닫은 문서 다시 열기. 보던 오른쪽 창은 유지, 마지막 카드는 빈 창으로 남김.
- HTML 열기 (v1.17.0): html·htm을 PDF로 바꿔 열기. 윈도우 앱은 숨은 창에서 Chromium printToPDF(전용 세션: HTML 폴더 밖 파일·fetch/XHR·소켓·웹 프레임·팝업·이동·다운로드 차단, 웹에서는 스타일·스크립트·그림·글꼴만), 브라우저는 기존 HTML 배치기(스크립트·외부 파일 없음, 선형 그라데이션 추가). 앱이 배치한 PDF는 Keywords `pdv:sheet`로 표시해 스캔 보정에서 뺀다.
- 새 창으로 꺼내기 (v1.18.0): 카드·창 번호·탭을 앱 밖에 놓으면(포인터 캡처로 창 밖 놓기 감지) 그 문서를 새 앱 창으로 옮긴다(`42-detach.js`). 윈도우 앱은 main.js `detach`/`detach-take`(같은 index.html을 `?w=` 붙여 새 BrowserWindow, 놓은 자리 근처), 웹앱은 `window.open(?w=)` + postMessage 주고받기. 넘기는 것: 파일 경로(윈도우)·파일 핸들/파일·바이트, 저장 안 한 표시, 쪽·배율. 꺼낸 창은 창 수·배치 설정을 저장하지 않는다.
- 창 2개 기본, 최대 10개까지 확장 (단일 / 좌우 / 상하 / 격자 배치, 경계선 드래그로 크기 조절)
- '본원 고정 + 바꿔 보기' 배치: 1번 창 왼쪽 고정, 오른쪽에 다른 창 하나, 나머지 창은 맨 오른쪽 미리보기 카드(현재 쪽 그림)를 눌러 바꾸기 (v1.5.0, v1.5.1부터 기본 배치)
- 창마다 탭, 페이지 미리보기, 목차, 하이라이트 목록
- 자동 업데이트: 앱을 켤 때 깃허브 Releases의 최신 버전을 확인 → ‘지금 업데이트’로 내려받기(.sha256 확인)·조용한 설치·다시 열기, 열려 있던 문서 복원 (v1.7.0)
- 사용설명서(HTML): 도움말 창의 '사용설명서 열기', 시작 메뉴 바로가기 — 앱과 같은 버전으로 함께 갱신 (v1.6.1)
- 인쇄(Ctrl P, 창 머리의 프린터 아이콘): 여러 문서·쪽 범위 선택, 하이라이트 포함, 표시 목록 첨부, 가로 도면은 세로로 돌려 인쇄 — 프린터는 시스템 인쇄 창에서 선택(연결·네트워크 프린터) (v1.6.0)
- 탭 닫기·복원(위쪽 띠 '탭 닫기'): 열린 탭을 창별 체크박스로 골라 닫기·모두 닫기, 최근 닫은 탭을 골라 원래 창·보던 쪽·저장 안 한 표시까지 다시 열기, Ctrl Shift T (v1.4.0)
- 미리보기 패널: 창마다 켜고 끄기(창 번호 옆 아이콘, T), 모든 창 한꺼번에(위쪽 띠 '미리보기', Shift T) (v1.3.1)
- 창 순서 바꾸기: 창 머리(번호·파일 이름)를 끌어 다른 창 앞뒤에 놓기, 탭은 끌어서 순서 변경·다른 창으로 이동 (v1.3.0)
- 하이라이트·밑줄·취소선 + 라벨·메모 → PDF 표준 주석으로 저장 (다른 뷰어에서도 보임)
- 식별번호 [0012] / 청구항 N 바로가기 (다른 창도 같은 번호로 이동)
- 두 문서 비교 (청구항 범위 또는 전체, 단어·글자 단위 차이 표시)
- 청구항 구성요소 용어 일괄 하이라이트 (창별 등장 횟수)
- 대비표 작성 → 엑셀(.xlsx) / 클립보드
- 손 도구(스페이스바·휠 버튼을 누른 채 끌기, M) · 미리보기 패널과 카드 목록 폭 조절
- 특허 업무 모드 켜기·끄기 — 켜면 용어·대비표 버튼과 특허 용어(본원 등), 끄면 위쪽 띠의 "특허 도구" 메뉴 하나로 모으고 일반 문구(기준 문서 등)로 표시
- 스캔 PDF OCR (한국어·영어, 오프라인)
- 페이지 추출·병합, 폴더 열기, 최근 파일, 동기 스크롤, 야간 모드

## 폴더 구성

| 경로 | 내용 |
|---|---|
| `src/index.html` | 화면 구조와 CSS |
| `src/js/00-util.js` | 공통 도구, 파일 열기·저장, PDF.js 설정 |
| `src/js/10-geom.js` | 텍스트 좌표, 주석(pdf-lib) 읽기·쓰기 |
| `src/js/20-pane.js` | 창(Pane)·탭(Tab), 렌더링, 하이라이트 편집, 검색 |
| `src/js/30-features.js` | 번호 이동, 용어, 비교, 대비표, 추출·병합, OCR |
| `src/js/33-render.js` | 변환 엔진: HTML을 숨은 틀에 배치 → 쪽 그림 + 보이지 않는 글자층 PDF (메일 본문·첨부 미리보기) |
| `src/js/34-convert.js` | 첨부 변환: 그림·TIFF → PDF, docx·hwpx·pptx·xlsx·txt·csv·html → 미리보기 HTML, 메일 HTML 정리(외부 연결 차단) |
| `src/js/35-mail.js` | 메일(.eml) 읽기(postal-mime), 본문 PDF, 첨부 카드·첨부 목록·저장·원본 앱 열기 |
| `src/js/40-tabs.js` | 탭 닫기·복원 패널 |
| `src/js/45-print.js` | 인쇄 |
| `src/js/47-update.js` | 업데이트 알림·설치 (윈도우 앱) |
| `src/js/50-ui.js` | 창 배치, 단축키, 초기화 |
| `build.mjs` | 빌드 스크립트 (단일 HTML / 호스팅용 / Electron용) |
| `electron/` | 윈도우 앱 (main.js, updater.js, preload.js, installer.nsi, 아이콘) |
| `t/` | 자동 테스트(Playwright) 스크립트와 테스트용 PDF |
| `t/mail/` | 메일 시험: `mk.py`(시험 메일 만들기), `run.py`(열기·첨부 미리보기), `native.py`(윈도우 앱 경로 흉내), `autosave.py`(메일 옆 자동 저장·다시 열기), `savemode.py`(저장 방식: 자동 저장·매번 묻기·저장 안 함) |
| `t/img/` | 그림 열기 시험: `mk.py`(시험 그림 만들기 — jpg·png·gif·bmp·webp·G4 TIFF 3쪽·LZW TIFF), `run.py`(한꺼번에 열기·쪽 크기·저장 이름·최근 목록), `native.py`(윈도우 앱 경로 흉내 — Ctrl S가 그림 대신 새 PDF로 저장) |
| `t/cardmenu.py` | 카드 오른쪽 클릭 메뉴 시험: 안 보이는 카드·보던 카드 닫기, 다시 열기, 저장 안 한 표시 확인 창, 탭 여러 개, Shift+F10, 다른 카드 모두 닫기, 마지막 카드 빈 창 |
| `t/html/` | HTML 열기 시험: `mk.py`(시험 파일), `run.py`(브라우저 경로 — 쪽·글자·저장 이름·최근 목록), `electron.py`(윈도우 앱 경로 — 임시 폴더에 `npm i electron@45` 후 xvfb로 앱을 띄워 printToPDF 결과와 폴더 밖 파일·fetch 차단 확인) |
| `t/detach.py` | 새 창으로 꺼내기 시험(브라우저 경로): 카드를 창 밖으로 끌어 놓기(안내 띠·저장 안 한 표시 이동), 카드 메뉴로 꺼내기(마지막 카드 빈 창), 꺼낸 창의 탭을 다시 끌어 꺼내기, 원래 창 배치 설정 유지 |
| `manual/manual.html` | 사용설명서 본문 (`{{VERSION}}`·`{{FIG 이름|설명}}`·`{{KEYS}}`·`{{CHANGELOG}}` 자리표시) |
| `manual/shots.py` | 설명서 화면 사진 촬영 → `manual/img/*.webp`, `manual/shots.json`(번호 표시 위치) |
| `manual/changelog.json` | 버전 기록 (맨 위가 현재 버전이어야 빌드됨) |

## 버전과 사용설명서

- 버전은 `electron/package.json`의 `version` 한 곳에서만 바꿉니다. 빌드하면 앱(도움말 창 제목), 설치 파일 이름, 사용설명서 제목·파일 이름에 같은 버전이 들어갑니다.
- 버전을 올릴 때 `manual/changelog.json` 맨 위에 그 버전 항목을 추가합니다(없으면 빌드가 멈춥니다).
- 화면이 바뀌었으면 `node build.mjs` 후 `python3 manual/shots.py`로 사진을 다시 찍고 한 번 더 `node build.mjs`.
- 결과: `dist/manual/PDF 듀얼뷰어 사용설명서 v버전.html` (앱·설치 파일·웹 버전에도 같은 설명서가 들어감)

## 깃허브로 버전 관리·배포

1. `electron/package.json`의 `version`을 올리고, `manual/changelog.json` 맨 위에 그 버전의 바뀐 점을 적습니다.
2. 기록 제목을 `v1.7.0: 바뀐 점`처럼 버전으로 시작해 커밋하고 main에 올립니다.
3. GitHub Actions(`.github/workflows/release.yml`)가
   - 제목이 `vX.Y.Z:`로 시작하는 기록에 같은 이름의 태그를 붙이고,
   - 그 버전의 릴리스가 아직 없으면 윈도우에서 앱·설치 파일·사용설명서를 만들어 **Releases**에 올립니다.
4. 태그(`v1.7.0`)를 직접 올려도 되고, Actions 탭의 **Run workflow**로 시험 빌드를 할 수도 있습니다(릴리스가 이미 있으면 결과는 Artifacts에만 남음).
5. 같은 push로 `.github/workflows/pages.yml`이 웹 버전(`dist/web`, PWA)을 만들어 `gh-pages` 가지에 올립니다.
   주소는 **https://todayplus.github.io/PDF-Dual-Viewer/** 이고, 휴대폰·태블릿·PC에서 홈 화면(바탕 화면)에 앱으로 설치할 수 있습니다.
   처음 한 번은 Settings → Pages 에서 Source를 *Deploy from a branch*, Branch를 `gh-pages` / `(root)`로 맞춰 둡니다.

## 빌드

```bash
npm install                 # 프로젝트 루트
node build.mjs              # dist/local/PDF 듀얼뷰어.html, dist/artifact/, electron/app/index.html 생성

cd electron
npm install
npm run pack                # release/win-unpacked (electron-builder, dir 타깃)
npm run installer           # makensis로 PDF-Dual-Viewer-Setup-<버전>.exe 생성 (버전은 package.json)
```

- 설치 프로그램은 사용자 단위 설치(%LOCALAPPDATA%\Programs\PDFDualViewer)이고, PDF 파일 연결을 등록한다. 메일(.eml)·그림(jpg·png·gif·bmp·webp·tif)·HTML(.html·.htm)은 ‘연결 프로그램’ 목록에만 추가한다(기본 메일 앱·그림 뷰어·브라우저는 그대로).
- 기본 PDF 앱 지정은 설치 마지막 화면에서 열리는 Windows 설정에서 고른다.

## 사용 라이브러리

pdfjs-dist 4.10.38, pdf-lib 1.17.1, diff-match-patch 1.0.5, tesseract.js 7.0.0 + tesseract.js-core 6.1.2 (kor/eng 학습 데이터), postal-mime 4.2.1, JSZip 3.10.2, docx-preview 0.4.1, UTIF.js 3.1.0 + pako 1.0.11 (메일·첨부, 메일을 열 때만 불러옴), Electron 45, electron-builder 26, NSIS 3.09

오픈소스 고지 목록은 `licenses/oss.json`에 있고, 빌드할 때 각 라이브러리의 라이선스 전문(node_modules 또는 `licenses/third_party/`)을 모아 앱의 도움말 → **오픈소스 라이선스** 화면에 넣습니다. 라이브러리를 더하거나 빼면 이 목록도 함께 고칩니다.

## 저작권

© 2026 jkwoo. All rights reserved.
이 저장소의 코드는 오픈소스 라이선스로 배포하지 않습니다. 사용한 오픈소스의 라이선스는 위 고지 목록과 앱의 도움말 → 오픈소스 라이선스를 따릅니다.
