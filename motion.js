/* ============================================================
   motion.js — 粒子の模式図（SVG）を動かす部品。グローバルに Motion を1つ出す。

   Motion.box(key, o)   … 箱の中の分子。<g> の文字列を返すので、ページの SVG 文字列に混ぜて使う。
     o.svg     SVG の id
     o.rect    [x, y, w, h]（SVG の座標）。形が長方形でないときは o.inside(x, y, kind) も渡す
     o.kinds   [{ n, m, a, ext, draw }]  n 個数／m 質量／a 衝突の半径／ext 壁から中心までの最短距離／
               draw 原点を中心にした分子の絵
     o.speed   質量1の粒子の速さの標準偏差（px/s）。質量 m の粒子は 1/√m 倍になる
     o.brown   向きが変わる頻度（1/s）。液体のときに使う。省略すると気体（直線運動）
     o.spin    false で分子を回さない
     o.active  () => bool  停止ボタンの代わりに、動かすかどうかを決める（再生つきの図）
     o.rate    () => 倍率／o.ringSec 変化した分子を囲む輪が消えるまでの秒数
     o.onHit   (p, q) => 分子どうしがぶつかったとき／o.onStep (dt) => 1コマ進むたび
   個数を変えて呼び直すと、減った種類の近くにいる分子が、増えた種類に変わる（H₂+I₂→2HI など）。

   Motion.wob(svg, id, k, c) … ブラウン運動で揺らす <g> の属性。k と c は揺れ幅（px）。
     同じ id どうしは一緒に揺れ、c は図の全部に共通の揺れ（凝集した塊がまとまって動く分）。
   Motion.buttons(cls)  … 停止とスローのボタン（全部の図に共通）
   Motion.play(o)       … スライダーを時間として進めるボタン

   停止とスローが切り替わると、document に motionchange イベントを出す。

   動かすのは画面に見えている図だけ（スクロールで外に出た図も止まる）。「視差効果を減らす」の設定では、止まった状態で始める。
   ============================================================ */
(function (root) {
  'use strict';
  const S = { run: !matchMedia('(prefers-reduced-motion: reduce)').matches, slow: false };
  const boxes = new Map(), wobs = new Map(), btns = [];
  const rnd = Math.random;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const f1 = v => v.toFixed(1);
  const RING = 0.7;                                    // 変化した分子を囲む輪が消えるまでの秒数
  const visible = id => { const el = document.getElementById(id); return !!el && inView(el.getBoundingClientRect()); };
  const inView = r => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;

  class Box {
    constructor() { this.p = []; this.meeting = null; this.g = null; }
    config(o) {
      const [x, y, w, h] = o.rect, old = this.o;
      // 箱の大きさが変わったら、粒子を同じ割合で寄せる
      if (old && !o.inside) {
        const [X, Y, W, H] = old.rect;
        if (X !== x || Y !== y || W !== w || H !== h) for (const q of this.p) { q.x = x + (q.x - X) / W * w; q.y = y + (q.y - Y) / H * h; }
      }
      if (old && old.speed !== o.speed) for (const q of this.p) { q.vx *= o.speed / old.speed; q.vy *= o.speed / old.speed; }
      this.o = o;
      this.setCounts(o.kinds.map(k => k.n));
      for (const q of this.p) this._pull(q);
    }
    _in(x, y, k) {
      if (this.o.inside) return this.o.inside(x, y, k);
      const [X, Y, W, H] = this.o.rect, e = this.o.kinds[k].ext;
      return x >= X + e && x <= X + W - e && y >= Y + e && y <= Y + H - e;
    }
    /* 箱の外にいる粒子を中へ戻す */
    _pull(q) {
      if (this._in(q.x, q.y, q.k)) return;
      const [X, Y, W, H] = this.o.rect;
      if (this.o.inside) {                             // 液面が下がったときは、下へずらして入れる
        for (let y = q.y; y < Y + H; y += 2) if (this._in(q.x, y, q.k)) { q.y = y; return; }
        Object.assign(q, this._free(q.k)); return;
      }
      const e = this.o.kinds[q.k].ext, c = (v, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
      q.x = c(q.x, X + e, X + W - e); q.y = c(q.y, Y + e, Y + H - e);
    }
    /* すいている場所を選ぶ */
    _free(k) {
      const [X, Y, W, H] = this.o.rect;
      let best = { x: X + W / 2, y: Y + H / 2 }, d = -1;
      for (let i = 0, got = 0; i < 400 && got < 24; i++) {
        const x = X + rnd() * W, y = Y + rnd() * H;
        if (!this._in(x, y, k)) continue;
        got++;
        let m = Infinity; for (const q of this.p) m = Math.min(m, (q.x - x) ** 2 + (q.y - y) ** 2);
        if (m > d) { d = m; best = { x, y }; }
      }
      return best;
    }
    _speed(q) { const s = this.o.speed / Math.sqrt(this.o.kinds[q.k].m); q.vx = gauss() * s; q.vy = gauss() * s; }
    _add(k) { const q = Object.assign({ k, th: rnd() * 360, w: (rnd() - .5) * 120, flash: 0 }, this._free(k)); this._speed(q); this.p.push(q); return q; }
    counts() { const c = this.o.kinds.map(() => 0); for (const q of this.p) c[q.k]++; return c; }
    /* list の粒子を kinds の種類に変える。向きはそのまま、速さは新しい質量に合わせる */
    convert(list, kinds, color) {
      list.forEach((q, i) => {
        const s = Math.sqrt(this.o.kinds[q.k].m / this.o.kinds[kinds[i]].m);
        q.k = kinds[i]; q.vx *= s; q.vy *= s;
      });
      this.ring(list, color, true);
    }
    ring(list, color, keep) {
      if (!keep) for (const q of this.p) q.flash = 0;
      for (const q of list) { q.flash = 1; q.color = color; }
    }
    /* from の種類の粒子を、たがいに近い組で選ぶ。skip … いま変わったばかりの粒子（輪がついたもの）を除く */
    group(from, skip) {
      const rest = skip ? this.p.filter(q => q.flash < .9) : this.p, out = [];
      let at = null;
      for (const k of from) {
        const c = rest.filter(q => q.k === k && !out.includes(q));
        if (!c.length) return null;
        // 1つ目は、相手の種類にいちばん近いものを選ぶ
        const near = at ? q => (q.x - at.x) ** 2 + (q.y - at.y) ** 2
          : q => Math.min(...rest.filter(r => r !== q && r.k === from[1]).map(r => (r.x - q.x) ** 2 + (r.y - q.y) ** 2), 1e9);
        const q = c.reduce((a, b) => near(b) < near(a) ? b : a);
        out.push(q); at = at || q;
      }
      return out;
    }
    react(from, to, color) { const g = this.group(from, true) || this.group(from); if (g) this.convert(g, to, color); return !!g; }
    setCounts(goal) {
      const now = this.counts(), fresh = !this.p.length;
      let less = goal.map((n, k) => Math.max(0, now[k] - n)), more = goal.map((n, k) => Math.max(0, n - now[k]));
      const sum = a => a.reduce((x, y) => x + y, 0);
      if (!fresh && sum(less)) {
        this.meeting = null;
        for (const q of this.p) q.flash = 0;
        // 反応1回ぶんずつに分けて、近くの粒子どうしで入れ替える
        let rounds = Math.min(...less.concat(more).filter(v => v > 0));
        for (; rounds > 0; rounds--) {
          const from = [], to = [];
          less.forEach((v, k) => { const c = Math.ceil(v / rounds); for (let i = 0; i < c; i++) from.push(k); less[k] -= c; });
          more.forEach((v, k) => { const c = Math.ceil(v / rounds); for (let i = 0; i < c && to.length < from.length; i++) { to.push(k); more[k]--; } });
          const g = this.group(from, true) || [];
          this.convert(g.slice(0, to.length), to, this.o.ring);
          const gone = new Set(g.slice(to.length)); this.p = this.p.filter(q => !gone.has(q));
        }
      }
      // 近い組が取れなかったぶんも、個数は必ず合わせる
      const c = this.counts();
      goal.forEach((n, k) => {
        while (c[k] > n) { this.p.splice(this.p.findIndex(q => q.k === k), 1); c[k]--; }
        while (c[k] < n) { this._add(k); c[k]++; }
      });
    }
    /* 種類 a と b の近い組を、sec 秒かけて正面からぶつける */
    meet(a, b, sec, done) {
      this.finish();
      const g = this.group([a, b]);
      if (!g) return false;
      const [p, q] = g, dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const R = (this.o.kinds[a].a + this.o.kinds[b].a) / 2, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      this.meeting = { g, t: 0, sec, done, ux, uy, from: [[p.x, p.y], [q.x, q.y]], to: [[mx - ux * R, my - uy * R], [mx + ux * R, my + uy * R]] };
      loop(); return true;
    }
    finish() {
      const M = this.meeting; if (!M) return;
      this.meeting = null;
      M.g.forEach((q, i) => {
        [q.x, q.y] = M.to[i];
        const v = this.o.speed / Math.sqrt(this.o.kinds[q.k].m), s = i ? 1 : -1;
        q.vx = s * M.ux * v; q.vy = s * M.uy * v; this._pull(q);
      });
      M.done(M.g);
    }
    step(dt) {
      if (this.o.onStep) this.o.onStep(dt);
      const K = this.o.kinds, M = this.meeting;
      if (M) {
        M.t += dt / M.sec;
        const u = Math.min(1, M.t);
        M.g.forEach((q, i) => { q.x = M.from[i][0] + (M.to[i][0] - M.from[i][0]) * u; q.y = M.from[i][1] + (M.to[i][1] - M.from[i][1]) * u; });
        if (u >= 1) this.finish();
      }
      let top = 1; for (const q of this.p) top = Math.max(top, Math.hypot(q.vx, q.vy));
      const sub = Math.min(12, Math.ceil(top * dt / 4)), d = dt / sub, busy = this.meeting ? this.meeting.g : [];
      for (let s = 0; s < sub; s++) {
        for (const q of this.p) {
          if (busy.includes(q)) continue;
          if (this.o.brown) {
            const g = Math.min(1, this.o.brown * d), sg = this.o.speed / Math.sqrt(K[q.k].m) * Math.sqrt(2 * g);
            q.vx += -q.vx * g + gauss() * sg; q.vy += -q.vy * g + gauss() * sg;
          }
          const nx = q.x + q.vx * d, ny = q.y + q.vy * d;
          if (this._in(nx, q.y, q.k)) q.x = nx; else q.vx = -q.vx;
          if (this._in(q.x, ny, q.k)) q.y = ny; else q.vy = -q.vy;
        }
        this._pairs(busy);
      }
      // 種類が変わって増減した運動エネルギーを、少しずつ温度に戻す
      if (!this.o.brown && this.p.length) {
        let e = 0; for (const q of this.p) e += K[q.k].m * (q.vx * q.vx + q.vy * q.vy);
        const k = 1 + (Math.sqrt(2 * this.p.length * this.o.speed ** 2 / (e || 1)) - 1) * Math.min(1, dt * 2);
        for (const q of this.p) { q.vx *= k; q.vy *= k; }
      }
      for (const q of this.p) { q.th += q.w * dt; q.flash = Math.max(0, q.flash - dt / (this.o.ringSec || RING)); }
    }
    _pairs(busy) {
      const p = this.p, K = this.o.kinds;
      for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) {
        const A = p[i], B = p[j], a = K[A.k], b = K[B.k], R = a.a + b.a, dx = A.x - B.x, dy = A.y - B.y, r2 = dx * dx + dy * dy;
        if (r2 >= R * R || r2 === 0 || busy.includes(A) || busy.includes(B)) continue;
        const r = Math.sqrt(r2), push = (R - r) / r / 4;     // 重なりは少しずつ離す
        for (const [q, s] of [[A, push], [B, -push]]) if (this._in(q.x + dx * s, q.y + dy * s, q.k)) { q.x += dx * s; q.y += dy * s; }
        const k = ((A.vx - B.vx) * dx + (A.vy - B.vy) * dy) / r2 * 2 / (a.m + b.m);
        if (k < 0) {
          A.vx -= k * b.m * dx; A.vy -= k * b.m * dy; B.vx += k * a.m * dx; B.vy += k * a.m * dy;
          if (this.o.onHit) this.o.onHit(A, B);
        }
      }
    }
    _tf(q) { return `translate(${f1(q.x)} ${f1(q.y)})${this.o.spin === false ? '' : ` rotate(${f1(q.th)})`}`; }
    html(key) {
      this.g = null;
      return `<g data-mv="${key}">` + this.p.map(q => `<g transform="${this._tf(q)}">${this.o.kinds[q.k].draw}`
        + `<circle r="${f1(this.o.kinds[q.k].ext * 1.12)}" fill="none" stroke="${q.color || 'none'}" stroke-width="2.4" opacity="${q.flash.toFixed(2)}"/></g>`).join('') + '</g>';
    }
    paint(key) {
      if (!this.g || !this.g.isConnected) this.g = document.querySelector(`[data-mv="${key}"]`);
      if (!this.g || this.g.children.length !== this.p.length) return;
      this.p.forEach((q, i) => {
        const el = this.g.children[i], c = el.lastChild;
        el.setAttribute('transform', this._tf(q));
        c.setAttribute('opacity', q.flash.toFixed(2)); if (q.flash) c.setAttribute('stroke', q.color || 'none');
      });
    }
  }

  /* ---------- ブラウン運動の揺れ ---------- */
  const OM = 1.7;                                      // 揺れの速さ。大きいほど細かく動く
  class Wob {
    constructor() { this.off = new Map(); }
    at(id) { if (!this.off.has(id)) this.off.set(id, { x: gauss() * .7, y: gauss() * .7, vx: 0, vy: 0 }); return this.off.get(id); }
    step(dt) {
      for (const o of this.off.values()) for (const [x, v] of [['x', 'vx'], ['y', 'vy']]) {
        o[v] += (-OM * OM * o[x] - 2 * OM * o[v]) * dt + 2 * Math.pow(OM, 1.5) * Math.sqrt(dt) * gauss();
        o[x] += o[v] * dt;
      }
    }
    tf(id, k, c) {
      const lim = v => Math.max(-1.6, Math.min(1.6, v)), a = this.at(id), b = this.at('*');
      return `translate(${f1(lim(a.x) * k + lim(b.x) * c)} ${f1(lim(a.y) * k + lim(b.y) * c)})`;
    }
    paint(svg) { document.getElementById(svg).querySelectorAll('[data-w]').forEach(el => el.setAttribute('transform', this.tf(el.dataset.w, +el.dataset.k, +el.dataset.c))); }
  }

  /* ---------- 時計（1つだけ） ---------- */
  let raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    let any = false;
    for (const [key, b] of boxes) {
      const on = b.o.active ? b.o.active() : S.run;
      if (!on || !visible(b.o.svg)) continue;
      any = true;
      b.step(dt * (b.o.active ? 1 : S.slow ? .3 : 1) * (b.o.rate ? b.o.rate() : 1)); b.paint(key);
    }
    if (S.run) for (const [svg, w] of wobs) if (visible(svg)) { any = true; w.step(dt * (S.slow ? .3 : 1)); w.paint(svg); }
    if (any) loop();
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  function label() {
    for (const [b, k] of btns) {
      // 文字が変わるボタンには aria-pressed を付けない（「粒子を動かす、押されている」と読まれるため）
      if (k === 'run') { b.textContent = S.run ? '粒子を止める' : '粒子を動かす'; b.classList.toggle('is-on', !S.run); }
      else b.setAttribute('aria-pressed', String(S.slow));
    }
  }

  root.Motion = {
    box(key, o) {
      let b = boxes.get(key); if (!b) boxes.set(key, b = new Box());
      b.config(o); loop();
      return b.html(key);
    },
    get: key => boxes.get(key),
    drop: key => boxes.delete(key),
    wob(svg, id, k, c = 0) {
      let w = wobs.get(svg); if (!w) wobs.set(svg, w = new Wob());
      loop();
      return `data-w="${id}" data-k="${f1(k)}" data-c="${f1(c)}" transform="${w.tf(String(id), k, c)}"`;
    },
    running: () => S.run,
    kick: loop,
    buttons(cls) {
      return ['run', 'slow'].map(k => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = cls; if (k === 'slow') b.textContent = 'スロー';
        b.addEventListener('click', () => { S[k] = !S[k]; label(); loop(); document.dispatchEvent(new Event('motionchange')); });
        btns.push([b, k]); label();
        return b;
      });
    },
    /* o.input のスライダーを、端から端まで sec 秒で進める。返すボタンの stopPlay() で外から止められる */
    play(o) {
      const b = document.createElement('button'), el = document.getElementById(o.input);
      let timer = 0;
      const stop = () => { clearInterval(timer); timer = 0; b.textContent = o.text; b.classList.remove('is-on'); };
      b.stopPlay = stop;
      b.type = 'button'; b.className = o.cls; stop();
      b.addEventListener('click', () => {
        if (timer) return stop();
        if (+el.value >= +el.max) el.value = el.min;
        b.textContent = '時間を止める'; b.classList.add('is-on');
        const step = +el.step || 1, n = (el.max - el.min) / step;
        timer = setInterval(() => {
          if (document.hidden) return;                 // 別のタブを見ている間は進めない
          if (!el.getClientRects().length) return stop();
          el.value = +el.value + step; el.dispatchEvent(new Event('input'));
          if (+el.value >= +el.max) stop();
        }, o.sec * 1000 / n);
      });
      el.addEventListener('pointerdown', stop); el.addEventListener('keydown', stop);
      return b;
    },
  };
  // タブの切り替えや全画面で見える図が変わったら、時計を動かし直す
  for (const ev of ['click', 'keyup', 'fullscreenchange']) document.addEventListener(ev, loop);
  addEventListener('scroll', loop, { capture: true, passive: true }); addEventListener('resize', loop);
})(window);
