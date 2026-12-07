// Sets the app icon and version details on the Windows exe without Wine (pure JS resource editor).
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const exePath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename === ctx.packager.appInfo.productName ? ctx.packager.executableName || 'PDFDualViewer' : 'PDFDualViewer'}.exe`);
  const file = fs.existsSync(exePath) ? exePath : fs.readdirSync(ctx.appOutDir).filter(f => f.endsWith('.exe')).map(f => path.join(ctx.appOutDir, f))[0];
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, lang, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const v = ctx.packager.appInfo.version.split('.').map(Number);
    vi.setFileVersion(v[0], v[1], v[2], 0, 1033); vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'PDF 듀얼뷰어', ProductName: 'PDF 듀얼뷰어', CompanyName: 'jkwoo', OriginalFilename: path.basename(file), InternalName: 'PDFDualViewer', LegalCopyright: '© 2026 jkwoo' });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
  console.log('  • icon and version info set on', path.basename(file));
};
