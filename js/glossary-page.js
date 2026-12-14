/* 用語集ページ */
"use strict";
(function () {
  const G = window.GLOSSARY, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MAPN = id => (window.COSMOS && COSMOS.byId[id] ? COSMOS.byId[id].n : "");
  $("gcats").innerHTML = `<button data-c="all" aria-pressed="true">すべて(${G.T.length})</button>` + G.CATS.map(([id, n]) => `<button data-c="${id}" aria-pressed="false">${esc(n)}</button>`).join("");
  $("glist").innerHTML = G.CATS.map(([cid, cn]) => {
    const items = G.T.filter(t => t.c === cid).sort((a, b) => a.r.localeCompare(b.r, "ja"));
    return `<section class="gcat" data-c="${cid}"><h2>${esc(cn)}</h2><div class="gitems">${items.map(t => `<article class="gi" id="g-${t.id}" data-q="${esc((t.w + t.r + (t.a || []).join("") + t.d).toLowerCase())}">
      <h3>${esc(t.w)}<span class="r">${esc(t.r)}</span></h3>${t.a && t.a.length ? `<p class="alias">別の呼び方: ${t.a.map(esc).join("、")}</p>` : ""}<p class="d">${esc(t.d)}</p>
      ${t.map || t.page ? `<div class="links">${t.map && MAPN(t.map) ? `<a class="lk" href="map.html#${t.map}">${esc(MAPN(t.map))}を3Dマップで見る →</a>` : ""}${t.page ? `<a class="lk alt" href="${t.page[0]}">${esc(t.page[1])}で読む →</a>` : ""}</div>` : ""}</article>`).join("")}</div></section>`;
  }).join("");
  // 説明文の中の別の用語は、ページ内のその項目へのリンクにする
  document.querySelectorAll(".gi").forEach(el => GLOSS.link(el.querySelector(".d"), { anchor: true, skip: el.id.slice(2) }));
  let cat = "all";
  function filter() {
    const q = $("gsearch").value.trim().toLowerCase(); let n = 0;
    document.querySelectorAll(".gi").forEach(el => { const ok = (cat === "all" || el.closest(".gcat").dataset.c === cat) && (!q || el.dataset.q.includes(q)); el.hidden = !ok; if (ok) n++; });
    document.querySelectorAll(".gcat").forEach(s => { s.hidden = !s.querySelector(".gi:not([hidden])"); });
    $("gcount").textContent = q || cat !== "all" ? `${n}語が見つかりました` : `${G.T.length}語`; $("gnone").hidden = n > 0;
  }
  $("gcats").addEventListener("click", e => { const b = e.target.closest("button[data-c]"); if (!b) return; cat = b.dataset.c; [...$("gcats").children].forEach(x => x.setAttribute("aria-pressed", String(x === b))); filter(); });
  $("gsearch").addEventListener("input", filter);
  filter();
  // 用語へのリンクで来たときは、その項目を目立たせる
  function mark() { document.querySelectorAll(".gi.on").forEach(e => e.classList.remove("on")); const h = decodeURIComponent(location.hash.slice(1)); const el = h && document.getElementById(h); if (el && el.classList.contains("gi")) { if (el.hidden) { cat = "all"; $("gsearch").value = ""; [...$("gcats").children].forEach(x => x.setAttribute("aria-pressed", String(x.dataset.c === "all"))); filter(); } el.classList.add("on"); el.scrollIntoView({ block: "center" }); } }
  window.addEventListener("hashchange", mark); mark();
})();
