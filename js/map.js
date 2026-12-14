/* 3D宇宙マップ本体 */
"use strict";
(function () {
  const T = THREE, A = Astro, C = COSMOS, G = GFX;
  const LY = A.LY, AU = A.AU, RAD = Math.PI / 180;
  const OBJ = C.OBJECTS, byId = C.byId;
  const $ = id => document.getElementById(id);
  const store = { get(k, d) { try { const v = localStorage.getItem("cosmos-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("cosmos-" + k, JSON.stringify(v)); } catch (e) { } } };

  /* ---------- 設定 ---------- */
  const coarse = matchMedia("(pointer:coarse)").matches || Math.min(screen.width, screen.height) < 700;
  const Q = { hi: store.get("hi", !coarse) };
  const OPT = { hz: store.get("hz", true), labels: store.get("labels", true), orbits: store.get("orbits", true), sky: store.get("sky", true), gal: store.get("gal", true), bloom: store.get("bloom", true) };

  /* ---------- レンダラー ---------- */
  const canvas = $("cv"), overlay = $("ov"), octx = overlay.getContext("2d");
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true, powerPreference: "high-performance" }); G.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
  catch (e) { $("loading").innerHTML = "<p>このブラウザではWebGLを使えないため、3Dマップを表示できません。最新のChrome、Edge、Firefox、Safariでお試しください。</p>"; return; }
  const DPR = Math.min(window.devicePixelRatio || 1, Q.hi ? 1.75 : 1.25);
  let RS = DPR, ftAvg = 16, rsCool = 0;
  renderer.setPixelRatio(DPR); renderer.setClearColor(0x000000, 1);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 1e-7, 1e9);
  const post = G.Post(renderer, Q.hi); post.enabled = OPT.bloom;
  let W = 1, H = 1, pxPerRad = 1;
  function resize() {
    const b = canvas.parentElement.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height);
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    overlay.width = W * DPR; overlay.height = H * DPR; octx.setTransform(DPR, 0, 0, DPR, 0, 0);
    pxPerRad = (H / 2) / Math.tan(camera.fov * RAD / 2);
    const s = new T.Vector2(); renderer.getDrawingBufferSize(s); post.setSize(s.x, s.y);
  }

  /* ---------- 時間 ---------- */
  const SPEEDS = [[1, "実時間"], [60, "1秒で1分"], [3600, "1秒で1時間"], [86400, "1秒で1日"], [604800, "1秒で1週間"], [2629800, "1秒で1か月"], [31557600, "1秒で1年"], [315576000, "1秒で10年"]];
  const TM = { ms: Date.now(), si: 0, dir: 1, paused: false, anim: 0, myr: 0 };

  /* ---------- 位置計算 ---------- */
  OBJ.forEach(o => { o.pos = [0, 0, 0]; o.inst = undefined; o.vis = 0; });
  const eqFrames = {};
  function eqFrame(k) { // 惑星の赤道座標系
    if (eqFrames[k]) return eqFrames[k];
    const r = A.ROT[k], m = A.bodyMatrix(r[0], r[1], 0);
    return (eqFrames[k] = { x: [m[0], m[3], m[6]], y: [m[1], m[4], m[7]], z: [m[2], m[5], m[8]] });
  }
  const ORB = {};
  let JD = A.jd(TM.ms), DAYS = 0, YEAR = 2026;
  function setP(o, x, y, z) { o.pos[0] = x; o.pos[1] = y; o.pos[2] = z; }
  function computePositions() {
    JD = A.jd(TM.ms); DAYS = JD - 2451545; YEAR = 2000 + DAYS / 365.25;
    for (const pass of [0, 1]) for (const o of OBJ) {
      const p = o.p, t = p[0];
      if (pass === 0) {
        if (t === "origin") setP(o, 0, 0, 0);
        else if (t === "planet") { const ob = A.planetOrbit(p[1], JD); ORB[o.id] = ob; const q = A.orbitPoint(ob, ob.E); setP(o, q[0], q[1], q[2]); }
        else if (t === "radec") { if (!o._fixed) { o._fixed = A.radec(p[1], p[2], p[3]); } setP(o, o._fixed[0], o._fixed[1], o._fixed[2]); }
        else if (t === "kep") { if (!o._kep) o._kep = A.makeKep(p[1]); const ob = o._kep(JD); ORB[o.id] = ob; const q = A.orbitPoint(ob, ob.E); setP(o, q[0], q[1], q[2]); }
        else if (t === "craft") {
          const tr = o.traj ? prepTraj(o) : null; o._pre = !!tr && JD < tr.j0;
          if (tr && !o._pre && JD < tr.jRef) { const q = trajPos(tr, JD); setP(o, q[0], q[1], q[2]); }
          else { const d = A.radecDir(p[1], p[2]), r = Math.max(0, p[3] + p[4] * (YEAR - p[5])) * AU; setP(o, d[0] * r, d[1] * r, d[2] * r); }
        }
      } else {
        if (t === "moon") { const ob = A.moonOrbit(JD); ORB[o.id] = ob; const q = A.orbitPoint(ob, ob.E), e = byId.earth.pos; setP(o, e[0] + q[0], e[1] + q[1], e[2] + q[2]); }
        else if (t === "sat") {
          const par = byId[p[1]], F = eqFrame(p[1]), a = p[2] * 1e3, th = (p[5] + 360 * DAYS / p[3]) * RAD, inc = p[4] * RAD;
          const lx = Math.cos(th) * a, ly = Math.sin(th) * Math.cos(inc) * a, lz = Math.sin(th) * Math.sin(inc) * a;
          setP(o, par.pos[0] + F.x[0] * lx + F.y[0] * ly + F.z[0] * lz, par.pos[1] + F.x[1] * lx + F.y[1] * ly + F.z[1] * lz, par.pos[2] + F.x[2] * lx + F.y[2] * ly + F.z[2] * lz);
        }
        else if (t === "iss") {
          const e = byId.earth.pos, r = 6791e3, O = (90 - 5 * DAYS) * RAD, i = 51.64 * RAD, u = 2 * Math.PI * (DAYS * 1440 / 92.9);
          const x = r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(i)), y = r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(i)), z = r * Math.sin(u) * Math.sin(i);
          const q = A.eq2ecl(x, y, z); setP(o, e[0] + q[0], e[1] + q[1], e[2] + q[2]);
        }
        else if (t === "l2") { const e = byId.earth.pos, l = Math.hypot(e[0], e[1], e[2]); setP(o, e[0] * (1 + 1.5e9 / l), e[1] * (1 + 1.5e9 / l), e[2] * (1 + 1.5e9 / l)); }
        else if (t === "bin") { const pr = byId[p[1]], l = Math.hypot(pr.pos[0], pr.pos[1], pr.pos[2]), d = [pr.pos[0] / l, pr.pos[1] / l, pr.pos[2] / l], off = A.binaryOffset(p[2], JD, d); setP(o, pr.pos[0] + off[0], pr.pos[1] + off[1], pr.pos[2] + off[2]); }
        else if (t === "exo") { const h = byId[p[1]].pos, e = exoBasis(o), a = p[2] * AU, th = (p[4] + 360 * DAYS / p[3]) * RAD, c = Math.cos(th) * a, sn = Math.sin(th) * a;
          setP(o, h[0] + e.u.x * c + e.w.x * sn, h[1] + e.u.y * c + e.w.y * sn, h[2] + e.u.z * c + e.w.z * sn); }
        else if (t === "at") { const q = byId[p[1]].pos; setP(o, q[0], q[1], q[2]); }
        else if (t === "mid") { const a = byId[p[1]].pos, b = byId[p[2]].pos, f = p[3]; setP(o, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); }
      }
    }
  }

  /* ---------- 天体ごとの向き ---------- */
  const NCP = A.NCP;
  const v3 = a => new T.Vector3(a[0], a[1], a[2]);
  function skyBasis(o) { // 地球から見た天球の東(E)・北(N)・視線(s)
    const l = Math.hypot(o.pos[0], o.pos[1], o.pos[2]), s = l > 0 ? new T.Vector3(o.pos[0] / l, o.pos[1] / l, o.pos[2] / l) : new T.Vector3(1, 0, 0);
    const E = new T.Vector3().crossVectors(v3(NCP), s).normalize(), N = new T.Vector3().crossVectors(s, E).normalize();
    return { s, E, N };
  }
  const tmpM = new T.Matrix4();
  function basisQuat(e1, e2, e3) { tmpM.makeBasis(e1, e2, e3); return new T.Quaternion().setFromRotationMatrix(tmpM); }
  function staticOrientation(o) {
    if (o._q) return o._q;
    const v = o.v || {}, b = skyBasis(o);
    let q;
    if (o.id === "milkyway") q = basisQuat(v3(A.GX), v3(A.GY), v3(A.GZ));
    else if (v.t === "galaxy" && v.incl !== undefined) {
      const pa = (v.pa || 0) * RAD, i = v.incl * RAD;
      const M = b.N.clone().multiplyScalar(Math.cos(pa)).add(b.E.clone().multiplyScalar(Math.sin(pa)));
      const Mn = b.N.clone().multiplyScalar(-Math.sin(pa)).add(b.E.clone().multiplyScalar(Math.cos(pa)));
      const n = b.s.clone().multiplyScalar(-Math.cos(i)).add(Mn.multiplyScalar(Math.sin(i))).normalize();
      const e2 = new T.Vector3().crossVectors(n, M).normalize(); q = basisQuat(M, e2, n);
    }
    else if (v.t === "galaxy" && (v.g === "elliptical" || v.g === "dwarf")) q = basisQuat(b.E, b.s.clone().negate(), b.N);
    else if (o.id === "vega") q = basisQuat(b.E.clone().negate(), b.N, b.s.clone().negate());
    else if (v.t === "star" || v.t === "sun") q = basisQuat(b.E, b.s.clone().negate(), b.N);
    else if (o.id === "geo") q = basisQuat(new T.Vector3(1, 0, 0), v3(A.eq2ecl(0, 1, 0)), v3(NCP));
    else if (o.id === "helio") { const nose = A.radecDir(17.4, -17); const z = v3(nose), x = new T.Vector3().crossVectors(new T.Vector3(0, 0, 1), z).normalize(), y = new T.Vector3().crossVectors(z, x); q = basisQuat(x, y, z); }
    else q = basisQuat(b.E.clone().negate(), b.N, b.s.clone().negate());
    return (o._q = q);
  }
  const mat4 = new T.Matrix4();
  function bodyQuat(o) {
    const v = o.v || {}, k = v.t === "sun" ? "sun" : o.id, r = A.ROT[k];
    if (r) { const m = A.bodyMatrix(r[0], r[1], r[2] + r[3] * DAYS); mat4.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1); return new T.Quaternion().setFromRotationMatrix(mat4); }
    const p = o.p;
    if (p[0] === "sat") { // 潮汐固定: x軸を親天体へ
      const par = byId[p[1]], x = new T.Vector3(par.pos[0] - o.pos[0], par.pos[1] - o.pos[1], par.pos[2] - o.pos[2]).normalize(), z0 = v3(eqFrame(p[1]).z);
      const y = new T.Vector3().crossVectors(z0, x).normalize(), z = new T.Vector3().crossVectors(x, y); return basisQuat(x, y, z);
    }
    const spinH = v.spinH || (v.t === "star" ? 400 : 30);
    const base = staticOrientation(o).clone();
    const w = (v.t === "star" ? TM.anim * 0.02 * (24 / Math.max(spinH, 6)) : (DAYS * 24 / spinH) * 2 * Math.PI) % (2 * Math.PI);
    return base.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), w));
  }

  /* ---------- 共有レイヤー ---------- */
  const sky = G.makeSky(); scene.add(sky.root);
  const starExclude = OBJ.filter(o => o.g === "star" && o.p[0] === "radec" && o.p[3] < 1300 * LY).map(o => { const q = A.radec(o.p[1], o.p[2], o.p[3] / LY); return [q[0], q[1], q[2], o.p[3] / LY]; });
  const near = G.makeNearStars(starExclude); scene.add(near.pts);
  let belts = null, web = null;
  const markers = G.makeMarkers(400); scene.add(markers.pts);

  /* 軌道線 */
  const ORBN = 700;
  function makeLine(color) {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(ORBN * 3), 3));
    const m = new T.LineBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
    const l = new T.Line(g, m); l.frustumCulled = false; l.renderOrder = 1; scene.add(l); return l;
  }
  const orbitObjs = OBJ.filter(o => ["planet", "kep", "moon", "sat", "exo"].includes(o.p[0]));
  orbitObjs.forEach(o => { o.line = makeLine(o.g === "planet" ? 0x7f9fe0 : o.g === "moon" ? 0x8fa8c0 : 0xb79a7a); o.line.visible = false; });

  /* ---------- カメラ ---------- */
  const cam = { target: [0, 0, 0], focus: byId.earth, dist: C.LEVELS[0].d, az: 0, el: 0.32, vaz: 0, vel: 0, free: false, eye: [0, 0, 0] };
  const moveKeys = new Set();
  const qGal = basisQuat(v3(A.GX), v3(A.GY), v3(A.GZ)), qId = new T.Quaternion();
  const frameQ = new T.Quaternion();
  const camW = [0, 0, 0], camDir = new T.Vector3(), upV = new T.Vector3();
  let fly = null, angAnim = null, DEF_AZ = 0;
  function resetAngle() {
    if (GV.on) { const a = gvLookDefault(); angAnim = { az0: GV.az, el0: GV.alt, az1: a.az, el1: a.el, t0: performance.now(), dur: 700 }; return; }
    fly = null; cam.vaz = cam.vel = 0;
    let a = cam.focus ? niceAngles(cam.focus, cam.dist) : null;
    if (!a) { let b = 0, bd = 1e9; C.LEVELS.forEach((l, i) => { const d = Math.abs(Math.log(l.d / cam.dist)); if (d < bd) { bd = d; b = i; } });
      const lv = C.LEVELS[b]; a = { az: lv.f === "milkyway" && lv.el ? Math.PI : DEF_AZ, el: lv.el !== undefined ? lv.el : 0.35 }; }
    angAnim = { az0: cam.az, el0: cam.el, az1: a.az, el1: a.el, t0: performance.now(), dur: matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 700 };
  }
  function frameBlend(d) { const l = Math.log10(d / LY), t = Math.min(1, Math.max(0, (l - Math.log10(300)) / (Math.log10(20000) - Math.log10(300)))); return t * t * (3 - 2 * t); }
  function updateCamera(now) {
    if (fly) {
      const f = fly, endT = f.o ? f.o.pos : f.toT;
      const sep = Math.hypot(endT[0] - f.t[0], endT[1] - f.t[1], endT[2] - f.t[2]);
      const mid = Math.max(f.d, f.toD, sep * 1.6), a = Math.log(mid / f.d), b = sep > 0 ? 1.2 : 0, c = Math.log(mid / f.toD), tot = a + b + c;
      let t = Math.min(1, (now - f.t0) / f.dur); t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const u = t * tot;
      if (u < a) { cam.dist = f.d * Math.exp(u); cam.target = f.t.slice(); }
      else if (u < a + b) { let q = (u - a) / b; q = q * q * (3 - 2 * q); cam.dist = mid; cam.target = [f.t[0] + (endT[0] - f.t[0]) * q, f.t[1] + (endT[1] - f.t[1]) * q, f.t[2] + (endT[2] - f.t[2]) * q]; }
      else { cam.dist = mid * Math.exp(-(u - a - b)); cam.target = endT.slice(); }
      if (f.el !== undefined) cam.el = f.el0 + (f.el - f.el0) * t;
      if (f.az !== undefined) cam.az = f.az0 + A.wrapPi(f.az - f.az0) * t;
      if ((now - f.t0) >= f.dur) { fly = null; cam.dist = f.toD; }
    } else if (cam.focus) cam.target = cam.focus.pos.slice();
    if (angAnim && !fly) { let t = Math.max(0, Math.min(1, (now - angAnim.t0) / angAnim.dur)); t = t * t * (3 - 2 * t);
      cam.az = angAnim.az0 + A.wrapPi(angAnim.az1 - angAnim.az0) * t; cam.el = angAnim.el0 + (angAnim.el1 - angAnim.el0) * t; if (t >= 1) angAnim = null; }
    if (!drag.active) { cam.az += cam.vaz; cam.el += cam.vel; cam.vaz *= 0.92; cam.vel *= 0.92; }
    cam.el = Math.max(-1.55, Math.min(1.55, cam.el));
    if (cam.focus && !fly) cam.dist = Math.max(cam.dist, minDist(cam.focus));
    cam.dist = Math.min(Math.max(cam.dist, 0.5), 3e11 * LY);
    frameQ.copy(qId).slerp(qGal, frameBlend(cam.dist));
    camDir.set(Math.cos(cam.el) * Math.cos(cam.az), Math.cos(cam.el) * Math.sin(cam.az), Math.sin(cam.el)).applyQuaternion(frameQ);
    upV.set(0, 0, 1).applyQuaternion(frameQ);
    if (cam.free) { // 自由視点: カメラの位置が基準。注視点はカメラの前方に置く
      cam.target = [cam.eye[0] - camDir.x * cam.dist, cam.eye[1] - camDir.y * cam.dist, cam.eye[2] - camDir.z * cam.dist];
    }
    camW[0] = cam.target[0] + camDir.x * cam.dist; camW[1] = cam.target[1] + camDir.y * cam.dist; camW[2] = cam.target[2] + camDir.z * cam.dist;
    camera.position.set(0, 0, 0); camera.up.copy(upV); camera.lookAt(-camDir.x, -camDir.y, -camDir.z); camera.updateMatrixWorld(true);
  }
  /* 自由視点 */
  function setFree(on) {
    if (on === cam.free) return;
    if (on) endTour();
    if (on) { cam.eye = camW.slice(); cam.focus = null; fly = null; angAnim = null; }
    else moveKeys.clear();
    cam.free = on;
    $("free-btn").setAttribute("aria-pressed", String(on)); $("movepad").hidden = !on;
    lastHud = 0;
  }
  function freeMove(dt) {
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const v = new T.Vector3();
    if (moveKeys.has("fwd")) v.add(fwd); if (moveKeys.has("back")) v.sub(fwd);
    if (moveKeys.has("right")) v.add(right); if (moveKeys.has("left")) v.sub(right);
    if (moveKeys.has("up")) v.add(up); if (moveKeys.has("down")) v.sub(up);
    if (v.lengthSq() === 0) return;
    const sp = cam.dist * 0.9 * (moveKeys.has("fast") ? 5 : 1) * dt;
    v.normalize().multiplyScalar(sp);
    cam.eye[0] += v.x; cam.eye[1] += v.y; cam.eye[2] += v.z;
  }
  function minDist(o) {
    const v = o.v || {};
    if (v.t === "planet") return o.R * Math.max(1.12, (v.atm ? v.atm.h : 1) + 0.06);
    if (v.t === "sun" || v.t === "star") return o.R * 1.5;
    if (v.t === "bh") return o.R * 5;
    if (["galaxy", "nebula", "cluster", "gcluster"].includes(v.t)) return o.R * 0.03;
    if (v.t === "craft") return 2e4;
    return Math.max(o.R * 0.05, 100);
  }
  function viewDist(o) {
    const v = o.v || {};
    if (o.id === "earth") return o.R * 3.6;
    if (v.t === "planet") return o.R * (v.ring === "saturn" ? 6.5 : 3.4);
    if (v.t === "sun") return o.R * 5;
    if (v.t === "star") return o.R * (v.comp ? 9 : (v.homunculus ? 1.5e5 : 4.5));
    if (v.t === "xbin") return o.R * 6;
    if (v.t === "bh") return o.R * 60;
    if (v.t === "quasar") return o.R * 260;
    if (v.t === "galaxy") return o.R * (o.id === "milkyway" ? 3.6 : 2.8);
    if (o.id === "eagle") return o.R * 0.42;
    if (["nebula", "cluster"].includes(v.t)) return o.R * 2.6;
    if (v.t === "gcluster") return o.R * 2.6;
    if (["shell", "helio", "cmb", "horizon"].includes(v.t)) return o.R * 3.2;
    if (v.t === "belt") return o.R * 2.4;
    if (v.t === "orbitring") return o.R * 3;
    if (v.t === "craft") return o.p[0] === "iss" ? 2.2e7 : (o.p[0] === "l2" ? 4e9 : 60 * AU);
    if (v.t === "far") return 3e9 * LY;
    if (o.id === "trojans") return 14 * AU;
    if (o.id === "web") return 5e9 * LY;
    if (o.id === "darkages") return 1.3e11 * LY;
    if (o.id === "ga") return 9e8 * LY;
    return o.R * 3;
  }
  /* 天体ごとの見やすい視点の角度(地球から見た向き・昼側など) */
  function niceAngles(o, dd) {
    let el, az;
    if (o.id === "milkyway") return { az: Math.PI, el: 0.9 };
    if (o.p[0] === "radec" && ["star", "nebula", "galaxy", "exotic", "structure"].includes(o.g) && !o.v.void) {
      const e = byId.earth.pos, dv = new T.Vector3(e[0] - o.pos[0], e[1] - o.pos[1], e[2] - o.pos[2]).normalize();
      dv.applyQuaternion(new T.Quaternion().copy(qId).slerp(qGal, frameBlend(dd)).invert());
      az = Math.atan2(dv.y, dv.x) + 0.12; el = Math.asin(Math.max(-1, Math.min(1, dv.z))) + 0.06;
    }
    else if (["planet", "moon", "dwarf", "exoplanet"].includes(o.g) && o.v.t === "planet") {
      const lp = o.p[0] === "exo" ? byId[o.p[1]].pos : [0, 0, 0], l = Math.hypot(o.pos[0] - lp[0], o.pos[1] - lp[1], o.pos[2] - lp[2]) || 1, sd = new T.Vector3((lp[0] - o.pos[0]) / l, (lp[1] - o.pos[1]) / l, (lp[2] - o.pos[2]) / l);
      let dv;
      if (o.id === "earth") dv = sd.clone().applyAxisAngle(new T.Vector3(0, 0, 1), -0.6);
      else { const vp = (o.parent ? byId[o.parent] : byId.earth).pos, tv = new T.Vector3(vp[0] - o.pos[0], vp[1] - o.pos[1], vp[2] - o.pos[2]).normalize(); dv = sd.multiplyScalar(0.6).add(tv.multiplyScalar(0.4)); }
      dv.z += 0.3; dv.normalize();
      dv.applyQuaternion(new T.Quaternion().copy(qId).slerp(qGal, frameBlend(dd)).invert());
      az = Math.atan2(dv.y, dv.x); el = Math.asin(Math.max(-1, Math.min(1, dv.z)));
    }
    return el === undefined ? null : { az, el };
  }
  function flyTo(o, d, toT, el, azSet) {
    if (TOUR.on && !TOUR.internal) endTour();
    if (SND) SND.event("fly", { out: (d || viewDist(o)) > cam.dist });
    setFree(false); setCompare(false); setGround(false);
    const dd = d || viewDist(o);
    const sep = o ? Math.hypot(o.pos[0] - cam.target[0], o.pos[1] - cam.target[1], o.pos[2] - cam.target[2]) : 0;
    const mid = Math.max(cam.dist, dd, sep * 1.6), tot = Math.log(mid / cam.dist) + (sep > 0 ? 1.2 : 0) + Math.log(mid / dd);
    let az = azSet; if (el === undefined && o) { const na = niceAngles(o, dd); if (na) { az = na.az; el = na.el; } }
    fly = { o, toT, t: cam.target.slice(), d: cam.dist, toD: dd, t0: performance.now(), dur: matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : Math.min(7000, Math.max(900, 450 + 260 * tot)), el, el0: cam.el, az, az0: cam.az };
    cam.focus = o || null; cam.vaz = cam.vel = 0;
  }

  /* ---------- 天体の色(マーカー用) ---------- */
  const PCOL = { mercury: [.7, .66, .62], venus: [1, .9, .7], earth: [.45, .65, 1], moon: [.8, .8, .78], mars: [1, .55, .35], jupiter: [.95, .82, .65], saturn: [.95, .88, .65], uranus: [.65, .9, .95], neptune: [.45, .6, 1], pluto: [.9, .75, .6] };
  function markerStyle(o) {
    if (o._ms) return o._ms;
    const v = o.v || {};
    let c = [0.8, 0.85, 1], kind = 3, size = 6;
    if (v.t === "star") { c = A.tempColor(v.T); kind = 0; size = 9 + Math.min(10, Math.log10(1 + (o.R / A.RSUN)) * 4); }
    else if (v.t === "sun") { c = [1, 0.92, 0.8]; kind = 0; size = 16; }
    else if (v.t === "planet") { c = PCOL[o.id] || [0.8, 0.78, 0.75]; size = o.g === "planet" ? 7 : 5; }
    else if (v.t === "craft") { c = [1, 0.8, 0.45]; kind = 2; size = 11; }
    else if (v.t === "galaxy") { c = [1, 0.88, 0.75]; kind = 1; size = 12; }
    else if (v.t === "gcluster") { c = [1, 0.85, 0.7]; kind = 1; size = 14; }
    else if (v.t === "nebula") { c = [1, 0.55, 0.7]; kind = 1; size = 11; }
    else if (v.t === "cluster") { c = [0.75, 0.85, 1]; kind = 1; size = 11; }
    else if (v.t === "bh" || v.t === "xbin") { c = [0.7, 0.8, 1]; kind = 0; size = 11; }
    else if (v.t === "quasar") { c = [0.75, 0.85, 1]; kind = 0; size = 12; }
    else if (v.t === "far") { c = v.c || [1, 0.85, 0.7]; kind = 0; size = 10; }
    else if (v.t === "none") { c = [1, 0.75, 0.6]; kind = 1; size = 12; }
    return (o._ms = { c, kind, size });
  }
  const REGION = { belt: ["plane", "sun", 2.75 * AU], kuiper: ["plane", "sun", 44 * AU], oort: ["sphere", "sun", 3e4 * AU], helio: ["sphere", "sun", 120 * AU], geo: ["plane", "earth", 42164e3], darkages: ["sphere", "sun", 41 * A.GLY], cmb: ["sphere", "sun", 45.7 * A.GLY], horizon: ["sphere", "sun", 46.5 * A.GLY], localgroup: ["sphere"], virgosc: ["sphere"], laniakea: ["sphere"], bootes: ["sphere"] };

  /* ---------- 1フレームの描画 ---------- */
  const fr = { cam: new T.Vector3(), camQ: new T.Quaternion(), sun: new T.Vector3(), days: 0, anim: 0, myr: 0, px: 800, alpha: 1, maxPx: 48 };
  const vtmp = new T.Vector3();
  let screenItems = [], hoverObj = null, sel = null, lastT = performance.now(), createBudget = 0;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function project(x, y, z) { vtmp.set(x, y, z).project(camera); return vtmp.z > 1 || vtmp.z < -1 ? null : [(vtmp.x * 0.5 + 0.5) * W, (-vtmp.y * 0.5 + 0.5) * H]; }
  function inFront(x, y, z) { vtmp.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); return vtmp.z < 0; }

  /* 深宇宙天体の実写真: 地球の方向から眺めたとき(視線が地球→天体の向きから約20°以内)だけ、3Dモデルと入れ替える。
     写真は空に写った見た目そのものなので、天体の位置に「地球を向いた板」として、空での向き・大きさどおりに置く */
  const PHOTOS = window.PHOTOS || {}, photoInst = {}, pv = new T.Vector3();
  function photoHW(o, ph, dE) { return ph.ring ? ph.ring * o.R / ph.rf / 2 : ph.w * RAD / 2 * dE; }
  function earthView(o) { // 地球の方向から、写真がちょうど画面に収まる距離で眺める
    const ph = PHOTOS[o.id], dE = Math.hypot(o.pos[0], o.pos[1], o.pos[2]); if (!ph || !dE) return;
    const hw = photoHW(o, ph, dE), dist = Math.max(hw * ph.asp, hw / camera.aspect) / Math.tan(camera.fov * RAD / 2) * 1.12;
    const fq = new T.Quaternion().copy(qId).slerp(qGal, frameBlend(dist)).invert();
    const d = new T.Vector3(-o.pos[0], -o.pos[1], -o.pos[2]).normalize().applyQuaternion(fq);
    flyTo(o, dist, undefined, Math.asin(Math.max(-1, Math.min(1, d.z))), Math.atan2(d.y, d.x));
  }
  function photoFrame(o, ph, sx, sy, sz, L, D) {
    const dE = Math.hypot(o.pos[0], o.pos[1], o.pos[2]); if (dE <= 0) return 0;
    const cosA = -((camW[0] - o.pos[0]) * o.pos[0] + (camW[1] - o.pos[1]) * o.pos[1] + (camW[2] - o.pos[2]) * o.pos[2]) / (L * dE);
    const b = skyBasis(o), Wv = b.E.clone().negate();
    const hw = photoHW(o, ph, dE); let off = null; // hw: 写真の横幅の半分(m)
    if (!ph.ring && ph.ra !== undefined) {
      const c = v3(A.radecDir(ph.ra, ph.dec)); off = c.multiplyScalar(dE / Math.max(0.5, c.dot(b.s))).sub(b.s.clone().multiplyScalar(dE)); // 写真の中心のずれ
    }
    let w = smooth(Math.cos(24 * RAD), Math.cos(9 * RAD), cosA) * smooth(0.45 * hw, 1.4 * hw, L) * smooth(2, 10, hw / L * pxPerRad);
    if (w <= 0.003) return 0;
    let P = photoInst[o.id];
    if (!P) { P = photoInst[o.id] = G.makePhoto(ph); scene.add(P.mesh); }
    if (!P.ready) return 0;
    const th = ph.rot * RAD, U = b.N.clone().multiplyScalar(Math.cos(th)).add(Wv.clone().multiplyScalar(Math.sin(th))), Rt = Wv.clone().multiplyScalar(Math.cos(th)).sub(b.N.clone().multiplyScalar(Math.sin(th)));
    const m = P.mesh; m.quaternion.copy(basisQuat(Rt, U, b.s.clone().negate()));
    m.position.set(sx, sy, sz); if (off) m.position.add(pv.copy(off).divideScalar(D));
    m.scale.set(hw / D, hw * ph.asp / D, 1); m.visible = true; P.u.uAl.value = w * (ph.gain || 1);
    return w;
  }

  function ensureInst(o) {
    if (o.inst !== undefined) return o.inst;
    if (createBudget <= 0) return null;
    createBudget--;
    try { o.inst = G.makeBody(o, Q); } catch (e) { console.error(o.id, e); o.inst = null; }
    if (o.inst) { o.inst.root.visible = false; scene.add(o.inst.root); if (o.inst.normal && o.v.t === "bh") { const b = skyBasis(o);
      const tilt = o.id === "sgra" ? 0.55 : 0.3; o.inst.normal.copy(b.s).negate().multiplyScalar(Math.cos(tilt)).add(b.N.clone().multiplyScalar(Math.sin(tilt))).normalize(); } }
    return o.inst;
  }

  function frame(now, once) {
    const dtRaw = now - lastT, dt = Math.min(0.1, dtRaw / 1000); lastT = now;
    if (!once) { ftAvg = ftAvg * 0.94 + Math.min(dtRaw, 200) * 0.06; if (--rsCool < 0) {
      if (ftAvg > 38 && RS > 0.6) { RS = Math.max(0.6, RS * 0.85); rsCool = 45; renderer.setPixelRatio(RS); resize(); }
      else if (ftAvg < 19 && RS < DPR) { RS = Math.min(DPR, RS * 1.12); rsCool = 90; renderer.setPixelRatio(RS); resize(); } } }
    if (!TM.paused) TM.ms += dt * 1000 * SPEEDS[TM.si][0] * TM.dir;
    TM.anim += dt; if (OPT.gal) TM.myr += dt;
    createBudget = 2;
    computePositions();
    if (SND) SND.update({ x: Math.log10(Math.max(1, cam.dist)), mode: GV.on ? "ground" : CMP.on ? "cmp" : "map", night: GV.night, day: smooth(-0.1, 0.15, GV.sh) });
    if (CMP.on) { cmpFrame(dt); if (!once) requestAnimationFrame(frame); return; }
    if (cam.free && moveKeys.size) freeMove(dt);
    if (GV.on) groundCamera(); else updateCamera(now);
    if (TOUR.on) tourUpdate(now);
    const D = cam.dist;
    fr.days = DAYS; fr.anim = TM.anim; fr.myr = TM.myr; fr.px = pxPerRad; fr.camQ.copy(camera.quaternion);
    const sunP = byId.sun.pos; fr.sun.set((sunP[0] - camW[0]) / D, (sunP[1] - camW[1]) / D, (sunP[2] - camW[2]) / D);

    /* 背景・近傍の恒星 */
    const Dly = D / LY;
    sky.root.visible = OPT.sky;
    sky.setFade(OPT.sky ? 1 - smooth(0.3, 4, Dly) : 0);
    const bandFade = 1 - smooth(60, 600, Dly);
    sky.root.children[0].visible = OPT.sky && bandFade > 0.01; sky.root.children[0].material.uniforms.uFade.value = bandFade;
    sky.root.children[1].visible = OPT.sky && Dly < 4;
    near.pts.visible = Dly < 3000;
    near.u.uCam.value.set(camW[0] / LY, camW[1] / LY, camW[2] / LY); near.u.uSc.value = LY / D;
    near.u.uLim.value = Math.min(11.5, 6.5 + 2.4 * Math.log10(Math.max(1, Dly)));
    near.u.uFade.value = (1 - smooth(500, 2600, Dly)) * (OPT.sky || Dly > 4 ? 1 : 0.0);
    if (Dly < 4) near.u.uFade.value *= smooth(0.3, 4, Dly);
    if (GV.on) { sky.setFade(OPT.sky ? GV.night : 0); const bf = OPT.sky ? 1 - smooth(-0.31, -0.12, GV.sh) : 0; sky.root.children[0].visible = bf > 0.01; sky.root.children[0].material.uniforms.uFade.value = bf; sky.root.children[1].visible = OPT.sky && GV.night > 0.01; near.pts.visible = false; }

    /* 小惑星帯など */
    const Dau = D / AU;
    const beltA = smooth(0.02, 0.3, Dau) * (1 - smooth(1500, 9000, Dau));
    if (beltA > 0 && !belts) { belts = G.makeBelts(Q); scene.add(belts.pts); scene.add(belts.oort); }
    if (belts) {
      belts.pts.visible = beltA > 0.01; belts.u.uDays.value = DAYS; belts.u.uScale.value = AU / D; belts.u.uOff.value.copy(fr.sun); belts.u.uAlpha.value = beltA;
      const oa = smooth(150, 1500, Dau) * (1 - smooth(40 * 63241, 300 * 63241, Dau));
      belts.oort.visible = oa > 0.01; belts.oort.position.copy(fr.sun); belts.oort.scale.setScalar(AU / D); belts.ou.uAlpha.value = oa * 0.8;
    }
    /* 宇宙の大規模構造 */
    const webA = smooth(4e7, 4e8, Dly);
    if (webA > 0 && !web) { const anchors = OBJ.filter(o => o.g === "structure" && o.p[0] === "radec" && o.p[3] < 2e9 * LY && o.id !== "bootes").map(o => { const q = A.radec(o.p[1], o.p[2], o.p[3] / A.GLY); return q; }); web = G.makeWeb(Q, anchors); scene.add(web.pts); }
    if (web) { web.pts.visible = webA > 0.01; web.pts.position.set(-camW[0] / D, -camW[1] / D, -camW[2] / D); web.pts.scale.setScalar(A.GLY / D); Object.assign(web.u.uS, { value: A.GLY / D }); web.u.uPx.value = pxPerRad; web.u.uAlpha.value = webA; web.u.uMax.value = 24; }

    /* 天体 */
    markers.reset(); screenItems = [];
    for (const k in photoInst) photoInst[k].mesh.visible = false;
    const labels = [];
    const minWH = Math.min(W, H);
    const gv = GV.on;
    for (const o of OBJ) {
      if (o._pre) { if (o.inst) o.inst.root.visible = false; continue; } // 打ち上げ前の探査機
      if (gv && (!GV_IDS.has(o.id) || gvAltAz(o.pos)[1] < -0.004)) { if (o.inst) o.inst.root.visible = false; continue; }
      if (o.inst && o.inst.root.userData.addv !== gv && o.id === "moon") { // 昼の空では月の暗い側が空に溶けこむよう加算合成にする
        o.inst.root.userData.addv = gv; o.inst.root.traverse(m => { if (m.material) { m.material.transparent = gv; m.material.blending = gv ? T.AdditiveBlending : T.NormalBlending; m.material.needsUpdate = true; } }); }
      const rx = o.pos[0] - camW[0], ry = o.pos[1] - camW[1], rz = o.pos[2] - camW[2], L = Math.hypot(rx, ry, rz) || 1e-9;
      const sx = rx / D, sy = ry / D, sz = rz / D, v = o.v || {};
      const pr = (o.R || 0) / L * pxPerRad;
      o.L = L; o.pr = pr;
      let mesh = false, alpha = 1;
      const t = v.t;
      if (t === "planet") mesh = pr > 0.9;
      else if (t === "sun" || t === "star") mesh = (o.ext ? o.ext / L * pxPerRad > 2 : pr > 0.35) && L / D < 1e7;
      else if (t === "bh") mesh = pr * 16 > 3;
      else if (t === "xbin") mesh = pr > 0.5;
      else if (t === "quasar") mesh = pr * 60 > 3;
      else if (["galaxy", "nebula", "cluster", "gcluster"].includes(t)) { mesh = pr > 2.5 && L / D < 1e7; if (o.id === "milkyway") { alpha = smooth(300 * LY, 4000 * LY, D); mesh = mesh && alpha > 0.01; } }
      else if (["shell", "helio"].includes(t)) { mesh = pr > 30 && L > o.R * 1.02 && L / D < 1e7; alpha = smooth(30, 120, pr) * (1 - smooth(minWH * 1.2, minWH * 4, pr)); }
      else if (t === "cmb" || t === "horizon") { mesh = L / D < 1e7 && D > 5e9 * LY; alpha = smooth(5e9 * LY, 2.5e10 * LY, D); }
      else if (t === "orbitring") mesh = pr > 20 && pr < minWH * 6;
      const pw = PHOTOS[o.id] && G.texOK && !gv && L / D < 1e7 ? photoFrame(o, PHOTOS[o.id], sx, sy, sz, L, D) : 0;
      if (pw > 0) { alpha *= 1 - pw; if (pw > 0.985) mesh = false; } // 写真が見えている間は3Dモデルを薄くする
      let inst = null;
      if (mesh) { inst = ensureInst(o); if (!inst) mesh = false; }
      if (o.inst) o.inst.root.visible = mesh;
      if (mesh) {
        const r = inst.root; r.position.set(sx, sy, sz); r.scale.setScalar(o.R / D);
        if (t === "planet" || t === "sun" || (t === "star" && true)) r.quaternion.copy(bodyQuat(o)); else r.quaternion.copy(staticOrientation(o));
        fr.alpha = alpha; fr.maxPx = o.id === "milkyway" ? 40 : 48;
        if (o.p[0] === "exo") { const hp = byId[o.p[1]].pos; fr.sun.set((hp[0] - camW[0]) / D, (hp[1] - camW[1]) / D, (hp[2] - camW[2]) / D); }
        inst.update(fr); fr.alpha = 1;
        if (o.p[0] === "exo") fr.sun.set((sunP[0] - camW[0]) / D, (sunP[1] - camW[1]) / D, (sunP[2] - camW[2]) / D);
      }
      /* マーカーとラベル */
      if (REGION[o.id]) {
        const rg = REGION[o.id], ctr = rg[1] ? byId[rg[1]].pos : o.pos, rad = rg[2] || o.R;
        const cx = ctr[0] - camW[0], cy = ctr[1] - camW[1], cz = ctr[2] - camW[2], Lc = Math.hypot(cx, cy, cz), rpx = rad / Lc * pxPerRad;
        if (rpx > 40 && rpx < minWH * 2.2 && Lc > rad) {
          let pt = null;
          if (rg[0] === "plane") { const a = 0.6; pt = project((cx + Math.cos(a) * rad) / D, (cy + Math.sin(a) * rad) / D, cz / D); if (pt && !inFront((cx + Math.cos(a) * rad) / D, (cy + Math.sin(a) * rad) / D, cz / D)) pt = null; }
          else { const c = project(cx / D, cy / D, cz / D); if (c && inFront(cx / D, cy / D, cz / D)) pt = [c[0], c[1] - rpx * 0.98]; }
          if (pt) labels.push({ o, x: pt[0], y: pt[1], center: true, pri: o.pr + 1e6 * (o.pr || 1), region: true, key: (o.pr || 1) * 100 + 50 });
        }
        if (t !== "shell" && t !== "helio") continue;
      }
      if (o.id === "trojans") {
        const j = byId.jupiter.pos, ang = Math.atan2(j[1], j[0]) + Math.PI / 3, rj = Math.hypot(j[0], j[1]);
        const wx = Math.cos(ang) * rj - camW[0], wy = Math.sin(ang) * rj - camW[1], wz = -camW[2], Lt = Math.hypot(wx, wy, wz);
        if (Lt < o.vr && 5.2 * AU / Lt * pxPerRad > 60 && inFront(wx / D, wy / D, wz / D)) { const pt = project(wx / D, wy / D, wz / D); if (pt) labels.push({ o, x: pt[0] + 8, y: pt[1], key: 250 }); }
        continue;
      }
      if (o.id === "web" || o.id === "darkages") continue;
      if (t === "shell" || t === "helio" || t === "cmb" || t === "horizon" || t === "belt") continue;
      const cl0 = Math.min(1, 1e6 / (Math.hypot(sx, sy, sz) || 1)); // 遠すぎる点は向きだけ使って投影する
      const front = inFront(sx * cl0, sy * cl0, sz * cl0);
      if (!front) continue;
      const pt = project(sx * cl0, sy * cl0, sz * cl0); if (!pt) continue;
      let showMarker = gv ? (!mesh && t !== "star") || (o.id === "moon" && pr < 5) : !mesh && L < (o.vr || Infinity) && (D > L * 2e-4 || o === sel || o.id === "sun" || o === cam.focus);
      let ma = showMarker ? (gv ? Math.max(GV.night, o.id === "venus" || o.id === "jupiter" || o.id === "moon" ? 0.5 : 0) : smooth(o.vr, o.vr * 0.35, L)) : 0;
      if (o.id === "milkyway" && !mesh) { ma = smooth(2e5 * LY, 1e6 * LY, D); showMarker = ma > 0.01; }
      if (mesh && t === "galaxy" && o.id !== "milkyway") { const k = smooth(2.5, 8, pr); if (k < 1) { showMarker = true; ma = 1 - k; } }
      if (o.parent && !mesh) { const par = byId[o.parent]; if (par.pr > 1.5 && L > par.L && Math.hypot(pt[0] - (par._sx || -9999), pt[1] - (par._sy || -9999)) < par.pr) ma = 0; }
      if (mesh && (t === "star" || t === "sun") && pr < 0.6) { showMarker = true; ma = Math.max(ma, 1 - pr / 0.6); }
      o._sx = pt[0]; o._sy = pt[1];
      if (showMarker && ma > 0.01) {
        const ms = markerStyle(o), sel2 = o === sel ? 1.25 : 1;
        const dx = sx, dy = sy, dz = sz, dl = Math.hypot(dx, dy, dz), cl = Math.min(dl, 5e7) / dl;
        // 広がった天体(銀河・星雲・星団など)は、見かけの大きさに合わせて目印も小さくする
        const msz = ms.kind === 1 ? Math.max(2.5, Math.min(ms.size, pr * 2.4)) : ms.size;
        markers.add(dx * cl, dy * cl, dz * cl, ms.c, msz * DPR * sel2, ms.kind === 1 ? ma * (0.7 + 0.3 * Math.min(1, msz / ms.size)) : ma, ms.kind);
        screenItems.push({ o, x: pt[0], y: pt[1], r: 10 });
      }
      if (mesh || (showMarker && ma > 0.15) || (gv && GV.night > 0.35)) {
        const prr = mesh ? Math.max(pr * (inst && inst.glowR ? Math.min(inst.glowR, 1.4) : 1), 3) : 5;
        if (mesh) screenItems.push({ o, x: pt[0], y: pt[1], r: Math.max(prr, 8) });
        if (!(mesh && pr > minWH * 0.42) && (gv || D > L * 1e-3 || o === sel || o === cam.focus || o.id === "sun")) labels.push({ o, x: pt[0] + prr + 7, y: pt[1], lx: pt[0] - prr - 7, key: (o.pr || 1) * 100 + Math.min(40, Math.log10(1 + pr) * 10) + (o === sel ? 1e4 : 0) + (o === cam.focus ? 5e3 : 0) });
      }
    }
    markers.commit();
    if (OPT.labels && !gv) { const kind = byId.earth.L > byId.earth.vr; drawHome(kind); } else homeMark = null;
    if (gv) orbitObjs.forEach(o => o.line.visible = false); else updateOrbits(D);
    updateTraj(D); updateHZ(D, labels);
    sel && (sel._L = sel.L);
    post.render(scene, camera);
    drawLabels(labels);
    if (gv) drawCompass();
    hud();
    if (!once) requestAnimationFrame(frame);
  }

  /* 軌道線 */
  function updateOrbits(D) {
    for (const o of orbitObjs) {
      const l = o.line; let vis = false;
      if (OPT.orbits) {
        const exo = o.p[0] === "exo", ob = o.p[0] === "sat" || exo ? null : ORB[o.id];
        const par = o.p[0] === "sat" || o.p[0] === "moon" || exo ? byId[o.p[0] === "moon" ? "earth" : o.p[1]] : byId.sun;
        const a = ob ? ob.a : o.p[2] * (exo ? AU : 1e3);
        const cx = par.pos[0] - camW[0], cy = par.pos[1] - camW[1], cz = par.pos[2] - camW[2], Lc = Math.hypot(cx, cy, cz);
        const apx = a / Lc * pxPerRad;
        if (apx > 22 && Lc < a * 600 && D > a * (o.g === "planet" ? 0.012 : 0.004) && (o.g === "planet" || o.g === "moon" ? true : apx > 40)) {
          vis = true;
          const arr = l.geometry.attributes.position.array;
          if (exo) {
            const e = exoBasis(o), th0 = (o.p[4] + 360 * DAYS / o.p[3]) * RAD;
            for (let i = 0; i < ORBN; i++) { const u = i / (ORBN - 1) * 2 - 1, th = th0 + Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 2.2), c = Math.cos(th) * a, sn = Math.sin(th) * a;
              arr[i * 3] = (cx + e.u.x * c + e.w.x * sn) / D; arr[i * 3 + 1] = (cy + e.u.y * c + e.w.y * sn) / D; arr[i * 3 + 2] = (cz + e.u.z * c + e.w.z * sn) / D; }
          } else if (ob) {
            for (let i = 0; i < ORBN; i++) { const u = i / (ORBN - 1) * 2 - 1, E = ob.E + Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 2.2); const q = A.orbitPoint(ob, E);
              arr[i * 3] = (cx + q[0]) / D; arr[i * 3 + 1] = (cy + q[1]) / D; arr[i * 3 + 2] = (cz + q[2]) / D; }
          } else {
            const F = eqFrame(o.p[1]), th0 = (o.p[5] + 360 * DAYS / o.p[3]) * RAD, inc = o.p[4] * RAD;
            for (let i = 0; i < ORBN; i++) { const u = i / (ORBN - 1) * 2 - 1, th = th0 + Math.PI * Math.sign(u) * Math.pow(Math.abs(u), 2.2);
              const lx = Math.cos(th) * a, ly = Math.sin(th) * Math.cos(inc) * a, lz = Math.sin(th) * Math.sin(inc) * a;
              arr[i * 3] = (cx + F.x[0] * lx + F.y[0] * ly + F.z[0] * lz) / D; arr[i * 3 + 1] = (cy + F.x[1] * lx + F.y[1] * ly + F.z[1] * lz) / D; arr[i * 3 + 2] = (cz + F.x[2] * lx + F.y[2] * ly + F.z[2] * lz) / D; }
          }
          l.geometry.attributes.position.needsUpdate = true;
          const fade = smooth(22, 70, apx) * (1 - smooth(a * 150, a * 600, Lc)) * smooth(a * (o.g === "planet" ? 0.012 : 0.004), a * 0.03, D);
          l.material.opacity = (o === sel ? 0.85 : (o.g === "planet" ? 0.42 : 0.3)) * fade;
          l.material.color.setHex(o === sel ? 0xe9c98f : (o.g === "planet" ? 0x7f9fe0 : o.g === "moon" ? 0x8fa8c0 : 0xb79a7a));
        }
      }
      l.visible = vis;
    }
  }

  /* 現在地の目印 */
  let homeMark = null;
  function drawHome(far) { homeMark = null; if (!far) return;
    const e = byId.earth, sx = (e.pos[0] - camW[0]) / cam.dist, sy = (e.pos[1] - camW[1]) / cam.dist, sz = (e.pos[2] - camW[2]) / cam.dist;
    if (!inFront(sx, sy, sz)) return; const p = project(sx, sy, sz); if (!p) return;
    const D = cam.dist / LY; homeMark = { x: p[0], y: p[1], t: D < 1e6 ? "太陽系(現在地)" : D < 5e9 ? "天の川銀河(現在地)" : "現在地" };
  }

  /* ラベル描画(重なりは優先度の高いものを残す) */
  const placed = [];
  function drawLabels(labels) {
    octx.clearRect(0, 0, W, H); placed.length = 0;
    const fsz = W < 600 ? 11.5 : 12.5;
    octx.font = `500 ${fsz}px "Jost", "M PLUS 2", "Hiragino Sans", "Yu Gothic UI", sans-serif`; octx.textBaseline = "middle";
    if (sel && sel._sx !== undefined && sel.vis !== -1) {
      const s = screenItems.find(i => i.o === sel);
      if (s) { const r = Math.max(s.r, 9) + 6; octx.strokeStyle = "rgba(240,201,135,.9)"; octx.lineWidth = 1.2; octx.setLineDash([3, 4]); octx.beginPath(); octx.arc(s.x, s.y, r, 0, Math.PI * 2); octx.stroke(); octx.setLineDash([]); }
    }
    if (homeMark) {
      const { x, y } = homeMark; octx.strokeStyle = "#f0c987"; octx.lineWidth = 1.3; octx.beginPath(); octx.arc(x, y, 6, 0, Math.PI * 2);
      for (const [a, b, c, d] of [[-13, 0, -4, 0], [4, 0, 13, 0], [0, -13, 0, -4], [0, 4, 0, 13]]) { octx.moveTo(x + a, y + b); octx.lineTo(x + c, y + d); } octx.stroke();
      labels.push({ o: null, text: homeMark.t, x: x + 15, y: y + 15, key: 1e9, home: true });
    }
    if (!OPT.labels) return;
    labels.sort((a, b) => b.key - a.key);
    let n = 0;
    for (const L of labels) {
      if (n > 70) break;
      const text = L.text || L.o.n, w = octx.measureText(text).width;
      const tries = L.center ? [[L.x - w / 2, L.y - 9]] : (L.lx !== undefined ? [[L.x, L.y], [L.lx - w, L.y]] : [[L.x, L.y]]);
      for (const [tx, ty] of tries) {
        const R = [tx - 4, ty - 9, w + 8, 18];
        if (R[0] > W || R[0] + R[2] < 0 || R[1] > H || R[1] + R[3] < 0) break;
        if (placed.some(p => R[0] < p[0] + p[2] && R[0] + R[2] > p[0] && R[1] < p[1] + p[3] && R[1] + R[3] > p[1])) continue;
        placed.push(R); n++;
        const on = L.o && L.o === sel;
        octx.lineWidth = 3.2; octx.strokeStyle = "rgba(3,3,10,.85)"; octx.strokeText(text, tx, ty);
        octx.fillStyle = on || L.home ? "#f0c987" : L.hz ? "#7fe0b0" : L.region ? "#a9a6d6" : "#ecebf6"; octx.fillText(text, tx, ty);
        if (L.o) screenItems.push({ o: L.o, rect: R });
        break;
      }
    }
  }

  /* ---------- 表示用の書式 ---------- */
  const num = n => { const v = Number(n.toPrecision(3)); return v.toLocaleString("ja-JP", { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 }); };
  const ja = n => n >= 1e12 ? num(n / 1e12) + "兆" : n >= 1e8 ? num(n / 1e8) + "億" : n >= 1e4 ? num(n / 1e4) + "万" : num(n);
  const fmtD = m => m < 0.05 * AU ? ja(m / 1e3) + " km" : m < 0.1 * LY ? ja(m / AU) + " AU" : ja(m / LY) + " 光年";
  const fmtT = m => { const s = m / A.C; return s < 60 ? num(s) + " 秒" : s < 3600 ? num(s / 60) + " 分" : s < 172800 ? num(s / 3600) + " 時間" : m < 0.1 * LY ? num(s / 86400) + " 日" : ja(m / LY) + " 年"; };

  /* ---------- HUD ---------- */
  const elLook = $("look"), elWidth = $("width"), elCenter = $("center"), elDate = $("date"), elSpeed = $("speed"), elGal = $("galrate");
  let lastHud = 0, lastStage = -1;
  function hud() {
    const now = performance.now(); if (now - lastHud < 120) return; lastHud = now;
    const wv = 2 * cam.dist * Math.tan(camera.fov * RAD / 2) * camera.aspect;
    elWidth.textContent = "視野の幅 約 " + fmtD(wv);
    if (GV.on) { elCenter.textContent = `地上から: ${GV.place}(${GV.lat >= 0 ? "北緯" : "南緯"}${Math.abs(GV.lat).toFixed(1)}° ${GV.lon >= 0 ? "東経" : "西経"}${Math.abs(GV.lon).toFixed(1)}°)`;
      elWidth.textContent = `${compass(GV.az)}の空 ・ 高度 ${Math.round(GV.alt / RAD)}° ・ 視野 ${Math.round(GV.fov)}°`; elLook.hidden = true;
      const d = new Date(TM.ms); elDate.textContent = isFinite(d) ? d.toLocaleString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
      elSpeed.textContent = TM.paused ? "一時停止中" : (TM.dir < 0 ? "逆再生 " : "") + SPEEDS[TM.si][1]; elGal.hidden = true; if (sel) liveFacts(); return; }
    { const e = byId.earth.pos, tp = cam.free ? camW : cam.target, dl = Math.hypot(tp[0] - e[0], tp[1] - e[1], tp[2] - e[2]) / LY;
      elLook.hidden = dl < 1e5; if (!elLook.hidden) elLook.textContent = "ここの光は " + Cosmo.yrs(Cosmo.lookAt(dl)) + "前のもの"; }
    elCenter.textContent = cam.free ? "自由視点(フォーカスなし)" : cam.focus ? "中心: " + cam.focus.n : "中心: 空間の一点";
    const d = new Date(TM.ms);
    elDate.textContent = isFinite(d) ? d.toLocaleString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
    elSpeed.textContent = TM.paused ? "一時停止中" : (TM.dir < 0 ? "逆再生 " : "") + SPEEDS[TM.si][1];
    elGal.hidden = !(cam.dist > 2000 * LY && OPT.gal);
    let b = 0, bd = 1e9; C.LEVELS.forEach((l, i) => { const dd = Math.abs(Math.log(l.d / cam.dist)); if (dd < bd) { bd = dd; b = i; } });
    if (b !== lastStage) { lastStage = b; [...$("ladder").children].forEach((li, i) => li.firstChild.setAttribute("aria-current", i === b ? "true" : "false")); }
    if (sel) liveFacts();
  }

  /* ---------- 解説パネル ---------- */
  const info = $("info"), panel = $("panel");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const genreName = id => (C.GENRES.find(g => g.id === id) || {}).n || "";
  function select(o, openPanel) {
    sel = o;
    if (!o) { showIntro(); return; }
    const rows = o.f.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("");
    info.innerHTML = `<p class="kicker">${esc(genreName(o.g))}</p><h2>${esc(o.n)}</h2><p class="en">${esc(o.en)} ・ ${esc(o.k)}</p>
      <dl class="live" id="live"></dl><section class="light" id="light" hidden></section><dl>${rows}</dl><p class="desc">${esc(o.d)}</p>
      ${HZ[o.id] ? `<h3>ハビタブルゾーン</h3><p class="hz">惑星の表面に液体の水が存在できる可能性がある、恒星からの距離の範囲です。${o.id === "sun" ? "太陽" : esc(o.n)}の場合は約${HZ[o.id].r[1]}〜${HZ[o.id].r[2]} AU(条件をゆるめると約${HZ[o.id].r[0]}〜${HZ[o.id].r[3]} AU)。${esc(HZ[o.id].note)}実際に水があるかどうかは、大気の量や成分によって大きく変わるため、あくまで目安です。</p>` : ""}
      ${o.traj ? `<h3>旅の道のり</h3><ol class="trip">${o.traj.map(w => `<li><span>${fmtDay(w[0])}</span>${esc(w[2])}</li>`).join("")}</ol><button id="replay" class="replay">▶ 打ち上げから旅を再生する</button><p class="note">軌道は、実際の打ち上げ日と惑星への最接近日を結ぶ太陽のまわりの軌道として計算した近似です。</p>` : ""}
      ${o.t && o.t.length ? `<h3>豆知識</h3><ul class="tips">${o.t.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      ${PHOTOS[o.id] && G.texOK ? `<h3>地球から見た実際の姿</h3><p class="note">望遠鏡で撮影された写真を、空での向きと大きさのとおりに天体の位置へ重ねています。地球の方向から眺めると、3Dモデルが写真に切り替わります。</p><button id="photo" class="replay">◎ 地球の方向から写真を見る</button><p class="credit">写真: ${esc(PHOTOS[o.id].cr)}(<a href="${PHOTOS[o.id].url}" target="_blank" rel="noopener">${esc(PHOTOS[o.id].src)}</a>、CC BY 4.0)</p>` : ""}
      ${G.TEXCREDIT && G.texOK && G.TEXCREDIT[o.id] ? `<p class="credit">表面の地図画像: ${esc(G.TEXCREDIT[o.id])}</p>` : ""}
      <div class="acts"><button id="go" class="primary">ここへ移動</button>${o.v && o.v.t === "planet" ? '<button id="close">表面に近づく</button>' : ""}<button id="unsel">選択を解除</button></div>`;
    $("go").onclick = () => flyTo(o);
    if ($("close")) $("close").onclick = () => flyTo(o, minDist(o) * 1.12);
    $("unsel").onclick = () => select(null);
    if ($("replay")) $("replay").onclick = () => replayTrip(o);
    if ($("photo")) $("photo").onclick = () => earthView(o);
    lightKey = ""; // パネルを作り直したので「いま見ている光」も描き直す
    if (window.GLOSS) { glossUsed = new Set(); info.querySelectorAll(".desc, ul.tips, p.hz").forEach(el => GLOSS.link(el, { used: glossUsed })); }
    liveFacts();
    if (openPanel !== false) { panel.classList.remove("min"); $("toggle").setAttribute("aria-expanded", "true"); }
    $("scroll").scrollTop = 0;
  }
  function liveFacts() {
    const el = $("live"); if (!el || !sel) return;
    const e = byId.earth.pos, o = sel, d = Math.hypot(o.pos[0] - e[0], o.pos[1] - e[1], o.pos[2] - e[2]);
    let h = "";
    if (o.id === "earth") h = "<dt>位置</dt><dd>地図の出発点</dd>";
    else if (["cmb", "horizon", "darkages", "web"].includes(o.id)) h = "";
    else if (o.look) h = "";
    else h = `<dt>地球からの距離</dt><dd>${o.p[0] === "radec" || o.p[0] === "craft" ? "約 " : ""}${fmtD(d)}</dd><dt>光で</dt><dd>${fmtT(d)}</dd>`;
    if (o.parent && o.parent !== "earth" && o.id !== "iss" && o.id !== "jwst") { const p = byId[o.parent].pos; h += `<dt>${esc(byId[o.parent].n)}からの距離</dt><dd>${fmtD(Math.hypot(o.pos[0] - p[0], o.pos[1] - p[1], o.pos[2] - p[2]))}</dd>`; }
    if (GV.on && o.id !== "earth") { const [az, alt] = gvAltAz(o.pos); h = `<dt>${esc(GV.place)}から見た方角</dt><dd>${alt < 0 ? "地平線の下" : `${compass(az)}(方位 ${Math.round(((az / RAD) + 360) % 360)}°)`}</dd><dt>高度</dt><dd>${Math.round(alt / RAD)}°</dd>` + h; }
    el.innerHTML = h;
    lightBox(o, d);
  }
  /* 光の旅: いま見ている光はいつ出たのか */
  let lightKey = "", glossUsed = new Set();
  function lightBox(o, d) {
    const box = $("light"); if (!box) return;
    const st = Cosmo.story(o, d, YEAR, LY, A.C);
    const html = st ? `<h3>いま見ている光</h3><p>${esc(st.lead)}</p>${st.rows.length ? `<dl>${st.rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl>` : ""}${st.link ? `<a class="lk" href="history.html#${st.link[0]}">宇宙の歴史で「${esc(st.link[1])}」を読む →</a>` : ""}` : "";
    if (html === lightKey) return; lightKey = html;
    box.hidden = !st; box.innerHTML = html; if (st && window.GLOSS) GLOSS.link(box.querySelector("p"), { used: new Set(glossUsed) });
  }
  function showIntro() {
    info.innerHTML = `<p class="kicker">使い方</p><h2>宇宙を旅する</h2>
      <p class="desc">地球の周回軌道から宇宙マイクロ波背景放射まで、27桁にわたる距離を一続きの3D空間で表しています。</p>
      <ul class="how"><li><b>ドラッグ</b> 視点を上下左右に回す</li><li><b>ホイール・ピンチ</b> 拡大・縮小</li><li><b>右ドラッグ・2本指</b> 平行移動</li><li><b>自由視点(V キー)</b> 天体を中心にせず、見回しながら W・A・S・D(前後左右)と Q・E(上下)で宇宙を移動。Shift で速く</li><li><b>天体を押す</b> 解説を表示(ダブルクリックで移動)</li><li><b>左の目盛り</b> 各スケールへひとっ飛び</li><li><b>下のボタン</b> 時間を早送りして公転や自転を見る</li><li><b>☾ 地上から見る</b> 好きな場所・時刻の空を地上から見上げる</li><li><b>⚖ 大きさ比べ</b> 惑星や恒星を実際の比率で並べる</li><li><b>▶ ツアー</b> 解説付きで自動で旅をする</li><li><b>♪ 音</b> 環境音のオン・オフ(M キー)。横のつまみで音量 0〜100(最初は80)</li></ul>
      <h3>自動ツアー</h3><div class="tour-intro"><a class="lk" href="#tour-edge">▶ 宇宙の果てへ(地球から背景放射まで)</a><a class="lk" href="#tour-solar">▶ 太陽系めぐり(太陽から冥王星まで)</a></div>
      <h3>新しく見られるもの</h3><ul class="notes"><li>遠くの天体を選ぶと、その光がいつ出発したのか(当時の地球や宇宙のようす)を表示します。</li><li>ボイジャーなどの探査機は、実際の打ち上げ日と惑星への接近日から計算した航路を通ります。</li><li>太陽・トラピスト1・プロキシマ・ケンタウリのまわりに、ハビタブルゾーンを緑の帯で表示します。</li></ul>
      <h3>地図の約束ごと</h3><ul class="notes">
      <li>位置と大きさは実際の距離・寸法に基づきます。惑星と月の位置は表示中の日時で計算し、地球の昼夜も時刻に合わせています。</li>
      <li>恒星の背景と太陽近傍の約8万7千個の星は、実際の星表(HYGデータベース)の位置と明るさです。</li>
      <li>Webサーバーから開いたときは、探査機や望遠鏡が実際に撮影した画像を使います。太陽系の惑星と、地図が作られている衛星・準惑星の表面は観測にもとづく地図(地球・月・火星は最大8K。月と火星は標高データで起伏を陰影づけ)、背景の天の川は全天写真です。星雲や銀河などは、地球の方向から眺めると3Dモデルが望遠鏡の写真に切り替わります。出典は各天体の解説と、トップページの下に記しています。</li>
      <li>拡大すると、太陽系では黄道面、銀河のスケールでは天の川銀河の円盤面が水平になるよう、視点の基準が自動で切り替わります。</li>
      <li>銀河の渦状腕、星雲の内部、宇宙の網目構造、CMBの模様は、観測に基づく形をまねた模式図です。</li></ul>`;
  }

  /* 一覧と検索 */
  const list = $("list"), search = $("search");
  function buildList(q) {
    q = (q || "").trim().toLowerCase(); let h = "";
    C.GENRES.forEach(g => {
      const it = OBJ.filter(o => o.g === g.id && (!q || (o.n + o.en + o.k).toLowerCase().includes(q))); if (!it.length) return;
      h += `<h3>${esc(g.n)}</h3><ul>${it.map(o => `<li><button data-id="${o.id}">${esc(o.n)}</button></li>`).join("")}</ul>`;
    });
    list.innerHTML = h || `<p class="note">「${esc(q)}」に一致する天体はありません。日本語名か英語名でお試しください。</p>`;
  }
  list.addEventListener("click", e => { const b = e.target.closest("button[data-id]"); if (b) { const o = byId[b.dataset.id]; sndSelect(o); select(o); flyTo(o); setHash(o.id); } });
  search.addEventListener("input", () => buildList(search.value));
  search.addEventListener("keydown", e => { if (e.key === "Enter") { const b = list.querySelector("button[data-id]"); if (b) b.click(); } });

  /* スケールの階段 */
  const ladder = $("ladder");
  C.LEVELS.forEach((l, i) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.innerHTML = `<span class="pw">${l.pw}</span><span>${esc(l.n)}</span>`;
    b.onclick = () => { const o = byId[l.f]; fly = null; flyTo(o, l.d, undefined, l.el); setHash("scale-" + i); };
    li.appendChild(b); ladder.appendChild(li);
  });

  /* 時間の操作 */
  $("tplay").onclick = () => { TM.paused = !TM.paused; $("tplay").textContent = TM.paused ? "再生" : "一時停止"; };
  $("tfast").onclick = () => { if (TM.dir < 0) { if (TM.si > 0) TM.si--; else TM.dir = 1; } else TM.si = Math.min(SPEEDS.length - 1, TM.si + 1); TM.paused = false; $("tplay").textContent = "一時停止"; };
  $("tslow").onclick = () => { if (TM.dir > 0) { if (TM.si > 0) TM.si--; else TM.dir = -1; } else TM.si = Math.min(SPEEDS.length - 1, TM.si + 1); TM.paused = false; $("tplay").textContent = "一時停止"; };
  $("tnow").onclick = () => { TM.ms = Date.now(); TM.si = 0; TM.dir = 1; TM.paused = false; $("tplay").textContent = "一時停止"; };

  /* 表示の切り替え */
  const toggles = [["opt-hz", "hz"], ["opt-labels", "labels"], ["opt-orbits", "orbits"], ["opt-sky", "sky"], ["opt-gal", "gal"], ["opt-bloom", "bloom"]];
  toggles.forEach(([id, k]) => { const c = $(id); c.checked = OPT[k]; c.onchange = () => { OPT[k] = c.checked; store.set(k, c.checked); post.enabled = OPT.bloom; }; });
  const qsel = $("opt-quality"); qsel.value = Q.hi ? "hi" : "lo";
  qsel.onchange = () => { store.set("hi", qsel.value === "hi"); location.reload(); };
  $("settings-btn").onclick = () => { const p = $("settings"); p.hidden = !p.hidden; $("settings-btn").setAttribute("aria-expanded", String(!p.hidden)); };
  $("toggle").onclick = () => { const m = panel.classList.toggle("min"); $("toggle").setAttribute("aria-expanded", String(!m)); $("toggle").textContent = m ? "解説をひらく" : "解説をたたむ"; setTimeout(resize, 30); };

  /* ---------- 入力 ---------- */
  const drag = { active: false, mode: 0, x: 0, y: 0, moved: 0, ptrs: new Map(), pinch: 0, mid: null };
  function hitAt(x, y) {
    let best = null, bd = 1e9;
    for (let i = screenItems.length - 1; i >= 0; i--) {
      const h = screenItems[i];
      if (h.rect) { if (x >= h.rect[0] && x <= h.rect[0] + h.rect[2] && y >= h.rect[1] && y <= h.rect[1] + h.rect[3]) return h.o; }
      else { const d = Math.hypot(x - h.x, y - h.y); if (d <= h.r + 6 && d < bd) { bd = d; best = h.o; } }
    }
    return best;
  }
  function pan(dx, dy) {
    const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const k = cam.dist / pxPerRad;
    if (cam.focus) { cam.target = cam.focus.pos.slice(); cam.focus = null; }
    fly = null;
    const p = cam.free ? cam.eye : cam.target;
    p[0] += (-right.x * dx + up.x * dy) * k; p[1] += (-right.y * dx + up.y * dy) * k; p[2] += (-right.z * dx + up.z * dy) * k;
  }
  function zoom(f) {
    if (GV.on) { gvFov(GV.fov * f); return; }
    fly = null;
    if (cam.free) { const k = cam.dist * (1 - f); cam.eye[0] -= camDir.x * k; cam.eye[1] -= camDir.y * k; cam.eye[2] -= camDir.z * k; cam.dist *= f; return; }
    cam.dist *= f; if (cam.focus) cam.dist = Math.max(cam.dist, minDist(cam.focus));
  }
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId); drag.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (TOUR.on && !TOUR.paused) tourPause(true);
    drag.active = true; angAnim = null; drag.moved = 0; drag.x = e.clientX; drag.y = e.clientY; drag.mode = (e.button === 2 || e.shiftKey) ? 1 : 0;
    if (drag.ptrs.size === 2) { const p = [...drag.ptrs.values()]; drag.pinch = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); drag.mid = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]; }
    canvas.classList.add("drag");
  });
  canvas.addEventListener("pointermove", e => {
    const b = canvas.getBoundingClientRect();
    if (!drag.ptrs.has(e.pointerId)) { hoverObj = hitAt(e.clientX - b.left, e.clientY - b.top); canvas.classList.toggle("hit", !!hoverObj); return; }
    const p = drag.ptrs.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; drag.ptrs.set(e.pointerId, [e.clientX, e.clientY]); drag.moved += Math.abs(dx) + Math.abs(dy);
    if (GV.on) { const k = GV.fov * RAD / H; if (drag.ptrs.size === 1) { GV.va = -dx * k; GV.vl = dy * k; GV.az += GV.va; GV.alt += GV.vl; } else if (drag.ptrs.size === 2) { const q = [...drag.ptrs.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (drag.pinch > 0) gvFov(GV.fov * drag.pinch / d); drag.pinch = d; } return; }
    if (CMP.on) { CMP.goal = null; const ds = -dx / Math.max(160, W * 0.22); CMP.s += ds; CMP.sv = ds; return; }
    if (drag.ptrs.size === 1) {
      if (drag.mode === 1) pan(dx, dy);
      else if (cam.free) { cam.vaz = dx * 0.0026; cam.vel = -dy * 0.0026; cam.az += cam.vaz; cam.el += cam.vel; }
      else { cam.vaz = -dx * 0.0055; cam.vel = dy * 0.0055; cam.az += cam.vaz; cam.el += cam.vel; }
    } else if (drag.ptrs.size === 2) {
      const q = [...drag.ptrs.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2];
      if (drag.pinch > 0) zoom(drag.pinch / d);
      if (drag.mid && Math.hypot(m[0] - drag.mid[0], m[1] - drag.mid[1]) > 0.5 && drag.moved > 30) pan(m[0] - drag.mid[0], m[1] - drag.mid[1]);
      drag.pinch = d; drag.mid = m;
    }
  });
  let lastTap = 0;
  function up(e) {
    if (!drag.ptrs.has(e.pointerId)) return; drag.ptrs.delete(e.pointerId);
    if (drag.ptrs.size === 0) { drag.active = false; canvas.classList.remove("drag"); if (CMP.on && drag.moved >= 6) cmpGo(Math.round(CMP.s + CMP.sv * 6)); }
    if (drag.ptrs.size < 2) { drag.pinch = 0; drag.mid = null; }
    if (e.type === "pointerup" && drag.moved < 6 && drag.ptrs.size === 0) {
      const b = canvas.getBoundingClientRect(), o = hitAt(e.clientX - b.left, e.clientY - b.top), now = performance.now();
      if (CMP.on) { if (o) { select(o, !coarse); sndSelect(o); const k = cmpIndex(o); if (k >= 0) cmpGo(k); } lastTap = now; return; }
      if (o) { if (o !== sel) sndSelect(o); select(o, !coarse || now - lastTap < 350); if (now - lastTap < 350 && o === sel) { flyTo(o); setHash(o.id); } }
      lastTap = now;
    }
  }
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("dblclick", e => { if (CMP.on) return; const b = canvas.getBoundingClientRect(), o = hitAt(e.clientX - b.left, e.clientY - b.top); if (o) { select(o); flyTo(o); setHash(o.id); } });
  canvas.addEventListener("wheel", e => { e.preventDefault(); if (CMP.on) { CMP.goal = null; CMP.sv = 0; CMP.s += (e.deltaMode ? e.deltaY * 0.05 : e.deltaY * 0.0022); return; } if (TOUR.on && !TOUR.paused) tourPause(true); zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0012))); }, { passive: false });
  canvas.tabIndex = 0;
  const KEYMOVE = { w: "fwd", s: "back", a: "left", d: "right", e: "up", q: "down", shift: "fast" };
  const typing = e => e.target && e.target.closest && e.target.closest("input, select, textarea");
  window.addEventListener("keyup", e => { const mv = KEYMOVE[e.key.toLowerCase()]; if (mv) moveKeys.delete(mv); });
  window.addEventListener("blur", () => moveKeys.clear());
  window.addEventListener("keydown", e => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, mv = KEYMOVE[k.toLowerCase()];
    if (mv && (cam.free || mv === "fast")) { moveKeys.add(mv); e.preventDefault(); return; }
    if (k === "v" || k === "V") { setFree(!cam.free); e.preventDefault(); return; }
    if (k === "m" || k === "M") { sndToggle(); e.preventDefault(); return; }
    if (GV.on && k.startsWith("Arrow") && !(e.target.closest && e.target.closest("#panel"))) { const st = GV.fov * RAD * 0.06; if (k === "ArrowLeft") GV.az -= st; else if (k === "ArrowRight") GV.az += st; else if (k === "ArrowUp") GV.alt += st; else GV.alt -= st; e.preventDefault(); return; }
    if (GV.on && k === "Escape") { setGround(false); e.preventDefault(); return; }
    if (TOUR.on && k === "Escape") { endTour(); e.preventDefault(); return; }
    if (TOUR.on && (k === " " || k === "Spacebar")) { tourPause(!TOUR.paused); e.preventDefault(); return; }
    if (CMP.on) { if (k === "ArrowRight" || k === "+" || k === "=") cmpGo(Math.round(CMP.s) + 1); else if (k === "ArrowLeft" || k === "-") cmpGo(Math.round(CMP.s) - 1); else if (k === "Escape") setCompare(false); else return; e.preventDefault(); return; }
    const t = cam.free ? -1 : 1;
    if (k.startsWith("Arrow") && e.target.closest && e.target.closest("#panel")) return;
    if (k === "ArrowLeft") cam.az += 0.05 * t; else if (k === "ArrowRight") cam.az -= 0.05 * t; else if (k === "ArrowUp") cam.el += 0.05 * t; else if (k === "ArrowDown") cam.el -= 0.05 * t;
    else if (k === "r" || k === "R") resetAngle(); else if (k === "i" || k === "I") togglePanel();
    else if (k === "+" || k === "=") zoom(1 / 1.4); else if (k === "-") zoom(1.4); else if (k === "f" && sel) flyTo(sel); else return;
    e.preventDefault();
  });
  $("zin").onclick = () => CMP.on ? cmpGo(Math.round(CMP.s) - 1) : zoom(1 / 2.2); $("zout").onclick = () => CMP.on ? cmpGo(Math.round(CMP.s) + 1) : zoom(2.2);
  $("reset-angle").onclick = resetAngle;
  $("free-btn").onclick = () => setFree(!cam.free);
  $("movepad").querySelectorAll("button[data-mv]").forEach(b => {
    const mv = b.dataset.mv, on = e => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); moveKeys.add(mv); }, off = () => moveKeys.delete(mv);
    b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("lostpointercapture", off);
  });
  function togglePanel(show) {
    const vis = show === undefined ? panel.classList.contains("hide") : show;
    panel.classList.toggle("hide", !vis); $("panel-btn").setAttribute("aria-pressed", String(vis)); store.set("panel", vis);
    $("panel-btn").textContent = vis ? "解説を隠す" : "解説を表示"; $("panel-tab").textContent = vis ? "解説を隠す ›" : "‹ 解説を表示"; $("panel-tab").setAttribute("aria-expanded", String(vis));
    requestAnimationFrame(resize);
  }
  $("panel-btn").onclick = () => togglePanel(); $("panel-tab").onclick = () => togglePanel();
  if (!store.get("panel", true)) togglePanel(false);
  $("home").onclick = () => { select(byId.earth); flyTo(byId.earth); setHash("earth"); };

  /* 開いたメニューは、外を押したら閉じる */
  document.addEventListener("pointerdown", e => {
    const rm = document.querySelector(".readmenu"); if (rm && rm.open && !rm.contains(e.target)) rm.open = false;
    const tm = $("tourmenu"); if (!tm.hidden && !tm.contains(e.target) && e.target !== $("tour-btn")) { tm.hidden = true; $("tour-btn").setAttribute("aria-expanded", "false"); }
  }, true);
  /* ---------- URLのハッシュ ---------- */
  function setHash(h) { try { history.replaceState(null, "", "#" + h); } catch (e) { location.hash = h; } }
  function applyHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return false;
    const tm = h.match(/^tour-(\w+)$/); if (tm && TOURS[tm[1]]) { startTour(tm[1]); return true; }
    const m = h.match(/^scale-(\d+)$/);
    if (m && C.LEVELS[+m[1]]) { const l = C.LEVELS[+m[1]]; flyTo(byId[l.f], l.d, undefined, l.el); return true; }
    if (byId[h]) { select(byId[h]); flyTo(byId[h]); return true; }
    return false;
  }
  window.addEventListener("hashchange", applyHash);







  /* ---------- 環境音 ---------- */
  const SND = window.SOUND || null;
  const sndKind = o => { const t = (o.v || {}).t; return t === "planet" ? "planet" : t === "star" || t === "sun" ? "star" : ["galaxy", "nebula", "cluster", "gcluster"].includes(t) ? "deep" : ["bh", "xbin", "quasar"].includes(t) ? "exotic" : t === "craft" ? "craft" : "cosmos"; };
  const sndSelect = o => { if (SND && o) SND.event("select", { kind: sndKind(o) }); };
  let sndWant = store.get("snd", false);
  function sndUI() { const b = $("snd-btn"); b.setAttribute("aria-pressed", String(sndWant)); b.textContent = sndWant ? "♪ 音 オン" : "♪ 音 オフ"; b.parentElement.toggleAttribute("data-off", !sndWant); }
  function sndToggle(on) { sndWant = on === undefined ? !sndWant : on; store.set("snd", sndWant); if (SND) SND.setEnabled(sndWant); sndUI(); }
  if (SND) {
    // 音量(0〜100)。見出しの横と「表示設定」の2か所にあり、どちらを動かしても同じ値になる
    const setVol = (v, user) => {
      v = Math.max(0, Math.min(100, Math.round(+v || 0)));
      for (const [r, o] of [["snd-vol", "snd-val"], ["opt-vol", "opt-vol-val"]]) { $(r).value = v; $(r).style.setProperty("--p", v + "%"); $(o).textContent = v; $(r).setAttribute("aria-valuetext", v + "(100中)"); }
      SND.setVolume(v / 100);
      if (user) { store.set("sndvol", v); if (v > 0 && !sndWant) sndToggle(true); }
    };
    setVol(store.get("sndvol", 80));
    $("snd-vol").oninput = () => setVol($("snd-vol").value, true); $("opt-vol").oninput = () => setVol($("opt-vol").value, true);
    $("snd-btn").onclick = () => sndToggle();
    // 前回オンにしていた場合は、最初の操作のときに鳴らし始める(ブラウザの決まりで、操作前には音を出せないため)
    const first = () => { if (sndWant && !SND.on) SND.setEnabled(true); window.removeEventListener("pointerdown", first, true); window.removeEventListener("keydown", first, true); };
    window.addEventListener("pointerdown", first, true); window.addEventListener("keydown", first, true);
    sndUI();
  } else $("snd-btn").parentElement.hidden = true;

  /* ---------- 自動ツアー ---------- */
  // 各地点: id(天体) または lv(スケールの階段の段), d(距離), el(視点の高さ), si(時間の速さの番号), t(見出し), x(解説)
  const TOURS = {
    edge: { n: "宇宙の果てへ", s: [
      { lv: 0, t: "出発点・地球", x: "旅は地球から始まります。直径は約1万2,700 km。この地図に出てくる天体の大きさと位置は、すべて実際の値にもとづいています。" },
      { lv: 1, t: "地球と月", x: "月までは約38万km、光なら約1.3秒の距離です。人類が実際に降り立ったことのある、最も遠い場所です。" },
      { id: "sun", t: "太陽", x: "直径は地球の約109倍。太陽系の全質量の99.8%以上を占め、中心では毎秒約6億トンの水素がヘリウムに変わっています。" },
      { lv: 2, t: "内側の惑星たち", x: "地球は太陽から約1億5,000万km(1天文単位)。太陽の光は約8分20秒かけて地球に届きます。" },
      { id: "jupiter", si: 3, t: "木星", x: "太陽系最大の惑星で、直径は地球の約11倍。時間を1秒で1日に速めています。4つのガリレオ衛星が、木星のまわりを回っていく様子が見えます。" },
      { id: "saturn", t: "土星", x: "環の直径は約27万kmもありますが、厚さは場所によって数十m〜1kmほどしかありません。土星そのものは、水に浮くほど平均密度の低い惑星です。" },
      { id: "voyager1", t: "ボイジャー1号", x: "人類が作ったもので最も遠くにある探査機です。1977年に打ち上げられ、いまは約170天文単位の彼方を秒速約17 kmで進んでいます。" },
      { lv: 4, t: "太陽系の果て", x: "太陽の重力がおよぶ範囲は、彗星のもとになる氷の天体の集まり「オールトの雲」まで、1光年以上に広がっていると考えられています。" },
      { id: "proxima", t: "最も近い恒星", x: "プロキシマ・ケンタウリまでは約4.2光年。ボイジャー1号の速さで向かっても、約7万5千年かかります。" },
      { id: "orion", t: "星が生まれる場所", x: "約1,300光年先のオリオン大星雲では、いまも新しい星が次々に生まれています。冬の夜空で肉眼でも見える星雲です。" },
      { lv: 7, t: "天の川銀河", x: "直径約10万光年の円盤に、数千億個の星が集まっています。太陽系は中心から約2万6千光年離れた、腕の中にあります。" },
      { id: "m31", t: "アンドロメダ銀河", x: "約250万光年先の、私たちの隣の大きな銀河です。いま見ている光は、人類の祖先が石器を使っていたころに出発した光です。" },
      { lv: 9, t: "超銀河団", x: "銀河は集団をつくり、集団はさらに集まって超銀河団をつくります。天の川銀河は、約10万個の銀河を含むラニアケア超銀河団の一員です。" },
      { id: "web", t: "宇宙の大規模構造", x: "さらに引いて見ると、銀河は網の目のようにつながって分布しています。網の目のすき間は、銀河がほとんどない巨大な空洞(ボイド)です。" },
      { id: "jades", t: "初期宇宙の銀河", x: "ジェイムズ・ウェッブ宇宙望遠鏡がとらえた、ビッグバンから約3億年後の銀河です。その光は約135億年かけて届きました。" },
      { lv: 10, t: "光で見える宇宙の果て", x: "宇宙マイクロ波背景放射。宇宙誕生から約38万年後に放たれた、私たちが見ることのできる最も古い光です。旅はここで終わりです。" }
    ] },
    solar: { n: "太陽系めぐり", s: [
      { id: "sun", t: "太陽", x: "太陽系のすべての中心。表面温度は約5,500℃、中心は約1,600万℃。表面には黒点や、対流による粒状の模様が見られます。" },
      { id: "mercury", t: "水星", x: "太陽に最も近い惑星。大気がほとんどないため、昼は約430℃、夜はマイナス約180℃まで下がります。" },
      { id: "venus", t: "金星", x: "大きさは地球とほぼ同じですが、厚い二酸化炭素の大気による温室効果で、地表は約460℃。鉛も溶ける灼熱の世界です。" },
      { id: "earth", si: 2, t: "地球", x: "表面に液体の水の海がある、生命が確認されている唯一の天体です。時間を1秒で1時間に速めると、昼と夜の境目が動いていくのが見えます。" },
      { id: "moon", t: "月", x: "いつも同じ面を地球に向けて回っています。表側の暗い「海」は、昔噴き出した溶岩が固まってできた平原です。" },
      { id: "mars", t: "火星", x: "太陽系最大の火山オリンポス山(高さ20 km以上)や、長さ約4,000 kmの峡谷があります。かつては表面を水が流れていたと考えられています。" },
      { id: "jupiter", si: 3, t: "木星", x: "大赤斑は地球がすっぽり入るほどの巨大な嵐です。1秒で1日の速さにすると、衛星イオは約2秒で木星を一周します。" },
      { id: "saturn", t: "土星", x: "美しい環は、無数の氷のかけらでできています。カッシーニの間隙などのすき間も、実際の位置に描いています。" },
      { id: "uranus", t: "天王星", x: "自転軸が約98度も傾いていて、ほぼ横倒しのまま太陽のまわりを回っています。" },
      { id: "neptune", t: "海王星", x: "太陽系で最も強い風が吹く惑星で、風速は最大で秒速600 m近くに達します。1846年に、計算による予測から発見されました。" },
      { id: "pluto", t: "冥王星", x: "2015年にニューホライズンズが訪れ、ハート形の氷の平原や、氷でできた山々が見つかりました。2006年に準惑星に分類されています。" },
      { lv: 3, t: "外側から見た太陽系", x: "海王星までの距離は約45億km。それでも、最も近い恒星までの距離の約9,000分の1にすぎません。太陽系めぐりはここまでです。" }
    ] }
  };
  const TOUR = { on: false, key: null, i: 0, arrived: false, tArr: 0, paused: false, internal: false, saved: null, lastBar: 0 };
  const tourStops = () => TOURS[TOUR.key].s;
  function tourGo(i) {
    const st = tourStops(); TOUR.i = Math.max(0, Math.min(st.length - 1, i)); const s = st[TOUR.i];
    const L = s.lv !== undefined ? C.LEVELS[s.lv] : null, o = L ? byId[L.f] : byId[s.id];
    TOUR.internal = true;
    if (L) flyTo(o, L.d, undefined, L.el); else flyTo(o, s.d, undefined, s.el);
    TOUR.internal = false;
    select(s.lv !== undefined ? (s.lv === 0 ? byId.earth : s.lv === 1 ? byId.moon : s.lv === 10 ? byId.cmb : s.lv === 4 ? byId.oort : s.lv === 7 ? byId.milkyway : s.lv === 9 ? byId.laniakea : s.lv === 2 || s.lv === 3 ? byId.sun : o) : o, false);
    TM.si = s.si || 0; TM.dir = 1; TM.paused = false; $("tplay").textContent = "一時停止";
    TOUR.arrived = false; TOUR.paused = false; TOUR.held = 0; $("tc-pause").hidden = false; $("tc-next").textContent = "次へ ▶";
    $("tc-step").textContent = `${TOUR.i + 1} / ${st.length}`; $("tc-title").textContent = s.t; $("tc-text").textContent = s.x;
    $("tc-prev").disabled = TOUR.i === 0; $("tc-pause").textContent = "一時停止"; $("tc-bar").style.width = "0%";
    if (window.GLOSS) GLOSS.link($("tc-text"));
    if (SND) SND.event("tour");
  }
  function startTour(key) {
    if (!TOURS[key]) return;
    setCompare(false); setGround(false); setFree(false);
    TOUR.saved = { si: TM.si, dir: TM.dir, paused: TM.paused, ms: TM.ms, real: Date.now() };
    TOUR.on = true; TOUR.key = key; $("tourcap").hidden = false; $("tc-name").textContent = TOURS[key].n; $("tourmenu").hidden = true;
    document.body.classList.add("mode-tour"); tourGo(0);
  }
  function endTour() {
    if (!TOUR.on) return;
    TOUR.on = false; $("tourcap").hidden = true; document.body.classList.remove("mode-tour");
    const sv = TOUR.saved; if (sv) { TM.si = sv.si; TM.dir = sv.dir; TM.paused = sv.paused; TM.ms = sv.paused ? sv.ms : sv.ms + (Date.now() - sv.real) * (sv.si === 0 && sv.dir > 0 ? 1 : 0); /* 早送りした分の時刻をツアー前に戻す */ $("tplay").textContent = TM.paused ? "再生" : "一時停止"; }
  }
  function tourPause(p) { if (!TOUR.on) return; TOUR.paused = p; $("tc-pause").textContent = p ? "再開" : "一時停止"; if (!p && TOUR.arrived) TOUR.tArr = performance.now() - TOUR.held; }
  const tourDwell = () => Math.max(9000, tourStops()[TOUR.i].x.length * 125);
  function tourUpdate(now) {
    if (!TOUR.on) return;
    if (!TOUR.arrived && !fly) { TOUR.arrived = true; TOUR.tArr = now; }
    if (!TOUR.arrived) return;
    if (TOUR.paused) { TOUR.held = TOUR.held || 0; return; }
    TOUR.held = now - TOUR.tArr;
    const f = Math.min(1, TOUR.held / tourDwell());
    if (now - TOUR.lastBar > 100) { TOUR.lastBar = now; $("tc-bar").style.width = (f * 100).toFixed(1) + "%"; }
    if (f >= 1) { if (TOUR.i < tourStops().length - 1) tourGo(TOUR.i + 1); else { tourPause(true); $("tc-pause").hidden = true; $("tc-next").textContent = "終わる"; $("tc-bar").style.width = "100%"; } }
  }
  $("tour-btn").onclick = () => { if (TOUR.on) { endTour(); return; } const m = $("tourmenu"); m.hidden = !m.hidden; $("tour-btn").setAttribute("aria-expanded", String(!m.hidden)); };
  $("tourmenu").innerHTML = Object.entries(TOURS).map(([k, v]) => `<button data-tour="${k}"><b>${esc(v.n)}</b><span>${v.s.length}か所 ・ 約${Math.round(v.s.reduce((a, s) => a + Math.max(9000, s.x.length * 125) + 5000, 0) / 60000)}分</span></button>`).join("");
  $("tourmenu").addEventListener("click", e => { const b = e.target.closest("button[data-tour]"); if (b) { startTour(b.dataset.tour); setHash("tour-" + b.dataset.tour); } });
  $("tc-prev").onclick = () => tourGo(TOUR.i - 1);
  $("tc-next").onclick = () => { if (TOUR.i >= tourStops().length - 1) { endTour(); return; } tourGo(TOUR.i + 1); };
  $("tc-pause").onclick = () => tourPause(!TOUR.paused);
  $("tc-end").onclick = () => endTour();

  /* ---------- 系外惑星とハビタブルゾーン ---------- */
  function exoBasis(o) { // 軌道面の基底(u, w)と法線
    if (o._eb) return o._eb;
    const host = byId[o.p[1]], b = skyBasis(host), i = o.p[5] * RAD;
    const u = b.E.clone(), w = b.s.clone().multiplyScalar(Math.sin(i)).add(b.N.clone().multiplyScalar(Math.cos(i))).normalize(), n = new T.Vector3().crossVectors(u, w);
    return (o._eb = { u, w, n });
  }
  // Kopparapu ほか(2014)の式による範囲 [楽観的な内側, 保守的な内側, 保守的な外側, 楽観的な外側](AU)
  const HZ = { sun: { r: [0.75, 0.95, 1.68, 1.77], plane: null, note: "地球はこの範囲の中にあり、金星は内側、火星は外側の縁の近くを回っています。" },
    trappist1: { r: [0.0194, 0.0246, 0.0499, 0.0527], plane: "t1e", note: "7つの惑星のうち、e・f・g がこの範囲に入り、d は内側の縁のあたりにあります。" },
    proxima: { r: [0.0324, 0.041, 0.0814, 0.0858], plane: "proximab", note: "惑星プロキシマ・ケンタウリbはこの範囲に入ります。" } };
  const HZ_FS = `uniform vec4 uR;uniform float uA;varying vec3 vP;
void main(){float r=length(vP.xy);float w=fwidth(r)*1.5;
  float opt=smoothstep(uR.x-w,uR.x+w,r)*(1.-smoothstep(uR.w-w,uR.w+w,r)),con=smoothstep(uR.y-w,uR.y+w,r)*(1.-smoothstep(uR.z-w,uR.z+w,r));
  float edge=(1.-smoothstep(0.,w*1.5,abs(r-uR.y)))+(1.-smoothstep(0.,w*1.5,abs(r-uR.z)));
  vec3 c=mix(vec3(.25,.75,.95),vec3(.35,.95,.55),con);float a=(opt*.07+con*.13+edge*.35)*uA;
  gl_FragColor=vec4(c*a,a);\n#include <logdepthbuf_fragment>\n}`;
  const HZ_VS = `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`;
  function hzMesh(h) {
    if (h.mesh) return h.mesh;
    const m = new T.Mesh(new T.RingGeometry(h.r[0] * 0.92, h.r[3] * 1.05, 160, 1), G.SMat({ vertexShader: HZ_VS, fragmentShader: HZ_FS, uniforms: { uR: { value: new T.Vector4(...h.r) }, uA: { value: 1 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, extensions: { derivatives: true } }));
    m.frustumCulled = false; m.renderOrder = 2; m.visible = false; scene.add(m);
    if (h.plane) { const e = exoBasis(byId[h.plane]); m.quaternion.copy(basisQuat(e.u, e.w, e.n)); }
    return (h.mesh = m);
  }
  function updateHZ(D, labels) {
    for (const id in HZ) {
      const h = HZ[id], host = byId[id];
      const cx = host.pos[0] - camW[0], cy = host.pos[1] - camW[1], cz = host.pos[2] - camW[2], Lc = Math.hypot(cx, cy, cz), ro = h.r[3] * AU, px = ro / Lc * pxPerRad;
      const vis = OPT.hz && !GV.on && px > 14 && Lc < ro * 400 && D > ro * 0.02;
      if (!vis) { if (h.mesh) h.mesh.visible = false; continue; }
      const m = hzMesh(h); m.visible = true; m.position.set(cx / D, cy / D, cz / D); m.scale.setScalar(AU / D);
      m.material.uniforms.uA.value = smooth(14, 60, px) * (1 - smooth(ro * 120, ro * 400, Lc)) * smooth(ro * 0.02, ro * 0.12, D);
      if (OPT.labels && px > 60) { const v = new T.Vector3(Math.cos(2.4) * (h.r[1] + h.r[2]) / 2 * AU, Math.sin(2.4) * (h.r[1] + h.r[2]) / 2 * AU, 0).applyQuaternion(m.quaternion);
        const x = (cx + v.x) / D, y = (cy + v.y) / D, z = (cz + v.z) / D; if (inFront(x, y, z)) { const pt = project(x, y, z); if (pt) labels.push({ o: null, text: "ハビタブルゾーン", x: pt[0] - 40, y: pt[1], key: 40, hz: true }); } }
    }
  }

  /* ---------- 探査機の旅路 ---------- */
  const TRAJ_N = 160;
  function bodyAt(id, jd) { const ob = A.planetOrbit(byId[id].p[1], jd); return A.orbitPoint(ob, ob.E); }
  function prepTraj(o) {
    if (o._tr !== undefined) return o._tr;
    if (!o.traj) return (o._tr = null);
    const wp = o.traj.filter(w => w[1]).map(w => { const jd = A.jd(Date.parse(w[0])); return { jd, r: bodyAt(w[1], jd) }; });
    const p = o.p, jRef = 2451545 + (p[5] - 2000) * 365.25, d = A.radecDir(p[1], p[2]);
    wp.push({ jd: jRef, r: [d[0] * p[3] * AU, d[1] * p[3] * AU, d[2] * p[3] * AU] });
    const legs = [], jds = [], pts = [];
    for (let i = 0; i + 1 < wp.length; i++) { const a = wp[i], b = wp[i + 1], v = A.lambert(a.r, b.r, (b.jd - a.jd) * 86400); legs.push({ j1: a.jd, j2: b.jd, f: A.conic(a.r, v, 0) }); }
    legs.forEach(L => { for (let k = 0; k <= TRAJ_N; k++) { const jd = L.j1 + (L.j2 - L.j1) * k / TRAJ_N; jds.push(jd); pts.push(L.f((jd - L.j1) * 86400)); } });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array((pts.length + 1) * 3), 3));
    const line = new T.Line(g, new T.LineBasicMaterial({ color: 0xe0b070, transparent: true, opacity: 0.4, depthWrite: false })); line.frustumCulled = false; line.renderOrder = 1; line.visible = false; scene.add(line);
    return (o._tr = { legs, jds, pts, j0: wp[0].jd, jRef, line, far: Math.max(...wp.slice(0, -1).map(w => Math.hypot(w.r[0], w.r[1], w.r[2]))) });
  }
  function trajPos(tr, jd) { for (const L of tr.legs) if (jd <= L.j2) return L.f((jd - L.j1) * 86400); return null; }
  const crafts = OBJ.filter(o => o.traj);
  function updateTraj(D) {
    const k = smooth(0.4 * AU, 2.5 * AU, D) * (1 - smooth(900 * AU, 4000 * AU, D));
    for (const o of crafts) {
      const tr = prepTraj(o), l = tr.line;
      l.visible = OPT.orbits && k > 0.01 && !o._pre && !GV.on;
      if (!l.visible) continue;
      const arr = l.geometry.attributes.position.array; let n = 0;
      for (let i = 0; i < tr.jds.length && tr.jds[i] < JD; i++) { const q = tr.pts[i]; arr[n * 3] = (q[0] - camW[0]) / D; arr[n * 3 + 1] = (q[1] - camW[1]) / D; arr[n * 3 + 2] = (q[2] - camW[2]) / D; n++; }
      arr[n * 3] = (o.pos[0] - camW[0]) / D; arr[n * 3 + 1] = (o.pos[1] - camW[1]) / D; arr[n * 3 + 2] = (o.pos[2] - camW[2]) / D; n++;
      l.geometry.setDrawRange(0, n); l.geometry.attributes.position.needsUpdate = true;
      l.material.opacity = (o === sel ? 0.9 : 0.42) * k; l.material.color.setHex(o === sel ? 0xf0c987 : 0xc89a62);
    }
  }
  const fmtDay = iso => { const d = new Date(iso); return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; };
  function replayTrip(o) {
    const tr = prepTraj(o); TM.ms = Date.parse(o.traj[0][0]) - 3 * 864e5; TM.si = 5; TM.dir = 1; TM.paused = false; $("tplay").textContent = "一時停止";
    select(o, false); flyTo(byId.sun, tr.far * 2.8, undefined, 0.8);
  }

  /* ---------- 地上から見た空 ---------- */
  const PLACES = [["岡山", 34.66, 133.92], ["札幌", 43.06, 141.35], ["東京", 35.68, 139.77], ["那覇", 26.21, 127.68], ["シンガポール(赤道付近)", 1.29, 103.85], ["シドニー(南半球)", -33.87, 151.21], ["ハワイ島マウナケア山頂", 19.82, -155.47], ["チリ・アタカマ砂漠", -24.63, -70.4], ["南極・昭和基地", -69.0, 39.58], ["北極点", 89.99, 0]];
  const GV_IDS = new Set(["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "sirius", "canopus", "arcturus", "vega", "capella", "rigel", "procyon", "betelgeuse", "altair", "aldebaran", "antares", "spica", "pollux", "fomalhaut", "deneb", "regulus", "polaris", "acen", "pleiades", "hyades", "orion", "m31", "lmc", "smc", "omegacen", "sgra"]);
  const gvSaved = store.get("gv", null);
  const GV = { on: false, place: gvSaved ? gvSaved.place : PLACES[0][0], lat: gvSaved ? gvSaved.lat : PLACES[0][1], lon: gvSaved ? gvSaved.lon : PLACES[0][2], az: Math.PI, alt: 0.42, fov: 70, va: 0, vl: 0, D: 1e7,
    U: new T.Vector3(), N: new T.Vector3(), E: new T.Vector3(), look: new T.Vector3(), sh: 0, night: 1, saved: null, dome: null, ground: null };
  const COMPASS = ["北", "北北東", "北東", "東北東", "東", "東南東", "南東", "南南東", "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西"];
  const compass = az => COMPASS[Math.round(((az / RAD % 360) + 360) % 360 / 22.5) % 16];
  function gvBasis() {
    const lst = (280.46061837 + 360.98564736629 * (JD - 2451545) + GV.lon) * RAD, la = GV.lat * RAD;
    const cl = Math.cos(la), sl = Math.sin(la), c = Math.cos(lst), sn = Math.sin(lst);
    GV.U.fromArray(A.eq2ecl(cl * c, cl * sn, sl)); GV.N.fromArray(A.eq2ecl(-sl * c, -sl * sn, cl)); GV.E.fromArray(A.eq2ecl(-sn, c, 0));
  }
  const gvDir = (az, alt, out) => out.copy(GV.N).multiplyScalar(Math.cos(alt) * Math.cos(az)).addScaledVector(GV.E, Math.cos(alt) * Math.sin(az)).addScaledVector(GV.U, Math.sin(alt));
  function gvAltAz(p) { // 世界座標の点 → [方位, 高度]
    const x = p[0] - camW[0], y = p[1] - camW[1], z = p[2] - camW[2], l = Math.hypot(x, y, z) || 1;
    const u = (x * GV.U.x + y * GV.U.y + z * GV.U.z) / l, n = (x * GV.N.x + y * GV.N.y + z * GV.N.z) / l, e = (x * GV.E.x + y * GV.E.y + z * GV.E.z) / l;
    return [Math.atan2(e, n), Math.asin(Math.max(-1, Math.min(1, u)))];
  }
  function gvFov(f) { GV.fov = Math.max(15, Math.min(110, f)); camera.fov = GV.fov; camera.updateProjectionMatrix(); pxPerRad = (H / 2) / Math.tan(camera.fov * RAD / 2); lastHud = 0; }
  function groundCamera() {
    gvBasis();
    const e = byId.earth.pos, r = byId.earth.R + 30;
    camW[0] = e[0] + GV.U.x * r; camW[1] = e[1] + GV.U.y * r; camW[2] = e[2] + GV.U.z * r;
    cam.dist = GV.D;
    if (!drag.active) { GV.az += GV.va; GV.alt += GV.vl; GV.va *= 0.9; GV.vl *= 0.9; }
    if (angAnim) { let t = Math.max(0, Math.min(1, (performance.now() - angAnim.t0) / angAnim.dur)); t = t * t * (3 - 2 * t);
      GV.az = angAnim.az0 + A.wrapPi(angAnim.az1 - angAnim.az0) * t; GV.alt = angAnim.el0 + (angAnim.el1 - angAnim.el0) * t; if (t >= 1) angAnim = null; }
    GV.alt = Math.max(-0.35, Math.min(1.56, GV.alt));
    gvDir(GV.az, GV.alt, GV.look);
    camera.position.set(0, 0, 0); camera.up.copy(GV.U); camera.lookAt(GV.look.x, GV.look.y, GV.look.z); camera.updateMatrixWorld(true);
    const sp = byId.sun.pos, sx = sp[0] - camW[0], sy = sp[1] - camW[1], sz = sp[2] - camW[2], sl = Math.hypot(sx, sy, sz);
    GV.sh = (sx * GV.U.x + sy * GV.U.y + sz * GV.U.z) / sl;
    GV.night = 1 - smooth(-0.21, -0.02, GV.sh);
    if (GV.dome) { const u = GV.dome.material.uniforms; u.uU.value.copy(GV.U); u.uS.value.set(sx / sl, sy / sl, sz / sl); const g = GV.ground.material.uniforms; g.uU.value.copy(GV.U); g.uN.value.copy(GV.N); g.uE.value.copy(GV.E); g.uDay.value = smooth(-0.15, 0.1, GV.sh); }
  }
  const DOME_VS = `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`;
  const DOME_FS = `uniform vec3 uU;uniform vec3 uS;varying vec3 vDir;
void main(){vec3 v=normalize(vDir);float h=dot(v,uU),sh=dot(uS,uU),mu=dot(v,uS);
  float day=smoothstep(-.12,.12,sh),twi=smoothstep(-.32,-.02,sh)*(1.-smoothstep(.03,.32,sh)),hh=max(h,0.),g=pow(1.-hh,4.);
  vec3 zen=mix(vec3(.004,.006,.017),vec3(.09,.24,.6),day),hor=mix(vec3(.014,.018,.038),vec3(.5,.64,.84),day);
  vec3 col=mix(zen,hor,g);
  vec3 sH=normalize(uS-sh*uU+1e-5),vH=normalize(v-h*uU+1e-5);float side=.5+.5*dot(sH,vH);
  col+=vec3(1.,.42,.14)*twi*pow(side,3.)*pow(1.-hh,7.)*1.15+vec3(.3,.2,.42)*twi*pow(1.-hh,2.)*.28*(1.-day);
  col+=vec3(1.,.9,.75)*day*(pow(max(mu,0.),90.)*.7+pow(max(mu,0.),6.)*.1);
  gl_FragColor=vec4(col,1.);\n#include <logdepthbuf_fragment>\n}`;
  const GROUND_FS = `uniform vec3 uU;uniform vec3 uN;uniform vec3 uE;uniform float uDay;varying vec3 vDir;
void main(){vec3 v=normalize(vDir);float h=dot(v,uU),az=atan(dot(v,uE),dot(v,uN));
  float hill=.006+.011*(sin(az*3.+1.3)*.5+.5)+.006*sin(az*7.+.4)+.003*sin(az*19.+2.1)+.0015*sin(az*41.+.7);
  if(h>hill)discard;
  vec3 c=mix(vec3(.007,.009,.014),vec3(.045,.06,.045),uDay);c+=vec3(.015,.018,.03)*(1.-uDay)*smoothstep(-.12,hill,h);
  gl_FragColor=vec4(c,1.);\n#include <logdepthbuf_fragment>\n}`;
  function gvInitMeshes() {
    if (GV.dome) return;
    const geo = new T.SphereGeometry(1, 64, 32);
    GV.dome = new T.Mesh(geo, G.SMat({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: { uU: { value: new T.Vector3() }, uS: { value: new T.Vector3() } }, side: T.BackSide, transparent: true, depthWrite: false }));
    GV.dome.scale.setScalar(2e6); GV.dome.renderOrder = -200; GV.dome.frustumCulled = false;
    GV.ground = new T.Mesh(geo, G.SMat({ vertexShader: DOME_VS, fragmentShader: GROUND_FS, uniforms: { uU: { value: new T.Vector3() }, uN: { value: new T.Vector3() }, uE: { value: new T.Vector3() }, uDay: { value: 0 } }, side: T.BackSide, transparent: true, depthWrite: false, depthTest: false }));
    GV.ground.scale.setScalar(3); GV.ground.renderOrder = 60; GV.ground.frustumCulled = false;
    scene.add(GV.dome); scene.add(GV.ground);
  }
  function gvLookDefault() { return { az: GV.lat >= 0 ? Math.PI : 0, el: 0.42 }; }
  function setGround(on) {
    if (on === GV.on) return;
    if (on) endTour();
    if (on) {
      setCompare(false); setFree(false); fly = null; angAnim = null; gvInitMeshes();
      GV.saved = { target: cam.target.slice(), focus: cam.focus, dist: cam.dist, az: cam.az, el: cam.el };
      cam.focus = null; GV.on = true; computePositions(); gvBasis();
      camW[0] = byId.earth.pos[0]; camW[1] = byId.earth.pos[1]; camW[2] = byId.earth.pos[2];
      let a = gvLookDefault();
      if (sel && GV_IDS.has(sel.id)) { const [az, alt] = gvAltAz(sel.pos); if (alt > 0) a = { az, el: Math.min(1.2, alt + 0.05) }; }
      GV.az = a.az; GV.alt = a.el; GV.va = GV.vl = 0; gvFov(GV.fov);
    } else {
      GV.on = false; const sv = GV.saved; if (sv) { cam.target = sv.target; cam.focus = sv.focus; cam.dist = sv.dist; cam.az = sv.az; cam.el = sv.el; }
      camera.fov = 50; resize(); angAnim = null;
    }
    if (GV.dome) { GV.dome.visible = on; GV.ground.visible = on; }
    document.body.classList.toggle("mode-ground", on); $("ground-btn").setAttribute("aria-pressed", String(on)); $("groundbar").hidden = !on; lastHud = 0;
    if (sel) select(sel, false);
  }
  function gvSetPlace(name, lat, lon) {
    GV.place = name; GV.lat = Math.max(-89.99, Math.min(89.99, lat)); GV.lon = ((lon + 540) % 360) - 180;
    store.set("gv", { place: GV.place, lat: GV.lat, lon: GV.lon }); gvSyncUI(); lastHud = 0;
  }
  function gvSyncUI() {
    const ps = $("gv-place"); ps.value = PLACES.some(p => p[0] === GV.place) ? GV.place : "custom";
    $("gv-lat").value = GV.lat.toFixed(2); $("gv-lon").value = GV.lon.toFixed(2);
  }
  { const ps = $("gv-place"); ps.innerHTML = PLACES.map(p => `<option value="${esc(p[0])}">${esc(p[0])}</option>`).join("") + '<option value="custom">緯度・経度を入力</option>';
    ps.onchange = () => { const p = PLACES.find(q => q[0] === ps.value); if (p) gvSetPlace(p[0], p[1], p[2]); else { GV.place = "指定した地点"; $("gv-lat").focus(); } };
    const ll = () => { const la = parseFloat($("gv-lat").value), lo = parseFloat($("gv-lon").value); if (isFinite(la) && isFinite(lo)) gvSetPlace("指定した地点", la, lo); };
    $("gv-lat").onchange = ll; $("gv-lon").onchange = ll; gvSyncUI();
    $("groundbar").querySelectorAll("button[data-az]").forEach(b => b.onclick = () => { const z = b.dataset.az; angAnim = { az0: GV.az, el0: GV.alt, az1: z === "up" ? GV.az : +z * RAD, el1: z === "up" ? 1.5 : 0.42, t0: performance.now(), dur: 700 }; });
    $("ground-btn").onclick = () => setGround(!GV.on); $("gv-exit").onclick = () => setGround(false); }
  function drawCompass() {
    octx.textAlign = "center"; octx.textBaseline = "middle"; const v = new T.Vector3();
    for (let i = 0; i < 8; i++) {
      const az = i * Math.PI / 4; gvDir(az, -0.022, v); if (!inFront(v.x, v.y, v.z)) continue; const p = project(v.x, v.y, v.z); if (!p) continue;
      const main = i % 2 === 0; octx.font = `${main ? 700 : 500} ${main ? 15 : 11.5}px "M PLUS 2", "Hiragino Sans", sans-serif`;
      octx.lineWidth = 3; octx.strokeStyle = "rgba(3,3,10,.8)"; const t = COMPASS[i * 2]; octx.strokeText(t, p[0], p[1]); octx.fillStyle = main ? "#f0c987" : "#b9a77f"; octx.fillText(t, p[0], p[1]);
    }
    octx.textAlign = "start";
  }

  /* ---------- 大きさ比べ ---------- */
  const CMP_IDS = ["pluto", "moon", "mercury", "titan", "ganymede", "mars", "siriusb", "venus", "earth", "neptune", "uranus", "saturn", "jupiter", "trappist1", "proxima", "sun", "sirius", "vega", "arcturus", "polaris", "aldebaran", "rigel", "deneb", "antares", "betelgeuse", "vycma"];
  const CMP = { on: false, s: 0, sv: 0, goal: null, items: null, scene: null, light: new T.Vector3(-0.7, 0.32, 0.64).normalize(), last: -1 };
  function cmpInit() {
    if (CMP.items) return;
    CMP.scene = new T.Scene();
    let x = 0, prev = null;
    CMP.items = CMP_IDS.map(id => byId[id]).filter(Boolean).sort((a, b) => a.R - b.R).map((o, i) => {
      const v = o.v, ext = o.R * (v.ring === "saturn" ? 2.35 : v.t === "star" || v.t === "sun" ? 1.3 : 1.08);
      if (prev) x += prev.ext + ext * 1.2;
      const it = { o, ext, x, i, inst: undefined }; prev = it; return it;
    });
  }
  const cmpIndex = o => CMP.items.findIndex(it => it.o === o);
  function setCompare(on) {
    if (on === CMP.on) return;
    if (on) endTour();
    if (on) {
      setGround(false); setFree(false); fly = null; cmpInit();
      const k = sel ? cmpIndex(sel) : -1; CMP.s = k >= 0 ? k : cmpIndex(byId.earth); CMP.goal = null; CMP.sv = 0;
      CMP.scene.add(sky.root); sky.setFade(0.55); sky.root.children[0].visible = false; sky.root.children[1].visible = true;
    } else { scene.add(sky.root); }
    CMP.on = on; document.body.classList.toggle("mode-cmp", on);
    $("cmp-btn").setAttribute("aria-pressed", String(on)); $("cmpbar").hidden = !on; lastHud = 0;
  }
  function cmpGo(i) { CMP.sv = 0; CMP.goal = Math.max(0, Math.min(CMP.items.length - 1, i)); }
  const cmpQ = { zy: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0)), tilt: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.38), spin: new T.Quaternion() };
  function cmpFrame(dt) {
    const n = CMP.items.length;
    if (CMP.goal !== null) { const d = CMP.goal - CMP.s; CMP.s += d * Math.min(1, dt * 3.4); if (Math.abs(d) < 0.001) { CMP.s = CMP.goal; CMP.goal = null; } }
    else if (!drag.active) { CMP.s += CMP.sv; CMP.sv *= 0.88; }
    CMP.s = Math.max(0, Math.min(n - 1, CMP.s));
    const i = Math.min(n - 2, Math.floor(CMP.s)), f = CMP.s - i, g = f * f * (3 - 2 * f), a = CMP.items[i], b = CMP.items[i + 1];
    const X = a.x + (b.x - a.x) * g, R = Math.exp(Math.log(a.ext) + (Math.log(b.ext) - Math.log(a.ext)) * f);
    const asp = Math.min(1, W / H), D = R * 3.1 / asp;
    camera.position.set(0, 0, 0); camera.up.set(0, 1, 0); camera.lookAt(0, 0, -1); camera.updateMatrixWorld(true);
    fr.days = DAYS; fr.anim = TM.anim; fr.px = pxPerRad; fr.camQ.copy(camera.quaternion); fr.alpha = 1; fr.maxPx = 48;
    screenItems = []; createBudget = 2;
    const halfW = Math.tan(camera.fov * RAD / 2) * camera.aspect * 1.08, labels = [];
    for (const it of CMP.items) {
      const o = it.o, sx = (it.x - X) / D, pr = o.R / D * pxPerRad;
      const vis = pr > 0.3 && Math.abs(sx) - it.ext / D < halfW;
      if (vis && it.inst === undefined && createBudget-- > 0) { try { it.inst = G.makeBody(o, Q); } catch (e) { console.error(o.id, e); it.inst = null; } if (it.inst) { CMP.scene.add(it.inst.root); if (it.inst.glow) { it.inst.glow.mesh.scale.setScalar(2.3); it.inst.glow.u.uStrength.value *= 0.5; } } }
      if (it.inst) {
        const r = it.inst.root; r.visible = vis;
        if (vis) {
          r.position.set(sx, 0, -1); r.scale.setScalar(o.R / D);
          cmpQ.spin.setFromAxisAngle(new T.Vector3(0, 0, 1), TM.anim * (o.v.t === "planet" ? 0.12 : 0.03));
          r.quaternion.copy(cmpQ.tilt).multiply(cmpQ.zy).multiply(cmpQ.spin);
          fr.sun.set(sx + CMP.light.x * 1e4, CMP.light.y * 1e4, -1 + CMP.light.z * 1e4);
          it.inst.update(fr); if (it.inst.sU) it.inst.sU.uBright.value *= 0.82;
        }
      }
      if (vis && pr > 1.5) {
        const c = project(sx, 0, -1), bt = project(sx, -o.R / D, -1);
        if (c && bt) { screenItems.push({ o, x: c[0], y: c[1], r: Math.max(pr, 8) }); labels.push({ o, x: c[0], y: bt[1] + (pr > 14 ? 16 : 12), pr }); }
      }
    }
    post.render(CMP.scene, camera);
    drawCmpLabels(labels);
    const k = Math.round(CMP.s);
    if (k !== CMP.last) { CMP.last = k; const o = CMP.items[k].o; if (SND) SND.event("size", { R: o.R }); $("cmp-name").textContent = o.n; $("cmp-meta").textContent = `${k + 1} / ${n} ・ ${cmpSize(o)}`; }
    const now = performance.now();
    if (now - lastHud > 150) { lastHud = now; elCenter.textContent = "大きさ比べ(実際の大きさの比率)"; elWidth.textContent = "画面の高さ 約 " + fmtD(2 * D * Math.tan(camera.fov * RAD / 2)); elLook.hidden = true; if (sel) liveFacts(); }
  }
  function cmpSize(o) {
    const d = 2 * o.R / 1e3, e = o.R / byId.earth.R, s = o.R / A.RSUN;
    if (o.R < 2e8) return `直径 ${ja(d)} km(地球の${num(e)}倍)`;
    return `直径 約${ja(d)} km(太陽の約${num(s)}倍)`;
  }
  function drawCmpLabels(labels) {
    octx.clearRect(0, 0, W, H); placed.length = 0;
    labels.sort((a, b) => b.pr - a.pr);
    const f1 = W < 600 ? 12.5 : 14, f2 = W < 600 ? 10.5 : 11.5;
    for (const L of labels) {
      const t1 = L.o.n, t2 = cmpSize(L.o);
      octx.font = `600 ${f1}px "M PLUS 2", "Hiragino Sans", "Yu Gothic UI", sans-serif`; const w1 = octx.measureText(t1).width;
      const small = L.pr < 14;
      octx.font = `400 ${f2}px "Jost", "M PLUS 2", sans-serif`; const w2 = small ? 0 : octx.measureText(t2).width;
      const w = Math.max(w1, w2), R = [L.x - w / 2 - 4, L.y - 9, w + 8, small ? 18 : 34];
      if (R[0] > W || R[0] + R[2] < 0 || R[1] > H) continue;
      if (placed.some(p => R[0] < p[0] + p[2] && R[0] + R[2] > p[0] && R[1] < p[1] + p[3] && R[1] + R[3] > p[1])) continue;
      placed.push(R); octx.textAlign = "center"; octx.textBaseline = "middle"; octx.lineWidth = 3.2; octx.strokeStyle = "rgba(3,3,10,.85)";
      const on = L.o === sel;
      octx.font = `600 ${f1}px "M PLUS 2", "Hiragino Sans", "Yu Gothic UI", sans-serif`; octx.strokeText(t1, L.x, L.y); octx.fillStyle = on ? "#f0c987" : "#ecebf6"; octx.fillText(t1, L.x, L.y);
      if (!small) { octx.font = `400 ${f2}px "Jost", "M PLUS 2", sans-serif`; octx.strokeText(t2, L.x, L.y + 16); octx.fillStyle = "#a9a6d6"; octx.fillText(t2, L.x, L.y + 16); }
      screenItems.push({ o: L.o, rect: R });
    }
    octx.textAlign = "start";
  }
  $("cmp-btn").onclick = () => setCompare(!CMP.on);
  $("cmp-exit").onclick = () => setCompare(false);
  $("cmp-prev").onclick = () => cmpGo(Math.round(CMP.s) - 1);
  $("cmp-next").onclick = () => cmpGo(Math.round(CMP.s) + 1);

  /* ---------- 開始 ---------- */
  window.addEventListener("resize", resize);
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize(); computePositions();
  { const e = byId.earth.pos; cam.az = DEF_AZ = Math.atan2(-e[1], -e[0]) - 0.75; cam.el = 0.3; }
  buildList(""); showIntro();
  if (!applyHash()) { select(byId.earth, false); }
  if (coarse) { panel.classList.add("min"); $("toggle").textContent = "解説をひらく"; $("toggle").setAttribute("aria-expanded", "false"); }
  $("loading").remove();
  window.__cosmos = { earthView, PHOTOS, photoInst, projW: p => project((p[0] - camW[0]) / cam.dist, (p[1] - camW[1]) / cam.dist, (p[2] - camW[2]) / cam.dist), cam, TM, flyTo, byId, select, OPT, setFree, moveKeys, CMP, setCompare, cmpGo, GV, setGround, gvSetPlace, TOUR, startTour, endTour, tourGo, step: (t) => { fly && (fly.t0 = -1e9); frame(t, true); } };
  if (!/[?&]test/.test(location.search)) requestAnimationFrame(frame);
})();
