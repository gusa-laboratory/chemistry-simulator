/* ============================================================
   chem3d-gl.js — chem3d.js の WebGL 描画部（three.js r128 を使う）

   ■ 読み込み（この順。どれかが読めない・WebGL が使えない端末では、
     chem3d.js がこれまでどおり canvas 2D で描く）
     <script src="three-r128.min.js"></script>
     <script src="chem3d.js"></script>
     <script src="chem3d-gl.js"></script>

   ■ しくみ
     WebGL の描画機は1つだけ作り、すべての View で共有する。描いた絵を各 View の
     canvas（2D）へ drawImage で写す。ブラウザの WebGL の数の上限（16 前後）に
     当たらず、注記・矢印・札は今までどおり 2D で重ねられる。
     投影は View.project と同じ式（f = 1/(1 − z*perspective)）なので、2D の注記とずれない。

     View.draw の順番：背景 → underlay → 立体の全体 → 奥の prims → その z より手前の立体を
     切り出してもう一度重ねる → 原子の文字 → 次の prims → … → 札 → overlay → 向き表示

   ■ 立体の図形（opts.shapes(view, P) が返す配列。座標と長さはモデル単位）
     { kind:'lobe',  at, dir, len, r, color, opacity }   しずく形の雲（非共有電子対）
     { kind:'cloud', a, b, r, color, opacity }           a と b の間の細長い雲（共有電子対）
     { kind:'ball',  at, r, color, opacity }             球（電子の点など）
     { kind:'tube',  pts, r, color, opacity }            曲線の管（弧・キレート環）
     { kind:'stick', a, b, r, color, opacity, dash }     棒。dash は [線, すき間]
     { kind:'face',  pts, color, opacity }               多角形の面（補助図形）
     px で決めたい長さは px / view.unit で換算する。
     WebGL で描いているかどうかは view.gl で分かる（prims 側の重複を省くのに使う）。
   ============================================================ */
(function (global) {
  'use strict';
  const C3 = global.Chem3D, T = global.THREE;
  if (!C3 || !T) return;
  const V3 = (p) => Array.isArray(p) ? new T.Vector3(p[0], p[1], p[2]) : new T.Vector3(p.x, p.y, p.z);
  const UP = new T.Vector3(0, 1, 0);

  let S = null, failed = false, lost = false;      // S … 共有の描画機と場面

  /* 明るい板を並べた部屋を映り込みに使う（球のつやと、やわらかい明るさの差が出る） */
  function makeEnv(renderer) {
    const s = new T.Scene();
    s.background = new T.Color(.62, .66, .72);
    const box = (w, h, x, y, z, v) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v, v, v), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    box(7, 5, -4, 7, 5, 3.0); box(3, 7, 8, 2, 2, 1.6); box(10, 10, 0, -8, 0, .42); box(5, 3, 2, 3, -8, 1.5);
    const gen = new T.PMREMGenerator(renderer);
    const tex = gen.fromScene(s, .035).texture;
    gen.dispose();
    s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return tex;
  }

  /* 描画機の色・影・霧を、このサイトの見た目に合わせる。返り値は映り込みの絵（scene.environment に入れる） */
  function look(renderer) {
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    // r128 の霧は smoothstep で、奥行きの差が小さいとほとんど付かない。距離に比例する形に替える
    T.ShaderChunk.fog_fragment = T.ShaderChunk.fog_fragment.replace(/smoothstep\(\s*fogNear,\s*fogFar,\s*fogDepth\s*\)/, 'clamp( ( fogDepth - fogNear ) / ( fogFar - fogNear ), 0.0, 1.0 )');
    return makeEnv(renderer);
  }

  function init() {
    const canvas = document.createElement('canvas');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
    renderer.setPixelRatio(1);
    renderer.shadowMap.autoUpdate = false;
    const clip = new T.Plane(new T.Vector3(0, 0, 1), 1e6);   // z ≥ −constant だけを描く
    renderer.clippingPlanes = [clip];
    const scene = new T.Scene();
    scene.environment = look(renderer);
    scene.fog = new T.Fog(0xffffff, 1, 1e6);
    const camera = new T.PerspectiveCamera(30, 1, .1, 100);
    const key = new T.DirectionalLight(0xffffff, .72);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    scene.add(key, key.target, new T.AmbientLight(0xffffff, .1));
    const floor = new T.Mesh(new T.PlaneGeometry(200, 200), new T.ShadowMaterial({ opacity: .11, fog: false, depthWrite: false }));
    floor.receiveShadow = true;
    scene.add(floor);
    const group = new T.Group();
    group.matrixAutoUpdate = false;
    scene.add(group);
    const drop = [];
    for (let i = 0; i <= 40; i++) { const u = Math.sin(i / 40 * Math.PI / 2); drop.push(new T.Vector2(Math.max(1e-3, 1.63 * Math.pow(u, 1.15) * Math.sqrt(Math.max(0, 1 - u * u * u))), u)); }
    const geo = {
      ball: new T.SphereGeometry(1, 56, 40),
      dot: new T.SphereGeometry(1, 24, 16),
      stick: new T.CylinderGeometry(1, 1, 1, 28),
      wedge: new T.CylinderGeometry(1, .18, 1, 28),
      lobe: new T.LatheGeometry(drop, 44),
    };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; C3.redrawAll(); });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; clip.constant = 1e6; try { scene.environment = makeEnv(renderer); } catch (e) { failed = true; } C3.redrawAll(); });
    return { canvas, renderer, scene, camera, key, floor, group, clip, geo, mats: new Map(), pool: [], used: 0, temp: [] };
  }
  function ready() {
    if (failed || lost) return false;
    if (!S) { try { S = init(); } catch (e) { failed = true; S = null; return false; } }
    return true;
  }

  function material(color, alpha, kind) {
    const p = C3.color.parse(color) || [138, 151, 168, 1];
    const a = Math.round(Math.max(0, Math.min(1, p[3] * alpha)) * 50) / 50;
    const key = kind + p.slice(0, 3).join() + '/' + a;
    let m = S.mats.get(key);
    if (m) return m;
    if (S.mats.size > 240) { S.mats.forEach(x => x.dispose()); S.mats.clear(); }
    const c = new T.Color(p[0] / 255, p[1] / 255, p[2] / 255);
    // 白に近い色は、そのままだと光が当たった所が白く飛んで丸みが見えない
    const lum = .2126 * c.r + .7152 * c.g + .0722 * c.b;
    if (kind !== 'flat' && lum > .78) c.multiplyScalar(1 - (lum - .78) * .75);
    c.convertSRGBToLinear();
    const see = a < 1 ? { transparent: true, opacity: a, depthWrite: false } : {};
    if (kind === 'flat') m = new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, ...see });
    else if (kind === 'matte') m = new T.MeshStandardMaterial({ color: c, roughness: .42, envMapIntensity: .68, ...see });
    else m = new T.MeshPhysicalMaterial({ color: c, roughness: .36, clearcoat: .5, clearcoatRoughness: .24, envMapIntensity: .68, ...see });
    S.mats.set(key, m);
    return m;
  }

  function put(geo, mat, order) {
    let m = S.pool[S.used];
    if (!m) { m = new T.Mesh(geo, mat); S.pool.push(m); S.group.add(m); }
    S.used++;
    m.geometry = geo; m.material = mat; m.visible = true; m.renderOrder = order || 0;
    m.receiveShadow = !mat.transparent;
    m.castShadow = !mat.transparent && !order;               // 点や補助線（order > 0）は影を落とさない
    m.position.set(0, 0, 0); m.quaternion.set(0, 0, 0, 1); m.scale.set(1, 1, 1);
    return m;
  }
  function between(geo, mat, a, b, r, order) {
    const d = b.clone().sub(a), L = d.length();
    if (L < 1e-5) return null;
    const m = put(geo, mat, order);
    m.position.copy(a).addScaledVector(d, .5);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(L));
    m.scale.set(r, L, r);
    return m;
  }
  function dashed(mat, a, b, r, on, off, order) {
    const L = a.distanceTo(b), n = Math.max(1, Math.round((L + off) / (on + off))), k = (L + off) / (n * (on + off));
    for (let i = 0; i < n; i++) {
      const s = i * (on + off) * k, e = Math.min(L, s + on * k);
      between(S.geo.stick, mat, a.clone().lerp(b, s / L), a.clone().lerp(b, e / L), r, order);
    }
  }

  function addBond(view, b, atoms, rad, eye) {
    const A = atoms[b.a], B = atoms[b.b];
    if (!A || !B || A.hidden || B.hidden) return;
    const o = view.o, u = view.unit, a = V3(A), z = V3(B), d = a.distanceTo(z);
    if (d < 1e-6 || !C3.math.clipBond(A, B, rad[b.a], rad[b.b], o.bondCut)) return;
    let style = b.style || 'solid', mul = 1;
    if (style === 'stereo') { if (view.P[b.b].z > view.P[b.a].z + 1e-3) style = 'wedge'; else { style = 'dash'; mul = .6; } }
    const order = b.order ?? b.o ?? 1;
    const r = (b.width ?? (order > 1 ? o.bondWidth * .72 : o.bondWidth)) * mul / 2 / u;
    const mat = material(b.color || o.bondColor, b.alpha ?? 1, 'matte');
    // 端は球の中まで差し込む。破線・くさびは形が見えるように表面から始める
    const inset = style === 'solid' ? .7 : .97;
    const p = a.clone().lerp(z, rad[b.a] * inset / d), q = a.clone().lerp(z, 1 - rad[b.b] * inset / d);
    if (style === 'wedge') { between(S.geo.wedge, mat, p, q, r * 1.9); return; }
    if (style === 'hash') {
      const L = p.distanceTo(q), n = Math.max(3, Math.round(L * u / 6));
      for (let i = 0; i <= n; i++) {
        const t = i / n, h = .9 / u / L;
        between(S.geo.stick, mat, p.clone().lerp(q, Math.max(0, t - h)), p.clone().lerp(q, Math.min(1, t + h)), r * (.4 + 1.5 * t));
      }
      return;
    }
    // 多重結合は、いつも並んで見えるように画面と平行な向きへずらす
    const side = z.clone().sub(a).cross(eye);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0); else side.normalize();
    for (let k = 0; k < order; k++) {
      const off = (k - (order - 1) / 2) * o.bondGap * 1.25 / u;
      const s = p.clone().addScaledVector(side, off), e = q.clone().addScaledVector(side, off);
      if (style === 'dash') dashed(mat, s, e, r, 7 / u, 6 / u); else between(S.geo.stick, mat, s, e, r);
    }
  }

  function addShape(s) {
    const g = S.geo, op = s.opacity ?? 1;
    if (s.kind === 'ball') { const m = put(g.dot, material(s.color, op, 'gloss'), 1); m.position.copy(V3(s.at)); m.scale.setScalar(s.r); }
    else if (s.kind === 'lobe') {
      const m = put(g.lobe, material(s.color, op, 'gloss'), 3);
      m.position.copy(V3(s.at)); m.quaternion.setFromUnitVectors(UP, V3(s.dir).normalize()); m.scale.set(s.r, s.len, s.r);
    } else if (s.kind === 'cloud') {
      const a = V3(s.a), b = V3(s.b), m = put(g.ball, material(s.color, op, 'gloss'), 2);
      m.position.copy(a).add(b).multiplyScalar(.5);
      m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); m.scale.set(s.r, a.distanceTo(b) / 2, s.r);
    } else if (s.kind === 'stick') {
      const mat = material(s.color, op, 'matte');
      if (s.dash) dashed(mat, V3(s.a), V3(s.b), s.r, s.dash[0], s.dash[1], 1); else between(g.stick, mat, V3(s.a), V3(s.b), s.r, 1);
    } else if (s.kind === 'tube') {
      const geo = new T.TubeGeometry(new T.CatmullRomCurve3(s.pts.map(V3)), Math.max(24, s.pts.length * 2), s.r, 12);
      S.temp.push(geo); put(geo, material(s.color, op, 'matte'), 1);
    } else if (s.kind === 'face') {
      const p = s.pts.map(V3), v = [];
      for (let i = 1; i < p.length - 1; i++) v.push(p[0], p[i], p[i + 1]);
      const geo = new T.BufferGeometry().setFromPoints(v);
      S.temp.push(geo); put(geo, material(s.color, op, 'flat'), 0);
    }
  }

  /* 描画機の絵の W×H の部分を、作業用の canvas に写す */
  function layer(name, W, H, src) {
    const c = S[name] || (S[name] = document.createElement('canvas'));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const x = c.getContext('2d');
    x.clearRect(0, 0, W, H); x.drawImage(src, 0, src.height - H, W, H, 0, 0, W, H);
    return c;
  }

  /* 場面を組み立てる。返り値 slice(z) は、z より手前の立体だけを view の canvas に重ねる関数 */
  function render(view) {
    const { renderer, camera, group, key, floor, scene } = S;
    S.temp.forEach(g => g.dispose()); S.temp = [];
    S.pool.forEach(m => { m.visible = false; }); S.used = 0;
    const atoms = view.model.atoms || [], rad = atoms.map((a, i) => a.hidden ? 0 : view.R[i] / view.P[i].s);
    const [ex, ey, ez] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => view.rotate(v));
    group.matrix.set(ex[0], ey[0], ez[0], 0, ex[1], ey[1], ez[1], 0, ex[2], ey[2], ez[2], 0, 0, 0, 0, 1);
    group.matrixWorldNeedsUpdate = true;
    const eye = V3(C3.math.unrotate(view, [0, 0, 1]));
    let Rm = .5, zmax = -Infinity, zmin = Infinity;
    atoms.forEach((a, i) => {
      if (a.hidden || !(rad[i] > 0)) return;
      const m = put(S.geo.ball, material(a.fill || (a.palette && a.palette.base) || (view.elements[a.e] || {}).fill || '#8a97a8', a.alpha ?? 1, 'gloss'));
      m.position.set(a.x, a.y, a.z); m.scale.setScalar(rad[i]);
      Rm = Math.max(Rm, Math.hypot(a.x, a.y, a.z) + rad[i]);
      zmax = Math.max(zmax, view.P[i].z + rad[i]); zmin = Math.min(zmin, view.P[i].z - rad[i]);
    });
    (view.model.bonds || []).forEach(b => addBond(view, b, atoms, rad, eye));
    let Rf = Rm;                                 // 床までの距離。下向きの雲が床を突き抜けないようにする
    if (view.o.shapes) (view.o.shapes(view, view.P) || []).forEach(s => {
      if (!s) return;
      addShape(s);
      if (s.kind === 'lobe') Rf = Math.max(Rf, V3(s.dir).normalize().multiplyScalar(s.len).add(V3(s.at)).length());
    });

    const dpr = view._dpr || 1, W = Math.round(view.w * dpr), H = Math.round(view.h * dpr);
    const cw = S.canvas.width, ch = S.canvas.height;
    if (W > cw || H > ch || cw * ch > W * H * 6) renderer.setSize(Math.max(W, cw * ch > W * H * 6 ? 0 : cw), Math.max(H, cw * ch > W * H * 6 ? 0 : ch), false);
    renderer.setViewport(0, 0, W, H);
    const D = 1 / Math.max(1e-3, view.o.perspective), half = view.h / 2 / (view.unit * view.zoom);
    camera.fov = Math.atan(half / D) * 360 / Math.PI;
    camera.aspect = view.w / view.h; camera.near = D * .12; camera.far = D * 6;
    camera.position.set(0, 0, D); camera.updateProjectionMatrix();
    // 霧：いちばん奥で fog × .32 だけ背景色に寄る（canvas 2D の版と同じ強さ）
    const fc = C3.color.parse(view.o.fogColor) || [234, 241, 248, 1], range = Math.max(zmax - zmin, .3);
    scene.fog.color.setRGB(fc[0] / 255, fc[1] / 255, fc[2] / 255).convertSRGBToLinear();
    scene.fog.near = D - (Number.isFinite(zmax) ? zmax : 0);
    scene.fog.far = scene.fog.near + (view.o.fog > 0 ? range / (.32 * view.o.fog) : 1e6);
    // 影：モデルの大きさに合わせる。床は手前へ少し傾け、影が見えるようにする
    key.position.set(-.5, 1.05, .8).multiplyScalar(Rm * 3.4);
    Object.assign(key.shadow.camera, { left: -Rm * 1.25, right: Rm * 1.25, top: Rm * 1.25, bottom: -Rm * 1.25, near: Rm * .5, far: Rm * 9 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = Rm * .012; key.shadow.bias = -.0004;
    const tilt = .5;
    floor.visible = view.o.floor !== false;
    floor.rotation.x = -Math.PI / 2 + tilt;
    floor.position.set(0, -Math.cos(tilt), -Math.sin(tilt)).multiplyScalar(Rf * 1.04);

    // 画素を1対1で写す（枠の幅が小数 px でもにじまない）
    const copy = src => { const c = view.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(src, 0, src.height - H, W, H, 0, 0, W, H); c.restore(); };
    let whole = null;
    S.clip.constant = 1e6;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    copy(S.canvas);
    // z より手前の不透明な立体の形で全体の絵を切り抜いて重ねる。立体にかかる半透明の雲や面もそのまま残る
    return z => {
      if (!(zmax > z)) return;
      if (!whole) whole = layer('whole', W, H, S.canvas);
      floor.visible = false;
      for (let i = 0; i < S.used; i++) if (S.pool[i].material.transparent) S.pool[i].visible = false;
      S.clip.constant = -z;
      renderer.render(scene, camera);
      const cut = layer('cut', W, H, S.canvas), c = cut.getContext('2d');
      c.globalCompositeOperation = 'source-in'; c.drawImage(whole, 0, 0); c.globalCompositeOperation = 'source-over';
      copy(cut);
      S.clip.constant = 1e6;
    };
  }

  C3.gl = { ready, render, look, fail() { failed = true; }, get failed() { return failed; } };
  C3.redrawAll();
})(typeof window !== 'undefined' ? window : globalThis);
