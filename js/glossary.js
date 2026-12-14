/* 用語集: データと、本文中の用語に説明を付ける仕組み
   GLOSS.link(要素) で、要素内の本文に出てくる用語を押せるようにする(同じ要素の中では最初の1回だけ)。 */
"use strict";
(function () {
  const CATS = [["cosmo", "宇宙の始まりと歴史"], ["dark", "見えない宇宙と宇宙の構造"], ["star", "星の一生と天体"], ["sys", "惑星と太陽系"], ["phys", "物理の基本"], ["obs", "観測と測り方"]];
  /* w: 用語, r: 読み, a: 本文での別の書き方, c: 分類, d: 説明, map: 3Dマップの天体, page: 関連ページ, auto: false なら本文に自動リンクしない */
  const T = [
    // 宇宙の始まりと歴史
    { id: "bigbang", w: "ビッグバン", r: "びっぐばん", c: "cosmo", d: "約138億年前、宇宙が極めて高温・高密度の状態から膨張を始めたこと、またはその初期の熱い時期を指す言葉です。どこか一点での「爆発」ではなく、空間そのものが膨張を始めた出来事と考えられています。", page: ["history.html#origin", "宇宙の歴史"] },
    { id: "inflation", w: "インフレーション", r: "いんふれーしょん", c: "cosmo", d: "宇宙が誕生した直後のごく短い時間に、急激に膨張したとする理論です。宇宙がどこもほぼ同じ温度であることなどをうまく説明できる有力な説ですが、まだ確定はしていません。", page: ["mysteries.html#inflation", "宇宙の謎"] },
    { id: "bbn", w: "ビッグバン元素合成", r: "びっぐばんげんそごうせい", c: "cosmo", d: "宇宙誕生から数分〜20分ほどの間に、陽子と中性子が結びついてヘリウムなどの軽い原子核ができたことです。予測された元素の量は観測とよく合いますが、リチウムだけが合わない問題が残っています。", page: ["history.html#bbn", "宇宙の歴史"] },
    { id: "qgp", w: "クォーク・グルーオン・プラズマ", r: "くぉーく・ぐるーおん・ぷらずま", c: "cosmo", d: "陽子や中性子の材料であるクォークと、それをつなぐグルーオンがばらばらに飛び回る、超高温の状態です。宇宙誕生から100万分の1秒ほどまでの宇宙はこの状態でした。" },
    { id: "cmb", w: "宇宙マイクロ波背景放射", r: "うちゅうまいくろははいけいほうしゃ", a: ["背景放射"], c: "cosmo", d: "宇宙誕生から約38万年後、宇宙が透明になったときに放たれた光の名残です。宇宙の膨張で波長が引き伸ばされ、今は約2.7 K(マイナス270℃)の電波として全天から届いています。英語の頭文字からCMBとも呼ばれます。", map: "cmb" },
    { id: "recomb", w: "宇宙の晴れ上がり", r: "うちゅうのはれあがり", c: "cosmo", d: "宇宙が冷えて電子が原子核に捕まり、それまで電子にぶつかって進めなかった光が、まっすぐ進めるようになった出来事です。宇宙誕生から約38万年後のことです。", page: ["history.html#cmb", "宇宙の歴史"] },
    { id: "darkages", w: "暗黒時代", r: "あんこくじだい", c: "cosmo", d: "宇宙の晴れ上がりから最初の星が生まれるまでの、光る天体がまだなかった時代です。宇宙誕生から約38万年後〜約1億年後ごろにあたります。", map: "darkages" },
    { id: "pop3", w: "種族III星", r: "しゅぞくさんせい", a: ["種族III"], c: "cosmo", d: "水素とヘリウムだけからできた、宇宙で最初の世代の星です。非常に重い星が多かったと予想されていますが、まだ確実には観測されていません。", page: ["mysteries.html#firststars", "宇宙の謎"] },
    { id: "reion", w: "宇宙の再電離", r: "うちゅうのさいでんり", a: ["再電離"], c: "cosmo", d: "最初の星や銀河が出す強い紫外線によって、宇宙を満たしていた水素が再び電子と原子核に分かれたことです。ビッグバンから約10億年後までにほぼ終わったと考えられています。" },
    { id: "accel", w: "加速膨張", r: "かそくぼうちょう", c: "cosmo", d: "宇宙の膨張がだんだん速くなっている現象です。約60億年前から加速に転じたと考えられ、1998年に遠くの超新星の観測から発見されました。", page: ["history.html#accel", "宇宙の歴史"] },
    { id: "freeze", w: "熱的死", r: "ねつてきし", a: ["ビッグフリーズ"], c: "cosmo", d: "宇宙が膨張を続けて冷えきり、新しい星も生まれなくなるという、宇宙の未来の姿の一つです。ダークエネルギーの性質しだいで、ほかの結末の可能性もあります。", page: ["mysteries.html#fate", "宇宙の謎"] },
    { id: "multiverse", w: "マルチバース", r: "まるちばーす", c: "cosmo", d: "私たちの宇宙のほかにも、多数の宇宙があるとする考えです。インフレーション理論などから導かれることがありますが、確かめる方法は見つかっていません。" },
    // 見えない宇宙と宇宙の構造
    { id: "darkmatter", w: "ダークマター", r: "だーくまたー", a: ["暗黒物質"], c: "dark", d: "光を出さず、重力によってのみ存在が分かる正体不明の物質です。普通の物質の5倍以上あると見積もられ、銀河や銀河団をまとめる重力の大部分を担っています。", page: ["mysteries.html#darkmatter", "宇宙の謎"] },
    { id: "darkenergy", w: "ダークエネルギー", r: "だーくえねるぎー", a: ["暗黒エネルギー"], c: "dark", d: "宇宙の膨張を加速させている、正体不明のエネルギーです。宇宙全体のエネルギーの約7割を占めると見積もられています。時間とともに変化しているかどうかが調べられています。", page: ["mysteries.html#darkenergy", "宇宙の謎"] },
    { id: "lambda", w: "宇宙定数", r: "うちゅうていすう", c: "dark", d: "空間そのものがもつエネルギーで、ダークエネルギーの最も単純な候補です。アインシュタインが一般相対性理論の式に加えた項に由来します。" },
    { id: "hubble", w: "ハッブル定数", r: "はっぶるていすう", c: "dark", d: "宇宙の今の膨張の速さを表す値です。約326万光年離れるごとに、遠ざかる速さが秒速約70 kmずつ増えることを表します。測り方によって値が食い違う「ハッブルテンション」が大きな謎になっています。", page: ["mysteries.html#hubble", "宇宙の謎"] },
    { id: "hlaw", w: "ハッブル＝ルメートルの法則", r: "はっぶる＝るめーとるのほうそく", a: ["ハッブルの法則"], c: "dark", d: "遠い銀河ほど、距離に比例した速さで遠ざかっているという関係です。宇宙が膨張していることの証拠で、ルメートルとハッブルの名にちなみます。", page: ["discovery.html#ch-physics", "発見の歴史"] },
    { id: "bao", w: "バリオン音響振動", r: "ばりおんおんきょうしんどう", c: "dark", d: "初期宇宙の熱いプラズマを伝わった音の波の跡です。いまの銀河の分布に約5億光年の「ものさし」として残っていて、宇宙の膨張の歴史を測るのに使われます。" },
    { id: "lss", w: "宇宙の大規模構造", r: "うちゅうのだいきぼこうぞう", a: ["宇宙の網目構造"], c: "dark", d: "銀河が網の目のようにつながって分布している、宇宙全体のつくりです。銀河の多い糸や壁と、銀河がほとんどない巨大な空洞(ボイド)からなります。", map: "web" },
    { id: "void", w: "ボイド", r: "ぼいど", c: "dark", d: "銀河がほとんどない、直径数億光年にもなる巨大な空洞です。", map: "bootes" },
    { id: "cluster", w: "銀河団", r: "ぎんがだん", c: "dark", d: "数百〜数千個の銀河が、重力によってまとまった集団です。銀河のあいだは高温のガスで満たされ、全体の質量の大部分はダークマターです。", map: "coma" },
    { id: "scl", w: "超銀河団", r: "ちょうぎんがだん", c: "dark", d: "銀河団や銀河群がさらに集まった、宇宙で最大級の構造です。天の川銀河はラニアケア超銀河団に属しています。", map: "laniakea" },
    { id: "lg", w: "局所銀河群", r: "きょくしょぎんがぐん", c: "dark", d: "天の川銀河やアンドロメダ銀河などを含む、数十個以上の銀河の集まりです。直径は約1,000万光年です。", map: "localgroup" },
    { id: "observable", w: "観測可能な宇宙", r: "かんそくかのうなうちゅう", c: "dark", d: "宇宙誕生から今までに、光などの信号が私たちに届きうる範囲です。膨張のため半径は約465億光年になります。その外にも宇宙は続いていると考えられています。", map: "horizon" },
    { id: "comoving", w: "共動距離", r: "きょうどうきょり", c: "dark", d: "宇宙の膨張を考えに入れた、「いま」の時点での天体までの距離です。光が旅している間も宇宙は膨張するため、遠い天体では光が旅した時間よりずっと大きな値になります。" },
    // 星の一生と天体
    { id: "ms", w: "主系列星", r: "しゅけいれつせい", c: "star", d: "中心で水素をヘリウムに変える核融合によって輝いている恒星です。恒星は一生の大部分をこの段階で過ごし、太陽もその一つです。", map: "sun" },
    { id: "rg", w: "赤色巨星", r: "せきしょくきょせい", c: "star", d: "中心の水素を使い果たした恒星が、大きくふくらんだ姿です。表面温度が下がって赤く見えます。太陽も約50億年後にこの段階になると考えられています。", map: "aldebaran" },
    { id: "rsg", w: "赤色超巨星", r: "せきしょくちょうきょせい", c: "star", d: "太陽よりずっと重い星が年老いて、太陽の数百〜千倍以上の大きさにふくらんだ姿です。ベテルギウスやアンタレスがその例で、やがて超新星爆発を起こすと考えられています。", map: "betelgeuse" },
    { id: "wd", w: "白色矮星", r: "はくしょくわいせい", c: "star", d: "太陽くらいの重さの星が一生を終えたあとに残る、地球ほどの大きさの高密度の星です。核融合はせず、ゆっくり冷えていきます。", map: "siriusb" },
    { id: "ns", w: "中性子星", r: "ちゅうせいしせい", c: "star", d: "重い星が超新星爆発を起こしたあとに残る、直径20 kmほどの超高密度の星です。角砂糖1個分の大きさで数億トンにもなります。", map: "crab" },
    { id: "pulsar", w: "パルサー", r: "ぱるさー", c: "star", d: "規則正しく電波などを点滅させているように見える中性子星です。高速で自転しながら、灯台のように細いビームを出しています。1967年に発見されました。", map: "crab" },
    { id: "magnetar", w: "マグネター", r: "まぐねたー", c: "star", d: "非常に強い磁場をもつ中性子星です。高速電波バーストの発生源の一部と考えられています。", page: ["mysteries.html#frb", "宇宙の謎"] },
    { id: "sn", w: "超新星", r: "ちょうしんせい", a: ["超新星爆発"], c: "star", d: "星が一生の最後に起こす大爆発です。重い星の中心がつぶれて起こるものと、白色矮星が爆発するものがあります。鉄より重い元素の一部もここでつくられます。", map: "crab" },
    { id: "sn1a", w: "Ia型超新星", r: "いちえーがたちょうしんせい", c: "star", d: "白色矮星が爆発するタイプの超新星です。ほぼ同じ明るさで輝くため、遠い銀河までの距離を測るものさしになります。宇宙の加速膨張の発見にも使われました。" },
    { id: "cepheid", w: "セファイド変光星", r: "せふぁいどへんこうせい", a: ["セファイド"], c: "star", d: "一定の周期で明るさが変わる星で、周期が長いほど本来の明るさが明るいという性質があります。その性質を使って、遠い天体までの距離を測ることができます。", map: "polaris" },
    { id: "bh", w: "ブラックホール", r: "ぶらっくほーる", c: "star", d: "重力が強すぎて、光さえ外へ出られなくなった天体です。重い星の最期にできるものと、銀河の中心にある巨大なものが知られています。", map: "sgra" },
    { id: "smbh", w: "超大質量ブラックホール", r: "ちょうだいしつりょうぶらっくほーる", a: ["巨大ブラックホール"], c: "star", d: "銀河の中心にある、太陽の数百万〜数百億倍の質量をもつブラックホールです。どのようにしてこれほど大きく育ったのかは、まだ分かっていません。", map: "m87bh" },
    { id: "eh", w: "事象の地平面", r: "じしょうのちへいめん", c: "star", d: "ブラックホールの「境界」です。ここより内側に入ると、光でさえ外へ出てこられません。", map: "sgra" },
    { id: "hawking", w: "ホーキング放射", r: "ほーきんぐほうしゃ", c: "star", d: "量子論の効果によって、ブラックホールがごくわずかに光などを出し、ゆっくり蒸発していくという理論上の現象です。まだ観測されていません。", page: ["mysteries.html#blackhole", "宇宙の謎"] },
    { id: "quasar", w: "クエーサー", r: "くえーさー", c: "star", d: "銀河の中心の巨大ブラックホールに落ち込むガスが、猛烈に輝いている天体です。銀河全体よりはるかに明るく、遠い宇宙まで見通せます。", map: "q3c273" },
    { id: "pn", w: "惑星状星雲", r: "わくせいじょうせいうん", c: "star", d: "太陽くらいの星が一生の終わりに放出したガスが、中心に残った白色矮星に照らされて光っているものです。望遠鏡で惑星のように丸く見えたことからの名前で、惑星とは関係ありません。", map: "ring" },
    { id: "globular", w: "球状星団", r: "きゅうじょうせいだん", c: "star", d: "数万〜数百万個の古い星が、球の形に密集した星団です。天の川銀河の中でも特に古い天体の一つです。", map: "m13" },
    { id: "open", w: "散開星団", r: "さんかいせいだん", c: "star", d: "同じガスの雲からほぼ同時に生まれた若い星が、ゆるやかに集まった星団です。プレアデス星団(すばる)が代表例です。", map: "pleiades" },
    { id: "flare", w: "フレア", r: "ふれあ", c: "star", d: "恒星の表面で磁場のエネルギーが一気に解放され、急に明るくなる爆発現象です。赤色矮星では特に激しいものが起こります。" },
    { id: "corona", w: "コロナ", r: "ころな", c: "star", d: "太陽の外側に広がる、100万℃を超える高温の大気です。表面(約5,500℃)よりはるかに熱い理由は、まだ完全には分かっていません。", page: ["mysteries.html#corona", "宇宙の謎"] },
    // 惑星と太陽系
    { id: "exoplanet", w: "系外惑星", r: "けいがいわくせい", c: "sys", d: "太陽以外の恒星のまわりを回る惑星です。1995年に太陽に似た恒星のまわりで初めて見つかり、2025年までに確認された数は6,000個を超えました。", map: "t1e" },
    { id: "hz", w: "ハビタブルゾーン", r: "はびたぶるぞーん", c: "sys", d: "惑星の表面に液体の水が存在できる可能性がある、恒星からの距離の範囲です。実際に水があるかどうかは、大気の量や成分によって大きく変わるため、あくまで目安です。", map: "trappist1" },
    { id: "transit", w: "トランジット", r: "とらんじっと", c: "sys", d: "惑星が恒星の前を横切ることです。そのときの恒星のわずかな減光から、惑星を見つけたり大きさを測ったりできます。" },
    { id: "dwarf", w: "準惑星", r: "じゅんわくせい", c: "sys", d: "太陽を回り、自分の重力で丸くなっているものの、軌道の近くのほかの天体を一掃していない天体です。2006年に定義され、冥王星やケレスなどが分類されています。", map: "pluto" },
    { id: "kuiper", w: "エッジワース・カイパーベルト", r: "えっじわーす・かいぱーべると", a: ["カイパーベルト"], c: "sys", d: "海王星の外側に、氷の小天体がたくさん集まっている円盤状の領域です。冥王星もここにあります。", map: "kuiper" },
    { id: "oort", w: "オールトの雲", r: "おーるとのくも", c: "sys", d: "太陽系を球状に取り巻いていると考えられている、彗星のもとになる氷の天体の集まりです。まだ直接は観測されていません。", map: "oort" },
    { id: "helio", w: "太陽圏", r: "たいようけん", a: ["ヘリオスフィア"], c: "sys", d: "太陽から吹き出す粒子の流れ(太陽風)が届く範囲です。その外側は星間空間で、ボイジャー1号・2号はすでに太陽圏を出ています。", map: "helio" },
    { id: "ism", w: "星間空間", r: "せいかんくうかん", c: "sys", d: "恒星と恒星のあいだの空間です。とても薄いガスと塵が漂っています。" },
    { id: "swingby", w: "スイングバイ", r: "すいんぐばい", c: "sys", d: "惑星の近くを通り、その重力を利用して探査機の速さや向きを変える方法です。燃料をほとんど使わずに遠くへ行くことができます。", map: "voyager2" },
    // 物理の基本
    { id: "gr", w: "一般相対性理論", r: "いっぱんそうたいせいりろん", c: "phys", d: "アインシュタインが1915年に完成させた重力の理論です。重力を時空のゆがみとして説明し、ブラックホールや重力波、宇宙の膨張を扱う土台になっています。" },
    { id: "qg", w: "量子重力理論", r: "りょうしじゅうりょくりろん", a: ["量子重力"], c: "phys", d: "一般相対性理論と量子力学をまとめる理論です。宇宙の始まりやブラックホールの中心を説明するのに必要ですが、まだ完成していません。超ひも理論などが候補です。" },
    { id: "singularity", w: "特異点", r: "とくいてん", c: "phys", d: "理論の上で、密度などが無限大になってしまう点です。実際にそうなっているというより、理論がそこでは使えなくなっていることを示すと考えられています。" },
    { id: "gw", w: "重力波", r: "じゅうりょくは", c: "phys", d: "重い天体が激しく動くときに生じる、時空のゆがみが波として伝わるものです。2015年に、ブラックホールどうしの合体からのものが初めて直接検出されました。", page: ["discovery.html#ch-new", "発見の歴史"] },
    { id: "lensing", w: "重力レンズ", r: "じゅうりょくれんず", c: "phys", d: "重い天体の重力によって、その向こうから来る光が曲げられる現象です。像がゆがんだり明るくなったりし、見えないダークマターの分布を調べるのにも使われます。", map: "bullet" },
    { id: "neutrino", w: "ニュートリノ", r: "にゅーとりの", c: "phys", d: "電気を帯びず、ほとんどの物質を通り抜けてしまう素粒子です。太陽の中心や超新星から大量に飛んできます。質量があることは日本のスーパーカミオカンデで確かめられました。" },
    { id: "antimatter", w: "反物質", r: "はんぶっしつ", c: "phys", d: "普通の粒子と質量が同じで、電気の符号などが反対の粒子(反粒子)でできた物質です。物質と出会うと、ともに消えて光などになります。", page: ["mysteries.html#antimatter", "宇宙の謎"] },
    { id: "fusion", w: "核融合", r: "かくゆうごう", c: "phys", d: "軽い原子核どうしが合わさって、重い原子核になる反応です。そのときに生まれるエネルギーで、恒星は輝いています。" },
    { id: "blackbody", w: "黒体放射", r: "こくたいほうしゃ", c: "phys", d: "温度だけで決まる、決まった形の光の出し方(スペクトル)です。宇宙マイクロ波背景放射は、ほぼ完全な黒体放射であることが分かっています。" },
    { id: "lightyear", w: "光年", r: "こうねん", c: "phys", auto: false, d: "光が1年間に進む距離で、約9兆4,600億kmです。時間ではなく距離の単位です。" },
    { id: "au", w: "天文単位", r: "てんもんたんい", c: "phys", d: "地球と太陽の平均距離をもとにした長さの単位で、約1億5,000万kmです。AUと書きます。" },
    { id: "parsec", w: "パーセク", r: "ぱーせく", c: "phys", d: "年周視差が1秒角(1度の3,600分の1)になる距離で、約3.26光年です。天文学の専門的な距離の単位です。" },
    // 観測と測り方
    { id: "spectrum", w: "スペクトル", r: "すぺくとる", a: ["分光"], c: "obs", d: "光を波長(色)ごとに分けたものです。元素ごとに決まった位置に線が現れるため、遠い星の成分や温度、動きを調べることができます。", page: ["discovery.html#ch-physics", "発見の歴史"] },
    { id: "redshift", w: "赤方偏移", r: "せきほうへんい", c: "obs", d: "遠ざかる天体の光の波長が伸びて、赤い方にずれることです。宇宙論では空間の膨張による伸びを指し、記号zで表します。zが大きいほど遠く、より昔の光です。" },
    { id: "parallax", w: "年周視差", r: "ねんしゅうしさ", c: "obs", d: "地球が太陽を回ることで、近くの星の見える方向がわずかにずれることです。このずれから三角測量で星までの距離を求められます。", page: ["discovery.html#h-lad", "距離のはしご"] },
    { id: "ladder", w: "距離のはしご", r: "きょりのはしご", c: "obs", d: "近くで確かめた距離の測り方を使って、より遠くを測る方法を順に較正していく、測り方の連なりです。", page: ["discovery.html#h-lad", "距離のはしご"] },
    { id: "mag", w: "等級", r: "とうきゅう", a: ["見かけの等級"], c: "obs", auto: false, d: "星の明るさを表す数字です。数字が小さいほど明るく、1等級違うと明るさは約2.5倍違います。シリウスはマイナス1.46等です。" },
    { id: "sigma", w: "5シグマ", r: "ごしぐま", c: "obs", d: "物理学で「発見」と認めるときによく使われる統計の基準です。偶然そう見えてしまう確率が約350万分の1以下であることを意味します。" },
    { id: "ra", w: "赤経・赤緯", r: "せっけい・せきい", c: "obs", auto: false, d: "空での天体の位置を表す座標で、地球の経度・緯度を空に広げたようなものです。" }
  ];
  const byId = {}; T.forEach(t => { byId[t.id] = t; });
  window.GLOSSARY = { CATS, T, byId };

  /* ---------- 本文への自動リンク ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const forms = []; T.forEach(t => { if (t.auto === false) return; [t.w, ...(t.a || [])].forEach(f => forms.push([f, t.id])); });
  forms.sort((a, b) => b[0].length - a[0].length);
  const formId = new Map(forms);
  const RE = new RegExp(forms.map(f => f[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  const SKIP = "a, button, h1, h2, h3, h4, h5, summary, script, style, .gl, .no-gloss";
  function link(root, opt) {
    if (!root) return;
    opt = opt || {};
    const used = opt.used || new Set(); if (opt.skip) used.add(opt.skip);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && !n.parentElement.closest(SKIP) && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue; RE.lastIndex = 0; let m, last = 0, frag = null;
      while ((m = RE.exec(text))) {
        const id = formId.get(m[0]); if (used.has(id)) continue; used.add(id);
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        let el;
        if (opt.anchor) { el = document.createElement("a"); el.href = "#g-" + id; el.className = "gl-a"; }
        else { el = document.createElement("button"); el.type = "button"; el.className = "gl"; el.dataset.g = id; el.setAttribute("aria-haspopup", "dialog"); }
        el.textContent = m[0]; frag.appendChild(el); last = m.index + m[0].length;
      }
      if (frag) { frag.appendChild(document.createTextNode(text.slice(last))); node.parentNode.replaceChild(frag, node); }
    }
  }

  /* ---------- 説明のポップアップ ---------- */
  let pop = null, cur = null;
  const MAPN = id => (window.COSMOS && COSMOS.byId[id] ? COSMOS.byId[id].n : "");
  function show(btn) {
    const t = byId[btn.dataset.g]; if (!t) return;
    if (!pop) { pop = document.createElement("div"); pop.id = "gl-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "false"); document.body.appendChild(pop);
      pop.addEventListener("click", e => { if (e.target.closest("[data-close]")) hide(true); }); }
    const inMap = document.body.classList.contains("map");
    const mapLink = t.map && MAPN(t.map) ? (inMap ? `<a href="#${t.map}" data-close>${esc(MAPN(t.map))}へ移動</a>` : `<a href="map.html#${t.map}">${esc(MAPN(t.map))}を3Dマップで見る</a>`) : "";
    pop.innerHTML = `<button class="x" type="button" data-close aria-label="閉じる">×</button><p class="w">${esc(t.w)}<span>${esc(t.r)}</span></p><p class="d">${esc(t.d)}</p>
      <p class="more">${mapLink}${t.page ? `<a href="${t.page[0]}">${esc(t.page[1])}で読む</a>` : ""}<a href="glossary.html#g-${t.id}">用語集で見る</a></p>`;
    pop.setAttribute("aria-label", t.w + "の説明"); pop.hidden = false; cur = btn; btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(), pw = Math.min(340, innerWidth - 20);
    pop.style.width = pw + "px";
    let x = Math.max(10, Math.min(innerWidth - pw - 10, r.left + r.width / 2 - pw / 2));
    const ph = pop.offsetHeight; let y = r.bottom + 8; if (y + ph > innerHeight - 10) y = Math.max(10, r.top - ph - 8);
    pop.style.left = x + "px"; pop.style.top = y + "px";
    pop.querySelector(".x").focus({ preventScroll: true });
  }
  function hide(refocus) { if (!pop || pop.hidden) return; pop.hidden = true; if (cur) { cur.setAttribute("aria-expanded", "false"); if (refocus) cur.focus({ preventScroll: true }); } cur = null; }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button.gl");
    if (b) { e.preventDefault(); e.stopPropagation(); if (cur === b && pop && !pop.hidden) hide(); else show(b); return; }
    if (pop && !pop.hidden && !pop.contains(e.target)) hide();
  }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && pop && !pop.hidden) { e.stopPropagation(); e.preventDefault(); hide(true); } }, true);
  window.addEventListener("resize", () => hide());
  document.addEventListener("scroll", () => hide(), true);

  window.GLOSS = { link, show, hide, T, CATS, byId };
})();
