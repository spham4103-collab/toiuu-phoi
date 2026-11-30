/**
 * Automated verification suite for Level 3 3D Contour Interlock Nesting (PHẦN 4)
 * Tests:
 *   1. Square 50x50 tubes mitered 30 deg -> auto-rotate 180 deg, interlock ~28.8 mm (safe floor)
 *   2. Rectangular 40x80 tubes mitered across 80mm face -> NEVER rotate 90 deg (only 0/180 deg)
 *   3. Round coped (saddle) tubes offset by 40 deg -> auto-find optimal rotStep with zero interference across all 36 points
 *   4. 1-flat + 1-miter tube paired with identical tube -> auto flip=true to nest mitered ends together
 *   5. Decode zlib #fusion= URL from Python script + SVG projection (front 0 deg & top 90 deg) with zero NaN/errors
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import zlib from 'zlib';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadRC() {
  const code = fs.readFileSync(path.join(ROOT_DIR, 'toi-uu-engine.js'), 'utf8');
  const sb = {
    self: null, globalThis: null, module: { exports: {} }, exports: {},
    Date, Math, JSON, Number, String, Boolean, Array, Object, Set, Map,
    Float64Array, Int32Array, Uint8Array, RegExp, Error, console,
    parseFloat, parseInt, isNaN, isFinite
  };
  sb.self = sb;
  sb.globalThis = sb;
  vm.runInNewContext(code, sb);
  return sb.RC;
}

function assertNoCollisionOnBar(RC, bar, kerf) {
  const cuts = bar.cuts || [];
  for (let i = 1; i < cuts.length; i++) {
    const prev = cuts[i - 1];
    const cur = cuts[i];
    // Physical Z boundary at each of 36 rays k=0..35:
    // prev right boundary = prev.xEnd - prev.rp[k]/10
    // cur left boundary   = cur.xStart + cur.lp[k]/10
    // Clearance = curLeft - prevRight >= effectiveKerf (allow 0.05 tolerance)
    for (let k = 0; k < 36; k++) {
      const prevZ = prev.xEnd - (prev.rp[k] || 0) / 10;
      const curZ = cur.xStart + (cur.lp[k] || 0) / 10;
      const clearance = curZ - prevZ;
      assert(
        clearance >= (cur.effectiveKerfPrev ?? kerf) - 0.05,
        `Collision detected between cut #${i - 1} and #${i} at ray ${k * 10}°: clearance=${clearance.toFixed(2)}mm`
      );
    }
  }
}

function main() {
  const RC = loadRC();
  assert(typeof RC.synthesizeEndProfile === 'function', 'synthesizeEndProfile must be exported');
  assert(typeof RC.getOrientedProfile === 'function', 'getOrientedProfile must be exported');
  assert(typeof RC.calcInterlock === 'function', 'calcInterlock must be exported');
  assert(typeof RC.projectProfileContour2D === 'function', 'projectProfileContour2D must be exported');

  // Test 1: 2 thanh hộp vuông 50x50 vát góc lẻ 30° -> tự xoay 180° lồng đúng ~28.8mm
  {
    const lp = RC.synthesizeEndProfile('miter', 30, 50, 50, { axis: 'x', invert: false, sectionType: 'square' });
    const rp = RC.synthesizeEndProfile('miter', 30, 50, 50, { axis: 'x', invert: false, sectionType: 'square' });
    assert.strictEqual(Math.max(...rp), 288, `50 * tan(30°) floored to 0.1mm must be 288 (28.8mm), got ${Math.max(...rp)}`);

    const res = RC.solve({
      kerf: 2,
      interlock: true,
      commonLine: false,
      stock: [{ label: 'Cây 6000', length: 6000, clampTail: 120, qty: null, profile: 'Hộp 50x50x2.0' }],
      parts: [{ label: 'Sq30', length: 1000, qty: 2, profile: 'Hộp 50x50x2.0', st: 'square', w: 50, h: 50, lp, rp }]
    });

    assert.strictEqual(res.bars.length, 1);
    const bar = res.bars[0];
    assertNoCollisionOnBar(RC, bar, 2);
    const c1 = bar.cuts[1];
    assert(c1.rotStep === 18, `Second square tube should rotate 180° (rotStep=18), got rotStep=${c1.rotStep}`);
    assert(c1.overlapPrevMm >= 28.6 && c1.overlapPrevMm <= 28.9, `Expected ~28.8mm safe overlap, got ${c1.overlapPrevMm}mm`);
    assert(bar.interlockSaving >= 28.6 && bar.interlockSaving <= 28.9, `Expected ~28.8mm bar saving, got ${bar.interlockSaving}`);
    console.log(`[OK] Test 1: Square 50x50 miter 30° rotated ${c1.rotStep * 10}° -> nested ${c1.overlapPrevMm}mm`);
  }

  // Test 2: 2 thanh hộp chữ nhật 40x80 vát mặt 80 -> KHÔNG BAO GIỜ xoay 90° (chỉ 0° hoặc 180°)
  {
    const be80 = RC.synthesizeEndProfile('miter', 45, 40, 80, { axis: 'x', invert: false, sectionType: 'rect' });
    assert.strictEqual(Math.max(...be80), 800, `40x80 bevel 45° across 80mm face must be 800 (80.0mm), got ${Math.max(...be80)}`);
    assert.deepStrictEqual(Array.from(RC.getValidRotSteps('rect')), [0, 18]);

    const res = RC.solve({
      kerf: 2,
      interlock: true,
      commonLine: true,
      commonKerf: 0.2,
      stock: [{ label: 'Cây 6000', length: 6000, clampTail: 120, qty: null, profile: 'Hộp 40x80x2.0' }],
      parts: [{ label: 'Rect45', length: 1200, qty: 2, profile: 'Hộp 40x80x2.0', st: 'rect', w: 80, h: 40, lp: be80, rp: be80 }]
    });

    const bar = res.bars[0];
    assertNoCollisionOnBar(RC, bar, 2);
    bar.cuts.forEach((c, idx) => {
      assert(c.rotStep === 0 || c.rotStep === 18, `Rect tube cut #${idx} illegal rotStep=${c.rotStep} (90° forbidden)`);
    });
    assert(bar.cuts[1].rotStep === 18, `Expected rotStep=18 (180°), got ${bar.cuts[1].rotStep}`);
    assert(bar.cuts[1].overlapPrevMm >= 79.8 && bar.cuts[1].overlapPrevMm <= 80.1, `Expected 80mm overlap, got ${bar.cuts[1].overlapPrevMm}`);
    assert.strictEqual(bar.cuts[1].isCommonLinePrev, true, 'Matching bevels should qualify for Common-line cutting');
    console.log(`[OK] Test 2: Rect 40x80 stayed in [0°,180°], rotStep=18, overlap=${bar.cuts[1].overlapPrevMm}mm, commonLine=${bar.cuts[1].isCommonLinePrev}`);
  }

  // Test 3: 2 thanh ống tròn khoét hàm ếch lệch góc 40° -> tự tìm rotStep lồng sâu nhất không cắt phạm 36 điểm
  {
    const sadA = RC.synthesizeEndProfile('saddle', 0, 48, 48, { sectionType: 'round', depthMm: 22, offsetDeg: 0 });
    const sadB = RC.synthesizeEndProfile('saddle', 0, 48, 48, { sectionType: 'round', depthMm: 22, offsetDeg: 40 });
    const res = RC.solve({
      kerf: 2,
      interlock: true,
      stock: [{ label: 'Cây 6000', length: 6000, clampTail: 100, qty: null, profile: 'Ống Ø48x2.0' }],
      parts: [
        { label: 'Saddle_0', length: 900, qty: 1, profile: 'Ống Ø48x2.0', st: 'round', w: 48, h: 48, rp: sadA },
        { label: 'Saddle_40', length: 900, qty: 1, profile: 'Ống Ø48x2.0', st: 'round', w: 48, h: 48, lp: sadB }
      ]
    });

    const bar = res.bars[0];
    assertNoCollisionOnBar(RC, bar, 2);
    const totalOv = bar.cuts[1].overlapPrevMm;
    // Saddle at 0° + rotated 40° saddle rotated by +50° (to 90°) gives cos^2(phi) + sin^2(phi) = 22.0mm!
    assert(totalOv >= 21.5, `Expected near-full ~22mm saddle interlock, got ${totalOv}mm`);
    console.log(`[OK] Test 3: Round saddle 40° offset auto-rotated (rot0=${bar.cuts[0].rotStep * 10}°, rot1=${bar.cuts[1].rotStep * 10}°) -> nested ${totalOv}mm with zero interference across 36 rays`);
  }

  // Test 4: Thanh 1 đầu vuông - 1 đầu vát ghép với thanh tương tự -> tự đảo đầu (flip=true) để 2 đầu vát ốp vào nhau
  {
    const be45 = RC.synthesizeEndProfile('miter', 45, 40, 40, { axis: 'x', invert: false, sectionType: 'square' });
    const res = RC.solve({
      kerf: 2,
      interlock: true,
      stock: [{ label: 'Cây 6000', length: 6000, clampTail: 100, qty: null, profile: 'Hộp 40x40x1.8' }],
      parts: [
        { label: 'OneEndBevel', length: 1000, qty: 2, profile: 'Hộp 40x40x1.8', st: 'square', w: 40, h: 40, lp: null, rp: be45 }
      ]
    });

    const bar = res.bars[0];
    assertNoCollisionOnBar(RC, bar, 2);
    assert(bar.cuts[0].flip === false && bar.cuts[1].flip === true || bar.cuts[0].flip !== bar.cuts[1].flip, 'At least one piece must flip end-to-end so miter meets miter');
    assert(bar.cuts[1].overlapPrevMm >= 39.8, `Two 40x40 1-end 45° pieces must nest ~40mm via flip+rot, got ${bar.cuts[1].overlapPrevMm}mm`);
    console.log(`[OK] Test 4: 1-flat/1-bevel pieces auto-flipped (flip=[${bar.cuts[0].flip},${bar.cuts[1].flip}], rot=[${bar.cuts[0].rotStep * 10}°-${bar.cuts[1].rotStep * 10}°]) -> nested ${bar.cuts[1].overlapPrevMm}mm`);
  }

  // Test 5: Giải mã #fusion= zlib từ script Python & kiểm tra SVG contour projection (0° & 90°) không có NaN
  {
    const pyCheck = [
      'import sys, types, importlib.util',
      'adsk = types.ModuleType("adsk"); adsk.core = types.ModuleType("adsk.core"); adsk.fusion = types.ModuleType("adsk.fusion")',
      'sys.modules["adsk"]=adsk; sys.modules["adsk.core"]=adsk.core; sys.modules["adsk.fusion"]=adsk.fusion',
      'spec = importlib.util.spec_from_file_location("m", "Xuat_IGS_Va_Toi_Uu_Phoi.py")',
      'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
      'lp = [0]*18 + [400]*18',
      'rp = [400]*18 + [0]*18',
      'hp, _ = m.build_fusion_share_payload("Test3D", [{"profile":"Hộp 40x40x1.8","length":1200,"qty":2,"name":"Bar3D","st":"square","w":40,"h":40,"t":1.8,"lp":lp,"rp":rp}], stock_len=6000, clamp_len=120, kerf=2)',
      'print(m.encode_fusion_hash_url(hp))'
    ].join('; ');
    const urlOut = execFileSync('python', ['-c', pyCheck], { cwd: ROOT_DIR, encoding: 'utf8' }).trim();
    assert(urlOut.startsWith('https://xepphoi.cloud/#fusion='), `Invalid #fusion= URL: ${urlOut}`);

    const token = urlOut.split('#fusion=')[1];
    const b64Std = token.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64Std + '='.repeat((4 - (b64Std.length % 4)) % 4);
    const decoded = JSON.parse(zlib.inflateSync(Buffer.from(pad, 'base64')).toString('utf8'));
    assert.strictEqual(decoded.projectName, 'Test3D');
    assert.strictEqual(decoded.items[0].st, 'square');
    assert.strictEqual(decoded.items[0].lp.length, 36);

    const solved = RC.solve({
      kerf: decoded.kerf,
      interlock: true,
      stock: [{ label: 'Cây 6000', length: decoded.stockLength, clampTail: decoded.clampTail, qty: null, profile: decoded.items[0].p }],
      parts: decoded.items.map(it => ({
        label: it.lbl, profile: it.p, length: it.l, qty: it.q, st: it.st, w: it.w, h: it.h, t: it.t, lp: it.lp, rp: it.rp
      }))
    });
    assert.strictEqual(solved.bars.length, 1);
    for (const viewMode of ['front', 'top']) {
      for (const c of solved.bars[0].cuts) {
        const proj = RC.projectProfileContour2D(c, viewMode);
        assert(proj.polygonPts.length >= 20, `View ${viewMode} must produce full contour points`);
        proj.polygonPts.forEach(pt => {
          assert(Number.isFinite(pt.x) && Number.isFinite(pt.y), `SVG contour point must be finite, got (${pt.x}, ${pt.y})`);
        });
      }
    }
    console.log('[OK] Test 5: Python #fusion= zlib roundtrip + SVG 0°/90° contour projection verified (zero NaN)');
  }

  // Test 6: Regression test — 176 identical 250mm beveled round pipes (must pack <= 7 bars, 0 single-piece >5000mm waste bars)
  {
    const lp = Array.from({ length: 36 }, (_, k) => Math.floor(200 * (1 - Math.cos((k * 10 * Math.PI) / 180))));
    const rp = Array.from({ length: 36 }, (_, k) => Math.floor(200 * (1 + Math.cos((k * 10 * Math.PI) / 180))));
    const t0 = Date.now();
    const res = RC.solve({
      kerf: 2,
      headTrim: 5,
      commonLine: true,
      commonKerf: 0.2,
      interlock: true,
      stock: [{ label: 'Cây 6000', length: 6000, clampTail: 80, qty: null, profile: 'Ống Ø19x1.2' }],
      parts: [{
        label: 'Ong_D19_L250',
        profile: 'Ống Ø19x1.2',
        length: 250,
        qty: 176,
        st: 'round',
        w: 19,
        h: 19,
        t: 1.2,
        lp,
        rp
      }]
    });
    const elapsedMs = Date.now() - t0;
    assert(res.bars.length <= 7, `Expected <= 7 bars for 176x 250mm pipes, got ${res.bars.length}`);
    assert.strictEqual(res.totalPiecesCut, 176, `Expected 176 total pieces cut, got ${res.totalPiecesCut}`);
    const badBars = res.bars.filter(b => b.cuts.length === 1 && b.waste > 5000);
    assert.strictEqual(badBars.length, 0, `Found ${badBars.length} single-piece bar(s) with >5000mm waste`);
    console.log(`[OK] Test 6: 176x Ống Ø19 L250 packed into ${res.bars.length} bars (cuts=${res.totalPiecesCut}, patterns=${res.patterns.length}, ${elapsedMs}ms)`);
  }

  console.log('\n✅ ALL_LEVEL3_3D_INTERLOCK_TESTS_PASSED');
}

main();
