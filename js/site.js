/* 読みものページ共通: 背景の星空(静止画を1回だけ描く) */
"use strict";
(function () {
  const cv = document.getElementById("stars"); if (!cv) return;
  function draw() {
    const d = Math.min(window.devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    cv.width = w * d; cv.height = h * d; const g = cv.getContext("2d"); g.scale(d, d);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 2600; i++) {
      const x = r() * w, y = r() * h, b = r(), rad = b > 0.985 ? 1.4 : b > 0.9 ? 0.9 : 0.6, t = r();
      g.fillStyle = t < 0.2 ? `rgba(255,214,170,${0.25 + b * 0.6})` : t < 0.4 ? `rgba(180,200,255,${0.25 + b * 0.6})` : `rgba(235,235,255,${0.2 + b * 0.55})`;
      g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  }
  draw(); addEventListener("resize", () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
})();
