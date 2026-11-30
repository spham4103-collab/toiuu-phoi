/**
 * Module: nesting-ui.js - CAD/CAM Workbench UI & Level 3 3D SVG Renderer
 */

function ensureStockForProfile(prof, defaultLength = 6000) {
  const exist = state.stock.find(s => s.profile === prof);
  if (!exist) {
    state.stock.push({
      id: makeId('s_auto'),
      profile: prof,
      name: `Cây nguyên ${numVN(defaultLength)} (${prof})`,
      length: defaultLength || 6000,
      qty: null,
      clamp: state.clamp
    });
  }
}

function updateDrawingMetaBanner() {
  const nameEl = $('inpDrawingName');
  const noteEl = $('inpDrawingNote');
  const badge = $('badgeDrawingSource');
  if (nameEl && nameEl.value !== (state.currentProjectName || '')) nameEl.value = state.currentProjectName || '';
  if (noteEl && noteEl.value !== (state.currentProjectNotes || '')) noteEl.value = state.currentProjectNotes || '';
  if (badge) {
    if (state.drawingSource) {
      badge.textContent = state.drawingSource;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }
}

function makePartEndFromStyle(part) {
  const dims = (window.RC && window.RC.parseSectionDims)
    ? window.RC.parseSectionDims(part.profile, part.w, part.h, part.t)
    : { w: 40, h: 40, t: 1.5 };
  const st = (window.RC && window.RC.inferSectionType)
    ? window.RC.inferSectionType(part.profile, dims.w, dims.h, part.st)
    : 'square';

  const cutL = part.cutL || { type: part.style === 'ke' ? 'miter' : 'flat', angleDeg: part.style === 'ke' ? 45 : 0, face: 'wide', axis: 'x', invert: false };
  const cutR = part.cutR || { type: (part.style === 'ke' || part.style === 'ke1') ? 'miter' : 'flat', angleDeg: (part.style === 'ke' || part.style === 'ke1') ? 45 : 0, face: 'wide', axis: 'x', invert: false };
  const spanFor = (desc) => (desc.face === 'narrow' ? Math.min(dims.w, dims.h) : Math.max(dims.w, dims.h));

  const lp = part._has3DMesh && Array.isArray(part.lp)
    ? part.lp
    : (window.RC ? window.RC.synthesizeEndProfile(cutL.type, cutL.angleDeg, spanFor(cutL), spanFor(cutL), { axis: cutL.axis || 'x', invert: Boolean(cutL.invert), depthMm: cutL.depthMm, sectionType: st }) : null);
  const rp = part._has3DMesh && Array.isArray(part.rp)
    ? part.rp
    : (window.RC ? window.RC.synthesizeEndProfile(cutR.type, cutR.angleDeg, spanFor(cutR), spanFor(cutR), { axis: cutR.axis || 'x', invert: Boolean(cutR.invert), depthMm: cutR.depthMm, sectionType: st }) : null);

  return { st, w: dims.w, h: dims.h, t: dims.t, cutL, cutR, lp, rp };
}

function renderEndMiniSvg(part) {
  const info = makePartEndFromStyle(part);
  const cL = info.cutL || { type: 'flat' };
  const cR = info.cutR || { type: 'flat' };
  const xLTop = cL.type === 'miter' ? 7 : (cL.type === 'saddle' ? 4 : 1);
  const xLBot = cL.type === 'flat' ? 1 : (cL.type === 'saddle' ? 1 : 1);
  const xLMid = cL.type === 'saddle' ? 7 : ((xLTop + xLBot) / 2);
  const xRTop = cR.type === 'miter' ? 23 : (cR.type === 'saddle' ? 27 : 29);
  const xRBot = cR.type === 'flat' ? 29 : 29;
  const xRMid = cR.type === 'saddle' ? 23 : ((xRTop + xRBot) / 2);

  const d = `M ${xLTop} 2 L ${xRTop} 2 Q ${xRMid} 7 ${xRBot} 12 L ${xLBot} 12 Q ${xLMid} 7 ${xLTop} 2 Z`;
  return `<svg class="end-mini-svg" viewBox="0 0 30 14" title="Hình dáng 2 đầu thanh"><path d="${d}" fill="#CCFBF1" stroke="#0F766E" stroke-width="1.3"/></svg>`;
}

function loadMultiProfilePreset() {
  state.currentProjectName = 'Khung 3D Mẫu (Vát góc lẻ 30°/45° + Hàm ếch)';
  state.currentProjectNotes = 'Mẫu kiểm thử ghép lồng biên dạng 3D Cấp độ 3';
  state.drawingSource = 'Mẫu thử 3D';
  state.fusionProject = null;
  state.selectedInspectTarget = null;
  state.expandedBarPatterns = {};
  state.activeProfiles = ['Hộp 50x50x2.0', 'Hộp 40x80x2.0', 'Ống Ø48x2.0'];
  state.selectedTabProfile = 'ALL';
  state.resultFilterProfile = 'ALL';

  const makeCutPart = (id, name, profile, length, qty, cutL, cutR) => {
    const p = { id, name, profile, length, qty, style: 'thang', mat: extractMatFromProfile(profile), cutL, cutR };
    const e = makePartEndFromStyle(p);
    return Object.assign(p, e, {
      style: (cutL.type !== 'flat' && cutR.type !== 'flat') ? 'ke' : ((cutL.type !== 'flat' || cutR.type !== 'flat') ? 'ke1' : 'thang')
    });
  };

  state.parts = [
    makeCutPart('p1', 'Thanh giằng vát 30°', 'Hộp 50x50x2.0', 1150, 4, { type: 'miter', angleDeg: 30, face: 'wide' }, { type: 'miter', angleDeg: 30, face: 'wide' }),
    makeCutPart('p2', 'Chân trụ 1 đầu 45°', 'Hộp 50x50x2.0', 1400, 4, { type: 'flat', angleDeg: 0, face: 'wide' }, { type: 'miter', angleDeg: 45, face: 'wide' }),
    makeCutPart('p3', 'Dầm khung 40x80 ke 45°', 'Hộp 40x80x2.0', 1650, 4, { type: 'miter', angleDeg: 45, face: 'wide' }, { type: 'miter', angleDeg: 45, face: 'wide' }),
    makeCutPart('p4', 'Thanh ngang 40x80', 'Hộp 40x80x2.0', 820, 4, { type: 'flat', angleDeg: 0, face: 'wide' }, { type: 'flat', angleDeg: 0, face: 'wide' }),
    makeCutPart('p5', 'Ống nối hàm ếch', 'Ống Ø48x2.0', 960, 4, { type: 'saddle', angleDeg: 0, depthMm: 22, face: 'wide' }, { type: 'saddle', angleDeg: 0, depthMm: 22, face: 'wide' }),
    makeCutPart('p6', 'Ống chống thẳng', 'Ống Ø48x2.0', 740, 4, { type: 'flat', angleDeg: 0, face: 'wide' }, { type: 'flat', angleDeg: 0, face: 'wide' })
  ];

  state.stock = [
    { id: 's1', name: 'Cây nguyên 6.000 (Hộp 50x50x2.0)', profile: 'Hộp 50x50x2.0', length: 6000, qty: null, clamp: 120 },
    { id: 's2', name: 'Cây nguyên 6.000 (Hộp 40x80x2.0)', profile: 'Hộp 40x80x2.0', length: 6000, qty: null, clamp: 120 },
    { id: 's3', name: 'Cây nguyên 6.000 (Ống Ø48x2.0)', profile: 'Ống Ø48x2.0', length: 6000, qty: null, clamp: 120 }
  ];

  state.method = 'cnc';
  state.kerf = 2;
  state.clamp = 120;
  state.headTrim = 5;
  state.commonLine = true;
  state.commonKerf = 0.2;
  state.interlock = true;
  state.gap = 0;

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  showToast('Đã nạp mẫu 3D đa quy cách (Hộp vuông 30°, Chữ nhật 40x80, Ống hàm ếch)!');
}

function loadUserCase() {
  state.currentProjectName = 'Khung hộp 30x30x1.8 (18 chi tiết)';
  state.currentProjectNotes = '';
  state.drawingSource = 'Mẫu thử';
  state.fusionProject = null;
  state.selectedInspectTarget = null;
  state.expandedBarPatterns = {};
  state.activeProfiles = ['Hộp 30x30x1.8'];
  state.selectedTabProfile = 'Hộp 30x30x1.8';
  state.resultFilterProfile = 'ALL';

  state.parts = [
    { id: 'p1', name: 'Hộp 30x30x1.8 L835', profile: 'Hộp 30x30x1.8', length: 835, qty: 4, style: 'ke1', mat: 30 },
    { id: 'p2', name: 'Hộp 30x30x1.8 L1100', profile: 'Hộp 30x30x1.8', length: 1100, qty: 2, style: 'ke', mat: 30 },
    { id: 'p3', name: 'Hộp 30x30x1.8 L640', profile: 'Hộp 30x30x1.8', length: 640, qty: 8, style: 'thang', mat: 0 },
    { id: 'p4', name: 'Hộp 30x30x1.8 L1040', profile: 'Hộp 30x30x1.8', length: 1040, qty: 3, style: 'thang', mat: 0 },
    { id: 'p5', name: 'Hộp 30x30x1.8 L453', profile: 'Hộp 30x30x1.8', length: 453, qty: 1, style: 'thang', mat: 0 }
  ].map(p => Object.assign(p, makePartEndFromStyle(p)));

  state.stock = [{ id: 's1', name: 'Cây nguyên 6.000 (Hộp 30x30x1.8)', profile: 'Hộp 30x30x1.8', length: 6000, qty: null, clamp: state.clamp }];

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  showToast('Đã nạp mẫu 18 chi tiết Hộp 30x30x1.8!');
}

function restoreTabSessionDraft() {
  if (typeof loadTabSessionDraft !== 'function') return false;
  const draft = loadTabSessionDraft();
  if (!draft) return false;
  state.currentProjectName = draft.currentProjectName || '';
  state.currentProjectNotes = draft.currentProjectNotes || '';
  state.drawingSource = draft.drawingSource || '';
  state.activeProfiles = Array.isArray(draft.activeProfiles) && draft.activeProfiles.length ? draft.activeProfiles : ['Hộp 30x30x1.8'];
  state.selectedTabProfile = draft.selectedTabProfile || 'ALL';
  state.resultFilterProfile = draft.resultFilterProfile || 'ALL';
  state.method = draft.method || 'cnc';
  state.kerf = draft.kerf != null ? Number(draft.kerf) : 2;
  state.clamp = draft.clamp != null ? Number(draft.clamp) : 120;
  state.headTrim = draft.headTrim != null ? Number(draft.headTrim) : 5;
  state.commonLine = draft.commonLine != null ? Boolean(draft.commonLine) : true;
  state.commonKerf = draft.commonKerf != null ? Number(draft.commonKerf) : 0.2;
  state.interlock = draft.interlock != null ? Boolean(draft.interlock) : true;
  state.gap = draft.gap != null ? Number(draft.gap) : 0;
  state.cadViewMode = draft.cadViewMode || 'front';
  state.cadZoomPct = Number(draft.cadZoomPct) || 100;
  state.parts = (Array.isArray(draft.parts) ? draft.parts : []).map(p => Object.assign({}, p, makePartEndFromStyle(p)));
  state.stock = Array.isArray(draft.stock) ? draft.stock : [];

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  if (state.parts.some(p => Number(p.length) > 0 && Number(p.qty) > 0)) {
    calculateOptimization(false);
  } else {
    renderResults(null);
  }
  return true;
}

function addSmartCutLinesFromText(rawText) {
  if (!window.parseSmartCutBatch) return 0;
  const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);
  const defProf = (state.selectedTabProfile && state.selectedTabProfile !== 'ALL')
    ? state.selectedTabProfile
    : (state.activeProfiles[0] || 'Hộp 30×30×1.8');
  const parsedList = window.parseSmartCutBatch(rawText, { existingProfiles: allProfs, defaultProfile: defProf });
  if (!parsedList.length) return 0;

  parsedList.forEach((item, idx) => {
    const part = Object.assign({
      id: makeId('p_smart_' + idx),
      name: item.name,
      profile: item.profile,
      length: item.length,
      qty: item.qty,
      style: item.style,
      cutL: item.cutL,
      cutR: item.cutR,
      mat: item.mat,
      st: item.sectionType,
      w: item.w,
      h: item.h,
      t: item.t
    });
    Object.assign(part, makePartEndFromStyle(part));
    state.parts.push(part);
    if (!state.activeProfiles.includes(part.profile)) {
      state.activeProfiles.push(part.profile);
    }
    ensureStockForProfile(part.profile);
  });

  if (parsedList.length > 1 && state.activeProfiles.length > 1) {
    state.selectedTabProfile = 'ALL';
  } else if (parsedList.length === 1) {
    state.selectedTabProfile = parsedList[0].profile;
  }

  ensureProfilesConsistency();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  return parsedList.length;
}

function resetWorkspaceBlank() {
  state.currentProjectName = '';
  state.currentProjectNotes = '';
  state.drawingSource = '';
  state.fusionProject = null;
  state.selectedInspectTarget = null;
  state.expandedBarPatterns = {};
  state.activeProfiles = ['Hộp 30x30x1.8'];
  state.selectedTabProfile = 'Hộp 30x30x1.8';
  state.resultFilterProfile = 'ALL';
  state.parts = [];
  state.stock = [{
    id: makeId('s_auto'),
    profile: 'Hộp 30x30x1.8',
    name: 'Cây nguyên 6.000 (Hộp 30x30x1.8)',
    length: 6000,
    qty: null,
    clamp: state.clamp
  }];
  state.result = null;

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  renderResults(null);
  if ($('resultsSection')) $('resultsSection').style.display = 'none';
}

function updateInputsFromState() {
  if ($('inpKerf')) $('inpKerf').value = state.kerf;
  if ($('inpClamp')) $('inpClamp').value = state.clamp;
  if ($('inpHeadTrim')) $('inpHeadTrim').value = state.headTrim;
  if ($('inpCommonKerf')) $('inpCommonKerf').value = state.commonKerf;
  if ($('chkInterlock')) $('chkInterlock').checked = state.interlock;
  if ($('chkCommonLine')) $('chkCommonLine').checked = state.commonLine;
  if ($('boxCommonKerf')) $('boxCommonKerf').style.opacity = state.commonLine ? '1' : '0.45';

  if ($('btnMethodLaser') && $('btnMethodSaw')) {
    if (state.method === 'cnc') {
      $('btnMethodLaser').classList.add('active');
      $('btnMethodSaw').classList.remove('active');
    } else {
      $('btnMethodSaw').classList.add('active');
      $('btnMethodLaser').classList.remove('active');
    }
  }
}

function ensureProfilesConsistency() {
  const set = new Set(state.activeProfiles);
  state.parts.forEach(p => { if (p.profile) set.add(p.profile); });
  state.activeProfiles = Array.from(set).filter(Boolean);
  if (!state.activeProfiles.length) state.activeProfiles = ['Hộp 30x30x1.8'];
  if (!state.activeProfiles.includes(state.selectedTabProfile) && state.selectedTabProfile !== 'ALL') {
    state.selectedTabProfile = state.activeProfiles[0];
  }
}

function syncProfileDatalist() {
  const dl = $('profileOptionsDatalist');
  if (!dl) return;
  const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);
  dl.innerHTML = allProfs.map(p => `<option value="${escapeHtml(p)}"></option>`).join('');
}

function getProfileOptionsHtml(currentProfile) {
  const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || []), currentProfile])).filter(Boolean);
  return allProfs.map(p => `<option value="${escapeHtml(p)}" ${p === currentProfile ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('');
}

function renderProfileTabs() {
  ensureProfilesConsistency();
  syncProfileDatalist();
  const container = $('profileTabsBar');
  if (!container) return;
  container.innerHTML = '';

  const allTab = document.createElement('button');
  allTab.type = 'button';
  allTab.className = `profile-tab ${state.selectedTabProfile === 'ALL' ? 'active' : ''}`;
  allTab.innerHTML = `<span>Tất cả quy cách</span> <span class="profile-tab-badge">${state.parts.length} mục</span>`;
  allTab.onclick = () => {
    state.selectedTabProfile = 'ALL';
    renderProfileTabs();
    renderActiveProfileBanner();
    renderPartsList();
    renderStockList();
  };
  container.appendChild(allTab);

  state.activeProfiles.forEach(prof => {
    const partsOfProf = state.parts.filter(p => p.profile === prof);
    const totalPcs = partsOfProf.reduce((a, b) => a + (+b.qty || 0), 0);
    let barsNeededText = '';
    if (totalPcs > 0 && state.result && state.result.summaryByProfile) {
      const sp = state.result.summaryByProfile.find(s => s.profile === prof);
      if (sp && sp.totalBars > 0) barsNeededText = `<span class="profile-tab-bars-needed">${sp.totalBars} cây</span>`;
    }
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.dataset.prof = prof;
    tab.className = `profile-tab ${state.selectedTabProfile === prof ? 'active' : ''}`;
    tab.innerHTML = `<span>${escapeHtml(prof)}</span> <span class="profile-tab-badge">${partsOfProf.length} mục (${totalPcs} ct)</span> ${barsNeededText}`;
    tab.onclick = () => {
      state.selectedTabProfile = prof;
      renderProfileTabs();
      renderActiveProfileBanner();
      renderPartsList();
      renderStockList();
    };
    container.appendChild(tab);
  });
}

function renderActiveProfileBanner() {
  const container = $('activeProfileBannerWrap');
  if (!container) return;
  const cur = state.selectedTabProfile;

  if (cur === 'ALL') {
    const totalPcs = state.parts.reduce((a, b) => a + (+b.qty || 0), 0);
    const totalBars = (totalPcs > 0 && state.result && state.result.bars) ? state.result.bars.length : 0;
    container.innerHTML = `
      <div class="active-profile-header-banner" style="background:#F8FAFC;border-color:#CBD5E1;">
        <div class="active-profile-title" style="color:var(--dark);">Toàn bộ bản vẽ (${state.activeProfiles.length} quy cách)</div>
        <div class="active-profile-kpis" style="color:var(--mut);">
          <span>${state.parts.length} dòng · ${totalPcs} thanh</span>
          <span class="active-kpi-highlight" style="background:var(--dark);">Cần: ${totalBars} cây</span>
        </div>
      </div>
    `;
    if ($('stockCardTitle')) $('stockCardTitle').textContent = 'Cây nguyên & Phôi sẵn (Toàn bộ)';
    return;
  }

  const partsOfProf = state.parts.filter(p => p.profile === cur);
  const totalPcs = partsOfProf.reduce((a, b) => a + (+b.qty || 0), 0);
  let barKpiHTML = '<span style="color:#64748B;">Chưa có chi tiết</span>';
  if (totalPcs > 0 && state.result && state.result.summaryByProfile) {
    const sp = state.result.summaryByProfile.find(s => s.profile === cur);
    if (sp && sp.totalBars > 0) {
      barKpiHTML = `<span class="active-kpi-highlight">Cần ${sp.totalBars} cây</span> <span>· Lồng 3D bớt ${numVN(sp.usageStats.totalInterlockSaving, 1)} mm</span>`;
    }
  }

  container.innerHTML = `
    <div class="active-profile-header-banner">
      <div class="active-profile-title">Quy cách: <span style="text-decoration:underline;">${escapeHtml(cur)}</span></div>
      <div class="active-profile-kpis"><span>${partsOfProf.length} mục (${totalPcs} thanh)</span> ${barKpiHTML}</div>
    </div>
  `;
  if ($('stockCardTitle')) $('stockCardTitle').textContent = `Cây phôi cho: ${cur}`;
}

function renderPartsList() {
  const container = $('partsList');
  if (!container) return;
  container.innerHTML = '';

  const filteredParts = state.selectedTabProfile === 'ALL'
    ? state.parts
    : state.parts.filter(p => p.profile === state.selectedTabProfile);

  let totalPieces = 0;
  state.parts.forEach(p => { totalPieces += (+p.qty || 0); });

  if (!filteredParts.length) {
    container.innerHTML = `
      <div style="padding:22px 16px;text-align:center;color:var(--mut);font-size:13.5px;background:#F8FAFC;border-radius:8px;margin-top:8px;">
        Chưa có chi tiết nào cho <b>${escapeHtml(state.selectedTabProfile)}</b>.<br>
        Bấm <b>"+ Thêm chi tiết"</b>, <b>"📊 Nhập Excel"</b> hoặc kéo thả file <b>.xlsx / .csv / .json / .igs</b>.
      </div>
    `;
    if ($('lblPartCount')) $('lblPartCount').textContent = `${state.activeProfiles.length} loại · ${state.parts.length} mục · ${totalPieces} chi tiết`;
    return;
  }

  const endTypeOptions = curVal => `
    <option value="flat" ${curVal === 'flat' ? 'selected' : ''}>Vuông 90°</option>
    <option value="miter" ${curVal === 'miter' ? 'selected' : ''}>Vát góc θ°</option>
    <option value="saddle" ${curVal === 'saddle' ? 'selected' : ''}>Hàm ếch</option>
  `;

  filteredParts.forEach(part => {
    const originalIndex = state.parts.findIndex(x => x.id === part.id);
    const color = getColor(originalIndex);
    const endMeta = makePartEndFromStyle(part);
    const cL = endMeta.cutL;
    const cR = endMeta.cutR;

    const row = document.createElement('div');
    row.className = 'parts-row';
    row.dataset.id = part.id;

    row.innerHTML = `
      <div class="color-dot" style="--c: ${color};" title="Màu chi tiết ${originalIndex + 1}"></div>
      <div>
        <div style="display:flex; align-items:center; gap:6px;">
          ${renderEndMiniSvg(part)}
          <input type="text" value="${escapeHtml(part.name || '')}" placeholder="Tên chi tiết (vd: Giằng L1150)" data-f="name" style="flex:1;">
        </div>
        <div class="end-shape-row">
          <input type="text" list="profileOptionsDatalist" class="row-profile-input" value="${escapeHtml(part.profile || '')}" data-id="${part.id}" title="Chọn hoặc gõ quy cách mới (vd: Hộp 25x50x1.5, Ống Ø60x2)">
          ${part._has3DMesh ? `<span style="font-size:10px; font-weight:800; color:#0369A1; background:#E0F2FE; border-radius:4px; padding:2px 6px;" title="Biên dạng 36 điểm trích trực tiếp từ khối 3D CAD Fusion 360">🔷 3D CAD (36đ)</span>` : ''}
          <span class="end-pill-grp" title="Hình dáng đầu Trái">
            <b>Trái:</b>
            <select data-end="L">${endTypeOptions(cL.type)}</select>
            ${cL.type === 'miter' ? `<input type="number" min="1" max="75" step="0.5" value="${cL.angleDeg || 45}" data-ang="L" style="width:42px;" title="Góc vát (°)">°` : ''}
          </span>
          <span class="end-pill-grp" title="Hình dáng đầu Phải">
            <b>Phải:</b>
            <select data-end="R">${endTypeOptions(cR.type)}</select>
            ${cR.type === 'miter' ? `<input type="number" min="1" max="75" step="0.5" value="${cR.angleDeg || 45}" data-ang="R" style="width:42px;" title="Góc vát (°)">°` : ''}
          </span>
        </div>
      </div>
      <div><input type="text" class="so" value="${part.length || ''}" placeholder="Dài" data-f="length"></div>
      <div><input type="number" min="1" class="so" value="${part.qty || ''}" placeholder="SL" data-f="qty"></div>
      <div>
        <div class="miter-btns">
          <button type="button" class="miter-btn ${part.style === 'thang' ? 'active' : ''}" data-style="thang">Thẳng</button>
          <button type="button" class="miter-btn ${part.style === 'ke1' ? 'active' : ''}" data-style="ke1">Ke 1</button>
          <button type="button" class="miter-btn ${part.style === 'ke' ? 'active' : ''}" data-style="ke">Ke 2</button>
        </div>
      </div>
      <div>
        <input type="text" class="so" value="${part.style === 'thang' ? '' : ((part.mat && part.mat >= 5) ? part.mat : extractMatFromProfile(part.profile))}"
               placeholder="Vát" data-f="mat" ${part.style === 'thang' ? 'disabled style="opacity:0.4;"' : ''}>
      </div>
      <div><button type="button" class="btn-del" title="Xóa dòng">&times;</button></div>
    `;

    const refreshPartContours = () => {
      part._has3DMesh = false;
      const upd = makePartEndFromStyle(part);
      part.st = upd.st;
      part.w = upd.w;
      part.h = upd.h;
      part.t = upd.t;
      part.lp = upd.lp;
      part.rp = upd.rp;
      part.style = (upd.cutL.type !== 'flat' && upd.cutR.type !== 'flat') ? 'ke'
        : ((upd.cutL.type !== 'flat' || upd.cutR.type !== 'flat') ? 'ke1' : 'thang');
    };

    const applySmartFillToRow = (rawStr) => {
      if (!window.parseSmartCutLine) return false;
      const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);
      const parsed = window.parseSmartCutLine(rawStr, { existingProfiles: allProfs });
      if (!parsed) return false;
      part.name = parsed.name;
      part.profile = parsed.profile;
      part.length = parsed.length;
      part.qty = parsed.qty;
      part.style = parsed.style;
      part.cutL = parsed.cutL;
      part.cutR = parsed.cutR;
      part.mat = parsed.mat;
      part.st = parsed.sectionType;
      part.w = parsed.w;
      part.h = parsed.h;
      part.t = parsed.t;
      refreshPartContours();
      if (!state.activeProfiles.includes(part.profile)) state.activeProfiles.push(part.profile);
      ensureProfilesConsistency();
      ensureStockForProfile(part.profile);
      renderProfileTabs();
      renderActiveProfileBanner();
      renderStockList();
      renderPartsList();
      calculateOptimization(false);
      return true;
    };

    const nameInp = row.querySelector('[data-f="name"]');
    nameInp.oninput = e => {
      part.name = e.target.value;
      autoRecalc();
    };
    nameInp.onkeydown = e => {
      if (e.key === 'Enter' && (!part.length || Number(part.length) <= 0)) {
        if (applySmartFillToRow(nameInp.value)) {
          e.preventDefault();
          showToast('⚡ Đã tự động tách chi tiết từ chuỗi nhập!');
        }
      }
    };

    const profInp = row.querySelector('.row-profile-input');
    const commitProfileInput = () => {
      const val = String(profInp.value || '').trim();
      if (!val) {
        profInp.value = part.profile || '';
        return;
      }
      if ((!part.length || Number(part.length) <= 0) && applySmartFillToRow(val)) {
        showToast('⚡ Đã tự động tách quy cách, chiều dài và SL!');
        return;
      }
      const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);
      const info = window.normalizeProfileInfo ? window.normalizeProfileInfo(val, allProfs) : { profile: val };
      const newProf = info ? info.profile : val;
      if (newProf === part.profile && profInp.value === newProf) return;
      part.profile = newProf;
      if (info && info.sectionType) {
        part.st = info.sectionType;
        part.w = info.w;
        part.h = info.h;
        part.t = info.t;
      }
      part.mat = extractMatFromProfile(part.profile);
      refreshPartContours();
      if (!state.activeProfiles.includes(part.profile)) state.activeProfiles.push(part.profile);
      ensureProfilesConsistency();
      ensureStockForProfile(part.profile);
      renderProfileTabs();
      renderActiveProfileBanner();
      renderStockList();
      renderPartsList();
      autoRecalc();
    };
    profInp.onchange = commitProfileInput;
    profInp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitProfileInput();
      }
    };

    ['L', 'R'].forEach(side => {
      const sel = row.querySelector(`select[data-end="${side}"]`);
      const angInp = row.querySelector(`input[data-ang="${side}"]`);
      if (sel) {
        sel.onchange = e => {
          const curDesc = side === 'L' ? Object.assign({}, cL) : Object.assign({}, cR);
          curDesc.type = e.target.value;
          if (curDesc.type === 'miter' && !curDesc.angleDeg) curDesc.angleDeg = 45;
          if (curDesc.type === 'saddle' && !curDesc.depthMm) curDesc.depthMm = Math.round(extractMatFromProfile(part.profile) * 0.45);
          if (side === 'L') part.cutL = curDesc;
          else part.cutR = curDesc;
          refreshPartContours();
          renderPartsList();
          autoRecalc();
        };
      }
      if (angInp) {
        angInp.oninput = e => {
          const angVal = Math.max(1, Math.min(75, parseFloat(e.target.value) || 45));
          const curDesc = side === 'L' ? Object.assign({}, cL) : Object.assign({}, cR);
          curDesc.type = 'miter';
          curDesc.angleDeg = angVal;
          if (side === 'L') part.cutL = curDesc;
          else part.cutR = curDesc;
          refreshPartContours();
          autoRecalc();
        };
      }
    });

    row.querySelector('[data-f="length"]').oninput = e => {
      part.length = parseVN(e.target.value);
      autoRecalc();
    };
    row.querySelector('[data-f="qty"]').oninput = e => {
      part.qty = parseInt(e.target.value, 10) || 0;
      autoRecalc();
    };
    row.querySelector('[data-f="mat"]').oninput = e => {
      part.mat = parseVN(e.target.value);
      autoRecalc();
    };

    row.querySelectorAll('.miter-btn').forEach(btn => {
      btn.onclick = () => {
        part.style = btn.dataset.style;
        part.cutL = { type: part.style === 'ke' ? 'miter' : 'flat', angleDeg: part.style === 'ke' ? 45 : 0, face: 'wide' };
        part.cutR = { type: (part.style === 'ke' || part.style === 'ke1') ? 'miter' : 'flat', angleDeg: (part.style === 'ke' || part.style === 'ke1') ? 45 : 0, face: 'wide' };
        if (part.style !== 'thang' && !part.mat) part.mat = extractMatFromProfile(part.profile);
        refreshPartContours();
        renderPartsList();
        autoRecalc();
      };
    });

    row.querySelector('.btn-del').onclick = () => {
      state.parts = state.parts.filter(p => p.id !== part.id);
      renderProfileTabs();
      renderActiveProfileBanner();
      renderPartsList();
      autoRecalc();
    };

    container.appendChild(row);
  });

  if ($('lblPartCount')) $('lblPartCount').textContent = `${state.activeProfiles.length} loại · ${state.parts.length} mục · ${totalPieces} chi tiết`;
}

function renderStockList() {
  ensureProfilesConsistency();
  const container = $('stockList');
  if (!container) return;
  container.innerHTML = '';

  const targetProf = state.selectedTabProfile;
  const stocksToShow = targetProf === 'ALL' ? state.stock : state.stock.filter(s => s.profile === targetProf);

  if (targetProf !== 'ALL' && !stocksToShow.some(s => s.profile === targetProf && s.qty === null)) {
    state.stock.push({
      id: makeId('s_auto'),
      profile: targetProf,
      name: `Cây nguyên 6.000 (${targetProf})`,
      length: 6000,
      qty: null,
      clamp: state.clamp
    });
    renderStockList();
    return;
  }

  stocksToShow.forEach(stock => {
    const row = document.createElement('div');
    row.className = 'stock-row';
    row.innerHTML = `
      <div><input type="text" value="${escapeHtml(stock.name || '')}" placeholder="Tên phôi" data-f="name"></div>
      <div><input type="text" class="so" value="${stock.length || ''}" placeholder="Dài" data-f="length"></div>
      <div><input type="text" class="so" value="${stock.qty === null ? '' : stock.qty}" placeholder="∞" title="Để trống = không giới hạn" data-f="qty"></div>
      <div><button type="button" class="btn-del" title="Xóa">&times;</button></div>
    `;
    row.querySelector('[data-f="name"]').oninput = e => { stock.name = e.target.value; autoRecalc(); };
    row.querySelector('[data-f="length"]').oninput = e => { stock.length = parseVN(e.target.value); autoRecalc(); };
    row.querySelector('[data-f="qty"]').oninput = e => {
      const v = e.target.value.trim();
      stock.qty = v === '' ? null : (parseInt(v, 10) || 0);
      autoRecalc();
    };
    row.querySelector('.btn-del').onclick = () => {
      state.stock = state.stock.filter(s => s.id !== stock.id);
      renderStockList();
      autoRecalc();
    };
    container.appendChild(row);
  });
}

function calculateOptimization(shouldScroll = false) {
  const validParts = state.parts.filter(p => Number(p.length) > 0 && Number(p.qty) > 0);
  if (!validParts.length) {
    state.result = null;
    renderResults(null);
    renderProfileTabs();
    renderActiveProfileBanner();
    if (typeof saveTabSessionDraft === 'function') saveTabSessionDraft();
    if (shouldScroll) showToast('Vui lòng nhập ít nhất 1 chi tiết có chiều dài và số lượng!');
    return;
  }

  const partProfiles = new Set(validParts.map(p => p.profile || 'Chung'));
  let addedStock = false;
  partProfiles.forEach(prof => {
    if (!state.stock.some(s => s.profile === prof && Number(s.length) > 0)) {
      state.stock.push({ id: makeId('s_auto'), profile: prof, name: `Cây nguyên 6.000 (${prof})`, length: 6000, qty: null, clamp: state.clamp });
      addedStock = true;
    }
  });
  if (addedStock) renderStockList();

  state.kerf = parseVN($('inpKerf') ? $('inpKerf').value : state.kerf);
  state.clamp = parseVN($('inpClamp') ? $('inpClamp').value : state.clamp);
  state.headTrim = parseVN($('inpHeadTrim') ? $('inpHeadTrim').value : state.headTrim);
  state.commonKerf = parseVN($('inpCommonKerf') ? $('inpCommonKerf').value : state.commonKerf) || 0.2;
  state.interlock = $('chkInterlock') ? $('chkInterlock').checked : state.interlock;
  state.commonLine = $('chkCommonLine') ? $('chkCommonLine').checked : state.commonLine;

  state.stock.forEach(s => { s.clamp = state.clamp; });
  if (typeof saveTabSessionDraft === 'function') saveTabSessionDraft();

  const engineData = {
    use3DSolver: true,
    kerf: state.kerf,
    clampTail: state.clamp,
    headTrim: state.headTrim,
    interlock: state.interlock,
    commonLine: state.commonLine,
    commonKerf: state.commonKerf,
    gap: 0,
    stock: state.stock.filter(s => Number(s.length) > 0).map((s, idx) => ({
      label: s.name || (s.qty === null ? `Cây nguyên ${numVN(s.length)}` : `Phôi sẵn ${numVN(s.length)}`),
      length: Number(s.length),
      clampTail: state.clamp,
      qty: s.qty,
      priority: s.qty !== null ? (-1000 + idx) : idx,
      profile: s.profile || 'Chung'
    })),
    parts: validParts.map(p => {
      const endMeta = makePartEndFromStyle(p);
      return {
        label: p.id,
        length: Number(p.length),
        qty: Number(p.qty),
        end_style: p.style || 'thang',
        mat: p.style === 'thang' ? 0 : ((p.mat && p.mat >= 5) ? Number(p.mat) : extractMatFromProfile(p.profile)),
        profile: p.profile || 'Chung',
        st: endMeta.st,
        w: endMeta.w,
        h: endMeta.h,
        t: endMeta.t,
        lp: endMeta.lp,
        rp: endMeta.rp
      };
    })
  };

  try {
    const result = RC.solve(engineData);
    state.result = result;
    state.selectedInspectTarget = null;
    renderResults(result);
    renderProfileTabs();
    renderActiveProfileBanner();

    if ($('resultsSection')) {
      $('resultsSection').style.display = 'block';
      if (shouldScroll) $('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    console.error(err);
    if (shouldScroll) showToast('Lỗi tính toán: ' + err.message);
  }
}

let recalcTimeout = null;
function autoRecalc() {
  clearTimeout(recalcTimeout);
  recalcTimeout = setTimeout(() => calculateOptimization(false), 110);
}

function renderResults(res) {
  const sec = $('resultsSection');
  if (!sec) return;
  sec.style.display = 'block';

  if (!res || !res.bars || !res.bars.length) {
    $('kpiContainer').innerHTML = `
      <div class="kpi-card highlight"><div class="kpi-val">0</div><div class="kpi-label">tổng số cây cần cắt</div></div>
      <div class="kpi-card"><div class="kpi-val">0.0%</div><div class="kpi-label">hiệu suất tận dụng</div></div>
      <div class="kpi-card"><div class="kpi-val">0 mm</div><div class="kpi-label">tổng phế liệu / đề-xê</div></div>
      <div class="kpi-card interlock-3d"><div class="kpi-val">+0 mm</div><div class="kpi-label">tiết kiệm lồng 3D</div></div>
    `;
    $('warningsContainer').innerHTML = '';
    $('materialsContainer').innerHTML = '';
    $('resultFilterTabs').innerHTML = '';
    $('patternsContainer').innerHTML = '<div style="padding:32px;text-align:center;color:var(--mut);background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:12px;">Nhập chi tiết hoặc tải file Fusion 360 / Excel để xem sơ đồ cắt 3D.</div>';
    closeInspectorPanel();
    return;
  }

  const cmp = window.WorkshopExport.computeNestingBomSummary({ result: res });
  const k = cmp.kpis;
  const numProfiles = res.summaryByProfile ? res.summaryByProfile.length : 1;

  $('kpiContainer').style.gridTemplateColumns = 'repeat(4, 1fr)';
  $('kpiContainer').innerHTML = `
    <div class="kpi-card highlight">
      <div class="kpi-val">${numVN(k.totalBars)} cây</div>
      <div class="kpi-label">${numVN(k.totalPiecesCut)} chi tiết · ${numProfiles} quy cách</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(k.efficiency, 1)}%</div>
      <div class="kpi-label">tận dụng · hao hụt ${numVN(k.wastePct, 1)}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(k.wasteMm, 0)} mm</div>
      <div class="kpi-label">tổng đề-xê / phế liệu (${numVN(k.wasteM, 2)} m)</div>
    </div>
    <div class="kpi-card interlock-3d">
      <div class="kpi-val">✨ +${numVN(k.savingMm, 1)} mm</div>
      <div class="kpi-label">tiết kiệm lồng 3D${k.barsSaved > 0 ? ` (giảm ${k.barsSaved} cây)` : ''}</div>
    </div>
  `;

  let warnHTML = '';
  if (res.unfulfilled && res.unfulfilled.length > 0) {
    warnHTML = `<div class="err-box"><b>Cảnh báo không xếp vừa:</b> ${res.unfulfilled.map(x => `[${escapeHtml(x.profile)}] ${numVN(x.length)} mm (thiếu ${x.qtyMissing})`).join(', ')}.</div>`;
  }
  $('warningsContainer').innerHTML = warnHTML;

  renderMaterialsGrouped(res);
  renderResultFilterTabs(res);
  renderPatternsGrouped(res);
}

function renderResultFilterTabs(res) {
  const container = $('resultFilterTabs');
  if (!container) return;
  container.innerHTML = '';

  const profiles = res.summaryByProfile ? res.summaryByProfile.map(s => s.profile) : [];
  if (state.resultFilterProfile !== 'ALL' && !profiles.includes(state.resultFilterProfile)) state.resultFilterProfile = 'ALL';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `profile-tab ${state.resultFilterProfile === 'ALL' ? 'active' : ''}`;
  allBtn.innerHTML = `<span>Tất cả (${res.bars.length} cây)</span>`;
  allBtn.onclick = () => {
    state.resultFilterProfile = 'ALL';
    renderResultFilterTabs(res);
    renderPatternsGrouped(res);
  };
  container.appendChild(allBtn);

  profiles.forEach(prof => {
    const profSummary = res.summaryByProfile.find(s => s.profile === prof);
    const barCount = profSummary ? profSummary.totalBars : 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `profile-tab ${state.resultFilterProfile === prof ? 'active' : ''}`;
    btn.innerHTML = `<span>${escapeHtml(prof)} (${barCount} cây)</span>`;
    btn.onclick = () => {
      state.resultFilterProfile = prof;
      renderResultFilterTabs(res);
      renderPatternsGrouped(res);
    };
    container.appendChild(btn);
  });
}

function closeInspectorPanel() {
  state.selectedInspectTarget = null;
  if ($('closeupInspectorPanel')) $('closeupInspectorPanel').style.display = 'none';
}

function openInspectorForPiece(patIdx, cutIdx) {
  const cache = HINH_CACHE[patIdx];
  if (!cache || !cache.L || !cache.L.pieces[cutIdx]) return;
  const pieces = cache.L.pieces;
  const cur = pieces[cutIdx];
  const prev = cutIdx > 0 ? pieces[cutIdx - 1] : null;
  const next = cutIdx + 1 < pieces.length ? pieces[cutIdx + 1] : null;
  const cut = cur.c || {};
  const partIdx = state.parts.findIndex(x => x.id === cut.label);
  const partObj = partIdx >= 0 ? state.parts[partIdx] : null;
  const name = (partObj && partObj.name) ? partObj.name : (cut.label || `Chi tiết #${cutIdx + 1}`);

  state.selectedInspectTarget = { patIdx, cutIdx };
  const panel = $('closeupInspectorPanel');
  if (!panel) return;
  panel.style.display = 'block';

  $('inspectorTitle').textContent = `Soi chi tiết #${cutIdx + 1}: ${name} (${cache.p.profile})`;
  $('inspectorSvgWrap').innerHTML = window.WorkshopExport.buildCloseUpInspectorSvg(cur, prev, next, state.cadViewMode, cache.p.profile, partIdx >= 0 ? partIdx : cutIdx);

  const rotDeg = (cut.rotStep || 0) * 10;
  const x0 = cur.xStart != null ? cur.xStart : 0;
  const x1 = cur.xEnd != null ? cur.xEnd : (x0 + (cut.length || 0));
  const cutModeTxt = cut.isCommonLinePrev ? '✂️ Cắt chung đường (Common-line)' : 'Tách chi tiết an toàn';

  $('inspectorMetaGrid').innerHTML = `
    <div class="inspector-cell"><span>Chi tiết / Quy cách</span><strong>${escapeHtml(name)} (${escapeHtml(cache.p.profile)})</strong></div>
    <div class="inspector-cell"><span>Chiều dài phủ bì (L_max)</span><strong>${numVN(cut.length)} mm</strong></div>
    <div class="inspector-cell"><span>Góc xoay lắp máy</span><strong>↻ ${rotDeg}° (${cut.st || 'hộp'})</strong></div>
    <div class="inspector-cell"><span>Đảo đầu 180°</span><strong>${cut.flip ? '⇄ Có đảo đầu' : 'Không (chiều gốc)'}</strong></div>
    <div class="inspector-cell"><span>Tọa độ trên cây 6m</span><strong>${numVN(x0, 1)} → ${numVN(x1, 1)} mm</strong></div>
    <div class="inspector-cell"><span>Lồng 3D &amp; Chế độ cắt</span><strong style="color:#0F766E;">-${numVN(cut.overlapPrevMm || 0, 1)} mm · ${cutModeTxt}</strong></div>
  `;
}

function renderPatternsGrouped(res) {
  const container = $('patternsContainer');
  if (!container) return;
  container.innerHTML = '';
  HINH_CACHE = [];
  window.HINH_CACHE = HINH_CACHE;
  let globalPatternIdx = 0;

  const profiles = res.summaryByProfile ? res.summaryByProfile.map(s => s.profile) : ['Chung'];
  const targetProfiles = state.resultFilterProfile === 'ALL' ? profiles : [state.resultFilterProfile];

  targetProfiles.forEach(prof => {
    const patternsOfProfile = res.patterns.filter(p => (p.profile || 'Chung') === prof);
    if (!patternsOfProfile.length) return;

    const profSummary = res.summaryByProfile ? res.summaryByProfile.find(s => s.profile === prof) : null;
    const totalBars = profSummary ? profSummary.totalBars : patternsOfProfile.reduce((a, b) => a + b.count, 0);
    const wasteM = profSummary ? (profSummary.usageStats.totalWasteLength / 1000) : 0;
    const savingMm = profSummary ? profSummary.usageStats.totalInterlockSaving : 0;

    const section = document.createElement('div');
    section.className = 'profile-group-section';

    const sectionHeaderHTML = `
      <div class="profile-group-title">
        <h3>${escapeHtml(prof)}</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span class="profile-badge-pill">Cần: ${totalBars} cây</span>
          <span style="font-size:12.5px;color:var(--mut);">Đề-xê dư: ${numVN(wasteM, 2)} m · Lồng 3D: <b style="color:#0F766E;">+${numVN(savingMm, 1)} mm</b></span>
          <button type="button" class="btn btn-soft btn-sm btn-export-all-bars" data-prof="${escapeHtml(prof)}" style="font-size:11px; padding:3px 9px; border:1px solid #0F766E; color:#0F766E;">
            Xuất .IGS cây ghép (${totalBars} cây)
          </button>
        </div>
      </div>
    `;

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let patternsHTML = '';

    patternsOfProfile.forEach((p, pSubIdx) => {
      const letter = alphabet[pSubIdx % alphabet.length];
      const cacheIdx = globalPatternIdx++;
      const L = RC.layoutBar(p, res.kerf, res.gap, extractMatFromProfile(prof));
      HINH_CACHE[cacheIdx] = { p, L };

      const selCutIdx = (state.selectedInspectTarget && state.selectedInspectTarget.patIdx === cacheIdx)
        ? state.selectedInspectTarget.cutIdx
        : -1;

      const svgHtml = window.WorkshopExport.buildBarTechnicalSvg(p, L, {
        viewMode: state.cadViewMode || 'front',
        parts: state.parts,
        interactive: true,
        patternIndex: cacheIdx,
        selectedCutIdx: selCutIdx
      });

      const isDensePills = L.pieces.length > 10;
      const pillsExpanded = Boolean(state.expandedPillsPatterns && state.expandedPillsPatterns[cacheIdx]);
      let pillsHTML = '';
      if (isDensePills && !pillsExpanded) {
        const distinctNames = new Set(L.pieces.map(g => {
          const c = g.c || {};
          const partIdx = state.parts.findIndex(x => x.id === c.label);
          const originalPart = partIdx >= 0 ? state.parts[partIdx] : null;
          return `${originalPart && originalPart.name ? originalPart.name : 'CT'}|${c.length}`;
        }));
        const firstG = L.pieces[0] || { c: {} };
        const firstIdx = state.parts.findIndex(x => x.id === (firstG.c && firstG.c.label));
        const firstName = (firstIdx >= 0 && state.parts[firstIdx].name) ? state.parts[firstIdx].name : (p.profile || 'Chi tiết');
        const summaryTxt = distinctNames.size === 1
          ? `<b>${L.pieces.length} đoạn giống nhau</b> · ${escapeHtml(firstName)} · <b>${numVN(firstG.c.length)} mm</b>`
          : `<b>${L.pieces.length} đoạn cắt</b> (${distinctNames.size} loại chi tiết trên cây)`;
        pillsHTML = `
          <div class="pattern-pills-summary">
            <span>📦 ${summaryTxt}</span>
            <button type="button" class="btn btn-soft btn-sm btn-toggle-pills-pat" data-cache-idx="${cacheIdx}" style="font-size:11px;padding:2px 8px;">Xem chi tiết ${L.pieces.length} đoạn ▾</button>
          </div>
        `;
      } else {
        pillsHTML = L.pieces.map((g, cIdx) => {
          const c = g.c || {};
          const partIdx = state.parts.findIndex(x => x.id === c.label);
          const originalPart = partIdx >= 0 ? state.parts[partIdx] : null;
          const nameTxt = originalPart && originalPart.name ? originalPart.name : `CT#${cIdx + 1}`;
          const rotDeg = (c.rotStep || 0) * 10;
          const x0 = g.xStart != null ? g.xStart : 0;
          const x1 = g.xEnd != null ? g.xEnd : (x0 + (c.length || 0));
          return `
            <span class="pattern-item-pill" style="cursor:pointer;" data-insp-pat="${cacheIdx}" data-insp-cut="${cIdx}" title="Bấm để soi chi tiết mối ghép">
              <i style="--c: ${getColor(partIdx >= 0 ? partIdx : cIdx)};"></i>
              <b>#${cIdx + 1}</b> ${escapeHtml(nameTxt)} · <b>${numVN(c.length)} mm</b>
              <span style="color:#475569;font-size:11px;">(${numVN(x0, 1)}→${numVN(x1, 1)}${rotDeg ? ` · ↻${rotDeg}°` : ''}${c.flip ? ' · ⇄' : ''})</span>
            </span>
          `;
        }).join('') + (isDensePills ? `<button type="button" class="btn btn-soft btn-sm btn-toggle-pills-pat" data-cache-idx="${cacheIdx}" style="font-size:11px;padding:2px 8px;">Thu gọn ▴</button>` : '');
      }

      const isExpanded = Boolean(state.expandedBarPatterns[cacheIdx]);
      const expandChipsHtml = (p.count > 1 && isExpanded)
        ? `<div class="pattern-expand-list">${(p.barNos || []).map((bno, idx2) => `<span class="pattern-instance-chip">Cây #${idx2 + 1}/${p.count} (Tổng cây số ${bno})</span>`).join('')}</div>`
        : '';

      const patNo = (p.barNos && p.barNos[0]) || (cacheIdx + 1);
      const isZoomHigh = (state.cadZoomPct || 100) >= 180 ? '1' : '0';
      patternsHTML += `
        <div class="pattern-card">
          <div class="pattern-header" style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
            <span class="pattern-letter">Mẫu ${letter}</span>
            <span class="pattern-multiplier" style="background:#0F766E;color:#fff;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:800;">× ${p.count} CÂY</span>
            <span class="pattern-meta" style="flex:1;">
              Cây #${patNo} — ${escapeHtml(p.profile)} — ${numVN(p.stockLength)} mm · Cắt ${p.cuts.length} đoạn · Dư <b>${numVN(Math.max(0, p.waste), 1)} mm</b> · Kẹp chấu ${numVN(p.clampTail || 0)} mm
              ${p.interlockSaving > 0 ? `· <span class="saving-badge">✨ Lồng 3D bớt ${numVN(p.interlockSaving, 1)} mm</span>` : ''}
            </span>
            ${p.count > 1 ? `<button type="button" class="btn btn-soft btn-sm btn-toggle-expand-pat" data-cache-idx="${cacheIdx}" style="font-size:11px;padding:3px 9px;">${isExpanded ? 'Thu gọn cây' : `Bung ${p.count} cây ▾`}</button>` : ''}
            <button type="button" class="btn btn-sm btn-p btn-export-bar" data-letter="${letter}" data-prof="${escapeHtml(prof)}" data-len="${p.stockLength}" data-idx="${cacheIdx}" data-count="${p.count}" style="font-size:11.5px; padding:3px 9px;">
              Xuất .IGS (${letter})
            </button>
          </div>

          <div class="bar-svg-scroll" data-zoom-high="${isZoomHigh}">
            <div class="bar-svg-inner" style="width:${state.cadZoomPct || 100}%;">
              ${svgHtml}
            </div>
          </div>

          ${expandChipsHtml}
          <div class="pattern-items-list">${pillsHTML}</div>
        </div>
      `;
    });

    section.innerHTML = sectionHeaderHTML + patternsHTML;
    container.appendChild(section);
  });

  // Wire piece click -> Close-Up Inspector
  container.querySelectorAll('.svg-piece-group').forEach(el => {
    el.onclick = () => {
      const pi = parseInt(el.dataset.patIdx, 10);
      const ci = parseInt(el.dataset.cutIdx, 10);
      openInspectorForPiece(pi, ci);
      container.querySelectorAll('.svg-piece-group.is-selected').forEach(x => x.classList.remove('is-selected'));
      el.classList.add('is-selected');
    };
  });
  container.querySelectorAll('[data-insp-pat]').forEach(el => {
    el.onclick = () => {
      openInspectorForPiece(parseInt(el.dataset.inspPat, 10), parseInt(el.dataset.inspCut, 10));
      if ($('closeupInspectorPanel')) $('closeupInspectorPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
  });

  // Wire expand identical bars & dense pills buttons
  container.querySelectorAll('.btn-toggle-expand-pat').forEach(btn => {
    btn.onclick = () => {
      const idx = btn.dataset.cacheIdx;
      state.expandedBarPatterns[idx] = !state.expandedBarPatterns[idx];
      renderPatternsGrouped(state.result);
    };
  });
  container.querySelectorAll('.btn-toggle-pills-pat').forEach(btn => {
    btn.onclick = () => {
      const idx = btn.dataset.cacheIdx;
      state.expandedPillsPatterns[idx] = !state.expandedPillsPatterns[idx];
      renderPatternsGrouped(state.result);
    };
  });

  // Wire IGES export
  container.querySelectorAll('.btn-export-bar').forEach(btn => {
    btn.onclick = () => {
      const letter = btn.dataset.letter;
      const prof = btn.dataset.prof;
      const len = parseFloat(btn.dataset.len) || 6000;
      const count = parseInt(btn.dataset.count, 10) || 1;
      const cache = HINH_CACHE[+btn.dataset.idx];
      const pieces = cache && cache.L ? cache.L.pieces : null;
      const cleanProf = toAscii(prof).replace(/[^\w\.\-]/g, '_');
      exportNestedBarIGES(`Cay_${letter}_${cleanProf}_L${Math.round(len)}_SL_${count}.igs`, prof, len, pieces);
    };
  });

  container.querySelectorAll('.btn-export-all-bars').forEach(btn => {
    btn.onclick = () => {
      const prof = btn.dataset.prof;
      const barBtns = Array.from(container.querySelectorAll('.btn-export-bar')).filter(b => b.dataset.prof === prof);
      barBtns.forEach((b, idx) => setTimeout(() => b.click(), idx * 350));
    };
  });
}

function renderMaterialsGrouped(res) {
  const container = $('materialsContainer');
  if (!container) return;

  const cmp = window.WorkshopExport.computeNestingBomSummary({ result: res });
  let tableHTML = `
    <table class="mat-table">
      <thead>
        <tr>
          <th>Quy cách thép</th>
          <th>Loại cây phôi</th>
          <th class="r">Dài cây (mm)</th>
          <th class="r">Số cây cần</th>
          <th class="r">Tổng dài (m)</th>
          <th>Ghi chú</th>
        </tr>
      </thead>
      <tbody>
  `;

  if (cmp && cmp.items && cmp.items.length) {
    const profGroups = {};
    cmp.items.forEach(it => {
      if (!profGroups[it.profile]) profGroups[it.profile] = [];
      profGroups[it.profile].push(it);
    });
    Object.keys(profGroups).forEach(prof => {
      const group = profGroups[prof];
      group.forEach((it, idx) => {
        tableHTML += `
          <tr>
            ${idx === 0 ? `<td rowspan="${group.length}" style="vertical-align:top;font-weight:800;color:var(--dark);background:#F8FAFC;border-right:1px solid var(--edge);">${escapeHtml(prof)}</td>` : ''}
            <td><b>${escapeHtml(it.label)}</b></td>
            <td class="r so">${numVN(it.length)}</td>
            <td class="r so"><b>${numVN(it.usedQty)} cây</b></td>
            <td class="r so">${numVN(it.totalMeters, 2)} m</td>
            <td><span style="font-weight:700;color:${it.sourceColor};">${escapeHtml(it.sourceText)}</span></td>
          </tr>
        `;
      });
    });
  }
  tableHTML += '</tbody></table>';

  const k = cmp.kpis;
  container.innerHTML = tableHTML + `
    <div class="mat-summary">
      Tận dụng: <b>${numVN(k.efficiency, 1)}%</b> · Hao hụt: <b>${numVN(k.wastePct, 1)}%</b> ·
      Tổng đề-xê: <b>${numVN(k.wasteMm, 0)} mm</b> (${numVN(k.wasteM, 2)} m) ·
      Tiết kiệm lồng 3D: <b>+${numVN(k.savingMm, 1)} mm</b>${k.barsSaved > 0 ? ` (giảm <b>${k.barsSaved} cây</b>)` : ''}.
    </div>
  `;
}

if (typeof window !== 'undefined') {
  window.ensureStockForProfile = ensureStockForProfile;
  window.updateDrawingMetaBanner = updateDrawingMetaBanner;
  window.makePartEndFromStyle = makePartEndFromStyle;
  window.loadMultiProfilePreset = loadMultiProfilePreset;
  window.loadUserCase = loadUserCase;
  window.resetWorkspaceBlank = resetWorkspaceBlank;
  window.restoreTabSessionDraft = restoreTabSessionDraft;
  window.addSmartCutLinesFromText = addSmartCutLinesFromText;
  window.updateInputsFromState = updateInputsFromState;
  window.ensureProfilesConsistency = ensureProfilesConsistency;
  window.getProfileOptionsHtml = getProfileOptionsHtml;
  window.renderProfileTabs = renderProfileTabs;
  window.renderActiveProfileBanner = renderActiveProfileBanner;
  window.renderPartsList = renderPartsList;
  window.renderStockList = renderStockList;
  window.calculateOptimization = calculateOptimization;
  window.autoRecalc = autoRecalc;
  window.renderResults = renderResults;
  window.renderResultFilterTabs = renderResultFilterTabs;
  window.renderPatternsGrouped = renderPatternsGrouped;
  window.renderMaterialsGrouped = renderMaterialsGrouped;
  window.closeInspectorPanel = closeInspectorPanel;
  window.openInspectorForPiece = openInspectorForPiece;
}
