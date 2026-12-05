(function () {
  "use strict";

  var root = document.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  var topbar = document.querySelector(".topbar");
  function syncTopbar() {
    if (topbar) root.style.setProperty("--topbar-h", topbar.offsetHeight + "px");
  }
  syncTopbar();
  window.addEventListener("resize", syncTopbar);
  if (window.ResizeObserver && topbar) new ResizeObserver(syncTopbar).observe(topbar);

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
  var scrim = document.getElementById("scrim");
  function setNav(open) {
    if (!sidebar) return;
    sidebar.classList.toggle("open", open);
    document.body.classList.toggle("nav-open", open);
    if (scrim) scrim.classList.toggle("on", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
  }
  if (menuBtn) menuBtn.addEventListener("click", function () { setNav(!sidebar.classList.contains("open")); });
  if (scrim) scrim.addEventListener("click", function () { setNav(false); });
  if (sidebar) sidebar.addEventListener("click", function (e) {
    if (e.target.closest("a") && window.innerWidth < 820) setNav(false);
  });
  Array.prototype.forEach.call(document.querySelectorAll(".nav-toggle"), function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var vol = btn.closest(".nav-vol");
      var collapsed = vol.classList.toggle("collapsed");
      btn.setAttribute("aria-expanded", String(!collapsed));
      btn.textContent = collapsed ? "▸" : "▾";
    });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
  window.addEventListener("resize", function () {
    if (window.innerWidth >= 820 && sidebar && sidebar.classList.contains("open")) setNav(false);
  });

  /* ---- 深度筛选 ---- */
  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip[data-depth]"));
  function setFilter(f) {
    root.setAttribute("data-filter", f);
    chips.forEach(function (c) {
      var on = c.getAttribute("data-depth") === f;
      c.classList.toggle("on", on);
      c.setAttribute("aria-pressed", String(on));
    });
  }
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () { setFilter(chip.getAttribute("data-depth")); });
  });
  setFilter(root.getAttribute("data-filter") || "全部");

  function revealTarget(id) {
    var t = document.getElementById(id);
    if (!t) return null;
    var vol = t.closest(".vol");
    var f = root.getAttribute("data-filter");
    if (vol && f && f !== "全部" && vol.getAttribute("data-depth") !== f) setFilter("全部");
    var wrap = t.closest(".table-wrap");
    if (wrap && wrap.scrollHeight > wrap.clientHeight + 2) {
      var wr = wrap.getBoundingClientRect();
      var tr = t.getBoundingClientRect();
      var delta = tr.top - wr.top;
      if (delta < 40 || delta > wrap.clientHeight - 80) wrap.scrollTop += delta - 40;
    }
    return t;
  }

  function scrollToTarget(t, smooth) {
    if (!t) return;
    var off = (topbar ? topbar.offsetHeight : 61) + 12;
    var y = t.getBoundingClientRect().top + window.pageYOffset - off;
    window.scrollTo({ top: Math.max(0, y), behavior: smooth ? "smooth" : "instant" });
  }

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
        if (pick) {
          var href = pick.getAttribute("href");
          if (location.hash === href) { var tt = revealTarget(href.slice(1)); if (tt) scrollToTarget(tt, true); }
          else window.location.hash = href;
          pop.classList.remove("on"); q.blur();
        }
      }
    });
  }
  if (pop) pop.addEventListener("mousedown", function (e) {
    var a = e.target.closest("a.rit");
    if (a) { pop.classList.remove("on"); }
  });
  if (pop) pop.addEventListener("click", function (e) {
    var a = e.target.closest("a.rit");
    if (!a) return;
    e.preventDefault();
    var href = a.getAttribute("href");
    pop.classList.remove("on");
    if (location.hash === href) { var t = revealTarget(href.slice(1)); if (t) scrollToTarget(t, true); }
    else location.hash = href;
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
        if (secLinks[id]) {
          secLinks[id].classList.add("active");
          var vol = secLinks[id].closest(".nav-vol");
          if (vol && vol.classList.contains("collapsed")) {
            vol.classList.remove("collapsed");
            var tb = vol.querySelector(".nav-toggle");
            if (tb) { tb.setAttribute("aria-expanded", "true"); tb.textContent = "▾"; }
          }
        }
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

  /* ---- 图放大 ---- */
  var zoomFig = null;
  function closeZoom() {
    if (!zoomFig) return;
    zoomFig.classList.remove("zoomed");
    zoomFig.removeAttribute("role");
    zoomFig.removeAttribute("aria-modal");
    document.body.classList.remove("fig-open");
    var b = zoomFig.querySelector(".fig-close");
    if (b) b.remove();
    zoomFig.focus();
    zoomFig.removeAttribute("tabindex");
    zoomFig = null;
  }
  document.addEventListener("click", function (e) {
    var fig = e.target.closest("figure.fig");
    if (!fig) return;
    if (fig.classList.contains("zoomed")) {
      if (e.target.closest(".fig-close") || !e.target.closest(".canvas")) closeZoom();
      return;
    }
    if (e.target.closest(".canvas")) {
      e.preventDefault();
      zoomFig = fig;
      fig.classList.add("zoomed");
      fig.setAttribute("role", "dialog");
      fig.setAttribute("aria-modal", "true");
      fig.setAttribute("tabindex", "-1");
      document.body.classList.add("fig-open");
      var close = document.createElement("button");
      close.className = "fig-close";
      close.type = "button";
      close.setAttribute("aria-label", "关闭放大图");
      close.textContent = "×";
      fig.appendChild(close);
      close.focus();
    }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeZoom(); });

  /* ---- 锚点定位 ---- */
  function jumpToHash(smooth) {
    if (!location.hash) return;
    var t = revealTarget(location.hash.slice(1));
    if (!t) return;
    if (Math.abs(t.getBoundingClientRect().top) > 2000) smooth = false;
    scrollToTarget(t, smooth);
  }
  window.addEventListener("hashchange", function () { setTimeout(function () { jumpToHash(true); }, 0); });
  window.addEventListener("load", function () { syncTopbar(); setTimeout(function () { jumpToHash(false); }, 50); });
})();
