/* ============================================================
   particles.js — 動く気体粒子の計算（描画はページ側）
   グローバルに Gas を1つ出す。

   2次元の箱（幅 1、高さ h）の中を、粒子が等速直線運動する。質量は1粒ごとに変えられる（既定 1）。
   壁とは弾性衝突。粒子どうしは小さい半径 rc の弾性衝突（速さの分布を保つため）。
   座標は「粒子の中心が動ける範囲」なので、粒子の大きさによる体積の補正は要らない。

   v の1成分の標準偏差は σ/√(質量)。σ ∝ √T。壁の圧力は、壁が受けた力積を時間と長さで割って測る。
   理論値は N σ² /（1×h）。pressure() は測った値、ratio() は理論値との比を返す。
   ============================================================ */
(function (root) {
  'use strict';
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  class Gas {
    constructor(o) {
      this.rand = rng(o.seed || 7);
      this.sigma = o.sigma; this.h = this.hGoal = o.h; this.rc = o.rc ?? 0.004;
      this.p = []; this.hits = []; this.time = 0;
      this.setCount(o.n); this.resetMeter();
    }
    gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand()); }
    _new(m) { const s = this.sigma / Math.sqrt(m); return { m, x: this.rand(), y: this.rand() * this.h, vx: this.gauss() * s, vy: this.gauss() * s }; }
    setCount(n) { this.setMasses(Array(n).fill(1)); }
    /* 質量の並びを渡す。同じ質量の粒子は、数が変わっても位置と速さを引き継ぐ */
    setMasses(list) {
      const old = new Map();
      for (const q of this.p) { if (!old.has(q.m)) old.set(q.m, []); old.get(q.m).push(q); }
      this.p = list.map(m => (old.get(m) || []).shift() || this._new(m));
      this._thermostat(); this.resetMeter();
    }
    /* 箱の高さをすぐに変える。粒子は同じ割合で詰める（スライダーで連続して動かすとき用） */
    squeeze(h) { const k = h / this.h; for (const q of this.p) q.y *= k; this.h = this.hGoal = h; this.hits = []; this.resetMeter(); }
    setSigma(s) { const k = s / this.sigma; this.sigma = s; for (const q of this.p) { q.vx *= k; q.vy *= k; } this.resetMeter(); }
    setHeight(h) { this.hGoal = h; }
    /* 全体の運動エネルギーを温度に合わせる（等温の条件） */
    _thermostat() {
      for (const w of new Set(this.p.map(q => q.m))) {          // 質量の種類ごとに合わせる
        const g = this.p.filter(q => q.m === w);
        let e = 0; for (const q of g) e += w * (q.vx * q.vx + q.vy * q.vy);
        const k = Math.sqrt(2 * g.length * this.sigma * this.sigma / (e || 1));
        for (const q of g) { q.vx *= k; q.vy *= k; }
      }
    }
    resetMeter() { this.m = { t: 0, jx: 0, jy: 0, n: 0 }; }
    step(dt) {
      const sub = Math.max(1, Math.ceil(dt * this.sigma * 3 / 0.012)), d = dt / sub;
      for (let i = 0; i < sub; i++) this._sub(d);
      this.time += dt;
      this.hits = this.hits.filter(h => this.time - h.t < 0.35);
    }
    _sub(d) {
      const m = this.m, moving = this.h !== this.hGoal;
      if (moving) {                                 // ピストンはゆっくり動く。動いている間は測らない
        const v = 0.55 * d, g = this.hGoal - this.h;
        this.h = Math.abs(g) <= v ? this.hGoal : this.h + Math.sign(g) * v;
        this.resetMeter();
      }
      const h = this.h;
      const hit = (x, y, side, j) => { this.hits.push({ x, y, side, t: this.time }); if (!moving) { m.n++; if (side === 'L' || side === 'R') m.jx += j / h; else m.jy += j; } };
      for (const q of this.p) {
        q.x += q.vx * d; q.y += q.vy * d;
        if (q.x < 0) { q.x = -q.x; q.vx = Math.abs(q.vx); hit(0, q.y, 'L', 2 * q.m * q.vx); }
        else if (q.x > 1) { q.x = 2 - q.x; q.vx = -Math.abs(q.vx); hit(1, q.y, 'R', -2 * q.m * q.vx); }
        if (q.y < 0) { q.y = -q.y; q.vy = Math.abs(q.vy); hit(q.x, 0, 'B', 2 * q.m * q.vy); }
        else if (q.y > h) { q.y = Math.max(0, Math.min(h, 2 * h - q.y)); q.vy = -Math.abs(q.vy); hit(q.x, h, 'T', -2 * q.m * q.vy); }
      }
      this._pairs();
      if (!moving) m.t += d;
    }
    /* 格子に分けて近い粒子だけを調べる */
    _pairs() {
      const s = this.rc * 2, cell = Math.max(s, 0.02), map = new Map(), p = this.p;
      for (let i = 0; i < p.length; i++) {
        const cx = Math.floor(p[i].x / cell), cy = Math.floor(p[i].y / cell);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of map.get((cx + a) * 4096 + cy + b) || []) {
          const A = p[i], B = p[j], dx = A.x - B.x, dy = A.y - B.y, r2 = dx * dx + dy * dy;
          if (r2 >= s * s || r2 === 0) continue;
          const k = ((A.vx - B.vx) * dx + (A.vy - B.vy) * dy) / r2 * 2 / (A.m + B.m);
          if (k < 0) { A.vx -= k * B.m * dx; A.vy -= k * B.m * dy; B.vx += k * A.m * dx; B.vy += k * A.m * dy; }
        }
        const key = cx * 4096 + cy; if (map.has(key)) map.get(key).push(i); else map.set(key, [i]);
      }
    }
    /* 壁が受けた力積から測った圧力（箱の単位）。時間が短くて測れないときは null */
    pressure() { const m = this.m; return m.t < 0.4 || !m.n ? null : (m.jx + m.jy) / 4 / m.t; }
    /* 測った圧力 ÷ 理論値 */
    ratio() { const p = this.pressure(); return p === null ? null : p / (this.p.length * this.sigma * this.sigma / this.h); }
    /* 測定の記録が長くなったら半分に薄め、今の状態に近い値を保つ */
    fade(sec) { if (this.m.t > sec) for (const k of ['t', 'jx', 'jy', 'n']) this.m[k] *= .5; }
  }
  root.Gas = Gas;
})(typeof window !== 'undefined' ? window : globalThis);
