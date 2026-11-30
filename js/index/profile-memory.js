/**
 * Module: profile-memory.js - In-session Profile Chips
 * Quản lý danh sách quy cách thép hình chọn nhanh (chạy trực tiếp trong bộ nhớ phiên, không lưu CSDL)
 */

function initSavedProfiles() {
  if (!Array.isArray(state.savedProfiles) || !state.savedProfiles.length) {
    state.savedProfiles = DEFAULT_SAVED_PROFILES.slice();
  }
}

function saveProfilesLibrary() {
  // Pure browser session — no DB/cloud write
}

function addProfileToMemory(pName) {
  pName = String(pName || '').trim();
  if (!pName) return;
  if (!state.savedProfiles.includes(pName)) {
    state.savedProfiles.push(pName);
  }
  if (!state.activeProfiles.includes(pName)) {
    state.activeProfiles.push(pName);
  }
  ensureStockForProfile(pName);
  state.selectedTabProfile = pName;
  renderMemoryLibraryChips();
  renderProfileTabs();
  renderActiveProfileBanner();
  renderPartsList();
  renderStockList();
  calculateOptimization(false);
  showToast(`Đã thêm quy cách "${pName}" vào bản vẽ!`);
}

function removeProfileFromMemory(pName, e) {
  if (e) e.stopPropagation();
  state.savedProfiles = state.savedProfiles.filter(p => p !== pName);
  renderMemoryLibraryChips();
  showToast(`Đã ẩn "${pName}" khỏi thanh chọn nhanh`);
}

function renderMemoryLibraryChips() {
  const container = $('memoryChipsWrap');
  if (!container) return;
  container.innerHTML = '';

  state.savedProfiles.forEach(pName => {
    const chip = document.createElement('div');
    chip.className = 'memory-chip-pill';
    chip.title = `Bấm để thêm / chuyển sang quy cách ${pName}`;
    chip.innerHTML = `
      <span>+ ${escapeHtml(pName)}</span>
      <span class="memory-chip-del" title="Ẩn khỏi danh sách nhanh">&times;</span>
    `;

    chip.querySelector('span:first-child').onclick = () => {
      if (!state.activeProfiles.includes(pName)) {
        state.activeProfiles.push(pName);
      }
      ensureStockForProfile(pName);
      state.selectedTabProfile = pName;
      renderProfileTabs();
      renderActiveProfileBanner();
      renderPartsList();
      renderStockList();
      calculateOptimization(false);
    };

    chip.querySelector('.memory-chip-del').onclick = (e) => removeProfileFromMemory(pName, e);
    container.appendChild(chip);
  });
}

if (typeof window !== 'undefined') {
  window.initSavedProfiles = initSavedProfiles;
  window.saveProfilesLibrary = saveProfilesLibrary;
  window.addProfileToMemory = addProfileToMemory;
  window.removeProfileFromMemory = removeProfileFromMemory;
  window.renderMemoryLibraryChips = renderMemoryLibraryChips;
}
