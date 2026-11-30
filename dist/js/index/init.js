/**
 * Module: init.js - DOM Initialization & Event Wiring (Pure Client-Side 1D Nesting)
 * Không đăng nhập, không lưu trữ DB, khởi động thẳng Bàn Xếp Phôi & tự động nhận #fusion=
 */

function initNetworkAndPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js?v=39').then(reg => {
      reg.update();
    }).catch(() => {});
  }

  const updateNetBadge = () => {
    const isOnline = navigator.onLine;
    const badge = $('networkStatusBadge');
    const dot = $('networkDot');
    const text = $('networkStatusText');
    if (!badge) return;

    if (isOnline) {
      badge.style.background = '#DCFCE7';
      badge.style.borderColor = '#BBF7D0';
      badge.style.color = '#15803D';
      if (dot) dot.style.background = '#10B981';
      if (text) text.textContent = 'Sẵn sàng';
    } else {
      badge.style.background = '#FEF3C7';
      badge.style.borderColor = '#FDE68A';
      badge.style.color = '#B45309';
      if (dot) dot.style.background = '#F59E0B';
      if (text) text.textContent = 'Ngoại tuyến (PWA)';
    }
  };

  window.addEventListener('online', updateNetBadge);
  window.addEventListener('offline', updateNetBadge);
  updateNetBadge();
}

function initStickyToolbar() {
  const toolbarEl = $('indexPartsStickyEntry');
  const tableEl = document.querySelector('.parts-table-wrap');
  const headerEl = document.querySelector('header.top');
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
      toggleBtn.textContent = exp ? 'Thu gọn ▴' : 'Mở rộng ô nhập ▾';
      sync();
    });
  }
  window.addEventListener('resize', sync);
  window.addEventListener('scroll', sync, { passive: true });
  sync();
}

window.addEventListener('DOMContentLoaded', async () => {
  initNetworkAndPWA();
  initStickyToolbar();

  initSavedProfiles();
  renderMemoryLibraryChips();
  if (typeof initIgsFusionEvents === 'function') initIgsFusionEvents();

  // Drawing title & note inputs (for print & Excel export)
  if ($('inpDrawingName')) {
    $('inpDrawingName').oninput = e => { state.currentProjectName = e.target.value; };
  }
  if ($('inpDrawingNote')) {
    $('inpDrawingNote').oninput = e => { state.currentProjectNotes = e.target.value; };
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
  document.addEventListener('click', () => {
    document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('open'));
  });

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
    $('inpCustomProfile').onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btnAddCustomProfile').click();
      }
    };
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
      state.parts.push({
        id: makeId('p'),
        name: '',
        profile: targetProf,
        length: '',
        qty: 1,
        style: 'thang',
        mat: 0
      });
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
      state.stock.push({
        id: makeId('s'),
        profile: targetProf,
        name: `Phôi sẵn / Cây dài (${targetProf})`,
        length: 6000,
        qty: 1,
        clamp: state.clamp
      });
      renderStockList();
      autoRecalc();
    };
  }

  if ($('btnRemoveCurrentProfile')) {
    $('btnRemoveCurrentProfile').onclick = () => {
      const cur = state.selectedTabProfile;
      if (cur === 'ALL') {
        showToast('Hãy chọn một tab quy cách cụ thể để xóa khỏi bản vẽ!');
        return;
      }
      if (confirm(`Xóa quy cách "${cur}" cùng các chi tiết của nó khỏi bản vẽ hiện tại?`)) {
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
        showToast(`Đã xóa quy cách "${cur}"!`);
      }
    };
  }

  if ($('btnClearAll')) {
    $('btnClearAll').onclick = () => {
      if (!state.parts.length) return;
      if (confirm('Xóa toàn bộ danh sách chi tiết hiện tại?')) {
        state.parts = [];
        state.result = null;
        renderProfileTabs();
        renderActiveProfileBanner();
        renderPartsList();
        calculateOptimization(false);
        showToast('Đã xóa sạch danh sách chi tiết!');
      }
    };
  }

  if ($('btnMethodSaw')) {
    $('btnMethodSaw').onclick = () => {
      state.method = 'da';
      state.kerf = 3;
      state.clamp = 0;
      state.stock.forEach(s => { s.clamp = 0; });
      updateInputsFromState();
      calculateOptimization(false);
    };
  }
  if ($('btnMethodLaser')) {
    $('btnMethodLaser').onclick = () => {
      state.method = 'cnc';
      state.kerf = 0;
      state.clamp = 80;
      state.stock.forEach(s => { s.clamp = 80; });
      updateInputsFromState();
      calculateOptimization(false);
    };
  }

  if ($('chkInterlock')) {
    $('chkInterlock').onchange = e => {
      state.interlock = e.target.checked;
      if ($('boxGap')) $('boxGap').style.display = state.interlock ? 'block' : 'none';
      calculateOptimization(false);
    };
  }

  ['inpKerf', 'inpClamp', 'inpGap'].forEach(id => {
    const el = $(id);
    if (el) {
      el.oninput = autoRecalc;
      el.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          calculateOptimization(true);
        }
      };
    }
  });

  if ($('btnCopyZalo')) {
    $('btnCopyZalo').onclick = () => {
      const text = generateZaloText();
      if (!text) return;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          showToast('✓ Đã sao chép kết quả! Dán thẳng vào Zalo để gửi.');
        }).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
    };
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('✓ Đã sao chép vào bộ nhớ tạm!');
  }

  if ($('btnPrintPDF')) {
    $('btnPrintPDF').onclick = () => {
      if (!state.result || !state.result.bars || !state.result.bars.length) {
        showToast('⚠️ Chưa có kết quả xếp phôi để in phiếu A4!');
        return;
      }
      if (window.WorkshopExport) {
        window.WorkshopExport.printProductionSheet({
          project: {
            name: state.currentProjectName || 'Bản vẽ xếp phôi 1D',
            notes: state.currentProjectNotes || '',
            kerf: state.kerf,
            clamp: state.clamp,
            interlock: state.interlock,
            gap: state.gap
          },
          result: state.result,
          parts: state.parts || []
        });
      } else {
        window.print();
      }
    };
  }

  if ($('btnExportCSV')) {
    $('btnExportCSV').onclick = () => {
      if (!state.result || !state.result.bars || !state.result.bars.length) {
        showToast('⚠️ Chưa có kết quả xếp phôi để xuất Excel!');
        return;
      }
      if (window.WorkshopExport) {
        try {
          const expRes = window.WorkshopExport.exportExcelXlsx({
            project: {
              name: state.currentProjectName || 'Ban_ve_xep_phoi_1D',
              notes: state.currentProjectNotes || '',
              kerf: state.kerf,
              clamp: state.clamp,
              interlock: state.interlock,
              gap: state.gap
            },
            result: state.result,
            parts: state.parts || []
          });
          showToast(`📊 Đã xuất ${expRes.format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV'}: ${expRes.fileName}`);
          return;
        } catch (err) {
          console.warn('Fallback exportCSV:', err);
        }
      }
      exportCSV();
    };
  }

  // Paste from Excel Modal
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
      const text = $('txtPaste').value;
      const parsed = parsePasteInput(text);
      if (parsed.length) {
        const modeEl = document.querySelector('input[name="pasteImportMode"]:checked');
        const mode = (state.parts.length > 0 && modeEl) ? modeEl.value : 'merge';
        const count = applyImportedParts(parsed, mode, {
          source: state.parts.length > 0 && mode === 'merge' && state.drawingSource ? `${state.drawingSource} + Excel` : 'Dán bảng tính',
          shouldScroll: true
        });
        $('modalPaste').style.display = 'none';
        $('txtPaste').value = '';
        showToast(`✓ Đã ${mode === 'replace' ? 'thay thế bằng' : 'gộp thêm'} ${count} chi tiết!`);
      } else {
        showToast('Không tìm thấy dòng chi tiết hợp lệ!');
      }
    };
  }

  // Khởi động ngay vào Bàn Xếp Phôi; ưu tiên giải mã #fusion=... nếu mở từ Fusion 360
  const loadedFromFusion = await checkAndLoadFusionHash();
  if (!loadedFromFusion) {
    loadMultiProfilePreset();
  }

  window.addEventListener('hashchange', () => {
    checkAndLoadFusionHash();
  });
});

if (typeof window !== 'undefined') {
  window.initNetworkAndPWA = initNetworkAndPWA;
}
