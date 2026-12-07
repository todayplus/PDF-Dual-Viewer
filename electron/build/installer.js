// Builds the Windows installer with makensis; the version comes from package.json (one place for app, installer and manual).
const { execFileSync } = require('child_process');
const path = require('path');
const { version } = require('../package.json');
execFileSync('makensis', ['-INPUTCHARSET', 'UTF8', `-DVERSION=${version}`, 'installer.nsi'], { stdio: 'inherit', cwd: path.join(__dirname, '..') });
