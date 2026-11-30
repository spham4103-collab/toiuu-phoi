import assert from 'node:assert';
import '../js/index/smart-input.js';

const Smart = globalThis.SmartCutInput;

function main() {
  // 1. "Hộp 20x20x1 L1000 SL 10"
  const c1 = Smart.parseSmartCutLine('Hộp 20x20x1 L1000 SL 10');
  assert(c1, 'Case 1 must parse');
  assert.strictEqual(c1.profile, 'Hộp 20×20×1');
  assert.strictEqual(c1.sectionType, 'square');
  assert.strictEqual(c1.w, 20);
  assert.strictEqual(c1.h, 20);
  assert.strictEqual(c1.t, 1);
  assert.strictEqual(c1.length, 1000);
  assert.strictEqual(c1.qty, 10);
  assert.strictEqual(c1.style, 'thang');
  console.log('[OK] Case 1: Hộp 20×20×1 (square), L1000, SL 10');

  // 2. "40x80x2 1250 x5 ke 2"
  const c2 = Smart.parseSmartCutLine('40x80x2 1250 x5 ke 2');
  assert(c2, 'Case 2 must parse');
  assert.strictEqual(c2.profile, 'Hộp 40×80×2');
  assert.strictEqual(c2.sectionType, 'rect');
  assert.strictEqual(c2.w, 40);
  assert.strictEqual(c2.h, 80);
  assert.strictEqual(c2.t, 2);
  assert.strictEqual(c2.length, 1250);
  assert.strictEqual(c2.qty, 5);
  assert.strictEqual(c2.style, 'ke');
  assert.strictEqual(c2.cutL.type, 'miter');
  assert.strictEqual(c2.cutL.angleDeg, 45);
  assert.strictEqual(c2.cutR.type, 'miter');
  assert.strictEqual(c2.cutR.angleDeg, 45);
  console.log('[OK] Case 2: Hộp 40×80×2 (rect), L1250, SL 5, ke 2 (45°)');

  // 3. "Ống D34x1.4 L800 SL 12"
  const c3 = Smart.parseSmartCutLine('Ống D34x1.4 L800 SL 12');
  assert(c3, 'Case 3 must parse');
  assert.strictEqual(c3.profile, 'Ống Ø34×1.4');
  assert.strictEqual(c3.sectionType, 'round');
  assert.strictEqual(c3.w, 34);
  assert.strictEqual(c3.h, 34);
  assert.strictEqual(c3.t, 1.4);
  assert.strictEqual(c3.length, 800);
  assert.strictEqual(c3.qty, 12);
  console.log('[OK] Case 3: Ống Ø34×1.4 (round), L800, SL 12');

  // 4. "Giằng mái H30x60x1.8 L=2450 sl:8 vát 30"
  const c4 = Smart.parseSmartCutLine('Giằng mái H30x60x1.8 L=2450 sl:8 vát 30');
  assert(c4, 'Case 4 must parse');
  assert.strictEqual(c4.name, 'Giằng mái');
  assert.strictEqual(c4.profile, 'Hộp 30×60×1.8');
  assert.strictEqual(c4.sectionType, 'rect');
  assert.strictEqual(c4.length, 2450);
  assert.strictEqual(c4.qty, 8);
  assert.strictEqual(c4.cutR.type, 'miter');
  assert.strictEqual(c4.cutR.angleDeg, 30);
  console.log('[OK] Case 4: Giằng mái, Hộp 30×60×1.8, L2450, SL 8, vát 30°');

  // 5. Structural steel & decimal normalization deduplication
  const c5 = Smart.parseSmartCutLine('V50x50x4 L1500 4 thanh');
  assert.strictEqual(c5.profile, 'V50×50×4');
  assert.strictEqual(c5.sectionType, 'other');
  assert.strictEqual(c5.qty, 4);

  const normDup = Smart.normalizeProfileInfo('Hộp 20x20x1.0', ['Hộp 20×20×1']);
  assert.strictEqual(normDup.profile, 'Hộp 20×20×1');

  const batch = Smart.parseSmartCutBatch('Hộp 20x20x1 L1000 SL 10\nỐng D34x1.4 L800 SL 12');
  assert.strictEqual(batch.length, 2);
  console.log('[OK] Case 5: Structural steel, decimal dedup & batch multiline verified');

  console.log('\n✅ ALL_SMART_INPUT_TESTS_PASSED');
}

main();
