/**
 * Module: smart-input.js - Smart Quick-Add Parser & Profile Normalizer
 * Hỗ trợ phân tích nhanh 1 dòng hoặc nhiều dòng chi tiết cắt thép hình / ống tròn.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SmartCutInput = api;
    root.parseSmartCutLine = api.parseSmartCutLine;
    root.parseSmartCutBatch = api.parseSmartCutBatch;
    root.normalizeProfileInfo = api.normalizeProfileInfo;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  function fmtNumClean(numStr) {
    const v = parseFloat(String(numStr).replace(',', '.'));
    if (!Number.isFinite(v)) return String(numStr);
    return Number.isInteger(v) ? String(v) : String(parseFloat(v.toFixed(3)));
  }

  function extractProfileSignature(text) {
    const str = String(text || '').trim();
    if (!str) return null;

    // 1. Thép hình U, V, I, C (ví dụ V50x50x4, C80x40x1.8, U100, I150)
    const mStruct = str.match(/(?:^|\s)(?:Thép\s*)?(V|U|I|C)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?)?(?=\s|$|[a-zA-Z])/i);
    if (mStruct) {
      const kind = mStruct[1].toUpperCase();
      const w = parseInt(mStruct[2], 10);
      const h = mStruct[3] ? parseInt(mStruct[3], 10) : w;
      const t = mStruct[4] ? parseFloat(mStruct[4].replace(',', '.')) : null;
      const cleanT = t !== null ? fmtNumClean(t) : null;
      const canonical = mStruct[3]
        ? `${kind}${w}×${h}${cleanT !== null ? '×' + cleanT : ''}`
        : `${kind}${w}`;
      return {
        matchedText: mStruct[0],
        canonical,
        sectionType: 'other',
        w,
        h,
        t: t !== null ? t : 2.0,
        sigKey: `other:${kind}:${w}:${h}:${cleanT || ''}`
      };
    }

    // 2. Ống tròn: Ống D34x1.4, D19x1.2, Phi 27x1.4, Ø48x2, O42x1.8
    const mRound = str.match(/(?:^|\s)(?:(?:Ống|Ong)\s*(?:Phi|Ø|O|D)?\s*|(?:Phi|Ø|O|D)\s*)(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?(?=\s|$|mm|L\b|SL\b|x\d|\*\d)/i)
      || str.match(/(?:Ống|Ong)\s*(?:Phi|Ø|O|D)?\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i)
      || str.match(/(?:Phi|Ø)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
    if (mRound) {
      const d = parseInt(mRound[1], 10);
      const t = mRound[2] ? parseFloat(mRound[2].replace(',', '.')) : null;
      const cleanT = t !== null ? fmtNumClean(t) : null;
      const canonical = `Ống Ø${d}${cleanT !== null ? '×' + cleanT : ''}`;
      return {
        matchedText: mRound[0],
        canonical,
        sectionType: 'round',
        w: d,
        h: d,
        t: t !== null ? t : 1.4,
        sigKey: `round:${d}:${cleanT || ''}`
      };
    }

    // 3. Hộp vuông / chữ nhật: Hộp 20x20x1, H20x20x1.2, 40*80*2, 20x20
    const mBox = str.match(/(?:Hộp|Hop|H)?\s*(\d{2,3})\s*(?:x|X|\*|×)\s*(\d{2,3})(?:\s*(?:x|X|\*|×)\s*(\d+(?:[.,]\d+)?))?/i);
    if (mBox) {
      const w = parseInt(mBox[1], 10);
      const h = parseInt(mBox[2], 10);
      const t = mBox[3] ? parseFloat(mBox[3].replace(',', '.')) : null;
      const cleanT = t !== null ? fmtNumClean(t) : null;
      const sectionType = (w === h) ? 'square' : 'rect';
      const canonical = `Hộp ${w}×${h}${cleanT !== null ? '×' + cleanT : ''}`;
      return {
        matchedText: mBox[0],
        canonical,
        sectionType,
        w,
        h,
        t: t !== null ? t : 1.4,
        sigKey: `box:${w}:${h}:${cleanT || ''}`
      };
    }

    return null;
  }

  function normalizeProfileInfo(rawProfile, existingProfiles) {
    const raw = String(rawProfile || '').trim();
    if (!raw) return null;
    const sig = extractProfileSignature(raw);
    if (!sig) {
      return {
        profile: raw.replace(/\s*[xX*]\s*/g, '×'),
        sectionType: 'other',
        w: 30,
        h: 30,
        t: 1.5
      };
    }
    let matchedName = sig.canonical;
    if (Array.isArray(existingProfiles) && existingProfiles.length) {
      const found = existingProfiles.find(ep => {
        const epSig = extractProfileSignature(ep);
        return epSig && epSig.sigKey === sig.sigKey;
      });
      if (found) matchedName = found;
    }
    return {
      profile: matchedName,
      sectionType: sig.sectionType,
      w: sig.w,
      h: sig.h,
      t: sig.t
    };
  }

  function parseSmartCutLine(rawText, opts) {
    const o = opts || {};
    const text = String(rawText || '').trim();
    if (!text) return null;

    let rem = text;
    let profInfo = null;
    const sig = extractProfileSignature(rem);
    if (sig) {
      rem = rem.replace(sig.matchedText, ' ');
      profInfo = normalizeProfileInfo(sig.canonical, o.existingProfiles);
    } else if (o.defaultProfile) {
      profInfo = normalizeProfileInfo(o.defaultProfile, o.existingProfiles);
    }

    // 1. Cut style / angle
    let style = 'thang';
    let cutL = { type: 'flat', angleDeg: 0, face: 'wide' };
    let cutR = { type: 'flat', angleDeg: 0, face: 'wide' };

    const mSaddle = rem.match(/\b(h[àa]m\s*[ếe]ch|saddle|cope)\b/i);
    const mBevel = rem.match(/(?:v[áa]t|vat)\s*(\d+(?:[.,]\d+)?)\s*(?:°|[đd][ộo]|deg)?/i)
      || rem.match(/(\d+(?:[.,]\d+)?)\s*(?:°|[đd][ộo])/i);
    const mKe1 = rem.match(/\b(ke\s*1|ke1|1\s*[đd][ầa]u|1\s*dau)\b/i);
    const mKe2 = rem.match(/\b(ke\s*2|ke2|2\s*[đd][ầa]u|2\s*dau|ke)\b/i);

    if (mSaddle) {
      style = 'saddle';
      cutL = { type: 'saddle', angleDeg: 0, face: 'wide' };
      cutR = { type: 'saddle', angleDeg: 0, face: 'wide' };
      rem = rem.replace(mSaddle[0], ' ');
    } else if (mBevel) {
      const deg = parseFloat(mBevel[1].replace(',', '.'));
      if (deg > 0 && deg < 88 && Math.abs(deg - 90) > 1) {
        const isOneEnd = Boolean(mKe1);
        style = isOneEnd ? 'ke1' : 'ke';
        cutL = { type: isOneEnd ? 'flat' : 'miter', angleDeg: isOneEnd ? 0 : deg, face: 'wide' };
        cutR = { type: 'miter', angleDeg: deg, face: 'wide' };
        rem = rem.replace(mBevel[0], ' ');
        if (mKe1) rem = rem.replace(mKe1[0], ' ');
      }
    } else if (mKe1) {
      style = 'ke1';
      cutR = { type: 'miter', angleDeg: 45, face: 'wide' };
      rem = rem.replace(mKe1[0], ' ');
    } else if (mKe2) {
      style = 'ke';
      cutL = { type: 'miter', angleDeg: 45, face: 'wide' };
      cutR = { type: 'miter', angleDeg: 45, face: 'wide' };
      rem = rem.replace(mKe2[0], ' ');
    } else {
      const mFlat = rem.match(/\b(th[ẳa]ng|thang|90)\b/i);
      if (mFlat) rem = rem.replace(mFlat[0], ' ');
    }

    // 2. Quantity
    let qty = 1;
    const mQty = rem.match(/(?:SL|s[ốo]\s*l[ưư][ợo]ng|so\s*luong)\s*[:=-]?\s*(\d+)/i)
      || rem.match(/(?:^|\s)[xX*]\s*(\d+)\b/)
      || rem.match(/\b(\d+)\s*(?:c[âa]y|cay|chi\s*ti[ếe]t|ct|thanh|[đd]o[ạa]n|c)\b/i);
    if (mQty) {
      qty = Math.max(1, parseInt(mQty[1], 10) || 1);
      rem = rem.replace(mQty[0], ' ');
    }

    // 3. Length
    let length = 0;
    const mLenExplicit = rem.match(/(?:\bL|d[àa]i|dai)\s*[:=-]?\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i)
      || rem.match(/(\d+(?:[.,]\d+)?)\s*mm\b/i);
    if (mLenExplicit) {
      length = parseFloat(mLenExplicit[1].replace(',', '.'));
      rem = rem.replace(mLenExplicit[0], ' ');
    } else {
      const mBareNum = rem.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?=\s|$)/);
      if (mBareNum) {
        length = parseFloat(mBareNum[1].replace(',', '.'));
        rem = rem.replace(mBareNum[0], ' ');
      }
    }

    if (!(length > 0)) return null;

    const cleanName = rem.replace(/[-|,·:;]+/g, ' ').replace(/\s+/g, ' ').trim();
    const finalProf = profInfo ? profInfo.profile : (o.defaultProfile || 'Hộp 30×30×1.8');
    const finalSt = profInfo ? profInfo.sectionType : 'square';
    const w = profInfo ? profInfo.w : 30;
    const h = profInfo ? profInfo.h : 30;
    const t = profInfo ? profInfo.t : 1.5;

    return {
      profile: finalProf,
      sectionType: finalSt,
      st: finalSt,
      w,
      h,
      t,
      length,
      qty,
      style,
      cutL,
      cutR,
      mat: style === 'thang' ? 0 : Math.max(w, h),
      name: cleanName || `${finalProf} L${fmtNumClean(length)}`
    };
  }

  function parseSmartCutBatch(multilineText, opts) {
    const lines = String(multilineText || '').split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const parsed = parseSmartCutLine(line, opts);
      if (parsed) out.push(parsed);
    }
    return out;
  }

  return {
    normalizeProfileInfo,
    parseSmartCutLine,
    parseSmartCutBatch
  };
}));
