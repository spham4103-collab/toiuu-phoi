/**
 * Module: export-import.js - Excel/CSV Importer, Quick Paste, IGES 3D & Exporters
 * Nhập từ Excel (.xlsx/.xls/.csv), dán bảng tính, đọc/xuất .IGS 3D & chép Zalo
 */

function applyImportedParts(newParts, mode = 'merge', opts = {}) {
  const valid = (newParts || []).filter(p => Number(p.length) > 0 && Number(p.qty) > 0);
  if (!valid.length) return 0;

  const isReplace = mode === 'replace';
  const defStockLen = Number(opts.stockLength) > 0 ? Number(opts.stockLength) : 6000;

  if (isReplace) {
    state.parts = [];
    state.activeProfiles = [];
    state.stock = [];
    state.selectedTabProfile = 'ALL';
    state.resultFilterProfile = 'ALL';
  }

  if (opts.projectName !== undefined && (isReplace || !state.currentProjectName)) {
    state.currentProjectName = String(opts.projectName || '').trim();
  }
  if (opts.notes !== undefined && (isReplace || !state.currentProjectNotes)) {
    state.currentProjectNotes = String(opts.notes || '').trim();
  }
  if (opts.source !== undefined) {
    state.drawingSource = String(opts.source || '');
  }
  if (opts.clampTail != null) {
    state.clamp = Number(opts.clampTail);
    if ($('inpClamp')) $('inpClamp').value = state.clamp;
  }
  if (opts.kerf != null) {
    state.kerf = Number(opts.kerf);
    if ($('inpKerf')) $('inpKerf').value = state.kerf;
  }

  const mapped = valid.map((p, idx) => {
    const prof = String(p.profile || '').trim() || (state.selectedTabProfile !== 'ALL' ? state.selectedTabProfile : (state.activeProfiles[0] || 'Hộp 30x30x1.8'));
    const style = (p.style === 'ke' || p.style === 'ke1' || p.style === 'saddle') ? p.style : 'thang';
    const mat = style === 'thang' ? 0 : ((p.mat && Number(p.mat) >= 5) ? Number(p.mat) : extractMatFromProfile(prof));
    const cutL = p.cutL || { type: style === 'saddle' ? 'saddle' : (style === 'ke' ? 'miter' : 'flat'), angleDeg: style === 'ke' ? 45 : 0, face: 'wide' };
    const cutR = p.cutR || { type: style === 'saddle' ? 'saddle' : ((style === 'ke' || style === 'ke1') ? 'miter' : 'flat'), angleDeg: (style === 'ke' || style === 'ke1') ? 45 : 0, face: 'wide' };
    const basePart = {
      id: makeId('p_imp_' + idx),
      name: String(p.name || p.label || `Chi tiết ${idx + 1}`).trim(),
      profile: prof,
      length: Number(p.length),
      qty: Math.max(1, parseInt(p.qty, 10) || 1),
      style,
      mat,
      st: p.st,
      w: p.w,
      h: p.h,
      t: p.t,
      lp: p.lp,
      rp: p.rp,
      cutL,
      cutR,
      _has3DMesh: Boolean(p._has3DMesh),
      _autoDetected: Boolean(p._autoDetected)
    };
    if (typeof window.makePartEndFromStyle === 'function') {
      Object.assign(basePart, window.makePartEndFromStyle(basePart));
    }
    return basePart;
  });

  state.parts = state.parts.concat(mapped);
  mapped.forEach(p => {
    if (!state.activeProfiles.includes(p.profile)) state.activeProfiles.push(p.profile);
    if (!state.savedProfiles.includes(p.profile)) state.savedProfiles.push(p.profile);
    ensureStockForProfile(p.profile, defStockLen);
  });

  if (isReplace || state.activeProfiles.length > 1) {
    state.selectedTabProfile = 'ALL';
  }
  state.resultFilterProfile = 'ALL';

  updateDrawingMetaBanner();
  renderMemoryLibraryChips();
  ensureProfilesConsistency();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(opts.shouldScroll !== false);
  return mapped.length;
}

function parseCutCellDetail(raw) {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (!low) return null;

  const isSaddle = /h[àa]m\s*[ếe]ch|saddle|cope|kh[ớo]p\s*[ốo]ng/i.test(low);
  if (isSaddle) {
    const isOneEnd = /1\s*[đd][ầa]u|\b1\b/i.test(low);
    return {
      style: 'saddle',
      cutL: { type: isOneEnd ? 'flat' : 'saddle', angleDeg: 0, face: 'wide' },
      cutR: { type: 'saddle', angleDeg: 0, face: 'wide' }
    };
  }

  const mDeg = low.match(/(\d+(?:[.,]\d+)?)\s*(?:°|[đd][ộo]|deg)?/);
  const deg = mDeg ? parseFloat(mDeg[1].replace(',', '.')) : null;
  if (/v[áa]t|bevel|miter|c[ắa]t\s*g[óo]c/i.test(low) && deg && deg > 0 && deg < 88 && Math.abs(deg - 90) > 1) {
    const isOneEnd = /1\s*[đd][ầa]u|\bke\s*1\b|ke1/i.test(low);
    return {
      style: isOneEnd ? 'ke1' : 'ke',
      cutL: { type: isOneEnd ? 'flat' : 'miter', angleDeg: isOneEnd ? 0 : deg, face: 'wide' },
      cutR: { type: 'miter', angleDeg: deg, face: 'wide' }
    };
  }

  if (/ke\s*1|ke1|1\s*[đd][ầa]u|v[áa]t\s*1|45.*1/i.test(low)) {
    return { style: 'ke1', cutL: { type: 'flat', angleDeg: 0, face: 'wide' }, cutR: { type: 'miter', angleDeg: 45, face: 'wide' } };
  }
  if (/ke\s*2|ke2|\bke\b|2\s*[đd][ầa]u|v[áa]t\s*2|45.*2/i.test(low)) {
    return { style: 'ke', cutL: { type: 'miter', angleDeg: 45, face: 'wide' }, cutR: { type: 'miter', angleDeg: 45, face: 'wide' } };
  }
  if (/th[ẳa]ng|90/i.test(low)) {
    return { style: 'thang', cutL: { type: 'flat', angleDeg: 0, face: 'wide' }, cutR: { type: 'flat', angleDeg: 0, face: 'wide' } };
  }
  return null;
}

function normalizeCutStyleCell(raw) {
  const d = parseCutCellDetail(raw);
  return d ? d.style : null;
}

function parseExcelAoaToParts(aoaRows) {
  const rows = Array.isArray(aoaRows) ? aoaRows : [];
  const defaultProf = (state.selectedTabProfile && state.selectedTabProfile !== 'ALL')
    ? state.selectedTabProfile
    : (state.activeProfiles[0] || 'Hộp 30x30x1.8');

  let headerIdx = -1;
  let cols = { profile: -1, name: -1, length: -1, qty: -1, style: -1, mat: -1 };

  const scanLimit = Math.min(rows.length, 25);
  for (let i = 0; i < scanLimit; i++) {
    const r = rows[i];
    if (!Array.isArray(r)) continue;
    const candidate = { profile: -1, name: -1, length: -1, qty: -1, style: -1, mat: -1 };
    let hits = 0;

    r.forEach((cell, cIdx) => {
      const txt = String(cell == null ? '' : cell).trim();
      if (!txt) return;
      if (candidate.profile === -1 && /quy\s*c[áa]ch|lo[ạa]i\s*h[ộo]p|profile|v[ậa]t\s*t[ưư]\s*ch[íi]nh|th[ée]p\s*h[ìi]nh/i.test(txt)) {
        candidate.profile = cIdx; hits++;
      } else if (candidate.name === -1 && /t[êe]n\s*chi\s*ti[ếe]t|chi\s*ti[ếe]t|m[ôo]\s*t[ảa]|k[ýy]\s*hi[ệe]u|h[ạa]ng\s*m[ụu]c|t[êe]n|label|part|name/i.test(txt)) {
        candidate.name = cIdx; hits++;
      } else if (candidate.length === -1 && /chi[ềe]u\s*d[àa]i|\bd[àa]i\b|length|\bL\s*\(mm\)|k[íi]ch\s*th[ưư][ớo]c/i.test(txt)) {
        candidate.length = cIdx; hits++;
      } else if (candidate.qty === -1 && /s[ốo]\s*l[ưư][ợo]ng|\bSL\b|qty|quantity/i.test(txt)) {
        candidate.qty = cIdx; hits++;
      } else if (candidate.style === -1 && /[đd][ầa]u\s*c[ắa]t|ki[ểe]u\s*c[ắa]t|g[óo]c\s*v[áa]t|m[òo]i|style|miter/i.test(txt)) {
        candidate.style = cIdx; hits++;
      } else if (candidate.mat === -1 && /m[ặa]t\s*v[áa]t|\bmat\b/i.test(txt)) {
        candidate.mat = cIdx; hits++;
      }
    });

    if (hits >= 2 && (candidate.length !== -1 || candidate.name !== -1 || candidate.profile !== -1)) {
      headerIdx = i;
      cols = candidate;
      break;
    }
  }

  const parts = [];
  const skipped = [];
  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;

  for (let i = startRow; i < rows.length; i++) {
    const rawRow = rows[i];
    if (!Array.isArray(rawRow)) continue;
    const cells = rawRow.map(c => (c == null ? '' : String(c).trim()));
    if (!cells.some(Boolean)) continue;

    const joined = cells.join(' ');
    if (/^(t[ổo]ng\s*c[ộo]ng|t[ổo]ng\s*chi|c[ộo]ng|ghi\s*ch[úu]|total)/i.test(cells[0] || '') || /^t[ổo]ng\s*c[ộo]ng/i.test(joined)) {
      continue;
    }

    let profile = '';
    let name = '';
    let length = 0;
    let qty = 0;
    let style = '';
    let mat = 0;
    let cutDetail = null;

    if (headerIdx >= 0) {
      const rawProf = cols.profile >= 0 ? cells[cols.profile] : '';
      const rawName = cols.name >= 0 ? cells[cols.name] : '';
      const rawLen = cols.length >= 0 ? cells[cols.length] : '';
      const rawQty = cols.qty >= 0 ? cells[cols.qty] : '';
      const rawStyle = cols.style >= 0 ? cells[cols.style] : '';
      const rawMat = cols.mat >= 0 ? cells[cols.mat] : '';

      const specs = detectSpecsFromText(`${rawProf} ${rawName} ${rawLen}`);
      profile = (specs && specs.detectedProfile) ? specs.detectedProfile : (rawProf || defaultProf);
      name = rawName || rawProf || '';

      length = parseVN(rawLen);
      if (!(length > 0) && specs && specs.detectedLength) length = specs.detectedLength;

      qty = parseInt(parseVN(rawQty), 10) || 0;
      if (!(qty > 0)) qty = (cols.qty === -1 ? ((specs && specs.detectedQty) || 1) : 0);

      cutDetail = parseCutCellDetail(rawStyle);
      style = (cutDetail && cutDetail.style) || (specs && specs.detectedStyle) || 'thang';
      mat = parseVN(rawMat) || (style === 'thang' ? 0 : extractMatFromProfile(profile));
    } else {
      // Headerless sheet: scan row smartly
      const specs = detectSpecsFromText(joined);
      profile = (specs && specs.detectedProfile) ? specs.detectedProfile : defaultProf;
      if (specs && specs.detectedLength) length = specs.detectedLength;
      if (specs && specs.detectedQty) qty = specs.detectedQty;
      if (specs && specs.detectedStyle) style = specs.detectedStyle;

      const numCandidates = [];
      const textCandidates = [];
      cells.forEach(c => {
        if (!c) return;
        const det = parseCutCellDetail(c);
        if (det && !cutDetail && !style) {
          cutDetail = det;
          style = det.style;
          return;
        }
        const cleanedNumStr = c.replace(/\s*(mm|c[âa]y|thanh|chi\s*ti[ếe]t|ct)\s*$/i, '').trim();
        const isPureNum = /^[\d.,]+$/.test(cleanedNumStr);
        if (isPureNum) {
          const val = parseVN(cleanedNumStr);
          if (val > 0) numCandidates.push(val);
        } else {
          textCandidates.push(c);
        }
      });

      if (!(length > 0) && numCandidates.length >= 1) {
        // Ignore leading small STT column when >=3 numeric columns (e.g. [1, 1200, 4])
        if (numCandidates.length >= 3 && numCandidates[0] <= 200 && numCandidates[1] > numCandidates[0]) {
          numCandidates.shift();
        }
        length = numCandidates[0] || 0;
        if (!(qty > 0) && numCandidates.length >= 2) {
          qty = Math.round(numCandidates[1]) || 1;
        }
      }
      if (!(qty > 0)) qty = 1;
      if (!style) style = 'thang';
      name = textCandidates.join(' · ') || `${profile} L${length}`;
      mat = style === 'thang' ? 0 : ((specs && specs.detectedMat) || extractMatFromProfile(profile));
    }

    if (length > 0 && qty > 0) {
      parts.push({
        id: makeId('p_xls_' + i),
        name: name || `${profile} L${numVN(length)}`,
        profile: profile || defaultProf,
        length,
        qty,
        style: style || 'thang',
        cutL: cutDetail ? cutDetail.cutL : undefined,
        cutR: cutDetail ? cutDetail.cutR : undefined,
        mat: style === 'thang' ? 0 : (mat || extractMatFromProfile(profile)),
        _autoDetected: true
      });
    } else if (joined.length > 2) {
      skipped.push({ row: i + 1, text: joined.slice(0, 60) });
    }
  }

  return { parts, skipped, headersFound: headerIdx >= 0 };
}

function parseExcelFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Chưa chọn file'));
    if (typeof XLSX === 'undefined') return reject(new Error('Chưa tải được thư viện SheetJS (XLSX)'));

    const isCsv = file.name.toLowerCase().endsWith('.csv');
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = isCsv
          ? XLSX.read(ev.target.result, { type: 'string' })
          : XLSX.read(ev.target.result, { type: 'array' });

        let bestResult = { parts: [], skipped: [], headersFound: false };
        for (const sheetName of wb.SheetNames) {
          const ws = wb.Sheets[sheetName];
          const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
          const parsed = parseExcelAoaToParts(aoa);
          if (parsed.parts.length > bestResult.parts.length) {
            bestResult = parsed;
          }
          if (bestResult.parts.length > 0) break;
        }
        resolve(bestResult);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Không đọc được file đã chọn'));
    if (isCsv) reader.readAsText(file, 'utf-8');
    else reader.readAsArrayBuffer(file);
  });
}

function downloadSampleNestingExcel() {
  const sampleRows = [
    ['Quy cách', 'Tên chi tiết', 'Chiều dài (mm)', 'Số lượng', 'Đầu cắt', 'Mặt vát (mm)'],
    ['Hộp 30x30x1.8', 'Thanh giằng trên', 835, 4, 'Ke 1', 30],
    ['Hộp 30x30x1.8', 'Khung viền dài', 1100, 2, 'Ke 2', 30],
    ['Hộp 30x30x1.8', 'Thanh đứng khung', 640, 8, 'Thẳng', 0],
    ['Hộp 50x50x2.0', 'Chân cột chính', 1500, 4, 'Thẳng', 0],
    ['Hộp 20x40x1.4', 'Thanh đỡ sàn', 950, 6, 'Thẳng', 0]
  ];
  const guideRows = [
    ['HƯỚNG DẪN NHẬP FILE EXCEL XẾP PHÔI 1D — xepphoi.cloud'],
    ['Cột 1 - Quy cách', 'Tên loại thép hình, ví dụ: Hộp 30x30x1.8, Hộp 20x40x1.4, Ống Ø27x1.4'],
    ['Cột 2 - Tên chi tiết', 'Tên gọi hoặc ký hiệu thanh (tùy chọn)'],
    ['Cột 3 - Chiều dài (mm)', 'Số mm cần cắt (ví dụ: 835 hoặc 728.5)'],
    ['Cột 4 - Số lượng', 'Số thanh cần cắt (số nguyên >= 1)'],
    ['Cột 5 - Đầu cắt', 'Điền: Thẳng | Ke 1 (vát 45° một đầu) | Ke 2 (vát 45° hai đầu)'],
    ['Cột 6 - Mặt vát (mm)', 'Bề rộng cạnh vát 45° (để trống hệ thống tự lấy theo quy cách)']
  ];

  if (typeof XLSX !== 'undefined' && XLSX.utils) {
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet(sampleRows);
    ws1['!cols'] = [{ wch: 18 }, { wch: 24 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
    const ws2 = XLSX.utils.aoa_to_sheet(guideRows);
    ws2['!cols'] = [{ wch: 24 }, { wch: 68 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'DanhSach_Cat');
    XLSX.utils.book_append_sheet(wb, ws2, 'HuongDan');
    XLSX.writeFile(wb, 'Mau_Nhap_Xep_Phoi_AnBinh.xlsx');
    showToast('📥 Đã tải file Excel mẫu: Mau_Nhap_Xep_Phoi_AnBinh.xlsx');
    return;
  }

  const csv = '\uFEFF' + sampleRows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Mau_Nhap_Xep_Phoi_AnBinh.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// Xuất file 3D IGES cho cây ghép trực tiếp trên trình duyệt
function exportNestedBarIGES(fileName, profile, stockLen, pieces) {
  let w = 20, h = 20, t = 1.2;
  const mBox = String(profile || '').match(/(\d+)\s*[xX\*×]\s*(\d+)(?:\s*[xX\*×]\s*(\d+(?:[.,]\d+)?))?/);
  if (mBox) {
    w = parseFloat(mBox[1]);
    h = parseFloat(mBox[2]);
    if (mBox[3]) t = parseFloat(mBox[3].replace(',', '.'));
  }
  if (pieces && pieces.length) {
    const miterPiece = pieces.find(p => (p.eL && p.eL !== 'S') || (p.eR && p.eR !== 'S'));
    if (miterPiece && miterPiece.w && Math.abs(miterPiece.w - h) < Math.abs(miterPiece.w - w)) {
      const tmp = w; w = h; h = tmp;
    }
  }

  const surfaces = [];
  const lines = [];
  const round = v => Number(v.toFixed(3));

  const makeQuad = (p00, p10, p01, p11) => [
    128, 1, 1, 1, 1, 0, 0, 1, 0, 0,
    0.0, 0.0, 1.0, 1.0,
    0.0, 0.0, 1.0, 1.0,
    1.0, 1.0, 1.0, 1.0,
    round(p00[0]), round(p00[1]), round(p00[2]),
    round(p10[0]), round(p10[1]), round(p10[2]),
    round(p01[0]), round(p01[1]), round(p01[2]),
    round(p11[0]), round(p11[1]), round(p11[2]),
    0.0, 1.0, 0.0, 1.0
  ];

  const addLine = (p0, p1) => {
    lines.push([110, round(p0[0]), round(p0[1]), round(p0[2]), round(p1[0]), round(p1[1]), round(p1[2])]);
  };

  const x0 = -w / 2, x1 = w / 2;
  const y0 = -h / 2, y1 = h / 2;
  const hasInner = (w > 2 * t && h > 2 * t);
  const ix0 = x0 + t, ix1 = x1 - t;
  const iy0 = y0 + t, iy1 = y1 - t;

  const tubePieces = (pieces && pieces.length) ? pieces : [{ xt0: 0, xb0: 0, xt1: stockLen, xb1: stockLen }];

  tubePieces.forEach(p => {
    const zt0 = p.xt0 !== undefined ? p.xt0 : (p.xL || 0);
    const zb0 = p.xb0 !== undefined ? p.xb0 : zt0;
    const zt1 = p.xt1 !== undefined ? p.xt1 : (p.xR || (p.length || stockLen));
    const zb1 = p.xb1 !== undefined ? p.xb1 : zt1;

    surfaces.push(makeQuad([x0, y0, zt0], [x1, y0, zb0], [x0, y0, zt1], [x1, y0, zb1]));
    surfaces.push(makeQuad([x0, y1, zt0], [x1, y1, zb0], [x0, y1, zt1], [x1, y1, zb1]));
    surfaces.push(makeQuad([x0, y0, zt0], [x0, y1, zt0], [x0, y0, zt1], [x0, y1, zt1]));
    surfaces.push(makeQuad([x1, y0, zb0], [x1, y1, zb0], [x1, y0, zb1], [x1, y1, zb1]));

    addLine([x0, y0, zt0], [x0, y0, zt1]);
    addLine([x0, y1, zt0], [x0, y1, zt1]);
    addLine([x1, y0, zb0], [x1, y0, zb1]);
    addLine([x1, y1, zb0], [x1, y1, zb1]);

    if (hasInner) {
      const izt0 = zt0 + (zb0 - zt0) * (t / w);
      const izb0 = zt0 + (zb0 - zt0) * ((w - t) / w);
      const izt1 = zt1 + (zb1 - zt1) * (t / w);
      const izb1 = zt1 + (zb1 - zt1) * ((w - t) / w);

      surfaces.push(makeQuad([ix0, iy0, izt0], [ix1, iy0, izb0], [ix0, iy0, izt1], [ix1, iy0, izb1]));
      surfaces.push(makeQuad([ix0, iy1, izt0], [ix1, iy1, izb0], [ix0, iy1, izt1], [ix1, iy1, izb1]));
      surfaces.push(makeQuad([ix0, iy0, izt0], [ix0, iy1, izt0], [ix0, iy0, izt1], [ix0, iy1, izt1]));
      surfaces.push(makeQuad([ix1, iy0, izb0], [ix1, iy1, izb0], [ix1, iy0, izb1], [ix1, iy1, izb1]));

      addLine([ix0, iy0, izt0], [ix0, iy0, izt1]);
      addLine([ix0, iy1, izt0], [ix0, iy1, izt1]);
      addLine([ix1, iy0, izb0], [ix1, iy0, izb1]);
      addLine([ix1, iy1, izb0], [ix1, iy1, izb1]);
    }
  });

  const cleanFileName = toAscii(fileName).replace(/[^\w\.\-]/g, '_');
  const cleanProf = toAscii(profile).replace(/[^\w\.\-\s]/g, '_');
  const sLine = `An Binh nested tube 3D IGES - ${cleanProf} L${stockLen}`.slice(0, 72).padEnd(72, ' ') + 'S      1\r\n';
  const fnHol = cleanFileName.length + 'H' + cleanFileName;
  const gFields = [
    '1H,', '1H;', fnHol, fnHol, '7HAn Binh',
    '10HWeb nesting', '32', '38', '7', '99', '15', '', '1.0', '2', '2HMM', '1', '0.08',
    '15H20261130.090000', '0.01', String(stockLen) + '.0', '7HAn Binh', '7HAn Binh', '11', '0'
  ];
  const gLines = [];
  let curG = '';
  for (let i = 0; i < gFields.length; i++) {
    const item = gFields[i] + (i === gFields.length - 1 ? ';' : ',');
    if (curG.length + item.length > 72) {
      gLines.push(curG.slice(0, 72).padEnd(72, ' '));
      curG = item;
    } else {
      curG += item;
    }
  }
  if (curG.length > 0) gLines.push(curG.slice(0, 72).padEnd(72, ' '));
  const gSec = gLines.map((l, idx) => l.slice(0, 72).padEnd(72, ' ') + 'G' + String(idx + 1).padStart(7, ' ')).join('\r\n') + '\r\n';

  const dLines = [];
  const pLines = [];
  let dSeq = 1;
  let pSeq = 1;

  surfaces.forEach(params => {
    const dePtr = dSeq;
    const pStart = pSeq;
    const entityPLines = [];
    let curP = '';
    for (let k = 0; k < params.length; k++) {
      const tok = String(params[k]) + (k === params.length - 1 ? ';' : ',');
      if (curP.length + tok.length > 64) {
        entityPLines.push(curP.slice(0, 64).padEnd(64, ' '));
        curP = tok;
      } else {
        curP += tok;
      }
    }
    if (curP.length > 0) entityPLines.push(curP.slice(0, 64).padEnd(64, ' '));
    entityPLines.forEach(pl => pLines.push(pl.slice(0, 64).padEnd(64, ' ') + String(dePtr).padStart(8, ' ') + 'P' + String(pSeq++).padStart(7, ' ')));
    dLines.push(String(128).padStart(8, ' ') + String(pStart).padStart(8, ' ') + '       0       1       0       0       0       000000000D' + String(dSeq++).padStart(7, ' '));
    dLines.push(String(128).padStart(8, ' ') + '       0       3' + String(entityPLines.length).padStart(8, ' ') + '       0                    SURF       0D' + String(dSeq++).padStart(7, ' '));
  });

  lines.forEach(params => {
    const dePtr = dSeq;
    const pStart = pSeq;
    const pData = params.join(',') + ';';
    pLines.push(pData.slice(0, 64).padEnd(64, ' ') + String(dePtr).padStart(8, ' ') + 'P' + String(pSeq++).padStart(7, ' '));
    dLines.push(String(110).padStart(8, ' ') + String(pStart).padStart(8, ' ') + '       0       1       0       0       0       000000000D' + String(dSeq++).padStart(7, ' '));
    dLines.push(String(110).padStart(8, ' ') + '       0       1       1       0                    LINE       0D' + String(dSeq++).padStart(7, ' '));
  });

  const tLine = ('S      1G' + String(gLines.length).padStart(7, ' ') + 'D' + String(dLines.length).padStart(7, ' ') + 'P' + String(pLines.length).padStart(7, ' ')).slice(0, 72).padEnd(72, ' ') + 'T      1\r\n';
  const content = sLine + gSec + dLines.join('\r\n') + '\r\n' + pLines.join('\r\n') + '\r\n' + tLine;

  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const finalDlName = (cleanFileName.endsWith('.igs') ? cleanFileName : (cleanFileName + '.igs')).replace(/\.igs\.igs$/i, '.igs');
  a.download = finalDlName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`✓ Đã xuất file .IGS: ${finalDlName}`);
}

function generateZaloText() {
  const res = state.result;
  if (!res) return '';

  const u = res.usageStats;
  const numProfiles = res.summaryByProfile ? res.summaryByProfile.length : 1;
  const effPct = u.totalNominalLength > 0 ? (u.totalCutLength / u.totalNominalLength * 100) : 0;
  const title = state.currentProjectName ? `${state.currentProjectName} (${numProfiles} quy cách)` : `XẾP PHÔI THÉP HÌNH (${numProfiles} quy cách)`;
  const lines = [
    `📐 ${title} · ${new Date().toLocaleDateString('vi-VN')}`,
    `Tổng cộng: ${res.bars.length} cây (Cây chuẩn ${res.totalNewBars}, Phôi sẵn ${res.totalExistingUsed}), hiệu suất ${numVN(effPct, 1)}%, dư ${numVN(u.totalWasteLength / 1000, 2)} m` +
    (u.totalInterlockSaving > 0 ? `, xen kẽ ke bớt ${numVN(u.totalInterlockSaving / 1000, 2)} m` : ''),
    '',
    '═════════════════════════════',
    '📦 TỔNG HỢP CÂY PHÔI CẦN DÙNG:'
  ];

  const profiles = res.summaryByProfile ? res.summaryByProfile.map(s => s.profile) : ['Chung'];
  profiles.forEach(prof => {
    const stocks = res.byStockType.filter(s => (s.profile || 'Chung') === prof && s.usedQty > 0);
    if (stocks.length) {
      lines.push(`\n▶ ${prof}:`);
      stocks.forEach(s => {
        lines.push(`  - ${s.label} (${numVN(s.length)} mm): ${numVN(s.usedQty)} cây${s.availableQty === null ? '' : ` (phôi sẵn có ${s.availableQty})`}`);
      });
    }
  });

  lines.push('', '═════════════════════════════', '✂️ SƠ ĐỒ CẮT CHI TIẾT (mm):');

  profiles.forEach(prof => {
    const patterns = res.patterns.filter(p => (p.profile || 'Chung') === prof);
    if (patterns.length) {
      lines.push(`\n【${prof}】:`);
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      patterns.forEach((p, idx) => {
        const letter = alphabet[idx % alphabet.length];
        lines.push(`  Mẫu ${letter} × ${p.count} cây ${numVN(p.stockLength)} mm ${p.isNewPurchase ? '' : '(phôi sẵn)'}:`);

        const cutsGroup = [];
        p.cuts.forEach((c, k) => {
          const originalPart = state.parts.find(x => x.id === c.label);
          const styleName = c.endStyle === 'ke1' ? 'ke 1 đầu' : (c.endStyle === 'ke' ? 'ke 2 đầu' : '');
          const labelPart = originalPart && originalPart.name ? `${originalPart.name} ` : '';
          const cutDesc = `${labelPart}${numVN(c.length)}${styleName ? ` ${styleName}` : ''}`;

          const isChained = k > 0 && c.run >= 0 && c.pos > 0;
          const prev = cutsGroup[cutsGroup.length - 1];
          if (prev && prev.desc === cutDesc && !isChained && !prev.isChained) {
            prev.qty++;
          } else {
            cutsGroup.push({ desc: cutDesc, qty: 1, isChained });
          }
        });

        const cutsStr = cutsGroup.map(g => `${g.desc}${g.qty > 1 ? ` × ${g.qty}` : ''}${g.isChained ? ' (xen kẽ)' : ''}`).join(' + ');
        lines.push(`    ${cutsStr}`);
        lines.push(`    Dư ${numVN(Math.max(0, p.waste))} mm${p.interlockSaving > 0 ? `, xen kẽ bớt ${numVN(p.interlockSaving)} mm` : ''}`);
      });
    }
  });

  return lines.join('\n');
}

function exportCSV() {
  const res = state.result;
  if (!res) return;

  const lines = [];
  lines.push('STT,Quy Cách Thép,Mẫu Cắt,Số Lượng Cây,Loại Phôi,Chiều Dài Phôi (mm),Các Chi Tiết Cắt (mm),Phôi Dư (mm),Bớt Nhờ Xen Kẽ (mm)');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  res.patterns.forEach((p, idx) => {
    const letter = alphabet[idx % alphabet.length];
    const cutsStr = p.cuts.map(c => `${c.length}${c.endStyle !== 'thang' ? `(${c.endStyle})` : ''}`).join(' + ');
    lines.push(`${idx + 1},"${p.profile || 'Chung'}",Mẫu ${letter},${p.count},"${p.stockLabel}",${p.stockLength},"${cutsStr}",${Math.max(0, p.waste)},${p.interlockSaving || 0}`);
  });

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `XepPhoi_xepphoi_cloud_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Đã xuất file CSV thành công!');
}

function parseIGESFile(content, fileName) {
  if (!content || typeof content !== 'string') return null;
  const lines = content.split(/\r?\n/);
  let pData = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length >= 73 && line[72] === 'P') {
      pData += line.substring(0, 64).trimEnd();
    }
  }

  const parseIgsFloat = s => parseFloat(String(s).trim().replace(/[dD]/g, 'E'));
  const pts = [];
  const m502 = pData.match(/502,(\d+),([\s\S]*?);/);
  if (m502) {
    const coords = m502[2].split(',').map(parseIgsFloat).filter(n => !isNaN(n));
    for (let i = 0; i + 2 < coords.length; i += 3) {
      pts.push([coords[i], coords[i + 1], coords[i + 2]]);
    }
  } else {
    const entityMatches = pData.matchAll(/110,([-\d.,eEdD+]+);/g);
    for (const em of entityMatches) {
      const nums = em[1].split(',').map(parseIgsFloat).filter(n => !isNaN(n));
      if (nums.length >= 6) {
        pts.push([nums[0], nums[1], nums[2]]);
        pts.push([nums[3], nums[4], nums[5]]);
      }
    }
  }

  if (!pts.length) return null;

  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  const zs = pts.map(p => p[2]);

  const ranges = [
    Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100,
    Math.round((Math.max(...ys) - Math.min(...ys)) * 100) / 100,
    Math.round((Math.max(...zs) - Math.min(...zs)) * 100) / 100
  ];
  const axes = [0, 1, 2].sort((a, b) => ranges[a] - ranges[b]);
  const axH = axes[0], axW = axes[1], axL = axes[2];
  const w2 = ranges[axH], w1 = ranges[axW];
  const length = Math.round(ranges[axL] * 10) / 10;

  const lVals = pts.map(p => p[axL]);
  const lMin = Math.min(...lVals), lMax = Math.max(...lVals), endTol = 0.8;
  const end1Pts = pts.filter(p => Math.abs(p[axL] - lMin) <= endTol);
  const end2Pts = pts.filter(p => Math.abs(p[axL] - lMax) <= endTol);
  const spanOf = (arr, ax) => arr.length ? (Math.max(...arr.map(p => p[ax])) - Math.min(...arr.map(p => p[ax]))) : 0;

  const isM1_W = spanOf(end1Pts, axW) < w1 * 0.5;
  const isM1_H = spanOf(end1Pts, axH) < w2 * 0.5;
  const isMiter1 = isM1_W || isM1_H;
  const mat1 = isM1_W ? w1 : (isM1_H ? w2 : w1);

  const isM2_W = spanOf(end2Pts, axW) < w1 * 0.5;
  const isM2_H = spanOf(end2Pts, axH) < w2 * 0.5;
  const isMiter2 = isM2_W || isM2_H;
  const mat2 = isM2_W ? w1 : (isM2_H ? w2 : w1);

  let style = 'thang';
  if (isMiter1 && isMiter2) style = 'ke';
  else if (isMiter1 || isMiter2) style = 'ke1';
  const mat = isMiter1 ? mat1 : (isMiter2 ? mat2 : w1);

  let cleanFileName = fileName.replace(/\.(igs|iges)$/i, '').replace(/[:_]\d+$/, '').trim();
  const smartSpecs = detectSpecsFromText(cleanFileName);
  const profileName = (smartSpecs && smartSpecs.detectedProfile)
    ? smartSpecs.detectedProfile
    : (Math.abs(w1 - w2) < 2 ? `Hộp ${Math.round(w1)}x${Math.round(w2)}` : `Hộp ${Math.round(Math.max(w1, w2))}x${Math.round(Math.min(w1, w2))}`);

  const finalLength = (smartSpecs && smartSpecs.detectedLength) ? smartSpecs.detectedLength : length;
  const finalQty = (smartSpecs && smartSpecs.detectedQty) ? smartSpecs.detectedQty : 1;
  const finalStyle = (smartSpecs && smartSpecs.detectedStyle) ? smartSpecs.detectedStyle : style;
  const cleanPartName = cleanFileName.replace(/\s*SL\s*\d+\s*$/i, '').trim();

  return {
    name: cleanPartName || cleanFileName,
    profile: profileName,
    length: finalLength,
    style: finalStyle,
    mat: Math.round(mat) || extractMatFromProfile(profileName),
    qty: finalQty
  };
}

function parsePasteInput(text) {
  const lines = String(text || '').trim().split(/\r?\n/);
  const aoa = [];
  const rawFallback = [];
  let hasDelimited = false;

  lines.forEach(line => {
    const str = line.trim();
    if (!str) return;
    if (str.includes('\t')) {
      hasDelimited = true;
      aoa.push(str.split('\t'));
    } else if (str.includes(';')) {
      hasDelimited = true;
      aoa.push(str.split(';'));
    } else {
      aoa.push([str]);
      rawFallback.push(str);
    }
  });

  if (hasDelimited) {
    const parsed = parseExcelAoaToParts(aoa);
    if (parsed.parts.length) return parsed.parts;
  }

  const curProf = state.selectedTabProfile !== 'ALL' ? state.selectedTabProfile : (state.activeProfiles[0] || 'Hộp 30x30x1.8');
  const newParts = [];

  lines.forEach((line, i) => {
    const str = line.trim();
    if (!str) return;
    let name = '', profile = curProf, length = 0, qty = 1, style = 'thang', mat = 0;

    const specs = detectSpecsFromText(str);
    if (specs) {
      if (specs.detectedProfile) profile = specs.detectedProfile;
      if (specs.detectedMat) mat = specs.detectedMat;
      if (specs.detectedStyle) style = specs.detectedStyle;
      if (specs.detectedQty) qty = specs.detectedQty;
      if (specs.detectedLength) length = specs.detectedLength;
    }

    if (str.includes('\t')) {
      const cols = str.split('\t').map(c => c.trim());
      if (cols.length >= 2) {
        name = cols[0];
        const parsedL = parseVN(cols[1]);
        if (parsedL > 0) length = parsedL;
        if (cols[2]) qty = parseInt(cols[2], 10) || qty;
        if (cols[3]) style = normalizeCutStyleCell(cols[3]) || style;
        if (cols[4]) mat = parseVN(cols[4]) || mat;
      }
    } else if (!(length > 0)) {
      const numMatch = str.match(/(\d+(?:[.,]\d+)?)\s*(?:x|\*|\s)\s*(\d+)(.*)/i);
      if (numMatch) {
        length = parseVN(numMatch[1]);
        qty = parseInt(numMatch[2], 10) || qty;
        const extra = (numMatch[3] || '').toLowerCase();
        style = normalizeCutStyleCell(extra) || style;
        const matMatch = extra.match(/(\d+)\s*(?:mm)?$/);
        if (matMatch) mat = parseInt(matMatch[1], 10) || mat;
      }
    }

    if (!name) name = str;
    if (style !== 'thang' && !mat) mat = extractMatFromProfile(profile);

    if (length > 0) {
      newParts.push({
        id: makeId('p_' + i),
        name,
        profile,
        length,
        qty: qty || 1,
        style,
        mat: style === 'thang' ? 0 : mat,
        _autoDetected: Boolean(specs && specs.detectedProfile)
      });
    }
  });

  return newParts;
}

if (typeof window !== 'undefined') {
  window.applyImportedParts = applyImportedParts;
  window.parseExcelAoaToParts = parseExcelAoaToParts;
  window.parseExcelFile = parseExcelFile;
  window.downloadSampleNestingExcel = downloadSampleNestingExcel;
  window.exportNestedBarIGES = exportNestedBarIGES;
  window.generateZaloText = generateZaloText;
  window.exportCSV = exportCSV;
  window.parseIGESFile = parseIGESFile;
  window.parsePasteInput = parsePasteInput;
}
