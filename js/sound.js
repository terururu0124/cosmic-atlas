/* 環境音: Web Audio API でその場で合成する(音声ファイルは使わない)
   ・スケールに応じて4つの層(近傍/太陽系/銀河/深海のような宇宙)をクロスフェード
   ・宇宙マイクロ波背景放射の近くでは音楽を消し、砂嵐とモールス信号(未到達の領域にちなんだ語句をランダムに)だけにする
   ・地上モードでは風の音、大きさ比べでは大きさに応じた音程のベル
   ・天体の選択、移動、ツアーの地点で短い効果音
   音はブラウザの決まりにより、利用者が操作したあとに鳴り始める。初期設定はオフ。 */
"use strict";
(function () {
  const S = { ctx: null, on: false, vol: 0.8, layers: {}, last: 0, st: { x: 7, mode: "map", night: 1, day: 0 }, sparkT: 0 };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Dリディアンの音(Hz)
  const N = { D1: 36.71, A1: 55, D2: 73.42, A2: 110, D3: 146.83, E3: 164.81, Fs3: 185.0, A3: 220, E4: 329.63, Gs4: 415.3, Cs5: 554.37,
    D5: 587.33, E5: 659.26, Fs5: 739.99, A5: 880, B5: 987.77, Cs6: 1108.73, E6: 1318.51, D6: 1174.66, A6: 1760, E7: 2637.02 };
  const SPARK = [N.D5, N.E5, N.Fs5, N.A5, N.B5, N.Cs6, N.E6];

  function noiseBuffer(ctx, kind) {
    const len = ctx.sampleRate * 4, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w; } }
    return b;
  }
  function reverbIR(ctx, sec) { // 残響: 指数的に減衰するノイズ。高い音ほど早く消えるように1次のローパスを時間とともに強める
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len, k = 0.5 - 0.45 * t; lp += k * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - t, 2.6); } }
    return b;
  }
  function lfo(ctx, rate, depth, target, type) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || "sine"; o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; }

  function build() {
    const ctx = S.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = S.master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
    master.connect(comp); comp.connect(ctx.destination);
    const rev = ctx.createConvolver(); rev.buffer = reverbIR(ctx, 5.5); const wet = S.wet = ctx.createGain(); wet.gain.value = 0.9; wet.connect(rev); rev.connect(master);
    const an = S.analyser = ctx.createAnalyser(); an.fftSize = 2048; comp.connect(an);
    const white = noiseBuffer(ctx, "white"), brown = noiseBuffer(ctx, "brown");
    const noise = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.start(); return s; };
    const layer = (name, send) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(master); const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(wet); S.layers[name] = g; return g; };

    /* 1. 近傍(地球〜月): あたたかいパッド。D・A・E・F# を2本ずつわずかにずらしたノコギリ波で鳴らし、ゆっくり開閉するローパスで丸める */
    { const out = layer("near", 0.5), f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 620; f.Q.value = 0.6; f.connect(out); lfo(ctx, 0.035, 260, f.frequency);
      [N.D2, N.A2, N.E3, N.Fs3].forEach((fr, i) => [-7, 6].forEach(dt => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = dt + i; g.gain.value = 0.028; o.connect(g); g.connect(f); o.start(); })); }
    /* 2. 太陽系: A・E・G#・C# の透明な響き(リディアンの明るさ)。音ごとに周期の違うゆらぎ。きらめきのベルは別に鳴らす */
    { const out = layer("solar", 0.85);
      [N.A3, N.E4, N.Gs4, N.Cs5].forEach((fr, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i % 2 ? "sine" : "triangle"; o.frequency.value = fr; g.gain.value = 0.02; o.connect(g); g.connect(out); o.start(); lfo(ctx, 0.05 + i * 0.027, 0.016, g.gain); }); }
    /* 3. 銀河: 低いDとAの持続音と、息づかいのような帯域ノイズ(銀河のゆっくりした回転のイメージ) */
    { const out = layer("galaxy", 0.7);
      [[N.D1, 0.1, "sine"], [N.A1, 0.07, "sine"], [N.D2, 0.04, "triangle"]].forEach(([fr, gv, ty]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = ty; o.frequency.value = fr; g.gain.value = gv; o.connect(g); g.connect(out); o.start(); });
      const n = noise(brown), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = "bandpass"; bp.frequency.value = 340; bp.Q.value = 0.9; g.gain.value = 0.07; n.connect(bp); bp.connect(g); g.connect(out); lfo(ctx, 0.06, 0.045, g.gain); lfo(ctx, 0.021, 120, bp.frequency); }
    /* 4. 銀河団〜宇宙の果て: 深海のような低く深い音。
          こもった低音のパッド(強いローパスで上の倍音を削る)、ゆっくり音程がゆれる最低音、水圧のようなうなり。
          ときどき遠くで低い音がゆっくり下降する(深海に響く遠い声のイメージ) */
    { const out = layer("cosmic", 0.8), f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 170; f.Q.value = 1.1; f.connect(out); lfo(ctx, 0.023, 65, f.frequency);
      [N.D2, N.A2, N.D3].forEach((fr, i) => [-6, 5].forEach(dt => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = dt + i * 2; g.gain.value = 0.05; o.connect(g); g.connect(f); o.start(); }));
      [[N.D1, 0.09], [N.A1, 0.05]].forEach(([fr, gv], i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = fr; g.gain.value = gv; o.connect(g); g.connect(out); o.start(); lfo(ctx, 0.017 + i * 0.011, 4, o.detune); });
      const n = noise(brown), lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = "lowpass"; lp.frequency.value = 120; lp.Q.value = 0.5; g.gain.value = 0.16; n.connect(lp); lp.connect(g); g.connect(out); lfo(ctx, 0.031, 0.08, g.gain);
      S.deepOut = out; }
    /* 5. 宇宙マイクロ波背景放射の近く: 音楽を消し、テレビの砂嵐のような雑音と、モールス信号のような断続音だけにする。
          まだ誰も到達していない領域を、遠くから届く不確かな通信のように表す */
    { const out = S.cmbOut = layer("cmb", 0.12), n = noise(white), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      hp.type = "highpass"; hp.frequency.value = 280; lp.type = "lowpass"; lp.frequency.value = 7500; g.gain.value = 0.13; n.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out); lfo(ctx, 0.17, 0.03, g.gain);
      // モールス信号の発信音: 720 Hz 前後の正弦波を、電信のようにオン・オフする
      const mo = S.morseOsc = ctx.createOscillator(), mg = S.morseG = ctx.createGain(), fade = ctx.createGain(), bp = ctx.createBiquadFilter();
      mo.type = "sine"; mo.frequency.value = 720; mg.gain.value = 0; fade.gain.value = 0.2; bp.type = "bandpass"; bp.frequency.value = 720; bp.Q.value = 3;
      mo.connect(mg); mg.connect(bp); bp.connect(fade); fade.connect(out); lfo(ctx, 0.37, 0.06, fade.gain); mo.start(); }
    /* 6. 地上: 風。茶色いノイズを帯域通過させ、ゆっくり変わる突風のゆらぎをつける。夜は低く、昼は少し明るく */
    { const out = layer("wind", 0.35), n = noise(brown), bp = S.windBP = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.7; g.gain.value = 0.11;
      n.connect(bp); bp.connect(g); g.connect(out); lfo(ctx, 0.083, 0.06, g.gain); lfo(ctx, 0.037, 160, bp.frequency); lfo(ctx, 0.013, 0.04, g.gain, "triangle"); }
    /* 7. 地上の夜: 静かな低いパッド(近傍の層を1オクターブ下げて、さらに暗く) */
    { const out = layer("night", 0.6), f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 380; f.connect(out);
      [N.D2, N.A2, N.E3].forEach((fr, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = fr; o.detune.value = i * 3 - 3; g.gain.value = 0.03; o.connect(g); g.connect(f); o.start(); lfo(ctx, 0.04 + i * 0.02, 0.018, g.gain); }); }
    document.addEventListener("visibilitychange", () => { if (!S.ctx) return; if (document.hidden) S.ctx.suspend(); else if (S.on) S.ctx.resume(); });
  }

  /* 短い音: FM合成のベル。ratio=変調の比、idx=明るさ、dur=余韻 */
  function bell(freq, vel, opt) {
    if (!S.ctx || !S.on) return; opt = opt || {};
    const ctx = S.ctx, t = ctx.currentTime + 0.01, dur = opt.dur || 3.2;
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), a = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    c.frequency.value = freq; m.frequency.value = freq * (opt.ratio || 3.5); mg.gain.setValueAtTime(freq * (opt.idx || 1.6), t); mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + dur * 0.6);
    m.connect(mg); mg.connect(c.frequency);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(vel * 3.5, t + (opt.att || 0.006)); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    c.connect(a); let last = a; if (p) { p.pan.value = opt.pan || 0; a.connect(p); last = p; }
    const dry = ctx.createGain(); dry.gain.value = opt.dry === undefined ? 0.45 : opt.dry; last.connect(dry); dry.connect(S.master); last.connect(S.wet);
    c.start(t); m.start(t); c.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
    c.onended = () => { [c, m, mg, a, dry, p].forEach(n => n && n.disconnect()); };
  }
  function whoosh(out) { // 移動: ノイズの帯域を上下に動かす(遠ざかるときは下がり、近づくときは上がる)
    if (!S.ctx || !S.on) return;
    const ctx = S.ctx, t = ctx.currentTime + 0.01, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = S.whiteBuf || (S.whiteBuf = noiseBuffer(ctx, "white")); bp.type = "bandpass"; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(out ? 2400 : 300, t); bp.frequency.exponentialRampToValueAtTime(out ? 260 : 2200, t + 1.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    s.connect(bp); bp.connect(g); g.connect(S.master); g.connect(S.wet); s.start(t); s.stop(t + 2);
    s.onended = () => { [s, bp, g].forEach(n => n.disconnect()); };
  }

  /* 深海の遠い声: 低い音がゆっくり下がりながら消えていく */
  function deepCall() {
    const ctx = S.ctx, t = ctx.currentTime + 0.05, pairs = [[N.A2, N.D2], [N.D3, N.A2], [N.E3, N.A2]], [f0, f1] = pairs[Math.floor(Math.random() * pairs.length)];
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sine"; o2.type = "triangle"; lp.type = "lowpass"; lp.frequency.value = 320;
    [o, o2].forEach((x, i) => { x.frequency.setValueAtTime(f0 * (i ? 1.003 : 1), t); x.frequency.exponentialRampToValueAtTime(f1 * (i ? 1.003 : 1), t + 6); x.connect(lp); });
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 2); g.gain.exponentialRampToValueAtTime(0.0001, t + 7.5);
    lp.connect(g); g.connect(S.deepOut); o.start(t); o2.start(t); o.stop(t + 7.6); o2.stop(t + 7.6);
    o.onended = () => { [o, o2, lp, g].forEach(x => x.disconnect()); };
  }
  /* 砂嵐の「ザッ」というノイズの粒 */
  function crackle(at) {
    const ctx = S.ctx, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(), d = 0.004 + Math.random() * 0.018;
    s.buffer = S.whiteBuf || (S.whiteBuf = noiseBuffer(ctx, "white")); hp.type = "highpass"; hp.frequency.value = 1200 + Math.random() * 2500;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.035 + Math.random() * 0.08, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    s.connect(hp); hp.connect(g); g.connect(S.cmbOut); s.start(at, Math.random() * 3); s.stop(at + d + 0.01);
    s.onended = () => { [s, hp, g].forEach(x => x.disconnect()); };
  }
  /* モールス信号: 未到達の領域にちなんだ語句を、毎回ランダムに選んで送る。
     短点 約0.057秒(以前の1.5倍の速さ)、長点はその3倍。符号の間は短点1つ分、文字の間は3つ分、単語の間は7つ分 */
  const MORSE = { A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
    0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.", ".": ".-.-.-", "?": "..--.." };
  const PHRASES = ["UNKNOWN", "NO SIGNAL", "UNEXPLORED", "BEYOND", "CQ CQ", "HELLO?", "OLDEST LIGHT", "2.7K", "Z 1090"];
  const UNIT = 0.085 / 1.5;
  function morsePlan(msg) { // [開始, 長さ] の並びと全体の長さ(秒)
    const seg = []; let t = 0;
    [...msg].forEach((ch, i) => {
      if (ch === " ") { t += UNIT * 4; return; } // 直前の文字の後の3つ分と合わせて7つ分
      for (const sym of MORSE[ch] || "") { const len = sym === "." ? UNIT : UNIT * 3; seg.push([t, len]); t += len + UNIT; }
      if (i < msg.length - 1) t += UNIT * 2;
    });
    return { seg, dur: t };
  }
  function morse() {
    let msg; do msg = PHRASES[Math.floor(Math.random() * PHRASES.length)]; while (msg === S.lastMsg && PHRASES.length > 1); // 同じ語句が続かないようにする
    S.lastMsg = msg;
    const ctx = S.ctx, g = S.morseG.gain, t0 = ctx.currentTime + 0.15, amp = 0.55 + Math.random() * 0.45, plan = morsePlan(msg);
    S.morseOsc.frequency.setValueAtTime(708 + Math.random() * 24, t0); // 受信のたびに音程がわずかにずれる
    for (const [st, len] of plan.seg) { const a = t0 + st; g.setValueAtTime(0, a); g.linearRampToValueAtTime(amp, a + 0.004); g.setValueAtTime(amp, a + len - 0.004); g.linearRampToValueAtTime(0, a + len); }
    return plan.dur * 1000 + 150;
  }
  function morseStop() { if (!S.morseG) return; const t = S.ctx.currentTime; S.morseG.gain.cancelScheduledValues(t); S.morseG.gain.setTargetAtTime(0, t, 0.01); S.morseNext = 0; S.morseOn = false; }

  // 層ごとの音量の補正(実測した音圧をそろえるための係数)
  const LEVEL = { near: 2.3, solar: 4, galaxy: 1, cosmic: 1.3, cmb: 1, wind: 8, night: 2 };
  /* 毎フレーム呼ばれる(内部で間引く) */
  function update(st) {
    Object.assign(S.st, st);
    if (!S.ctx || !S.on) return;
    const now = performance.now(); if (now - S.last < 120) return; S.last = now;
    const { x, mode, night, day } = S.st, ground = mode === "ground", cmp = mode === "cmp";
    const cw = ground || cmp ? 0 : smooth(25.8, 26.3, x), k = (ground ? 0 : 1) * (1 - cw); // cw: 背景放射の近さ。近いほど音楽を消す
    const w = {
      near: k * (1 - smooth(9.5, 11, x)) * (cmp ? 0 : 1),
      solar: k * (cmp ? 0.55 : smooth(9.5, 11, x) * (1 - smooth(15.5, 17, x))),
      galaxy: k * (cmp ? 0 : smooth(15.5, 17, x) * (1 - smooth(21.5, 23, x))),
      cosmic: k * (cmp ? 0 : smooth(21.5, 23, x)),
      cmb: cw,
      wind: ground ? 0.55 + 0.45 * day : 0,
      night: ground ? night : 0
    };
    const t = S.ctx.currentTime;
    for (const n in w) S.layers[n].gain.setTargetAtTime(w[n] * LEVEL[n], t, 0.9);
    if (S.windBP) S.windBP.Q.setTargetAtTime(ground && day > 0.5 ? 0.45 : 0.7, t, 2);
    // 背景放射の近く: 砂嵐の粒と、モールス信号
    if (cw > 0.05) { const n = Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) crackle(t + 0.02 + Math.random() * 0.11); }
    if (cw > 0.5) { if (now >= (S.morseNext || 0)) { S.morseOn = true; S.morseNext = now + morse() + 2200 + Math.random() * 2600; } }
    else if (S.morseOn && cw < 0.3) morseStop();
    // 深海の遠い声: 宇宙の層が強いときだけ、ときどき
    if (w.cosmic > 0.4 && now > (S.deepT || 0)) { if (S.deepT) deepCall(); S.deepT = now + 9000 + Math.random() * 12000; }
    // 太陽系のきらめき: 太陽系の層が強いほど、ときどきベルが鳴る
    if (now > S.sparkT) {
      const p = w.solar * (cmp ? 0.2 : 1) + (ground ? night * 0.35 : 0);
      if (p > 0.05 && Math.random() < p * 0.55) bell(SPARK[Math.floor(Math.random() * SPARK.length)] * (ground ? 0.5 : 1), 0.02 * Math.min(1, p + 0.3), { pan: Math.random() * 1.6 - 0.8, dry: 0.25, dur: 4.5, idx: 0.8, ratio: 2 });
      S.sparkT = now + 1800 + Math.random() * 3200;
    }
  }
  const KIND = { planet: [N.E5, N.A5], star: [N.A5, N.E6], deep: [N.D3 * 2, N.A3 * 2], exotic: [N.A3, N.E4 * 1.006], craft: [N.B5, N.Fs5 * 2], cosmos: [N.D3, N.A3] };
  function event(name, p) {
    if (!S.ctx || !S.on) return; p = p || {};
    if (name === "select") { const ks = KIND[p.kind] || KIND.planet; bell(ks[0], 0.06, { dur: 2.4, pan: -0.15 }); setTimeout(() => bell(ks[1], 0.045, { dur: 2.8, pan: 0.15 }), 90); }
    else if (name === "fly") whoosh(p.out);
    else if (name === "size") { // 大きさ比べ: 冥王星で約1,200 Hz、おおいぬ座VY星で約100 Hz。大きい天体ほど低い音
      const f = 1200 * Math.pow(2, -0.606 * Math.log10(Math.max(1, p.R / 1.188e6)));
      bell(f, 0.09, { dur: 3.8, ratio: 2, idx: 1.1, pan: 0 }); bell(f / 2, 0.05, { dur: 4.5, ratio: 1, idx: 0.6 }); }
    else if (name === "tour") { bell(N.D5, 0.05, { dur: 3, ratio: 2 }); setTimeout(() => bell(N.A5, 0.04, { dur: 3.5, ratio: 2 }), 160); }
  }
  function setEnabled(on) {
    if (on && !S.ctx) { try { build(); } catch (e) { console.warn("音を初期化できませんでした", e); return false; } }
    S.on = on;
    if (S.ctx) {
      const t = S.ctx.currentTime;
      if (on) { S.ctx.resume(); S.master.gain.cancelScheduledValues(t); S.master.gain.setTargetAtTime(gainOf(S.vol), t, 0.6); S.last = 0; update({}); }
      else { morseStop(); S.master.gain.cancelScheduledValues(t); S.master.gain.setTargetAtTime(0, t, 0.25); setTimeout(() => { if (!S.on && S.ctx) S.ctx.suspend(); }, 1500); }
    }
    return true;
  }
  // 音量 0〜1 → 出力の大きさ。人の耳の感じ方に近づけるため2乗の曲線にする(80で約0.58、100で0.9)
  const gainOf = v => 0.9 * v * v;
  function setVolume(v) { S.vol = Math.max(0, Math.min(1, v)); if (S.ctx && S.on) S.master.gain.setTargetAtTime(gainOf(S.vol), S.ctx.currentTime, 0.08); }
  window.SOUND = { setEnabled, setVolume, update, event, get on() { return S.on; }, get vol() { return S.vol; }, _s: S, _morse: { PHRASES, MORSE, UNIT, morsePlan } };
})();
