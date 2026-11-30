/**
 * Module: state.js - Central State & Core Utilities (Pure 1D Nesting, No DB/Auth)
 * Hệ thống Tối ưu Xếp phôi Thép hình 1D · xepphoi.cloud
 */

const COLORS = [
  '#0F766E', '#C2410C', '#3A5BA0', '#A21CAF',
  '#4D7C0F', '#B4232C', '#0369A1', '#7C3AED',
  '#A16207', '#BE185D', '#15803D', '#475569'
];
const getColor = i => COLORS[Math.abs(i || 0) % COLORS.length];

const DEFAULT_SAVED_PROFILES = [
  'Hộp 20x20x1.4', 'Hộp 25x25x1.4', 'Hộp 30x30x1.8', 'Hộp 40x40x1.8', 'Hộp 50x50x2.0',
  'Hộp 20x40x1.4', 'Hộp 25x50x1.8', 'Hộp 30x60x1.8', 'Hộp 40x80x2.0', 'Ống Ø27x1.4', 'Ống Ø34x1.4'
];

const state = {
  savedProfiles: DEFAULT_SAVED_PROFILES.slice(),
  activeProfiles: ['Hộp 30x30x1.8'],
  selectedTabProfile: 'Hộp 30x30x1.8',
  resultFilterProfile: 'ALL',
  parts: [],
  stock: [],
  method: 'cnc',
  kerf: 2,
  clamp: 120,
  headTrim: 5,
  commonLine: true,
  commonKerf: 0.2,
  interlock: true,
  gap: 0,
  cadViewMode: 'front',
  cadZoomPct: 100,
  workbenchCollapsed: false,
  selectedInspectTarget: null,
  expandedBarPatterns: {},
  expandedPillsPatterns: {},
  result: null,
  currentProjectName: '',
  currentProjectCustomer: '',
  currentProjectNotes: '',
  drawingSource: '',
  fusionProject: null
};

let HINH_CACHE = [];

const $ = id => document.getElementById(id);
let _uidCounter = 0;
const makeId = prefix => `${prefix || 'id'}_${Date.now()}_${++_uidCounter}_${Math.random().toString(36).slice(2, 6)}`;

const numVN = (n, dec) => {
  if (n == null || isNaN(n)) return '0';
  const num = Number(n);
  if (dec !== undefined && dec !== null) {
    return num.toLocaleString('vi-VN', { maximumFractionDigits: dec, minimumFractionDigits: dec });
  }
  return Number.isInteger(num)
    ? num.toLocaleString('vi-VN', { maximumFractionDigits: 0, minimumFractionDigits: 0 })
    : num.toLocaleString('vi-VN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
};

const parseVN = v => {
  if (v == null) return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).trim().replace(/\s/g, '');
  if (!s) return 0;
  if (s.includes('.') && s.includes(',')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0]) && /^\d{3}$/.test(parts[1])) {
      s = parts[0] + parts[1];
    } else {
      s = s.replace(',', '.');
    }
  } else if (s.includes('.')) {
    const parts = s.split('.');
    if (parts.length === 2) {
      if (parts[1].length === 3 && (parts[1] === '000' || parts[1] === '100' || parts[1] === '500' || parts[1] === '200')) {
        s = parts[0] + parts[1];
      } else if (parts[1].length === 3) {
        s = parts[0] + parts[1];
      }
    } else {
      s = s.replace(/\./g, '');
    }
  }
  return parseFloat(s) || 0;
};

function detectSpecsFromText(text) {
  if (!text || typeof text !== 'string') return null;
  const str = text.trim();
  if (!str) return null;

  const allAvailable = Array.from(new Set([...(state.activeProfiles || []), ...(state.savedProfiles || [])])).filter(Boolean);

  let detectedProfile = null;
  let detectedLength = null;
  let detectedQty = null;
  let detectedStyle = null;
  let detectedMat = null;
  let remainder = str;

  // 1. Box / V / U Profile: WxH(xT)?
  const mBox = str.match(/(?:Hộp|Hop|Thép\s*V|Thép\s*U|V|U)?\s*(\d{2,3})\s*(?:x|X|\*|×)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
  if (mBox) {
    remainder = remainder.replace(mBox[0], ' ');
    const w = parseInt(mBox[1], 10);
    const h = parseInt(mBox[2], 10);
    const t = mBox[3] ? parseFloat(mBox[3].replace(',', '.')) : null;
    const prefixMatch = mBox[0].match(/^\s*(Thép\s*V|Thép\s*U|V|U)/i);
    const prefix = prefixMatch ? prefixMatch[1].toUpperCase().replace(/^THÉP\s*/, 'Thép ') : 'Hộp';

    if (t !== null) {
      detectedProfile = allAvailable.find(p => {
        const pm = p.match(/(\d+)\s*(?:x|X|\*|×)\s*(\d+)(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
        return pm && parseInt(pm[1], 10) === w && parseInt(pm[2], 10) === h && pm[3] && parseFloat(pm[3].replace(',', '.')) === t;
      });
      if (!detectedProfile) {
        detectedProfile = `${prefix} ${w}x${h}x${mBox[3].replace(',', '.')}`;
      }
    } else {
      detectedProfile = allAvailable.find(p => {
        const pm = p.match(/(\d+)\s*(?:x|X|\*|×)\s*(\d+)(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
        return pm && parseInt(pm[1], 10) === w && parseInt(pm[2], 10) === h && !pm[3];
      }) || allAvailable.find(p => {
        const pm = p.match(/(\d+)\s*(?:x|X|\*|×)\s*(\d+)/i);
        return pm && parseInt(pm[1], 10) === w && parseInt(pm[2], 10) === h;
      }) || `${prefix} ${w}x${h}`;
    }
    detectedMat = Math.max(w, h);
  }

  // 2. Round Pipe: (Ống|Phi|Ø|D) N(xT)?
  if (!detectedProfile) {
    const mRound = str.match(/(?:Ống|Ong|Phi|Ø|D)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
    if (mRound) {
      remainder = remainder.replace(mRound[0], ' ');
      const d = parseInt(mRound[1], 10);
      const t = mRound[2] ? parseFloat(mRound[2].replace(',', '.')) : null;
      if (t !== null) {
        detectedProfile = allAvailable.find(p => {
          const pm = p.match(/(?:Ống|Phi|Ø|D)\s*(\d+)(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
          return pm && parseInt(pm[1], 10) === d && pm[2] && parseFloat(pm[2].replace(',', '.')) === t;
        }) || `Ống Ø${d}x${mRound[2].replace(',', '.')}`;
      } else {
        detectedProfile = allAvailable.find(p => {
          const pm = p.match(/(?:Ống|Phi|Ø|D)\s*(\d+)/i);
          return pm && parseInt(pm[1], 10) === d;
        }) || `Ống Ø${d}`;
      }
      detectedMat = d;
    }
  }

  // 3. Length
  const mLen = remainder.match(/(?:L|dài|Dai)\s*[:=-]?\s*(\d+(?:[.,]\d+)?)/i);
  if (mLen) {
    detectedLength = parseFloat(mLen[1].replace(',', '.'));
    remainder = remainder.replace(mLen[0], ' ');
  }

  // 4. Quantity
  const mQty = remainder.match(/(?:x|\*|SL|Số lượng|so luong)\s*[:=-]?\s*(\d+)/i)
    || remainder.match(/(\d+)\s*(?:cây|cay|chi tiết|chi tiet|ct|thanh)\b/i);
  if (mQty) {
    detectedQty = parseInt(mQty[1], 10);
    remainder = remainder.replace(mQty[0], ' ');
  }

  // 5. Cut Style
  if (/ke\s*1|ke1|1\s*dau|1\s*đầu|vat\s*1|vát\s*1/i.test(remainder)) {
    detectedStyle = 'ke1';
  } else if (/ke\s*2|ke2|\bke\b|2\s*dau|2\s*đầu|vat\s*2|vát\s*2/i.test(remainder)) {
    detectedStyle = 'ke';
  } else if (/thang|thẳng/i.test(remainder)) {
    detectedStyle = 'thang';
  }

  return { detectedProfile, detectedLength, detectedQty, detectedStyle, detectedMat };
}

let _toastTimer = null;
const showToast = (msg, duration = 3000) => {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.remove('show'), duration);
};

function extractMatFromProfile(pName) {
  if (!pName) return 30;
  const m = String(pName).match(/(?:Hộp|Ống|V|U)?\s*(\d+)(?:x|X|\*|×)(\d+)/);
  if (m) return Math.max(parseInt(m[1], 10), parseInt(m[2], 10));
  const mRound = String(pName).match(/(?:Ø|D|Phi)\s*(\d+)/i);
  return mRound ? parseInt(mRound[1], 10) : 30;
}

function toAscii(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, '_');
}

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
}

const TAB_DRAFT_SESSION_KEY = 'xepphoi_tab_draft_v1';

function saveTabSessionDraft() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const payload = {
      v: 1,
      currentProjectName: state.currentProjectName || '',
      currentProjectNotes: state.currentProjectNotes || '',
      drawingSource: state.drawingSource || '',
      activeProfiles: Array.isArray(state.activeProfiles) ? state.activeProfiles : [],
      selectedTabProfile: state.selectedTabProfile || 'ALL',
      resultFilterProfile: state.resultFilterProfile || 'ALL',
      parts: Array.isArray(state.parts) ? state.parts : [],
      stock: Array.isArray(state.stock) ? state.stock : [],
      method: state.method || 'cnc',
      kerf: Number(state.kerf) || 0,
      clamp: Number(state.clamp) || 0,
      headTrim: Number(state.headTrim) || 0,
      commonLine: Boolean(state.commonLine),
      commonKerf: Number(state.commonKerf) || 0.2,
      interlock: Boolean(state.interlock),
      gap: Number(state.gap) || 0,
      cadViewMode: state.cadViewMode || 'front',
      cadZoomPct: Number(state.cadZoomPct) || 100
    };
    sessionStorage.setItem(TAB_DRAFT_SESSION_KEY, JSON.stringify(payload));
  } catch (e) {
    // ignore quota errors
  }
}

function loadTabSessionDraft() {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(TAB_DRAFT_SESSION_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    return (obj && typeof obj === 'object') ? obj : null;
  } catch (e) {
    return null;
  }
}

function clearTabSessionDraft() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(TAB_DRAFT_SESSION_KEY);
  } catch (e) {}
}

if (typeof window !== 'undefined') {
  window.state = state;
  window.COLORS = COLORS;
  window.getColor = getColor;
  window.DEFAULT_SAVED_PROFILES = DEFAULT_SAVED_PROFILES;
  window.HINH_CACHE = HINH_CACHE;
  window.$ = $;
  window.makeId = makeId;
  window.numVN = numVN;
  window.parseVN = parseVN;
  window.detectSpecsFromText = detectSpecsFromText;
  window.showToast = showToast;
  window.extractMatFromProfile = extractMatFromProfile;
  window.toAscii = toAscii;
  window.escapeHtml = escapeHtml;
  window.saveTabSessionDraft = saveTabSessionDraft;
  window.loadTabSessionDraft = loadTabSessionDraft;
  window.clearTabSessionDraft = clearTabSessionDraft;
}
