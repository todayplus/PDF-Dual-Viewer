/* ---------- 메일(.eml) 열기: 본문은 PDF로 바꿔 창(카드)에, PDF·그림 첨부는 새 카드로, 문서 첨부는 첨부 목록에서 골라 미리보기 ---------- */
const MAILS = new Map(); let MAILSEQ = 0;
const isMailName = n => /\.eml$/i.test(String(n || ''));
const IMG_EXT = 'jpe?g|jfif|png|gif|bmp|webp|tiff?';   // pictures open as a PDF made from them (34-convert imagePdf)
const isImgName = n => new RegExp(`\\.(${IMG_EXT})$`, 'i').test(String(n || ''));
const isHtmlName = n => /\.html?$/i.test(String(n || ''));   // HTML pages open as a PDF made from them (34-convert htmlEntry)
const isHltName = n => /\.hlt$/i.test(String(n || ''));     // 지식재산처 서식작성기 문서 (.hlt) → PDF (36-hlt)
const isDocName = n => /\.(pdf|eml)$/i.test(String(n || '')) || isImgName(n) || isHtmlName(n) || isHltName(n);
// file types the Windows app may hand to their own program (never scripts or programs)
const NATIVE_OPEN_RE = /\.(pdf|hlt|hwp|hwpx|hwt|doc|docx|dot|dotx|rtf|odt|ppt|pptx|pps|ppsx|odp|xls|xlsx|xlsm|csv|ods|txt|log|md|jpe?g|png|gif|bmp|tiff?|webp|eml)$/i;
const MIME_EXT = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/bmp': '.bmp', 'image/webp': '.webp', 'image/tiff': '.tif', 'text/plain': '.txt', 'text/html': '.html', 'text/csv': '.csv', 'message/rfc822': '.eml', 'text/calendar': '.ics', 'application/zip': '.zip' };
const extFor = mime => MIME_EXT[String(mime || '').toLowerCase().split(';')[0].trim()] || '';
const safeFileName = n => String(n || '').replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').replace(/[\\/:*?"<>|]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(-180);

/* Korean mail systems still send raw EUC-KR (not encoded-word) in headers and attachment names; the parser reads header
   bytes as UTF-8, so turn such header lines into UTF-8 first. Only header blocks are touched (message head, and part heads
   after a declared boundary), never body lines. */
function fixMailHeaders(u8) {
  const utf8 = new TextDecoder('utf-8', { fatal: true }), kr = new TextDecoder('euc-kr'), enc = new TextEncoder();
  const bounds = new Set(), out = []; let pos = 0, head = true, changed = false;
  while (pos < u8.length) {
    let e = u8.indexOf(10, pos); e = e < 0 ? u8.length : e + 1;
    const line = u8.subarray(pos, e); pos = e;
    let hi = false; for (let i = 0; i < line.length; i++) if (line[i] > 127) { hi = true; break; }
    if (head) {
      if (line.length <= 2 && (line[0] === 10 || line[0] === 13)) head = false;
      else if (hi) { try { utf8.decode(line); } catch { out.push(enc.encode(kr.decode(line))); changed = true; continue; } }
      else { const m = /boundary\s*=\s*"?([^";\r\n]+)"?/i.exec(new TextDecoder('latin1').decode(line)); if (m) bounds.add('--' + m[1].trim()); }
    } else if (!hi && line[0] === 45 && line[1] === 45 && bounds.size) {
      if (bounds.has(new TextDecoder('latin1').decode(line).trim())) head = true;
    }
    out.push(line);
  }
  if (!changed) return u8;
  const all = new Uint8Array(out.reduce((a, l) => a + l.length, 0)); let o = 0; for (const l of out) { all.set(l, o); o += l.length; }
  return all;
}
const addrText = a => !a ? '' : Array.isArray(a) ? a.map(addrText).filter(Boolean).join(', ') : a.group ? `${a.name ? a.name + ': ' : ''}${addrText(a.group)}` : a.name && a.address ? `${a.name} <${a.address}>` : a.name || a.address || '';
function mailDate(s) { const d = new Date(s); return isNaN(d) ? String(s || '') : new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full', timeStyle: 'short' }).format(d); }
function findMailTab(mkey) { for (const P of panes) for (const t of P.tabs) if (t.entry?.mkey === mkey) return { P, t }; return null; }
const attOpen = (M, a) => !!(findMailTab(`${M.key}#${a.i}`) || findMailTab(`${M.key}#${a.i}#body`));
function focusTab({ P, t }) { P.switchTo(t); showRight(P); setActive(P.i); }

async function loadMail(u8, src, key) {
  await officeLibs();
  const m = await PostalMime.parse(fixMailHeaders(u8), { attachmentEncoding: 'arraybuffer' });
  const id = 'm' + (++MAILSEQ), cid = new Map();
  const atts = (m.attachments || []).map((a, i) => {
    const c = a.content;
    const bytes = c instanceof ArrayBuffer ? new Uint8Array(c) : c instanceof Uint8Array ? c : ArrayBuffer.isView(c) ? new Uint8Array(c.buffer, c.byteOffset, c.byteLength) : new TextEncoder().encode(String(c ?? ''));
    let name = safeFileName(a.filename);
    if (!name) name = `첨부${i + 1}${extFor(a.mimeType)}`;
    else if (!extOf(name) && extFor(a.mimeType)) name += extFor(a.mimeType);
    const att = { i, name, mime: (a.mimeType || '').split(';')[0].trim(), size: bytes.length, bytes, ...attKind(name, a.mimeType) };
    const ck = String(a.contentId || '').replace(/^<|>$/g, '').trim();
    if (ck) cid.set(ck, { bytes, mime: /^image\//.test(att.mime) ? att.mime : MIME_OF[extOf(name)] || 'image/png', att, used: false });
    return att;
  });
  const c = m.html ? cleanHtml(m.html, cid) : null;
  for (const v of cid.values()) if (v.used) v.att.inline = true;
  const list = atts.filter(a => !a.inline);
  for (const a of list) if (a.kind === 'img' && a.size < 8192) a.small = true;   // signature icons and the like: listed, not opened by themselves
  const subject = m.subject || '';
  const d = new Date(m.date);
  const M = { id, key, src, hash: await contentId('mail', u8), subject, from: addrText(m.from), to: addrText(m.to), cc: addrText(m.cc), date: m.date || '', dateObj: isNaN(d) ? null : d, atts: list, blocked: c?.blocked || 0, c, text: m.text || '' };
  const nm = isMailName(src.name) ? src.name : `${safeFileName(subject).slice(0, 80) || '메일'}.eml`;
  M.body = { name: nm + '.pdf', make: () => mailPdf(M), mkey: key + '#body', mailId: id, kind: 'mail', norecent: true, loadMsg: '메일 본문을 PDF로 만드는 중…' };
  MAILS.set(id, M);
  return M;
}

async function mailPdf(M) {
  const td = 'font-size:13px;line-height:1.5;padding:2px 0;vertical-align:top;border:0;background:none';
  const row = (k, v) => v ? `<tr><td style="${td};color:#5b6b78;padding-right:14px;white-space:nowrap">${k}</td><td style="${td};color:#111;word-break:break-all">${esc(v)}</td></tr>` : '';
  const attTxt = M.atts.map(a => `${a.name} (${fmtSize(a.size)})`).join(', ');
  const head = `<div style="font-family:${BASE_FONT};color:#111;margin:0 0 18px;padding:0 0 12px;border-bottom:2px solid #1f3b4d;line-height:1.5;text-align:left">`
    + `<div style="font-size:20px;font-weight:700;line-height:1.35;margin:0 0 8px;word-break:break-all">${esc(M.subject || '(제목 없음)')}</div>`
    + `<table style="border-collapse:collapse;margin:0;width:auto;border:0">${row('보낸 사람', M.from)}${row('받는 사람', M.to)}${row('참조', M.cc)}${row('날짜', mailDate(M.date))}${row('첨부', attTxt)}</table>`
    + (M.blocked ? `<div style="font-size:12px;color:#8a5a00;margin-top:6px">외부 이미지 ${M.blocked}개는 표시하지 않았습니다 (보낸 쪽이 메일 열람 여부를 알 수 없도록 막음).</div>` : '') + '</div>';
  const body = M.c ? `<div class="pdv-mail" style="${esc(M.c.bodyStyle)}">${M.c.body}</div>`
    : `<div style="white-space:pre-wrap;word-break:break-word;font-size:14px">${esc(M.text)}</div>`;
  return sheetPdf({ html: sheetDoc(head + body, { head: M.c?.styles || '' }) }, { title: M.subject || M.src.name, author: M.from, subject: M.subject, date: M.dateObj, id: M.hash });
}

function attEntry(M, a) {
  if (a.entry) return a.entry;
  if (a.kind === 'mail') return a.entry = { name: isMailName(a.name) ? a.name : a.name + '.eml', bytes: a.bytes, path: '', nested: `${M.key}#${a.i}`, norecent: true };
  const name = a.kind === 'pdf' && /\.pdf$/i.test(a.name) ? a.name : a.name + '.pdf';
  return a.entry = { ...(a.kind === 'pdf' && a.saved ? a.saved : {}), name, make: () => attachmentPdf(a, { title: a.name, date: M.dateObj }), mkey: `${M.key}#${a.i}`, mailId: M.id, att: a.i, kind: a.kind, prev: a.mode === 'prev', norecent: true, loadMsg: a.mode === 'prev' ? `${a.label} 미리보기 만드는 중…` : a.kind === 'img' ? '그림을 PDF로 바꾸는 중…' : a.kind === 'hlt' ? '특허 문서(HLT)를 PDF로 바꾸는 중…' : '첨부 여는 중…' };
}

/* ---------- 메일 옆에 저장: 본문 PDF는 메일과 같은 폴더에, 첨부는 그 안의 '이메일첨부파일' 폴더에 ----------
   Opening the same mail again does not make copies: the body PDF is recognised by its file ID (made from the mail itself,
   kept when marks are saved into it) and an attachment already there with the same content is left as it is.
   A file of the same name with other content is kept, and the new one gets ' (2)'. */
const ATT_DIR = '이메일첨부파일';
const MAIL_DIRS = [];   // web: folders picked for saving in this session
/* 저장 방식 — 본문 PDF와 첨부를 따로: auto 자동 저장 · ask 매번 묻기 · never 저장 안 함. 고르면 다시 바꿀 때까지 유지(이 기기에 보관) */
const MAIL_MODES = ['auto', 'ask', 'never'], MODE_LABEL = { auto: '자동 저장', ask: '매번 묻기', never: '저장 안 함' };
function mailMode(k) {   // k: 'pdf' | 'att'
  const v = LS.get(k === 'pdf' ? 'mailPdf' : 'mailAtt', null);
  return MAIL_MODES.includes(v) ? v : LS.get('mailSave', true) === false ? 'never' : 'auto';   // v1.14.1 kept one on/off switch
}
const setMailMode = (k, v) => { if (MAIL_MODES.includes(v)) LS.set(k === 'pdf' ? 'mailPdf' : 'mailAtt', v); };
function mailModeHtml(p) {
  const row = (k, title) => `<div class="ms-row"><span>${title}</span>${MAIL_MODES.map(v => `<label><input type="radio" name="${p}-m${k}" value="${v}"${mailMode(k) === v ? ' checked' : ''}> ${MODE_LABEL[v]}</label>`).join('')}</div>`;
  return `<div class="ms-set"><b>메일(eml)을 열 때 메일이 있는 폴더에 저장</b>${row('pdf', '본문 PDF (메일 옆)')}${row('att', `첨부 (‘${ATT_DIR}’ 폴더)`)}</div>`;
}
function applyMailModeForm(p) { for (const k of ['pdf', 'att']) setMailMode(k, dialog.form[`${p}-m${k}`]); }
const mailModeText = () => `본문 PDF ${MODE_LABEL[mailMode('pdf')]} · 첨부 ${MODE_LABEL[mailMode('att')]}`;
async function mailSaveSettings() {
  const v = await dialog({
    title: '메일 저장 방식',
    html: `${mailModeHtml('s')}<p class="tip"><b>자동 저장</b>은 묻지 않고 저장하고, <b>매번 묻기</b>는 메일을 열 때마다 묻고, <b>저장 안 함</b>은 아무 파일도 만들지 않습니다. 고른 방식은 다시 바꿀 때까지 유지됩니다. 전에 만들어 둔 본문 PDF는 어느 방식이든 그 파일로 열립니다(저장한 표시 그대로).</p>`,
    buttons: [{ label: '취소', value: null }, { label: '저장', value: true, primary: true }],
  });
  if (v) { applyMailModeForm('s'); toast('메일 저장 방식: ' + mailModeText(), 4000); }
}
function pdfIdOf(u8) {
  const s = new TextDecoder('latin1').decode(u8.subarray(Math.max(0, u8.length - 65536)));
  const m = [...s.matchAll(/\/ID\s*\[\s*<([0-9A-Fa-f]+)>/g)].pop();
  return m ? m[1].toUpperCase() : '';
}
const attFileName = a => extOf(a.name) ? a.name : a.name + (extFor(a.mime) || '.dat');
function nativeFolder(file) {   // Windows app: the folder of the mail's path
  const i = Math.max(file.lastIndexOf('\\'), file.lastIndexOf('/')); if (i <= 0) return null;
  const dir = file.slice(0, i), sep = file[i], join = (...p) => p.join(sep);
  return {
    where: dir, label: baseName(dir) || dir,
    read: async n => { try { return new Uint8Array(await NATIVE.read(join(dir, n))); } catch { return null; } },
    ref: async n => ({ native: join(dir, n) }),
    save: async (n, bytes, sub) => { const r = await NATIVE.saveInto(sub ? join(dir, sub) : dir, n, bytes, { mkdir: !!sub, same: true }); return { ref: { native: r.path }, name: baseName(r.path), same: !!r.same }; },
    show: NATIVE.showFolder ? s => NATIVE.showFolder(s ? join(dir, s) : dir) : null,
  };
}
async function webSaveUnique(dh, name, bytes) {
  const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let k = 1; k < 1000; k++) {
    const n = k === 1 ? name : `${base} (${k})${ext}`;
    let fh = null;
    try { fh = await dh.getFileHandle(n); } catch (er) { if (er.name === 'TypeMismatchError') continue; if (er.name !== 'NotFoundError') throw er; }
    if (fh) {
      const f = await fh.getFile();
      if (f.size === bytes.length) { const b = new Uint8Array(await f.arrayBuffer()); let same = true; for (let i = 0; i < b.length; i++) if (b[i] !== bytes[i]) { same = false; break; } if (same) return { handle: fh, name: n, same: true }; }
      continue;
    }
    fh = await dh.getFileHandle(n, { create: true });
    const w = await fh.createWritable(); await w.write(bytes); await w.close();
    return { handle: fh, name: n, same: false };
  }
  throw new Error('같은 이름의 파일이 너무 많습니다');
}
function webFolder(dh) {   // browser: a folder handle with write permission
  return {
    where: dh.name, label: dh.name,
    read: async n => { try { return new Uint8Array(await (await (await dh.getFileHandle(n)).getFile()).arrayBuffer()); } catch { return null; } },
    ref: async n => ({ handle: await dh.getFileHandle(n) }),
    save: async (n, bytes, sub) => { const d = sub ? await dh.getDirectoryHandle(sub, { create: true }) : dh; const r = await webSaveUnique(d, safeFileName(n) || 'file.dat', bytes); return { ref: { handle: r.handle }, name: r.name, same: r.same }; },
    show: null,
  };
}
const canWrite = async dh => { try { return (await dh.queryPermission({ mode: 'readwrite' })) === 'granted'; } catch { return false; } };
/* the folder the mail sits in: a path in the Windows app; in the browser a folder handle that holds the file (from 폴더 열기 or an earlier pick) */
async function mailFolder(e) {
  if (e.native) return NATIVE?.saveInto ? nativeFolder(e.native) : null;
  if (!window.showDirectoryPicker) return null;
  if (e.handle) for (const dh of [...MAIL_DIRS, S.dir?.src].filter(d => d?.resolve)) {
    try {
      const parts = await dh.resolve(e.handle); if (!parts) continue;
      let d = dh; for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
      return await canWrite(d) ? webFolder(d) : { ask: 'perm', dh: d };
    } catch { }
  }
  return { ask: 'pick' };
}
const bodyPdfName = M => (safeFileName(M.src.name.replace(/\.eml$/i, '')) || '메일') + '.pdf';
/* a body PDF made from this mail before (same file ID; maybe 'name (2).pdf' when the name was taken): open that file as it is */
async function reuseBody(M, F) {
  const n0 = bodyPdfName(M), dot = n0.lastIndexOf('.');
  for (let k = 1; k <= 5; k++) {
    const n = k === 1 ? n0 : `${n0.slice(0, dot)} (${k})${n0.slice(dot)}`, old = await F.read(n);
    if (!old) break;
    if (pdfIdOf(old) === M.hash) { Object.assign(M.body, await F.ref(n), { name: n, bytes: old }); return n; }
  }
  return '';
}
/* 매번 묻기: which of the asked items to save now, and whether to keep that answer */
async function askMailSave(M, e, o) {
  const n = M.atts.length;
  const auto = [o.autoPdf ? '본문 PDF' : '', o.autoAtt ? `첨부 ${n}개` : ''].filter(Boolean).join('와 ');
  const v = await dialog({
    title: '메일 저장',
    html: `<p><b>${esc(e.name)}</b>을(를) 메일이 있는 폴더에 저장할까요?</p>`
      + (o.pdf ? `<label class="chk"><input type="checkbox" id="ms-pdf" checked> <b>본문 PDF</b> — 메일 옆에 ‘${esc(bodyPdfName(M))}’</label>` : '')
      + (o.att ? `<label class="chk"><input type="checkbox" id="ms-att" checked> <b>첨부 ${n}개</b> — 같은 폴더 안의 ‘${ATT_DIR}’ 폴더에</label>` : '')
      + (auto ? `<p class="tip">${auto}는 ‘자동 저장’으로 정해져 있어 함께 저장됩니다.</p>` : '')
      + `<label class="chk"><input type="checkbox" id="ms-keep"> 이 선택을 기억하고 다음부터 묻지 않기</label>`
      + (o.web ? '<p class="tip">저장을 누르면 이어서 이 메일이 있는 폴더를 고릅니다(브라우저는 처음 한 번 폴더를 묻습니다).</p>' : '')
      + '<p class="tip">저장 방식은 도움말(?) 창이나 더보기 → ‘메일 저장 방식’에서 언제든 바꿀 수 있습니다.</p>',
    buttons: [{ label: '저장 안 함', value: 'no' }, { label: '저장', value: 'yes', primary: true }],
  });
  const f = dialog.form, yes = v === 'yes';
  const r = { pdf: yes && o.pdf && f['ms-pdf'] !== false, att: yes && o.att && f['ms-att'] !== false };
  if (v && f['ms-keep']) {
    if (o.pdf) setMailMode('pdf', r.pdf ? 'auto' : 'never');
    if (o.att) setMailMode('att', r.att ? 'auto' : 'never');
    toast(`앞으로 ${mailModeText()} (도움말 창에서 바꿀 수 있음)`, 4500);
  }
  return r;
}
async function askMailFolder(e, need, direct = false) {
  const perm = need.ask === 'perm';
  const v = direct || await dialog({
    title: '메일 PDF·첨부 저장',
    html: perm ? `<p><b>${esc(e.name)}</b>의 본문 PDF를 이 메일이 있는 <b>${esc(need.dh.name)}</b> 폴더에, 첨부를 그 안의 ‘${ATT_DIR}’ 폴더에 저장하려면 쓰기 허용이 필요합니다.</p>`
      : `<p><b>${esc(e.name)}</b>의 본문 PDF와 첨부를 저장할 폴더(이 메일이 있는 폴더)를 골라 주세요. 본문 PDF는 그 폴더에, 첨부는 그 안의 ‘${ATT_DIR}’ 폴더에 저장됩니다.</p><p class="tip">브라우저는 끌어다 놓은 파일이 어느 폴더에 있는지 알려 주지 않아 처음 한 번은 직접 골라야 합니다. 같은 폴더의 다른 메일은 다시 묻지 않습니다. 윈도우 앱에서는 묻지 않고 바로 저장됩니다.</p>`,
    buttons: [{ label: '이번엔 저장 안 함', value: null }, { label: perm ? '저장 허용' : '폴더 고르기', value: true, primary: true }],
  });
  if (!v) return null;
  try {
    if (perm) return (await need.dh.requestPermission({ mode: 'readwrite' })) === 'granted' ? webFolder(need.dh) : null;
    const dh = await showDirectoryPicker({ id: 'pdv-mail', mode: 'readwrite' });
    MAIL_DIRS.unshift(dh);
    const parts = e.handle ? await dh.resolve(e.handle).catch(() => null) : null;   // the mail may sit in a sub folder of the picked one
    let d = dh; if (parts?.length > 1) for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
    return webFolder(d);
  } catch (er) { if (er?.name !== 'AbortError') toast('그 폴더에 저장할 수 없습니다: ' + (er?.message || er), 4500); return null; }
}
async function mailAutoSave(M, F, P, want = { pdf: true, att: true }) {
  const res = { F, pdf: '', reused: false, saved: 0, same: 0, failed: [] };
  if (want.pdf) try {
    const pdfName = bodyPdfName(M), had = await reuseBody(M, F);
    if (had) { res.pdf = had; res.reused = true; }   // made before (maybe with marks saved in it)
    else {
      P.showLoad('메일 본문을 PDF로 만드는 중…');
      const bytes = M.body.bytes || await M.body.make(), r = await F.save(pdfName, bytes);
      Object.assign(M.body, r.ref, { name: r.name, bytes }); res.pdf = r.name; res.reused = r.same;
    }
  } catch (er) { console.warn(er); res.failed.push('본문 PDF'); }
  if (want.att && M.atts.length) P.showLoad(`첨부 ${M.atts.length}개를 ‘${ATT_DIR}’ 폴더에 저장하는 중…`);
  if (want.att) for (const a of M.atts) {
    try { const r = await F.save(attFileName(a), a.bytes, ATT_DIR); a.saved = r.ref; r.same ? res.same++ : res.saved++; }
    catch (er) { console.warn(er); res.failed.push(a.name); }
  }
  return M.folder = res;
}
function savedText(r) {
  if (!r) return '';
  const parts = [];
  if (r.pdf) parts.push(`${r.pdf}${r.reused ? '(이미 있음)' : ''}`);
  const n = r.saved + r.same;
  if (n) parts.push(`첨부 ${n}개 → ‘${ATT_DIR}’${r.same ? `(${r.same}개는 이미 있음)` : ''}`);
  return (parts.length ? `‘${r.F.label}’ 폴더에 저장: ${parts.join(', ')}` : '') + (r.failed.length ? ` · 저장 못 함 ${r.failed.length}개(${r.failed.slice(0, 2).join(', ')}${r.failed.length > 2 ? ' 등' : ''})` : '');
}

/* what to save next to the mail, by the 저장 방식 of the body PDF and of the attachments */
async function mailSaveFlow(M, e, P) {
  const pm = mailMode('pdf'), am = M.atts.length ? mailMode('att') : 'never';
  let F = await mailFolder(e);
  // a body PDF made from this mail before opens as that file (with its saved marks), whatever the setting — nothing is written
  let reused = F && !F.ask ? await reuseBody(M, F) : '';
  let wantPdf = !reused && pm !== 'never', wantAtt = am !== 'never', asked = false;
  if (!F && (wantPdf || wantAtt)) return null;
  if ((wantPdf && pm === 'ask') || (wantAtt && am === 'ask')) {
    const r = await askMailSave(M, e, { pdf: wantPdf && pm === 'ask', att: wantAtt && am === 'ask', autoPdf: wantPdf && pm === 'auto', autoAtt: wantAtt && am === 'auto', web: !!F?.ask });
    if (pm === 'ask') wantPdf = wantPdf && r.pdf;
    if (am === 'ask') wantAtt = wantAtt && r.att;
    asked = true;
  }
  if (!wantPdf && !wantAtt) return reused ? (M.folder = { F, pdf: reused, reused: true, saved: 0, same: 0, failed: [] }) : null;
  if (F.ask) {
    F = await askMailFolder(e, F, asked);   // just answered '저장': straight to the folder picker / permission prompt
    if (!F) return null;
    if (wantPdf && (reused = await reuseBody(M, F))) wantPdf = false;
  }
  try {
    const res = await mailAutoSave(M, F, P, { pdf: wantPdf, att: wantAtt });
    if (reused) { res.pdf = reused; res.reused = true; }
    return res;
  } finally { P.hideLoad(); }
}

/* an .eml from a file, the folder list, a drop or another mail's attachments */
async function openMailEntry(P, e) {
  P.showLoad('메일 읽는 중…');
  let M;
  try {
    const u8 = await readEntry(e);
    const key = e.nested || (e.native ? 'n:' + e.native : `f:${e.path || ''}${e.name}|${u8.length}`);
    const open = findMailTab(key + '#body');
    if (open) { P.hideLoad(); focusTab(open); toast('이미 열려 있는 메일입니다'); return open.t; }
    M = await loadMail(u8, e, key);
  } catch (err) { P.hideLoad(); toast('메일을 열 수 없습니다: ' + (err?.message || err), 5000); return null; }
  P.hideLoad();
  if (!e.nested) addRecent(e);
  const saved = e.nested ? null : await mailSaveFlow(M, e, P);   // 메일 옆에 본문 PDF, '이메일첨부파일' 폴더에 첨부 (저장 방식대로)
  const t = await P.open(M.body);
  if (!t) { if (saved) toast(savedText(saved), 6000); return null; }
  const auto = M.atts.filter(a => a.mode === 'auto' && !a.small);
  const opened = auto.length ? await openAtts(M, auto, P, true) : 0;
  const rest = M.atts.length - opened;
  const msg = [savedText(saved), opened ? `첨부 ${opened}개를 카드로 열었습니다` : '', rest ? (opened ? '나머지 첨부는 메일 위 ‘첨부 목록’에서' : `첨부 ${rest}개 — 메일 위 ‘첨부 목록’에서 골라 열 수 있습니다`) : ''].filter(Boolean).join(' · ');
  if (msg) toast(msg, saved ? 7000 : 4500);
  return t;
}
/* attachments → empty panes first, then new panes (cards in the '본원 고정 + 바꿔 보기' layout); when all 10 panes are used, tabs in the last one */
async function openAtts(M, list, P = findMailTab(M.key + '#body')?.P, quiet = false) {
  const rest = []; let first = null;
  for (const a of list) {
    if (a.mode === 'none' || attOpen(M, a)) continue;
    const e = attEntry(M, a), Q = panes.find(q => q !== P && !q.doc && !q.t?.loading);
    if (Q) { await Q.open(e); first ||= Q; } else rest.push(e);
  }
  if (rest.length) await addToStrip(rest, { mode: 'new', at: panes.length });
  else if (first) { showRight(first); setActive(first.i); }
  panes.forEach(p => p.showNotice());
  const n = list.filter(a => attOpen(M, a)).length;
  if (n && !quiet) toast(`첨부 ${n}개를 카드로 열었습니다${M.atts.length > n ? ` · 나머지는 메일 위 ‘첨부 목록’에서` : ''}`, 3500);
  return n;
}

function mailNotice(P, t) {
  const M = MAILS.get(t.entry.mailId); if (!M) return false;
  let html;
  if (t.entry.mkey === M.key + '#body') {
    const open = M.atts.filter(a => attOpen(M, a)).length;
    const fd = M.folder, keep = fd && (fd.pdf || fd.saved + fd.same) ? `${M.atts.length || M.blocked ? ' · ' : ''}${fd.saved + fd.same ? `‘${ATT_DIR}’ 폴더에 저장됨` : '본문은 메일 옆 PDF 파일'}` : '';
    if (!M.atts.length && !M.blocked && !keep) return false;
    html = `${icon('clip')}<span>${M.atts.length ? `첨부 ${M.atts.length}개${open ? ` · ${open}개는 카드로 열림` : ''}` : ''}${M.blocked ? `${M.atts.length ? ' · ' : ''}외부 이미지 ${M.blocked}개 표시 안 함` : ''}${keep}</span>`
      + (fd?.F.show ? `<button class="btn sm" data-n="mdir" title="${esc(fd.F.where)}">${fd.saved + fd.same ? '첨부 폴더' : '폴더'} 열기</button>` : '')
      + (M.atts.length ? '<button class="btn sm" data-n="matt">첨부 목록</button>' : '');
  } else {
    const a = M.atts.find(x => x.i === t.entry.att); if (!a || a.mode !== 'prev') return false;
    html = `${icon('eye')}<span>${esc(a.label)} 미리보기 — 글·표·그림 위주로 단순화했습니다. 정확한 모양은 원본 프로그램에서 확인하세요.</span>`
      + (NATIVE?.openWith && NATIVE_OPEN_RE.test(a.name) ? '<button class="btn sm" data-n="mopen">원본 프로그램으로 열기</button>' : '') + '<button class="btn sm" data-n="msave">원본 저장</button>';
  }
  P.notice.hidden = false;
  P.notice.innerHTML = html + `<button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
  return true;
}
function mailAct(P, n) {
  const e = P.t?.entry, M = MAILS.get(e?.mailId); if (!M) return;
  if (n === 'matt') { attDialog(M); return; }
  if (n === 'mdir') { const fd = M.folder; fd?.F.show?.(fd.saved + fd.same ? ATT_DIR : '').catch(er => toast('폴더를 열지 못했습니다: ' + (er?.message || er), 4000)); return; }
  const a = M.atts.find(x => x.i === e.att); if (!a) return;
  if (n === 'mopen') openWithApp(a); else if (n === 'msave') saveAtt(a);
}

async function saveAtt(a) {
  let name = a.name; if (!extOf(name)) name += extFor(a.mime) || '.dat';
  const mime = /^[\w.+-]+\/[\w.+-]+$/.test(a.mime) ? a.mime : 'application/octet-stream';
  const t = await pickSaveTarget(name, `${a.label} 파일`, mime, '.' + extOf(name)); if (!t) return false;
  try { await writeTarget(t, a.bytes, mime); toast(t.download ? '내려받기로 저장했습니다' : `${t.name}에 저장했습니다`); return true; }
  catch (e) { toast('저장하지 못했습니다: ' + (e?.message || e), 4500); return false; }
}
async function saveAllAtts(M) {
  const list = M.atts; if (!list.length) return;
  const nameOf = a => extOf(a.name) ? a.name : a.name + (extFor(a.mime) || '.dat');
  if (NATIVE?.saveInto) {
    const dir = await NATIVE.pickFolder(); if (!dir) return;
    let ok = 0; const bad = [];
    for (const a of list) { try { await NATIVE.saveInto(dir, nameOf(a), a.bytes); ok++; } catch { bad.push(a.name); } }
    toast(`${ok}개를 저장했습니다${bad.length ? ` · ${bad.length}개는 저장할 수 없는 형식입니다` : ''}`, 4500); return;
  }
  if (window.showDirectoryPicker) {
    try {
      const dh = await showDirectoryPicker({ id: 'pdv-att', mode: 'readwrite' });
      for (const a of list) { const fh = await dh.getFileHandle(safeFileName(nameOf(a)) || `첨부${a.i + 1}.dat`, { create: true }); const w = await fh.createWritable(); await w.write(a.bytes); await w.close(); }
      toast(`${dh.name} 폴더에 ${list.length}개를 저장했습니다`); return;
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  for (const a of list) { await download(nameOf(a), a.bytes, 'application/octet-stream'); await sleep(400); }
  toast(`${list.length}개를 내려받기로 저장했습니다`);
}
async function openWithApp(a) {
  if (!NATIVE?.openWith) return;
  try { await NATIVE.openWith(extOf(a.name) ? a.name : a.name + (extFor(a.mime) || ''), a.bytes); toast('원본 프로그램으로 여는 중…'); }
  catch (e) { toast('열지 못했습니다: ' + String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 5000); }
}

async function attDialog(M) {
  const st = a => attOpen(M, a) ? '열려 있음' : a.mode === 'auto' ? '원본 그대로 카드로' : a.mode === 'prev' ? (a.kind === 'mail' ? '메일로 열기' : '미리보기 (서식 단순화)') : '미리 볼 수 없음 · 저장 후 원본 프로그램으로';
  const rows = M.atts.map(a => {
    const open = attOpen(M, a), can = a.mode !== 'none' && !open;
    return `<div class="ma-row${a.mode === 'none' ? ' off' : ''}"><label><input type="checkbox" id="ma${a.i}"${can ? '' : ' disabled'}${open ? ' checked' : ''}><span class="fs-kind k-${a.kind}">${esc(a.label)}</span><span class="ma-nm" title="${esc(a.name)}">${esc(a.name)}</span></label>`
      + `<span class="ma-meta">${fmtSize(a.size)} · ${st(a)}</span><span class="ma-act">${NATIVE?.openWith && NATIVE_OPEN_RE.test(a.name) ? `<button type="button" class="btn sm" data-ma="open" data-ai="${a.i}" title="이 PC의 프로그램(한글·파워포인트 등)으로 열기">원본 앱</button>` : ''}<button type="button" class="btn sm" data-ma="save" data-ai="${a.i}">저장</button></span></div>`;
  }).join('');
  const v = await dialog({
    title: `메일 첨부 ${M.atts.length}개`, wide: true,
    html: `<p class="ma-sub">${esc(M.subject || M.src.name)}</p><div class="ma-list">${rows}</div>${M.folder?.saved + M.folder?.same ? `<p class="ma-tip"><b>저장 위치</b> — ${esc(M.folder.F.where)} 안의 ‘${ATT_DIR}’ 폴더에 이미 저장되어 있습니다.</p>` : ''}<p class="ma-tip">체크한 첨부를 새 창(카드)으로 엽니다. PDF·그림은 원본 그대로, 한글(hwpx)·워드·파워포인트·엑셀·텍스트는 글·표·그림 위주의 미리보기입니다. 구형 hwp·doc·ppt·xls와 압축 파일은 저장해서 원본 프로그램으로 여세요.</p>`,
    buttons: [{ label: '닫기', value: null }, { label: '모두 저장', value: 'all' }, { label: '선택한 첨부 열기', value: 'open', primary: true }],
    onOpen: d => { $('.dlg-b', d).onclick = e => { const b = e.target.closest('[data-ma]'); if (!b) return; const a = M.atts.find(x => x.i === +b.dataset.ai); if (!a) return; if (b.dataset.ma === 'save') saveAtt(a); else openWithApp(a); }; },
  });
  if (v === 'open') { const sel = M.atts.filter(a => dialog.form['ma' + a.i] && a.mode !== 'none' && !attOpen(M, a)); if (sel.length) await openAtts(M, sel); else toast('열 첨부를 고르세요'); }
  else if (v === 'all') saveAllAtts(M);
}
