(function () {
  "use strict";
  var CFG = window.CFG || {};
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  // ---------- yordamchilar ----------
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so'm"; }
  function esc(s) { var d = document.createElement("div"); d.textContent = String(s == null ? "" : s); return d.innerHTML; }
  function hav(a, b) {
    var R = 6371000, r = Math.PI / 180;
    var dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function shortAddr(s) {
    var p = String(s || "").split(", ");
    return p.length > 2 ? p.slice(-2).join(", ") : s;
  }
  function bbox(pts) {
    var a = [90, 180], b = [-90, -180];
    pts.forEach(function (p) {
      a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]);
      b[0] = Math.max(b[0], p[0]); b[1] = Math.max(b[1], p[1]);
    });
    return [a, b];
  }

  // ---------- tariflar ----------
  var TARIFFS = [
    { id: "eco", name: "Ekonom", car: "Chevrolet Spark, Nexia", base: 5000, km: 1800, min: 8000 },
    { id: "comfort", name: "Komfort", car: "Cobalt, Gentra", base: 7000, km: 2300, min: 11000 },
    { id: "business", name: "Biznes", car: "Malibu, Tracker", base: 11000, km: 3500, min: 17000 }
  ];
  var DRIVERS = [
    { n: "Aziz Karimov", c: "Chevrolet Cobalt", p: "50 A 123 BC", r: 4.9 },
    { n: "Jasur Tursunov", c: "Chevrolet Nexia 3", p: "50 B 482 KA", r: 4.8 },
    { n: "Bekzod Yusupov", c: "Chevrolet Gentra", p: "50 K 907 DA", r: 4.7 },
    { n: "Sardor Mirzayev", c: "Chevrolet Spark", p: "50 M 316 AB", r: 4.9 },
    { n: "Otabek Rahimov", c: "Chevrolet Malibu", p: "50 N 754 CD", r: 5.0 }
  ];

  // ---------- holat ----------
  var map, marks = {}, routeObj = null, routeToken = 0, driverMark = null, activeField = "to";
  var state = { from: null, to: null, tariff: "eco", dist: 0, time: 0, pts: [], order: null, timers: [], raf: null, tab: "order" };

  // ---------- ko'rinishlar ----------
  function showView(id) {
    $$(".view").forEach(function (v) { v.hidden = v.id !== "view-" + id; });
    var tab = (id === "history" || id === "profile") ? id : "order";
    state.tab = tab;
    $$("#nav button").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === tab); });
    if (id === "history") renderHistory();
    if (id === "profile") fillProfile();
  }
  function orderView() {
    if (!state.order) return "order";
    var s = state.order.status;
    if (s === "search") return "search";
    if (s === "done") return "done";
    return "ride";
  }
  $$("#nav button").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.dataset.tab;
      showView(t === "order" ? orderView() : t);
    });
  });
  window.onBack = function () {
    if (state.tab !== "order") { showView(orderView()); return true; }
    return false;
  };

  // ---------- kirish (ism, telefon) ----------
  function user() { return store.get("nt_user", null); }
  function showHello() { var u = user(); $("#hello").textContent = u ? "Salom, " + u.name : ""; }
  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("#nameInput").value.trim(), phone = $("#phoneInput").value.trim();
    if (phone.replace(/\D/g, "").length < 9) { alert("Telefon raqamini to'g'ri kiriting"); return; }
    store.set("nt_user", { name: name, phone: phone });
    $("#login").hidden = true; showHello();
  });
  function fillProfile() {
    var u = user() || {};
    $("#profName").value = u.name || ""; $("#profPhone").value = u.phone || "";
  }
  $("#saveProfile").addEventListener("click", function () {
    var n = $("#profName").value.trim(), p = $("#profPhone").value.trim();
    if (!n) return;
    store.set("nt_user", { name: n, phone: p }); showHello(); alert("Saqlandi");
  });
  $("#clearHistory").addEventListener("click", function () {
    if (confirm("Barcha buyurtmalar tarixi o'chirilsinmi?")) { store.set("nt_history", []); renderHistory(); }
  });

  // ---------- xarita ----------
  function loadMaps() {
    if (!CFG.YANDEX_API_KEY) { $("#setup").hidden = false; return; }
    var s = document.createElement("script");
    s.src = "https://api-maps.yandex.ru/2.1/?apikey=" + encodeURIComponent(CFG.YANDEX_API_KEY) +
      (CFG.SUGGEST_API_KEY ? "&suggest_apikey=" + encodeURIComponent(CFG.SUGGEST_API_KEY) : "") + "&lang=ru_RU";
    s.onload = function () { ymaps.ready(initMap); };
    s.onerror = function () {
      $("#setup-msg").textContent = "Xarita yuklanmadi. Internetni va API kalitni tekshiring.";
      $("#setup").hidden = false;
    };
    document.head.appendChild(s);
  }

  function initMap() {
    map = new ymaps.Map("map", { center: CFG.CENTER, zoom: 13, controls: [] }, { suppressMapOpenBlock: true });
    map.events.add("click", function (e) {
      if (state.order) return;
      setPoint(activeField, e.get("coords"));
    });
    $("#fromInput").addEventListener("focus", function () { activeField = "from"; });
    $("#toInput").addEventListener("focus", function () { activeField = "to"; });
    bindSearch("from", "#fromInput");
    bindSearch("to", "#toInput");
    if (CFG.SUGGEST_API_KEY) {
      try {
        ["fromInput", "toInput"].forEach(function (id) {
          var sv = new ymaps.SuggestView(id, { boundedBy: CFG.BOUNDS, results: 5 });
          sv.events.add("select", function (e) {
            var val = e.get("item").value;
            geocodeText(val, id === "fromInput" ? "from" : "to");
          });
        });
      } catch (e) {}
    }
    locate(true);
  }

  function bindSearch(which, sel) {
    $(sel).addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); this.blur(); geocodeText(this.value, which); }
    });
  }
  function geocodeText(text, which) {
    text = String(text || "").trim();
    if (!text || !map) return;
    var q = text.toLowerCase().indexOf("наманган") >= 0 || text.toLowerCase().indexOf("namangan") >= 0 ? text : CFG.CITY + ", " + text;
    ymaps.geocode(q, { results: 1, boundedBy: CFG.BOUNDS }).then(function (r) {
      var o = r.geoObjects.get(0);
      if (!o) { alert("Manzil topilmadi. Xaritadan tanlab ko'ring."); return; }
      setPoint(which, o.geometry.getCoordinates(), shortAddr(o.getAddressLine()));
    }, function () { alert("Qidiruvda xatolik. Internetni tekshiring."); });
  }

  function locate(initial) {
    function fallback() { if (initial) setPoint("from", CFG.CENTER); }
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(function (p) {
      var c = [p.coords.latitude, p.coords.longitude];
      setPoint("from", c); map.setCenter(c, 15);
    }, fallback, { enableHighAccuracy: true, timeout: 10000 });
  }
  $("#locBtn").addEventListener("click", function () { if (!state.order && map) locate(false); });

  function setPoint(which, coords, addr) {
    var p = { coords: coords, addr: addr || "Aniqlanmoqda…" };
    state[which] = p;
    var input = $(which === "from" ? "#fromInput" : "#toInput");
    input.value = p.addr;
    if (marks[which]) marks[which].geometry.setCoordinates(coords);
    else {
      marks[which] = new ymaps.Placemark(coords, {}, { preset: which === "from" ? "islands#greenCircleDotIcon" : "islands#redDotIcon" });
      map.geoObjects.add(marks[which]);
    }
    if (!addr) {
      ymaps.geocode(coords, { results: 1 }).then(function (r) {
        var o = r.geoObjects.get(0);
        p.addr = o ? shortAddr(o.getAddressLine()) : "Tanlangan joy";
        if (state[which] === p) input.value = p.addr;
      }, function () { p.addr = "Tanlangan joy"; if (state[which] === p) input.value = p.addr; });
    }
    refreshRoute();
  }

  function clearRoute() {
    if (routeObj) { try { map.geoObjects.remove(routeObj); } catch (e) {} routeObj = null; }
  }
  function routePoints(r, a, b) {
    try {
      var pts = [];
      r.getPaths().each(function (path) {
        path.getSegments().forEach(function (s) { s.getCoordinates().forEach(function (c) { pts.push(c); }); });
      });
      return pts.length > 1 ? pts : [a, b];
    } catch (e) { return [a, b]; }
  }
  function fitTo(pts) {
    try { map.setBounds(bbox(pts), { checkZoomRange: true, zoomMargin: [70, 40, 330, 40] }); } catch (e) {}
  }
  function refreshRoute() {
    clearRoute();
    state.dist = 0; state.pts = [];
    if (!state.from || !state.to) { renderTariffs(); return; }
    var a = state.from.coords, b = state.to.coords, token = ++routeToken;
    if (hav(a, b) < 30) { renderTariffs(); return; }
    ymaps.route([a, b]).then(function (r) {
      if (token !== routeToken) return;
      routeObj = r;
      try {
        r.getPaths().options.set({ strokeColor: "111111", strokeWidth: 5, opacity: 0.85 });
        r.getWayPoints().options.set("visible", false);
      } catch (e) {}
      map.geoObjects.add(r);
      state.dist = r.getLength(); state.time = r.getTime();
      state.pts = routePoints(r, a, b);
      fitTo(state.pts); renderTariffs();
    }, function () {
      if (token !== routeToken) return;
      state.dist = hav(a, b) * 1.3; state.time = state.dist / 8.3; state.pts = [a, b];
      fitTo(state.pts); renderTariffs();
    });
  }

  // ---------- tariflar va narx ----------
  function price(t) {
    var km = state.dist / 1000;
    return Math.max(t.min, Math.round((t.base + km * t.km) / 500) * 500);
  }
  function currentTariff() { return TARIFFS.filter(function (t) { return t.id === state.tariff; })[0]; }
  function renderTariffs() {
    var has = state.dist > 0;
    $("#tariffs").innerHTML = TARIFFS.map(function (t) {
      return '<div class="tariff' + (t.id === state.tariff ? " sel" : "") + '" data-id="' + t.id + '">' +
        '<div class="tn">' + t.name + '</div><div class="tc">' + t.car + '</div>' +
        '<div class="tp">' + (has ? fmt(price(t)) : "dan " + fmt(t.min)) + '</div></div>';
    }).join("");
    $$(".tariff").forEach(function (el) {
      el.addEventListener("click", function () { state.tariff = el.dataset.id; renderTariffs(); });
    });
    $("#routeInfo").textContent = has
      ? (state.dist / 1000).toFixed(1) + " km · taxminan " + Math.max(1, Math.round(state.time / 60)) + " daqiqa"
      : "Manzilni tanlang";
    $("#orderBtn").disabled = !has;
    $("#goBtn").disabled = !has;
  }

  // ---------- haqiqiy taksi: Yandex Go deeplink ----------
  var GO_CLASS = { eco: "econom", comfort: "comfortplus", business: "business" };
  $("#goBtn").addEventListener("click", function () {
    if (!state.from || !state.to) return;
    var f = state.from.coords, t = state.to.coords;
    var url = "https://3.redirect.appmetrica.yandex.com/route" +
      "?start-lat=" + f[0].toFixed(6) + "&start-lon=" + f[1].toFixed(6) +
      "&end-lat=" + t[0].toFixed(6) + "&end-lon=" + t[1].toFixed(6) +
      "&tariffClass=" + (GO_CLASS[state.tariff] || "econom") +
      "&ref=namangantaxi&appmetrica_tracking_id=1178268795219780156&lang=uz";
    var h = store.get("nt_history", []);
    h.unshift({ id: Date.now(), ts: Date.now(), from: state.from.addr, to: state.to.addr,
      tariff: currentTariff().name + " (Yandex Go)", price: price(currentTariff()),
      dist: state.dist, pay: "cash", status: "done", rating: 0, driver: "" });
    store.set("nt_history", h.slice(0, 100));
    window.location.href = url;
  });

  // ---------- buyurtma jarayoni ----------
  function later(fn, ms) { var id = setTimeout(fn, ms); state.timers.push(id); }
  function stopAll() {
    state.timers.forEach(clearTimeout); state.timers = [];
    if (state.raf) { cancelAnimationFrame(state.raf); state.raf = null; }
  }
  function animate(pts, ms, onTick, onDone) {
    var seg = [], total = 0, i;
    for (i = 1; i < pts.length; i++) { var d = hav(pts[i - 1], pts[i]); seg.push(d); total += d; }
    var t0 = performance.now();
    function step(now) {
      var f = Math.min(1, (now - t0) / ms), want = f * total, k = 0;
      while (k < seg.length - 1 && want > seg[k]) { want -= seg[k]; k++; }
      var r = seg[k] ? Math.min(1, want / seg[k]) : 1;
      var a = pts[k], b = pts[k + 1] || pts[k];
      onTick([a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r], f);
      if (f < 1) state.raf = requestAnimationFrame(step);
      else { state.raf = null; if (onDone) onDone(); }
    }
    state.raf = requestAnimationFrame(step);
  }

  $("#orderBtn").addEventListener("click", function () {
    if (!state.from || !state.to || !state.dist) return;
    var t = currentTariff();
    state.order = {
      id: Date.now(), from: state.from.addr, to: state.to.addr, tariff: t.name,
      price: price(t), dist: state.dist, pay: $("#payMethod").value, ts: Date.now(), status: "search", rating: 0
    };
    showView("search");
    later(assignDriver, 3500);
  });

  function assignDriver() {
    var o = state.order; if (!o) return;
    var d = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
    o.driver = d; o.status = "arriving";
    $("#drvName").textContent = d.n; $("#drvCar").textContent = d.c;
    $("#drvPlate").textContent = d.p; $("#drvAvatar").textContent = d.n.charAt(0);
    $("#drvRating").textContent = "★ " + d.r.toFixed(1);
    $("#ridePrice").textContent = fmt(o.price);
    $("#ridePay").textContent = o.pay === "card" ? "Karta" : "Naqd pul";
    showView("ride");

    var pick = state.from.coords;
    var start = [pick[0] + (Math.random() - 0.5) * 0.016, pick[1] + (Math.random() - 0.5) * 0.02];
    driverMark = new ymaps.Placemark(start, {}, { preset: "islands#blackAutoIcon" });
    map.geoObjects.add(driverMark);
    var etaMin = 2 + Math.floor(Math.random() * 4);
    $("#rideStatus").textContent = "Haydovchi yo'lda · " + etaMin + " daqiqa";
    animate([start, pick], 9000, function (pos, f) {
      driverMark.geometry.setCoordinates(pos);
      var left = Math.max(1, Math.ceil((1 - f) * etaMin));
      $("#rideStatus").textContent = "Haydovchi yo'lda · " + left + " daqiqa";
    }, function () {
      o.status = "arrived";
      $("#rideStatus").textContent = "Haydovchi yetib keldi 🚕";
      later(startTrip, 3000);
    });
  }

  function startTrip() {
    var o = state.order; if (!o) return;
    o.status = "trip";
    $("#cancelRide").hidden = true;
    var pts = state.pts.length > 1 ? state.pts : [state.from.coords, state.to.coords];
    var ms = Math.min(22000, Math.max(9000, state.dist * 4));
    animate(pts, ms, function (pos, f) {
      driverMark.geometry.setCoordinates(pos);
      $("#rideStatus").textContent = "Safar davom etmoqda · " + Math.round(f * 100) + "%";
    }, finishOrder);
  }

  function finishOrder() {
    var o = state.order; if (!o) return;
    o.status = "done";
    saveHistory(o);
    $("#donePrice").textContent = fmt(o.price);
    $("#donePay").textContent = (o.pay === "card" ? "Karta orqali" : "Naqd pul") + " · " + (o.dist / 1000).toFixed(1) + " km";
    renderStars(0);
    showView("done");
  }

  function cancelOrder() {
    var o = state.order; if (!o) return;
    stopAll();
    o.status = "canceled"; saveHistory(o);
    resetOrder();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-act='cancel']") : null;
    if (t) cancelOrder();
  });

  function resetOrder() {
    stopAll();
    if (driverMark) { try { map.geoObjects.remove(driverMark); } catch (e) {} driverMark = null; }
    state.order = null; state.to = null;
    if (marks.to) { try { map.geoObjects.remove(marks.to); } catch (e) {} marks.to = null; }
    $("#toInput").value = ""; $("#cancelRide").hidden = false;
    refreshRoute(); activeField = "to";
    showView("order");
  }
  $("#closeDone").addEventListener("click", resetOrder);

  function renderStars(n) {
    $("#stars").innerHTML = [1, 2, 3, 4, 5].map(function (i) {
      return '<button data-s="' + i + '" class="' + (i <= n ? "on" : "") + '">★</button>';
    }).join("");
    $$("#stars button").forEach(function (b) {
      b.addEventListener("click", function () {
        var n2 = +b.dataset.s; renderStars(n2);
        var h = store.get("nt_history", []);
        if (state.order) {
          h.forEach(function (x) { if (x.id === state.order.id) x.rating = n2; });
          store.set("nt_history", h);
        }
      });
    });
  }

  // ---------- tarix ----------
  function saveHistory(o) {
    var h = store.get("nt_history", []);
    h.unshift({
      id: o.id, ts: o.ts, from: o.from, to: o.to, tariff: o.tariff, price: o.price, dist: o.dist,
      pay: o.pay, status: o.status, rating: o.rating || 0, driver: o.driver ? o.driver.n : ""
    });
    store.set("nt_history", h.slice(0, 100));
  }
  function renderHistory() {
    var h = store.get("nt_history", []);
    if (!h.length) { $("#historyList").innerHTML = '<p class="muted">Hozircha buyurtmalar yo\'q</p>'; return; }
    $("#historyList").innerHTML = h.map(function (x) {
      var d = new Date(x.ts);
      var ds = d.toLocaleDateString("ru-RU") + " " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
      var bad = x.status === "canceled";
      return '<div class="hitem"><div class="h1"><span>' + esc(x.tariff) +
        '<span class="tag' + (bad ? " bad" : "") + '">' + (bad ? "Bekor qilingan" : "Yakunlangan") + '</span></span>' +
        '<span>' + (bad ? "—" : fmt(x.price)) + '</span></div>' +
        '<div class="h2">' + esc(x.from) + ' → ' + esc(x.to) + '</div>' +
        '<div class="h2">' + ds + (x.driver ? " · " + esc(x.driver) : "") + (x.rating ? " · " + "★".repeat(x.rating) : "") + '</div></div>';
    }).join("");
  }

  // ---------- boshlash ----------
  showHello();
  renderTariffs();
  showView("order");
  if (!user()) $("#login").hidden = false;
  loadMaps();
})();
