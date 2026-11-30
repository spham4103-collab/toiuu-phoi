/* Lõi tối ưu xếp phôi 1D cho app.datinox.vn/toi-uu — chuyển từ realcut1d (scripts/realcut1d/cutting_optimizer.py,
   bản JS ~/.claude/skills/realcut1d/assets/realcut1d_standalone.html) và giữ đúng luật của bản đó:
   - Tồn kho lẻ dùng trước (từng cây, chọn mẫu cắt tốt nhất), rồi mới tới cây mới.
   - Một loại cây mới: giải chính xác (exactPack) khi đơn vừa sức; đơn lớn: so quy hoạch tuyến tính với tham lam, lấy ít cây hơn.
   - Cắt ke 45°: "ke" = 2 đầu vát, "ke1" = 1 đầu vát; chiều dài nhập = cạnh dài ngoài; "mat" = bề rộng mặt bị vát.
     Hai đầu vát cùng mặt liền nhau, lật 1 miếng thì 2 đường vát trùng nhau → 1 nhát chung, tiết kiệm (mặt − hở) mỗi mối.
     Số mối của k miếng ke + m miếng ke1 cùng mặt trong 1 cây: m ≥ 1 → k + ⌊m/2⌋, m = 0 → max(k − 1, 0).
   Thêm so với bản cũ (30/10/2026):
   - Đơn lớn có cắt ke (exactPack bỏ cuộc) không còn chọn mẫu "như cắt thẳng" rồi mới trừ phần xen kẽ: mẫu từng cây chọn bằng
     quy hoạch động có trạng thái (còn mối chưa ghép / số miếng ke1 chẵn lẻ) nên tính luôn phần tiết kiệm khi lấp cây — bestTypedDP.
   - Mỗi miếng cắt ra có run/vi trí trong chuỗi để vẽ hình mô phỏng (layoutBar), mỗi đầu biết vát hướng nào.
   Chạy được trong trang (window.RC), trong Worker (postMessage {id, data}) và trong Node (module.exports) để kiểm thử. */
(function (root) {
  'use strict';
  const DP_COMPLEXITY_LIMIT = 4000000, DP_MAX_DISTINCT = 40;
  const EXACT_STATE_SPACE_LIMIT = 400000, EXACT_PATTERN_LIMIT = 20000, EXACT_WORK_LIMIT = 6000000, EXACT_ENUM_LIMIT = 300000;
  const SUBSET_WORK_LIMIT = 40000000;
  const DEFAULT_OFFCUT_THRESHOLD = 800;

  // ---------- mẫu cắt cho chi tiết cắt thẳng (demand: chiều dài → số lượng) ----------
  // knapsack có chặn số lượng, cửa sổ trượt theo lớp dư — giống best_pattern_dp bản Python
  function bestPatternDP(demand, binLength, kerf) {
    const cap = Math.floor(binLength + 1e-9);
    const items = Object.keys(demand).map(Number).filter(L => demand[L] > 0 && L + kerf <= binLength)
      .map(L => [L, Math.ceil(L + kerf - 1e-9), demand[L]]).filter(it => it[1] <= cap && it[1] > 0);
    if (!items.length) return {};
    let dp = new Float64Array(cap + 1);
    const usedPer = [];
    for (const [L, w, maxc] of items) {
      const base = dp, nd = Float64Array.from(base), used = new Int32Array(cap + 1);
      for (let r = 0; r < w; r++) {
        const idx = [], t = [];
        for (let c = r, m = 0; c <= cap; c += w, m++) { idx.push(c); t.push(base[c] - m * L); }
        const dq = []; let h = 0;
        for (let m = 0; m < idx.length; m++) {
          while (dq.length > h && t[dq[dq.length - 1]] <= t[m]) dq.pop();
          dq.push(m);
          while (dq[h] < m - maxc) h++;
          const bj = dq[h], val = t[bj] + m * L;
          if (val > nd[idx[m]]) { nd[idx[m]] = val; used[idx[m]] = m - bj; }
        }
      }
      dp = nd; usedPer.push(used);
    }
    const pattern = {}; let c = cap;
    for (let i = items.length - 1; i >= 0; i--) { const u = usedPer[i][c]; if (u > 0) { pattern[items[i][0]] = u; c -= u * items[i][1]; } }
    return pattern;
  }
  function greedyPatternFallback(demand, binLength, kerf) {
    const pattern = {}; let rem = binLength;
    Object.keys(demand).map(Number).filter(L => demand[L] > 0).sort((a, b) => b - a).forEach(L => {
      const w = L + kerf; if (w > rem) return;
      const take = Math.min(demand[L], Math.floor(rem / w));
      if (take > 0) { pattern[L] = take; rem -= take * w; }
    });
    return pattern;
  }
  // quá nhiều chiều dài khác nhau: lấp sát từng cây bằng tổng-tập-con (subset_pattern bản Python, 13/10/2026)
  function subsetPattern(demand, binLength, kerf) {
    const cap = Math.floor(binLength + 1e-9), items = [];
    Object.keys(demand).map(Number).filter(L => demand[L] > 0).sort((a, b) => b - a).forEach(L => {
      const w = Math.ceil(L + kerf - 1e-9);
      if (w <= cap) for (let i = 0; i < Math.min(demand[L], Math.floor(cap / w)); i++) items.push([L, w]);
    });
    if (!items.length) return {};
    if (items.length * cap > SUBSET_WORK_LIMIT) return greedyPatternFallback(demand, binLength, kerf);
    const from = new Int32Array(cap + 1).fill(-2), item = new Int32Array(cap + 1);
    from[0] = -1;
    for (let i = 0; i < items.length; i++) {
      const w = items[i][1];
      for (let s = cap - w; s >= 0; s--) if (from[s] !== -2 && from[s + w] === -2) { from[s + w] = s; item[s + w] = i; }
      if (from[cap] !== -2) break;
    }
    let s = cap; while (from[s] === -2) s--;
    const pattern = {};
    while (s > 0) { const L = items[item[s]][0]; pattern[L] = (pattern[L] || 0) + 1; s = from[s]; }
    return pattern;
  }

  // ---------- cắt ke 45° ----------
  const MAT_RE = /^\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i;
  const parseMat = mat => { const m = mat == null ? null : MAT_RE.exec(String(mat)); return m ? parseFloat(m[1].replace(',', '.')) : 0; };
  function typeKey(length, item, interlock, gap) {
    if (interlock) {
      const style = item.endStyle || 'thang', w = parseMat(item.mat), sv = w - (gap || 0);
      if (style === 'ke' && sv > 0 && length > 2 * w) return length + '|ke|' + sv;
      if (style === 'ke1' && sv > 0 && length > w) return length + '|ke1|' + sv;
    }
    return length + '|thang|0';
  }
  const parseTypeKey = k => { const a = k.split('|'); return { length: Number(a[0]), style: a[1], w: Number(a[2]) }; };
  const jointsFor = (k, m) => m >= 1 ? k + Math.floor(m / 2) : Math.max(k - 1, 0);

  // Xếp ke/ke1 cùng mặt thành chuỗi trong 1 cây: [ke1] ke ke … [ke1]; ke1 thừa ghép đôi. Gắn run/pos để vẽ hình.
  function arrangeBar(cuts, gap) {
    gap = gap || 0;
    cuts.forEach(c => { c.net = c.length; c.run = -1; c.pos = 0; c.runLen = 1; });
    const groups = {}, rest = [];
    cuts.forEach(c => {
      const tk = parseTypeKey(typeKey(c.length, c, true, gap));
      if (tk.style === 'ke' || tk.style === 'ke1') { (groups[tk.w] || (groups[tk.w] = { ke: [], ke1: [] }))[tk.style].push(c); } else rest.push(c);
    });
    const ordered = [], tailSingles = [], chains = []; let saving = 0, runNo = 0;
    const desc = (a, b) => b.length - a.length;
    Object.keys(groups).map(Number).sort((a, b) => b - a).forEach(w => {
      const K = groups[w].ke.slice().sort(desc), M = groups[w].ke1.slice().sort(desc);
      const runs = []; let restM = [];
      if (M.length >= 2) { runs.push([M[0]].concat(K, [M[1]])); restM = M.slice(2); }
      else if (M.length === 1) runs.push(K.concat([M[0]]));
      else if (K.length) runs.push(K);
      for (let i = 0; i + 1 < restM.length; i += 2) runs.push([restM[i], restM[i + 1]]);
      if (restM.length % 2 === 1) runs.push([restM[restM.length - 1]]);
      let gs = 0;
      runs.forEach(run => {
        const id = run.length > 1 ? runNo++ : -1;
        run.forEach((c, idx) => {
          const adj = (idx > 0 ? 1 : 0) + (idx < run.length - 1 ? 1 : 0);
          c.net = c.length - w * adj / 2; c.run = id; c.pos = idx; c.runLen = run.length; c.sv = w;
        });
        gs += w * (run.length - 1);
        if (run.length === 1 && run[0].endStyle === 'ke1') {
          run.forEach(c => tailSingles.push(c));
        } else {
          run.forEach(c => ordered.push(c));
        }
      });
      saving += gs;
      if (gs > 0) {
        const multi = runs.filter(r => r.length > 1);
        chains.push({ mat: String(w + gap), pieces: multi.reduce((a, r) => a + r.length, 0), runs: multi.map(r => r.map(c => c.length)), saving: gs, gapCost: gap * multi.reduce((a, r) => a + r.length - 1, 0) });
      }
    });
    rest.sort(desc).forEach(c => ordered.push(c));
    tailSingles.forEach(c => ordered.push(c));
    return { cuts: ordered, saving, chains };
  }

  // Mẫu cắt 1 cây có tính xen kẽ (30/10/2026; nhiều mặt vát cùng cây — hộp lật mặt 20×40 — từ 30/10 tối).
  // typeCounts: khoá loại → số lượng. Tối đa DP_NHOM_MAT nhóm mặt đông nhất tính chính xác; nhóm mặt thứ 3 trở đi
  // coi như cắt thẳng (an toàn: mức dùng thật chỉ nhỏ hơn). Đơn vị nửa mm, làm tròn về phía an toàn.
  // Mỗi nhóm mặt S một chữ số hệ 6: có miếng ke chưa (0/1) × số ke1 (0 / lẻ / chẵn ≥ 2).
  // Mức dùng = Σ(L+kerf) − Σ_nhóm [k·S + m·S/2 − bù] (bù: m lẻ → S/2; m = 0 và k ≥ 1 → S).
  const DP_NHOM_MAT = 2;
  const KHO_DP = { n: 0, a: null, b: null, pick: [] }; // vùng nhớ dùng lại giữa các cây của một lần giải; solve() trả lại khi xong
  function bestTypedDP(typeCounts, binLength, kerf) {
    const keys = Object.keys(typeCounts).filter(k => typeCounts[k] > 0 && parseTypeKey(k).length + kerf <= binLength + 1e-9);
    if (!keys.length) return {};
    const dem = {};
    keys.forEach(k => { const t = parseTypeKey(k); if (t.style !== 'thang') dem[t.w] = (dem[t.w] || 0) + typeCounts[k]; });
    const nhom = Object.keys(dem).map(Number).sort((a, b) => dem[b] - dem[a] || b - a).slice(0, DP_NHOM_MAT);
    const G = nhom.length, NS = Math.pow(6, G);
    const S1 = nhom.map(S => Math.floor(S + 1e-9)), S2 = nhom.map(S => Math.floor(2 * S + 1e-9));
    const bu1 = nhom.map(S => Math.ceil(S - 1e-9)), bu2 = nhom.map(S => Math.ceil(2 * S - 1e-9));
    const buMax = bu2.reduce((a, b) => a + b, 0), C = Math.floor(2 * binLength + 1e-9);
    const items = []; // [khoá, số miếng, trọng lượng nửa-mm, giá trị, nhóm mặt (-1: thẳng/khác), loại ke: 1 ke1, 2 ke]
    keys.forEach(k => {
      const t = parseTypeKey(k), base = Math.ceil(2 * (t.length + kerf) - 1e-9);
      const g = t.style === 'thang' ? -1 : nhom.indexOf(t.w), e = g < 0 ? 0 : (t.style === 'ke' ? 2 : 1);
      const w1 = base - (e === 2 ? S2[g] : e === 1 ? S1[g] : 0);
      if (w1 <= 0) return;
      let q = Math.min(typeCounts[k], Math.floor((C + buMax) / w1)), p = 1;
      while (q > 0) { const n = Math.min(p, q); items.push([k, n, n * w1, n * t.length, g, e]); q -= n; p *= 2; }
    });
    if (!items.length) return {};
    const P6 = nhom.map((_, g) => Math.pow(6, g));
    const chuSo = (s, g) => Math.floor(s / P6[g]) % 6;
    const buoc = (d, e, n) => {
      let kp = d >= 3 ? 1 : 0, mc = d % 3;
      if (e === 2) kp = 1;
      else if (e === 1 && n % 2 === 1) mc = mc === 1 ? 2 : 1;
      else if (e === 1) mc = mc === 0 ? 2 : mc;
      return kp * 3 + mc;
    };
    // Tăng tốc 11/11/2026 (T1-03) — KẾT QUẢ GIỮ NGUYÊN Y HỆT bản trước (so bằng JSON trên 22 bộ dữ liệu):
    //  1) rút gọn đơn vị: mọi trọng lượng chia cho ước chung lớn nhất (số tròn mm, mặt chẵn → bảng nhỏ đi 2–20 lần);
    //     ô nào không chia hết cho ước chung thì bản cũ cũng không bao giờ tới được.
    //  2) dùng lại vùng nhớ giữa các cây (KHO_DP) thay vì cấp mới + chép cả bảng cho từng món;
    //  3) mỗi trạng thái chỉ quét khoảng [lo, hi] đã có lời giải.
    // Thứ tự duyệt món, trạng thái và luật hoà (>) không đổi.
    let uoc = 0; for (const it of items) { let a = uoc, b = it[2]; while (b) { const t = a % b; a = b; b = t; } uoc = a; }
    if (uoc > 1) for (const it of items) it[2] /= uoc;
    const W = Math.floor(C / uoc) + 1, NEG = -1, n = NS * W;
    if (KHO_DP.n !== n) { KHO_DP.n = n; KHO_DP.a = new Float64Array(n); KHO_DP.b = new Float64Array(n); KHO_DP.pick = []; }
    let dp = KHO_DP.a, nd = KHO_DP.b; dp.fill(NEG); nd.fill(NEG); dp[0] = 0;
    const co = new Uint8Array(NS); co[0] = 1; // trạng thái đã có lời giải nào chưa — bỏ qua cho nhanh
    const co2 = new Uint8Array(NS), dichS = new Int32Array(NS);
    let lo = new Int32Array(NS).fill(W), hi = new Int32Array(NS).fill(-1), lo2 = new Int32Array(NS), hi2 = new Int32Array(NS);
    lo[0] = 0; hi[0] = 0;
    const pick = KHO_DP.pick;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], w = it[2], v = it[3], g = it[4];
      let pk = pick[i], moi = false; if (!pk) { pk = pick[i] = new Uint8Array(n); moi = true; }
      co2.set(co); lo2.set(lo); hi2.set(hi);
      for (let s = 0; s < NS; s++) {
        if (!co[s]) continue;
        const s2 = dichS[s] = g < 0 ? s : s + (buoc(chuSo(s, g), it[5], it[1]) - chuSo(s, g)) * P6[g];
        nd.set(dp.subarray(s * W + lo[s], s * W + hi[s] + 1), s * W + lo[s]); // nd = bản chép của dp (chỉ phần có lời giải)
        if (!moi) { pk.fill(0, s * W, (s + 1) * W); if (s2 !== s) pk.fill(0, s2 * W, (s2 + 1) * W); }
      }
      for (let s = 0; s < NS; s++) {
        if (!co[s]) continue;
        const s2 = dichS[s], goc = s * W, dich = s2 * W + w, c0 = lo[s];
        let cMax = -1, cMin = -1;
        for (let c = Math.min(W - 1 - w, hi[s]); c >= c0; c--) {
          const cur = dp[goc + c]; if (cur < 0) continue;
          const val = cur + v, j = dich + c;
          if (val > nd[j]) { nd[j] = val; pk[j] = s + 1; if (cMax < 0) cMax = c; cMin = c; }
        }
        if (cMax >= 0) { co2[s2] = 1; if (cMax + w > hi2[s2]) hi2[s2] = cMax + w; if (cMin + w < lo2[s2]) lo2[s2] = cMin + w; }
      }
      let t = dp; dp = nd; nd = t; co.set(co2);
      t = lo; lo = lo2; lo2 = t; t = hi; hi = hi2; hi2 = t;
    }
    const bu = s => { let t = 0; for (let g = 0; g < G; g++) { const d = chuSo(s, g); t += (d % 3 === 1 ? bu1[g] : 0) + (d === 3 ? bu2[g] : 0); } return t; };
    let bs = -1, bc = -1, bv = 0;
    for (let s = 0; s < NS; s++) {
      if (!co[s]) continue;
      const b = bu(s);
      for (let c = lo[s]; c <= hi[s]; c++) {
        const v = dp[s * W + c]; if (v <= 0 || c * uoc + b > C) continue;
        if (v > bv + 1e-9 || (Math.abs(v - bv) <= 1e-9 && c < bc)) { bv = v; bs = s; bc = c; }
      }
    }
    if (bs < 0) return {};
    const pattern = {}; let s = bs, c = bc;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = pick[i][s * W + c];
      if (p) { const it = items[i]; pattern[it[0]] = (pattern[it[0]] || 0) + it[1]; c -= it[2]; s = p - 1; }
    }
    return pattern;
  }

  // ---------- exactPack: số cây ít nhất tuyệt đối cho 1 loại cây mới (đơn vừa sức) ----------
  function exactPack(typeCounts, binLength, kerf, interlock) {
    const keys = Object.keys(typeCounts).filter(k => typeCounts[k] > 0 && parseTypeKey(k).length + kerf <= binLength).sort((a, b) => {
      const x = parseTypeKey(a), y = parseTypeKey(b);
      if (x.length !== y.length) return y.length - x.length;
      if (x.style !== y.style) return x.style < y.style ? -1 : 1;
      return y.w - x.w;
    });
    if (!keys.length) return [];
    const T = keys.map(parseTypeKey), n = T.length, qty = keys.map(k => typeCounts[k]);
    const base = T.map(t => t.length + kerf), ends = T.map(t => t.style === 'ke' ? 2 : t.style === 'ke1' ? 1 : 0);
    const opt2 = T.map((t, i) => 2 * base[i] - ends[i] * t.w);
    if (opt2.some(o => o <= 0)) return null;
    let stateSpace = 1;
    for (let i = 0; i < n; i++) { stateSpace *= qty[i] + 1; if (stateSpace > EXACT_STATE_SPACE_LIMIT) return null; }
    const eps = 1e-9, maxCounts = qty.map((q, i) => Math.min(q, Math.floor(2 * binLength / opt2[i])));
    function usage(counts) {
      let total = 0;
      for (let a = 0; a < n; a++) total += counts[a] * base[a];
      if (interlock) {
        const perW = {};
        for (let b = 0; b < n; b++) if (counts[b] && ends[b]) { const g = perW[T[b].w] || (perW[T[b].w] = [0, 0]); g[ends[b] === 2 ? 0 : 1] += counts[b]; }
        Object.keys(perW).forEach(w => { total -= Number(w) * jointsFor(perW[w][0], perW[w][1]); });
      }
      return total;
    }
    const patterns = [], counts = new Array(n).fill(0); let visited = 0;
    function rec(i, remaining2) {
      if (i === n) {
        if (++visited > EXACT_ENUM_LIMIT) throw 'overflow';
        if (!counts.some(c => c > 0) || usage(counts) > binLength + eps) return;
        for (let j = 0; j < n; j++) if (counts[j] < maxCounts[j]) { counts[j]++; const fits = usage(counts) <= binLength + eps; counts[j]--; if (fits) return; }
        patterns.push(counts.slice());
        return;
      }
      const maxC = Math.min(maxCounts[i], Math.floor(remaining2 / opt2[i]));
      for (let c = maxC; c >= 0; c--) { counts[i] = c; rec(i + 1, remaining2 - c * opt2[i]); }
      counts[i] = 0;
    }
    try { rec(0, 2 * binLength); } catch (err) { if (err === 'overflow') return null; throw err; }
    if (!patterns.length || patterns.length > EXACT_PATTERN_LIMIT || stateSpace * patterns.length > EXACT_WORK_LIMIT) return null;
    const val = p => p.reduce((a, c, k) => a + c * T[k].length, 0);
    patterns.sort((a, b) => val(b) - val(a));
    const zeroKey = qty.map(() => 0).join(','), memo = { [zeroKey]: 0 }, choice = {};
    const lowerBound = st => Math.ceil(st.reduce((a, s, k) => a + s * opt2[k], 0) / (2 * binLength) - 1e-9);
    function dp(state) {
      const key = state.join(',');
      if (Object.prototype.hasOwnProperty.call(memo, key)) return memo[key];
      const target = lowerBound(state); let best = null, bestPat = null;
      for (const pat of patterns) {
        const sub = state.map((s, k) => Math.max(s - pat[k], 0));
        if (sub.join(',') === key) continue;
        const r = dp(sub);
        if (r !== null && (best === null || 1 + r < best)) { best = 1 + r; bestPat = state.map((s, k) => s - sub[k]); if (best === target) break; }
      }
      memo[key] = best; if (bestPat) choice[key] = bestPat;
      return best;
    }
    if (dp(qty) === null) return null;
    const used = []; let state = qty;
    while (state.join(',') !== zeroKey) {
      const pat = choice[state.join(',')], pd = {};
      for (let i = 0; i < n; i++) if (pat[i] > 0) pd[keys[i]] = pat[i];
      used.push(pd); state = state.map((s, k) => s - pat[k]);
    }
    const grouped = [], gi = {};
    used.forEach(pd => {
      const key = Object.keys(pd).sort().map(k => k + ':' + pd[k]).join(',');
      if (key in gi) grouped[gi[key]].count++; else { gi[key] = grouped.length; grouped.push({ pattern: pd, count: 1 }); }
    });
    return grouped;
  }

  // ---------- lpPlan: đơn lớn không xen kẽ — quy hoạch tuyến tính sinh cột, so với tham lam lấy ít cây hơn ----------
  function groupPlan(list) { const g = [], ix = {}; list.forEach(pd => { const k = Object.keys(pd).sort((a, b) => a - b).map(L => L + ':' + pd[L]).join(','); if (k in ix) g[ix[k]].count++; else { ix[k] = g.length; g.push({ pattern: pd, count: 1 }); } }); return g; }
  const planBars = plan => plan ? plan.reduce((a, u) => a + u.count, 0) : Infinity;
  function greedyPlan(demand0, W, kerf, useDp) {
    const dm = {}; Object.keys(demand0).forEach(L => { if (demand0[L] > 0) dm[L] = demand0[L]; });
    const list = [];
    for (let g = 0; g < 100000; g++) {
      const pat = useDp ? bestPatternDP(dm, W, kerf) : subsetPattern(dm, W, kerf), ks = Object.keys(pat);
      if (!ks.length) break;
      ks.forEach(L => { dm[L] -= pat[L]; }); list.push(pat);
    }
    return groupPlan(list);
  }
  function lpDual(pats, d, m) {
    const P = pats.length, nc = m + P, T = [];
    for (let r = 0; r < P; r++) { const row = new Array(nc + 1).fill(0); for (let j = 0; j < m; j++) row[j] = pats[r][j]; row[m + r] = 1; row[nc] = 1; T.push(row); }
    const z = new Array(nc + 1).fill(0); for (let j = 0; j < m; j++) z[j] = -d[j];
    const basis = []; for (let r = 0; r < P; r++) basis.push(m + r);
    for (let it = 0; it < 20000; it++) {
      let e = -1; for (let j = 0; j < nc; j++) if (z[j] < -1e-9) { e = j; break; }
      if (e < 0) break;
      let lr = -1, best = Infinity;
      for (let r = 0; r < P; r++) if (T[r][e] > 1e-12) { const q = T[r][nc] / T[r][e]; if (q < best - 1e-12 || (Math.abs(q - best) <= 1e-12 && lr >= 0 && basis[r] < basis[lr])) { best = q; lr = r; } }
      if (lr < 0) return null;
      const pv = T[lr][e]; for (let j = 0; j <= nc; j++) T[lr][j] /= pv;
      for (let r = 0; r < P; r++) if (r !== lr && Math.abs(T[r][e]) > 1e-15) { const f = T[r][e]; for (let j = 0; j <= nc; j++) T[r][j] -= f * T[lr][j]; }
      const f2 = z[e]; for (let j = 0; j <= nc; j++) z[j] -= f2 * T[lr][j];
      basis[lr] = e;
    }
    const y = new Array(m).fill(0); for (let r = 0; r < P; r++) if (basis[r] < m) y[basis[r]] = T[r][nc];
    const x = []; for (let r = 0; r < P; r++) x.push(Math.max(0, z[m + r]));
    return { y, x };
  }
  function lpPlan(demand0, W, kerf, useDp) {
    const Ls = Object.keys(demand0).map(Number).filter(L => demand0[L] > 0 && L + kerf <= W).sort((a, b) => b - a), m = Ls.length;
    if (!m || m > 40) return null;
    const w = Ls.map(L => L + kerf), d = Ls.map(L => demand0[L]), pats = [];
    for (let i = 0; i < m; i++) { const a0 = new Array(m).fill(0); a0[i] = Math.max(1, Math.min(d[i], Math.floor(W / w[i]))); pats.push(a0); }
    function knap(y) {
      const ord = Ls.map((_, i) => i).sort((p, q) => y[q] / w[q] - y[p] / w[p]);
      let best = 0, bestA = null, visits = 0; const a = new Array(m).fill(0);
      (function rec(k, cap, val) {
        if (++visits > 300000) return;
        if (val > best + 1e-12) { best = val; bestA = a.slice(); }
        if (k === m) return;
        let ub = val, c = cap;
        for (let t = k; t < m && c > 0; t++) { const ii = ord[t], tk = Math.min(d[ii], c / w[ii]); ub += tk * y[ii]; c -= tk * w[ii]; }
        if (ub <= best + 1e-9) return;
        const i2 = ord[k], mx = Math.min(d[i2], Math.floor(cap / w[i2] + 1e-9));
        for (let c2 = mx; c2 >= 0; c2--) { a[i2] = c2; rec(k + 1, cap - c2 * w[i2], val + c2 * y[i2]); }
        a[i2] = 0;
      })(0, W, 0);
      return { val: best, a: bestA };
    }
    let sol = null;
    for (let itr = 0; itr < 200; itr++) {
      sol = lpDual(pats, d, m); if (!sol) return null;
      const kp = knap(sol.y);
      if (!kp.a || kp.val <= 1 + 1e-7) break;
      const key = kp.a.join(','); if (pats.some(p => p.join(',') === key)) break;
      pats.push(kp.a);
    }
    if (!sol) return null;
    const rem = d.slice(), list = [];
    pats.forEach((p, pi) => {
      const n = Math.floor(sol.x[pi] + 1e-7);
      for (let c = 0; c < n; c++) { const pd = {}; let any = false; for (let j = 0; j < m; j++) { const t = Math.min(p[j], rem[j]); if (t > 0) { pd[Ls[j]] = t; rem[j] -= t; any = true; } } if (!any) break; list.push(pd); }
    });
    const resid = {}; for (let j = 0; j < m; j++) if (rem[j] > 0) resid[Ls[j]] = rem[j];
    if (Object.keys(resid).length) greedyPlan(resid, W, kerf, useDp).forEach(u => { for (let c = 0; c < u.count; c++) list.push(u.pattern); });
    return groupPlan(list);
  }

  // ---------- đánh giá 1 cây & chấm điểm đa tầng 4 ưu tiên ----------
  function calcMiterSavingFast(cuts, gap) {
    gap = gap || 0;
    const grp = {};
    for (let i = 0; i < cuts.length; i++) {
      const tk = parseTypeKey(typeKey(cuts[i].length, cuts[i], true, gap));
      if (tk.style === 'ke' || tk.style === 'ke1') {
        const g = grp[tk.w] || (grp[tk.w] = [0, 0]);
        if (tk.style === 'ke') g[0]++; else g[1]++;
      }
    }
    let saving = 0;
    const svKeys = Object.keys(grp);
    for (let i = 0; i < svKeys.length; i++) {
      const sv = Number(svKeys[i]), km = grp[svKeys[i]];
      saving += sv * jointsFor(km[0], km[1]);
    }
    return Math.round(saving * 100) / 100;
  }

  function evalBar(cuts, sd, kerf, interlock, gap) {
    let cutTotal = 0;
    for (let i = 0; i < cuts.length; i++) cutTotal += cuts[i].length;
    const kerfTotal = kerf * cuts.length;
    const saving = interlock ? calcMiterSavingFast(cuts, gap) : 0;
    const used = cutTotal + kerfTotal - saving;
    const waste = Math.round((sd.usableLength - used) * 100) / 100;
    return {
      feasible: used <= sd.usableLength + 1e-6,
      cutTotal,
      kerfTotal,
      saving,
      used,
      waste
    };
  }

  function barCutSig(cuts) {
    const cnt = {};
    for (let i = 0; i < cuts.length; i++) {
      const c = cuts[i];
      const k = (c.label || '') + '/' + c.length + '/' + (c.endStyle || 'thang') + '/' + (c.mat || '');
      cnt[k] = (cnt[k] || 0) + 1;
    }
    return Object.keys(cnt).sort().map(k => k + ':' + cnt[k]).join(',');
  }

  function scoreSolution(bars, unfulfilledCount, rows, kerf, interlock, gap, threshold) {
    const T = threshold > 0 ? threshold : DEFAULT_OFFCUT_THRESHOLD;
    let newPurchaseLen = 0, totalStockLen = 0, offcutQuality = 0, maxWaste = 0, totalSaving = 0;
    const patSet = new Set();
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], sd = rows[b.ridx];
      if (!b.cuts.length) continue;
      const ev = evalBar(b.cuts, sd, kerf, interlock, gap);
      if (!ev.feasible) return null;
      const w = Math.max(0, ev.waste);
      if (sd.qty === null) newPurchaseLen += sd.length;
      totalStockLen += sd.length;
      totalSaving += ev.saving;
      if (w > maxWaste) maxWaste = w;
      // Chỉ thưởng bình phương & chọn maxWaste cho khúc dư hữu dụng (>= T); phôi vụn (< T) chỉ tính tổng hao hụt tuyến tính
      // để tránh xé nhỏ mẫu cắt lặp lại (Ưu tiên 4) chỉ vì dịch vài chục mm phế liệu.
      if (w >= T) offcutQuality += w * w;
      else if (w > 0) offcutQuality -= 200 * w;
      patSet.add(b.ridx + '|' + barCutSig(b.cuts));
    }
    const maxUsefulWaste = maxWaste >= T ? maxWaste : 0;
    return {
      unfulfilled: unfulfilledCount,
      newPurchaseLen: Math.round(newPurchaseLen * 100) / 100,
      totalBars: bars.length,
      totalStockLen: Math.round(totalStockLen * 100) / 100,
      offcutQuality,
      maxUsefulWaste: Math.round(maxUsefulWaste * 100) / 100,
      maxWaste: Math.round(maxWaste * 100) / 100,
      totalSaving: Math.round(totalSaving * 100) / 100,
      uniquePatterns: patSet.size
    };
  }

  function isScoreBetter(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (a.unfulfilled !== b.unfulfilled) return a.unfulfilled < b.unfulfilled;
    if (Math.abs(a.newPurchaseLen - b.newPurchaseLen) > 1e-6) return a.newPurchaseLen < b.newPurchaseLen;
    if (a.totalBars !== b.totalBars) return a.totalBars < b.totalBars;
    if (Math.abs(a.totalStockLen - b.totalStockLen) > 1e-6) return a.totalStockLen < b.totalStockLen;
    if (Math.abs(a.offcutQuality - b.offcutQuality) > 1e-3) return a.offcutQuality > b.offcutQuality;
    if (Math.abs(a.maxUsefulWaste - b.maxUsefulWaste) > 1e-6) return a.maxUsefulWaste > b.maxUsefulWaste;
    if (Math.abs(a.totalSaving - b.totalSaving) > 1e-6) return a.totalSaving > b.totalSaving;
    if (a.uniquePatterns !== b.uniquePatterns) return a.uniquePatterns < b.uniquePatterns;
    if (Math.abs(a.maxWaste - b.maxWaste) > 1e-6) return a.maxWaste > b.maxWaste;
    return false;
  }

  // ---------- giải 1 quy cách (Pha 1 Đa chiến lược + Pha 2 Hậu tối ưu gom đề-xê) ----------
  function solveProfile(profilePieces, rows, kerf, interlock, gap, opts) {
    gap = gap || 0;
    const options = opts || {};
    const threshold = Number(options.offcutThreshold) > 0 ? Number(options.offcutThreshold) : DEFAULT_OFFCUT_THRESHOLD;
    const deadline = options.deadline || (Date.now() + 200);
    const isBaseline = Boolean(options.isBaseline);

    const maxBin = Math.max(0, ...rows.map(r => r.usableLength));
    const distinctLengths = [...new Set(profilePieces.map(p => p.length))];
    const useDp = distinctLengths.length > 0 && distinctLengths.length <= DP_MAX_DISTINCT && distinctLengths.length * maxBin <= DP_COMPLEXITY_LIMIT;

    const limitedSlots = [], unlimitedRows = [];
    const limitedTotalQty = {};
    rows.forEach((sd, ridx) => {
      if (sd.qty === null) unlimitedRows.push(ridx);
      else {
        limitedTotalQty[ridx] = sd.qty;
        for (let i = 0; i < sd.qty; i++) limitedSlots.push(ridx);
      }
    });
    const cmpRow = (a, b) => rows[a].priority !== rows[b].priority ? rows[a].priority - rows[b].priority : rows[a].usableLength - rows[b].usableLength;
    limitedSlots.sort(cmpRow);
    unlimitedRows.sort(cmpRow);

    function clonePool() {
      return profilePieces.map(p => ({ length: p.length, label: p.label, endStyle: p.endStyle, mat: p.mat }));
    }

    function buildQueuesState(pool) {
      const demand = {}, queues = {};
      // Giữ các chi tiết giống hệt nhau (cùng label) liền kề để tăng tỉ lệ gom mẫu giống nhau
      const sorted = pool.slice().sort((a, b) => (b.length - a.length) || String(a.label || '').localeCompare(String(b.label || '')));
      sorted.forEach(p => {
        demand[p.length] = (demand[p.length] || 0) + 1;
        (queues[p.length] || (queues[p.length] = [])).push(p);
      });
      return { demand, queues };
    }

    function runDpStrategy(strategyMode) {
      const { demand, queues } = buildQueuesState(clonePool());
      const bars = [];
      const remainingTypeCounts = () => {
        const c = {};
        Object.keys(queues).forEach(Ls => queues[Ls].forEach(it => { const k = typeKey(Number(Ls), it, interlock, gap); c[k] = (c[k] || 0) + 1; }));
        return c;
      };
      const coKe = () => interlock && Object.keys(remainingTypeCounts()).some(k => parseTypeKey(k).style !== 'thang');
      const totalRemaining = () => Object.keys(demand).reduce((a, L) => a + Math.max(0, demand[L]), 0);
      const computePattern = bin => {
        if (coKe()) return { typed: true, p: bestTypedDP(remainingTypeCounts(), bin, kerf) };
        return { typed: false, p: useDp ? bestPatternDP(demand, bin, kerf) : subsetPattern(demand, bin, kerf) };
      };
      const patVal = r => Object.keys(r.p).reduce((a, k) => a + (r.typed ? parseTypeKey(k).length : Number(k)) * r.p[k], 0);
      const canRepeat = r => {
        const keys = Object.keys(r.p);
        if (!keys.length) return false;
        if (r.typed) {
          const tc = remainingTypeCounts();
          return keys.every(tk => (tc[tk] || 0) >= r.p[tk]);
        }
        return keys.every(Ls => (demand[Number(Ls)] || 0) >= r.p[Ls]);
      };
      const takePattern = (r, ridx) => {
        const cuts = [];
        if (r.typed) {
          Object.keys(r.p).forEach(tk => {
            const t = parseTypeKey(tk), c = r.p[tk], dq = queues[t.length];
            for (let i = 0; i < c; i++) {
              const j = dq.findIndex(it => typeKey(t.length, it, interlock, gap) === tk);
              cuts.push(dq.splice(j, 1)[0]);
            }
            demand[t.length] -= c;
          });
        } else {
          Object.keys(r.p).forEach(Ls => {
            const L = Number(Ls), c = r.p[Ls];
            for (let i = 0; i < c; i++) cuts.push(queues[L].shift());
            demand[L] -= c;
          });
        }
        bars.push({ ridx, cuts });
      };

      // 1) Tận dụng tồn kho lẻ & đề-xê theo thứ tự ưu tiên trước
      for (const ridx of limitedSlots) {
        if (!totalRemaining()) break;
        const r = computePattern(rows[ridx].usableLength);
        if (Object.keys(r.p).length) takePattern(r, ridx);
      }

      // 2) Chiến lược 1: Exact / LP khi chọn giải pháp ban đầu
      if (strategyMode === 'exact' && totalRemaining() > 0 && unlimitedRows.length) {
        const minP = rows[unlimitedRows[0]].priority;
        const tier = unlimitedRows.filter(r => rows[r].priority === minP);
        if (tier.length === 1) {
          const ridx = tier[0], W = rows[ridx].usableLength;
          const usage = exactPack(remainingTypeCounts(), W, kerf, interlock);
          if (usage !== null) {
            usage.forEach(u => { for (let i = 0; i < u.count; i++) takePattern({ typed: true, p: u.pattern }, ridx); });
          } else if (!coKe()) {
            const rem = {}; Object.keys(demand).forEach(L => { if (demand[L] > 0) rem[L] = demand[L]; });
            let pG = null, pL = null;
            try { pG = greedyPlan(rem, W, kerf, useDp); } catch (e) {}
            try { pL = lpPlan(rem, W, kerf, useDp); } catch (e) {}
            const plan = planBars(pL) < planBars(pG) ? pL : pG;
            if (plan) plan.forEach(u => { for (let i = 0; i < u.count; i++) takePattern({ typed: false, p: u.pattern }, ridx); });
          }
        }
      }

      // 3) Vét phần còn lại theo từng cây DP (tight-pack hoặc repeat-pattern)
      let guard = 0;
      while (totalRemaining() > 0 && unlimitedRows.length && guard++ < 100000) {
        const minP = rows[unlimitedRows[0]].priority;
        const tier = unlimitedRows.filter(r => rows[r].priority === minP);
        let best = null;
        tier.forEach(ridx => {
          const r = computePattern(rows[ridx].usableLength);
          if (!Object.keys(r.p).length) return;
          const v = patVal(r);
          if (!best || v > best.v) best = { v, ridx, r };
        });
        if (!best) {
          const others = unlimitedRows.filter(r => !tier.includes(r));
          let found = false;
          for (const ridx of others) {
            const r = computePattern(rows[ridx].usableLength);
            if (Object.keys(r.p).length) { takePattern(r, ridx); found = true; break; }
          }
          if (!found) break;
          continue;
        }
        takePattern(best.r, best.ridx);
        if (strategyMode === 'repeat') {
          while (totalRemaining() > 0 && canRepeat(best.r)) takePattern(best.r, best.ridx);
        }
      }

      const unfulfilled = [];
      Object.keys(demand).forEach(Ls => {
        const L = Number(Ls);
        if (demand[L] > 0) queues[L].forEach(it => unfulfilled.push({ length: L, label: it.label }));
      });
      return { bars, unfulfilled };
    }

    function runFitStrategy(fitMode) {
      const pieces = clonePool();
      if (fitMode === 'bfd_ke') {
        pieces.sort((a, b) => {
          const ka = a.endStyle !== 'thang' ? 1 : 0, kb = b.endStyle !== 'thang' ? 1 : 0;
          if (ka !== kb) return kb - ka;
          const ma = ka ? (parseMat(a.mat) || 0) : 0, mb = kb ? (parseMat(b.mat) || 0) : 0;
          if (ma !== mb) return mb - ma;
          return (b.length - a.length) || String(a.label || '').localeCompare(String(b.label || ''));
        });
      } else {
        pieces.sort((a, b) => (b.length - a.length) || String(a.label || '').localeCompare(String(b.label || '')));
      }

      const bars = [], unfulfilled = [];
      const usedLim = {};
      const limUnique = [...new Set(limitedSlots)].sort(cmpRow);

      for (let i = 0; i < pieces.length; i++) {
        const pc = pieces[i];
        let bestBarIdx = -1, bestBarRem = Infinity, bestBarHasKeMatch = -1;
        for (let bi = 0; bi < bars.length; bi++) {
          const b = bars[bi], sd = rows[b.ridx];
          const ev = evalBar(b.cuts.concat([pc]), sd, kerf, interlock, gap);
          if (!ev.feasible) continue;
          const keMatch = (interlock && pc.endStyle !== 'thang' && b.cuts.some(c => c.endStyle !== 'thang' && parseMat(c.mat) === parseMat(pc.mat))) ? 1 : 0;
          if (fitMode === 'ffd_plain') {
            bestBarIdx = bi;
            break;
          } else {
            if (keMatch > bestBarHasKeMatch || (keMatch === bestBarHasKeMatch && ev.waste < bestBarRem - 1e-6)) {
              bestBarIdx = bi;
              bestBarRem = ev.waste;
              bestBarHasKeMatch = keMatch;
            }
          }
        }
        if (bestBarIdx >= 0) {
          bars[bestBarIdx].cuts.push(pc);
          continue;
        }
        // Mở cây mới: ưu tiên phôi tồn kho/đề-xê lắp vừa ngắn nhất trước, sau mới tới cây mới
        let chosenRidx = -1;
        for (let j = 0; j < limUnique.length; j++) {
          const ridx = limUnique[j];
          if ((usedLim[ridx] || 0) < (limitedTotalQty[ridx] || 0) && evalBar([pc], rows[ridx], kerf, interlock, gap).feasible) {
            chosenRidx = ridx;
            break;
          }
        }
        if (chosenRidx < 0) {
          for (let j = 0; j < unlimitedRows.length; j++) {
            const ridx = unlimitedRows[j];
            if (evalBar([pc], rows[ridx], kerf, interlock, gap).feasible) {
              chosenRidx = ridx;
              break;
            }
          }
        }
        if (chosenRidx >= 0) {
          bars.push({ ridx: chosenRidx, cuts: [pc] });
          if (rows[chosenRidx].qty !== null) usedLim[chosenRidx] = (usedLim[chosenRidx] || 0) + 1;
        } else {
          unfulfilled.push({ length: pc.length, label: pc.label });
        }
      }
      return { bars, unfulfilled };
    }

    function makeCandidate(raw) {
      const cleanBars = raw.bars.filter(b => b.cuts && b.cuts.length > 0).map(b => ({ ridx: b.ridx, cuts: b.cuts.slice() }));
      const sc = scoreSolution(cleanBars, raw.unfulfilled.length, rows, kerf, interlock, gap, threshold);
      return { bars: cleanBars, unfulfilled: raw.unfulfilled, score: sc };
    }

    function candidateSig(cand) {
      return cand.bars.map(b => b.ridx + ':' + barCutSig(b.cuts)).sort().join('||');
    }

    // ---------- Pha 2: Hậu tối ưu cục bộ (Shift / Pairwise Repack / Swap / Downgrade) ----------
    function repackTwoBarsDP(cutsPool, sdTarget, forceStraight) {
      const demand = {}, queues = {};
      cutsPool.slice().sort((a, b) => (b.length - a.length) || String(a.label || '').localeCompare(String(b.label || ''))).forEach(c => {
        demand[c.length] = (demand[c.length] || 0) + 1;
        (queues[c.length] || (queues[c.length] = [])).push(c);
      });
      const coKePool = !forceStraight && interlock && cutsPool.some(c => parseTypeKey(typeKey(c.length, c, true, gap)).style !== 'thang');
      const taken = [];
      if (coKePool) {
        const tc = {};
        cutsPool.forEach(c => { const k = typeKey(c.length, c, true, gap); tc[k] = (tc[k] || 0) + 1; });
        const pat = bestTypedDP(tc, sdTarget.usableLength, kerf);
        Object.keys(pat).forEach(tk => {
          const t = parseTypeKey(tk), cnt = pat[tk], dq = queues[t.length];
          for (let i = 0; i < cnt; i++) {
            const j = dq.findIndex(it => typeKey(t.length, it, interlock, gap) === tk);
            if (j >= 0) taken.push(dq.splice(j, 1)[0]);
          }
        });
      } else {
        const distinctP = Object.keys(demand).map(Number);
        const canDpP = distinctP.length <= DP_MAX_DISTINCT && distinctP.length * sdTarget.usableLength <= DP_COMPLEXITY_LIMIT;
        const pat = canDpP ? bestPatternDP(demand, sdTarget.usableLength, kerf) : subsetPattern(demand, sdTarget.usableLength, kerf);
        Object.keys(pat).forEach(Ls => {
          const L = Number(Ls), cnt = pat[Ls];
          for (let i = 0; i < cnt; i++) taken.push(queues[L].shift());
        });
      }
      const rem = [];
      Object.keys(queues).forEach(Ls => queues[Ls].forEach(c => rem.push(c)));
      return { taken, rem };
    }

    function uniqueCutReps(cuts) {
      const seen = new Set(), reps = [];
      for (let i = 0; i < cuts.length; i++) {
        const c = cuts[i];
        const k = (c.label || '') + '/' + c.length + '/' + (c.endStyle || 'thang') + '/' + (c.mat || '');
        if (!seen.has(k)) { seen.add(k); reps.push({ idx: i, cut: c, key: k }); }
      }
      return reps;
    }

    function uniquePairReps(cuts) {
      const reps = uniqueCutReps(cuts);
      const counts = {};
      for (let i = 0; i < cuts.length; i++) {
        const c = cuts[i], k = (c.label || '') + '/' + c.length + '/' + (c.endStyle || 'thang') + '/' + (c.mat || '');
        if (!counts[k]) counts[k] = [];
        counts[k].push(i);
      }
      const pairs = [], seenP = new Set();
      for (let a = 0; a < reps.length; a++) {
        const rA = reps[a], idxsA = counts[rA.key];
        if (idxsA.length >= 2) {
          const pk = rA.key + '+' + rA.key;
          if (!seenP.has(pk)) { seenP.add(pk); pairs.push([idxsA[0], idxsA[1]]); }
        }
        for (let b = a + 1; b < reps.length; b++) {
          const rB = reps[b], idxsB = counts[rB.key];
          const pk = rA.key < rB.key ? (rA.key + '+' + rB.key) : (rB.key + '+' + rA.key);
          if (!seenP.has(pk)) { seenP.add(pk); pairs.push([idxsA[0], idxsB[0]]); }
        }
      }
      return pairs;
    }

    function postOptimizeProfile(cand) {
      let curBars = cand.bars.map(b => ({ ridx: b.ridx, cuts: b.cuts.slice() }));
      let curScore = cand.score;
      if (!curScore || curBars.length < 1) return cand;
      const unfulCount = cand.unfulfilled.length;

      function tryShiftPass() {
        let bestMove = null, bestSc = curScore;
        for (let j = 0; j < curBars.length; j++) {
          if (Date.now() > deadline) break;
          const bFrom = curBars[j];
          const reps = uniqueCutReps(bFrom.cuts);
          for (let r = 0; r < reps.length; r++) {
            const rep = reps[r];
            for (let i = 0; i < curBars.length; i++) {
              if (i === j) continue;
              const bTo = curBars[i];
              if (!evalBar(bTo.cuts.concat([rep.cut]), rows[bTo.ridx], kerf, interlock, gap).feasible) continue;
              const nextBars = curBars.map((b, idx) => {
                if (idx === j) return { ridx: b.ridx, cuts: b.cuts.filter((_, ci) => ci !== rep.idx) };
                if (idx === i) return { ridx: b.ridx, cuts: b.cuts.concat([rep.cut]) };
                return b;
              }).filter(b => b.cuts.length > 0);
              const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
              if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
            }
          }
        }
        if (bestMove) { curBars = bestMove.bars; curScore = bestMove.score; return true; }
        return false;
      }

      function tryPairwiseRepackPass() {
        if (curBars.length < 2) return false;
        const wastes = curBars.map(b => Math.max(0, evalBar(b.cuts, rows[b.ridx], kerf, interlock, gap).waste));
        const pairs = [];
        for (let i = 0; i < curBars.length; i++) {
          for (let j = i + 1; j < curBars.length; j++) {
            if (wastes[i] > 1e-6 || wastes[j] > 1e-6) {
              pairs.push({ i, j, prio: Math.min(wastes[i], wastes[j]) * 1000 + Math.max(wastes[i], wastes[j]) });
            }
          }
        }
        pairs.sort((a, b) => b.prio - a.prio);
        let bestMove = null, bestSc = curScore;

        for (let pi = 0; pi < pairs.length && pi < 40; pi++) {
          if (Date.now() > deadline) break;
          const { i, j } = pairs[pi];
          const bI = curBars[i], bJ = curBars[j], sdI = rows[bI.ridx], sdJ = rows[bJ.ridx];
          const pool = bI.cuts.concat(bJ.cuts);
          if (!pool.length) continue;

          // 1) Thử gộp 2 cây thành 1 cây nếu nhét lọt
          const mergedTargets = [
            { keepIdx: i, ridx: bI.ridx, dropIdx: j },
            { keepIdx: j, ridx: bJ.ridx, dropIdx: i }
          ];
          for (let t = 0; t < mergedTargets.length; t++) {
            const mt = mergedTargets[t];
            if (evalBar(pool, rows[mt.ridx], kerf, interlock, gap).feasible) {
              const nextBars = curBars.filter((_, idx) => idx !== mt.dropIdx).map((b, idx2) => {
                const origIdx = idx2 < mt.dropIdx ? idx2 : idx2 + 1;
                return origIdx === mt.keepIdx ? { ridx: mt.ridx, cuts: pool.slice() } : b;
              });
              const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
              if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
            }
          }

          // 2) Tái đóng gói 2 cây bằng DP (thử cả ưu tiên I, ưu tiên J, và biến thể không ép cứng chuỗi ke)
          const attempts = [
            [i, j, false], [j, i, false],
            [i, j, true], [j, i, true]
          ];
          for (let a = 0; a < attempts.length; a++) {
            const [firstIdx, secondIdx, forceStraight] = attempts[a];
            if (forceStraight && !interlock) continue;
            const sdFirst = rows[curBars[firstIdx].ridx], sdSecond = rows[curBars[secondIdx].ridx];
            const { taken, rem } = repackTwoBarsDP(pool, sdFirst, forceStraight);
            if (!taken.length || !rem.length) continue;
            if (!evalBar(taken, sdFirst, kerf, interlock, gap).feasible) continue;
            if (!evalBar(rem, sdSecond, kerf, interlock, gap).feasible) continue;
            const nextBars = curBars.map((b, idx) => {
              if (idx === firstIdx) return { ridx: b.ridx, cuts: taken };
              if (idx === secondIdx) return { ridx: b.ridx, cuts: rem };
              return b;
            });
            const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
            if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
          }
        }
        if (bestMove) { curBars = bestMove.bars; curScore = bestMove.score; return true; }
        return false;
      }

      function trySwapPass() {
        if (curBars.length < 2 || curBars.length > 60) return false;
        let bestMove = null, bestSc = curScore;
        const barPairReps = curBars.map(b => uniquePairReps(b.cuts));
        const barSingleReps = curBars.map(b => uniqueCutReps(b.cuts));

        for (let i = 0; i < curBars.length; i++) {
          for (let j = i + 1; j < curBars.length; j++) {
            if (Date.now() > deadline) break;
            const bI = curBars[i], bJ = curBars[j], sdI = rows[bI.ridx], sdJ = rows[bJ.ridx];
            if (bI.ridx === bJ.ridx && barCutSig(bI.cuts) === barCutSig(bJ.cuts)) continue;

            // Swap 1-1
            const sI = barSingleReps[i], sJ = barSingleReps[j];
            for (let a = 0; a < sI.length; a++) {
              for (let b = 0; b < sJ.length; b++) {
                if (sI[a].key === sJ[b].key) continue;
                const newI = bI.cuts.slice(); newI.splice(sI[a].idx, 1, sJ[b].cut);
                const newJ = bJ.cuts.slice(); newJ.splice(sJ[b].idx, 1, sI[a].cut);
                if (!evalBar(newI, sdI, kerf, interlock, gap).feasible) continue;
                if (!evalBar(newJ, sdJ, kerf, interlock, gap).feasible) continue;
                const nextBars = curBars.map((bar, idx) => idx === i ? { ridx: bar.ridx, cuts: newI } : (idx === j ? { ridx: bar.ridx, cuts: newJ } : bar));
                const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
                if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
              }
            }

            if (isBaseline || Date.now() > deadline) continue;

            // Swap 2-1 (2 thanh từ i đổi 1 thanh từ j, và ngược lại)
            const pI = barPairReps[i], pJ = barPairReps[j];
            for (let a = 0; a < pI.length && a < 24; a++) {
              const [idx1, idx2] = pI[a];
              for (let b = 0; b < sJ.length; b++) {
                const newI = bI.cuts.filter((_, ci) => ci !== idx1 && ci !== idx2).concat([sJ[b].cut]);
                const newJ = bJ.cuts.filter((_, ci) => ci !== sJ[b].idx).concat([bI.cuts[idx1], bI.cuts[idx2]]);
                if (!evalBar(newI, sdI, kerf, interlock, gap).feasible) continue;
                if (!evalBar(newJ, sdJ, kerf, interlock, gap).feasible) continue;
                const nextBars = curBars.map((bar, idx) => idx === i ? { ridx: bar.ridx, cuts: newI } : (idx === j ? { ridx: bar.ridx, cuts: newJ } : bar));
                const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
                if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
              }
            }
            for (let a = 0; a < pJ.length && a < 24; a++) {
              const [idx1, idx2] = pJ[a];
              for (let b = 0; b < sI.length; b++) {
                const newJ = bJ.cuts.filter((_, ci) => ci !== idx1 && ci !== idx2).concat([sI[b].cut]);
                const newI = bI.cuts.filter((_, ci) => ci !== sI[b].idx).concat([bJ.cuts[idx1], bJ.cuts[idx2]]);
                if (!evalBar(newI, sdI, kerf, interlock, gap).feasible) continue;
                if (!evalBar(newJ, sdJ, kerf, interlock, gap).feasible) continue;
                const nextBars = curBars.map((bar, idx) => idx === i ? { ridx: bar.ridx, cuts: newI } : (idx === j ? { ridx: bar.ridx, cuts: newJ } : bar));
                const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
                if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
              }
            }

            // Swap 2-2 (chạy cho đơn nhỏ/vừa <= 10 cây để giữ tổng < 180ms)
            if (curBars.length <= 10) {
              for (let a = 0; a < pI.length && a < 10; a++) {
                const [i1, i2] = pI[a];
                for (let b = 0; b < pJ.length && b < 10; b++) {
                  const [j1, j2] = pJ[b];
                  const newI = bI.cuts.filter((_, ci) => ci !== i1 && ci !== i2).concat([bJ.cuts[j1], bJ.cuts[j2]]);
                  const newJ = bJ.cuts.filter((_, ci) => ci !== j1 && ci !== j2).concat([bI.cuts[i1], bI.cuts[i2]]);
                  if (!evalBar(newI, sdI, kerf, interlock, gap).feasible) continue;
                  if (!evalBar(newJ, sdJ, kerf, interlock, gap).feasible) continue;
                  const nextBars = curBars.map((bar, idx) => idx === i ? { ridx: bar.ridx, cuts: newI } : (idx === j ? { ridx: bar.ridx, cuts: newJ } : bar));
                  const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
                  if (isScoreBetter(sc, bestSc)) { bestSc = sc; bestMove = { bars: nextBars, score: sc }; }
                }
              }
            }
          }
        }
        if (bestMove) { curBars = bestMove.bars; curScore = bestMove.score; return true; }
        return false;
      }

      function tryStockDowngradePass() {
        if (!limitedSlots.length) return false;
        const limUnique = [...new Set(limitedSlots)].sort(cmpRow);
        let changed = false;
        const usedLim = {};
        curBars.forEach(b => { if (rows[b.ridx].qty !== null) usedLim[b.ridx] = (usedLim[b.ridx] || 0) + 1; });
        for (let i = 0; i < curBars.length; i++) {
          const b = curBars[i], sdCur = rows[b.ridx];
          for (let j = 0; j < limUnique.length; j++) {
            const ridx2 = limUnique[j], sd2 = rows[ridx2];
            if (ridx2 === b.ridx || (usedLim[ridx2] || 0) >= (limitedTotalQty[ridx2] || 0)) continue;
            if ((sdCur.qty === null || sd2.length < sdCur.length) && evalBar(b.cuts, sd2, kerf, interlock, gap).feasible) {
              const nextBars = curBars.map((bar, idx) => idx === i ? { ridx: ridx2, cuts: bar.cuts } : bar);
              const sc = scoreSolution(nextBars, unfulCount, rows, kerf, interlock, gap, threshold);
              if (isScoreBetter(sc, curScore)) {
                if (sdCur.qty !== null) usedLim[b.ridx]--;
                usedLim[ridx2] = (usedLim[ridx2] || 0) + 1;
                curBars = nextBars;
                curScore = sc;
                changed = true;
                break;
              }
            }
          }
        }
        return changed;
      }

      let outerGuard = 0;
      while (Date.now() <= deadline && outerGuard++ < 25) {
        let improved = false;
        if (tryShiftPass()) improved = true;
        if (Date.now() <= deadline && tryPairwiseRepackPass()) improved = true;
        if (!improved && Date.now() <= deadline && trySwapPass()) improved = true;
        if (Date.now() <= deadline && tryStockDowngradePass()) improved = true;
        if (!improved) break;
      }

      return { bars: curBars, unfulfilled: cand.unfulfilled, score: curScore };
    }

    // ---------- Chạy Pha 1 + Pha 2 ----------
    const rawStrategies = [];
    const seenSigs = new Set();
    const pushCand = raw => {
      const c = makeCandidate(raw);
      if (!c.score) return;
      const sg = candidateSig(c);
      if (!seenSigs.has(sg)) { seenSigs.add(sg); rawStrategies.push(c); }
    };

    pushCand(runDpStrategy('exact'));
    if (!isBaseline || Date.now() <= deadline) pushCand(runDpStrategy('tight'));
    if (!isBaseline && Date.now() <= deadline) pushCand(runDpStrategy('repeat'));
    if (Date.now() <= deadline) pushCand(runFitStrategy('ffd_plain'));
    if (!isBaseline && Date.now() <= deadline) pushCand(runFitStrategy('bfd_ke'));

    rawStrategies.sort((a, b) => (isScoreBetter(a.score, b.score) ? -1 : (isScoreBetter(b.score, a.score) ? 1 : 0)));

    let bestWinner = rawStrategies[0] || makeCandidate({ bars: [], unfulfilled: clonePool().map(p => ({ length: p.length, label: p.label })) });
    const optCount = isBaseline ? 1 : Math.min(2, rawStrategies.length);
    for (let k = 0; k < optCount; k++) {
      if (k > 0 && Date.now() > deadline) break;
      const opt = postOptimizeProfile(rawStrategies[k]);
      if (isScoreBetter(opt.score, bestWinner.score)) bestWinner = opt;
    }

    // Sắp xếp lại thứ tự cây gọn gàng: cây tồn/đề-xê & cây đầy xếp trước, khúc dư lớn nhất nằm cuối cùng
    const finalizedOrder = bestWinner.bars.slice().sort((a, b) => {
      const sdA = rows[a.ridx], sdB = rows[b.ridx];
      if ((sdA.qty !== null) !== (sdB.qty !== null)) return sdA.qty !== null ? -1 : 1;
      const wA = evalBar(a.cuts, sdA, kerf, interlock, gap).waste;
      const wB = evalBar(b.cuts, sdB, kerf, interlock, gap).waste;
      if (Math.abs(wA - wB) > 1e-6) return wA - wB;
      return barCutSig(a.cuts).localeCompare(barCutSig(b.cuts));
    });

    const bars = [], usedCounts = {};
    finalizedOrder.forEach(item => {
      const sd = rows[item.ridx];
      let cuts = item.cuts.map(c => ({ length: c.length, label: c.label, endStyle: c.endStyle, mat: c.mat }));
      const cutTotal = cuts.reduce((a, c) => a + c.length, 0), kerfTotal = kerf * cuts.length;
      let saving = 0, chains = [], gapCost = 0;
      if (interlock) {
        const a = arrangeBar(cuts, gap);
        cuts = a.cuts;
        saving = Math.round(a.saving * 100) / 100;
        chains = a.chains;
        chains.forEach(ch => { gapCost += ch.gapCost; });
      } else {
        cuts.forEach(c => { c.net = c.length; c.run = -1; c.pos = 0; c.runLen = 1; });
      }
      bars.push({
        stockRow: item.ridx,
        stockLabel: sd.label,
        stockLength: sd.length,
        usableLength: sd.usableLength,
        clampTail: sd.clampTail,
        isNewPurchase: sd.qty === null,
        cuts,
        cutTotal,
        kerfTotal,
        interlockSaving: saving,
        interlockGapCost: gapCost,
        chains,
        waste: Math.round((sd.usableLength - cutTotal - kerfTotal + saving) * 100) / 100
      });
      usedCounts[item.ridx] = (usedCounts[item.ridx] || 0) + 1;
    });

    const unfulCnt = {};
    bestWinner.unfulfilled.forEach(u => {
      const k = u.length + '|' + (u.label || '');
      unfulCnt[k] = (unfulCnt[k] || 0) + 1;
    });
    const unfulfilled = Object.keys(unfulCnt).map(k => {
      const sep = k.indexOf('|');
      return { length: Number(k.slice(0, sep)), label: k.slice(sep + 1), qtyMissing: unfulCnt[k] };
    });

    return { bars, unfulfilled, usedCounts };
  }

  // ---------- CẤP ĐỘ 3: GHÉP LỒNG BIÊN DẠNG 3D (36 ĐIỂM + XOAY TRỤC + ĐẢO ĐẦU + 2-OPT) ----------
  const N_CONTOUR = 36;
  const round2 = v => Math.round((Number(v) || 0) * 100) / 100;
  const zeroProfile = () => new Array(N_CONTOUR).fill(0);

  function normalizeEndArray(arr) {
    if (!Array.isArray(arr) || arr.length !== N_CONTOUR) return zeroProfile();
    const out = new Array(N_CONTOUR);
    for (let k = 0; k < N_CONTOUR; k++) {
      const v = Math.floor(Number(arr[k]) || 0);
      out[k] = v > 0 ? v : 0;
    }
    return out;
  }

  function parseSectionDims(profile, wExplicit, hExplicit, tExplicit) {
    let w = Number(wExplicit) || 0;
    let h = Number(hExplicit) || 0;
    let t = Number(tExplicit) || 0;
    const s = String(profile || '');
    if (!(w > 0 && h > 0)) {
      const mBox = s.match(/(\d+(?:[.,]\d+)?)\s*[xX\*×]\s*(\d+(?:[.,]\d+)?)(?:\s*[xX\*×]\s*(\d+(?:[.,]\d+)?))?/);
      if (mBox) {
        const a = parseFloat(mBox[1].replace(',', '.')) || 30;
        const b = parseFloat(mBox[2].replace(',', '.')) || 30;
        if (!w) w = Math.max(a, b);
        if (!h) h = Math.min(a, b);
        if (!t && mBox[3]) t = parseFloat(mBox[3].replace(',', '.')) || 1.5;
      } else {
        const mR = s.match(/(?:Ống|Ong|Phi|Ø|D)\s*(\d+(?:[.,]\d+)?)(?:\s*[xX\*×]\s*(\d+(?:[.,]\d+)?))?/i);
        if (mR) {
          const d = parseFloat(mR[1].replace(',', '.')) || 30;
          if (!w) w = d;
          if (!h) h = d;
          if (!t && mR[2]) t = parseFloat(mR[2].replace(',', '.')) || 1.4;
        }
      }
    }
    return { w: w || 30, h: h || w || 30, t: t || 1.5 };
  }

  function inferSectionType(profile, w, h, explicitSt) {
    if (explicitSt === 'round' || explicitSt === 'square' || explicitSt === 'rect' || explicitSt === 'other') {
      return explicitSt;
    }
    const p = String(profile || '');
    if (/ống|ong|phi|ø|\bd\s*\d+/i.test(p)) return 'round';
    if (/thép\s*[vuic]|chữ\s*[uvci]|\b[vuic]\d+/i.test(p)) return 'other';
    const dims = parseSectionDims(profile, w, h, 0);
    if (Math.abs(dims.w - dims.h) <= 1.2) return 'square';
    return 'rect';
  }

  function getValidRotSteps(sectionType, symmetric180) {
    if (sectionType === 'round') {
      const steps = [];
      for (let r = 0; r < N_CONTOUR; r++) steps.push(r);
      return steps;
    }
    if (sectionType === 'square') return [0, 9, 18, 27];
    if (sectionType === 'rect') return [0, 18];
    return symmetric180 ? [0, 18] : [0];
  }

  /**
   * Tự sinh mảng biên dạng 36 điểm (đơn vị 0.1mm, làm tròn xuống Math.floor an toàn)
   * cho chi tiết nhập tay hoặc nhập từ Excel:
   * - type: 'flat' | 'miter' | 'saddle'
   * - angleDeg: góc vát (độ so với mặt vuông 90°, vd 15, 22.5, 30, 45, 60)
   * - dimH, dimW: kích thước 2 cạnh tiết diện (mm)
   */
  function synthesizeEndProfile(type, angleDeg, dimH, dimW, options) {
    const opts = options || {};
    const kind = String(type || 'flat').toLowerCase();
    if (kind === 'flat' || kind === 'thang' || kind === 'vuong' || kind === '90' || !kind) {
      return zeroProfile();
    }
    const w = Math.max(1, Number(dimW) || Number(dimH) || 40);
    const h = Math.max(1, Number(dimH) || w);
    const st = opts.sectionType || (opts.isRound ? 'round' : (Math.abs(w - h) <= 1.2 ? 'square' : 'rect'));
    const out = new Array(N_CONTOUR);

    if (kind === 'saddle' || kind === 'ham_ech' || kind === 'cope') {
      const depth = Math.max(0.5, Number(opts.depthMm) || (w * 0.45));
      const offsetRad = ((Number(opts.offsetDeg) || 0) * Math.PI) / 180;
      for (let k = 0; k < N_CONTOUR; k++) {
        const phi = (k * 10 * Math.PI) / 180 - offsetRad;
        out[k] = Math.max(0, Math.floor(depth * Math.pow(Math.cos(phi), 2) * 10));
      }
      return out;
    }

    // Miter bevel at angleDeg (slope along axis 'x' -> dimW, or 'y' -> dimH)
    const ang = Math.max(0, Math.min(78, Number(angleDeg) || 45));
    if (ang < 0.5) return zeroProfile();
    const axis = opts.axis === 'y' ? 'y' : 'x';
    const invert = Boolean(opts.invert);
    const cutSpan = axis === 'y' ? h : w;
    const totalDepth = cutSpan * Math.tan((ang * Math.PI) / 180);

    for (let k = 0; k < N_CONTOUR; k++) {
      const phi = (k * 10 * Math.PI) / 180;
      const c = Math.cos(phi), s = Math.sin(phi);
      let coordNorm = axis === 'y' ? s : c;
      if (st !== 'round') {
        const lam = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (h / 2), 1e-6);
        coordNorm = axis === 'y'
          ? Math.max(-1, Math.min(1, (s * lam) / (h / 2)))
          : Math.max(-1, Math.min(1, (c * lam) / (w / 2)));
      }
      if (invert) coordNorm = -coordNorm;
      const u = (1 - coordNorm) * 0.5; // 0 tại mép nhô dài nhất, 1 tại mép thụt sâu nhất
      out[k] = Math.max(0, Math.floor(totalDepth * u * 10 + 1e-9));
    }
    return out;
  }

  function resolvePieceEndProfiles(part) {
    const dims = parseSectionDims(part.profile, part.w, part.h, part.t);
    const st = inferSectionType(part.profile, dims.w, dims.h, part.st || part.sectionType);
    let lp = Array.isArray(part.lp) && part.lp.length === N_CONTOUR ? normalizeEndArray(part.lp) : null;
    let rp = Array.isArray(part.rp) && part.rp.length === N_CONTOUR ? normalizeEndArray(part.rp) : null;

    const buildFromDesc = (desc, isRight) => {
      if (!desc) return null;
      if (typeof desc === 'object') {
        const cutSpan = desc.face === 'narrow' ? Math.min(dims.w, dims.h) : Math.max(dims.w, dims.h);
        return synthesizeEndProfile(desc.type || 'flat', desc.angleDeg, cutSpan, cutSpan, {
          axis: desc.axis || 'x',
          invert: Boolean(desc.invert),
          depthMm: desc.depthMm,
          offsetDeg: desc.offsetDeg,
          sectionType: st
        });
      }
      return null;
    };

    if (!lp && part.cutL) lp = buildFromDesc(part.cutL, false);
    if (!rp && part.cutR) rp = buildFromDesc(part.cutR, true);

    if (!lp && !rp) {
      const style = part.endStyle || part.end_style || 'thang';
      const matW = parseMat(part.mat) || Math.max(dims.w, dims.h);
      if (style === 'ke' && matW > 0) {
        lp = synthesizeEndProfile('miter', 45, matW, matW, { axis: 'x', invert: false, sectionType: st });
        rp = synthesizeEndProfile('miter', 45, matW, matW, { axis: 'x', invert: false, sectionType: st });
      } else if (style === 'ke1' && matW > 0) {
        lp = zeroProfile();
        rp = synthesizeEndProfile('miter', 45, matW, matW, { axis: 'x', invert: false, sectionType: st });
      }
    }

    return {
      st,
      w: dims.w,
      h: dims.h,
      t: dims.t,
      lp: lp || zeroProfile(),
      rp: rp || zeroProfile()
    };
  }

  /**
   * Xoay & đảo đầu biên dạng 36 điểm:
   * - flip = false: dịch vòng theo rotStep
   * - flip = true (đảo 180°): newL[k] = oldR[(36 - k) % 36], newR[k] = oldL[(36 - k) % 36], rồi dịch vòng rotStep
   */
  function getOrientedProfile(part, flip, rotStep) {
    const step = ((Math.round(rotStep || 0) % N_CONTOUR) + N_CONTOUR) % N_CONTOUR;
    const rawL = normalizeEndArray(part.lp);
    const rawR = normalizeEndArray(part.rp);
    const baseL = new Array(N_CONTOUR);
    const baseR = new Array(N_CONTOUR);

    if (flip) {
      for (let k = 0; k < N_CONTOUR; k++) {
        const mk = (N_CONTOUR - k) % N_CONTOUR;
        baseL[k] = rawR[mk];
        baseR[k] = rawL[mk];
      }
    } else {
      for (let k = 0; k < N_CONTOUR; k++) {
        baseL[k] = rawL[k];
        baseR[k] = rawR[k];
      }
    }

    if (step === 0) return { lp: baseL, rp: baseR, flip: Boolean(flip), rotStep: 0 };

    const outL = new Array(N_CONTOUR);
    const outR = new Array(N_CONTOUR);
    for (let k = 0; k < N_CONTOUR; k++) {
      const src = (k - step + N_CONTOUR) % N_CONTOUR;
      outL[k] = baseL[src];
      outR[k] = baseR[src];
    }
    return { lp: outL, rp: outR, flip: Boolean(flip), rotStep: step };
  }

  /**
   * Tính độ lồng cực đại không cắt phạm giữa đầu phải thanh A và đầu trái thanh B.
   */
  function calcInterlock(rightProfileA, leftProfileB, options) {
    const opts = options || {};
    const rA = rightProfileA || zeroProfile();
    const lB = leftProfileB || zeroProfile();
    let minGapTenth = Infinity;
    let maxGapTenth = -Infinity;

    for (let k = 0; k < N_CONTOUR; k++) {
      const gTenth = (rA[k] || 0) + (lB[k] || 0);
      if (gTenth < minGapTenth) minGapTenth = gTenth;
      if (gTenth > maxGapTenth) maxGapTenth = gTenth;
    }

    const rawOverlap = Math.max(0, round2(minGapTenth / 10));
    const maxGap = Math.max(0, round2(maxGapTenth / 10));
    const kerf = opts.kerf != null ? Number(opts.kerf) : 2;
    const commonKerf = opts.commonKerf != null ? Number(opts.commonKerf) : 0.2;
    const allowCommon = Boolean(opts.commonLine);
    const isCommonLine = allowCommon && rawOverlap > 0.5 && (maxGap - rawOverlap) <= 0.301;
    const effectiveKerf = isCommonLine ? commonKerf : kerf;
    const savedMm = round2(rawOverlap + (isCommonLine ? Math.max(0, kerf - commonKerf) : 0));

    return { rawOverlap, maxGap, effectiveKerf, isCommonLine, savedMm };
  }

  function buildUniqueOrientations(piece, interlockEnabled) {
    if (!interlockEnabled) {
      const ori0 = getOrientedProfile(piece, false, 0);
      return [{ flip: false, rotStep: 0, lp: ori0.lp, rp: ori0.rp }];
    }
    const rotSteps = getValidRotSteps(piece.st, Boolean(piece.symmetric180));
    const flips = piece.noFlip ? [false] : [false, true];
    const out = [];
    const seen = new Set();

    flips.forEach(flip => {
      rotSteps.forEach(rotStep => {
        const ori = getOrientedProfile(piece, flip, rotStep);
        const sig = ori.lp.join(',') + '|' + ori.rp.join(',');
        if (!seen.has(sig)) {
          seen.add(sig);
          out.push(ori);
        }
      });
    });
    return out;
  }

  function evalChainSequence(itemsWithOri, opts) {
    const headTrim = Number(opts.headTrim || 0);
    const interlockOn = Boolean(opts.interlock);
    const kerf = Number(opts.kerf || 0);
    let x = headTrim;
    let maxEnd = headTrim;
    let totalOverlap = 0;
    let totalEffectiveKerf = 0;
    let totalCommonSaving = 0;
    const placed = [];

    for (let i = 0; i < itemsWithOri.length; i++) {
      const entry = itemsWithOri[i];
      const piece = entry.piece;
      const ori = entry.ori;
      let link = { rawOverlap: 0, maxGap: 0, effectiveKerf: kerf, isCommonLine: false, savedMm: 0 };

      if (i > 0) {
        const prevEntry = itemsWithOri[i - 1];
        if (interlockOn) {
          link = calcInterlock(prevEntry.ori.rp, ori.lp, opts);
        }
        x = x + prevEntry.piece.length - link.rawOverlap + link.effectiveKerf;
        totalOverlap += link.rawOverlap;
        totalEffectiveKerf += link.effectiveKerf;
        if (link.isCommonLine) {
          totalCommonSaving += Math.max(0, kerf - link.effectiveKerf);
        }
      }

      const xStart = round2(x);
      const xEnd = round2(x + piece.length);
      if (xEnd > maxEnd) maxEnd = xEnd;

      placed.push({
        piece,
        ori,
        xStart,
        xEnd,
        overlapPrevMm: i > 0 ? link.rawOverlap : 0,
        effectiveKerfPrev: i > 0 ? link.effectiveKerf : 0,
        isCommonLinePrev: i > 0 ? link.isCommonLine : false,
        savedPrevMm: i > 0 ? link.savedMm : 0
      });
    }

    const barUsed = round2(maxEnd);
    const cutTotal = round2(itemsWithOri.reduce((a, e) => a + e.piece.length, 0));
    const savedTotal = round2(totalOverlap + totalCommonSaving);
    return { placed, barUsed, cutTotal, totalOverlap: round2(totalOverlap), totalEffectiveKerf: round2(totalEffectiveKerf), savedTotal };
  }

  // Viterbi DP: tìm tổ hợp (flip, rotStep) tối ưu toàn cục cho một chuỗi chi tiết đã sắp thứ tự
  function optimizeOrientationsViterbi(orderedPieces, opts) {
    const n = orderedPieces.length;
    if (!n) return { seq: [], barUsed: opts.headTrim || 0, savedTotal: 0, placed: [] };
    if (!opts.interlock) {
      const seq = orderedPieces.map(piece => ({ piece, ori: piece.orientations[0] }));
      return Object.assign({ seq }, evalChainSequence(seq, opts));
    }

    const headTrim = Number(opts.headTrim || 0);
    const kerf = Number(opts.kerf || 0);
    const dpCost = [];
    const parentIdx = [];

    const oriPenalty = (ori, posIdx) => ((n - posIdx) / n) * ((ori.flip ? 0.002 : 0) + (ori.rotStep ? 0.001 : 0));
    const firstOris = orderedPieces[0].orientations;
    dpCost.push(firstOris.map(ori => headTrim + orderedPieces[0].length + oriPenalty(ori, 0)));
    parentIdx.push(firstOris.map(() => -1));

    for (let i = 1; i < n; i++) {
      const prevOris = orderedPieces[i - 1].orientations;
      const curOris = orderedPieces[i].orientations;
      const prevCosts = dpCost[i - 1];
      const curCosts = new Array(curOris.length).fill(Infinity);
      const curParents = new Array(curOris.length).fill(0);

      for (let b = 0; b < curOris.length; b++) {
        const oriB = curOris[b];
        let bestVal = Infinity;
        let bestPrev = 0;
        for (let a = 0; a < prevOris.length; a++) {
          const link = calcInterlock(prevOris[a].rp, oriB.lp, opts);
          const stepCost = orderedPieces[i].length - link.rawOverlap + link.effectiveKerf + oriPenalty(oriB, i);
          const candCost = prevCosts[a] + stepCost;
          if (candCost < bestVal - 1e-6) {
            bestVal = candCost;
            bestPrev = a;
          }
        }
        curCosts[b] = bestVal;
        curParents[b] = bestPrev;
      }
      dpCost.push(curCosts);
      parentIdx.push(curParents);
    }

    const lastCosts = dpCost[n - 1];
    let bestLast = 0;
    for (let b = 1; b < lastCosts.length; b++) {
      if (lastCosts[b] < lastCosts[bestLast]) bestLast = b;
    }

    const chosenIdx = new Array(n);
    chosenIdx[n - 1] = bestLast;
    for (let i = n - 1; i >= 1; i--) {
      chosenIdx[i - 1] = parentIdx[i][chosenIdx[i]];
    }

    const seq = orderedPieces.map((piece, i) => ({ piece, ori: piece.orientations[chosenIdx[i]] }));
    const ev = evalChainSequence(seq, opts);
    return Object.assign({ seq }, ev);
  }

  // Stage 2 trong từng cây: hoán đổi vị trí / đảo đoạn con (2-opt) + Viterbi xoay/đảo tối ưu
  function optimizeSingleBarOrder(piecesList, usableLength, opts) {
    let bestPieces = piecesList.slice();
    let bestEval = optimizeOrientationsViterbi(bestPieces, opts);
    if (bestPieces.length <= 1 || !opts.interlock) return bestEval;

    const firstKey = bestPieces[0].shapeKey;
    if (firstKey && bestPieces.every(p => p.shapeKey === firstKey)) {
      return bestEval;
    }

    let improved = true;
    let pass = 0;
    const orderDeadline = Date.now() + 250;
    while (improved && pass < 6 && Date.now() <= orderDeadline) {
      improved = false;
      pass++;
      const n = bestPieces.length;
      for (let i = 0; i < n && Date.now() <= orderDeadline; i++) {
        for (let j = i + 1; j < n && Date.now() <= orderDeadline; j++) {
          if (bestPieces[i].shapeKey && bestPieces[i].shapeKey === bestPieces[j].shapeKey) continue;
          // Thử hoán đổi 2 phần tử
          const swapped = bestPieces.slice();
          const tmp = swapped[i]; swapped[i] = swapped[j]; swapped[j] = tmp;
          const evSwap = optimizeOrientationsViterbi(swapped, opts);
          if (evSwap.barUsed < bestEval.barUsed - 0.01) {
            bestPieces = swapped;
            bestEval = evSwap;
            improved = true;
            continue;
          }
          // Thử 2-opt đảo đoạn [i..j]
          if (j - i >= 2) {
            const rev = bestPieces.slice(0, i).concat(bestPieces.slice(i, j + 1).reverse(), bestPieces.slice(j + 1));
            const evRev = optimizeOrientationsViterbi(rev, opts);
            if (evRev.barUsed < bestEval.barUsed - 0.01) {
              bestPieces = rev;
              bestEval = evRev;
              improved = true;
            }
          }
        }
      }
    }
    return bestEval;
  }

  function cloneBarEvalWithPieces(templateEv, newPieces) {
    const placed = templateEv.placed.map((pl, idx) => Object.assign({}, pl, { piece: newPieces[idx] }));
    const seq = templateEv.seq ? templateEv.seq.map((s, idx) => ({ piece: newPieces[idx], ori: s.ori })) : placed.map(pl => ({ piece: pl.piece, ori: pl.ori }));
    return Object.assign({}, templateEv, { placed, seq });
  }

  function solveProfile3D(profilePieces, rows, kerf, interlock, gap, opts3D) {
    const headTrim = Number(opts3D.headTrim || 0);
    const commonLine = Boolean(opts3D.commonLine);
    const commonKerf = opts3D.commonKerf != null ? Number(opts3D.commonKerf) : 0.2;
    const deadline = opts3D.deadline || (Date.now() + 1500);
    const calcOpts = { headTrim, interlock, kerf, gap, commonLine, commonKerf };

    const oriCache = new Map();
    const enriched = profilePieces.map((raw, idx) => {
      const dims = resolvePieceEndProfiles(raw);
      const shapeKey = `${Number(raw.length)}|${dims.st}|${dims.lp.join(',')}|${dims.rp.join(',')}|${raw.noFlip ? 1 : 0}|${raw.symmetric180 ? 1 : 0}`;
      const pObj = {
        uid: idx,
        shapeKey,
        label: raw.label || '',
        profile: raw.profile || 'Chung',
        length: Number(raw.length),
        endStyle: raw.endStyle || raw.end_style || 'thang',
        mat: dims.w,
        st: dims.st,
        w: dims.w,
        h: dims.h,
        t: dims.t,
        lp: dims.lp,
        rp: dims.rp,
        symmetric180: Boolean(raw.symmetric180),
        noFlip: Boolean(raw.noFlip)
      };
      if (!oriCache.has(shapeKey)) {
        oriCache.set(shapeKey, buildUniqueOrientations(pObj, interlock));
      }
      pObj.orientations = oriCache.get(shapeKey);
      pObj.maxBevelDepth = Math.max(0, ...pObj.lp, ...pObj.rp) / 10;
      return pObj;
    });

    const finiteRows = [];
    const unlimitedRows = [];
    rows.forEach((sd, i) => {
      if (sd.qty !== null && sd.qty !== undefined) {
        for (let k = 0; k < sd.qty; k++) finiteRows.push({ ridx: i, sd });
      } else {
        unlimitedRows.push({ ridx: i, sd });
      }
    });
    finiteRows.sort((a, b) => (a.sd.priority - b.sd.priority) || (a.sd.usableLength - b.sd.usableLength));
    unlimitedRows.sort((a, b) => (a.sd.priority - b.sd.priority) || (b.sd.usableLength - a.sd.usableLength));

    function buildWithStrategy(mode) {
      const pool = enriched.slice().sort((a, b) => {
        if (mode === 'bevel_first') {
          const ba = a.maxBevelDepth > 0.2 ? 1 : 0, bb = b.maxBevelDepth > 0.2 ? 1 : 0;
          if (ba !== bb) return bb - ba;
        }
        return b.length - a.length;
      });
      const finiteAvail = finiteRows.slice();
      const unfulfilled = [];
      const rawBars = [];

      while (pool.length) {
        let binChoice = null;
        if (finiteAvail.length) {
          const maxLen = Math.max(...pool.map(p => p.length));
          const fitIdx = finiteAvail.findIndex(f => headTrim + maxLen <= f.sd.usableLength + 0.01);
          if (fitIdx >= 0) {
            binChoice = finiteAvail.splice(fitIdx, 1)[0];
          } else {
            const anyFitIdx = finiteAvail.findIndex(f => pool.some(p => headTrim + p.length <= f.sd.usableLength + 0.01));
            if (anyFitIdx >= 0) binChoice = finiteAvail.splice(anyFitIdx, 1)[0];
          }
        }
        if (!binChoice) {
          const maxFitUnlim = unlimitedRows.find(u => pool.some(p => headTrim + p.length <= u.sd.usableLength + 0.01));
          binChoice = maxFitUnlim;
        }
        if (!binChoice) {
          pool.forEach(p => unfulfilled.push({ length: p.length, label: p.label }));
          break;
        }

        const usable = binChoice.sd.usableLength;
        const seedIdx = pool.findIndex(p => headTrim + p.length <= usable + 0.01);
        if (seedIdx < 0) {
          const bad = pool.shift();
          unfulfilled.push({ length: bad.length, label: bad.label });
          continue;
        }

        const seedPiece = pool.splice(seedIdx, 1)[0];
        let barPieces = [seedPiece];
        let seqEntries = [{ piece: seedPiece, ori: seedPiece.orientations[0] }];
        let curEval = evalChainSequence(seqEntries, calcOpts);

        const fillGreedyPass = () => {
          while (pool.length) {
            const remSpace = usable - curEval.barUsed;
            if (remSpace < -0.01) break;
            let bestCand = null;
            const seenShapes = new Set();
            const firstPlaced = curEval.placed[0];
            const lastPlaced = curEval.placed[curEval.placed.length - 1];

            for (let i = 0; i < pool.length; i++) {
              const candPiece = pool[i];
              if (seenShapes.has(candPiece.shapeKey)) continue;
              seenShapes.add(candPiece.shapeKey);
              if (candPiece.length - candPiece.maxBevelDepth * 2 > remSpace + kerf + 0.5) continue;

              for (let oi = 0; oi < candPiece.orientations.length; oi++) {
                const candOri = candPiece.orientations[oi];

                // Thử nối vào đuôi phải
                const linkRight = interlock ? calcInterlock(lastPlaced.ori.rp, candOri.lp, calcOpts) : { rawOverlap: 0, effectiveKerf: kerf, savedMm: 0 };
                const addCostRight = candPiece.length - linkRight.rawOverlap + linkRight.effectiveKerf;
                if (addCostRight <= remSpace + 0.01) {
                  const scoreR = linkRight.savedMm * 4 + candPiece.length * 0.05;
                  if (!bestCand || scoreR > bestCand.score + 1e-6) {
                    bestCand = { poolIdx: i, pos: 'append', ori: candOri, score: scoreR };
                  }
                }

                // Thử nối vào đầu trái
                if (interlock && candPiece.maxBevelDepth > 0.2) {
                  const linkLeft = calcInterlock(candOri.rp, firstPlaced.ori.lp, calcOpts);
                  const addCostLeft = candPiece.length - linkLeft.rawOverlap + linkLeft.effectiveKerf;
                  if (addCostLeft <= remSpace + 0.01) {
                    const scoreL = linkLeft.savedMm * 4 + candPiece.length * 0.05;
                    if (!bestCand || scoreL > bestCand.score + 1e-6) {
                      bestCand = { poolIdx: i, pos: 'prepend', ori: candOri, score: scoreL };
                    }
                  }
                }
              }
            }

            if (!bestCand) break;
            const chosenPiece = pool.splice(bestCand.poolIdx, 1)[0];
            const chosenEntry = { piece: chosenPiece, ori: bestCand.ori };
            if (bestCand.pos === 'prepend') {
              barPieces.unshift(chosenPiece);
              seqEntries.unshift(chosenEntry);
            } else {
              barPieces.push(chosenPiece);
              seqEntries.push(chosenEntry);
            }
            curEval = evalChainSequence(seqEntries, calcOpts);
            if (curEval.barUsed > usable + 0.01) {
              if (bestCand.pos === 'prepend') {
                barPieces.shift();
                seqEntries.shift();
              } else {
                barPieces.pop();
                seqEntries.pop();
              }
              pool.push(chosenPiece);
              curEval = evalChainSequence(seqEntries, calcOpts);
              break;
            }
          }
        };

        fillGreedyPass();
        let finalEv = optimizeSingleBarOrder(barPieces, usable, calcOpts);
        // Nếu Viterbi lồng sâu hơn giúp thừa thêm chỗ trống, lấp tiếp phôi còn lại
        if (pool.length && finalEv.barUsed < curEval.barUsed - 0.5) {
          barPieces = finalEv.placed.map(pl => pl.piece);
          seqEntries = finalEv.placed.map(pl => ({ piece: pl.piece, ori: pl.ori }));
          curEval = finalEv;
          const prevLen = barPieces.length;
          fillGreedyPass();
          if (barPieces.length > prevLen) {
            finalEv = optimizeSingleBarOrder(barPieces, usable, calcOpts);
          }
        }
        const finalPieces = finalEv.placed.map(pl => pl.piece);
        rawBars.push({ ridx: binChoice.ridx, sd: binChoice.sd, pieces: finalPieces, ev: finalEv });

        // Nhân bản nhanh cây mẫu tối ưu khi dùng cây nguyên không giới hạn và pool còn đủ bản sao
        if ((binChoice.sd.qty === null || binChoice.sd.qty === undefined) && pool.length >= finalPieces.length && finalPieces.length >= 2) {
          const needCounts = new Map();
          for (let k = 0; k < finalPieces.length; k++) {
            const sk = finalPieces[k].shapeKey;
            needCounts.set(sk, (needCounts.get(sk) || 0) + 1);
          }
          while (pool.length >= finalPieces.length) {
            const availCounts = new Map();
            for (let i = 0; i < pool.length; i++) {
              const sk = pool[i].shapeKey;
              if (needCounts.has(sk)) availCounts.set(sk, (availCounts.get(sk) || 0) + 1);
            }
            let canClone = true;
            for (const [sk, cnt] of needCounts.entries()) {
              if ((availCounts.get(sk) || 0) < cnt) { canClone = false; break; }
            }
            if (!canClone) break;

            const clonedPieces = new Array(finalPieces.length);
            for (let k = 0; k < finalPieces.length; k++) {
              const sk = finalPieces[k].shapeKey;
              const matchIdx = pool.findIndex(x => x.shapeKey === sk);
              clonedPieces[k] = pool.splice(matchIdx, 1)[0];
            }
            rawBars.push({
              ridx: binChoice.ridx,
              sd: binChoice.sd,
              pieces: clonedPieces,
              ev: cloneBarEvalWithPieces(finalEv, clonedPieces)
            });
          }
        }
      }

      // Giai đoạn 2 liên cây: dồn phôi từ cây dư nhiều sang cây trước để giảm số cây
      let consolidated = true;
      let iter = 0;
      while (consolidated && iter < 6 && Date.now() <= deadline) {
        consolidated = false;
        iter++;
        for (let srcIdx = rawBars.length - 1; srcIdx >= 1; srcIdx--) {
          const srcBar = rawBars[srcIdx];
          for (let pi = srcBar.pieces.length - 1; pi >= 0; pi--) {
            const moving = srcBar.pieces[pi];
            let moved = false;
            for (let dstIdx = 0; dstIdx < rawBars.length; dstIdx++) {
              if (dstIdx === srcIdx) continue;
              const dstBar = rawBars[dstIdx];
              const trialPieces = dstBar.pieces.concat([moving]);
              const evTrial = optimizeSingleBarOrder(trialPieces, dstBar.sd.usableLength, calcOpts);
              if (evTrial.barUsed <= dstBar.sd.usableLength + 0.01) {
                if (srcBar.pieces.length === 1 || evTrial.savedTotal >= dstBar.ev.savedTotal) {
                  dstBar.pieces = trialPieces;
                  dstBar.ev = evTrial;
                  srcBar.pieces.splice(pi, 1);
                  if (srcBar.pieces.length === 0) {
                    rawBars.splice(srcIdx, 1);
                  } else {
                    srcBar.ev = optimizeSingleBarOrder(srcBar.pieces, srcBar.sd.usableLength, calcOpts);
                  }
                  consolidated = true;
                  moved = true;
                  break;
                }
              }
            }
            if (moved) break;
          }
        }
      }

      const totalSavedMm = round2(rawBars.reduce((a, b) => a + b.ev.savedTotal, 0));
      const totalWaste = round2(rawBars.reduce((a, b) => a + Math.max(0, b.sd.usableLength - b.ev.barUsed), 0));
      return { rawBars, unfulfilled, totalSavedMm, totalWaste };
    }

    let bestPlan = buildWithStrategy('longest_first');
    if (interlock && Date.now() <= deadline) {
      const altPlan = buildWithStrategy('bevel_first');
      const bestScore = bestPlan.unfulfilled.length * 1e9 + bestPlan.rawBars.length * 1e5 - bestPlan.totalSavedMm;
      const altScore = altPlan.unfulfilled.length * 1e9 + altPlan.rawBars.length * 1e5 - altPlan.totalSavedMm;
      if (altScore < bestScore - 0.1) bestPlan = altPlan;
    }

    const bars = [];
    const usedCounts = {};
    bestPlan.rawBars.forEach(item => {
      const sd = item.sd;
      const ev = item.ev;
      const cuts = ev.placed.map((pl, idx) => ({
        length: pl.piece.length,
        label: pl.piece.label,
        endStyle: pl.piece.endStyle,
        mat: pl.piece.mat,
        st: pl.piece.st,
        w: pl.piece.w,
        h: pl.piece.h,
        t: pl.piece.t,
        lp: pl.ori.lp,
        rp: pl.ori.rp,
        flip: pl.ori.flip,
        rotStep: pl.ori.rotStep,
        xStart: pl.xStart,
        xEnd: pl.xEnd,
        overlapPrevMm: pl.overlapPrevMm,
        effectiveKerfPrev: pl.effectiveKerfPrev,
        isCommonLinePrev: pl.isCommonLinePrev,
        savedPrevMm: pl.savedPrevMm,
        run: pl.overlapPrevMm > 0.2 ? 0 : -1,
        pos: idx,
        net: round2(pl.piece.length - pl.overlapPrevMm)
      }));

      const waste = round2(Math.max(0, sd.usableLength - ev.barUsed));
      bars.push({
        stockRow: item.ridx,
        stockLabel: sd.label,
        stockLength: sd.length,
        usableLength: sd.usableLength,
        clampTail: sd.clampTail,
        headTrim,
        barUsed: ev.barUsed,
        isNewPurchase: sd.qty === null,
        is3DMode: true,
        cuts,
        chains: [],
        cutTotal: ev.cutTotal,
        kerfTotal: ev.totalEffectiveKerf,
        interlockSaving: ev.savedTotal,
        interlockGapCost: 0,
        waste
      });
      usedCounts[item.ridx] = (usedCounts[item.ridx] || 0) + 1;
    });

    const unfulCnt = {};
    bestPlan.unfulfilled.forEach(u => {
      const k = u.length + '|' + (u.label || '');
      unfulCnt[k] = (unfulCnt[k] || 0) + 1;
    });
    const unfulfilled = Object.keys(unfulCnt).map(k => {
      const sep = k.indexOf('|');
      return { length: Number(k.slice(0, sep)), label: k.slice(sep + 1), qtyMissing: unfulCnt[k] };
    });

    return { bars, unfulfilled, usedCounts };
  }

  /**
   * Sinh tọa độ SVG 2D cho từng đoạn cắt từ mảng biên dạng 36 điểm (Mặt đứng 0° hoặc Mặt bằng 90°)
   * Không bao giờ trả NaN.
   */
  function projectProfileContour2D(part, viewMode, flip, rotStep) {
    const L = Math.max(1, Number(part.length) || Number(part.l) || 100);
    const dims = parseSectionDims(part.profile, part.w, part.h, part.t);
    const st = inferSectionType(part.profile, dims.w, dims.h, part.st || part.sectionType);
    const xStart = Number(part.xStart) || 0;
    const ori = (Array.isArray(part.lp) && part.lp.length === N_CONTOUR && flip == null && rotStep == null)
      ? { lp: normalizeEndArray(part.lp), rp: normalizeEndArray(part.rp) }
      : getOrientedProfile({ lp: part.lp || zeroProfile(), rp: part.rp || zeroProfile() }, Boolean(flip), rotStep || 0);

    const view = viewMode === 'top' ? 'top' : 'front';
    const H = view === 'top' ? dims.h : dims.w;
    const safeH = Math.max(10, H || 30);

    // Mặt đứng 0°: quét dọc trục X (từ 0° -> 180° mặt trước, 360° -> 180° mặt sau)
    // Mặt bằng 90°: quét dọc trục Y (từ 90° -> 270° nửa trên, 90° -> -90° nửa dưới)
    const sampleCount = 19; // 0..180 deg in 10 deg increments
    const frontIndices = [];
    const backIndices = [];
    for (let s = 0; s < sampleCount; s++) {
      if (view === 'front') {
        frontIndices.push(s);
        backIndices.push((N_CONTOUR - s) % N_CONTOUR);
      } else {
        frontIndices.push((9 + s) % N_CONTOUR);
        backIndices.push((9 - s + N_CONTOUR) % N_CONTOUR);
      }
    }

    const yAtStep = (s) => {
      const ang = (s * 10 * Math.PI) / 180;
      if (st === 'round') {
        return round2(safeH * 0.5 * (1 - Math.cos(ang)));
      }
      // Rect/square perimeter Y coordinate normalized from top (0) to bottom (safeH)
      const c = Math.cos(ang), sn = Math.sin(ang);
      const halfA = safeH / 2;
      const halfB = (view === 'top' ? dims.w : dims.h) / 2;
      const lam = 1 / Math.max(Math.abs(c) / Math.max(halfA, 1), Math.abs(sn) / Math.max(halfB, 1), 1e-6);
      const val = Math.max(-halfA, Math.min(halfA, c * lam));
      return round2(halfA - val);
    };

    const leftFront = [];
    const rightFront = [];
    const leftBack = [];
    const rightBack = [];

    for (let s = 0; s < sampleCount; s++) {
      const kf = frontIndices[s];
      const kb = backIndices[s];
      const y = yAtStep(s);
      const lfMm = Math.min(L * 0.95, Math.max(0, (ori.lp[kf] || 0) / 10));
      const rfMm = Math.min(L * 0.95, Math.max(0, (ori.rp[kf] || 0) / 10));
      const lbMm = Math.min(L * 0.95, Math.max(0, (ori.lp[kb] || 0) / 10));
      const rbMm = Math.min(L * 0.95, Math.max(0, (ori.rp[kb] || 0) / 10));

      leftFront.push({ x: round2(xStart + lfMm), y });
      rightFront.push({ x: round2(xStart + L - rfMm), y });
      leftBack.push({ x: round2(xStart + lbMm), y });
      rightBack.push({ x: round2(xStart + L - rbMm), y });
    }

    // Proper clockwise boundary: top-to-bottom along rightFront, bottom-to-top along leftFront
    const polyClosed = [];
    for (let i = 0; i < rightFront.length; i++) polyClosed.push(rightFront[i]);
    for (let i = leftFront.length - 1; i >= 0; i--) polyClosed.push(leftFront[i]);

    return {
      viewMode: view,
      st,
      w: dims.w,
      h: dims.h,
      t: dims.t,
      viewHeight: safeH,
      xStart: round2(xStart),
      xEnd: round2(xStart + L),
      polygonPts: polyClosed,
      leftFront,
      rightFront,
      leftBack,
      rightBack
    };
  }

  // ---------- giải cả đơn ----------
  function solve(data, isBaseline) {
    const t0 = Date.now();
    const overallDeadline = t0 + (isBaseline ? 70 : 320);
    const interlock = !!data.interlock, gap = interlock ? (data.gap || 0) : 0;
    const commonLine = Boolean(data.commonLine);
    const commonKerf = data.commonKerf != null ? Number(data.commonKerf) : 0.2;
    const headTrim = Number(data.headTrim || 0);
    const has3DParts = Boolean(
      data.use3DSolver ||
      commonLine ||
      headTrim > 0 ||
      (data.parts || []).some(p => Array.isArray(p.lp) || Array.isArray(p.rp) || p.st || p.cutL || p.cutR)
    );
    const baseInput = interlock && !isBaseline ? JSON.parse(JSON.stringify(data)) : null;
    const rawStock = (data.stock || []).map((sd, i) => {
      const clampTail = sd.clampTail || 0;
      return { label: sd.label, length: sd.length, clampTail, usableLength: sd.length - clampTail, qty: (sd.qty === undefined || sd.qty === null || sd.qty === '') ? null : sd.qty, priority: sd.priority === undefined ? i : sd.priority, profile: sd.profile || 'Chung' };
    });
    const kerf = data.kerf || 0, pieces = [];
    (data.parts || []).forEach(p => {
      for (let i = 0; i < (p.qty || 1); i++) {
        pieces.push({
          length: p.length,
          label: p.label || '',
          profile: p.profile || 'Chung',
          endStyle: p.end_style || p.endStyle || 'thang',
          mat: p.mat || '',
          st: p.st || p.sectionType,
          w: p.w,
          h: p.h,
          t: p.t,
          lp: p.lp,
          rp: p.rp,
          cutL: p.cutL,
          cutR: p.cutR,
          symmetric180: Boolean(p.symmetric180),
          noFlip: Boolean(p.noFlip)
        });
      }
    });
    const profiles = [...new Set(pieces.map(p => p.profile).concat(rawStock.map(s => s.profile)))].sort();
    const allBars = [], allUnf = [], byStockType = [];
    profiles.forEach(profile => {
      const pp = pieces.filter(p => p.profile === profile), ps = rawStock.filter(s => s.profile === profile);
      if (!pp.length) return;
      if (!ps.length) { pp.forEach(p => allUnf.push({ length: p.length, label: p.label, profile, qtyMissing: 1 })); return; }
      const profDeadline = Math.min(overallDeadline, Date.now() + (isBaseline ? 50 : 220));
      const res = has3DParts
        ? solveProfile3D(pp, ps, kerf, interlock, gap, { deadline: profDeadline, headTrim, commonLine, commonKerf })
        : solveProfile(pp, ps, kerf, interlock, gap, {
            offcutThreshold: data.offcutThreshold,
            deadline: profDeadline,
            isBaseline: Boolean(isBaseline)
          });
      res.bars.forEach(b => { b.profile = profile; allBars.push(b); });
      res.unfulfilled.forEach(u => { u.profile = profile; allUnf.push(u); });
      ps.forEach((sd, i) => byStockType.push({ profile, label: sd.label, length: sd.length, usableLength: sd.usableLength, clampTail: sd.clampTail, availableQty: sd.qty, usedQty: res.usedCounts[i] || 0 }));
    });
    allBars.forEach((b, i) => { b.barNo = i + 1; });
    let totalWaste = 0, totalPiecesCut = 0, totalNewBars = 0, totalExistingUsed = 0;
    allBars.forEach(b => { totalWaste = Math.round((totalWaste + b.waste) * 100) / 100; totalPiecesCut += b.cuts.length; if (b.isNewPurchase) totalNewBars++; else totalExistingUsed++; });
    const patterns = [], pIdx = {};
    allBars.forEach(b => {
      let key;
      if (b.is3DMode) {
        const seqSig = b.cuts.map(c => `${c.label || ''}:${c.length}:${c.flip ? 1 : 0}:${c.rotStep || 0}:${c.xStart}`).join(',');
        key = [b.profile, b.stockLabel, b.stockLength, b.isNewPurchase, seqSig].join('|');
      } else {
        const lc = {}; b.cuts.forEach(c => { const k2 = (c.label || '') + '/' + c.length + '/' + (c.endStyle || 'thang') + '/' + (c.mat || ''); lc[k2] = (lc[k2] || 0) + 1; });
        key = [b.profile, b.stockLabel, b.stockLength, b.isNewPurchase, Object.keys(lc).sort().map(k => k + ':' + lc[k]).join(',')].join('|');
      }
      if (key in pIdx) { const p = patterns[pIdx[key]]; p.count++; p.barNos.push(b.barNo); return; }
      pIdx[key] = patterns.length;
      const cuts = (b.interlockSaving > 0 || b.is3DMode) ? b.cuts.slice() : b.cuts.slice().sort((x, y) => y.length - x.length);
      patterns.push({ profile: b.profile, stockLabel: b.stockLabel, stockLength: b.stockLength, usableLength: b.usableLength, clampTail: b.clampTail, headTrim: b.headTrim || 0, barUsed: b.barUsed, is3DMode: Boolean(b.is3DMode), isNewPurchase: b.isNewPurchase,
        cuts, chains: b.chains, interlockSaving: b.interlockSaving, interlockGapCost: b.interlockGapCost, cutTotal: b.cutTotal, kerfTotal: b.kerfTotal, waste: b.waste, count: 1, barNos: [b.barNo] });
    });
    const usageStatsOf = list => {
      const s = { totalNominalLength: 0, totalCutLength: 0, totalInterlockSaving: 0, totalInterlockGapCost: 0, totalKerfLength: 0, totalClampTailLength: 0, totalWasteLength: 0 };
      list.forEach(b => { s.totalNominalLength += b.stockLength; s.totalCutLength += b.cutTotal - b.interlockSaving; s.totalInterlockSaving = round2(s.totalInterlockSaving + b.interlockSaving); s.totalInterlockGapCost += b.interlockGapCost; s.totalKerfLength += b.kerfTotal; s.totalClampTailLength += b.clampTail; s.totalWasteLength = Math.round((s.totalWasteLength + b.waste) * 100) / 100; });
      return s;
    };
    const summaryByProfile = [];
    profiles.forEach(profile => {
      const pb = allBars.filter(b => b.profile === profile), pu = allUnf.filter(u => u.profile === profile);
      if (!pb.length && !pu.length) return;
      const lt = {}; pb.forEach(b => b.cuts.forEach(c => { lt[c.length] = (lt[c.length] || 0) + 1; }));
      const byLength = Object.keys(lt).map(Number).sort((a, b) => b - a).map(L => ({ length: L, qty: lt[L] }));
      summaryByProfile.push({ profile, totalBars: pb.length, newBars: pb.filter(b => b.isNewPurchase).length, byLength, totalPieces: byLength.reduce((a, x) => a + x.qty, 0), unfulfilled: pu, usageStats: usageStatsOf(pb) });
    });
    let interlockWarnings = [];
    if (interlock && !has3DParts) {
      const miss = {};
      pieces.forEach(p => { if ((p.endStyle === 'ke' || p.endStyle === 'ke1') && parseTypeKey(typeKey(p.length, p, true, gap)).style === 'thang') { const k = p.length + '|' + p.endStyle + '|' + p.mat; miss[k] = (miss[k] || 0) + 1; } });
      interlockWarnings = Object.keys(miss).map(k => { const a = k.split('|'); return { length: Number(a[0]), endStyle: a[1], mat: a[2], qty: miss[k], reason: gap > 0 && parseMat(a[2]) > 0 ? 'gap' : 'mat' }; });
    }
    const stats = usageStatsOf(allBars);
    let compare = null;
    if (baseInput && stats.totalInterlockSaving > 0) { baseInput.interlock = false; const base = solve(baseInput, true); compare = { bars: base.bars.length, newBars: base.totalNewBars, waste: base.totalWaste }; }
    if (!isBaseline) { KHO_DP.n = 0; KHO_DP.a = KHO_DP.b = null; KHO_DP.pick = []; } // trả vùng nhớ tạm của bestTypedDP
    return { kerf, gap, headTrim, commonLine, commonKerf, interlock, interlockWarnings, compare, byStockType, totalNewBars, totalExistingUsed, totalWaste, totalPiecesCut, unfulfilled: allUnf, bars: allBars, patterns, summaryByProfile, usageStats: stats, ms: Date.now() - t0 };
  }

  // ---------- hình học 1 cây để vẽ ----------
  function layoutBar(pattern, kerf, gap, matMacDinh) {
    if (pattern && pattern.is3DMode && Array.isArray(pattern.cuts) && pattern.cuts.length && pattern.cuts[0].xStart != null) {
      const out = pattern.cuts.map(c => {
        const w = c.w || parseMat(c.mat) || matMacDinh || 40;
        const x0 = Number(c.xStart) || 0;
        const x1 = Number(c.xEnd) || (x0 + c.length);
        const eL = c.lp && Math.max(...c.lp) > 2 ? 'M' : 'S';
        const eR = c.rp && Math.max(...c.rp) > 2 ? 'M' : 'S';
        return {
          c,
          w,
          eL,
          eR,
          run: c.run != null ? c.run : -1,
          xb0: x0,
          xt0: x0,
          xb1: x1,
          xt1: x1,
          xStart: x0,
          xEnd: x1,
          lp: c.lp,
          rp: c.rp,
          flip: Boolean(c.flip),
          rotStep: c.rotStep || 0,
          overlapPrevMm: c.overlapPrevMm || 0,
          isCommonLinePrev: Boolean(c.isCommonLinePrev),
          savedPrevMm: c.savedPrevMm || 0
        };
      });
      const end = out.length ? Math.max(...out.map(g => g.xEnd)) : 0;
      return { pieces: out, end, usable: pattern.usableLength, stock: pattern.stockLength, clamp: pattern.clampTail, headTrim: pattern.headTrim || 0 };
    }

    const out = []; let x = 0, prev = null;
    const flip = e => e === 'B' ? 'T' : 'B';
    pattern.cuts.forEach(c => {
      const w = parseMat(c.mat) || 0, chained = c.run >= 0 && c.pos > 0 && prev && prev.run === c.run;
      let eL, eR;
      if (c.endStyle === 'ke' && w > 0) {
        eL = chained ? flip(prev.eR) : 'B'; eR = eL;
      } else if (c.endStyle === 'ke1' && w > 0) {
        if (chained) { eL = flip(prev.eR); eR = 'S'; } else { eL = 'S'; eR = 'B'; }
      } else { eL = 'S'; eR = 'S'; }
      if (chained) x = Math.min(prev.xb1, prev.xt1) + gap + kerf;
      else if (prev) x = Math.max(prev.xb1, prev.xt1) + kerf;
      const nB = (eL === 'T' ? 1 : 0) + (eR === 'T' ? 1 : 0), nT = (eL === 'B' ? 1 : 0) + (eR === 'B' ? 1 : 0);
      const xb0 = x + (eL === 'T' ? w : 0), xt0 = x + (eL === 'B' ? w : 0);
      const g = { c, w: w || matMacDinh || 40, eL, eR, run: c.run, xb0, xt0, xb1: xb0 + c.length - nB * w, xt1: xt0 + c.length - nT * w };
      out.push(g); prev = g;
    });
    const end = prev ? Math.max(prev.xb1, prev.xt1) : 0;
    return { pieces: out, end, usable: pattern.usableLength, stock: pattern.stockLength, clamp: pattern.clampTail };
  }

  // ---------- đọc ô "Dán nhanh danh sách" (viết lại 12/11/2026 sau vòng test 2: T2-01..03; sửa tiếp vòng 3: T3-01..05) ----------
  // Luật gốc: KHÔNG ĐOÁN — hiểu sai im lặng là thợ cắt sai vật tư. Mỗi dòng dán (không rỗng) rơi vào đúng một nhóm:
  //   chac  đọc chắc: có dấu nhân rõ (x X × *), hoặc có chữ chỉ số lượng (sl, cái, thanh, cây, đoạn), hoặc đúng 2 ô số
  //         cách nhau bằng TAB (Excel: dài<TAB>số lượng), hoặc cả dòng chỉ có 1 con số (= 1 thanh)
  //   hoi   mơ hồ: 2 số không có dấu nhân ("1200 800", "1200,5", "1200;5", "1200 - 5"), số lẻ không rõ mm hay mét ("1.5 x 3"),
  //         "1200,50 x 2", số lượng lớn hơn hoặc bằng chiều dài hay trên 500 ("5x1200", "100 x 3000", "600 x 600": T3-02),
  //         dòng có cả cỡ ống lẫn chiều dài ("1200x5 40x40", "hộp 40x40 1200x5": T3-01), số thứ tự đứng lẻ ("1. 1200 x 5": T3-03),
  //         chữ + số không có dấu nhân ("Chân 1450 4": T3-04)… → kèm các cách hiểu (cach) để thợ bấm chọn, không tự thêm
  //   loi   không đọc được: dòng cộng tổng, đơn vị khác mm, 3 số trở lên không dấu nhân, chữ số kiểu lạ…
  //   bo    dòng chỉ có chữ (tiêu đề Excel) → bỏ qua, có ghi lại từng dòng (không dòng nào được biến mất im lặng: T3-05)
  // Số kiểu Việt: dấu chấm ngăn nghìn (1.200 = 1200), dấu phẩy là số lẻ (60,5). Không nhận "ke" ở đây (đầu cắt chọn ở bảng).
  // Chữ số toàn góc (１２００ｘ５) được đổi về chữ thường trước khi đọc. Danh sách đánh số ("1. 1200 x 5", "2) 800x3"…) chỉ đọc chắc
  // khi có ít nhất 2 dòng đánh số liền nhau tăng dần; Excel 3 cột số không tiêu đề chỉ đọc chắc khi cột đầu là 1, 2, 3… (stt).
  // Trả { chac: [{ dong, chu, ds, stt }], hoi: [{ dong, chu, tho, kieu, cach: [{ ma, ds }], stt, ghi }], loi: [{ dong, chu, tho, goi }],
  //        bo: [{ dong, chu }], boQua, ds } — ds = gộp các món đọc chắc; mỗi món { L, sl, ten, canh: ['dai' | 'ngan' | 'nhieu'] }
  // (canh = bất thường vẫn cho thêm: dài hơn cây lớn nhất tuy.cayMax, ngắn dưới 10 mm, số lượng trên 500).
  // stt = 'so' đã bỏ số thứ tự đầu dòng · 'cot' đã bỏ cột số thứ tự. ghi = 'co' dòng có vẻ kèm cỡ ống.
  // Mã cách hiểu: sl = dài × số lượng · hai = 2 thanh riêng · le = số lẻ sau dấu phẩy · nghin = dấu ngăn nghìn ·
  //   mm / met = số lẻ tính bằng mm hay mét · dao = đảo lại (số lớn là chiều dài) · giu = giữ như đã ghi · roi / roi1 = tách thành nhiều món ·
  //   boco = bỏ phần cỡ ống · stt = bỏ số thứ tự đầu dòng · mot = 1 thanh
  const DAN_SO = '(\\d+(?:\\.\\d+)*(?:,\\d+)?)';
  const DAN_DV = '(?:cái|cai|thanh|cây|cay|đoạn|doan|pcs|pc|c)';
  const DAN_NHAN = '[xX×\\u2715\\u2716хХ*]';
  const DAN_DUOI = '(?![\\p{L}\\d])(?:\\s+(\\D+))?$';
  const DAN_X = new RegExp('^' + DAN_SO + '\\s*(?:mm)?\\s*' + DAN_NHAN + '\\s*(?:sl\\s*:?\\s*)?(\\d+)\\s*' + DAN_DV + '?' + DAN_DUOI, 'iu');
  // "5 x 1200mm": chữ mm gắn vào số nào thì số đó là chiều dài (T3-04)
  const DAN_XM = new RegExp('^(\\d+)\\s*' + DAN_DV + '?\\s*' + DAN_NHAN + '\\s*' + DAN_SO + '\\s*mm' + DAN_DUOI, 'iu');
  const DAN_SL = new RegExp('^' + DAN_SO + '\\s*(?:mm)?\\s+sl\\s*:?\\s*(\\d+)\\s*' + DAN_DV + '?' + DAN_DUOI, 'iu');
  const DAN_DVQ = new RegExp('^' + DAN_SO + '\\s*(?:mm)?\\s+(\\d+)\\s*' + DAN_DV + DAN_DUOI, 'iu');
  const DAN_C = new RegExp('^(\\d+)\\s*' + DAN_DV + '\\s+(?:dài\\s*|dai\\s*)?' + DAN_SO + '\\s*(?:mm)?(?:\\s+(\\D+))?$', 'iu');
  const DAN_T = new RegExp('^' + DAN_SO + '\\s*(?:mm)?(?:\\s+|\\s*-\\s*)(\\d+)$', 'iu');
  const DAN_B = new RegExp('^' + DAN_SO + '\\s*(?:mm)?(?:\\s+(\\D+))?$', 'iu');
  const DAN_GON = new RegExp('^' + DAN_SO + '(?:mm)?' + DAN_NHAN + '\\d+' + DAN_DV + '?$', 'iu');
  const DAN_SAU_NHAN = new RegExp('^\\s*(?:mm)?\\s*' + DAN_NHAN, 'i');
  const DAN_TRUOC_NHAN = new RegExp('(?:' + DAN_NHAN + '|sl\\s*:?)$', 'i');
  const DAN_CO_MM = new RegExp('^' + DAN_SO + '\\s*mm', 'i');
  const DAN_O_SO = /^(\d+(?:\.\d+)*(?:,\d+)*)\s*(?:mm)?$/i;
  const DAN_O_SL = new RegExp('^(\\d+(?:\\.\\d{3})*)\\s*' + DAN_DV + '?$', 'i');
  // nhãn ghi rõ vai: "Dài: 1200, SL: 5" · "dai 1200 sl 5" · "SL 5 dài 1200" · "L=1200 x5" (T3-04)
  const DAN_NH_DAI = '(?:chiều\\s*dài|chieu\\s*dai|dài|dai|l)', DAN_NH_SL = '(?:sl|s\\.l|số\\s*lượng|so\\s*luong)';
  // chữ L trơ trọi phải có dấu : hoặc = ("L=1200"), vì "L50x5" là thép góc chứ không phải chiều dài
  const DAN_DAU_DAI = new RegExp('^(?:(?:chiều\\s*dài|chieu\\s*dai|dài|dai)\\s*[:=]?|l\\s*[:=])\\s*(?=\\d)', 'iu');
  const DAN_NHAN_A = new RegExp('^' + DAN_NH_DAI + '\\s*[:=]?\\s*' + DAN_SO + '\\s*(?:mm)?\\s*[,;]?\\s*' + DAN_NH_SL + '\\s*[:=]?\\s*(\\d+)\\s*' + DAN_DV + '?$', 'iu');
  const DAN_NHAN_B = new RegExp('^' + DAN_NH_SL + '\\s*[:=]?\\s*(\\d+)\\s*' + DAN_DV + '?\\s*[,;]?\\s*' + DAN_NH_DAI + '\\s*[:=]?\\s*' + DAN_SO + '\\s*(?:mm)?$', 'iu');
  const DAN_NGOAC_SL = new RegExp('\\(\\s*(\\d+\\s*' + DAN_DV + ')\\s*\\)\\s*$', 'iu');
  // cỡ ống ghi chung dòng với chiều dài (T3-01): "40x40", "40x80x1.2", "hộp 40x40", "Ø60", "phi 60x1.2"
  const DAN_COSO = '\\d+(?:[.,]\\d+)?', DAN_CO_MAX = 220, DAN_CO_MAX_TU = 400;
  const DAN_COTU = '(?:hộp|hop|ống|ong|vuông|vuong|inox|sus|phi|fi|ø|la|v|u|d)';
  const DAN_CO = '(?:(' + DAN_COTU + ')\\s*)?(' + DAN_COSO + '(?:\\s*' + DAN_NHAN + '\\s*' + DAN_COSO + '){0,2})(?:\\s*(?:mm|ly|li|dem))?';
  const DAN_CO_DAU = new RegExp('^\\(?' + DAN_CO + '\\)?\\s*[\\s,;:-]\\s*(?:(?:dài|dai|l)\\s*[:=]?\\s*)?(\\S.*)$', 'iu');
  const DAN_CO_CUOI = new RegExp('^(.*?\\S)\\s*[\\s,;-]\\s*\\(?' + DAN_CO + '\\)?$', 'iu');
  const DAN_CO_TRON = new RegExp('^\\(?' + DAN_CO + '\\)?$', 'iu');
  const DAN_TU_CO = /^(hop|ong|vuong|inox|sus|phi|fi|ø|la|v|u|d|l)(\s|$)/;
  // số thứ tự đầu dòng kiểu Zalo (T3-03): "1. " "1) " "1: " "1/ " "(1) " "1 - "
  const DAN_STT = /^(?:\((\d{1,3})\)\s*|(\d{1,3})\s*([.):\/])\s+|(\d{1,3})\s*-\s+)(?=\S)/;
  const LA_TONG = /(^|[^\p{L}])(tổng|tong|cộng|total|subtotal|sum)([^\p{L}]|$)/iu;
  const GOI_MAU = 'ghi kiểu 1200x5 (dài x số lượng, tính bằng mm)';
  const GOI_PHAY = 'dấu phẩy không rõ nghĩa, viết liền số (1200x5) và cách các món bằng xuống dòng hoặc phẩy kèm khoảng trắng';
  const GOI_TONG = 'có vẻ là dòng cộng tổng nên không thêm';
  const GOI_CO = 'có vẻ là cỡ ống (tên vật tư), không phải chi tiết cần cắt; bỏ dòng này, mỗi dòng chỉ ghi dài x số lượng (1200x5)';
  const GOI_3SO = 'có 3 số nhân nhau, app không biết số nào là dài, số nào là số lượng; nếu có cỡ ống thì bỏ đi, chỉ để dài x số lượng (1200x5)';
  const khongDau = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const mon = (L, sl, ten) => ({ L, sl, ten: ten || '' });
  const goiChu = (ten, L) => 'có chữ "' + ten + '" mà không có dấu x và số lượng nên app không đoán; nếu là chi tiết thì ghi đủ, ví dụ: ' + ten + ' ' + L + 'x1';
  // T3-02: số lượng lớn hơn hoặc bằng chiều dài, hoặc trên 500 → không tự nhận, đưa ra các cách hiểu. null = không có gì đáng ngờ.
  // ro = vai đã ghi rõ (chữ mm gắn vào chiều dài, nhãn "dài", tiêu đề cột Excel) → không đưa ra cách đảo
  function nghiSl(L, sl, ro, ten) {
    const giu = { ma: 'giu', ds: [mon(L, sl, ten)] }, dao = { ma: 'dao', ds: [mon(sl, L, ten)] }, daoDuoc = !ro && L % 1 === 0 && L >= 1;
    if (sl > 500) return !daoDuoc ? [giu] : sl > L ? [dao, giu] : sl === L ? [giu] : [giu, dao];
    if (ro || sl < L) return null;
    return sl > L && daoDuoc ? [dao, giu] : [giu];
  }
  // một con số: { v } đọc chắc · { cach: [{ ma, v }] } mơ hồ · null không phải số hợp lệ. trongO = nằm riêng một ô Excel
  function docSoDan(t, trongO) {
    let m;
    if (/^\d+$/.test(t) || /^\d{1,3}(\.\d{3})+$/.test(t)) return { v: Number(t.replace(/\./g, '')) };
    if ((m = /^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(t))) return { v: Number(m[1].replace(/\./g, '') + '.' + m[2]) };
    if ((m = /^(\d+)[.,](\d{1,2})$/.exec(t))) {
      // 1.5 hay 1,5: thợ hay ghi mét → không rõ 1,5 mm hay 1.500 mm; từ 21 trở lên (60,5 · 1200.5) thì chắc là mm có số lẻ
      const v = Number(m[1] + '.' + m[2]);
      return Number(m[1]) <= 20 ? { cach: [{ ma: 'mm', v }, { ma: 'met', v: Math.round(v * 1000) }] } : { v };
    }
    if (trongO && (m = /^(\d{1,3}),(\d{3})$/.exec(t))) return { cach: [{ ma: 'nghin', v: Number(m[1] + m[2]) }, { ma: 'le', v: Number(m[1] + '.' + m[2]) }] };
    return null;
  }
  // chữ đi kèm (ghi chú): không được là dòng cộng tổng, chữ nói về cắt ke, đơn vị khác mm, hay dấu nhân bỏ lửng
  function loiNhan(ten, trongO) {
    if (!ten) return null;
    const t = khongDau(ten);
    if (LA_TONG.test(ten)) return GOI_TONG;
    if (!trongO && /^[x×✕✖х*]+(\s|$)/i.test(ten.trim())) return 'thiếu số lượng sau dấu x';
    // "kệ" (cái kệ) là ghi chú hợp lệ, chỉ chặn đúng chữ "ke" không dấu
    if (/(^|[^\p{L}])(ke|vát|vat|xéo|xeo|chéo|cheo)([^\p{L}]|$)/iu.test(ten)) return 'đầu cắt ke chọn ở bảng sau khi thêm, ở đây chỉ ghi dài x số lượng';
    if (/^(m|cm|dm|ly|li|met|tac|phan|inch|in)$/.test(t)) return 'chỉ nhận số đo mm, đổi ra mm rồi ghi lại';
    if (!trongO && !/\p{L}/u.test(ten)) return GOI_MAU;
    return null;
  }
  // kiểm số của một món rồi đóng gói: { kieu, so, sl, ten, goc, ro, tenMo, coTu } hoặc { loi }
  function taoMon(L, sl, kieu, ten, ro, dau) {
    const so = docSoDan(L, false);
    if (!so) return { loi: 'số "' + L + '" không rõ, ghi số mm liền nhau (1200) hoặc 1.200, số lẻ dùng dấu phẩy (60,5)' };
    const n = Number(sl);
    if (so.v != null && !(so.v > 0)) return { loi: 'chiều dài phải lớn hơn 0' };
    if (!(n >= 1) || n % 1) return { loi: 'số lượng phải từ 1 trở lên' };
    // tenMo: chữ lạ đi với số mà không có dấu nhân ("Chân 1450", "Chân 1450 4") → không đọc chắc
    return { kieu, so, sl: n, ten, goc: L, ro: !!ro, tenMo: !!ten && (kieu === 'don' || kieu === 'trang'), coTu: !!dau && DAN_TU_CO.test(khongDau(dau)) };
  }
  // một món: kieu 'x' có dấu nhân | 'tu' có chữ chỉ số lượng | 'don' 1 số trơ trọi | 'trang' 2 số cách bằng khoảng trắng hoặc gạch nối
  function docMotMon(seg) {
    let s = seg.trim().replace(DAN_NGOAC_SL, ' $1'), dau = '', roL = false;
    const mdai = DAN_DAU_DAI.exec(s);
    if (mdai) { s = s.slice(mdai[0].length); roL = true; }
    else { const md = /^([^\d]*?\p{L}[^\d]*?)[\s:]+(?=\d)/u.exec(s); if (md) { dau = md[1].trim(); s = s.slice(md[0].length); } }
    let L, sl = '1', kieu, cuoi = '', m, ro = roL || DAN_CO_MM.test(s);
    if ((m = DAN_C.exec(s))) { sl = m[1]; L = m[2]; cuoi = m[3] || ''; kieu = 'tu'; ro = roL || /mm|dài|dai/i.test(s); }
    else if ((m = DAN_X.exec(s))) { L = m[1]; sl = m[2]; cuoi = m[3] || ''; kieu = 'x'; }
    else if ((m = DAN_XM.exec(s))) { sl = m[1]; L = m[2]; cuoi = m[3] || ''; kieu = 'x'; ro = true; }
    else if ((m = DAN_SL.exec(s)) || (m = DAN_DVQ.exec(s))) { L = m[1]; sl = m[2]; cuoi = m[3] || ''; kieu = 'tu'; }
    else if ((m = DAN_T.exec(s))) { L = m[1]; sl = m[2]; kieu = 'trang'; }
    else if ((m = DAN_B.exec(s))) { L = m[1]; cuoi = m[2] || ''; kieu = 'don'; ro = roL; }
    else {
      const tr = seg.trim(), so3 = (tr.match(/\d+(?:[.,]\d+)?/g) || []).map(v => Number(v.replace(',', '.')));
      if (!DAN_CO_TRON.test(tr) || !/[xX×*øØ]|phi|fi/i.test(tr)) return { loi: GOI_MAU };
      return { loi: so3.every(v => v <= DAN_CO_MAX_TU) ? GOI_CO : so3.length >= 3 ? GOI_3SO : GOI_MAU };
    }
    cuoi = cuoi.trim();
    const e = loiNhan(dau) || loiNhan(cuoi); if (e) return { loi: e };
    return taoMon(L, sl, kieu, [dau, cuoi].filter(Boolean).join(' '), ro, dau);
  }
  // tách một dòng thành các món theo dấu ; và dấu phẩy. Dấu phẩy dính giữa 2 chữ số có thể là số lẻ, ngăn nghìn hoặc ngăn món:
  // P = cách tách coi nó là ngăn món; A = cách tách coi nó là một phần của con số (chỉ có khi thật sự không rõ), maA = 'le' | 'nghin'
  function tachMon(s) {
    const P = [], A = []; let cur = '', curA = '', dinh = false, coA = false, maA = '';
    const day = dinhSau => { P.push({ t: cur, dinh: dinh || dinhSau }); cur = ''; dinh = dinhSau; };
    const dayA = () => { A.push({ t: curA, dinh: false }); curA = ''; };
    for (let k = 0; k < s.length; k++) {
      const ch = s[k], sau = s.slice(k + 1);
      if (ch === ';') { day(false); dayA(); continue; }
      if (ch !== ',') { cur += ch; curA += ch; continue; }
      if (!(/\d$/.test(cur) && /^\d/.test(sau))) { day(false); dayA(); continue; }
      const mt = /(^|\s)(\d[\d.]*)$/.exec(cur), md = /^(\d+)(.*)$/.exec(sau), n = md[1].length, tiep = md[2];
      const tran = !!mt && !DAN_TRUOC_NHAN.test(cur.slice(0, mt.index).trim()), trai = tran ? mt[2] : '';
      // ngay sau là dấu nhân thì chắc là số lẻ của chiều dài: 1200,5x2 · 1.200,5 x 2 · 1.200,50 x 2
      if (tran && DAN_SAU_NHAN.test(tiep) && (n === 1 || (n === 2 && /^\d{1,3}(\.\d{3})+$/.test(trai)))) { cur += ','; curA += ','; continue; }
      const lung = tran && !dinh && !/^[.,]?\d/.test(tiep);
      if (lung && n <= 2) { coA = true; maA = maA || 'le'; curA += ','; day(true); continue; }             // 1200,5 · 1200,50 x 2
      if (lung && n === 3 && /^\d{1,3}$/.test(trai)) { coA = true; maA = maA || 'nghin'; curA += '.'; day(true); continue; } // 1,200x5
      day(true); dayA();
    }
    day(false); dayA();
    return { P, A: coA ? A : null, maA };
  }
  function docBo(segs) {
    let ds = segs.map(x => ({ t: x.t.trim(), dinh: x.dinh })).filter(x => x.t);
    if (ds.length === 1) { const tu = ds[0].t.split(/\s+/); if (tu.length >= 2 && tu.every(x => DAN_GON.test(x))) ds = tu.map(t => ({ t, dinh: false })); }
    if (!ds.length) return { loi: GOI_MAU };
    const out = [];
    for (const x of ds) { const r = docMotMon(x.t); if (r.loi) return { loi: r.loi }; r.dinh = x.dinh; out.push(r); }
    return { mons: out };
  }
  // món có dấu nhân mà cả hai số đều nhỏ: có thể là cỡ ống (40x40, 40x80, 50x5) chứ không phải dài x số lượng
  const laCo = x => x.kieu === 'x' && !x.ro && x.so.v % 1 === 0 && x.so.v <= DAN_CO_MAX && x.sl <= DAN_CO_MAX;
  // xếp các món của một dòng vào nhóm: { ds, ro } chắc (ro = món nào cũng có dấu nhân / chữ chỉ số lượng) · { cach } mơ hồ · { loi }
  function xepMons(mons) {
    const mo = mons.filter(x => x.so.cach);
    if (mo.length) {
      if (mons.length > 1 || mons[0].kieu === 'trang' || mons[0].tenMo) return { loi: 'số "' + mo[0].goc + '" không rõ là mm hay mét, ghi lại bằng mm (ví dụ 1500x3)' };
      const x = mons[0];
      return { cach: x.so.cach.map(c => ({ ma: c.ma, ds: [mon(c.v, x.sl, x.ten)] })) };
    }
    if (mons.length === 1) {
      const x = mons[0], L = x.so.v, daoDuoc = x.sl > L && L % 1 === 0;
      if (x.tenMo) {
        // T3-04: "Chân 1450", "Chân 1450 4" → không nhận chắc, nhưng số đủ lớn thì hỏi lại 1 chạm; số nhỏ ("ngày 15") vẫn báo không đọc được
        if (!((x.kieu === 'don' ? L : Math.max(L, x.sl)) >= 100)) return { loi: goiChu(x.ten, x.goc) };
        if (x.kieu === 'don') return { cach: [{ ma: 'mot', ds: [mon(L, 1, x.ten)] }] };
        return { cach: (daoDuoc ? [{ ma: 'dao', ds: [mon(x.sl, L, x.ten)] }] : []).concat([{ ma: 'sl', ds: [mon(L, x.sl, x.ten)] }]) };
      }
      if (x.kieu === 'trang') {
        const cach = [];
        if (daoDuoc) cach.push({ ma: 'dao', ds: [mon(x.sl, L)] });
        cach.push({ ma: 'sl', ds: [mon(L, x.sl)] }, { ma: 'hai', ds: [mon(L, 1), mon(x.sl, 1)] });
        return { cach };
      }
      // "Dài: 1200" (có nhãn, thiếu số lượng): có thể dòng sau mới là số lượng → hỏi, không tự cho là 1 thanh
      if (x.kieu === 'don') return x.ro ? { cach: [{ ma: 'mot', ds: [mon(L, 1, x.ten)] }] } : { ds: [mon(L, 1, x.ten)] };
      // "Hộp 50x25", "V 50x5": chữ chỉ loại vật tư + 2 số nhỏ → có vẻ là cỡ ống, không phải chi tiết
      if (x.coTu && L <= DAN_CO_MAX_TU && x.sl <= DAN_CO_MAX_TU) return { cach: [{ ma: 'giu', ds: [mon(L, x.sl, x.ten)] }], ghi: 'co' };
      const ng = nghiSl(L, x.sl, x.ro, x.ten);
      return ng ? { cach: ng } : { ds: [mon(L, x.sl, x.ten)], ro: true };
    }
    if (mons.some(x => x.kieu === 'trang')) return { loi: GOI_MAU };
    const coChu = mons.find(x => x.tenMo); if (coChu) return { loi: goiChu(coChu.ten, coChu.goc) };
    const le = mons.filter(x => x.kieu === 'don'), tat = () => mons.map(x => mon(x.so.v, x.sl, x.ten));
    if (!le.length) {
      if (mons.some(x => !laCo(x) && (x.sl >= x.so.v || x.sl > 500))) return { loi: 'có món số lượng lớn hơn chiều dài hoặc trên 500 (có vẻ ghi ngược); ghi dài trước, số lượng sau (1200x5), mỗi món một dòng' };
      // T3-01: lẫn món 2 số nhỏ (40x40) → có thể là cỡ ống ghi chung dòng, không nhận chắc
      const co = mons.filter(laCo);
      if (!co.length) return { ds: tat(), ro: true };
      const cach = [];
      if (co.length < mons.length) cach.push({ ma: 'boco', ds: mons.filter(x => !laCo(x)).map(x => mon(x.so.v, x.sl, x.ten)) });
      cach.push({ ma: 'roi', ds: tat() });
      return { cach, ghi: 'co' };
    }
    if (mons.length === 2 && le.length === 2) {
      const a = mons[0].so.v, b = mons[1].so.v, cach = [];
      if (a % 1 === 0 && b % 1 === 0 && b > a) cach.push({ ma: 'dao', ds: [mon(b, a)] });
      if (b % 1 === 0) cach.push({ ma: 'sl', ds: [mon(a, b)] });
      if (!(mons[1].dinh && Math.min(a, b) < 10)) cach.push({ ma: 'hai', ds: [mon(a, 1), mon(b, 1)] });
      return cach.length ? { cach } : { loi: GOI_PHAY };
    }
    // 1200x5,60 · 1200x2,5: số trơ trọi dưới 100 dính sau dấu phẩy → không rõ là số lẻ hay một món
    if (le.some(x => x.dinh && x.so.v < 100)) return { loi: GOI_PHAY };
    return { cach: [{ ma: le.length === mons.length ? 'roi1' : 'roi', ds: tat() }] };
  }
  function xepThuong(s) {
    const tm = tachMon(s), rP = docBo(tm.P), xP = rP.loi ? rP : xepMons(rP.mons);
    if (!tm.A) return xP;
    const rA = docBo(tm.A), xA = rA.loi ? rA : xepMons(rA.mons), cach = [], co = {};
    const them = (x, ma) => (x.ds ? [{ ma, ds: x.ds }] : x.cach || []).forEach(c => {
      const k = c.ds.map(y => y.L + 'x' + y.sl + y.ten).join(';'); if (!co[k]) { co[k] = 1; cach.push(c); }
    });
    them(xP, 'roi'); them(xA, tm.maA);
    return cach.length ? { cach } : { loi: GOI_PHAY };
  }
  // T3-01: cỡ ống đứng đầu hoặc cuối dòng, phần còn lại là dài x số lượng rõ ràng → hỏi (bỏ cỡ ống / tách món), không nhận chắc
  function docCo(s) {
    for (const k of [[DAN_CO_DAU, 3, 1, 2], [DAN_CO_CUOI, 1, 2, 3]]) {
      const m = k[0].exec(s); if (!m) continue;
      const tu = m[k[2]] || '', so = m[k[3]].match(/\d+(?:[.,]\d+)?/g).map(t => Number(t.replace(',', '.')));
      if ((!tu && so.length < 2) || so.some(v => !(v > 0 && v <= (tu ? DAN_CO_MAX_TU : DAN_CO_MAX)))) continue;
      const r = xepThuong(m[k[1]].trim());
      if (!r.ds || !r.ro || r.ds.some(x => x.L <= DAN_CO_MAX)) continue;
      const nhan = ((tu ? tu + ' ' : '') + m[k[3]]).replace(/\s+/g, ' ').trim();
      const cach = [{ ma: 'boco', ds: r.ds.map(x => mon(x.L, x.sl, x.ten || nhan)) }];
      if (!tu && so.length === 2 && so.every(v => v % 1 === 0)) {
        const c = mon(so[0], so[1]), con = r.ds.map(x => mon(x.L, x.sl, x.ten));
        cach.push({ ma: 'roi', ds: k[0] === DAN_CO_DAU ? [c].concat(con) : con.concat([c]) });
      }
      return { cach, ghi: 'co' };
    }
    return null;
  }
  function xepDong(s) {
    let m;
    // T3-05: "1,200,000 x 2", "1200,000" → nói đúng chỗ không rõ, không báo "chiều dài phải lớn hơn 0"
    if ((m = /(?:^|[^\d.,])(\d{1,3}(?:,\d{3}){2,})(?![\d,])/.exec(s))) return { loi: 'số "' + m[1] + '" dùng dấu phẩy ngăn hàng nghìn nên app không chắc là bao nhiêu mm; ghi liền ' + m[1].replace(/,/g, '') + ' hoặc dùng dấu chấm ' + m[1].replace(/,/g, '.') };
    if ((m = /(?:^|[^\d.,])(\d[\d.]*,0{2,})(?![\d,])/.exec(s)) && !/^\d{1,3},000$/.test(m[1])) return { loi: 'số "' + m[1] + '" không rõ (sau dấu phẩy toàn số 0); ghi số mm liền nhau, ví dụ ' + m[1].replace(/,0+$/, '').replace(/\./g, '') };
    const a = DAN_NHAN_A.exec(s), b = a ? null : DAN_NHAN_B.exec(s);
    if (a || b) { const r = taoMon(a ? a[1] : b[2], a ? a[2] : b[1], 'tu', '', true); return r.loi ? r : xepMons([r]); }
    return docCo(s) || xepThuong(s);
  }
  // T3-03: dòng có số thứ tự đầu dòng. day = nằm trong dãy đánh số tăng dần (có dòng liền trước / liền sau) → đọc chắc phần còn lại
  function docStt(x, day) {
    const st = x.stt, rr = xepDong(st.rest), yeu = st.dau === '-' || st.dau === '/';
    if (rr.ds && rr.ro) {
      if (day) return { ds: rr.ds, ro: true, stt: 'so' };
      const cach = [{ ma: 'stt', ds: rr.ds }], m3 = st.dau === '.' && rr.ds.length === 1 && /^(\d{3})(?![\d.,])/.exec(st.rest);
      // "1. 200 x 5" đứng lẻ: cũng có thể là 1.200 x 5 gõ dư khoảng trắng
      if (m3 && rr.ds[0].L === Number(m3[1]) && st.n >= 1) cach.push({ ma: 'nghin', ds: [mon(st.n * 1000 + rr.ds[0].L, rr.ds[0].sl, rr.ds[0].ten)] });
      return { cach, stt: 'so' };
    }
    if (yeu) return xepDong(x.s);                                      // "500 - 3": gạch nối không chắc là số thứ tự
    if (rr.ds) return { cach: [{ ma: 'stt', ds: rr.ds }], stt: 'so' }; // "1. 1200": không có dấu nhân → hỏi
    if (rr.cach) return { cach: rr.cach, stt: 'so', ghi: rr.ghi };
    return rr;
  }
  // dòng tiêu đề Excel (không có số): tìm cột Dài, cột SL, cột tên → dùng cho các dòng sau (bảng có cột STT, đảo cột…)
  function docTieuDe(d) {
    const o = d.split('\t').map(x => khongDau(x).trim());
    const tim = re => o.findIndex(x => re.test(x));
    const iL = tim(/^(chieu\s*)?dai(?![a-z])|^l$|^length|^kich\s*thuoc|^cd$/), iSl = tim(/^sl(?![a-z])|^s\.l|^so\s*luong|^qty|^quantity|^so\s*(thanh|cai|cay|doan)/);
    const iTen = tim(/^ten|^ghi\s*chu|^chi\s*tiet|^mo\s*ta|^vi\s*tri|^hang\s*muc|^note/);
    return iL >= 0 && iSl >= 0 && iL !== iSl ? { iL, iSl, iTen } : null;
  }
  const laSoO = x => DAN_O_SO.test(x) || DAN_O_SL.test(x);
  // dòng dán từ Excel (các ô cách nhau bằng TAB). stt = 'day' cột đầu là số thứ tự 1, 2, 3… của cả bảng · 'le' chỉ có 1 dòng, cột đầu là 1
  function docDongTab(d, map, stt) {
    const o = d.split('\t').map(x => x.trim());
    if (o.some(x => LA_TONG.test(x))) return { loi: GOI_TONG };
    let Lc, slc, ten, coMap = false, boCot = '';
    if (map && o.length > Math.max(map.iL, map.iSl) && (o[map.iL] || o[map.iSl])) {
      Lc = o[map.iL]; slc = o[map.iSl]; ten = map.iTen >= 0 ? o[map.iTen] || '' : ''; coMap = true;
      if (!Lc) return { loi: 'ô chiều dài đang trống' };
      if (!slc) return { loi: 'ô số lượng đang trống, ghi số lượng rồi dán lại' };
    } else {
      const co = o.filter(Boolean), so = co.filter(laSoO);
      if (!so.length) return xepDong(co.join(' '));
      ten = co.filter(x => !laSoO(x)).join(' ');
      if (so.length === 3 && stt) { Lc = so[1]; slc = so[2]; boCot = stt; }
      else if (so.length >= 3) return { loi: 'có ' + so.length + ' cột số, app không biết cột nào là dài, cột nào là số lượng; chỉ dán 2 cột (dài, số lượng) hoặc dán kèm dòng tiêu đề có chữ Dài và SL' };
      else { Lc = so[0]; slc = so.length === 2 ? so[1] : '1'; }
      if (so.length === 1 && ten) {
        // "Chân<TAB>1450": thiếu cột số lượng → không đoán; số đủ lớn thì hỏi lại 1 chạm (T3-04)
        const s1 = DAN_O_SO.exec(Lc), v1 = s1 && docSoDan(s1[1], true);
        if (loiNhan(ten, true) || /\d/.test(ten) || !v1 || !(v1.v >= 100)) return { loi: loiNhan(ten, true) || 'có chữ "' + ten + '" và 1 con số, thiếu cột số lượng nên app không đoán' };
        return { cach: [{ ma: 'mot', ds: [mon(v1.v, 1, ten)] }] };
      }
    }
    const e = loiNhan(ten, true); if (e) return { loi: e };
    const mL = DAN_O_SO.exec(Lc), mS = DAN_O_SL.exec(slc), so = mL && docSoDan(mL[1], true);
    if (!so) return { loi: 'ô chiều dài "' + Lc + '" không phải số mm' };
    if (!mS) return { loi: 'ô số lượng "' + slc + '" phải là số tròn (1, 2, 3…)' };
    const n = Number(mS[1].replace(/\./g, ''));
    if (so.v != null && !(so.v > 0)) return { loi: 'chiều dài phải lớn hơn 0' };
    if (!(n >= 1)) return { loi: 'số lượng phải từ 1 trở lên' };
    let r;
    if (so.cach) r = { cach: so.cach.map(c => ({ ma: c.ma, ds: [mon(c.v, n, ten)] })) };
    else {
      // có tiêu đề cột thì vai đã rõ, chỉ còn hỏi khi trông như điền nhầm cột (dài dưới 100 mà số lượng từ 100) hoặc số lượng trên 500
      const ro = coMap && !(so.v % 1 === 0 && so.v < 100 && n >= 100 && n > so.v), ng = nghiSl(so.v, n, ro, ten);
      r = ng ? { cach: ng } : { ds: [mon(so.v, n, ten)], ro: true };
    }
    if (boCot) { r.stt = 'cot'; if (boCot === 'le' && r.ds) r = { cach: [{ ma: 'stt', ds: r.ds }], stt: 'cot' }; }
    return r;
  }
  function docDan(txt, tuy) {
    const cayMax = tuy && tuy.cayMax > 0 ? tuy.cayMax : 0;
    const chac = [], hoi = [], loi = [], bo = []; let map = null;
    const soi = x => { x.canh = []; if (cayMax && x.L > cayMax) x.canh.push('dai'); if (x.L < 10) x.canh.push('ngan'); if (x.sl > 500) x.canh.push('nhieu'); return x; };
    // chuẩn hoá trước khi đọc: chữ và số toàn góc (１２００ｘ５) về chữ thường, khoảng trắng cứng về khoảng trắng, bỏ ký tự vô hình
    const tt = String(txt == null ? '' : txt).normalize('NFC').replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[   　]/g, ' ').replace(/[​-‍⁠﻿]/g, '').split(/\r?\n/).map(d => {
        const s = d.trim().replace(/^[-–—•·+*]\s+/, ''), x = { d, s };
        if (!s || !/\d/.test(s)) return x;
        if (s.indexOf('\t') < 0) { const m = DAN_STT.exec(s); if (m && /\d/.test(s.slice(m[0].length))) x.stt = { n: Number(m[1] || m[2] || m[4]), dau: m[1] ? '(' : m[3] || '-', rest: s.slice(m[0].length) }; }
        else { const co = d.split('\t').map(y => y.trim()).filter(Boolean), so = co.filter(laSoO); if (so.length === 3) x.cot3 = co[0] === so[0] && /^\d{1,3}$/.test(co[0]) ? Number(co[0]) : 0; }
        return x;
      });
    // dãy đánh số: dòng liền trước (trong các dòng có số thứ tự) nhỏ hơn 1, hoặc dòng liền sau lớn hơn 1
    const dsStt = tt.filter(x => x.stt), dsCot = tt.filter(x => x.cot3 != null);
    dsStt.forEach((x, k) => { x.day = (k > 0 && dsStt[k - 1].stt.n === x.stt.n - 1) || (k < dsStt.length - 1 && dsStt[k + 1].stt.n === x.stt.n + 1); });
    // "1. 200 x 5" + "2. 300 x 4": chỉ 2 dòng mà dòng nào cũng có thể là số có dấu ngăn nghìn gõ dư khoảng trắng (1.200, 2.300) → chưa đủ chắc là danh sách đánh số
    const dsDay = dsStt.filter(x => x.day), dayChac = dsDay.length >= 3 || dsDay.some(x => !(x.stt.dau === '.' && /^\d{3}(?![\d.,])/.test(x.stt.rest)));
    // Excel 3 cột số không tiêu đề: cột đầu của mọi dòng phải đúng 1, 2, 3… mới coi là cột số thứ tự
    const cotDay = dsCot.length >= 2 && dsCot.every((x, k) => x.cot3 === k + 1), cotLe = dsCot.length === 1 && dsCot[0].cot3 === 1;
    tt.forEach((x, i) => {
      const d = x.d, s = x.s; if (!s) return;
      const chu = s.replace(/\s+/g, ' '), dong = i + 1;
      if (!/\d/.test(s)) {
        // T3-05: chữ số kiểu lạ (không phải 0–9) thì báo, không coi là dòng chữ rồi bỏ im lặng
        if (/\p{N}/u.test(s)) { loi.push({ dong, chu, tho: d, goi: 'có chữ số kiểu lạ app không đọc được, gõ lại bằng số thường (0 đến 9)' }); return; }
        bo.push({ dong, chu }); if (d.indexOf('\t') >= 0) map = docTieuDe(d) || map; return;
      }
      // có tiêu đề cột rồi thì dòng "1200<TAB>" (ô số lượng trống) vẫn đọc theo cột, không coi là 1 con số trơ trọi
      const r = s.indexOf('\t') >= 0 || (map && d.indexOf('\t') >= 0) ? docDongTab(d, map, x.cot3 != null ? (cotDay ? 'day' : cotLe ? 'le' : '') : '') : x.stt ? docStt(x, x.day && dayChac) : xepDong(s);
      // tho = dòng đúng như đã dán (còn nguyên TAB) để trả lại vào ô cho thợ sửa
      if (r.loi) loi.push({ dong, chu, tho: d, goi: r.loi });
      else if (r.cach) hoi.push({ dong, chu, tho: d, kieu: (r.stt ? r.stt + ':' : '') + r.cach.map(c => c.ma).join('|'), cach: r.cach.map(c => ({ ma: c.ma, ds: c.ds.map(soi) })), stt: r.stt || '', ghi: r.ghi || '' });
      else chac.push({ dong, chu, ds: r.ds.map(soi), stt: r.stt || '' });
    });
    const ds = []; chac.forEach(c => c.ds.forEach(x => ds.push(x)));
    return { chac, hoi, loi, bo, boQua: bo.length, ds };
  }

  const RC = {
    solve,
    layoutBar,
    parseMat,
    typeKey,
    jointsFor,
    bestTypedDP,
    exactPack,
    arrangeBar,
    docDan,
    inferSectionType,
    getValidRotSteps,
    synthesizeEndProfile,
    getOrientedProfile,
    calcInterlock,
    projectProfileContour2D
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RC;
  root.RC = RC;
  // trong Worker: nhận {id, data} → trả {id, kq} hoặc {id, loi}
  if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof importScripts === 'function') {
    root.onmessage = e => { try { postMessage({ id: e.data.id, kq: solve(e.data.data) }); } catch (err) { postMessage({ id: e.data.id, loi: String(err && err.message || err) }); } };
  }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
