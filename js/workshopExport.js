/**
 * ============================================================================
 * WORKSHOP EXPORT & REALISTIC 3D TUBE SVG RENDERER (xepphoi.cloud)
 * Dùng chung 1 bộ dựng SVG kỹ thuật vector sắc nét cho cả Web UI, Close-up Inspector & In A4
 * ============================================================================
 */
(function (global) {
  'use strict';

  var PALETTE = [
    { fill: '#0F766E', light: '#2DD4BF', dark: '#0B4F4A' },
    { fill: '#C2410C', light: '#FB923C', dark: '#7C2D12' },
    { fill: '#1D4ED8', light: '#60A5FA', dark: '#1E3A8A' },
    { fill: '#9333EA', light: '#C084FC', dark: '#581C87' },
    { fill: '#15803D', light: '#4ADE80', dark: '#14532D' },
    { fill: '#B4232C', light: '#F87171', dark: '#7F1D1D' },
    { fill: '#0369A1', light: '#38BDF8', dark: '#0C4A6E' },
    { fill: '#A16207', light: '#FACC15', dark: '#713F12' },
    { fill: '#BE185D', light: '#F472B6', dark: '#831843' },
    { fill: '#4D7C0F', light: '#A3E635', dark: '#365314' }
  ];

  var _printStylesInjected = false;

  function getPalette(idx) {
    return PALETTE[Math.abs(idx || 0) % PALETTE.length];
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (s) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s];
    });
  }

  function toAsciiSafe(str) {
    return String(str || 'XepPhoi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'XepPhoi';
  }

  function numVN(n, dec) {
    if (n == null || isNaN(n)) return '0';
    var num = Number(n);
    if (dec !== undefined && dec !== null) {
      return num.toLocaleString('vi-VN', { maximumFractionDigits: dec, minimumFractionDigits: dec });
    }
    return Number.isInteger(num)
      ? num.toLocaleString('vi-VN')
      : num.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  }

  function formatDateTimeVN(isoOrDate) {
    var d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var yyyy = d.getFullYear();
    var hh = String(d.getHours()).padStart(2, '0');
    var min = String(d.getMinutes()).padStart(2, '0');
    return dd + '/' + mm + '/' + yyyy + ' ' + hh + ':' + min;
  }

  function computeContourForCut(cutObj, viewMode, fallbackMat) {
    var RC = global.RC;
    if (RC && typeof RC.projectProfileContour2D === 'function') {
      var matW = Number(cutObj.w) || Number(cutObj.mat) || Number(fallbackMat) || 40;
      var matH = Number(cutObj.h) || matW;
      return RC.projectProfileContour2D({
        length: cutObj.length,
        profile: cutObj.profile,
        st: cutObj.st,
        w: matW,
        h: matH,
        t: cutObj.t || 1.5,
        lp: cutObj.lp,
        rp: cutObj.rp,
        xStart: cutObj.xStart
      }, viewMode);
    }
    // Minimal rectangular fallback if RC absent
    var x0 = Number(cutObj.xStart) || 0;
    var x1 = Number(cutObj.xEnd) || (x0 + Number(cutObj.length || 100));
    return {
      viewMode: viewMode,
      w: 40,
      h: 40,
      t: 1.5,
      viewHeight: 40,
      polygonPts: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 40 }, { x: x0, y: 40 }],
      leftFront: [{ x: x0, y: 0 }, { x: x0, y: 40 }],
      rightFront: [{ x: x1, y: 0 }, { x: x1, y: 40 }],
      leftBack: [{ x: x0, y: 0 }, { x: x0, y: 40 }],
      rightBack: [{ x: x1, y: 0 }, { x: x1, y: 40 }]
    };
  }

  function buildBarTechnicalSvg(pattern, layout, opts) {
    var o = opts || {};
    var viewMode = o.viewMode === 'top' || o.viewMode === 'both' ? o.viewMode : 'front';
    var partsList = Array.isArray(o.parts) ? o.parts : [];
    var interactive = Boolean(o.interactive);
    var patIdx = o.patternIndex != null ? o.patternIndex : 0;
    var selCutIdx = o.selectedCutIdx != null ? o.selectedCutIdx : -1;

    var stockLen = Math.max(100, Number(pattern.stockLength) || 6000);
    var usableLen = Number(pattern.usableLength) || stockLen;
    var clampTail = Math.max(0, Number(pattern.clampTail) || 0);
    var headTrim = Math.max(0, Number(pattern.headTrim) || 0);
    var wasteLen = Math.max(0, Number(pattern.waste) || 0);
    var pieces = (layout && Array.isArray(layout.pieces)) ? layout.pieces : [];
    var barEnd = layout && layout.end ? Number(layout.end) : headTrim;

    var vbW = 1200;
    var marginL = 26;
    var marginR = 26;
    var drawW = vbW - marginL - marginR;
    var pxPerMm = drawW / stockLen;
    var xToPx = function (mm) { return Math.round((marginL + mm * pxPerMm) * 100) / 100; };

    var isDual = viewMode === 'both';
    var trackH = isDual ? 46 : 58;
    var rulerH = 26;
    var topLeaderH = 28;
    var tracks = isDual
      ? [
          { mode: 'front', label: 'Mặt đứng 0°', y: rulerH + topLeaderH },
          { mode: 'top', label: 'Mặt bằng 90°', y: rulerH + topLeaderH + trackH + 34 }
        ]
      : [
          { mode: viewMode, label: viewMode === 'top' ? 'Mặt bằng 90°' : 'Mặt đứng 0°', y: rulerH + topLeaderH }
        ];

    var lastTrackBottom = tracks[tracks.length - 1].y + trackH;
    var vbH = lastTrackBottom + 44;

    var uid = 'svgb_' + patIdx + '_' + Math.random().toString(36).slice(2, 6);
    var defsHtml = [
      '<defs>',
      '  <pattern id="' + uid + '_hatchHead" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">',
      '    <rect width="6" height="6" fill="#CBD5E1"/>',
      '    <line x1="0" y1="0" x2="0" y2="6" stroke="#64748B" stroke-width="2"/>',
      '  </pattern>',
      '  <pattern id="' + uid + '_hatchOffcut" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">',
      '    <rect width="8" height="8" fill="#FEF3C7"/>',
      '    <line x1="0" y1="0" x2="0" y2="8" stroke="#F59E0B" stroke-width="2.2"/>',
      '  </pattern>',
      '  <pattern id="' + uid + '_hatchChuck" width="8" height="8" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">',
      '    <rect width="8" height="8" fill="#FEE2E2"/>',
      '    <line x1="0" y1="0" x2="0" y2="8" stroke="#DC2626" stroke-width="2.2"/>',
      '  </pattern>'
    ];
    PALETTE.forEach(function (pal, idx) {
      defsHtml.push(
        '  <linearGradient id="' + uid + '_grad' + idx + '" x1="0" y1="0" x2="0" y2="1">',
        '    <stop offset="0%" stop-color="' + pal.dark + '"/>',
        '    <stop offset="22%" stop-color="' + pal.light + '"/>',
        '    <stop offset="52%" stop-color="' + pal.fill + '"/>',
        '    <stop offset="100%" stop-color="' + pal.dark + '"/>',
        '  </linearGradient>'
      );
    });
    defsHtml.push('</defs>');

    // 1. Engineering Ruler (0 .. stockLen mm)
    var rulerHtml = ['<g class="svg-ruler">'];
    rulerHtml.push('<line x1="' + xToPx(0) + '" y1="24" x2="' + xToPx(stockLen) + '" y2="24" stroke="#475569" stroke-width="1.2"/>');
    var minorStep = stockLen <= 3000 ? 100 : 100;
    var majorStep = stockLen <= 3000 ? 500 : 1000;
    for (var mm = 0; mm <= stockLen + 1; mm += minorStep) {
      var curMm = Math.min(mm, stockLen);
      var tx = xToPx(curMm);
      var isMajor = (curMm % majorStep === 0) || curMm === stockLen;
      var isHalf = !isMajor && (curMm % 500 === 0);
      var tickLen = isMajor ? 10 : (isHalf ? 7 : 4);
      rulerHtml.push('<line x1="' + tx + '" y1="' + (24 - tickLen) + '" x2="' + tx + '" y2="24" stroke="' + (isMajor ? '#0F172A' : '#94A3B8') + '" stroke-width="' + (isMajor ? 1.3 : 0.8) + '"/>');
      if (isMajor) {
        rulerHtml.push('<text x="' + tx + '" y="11" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0F172A">' + curMm + '</text>');
      }
    }
    rulerHtml.push('</g>');

    var bodyHtml = [];

    tracks.forEach(function (trk, tIdx) {
      var ty = trk.y;
      var tb = ty + trackH;

      // View track subtitle when dual
      if (isDual) {
        bodyHtml.push('<text x="' + marginL + '" y="' + (ty - 5) + '" font-size="9.5" font-weight="800" fill="#334155">' + escapeHtml(trk.label) + '</text>');
      }

      // Raw bar background + kerf dark slot background
      bodyHtml.push('<rect x="' + xToPx(0) + '" y="' + ty + '" width="' + drawW + '" height="' + trackH + '" rx="2" fill="#1E293B" stroke="#475569" stroke-width="1"/>');

      // Head Trim zone
      if (headTrim > 0) {
        var htW = Math.max(2, headTrim * pxPerMm);
        bodyHtml.push('<rect x="' + xToPx(0) + '" y="' + ty + '" width="' + htW + '" height="' + trackH + '" fill="url(#' + uid + '_hatchHead)" stroke="#475569" stroke-width="0.8"/>');
      }

      // Offcut remnant zone [barEnd .. usableLen]
      if (wasteLen > 1 && barEnd < usableLen) {
        var offX = xToPx(barEnd);
        var offW = Math.max(0, xToPx(usableLen) - offX);
        if (offW > 0.5) {
          bodyHtml.push('<rect x="' + offX + '" y="' + ty + '" width="' + offW + '" height="' + trackH + '" fill="url(#' + uid + '_hatchOffcut)" stroke="#D97706" stroke-width="0.9"/>');
          if (offW > 75 && tIdx === tracks.length - 1) {
            bodyHtml.push('<text x="' + (offX + offW / 2) + '" y="' + (ty + trackH / 2 + 4) + '" text-anchor="middle" font-size="10" font-weight="800" fill="#92400E">Đề-xê dư: ' + numVN(wasteLen) + ' mm</text>');
          }
        }
      }

      // Chuck Dead Zone [usableLen .. stockLen]
      if (clampTail > 0) {
        var chkX = xToPx(usableLen);
        var chkW = Math.max(2, xToPx(stockLen) - chkX);
        bodyHtml.push('<rect x="' + chkX + '" y="' + ty + '" width="' + chkW + '" height="' + trackH + '" fill="url(#' + uid + '_hatchChuck)" stroke="#DC2626" stroke-width="1"/>');
      }

      // Pieces projected polygons + labels / leader callouts
      var leaderSlot = 0;
      pieces.forEach(function (g, pIdx) {
        var cutObj = g.c || {};
        var origIdx = partsList.findIndex(function (pt) { return pt && pt.id === cutObj.label; });
        var palIdx = (origIdx >= 0 ? origIdx : pIdx) % PALETTE.length;
        var partRef = origIdx >= 0 ? partsList[origIdx] : null;
        var partLabel = (partRef && partRef.name) ? partRef.name : (cutObj.label || ('CT#' + (pIdx + 1)));

        var x0 = g.xStart != null ? g.xStart : Math.min(g.xb0 || 0, g.xt0 || 0);
        var lenVal = Number(cutObj.length) || 100;
        var x1 = g.xEnd != null ? g.xEnd : (x0 + lenVal);

        var contour = (cutObj.is3DMode !== false && (cutObj.lp || cutObj.rp || cutObj.st))
          ? computeContourForCut(Object.assign({}, cutObj, { xStart: x0, profile: pattern.profile }), trk.mode, g.w)
          : null;

        var ptsStr = '';
        var wallOffsetPx = 3;
        var backLinesHtml = '';
        if (contour && contour.polygonPts && contour.polygonPts.length) {
          ptsStr = contour.polygonPts.map(function (pt) {
            var px = xToPx(pt.x);
            var py = Math.round((ty + (pt.y / Math.max(1, contour.viewHeight)) * trackH) * 100) / 100;
            return px + ',' + py;
          }).join(' ');
          wallOffsetPx = Math.max(2.2, Math.min(6, ((contour.t || 1.5) / Math.max(10, contour.viewHeight)) * trackH));

          // Hidden/back bevel edge dashed line if asymmetric
          var checkEdgeDiff = function (frontArr, backArr) {
            if (!frontArr || !backArr || frontArr.length !== backArr.length) return '';
            var hasDiff = false;
            var dPath = backArr.map(function (pt, k) {
              if (Math.abs(pt.x - frontArr[k].x) > 0.35) hasDiff = true;
              var px = xToPx(pt.x);
              var py = Math.round((ty + (pt.y / Math.max(1, contour.viewHeight)) * trackH) * 100) / 100;
              return (k === 0 ? 'M' : 'L') + px + ' ' + py;
            }).join(' ');
            return hasDiff ? '<path d="' + dPath + '" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1" stroke-dasharray="3 2"/>' : '';
          };
          backLinesHtml += checkEdgeDiff(contour.leftFront, contour.leftBack);
          backLinesHtml += checkEdgeDiff(contour.rightFront, contour.rightBack);
        } else {
          // Legacy miter polygon
          var pxb0 = xToPx(g.xb0 != null ? g.xb0 : x0);
          var pxt0 = xToPx(g.xt0 != null ? g.xt0 : x0);
          var pxb1 = xToPx(g.xb1 != null ? g.xb1 : x1);
          var pxt1 = xToPx(g.xt1 != null ? g.xt1 : x1);
          ptsStr = pxt0 + ',' + ty + ' ' + pxt1 + ',' + ty + ' ' + pxb1 + ',' + tb + ' ' + pxb0 + ',' + tb;
        }

        var cxPx = (xToPx(x0) + xToPx(x1)) / 2;
        var spanPx = xToPx(x1) - xToPx(x0);
        var rotDeg = (cutObj.rotStep || 0) * 10;
        var oriTag = (cutObj.flip ? '⇄' : '') + (rotDeg > 0 ? (' ↻' + rotDeg + '°') : '');
        var isSel = interactive && selCutIdx === pIdx;

        bodyHtml.push('<g class="' + (interactive ? 'svg-piece-group' : '') + (isSel ? ' is-selected' : '') + '"' + (interactive ? (' data-pat-idx="' + patIdx + '" data-cut-idx="' + pIdx + '"') : '') + '>');
        bodyHtml.push('  <polygon class="piece-body" points="' + ptsStr + '" fill="url(#' + uid + '_grad' + palIdx + ')" stroke="#0F172A" stroke-width="1.2"/>');
        // Wall thickness simulation lines
        bodyHtml.push('  <line x1="' + (xToPx(x0) + 4) + '" y1="' + (ty + wallOffsetPx) + '" x2="' + (xToPx(x1) - 4) + '" y2="' + (ty + wallOffsetPx) + '" stroke="rgba(255,255,255,0.38)" stroke-width="0.8"/>');
        bodyHtml.push('  <line x1="' + (xToPx(x0) + 4) + '" y1="' + (tb - wallOffsetPx) + '" x2="' + (xToPx(x1) - 4) + '" y2="' + (tb - wallOffsetPx) + '" stroke="rgba(15,23,42,0.35)" stroke-width="0.8"/>');
        if (backLinesHtml) bodyHtml.push('  ' + backLinesHtml);

        // Zero-overlap label placement
        if (tIdx === 0) {
          var dimTxt = numVN(lenVal) + (oriTag ? (' ' + oriTag.trim()) : '');
          if (spanPx >= 76) {
            var maxChars = Math.max(4, Math.floor((spanPx - 12) / 6));
            var shortName = partLabel.length > maxChars ? (partLabel.slice(0, maxChars - 1) + '…') : partLabel;
            bodyHtml.push('  <text x="' + cxPx + '" y="' + (ty + trackH * 0.44) + '" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFFFFF" style="paint-order:stroke;stroke:#0F172A;stroke-width:2px;">' + escapeHtml(dimTxt) + '</text>');
            if (spanPx >= 112 && shortName) {
              bodyHtml.push('  <text x="' + cxPx + '" y="' + (ty + trackH * 0.76) + '" text-anchor="middle" font-size="8.5" font-weight="600" fill="#F1F5F9" style="paint-order:stroke;stroke:#0F172A;stroke-width:1.6px;">' + escapeHtml(shortName) + '</text>');
            }
          } else {
            // Leader callout above tube so adjacent small cuts never overlap
            var callY = (leaderSlot % 2 === 0) ? (ty - 14) : (ty - 4);
            var anchor = cxPx > vbW * 0.85 ? 'end' : (cxPx < vbW * 0.15 ? 'start' : 'middle');
            bodyHtml.push('  <circle cx="' + cxPx + '" cy="' + (ty + 4) + '" r="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.8"/>');
            bodyHtml.push('  <line x1="' + cxPx + '" y1="' + (ty + 2) + '" x2="' + cxPx + '" y2="' + (callY + 2) + '" stroke="#0F766E" stroke-width="0.9"/>');
            bodyHtml.push('  <text x="' + cxPx + '" y="' + (callY - 1) + '" text-anchor="' + anchor + '" font-size="8.5" font-weight="800" fill="#0B3B38">' + escapeHtml(numVN(lenVal) + (oriTag ? ' ' + oriTag.trim() : '')) + '</text>');
            leaderSlot++;
          }
        }
        bodyHtml.push('</g>');

        // Common-line glow + Interlock saving badge between piece i-1 and i
        if (pIdx > 0) {
          var prevG = pieces[pIdx - 1];
          var jointMidX = (xToPx(prevG.xEnd != null ? prevG.xEnd : x0) + xToPx(x0)) / 2;
          var prevSpanPx = xToPx(prevG.xEnd != null ? prevG.xEnd : x0) - xToPx(prevG.xStart != null ? prevG.xStart : 0);
          var isDenseJoint = (pieces.length > 10) || (spanPx < 45) || (prevSpanPx < 45);
          var denseCls = isDenseJoint ? ' class="svg-joint-label svg-joint-dense"' : ' class="svg-joint-label"';

          if (cutObj.isCommonLinePrev) {
            bodyHtml.push('<line x1="' + jointMidX + '" y1="' + (ty - 2) + '" x2="' + jointMidX + '" y2="' + (tb + 2) + '" stroke="#06B6D4" stroke-width="2.2" stroke-dasharray="3 2"/>');
            if (tIdx === tracks.length - 1) {
              bodyHtml.push('<text' + denseCls + ' x="' + jointMidX + '" y="' + (tb + 13) + '" text-anchor="middle" font-size="8.2" font-weight="800" fill="#0891B2">✂️ Chung đường</text>');
            }
          }
          if ((cutObj.overlapPrevMm || 0) > 0.8 && tIdx === tracks.length - 1) {
            var yOv = cutObj.isCommonLinePrev ? (tb + 25) : (tb + 13);
            bodyHtml.push('<text' + denseCls + ' x="' + jointMidX + '" y="' + yOv + '" text-anchor="middle" font-size="8.5" font-weight="800" fill="#15803D">⇄ -' + numVN(cutObj.overlapPrevMm, 1) + 'mm</text>');
          }
        }
      });

      // Bottom annotations on last track: Offcut + Chuck Dead Zone
      if (tIdx === tracks.length - 1) {
        if (clampTail > 0) {
          var chkStart = xToPx(usableLen);
          var chkMid = (chkStart + xToPx(stockLen)) / 2;
          var chkAnchor = chkMid > vbW - 70 ? 'end' : 'middle';
          var chkTxtX = chkAnchor === 'end' ? (vbW - 10) : chkMid;
          bodyHtml.push('<text x="' + chkTxtX + '" y="' + (tb + 15) + '" text-anchor="' + chkAnchor + '" font-size="9" font-weight="800" fill="#B91C1C">🔒 Vùng kẹp chấu (' + numVN(clampTail) + 'mm)</text>');
        }
        if (headTrim > 0) {
          bodyHtml.push('<text x="' + marginL + '" y="' + (tb + 15) + '" text-anchor="start" font-size="8.5" font-weight="700" fill="#475569">Đầu -' + numVN(headTrim) + 'mm</text>');
        }
        if (wasteLen > 1 && barEnd < usableLen && (xToPx(usableLen) - xToPx(barEnd)) <= 75) {
          bodyHtml.push('<text x="' + ((xToPx(barEnd) + xToPx(usableLen)) / 2) + '" y="' + (tb + 28) + '" text-anchor="middle" font-size="8.5" font-weight="800" fill="#B45309">Dư ' + numVN(wasteLen) + 'mm</text>');
        }
      }
    });

    return [
      '<svg viewBox="0 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">',
      defsHtml.join('\n'),
      rulerHtml.join('\n'),
      bodyHtml.join('\n'),
      '</svg>'
    ].join('\n');
  }

  function buildCloseUpInspectorSvg(pieceLayout, prevPieceLayout, nextPieceLayout, viewMode, profileName, partIdx) {
    var cut = pieceLayout.c || {};
    var L = Number(cut.length) || 100;
    var w = Number(cut.w) || Number(pieceLayout.w) || 40;
    var h = Number(cut.h) || w;
    var dimsH = viewMode === 'top' ? h : w;
    var dispL = Math.min(L, Math.max(180, dimsH * 4.5)); // giữ tỷ lệ gần 1:1 đầu vát, nén phần thân giữa nếu quá dài
    var pal = getPalette(partIdx);
    var contour = computeContourForCut(Object.assign({}, cut, { xStart: 0, length: dispL, profile: profileName }), viewMode === 'top' ? 'top' : 'front', w);

    var padX = 70;
    var padY = 26;
    var scaleY = 82 / Math.max(10, contour.viewHeight);
    var drawW = dispL * scaleY;
    var vbW = Math.max(380, drawW + padX * 2);
    var vbH = 140;

    var pts = contour.polygonPts.map(function (pt) {
      return Math.round((padX + pt.x * scaleY) * 100) / 100 + ',' + Math.round((padY + pt.y * scaleY) * 100) / 100;
    }).join(' ');

    var rotDeg = (cut.rotStep || 0) * 10;
    return [
      '<svg viewBox="0 0 ' + vbW + ' ' + vbH + '" style="width:100%;height:auto;max-height:175px;" xmlns="http://www.w3.org/2000/svg">',
      '  <defs>',
      '    <linearGradient id="inspGrad" x1="0" y1="0" x2="0" y2="1">',
      '      <stop offset="0%" stop-color="' + pal.dark + '"/>',
      '      <stop offset="28%" stop-color="' + pal.light + '"/>',
      '      <stop offset="100%" stop-color="' + pal.dark + '"/>',
      '    </linearGradient>',
      '  </defs>',
      '  <rect x="0" y="0" width="' + vbW + '" height="' + vbH + '" rx="6" fill="#F8FAFC"/>',
      (prevPieceLayout ? '<text x="' + (padX - 6) + '" y="16" text-anchor="end" font-size="9.5" font-weight="700" fill="#15803D">← Lồng trước: ' + numVN(cut.overlapPrevMm || 0, 1) + 'mm</text>' : ''),
      (nextPieceLayout ? '<text x="' + (padX + drawW + 6) + '" y="16" text-anchor="start" font-size="9.5" font-weight="700" fill="#0369A1">Sau lồng: ' + numVN(nextPieceLayout.c.overlapPrevMm || 0, 1) + 'mm →</text>' : ''),
      '  <polygon points="' + pts + '" fill="url(#inspGrad)" stroke="#0F172A" stroke-width="1.6"/>',
      '  <line x1="' + padX + '" y1="' + (padY + 90) + '" x2="' + (padX + drawW) + '" y2="' + (padY + 90) + '" stroke="#0F172A" stroke-width="1"/>',
      '  <text x="' + (padX + drawW / 2) + '" y="' + (padY + 104) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#0F172A">L_max = ' + numVN(L) + ' mm · Xoay ' + rotDeg + '°' + (cut.flip ? ' · Đảo đầu ⇄' : '') + '</text>',
      '</svg>'
    ].join('\n');
  }

  function computeNestingBomSummary(opts) {
    var o = opts || {};
    var res = o.result || null;
    if (!res || !Array.isArray(res.bars) || !res.bars.length) {
      return {
        isValid: false,
        items: [],
        kpis: {
          totalBars: 0, totalNewBars: 0, totalExistingBars: 0, totalPiecesCut: 0,
          efficiency: 0, wastePct: 0, wasteM: 0, savingMm: 0, barsSaved: 0
        }
      };
    }

    var profiles = (res.summaryByProfile && res.summaryByProfile.length)
      ? res.summaryByProfile.map(function (s) { return s.profile; })
      : ['Chung'];
    var usedStocks = (res.byStockType || []).filter(function (s) { return (s.usedQty || 0) > 0; });
    var items = [];

    profiles.forEach(function (prof) {
      var profStocks = usedStocks.filter(function (s) { return (s.profile || 'Chung') === prof; });
      profStocks.forEach(function (st) {
        var used = Number(st.usedQty) || 0;
        var len = Number(st.length) || 0;
        var isNew = st.availableQty === null;
        items.push({
          profile: prof,
          label: st.label || (isNew ? ('Cây nguyên ' + numVN(len)) : ('Phôi sẵn ' + numVN(len))),
          length: len,
          usedQty: used,
          totalMeters: (len * used) / 1000,
          isNewPurchase: isNew,
          sourceText: isNew ? 'Cây nguyên dài chuẩn' : ('Phôi sẵn có (tối đa ' + numVN(st.availableQty) + ' cây)'),
          sourceColor: isNew ? '#0F766E' : '#0369A1'
        });
      });
    });

    var u = res.usageStats || {};
    var eff = u.totalNominalLength > 0 ? (u.totalCutLength / u.totalNominalLength * 100) : 0;
    var barsSaved = res.compare ? Math.max(0, res.compare.bars - res.bars.length) : 0;

    return {
      isValid: true,
      items: items,
      kpis: {
        totalBars: res.bars.length,
        totalNewBars: Number(res.totalNewBars) || 0,
        totalExistingBars: Number(res.totalExistingUsed) || 0,
        totalPiecesCut: Number(res.totalPiecesCut) || 0,
        efficiency: eff,
        wastePct: Math.max(0, 100 - eff),
        wasteM: (u.totalWasteLength || 0) / 1000,
        wasteMm: Number(u.totalWasteLength) || 0,
        savingMm: Number(u.totalInterlockSaving) || 0,
        barsSaved: barsSaved
      }
    };
  }

  function normalizeExportContext(opts) {
    var o = opts || {};
    var rawProj = o.project || {};
    return {
      projectName: rawProj.name || o.projectName || 'Bản vẽ xếp phôi Laser 3D',
      notes: rawProj.notes != null ? rawProj.notes : (o.notes || ''),
      kerf: o.kerf != null ? Number(o.kerf) : (rawProj.kerf != null ? Number(rawProj.kerf) : 2),
      clamp: o.clamp != null ? Number(o.clamp) : (rawProj.clamp != null ? Number(rawProj.clamp) : 120),
      headTrim: o.headTrim != null ? Number(o.headTrim) : (rawProj.headTrim != null ? Number(rawProj.headTrim) : 5),
      commonLine: o.commonLine != null ? Boolean(o.commonLine) : Boolean(rawProj.commonLine),
      commonKerf: o.commonKerf != null ? Number(o.commonKerf) : (rawProj.commonKerf != null ? Number(rawProj.commonKerf) : 0.2),
      interlock: o.interlock != null ? Boolean(o.interlock) : (rawProj.interlock != null ? Boolean(rawProj.interlock) : true),
      parts: Array.isArray(o.parts) ? o.parts : (Array.isArray(rawProj.parts) ? rawProj.parts : []),
      viewMode: o.viewMode || 'front',
      result: o.result || null
    };
  }

  function injectPrintStyles() {
    if (_printStylesInjected || typeof document === 'undefined' || !document.head) return;
    _printStylesInjected = true;
    var style = document.createElement('style');
    style.id = 'a4PrintSheetStyles';
    style.textContent = [
      '@page { size: A4 portrait; margin: 9mm 10mm; }',
      '#a4PrintSheetRoot { display: none; }',
      '@media print {',
      '  body.printing-a4-sheet { margin: 0 !important; padding: 0 !important; background: #FFFFFF !important; }',
      '  body.printing-a4-sheet > *:not(#a4PrintSheetRoot) { display: none !important; }',
      '  body.printing-a4-sheet #a4PrintSheetRoot {',
      '    display: block !important; width: 100% !important; color: #0F172A !important;',
      '    font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif !important;',
      '    font-size: 10.5px !important; line-height: 1.38 !important;',
      '    font-variant-numeric: tabular-nums;',
      '    -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;',
      '  }',
      '  .a4-header { border: 1.5px solid #0B3B38; border-radius: 6px; padding: 9px 11px; margin-bottom: 8px; background: #F8FAFC !important; break-inside: avoid; }',
      '  .a4-brand-row { display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #CBD5E1; padding-bottom: 5px; margin-bottom: 6px; }',
      '  .a4-brand-row img { height: 32px; object-fit: contain; }',
      '  .a4-title { font-size: 14.5px; font-weight: 800; color: #0B3B38; margin: 0; }',
      '  .a4-subtitle { font-size: 10px; font-weight: 700; color: #0F766E; }',
      '  .a4-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; font-size: 10px; }',
      '  .a4-kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 9px; break-inside: avoid; }',
      '  .a4-kpi-cell { border: 1px solid #CBD5E1; border-radius: 5px; padding: 5px 6px; background: #FFFFFF; text-align: center; }',
      '  .a4-kpi-cell strong { display: block; font-size: 13px; font-weight: 800; color: #0B3B38; }',
      '  .a4-kpi-cell span { font-size: 9px; color: #475569; font-weight: 600; }',
      '  .a4-sec-title { font-size: 11.5px; font-weight: 800; color: #0B3B38; text-transform: uppercase; margin: 9px 0 5px; border-left: 4px solid #0F766E; padding-left: 6px; }',
      '  .a4-bom-table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 8px; }',
      '  .a4-bom-table th { background: #E2E8F0 !important; color: #0F172A; font-weight: 700; padding: 4px 6px; border: 1px solid #94A3B8; text-align: left; }',
      '  .a4-bom-table td { padding: 3.5px 6px; border: 1px solid #CBD5E1; }',
      '  .a4-bom-table th.r, .a4-bom-table td.r { text-align: right; }',
      '  .a4-prof-head { background: #CCFBF1 !important; color: #0B3B38; font-weight: 800; font-size: 11px; padding: 4px 8px; border: 1px solid #5EEAD4; border-radius: 4px; margin: 7px 0 5px; display: flex; justify-content: space-between; }',
      '  .a4-pattern-card { border: 1px solid #94A3B8; border-radius: 5px; padding: 7px 8px; margin-bottom: 8px; background: #FFFFFF; break-inside: avoid; page-break-inside: avoid; }',
      '  .a4-pat-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; flex-wrap: wrap; }',
      '  .a4-pat-badge { display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; background: #0B3B38 !important; color: #FFFFFF !important; font-weight: 800; font-size: 11px; padding: 2px 7px; }',
      '  .a4-svg-box svg { display: block; width: 100%; height: auto; }',
      '  .a4-cut-seq-table { width: 100%; border-collapse: collapse; font-size: 9px; margin-top: 5px; }',
      '  .a4-cut-seq-table th { background: #F1F5F9 !important; padding: 3px 5px; border: 1px solid #CBD5E1; text-align: left; font-weight: 700; }',
      '  .a4-cut-seq-table td { padding: 2.5px 5px; border: 1px solid #E2E8F0; }',
      '  .a4-sign-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-top: 14px; border-top: 1.5px dashed #94A3B8; padding-top: 9px; break-inside: avoid; }',
      '  .a4-sign-col { text-align: center; font-size: 10px; }',
      '  .a4-sign-title { font-weight: 800; color: #0B3B38; text-transform: uppercase; }',
      '  .a4-sign-sub { font-size: 9px; color: #64748B; font-style: italic; margin-bottom: 36px; }',
      '  .a4-sign-line { border-top: 1px dotted #94A3B8; width: 65%; margin: 0 auto; padding-top: 2px; font-size: 9px; color: #64748B; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function buildA4SheetHtml(opts) {
    var ctx = normalizeExportContext(opts);
    var res = ctx.result;
    if (!res || !Array.isArray(res.bars) || !res.bars.length) {
      return '<div style="padding:20px;text-align:center;">Chưa có kết quả xếp phôi để in phiếu A4.</div>';
    }

    var cmp = computeNestingBomSummary({ result: res });
    var exportedAtStr = formatDateTimeVN(new Date());

    var headerHtml = [
      '<div class="a4-header">',
      '  <div class="a4-brand-row">',
      '    <img src="/logo_an_binh.jpg" onerror="this.style.display=\'none\'" alt="An Bình">',
      '    <div>',
      '      <h1 class="a4-title">PHIẾU LỆNH CẮT LASER ỐNG 3D — CƠ KHÍ AN BÌNH</h1>',
      '      <div class="a4-subtitle">xepphoi.cloud · Ghép lồng biên dạng 3D &amp; Bảng tọa độ cắt máy CNC</div>',
      '    </div>',
      '  </div>',
      '  <div class="a4-meta-grid">',
      '    <div><b>Bản vẽ / Đơn hàng:</b> ' + escapeHtml(ctx.projectName) + '</div>',
      '    <div><b>Thời gian in phiếu:</b> ' + escapeHtml(exportedAtStr) + '</div>',
      '    <div style="grid-column:1/-1;"><b>Thông số máy:</b> Đầu cắt ' + numVN(ctx.headTrim) + 'mm · Kẹp chấu ' + numVN(ctx.clamp) + 'mm · Tách chi tiết ' + numVN(ctx.kerf) + 'mm · Lồng 3D: ' + (ctx.interlock ? 'BẬT' : 'TẮT') + (ctx.commonLine ? ' · Chung đường ' + numVN(ctx.commonKerf) + 'mm' : '') + '</div>',
      (ctx.notes ? '    <div style="grid-column:1/-1;"><b>Ghi chú:</b> ' + escapeHtml(ctx.notes) + '</div>' : ''),
      '  </div>',
      '</div>'
    ].join('');

    var kpiHtml = [
      '<div class="a4-kpi-row">',
      '  <div class="a4-kpi-cell"><strong>' + numVN(cmp.kpis.totalBars) + ' cây</strong><span>Tổng số cây cần cắt (' + numVN(cmp.kpis.totalPiecesCut) + ' thanh)</span></div>',
      '  <div class="a4-kpi-cell"><strong>' + numVN(cmp.kpis.efficiency, 1) + '%</strong><span>Hiệu suất tận dụng (hao ' + numVN(cmp.kpis.wastePct, 1) + '%)</span></div>',
      '  <div class="a4-kpi-cell"><strong>' + numVN(cmp.kpis.wasteMm, 0) + ' mm</strong><span>Tổng đề-xê / phế liệu (' + numVN(cmp.kpis.wasteM, 2) + ' m)</span></div>',
      '  <div class="a4-kpi-cell" style="border-color:#0F766E;background:#F0FDFA;"><strong style="color:#0F766E;">+' + numVN(cmp.kpis.savingMm, 1) + ' mm</strong><span>Tiết kiệm lồng 3D' + (cmp.kpis.barsSaved > 0 ? ' (-' + cmp.kpis.barsSaved + ' cây)' : '') + '</span></div>',
      '</div>'
    ].join('');

    var bomRowsHtml = cmp.items.map(function (it, idx) {
      return '<tr>' +
        '<td style="text-align:center;">' + (idx + 1) + '</td>' +
        '<td><b>' + escapeHtml(it.profile || 'Chung') + '</b></td>' +
        '<td>' + escapeHtml(it.label || '') + '</td>' +
        '<td class="r">' + numVN(it.length) + '</td>' +
        '<td class="r"><b>' + numVN(it.usedQty) + '</b></td>' +
        '<td class="r">' + numVN(it.totalMeters, 2) + ' m</td>' +
      '</tr>';
    }).join('');

    var bomTableHtml = [
      '<div class="a4-sec-title">1. Bảng Tổng Hợp Cây Phôi Cần Dùng</div>',
      '<table class="a4-bom-table">',
      '  <thead><tr><th style="width:30px;text-align:center;">STT</th><th style="width:140px;">Quy cách ống/hộp</th><th>Loại cây phôi</th><th class="r" style="width:72px;">Dài (mm)</th><th class="r" style="width:68px;">Số cây</th><th class="r" style="width:82px;">Tổng dài</th></tr></thead>',
      '  <tbody>' + bomRowsHtml + '</tbody>',
      '</table>'
    ].join('');

    var profiles = (res.summaryByProfile && res.summaryByProfile.length)
      ? res.summaryByProfile.map(function (s) { return s.profile; })
      : ['Chung'];
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    var patternsSectionHtml = '<div class="a4-sec-title">2. Sơ Đồ Cắt Vector &amp; Bảng Thứ Tự Cắt Từng Cây</div>';
    var patCounter = 0;

    profiles.forEach(function (prof) {
      var pats = (res.patterns || []).filter(function (p) { return (p.profile || 'Chung') === prof; });
      if (!pats.length) return;
      var profTotalBars = pats.reduce(function (a, b) { return a + (b.count || 0); }, 0);
      patternsSectionHtml += '<div class="a4-prof-head"><span>📦 ' + escapeHtml(prof) + '</span><span>Tổng: ' + numVN(profTotalBars) + ' cây</span></div>';

      pats.forEach(function (p, idx) {
        var letter = alphabet[idx % alphabet.length];
        var layout = (global.RC && typeof global.RC.layoutBar === 'function')
          ? global.RC.layoutBar(p, res.kerf || 0, res.gap || 0, 40)
          : { pieces: [], end: 0 };

        var barSvgHtml = buildBarTechnicalSvg(p, layout, {
          viewMode: ctx.viewMode === 'both' ? 'front' : ctx.viewMode,
          parts: ctx.parts,
          interactive: false,
          patternIndex: patCounter++
        });

        var seqRows = (layout.pieces || []).map(function (g, ci) {
          var c = g.c || {};
          var partObj = ctx.parts.find(function (pt) { return pt && pt.id === c.label; });
          var nameTxt = (partObj && partObj.name) ? partObj.name : (c.label || ('CT#' + (ci + 1)));
          var x0 = g.xStart != null ? g.xStart : Math.min(g.xb0 || 0, g.xt0 || 0);
          var x1 = g.xEnd != null ? g.xEnd : (x0 + (c.length || 0));
          var rotDeg = (c.rotStep || 0) * 10;
          var oriTxt = (c.flip ? 'Đảo 180°' : 'Thuận') + ' / Xoay ' + rotDeg + '°';
          var noteParts = [];
          if ((c.overlapPrevMm || 0) > 0.2) noteParts.push('Lồng -' + numVN(c.overlapPrevMm, 1) + 'mm');
          if (c.isCommonLinePrev) noteParts.push('✂️ Chung đường');

          return '<tr>' +
            '<td style="text-align:center;">' + (ci + 1) + '</td>' +
            '<td><b>' + escapeHtml(nameTxt) + '</b></td>' +
            '<td style="text-align:right;font-weight:700;">' + numVN(c.length) + '</td>' +
            '<td style="text-align:right;">' + numVN(x0, 1) + ' → ' + numVN(x1, 1) + '</td>' +
            '<td>' + oriTxt + '</td>' +
            '<td>' + (noteParts.join(' · ') || 'Cắt tách') + '</td>' +
          '</tr>';
        }).join('');

        patternsSectionHtml += [
          '<div class="a4-pattern-card">',
          '  <div class="a4-pat-top">',
          '    <div><span class="a4-pat-badge">Mẫu ' + letter + ' × ' + p.count + ' CÂY</span> <b style="margin-left:6px;">' + escapeHtml(p.stockLabel || ('Cây ' + numVN(p.stockLength))) + ' (' + numVN(p.stockLength) + 'mm)</b> · Dư: <b>' + numVN(Math.max(0, p.waste), 1) + 'mm</b> · Lồng 3D: <b style="color:#0F766E;">+' + numVN(p.interlockSaving || 0, 1) + 'mm</b></div>',
          '    <div style="font-size:9.5px;font-weight:700;">☐ Đã cắt: _____ / ' + p.count + ' cây</div>',
          '  </div>',
          '  <div class="a4-svg-box">' + barSvgHtml + '</div>',
          '  <table class="a4-cut-seq-table">',
          '    <thead><tr><th style="width:26px;text-align:center;">STT</th><th>Tên chi tiết</th><th style="text-align:right;width:62px;">L_max</th><th style="text-align:right;width:105px;">Tọa độ (mm)</th><th style="width:110px;">Xoay / Đảo đầu</th><th>Ghi chú lồng / Chung đường</th></tr></thead>',
          '    <tbody>' + seqRows + '</tbody>',
          '  </table>',
          '</div>'
        ].join('');
      });
    });

    var signHtml = [
      '<div class="a4-sign-grid">',
      '  <div class="a4-sign-col"><div class="a4-sign-title">Kỹ Thuật Lập Lệnh</div><div class="a4-sign-sub">(Kiểm tra quy cách &amp; sơ đồ 3D)</div><div class="a4-sign-line">Ký &amp; ghi rõ họ tên</div></div>',
      '  <div class="a4-sign-col"><div class="a4-sign-title">Thợ Vận Hành Máy Laser</div><div class="a4-sign-sub">(Xác nhận cắt đủ &amp; đúng tọa độ)</div><div class="a4-sign-line">Ký &amp; ghi rõ họ tên</div></div>',
      '</div>'
    ].join('');

    return headerHtml + kpiHtml + bomTableHtml + patternsSectionHtml + signHtml;
  }

  function printProductionSheet(opts) {
    if (typeof document === 'undefined' || !document.body) return false;
    var ctx = normalizeExportContext(opts);
    if (!ctx.result || !Array.isArray(ctx.result.bars) || !ctx.result.bars.length) return false;

    injectPrintStyles();
    var root = document.getElementById('a4PrintSheetRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'a4PrintSheetRoot';
      document.body.appendChild(root);
    }
    root.innerHTML = buildA4SheetHtml(opts);

    document.body.classList.add('printing-a4-sheet');
    var cleaned = false;
    var cleanup = function () {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('printing-a4-sheet');
      if (typeof global.removeEventListener === 'function') global.removeEventListener('afterprint', cleanup);
    };
    if (typeof global.addEventListener === 'function') global.addEventListener('afterprint', cleanup);
    setTimeout(cleanup, 15000);
    if (typeof global.print === 'function') global.print();
    return true;
  }

  function buildExcelSheetsData(opts) {
    var ctx = normalizeExportContext(opts);
    var res = ctx.result;
    if (!res || !Array.isArray(res.bars) || !res.bars.length) {
      throw new Error('Chưa có dữ liệu tối ưu xếp phôi để xuất Excel!');
    }

    var cmp = computeNestingBomSummary({ result: res });
    var u = res.usageStats || {};
    var eff = Math.round(cmp.kpis.efficiency * 10) / 10;
    var wastePct = Math.round(cmp.kpis.wastePct * 10) / 10;

    var sheet1Rows = [
      ['BẢNG TỔNG HỢP XẾP PHÔI LASER ỐNG 3D — xepphoi.cloud'],
      ['Bản vẽ / Đơn hàng:', ctx.projectName, '', 'Ngày xuất:', formatDateTimeVN(new Date())],
      ['Thông số máy:', 'Tách ' + ctx.kerf + 'mm | Kẹp chấu ' + ctx.clamp + 'mm | Đầu ' + ctx.headTrim + 'mm | Lồng 3D: ' + (ctx.interlock ? 'Bật' : 'Tắt') + (ctx.commonLine ? ' | Chung đường ' + ctx.commonKerf + 'mm' : ''), '', 'Ghi chú:', ctx.notes || '—'],
      [],
      ['STT', 'Quy cách thép', 'Loại cây phôi', 'Chiều dài cây (mm)', 'Số cây cần dùng', 'Tổng chiều dài (m)', 'Ghi chú']
    ];

    var sumMeters = 0;
    cmp.items.forEach(function (it, idx) {
      sumMeters += it.totalMeters;
      sheet1Rows.push([
        idx + 1, it.profile || 'Chung', it.label || '', Number(it.length) || 0,
        Number(it.usedQty) || 0, Math.round(it.totalMeters * 100) / 100, it.sourceText
      ]);
    });

    sheet1Rows.push([]);
    sheet1Rows.push(['TỔNG CỘNG', '', '', '', cmp.kpis.totalBars, Math.round(sumMeters * 100) / 100, 'Tiết kiệm lồng 3D: ' + cmp.kpis.savingMm + ' mm (-' + cmp.kpis.barsSaved + ' cây)']);
    sheet1Rows.push(['HIỆU SUẤT TẬN DỤNG (%)', eff, 'Hao hụt (%):', wastePct, 'Tổng chi tiết:', cmp.kpis.totalPiecesCut, 'Đề-xê dư (mm): ' + Math.round(cmp.kpis.wasteMm)]);

    var sheet2Rows = [
      ['THỨ TỰ CẮT CHI TIẾT TỪNG CÂY — ' + ctx.projectName],
      ['Mẫu', 'SL cây giống nhau', 'Quy cách', 'STT trên cây', 'Tên chi tiết', 'L_max (mm)', 'Tọa độ bắt đầu (mm)', 'Tọa độ kết thúc (mm)', 'Xoay trục (độ)', 'Đảo đầu', 'Lồng 3D (mm)', 'Chung đường', 'Phôi dư cuối cây (mm)']
    ];

    var profiles = (res.summaryByProfile && res.summaryByProfile.length)
      ? res.summaryByProfile.map(function (s) { return s.profile; })
      : ['Chung'];
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    profiles.forEach(function (prof) {
      var pats = (res.patterns || []).filter(function (p) { return (p.profile || 'Chung') === prof; });
      pats.forEach(function (p, idx) {
        var letter = alphabet[idx % alphabet.length];
        var layout = (global.RC && typeof global.RC.layoutBar === 'function')
          ? global.RC.layoutBar(p, res.kerf || 0, res.gap || 0, 40)
          : { pieces: [] };
        (layout.pieces || []).forEach(function (g, ci) {
          var c = g.c || {};
          var partObj = ctx.parts.find(function (pt) { return pt && pt.id === c.label; });
          var nameTxt = (partObj && partObj.name) ? partObj.name : (c.label || ('CT#' + (ci + 1)));
          var x0 = g.xStart != null ? g.xStart : Math.min(g.xb0 || 0, g.xt0 || 0);
          var x1 = g.xEnd != null ? g.xEnd : (x0 + (c.length || 0));
          sheet2Rows.push([
            'Mẫu ' + letter,
            Number(p.count) || 1,
            prof,
            ci + 1,
            nameTxt,
            Number(c.length) || 0,
            Math.round(x0 * 100) / 100,
            Math.round(x1 * 100) / 100,
            (c.rotStep || 0) * 10,
            c.flip ? 'Có (180°)' : 'Không',
            Math.round((c.overlapPrevMm || 0) * 100) / 100,
            c.isCommonLinePrev ? 'Có' : 'Không',
            ci === 0 ? Math.max(0, Math.round((Number(p.waste) || 0) * 100) / 100) : ''
          ]);
        });
      });
    });

    return { ctx: ctx, sheet1Rows: sheet1Rows, sheet2Rows: sheet2Rows };
  }

  function exportExcelXlsx(opts) {
    var data = buildExcelSheetsData(opts);
    var safeProj = toAsciiSafe(data.ctx.projectName).slice(0, 40);
    var dateStr = new Date().toISOString().slice(0, 10);

    if (typeof global.XLSX !== 'undefined' && global.XLSX && global.XLSX.utils) {
      var XLSX = global.XLSX;
      var wb = XLSX.utils.book_new();
      var ws1 = XLSX.utils.aoa_to_sheet(data.sheet1Rows);
      ws1['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 26 }, { wch: 16 }, { wch: 15 }, { wch: 16 }, { wch: 30 }];
      var ws2 = XLSX.utils.aoa_to_sheet(data.sheet2Rows);
      ws2['!cols'] = [
        { wch: 10 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 26 },
        { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 18 }
      ];
      XLSX.utils.book_append_sheet(wb, ws1, 'TongHop_Phoi');
      XLSX.utils.book_append_sheet(wb, ws2, 'ThuTuCat_3D');
      var xlsxName = 'XepPhoi3D_' + safeProj + '_' + dateStr + '.xlsx';
      XLSX.writeFile(wb, xlsxName);
      return { ok: true, format: 'xlsx', fileName: xlsxName };
    }

    var allCsvRows = [].concat(data.sheet1Rows).concat([[]]).concat(data.sheet2Rows);
    var csvText = '\uFEFF' + allCsvRows.map(function (row) {
      return (row || []).map(function (cell) {
        return '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    var csvName = 'XepPhoi3D_' + safeProj + '_' + dateStr + '.csv';
    if (typeof Blob !== 'undefined' && typeof document !== 'undefined' && typeof URL !== 'undefined') {
      var blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = csvName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    return { ok: true, format: 'csv', fileName: csvName };
  }

  global.WorkshopExport = {
    computeNestingBomSummary: computeNestingBomSummary,
    buildBarTechnicalSvg: buildBarTechnicalSvg,
    buildCloseUpInspectorSvg: buildCloseUpInspectorSvg,
    buildA4SheetHtml: buildA4SheetHtml,
    printProductionSheet: printProductionSheet,
    buildExcelSheetsData: buildExcelSheetsData,
    exportExcelXlsx: exportExcelXlsx
  };
})(typeof window !== 'undefined' ? window : globalThis);
