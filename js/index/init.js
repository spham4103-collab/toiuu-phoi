/**
 * Module: init.js - CAD/CAM Workbench DOM Initialization & Event Wiring
 */

function initNetworkAndPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js?v=40').then(reg => reg.update()).catch(() => {});
  }

  const updateNetBadge = () => {
    const isOnline = navigator.onLine;
    const badge = $('networkStatusBadge');
    const dot = $('networkDot');
    const text = $('networkStatusText');
    if (!badge) return;
    badge.style.background = isOnline ? '#DCFCE7' : '#FEF3C7';
    badge.style.borderColor = isOnline ? '#BBF7D0' : '#FDE68A';
    badge.style.color = isOnline ? '#15803D' : '#B45309';
    if (dot) dot.style.background = isOnline ? '#10B981' : '#F59E0B';
    if (text) text.textContent = isOnline ? 'Sẵn sàng' : 'Ngoại tuyến (PWA)';
  };
  window.addEventListener('online', updateNetBadge);
  window.addEventListener('offline', updateNetBadge);
  updateNetBadge();
}

function initStickyLayout() {
  const headerEl = $('mainHeader');
  const syncHeaderOffset = () => {
    const h = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 64;
    document.documentElement.style.setProperty('--xp-header-h', h + 'px');
  };
  window.addEventListener('resize', syncHeaderOffset);
  syncHeaderOffset();

  const toolbarEl = $('indexPartsStickyEntry');
  const tableEl = document.querySelector('.parts-table-wrap');
  if (!toolbarEl) return;

  const sentinel = document.createElement('div');
  sentinel.className = 'xp-sticky-sentinel';
  sentinel.setAttribute('aria-hidden', 'true');
  toolbarEl.parentNode.insertBefore(sentinel, toolbarEl);

  const sync = () => {
    const offsetTop = headerEl ? Math.max(0, Math.floor(headerEl.getBoundingClientRect().bottom)) : 0;
    const entryH = Math.floor(toolbarEl.getBoundingClientRect().height);
    const theadTop = toolbarEl.classList.contains('is-stuck')
      ? Math.max(0, Math.floor(toolbarEl.getBoundingClientRect().bottom - 1))
      : Math.max(0, offsetTop + entryH - 1);
    toolbarEl.style.setProperty('--xp-sticky-offset', offsetTop + 'px');
    if (tableEl) tableEl.style.setProperty('--xp-sticky-thead-top', theadTop + 'px');
  };

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(entries => {
      toolbarEl.classList.toggle('is-stuck', !entries[0].isIntersecting);
      sync();
    }, { threshold: 0 });
    io.observe(sentinel);
  }
  const toggleBtn = toolbarEl.querySelector('[data-sticky-toggle]');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const exp = toolbarEl.classList.toggle('mobile-expanded');
      toggleBtn.textContent = exp ? 'Thu gọn ▴' : 'Mở rộng ▾';
      sync();
    });
  }
  window.addEventListener('resize', sync);
  window.addEventListener('scroll', sync, { passive: true });
  sync();
}

window.addEventListener('DOMContentLoaded', async () => {
  initNetworkAndPWA();
  initStickyLayout();

  initSavedProfiles();
  renderMemoryLibraryChips();
  if (typeof initIgsFusionEvents === 'function') initIgsFusionEvents();

  if ($('inpDrawingName')) $('inpDrawingName').oninput = e => {
    state.currentProjectName = e.target.value;
    if (typeof saveTabSessionDraft === 'function') saveTabSessionDraft();
  };
  if ($('inpDrawingNote')) $('inpDrawingNote').oninput = e => {
    state.currentProjectNotes = e.target.value;
    if (typeof saveTabSessionDraft === 'function') saveTabSessionDraft();
  };

  // Smart Quick-Add Bar (single line + multiline paste + live preview)
  const smartInp = $('inpSmartQuickAdd');
  const smartPrev = $('smartQuickPreview');
  const smartBtn = $('btnSmartQuickAdd');
  if (smartInp && smartPrev) {
    const updateSmartPreview = () => {
      const txt = String(smartInp.value || '').trim();
      if (!txt) {
        smartPrev.style.display = 'none';
        smartPrev.classList.remove('is-err');
        smartPrev.textContent = '';
        return;
      }
      const allProfs = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);
      const defProf = (state.selectedTabProfile && state.selectedTabProfile !== 'ALL')
        ? state.selectedTabProfile
        : (state.activeProfiles[0] || 'Hộp 30×30×1.8');
      const lines = txt.split(/\r?\n/).filter(l => l.trim());
      if (lines.length > 1) {
        const batch = window.parseSmartCutBatch ? window.parseSmartCutBatch(txt, { existingProfiles: allProfs, defaultProfile: defProf }) : [];
        smartPrev.style.display = 'flex';
        if (batch.length) {
          smartPrev.classList.remove('is-err');
          smartPrev.innerHTML = `<span>✔ Nhận diện <b>${batch.length}/${lines.length}</b> dòng hợp lệ · Nhấn <b>Thêm nhanh</b> hoặc <b>Enter</b></span>`;
        } else {
          smartPrev.classList.add('is-err');
          smartPrev.textContent = '⚠ Chưa nhận diện được chiều dài hợp lệ trong các dòng đã dán.';
        }
        return;
      }
      const p = window.parseSmartCutLine ? window.parseSmartCutLine(txt, { existingProfiles: allProfs, defaultProfile: defProf }) : null;
      smartPrev.style.display = 'flex';
      if (p) {
        smartPrev.classList.remove('is-err');
        const stLabel = p.sectionType === 'round' ? `Tròn Ø${p.w}` : (p.sectionType === 'square' ? `Vuông ${p.w}×${p.h}` : (p.sectionType === 'rect' ? `Chữ nhật ${p.w}×${p.h}` : 'Thép hình'));
        const cutLabel = p.style === 'thang' ? 'Thẳng' : (p.style === 'saddle' ? 'Hàm ếch' : (p.style === 'ke1' ? `Vát 1 đầu ${p.cutR.angleDeg || 45}°` : `Vát 2 đầu ${p.cutR.angleDeg || 45}°`));
        smartPrev.innerHTML = `<span>✔ Quy cách: <b>${escapeHtml(p.profile)}</b> (${stLabel}) · Dài: <b>${numVN(p.length)} mm</b> · SL: <b>${p.qty}</b> · Kiểu: <b>${cutLabel}</b>${p.name ? ` · Tên: <i>${escapeHtml(p.name)}</i>` : ''}</span>`;
      } else {
        smartPrev.classList.add('is-err');
        smartPrev.textContent = 'Gõ thêm chiều dài (vd: L1000 hoặc 1000) để xem trước và nhấn Enter...';
      }
    };

    const submitSmartInput = (rawVal) => {
      const val = rawVal != null ? rawVal : smartInp.value;
      const added = typeof addSmartCutLinesFromText === 'function' ? addSmartCutLinesFromText(val) : 0;
      if (added > 0) {
        smartInp.value = '';
        updateSmartPreview();
        showToast(`⚡ Đã thêm nhanh ${added} dòng chi tiết!`);
      } else {
        showToast('⚠️ Chưa nhận diện được chiều dài cắt hợp lệ (vd: Hộp 20x20x1 L1000 SL 10)');
      }
    };

    smartInp.addEventListener('input', updateSmartPreview);
    smartInp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitSmartInput();
      }
    });
    smartInp.addEventListener('paste', e => {
      const pasted = e.clipboardData ? e.clipboardData.getData('text') : '';
      if (pasted && pasted.includes('\n')) {
        e.preventDefault();
        submitSmartInput(pasted);
      }
    });
    if (smartBtn) smartBtn.onclick = () => submitSmartInput();
  }

  // Collapse / Expand input panel 1-click for 100% viewport CAD view
  if ($('btnToggleWorkbenchPanel') && $('workbenchInputGrid')) {
    $('btnToggleWorkbenchPanel').onclick = () => {
      state.workbenchCollapsed = !state.workbenchCollapsed;
      $('workbenchInputGrid').classList.toggle('is-collapsed', state.workbenchCollapsed);
      $('btnToggleWorkbenchPanel').textContent = state.workbenchCollapsed ? '🔽 Mở bảng nhập liệu' : '🔼 Thu gọn bảng nhập liệu';
    };
  }

  // Dropdown Menus
  const setupDropdown = (toggleId, dropdownId) => {
    const toggle = $(toggleId);
    const dropdown = $(dropdownId);
    if (!toggle || !dropdown) return;
    toggle.onclick = e => {
      e.stopPropagation();
      const isOpen = dropdown.classList.contains('open');
      document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('open'));
      if (!isOpen) dropdown.classList.add('open');
    };
  };
  setupDropdown('btnDropdownImportToggle', 'dropdownImport');
  setupDropdown('btnDropdownSamplesToggle', 'dropdownSamples');
  document.addEventListener('click', () => document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('open')));

  if ($('btnPresetMulti')) $('btnPresetMulti').onclick = () => loadMultiProfilePreset();
  if ($('btnPresetUser')) $('btnPresetUser').onclick = () => loadUserCase();
  if ($('btnOptimizeHero')) $('btnOptimizeHero').onclick = () => calculateOptimization(true);
  if ($('btnCalculate')) $('btnCalculate').onclick = () => calculateOptimization(true);

  if ($('btnAddCustomProfile') && $('inpCustomProfile')) {
    $('btnAddCustomProfile').onclick = () => {
      const val = $('inpCustomProfile').value.trim();
      if (val) {
        addProfileToMemory(val);
        $('inpCustomProfile').value = '';
      }
    };
    $('inpCustomProfile').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('btnAddCustomProfile').click(); } };
  }

  if ($('btnReset')) {
    $('btnReset').onclick = () => {
      if (!state.parts.length || confirm('Làm mới toàn bộ bản vẽ hiện tại?')) {
        resetWorkspaceBlank();
        showToast('Đã làm mới bàn xếp phôi!');
      }
    };
  }

  if ($('btnAddPart')) {
    $('btnAddPart').onclick = () => {
      const targetProf = state.selectedTabProfile !== 'ALL' ? state.selectedTabProfile : (state.activeProfiles[0] || 'Hộp 30x30x1.8');
      const newPart = {
        id: makeId('p'),
        name: '',
        profile: targetProf,
        length: '',
        qty: 1,
        style: 'thang',
        mat: 0,
        cutL: { type: 'flat', angleDeg: 0, face: 'wide' },
        cutR: { type: 'flat', angleDeg: 0, face: 'wide' }
      };
      if (typeof makePartEndFromStyle === 'function') Object.assign(newPart, makePartEndFromStyle(newPart));
      state.parts.push(newPart);
      renderProfileTabs();
      renderActiveProfileBanner();
      renderPartsList();
      const rows = document.querySelectorAll('.parts-row');
      if (rows.length) {
        const last = rows[rows.length - 1];
        const inp = last.querySelector('[data-f="name"]') || last.querySelector('[data-f="length"]');
        if (inp) inp.focus();
      }
    };
  }

  if ($('btnAddStock')) {
    $('btnAddStock').onclick = () => {
      const targetProf = state.selectedTabProfile !== 'ALL' ? state.selectedTabProfile : (state.activeProfiles[0] || 'Hộp 30x30x1.8');
      state.stock.push({ id: makeId('s'), profile: targetProf, name: `Đề-xê / Cây phôi (${targetProf})`, length: 3000, qty: 1, clamp: state.clamp });
      renderStockList();
      autoRecalc();
    };
  }

  if ($('btnRemoveCurrentProfile')) {
    $('btnRemoveCurrentProfile').onclick = () => {
      const cur = state.selectedTabProfile;
      if (cur === 'ALL') return showToast('Hãy chọn một tab quy cách cụ thể để xóa!');
      if (confirm(`Xóa quy cách "${cur}" cùng các chi tiết của nó?`)) {
        state.parts = state.parts.filter(p => p.profile !== cur);
        state.stock = state.stock.filter(s => s.profile !== cur);
        state.activeProfiles = state.activeProfiles.filter(p => p !== cur);
        if (!state.activeProfiles.length) state.activeProfiles = ['Hộp 30x30x1.8'];
        state.selectedTabProfile = state.activeProfiles[0];
        renderProfileTabs();
        renderActiveProfileBanner();
        renderPartsList();
        renderStockList();
        calculateOptimization(false);
      }
    };
  }

  if ($('btnClearAll')) {
    $('btnClearAll').onclick = () => {
      if (!state.parts.length) return;
      if (confirm('Xóa toàn bộ danh sách chi tiết?')) {
        state.parts = [];
        state.result = null;
        renderProfileTabs();
        renderActiveProfileBanner();
        renderPartsList();
        calculateOptimization(false);
      }
    };
  }

  // Machine Parameters & View Controls
  if ($('btnMethodSaw')) {
    $('btnMethodSaw').onclick = () => {
      state.method = 'da';
      state.kerf = 3;
      state.clamp = 0;
      state.headTrim = 0;
      state.commonLine = false;
      updateInputsFromState();
      calculateOptimization(false);
    };
  }
  if ($('btnMethodLaser')) {
    $('btnMethodLaser').onclick = () => {
      state.method = 'cnc';
      state.kerf = 2;
      state.clamp = 120;
      state.headTrim = 5;
      state.commonLine = true;
      updateInputsFromState();
      calculateOptimization(false);
    };
  }

  if ($('chkInterlock')) {
    $('chkInterlock').onchange = e => {
      state.interlock = e.target.checked;
      calculateOptimization(false);
    };
  }
  if ($('chkCommonLine')) {
    $('chkCommonLine').onchange = e => {
      state.commonLine = e.target.checked;
      if ($('boxCommonKerf')) $('boxCommonKerf').style.opacity = state.commonLine ? '1' : '0.45';
      calculateOptimization(false);
    };
  }

  ['inpKerf', 'inpClamp', 'inpHeadTrim', 'inpCommonKerf'].forEach(id => {
    const el = $(id);
    if (el) {
      el.oninput = autoRecalc;
      el.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); calculateOptimization(true); } };
    }
  });

  // View Switch (0° Front / 90° Top / Both)
  document.querySelectorAll('#cadViewModeSwitch .cad-view-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('#cadViewModeSwitch .cad-view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.cadViewMode = btn.dataset.view || 'front';
      if (state.result) renderPatternsGrouped(state.result);
      if (state.selectedInspectTarget) {
        openInspectorForPiece(state.selectedInspectTarget.patIdx, state.selectedInspectTarget.cutIdx);
      }
    };
  });

  // Zoom Control (100% -> 400%)
  if ($('rngCadZoom')) {
    $('rngCadZoom').oninput = e => {
      state.cadZoomPct = parseInt(e.target.value, 10) || 100;
      if ($('lblCadZoom')) $('lblCadZoom').textContent = state.cadZoomPct + '%';
      document.querySelectorAll('.bar-svg-inner').forEach(el => {
        el.style.width = state.cadZoomPct + '%';
      });
      document.querySelectorAll('.bar-svg-scroll').forEach(el => {
        el.dataset.zoomHigh = state.cadZoomPct >= 180 ? '1' : '0';
      });
    };
  }
  if ($('btnCloseInspector')) $('btnCloseInspector').onclick = closeInspectorPanel;

  // Print & Export triggers (both header + sticky summary toolbar)
  const triggerPrint = () => {
    if (!state.result || !state.result.bars || !state.result.bars.length) {
      return showToast('⚠️ Chưa có kết quả xếp phôi để in phiếu A4!');
    }
    window.WorkshopExport.printProductionSheet({
      project: { name: state.currentProjectName || 'Bản vẽ xếp phôi Laser 3D', notes: state.currentProjectNotes || '' },
      kerf: state.kerf,
      clamp: state.clamp,
      headTrim: state.headTrim,
      commonLine: state.commonLine,
      commonKerf: state.commonKerf,
      interlock: state.interlock,
      viewMode: state.cadViewMode,
      result: state.result,
      parts: state.parts || []
    });
  };
  const triggerExcelExport = () => {
    if (!state.result || !state.result.bars || !state.result.bars.length) {
      return showToast('⚠️ Chưa có kết quả xếp phôi để xuất Excel!');
    }
    try {
      const expRes = window.WorkshopExport.exportExcelXlsx({
        project: { name: state.currentProjectName || 'Ban_ve_Laser_3D', notes: state.currentProjectNotes || '' },
        kerf: state.kerf,
        clamp: state.clamp,
        headTrim: state.headTrim,
        commonLine: state.commonLine,
        commonKerf: state.commonKerf,
        interlock: state.interlock,
        result: state.result,
        parts: state.parts || []
      });
      showToast(`📊 Đã xuất ${expRes.format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV'}: ${expRes.fileName}`);
    } catch (err) {
      exportCSV();
    }
  };
  if ($('btnPrintPDF')) $('btnPrintPDF').onclick = triggerPrint;
  if ($('btnHeaderPrint')) $('btnHeaderPrint').onclick = triggerPrint;
  if ($('btnExportCSV')) $('btnExportCSV').onclick = triggerExcelExport;
  if ($('btnHeaderExport')) $('btnHeaderExport').onclick = triggerExcelExport;

  if ($('btnCopyZalo')) {
    $('btnCopyZalo').onclick = () => {
      const text = generateZaloText();
      if (!text) return;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => showToast('✓ Đã sao chép gửi Zalo!')).catch(() => {});
    };
  }

  // Paste Modal
  const openPaste = () => {
    if ($('pasteImportModeBar')) $('pasteImportModeBar').style.display = state.parts.length > 0 ? 'flex' : 'none';
    if ($('modalPaste')) $('modalPaste').style.display = 'flex';
    if ($('txtPaste')) $('txtPaste').focus();
  };
  if ($('btnOpenPaste')) $('btnOpenPaste').onclick = openPaste;
  if ($('btnQuickPaste')) $('btnQuickPaste').onclick = openPaste;
  if ($('btnClosePaste')) $('btnClosePaste').onclick = () => { $('modalPaste').style.display = 'none'; };
  if ($('btnCancelPaste')) $('btnCancelPaste').onclick = () => { $('modalPaste').style.display = 'none'; };
  if ($('btnApplyPaste')) {
    $('btnApplyPaste').onclick = () => {
      const parsed = parsePasteInput($('txtPaste').value);
      if (parsed.length) {
        const modeEl = document.querySelector('input[name="pasteImportMode"]:checked');
        const mode = (state.parts.length > 0 && modeEl) ? modeEl.value : 'merge';
        const count = applyImportedParts(parsed, mode, { source: 'Dán bảng tính', shouldScroll: true });
        $('modalPaste').style.display = 'none';
        $('txtPaste').value = '';
        showToast(`✓ Đã ${mode === 'replace' ? 'thay thế bằng' : 'gộp thêm'} ${count} chi tiết!`);
      } else {
        showToast('Không tìm thấy dòng chi tiết hợp lệ!');
      }
    };
  }

  // Boot directly: #fusion= -> per-tab sessionStorage draft -> clean blank workspace
  const loadedFromFusion = await checkAndLoadFusionHash();
  if (loadedFromFusion) {
    if (typeof saveTabSessionDraft === 'function') saveTabSessionDraft();
  } else if (typeof restoreTabSessionDraft === 'function' && restoreTabSessionDraft()) {
    // Restored this tab's own draft from sessionStorage
  } else {
    resetWorkspaceBlank();
  }
  window.addEventListener('hashchange', async () => {
    const ok = await checkAndLoadFusionHash();
    if (ok && typeof saveTabSessionDraft === 'function') saveTabSessionDraft();
  });
});

if (typeof window !== 'undefined') window.initNetworkAndPWA = initNetworkAndPWA;
