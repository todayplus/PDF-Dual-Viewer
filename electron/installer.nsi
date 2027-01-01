; PDF 듀얼뷰어 — per-user Windows installer (no admin rights needed)
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APPNAME "PDF 듀얼뷰어"
!define APPID "PDFDualViewer"
!ifndef VERSION
  !error "VERSION is passed by npm run installer (from package.json)"
!endif
!define EXE "PDFDualViewer.exe"
!define PROGID "PDFDualViewer.pdf"
!define PROGID_EML "PDFDualViewer.eml"
!define PROGID_IMG "PDFDualViewer.image"
!define PROGID_HTML "PDFDualViewer.html"
!define PROGID_HLT "PDFDualViewer.hlt"
!define SRC "release\win-unpacked"
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPID}"

Name "${APPNAME}"
OutFile "release\PDF-Dual-Viewer-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APPID}"
InstallDirRegKey HKCU "Software\${APPID}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${APPNAME} ${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow

!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${APPNAME} 설치"
!define MUI_WELCOMEPAGE_TEXT "두 PDF를 나란히 보며 형광펜·비교·대비표를 만드는 PC용 뷰어입니다.$\r$\n$\r$\n관리자 권한 없이 이 사용자 계정에만 설치되며, PDF·메일(eml)·그림·HTML·특허 문서(hlt) 파일의 '연결 프로그램'에 ${APPNAME}가 추가됩니다.$\r$\n$\r$\n다음을 눌러 계속하세요."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "${APPNAME} 실행"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "PDF를 두 번 누르면 이 앱으로 열리게 설정 (Windows 설정 열기)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION OpenDefaultApps

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_KOREAN} "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileDescription" "${APPNAME} 설치 프로그램"
VIAddVersionKey /LANG=${LANG_KOREAN} "CompanyName" "jkwoo"
VIAddVersionKey /LANG=${LANG_KOREAN} "LegalCopyright" "© 2026 jkwoo"
VIAddVersionKey /LANG=${LANG_KOREAN} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_KOREAN} "ProductVersion" "${VERSION}"

!macro CloseRunningApp
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${EXE}" /NH | find /I "${EXE}"'
  Pop $0
  Pop $1
  StrCmp $0 "0" 0 +5
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "${APPNAME}가 실행 중입니다.$\r$\n확인을 누르면 앱을 닫고 계속합니다. (저장하지 않은 표시는 앱이 보관해 두었다가 다시 열 때 복원합니다)" /SD IDOK IDOK +2
    Abort
    nsExec::Exec 'taskkill /IM ${EXE} /F'
    Sleep 1000
!macroend

Function .onInit
  !insertmacro CloseRunningApp
FunctionEnd

Function un.onInit
  !insertmacro CloseRunningApp
FunctionEnd

; started by the app's updater as "Setup.exe /S /UPDATE": open the new version when done
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/UPDATE" $R1
  IfErrors +2 0
    Exec '"$INSTDIR\${EXE}"'
FunctionEnd

Function OpenDefaultApps
  ExecShell "open" "ms-settings:defaultapps?registeredAppUser=PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4"
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  File "/oname=pdf.ico" "build\pdf.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  File "/oname=$INSTDIR\${APPNAME} 사용설명서.html" "app\manual.html"
  CreateShortcut "$SMPROGRAMS\${APPNAME} 사용설명서.lnk" "$INSTDIR\${APPNAME} 사용설명서.html"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0

  ; PDF file association for this user: appears under "연결 프로그램" and in Windows default apps
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "PDF 문서"
  WriteRegStr HKCU "Software\Classes\${PROGID}" "FriendlyTypeName" "PDF 문서"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\pdf.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.pdf\OpenWithProgids" "${PROGID}" ""
  ; mail (.eml): only listed under "연결 프로그램" — the mail program stays the default
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}" "" "메일 (eml)"
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}" "FriendlyTypeName" "메일 (eml)"
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_EML}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.eml\OpenWithProgids" "${PROGID_EML}" ""
  ; pictures (jpg·png·tif …): only listed under "연결 프로그램" — the picture viewer stays the default
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}" "" "그림"
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}" "FriendlyTypeName" "그림"
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_IMG}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.jpg\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.jpeg\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.jfif\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.png\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.gif\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.bmp\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.webp\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.tif\OpenWithProgids" "${PROGID_IMG}" ""
  WriteRegStr HKCU "Software\Classes\.tiff\OpenWithProgids" "${PROGID_IMG}" ""
  ; HTML pages: only listed under "연결 프로그램" — the web browser stays the default
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}" "" "웹 문서"
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}" "FriendlyTypeName" "웹 문서"
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_HTML}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.html\OpenWithProgids" "${PROGID_HTML}" ""
  WriteRegStr HKCU "Software\Classes\.htm\OpenWithProgids" "${PROGID_HTML}" ""
  ; patent documents (.hlt, 지식재산처 서식작성기): only listed under "연결 프로그램" — the office's writer stays the default
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}" "" "특허 문서 (hlt)"
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}" "FriendlyTypeName" "특허 문서 (hlt)"
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_HLT}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.hlt\OpenWithProgids" "${PROGID_HLT}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".pdf" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".eml" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".jpg" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".jpeg" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".jfif" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".png" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".gif" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".bmp" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".webp" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".tif" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".tiff" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".html" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".htm" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".hlt" ""
  WriteRegStr HKCU "Software\${APPID}\Capabilities" "ApplicationName" "${APPNAME}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities" "ApplicationDescription" "두 PDF를 나란히 보며 형광펜·비교·대비표를 만드는 뷰어 (메일 eml·첨부·그림·HTML·특허 문서 hlt도 열기)"
  WriteRegStr HKCU "Software\${APPID}\Capabilities" "ApplicationIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".pdf" "${PROGID}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".eml" "${PROGID_EML}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".jpg" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".jpeg" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".jfif" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".png" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".gif" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".bmp" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".webp" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".tif" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".tiff" "${PROGID_IMG}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".html" "${PROGID_HTML}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".htm" "${PROGID_HTML}"
  WriteRegStr HKCU "Software\${APPID}\Capabilities\FileAssociations" ".hlt" "${PROGID_HLT}"
  WriteRegStr HKCU "Software\RegisteredApplications" "${APPNAME}" "Software\${APPID}\Capabilities"
  WriteRegStr HKCU "Software\${APPID}" "InstallDir" "$INSTDIR"

  ; Add/remove programs entry
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegStr HKCU "${UNINST}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "jkwoo"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINST}" "EstimatedSize" "$0"
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME} 사용설명서.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "${PROGID}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_EML}"
  DeleteRegValue HKCU "Software\Classes\.eml\OpenWithProgids" "${PROGID_EML}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.jpg\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.jpeg\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.jfif\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.png\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.gif\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.bmp\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.webp\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.tif\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegValue HKCU "Software\Classes\.tiff\OpenWithProgids" "${PROGID_IMG}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_HTML}"
  DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "${PROGID_HTML}"
  DeleteRegValue HKCU "Software\Classes\.htm\OpenWithProgids" "${PROGID_HTML}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_HLT}"
  DeleteRegValue HKCU "Software\Classes\.hlt\OpenWithProgids" "${PROGID_HLT}"
  DeleteRegKey HKCU "Software\Classes\Applications\${EXE}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${APPNAME}"
  DeleteRegKey HKCU "Software\${APPID}"
  DeleteRegKey HKCU "${UNINST}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
