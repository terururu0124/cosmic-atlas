/* トップページ: 今日の天体、スケールの階段、ジャンル別一覧 */
"use strict";
(function () {
  const T = THREE, A = Astro, C = COSMOS, G = GFX;
  const OBJ = C.OBJECTS, byId = C.byId;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const genreName = id => (C.GENRES.find(g => g.id === id) || {}).n || "";

  /* ---------- 今日の天体(日付から決まる) ---------- */
  const now = new Date();
  const key = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
  const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pool = OBJ.filter(o => o.t && o.t.length && o.v && !["none", "orbitring"].includes(o.v.t));
  const pick = pool[fnv("cosmos" + key) % pool.length];
  const tip = pick.t[fnv(key + "tip") % pick.t.length];
  $("t-date").textContent = now.toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "long" }) + "の天体";
  $("t-name").textContent = pick.n;
  $("t-en").textContent = pick.en + " ・ " + pick.k;
  $("t-tip").textContent = tip; if (window.GLOSS) GLOSS.link($("t-tip"));
  $("t-facts").innerHTML = pick.f.slice(0, 4).map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("");
  $("t-go").href = "map.html#" + pick.id;
  $("t-more").onclick = () => openModal(pick);

  /* ---------- スケールの階段 ---------- */
  $("levels").innerHTML = C.LEVELS.map((l, i) => `<li><a href="map.html#scale-${i}"><span class="pw">${l.pw}</span><span class="n">${esc(l.n)}</span></a></li>`).join("");

  /* ---------- 天体の見た目をそのまま描く小さな描画機 ---------- */
  const Q = { hi: false, thumb: true };
  function frameFor(o) { // カメラ距離(天体半径単位)と見下ろし角
    const v = o.v || {};
    if (v.t === "planet") return [v.ring === "saturn" ? 5.6 : (v.ring === "haumea" ? 4.6 : 3.05), v.ring ? 0.35 : 0.18];
    if (v.t === "sun" || v.t === "star") return [v.comp ? 8.5 : (v.homunculus ? 2.7 : 3.4), 0.12];
    if (v.t === "galaxy") return [o.id === "milkyway" ? 2.7 : 2.6, 0.9];
    if (v.t === "nebula" || v.t === "cluster") return [2.5, 0.2];
    if (v.t === "gcluster") return [2.6, 0.4];
    if (v.t === "bh") return [52, 0.25];
    if (v.t === "xbin") return [6, 0.6];
    if (v.t === "quasar") return [150, 0.2];
    if (v.t === "helio") return [5.5, 0.5];
    if (["shell", "cmb", "horizon"].includes(v.t)) return [3.1, 0.35];
    return null;
  }
  function setupView(inst, o, cam, dist, el) {
    cam.position.set(0, -Math.cos(el) * dist, Math.sin(el) * dist); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    const v = o.v || {};
    if (v.t === "galaxy" && o.id !== "milkyway") inst.root.rotation.set(0, 0, 0.6);
    if (v.t === "nebula" && (v.s === "ring" || v.s === "helix")) inst.root.rotation.set(Math.PI / 2 - el - 0.25, 0, 0);
    if (v.t === "nebula" && v.s === "eagle") inst.root.rotation.set(Math.PI / 2, 0, 0);
    if (v.t === "star" && v.homunculus) { inst.root.scale.setScalar(1 / (v.homunculus / o.R) * 0.9); }
    if (v.t === "bh") inst.normal.set(0, -0.55, 1).normalize();
  }
  function frameData(cam, t, pxH) {
    return { cam: cam.position.clone(), camQ: cam.quaternion.clone(), sun: new T.Vector3(-900, -700, 380), days: t * 0.06, anim: t, myr: t, px: pxH / 2 / Math.tan(cam.fov * Math.PI / 360), alpha: 1, maxPx: 40 };
  }
  function dispose(inst) {
    inst.root.traverse(n => { if (n.material) n.material.dispose(); if (n.geometry && !(n.geometry.parameters && (n.geometry.type === "SphereGeometry" || n.geometry.type === "PlaneGeometry"))) n.geometry.dispose(); });
  }
  /* 3Dの見た目がない天体の小さな図 */
  function iconFor(o, size) {
    const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"), m = size / 2;
    const bg = g.createRadialGradient(m, m, 0, m, m, m * 1.2); bg.addColorStop(0, "#14113a"); bg.addColorStop(1, "#03030a"); g.fillStyle = bg; g.fillRect(0, 0, size, size);
    const r = G.rng(o.id.length * 31 + 7);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(220,225,255,${0.15 + r() * 0.5})`; g.fillRect(r() * size, r() * size, r() < 0.1 ? 1.6 : 1, r() < 0.1 ? 1.6 : 1); }
    const v = o.v || {};
    if (v.t === "belt") {
      g.translate(m, m); g.scale(1, 0.42);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.08); glow.addColorStop(0, "#fff6dc"); glow.addColorStop(1, "rgba(255,200,120,0)"); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, size * 0.08, 0, 7); g.fill();
      const R0 = v.s === "asteroid" ? 0.28 : v.s === "kuiper" ? 0.36 : 0.1, R1 = v.s === "asteroid" ? 0.4 : v.s === "kuiper" ? 0.46 : 0.48;
      for (let i = 0; i < 1600; i++) { const a = r() * 6.283, rr = (R0 + (R1 - R0) * r()) * size; g.fillStyle = v.s === "asteroid" ? `rgba(210,190,160,${0.3 + r() * 0.5})` : `rgba(160,190,240,${0.3 + r() * 0.5})`;
        g.fillRect(Math.cos(a) * rr, Math.sin(a) * rr * (v.s === "oort" ? 2.2 : 1), 1.4, 1.4 / 0.42); }
    } else if (v.t === "craft") {
      g.strokeStyle = "#f0c987"; g.lineWidth = 2; g.translate(m, m);
      g.beginPath(); g.moveTo(0, -size * 0.16); g.lineTo(size * 0.16, 0); g.lineTo(0, size * 0.16); g.lineTo(-size * 0.16, 0); g.closePath(); g.stroke();
      g.beginPath(); g.arc(0, 0, size * 0.04, 0, 7); g.fillStyle = "#fff2d6"; g.fill();
      g.globalAlpha = 0.5; g.beginPath(); g.arc(0, 0, size * 0.3, -0.6, 0.6); g.stroke(); g.beginPath(); g.arc(0, 0, size * 0.38, -0.45, 0.45); g.stroke();
    } else {
      const col = v.c ? v.c.map(x => Math.round(x * 255)).join(",") : (o.g === "structure" ? "255,190,150" : "200,180,255");
      const gl = g.createRadialGradient(m, m, 0, m, m, size * 0.32); gl.addColorStop(0, `rgba(255,255,255,1)`); gl.addColorStop(0.08, `rgba(${col},.9)`); gl.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gl; g.beginPath(); g.arc(m, m, size * 0.32, 0, 7); g.fill();
    }
    return c.toDataURL("image/jpeg", 0.88);
  }

  /* ---------- サムネイル(実際のシェーダーで描画) ---------- */
  let thumbR = null, thumbPost = null;
  const thumbs = {};
  function thumbRenderer() {
    if (thumbR) return thumbR;
    const cv = document.createElement("canvas"); cv.width = cv.height = 288;
    thumbR = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
    thumbR.setPixelRatio(1); thumbR.setSize(288, 288, false); thumbPost = G.Post(thumbR, false); thumbPost.setSize(288, 288);
    return thumbR;
  }
  function makeThumb(o) {
    if (thumbs[o.id]) return thumbs[o.id];
    const f = frameFor(o);
    let url = null;
    if (f) {
      try {
        const r = thumbRenderer(), scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, 1e-4, 1e7);
        const inst = G.makeBody(o, Q);
        if (inst) {
          scene.add(inst.root); setupView(inst, o, cam, f[0], f[1]);
          if (o.v.t === "star" && !o.v.homunculus) { const q = A.tempColor(o.v.T); }
          inst.root.updateMatrixWorld(true); inst.update(frameData(cam, 6, 288));
          thumbPost.render(scene, cam);
          url = r.domElement.toDataURL("image/jpeg", 0.88);
          dispose(inst);
        }
      } catch (e) { console.warn("thumb", o.id, e); }
    }
    return (thumbs[o.id] = url || iconFor(o, 288));
  }

  /* ---------- 今日の天体を立体で動かす ---------- */
  (function today() {
    const cv = $("todaycv"), f = frameFor(pick);
    if (!f) { const img = new Image(); img.src = iconFor(pick, 600); img.style.cssText = "width:100%;height:100%;display:block"; img.alt = ""; cv.replaceWith(img); return; }
    let r; try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, logarithmicDepthBuffer: true }); } catch (e) { return; }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, 1e-4, 1e7), post = G.Post(r, true);
    const inst = G.makeBody(pick, { hi: true }); if (!inst) return;
    scene.add(inst.root); setupView(inst, pick, cam, f[0], f[1]);
    const sky = G.makeSky(); sky.root.scale.setScalar(1e-2); scene.add(sky.root);
    function size() { const b = cv.getBoundingClientRect(), s = Math.max(1, b.width); r.setSize(s, s, false); const v = new T.Vector2(); r.getDrawingBufferSize(v); post.setSize(v.x, v.y); return s; }
    let S = size(); new ResizeObserver(() => { S = size(); }).observe(cv);
    let visible = true; new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(cv);
    const t0 = performance.now(), spin = pick.v.t === "planet" || pick.v.t === "star" || pick.v.t === "sun";
    function loop() {
      if (visible) {
        const t = reduce ? 6 : (performance.now() - t0) / 1000 + 6;
        if (spin) inst.root.rotation.z = t * 0.12;
        else if (pick.v.t === "galaxy" || pick.v.t === "gcluster" || pick.v.t === "cluster") inst.root.rotation.z = (pick.v.t === "galaxy" && pick.id !== "milkyway" ? 0.6 : 0) + t * 0.02;
        inst.root.updateMatrixWorld(true); inst.update(frameData(cam, t, S)); post.render(scene, cam);
      }
      if (!reduce) requestAnimationFrame(loop);
    }
    loop();
  })();

  /* ---------- ヒーローの背景: ゆっくり回る渦巻銀河 ---------- */
  (function hero() {
    const cv = $("herocv"); let r;
    try { r = new T.WebGLRenderer({ canvas: cv, antialias: false, logarithmicDepthBuffer: true }); } catch (e) { return; }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); r.setClearColor(0x000000, 1);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 1e-4, 1e7);
    const gal = G.makeGalaxy({ id: "hero", R: 6e4 * A.LY, v: { t: "galaxy", g: "spiral", n: 120000, arms: 2, pitch: 13, bulge: 0.12, bar: 0.14, vrot: 230, seed: 2024 } }, { hi: true });
    scene.add(gal.root); gal.root.rotation.set(-1.05, 0, 0.3);
    const sky = G.makeSky(); sky.root.scale.setScalar(1e-2); scene.add(sky.root);
    let W = 1, H = 1;
    function size() { const b = cv.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
      const k = W < 760 ? 3.6 : 2.6; cam.position.set(W < 760 ? 0 : -0.95, 0, k); cam.lookAt(W < 760 ? 0 : -0.95, 0, 0); gal.root.position.set(W < 760 ? 0 : 0.35, W < 760 ? 0.55 : 0, 0); }
    size(); new ResizeObserver(size).observe(cv);
    let visible = true; new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(cv);
    const t0 = performance.now();
    function loop() {
      if (visible) {
        const t = reduce ? 40 : 40 + (performance.now() - t0) / 1000 * 0.8;
        cam.updateMatrixWorld(true); gal.update({ cam: cam.position.clone(), camQ: cam.quaternion.clone(), sun: null, days: 0, anim: t, myr: t, px: H / 2 / Math.tan(cam.fov * Math.PI / 360), alpha: 0.9, maxPx: 30 });
        r.render(scene, cam);
      }
      if (!reduce) requestAnimationFrame(loop);
    }
    loop();
  })();

  /* ---------- ジャンル別一覧 ---------- */
  const tabs = $("tabs"), grid = $("grid");
  let current = "planet", queue = [];
  const keyFact = o => { const f = o.f[0]; return f ? f[0] + " " + f[1] : ""; };
  function renderTab(g) {
    current = g;
    [...tabs.children].forEach(b => b.setAttribute("aria-selected", b.dataset.g === g ? "true" : "false"));
    const items = OBJ.filter(o => o.g === g);
    $("count").textContent = `${genreName(g)} ${items.length}件 ・ 全${OBJ.length}件`;
    grid.innerHTML = items.map(o => `<button class="card" data-id="${o.id}"><span class="th">${thumbs[o.id] ? `<img src="${thumbs[o.id]}" alt="">` : ""}</span>
      <span class="meta"><span class="nm">${esc(o.n)}</span><span class="sub">${esc(o.en)}</span><span class="fact">${esc(keyFact(o))}</span></span></button>`).join("");
    queue = items.filter(o => !thumbs[o.id]).map(o => o.id);
  }
  C.GENRES.forEach(g => { const b = document.createElement("button"); b.textContent = g.n; b.dataset.g = g.id; b.setAttribute("role", "tab"); b.onclick = () => renderTab(g.id); tabs.appendChild(b); });
  grid.addEventListener("click", e => { const b = e.target.closest(".card"); if (b) openModal(byId[b.dataset.id]); });
  renderTab(current);
  function pump() {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 24) {
      const id = queue.shift(), url = makeThumb(byId[id]);
      const el = grid.querySelector(`.card[data-id="${id}"] .th`); if (el) el.innerHTML = `<img src="${url}" alt="">`;
    }
    if (!queue.length) { const rest = OBJ.find(o => !thumbs[o.id]); if (rest) queue.push(rest.id); }
    setTimeout(pump, queue.length ? 30 : 400);
  }
  setTimeout(pump, 300);

  /* ---------- 詳細 ---------- */
  const modal = $("modal");
  let lastFocus = null;
  function openModal(o) {
    lastFocus = document.activeElement;
    $("m-img").src = makeThumb(o); $("m-img").alt = o.n + "の描画";
    $("m-genre").textContent = genreName(o.g); $("m-name").textContent = o.n; $("m-en").textContent = o.en + " ・ " + o.k;
    $("m-desc").textContent = o.d;
    $("m-facts").innerHTML = o.f.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("");
    $("m-tips").innerHTML = (o.t || []).map(t => `<li>${esc(t)}</li>`).join("");
    if (window.GLOSS) { const u = new Set(); GLOSS.link($("m-desc"), { used: u }); GLOSS.link($("m-tips"), { used: u }); }
    $("m-go").href = "map.html#" + o.id;
    modal.hidden = false; $("m-close").focus();
  }
  function closeModal() { modal.hidden = true; if (lastFocus) lastFocus.focus(); }
  $("m-close").onclick = closeModal;
  modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
})();
