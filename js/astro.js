/* 天体の位置計算(ケプラー軌道・座標変換・自転) */
"use strict";
(function () {
  const A = {};
  A.AU = 1.495978707e11; A.LY = 9.4607304725808e15; A.PC = 3.0856775814913673e16;
  A.KM = 1e3; A.C = 299792458; A.RSUN = 6.957e8; A.MLY = 1e6 * A.LY; A.GLY = 1e9 * A.LY;
  const RAD = Math.PI / 180, EPS = 23.4392911 * RAD, ce = Math.cos(EPS), se = Math.sin(EPS);
  A.RAD = RAD;
  A.jd = ms => ms / 864e5 + 2440587.5;
  A.msFromJd = jd => (jd - 2440587.5) * 864e5;
  A.byear = y => 2451545.0 + (y - 2000) * 365.25; // 年 → ユリウス日(概算)

  /* 赤道座標 → 黄道座標 */
  A.eq2ecl = (x, y, z) => [x, y * ce + z * se, -y * se + z * ce];
  A.radecDir = (raH, dec) => { const a = raH * 15 * RAD, d = dec * RAD; return A.eq2ecl(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); };
  A.radec = (raH, dec, dist) => A.radecDir(raH, dec).map(v => v * dist);
  /* 銀河座標 → 黄道座標 (J2000) */
  const GT = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
  A.gal2ecl = (x, y, z) => A.eq2ecl(GT[0][0] * x + GT[1][0] * y + GT[2][0] * z, GT[0][1] * x + GT[1][1] * y + GT[2][1] * z, GT[0][2] * x + GT[1][2] * y + GT[2][2] * z);
  A.GX = A.gal2ecl(1, 0, 0); A.GY = A.gal2ecl(0, 1, 0); A.GZ = A.gal2ecl(0, 0, 1);
  /* 赤道座標系の天の北極(黄道座標) */
  A.NCP = A.eq2ecl(0, 0, 1);

  /* ケプラー方程式 */
  A.solveE = (M, e) => { // ニュートン法(初期値と刻みを安全側に制限)、収束しなければ二分法
    let E = M + 0.85 * e * (Math.sin(M) >= 0 ? 1 : -1);
    for (let i = 0; i < 60; i++) {
      let d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      if (d > 0.5) d = 0.5; else if (d < -0.5) d = -0.5;
      E -= d; if (Math.abs(d) < 1e-13) return E;
    }
    let lo = M - e - 0.01, hi = M + e + 0.01;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (mid - e * Math.sin(mid) - M > 0) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  };
  A.basis = (I, w, O) => {
    const ci = Math.cos(I), si = Math.sin(I), cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O);
    return { P: [cw * cO - sw * sO * ci, cw * sO + sw * cO * ci, sw * si], Q: [-sw * cO - cw * sO * ci, -sw * sO + cw * cO * ci, cw * si] };
  };
  A.orbitPoint = (o, E) => {
    const x = o.a * (Math.cos(E) - o.e), y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
    return [x * o.P[0] + y * o.Q[0], x * o.P[1] + y * o.Q[1], x * o.P[2] + y * o.Q[2]];
  };
  const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  A.wrapPi = wrapPi;
  /* ---------- 探査機の軌道: ランベルト問題と円錐曲線 ---------- */
  A.MU_SUN = 1.32712440018e20;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => Math.hypot(a[0], a[1], a[2]);
  const stS = z => { if (Math.abs(z) < 1e-6) return 1 / 6 - z / 120; if (z > 0) { const q = Math.sqrt(z); return (q - Math.sin(q)) / (q * q * q); } const q = Math.sqrt(-z); return (Math.sinh(q) - q) / (q * q * q); };
  const stC = z => { if (Math.abs(z) < 1e-6) return 0.5 - z / 24; if (z > 0) return (1 - Math.cos(Math.sqrt(z))) / z; return (Math.cosh(Math.sqrt(-z)) - 1) / (-z); };
  /* r1 から r2 へ dt 秒で進む順行の軌道の、出発時の速度(普遍変数法) */
  A.lambert = (r1, r2, dt, mu) => {
    mu = mu || A.MU_SUN;
    const R1 = nrm(r1), R2 = nrm(r2), cz = cross(r1, r2)[2];
    let th = Math.acos(Math.max(-1, Math.min(1, dot(r1, r2) / (R1 * R2)))); if (cz < 0) th = 2 * Math.PI - th;
    const Ak = Math.sin(th) * Math.sqrt(R1 * R2 / (1 - Math.cos(th))), sm = Math.sqrt(mu);
    const yz = z => R1 + R2 + Ak * (z * stS(z) - 1) / Math.sqrt(stC(z));
    const F = z => { const y = yz(z); if (y < 0) return -Infinity; return Math.pow(y / stC(z), 1.5) * stS(z) + Ak * Math.sqrt(y) - sm * dt; };
    let lo = -1, hi = 4 * Math.PI * Math.PI - 1e-9;
    while (F(lo) > 0 && lo > -4e5) lo *= 2;
    for (let i = 0; i < 300; i++) { const m = (lo + hi) / 2; if (F(m) > 0) hi = m; else lo = m; }
    const z = (lo + hi) / 2, y = yz(z), f = 1 - y / R1, g = Ak * Math.sqrt(y / mu);
    return [(r2[0] - f * r1[0]) / g, (r2[1] - f * r1[1]) / g, (r2[2] - f * r1[2]) / g];
  };
  /* 位置と速度から円錐曲線(楕円・双曲線)を作り、任意の時刻の位置を返す */
  A.conic = (r, v, t0, mu) => {
    mu = mu || A.MU_SUN;
    const h = cross(r, v), hn = nrm(h), R = nrm(r), vc = cross(v, h);
    const ev = [vc[0] / mu - r[0] / R, vc[1] / mu - r[1] / R, vc[2] / mu - r[2] / R], e = nrm(ev);
    const a = 1 / (2 / R - dot(v, v) / mu);
    const P = [ev[0] / e, ev[1] / e, ev[2] / e], W = [h[0] / hn, h[1] / hn, h[2] / hn], Q = cross(W, P);
    const nu = Math.atan2(dot(r, Q), dot(r, P));
    let M0, n;
    if (e < 1) { const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2)); M0 = E - e * Math.sin(E); n = Math.sqrt(mu / (a * a * a)); }
    else { const H = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)); M0 = e * Math.sinh(H) - H; n = Math.sqrt(mu / (-a * -a * -a)); }
    return t => {
      const M = M0 + n * (t - t0); let x, y;
      if (e < 1) { const E = A.solveE(M, e); x = a * (Math.cos(E) - e); y = a * Math.sqrt(1 - e * e) * Math.sin(E); }
      else { let lo = -60, hi = 60; for (let i = 0; i < 90; i++) { const m = (lo + hi) / 2; if (e * Math.sinh(m) - m - M > 0) hi = m; else lo = m; } const H = (lo + hi) / 2; x = -a * (e - Math.cosh(H)); y = -a * Math.sqrt(e * e - 1) * Math.sinh(H); }
      return [P[0] * x + Q[0] * y, P[1] * x + Q[1] * y, P[2] * x + Q[2] * y];
    };
  };


  /* 惑星の近似軌道要素 (JPL, 1800–2050年) a,e,I,L,ϖ,Ω と1世紀あたりの変化 */
  const EL = {
    mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    pluto: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684, -0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482]
  };
  A.planetOrbit = (k, jd) => {
    const T = (jd - 2451545) / 36525, v = EL[k];
    const a = (v[0] + v[6] * T) * A.AU, e = v[1] + v[7] * T, I = (v[2] + v[8] * T) * RAD, L = v[3] + v[9] * T, wb = v[4] + v[10] * T, O = (v[5] + v[11] * T) * RAD;
    const b = A.basis(I, wb * RAD - O, O);
    return { a, e, P: b.P, Q: b.Q, E: A.solveE(wrapPi((L - wb) * RAD), e) };
  };
  /* 月の軌道(地心・黄道、平均要素) */
  A.moonOrbit = jd => {
    const d = jd - 2451545;
    const O = (125.1228 - 0.0529538083 * d) * RAD, w = (318.0634 + 0.1643573223 * d) * RAD, M = (115.3654 + 13.0649929509 * d) * RAD;
    const b = A.basis(5.1454 * RAD, w, O);
    return { a: 384399e3, e: 0.0549, P: b.P, Q: b.Q, E: A.solveE(wrapPi(M), 0.0549) };
  };
  /* 一般の軌道要素 (度・AU)。lam/jd0 があれば、その日の日心黄経から平均近点角を逆算する */
  A.makeKep = p => {
    const e = p.e, I = p.i * RAD, O = p.O * RAD, w = p.w * RAD, b = A.basis(I, w, O), a = p.a * A.AU;
    const n = 2 * Math.PI / (365.25636 * Math.pow(p.a, 1.5)); // rad/日
    let M0, jd0;
    if (p.Tp !== undefined) { jd0 = p.Tp; M0 = 0; }
    else {
      jd0 = p.jd0;
      // 目標の黄経になる離心近点角を探す
      let best = 0, bd = 1e9;
      for (let k = 0; k < 3600; k++) {
        const E = k / 3600 * 2 * Math.PI, q = A.orbitPoint({ a: 1, e, P: b.P, Q: b.Q }, E);
        const lam = Math.atan2(q[1], q[0]), dd = Math.abs(wrapPi(lam - p.lam * RAD));
        if (dd < bd) { bd = dd; best = E; }
      }
      M0 = best - e * Math.sin(best);
    }
    return jd => ({ a, e, P: b.P, Q: b.Q, E: A.solveE(wrapPi(M0 + n * (jd - jd0)), e) });
  };

  /* 自転: IAUの自転軸 (赤経α0, 赤緯δ0) と本初子午線 W = W0 + Ẇ·d [度] */
  A.ROT = {
    sun: [286.13, 63.87, 84.176, 14.1844],
    mercury: [281.0103, 61.4155, 329.5988, 6.1385108],
    venus: [272.76, 67.16, 160.20, -1.4813688],
    earth: [0, 90, 190.147, 360.9856235],
    moon: [269.9949, 66.5392, 38.3213, 13.17635815],
    mars: [317.269, 54.432, 176.049, 350.891982443],
    jupiter: [268.057, 64.495, 284.95, 870.536],
    saturn: [40.589, 83.537, 38.90, 810.7939024],
    uranus: [257.311, -15.175, 203.81, -501.1600928],
    neptune: [299.36, 43.46, 249.978, 541.1397757],
    pluto: [132.993, -6.163, 302.695, 56.3625225]
  };
  /* 本体座標(z=自転軸)→黄道座標 の3x3行列 (行優先) */
  A.bodyMatrix = (alpha0, delta0, Wdeg) => {
    const rz = t => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
    const rx = t => { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; };
    const mul = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
    return mul(rx(-EPS), mul(rz((alpha0 + 90) * RAD), mul(rx((90 - delta0) * RAD), rz(Wdeg * RAD))));
  };
  A.poleDir = (alpha0, delta0) => A.radecDir(alpha0 / 15, delta0);

  /* 連星の相対軌道(視線方向の天球座標系での位置) */
  A.binaryOffset = (b, jd, dirToStar) => {
    // 天球の北(N)・東(E)単位ベクトル
    const s = dirToStar, ncp = A.NCP;
    const dot = ncp[0] * s[0] + ncp[1] * s[1] + ncp[2] * s[2];
    let N = [ncp[0] - dot * s[0], ncp[1] - dot * s[1], ncp[2] - dot * s[2]];
    const nl = Math.hypot(N[0], N[1], N[2]); N = N.map(v => v / nl);
    const Ee = [N[1] * s[2] - N[2] * s[1], N[2] * s[0] - N[0] * s[2], N[0] * s[1] - N[1] * s[0]];
    const M = wrapPi(2 * Math.PI * ((jd - A.byear(b.T)) / (b.P * 365.25))), E = A.solveE(M, b.e);
    const nu = 2 * Math.atan2(Math.sqrt(1 + b.e) * Math.sin(E / 2), Math.sqrt(1 - b.e) * Math.cos(E / 2));
    const r = b.a * A.AU * (1 - b.e * Math.cos(E)), i = b.i * RAD, O = b.O * RAD, u = b.w * RAD + nu;
    const xN = r * (Math.cos(u) * Math.cos(O) - Math.sin(u) * Math.sin(O) * Math.cos(i));
    const yE = r * (Math.cos(u) * Math.sin(O) + Math.sin(u) * Math.cos(O) * Math.cos(i));
    const zR = r * Math.sin(u) * Math.sin(i);
    return [xN * N[0] + yE * Ee[0] + zR * s[0], xN * N[1] + yE * Ee[1] + zR * s[1], xN * N[2] + yE * Ee[2] + zR * s[2]];
  };

  /* 色温度 → RGB (表示用の近似) */
  A.tempColor = T => {
    T = Math.max(1000, Math.min(40000, T)) / 100;
    let r, g, b;
    if (T <= 66) { r = 255; g = 99.4708025861 * Math.log(T) - 161.1195681661; b = T <= 19 ? 0 : 138.5177312231 * Math.log(T - 10) - 305.0447927307; }
    else { r = 329.698727446 * Math.pow(T - 60, -0.1332047592); g = 288.1221695283 * Math.pow(T - 60, -0.0755148492); b = 255; }
    const c = v => Math.max(0, Math.min(255, v)) / 255;
    return [c(r), c(g), c(b)];
  };
  /* B−V 色指数 → 温度 (Ballesteros) */
  A.bvTemp = bv => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

  window.Astro = A;
})();
