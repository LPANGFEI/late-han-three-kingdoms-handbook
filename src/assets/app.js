(function () {
  "use strict";

  var root = document.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---- 主题 / 密度 ---- */
  var theme = store.get("sg.theme") || "light";
  var density = store.get("sg.density") || "cozy";
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-density", density);

  var themeBtn = document.getElementById("btn-theme");
  var denseBtn = document.getElementById("btn-dense");
  if (themeBtn) themeBtn.setAttribute("aria-pressed", theme === "dark");
  if (denseBtn) denseBtn.setAttribute("aria-pressed", density === "dense");
  if (themeBtn) themeBtn.addEventListener("click", function () {
    theme = theme === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", theme);
    themeBtn.setAttribute("aria-pressed", theme === "dark");
    store.set("sg.theme", theme);
  });
  if (denseBtn) denseBtn.addEventListener("click", function () {
    density = density === "dense" ? "cozy" : "dense";
    root.setAttribute("data-density", density);
    denseBtn.setAttribute("aria-pressed", density === "dense");
    store.set("sg.density", density);
  });

  /* ---- 目录抽屉 ---- */
  var sidebar = document.querySelector(".sidebar");
  var menuBtn = document.getElementById("btn-menu");
  if (menuBtn) menuBtn.addEventListener("click", function () { sidebar.classList.toggle("open"); });
  if (sidebar) sidebar.addEventListener("click", function (e) {
    if (e.target.closest("a") && window.innerWidth < 820) sidebar.classList.remove("open");
  });

  /* ---- 深度筛选 ---- */
  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip[data-depth]"));
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      chips.forEach(function (c) { c.classList.remove("on"); });
      chip.classList.add("on");
      root.setAttribute("data-filter", chip.getAttribute("data-depth"));
    });
  });

  /* ---- 搜索 ---- */
  var dataEl = document.getElementById("search-data");
  var DATA = dataEl ? JSON.parse(dataEl.textContent) : [];
  var q = document.getElementById("q");
  var pop = document.getElementById("results");
  var cur = -1;

  function norm(s) { return (s || "").toLowerCase().replace(/\s+/g, ""); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function score(it, toks) {
    var t = norm(it.t), a = norm(it.a), v = norm(it.v + " " + it.s), d = norm(it.d);
    var total = 0;
    for (var i = 0; i < toks.length; i++) {
      var k = toks[i];
      if (t.indexOf(k) !== -1) total += 120;
      else if (a.indexOf(k) !== -1) total += 70;
      else if (v.indexOf(k) !== -1) total += 26;
      else if (d.indexOf(k) !== -1) total += 20;
      else return -1;
    }
    if (it.k === "章节") total -= 5;
    if (it.k === "条目占位") total -= 25;
    return total;
  }

  function renderResults(list) {
    if (!pop) return;
    if (!list.length) {
      pop.innerHTML = '<div class="search-empty">没有命中。试试“刺史”“许昌”“荀彧”。</div>';
      pop.classList.add("on");
      cur = -1;
      return;
    }
    pop.innerHTML = list.map(function (r, i) {
      var it = r.it;
      var meta = it.v + (it.s ? " · " + it.s : "");
      return '<a class="rit" data-i="' + i + '" href="#' + esc(it.id) + '">' +
        '<span class="rt">' + esc(it.t) + '</span>' +
        '<span class="rm">' + esc(meta) + '</span></a>';
    }).join("");
    pop.classList.add("on");
    cur = 0;
    highlight();
  }

  function highlight() {
    if (!pop) return;
    var nodes = pop.querySelectorAll(".rit");
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle("cur", i === cur);
  }

  function runSearch() {
    var raw = (q.value || "").trim();
    if (!raw) { pop.classList.remove("on"); pop.innerHTML = ""; cur = -1; return; }
    var toks = raw.split(/\s+/).map(norm).filter(Boolean);
    var hits = [];
    for (var i = 0; i < DATA.length; i++) {
      var s = score(DATA[i], toks);
      if (s >= 0) hits.push({ it: DATA[i], s: s });
    }
    hits.sort(function (a, b) { return b.s - a.s; });
    renderResults(hits.slice(0, 24));
  }

  if (q) {
    q.addEventListener("input", runSearch);
    q.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { q.blur(); pop.classList.remove("on"); return; }
      var nodes = pop ? pop.querySelectorAll(".rit") : [];
      if (!nodes.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); cur = (cur + 1) % nodes.length; highlight(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); cur = (cur - 1 + nodes.length) % nodes.length; highlight(); }
      else if (e.key === "Enter") {
        e.preventDefault();
        var pick = nodes[cur] || nodes[0];
        if (pick) { window.location.hash = pick.getAttribute("href"); pop.classList.remove("on"); q.blur(); }
      }
    });
  }
  if (pop) pop.addEventListener("mousedown", function (e) {
    var a = e.target.closest("a.rit");
    if (a) { pop.classList.remove("on"); }
  });
  document.addEventListener("mousedown", function (e) {
    if (pop && q && !e.target.closest(".search-wrap")) pop.classList.remove("on");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); q.select(); }
  });

  /* ---- 当前节高亮 ---- */
  var secLinks = {};
  Array.prototype.forEach.call(document.querySelectorAll(".nav-sec a"), function (a) {
    secLinks[a.getAttribute("href").slice(1)] = a;
  });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        for (var k in secLinks) secLinks[k].classList.remove("active");
        if (secLinks[id]) secLinks[id].classList.add("active");
      });
    }, { rootMargin: "-15% 0px -70% 0px" });
    Array.prototype.forEach.call(document.querySelectorAll(".sec[id]"), function (s) { io.observe(s); });
  }

  /* ---- 图内图层切换 ---- */
  Array.prototype.forEach.call(document.querySelectorAll(".fig-toggle"), function (btn) {
    btn.addEventListener("click", function () {
      var fig = btn.closest("figure");
      var layer = fig ? fig.querySelector("#" + btn.getAttribute("data-layer")) : null;
      if (!layer) return;
      var on = layer.style.display !== "none";
      layer.style.display = on ? "none" : "inline";
      btn.setAttribute("aria-pressed", String(!on));
    });
  });

  /* ---- 回到顶部 ---- */
  var top = document.getElementById("totop");
  if (top) {
    window.addEventListener("scroll", function () {
      top.classList.toggle("on", window.scrollY > 700);
    }, { passive: true });
    top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  }

  /* ---- 打印时展开原文 ---- */
  var opened = [];
  window.addEventListener("beforeprint", function () {
    opened = [];
    Array.prototype.forEach.call(document.querySelectorAll("details.orig"), function (d) {
      if (!d.open) { d.open = true; opened.push(d); }
    });
  });
  window.addEventListener("afterprint", function () {
    opened.forEach(function (d) { d.open = false; });
    opened = [];
  });

  /* ---- 锚点定位闪烁 ---- */
  function jumpToHash() {
    if (!location.hash) return;
    var t = document.getElementById(location.hash.slice(1));
    if (!t) return;
    var y = t.getBoundingClientRect().top + window.pageYOffset - 78;
    window.scrollTo(0, Math.max(0, y));
  }
  window.addEventListener("hashchange", function () {
    var t = document.getElementById(location.hash.slice(1));
    if (!t) return;
    var y = t.getBoundingClientRect().top + window.pageYOffset - 78;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  });
  window.addEventListener("load", function () { setTimeout(jumpToHash, 50); });
})();
