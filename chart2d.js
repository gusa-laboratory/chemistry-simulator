/* ============================================================
   chart2d.js — 2D のグラフ（SVG）を描く共通部品

   グラフのあるページ（反応速度・気体・溶液・酸塩基・スペクトル）で
   共通に使う。依存なし・ビルドなし。グローバルに Chart2D を1つだけ出す。
   SVG は「文字列で返す」作りにしてあり、innerHTML で組むページも
   createElementNS で組むページも使える（Chart2D.append で要素に足せる）。

   ■ 読み込み
     <script src="chart2d.js"></script>   ← ページ本体のスクリプトより前

   ■ いちばん簡単な使い方（文字列で組むページ）
     const svg = document.getElementById('chart-dist');
     const c = Chart2D.chart({
       svg,                                   // 文字の最小サイズと clipPath の id に使う（省略可）
       W: 760, H: 480,                        // viewBox の大きさ（既定 760×480）
       margin: { l: 78, r: 26, t: 26, b: 62 },
       x: { min: 0, max: 45, label: 'エネルギー（kJ/mol）' },          // ticks 省略で自動
       y: { min: 0, max: 6, label: '割合（％）', ticks: { maxN: 6 } },
     });
     let s = c.axes();                        // 刻み線・軸・目盛りラベル・軸ラベル
     s += c.path(pts, { color: 'var(--blue)', width: 3.4 });          // pts = [[x, y], …]
     s += c.path(ref, { color: 'var(--no)', width: 2.2, dash: 'dash' });
     s += c.legend([{ label: '500 K', color: 'var(--blue)' },
                    { label: '300 K', color: 'var(--no)', dash: 'dash' }]);
     s += c.put([{ x: c.sx(15) + 7, y: c.y0 + 44, anchor: 'start' }],   // 空いている場所に文字
                'Eₐ = 15', { fs: 14, fill: 'var(--accent)', weight: 850 });
     Chart2D.render(svg, s, { chart: c, label: '分子のエネルギー分布（500 K）' });

     // ホバー（曲線上の点・縦線・値）。キーボードの ← → でも動く
     Chart2D.hover(svg, {
       tip: 'tip-dist',                       // 表示する div（省略すると作る）
       series: () => [{ y: E => f(E), color: 'var(--blue)' }],
       lines: (x, ys) => [`${Chart2D.fmt(x, 1)} kJ/mol`, `${Chart2D.fmt(ys[0], 2)} ％`],
     });

   ■ DOM で組むページ
     Chart2D.append(svg, c.axes());           // 文字列を SVG の子として足す
     svg.append(Chart2D.el('circle', { cx: 10, cy: 10, r: 4 }));
     Chart2D.fitText(svg);                    // 足し終えたら文字の最小サイズを当てる

   ■ Chart2D.chart(opts) の opts（すべて省略可）
     svg        … 要素か id。表示の倍率（文字の最小サイズ）と clipPath の id に使う
     W, H       … viewBox の幅・高さ（760, 480）
     margin     … { l, r, t, b }（78, 26, 26, 62）。描画域は [l, W−r]×[t, H−b]
     x, y       … 軸の設定
                  min, max   … データの範囲（0, 1）
                  reverse    … true で向きを反転（x は右が小さい・y は上が小さい）
                  ticks      … 省略/null で自動、[] で目盛りなし、
                               数の配列、{ v, label } の配列、
                               { step } { n } { maxN } { scale } { decimals } のオブジェクト（Chart2D.ticks へ）
                  tickFmt(v) … 目盛りラベルの書式（既定は刻みに合わせた桁数・「−」）
                  label      … 軸ラベル（単位も書く。tspan などのマークアップ可）
                  grid       … false で刻み線を描かない（true）
                  labelPos   … 軸ラベルの位置の上書き（x 軸は基線の y、y 軸は回転の中心の x）
     fontTick(14) fontLabel(16) … 目盛りラベルと軸ラベルの文字の大きさ（viewBox 単位）
     tickColor('var(--ink2)') labelColor('var(--ink)') gridColor('var(--grid)') axisColor('var(--axis)')
     minPx(12) maxBoost(2) … 文字の最小サイズ（下の「文字の最小サイズ」）
     clipPad(3)            … clipPath を描画域より何単位広げるか（線の太さのぶん）

   ■ chart の値とメソッド（c = Chart2D.chart(...)）
     c.W c.H c.x0 c.x1 c.y0 c.y1 c.pw c.ph … 描画域（y0 が上、y1 が下）
     c.sx(v) c.sy(v)        … データ → viewBox 座標
     c.ix(px) c.iy(py)      … viewBox 座標 → データ
     c.k                    … 表示の倍率（画面 px / viewBox 単位。測れないとき 0）
     c.fs(base)             … 文字の最小サイズを当てた後の大きさ
     c.xTicks c.yTicks      … 決まった目盛り [{ v, label }]
     c.axes(o)              … 刻み線・軸・目盛りラベル・軸ラベルの SVG 文字列。
                              o.grid(false で刻み線なし) o.axes(false で軸線なし) o.labels(false で軸ラベルなし)
     c.defs()               … clipPath の <defs>（axes が最初に入れる。axes を使わないとき用）
     c.path(pts, st)        … 折れ線。描画域で切る（下の「線の書式 st」）
     c.area(pts, st)        … pts と基線 st.base（既定 y.min）の間を塗る。clipPath で切る
     c.line(xa, ya, xb, yb, st) c.vline(x, st) c.hline(y, st) … データ座標の線分
     c.rect(xa, ya, xb, yb, st) … データ座標の長方形（棒グラフ・範囲の塗り）
     c.dot(x, y, st)        … 点（st.r 既定 7、st.fill、白い縁）
     c.text(x, y, str, ts)  … viewBox 座標に文字（ts は下の「文字の書式」）。重なり回避の記録にも入る
     c.put(cands, str, ts)  … 候補 [{ x, y, anchor }] から、ラベル・曲線・凡例・描画域の外を
                              避けられる最初の場所に置く。全部だめなら最も重なりの少ない候補
     c.place(cands, str, fs) … 置き場所だけを返す { x, y, anchor, rect, cost }（記録はしない）
     c.avoid(rect) c.avoidCurve(pts) c.avoidPoints(screenPts) … 避ける物を足す
                              （c.path は既定で曲線を記録する。st.avoid:false で記録しない）
     c.legend(items, o)     … 線見本つきの凡例。items: [{ label, color, dash, width, type }]
                              type: 'line'（既定）'box' 'area' 'dot'。o: { x, y, fs(13), gap(18), maxW, at }
                              at: 'auto'（既定）は描画域の上端の内側で、それまでに描いた曲線・文字と
                              いちばん重ならない場所（同じなら左上→右上→間の順。幅を詰めて折り返す案も試す。
                              曲線を先に描いてから呼ぶと効く）。'tl' 'tr' で固定。
                              凡例の範囲は重なり回避に入る
     c.placer               … 重なり回避の記録（Chart2D.Placer）

   ■ 線の書式 st
     color(stroke) width(2) dash('solid' 'dash' 'dot' 'dashdot' か "6 4") opacity cap join
     fill（area・rect・dot） clip（path: 'geom' 既定・'rect'・false）
     avoid（path: 曲線を重なり回避に入れるか。既定 true）  attrs（そのまま足す属性の文字列）

   ■ 文字の書式 ts
     fs(14) fill('var(--ink2)') weight anchor('start' 'middle' 'end') rotate attrs fit(false で最小サイズを当てない)

   ■ 目盛りと数の書式
     Chart2D.niceStep(span, maxN, steps)   … 1・2・5×10ⁿ のうち、区間が maxN 以下になる最小の刻み
     Chart2D.niceTicks(lo, hi, o)          → { step, min, max, ticks:[数], decimals }
         o: 数なら maxN。{ maxN(6) | n(目安の区間数), steps([1,2,5]), extend(false) }
         extend:true で min・max を刻みの倍数まで広げる（solutions の作法）。
         false なら [lo, hi] の中の目盛りだけ（gas-laws の niceTicks(max, n) は niceTicks(0, max, { n })）
     Chart2D.ticks(lo, hi, o)              → [{ v, label }]
         o: { step | n | maxN | steps, scale（ラベルを v/scale で書く）, decimals, format(v), extend }
     Chart2D.decimalsFor(step)             … 刻みを書き切る小数の桁数
     Chart2D.fmt(x, d, { sign })           … 小数 d 桁。負は「−」。sign:true で正に「+」
     Chart2D.fmtSci(x, o)                  … 有効数字3桁の科学表記（2.27×10⁵）。負は「−」
         o: 単位の文字列（例 'Pa'。gas-laws と同じく常に科学表記、×10⁰ は省く）か
            { sig(3), unit, plain([0.01, 1000]) | false }。plain の範囲は普通の書き方
     Chart2D.minus(str) Chart2D.sup(n) Chart2D.esc(str)

   ■ 文字の幅と重なり
     Chart2D.textWidth(str, fs)            … 文字幅の概算（全角 1.0、半角 0.58、下付き 0.6）
     Chart2D.labelRect(x, y, str, anchor, fs) → { x0, x1, y0, y1 }
     Chart2D.rectsOverlap(a, b, pad)
     new Chart2D.Placer(bounds)            … add(rect) addText(…) addPath(screenPts) addPoints(pts)
                                             place(cands, str, fs) → { x, y, anchor, rect, cost }
     Chart2D.placeLabel(cands, str, fs, taken) … 旧 reaction-rate と同じ形（taken は矩形の配列）

   ■ 描く・足す
     Chart2D.render(svg, str, o)  … innerHTML を差し替え、文字の最小サイズを当て、
                                    ホバー中なら表示を描き直す。o: { chart, label（aria-label）}
     Chart2D.append(svg, str)     … 文字列を子として足す（DOM で組むページ用）
     Chart2D.el(name, attrs, text) … createElementNS の短縮
     Chart2D.sample(f, a, b, n)   → [[x, f(x)], …]
     Chart2D.clipPolyline(pts, box) … 画面座標の折れ線を矩形で切り、続いている区間の配列を返す

   ■ ホバー
     Chart2D.hover(svg, o) → { refresh(), hide(), show(x), destroy() }
       o.tip      … 表示用の div（要素か id）。省略すると svg の親に作る（.tooltip を付ける）
       o.chart()  … 最新の chart を返す関数。省略すると render で渡した chart を使う
       o.domain   … [a, b] か関数。この外ではマウスでは消え、キーボードでは端で止まる
       o.series   … [{ y: x => 値, color }] か、それを返す関数。曲線上に点を出す
       o.lines(x, ys, pts) … 表示する行の配列（HTML 可）か文字列。null で隠す
       o.snap(x)  … x を丸める（離散データ用）
       o.step     … ← → 1回で動く量（既定は範囲の 1/100。Shift で 10 倍）
       o.crosshair(true) … 縦線を出す。o.hline(false) で点から縦軸への横線も出す
       o.onMove(x|null)  … 動いたとき・消えたときに呼ぶ
     座標は getScreenCTM で換算するので、全画面で左右に余白が出てもずれない。
     svg に tabindex=0 を付け、フォーカス中は ← → Home End で動かし、Esc で消す。
     pointer（マウス・ペン・タッチ）と、pointer がないブラウザの touch に対応。

   ■ 文字の最小サイズ
     svg の表示の倍率 k（画面 px / viewBox 単位）から、文字が画面上で minPx 未満に
     ならないよう font-size を大きくする。倍率は maxBoost まで。もとの大きさは
     data-fs に残すので何度当てても同じになる。tspan の font-size も同じ倍率で直す。
     data-fit="no" の要素の中は触らない。font-size を CSS（class）で決めている文字は対象外。
     Chart2D.fitText(svg, { minPx, maxBoost })   今の倍率で当てる
     Chart2D.scaleOf(svg)                         表示の倍率（測れないとき 0）
     Chart2D.watch(svg, redraw)                   大きさが変わったら redraw（なければ fitText）。
                                                  ResizeObserver がなければ window の resize
     Chart2D.defaults                             { minPx: 12, maxBoost: 2 } を書き換えると全体に効く

   ■ 色
     Chart2D.textOn(bg, o)   … 地の色に重ねる文字色を白か黒から選ぶ（WCAG のコントラスト比で
                               大きい方）。bg は 'var(--h2)' でもよい（:root の値を読む）。
                               o: { light('#fff'), dark('var(--t-ink)'), alpha（地の不透明度。白に重ねて計算） }
     Chart2D.resolveColor(c) → [r, g, b, a] か null
     Chart2D.DASH            … 線種の名前と stroke-dasharray の対応

   ■ 描画の方針
     requestAnimationFrame は使わない（授業用のプレビューでは hidden 扱いで止まるため）。
     ホバーと大きさの変化はイベントで描く。
   ============================================================ */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const MINUS = '−';
  const defaults = { minPx: 12, maxBoost: 2 };
  const DASH = { solid: '', dash: '8 5', dashed: '8 5', dot: '2 5', dotted: '2 5', dashdot: '10 4 2 4', long: '14 6' };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r1 = v => Math.round(v * 10) / 10;
  const n1 = v => String(r1(v));
  const getEl = x => (typeof x === 'string' ? (typeof document !== 'undefined' ? document.getElementById(x) : null) : x || null);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- 数の書式 ---------- */
  const SUPD = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
  const sup = n => String(n).split('').map(c => (c === '-' ? '⁻' : c === '+' ? '⁺' : SUPD[+c] ?? c)).join('');
  // 数字の前の「-」だけを「−」にする（文中のハイフンや「–」はそのまま）
  const minus = s => String(s).replace(/-(?=[\d.∞])/g, MINUS);

  function fmt(x, d = 0, o) {
    x = +x;
    if (!isFinite(x)) return '—';
    let s = x.toFixed(d);
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);          // −0.0 は 0.0
    if (o && o.sign && x > 0 && +s !== 0) s = '+' + s;
    return minus(s);
  }

  function fmtSci(x, o) {
    if (typeof o === 'string') o = { unit: o, plain: false };
    else if (typeof o === 'number') o = { sig: o };
    o = o || {};
    const sig = o.sig ?? 3, unit = o.unit ? ' ' + o.unit : '';
    const plain = o.plain === undefined ? [0.01, 1000] : o.plain;
    x = +x;
    if (!isFinite(x)) return '—' + unit;
    if (x === 0) return '0' + unit;
    const sign = x < 0 ? MINUS : '';
    x = Math.abs(x);
    const r = +x.toPrecision(sig);
    if (plain && r >= plain[0] && r < plain[1]) return sign + r.toPrecision(sig) + unit;
    let e = Math.floor(Math.log10(x));
    let m = (x / Math.pow(10, e)).toPrecision(sig);
    if (+m >= 10) { m = (+m / 10).toPrecision(sig); e++; }
    if (e === 0) return sign + m + unit;
    return `${sign}${m}×10${sup(e)}${unit}`;
  }

  /* ---------- 目盛り ---------- */
  function decimalsFor(step) {
    for (let d = 0; d < 10; d++) {
      const v = step * Math.pow(10, d);
      if (Math.round(v) !== 0 && Math.abs(v - Math.round(v)) < 1e-6 * Math.abs(v)) return d;
    }
    return 10;
  }

  function niceStep(span, maxN = 6, steps = [1, 2, 5]) {
    span = Math.abs(span);
    if (!(span > 0) || !isFinite(span)) return 1;
    const raw = span / Math.max(1, maxN);
    const p0 = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const p of [p0, p0 * 10, p0 * 100]) for (const f of steps) if (f * p >= raw * (1 - 1e-9)) return +(f * p).toPrecision(12);
    return p0 * 100;
  }
  // 目安の区間数 n にいちばん近い刻み（gas-laws の旧 niceTicks の作法）
  function nearStep(span, n, steps = [1, 2, 5]) {
    const raw = Math.abs(span) / Math.max(1, n);
    if (!(raw > 0) || !isFinite(raw)) return 1;
    const p0 = Math.pow(10, Math.floor(Math.log10(raw)));
    let best = p0, bd = Infinity;
    for (const p of [p0 / 10, p0, p0 * 10]) for (const f of steps) {
      const d = Math.abs(Math.log(f * p / raw));
      if (d < bd) { bd = d; best = f * p; }
    }
    return +best.toPrecision(12);
  }

  function niceTicks(lo, hi, o) {
    if (typeof o === 'number') o = { maxN: o };
    o = o || {};
    if (hi < lo) [lo, hi] = [hi, lo];
    const steps = o.steps || [1, 2, 5];
    let step = o.step || (o.n ? nearStep(hi - lo, o.n, steps) : niceStep(hi - lo, o.maxN ?? 6, steps));
    if (!(step > 0)) step = 1;
    let a = Math.floor(lo / step + 1e-9), b = Math.ceil(hi / step - 1e-9);
    if (!o.extend) { a = Math.ceil(lo / step - 1e-9); b = Math.floor(hi / step + 1e-9); }
    const ticks = [];
    for (let k = a; k <= b && ticks.length < 1000; k++) ticks.push(+(k * step).toPrecision(12));
    return {
      step,
      min: o.extend ? +(a * step).toPrecision(12) : lo,
      max: o.extend ? +(b * step).toPrecision(12) : hi,
      ticks,
      decimals: decimalsFor(step),
    };
  }

  function ticks(lo, hi, o) {
    if (typeof o === 'number') o = { step: o };
    o = o || {};
    const scale = o.scale || 1;
    let t;
    if (o.values) t = { ticks: o.values.slice(), step: o.values.length > 1 ? Math.abs(o.values[1] - o.values[0]) : 1 };
    else t = niceTicks(lo, hi, o);
    const d = o.decimals ?? decimalsFor(t.step / scale);
    return t.ticks.map(v => ({ v, label: o.format ? o.format(v) : fmt(v / scale, d) }));
  }

  /* ---------- 文字の幅と重なり ---------- */
  const stripTags = s => String(s).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  function charW(ch) {
    const c = ch.codePointAt(0);
    if (c < 128) return ch === ' ' ? 0.3 : /[A-Z]/.test(ch) ? 0.66 : /[il.,:;'|!]/.test(ch) ? 0.3 : 0.56;
    if ((c >= 0x2070 && c <= 0x209f) || c === 0xb2 || c === 0xb3 || c === 0xb9) return 0.42;   // 上付き・下付き
    if (c === 0x2212 || c === 0xd7 || c === 0xb7 || c === 0x2013) return 0.6;
    if (c >= 0x2e80 || (c >= 0x2190 && c <= 0x21ff) || (c >= 0x3000 && c <= 0x30ff) || (c >= 0xff00 && c <= 0xffef)) return 1.0;
    return 0.62;                                                                              // ギリシャ文字など
  }
  const textWidth = (str, fs) => [...stripTags(str)].reduce((w, ch) => w + charW(ch) * fs, 0);
  function labelRect(x, y, text, anchor, fs) {
    const w = textWidth(text, fs);
    const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    return { x0, x1: x0 + w, y0: y - fs * 0.9, y1: y + fs * 0.3 };
  }
  const rectsOverlap = (a, b, pad = 1) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
  const overlapArea = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

  // 置き場所の記録。矩形（ラベル・凡例）と点（曲線のサンプル）と、はみ出してはいけない範囲を持つ
  class Placer {
    constructor(bounds) { this.rects = []; this.pts = []; this.bounds = bounds || null; this.pad = 2; }
    add(rect) { if (rect) this.rects.push(rect); return rect; }
    addText(x, y, text, anchor, fs) { return this.add(labelRect(x, y, text, anchor, fs)); }
    addPoints(pts) { for (const p of pts) if (isFinite(p[0]) && isFinite(p[1])) this.pts.push([p[0], p[1]]); }
    // 折れ線を 4 単位ごとに点で埋めて記録する（点の少ない直線も避けられるように）
    addPath(pts) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!isFinite(p[0]) || !isFinite(p[1])) continue;
        this.pts.push([p[0], p[1]]);
        const q = pts[i + 1];
        if (!q || !isFinite(q[0]) || !isFinite(q[1])) continue;
        const n = Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4);
        for (let k = 1; k < n; k++) this.pts.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
      }
    }
    cost(r) {
      let c = 0;
      for (const t of this.rects) if (rectsOverlap(r, t, this.pad)) c += 100 + overlapArea(r, t);
      const pad = this.pad + 1;
      for (const p of this.pts) if (p[0] > r.x0 - pad && p[0] < r.x1 + pad && p[1] > r.y0 - pad && p[1] < r.y1 + pad) c += 4;
      const b = this.bounds;
      if (b) {
        const out = Math.max(0, b.x0 - r.x0) + Math.max(0, r.x1 - b.x1) + Math.max(0, b.y0 - r.y0) + Math.max(0, r.y1 - b.y1);
        if (out > 0) c += 200 + out * 10;
      }
      return c;
    }
    place(cands, text, fs) {
      let best = null;
      for (const cd of cands) {
        const rect = labelRect(cd.x, cd.y, text, cd.anchor || 'start', cd.fs || fs);
        const cost = this.cost(rect);
        if (cost === 0) return { ...cd, anchor: cd.anchor || 'start', rect, cost };
        if (!best || cost < best.cost) best = { ...cd, anchor: cd.anchor || 'start', rect, cost };
      }
      return best;
    }
  }
  // 旧 reaction-rate と同じ形。taken は矩形の配列か Placer
  function placeLabel(cands, text, fs, taken) {
    const P = taken instanceof Placer ? taken : Object.assign(new Placer(null), { rects: taken || [] });
    return P.place(cands, text, fs);
  }

  /* ---------- 線分のクリップ（Liang–Barsky） ---------- */
  function clipSeg(p, q, b) {
    let t0 = 0, t1 = 1;
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const chk = (pp, qq) => {
      if (pp === 0) return qq >= 0;
      const r = qq / pp;
      if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (chk(-dx, p[0] - b.x0) && chk(dx, b.x1 - p[0]) && chk(-dy, p[1] - b.y0) && chk(dy, b.y1 - p[1])) {
      return [[p[0] + t0 * dx, p[1] + t0 * dy], [p[0] + t1 * dx, p[1] + t1 * dy], t0 > 0, t1 < 1];
    }
    return null;
  }
  // 画面座標の折れ線を矩形 box で切る。続いている区間ごとの配列を返す
  function clipPolyline(pts, box) {
    const runs = [];
    let cur = null;
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i], q = pts[i + 1];
      if (![p[0], p[1], q[0], q[1]].every(isFinite)) { cur = null; continue; }
      const c = clipSeg(p, q, box);
      if (!c) { cur = null; continue; }
      if (Math.abs(c[1][0] - c[0][0]) + Math.abs(c[1][1] - c[0][1]) < 1e-9 && cur) { if (c[3]) cur = null; continue; }
      if (!cur || c[2]) { cur = [c[0]]; runs.push(cur); }
      cur.push(c[1]);
      if (c[3]) cur = null;
    }
    if (pts.length === 1 && pts[0].every(isFinite)) runs.push([pts[0]]);
    return runs;
  }

  /* ---------- 色 ---------- */
  function parseColor(s) {
    s = String(s).trim();
    let m;
    if (s[0] === '#') {
      const h = s.slice(1);
      if (h.length === 3 || h.length === 4) return [0, 1, 2].map(i => parseInt(h[i] + h[i], 16)).concat(h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1);
      if (h.length === 6 || h.length === 8) return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1);
      return null;
    }
    if ((m = s.match(/^rgba?\(([^)]+)\)$/i))) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(v => (v.endsWith('%') ? parseFloat(v) * 2.55 : +v));
      if (p.length >= 3 && p.slice(0, 3).every(isFinite)) return [p[0], p[1], p[2], isFinite(p[3]) ? p[3] : 1];
      return null;
    }
    if (/^white$/i.test(s)) return [255, 255, 255, 1];
    if (/^black$/i.test(s)) return [0, 0, 0, 1];
    return null;
  }
  // 'var(--x)' を :root（か o.el）の計算値でたどる
  function resolveColor(c, el) {
    let s = String(c || '').trim();
    for (let i = 0; i < 6; i++) {
      const m = s.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/);
      if (!m) break;
      let v = '';
      try {
        if (typeof getComputedStyle !== 'undefined' && typeof document !== 'undefined') {
          v = getComputedStyle(el || document.documentElement).getPropertyValue(m[1]).trim();
        }
      } catch (e) { v = ''; }
      s = v || (m[2] || '').trim();
    }
    return parseColor(s);
  }
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const relLum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const contrast = (a, b) => { const la = relLum(a), lb = relLum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  function textOn(bg, o) {
    o = o || {};
    const light = o.light || '#fff', dark = o.dark || 'var(--t-ink)';
    let c = resolveColor(bg, o.el);
    if (!c) return dark;
    const a = (o.alpha ?? 1) * (c[3] ?? 1);
    if (a < 1) c = [0, 1, 2].map(i => c[i] * a + 255 * (1 - a));
    const L = resolveColor(light, o.el) || [255, 255, 255], D = resolveColor(dark, o.el) || [23, 32, 51];
    return contrast(c, L) >= contrast(c, D) ? light : dark;
  }

  /* ---------- 表示の倍率と文字の最小サイズ ---------- */
  function viewBoxOf(svg) {
    try {
      const vb = svg.viewBox && svg.viewBox.baseVal;
      if (vb && vb.width > 0) return { w: vb.width, h: vb.height };
    } catch (e) { /* なし */ }
    const a = (svg.getAttribute && svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    return a.length === 4 && a[2] > 0 ? { w: a[2], h: a[3] } : null;
  }
  function scaleOf(svg) {
    svg = getEl(svg);
    if (!svg || !svg.getBoundingClientRect) return 0;
    const r = svg.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) return 0;
    try {
      const m = svg.getScreenCTM && svg.getScreenCTM();
      if (m && m.a) return Math.hypot(m.a, m.b);
    } catch (e) { /* 下で概算 */ }
    const vb = viewBoxOf(svg);
    return vb ? Math.min(r.width / vb.w, r.height / vb.h) : 1;
  }
  const effFs = (base, k, minPx, maxBoost) => (k > 0 ? r1(base * clamp(minPx / (base * k), 1, maxBoost)) : base);

  function fitText(svg, o) {
    svg = getEl(svg);
    if (!svg || !svg.querySelectorAll) return;
    o = Object.assign({}, defaults, svg.__c2dFit || {}, o || {});
    const k = scaleOf(svg);
    if (!k) return;
    svg.querySelectorAll('text').forEach(t => {
      if (t.closest && t.closest('[data-fit="no"]')) return;
      let base = t.getAttribute('data-fs');
      if (base == null) {
        base = t.getAttribute('font-size');
        if (!base) return;
        t.setAttribute('data-fs', base);
      }
      base = parseFloat(base);
      if (!(base > 0)) return;
      const eff = effFs(base, k, o.minPx, o.maxBoost);
      t.setAttribute('font-size', n1(eff));
      const f = eff / base;
      t.querySelectorAll('tspan').forEach(sp => {
        let b = sp.getAttribute('data-fs');
        if (b == null) { b = sp.getAttribute('font-size'); if (!b) return; sp.setAttribute('data-fs', b); }
        b = parseFloat(b);
        if (b > 0) sp.setAttribute('font-size', n1(b * f));
      });
    });
  }

  const watched = new Map();
  let ro = null, winHooked = false;
  function onResized(svg) {
    const w = watched.get(svg);
    if (!w) return;
    const k = scaleOf(svg);
    if (!k) return;
    // 前回描き直したときの倍率と比べる（少しずつ縮めても、合計で 2% を超えたら描き直す）
    const changed = !w.k || Math.abs(k - w.k) / w.k > 0.02;
    if (changed) w.k = k;
    if (changed && w.redraw) w.redraw();
    else fitText(svg);
  }
  function watch(svg, redraw, o) {
    svg = getEl(svg);
    if (!svg) return () => {};
    if (o) svg.__c2dFit = o;
    watched.set(svg, { redraw, k: scaleOf(svg) });
    if (typeof ResizeObserver !== 'undefined') {
      if (!ro) ro = new ResizeObserver(es => es.forEach(e => onResized(e.target)));
      ro.observe(svg);
    } else if (!winHooked && typeof window !== 'undefined') {
      winHooked = true;
      window.addEventListener('resize', () => watched.forEach((_, s) => onResized(s)));
    }
    return () => { watched.delete(svg); if (ro) ro.unobserve(svg); };
  }

  /* ---------- SVG の部品 ---------- */
  function el(name, attrs, text) {
    const n = document.createElementNS(NS, name);
    if (attrs) for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null && text !== '') n.textContent = text;
    return n;
  }
  function append(svg, str) {
    svg = getEl(svg);
    if (svg && str) svg.insertAdjacentHTML('beforeend', str);
    return svg;
  }
  function render(svg, str, o) {
    svg = getEl(svg);
    if (!svg) return;
    o = o || {};
    svg.innerHTML = str;
    if (o.chart) svg.__c2d = o.chart;
    if (o.label != null) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label); }
    fitText(svg);
    if (svg.__c2dHover) svg.__c2dHover.refresh();
  }
  const sample = (f, a, b, n = 200) => { const out = []; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; out.push([x, f(x)]); } return out; };

  const dashOf = d => (d == null || d === false ? '' : DASH[d] !== undefined ? DASH[d] : String(d));
  function strokeAttrs(st) {
    const col = st.color || st.stroke || 'var(--blue)';
    const dash = dashOf(st.dash);
    let a = ` stroke="${col}" stroke-width="${st.width ?? 2}"`;
    if (dash) a += ` stroke-dasharray="${dash}"`;
    if (st.opacity != null) a += ` opacity="${st.opacity}"`;
    a += ` stroke-linejoin="${st.join || 'round'}" stroke-linecap="${st.cap || (dash ? 'butt' : 'round')}"`;
    if (st.attrs) a += ' ' + st.attrs;
    return a;
  }
  function textSvg(x, y, str, ts, fsEff) {
    const fs = ts.fs ?? 14;
    const anchor = ts.anchor || 'start';
    let a = `<text x="${n1(x)}" y="${n1(y)}"`;
    if (anchor !== 'start') a += ` text-anchor="${anchor}"`;
    a += ` font-size="${n1(fsEff)}"`;
    if (ts.fit !== false) a += ` data-fs="${fs}"`;
    else a += ` data-fit="no"`;
    if (ts.weight) a += ` font-weight="${ts.weight}"`;
    a += ` fill="${ts.fill || 'var(--ink2)'}"`;
    if (ts.rotate) a += ` transform="rotate(${ts.rotate} ${n1(x)} ${n1(y)})"`;
    if (ts.attrs) a += ' ' + ts.attrs;
    return `${a}>${str}</text>`;
  }

  let uid = 0;
  function chart(opts) {
    const o = Object.assign({
      W: 760, H: 480, fontTick: 14, fontLabel: 16, clipPad: 3,
      tickColor: 'var(--ink2)', labelColor: 'var(--ink)', gridColor: 'var(--grid)', axisColor: 'var(--axis)',
    }, opts || {});
    const svg = getEl(o.svg);
    const m = Object.assign({ l: 78, r: 26, t: 26, b: 62 }, o.margin || {});
    const W = o.W, H = o.H;
    const X = Object.assign({ min: 0, max: 1, reverse: false, grid: true, label: '' }, o.x || {});
    const Y = Object.assign({ min: 0, max: 1, reverse: false, grid: true, label: '' }, o.y || {});
    if (svg && (o.minPx != null || o.maxBoost != null)) svg.__c2dFit = Object.assign({}, svg.__c2dFit || {}, o.minPx != null ? { minPx: o.minPx } : {}, o.maxBoost != null ? { maxBoost: o.maxBoost } : {});
    const fit = Object.assign({}, defaults, svg && svg.__c2dFit || {});
    const k = svg ? scaleOf(svg) : 0;
    const fs = base => effFs(base, k, fit.minPx, fit.maxBoost);
    const mkTicks = (A) => {
      const t = A.ticks;
      if (Array.isArray(t)) {
        if (!t.length) return [];
        if (typeof t[0] === 'number') {
          const d = decimalsFor(t.length > 1 ? Math.abs(t[1] - t[0]) : 1);
          return t.map(v => ({ v, label: A.tickFmt ? A.tickFmt(v) : fmt(v, d) }));
        }
        return t.map(v => ({ v: v.v, label: v.label != null ? minus(v.label) : A.tickFmt ? A.tickFmt(v.v) : fmt(v.v, 0) }));
      }
      const tt = ticks(Math.min(A.min, A.max), Math.max(A.min, A.max), Object.assign({ maxN: 6 }, t || {}, A.tickFmt ? { format: A.tickFmt } : {}));
      return tt;
    };
    const xTicks = mkTicks(X), yTicks = mkTicks(Y);
    // 文字の最小サイズで目盛りラベル・軸ラベルが大きくなったときは、左と下の余白を広げて
    // 目盛りと軸ラベルが重ならないようにする（autoMargin:false で止める）
    if (o.autoMargin !== false) {
      const fT = fs(o.fontTick), fL = fs(o.fontLabel);
      const tw = yTicks.reduce((w, t) => Math.max(w, textWidth(t.label, fT)), 0);
      const needL = 10 + tw + 6 + (Y.label ? fL * 1.3 : 4);
      if (needL > m.l) m.l = Math.min(needL, W * 0.3);
      const needB = 8 + fT + (X.label ? 8 + fL * 1.25 : 6);
      if (needB > m.b) m.b = Math.min(needB, H * 0.3);
    }
    const x0 = m.l, x1 = W - m.r, y0 = m.t, y1 = H - m.b, pw = x1 - x0, ph = y1 - y0;
    const xs = (X.max - X.min) || 1, ys = (Y.max - Y.min) || 1;
    const sx = v => (X.reverse ? x1 - (v - X.min) / xs * pw : x0 + (v - X.min) / xs * pw);
    const sy = v => (Y.reverse ? y0 + (v - Y.min) / ys * ph : y1 - (v - Y.min) / ys * ph);
    const ix = px => X.min + (X.reverse ? (x1 - px) : (px - x0)) / pw * xs;
    const iy = py => Y.min + (Y.reverse ? (py - y0) : (y1 - py)) / ph * ys;
    const clipId = 'c2d-clip-' + (svg && svg.id ? svg.id : 'n' + (++uid));
    let defsOut = false;
    const placer = new Placer({ x0: x0 + 2, x1: x1 - 2, y0: y0 + 2, y1: y1 - 2 });

    const c = {
      W, H, x0, x1, y0, y1, pw, ph, sx, sy, ix, iy, k, fs, x: X, y: Y, xTicks, yTicks, placer, clipId, svg,
      defs() {
        if (defsOut) return '';
        defsOut = true;
        const p = o.clipPad;
        return `<defs><clipPath id="${clipId}"><rect x="${n1(x0 - p)}" y="${n1(y0 - p)}" width="${n1(pw + 2 * p)}" height="${n1(ph + 2 * p)}"/></clipPath></defs>`;
      },
      axes(ao) {
        ao = ao || {};
        let s = c.defs();
        const fT = fs(o.fontTick), fL = fs(o.fontLabel);
        const xmin = Math.min(X.min, X.max), ymin = Math.min(Y.min, Y.max);
        const near = (a, b, span) => Math.abs(a - b) < Math.abs(span) * 1e-9;
        if (ao.grid !== false) {
          if (X.grid !== false) for (const t of xTicks) {
            if (near(t.v, X.reverse ? X.max : X.min, xs)) continue;
            s += `<line x1="${n1(sx(t.v))}" y1="${y0}" x2="${n1(sx(t.v))}" y2="${y1}" stroke="${o.gridColor}" stroke-width="1"/>`;
          }
          if (Y.grid !== false) for (const t of yTicks) {
            if (near(t.v, Y.reverse ? Y.max : Y.min, ys)) continue;
            s += `<line x1="${x0}" y1="${n1(sy(t.v))}" x2="${x1}" y2="${n1(sy(t.v))}" stroke="${o.gridColor}" stroke-width="1"/>`;
          }
        }
        if (ao.axes !== false) {
          s += `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${o.axisColor}" stroke-width="1.5"/>`;
          s += `<line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${o.axisColor}" stroke-width="1.5"/>`;
        }
        // 目盛りラベル。隣と重なるときは 2 つに 1 つ、3 つに 1 つ…と間引く（刻み線は残す）
        // 画面の左から右の順に並べてから判定する（reverse の軸や降順で渡された目盛りでも同じに扱う）
        const xIn = xTicks.filter(t => t.v >= xmin - xs * 1e-9 && t.v <= xmin + Math.abs(xs) * (1 + 1e-9))
          .slice().sort((a, b) => sx(a.v) - sx(b.v));
        let every = 1;
        for (; every < 10; every++) {
          let ok = true, prev = null;
          for (let i = 0; i < xIn.length; i += every) {
            const r = labelRect(sx(xIn[i].v), 0, xIn[i].label, 'middle', fT);
            if (prev && prev.x1 + 6 > r.x0) { ok = false; break; }
            prev = r;
          }
          if (ok) break;
        }
        const tyX = y1 + 8 + fT;
        xIn.forEach((t, i) => {
          if (i % every) return;
          s += `<text x="${n1(sx(t.v))}" y="${n1(tyX)}" text-anchor="middle" font-size="${n1(fT)}" data-fs="${o.fontTick}" fill="${o.tickColor}">${t.label}</text>`;
        });
        const yIn = yTicks.filter(t => t.v >= ymin - ys * 1e-9 && t.v <= ymin + Math.abs(ys) * (1 + 1e-9));
        let yEvery = 1;
        if (yIn.length > 1) {
          const gap = Math.abs(sy(yIn[1].v) - sy(yIn[0].v));
          while (yEvery < 10 && gap * yEvery < fT * 1.15) yEvery++;
        }
        let maxTW = 0;
        yIn.forEach((t, i) => {
          if (i % yEvery) return;
          maxTW = Math.max(maxTW, textWidth(t.label, fT));
          s += `<text x="${n1(x0 - 10)}" y="${n1(sy(t.v) + fT * 0.36)}" text-anchor="end" font-size="${n1(fT)}" data-fs="${o.fontTick}" fill="${o.tickColor}">${t.label}</text>`;
        });
        if (ao.labels !== false) {
          if (X.label) {
            const ly = X.labelPos ?? Math.min(H - 6, Math.max(tyX + fL + 6, H - 14));
            s += `<text x="${n1((x0 + x1) / 2)}" y="${n1(ly)}" text-anchor="middle" font-size="${n1(fL)}" data-fs="${o.fontLabel}" fill="${o.labelColor}">${X.label}</text>`;
          }
          if (Y.label) {
            const lx = Y.labelPos ?? Math.max(fL * 1.05, Math.min(x0 - 16 - maxTW, x0 * 0.26));
            const my = (y0 + y1) / 2;
            s += `<text x="${n1(lx)}" y="${n1(my)}" text-anchor="middle" font-size="${n1(fL)}" data-fs="${o.fontLabel}" fill="${o.labelColor}" transform="rotate(-90 ${n1(lx)} ${n1(my)})">${Y.label}</text>`;
          }
        }
        return s;
      },
      path(pts, st) {
        st = st || {};
        const scr = pts.map(p => [sx(p[0]), sy(p[1])]);
        let runs;
        const mode = st.clip === undefined ? 'geom' : st.clip;
        if (mode === 'geom') runs = clipPolyline(scr, { x0: x0 - 0.01, x1: x1 + 0.01, y0: y0 - 0.01, y1: y1 + 0.01 });
        else {
          runs = [];
          let cur = null;
          for (const p of scr) {
            if (!isFinite(p[0]) || !isFinite(p[1])) { cur = null; continue; }
            if (!cur) { cur = []; runs.push(cur); }
            cur.push(p);
          }
        }
        runs = runs.filter(r => r.length > 1);
        if (!runs.length) return '';
        if (st.avoid !== false) runs.forEach(r => placer.addPath(r));
        const d = runs.map(r => r.map((p, i) => (i ? 'L' : 'M') + n1(p[0]) + ' ' + n1(p[1])).join(' ')).join(' ');
        const cp = mode === 'rect' ? ` clip-path="url(#${clipId})"` : '';
        return (mode === 'rect' ? c.defs() : '') + `<path d="${d}" fill="none"${strokeAttrs(st)}${cp}/>`;
      },
      area(pts, st) {
        st = st || {};
        const good = pts.filter(p => isFinite(p[0]) && isFinite(p[1]));
        if (good.length < 2) return '';
        const base = st.base ?? Math.min(Y.min, Y.max);
        const by = n1(sy(base));
        let d = `M${n1(sx(good[0][0]))} ${by} ` + good.map(p => `L${n1(sx(p[0]))} ${n1(sy(p[1]))}`).join(' ') + ` L${n1(sx(good[good.length - 1][0]))} ${by} Z`;
        if (st.lower) {   // 2 本の曲線の間（lower は同じ x の列で逆順に回る）
          const lo = st.lower.filter(p => isFinite(p[0]) && isFinite(p[1])).slice().reverse();
          d = good.map((p, i) => (i ? 'L' : 'M') + n1(sx(p[0])) + ' ' + n1(sy(p[1]))).join(' ') + ' ' + lo.map(p => `L${n1(sx(p[0]))} ${n1(sy(p[1]))}`).join(' ') + ' Z';
        }
        const op = st.opacity != null ? ` opacity="${st.opacity}"` : '';
        const stroke = st.stroke ? ` stroke="${st.stroke}" stroke-width="${st.width ?? 1}"` : ' stroke="none"';
        return c.defs() + `<path d="${d}" fill="${st.fill || st.color || 'var(--blue)'}"${op}${stroke} clip-path="url(#${clipId})"${st.attrs ? ' ' + st.attrs : ''}/>`;
      },
      line(xa, ya, xb, yb, st) {
        st = Object.assign({ width: 1.2, color: 'var(--axis)' }, st || {});
        return c.path([[xa, ya], [xb, yb]], Object.assign({ avoid: false }, st));
      },
      vline(x, st) { return c.line(x, Y.min, x, Y.max, st); },
      hline(y, st) { return c.line(X.min, y, X.max, y, st); },
      rect(xa, ya, xb, yb, st) {
        st = st || {};
        const ax = sx(xa), bx = sx(xb), ay = sy(ya), by = sy(yb);
        const op = st.opacity != null ? ` opacity="${st.opacity}"` : '';
        const stroke = st.stroke ? ` stroke="${st.stroke}" stroke-width="${st.width ?? 1}"` : '';
        return c.defs() + `<rect x="${n1(Math.min(ax, bx))}" y="${n1(Math.min(ay, by))}" width="${n1(Math.abs(bx - ax))}" height="${n1(Math.abs(by - ay))}"${st.rx ? ` rx="${st.rx}"` : ''} fill="${st.fill || st.color || 'var(--blue)'}"${op}${stroke} clip-path="url(#${clipId})"${st.attrs ? ' ' + st.attrs : ''}/>`;
      },
      dot(x, y, st) {
        st = st || {};
        const px = sx(x), py = sy(y), r = st.r ?? 7;
        if (!isFinite(px) || !isFinite(py)) return '';
        if (st.avoid !== false) placer.add({ x0: px - r, x1: px + r, y0: py - r, y1: py + r });
        return `<circle cx="${n1(px)}" cy="${n1(py)}" r="${r}" fill="${st.fill || st.color || 'var(--accent)'}" stroke="${st.stroke || '#fff'}" stroke-width="${st.width ?? 2.4}"${st.attrs ? ' ' + st.attrs : ''}/>`;
      },
      text(x, y, str, ts) {
        ts = ts || {};
        const f = ts.fit === false ? (ts.fs ?? 14) : fs(ts.fs ?? 14);
        if (ts.avoid !== false) placer.addText(x, y, str, ts.anchor || 'start', f);
        return textSvg(x, y, str, ts, f);
      },
      place(cands, str, f) { return placer.place(cands, str, fs(f ?? 14)); },
      put(cands, str, ts) {
        ts = ts || {};
        if (!Array.isArray(cands)) cands = [cands];
        const f = ts.fit === false ? (ts.fs ?? 14) : fs(ts.fs ?? 14);
        const p = placer.place(cands, str, f);
        if (!p) return '';
        placer.add(p.rect);
        c.last = p;
        return textSvg(p.x, p.y, str, Object.assign({}, ts, { anchor: p.anchor }), f);
      },
      avoid(rect) { placer.add(rect); },
      avoidCurve(pts) { placer.addPath(pts.map(p => [sx(p[0]), sy(p[1])])); },
      avoidPoints(pts) { placer.addPoints(pts); },
      legend(items, lo) {
        lo = lo || {};
        const f = fs(lo.fs ?? 13), sw = 26, gap = lo.gap ?? 18, lh = f * 1.45;
        const top = lo.y ?? y0 + Math.max(18, f + 5);
        const ws = items.map(it => sw + 6 + textWidth(it.label, f));
        // 幅 maxW で折り返したときの各項目の位置（左上からの相対）と全体の幅・高さ
        const layout = maxW => {
          const pos = [];
          let x = 0, y = 0, bw = 0;
          ws.forEach(w => {
            if (x > 0 && x + w > maxW) { x = 0; y += lh; }
            pos.push([x, y]);
            bw = Math.max(bw, x + w);
            x += w + gap;
          });
          return { pos, bw, bh: y };
        };
        const full = lo.maxW ?? (x1 - x0 - 16);
        let L = layout(full), left = lo.x ?? x0 + 8;
        if (lo.x == null && lo.at !== 'tl') {
          // at: 'auto'（既定）は描画域の上端に沿って左から右へ置き場所を試し（必要なら幅を詰めて
          // 2段以上に折る）、先に描いた曲線や文字といちばん重ならない置き方を選ぶ。'tr' は右上
          const box = (l, LL) => ({ x0: l - 12, x1: l + LL.bw + 12, y0: top - f - 4, y1: top + LL.bh + f * 0.3 + 6 });
          const opts = [];
          for (const mw of [full, full * 0.62, full * 0.45]) {
            const LL = layout(mw);
            // 左端から右端まで 9 か所を試す（左上を優先し、次に右上、間はその次）
            const lMin = x0 + 8, lMax = x1 - 8 - LL.bw;
            for (let i = 0; i <= 8; i++) {
              const at = i === 0 ? 'tl' : i === 8 ? 'tr' : 'mid';
              if (lo.at === 'tr' && at !== 'tr') continue;
              const l = lMax <= lMin ? lMin : lMin + (lMax - lMin) * i / 8;
              opts.push({ l, LL, cost: placer.cost(box(l, LL)) + LL.bh * 0.01 + (at === 'tl' ? 0 : at === 'tr' ? 0.001 : 0.002) });
            }
          }
          opts.sort((p, q) => p.cost - q.cost);
          left = opts[0].l; L = opts[0].LL;
        }
        let s = '', bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
        for (const [i, it] of items.entries()) {
          const w = ws[i], x = left + L.pos[i][0], y = top + L.pos[i][1];
          const col = it.color || 'var(--blue)';
          const type = it.type || 'line';
          const cy = y - f * 0.32;
          if (type === 'box') s += `<rect x="${n1(x + 7)}" y="${n1(cy - 6)}" width="12" height="12" rx="3" fill="${col}"${it.opacity != null ? ` opacity="${it.opacity}"` : ''}/>`;
          else if (type === 'area') s += `<rect x="${n1(x)}" y="${n1(cy - 7)}" width="${sw}" height="14" rx="3" fill="${col}" opacity="${it.opacity ?? .34}"/>`;
          else if (type === 'dot') s += `<circle cx="${n1(x + sw / 2)}" cy="${n1(cy)}" r="6" fill="${col}" stroke="#fff" stroke-width="2"/>`;
          else {
            const dash = dashOf(it.dash);
            s += `<line x1="${n1(x)}" y1="${n1(cy)}" x2="${n1(x + sw)}" y2="${n1(cy)}" stroke="${col}" stroke-width="${it.width ?? 3.4}"${dash ? ` stroke-dasharray="${dash}"` : ' stroke-linecap="round"'}/>`;
          }
          s += `<text x="${n1(x + sw + 6)}" y="${n1(y)}" font-size="${n1(f)}" data-fs="${lo.fs ?? 13}" font-weight="${lo.weight ?? 700}" fill="${lo.fill || 'var(--ink2)'}">${it.label}</text>`;
          bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x + w); by0 = Math.min(by0, y - f); by1 = Math.max(by1, y + f * 0.3);
        }
        if (items.length) placer.add({ x0: bx0 - 4, x1: bx1 + 4, y0: by0 - 3, y1: by1 + 3 });
        c.legendRect = items.length ? { x0: bx0, x1: bx1, y0: by0, y1: by1 } : null;
        return s;
      },
    };
    return c;
  }

  /* ---------- ホバー ---------- */
  function toLocal(svg, clientX, clientY) {
    try {
      const m = svg.getScreenCTM && svg.getScreenCTM();
      if (m && svg.createSVGPoint) {
        const p = svg.createSVGPoint();
        p.x = clientX; p.y = clientY;
        const q = p.matrixTransform(m.inverse());
        return { x: q.x, y: q.y };
      }
    } catch (e) { /* 下で概算 */ }
    const r = svg.getBoundingClientRect(), vb = viewBoxOf(svg) || { w: r.width, h: r.height };
    const k = Math.min(r.width / vb.w, r.height / vb.h) || 1;
    const ox = (r.width - vb.w * k) / 2, oy = (r.height - vb.h * k) / 2;   // preserveAspectRatio の既定（中央そろえ）
    return { x: (clientX - r.left - ox) / k, y: (clientY - r.top - oy) / k };
  }
  function toClient(svg, x, y) {
    try {
      const m = svg.getScreenCTM && svg.getScreenCTM();
      if (m && svg.createSVGPoint) {
        const p = svg.createSVGPoint();
        p.x = x; p.y = y;
        const q = p.matrixTransform(m);
        return { x: q.x, y: q.y };
      }
    } catch (e) { /* 下で概算 */ }
    const r = svg.getBoundingClientRect(), vb = viewBoxOf(svg) || { w: r.width, h: r.height };
    const k = Math.min(r.width / vb.w, r.height / vb.h) || 1;
    return { x: r.left + (r.width - vb.w * k) / 2 + x * k, y: r.top + (r.height - vb.h * k) / 2 + y * k };
  }

  function hover(svgIn, o) {
    const svg = getEl(svgIn);
    if (!svg) return null;
    o = o || {};
    let tip = getEl(o.tip), ownTip = false;
    if (!tip) {
      ownTip = true;
      tip = document.createElement('div');
      tip.className = 'tooltip c2d-tip';
      tip.style.cssText = 'position:absolute;display:none;pointer-events:none;z-index:5;white-space:nowrap';
      const host = svg.parentElement;
      if (host && getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(tip);
    }
    if (!svg.hasAttribute('tabindex')) svg.setAttribute('tabindex', '0');
    svg.style.touchAction = 'pan-y pinch-zoom';
    const state = { x: null, on: false, kb: false, cy: null };
    const getChart = () => (o.chart ? o.chart() : svg.__c2d);
    const domainOf = c => {
      const d = typeof o.domain === 'function' ? o.domain() : o.domain;
      const a = d ? d[0] : c.x.min, b = d ? d[1] : c.x.max;
      return [Math.min(a, b), Math.max(a, b)];
    };
    const layer = () => {
      let g = svg.querySelector('g[data-c2d-hover]');
      if (!g) {
        g = el('g', { 'data-c2d-hover': '', 'pointer-events': 'none', 'aria-hidden': 'true' });
        svg.appendChild(g);
      }
      return g;
    };
    function hide() {
      state.on = false;
      tip.style.display = 'none';
      const g = svg.querySelector('g[data-c2d-hover]');
      if (g) g.remove();
      if (o.onMove) o.onMove(null);
    }
    function show(x, clientY, fromKey) {
      const c = getChart();
      if (!c || !isFinite(x)) { hide(); return; }
      const [a, b] = domainOf(c);
      if (x < a || x > b) {
        if (!fromKey) { hide(); return; }
        x = clamp(x, a, b);
      }
      if (o.snap) x = o.snap(x);
      const series = (typeof o.series === 'function' ? o.series() : o.series) || [];
      const pts = series.map(s => ({ s, y: s.y(x) }));
      const ys = pts.map(p => p.y);
      let lines = o.lines ? o.lines(x, ys, pts) : [String(x)];
      if (lines == null || lines === false) { hide(); return; }
      if (Array.isArray(lines)) lines = lines.join('<br>');
      state.x = x; state.on = true; state.kb = !!fromKey;
      if (clientY != null) state.cy = clientY;

      // 縦線と曲線上の点
      const g = layer();
      while (g.firstChild) g.removeChild(g.firstChild);
      svg.appendChild(g);                                   // いつも最前面
      const px = c.sx(x);
      if (o.crosshair !== false) g.appendChild(el('line', { x1: n1(px), y1: c.y0, x2: n1(px), y2: c.y1, stroke: 'var(--t-ink3)', 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }));
      let topY = null;
      for (const p of pts) {
        if (!isFinite(p.y)) continue;
        const py = c.sy(p.y);
        if (py < c.y0 - 1 || py > c.y1 + 1) continue;
        if (o.hline) g.appendChild(el('line', { x1: c.x0, y1: n1(py), x2: n1(px), y2: n1(py), stroke: p.s.color || 'var(--t-ink3)', 'stroke-width': 1, 'stroke-dasharray': '3 4' }));
        g.appendChild(el('circle', { cx: n1(px), cy: n1(py), r: 6, fill: p.s.color || 'var(--blue)', stroke: '#fff', 'stroke-width': 2.2 }));
        topY = topY == null ? py : Math.min(topY, py);
      }

      // 値の表示。点の右上に置き、はみ出すなら左へ
      tip.innerHTML = lines;
      tip.style.display = 'block';
      if (state.kb) tip.setAttribute('aria-live', 'polite'); else tip.removeAttribute('aria-live');
      const host = tip.offsetParent || svg.parentElement;
      const hr = host.getBoundingClientRect();
      const anchorY = topY != null ? topY : (c.y0 + c.y1) / 2;
      const pc = toClient(svg, px, anchorY);
      let left = pc.x - hr.left + 14;
      let top = (state.kb || state.cy == null ? pc.y : state.cy) - hr.top - tip.offsetHeight - 8;
      if (left + tip.offsetWidth > hr.width - 8) left = pc.x - hr.left - tip.offsetWidth - 14;
      top = clamp(top, 4, Math.max(4, hr.height - tip.offsetHeight - 4));
      tip.style.left = Math.max(4, left) + 'px';
      tip.style.top = top + 'px';
      if (o.onMove) o.onMove(x);
    }
    const fromEvent = (cx, cy) => {
      const c = getChart();
      if (!c) return;
      const p = toLocal(svg, cx, cy);
      show(c.ix(p.x), cy, false);
    };
    const onMove = ev => fromEvent(ev.clientX, ev.clientY);
    const onLeave = () => { if (!state.kb || document.activeElement !== svg) hide(); };
    const onTouch = ev => { const t = ev.touches && ev.touches[0]; if (t) fromEvent(t.clientX, t.clientY); };
    const onKey = ev => {
      const c = getChart();
      if (!c) return;
      const [a, b] = domainOf(c);
      const step = (o.step || (b - a) / 100) * (ev.shiftKey ? 10 : 1);
      const cur = state.on && state.x != null ? state.x : (a + b) / 2;
      let nx = null;
      const dir = c.x.reverse ? -1 : 1;
      if (ev.key === 'ArrowRight') nx = cur + step * dir;
      else if (ev.key === 'ArrowLeft') nx = cur - step * dir;
      else if (ev.key === 'Home') nx = c.x.reverse ? b : a;
      else if (ev.key === 'End') nx = c.x.reverse ? a : b;
      else if (ev.key === 'Escape') { hide(); return; }
      if (nx == null) return;
      ev.preventDefault();
      state.cy = null;
      show(clamp(nx, a, b), null, true);
    };
    const onBlur = () => { if (state.kb) hide(); };
    const hasPointer = typeof window !== 'undefined' && 'PointerEvent' in window;
    if (hasPointer) {
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerdown', onMove);
      svg.addEventListener('pointerleave', onLeave);
    } else {
      svg.addEventListener('mousemove', onMove);
      svg.addEventListener('mouseleave', onLeave);
      svg.addEventListener('touchstart', onTouch, { passive: true });
      svg.addEventListener('touchmove', onTouch, { passive: true });
    }
    svg.addEventListener('keydown', onKey);
    svg.addEventListener('blur', onBlur);
    const h = {
      refresh() { if (state.on && state.x != null) show(state.x, state.kb ? null : state.cy, state.kb); },
      hide,
      show(x) { show(x, null, true); },
      get x() { return state.on ? state.x : null; },
      destroy() {
        hide();
        ['pointermove', 'pointerdown', 'mousemove'].forEach(t => svg.removeEventListener(t, onMove));
        ['pointerleave', 'mouseleave'].forEach(t => svg.removeEventListener(t, onLeave));
        ['touchstart', 'touchmove'].forEach(t => svg.removeEventListener(t, onTouch));
        svg.removeEventListener('keydown', onKey);
        svg.removeEventListener('blur', onBlur);
        if (ownTip && tip.parentNode) tip.parentNode.removeChild(tip);
        if (svg.__c2dHover === h) delete svg.__c2dHover;
      },
    };
    svg.__c2dHover = h;
    return h;
  }

  const Chart2D = {
    version: '1.0',
    defaults, DASH,
    chart, render, append, el, sample, hover, watch, fitText, scaleOf,
    niceStep, niceTicks, ticks, decimalsFor,
    fmt, fmtSci, minus, sup, esc,
    textWidth, labelRect, rectsOverlap, placeLabel, Placer, clipPolyline,
    textOn, resolveColor,
  };
  global.Chart2D = Chart2D;
  if (typeof module !== 'undefined' && module.exports) module.exports = Chart2D;
})(typeof window !== 'undefined' ? window : globalThis);
