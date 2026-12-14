/* 宇宙論の計算と「光の旅」の説明文
   標準的な宇宙モデル(平坦なΛCDM、Planck 2018 に近い値)で、共動距離から
   赤方偏移・光が旅した時間・光が出たときの宇宙の年齢を求める。 */
"use strict";
(function () {
  const H0 = 67.66, OM = 0.3111, OR = 9.1e-5, OL = 1 - OM - OR;
  const HUB_T = 977.792e9 / H0;            // 1/H0 [年]
  const HUB_D = 2.99792458e5 / H0 * 3.26156e6; // c/H0 [光年]
  const N = 6000, LN0 = Math.log(1e-9);
  const lna = new Float64Array(N + 1), tA = new Float64Array(N + 1), dA = new Float64Array(N + 1);
  const E = a => Math.sqrt(OR / (a * a * a * a) + OM / (a * a * a) + OL);
  // t(a) = ∫ dln a / E ,  D(a) = ∫_a^1 dln a / (a E)
  let t = 0.5 * Math.exp(LN0) * Math.exp(LN0) / Math.sqrt(OR) * 0; // 放射優勢期の t ≈ a²/(2√Ωr)·(1/H0) は無視できるほど小さい
  t = Math.exp(2 * LN0) / (2 * Math.sqrt(OR));
  const h = -LN0 / N;
  let prevF = 1 / E(Math.exp(LN0)), prevG = prevF / Math.exp(LN0);
  const cumD = new Float64Array(N + 1);
  lna[0] = LN0; tA[0] = t; cumD[0] = 0;
  for (let i = 1; i <= N; i++) {
    const l = LN0 + i * h, a = Math.exp(l), f = 1 / E(a), g = f / a;
    t += 0.5 * h * (prevF + f); cumD[i] = cumD[i - 1] + 0.5 * h * (prevG + g);
    lna[i] = l; tA[i] = t; prevF = f; prevG = g;
  }
  for (let i = 0; i <= N; i++) dA[i] = cumD[N] - cumD[i];
  const AGE = tA[N] * HUB_T;                 // 宇宙の年齢 [年]
  const HORIZON = dA[0] * HUB_D;             // 粒子的地平面 [光年]

  /* 共動距離 [光年] → { z, look: 光が旅した時間[年], age: 光が出たときの宇宙の年齢[年], emitD: 光が出たときの距離[光年] } */
  function fromComoving(dly) {
    const x = dly / HUB_D;
    if (x <= 0) return { z: 0, look: 0, age: AGE, emitD: 0 };
    if (x >= dA[0]) return { z: Infinity, look: AGE, age: 0, emitD: 0 };
    let lo = 0, hi = N; // dA は i が増えると減る
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (dA[m] > x) lo = m; else hi = m; }
    const f = (dA[lo] - x) / (dA[lo] - dA[hi]), l = lna[lo] + f * (lna[hi] - lna[lo]), a = Math.exp(l);
    const ta = (tA[lo] + f * (tA[hi] - tA[lo])) * HUB_T;
    return { z: 1 / a - 1, look: AGE - ta, age: ta, emitD: dly * a };
  }

  /* ---------- 説明文 ---------- */
  const n3 = v => Number(v.toPrecision(3)).toLocaleString("ja-JP");
  function yrs(y) { // 年数を読みやすく
    const r = v => v < 10 ? Number(v.toFixed(1)).toLocaleString("ja-JP") : Math.round(v).toLocaleString("ja-JP");
    if (y >= 1e8) return "約" + r(y / 1e8) + "億年";
    if (y >= 1e4) return "約" + r(y / 1e4) + "万年";
    if (y >= 100) return "約" + Math.round(y).toLocaleString("ja-JP") + "年";
    return "約" + n3(y) + "年";
  }
  function lyText(ly) { return yrs(ly).replace(/年$/, "光年"); }
  const JP = [[2019, "令和"], [1989, "平成"], [1926, "昭和"], [1912, "大正"], [1868, "明治時代"], [1603, "江戸時代"], [1573, "安土桃山時代"], [1336, "室町時代"], [1185, "鎌倉時代"], [794, "平安時代"], [710, "奈良時代"], [592, "飛鳥時代"], [250, "古墳時代"], [-300, "弥生時代"], [-1000, "縄文時代の終わりから弥生時代の始まりのころ"], [-14000, "縄文時代"], [-1e9, "旧石器時代"]];
  const yearText = Y => Y >= 1 ? "西暦" + Math.round(Y) + "年ごろ" : "紀元前" + Math.round(1 - Y).toLocaleString("ja-JP") + "年ごろ";
  // 地球の歴史とくらべる(光が旅した時間 → そのころの地球)
  const EARTH = [
    [3e5, "現生人類(ホモ・サピエンス)がアフリカに現れたころ"],
    [2.6e6, "まだホモ・サピエンスはおらず、人類の祖先が石器を使っていた時代"],
    [7e6, "人類の祖先が、チンパンジーとの共通の祖先から分かれていったころ"],
    [6.6e7, "恐竜が絶滅したあと、哺乳類が栄えていった時代"],
    [2.52e8, "恐竜などが栄えた中生代"],
    [5.41e8, "生物が海から陸へ広がっていった古生代"],
    [2.4e9, "動物はまだおらず、生命は微生物が中心だった時代"],
    [4.0e9, "大気に酸素がほとんどなく、生命は微生物だけだった時代"],
    [4.57e9, "地球が生まれて間もないころ"]
  ];
  // 宇宙の歴史ページのどの時代か(光が出たときの宇宙の年齢 → 時代)
  const ERA = [
    [1e8, "dark", "暗黒時代"], [2.5e8, "firststars", "最初の星が生まれた時代"], [5e8, "galaxies", "最初の銀河の時代"],
    [1e9, "reion", "宇宙の再電離の時代"], [2.5e9, "milkyway", "銀河が育っていった時代"], [6e9, "noon", "星の誕生が最も盛んだった時代"],
    [9.2e9, "accel", "宇宙の膨張が加速に転じたころ"], [1e11, "solar", "太陽系が生まれたあとの時代"]
  ];

  /* o: 天体, d: 地球からの距離[m], year: 地図の年, LY: 1光年[m] */
  function story(o, d, year, LY, C) {
    if (o.id === "earth") return null;
    if (o.id === "cmb") return { lead: "全天から届くこの光は、宇宙誕生から約38万年後に、宇宙が透明になった瞬間に放たれました。私たちが見ることのできる最も古い光です。", rows: [["光が旅した時間", yrs(AGE - 3.8e5)], ["光が出たときの宇宙の年齢", "約38万歳"], ["赤方偏移", "z ≈ 1,090"], ["光が出たときの距離", "約4,200万光年"]], link: ["cmb", "宇宙の晴れ上がり"] };
    if (o.id === "horizon") return { lead: "ここは、宇宙が始まってから光が届きうる限界です。そこから出発した光は、宇宙の膨張に引き伸ばされながら約138億年かけて届くはずですが、宇宙が透明になる前の光は観測できません。", rows: [["宇宙の年齢", yrs(AGE)]], link: ["origin", "始まり"] };
    if (o.id === "darkages") return { lead: "宇宙の晴れ上がりから最初の星が生まれるまでの、光る天体がなかった時代です。この時代の水素が出す電波をとらえる観測が計画されています。", rows: [["光が出たときの宇宙の年齢", "約38万歳〜約1億歳"]], link: ["dark", "暗黒時代"] };
    if (o.id === "web") return null;
    const p = o.p[0], dly = d / LY;
    if (p !== "radec" && p !== "craft" && p !== "exo" && dly > 1) return null;
    const ls = d / C; // 光の秒数
    if (ls < 86400 * 2) {
      const m = Math.floor(ls / 60), s = Math.round(ls - m * 60);
      const t = ls < 60 ? `約${ls.toFixed(ls < 10 ? 1 : 0)}秒` : ls < 3600 ? `約${m}分${s ? s + "秒" : ""}` : `約${(ls / 3600).toFixed(1)}時間`;
      return { lead: `いま見ている${o.n}は、${t}前の姿です。光は1秒に約30万km進みますが、${o.n}からの光は地球に届くまでにそれだけかかります。`, rows: [] };
    }
    if (dly < 1e7) { // 天の川銀河とその近く: 光の速さで割るだけでよい
      const L = dly, Y = year - L, rows = [];
      let lead;
      if (L < 12000) {
        const era = JP.find(e => Y >= e[0])[1];
        rows.push(["光が出たのは", yearText(Y)]);
        lead = `いま見ている${o.n}の光は、${yearText(Y)}、日本では${era}に出発した光です。${o.n}がいまどうなっているかは、いま出ている光が届く${yrs(L)}後まで分かりません。`;
      } else {
        const e = EARTH.find(x => L < x[0]) || EARTH[EARTH.length - 1];
        lead = `いま見ている${o.n}の光は${yrs(L)}前に出発しました。そのころの地球は、${e[1]}です。`;
      }
      return { lead, rows };
    }
    // 宇宙論的な距離: 地図の距離は共動距離(いまの距離)
    const c = fromComoving(dly), rows = [["光が旅した時間", yrs(c.look)]];
    if (c.look > 5e8) rows.push(["光が出たときの宇宙の年齢", yrs(c.age).replace(/年$/, "歳")]);
    if (c.z > 0.05) rows.push(["赤方偏移", "z ≈ " + (c.z < 1 ? c.z.toFixed(2) : c.z < 10 ? c.z.toFixed(1) : Math.round(c.z))]);
    if (c.z > 0.1) rows.push(["光が出たときの距離", lyText(c.emitD)], ["いまの距離", lyText(dly)]);
    let lead;
    if (c.look < 4.57e9) {
      const e = EARTH.find(x => c.look < x[0]) || EARTH[EARTH.length - 1];
      lead = `いま見ている${o.n}の光は${yrs(c.look)}前に出発しました。そのころの地球は、${e[1]}です。`;
    } else lead = `この光が出発したのは${yrs(c.look)}前。太陽も地球もまだなく、宇宙は誕生から${yrs(c.age)}しかたっていない、${(ERA.find(x => c.age < x[0]) || ERA[ERA.length - 1])[2]}でした。`;
    if (c.z > 0.1) lead += "光が旅をしている間も宇宙は膨張を続けたため、いまの距離は、光が旅した時間よりずっと遠くなっています。";
    const era = c.look >= 4.57e9 ? (ERA.find(x => c.age < x[0]) || ERA[ERA.length - 1]) : null;
    return { lead, rows, link: era ? [era[1], era[2]] : null };
  }
  /* カメラの注視点までの距離から「この距離の光は何年前か」 */
  function lookAt(dly) { return dly < 1e7 ? dly : fromComoving(dly).look; }

  window.Cosmo = { AGE, HORIZON, fromComoving, story, lookAt, yrs };
})();
