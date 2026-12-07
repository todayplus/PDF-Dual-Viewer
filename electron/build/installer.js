// Builds the Windows installer with makensis; the version comes from package.json (one place for app, installer and manual).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { version } = require('../package.json');
const pf86 = process.env['ProgramFiles(x86)'], pf = process.env.ProgramFiles;
const candidates = ['makensis', ...[pf86, pf].filter(Boolean).map(d => path.join(d, 'NSIS', 'makensis.exe')).filter(p => fs.existsSync(p))];
const args = ['-INPUTCHARSET', 'UTF8', `-DVERSION=${version}`, 'installer.nsi'];
for (const bin of candidates) {
  try { execFileSync(bin, args, { stdio: 'inherit', cwd: path.join(__dirname, '..') }); process.exit(0); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
}
console.error('makensis(NSIS)를 찾지 못했습니다. NSIS를 설치하세요: https://nsis.sourceforge.io');
process.exit(1);
