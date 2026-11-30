/**
 * Module: nesting-ui.js - Nesting UI Renderer & SVG Visualization (Pure Browser 1D Nesting)
 * Hiển thị bảng chi tiết, cây phôi, KPI hiệu suất, bảng tổng hợp vật tư & sơ đồ cắt SVG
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
  if (nameEl && nameEl.value !== (state.currentProjectName || '')) {
    nameEl.value = state.currentProjectName || '';
  }
  if (noteEl && noteEl.value !== (state.currentProjectNotes || '')) {
    noteEl.value = state.currentProjectNotes || '';
  }
  if (badge) {
    if (state.drawingSource) {
      badge.textContent = state.drawingSource;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }
}

function loadMultiProfilePreset() {
  state.currentProjectName = 'Khung đa quy cách (Mẫu thử)';
  state.currentProjectNotes = '';
  state.drawingSource = 'Mẫu thử';
  state.fusionProject = null;
  state.activeProfiles = ['Hộp 50x50x2.0', 'Hộp 30x30x1.8', 'Hộp 20x40x1.4'];
  state.selectedTabProfile = 'Hộp 50x50x2.0';
  state.resultFilterProfile = 'ALL';

  state.parts = [
    { id: 'p1', name: 'Chân cột chính', profile: 'Hộp 50x50x2.0', length: 1500, qty: 4, style: 'thang', mat: 0 },
    { id: 'p2', name: 'Khung giằng trên', profile: 'Hộp 50x50x2.0', length: 1000, qty: 4, style: 'ke', mat: 50 },
    { id: 'p3', name: 'Hộp 30x30 L835', profile: 'Hộp 30x30x1.8', length: 835, qty: 4, style: 'ke1', mat: 30 },
    { id: 'p4', name: 'Hộp 30x30 L1100', profile: 'Hộp 30x30x1.8', length: 1100, qty: 2, style: 'ke', mat: 30 },
    { id: 'p5', name: 'Hộp 30x30 L640', profile: 'Hộp 30x30x1.8', length: 640, qty: 8, style: 'thang', mat: 0 },
    { id: 'p6', name: 'Hộp 30x30 L1040', profile: 'Hộp 30x30x1.8', length: 1040, qty: 3, style: 'thang', mat: 0 },
    { id: 'p7', name: 'Hộp 30x30 L453', profile: 'Hộp 30x30x1.8', length: 453, qty: 1, style: 'thang', mat: 0 },
    { id: 'p8', name: 'Thanh đỡ sàn', profile: 'Hộp 20x40x1.4', length: 950, qty: 6, style: 'thang', mat: 0 },
    { id: 'p9', name: 'Nan bảo vệ', profile: 'Hộp 20x40x1.4', length: 420, qty: 8, style: 'thang', mat: 0 }
  ];

  state.stock = [
    { id: 's1', name: 'Phôi dư 2.400', profile: 'Hộp 50x50x2.0', length: 2400, qty: 1, clamp: 80 },
    { id: 's2', name: 'Cây nguyên 6.000 (Hộp 50x50x2.0)', profile: 'Hộp 50x50x2.0', length: 6000, qty: null, clamp: 80 },
    { id: 's3', name: 'Cây nguyên 6.000 (Hộp 30x30x1.8)', profile: 'Hộp 30x30x1.8', length: 6000, qty: null, clamp: 80 },
    { id: 's4', name: 'Phôi dư 1.800', profile: 'Hộp 20x40x1.4', length: 1800, qty: 1, clamp: 80 },
    { id: 's5', name: 'Cây nguyên 6.000 (Hộp 20x40x1.4)', profile: 'Hộp 20x40x1.4', length: 6000, qty: null, clamp: 80 }
  ];

  state.method = 'cnc';
  state.kerf = 0;
  state.clamp = 80;
  state.interlock = true;
  state.gap = 0;

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  showToast('Đã nạp mẫu bản vẽ đa loại hộp (50x50, 30x30, 20x40)!');
}

function loadUserCase() {
  state.currentProjectName = 'Khung hộp 30x30x1.8 (18 chi tiết)';
  state.currentProjectNotes = '';
  state.drawingSource = 'Mẫu thử';
  state.fusionProject = null;
  state.activeProfiles = ['Hộp 30x30x1.8'];
  state.selectedTabProfile = 'Hộp 30x30x1.8';
  state.resultFilterProfile = 'ALL';

  state.parts = [
    { id: 'p1', name: 'Hộp 30x30x1.8 L835', profile: 'Hộp 30x30x1.8', length: 835, qty: 4, style: 'ke1', mat: 30 },
    { id: 'p2', name: 'Hộp 30x30x1.8 L1100', profile: 'Hộp 30x30x1.8', length: 1100, qty: 2, style: 'ke', mat: 30 },
    { id: 'p3', name: 'Hộp 30x30x1.8 L640', profile: 'Hộp 30x30x1.8', length: 640, qty: 8, style: 'thang', mat: 0 },
    { id: 'p4', name: 'Hộp 30x30x1.8 L1040', profile: 'Hộp 30x30x1.8', length: 1040, qty: 3, style: 'thang', mat: 0 },
    { id: 'p5', name: 'Hộp 30x30x1.8 L453', profile: 'Hộp 30x30x1.8', length: 453, qty: 1, style: 'thang', mat: 0 }
  ];
  state.stock = [
    { id: 's1', name: 'Cây nguyên 6.000 (Hộp 30x30x1.8)', profile: 'Hộp 30x30x1.8', length: 6000, qty: null, clamp: 80 }
  ];
  state.method = 'cnc';
  state.kerf = 0;
  state.clamp = 80;
  state.interlock = true;
  state.gap = 0;

  updateDrawingMetaBanner();
  updateInputsFromState();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  showToast('Đã nạp mẫu 18 chi tiết Hộp 30x30x1.8!');
}

function resetWorkspaceBlank() {
  state.currentProjectName = '';
  state.currentProjectCustomer = '';
  state.currentProjectNotes = '';
  state.drawingSource = '';
  state.fusionProject = null;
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
  if ($('chkInterlock')) $('chkInterlock').checked = state.interlock;
  if ($('inpGap')) $('inpGap').value = state.gap;
  if ($('boxGap')) $('boxGap').style.display = state.interlock ? 'block' : 'none';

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

function getProfileOptionsHtml(currentProfile) {
  const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || []), currentProfile])).filter(Boolean);
  return allProfs.map(p => `<option value="${escapeHtml(p)}" ${p === currentProfile ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('');
}

function renderProfileTabs() {
  ensureProfilesConsistency();
  const container = $('profileTabsBar');
  if (!container) return;
  container.innerHTML = '';

  const totalParts = state.parts.length;
  const allTab = document.createElement('button');
  allTab.type = 'button';
  allTab.className = `profile-tab ${state.selectedTabProfile === 'ALL' ? 'active' : ''}`;
  allTab.innerHTML = `<span>Tất cả quy cách</span> <span class="profile-tab-badge">${totalParts} mục</span>`;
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
    const count = partsOfProf.length;
    const totalPcs = partsOfProf.reduce((a, b) => a + (+b.qty || 0), 0);

    let barsNeededText = '';
    if (totalPcs > 0 && state.result && state.result.summaryByProfile) {
      const sp = state.result.summaryByProfile.find(s => s.profile === prof);
      if (sp && sp.totalBars > 0) {
        barsNeededText = `<span class="profile-tab-bars-needed">Cần ${sp.totalBars} cây</span>`;
      }
    }

    const tab = document.createElement('button');
    tab.type = 'button';
    tab.dataset.prof = prof;
    tab.className = `profile-tab ${state.selectedTabProfile === prof ? 'active' : ''}`;
    tab.innerHTML = `
      <span>${escapeHtml(prof)}</span>
      <span class="profile-tab-badge">${count} mục (${totalPcs} ct)</span>
      ${barsNeededText}
    `;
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
        <div class="active-profile-title" style="color:var(--dark);">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
          Toàn bộ bản vẽ (${state.activeProfiles.length} loại quy cách)
        </div>
        <div class="active-profile-kpis" style="color:var(--mut);">
          <span>Tổng ${state.parts.length} mục · ${totalPcs} chi tiết</span>
          <span class="active-kpi-highlight" style="background:var(--dark);">Tổng cần: ${totalBars} cây</span>
        </div>
      </div>
    `;
    if ($('stockCardTitle')) $('stockCardTitle').textContent = 'Cây nguyên & Phôi cắt (Toàn bộ)';
    if ($('stockCardSub')) $('stockCardSub').textContent = 'Hiển thị cây phôi của tất cả các quy cách trong bản vẽ.';
    return;
  }

  const partsOfProf = state.parts.filter(p => p.profile === cur);
  const totalPcs = partsOfProf.reduce((a, b) => a + (+b.qty || 0), 0);
  const miterPcs = partsOfProf.filter(p => p.style === 'ke' || p.style === 'ke1').reduce((a, b) => a + (+b.qty || 0), 0);

  let barKpiHTML = '<span style="color:#64748B;">Chưa có chi tiết</span>';
  if (totalPcs > 0 && state.result && state.result.summaryByProfile) {
    const sp = state.result.summaryByProfile.find(s => s.profile === cur);
    if (sp && sp.totalBars > 0) {
      const wasteM = (sp.usageStats.totalWasteLength / 1000).toFixed(2);
      const savingM = (sp.usageStats.totalInterlockSaving / 1000).toFixed(2);
      barKpiHTML = `
        <span class="active-kpi-highlight">Cần ${sp.totalBars} cây</span>
        <span>(Cây chuẩn: ${sp.newBars}, Tận dụng: ${sp.totalBars - sp.newBars})</span>
        <span>· Dư ${wasteM} m</span>
        ${sp.usageStats.totalInterlockSaving > 0 ? `<span style="color:#0F766E;">· Bớt ${savingM} m ke</span>` : ''}
      `;
    }
  }

  container.innerHTML = `
    <div class="active-profile-header-banner">
      <div class="active-profile-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
        Đang xếp phôi cho: <span style="text-decoration:underline;">${escapeHtml(cur)}</span>
      </div>
      <div class="active-profile-kpis">
        <span>${partsOfProf.length} mục (${totalPcs} chi tiết)</span>
        ${miterPcs > 0 ? `<span style="background:#E0F2FE; color:#0369A1; font-weight:700; padding:2px 8px; border-radius:12px; font-size:11px;">⚡ ${miterPcs} thanh vát 45°</span>` : ''}
        ${barKpiHTML}
      </div>
    </div>
  `;

  if ($('stockCardTitle')) $('stockCardTitle').textContent = `Cây phôi cho: ${cur}`;
  if ($('stockCardSub')) $('stockCardSub').textContent = `Chiều dài cây nguyên và phôi dư tận dụng cho ${cur}.`;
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
      <div style="padding:24px 16px;text-align:center;color:var(--mut);font-size:14px;background:#F8FAFC;border-radius:8px;margin-top:8px;">
        Chưa có chi tiết nào cho <b>${escapeHtml(state.selectedTabProfile)}</b>.<br>
        Bấm <b>"+ Thêm chi tiết"</b>, <b>"📊 Nhập Excel"</b> hoặc kéo thả file <b>.xlsx / .csv / .json / .igs</b> vào đây.
      </div>
    `;
    if ($('lblPartCount')) $('lblPartCount').textContent = `${state.activeProfiles.length} loại · ${state.parts.length} mục · ${totalPieces} chi tiết`;
    return;
  }

  filteredParts.forEach(part => {
    const originalIndex = state.parts.findIndex(x => x.id === part.id);
    const color = getColor(originalIndex);
    const row = document.createElement('div');
    row.className = 'parts-row';
    row.dataset.id = part.id;

    row.innerHTML = `
      <div class="color-dot" style="--c: ${color};" title="Màu chi tiết ${originalIndex + 1}"></div>
      <div>
        <input type="text" value="${escapeHtml(part.name || '')}" placeholder="Tên chi tiết (vd: Thanh giằng L835)" data-f="name">
        <div style="display:flex; align-items:center; gap:5px; margin-top:3px; flex-wrap:wrap;">
          <span style="font-size:10px; color:var(--mut); font-weight:600;">Quy cách:</span>
          <select class="row-profile-select" data-id="${part.id}" style="height:21px; padding:0 4px; font-size:11px; font-weight:700; border-radius:4px; border:1px solid #CBD5E1; background:#F8FAFC; color:var(--p); cursor:pointer;">
            ${getProfileOptionsHtml(part.profile)}
          </select>
          <span class="row-auto-badge" style="font-size:10px; font-weight:700; color:#047857; background:#D1FAE5; border-radius:3px; padding:1px 5px; display:${part._autoDetected ? 'inline-flex' : 'none'}; align-items:center;">
            ✓ ${escapeHtml(part.profile)}
          </span>
          ${part.style === 'ke' ? '<span style="font-size:10px; font-weight:700; color:#0369A1; background:#E0F2FE; border-radius:3px; padding:1px 5px;">⧉ Ke 45° (2 đầu)</span>' : (part.style === 'ke1' ? '<span style="font-size:10px; font-weight:700; color:#0369A1; background:#E0F2FE; border-radius:3px; padding:1px 5px;">⧉ Ke 45° (1 đầu)</span>' : '<span style="font-size:10px; color:#64748B; background:#F1F5F9; border-radius:3px; padding:1px 5px;">⊥ Thẳng 90°</span>')}
        </div>
      </div>
      <div>
        <input type="text" class="so" value="${part.length || ''}" placeholder="Dài" data-f="length">
      </div>
      <div>
        <input type="number" min="1" class="so" value="${part.qty || ''}" placeholder="SL" data-f="qty">
      </div>
      <div>
        <div class="miter-btns">
          <button type="button" class="miter-btn ${part.style === 'thang' ? 'active' : ''}" data-style="thang" title="Cắt thẳng 90°">
            <svg viewBox="0 0 24 12"><path d="M2 1h20v10H2z"/></svg>
            Thẳng
          </button>
          <button type="button" class="miter-btn ${part.style === 'ke1' ? 'active' : ''}" data-style="ke1" title="Vát 45° một đầu">
            <svg viewBox="0 0 24 12"><path d="M2 1h14l6 10H2z"/></svg>
            Ke 1
          </button>
          <button type="button" class="miter-btn ${part.style === 'ke' ? 'active' : ''}" data-style="ke" title="Vát 45° hai đầu">
            <svg viewBox="0 0 24 12"><path d="M4 1h16l4 10H0z"/></svg>
            Ke 2
          </button>
        </div>
      </div>
      <div>
        <input type="text" class="so" value="${part.style === 'thang' ? '' : ((part.mat && part.mat >= 5) ? part.mat : extractMatFromProfile(part.profile))}"
               placeholder="Mặt vát" title="Bề rộng cạnh bị vát mòi 45° (mm)" data-f="mat" ${part.style === 'thang' ? 'disabled style="opacity:0.4;"' : ''}>
      </div>
      <div>
        <button type="button" class="btn-del" title="Xóa dòng">&times;</button>
      </div>
    `;

    const inpName = row.querySelector('[data-f="name"]');
    const inpLen = row.querySelector('[data-f="length"]');
    const inpQty = row.querySelector('[data-f="qty"]');
    const inpMat = row.querySelector('[data-f="mat"]');
    const selProf = row.querySelector('.row-profile-select');
    const autoBadge = row.querySelector('.row-auto-badge');

    inpName.oninput = e => {
      part.name = e.target.value;
      const specs = detectSpecsFromText(part.name);
      if (specs) {
        let changedProfile = false;
        if (specs.detectedProfile && specs.detectedProfile !== part.profile) {
          part.profile = specs.detectedProfile;
          part._autoDetected = true;
          changedProfile = true;
          if (!state.activeProfiles.includes(part.profile)) state.activeProfiles.push(part.profile);
          if (!state.savedProfiles.includes(part.profile)) {
            state.savedProfiles.push(part.profile);
            renderMemoryLibraryChips();
          }
          ensureStockForProfile(part.profile);
        }
        if (specs.detectedMat) {
          part.mat = specs.detectedMat;
          if (inpMat && part.style !== 'thang') inpMat.value = part.mat;
        }
        if (specs.detectedLength && (!part.length || part._autoLength)) {
          part.length = specs.detectedLength;
          part._autoLength = true;
          if (inpLen) inpLen.value = numVN(part.length);
        }
        if (specs.detectedQty && (!part.qty || part.qty === 1)) {
          part.qty = specs.detectedQty;
          if (inpQty) inpQty.value = part.qty;
        }
        if (specs.detectedStyle) {
          part.style = specs.detectedStyle;
          row.querySelectorAll('.miter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.style === part.style);
          });
          if (inpMat) {
            inpMat.disabled = (part.style === 'thang');
            inpMat.style.opacity = (part.style === 'thang') ? '0.4' : '1';
            if (part.style !== 'thang') inpMat.value = part.mat;
          }
        }
        if (changedProfile) {
          selProf.innerHTML = getProfileOptionsHtml(part.profile);
          selProf.value = part.profile;
          if (autoBadge) {
            autoBadge.style.display = 'inline-flex';
            autoBadge.textContent = `✓ ${part.profile}`;
          }
          renderProfileTabs();
          renderActiveProfileBanner();
          renderStockList();
        }
      }
      autoRecalc();
    };

    selProf.onchange = e => {
      part.profile = e.target.value;
      part._autoDetected = false;
      if (autoBadge) autoBadge.style.display = 'none';
      part.mat = extractMatFromProfile(part.profile);
      if (inpMat && part.style !== 'thang') inpMat.value = part.mat;
      ensureProfilesConsistency();
      ensureStockForProfile(part.profile);
      renderProfileTabs();
      renderActiveProfileBanner();
      renderStockList();
      autoRecalc();
    };

    inpLen.oninput = e => {
      part.length = parseVN(e.target.value);
      part._autoLength = false;
      autoRecalc();
    };
    inpQty.oninput = e => {
      part.qty = parseInt(e.target.value, 10) || 0;
      autoRecalc();
    };
    inpMat.oninput = e => {
      part.mat = parseVN(e.target.value);
      autoRecalc();
    };
    inpMat.onblur = e => {
      const val = parseVN(e.target.value);
      if (part.style !== 'thang' && val > 0 && val < 5) {
        const defM = extractMatFromProfile(part.profile);
        part.mat = defM;
        inpMat.value = defM;
        showToast(`ℹ Quy cách ${part.profile} có mặt vát 45° là ${defM}mm`);
        autoRecalc();
      }
    };

    row.querySelectorAll('.miter-btn').forEach(btn => {
      btn.onclick = () => {
        part.style = btn.dataset.style;
        if (part.style !== 'thang' && !part.mat) {
          part.mat = extractMatFromProfile(part.profile);
        }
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
  const stocksToShow = targetProf === 'ALL'
    ? state.stock
    : state.stock.filter(s => s.profile === targetProf);

  if (targetProf !== 'ALL') {
    const hasUnlim = stocksToShow.some(s => s.profile === targetProf && s.qty === null);
    if (!hasUnlim) {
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
  }

  stocksToShow.forEach(stock => {
    const row = document.createElement('div');
    row.className = 'stock-row';

    row.innerHTML = `
      <div>
        <input type="text" value="${escapeHtml(stock.name || '')}" placeholder="Tên phôi" data-f="name">
      </div>
      <div>
        <input type="text" class="so" value="${stock.length || ''}" placeholder="Dài" data-f="length">
      </div>
      <div>
        <input type="text" class="so" value="${stock.qty === null ? '' : stock.qty}" placeholder="Không giới hạn" title="Để trống = mua mới không giới hạn" data-f="qty">
      </div>
      <div>
        <button type="button" class="btn-del" title="Xóa">&times;</button>
      </div>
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
    if (shouldScroll) showToast('Vui lòng nhập ít nhất 1 chi tiết có chiều dài và số lượng!');
    return;
  }

  const partProfiles = new Set(validParts.map(p => p.profile || 'Chung'));
  let addedStock = false;
  partProfiles.forEach(prof => {
    const hasStock = state.stock.some(s => s.profile === prof && Number(s.length) > 0);
    if (!hasStock) {
      state.stock.push({
        id: makeId('s_auto'),
        profile: prof,
        name: `Cây nguyên 6.000 (${prof})`,
        length: 6000,
        qty: null,
        clamp: state.clamp
      });
      addedStock = true;
    }
  });
  if (addedStock) renderStockList();

  const kerf = parseVN($('inpKerf') ? $('inpKerf').value : state.kerf);
  const clampTail = parseVN($('inpClamp') ? $('inpClamp').value : state.clamp);
  const interlock = $('chkInterlock') ? $('chkInterlock').checked : state.interlock;
  const gap = parseVN($('inpGap') ? $('inpGap').value : state.gap);

  state.kerf = kerf;
  state.clamp = clampTail;
  state.interlock = interlock;
  state.gap = gap;

  state.stock.forEach(s => { s.clamp = clampTail; });

  const engineData = {
    kerf,
    interlock,
    gap,
    stock: state.stock.filter(s => Number(s.length) > 0).map((s, idx) => ({
      label: s.name || (s.qty === null ? `Cây nguyên ${numVN(s.length)}` : `Phôi sẵn ${numVN(s.length)}`),
      length: Number(s.length),
      clampTail: clampTail,
      qty: s.qty,
      priority: s.qty !== null ? (-1000 + idx) : idx,
      profile: s.profile || 'Chung'
    })),
    parts: validParts.map(p => ({
      label: p.id,
      length: Number(p.length),
      qty: Number(p.qty),
      end_style: p.style || 'thang',
      mat: p.style === 'thang' ? 0 : ((p.mat && p.mat >= 5) ? Number(p.mat) : extractMatFromProfile(p.profile)),
      profile: p.profile || 'Chung'
    }))
  };

  try {
    const result = RC.solve(engineData);
    state.result = result;
    renderResults(result);
    renderProfileTabs();
    renderActiveProfileBanner();

    if ($('resultsSection')) {
      $('resultsSection').style.display = 'block';
      if (shouldScroll) {
        $('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  } catch (err) {
    console.error(err);
    if (shouldScroll) showToast('Lỗi tính toán: ' + err.message);
  }
}

let recalcTimeout = null;
function autoRecalc() {
  clearTimeout(recalcTimeout);
  recalcTimeout = setTimeout(() => {
    calculateOptimization(false);
  }, 100);
}

function renderResults(res) {
  const sec = $('resultsSection');
  if (!sec) return;
  sec.style.display = 'block';

  if (!res || !res.bars || !res.bars.length) {
    $('kpiContainer').innerHTML = `
      <div class="kpi-card highlight"><div class="kpi-val">0</div><div class="kpi-label">tổng số cây cần dùng</div></div>
      <div class="kpi-card"><div class="kpi-val">0</div><div class="kpi-label">0 loại · 0 mục</div></div>
      <div class="kpi-card"><div class="kpi-val">0</div><div class="kpi-label">cây nguyên chuẩn</div></div>
      <div class="kpi-card"><div class="kpi-val">0</div><div class="kpi-label">phôi tận dụng</div></div>
      <div class="kpi-card"><div class="kpi-val">0.0%</div><div class="kpi-label">tận dụng · hao hụt 0%</div></div>
      <div class="kpi-card interlock"><div class="kpi-val">${state.interlock ? '0 m' : 'Tắt'}</div><div class="kpi-label">xếp xen kẽ ke 45°</div></div>
    `;
    $('warningsContainer').innerHTML = '';
    $('materialsContainer').innerHTML = '<div style="padding:20px;text-align:center;color:var(--mut);font-size:14px;background:#F8FAFC;border-radius:8px;">Chưa có dữ liệu phôi cắt.</div>';
    $('resultFilterTabs').innerHTML = '';
    $('patternsContainer').innerHTML = '<div style="padding:32px 18px;text-align:center;color:var(--mut);background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:12px;margin:12px 0;font-size:14px;">Nhập chi tiết từ bàn phím, Excel hoặc Fusion 360 để xem sơ đồ cắt tối ưu.</div>';
    if ($('printDate')) $('printDate').textContent = '';
    return;
  }

  const u = res.usageStats;
  const efficiency = u.totalNominalLength > 0 ? (u.totalCutLength / u.totalNominalLength * 100) : 0;
  const wastePct = Math.max(0, 100 - efficiency);
  const savingM = (u.totalInterlockSaving || 0) / 1000;
  const wasteM = (u.totalWasteLength || 0) / 1000;
  const diffBars = res.compare ? (res.compare.bars - res.bars.length) : 0;

  const totalPartsReq = state.parts.reduce((a, b) => a + (+b.qty || 0), 0);
  const missingParts = totalPartsReq - res.totalPiecesCut;
  const numProfiles = res.summaryByProfile ? res.summaryByProfile.length : 1;

  $('kpiContainer').innerHTML = `
    <div class="kpi-card highlight">
      <div class="kpi-val">${numVN(res.bars.length)}</div>
      <div class="kpi-label">tổng số cây cần dùng</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(res.totalPiecesCut)}</div>
      <div class="kpi-label">${numProfiles} quy cách · ${state.parts.length} dòng ${missingParts > 0 ? `· <span style="color:var(--bad)">thiếu ${missingParts}</span>` : ''}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(res.totalNewBars)}</div>
      <div class="kpi-label">cây nguyên dài chuẩn</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(res.totalExistingUsed)}</div>
      <div class="kpi-label">đoạn phôi sẵn dùng</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-val">${numVN(efficiency, 1)}%</div>
      <div class="kpi-label">tận dụng · hao ${numVN(wastePct, 1)}% (${numVN(wasteM, 2)} m)</div>
    </div>
    <div class="kpi-card interlock">
      <div class="kpi-val">${state.interlock ? (diffBars > 0 ? `−${diffBars} cây` : `${numVN(savingM, 2)} m`) : 'Tắt'}</div>
      <div class="kpi-label">${state.interlock ? (diffBars > 0 ? `tiết kiệm ${diffBars} cây nhờ xen kẽ` : 'tiết kiệm nhờ xen kẽ ke 45°') : 'xếp xen kẽ ke 45°'}</div>
    </div>
  `;

  let warnHTML = '';
  if (res.unfulfilled && res.unfulfilled.length > 0) {
    warnHTML += `
      <div class="err-box">
        <b>Cảnh báo không xếp vừa:</b> ${res.unfulfilled.map(x => `[${escapeHtml(x.profile)}] ${numVN(x.length)} mm (thiếu ${x.qtyMissing})`).join(', ')}.
        Vui lòng kiểm tra chiều dài cây nguyên ở cột bên phải.
      </div>
    `;
  }
  if (res.interlockWarnings && res.interlockWarnings.length > 0) {
    warnHTML += `
      <div class="warn-box">
        <b>Lưu ý ke 45°:</b> ${res.interlockWarnings.map(w => `${numVN(w.length)} mm`).join(', ')} không xếp xen kẽ được (tự chuyển cắt rời).
      </div>
    `;
  }
  $('warningsContainer').innerHTML = warnHTML;

  renderMaterialsGrouped(res);
  renderResultFilterTabs(res);
  renderPatternsGrouped(res);

  if ($('printDate')) {
    $('printDate').textContent = `Ngày tính: ${new Date().toLocaleDateString('vi-VN')} · ${res.totalPiecesCut} chi tiết · ${numProfiles} quy cách · ${res.bars.length} cây phôi`;
  }
}

function renderResultFilterTabs(res) {
  const container = $('resultFilterTabs');
  if (!container) return;
  container.innerHTML = '';

  const profiles = res.summaryByProfile ? res.summaryByProfile.map(s => s.profile) : [];
  if (state.resultFilterProfile !== 'ALL' && !profiles.includes(state.resultFilterProfile)) {
    state.resultFilterProfile = 'ALL';
  }

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `profile-tab ${state.resultFilterProfile === 'ALL' ? 'active' : ''}`;
  allBtn.innerHTML = `<span>Tất cả quy cách (${res.bars.length} cây)</span>`;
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
    const newBars = profSummary ? profSummary.newBars : 0;
    const usedExisting = totalBars - newBars;
    const wasteM = profSummary ? (profSummary.usageStats.totalWasteLength / 1000) : 0;
    const savingM = profSummary ? (profSummary.usageStats.totalInterlockSaving / 1000) : 0;

    const section = document.createElement('div');
    section.className = 'profile-group-section';

    const sectionHeaderHTML = `
      <div class="profile-group-title">
        <h3>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
          ${escapeHtml(prof)}
        </h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span class="profile-badge-pill">Cần: ${totalBars} cây (Nguyên: ${newBars}, Sẵn có: ${usedExisting})</span>
          <span style="font-size:13px;color:var(--mut);">Dư: ${numVN(wasteM, 2)} m ${savingM > 0 ? `· Tiết kiệm ke: ${numVN(savingM, 2)} m` : ''}</span>
          <button type="button" class="btn btn-soft btn-sm btn-export-all-bars" data-prof="${escapeHtml(prof)}" style="font-size:11px; padding:3px 9px; margin-left:6px; display:inline-flex; align-items:center; gap:4px; border:1px solid #0F766E; color:#0F766E;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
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
      const ke = L.pieces.filter(g => g.eL !== 'S' || g.eR !== 'S');
      L.H = Math.max(40, ...ke.map(g => g.w));
      L.pieces.forEach(g => { g.ti = 1; });
      HINH_CACHE[cacheIdx] = { p, L };

      const grouped = new Map();
      L.pieces.forEach(g => {
        const partId = g.c.label;
        const exist = grouped.get(partId);
        if (exist) {
          exist.count++;
        } else {
          const originalPart = state.parts.find(x => x.id === partId);
          grouped.set(partId, {
            part: originalPart,
            length: g.c.length,
            style: g.c.endStyle,
            count: 1,
            color: getColor(state.parts.findIndex(x => x.id === partId))
          });
        }
      });

      const pillsHTML = Array.from(grouped.values()).map(item => {
        const styleName = item.style === 'ke1' ? 'ke 1 đầu' : (item.style === 'ke' ? 'ke 2 đầu' : '');
        return `
          <span class="pattern-item-pill">
            <i style="--c: ${item.color};"></i>
            ${item.part && item.part.name ? `${escapeHtml(item.part.name)} · ` : ''}${numVN(item.length)} mm${styleName ? ` · ${styleName}` : ''}
            <b>× ${item.count}</b>
          </span>
        `;
      }).join('');

      const stockW = p.stockLength;
      const usableW = p.usableLength;
      const clampW = p.clampTail || 0;
      const H = L.H;

      let svgPolygons = '';
      let labelsHTML = '';

      L.pieces.forEach((g, kIdx) => {
        const originalPartIdx = state.parts.findIndex(x => x.id === g.c.label);
        const color = getColor(originalPartIdx >= 0 ? originalPartIdx : 0);
        const pts = `${g.xt0},0 ${g.xt1},0 ${g.xb1},${H} ${g.xb0},${H}`;
        svgPolygons += `<polygon data-k="${kIdx}" points="${pts}" fill="${color}" stroke="#FFFFFF" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;

        const minX = Math.min(g.xb0, g.xt0);
        const maxX = Math.max(g.xb1, g.xt1);
        const leftPercent = (minX / stockW) * 100;
        const widthPercent = ((maxX - minX) / stockW) * 100;
        if (widthPercent > 3.8) {
          labelsHTML += `<div class="cut-label" style="left:${leftPercent}%;width:${widthPercent}%;">${numVN(g.c.length)}</div>`;
        }
      });

      const wasteW = Math.max(0, p.waste);
      const wasteLeft = (L.end / stockW) * 100;
      const wasteWidth = (wasteW / stockW) * 100;
      if (wasteWidth > 5) {
        labelsHTML += `<div class="cut-label waste-label" style="left:${wasteLeft}%;width:${wasteWidth}%;">dư ${numVN(wasteW)}</div>`;
      }

      if (clampW > 0 && (clampW / stockW) * 100 > 1.0) {
        const clampLeft = (usableW / stockW) * 100;
        const clampWidth = (clampW / stockW) * 100;
        labelsHTML += `<div class="cut-label waste-label" style="left:${clampLeft}%;width:${clampWidth}%;color:#64748B;" title="Kẹp đuôi: ${numVN(clampW)} mm">kẹp ${numVN(clampW)}</div>`;
      }

      const barEff = p.stockLength > 0 ? Math.max(0, Math.min(100, ((p.stockLength - Math.max(0, p.waste) - clampW) / p.stockLength) * 100)) : 0;

      patternsHTML += `
        <div class="pattern-card">
          <div class="pattern-header" style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
            <span class="pattern-letter">${letter}</span>
            <span class="pattern-multiplier">× ${p.count} cây</span>
            <span class="pattern-meta" style="flex:1;">
              ${escapeHtml(p.stockLabel)} · ${numVN(p.stockLength)} mm ${p.isNewPurchase ? '' : '(sẵn có)'} · cắt ${p.cuts.length} ct · tận dụng ${numVN(barEff, 1)}% · dư ${numVN(wasteW)} mm ${clampW > 0 ? `· kẹp ${numVN(clampW)} mm` : ''}
              ${p.interlockSaving > 0 ? `· <span class="saving-badge">xen kẽ bớt ${numVN(p.interlockSaving)} mm</span>` : ''}
            </span>
            <button type="button" class="btn btn-sm btn-p btn-export-bar" data-letter="${letter}" data-prof="${escapeHtml(prof)}" data-len="${p.stockLength}" data-idx="${cacheIdx}" data-count="${p.count}" style="font-size:11.5px; padding:3px 9px; display:inline-flex; align-items:center; gap:4px; margin-left:auto;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Xuất .IGS (${letter})
            </button>
          </div>

          <div class="bar-visual-wrap" data-i="${cacheIdx}">
            <svg viewBox="0 0 ${stockW} ${H}" preserveAspectRatio="none">
              <rect x="0" y="0" width="${usableW}" height="${H}" fill="var(--steel2)"/>
              ${clampW > 0 ? `<rect x="${usableW}" y="0" width="${clampW}" height="${H}" fill="var(--steel3)"/>` : ''}
              ${svgPolygons}
            </svg>
            <div class="bar-labels-layer">
              ${labelsHTML}
            </div>
          </div>

          <div class="bar-ruler">
            <span>0</span>
            <span>${numVN(p.stockLength)} mm</span>
          </div>

          <div class="pattern-items-list">
            ${pillsHTML}
          </div>
        </div>
      `;
    });

    section.innerHTML = sectionHeaderHTML + patternsHTML;
    container.appendChild(section);
  });

  document.querySelectorAll('.btn-export-bar').forEach(btn => {
    btn.onclick = () => {
      const letter = btn.dataset.letter;
      const prof = btn.dataset.prof;
      const len = parseFloat(btn.dataset.len) || 6000;
      const count = parseInt(btn.dataset.count, 10) || 1;
      const cache = HINH_CACHE[+btn.dataset.idx];
      const pieces = cache && cache.L ? cache.L.pieces : null;
      const cleanProf = toAscii(prof).replace(/[^\w\.\-]/g, '_');
      const fileName = `Cay_${letter}_${cleanProf}_L${Math.round(len)}_SL_${count}.igs`;
      exportNestedBarIGES(fileName, prof, len, pieces);
    };
  });

  document.querySelectorAll('.btn-export-all-bars').forEach(btn => {
    btn.onclick = () => {
      const prof = btn.dataset.prof;
      const barBtns = Array.from(document.querySelectorAll('.btn-export-bar')).filter(b => b.dataset.prof === prof);
      if (!barBtns.length) {
        showToast('Không có cây ghép nào để xuất!');
        return;
      }
      barBtns.forEach((b, idx) => setTimeout(() => b.click(), idx * 350));
    };
  });

  requestAnimationFrame(applyMiterAngleAdjustment);
}

function applyMiterAngleAdjustment() {
  document.querySelectorAll('.bar-visual-wrap[data-i]').forEach(wrap => {
    const svg = wrap.querySelector('svg');
    const cache = HINH_CACHE[+wrap.dataset.i];
    if (!svg || !cache || !svg.clientWidth) return;

    const { p, L } = cache;
    const H = L.H;
    const ps = L.pieces;
    const mmPx = p.stockLength / svg.clientWidth;
    const cao = svg.clientHeight;

    const chung = k => k > 0 && k < ps.length && ps[k].run >= 0 && ps[k].run === ps[k - 1].run && ps[k].c.pos > 0;
    const X = ps.map(g => Math.min(cao * mmPx, Math.abs((g.xt1 + g.xb1) / 2 - (g.xt0 + g.xb0) / 2) * 0.45));

    ps.forEach((g, k) => {
      let t0 = g.xt0, b0 = g.xb0, t1 = g.xt1, b1 = g.xb1;
      const dL = Math.sign(b0 - t0), dR = Math.sign(b1 - t1);
      if (dL && chung(k)) {
        const m = (t0 + b0) / 2, h = Math.min(X[k], X[k - 1]) / 2;
        t0 = m - dL * h; b0 = m + dL * h;
      } else if (dL > 0) b0 = t0 + X[k];
      else if (dL < 0) t0 = b0 + X[k];

      if (dR && chung(k + 1)) {
        const m = (t1 + b1) / 2, h = Math.min(X[k], X[k + 1]) / 2;
        t1 = m - dR * h; b1 = m + dR * h;
      } else if (dR > 0) t1 = b1 - X[k];
      else if (dR < 0) b1 = t1 - X[k];

      const po = svg.querySelector(`polygon[data-k="${k}"]`);
      if (po) po.setAttribute('points', `${t0},0 ${t1},0 ${b1},${H} ${b0},${H}`);
    });
  });
}

window.addEventListener('resize', applyMiterAngleAdjustment);

function renderMaterialsGrouped(res) {
  const container = $('materialsContainer');
  if (!container) return;

  const cmp = (window.WorkshopExport && typeof window.WorkshopExport.computeNestingBomSummary === 'function')
    ? window.WorkshopExport.computeNestingBomSummary({ result: res })
    : null;

  let tableHTML = `
    <table class="mat-table">
      <thead>
        <tr>
          <th>Quy cách thép</th>
          <th>Loại cây phôi</th>
          <th class="r">Dài cây (mm)</th>
          <th class="r">Số cây cần</th>
          <th class="r">Tổng dài (m)</th>
          <th>Ghi chú nguồn phôi</th>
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
            <td class="r">${numVN(it.length)}</td>
            <td class="r"><b>${numVN(it.usedQty)} cây</b></td>
            <td class="r">${numVN(it.totalMeters, 2)} m</td>
            <td><span style="font-weight:700;color:${it.sourceColor};">${escapeHtml(it.sourceText)}</span></td>
          </tr>
        `;
      });
    });
  }

  tableHTML += '</tbody></table>';

  const u = res.usageStats;
  const effPct = u.totalNominalLength > 0 ? (u.totalCutLength / u.totalNominalLength * 100) : 0;
  const wastePct = Math.max(0, 100 - effPct);
  const summaryNote = `
    <div class="mat-summary">
      Tỷ lệ tận dụng: <b>${numVN(effPct, 1)}%</b> · Hao hụt: <b>${numVN(wastePct, 1)}%</b> ·
      Tổng dài chi tiết: <b>${numVN(u.totalCutLength / 1000, 2)} m</b> ·
      Mạch cắt: <b>${numVN(u.totalKerfLength / 1000, 2)} m</b> ·
      Kẹp đuôi: <b>${numVN(u.totalClampTailLength / 1000, 2)} m</b> ·
      Phôi dư: <b>${numVN(u.totalWasteLength / 1000, 2)} m</b>
      ${res.compare ? `<br>So với cắt rời không xen kẽ: tiết kiệm <b>${numVN(Math.max(0, res.compare.bars - res.bars.length))} cây</b> (giảm dư thừa ${numVN((res.compare.waste - u.totalWasteLength) / 1000, 2)} m).` : ''}
    </div>
  `;

  container.innerHTML = tableHTML + summaryNote;
}

if (typeof window !== 'undefined') {
  window.ensureStockForProfile = ensureStockForProfile;
  window.updateDrawingMetaBanner = updateDrawingMetaBanner;
  window.loadMultiProfilePreset = loadMultiProfilePreset;
  window.loadUserCase = loadUserCase;
  window.resetWorkspaceBlank = resetWorkspaceBlank;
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
  window.applyMiterAngleAdjustment = applyMiterAngleAdjustment;
  window.renderMaterialsGrouped = renderMaterialsGrouped;
}
