/* ============================================================
   chem3d.js — 分子の球棒モデルを描く共通部品

   分子系のページ（分子の形・配位化合物・有機立体・置換反応）で
   共通に使う。ビルドなし。グローバルに Chem3D を1つだけ出す。
   このファイルは投影・操作・注記と、canvas 2D での描画を受け持つ。
   chem3d-gl.js（three.js）も読み込むと、原子と結合を WebGL で描く。
   WebGL が使えない端末では、自動で canvas 2D の描画に戻る。

   ■ 読み込み
     <script src="three-r128.min.js"></script>
     <script src="chem3d.js"></script>
     <script src="chem3d-gl.js"></script>   ← ページ本体のスクリプトより前
     1つ目と3つ目を省くと canvas 2D だけで描く。

   ■ いちばん簡単な使い方
     const v = new Chem3D.View(canvas, {
       yaw: -0.55, pitch: 0.26, zoom: 1,          // 初期の向き（R キー・reset() で戻る）
       elements: { C: { r: .62, fill: '#59667a', ring: '#394454', text: '#fff' },
                   H: { r: .40, fill: '#eef3f9', ring: '#9fb0c5', text: '#334155' } },
     });
     v.set({
       atoms: [ { e: 'C', x: 0, y: 0, z: 0 }, { e: 'H', x: 1.09, y: 0, z: 0 } ],
       bonds: [ { a: 0, b: 1 } ],
       span: 3,                                    // 画面の半分に収めたい大きさ（モデル単位）
     });

   ■ 座標系
     モデル座標を yaw（y 軸まわり）→ pitch（x 軸まわり）→ roll（画面の
     奥行き軸まわり）の順に回す。回した後の座標（ビュー座標）は
     x が右、y が上、z が手前。z が大きいほど手前で、少し大きく、
     中心から離れて写る（弱い透視）。

   ■ new Chem3D.View(canvas, opts) の opts（すべて省略可）
     向き      yaw, pitch, roll, zoom … 初期値（home）。既定 -0.55, 0.28, 0, 1
     拡大      zoomMin(.55) zoomMax(2.4) wheelStep(1.09)
     大きさ    span(4.2) … model.span があればそちらを使う
               unit(view) … 1 モデル単位あたりの px（zoom・透視の前）を返す関数。
                            既定は min(w,h) / (2*span) * .92
               perspective(.045) … 透視の強さ。f = 1 + z*perspective
               perspClamp([.6, 1.45]) … f の下限・上限
     原子      elements … { 元素記号: { r, fill, ring, text, label } }。r はモデル単位
               radius(atom, i, view) … 半径（モデル単位）を返す関数
               radiusPx(atom, q, view, i) … 半径を px で返す関数（px で設計したページ用）
               atomScale(1) … 半径に掛ける係数
               atomStroke(view) … 輪郭線の幅。既定 max(1, 1.4*zoom)
               labelSize(atom, rPx, label) … ラベルの文字の大きさ（px）
               labelFont('Inter,Arial')  labelWeight(900)
               atomDecor(ctx, atom, q, rPx, i, fx) … 原子を描いた直後に呼ぶ（立体中心の輪など）
     結合      bondColor('#65768c') bondWidth(7) bondGap(6) bondShine(true)
               bondCut(.9) … 球の表面のどこで結合を止めるか（1 で表面ちょうど）
     陰影      light([-.5,.55,.67]) … 初期の向きで見たときの光源の向き（ビュー座標）。
                 光源はモデルに固定されるので、回すとハイライトが動く
               lightFront(.9) … 光源を手前へ寄せる量。大きいほど裏側が暗くなりにくい
               lightFixed(false) … true で光源を画面に固定（ハイライトが動かない）
     霧        fog(.6) … 奥ほど背景色へ寄せ、彩度を下げる。0 で無効
               fogColor('#eaf1f8')
     操作      dragSpeed(.011) keyStep(.14) keyPitchStep(=keyStep)
               pitchLimit(1.45) … null で上限なし
               trackball(false) … true か { gain:.65, inner:.2 }。画面の縁付近を回すと roll
               shiftDragRoll(false) … Shift＋ドラッグで roll（横）と pitch（縦）
               rollKeys(true) … Shift＋←→ で roll
               inertia(true) … 指を離したあと少し回り続ける（prefers-reduced-motion では無効）
               axesKey(true) … A キーで向き表示を切り替える
               touchAction(true) … canvas に touch-action:none を付ける
     同期      group … 同じ名前の View どうしで向きと拡大をそろえる
               syncRelative(false) … true なら home からの差分でそろえる
     表示      axes(true) … 隅に x・y・z の向き表示
               axesCorner('auto') … 'bl' 'br' 'tl' 'tr' 'auto'。'auto' は左下で、
                 枠の幅が axesAutoWidth(260) px 未満のときは左上へ移す
               background(ctx, w, h) … 背景を描く関数。既定は白→淡青の放射グラデーション
     立体      shapes(view, P) … 立体の図形の配列を返す（WebGL のときだけ使う。種類は chem3d-gl.js）
               floor(true) … 床に落ちる影（WebGL のときだけ）
     フック    prims(view, P) … 奥行き順に混ぜて描く追加の図形（下の「追加の図形」）を返す
               underlay(ctx, view, P) … 背景の直後、奥行き順の描画より前
               overlay(ctx, view, P) … 札（chip・badge）より後、向き表示より前
               onChange(view) … 向きや拡大が変わったとき
               onAxes(on) … 向き表示を切り替えたとき（setAxes・A キー・setAxesAll）。
                 xyz ボタンの aria-pressed などをここで合わせる

   ■ model（v.set(model) に渡す）
     atoms: [{ e, x, y, z,                         … 元素記号と座標
               label, text, fill, ring,            … 表示の上書き（label:'' でラベルなし）
               palette: { highlight, base, outline }, … fill・ring の別名（配位化合物の書式）
               rad,                                … 半径（モデル単位）
               alpha, hidden,                      … 透明度・非表示（非表示なら結合も描かない）
               chip, chipColor,                    … 電荷の札（色付きの角丸）
               badge, badgeColor }]                … 文字だけの札（δ− や ＋）
     bonds: [{ a, b,                               … 原子の番号
               order (または o),                    … 1・2・3（平行線）
               style: 'solid' | 'dash' | 'wedge' | 'hash' | 'stereo',
                 wedge … a が細く b が太い三角形（手前に向かう結合）
                 hash  … a から b へ広がる横線（奥へ向かう結合）
                 stereo… b が a より手前なら wedge、奥なら細めの dash
               width, color, alpha }]
     prims: [item, …] または [(view, P) => [item, …]]
     span: 数値

   ■ 追加の図形（item）
     { z, draw(ctx, fx, view), pri }
       z   … ビュー座標の奥行き（大きいほど手前）。原子・結合と一緒に並べ替える
       pri … 同じ z のときの順（小さいほど先に描く）。既定 0。結合 1、原子 2
       fx  … { k: 霧の強さ 0〜1, tint(color): 霧をかけた色の文字列, alpha: 透明度の係数 }
     作る道具:
       Chem3D.polygon(view, pts3d, { fill, stroke, lineWidth, dash, zBias })
       Chem3D.arrow(view, from3d, to3d, { color, width, dash, head })
       Chem3D.segment(view, a3d, b3d, { color, width, dash, cap })
       pts3d・from3d などは [x,y,z] でも {x,y,z} でもよい

   ■ View のメソッド
     set(model)          モデルを差し替えて描く
     draw()              描き直す（向きの同期はしない）
     changed()           描き直して、同じ group の View にも向きを伝える
     reset()             home の向きに戻す（R キーと同じ）
     resize()            canvas の大きさを測り直す（ResizeObserver でも自動で呼ぶ。
                         ResizeObserver がないブラウザでは window の resize で呼ぶ）
     setHome({yaw,pitch,roll,zoom}, reset=true)
     setView({yaw,pitch,roll,zoom})        向きを直接決める（changed まで行う）
     setAxes(on)         向き表示のオン・オフ（最後に opts.onAxes を呼ぶ）
     project(p)          → { x, y, z, f, s }  s は 1 モデル単位あたりの px（透視込み）
     rotate([x,y,z])     → ビュー座標 [x,y,z]
     destroy()           同期グループと ResizeObserver から外し、canvas などに付けた
                         イベントハンドラも外す（同じ canvas に View を作り直せる）
     プロパティ: yaw pitch roll zoom w h model P（直近の投影） R（直近の半径 px）
                 unit（1モデル単位あたりの px。zoom・透視の前） gl（WebGL で描いているか）

   ■ その他
     Chem3D.setAxesAll(on)  すべての View の向き表示を切り替える
     Chem3D.redrawAll()     すべての View を描き直す
     Chem3D.math            投影・結合の切り詰め・札の配置の計算（テスト用）
     Chem3D.color           色の計算（parse, css, mix, shade）

   ■ 描画の方針
     requestAnimationFrame は常時回さない。操作のたびに描く（授業用の
     プレビューでは document.hidden 扱いで rAF が動かないため）。
     慣性のときだけ短く rAF を回し、止まったら止める。
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------- 色 ---------- */
  const colorCache = new Map();
  function parseColor(c) {
    if (Array.isArray(c)) return c;
    if (typeof c !== 'string') return null;
    if (colorCache.has(c)) return colorCache.get(c);
    let out = null;
    const s = c.trim();
    let m;
    if (s[0] === '#') {
      const h = s.slice(1);
      if (h.length === 3 || h.length === 4) {
        out = [0, 1, 2].map(i => parseInt(h[i] + h[i], 16));
        out.push(h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1);
      } else if (h.length === 6 || h.length === 8) {
        out = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
        out.push(h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1);
      }
    } else if ((m = s.match(/^rgba?\(([^)]+)\)$/i))) {
      const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
        out = [parts[0], parts[1], parts[2], Number.isFinite(parts[3]) ? parts[3] : 1];
      }
    }
    if (out && out.some(v => !Number.isFinite(v))) out = null;
    colorCache.set(c, out);
    return out;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function css(c) {
    return `rgba(${Math.round(clamp(c[0], 0, 255))},${Math.round(clamp(c[1], 0, 255))},${Math.round(clamp(c[2], 0, 255))},${+clamp(c[3], 0, 1).toFixed(3)})`;
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
  const WHITE = [255, 255, 255, 1], BLACK = [12, 18, 30, 1];
  /* t > 0 で白へ、t < 0 で黒へ寄せる（不透明度はそのまま） */
  function shade(c, t) {
    const p = parseColor(c);
    if (!p) return c;
    const q = t >= 0 ? mix(p, [255, 255, 255, p[3]], t) : mix(p, [BLACK[0], BLACK[1], BLACK[2], p[3]], -t);
    return css(q);
  }
  function luminance(c) {
    const p = parseColor(c);
    if (!p) return .5;
    return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255;
  }
  /* 霧：彩度を下げ、背景色へ寄せる */
  function fogColor(c, k, fogRGB) {
    if (!(k > 0)) return c;
    const p = parseColor(c);
    if (!p) return c;
    const g = 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2];
    let q = mix(p, [g, g, g, p[3]], k * .4);
    q = mix(q, [fogRGB[0], fogRGB[1], fogRGB[2], q[3]], k * .32);
    q[3] = p[3] * (1 - k * .15);
    return css(q);
  }

  /* ---------- 回転と投影 ---------- */
  const vec = p => Array.isArray(p) ? p : [p.x, p.y, p.z];
  function rotate(cam, v) {
    const [x, y, z] = vec(v);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const cr = Math.cos(cam.roll || 0), sr = Math.sin(cam.roll || 0);
    return [x1 * cr + y2 * sr, -x1 * sr + y2 * cr, z2];
  }
  function unrotate(cam, v) {
    const [xr, yr, z2] = v;
    const cr = Math.cos(cam.roll || 0), sr = Math.sin(cam.roll || 0);
    const x1 = xr * cr - yr * sr, y2 = xr * sr + yr * cr;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const y = y2 * cp + z2 * sp, z1 = -y2 * sp + z2 * cp;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    return [x1 * cy - z1 * sy, y, x1 * sy + z1 * cy];
  }
  /* cam: { yaw, pitch, roll, zoom, w, h, unit, persp, pmin, pmax } */
  function project(cam, p) {
    const v = rotate(cam, p);
    // WebGL のときは three.js のカメラと同じ透視の式にして、注記と立体をずらさない
    const f = cam.gl ? 1 / Math.max(.1, 1 - v[2] * cam.persp) : clamp(1 + v[2] * cam.persp, cam.pmin, cam.pmax);
    const s = cam.unit * cam.zoom * f;
    return { x: cam.w / 2 + v[0] * s, y: cam.h / 2 - v[1] * s, z: v[2], f, s };
  }
  /* 結合を両端の球の表面で切る。A・B はモデル座標、rA・rB はモデル単位の半径。
     返り値 { t0, t1 }（A→B の割合）。球どうしが重なって見える部分がなければ null */
  function clipBond(A, B, rA, rB, cut = .9) {
    const a = vec(A), b = vec(B);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d < 1e-6) return null;
    const t0 = (rA * cut) / d, t1 = 1 - (rB * cut) / d;
    if (t1 - t0 < .02) return null;
    return { t0, t1 };
  }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* 札の置き場所を選ぶ。
     (cx,cy,r) 自分の球、hw・hh 札の半幅・半高、prefer 好みの向き（rad、画面座標で y は下向き）、
     circles 避ける円 [{x,y,r}]、avoid 避ける向き [rad]（自分から出る結合）、
     rects すでに置いた札 [{x,y,hw,hh}]、bounds {w,h}、
     prev 前回選んだ向き（rad。省略可）。前回と違う向きには少し罰点を足し、
     回すたびに札が跳ねる（ちらつく）のを防ぐ。返り値 { x, y, angle, score } */
  function rectCirclePen(x, y, hw, hh, c) {
    const dx = Math.max(Math.abs(c.x - x) - hw, 0), dy = Math.max(Math.abs(c.y - y) - hh, 0);
    return Math.max(0, c.r - Math.hypot(dx, dy));
  }
  const angDiff = (a, b) => Math.abs(((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
  function placeTag(cx, cy, r, hw, hh, prefer, circles, avoid, rects, bounds, prev) {
    let best = null;
    const unit = Math.max(hh, 6);
    const hyst = Number.isFinite(prev) ? unit * .4 : 0;
    for (let k = 0; k < 16; k++) {
      const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const ang = prefer + step * Math.PI / 8;
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const ext = Math.abs(ux) * hw + Math.abs(uy) * hh;
      const d = r + ext * .8 + 1;
      const x = cx + ux * d, y = cy + uy * d;
      let score = Math.abs(step) * .06 * unit;
      if (hyst && angDiff(ang, prev) > 1e-6) score += hyst;
      circles.forEach(c => { const p = rectCirclePen(x, y, hw, hh, c); score += p * 2; });
      avoid.forEach(b => {
        let diff = Math.abs(((ang - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
        const lim = Math.PI / 5;
        if (diff < lim) score += (1 - diff / lim) * unit * 1.6;
      });
      rects.forEach(t => {
        const ox = Math.max(0, Math.min(x + hw, t.x + t.hw) - Math.max(x - hw, t.x - t.hw));
        const oy = Math.max(0, Math.min(y + hh, t.y + t.hh) - Math.max(y - hh, t.y - t.hh));
        if (ox > 0 && oy > 0) score += Math.sqrt(ox * oy) * 3;
      });
      if (bounds) {
        const out = Math.max(0, hw - x) + Math.max(0, x + hw - bounds.w) + Math.max(0, hh - y) + Math.max(0, y + hh - bounds.h);
        score += out * 3;
      }
      if (!best || score < best.score - 1e-9) best = { x, y, angle: ang, score };
      if (score === 0) break;
    }
    return best;
  }

  /* ---------- View ---------- */
  const groups = new Map();
  const allViews = new Set();
  const DEF = {
    yaw: -0.55, pitch: 0.28, roll: 0, zoom: 1,
    zoomMin: .55, zoomMax: 2.4, wheelStep: 1.09,
    span: 4.2, perspective: .045, perspClamp: [.6, 1.45],
    atomScale: 1, labelFont: 'Inter,Arial', labelWeight: 900,
    bondColor: '#65768c', bondWidth: 7, bondGap: 6, bondShine: true, bondCut: .9,
    light: [-.5, .55, .67], lightFront: .9, lightFixed: false,
    fog: .5, fogColor: '#eaf1f8',
    dragSpeed: .011, keyStep: .14, pitchLimit: 1.45,
    trackball: false, shiftDragRoll: false, rollKeys: true, inertia: true, axesKey: true, touchAction: true,
    group: null, syncRelative: false,
    axes: true, axesCorner: 'auto', axesAutoWidth: 260,
  };
  const reducedMotion = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const now = () => (global.performance && performance.now) ? performance.now() : Date.now();

  class View {
    constructor(canvas, opts = {}) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({}, DEF, opts);
      this.elements = this.o.elements || {};
      this.home = { yaw: this.o.yaw, pitch: this.o.pitch, roll: this.o.roll, zoom: this.o.zoom };
      this.yaw = this.home.yaw; this.pitch = this.home.pitch; this.roll = this.home.roll; this.zoom = this.home.zoom;
      this.showAxes = !!this.o.axes;
      this.model = { atoms: [], bonds: [] };
      this.P = []; this.R = [];
      this.w = 0; this.h = 0;
      this._tagPrev = new Map();   // 札ごとに前回選んだ向き（ちらつき止め）
      this._computeWorldLight();
      if (this.o.group) this._join(this.o.group);
      allViews.add(this);
      if (this.o.touchAction && canvas.style) canvas.style.touchAction = 'none';
      this._bind();
      if (typeof global.ResizeObserver === 'function') {
        this._ro = new global.ResizeObserver(() => this.resize());
        this._ro.observe(canvas);
      } else if (global.addEventListener) {
        // ResizeObserver がない古いブラウザ：window の大きさが変わったら測り直す
        this._on(global, 'resize', () => this.resize());
      }
      this.resize();
    }

    /* --- 状態 --- */
    get cam() {
      return {
        yaw: this.yaw, pitch: this.pitch, roll: this.roll, zoom: this.zoom, w: this.w, h: this.h,
        unit: this._unit(), gl: this.gl, persp: this.o.perspective, pmin: this.o.perspClamp[0], pmax: this.o.perspClamp[1],
      };
    }
    get gl() { return !!(Chem3D.gl && !Chem3D.noGL && Chem3D.gl.ready()); }
    get unit() { return this._camCache ? this._camCache.unit : this._unit(); }
    _unit() {
      if (this.o.unit) return this.o.unit(this);
      const span = this.model.span || this.o.span;
      return Math.min(this.w, this.h) / (2 * span) * .92;
    }
    _clampPitch() {
      const L = this.o.pitchLimit;
      if (L != null) this.pitch = clamp(this.pitch, -L, L);
    }
    _clampZoom(z) { return clamp(z, this.o.zoomMin, this.o.zoomMax); }
    _computeWorldLight() {
      const l = this.o.light, n = Math.hypot(...l) || 1;
      this._lightView = l.map(v => v / n);
      this._lightWorld = unrotate(this.home, this._lightView);
    }
    _lightNow() {
      if (this.o.lightFixed) return this._lightView;
      const v = rotate(this, this._lightWorld);
      v[2] += this.o.lightFront;
      const n = Math.hypot(...v) || 1;
      return v.map(x => x / n);
    }
    _join(name) {
      if (!groups.has(name)) groups.set(name, new Set());
      groups.get(name).add(this);
      this.group = name;
    }
    setGroup(name, relative) {
      if (this.group && groups.has(this.group)) groups.get(this.group).delete(this);
      this.group = null;
      if (relative !== undefined) this.o.syncRelative = !!relative;
      if (name) this._join(name);
    }
    destroy() {
      this._stopInertia();
      this.setGroup(null);
      allViews.delete(this);
      if (this._ro) this._ro.disconnect();
      this._ro = null;
      (this._handlers || []).forEach(([t, type, fn, opt]) => t.removeEventListener(type, fn, opt));
      this._handlers = [];
      if (this.pointers) this.pointers.clear();
      this.drag = null; this.pinch = null;
    }
    /* addEventListener して、destroy で外せるように控える */
    _on(target, type, fn, opt) {
      target.addEventListener(type, fn, opt);
      (this._handlers || (this._handlers = [])).push([target, type, fn, opt]);
    }
    /* 同じ group の View（自分も含む）の慣性を止める。操作を始めたときとリセットで呼ぶ */
    _stopGroupInertia() {
      this._stopInertia();
      if (this.group && groups.has(this.group)) groups.get(this.group).forEach(v => { if (v !== this) v._stopInertia(); });
    }
    _pinchDist() {
      const [a, b] = [...this.pointers.values()];
      return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    }
    /* 指の本数が変わったときや reset のあと、今の指の位置と zoom から操作の基準を取り直す */
    _rebaseGesture() {
      const n = this.pointers ? this.pointers.size : 0;
      if (n >= 2) {
        this.pinch = { dist: this._pinchDist(), zoom: this.zoom };
        this.drag = null; this._pinched = true;
      } else if (n === 1) {
        const [rest] = [...this.pointers.values()];
        this.pinch = null;
        this.drag = { x: rest.x, y: rest.y };
        this._vel = { yaw: 0, pitch: 0, roll: 0, t: now() };
      } else {
        this.pinch = null; this.drag = null;
      }
    }
    setHome(h, doReset = true) {
      Object.assign(this.home, h);
      this._computeWorldLight();
      if (doReset) this.reset();
    }
    setView(v) {
      ['yaw', 'pitch', 'roll'].forEach(k => { if (v[k] != null) this[k] = v[k]; });
      if (v.zoom != null) this.zoom = this._clampZoom(v.zoom);
      this._clampPitch();
      this.changed();
    }
    setAxes(on) {
      this.showAxes = !!on;
      this.draw();
      this.o.onAxes && this.o.onAxes(this.showAxes);
    }
    reset() {
      this._stopGroupInertia();
      this.yaw = this.home.yaw; this.pitch = this.home.pitch; this.roll = this.home.roll; this.zoom = this.home.zoom;
      // ピンチやドラッグの途中なら、リセット後の zoom と今の指の位置を基準にし直す
      this._rebaseGesture();
      this.changed();
    }
    set(model) { this.model = model || { atoms: [], bonds: [] }; this.draw(); }
    changed() {
      this.draw();
      if (this.group && groups.has(this.group)) {
        groups.get(this.group).forEach(v => { if (v !== this) v._syncFrom(this); });
      }
      if (this.o.onChange) this.o.onChange(this);
    }
    _syncFrom(src) {
      this._stopInertia();   // 相手が動かしているあいだ、自分の慣性で引き戻さない
      if (this.o.syncRelative || src.o.syncRelative) {
        this.yaw = this.home.yaw + (src.yaw - src.home.yaw);
        this.pitch = this.home.pitch + (src.pitch - src.home.pitch);
        this.roll = this.home.roll + (src.roll - src.home.roll);
        this.zoom = this._clampZoom(this.home.zoom * (src.zoom / src.home.zoom));
      } else {
        this.yaw = src.yaw; this.pitch = src.pitch; this.roll = src.roll; this.zoom = this._clampZoom(src.zoom);
      }
      this.draw();
      if (this.o.onChange) this.o.onChange(this);
    }
    resize() {
      const r = this.c.getBoundingClientRect(), d = Math.min(global.devicePixelRatio || 1, 2);
      if (r.width < 2 || r.height < 2) return;
      const W = Math.round(r.width * d), H = Math.round(r.height * d);
      if (this.c.width !== W || this.c.height !== H || this._dpr !== d) {
        this.c.width = W; this.c.height = H; this._dpr = d;
      }
      this.ctx.setTransform(d, 0, 0, d, 0, 0);
      this.w = r.width; this.h = r.height;
      this.draw();
    }
    rotate(v) { return rotate(this, v); }
    project(p) { return project(this._camCache || this.cam, p); }

    /* --- 操作 --- */
    _bind() {
      const c = this.c, o = this.o;
      this.pointers = new Map();
      this.drag = null; this.pinch = null;
      this._vel = { yaw: 0, pitch: 0, roll: 0, t: 0 };
      this._on(c, 'pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        this._stopGroupInertia();
        try { c.setPointerCapture(e.pointerId); } catch (_) { /* 合成イベントなど */ }
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pointers.size >= 2) {
          // 2本目の指：回転をやめて拡大に切り替える。視点は動かさない。
          // 3本目以降も、その時点の距離と zoom で基準を取り直す
          this._rebaseGesture();
        } else if (this.pointers.size === 1) {
          this.drag = { x: e.clientX, y: e.clientY };
          this._pinched = false;
          this._vel = { yaw: 0, pitch: 0, roll: 0, t: now() };
        }
      });
      this._on(c, 'pointermove', e => {
        if (!this.pointers.has(e.pointerId)) return;
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch) {
          if (this.pointers.size >= 2) {
            this.zoom = this._clampZoom(this.pinch.zoom * this._pinchDist() / this.pinch.dist);
            this.changed();
          }
          return;
        }
        if (!this.drag) return;
        const b = { yaw: this.yaw, pitch: this.pitch, roll: this.roll };
        this._applyDrag(this.drag, { x: e.clientX, y: e.clientY }, e.shiftKey);
        this.drag = { x: e.clientX, y: e.clientY };
        const t = now(), dt = Math.max(4, t - this._vel.t);
        const k = dt > 100 ? 1 : .45;
        ['yaw', 'pitch', 'roll'].forEach(n => { this._vel[n] = this._vel[n] * (1 - k) + (this[n] - b[n]) / dt * k; });
        this._vel.t = t;
        this.changed();
      });
      const end = e => {
        if (!this.pointers.delete(e.pointerId)) return;
        if (this.pointers.size >= 1) {
          // 3本→2本：残った2本の今の距離と zoom で拡大の基準を取り直す（跳ねない）
          // 2本→1本：残った指の今の位置から回転をやり直す（跳ねない）
          this._rebaseGesture();
          return;
        }
        this.pinch = null;
        if (this.pointers.size === 0) {
          const fling = this.drag && !this._pinched && e.type === 'pointerup';
          this.drag = null;
          if (fling) this._startInertia();
        }
      };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => this._on(c, t, end));
      this._on(c, 'wheel', e => {
        // 修飾キー付き（Ctrl＋ホイール・トラックパッドのピンチなど）はページに返さない。
        // 返すと、ページ全体が拡大されてしまう
        const mod = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
        if (!e.deltaY) { if (mod) e.preventDefault(); return; }
        const nz = this._clampZoom(this.zoom * (e.deltaY < 0 ? o.wheelStep : 1 / o.wheelStep));
        if (Math.abs(nz - this.zoom) < 1e-9) {          // 上限・下限：修飾キーなしの縦スクロールだけページに返す
          if (mod) e.preventDefault();
          return;
        }
        e.preventDefault();
        this._stopGroupInertia();
        this.zoom = nz;
        this.changed();
      }, { passive: false });
      this._on(c, 'keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const s = o.keyStep, sp = o.keyPitchStep ?? o.keyStep;
        const k = e.key;
        if (k === 'ArrowLeft' || k === 'ArrowRight') {
          const d = k === 'ArrowLeft' ? -1 : 1;
          if (e.shiftKey && o.rollKeys) this.roll += d * s; else this.yaw += d * s;
        } else if (k === 'ArrowUp') this.pitch -= sp;
        else if (k === 'ArrowDown') this.pitch += sp;
        else if (k === '+' || k === '=') this.zoom = this._clampZoom(this.zoom * 1.1);
        else if (k === '-' || k === '_') this.zoom = this._clampZoom(this.zoom / 1.1);
        else if (k === 'r' || k === 'R') { e.preventDefault(); this.reset(); return; }
        else if (o.axesKey && (k === 'a' || k === 'A')) { e.preventDefault(); this.setAxes(!this.showAxes); return; }
        else return;
        e.preventDefault();
        this._stopGroupInertia();
        this._clampPitch();
        this.changed();
      });
    }
    _applyDrag(p0, p1, shift) {
      const o = this.o, dx = p1.x - p0.x, dy = p1.y - p0.y;
      if (o.trackball && !shift) {
        const tb = typeof o.trackball === 'object' ? o.trackball : {};
        const gain = tb.gain ?? .65, inner = tb.inner ?? .2;
        const r = this.c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const a0 = Math.atan2(p0.y - cy, p0.x - cx), a1 = Math.atan2(p1.y - cy, p1.x - cx);
        const rad = Math.hypot(p0.x - cx, p0.y - cy);
        const edge = clamp((rad / (Math.min(r.width, r.height) * .5) - inner) / (1 - inner), 0, 1);
        let da = a1 - a0;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.yaw += dx * o.dragSpeed; this.pitch += dy * o.dragSpeed; this.roll += da * gain * edge;
      } else if (o.shiftDragRoll && shift) {
        this.roll += dx * .012; this.pitch += dy * .006;
      } else {
        this.yaw += dx * o.dragSpeed; this.pitch += dy * o.dragSpeed;
      }
      this._clampPitch();
    }
    _startInertia() {
      if (!this.o.inertia || reducedMotion() || !global.requestAnimationFrame) return;
      const v = this._vel;
      if (now() - v.t > 70) return;                       // 止めてから離した
      const MAX = .02;
      ['yaw', 'pitch', 'roll'].forEach(n => { v[n] = clamp(v[n], -MAX, MAX); });
      if (Math.hypot(v.yaw, v.pitch, v.roll) < .0005) return;
      let last = now();
      const tick = () => {
        const t = now(), dt = Math.min(40, t - last); last = t;
        const decay = Math.exp(-dt / 170);
        this.yaw += v.yaw * dt; this.pitch += v.pitch * dt; this.roll += v.roll * dt;
        const L = this.o.pitchLimit;
        if (L != null && Math.abs(this.pitch) >= L) v.pitch = 0;
        this._clampPitch();
        v.yaw *= decay; v.pitch *= decay; v.roll *= decay;
        this.changed();
        if (Math.hypot(v.yaw, v.pitch, v.roll) < .00008) { this._raf = 0; return; }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    }
    _stopInertia() {
      if (this._raf && global.cancelAnimationFrame) cancelAnimationFrame(this._raf);
      this._raf = 0;
    }

    /* --- 描画 --- */
    _fx(z) {
      const fog = this.o.fog, zr = this._zr;
      let k = 0;
      if (fog > 0 && zr && zr[1] - zr[0] > .3) k = fog * clamp((zr[1] - z) / (zr[1] - zr[0]), 0, 1);
      const fogRGB = this._fogRGB;
      return { k, alpha: 1 - k * .15, tint: c => fogColor(c, k, fogRGB) };
    }
    radiusPx(a, q, i) {
      const o = this.o;
      if (o.radiusPx) return o.radiusPx(a, q, this, i);
      const st = this.elements[a.e] || {};
      const rm = o.radius ? o.radius(a, i, this) : (a.rad ?? st.r ?? .5);
      return rm * q.s * o.atomScale;
    }
    draw() {
      if (!this.w) return;
      // 解像度の違う画面へ移ったとき（プロジェクターなど）は、大きさを測り直してから描く
      if (this._dpr && this._dpr !== Math.min(global.devicePixelRatio || 1, 2)) { this.resize(); return; }
      const ctx = this.ctx, o = this.o, m = this.model || {};
      const atoms = m.atoms || [], bonds = m.bonds || [];
      this._camCache = this.cam;
      this._fogRGB = parseColor(o.fogColor) || [234, 241, 248, 1];
      this._lv = this._lightNow();
      ctx.save();
      if (o.background) o.background(ctx, this.w, this.h);
      else {
        const g = ctx.createRadialGradient(this.w * .5, this.h * .36, 6, this.w * .5, this.h * .45, Math.max(this.w, this.h) * .68);
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e9f0f8');
        ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
      }
      const P = atoms.map(a => this.project(a));
      const R = atoms.map((a, i) => a.hidden ? 0 : this.radiusPx(a, P[i], i));
      this.P = P; this.R = R;
      let zmin = Infinity, zmax = -Infinity;
      P.forEach((q, i) => { if (!atoms[i].hidden) { zmin = Math.min(zmin, q.z - (R[i] / q.s)); zmax = Math.max(zmax, q.z + (R[i] / q.s)); } });
      this._zr = zmin < zmax ? [zmin, zmax] : null;

      const items = [], gl = this._camCache.gl;
      if (!gl) {
        atoms.forEach((a, i) => { if (!a.hidden) items.push({ z: P[i].z, pri: 2, atom: i }); });
        bonds.forEach(b => this._bondItems(b, atoms, P, R, items));
      }
      const addPrims = list => (list || []).forEach(it => {
        if (typeof it === 'function') (it(this, P) || []).forEach(x => x && items.push(x));
        else if (it) items.push(it);
      });
      addPrims(m.prims);
      if (o.prims) addPrims(o.prims(this, P));
      items.forEach((it, n) => { it._n = n; });
      items.sort((u, v) => (u.z - v.z) || ((u.pri || 0) - (v.pri || 0)) || (u._n - v._n));

      if (o.underlay) { ctx.save(); o.underlay(ctx, this, P); ctx.restore(); }
      if (gl) {
        try { this._drawGL(ctx, items); } catch (e) {
          // WebGL の途中で失敗したら、canvas の状態を初期化して canvas 2D で描き直す
          console.warn('Chem3D: WebGL の描画に失敗したので canvas 2D で描きます', e);
          Chem3D.gl.fail(); this._camCache = null;
          this.c.width = this.c.width; ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
          this.draw(); return;
        }
      }
      else items.forEach(it => {
        const fx = this._fx(it.z);
        ctx.save();
        if (it.atom !== undefined) this._drawAtom(ctx, atoms[it.atom], P[it.atom], R[it.atom], it.atom, fx);
        else if (it.draw) it.draw(ctx, fx, this);
        ctx.restore();
      });
      this._drawTags(ctx, atoms, bonds, P, R);
      if (o.overlay) { ctx.save(); o.overlay(ctx, this, P); ctx.restore(); }
      if (this.showAxes) this._drawAxes(ctx);
      ctx.restore();
      this._camCache = null;
    }

    /* WebGL で描いた立体の上に、prims と原子の文字を奥から順に重ねる。
       近い z の prims は1組にまとめ、組ごとに「その z より手前の立体」を重ね直して隠れ方を合わせる */
    _drawGL(ctx, prims) {
      const atoms = this.model.atoms || [], P = this.P, R = this.R;
      const slice = Chem3D.gl.render(this);
      const zr = this._zr, tol = zr ? (zr[1] - zr[0]) / 8 : .1;
      const labels = atoms.map((a, i) => ({ i, z: P[i].z + R[i] / P[i].s })).filter(l => !atoms[l.i].hidden && R[l.i] > 0).sort((u, v) => u.z - v.z);
      let n = 0;
      const labelsUpTo = z => { while (n < labels.length && labels[n].z <= z) {
        const l = labels[n++];
        this._drawAtomLabel(ctx, l.i);
        if (this._bondOver(l)) slice(l.z);         // 手前を横切る結合を文字の上に描き直す
      } };
      for (let k = 0; k < prims.length;) {
        const z0 = prims[k].z;
        labelsUpTo(z0);
        let z1 = z0;
        for (const k0 = k; k < prims.length && (k === k0 || prims[k].z - z0 <= tol); k++) {
          ctx.save(); prims[k].draw(ctx, this._fx(prims[k].z), this); ctx.restore();
          z1 = prims[k].z;
        }
        slice(z1);
      }
      labelsUpTo(Infinity);
    }
    /* 文字 l（{i, z}）の手前を、ほかの原子どうしの結合が横切っているか */
    _bondOver(l) {
      const q = this.P[l.i], r = this.R[l.i] * .6, atoms = this.model.atoms;
      return (this.model.bonds || []).some(b => {
        const a = this.P[b.a], c = this.P[b.b];
        if (!a || !c || b.a === l.i || b.b === l.i || atoms[b.a].hidden || atoms[b.b].hidden) return false;
        let t0 = 0, t1 = 1;                        // 文字より手前にある範囲
        if (a.z <= l.z && c.z <= l.z) return false;
        const tz = (l.z - a.z) / (c.z - a.z);
        if (a.z <= l.z) t0 = tz; else if (c.z <= l.z) t1 = tz;
        const dx = c.x - a.x, dy = c.y - a.y, t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1), t0, t1);
        return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y) < r + (b.width ?? this.o.bondWidth);
      });
    }
    /* 原子の文字と飾り。手前にある原子の円の中には描かない */
    _drawAtomLabel(ctx, i) {
      const atoms = this.model.atoms, P = this.P, R = this.R, a = atoms[i], q = P[i], r = R[i];
      ctx.save();
      for (let j = 0; j < atoms.length; j++) {
        if (j === i || atoms[j].hidden || (atoms[j].alpha ?? 1) < .5 || P[j].z <= q.z) continue;
        if (Math.hypot(P[j].x - q.x, P[j].y - q.y) >= R[j] + r * 1.4) continue;
        ctx.beginPath(); ctx.rect(0, 0, this.w, this.h);
        ctx.moveTo(P[j].x + R[j], P[j].y); ctx.arc(P[j].x, P[j].y, R[j], 0, Math.PI * 2);
        ctx.clip('evenodd');
      }
      ctx.globalAlpha = a.alpha ?? 1;
      this._atomText(ctx, a, q, r, i, this._fx(q.z));
      ctx.restore();
    }

    _bondItems(b, atoms, P, R, items) {
      const A = atoms[b.a], B = atoms[b.b];
      if (!A || !B || A.hidden || B.hidden) return;
      const o = this.o, qa = P[b.a], qb = P[b.b];
      const cut = clipBond(A, B, R[b.a] / qa.s, R[b.b] / qb.s, o.bondCut);
      if (!cut) return;
      const a3 = vec(A), b3 = vec(B);
      const e0 = this.project(lerp3(a3, b3, cut.t0)), e1 = this.project(lerp3(a3, b3, cut.t1));
      let style = b.style || 'solid';
      let wMul = 1;
      if (style === 'stereo') { if (qb.z > qa.z + 1e-3) style = 'wedge'; else { style = 'dash'; wMul = .6; } }
      const order = b.order ?? b.o ?? 1;
      const color = b.color || o.bondColor;
      const alpha = b.alpha ?? 1;
      const width = (b.width ?? (order > 1 ? o.bondWidth * .72 : o.bondWidth)) * wMul;
      if (style === 'wedge' || style === 'hash') {
        items.push({ z: (e0.z + e1.z) / 2, pri: 1, draw: (ctx, fx) => this._drawWedge(ctx, e0, e1, style, width, color, alpha, fx) });
        return;
      }
      // 線の結合は真ん中で2つに分けて、それぞれの奥行きで並べる
      const em = this.project(lerp3(a3, b3, (cut.t0 + cut.t1) / 2));
      const len0 = Math.hypot(em.x - e0.x, em.y - e0.y);
      const seg = { order, color, alpha, width, dash: style === 'dash' };
      items.push({ z: (e0.z + em.z) / 2, pri: 1, draw: (ctx, fx) => this._drawLine(ctx, e0, em, e0, e1, seg, 0, fx) });
      items.push({ z: (em.z + e1.z) / 2, pri: 1, draw: (ctx, fx) => this._drawLine(ctx, em, e1, e0, e1, seg, len0, fx) });
    }
    _drawLine(ctx, p, q, full0, full1, seg, dashOffset, fx) {
      const o = this.o, z = this.zoom;
      const dx = full1.x - full0.x, dy = full1.y - full0.y, L = Math.hypot(dx, dy);
      if (L < .5) return;
      const nx = -dy / L, ny = dx / L;
      const f = (p.f + q.f) / 2;
      const w = seg.width * z * f;
      const col = fx.tint(seg.color);
      ctx.globalAlpha = seg.alpha * fx.alpha;
      ctx.lineCap = seg.dash ? 'butt' : 'round';
      const shine = o.bondShine && !seg.dash && w > 3;
      const lv = this._lv;
      const side = Math.sign(nx * lv[0] - ny * lv[1]) || 1;      // 光の来る側
      for (let k = 0; k < seg.order; k++) {
        const off = (k - (seg.order - 1) / 2) * o.bondGap * z * f * (seg.order > 1 ? 1.25 : 1);
        const x0 = p.x + nx * off, y0 = p.y + ny * off, x1 = q.x + nx * off, y1 = q.y + ny * off;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        ctx.strokeStyle = col; ctx.lineWidth = w;
        if (seg.dash) { ctx.setLineDash([7 * z, 6 * z]); ctx.lineDashOffset = dashOffset; }
        ctx.stroke();
        ctx.setLineDash([]);
        if (shine) {
          const sh = w * .2 * side;
          ctx.beginPath(); ctx.moveTo(x0 + nx * sh, y0 + ny * sh); ctx.lineTo(x1 + nx * sh, y1 + ny * sh);
          ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = w * .34;
          ctx.stroke();
        }
      }
    }
    _drawWedge(ctx, p, q, style, width, color, alpha, fx) {
      const z = this.zoom, dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
      if (L < .5) return;
      const nx = -dy / L, ny = dx / L;
      const f = (p.f + q.f) / 2;
      const narrow = width * z * f * .18, wide = width * z * f * 1.05;
      ctx.globalAlpha = alpha * fx.alpha;
      const col = fx.tint(color);
      if (style === 'wedge') {
        ctx.beginPath();
        ctx.moveTo(p.x + nx * narrow, p.y + ny * narrow);
        ctx.lineTo(q.x + nx * wide, q.y + ny * wide);
        ctx.lineTo(q.x - nx * wide, q.y - ny * wide);
        ctx.lineTo(p.x - nx * narrow, p.y - ny * narrow);
        ctx.closePath();
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
      } else {
        const n = Math.max(3, Math.round(L / (6 * z)));
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, width * z * f * .3); ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const t = i / n, hw = narrow + (wide - narrow) * t;
          const x = p.x + dx * t, y = p.y + dy * t;
          ctx.moveTo(x + nx * hw, y + ny * hw); ctx.lineTo(x - nx * hw, y - ny * hw);
        }
        ctx.stroke();
      }
    }
    _atomStyle(a) {
      const st = this.elements[a.e] || {};
      const base = a.fill || (a.palette && a.palette.base) || st.fill || '#8a97a8';
      const ring = a.ring || (a.palette && a.palette.outline) || st.ring || shade(base, -.35);
      const hi = (a.palette && a.palette.highlight) || st.highlight || '#ffffff';
      const text = a.text || st.text || (luminance(base) > .62 ? '#1e293b' : '#ffffff');
      const label = a.label ?? st.label ?? a.e;
      return { base, ring, hi, text, label };
    }
    _drawAtom(ctx, a, q, r, i, fx) {
      if (!(r > 0)) return;
      const o = this.o, S = this._atomStyle(a), lv = this._lv;
      ctx.globalAlpha = (a.alpha ?? 1);
      const base = parseColor(fx.tint(S.base)), hi = parseColor(S.hi) || WHITE;
      const hx = q.x + lv[0] * r * .42, hy = q.y - lv[1] * r * .42;
      if (base) {
        const g = ctx.createRadialGradient(hx, hy, r * .04, q.x + lv[0] * r * .08, q.y - lv[1] * r * .08, r * 1.02);
        g.addColorStop(0, css(mix(base, [hi[0], hi[1], hi[2], base[3]], .82)));
        g.addColorStop(.2, css(mix(base, [hi[0], hi[1], hi[2], base[3]], .3)));
        g.addColorStop(.52, css(base));
        g.addColorStop(.86, css(mix(base, [BLACK[0], BLACK[1], BLACK[2], base[3]], .2)));
        g.addColorStop(1, css(mix(base, [BLACK[0], BLACK[1], BLACK[2], base[3]], .42)));
        ctx.fillStyle = g;
      } else ctx.fillStyle = S.base;
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = fx.tint(S.ring);
      ctx.lineWidth = o.atomStroke ? o.atomStroke(this) : Math.max(1, 1.4 * this.zoom);
      ctx.stroke();
      this._atomText(ctx, a, q, r, i, fx);
    }
    _atomText(ctx, a, q, r, i, fx) {
      const o = this.o, S = this._atomStyle(a), label = S.label;
      if (label) {
        const fs = o.labelSize ? o.labelSize(a, r, label) : Math.max(9, r * (label.length > 2 ? .52 : .78));
        ctx.font = `${o.labelWeight} ${fs.toFixed(1)}px ${o.labelFont}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        // 縁取り：明るい文字には暗い縁、暗い文字には白い縁
        const light = luminance(S.text) > .55;
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, fs * .2);
        ctx.strokeStyle = light ? 'rgba(15,23,42,.42)' : 'rgba(255,255,255,.92)';
        ctx.strokeText(label, q.x, q.y + .5);
        ctx.fillStyle = S.text;
        ctx.fillText(label, q.x, q.y + .5);
      }
      if (o.atomDecor) { ctx.save(); o.atomDecor(ctx, a, q, r, i, fx); ctx.restore(); }
    }
    _drawTags(ctx, atoms, bonds, P, R) {
      const list = [];
      atoms.forEach((a, i) => {
        if (a.hidden) return;
        if (a.chip) list.push({ i, kind: 'chip', text: a.chip, color: a.chipColor || '#16a34a' });
        if (a.badge) list.push({ i, kind: 'badge', text: a.badge, color: a.badgeColor || '#c2410c' });
      });
      if (!list.length) return;
      const circles = atoms.map((a, i) => a.hidden ? null : { x: P[i].x, y: P[i].y, r: R[i], i });
      const dirs = atoms.map(() => []);
      bonds.forEach(b => {
        const A = atoms[b.a], B = atoms[b.b];
        if (!A || !B || A.hidden || B.hidden) return;
        dirs[b.a].push(Math.atan2(P[b.b].y - P[b.a].y, P[b.b].x - P[b.a].x));
        dirs[b.b].push(Math.atan2(P[b.a].y - P[b.b].y, P[b.a].x - P[b.b].x));
      });
      const placed = [];
      list.sort((u, v) => (u.kind === v.kind ? 0 : u.kind === 'chip' ? -1 : 1));
      ctx.save();
      list.forEach(t => {
        const q = P[t.i], r = R[t.i], a = atoms[t.i];
        const fs = t.kind === 'chip' ? Math.max(11, r * .52) : Math.max(11, r * .62);
        ctx.font = `900 ${fs.toFixed(1)}px ${this.o.labelFont}`;
        const tw = ctx.measureText(t.text).width;
        const pw = t.kind === 'chip' ? tw + fs * .8 : tw + 4, ph = t.kind === 'chip' ? fs * 1.5 : fs * 1.1;
        const others = circles.filter(c => c && c.i !== t.i);
        const prefer = t.kind === 'chip' ? -Math.PI / 4 : -Math.PI / 2;
        const key = t.i + ':' + t.kind;
        const spot = placeTag(q.x, q.y, r, pw / 2, ph / 2, prefer, others, dirs[t.i], placed, { w: this.w, h: this.h }, this._tagPrev.get(key));
        this._tagPrev.set(key, spot.angle);
        placed.push({ x: spot.x, y: spot.y, hw: pw / 2, hh: ph / 2 });
        ctx.globalAlpha = a.alpha ?? 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (t.kind === 'chip') {
          const x0 = spot.x - pw / 2, y0 = spot.y - ph / 2, rr = ph / 2;
          ctx.beginPath();
          ctx.moveTo(x0 + rr, y0); ctx.lineTo(x0 + pw - rr, y0);
          ctx.arc(x0 + pw - rr, y0 + rr, rr, -Math.PI / 2, Math.PI / 2);
          ctx.lineTo(x0 + rr, y0 + ph);
          ctx.arc(x0 + rr, y0 + rr, rr, Math.PI / 2, Math.PI * 1.5);
          ctx.closePath();
          ctx.fillStyle = t.color; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.fillText(t.text, spot.x, spot.y + .5);
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
          ctx.strokeText(t.text, spot.x, spot.y);
          ctx.fillStyle = t.color;
          ctx.fillText(t.text, spot.x, spot.y);
        }
      });
      ctx.restore();
    }
    _drawAxes(ctx) {
      const L = 15, pad = 10;
      let cn = this.o.axesCorner || 'auto';
      // 'auto'：狭い枠では左下の操作ヒントや凡例と重なるので、左上へ移す
      if (cn === 'auto') cn = this.w < (this.o.axesAutoWidth ?? 260) ? 'tl' : 'bl';
      const ox = cn[1] === 'l' ? pad + L + 4 : this.w - pad - L - 4;
      const oy = cn[0] === 'b' ? this.h - pad - L - 2 : pad + L + 2;
      const ax = [
        { n: 'x', v: [1, 0, 0], c: '#dc2626' },
        { n: 'y', v: [0, 1, 0], c: '#16a34a' },
        { n: 'z', v: [0, 0, 1], c: '#2563eb' },
      ].map(a => ({ ...a, r: rotate(this, a.v) })).sort((u, v) => u.r[2] - v.r[2]);
      ctx.save();
      ctx.beginPath(); ctx.arc(ox, oy, L + 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.fill();
      ctx.lineCap = 'round';
      ctx.font = '800 10px Inter,Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ax.forEach(a => {
        const ex = ox + a.r[0] * L, ey = oy - a.r[1] * L;
        ctx.globalAlpha = a.r[2] < -.05 ? .45 : 1;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey);
        ctx.strokeStyle = a.c; ctx.lineWidth = 2; ctx.stroke();
        const lx = ox + a.r[0] * (L + 6), ly = oy - a.r[1] * (L + 6);
        ctx.fillStyle = a.c; ctx.fillText(a.n, lx, ly);
      });
      ctx.restore();
    }
  }

  /* ---------- 追加の図形 ---------- */
  function polygon(view, pts, st = {}) {
    const Q = pts.map(p => view.project(p));
    if (Q.length < 2) return null;
    const z = Q.reduce((s, q) => s + q.z, 0) / Q.length + (st.zBias || 0);
    return {
      z, pri: st.pri ?? 0,
      draw(ctx, fx) {
        ctx.globalAlpha = fx.alpha;
        ctx.beginPath();
        Q.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
        ctx.closePath();
        if (st.fill) { ctx.fillStyle = fx.tint(st.fill); ctx.fill(); }
        if (st.stroke) {
          ctx.strokeStyle = fx.tint(st.stroke); ctx.lineWidth = st.lineWidth ?? 1.6; ctx.lineJoin = 'round';
          ctx.setLineDash(st.dash || []); ctx.stroke(); ctx.setLineDash([]);
        }
      },
    };
  }
  function segment(view, a, b, st = {}) {
    const p = view.project(a), q = view.project(b);
    return {
      z: (p.z + q.z) / 2 + (st.zBias || 0), pri: st.pri ?? 1,
      draw(ctx, fx) {
        ctx.globalAlpha = fx.alpha;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
        ctx.strokeStyle = fx.tint(st.color || '#65768c');
        ctx.lineWidth = (st.width ?? 3) * view.zoom; ctx.lineCap = st.cap || 'round';
        ctx.setLineDash(st.dash || []); ctx.stroke(); ctx.setLineDash([]);
      },
    };
  }
  function arrow(view, from, to, st = {}) {
    const a = view.project(from), b = view.project(to);
    return {
      z: (a.z + b.z) / 2 + (st.zBias || 0), pri: st.pri ?? 1,
      draw(ctx, fx) {
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
        const head = st.head ?? 15, col = fx.tint(st.color || '#16a34a');
        ctx.globalAlpha = fx.alpha;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x - ux * head * .87, b.y - uy * head * .87);
        ctx.strokeStyle = col; ctx.lineWidth = (st.width ?? 3.4) * view.zoom;
        ctx.setLineDash(st.dash === undefined ? [8, 6] : st.dash); ctx.lineCap = 'round'; ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - ux * head - uy * head * .47, b.y - uy * head + ux * head * .47);
        ctx.lineTo(b.x - ux * head + uy * head * .47, b.y - uy * head - ux * head * .47);
        ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      },
    };
  }

  const Chem3D = {
    View,
    polygon, segment, arrow,
    redrawAll() { allViews.forEach(v => v.draw()); },
    setAxesAll(on) { allViews.forEach(v => v.setAxes(on)); },
    math: { rotate, unrotate, project, clipBond, placeTag, fogColor },
    color: { parse: parseColor, css, mix, shade, luminance },
  };
  global.Chem3D = Chem3D;
  if (typeof module !== 'undefined' && module.exports) module.exports = Chem3D;
})(typeof window !== 'undefined' ? window : globalThis);
