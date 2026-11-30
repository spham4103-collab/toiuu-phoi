/**
 * Module: igs-fusion-loader.js - Fusion 360 Hash Bridge, JSON Backup & .IGS 3D Loader
 * Giải mã #fusion=<zlib+base64url> ngay trên trình duyệt, đọc file danh_sach_xep_phoi.json & file .igs
 */

let stagedIgsParts = [];
let stagedExcelParts = [];

async function decodeFusionHashPayload(hashStr) {
  const rawHash = String(hashStr || '');
  const prefix = '#fusion=';
  const idx = rawHash.indexOf(prefix);
  if (idx === -1) return null;

  let token = rawHash.slice(idx + prefix.length).trim();
  if (!token) return null;
  if (token.includes('%')) {
    try { token = decodeURIComponent(token); } catch (e) {}
  }

  const b64Std = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64Std + '='.repeat((4 - (b64Std.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  let jsonText = '';
  if (typeof DecompressionStream !== 'undefined') {
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        jsonText = await new Response(stream).text();
        if (jsonText) break;
      } catch (e) {}
    }
  }
  if (!jsonText) {
    jsonText = new TextDecoder('utf-8').decode(bytes);
  }
  return JSON.parse(jsonText);
}

function loadFusionDataPayload(data, mode = 'replace') {
  if (!data) return 0;
  const rawItems = Array.isArray(data) ? data : (data.items || data.parts || []);
  if (!rawItems.length) {
    showToast('Không tìm thấy dòng chi tiết hợp lệ trong dữ liệu Fusion 360!');
    return 0;
  }

  state.fusionProject = data;
  const projName = data.projectName || data.project_name || 'Bản vẽ Fusion 360';
  const stockLen = data.stockLength || data.stock_length || 6000;
  const clampTail = data.clampTail != null ? data.clampTail : data.clamp_tail;
  const kerf = data.kerf != null ? data.kerf : undefined;

  const mapped = rawItems.map((p, idx) => {
    const prof = p.p || p.profile || 'Hộp 30x30x1.8';
    const has3D = (Array.isArray(p.lp) && p.lp.length === 36) || (Array.isArray(p.rp) && p.rp.length === 36);
    const st = p.st || p.sectionType;
    const style = p.style || (has3D ? (p.lp && p.rp ? 'ke' : (p.lp || p.rp ? 'ke1' : 'thang')) : 'thang');
    return {
      name: p.lbl || p.label || p.name || `Chi tiết ${idx + 1}`,
      profile: prof,
      length: Number(p.l != null ? p.l : p.length) || 0,
      qty: Math.max(1, parseInt(p.q != null ? p.q : p.qty, 10) || 1),
      style,
      mat: p.mat || p.w || extractMatFromProfile(prof),
      st,
      w: p.w,
      h: p.h,
      t: p.t,
      lp: Array.isArray(p.lp) ? p.lp : undefined,
      rp: Array.isArray(p.rp) ? p.rp : undefined,
      _has3DMesh: has3D,
      _autoDetected: true
    };
  });

  const count = applyImportedParts(mapped, mode, {
    projectName: projName,
    notes: data.sourceDocument ? `Nguồn CAD: ${data.sourceDocument}` : '',
    source: 'Fusion 360',
    stockLength: stockLen,
    clampTail,
    kerf,
    shouldScroll: true
  });

  if (count > 0) {
    showToast(`✓ Đã nhận ${count} dòng phôi từ Fusion 360`, 4000);
  }
  return count;
}

async function checkAndLoadFusionHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#fusion=')) return false;

  try {
    const payload = await decodeFusionHashPayload(hash);
    if (payload) {
      const count = loadFusionDataPayload(payload, 'replace');
      if (count > 0 && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return count > 0;
    }
  } catch (err) {
    console.error('Lỗi giải mã #fusion=:', err);
    showToast('❌ Đường dẫn #fusion= bị lỗi hoặc bị cắt cụt. Hãy kéo thả file danh_sach_xep_phoi.json vào web!', 5500);
  }
  return false;
}

function renderIgsPreview() {
  const wrap = $('igsPreviewWrap');
  const list = $('igsPreviewList');
  const badge = $('igsCountBadge');
  const btnApply = $('btnApplyIgs');
  const modeBar = $('igsImportModeBar');
  if (!wrap || !list || !badge || !btnApply) return;

  if (!stagedIgsParts.length) {
    wrap.style.display = 'none';
    if (modeBar) modeBar.style.display = 'none';
    btnApply.disabled = true;
    btnApply.style.opacity = '0.5';
    return;
  }

  wrap.style.display = 'block';
  if (modeBar) modeBar.style.display = state.parts.length > 0 ? 'flex' : 'none';
  btnApply.disabled = false;
  btnApply.style.opacity = '1';
  badge.textContent = `${stagedIgsParts.length} mục (${stagedIgsParts.reduce((a, b) => a + b.qty, 0)} chi tiết)`;

  list.innerHTML = stagedIgsParts.map(p => `
    <div class="igs-item-row">
      <span style="font-weight:600; color:var(--dark); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
      <span style="font-weight:700; color:var(--p);">${escapeHtml(p.profile)}</span>
      <span style="text-align:right; font-weight:600;">${numVN(p.length)}</span>
      <span style="text-align:center;">
        <span style="font-size:11px; padding:2px 6px; border-radius:4px; font-weight:700; background:${p.style === 'ke' ? '#FEF3C7;color:#B45309' : (p.style === 'ke1' ? '#E0F2FE;color:#0369A1' : '#F1F5F9;color:#475569')};">
          ${p.style === 'ke' ? 'Ke 2 đầu' : (p.style === 'ke1' ? 'Ke 1 đầu' : 'Thẳng 90°')}
        </span>
      </span>
      <span style="text-align:right; font-weight:700;">× ${p.qty}</span>
    </div>
  `).join('');
}

function processIgsFileList(files) {
  if (!files || !files.length) return;
  let pending = files.length;
  const newlyParsed = [];

  Array.from(files).forEach(file => {
    if (!file.name.toLowerCase().endsWith('.igs') && !file.name.toLowerCase().endsWith('.iges')) {
      pending--;
      if (pending === 0) finishIgsProcessing(newlyParsed);
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const parsed = parseIGESFile(e.target.result, file.name);
      if (parsed) newlyParsed.push(parsed);
      pending--;
      if (pending === 0) finishIgsProcessing(newlyParsed);
    };
    reader.onerror = () => {
      pending--;
      if (pending === 0) finishIgsProcessing(newlyParsed);
    };
    reader.readAsText(file);
  });
}

function finishIgsProcessing(items) {
  if (!items.length) {
    showToast('Không đọc được hình học từ file .IGS đã chọn!');
    return;
  }
  items.forEach(it => {
    const exist = stagedIgsParts.find(p =>
      p.name.toLowerCase() === it.name.toLowerCase() &&
      p.profile === it.profile &&
      Math.abs(p.length - it.length) < 0.5 &&
      p.style === it.style
    );
    if (exist) exist.qty += it.qty;
    else stagedIgsParts.push(it);
  });
  window.stagedIgsParts = stagedIgsParts;
  renderIgsPreview();
  const totalCount = stagedIgsParts.reduce((a, b) => a + b.qty, 0);
  showToast(`✓ Đã nhận diện ${stagedIgsParts.length} mục (${totalCount} chi tiết) từ file .IGS!`);
}

function renderExcelPreview(parts, skipped, fileName) {
  stagedExcelParts = parts || [];
  const wrap = $('excelPreviewWrap');
  const body = $('excelPreviewBody');
  const sumEl = $('excelPreviewSummary');
  const skipEl = $('excelPreviewSkipped');
  const fileLbl = $('excelFileLabel');
  const modeBar = $('excelImportModeBar');
  const btnMerge = $('btnApplyExcelMerge');
  const btnReplace = $('btnApplyExcelReplace');

  if (fileLbl && fileName) fileLbl.textContent = `Đã đọc file: ${fileName}`;
  if (!wrap || !body) return;

  if (!stagedExcelParts.length) {
    wrap.style.display = 'none';
    if (modeBar) modeBar.style.display = 'none';
    if (btnMerge) btnMerge.style.display = 'none';
    if (btnReplace) { btnReplace.disabled = true; btnReplace.style.opacity = '0.5'; }
    showToast('⚠️ Không tìm thấy dòng phôi hợp lệ (cần có chiều dài > 0) trong file Excel!', 3800);
    return;
  }

  wrap.style.display = 'block';
  const totalQty = stagedExcelParts.reduce((a, b) => a + (b.qty || 1), 0);
  if (sumEl) sumEl.textContent = `Đã đọc ${stagedExcelParts.length} dòng (${totalQty} chi tiết)`;
  if (skipEl) skipEl.textContent = (skipped && skipped.length) ? `Bỏ qua ${skipped.length} dòng không có chiều dài` : '';

  body.innerHTML = stagedExcelParts.map((p, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td style="font-weight:700;color:var(--p);">${escapeHtml(p.profile)}</td>
      <td>${escapeHtml(p.name)}</td>
      <td style="text-align:right;font-weight:700;">${numVN(p.length)}</td>
      <td style="text-align:right;font-weight:700;">${numVN(p.qty)}</td>
      <td>${p.style === 'ke' ? 'Ke 2 đầu' : (p.style === 'ke1' ? 'Ke 1 đầu' : 'Thẳng 90°')}</td>
      <td style="text-align:right;">${p.style === 'thang' ? '—' : numVN(p.mat)}</td>
    </tr>
  `).join('');

  const hasExisting = state.parts.length > 0;
  if (modeBar) modeBar.style.display = hasExisting ? 'flex' : 'none';
  if (btnMerge) btnMerge.style.display = hasExisting ? 'inline-flex' : 'none';
  if (btnReplace) {
    btnReplace.disabled = false;
    btnReplace.style.opacity = '1';
    btnReplace.textContent = hasExisting ? '🔄 Thay thế danh sách hiện tại' : '✓ Nạp vào bàn xếp phôi';
  }
}

async function handleExcelFileSelected(file) {
  if (!file) return;
  if (file.name.toLowerCase().endsWith('.json')) {
    const selectedMode = state.parts.length > 0 && document.querySelector('input[name="excelImportMode"]:checked')
      ? document.querySelector('input[name="excelImportMode"]:checked').value
      : 'replace';
    handleFusionJsonFile(file, selectedMode);
    closeExcelModal();
    return;
  }
  try {
    const res = await parseExcelFile(file);
    renderExcelPreview(res.parts, res.skipped, file.name);
  } catch (err) {
    showToast('❌ Lỗi đọc file Excel: ' + err.message, 4000);
  }
}

function handleFusionJsonFile(file, forcedMode = null) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      const selectedMode = forcedMode || (
        state.parts.length > 0 && document.querySelector('input[name="fusionImportMode"]:checked')
          ? document.querySelector('input[name="fusionImportMode"]:checked').value
          : 'replace'
      );
      loadFusionDataPayload(data, selectedMode);
      if ($('modalFusion')) $('modalFusion').style.display = 'none';
    } catch (err) {
      showToast('❌ File JSON không hợp lệ!');
    }
  };
  reader.readAsText(file, 'utf-8');
}

const openIgsModal = () => {
  stagedIgsParts = [];
  window.stagedIgsParts = stagedIgsParts;
  renderIgsPreview();
  if ($('modalIgs')) $('modalIgs').style.display = 'flex';
};
const closeIgsModal = () => {
  if ($('modalIgs')) $('modalIgs').style.display = 'none';
  stagedIgsParts = [];
  window.stagedIgsParts = stagedIgsParts;
  renderIgsPreview();
};
const openFusionModal = () => {
  if ($('fusionImportModeBar')) $('fusionImportModeBar').style.display = state.parts.length > 0 ? 'flex' : 'none';
  if ($('modalFusion')) $('modalFusion').style.display = 'flex';
};
const closeFusionModal = () => {
  if ($('modalFusion')) $('modalFusion').style.display = 'none';
};
const openExcelModal = () => {
  stagedExcelParts = [];
  if ($('excelPreviewWrap')) $('excelPreviewWrap').style.display = 'none';
  if ($('excelImportModeBar')) $('excelImportModeBar').style.display = 'none';
  if ($('btnApplyExcelMerge')) $('btnApplyExcelMerge').style.display = 'none';
  if ($('btnApplyExcelReplace')) {
    $('btnApplyExcelReplace').disabled = true;
    $('btnApplyExcelReplace').style.opacity = '0.5';
    $('btnApplyExcelReplace').textContent = '🔄 Nạp vào bàn xếp phôi';
  }
  if ($('excelFileLabel')) $('excelFileLabel').textContent = 'Chấp nhận .xlsx, .xls, .csv';
  if ($('inpExcelFile')) $('inpExcelFile').value = '';
  if ($('modalExcel')) $('modalExcel').style.display = 'flex';
};
const closeExcelModal = () => {
  if ($('modalExcel')) $('modalExcel').style.display = 'none';
};

function initIgsFusionEvents() {
  // Excel modal
  if ($('btnOpenExcel')) $('btnOpenExcel').onclick = openExcelModal;
  if ($('btnMenuExcel')) $('btnMenuExcel').onclick = openExcelModal;
  if ($('btnQuickExcel')) $('btnQuickExcel').onclick = openExcelModal;
  if ($('btnCloseExcel')) $('btnCloseExcel').onclick = closeExcelModal;
  if ($('btnCancelExcel')) $('btnCancelExcel').onclick = closeExcelModal;
  if ($('btnDownloadExcelTemplate')) $('btnDownloadExcelTemplate').onclick = downloadSampleNestingExcel;

  const excelDropZone = $('excelDropZone');
  const inpExcel = $('inpExcelFile');
  if (excelDropZone && inpExcel) {
    excelDropZone.onclick = () => inpExcel.click();
    excelDropZone.ondragover = e => { e.preventDefault(); excelDropZone.classList.add('dragover'); };
    excelDropZone.ondragleave = () => excelDropZone.classList.remove('dragover');
    excelDropZone.ondrop = e => {
      e.preventDefault();
      excelDropZone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleExcelFileSelected(e.dataTransfer.files[0]);
    };
    inpExcel.onchange = e => {
      if (e.target.files && e.target.files[0]) handleExcelFileSelected(e.target.files[0]);
    };
  }

  const commitExcel = (modeOverride) => {
    if (!stagedExcelParts.length) return;
    let mode = modeOverride;
    if (!mode) {
      const checked = document.querySelector('input[name="excelImportMode"]:checked');
      mode = (state.parts.length > 0 && checked) ? checked.value : 'replace';
    }
    const count = applyImportedParts(stagedExcelParts, mode, {
      source: state.parts.length > 0 && mode === 'merge' && state.drawingSource ? `${state.drawingSource} + Excel` : 'Excel',
      shouldScroll: true
    });
    closeExcelModal();
    showToast(`✓ Đã ${mode === 'merge' ? 'gộp thêm' : 'nạp'} ${count} dòng phôi từ file Excel!`);
  };
  if ($('btnApplyExcelMerge')) $('btnApplyExcelMerge').onclick = () => commitExcel('merge');
  if ($('btnApplyExcelReplace')) $('btnApplyExcelReplace').onclick = () => commitExcel(state.parts.length > 0 ? 'replace' : 'replace');

  // IGS modal
  if ($('btnOpenIgs')) $('btnOpenIgs').onclick = openIgsModal;
  if ($('btnQuickIgs')) $('btnQuickIgs').onclick = openIgsModal;
  if ($('btnCloseIgs')) $('btnCloseIgs').onclick = closeIgsModal;
  if ($('btnCancelIgs')) $('btnCancelIgs').onclick = closeIgsModal;

  const igsDropZone = $('igsDropZone');
  const inpIgs = $('inpIgsFiles');
  if (igsDropZone && inpIgs) {
    igsDropZone.onclick = () => inpIgs.click();
    igsDropZone.ondragover = e => { e.preventDefault(); igsDropZone.classList.add('dragover'); };
    igsDropZone.ondragleave = () => igsDropZone.classList.remove('dragover');
    igsDropZone.ondrop = e => {
      e.preventDefault();
      igsDropZone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length) processIgsFileList(e.dataTransfer.files);
    };
    inpIgs.onchange = e => processIgsFileList(e.target.files);
  }

  if ($('btnApplyIgs')) {
    $('btnApplyIgs').onclick = () => {
      if (!stagedIgsParts.length) return;
      const modeEl = document.querySelector('input[name="igsImportMode"]:checked');
      const mode = (state.parts.length > 0 && modeEl) ? modeEl.value : 'merge';
      const count = applyImportedParts(stagedIgsParts, mode, {
        source: 'File 3D .IGS',
        shouldScroll: true
      });
      closeIgsModal();
      showToast(`✓ Đã nạp ${count} mục từ file .IGS!`);
    };
  }

  // Fusion JSON modal
  if ($('btnLoadFusion')) $('btnLoadFusion').onclick = openFusionModal;
  if ($('btnCloseFusion')) $('btnCloseFusion').onclick = closeFusionModal;
  if ($('btnCancelFusion')) $('btnCancelFusion').onclick = closeFusionModal;

  const fusionDropZone = $('fusionDropZone');
  const inpFusion = $('inpFusionFile');
  if (fusionDropZone && inpFusion) {
    fusionDropZone.onclick = () => inpFusion.click();
    fusionDropZone.ondragover = e => { e.preventDefault(); fusionDropZone.style.borderColor = 'var(--p)'; };
    fusionDropZone.ondragleave = () => { fusionDropZone.style.borderColor = ''; };
    fusionDropZone.ondrop = e => {
      e.preventDefault();
      fusionDropZone.style.borderColor = '';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFusionJsonFile(e.dataTransfer.files[0]);
    };
    inpFusion.onchange = e => {
      if (e.target.files && e.target.files[0]) handleFusionJsonFile(e.target.files[0]);
    };
  }

  // Global drag-and-drop onto the whole page (.xlsx/.xls/.csv, .json, .igs)
  let dragDepth = 0;
  document.addEventListener('dragenter', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      dragDepth++;
      document.body.classList.add('global-drag-active');
    }
  });
  document.addEventListener('dragover', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
    }
  });
  document.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) document.body.classList.remove('global-drag-active');
  });
  document.addEventListener('drop', async e => {
    dragDepth = 0;
    document.body.classList.remove('global-drag-active');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    if (e.target && e.target.closest && e.target.closest('.dropzone')) return;
    e.preventDefault();

    const first = files[0];
    const lname = first.name.toLowerCase();
    if (lname.endsWith('.xlsx') || lname.endsWith('.xls') || lname.endsWith('.csv')) {
      openExcelModal();
      await handleExcelFileSelected(first);
    } else if (lname.endsWith('.json')) {
      handleFusionJsonFile(first, state.parts.length > 0 ? (confirm('Thay thế toàn bộ danh sách hiện tại?\n(Bấm Cancel để Gộp thêm)') ? 'replace' : 'merge') : 'replace');
    } else if (lname.endsWith('.igs') || lname.endsWith('.iges')) {
      openIgsModal();
      processIgsFileList(files);
    } else {
      showToast('⚠️ Chỉ hỗ trợ thả file .xlsx, .xls, .csv, .json (Fusion 360) hoặc .igs!');
    }
  });
}

if (typeof window !== 'undefined') {
  window.decodeFusionHashPayload = decodeFusionHashPayload;
  window.loadFusionDataPayload = loadFusionDataPayload;
  window.checkAndLoadFusionHash = checkAndLoadFusionHash;
  window.stagedIgsParts = stagedIgsParts;
  window.renderIgsPreview = renderIgsPreview;
  window.processIgsFileList = processIgsFileList;
  window.openIgsModal = openIgsModal;
  window.closeIgsModal = closeIgsModal;
  window.openFusionModal = openFusionModal;
  window.closeFusionModal = closeFusionModal;
  window.openExcelModal = openExcelModal;
  window.closeExcelModal = closeExcelModal;
  window.initIgsFusionEvents = initIgsFusionEvents;
}
