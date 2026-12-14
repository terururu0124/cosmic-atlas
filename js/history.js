/* 「ハジマリから宇宙の現在まで」: データと描画 */
"use strict";
(function () {
  const AGE = 13.8e9;               // 宇宙の年齢 [年]
  const YS = 3.15576e7;             // 1年 [秒]
  /* 確からしさの区分 */
  const ST = {
    est: ["確立", "観測で確かめられている"],
    strong: ["有力", "有力な説・強い証拠がある"],
    hyp: ["仮説", "理論上の予想で、直接の証拠はまだない"],
    open: ["未解明", "何が起きたのか分かっていない"],
    debate: ["諸説あり", "複数の説が並び立っている"],
    obs: ["観測が進行中", "候補が見つかり始めている"]
  };
  /* t: 宇宙誕生からの時間 [秒]。temp: そのころの温度の目安 */
  const ERAS = [
    { id: "origin", t: 0, tl: "時間ゼロ", title: "始まり", temp: "不明", st: ["open", "debate"], col: "#ffffff",
      body: "宇宙の時間をさかのぼると、密度も温度も無限大になる一点(特異点)に行き着くように見えます。ただし、これは今の物理学の理論がそこでは使えなくなることを意味しているだけで、本当に「点」から始まったのかは分かっていません。",
      pts: ["「ビッグバンの前」に意味があるのかも未解明です。時間そのものがここで始まったとする考えのほか、収縮していた宇宙が反発したという説や、別の宇宙から泡のように生まれたという説などがあります。"], link: ["mysteries.html#before", "謎のページで詳しく"] },
    { id: "planck", t: 1e-43, tl: "10⁻⁴³ 秒", title: "プランク時代", temp: "10³² K", st: ["open"], col: "#fdfbff",
      body: "重力の効果と量子の効果が同じくらい強くなる、物理学で扱える限界の時代です。この時代を記述するには、一般相対性理論と量子力学を統一する「量子重力理論」が必要ですが、まだ完成していません。",
      pts: ["超ひも理論やループ量子重力理論などが候補として研究されていますが、どれも観測による裏付けはありません。"] },
    { id: "gut", t: 1e-36, tl: "10⁻⁴³〜10⁻³⁶ 秒", title: "大統一時代", temp: "10²⁸ K", st: ["hyp"], col: "#f4f0ff",
      body: "重力以外の3つの力(電磁気力・弱い力・強い力)が一つの力だった、とする「大統一理論」の時代です。宇宙が冷えるにつれて、まず強い力が分かれたと考えられています。",
      pts: ["大統一理論が予言する陽子の崩壊は、スーパーカミオカンデなどで探されていますが、まだ見つかっていません。この時代の出来事は仮説の段階です。"] },
    { id: "inflation", t: 1e-32, tl: "10⁻³⁶〜10⁻³² 秒", title: "インフレーション", temp: "急激に冷えたのち再加熱", st: ["strong"], col: "#e6e2ff",
      body: "ほんの一瞬のうちに、宇宙が少なくとも10の26乗倍という猛烈な勢いで膨張したとする理論です。宇宙がどこを見てもほぼ同じ温度であること、空間がほぼ平らであることを自然に説明でき、宇宙マイクロ波背景放射の温度のむらのパターンともよく合います。",
      pts: ["量子的な小さなゆらぎが引き伸ばされ、のちの銀河や銀河団の「種」になったと考えられています。", "一方、インフレーションを起こした場(インフラトン)の正体は不明です。決め手とされる「原始重力波」の痕跡はまだ見つかっておらず、2030年代打ち上げを目指す日本主導の衛星LiteBIRDなどが探します。"], link: ["mysteries.html#inflation", "謎のページで詳しく"] },
    { id: "electroweak", t: 1e-11, tl: "約1兆分の1秒", title: "電弱時代の終わり", temp: "約10¹⁵ K", st: ["strong"], col: "#d9e6ff",
      body: "ヒッグス場が値をもつようになり、電磁気力と弱い力が分かれました。このとき素粒子が質量を得たと考えられています。このエネルギーの領域は、大型加速器LHCの実験で直接調べられています。",
      pts: ["2012年に見つかったヒッグス粒子は、この仕組みが実際に働いている証拠です。"] },
    { id: "quark", t: 1e-6, tl: "100万分の1秒まで", title: "クォークのスープ", temp: "約10¹² K", st: ["est"], col: "#cfe0ff",
      body: "陽子や中性子はまだなく、その材料であるクォークとグルーオンが自由に飛び回る「クォーク・グルーオン・プラズマ」の状態でした。この状態は、重い原子核どうしを加速器で衝突させて実際に再現されています。",
      pts: [] },
    { id: "hadron", t: 1, tl: "100万分の1秒〜1秒", title: "陽子と中性子の誕生", temp: "約10¹⁰〜10¹² K", st: ["est", "open"], col: "#c6dcff",
      body: "宇宙が冷えてクォークが3つずつまとまり、陽子と中性子ができました。物質と反物質はほとんどが出会って消滅しましたが、物質が約10億個に1個だけ多かったため、その残りが今の星や私たちをつくっています。",
      pts: ["なぜ物質がわずかに多かったのかは、まだ分かっていません。"], link: ["mysteries.html#antimatter", "謎のページで詳しく"] },
    { id: "neutrino", t: 2, tl: "約1秒", title: "ニュートリノが自由になる", temp: "約10¹⁰ K", st: ["strong"], col: "#c2d8ff",
      body: "ニュートリノがほかの粒子とほとんど反応しなくなり、宇宙を自由に飛び回るようになりました。このときのニュートリノは今も「宇宙ニュートリノ背景」として宇宙を満たしているはずで、温度は約1.95 Kと予想されています。",
      pts: ["あまりにエネルギーが小さいため、直接の検出はまだできていません。宇宙マイクロ波背景放射の分析からは、その存在を示す間接的な証拠が得られています。"] },
    { id: "bbn", t: 180, tl: "約3分〜20分", title: "最初の元素づくり", temp: "約10⁹ K", st: ["est"], col: "#bcd3ff",
      body: "陽子と中性子が結びつき、ヘリウムなどの軽い原子核ができました(ビッグバン元素合成)。質量の割合で水素が約75%、ヘリウムが約25%、そのほかに重水素やリチウムがごくわずかです。この予測は、古い星やガスの観測とよく一致しています。",
      pts: ["ただしリチウム7だけは、古い星で見つかる量が予測の約3分の1しかなく、「リチウム問題」と呼ばれる未解決の課題です。", "炭素や酸素など、それより重い元素は、ずっと後に星の内部や星の爆発でつくられます。"], link: ["mysteries.html#lithium", "謎のページで詳しく"] },
    { id: "plasma", t: 3e5 * YS, tl: "20分〜38万年", title: "光が閉じ込められた時代", temp: "10⁹ K から 3,000 K へ", st: ["est"], col: "#ffd9a8",
      body: "原子核と電子がばらばらのプラズマ状態で、光は電子にぶつかってまっすぐ進めず、宇宙は霧の中のようでした。この間にダークマターの重力でわずかな密度のむらが育ち始め、プラズマの中を伝わる音の波(バリオン音響振動)が生まれました。",
      pts: ["この音の波の跡は、いまの銀河の分布に「約5億光年」のものさしとして残っており、宇宙の膨張の歴史を測るのに使われています。"] },
    { id: "cmb", t: 3.8e5 * YS, tl: "約38万年", title: "宇宙の晴れ上がり", temp: "約3,000 K", st: ["est"], col: "#ffb36b", map: "cmb",
      body: "温度が約3,000 Kまで下がり、電子が原子核に捕まって原子ができました。光がまっすぐ進めるようになった瞬間の光が、宇宙マイクロ波背景放射(CMB)として今も全天から届いています。",
      pts: ["宇宙の膨張で波長が約1,100倍に引き伸ばされ、現在の温度は2.725 Kです。", "CMBの温度には約10万分の1のむらがあり、これが銀河や銀河団のもとになりました。宇宙の年齢や成分の割合は、このむらの精密な分析から求められています。"] },
    { id: "dark", t: 1e8 * YS, tl: "38万年〜約1億年", title: "暗黒時代", temp: "数千 K から数十 K へ", st: ["strong"], col: "#6b4a5a", map: "darkages",
      body: "原子はできたものの、まだ光る星がなく、宇宙は真っ暗でした。その間もダークマターの重力でガスが集まり、最初の星が生まれる準備が進んでいました。",
      pts: ["この時代の水素が出す波長21 cmの電波をとらえ、暗黒時代の様子を地図にしようとする観測計画が進められています。"] },
    { id: "firststars", t: 1.5e8 * YS, tl: "約1億〜2億年?", title: "最初の星(種族III)", temp: "—", st: ["hyp", "obs"], col: "#9fb8ff",
      body: "水素とヘリウムだけからできた最初の世代の星が生まれたと考えられています。重い元素がないため冷えにくく、太陽の数十〜数百倍もの重さの星が多かったと予想されています。",
      pts: ["寿命が短く、遠く昔にしか存在しないため、直接の確実な観測はまだありません。2025年には、ジェイムズ・ウェッブ宇宙望遠鏡が観測した天体LAP1-Bが理論予測によく合う候補として報告されましたが、検証が続いています。", "生まれた時期についても、観測と理論の両面から議論が続いています。"], link: ["mysteries.html#firststars", "謎のページで詳しく"] },
    { id: "galaxies", t: 2.9e8 * YS, tl: "約3億年", title: "最初の銀河", temp: "—", st: ["est", "debate"], col: "#b8c8ff", map: "jades",
      body: "星が集まって最初の銀河ができました。ジェイムズ・ウェッブ宇宙望遠鏡は、ビッグバンから約3億年後の銀河JADES-GS-z14-0などを確認しています。",
      pts: ["予想よりも明るく大きな銀河がこの時代に多く見つかっており、銀河のでき方の理論を見直す必要があるのかどうか議論が続いています。"], link: ["mysteries.html#earlygalaxies", "謎のページで詳しく"] },
    { id: "reion", t: 6e8 * YS, tl: "約1億〜10億年", title: "宇宙の再電離", temp: "—", st: ["strong", "debate"], col: "#a9c4ff",
      body: "最初の星や銀河が放つ強い紫外線が、宇宙を満たしていた中性の水素を再び電離していきました。この時代はビッグバンから約10億年後までにほぼ終わったと考えられています。",
      pts: ["主役が小さな銀河の星だったのか、ブラックホールに落ち込むガスの輝きだったのか、いつ始まったのかは研究が続いています。"] },
    { id: "quasars", t: 7e8 * YS, tl: "約7億年", title: "巨大ブラックホールの成長", temp: "—", st: ["est", "open"], col: "#c9d6ff", map: "ulas",
      body: "ビッグバンから約7億年後には、太陽の約8億倍の質量のブラックホールをもつクエーサー(ULAS J1342+0928)がすでに輝いていました。",
      pts: ["これほど短い時間でどうやって巨大に育ったのかは未解明です。ウェッブ望遠鏡が見つけた「リトル・レッド・ドット」と呼ばれる赤くて小さな天体の正体も論争中です。"], link: ["mysteries.html#smbh", "謎のページで詳しく"] },
    { id: "milkyway", t: 1e9 * YS, tl: "数億〜十数億年", title: "天の川銀河の誕生", temp: "—", st: ["strong"], col: "#ffe2b0", map: "milkyway",
      body: "天の川銀河で最も古い星は130億年以上前に生まれたと見積もられています。天の川銀河は、小さな銀河を次々に取り込みながら大きく育ってきました。",
      pts: ["約100億年前には「ガイア・エンケラドス」と呼ばれる銀河との大きな合体があったことが、恒星の動きの分析から分かっています。"] },
    { id: "noon", t: 3.5e9 * YS, tl: "約30億〜40億年", title: "星の誕生のピーク(宇宙の正午)", temp: "—", st: ["est"], col: "#ffd38a",
      body: "宇宙全体で星が最も盛んに生まれた時代です。現在の星の誕生ペースは、このピークの10分の1程度にまで下がっています。",
      pts: [] },
    { id: "accel", t: 7.8e9 * YS, tl: "約78億年", title: "加速膨張の始まり", temp: "—", st: ["est", "open"], col: "#9fe6d8",
      body: "それまでは物質の重力で減速していた宇宙の膨張が、約60億年前から加速に転じました。1998年に遠くの超新星の観測から発見され、2011年のノーベル物理学賞につながりました。",
      pts: ["加速させているものは「ダークエネルギー」と呼ばれますが、正体は不明です。2025年に発表されたDESIの観測結果は、ダークエネルギーが時間とともに弱まっている可能性を示しましたが、まだ確定とはいえません。"], link: ["mysteries.html#darkenergy", "謎のページで詳しく"] },
    { id: "solar", t: 9.2e9 * YS, tl: "約92億年(今から約46億年前)", title: "太陽系の誕生", temp: "—", st: ["est"], col: "#ffcf6e", map: "sun",
      body: "天の川銀河の中のガスと塵の雲が縮み、太陽と惑星が生まれました。最古の隕石の成分の年代測定から、太陽系の誕生は約45億7千万年前と分かっています。",
      pts: ["太陽系の材料には、それ以前の星の爆発でつくられた元素が含まれています。近くの超新星が雲の収縮のきっかけになったという説もあります。"] },
    { id: "moon", t: 9.3e9 * YS, tl: "今から約45億年前", title: "月の誕生", temp: "—", st: ["strong", "debate"], col: "#d8d4cc", map: "moon",
      body: "原始の地球に火星ほどの大きさの天体(テイア)がぶつかり、飛び散った破片から月ができたとする「ジャイアント・インパクト説」が最も有力です。",
      pts: ["月と地球の岩石の成分がそっくりなことなど細部の説明には課題があり、衝突のしかたについては複数のモデルが提案されています。"] },
    { id: "life", t: 1e10 * YS, tl: "今から約40億〜35億年前", title: "地球の生命の誕生", temp: "—", st: ["debate"], col: "#7fd6a0", map: "earth",
      body: "確実な生命の痕跡として最も古いのは、約35億年前の微生物の化石やその活動の跡です。40億年以上前までさかのぼるという報告もありますが、評価は分かれています。",
      pts: ["生命がどこで生まれたか(深海の熱水噴出孔、陸上の温泉、宇宙から届いた材料など)は諸説あり、分かっていません。"], link: ["mysteries.html#life", "地球外生命の謎へ"] },
    { id: "oxygen", t: 1.14e10 * YS, tl: "今から約24億年前", title: "酸素の大増加", temp: "—", st: ["est"], col: "#8fd0ff",
      body: "光合成をするシアノバクテリアが増え、大気中に酸素がたまり始めました(大酸化イベント)。のちにオゾン層ができ、生命が陸に上がれる環境が整っていきます。",
      pts: [] },
    { id: "cambrian", t: 1.326e10 * YS, tl: "今から約5億4千万年前", title: "カンブリア爆発", temp: "—", st: ["est", "debate"], col: "#7fc8b0",
      body: "眼や硬い殻をもつ多様な動物が、地質学的には短い期間に一斉に現れました。",
      pts: ["急に多様化した理由は、酸素の増加、眼の誕生による捕食関係の変化、遺伝子の仕組みの進化など諸説あります。"] },
    { id: "dino", t: 13.734e9 * YS, tl: "今から約6,600万年前", title: "恐竜の絶滅", temp: "—", st: ["strong"], col: "#e0a070",
      body: "直径約10 kmの小惑星がメキシコのユカタン半島付近に衝突し、恐竜を含む多くの生物が絶滅しました。衝突でできたチクシュルーブ・クレーターが見つかっています。",
      pts: ["同じ時期にインドで起きた大規模な火山活動がどの程度影響したかについては、議論があります。"] },
    { id: "human", t: 13.7997e9 * YS, tl: "今から約30万年前", title: "人類(ホモ・サピエンス)の登場", temp: "—", st: ["est"], col: "#f0c987",
      body: "アフリカで現生人類が現れました。宇宙の歴史を1年に縮めると、大みそかの夜11時48分ごろの出来事です。",
      pts: [] },
    { id: "now", t: AGE * YS, tl: "約138億年", title: "現在", temp: "2.725 K(背景放射)", st: ["est", "open"], col: "#ffffff", map: "horizon",
      body: "宇宙の年齢は約138億年、光が届きうる範囲の果て(観測可能な宇宙の端)は約465億光年先です。宇宙の中身は、私たちが知っている普通の物質が約5%、正体不明のダークマターが約27%、ダークエネルギーが約68%と見積もられています。",
      pts: ["宇宙の95%は正体が分かっていないことになります。", "いまの宇宙の膨張の速さ(ハッブル定数)は、測り方によって値が食い違っており、大きな謎になっています。"], link: ["mysteries.html#hubble", "謎のページで詳しく"] }
  ];
  const FUTURE = [
    { when: "約20億〜25億年後", title: "大マゼラン雲との合体", st: ["strong"], body: "天の川銀河の最大の伴銀河である大マゼラン雲が、天の川銀河に落ち込んで合体すると予測されています。", map: "lmc" },
    { when: "数十億年後?", title: "アンドロメダ銀河との衝突", st: ["debate"], body: "アンドロメダ銀河は秒速約110 kmで近づいています。長く「約45億年後に衝突する」と考えられてきましたが、2025年の研究では、横方向の動きなどの不確かさを考えると、今後100億年以内に合体する確率は約50%とされました。2026年には約90%とする研究も出ており、アンドロメダの横方向の動きを精密に測ることが決め手になります。", map: "m31" },
    { when: "約10億年後〜", title: "地球の海が失われはじめる", st: ["strong"], body: "太陽は少しずつ明るくなっており、およそ10億年後には地球が暑くなりすぎて、海の水が失われはじめると見積もられています。" },
    { when: "約50億年後", title: "太陽が赤色巨星になる", st: ["est", "debate"], body: "太陽は中心の水素を使い果たすと大きくふくらみ、水星と金星を飲み込みます。地球が飲み込まれるかどうかは計算によって結論が分かれています。最後は外層を放出して惑星状星雲になり、中心に白色矮星が残ります。", map: "ring" },
    { when: "遠い未来", title: "宇宙の最期", st: ["debate"], body: "ダークエネルギーの性質しだいです。今の加速膨張が続けば、星が燃え尽きて冷えきった宇宙になる「熱的死(ビッグフリーズ)」が有力とされてきました。一方、ダークエネルギーが時間とともに変わるなら、再び縮む「ビッグクランチ」や、すべてが引き裂かれる「ビッグリップ」の可能性も議論されています。", link: ["mysteries.html#fate", "謎のページで詳しく"] }
  ];

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const chips = st => st.map(k => `<span class="st st-${k}" title="${esc(ST[k][1])}">${esc(ST[k][0])}</span>`).join("");
  const jaNum = y => y >= 1e8 ? (Math.round(y / 1e7) / 10).toString().replace(/\.0$/, "") + "億" : y >= 1e4 ? Math.round(y / 1e4).toLocaleString("ja-JP") + "万" : Math.round(y).toLocaleString("ja-JP");

  /* 凡例 */
  $("legend").innerHTML = Object.keys(ST).map(k => `<li>${chips([k])}<span>${esc(ST[k][1])}</span></li>`).join("");

  /* 時代のカード */
  $("eras").innerHTML = ERAS.map((e, i) => {
    const ago = e.t >= YS * 1e5 ? (AGE - e.t / YS > 5e4 ? "今から約" + jaNum(AGE - e.t / YS) + "年前" : "") : "今から約138億年前";
    return `<article class="era" id="${e.id}" style="--c:${e.col}">
      <div class="when"><span class="n">${String(i + 1).padStart(2, "0")}</span><span class="tl">${esc(e.tl)}</span><span class="ago">${esc(ago)}</span>${e.temp !== "—" ? `<span class="temp">温度 ${esc(e.temp)}</span>` : ""}</div>
      <div class="body"><h3>${esc(e.title)}</h3><div class="chips">${chips(e.st)}</div><p>${esc(e.body)}</p>
      ${e.pts.length ? `<ul>${e.pts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      <div class="links">${e.map ? `<a class="lk" href="map.html#${e.map}">3Dマップで見る →</a>` : ""}${e.link ? `<a class="lk alt" href="${e.link[0]}">${esc(e.link[1])} →</a>` : ""}</div></div></article>`;
  }).join("");
  $("future").innerHTML = FUTURE.map(f => `<article class="era fut"><div class="when"><span class="tl">${esc(f.when)}</span></div>
    <div class="body"><h3>${esc(f.title)}</h3><div class="chips">${chips(f.st)}</div><p>${esc(f.body)}</p>
    <div class="links">${f.map ? `<a class="lk" href="map.html#${f.map}">3Dマップで見る →</a>` : ""}${f.link ? `<a class="lk alt" href="${f.link[0]}">${esc(f.link[1])} →</a>` : ""}</div></div></article>`).join("");

  /* 時間軸(対数と普通の目盛り) */
  function axis() {
    const svg = $("axis"), W = Math.max(720, svg.parentElement.clientWidth), H = 290, pad = 26;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
    const lmin = -44, lmax = Math.log10(AGE * YS) + 0.3;
    const xl = t => pad + (W - 2 * pad) * ((Math.log10(Math.max(t, 1e-44)) - lmin) / (lmax - lmin));
    const xn = t => pad + (W - 2 * pad) * (t / (AGE * YS));
    const anc = x => x < pad + 44 ? "start" : x > W - pad - 44 ? "end" : "middle";
    const ax = x => x < pad + 44 ? Math.max(x - 6, pad - 4) : x > W - pad - 44 ? Math.min(x + 6, W - pad + 4) : x;
    let s = `<defs><linearGradient id="hot" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#9fb4ff"/><stop offset=".7" stop-color="#ffb36b"/><stop offset=".75" stop-color="#3a2438"/><stop offset="1" stop-color="#1b2a55"/></linearGradient>
      <linearGradient id="lin" x1="0" x2="1"><stop offset="0" stop-color="#ffb36b"/><stop offset=".03" stop-color="#3a2438"/><stop offset=".1" stop-color="#2b3a78"/><stop offset=".66" stop-color="#2f4e7a"/><stop offset="1" stop-color="#2f6a6a"/></linearGradient></defs>`;
    const Y1 = 88, Y2 = 228;
    const bar = (y, grad, label, sub) => `<text x="${pad}" y="${y - 62}" class="ax-t">${label}</text><text x="${pad}" y="${y - 44}" class="ax-s">${sub}</text><rect x="${pad}" y="${y - 7}" width="${W - 2 * pad}" height="14" rx="7" fill="url(#${grad})" opacity=".9"/>`;
    s += bar(Y1, "hot", "対数の時間軸", "目盛り1つで時間が10倍。誕生直後のできごとが見えるように引き伸ばしています");
    s += bar(Y2, "lin", "普通の時間軸", "138億年をそのまま並べると、誕生直後の時代は左端の点に収まります");
    for (let k = -40; k <= 15; k += 5) { const x = xl(Math.pow(10, k)); s += `<line x1="${x}" x2="${x}" y1="${Y1 + 8}" y2="${Y1 + 14}" class="ax-g"/><text x="${x}" y="${Y1 + 27}" class="ax-n">10<tspan dy="-5" font-size="8">${k}</tspan><tspan dy="5"> 秒</tspan></text>`; }
    for (let g = 0; g <= 13; g += 1) { const x = xn(g * 1e9 * YS); s += `<line x1="${x}" x2="${x}" y1="${Y2 + 8}" y2="${Y2 + (g % 2 ? 12 : 16)}" class="ax-g"/>${g % 2 ? "" : `<text x="${x}" y="${Y2 + 28}" class="ax-n">${g === 0 ? "0" : g * 10 + "億年"}</text>`}`; }
    ERAS.forEach(e => {
      if (e.t > 0) { const x = xl(e.t); s += `<a href="#${e.id}" class="ax-m"><circle cx="${x}" cy="${Y1}" r="5.5" fill="${e.col}"/><title>${esc(e.title)}(${esc(e.tl)})</title></a>`; }
      else s += `<a href="#${e.id}" class="ax-m"><circle cx="${pad}" cy="${Y1}" r="5.5" fill="#fff"/><title>始まり</title></a>`;
      if (e.t >= 3.8e5 * YS || e.t === 0) { const x = xn(e.t); s += `<a href="#${e.id}" class="ax-m"><circle cx="${x}" cy="${Y2}" r="4.5" fill="${e.col}"/><title>${esc(e.title)}(${esc(e.tl)})</title></a>`; }
    });
    const lbl = (x, y, n) => `<text x="${ax(x)}" y="${y}" class="ax-l" text-anchor="${anc(x)}">${n}</text>`;
    [["inflation", "インフレーション"], ["bbn", "元素づくり"], ["cmb", "晴れ上がり"], ["galaxies", "最初の銀河"], ["now", "現在"]]
      .forEach(([id, n], j) => { const e = ERAS.find(x => x.id === id); s += lbl(xl(e.t), j % 2 ? Y1 + 46 : Y1 - 14, n); });
    [["galaxies", "最初の銀河"], ["solar", "太陽系"], ["accel", "加速膨張"], ["now", "現在"]]
      .forEach(([id, n], j) => { const e = ERAS.find(x => x.id === id); s += lbl(xn(e.t), j % 2 ? Y2 + 46 : Y2 - 14, n); });
    svg.innerHTML = s;
  }
  axis(); new ResizeObserver(axis).observe($("axis").parentElement);

  /* 宇宙カレンダー(138億年を1年に縮める) */
  const CAL = [["ビッグバン", 0], ["宇宙の晴れ上がり", 3.8e5], ["最初の銀河", 2.9e8], ["天の川銀河で最古の星が生まれる", 4e8], ["星の誕生のピーク", 3.5e9], ["加速膨張の始まり", 7.8e9], ["太陽系の誕生", AGE - 4.57e9], ["地球の生命(最古の確実な痕跡)", AGE - 3.5e9], ["酸素の大増加", AGE - 2.4e9], ["カンブリア爆発", AGE - 5.39e8], ["恐竜の登場", AGE - 2.3e8], ["恐竜の絶滅", AGE - 6.6e7], ["人類(ホモ・サピエンス)", AGE - 3e5], ["農耕の始まり", AGE - 1.2e4], ["ピラミッドの建設", AGE - 4.5e3], ["望遠鏡で宇宙を見始める(1609年)", AGE - 417]];
  const fmtCal = y => {
    const f = y / AGE, ms = Date.UTC(2025, 0, 1) + f * 365 * 864e5, d = new Date(ms);
    const md = `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
    if (f < 1 / 365) return y === 0 ? "1月1日 0:00" : `1月1日 ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}ごろ`;
    if (f < 0.999) return md;
    const sec = (1 - f) * 365 * 86400;
    if (sec >= 60) return `12月31日 ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
    return `12月31日 23:59:${String(Math.floor(60 - sec)).padStart(2, "0")}（残り約${sec < 1 ? "1秒未満" : Math.round(sec) + "秒"}）`;
  };
  if (window.GLOSS) document.querySelectorAll(".era .body").forEach(b => GLOSS.link(b));
  $("cal").innerHTML = CAL.map(([n, y]) => `<tr><th>${esc(fmtCal(y))}</th><td>${esc(n)}</td></tr>`).join("");
})();
