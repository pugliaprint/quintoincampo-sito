// Comune a tutte le pagine: collegamenti, numeri dal vivo (numeri.json, aggiornato ogni giorno da GitHub Actions),
// tappe attive, quiz "buono o fallo", modulo email (Brevo).
(function () {
  var C = window.QIC || {};

  // ---- visite, provenienza e clic sui PDF
  if (C.UMAMI_WEBSITE_ID && ["quintoincampo.it", "www.quintoincampo.it"].includes(location.hostname)) {
    window.qicDatiStatistiche = function (_tipo, dati) {
      var pagina = new URL(dati.url, location.origin);
      var utm = new URLSearchParams();
      ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (nome) {
        var valore = pagina.searchParams.get(nome);
        if (/^[a-z0-9_-]{1,80}$/i.test(valore || "")) utm.set(nome, valore);
      });
      var campagna = utm.toString();
      dati.url = pagina.pathname + (campagna ? "?" + campagna : "");
      var provenienza = dati.referrer ? new URL(dati.referrer).origin : "";
      dati.referrer = provenienza === "null" ? "" : provenienza;
      return dati;
    };

    document.addEventListener("click", function (e) {
      var link = e.target.closest("a[download]");
      if (!link || !window.umami) return;
      var url = new URL(link.href);
      var guida = /^\/file\/([a-z0-9-]+)\.pdf$/.exec(url.pathname);
      if (url.origin === location.origin && guida) window.umami.track("scarica-" + guida[1]);
    });

    var umamiScript = document.createElement("script");
    umamiScript.src = "https://cloud.umami.is/script.js";
    umamiScript.dataset.websiteId = C.UMAMI_WEBSITE_ID;
    umamiScript.dataset.beforeSend = "qicDatiStatistiche";
    umamiScript.dataset.doNotTrack = "true";
    document.head.append(umamiScript);
  }

  document.querySelectorAll("[data-ig]").forEach(function (a) { a.href = C.INSTAGRAM; });
  document.querySelectorAll("[data-tt]").forEach(function (a) { a.href = C.TIKTOK; });
  document.querySelectorAll("[data-mail]").forEach(function (a) {
    a.href = "mailto:" + C.EMAIL_COLLABORAZIONI + (a.dataset.mail ? "?subject=" + encodeURIComponent(a.dataset.mail) : "");
    if (!a.textContent.trim()) a.textContent = C.EMAIL_COLLABORAZIONI;
  });
  var anno = document.getElementById("anno");
  if (anno) anno.textContent = new Date().getFullYear();

  // ---- numeri dal vivo
  var intero = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
  var corto = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(n); };
  var prendi = function (o, via) { return via.split(".").reduce(function (x, k) { return x == null ? x : x[k]; }, o); };
  function conta(el, fine, fmt) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt(fine); return; }
    var t0 = null, dur = 1400;
    function passo(ts) { if (!t0) t0 = ts; var u = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - u, 3); el.textContent = fmt(fine * e); if (u < 1) requestAnimationFrame(passo); }
    requestAnimationFrame(passo);
  }
  fetch("numeri.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (N) {
    if (!N) return;
    document.querySelectorAll("[data-n]").forEach(function (el) {
      var v = prendi(N, el.dataset.n); if (typeof v !== "number") return;
      var fmt = el.hasAttribute("data-k") ? corto : intero;
      var f = el.hasAttribute("data-piu") ? function (x) { return intero(x); } : fmt;
      el.dataset.fine = v; el._fmt = f;
      if (el.closest(".tabellone,.punteggi,.numeri")) el.textContent = f(0); else el.textContent = f(v);
    });
    var top = document.querySelector("[data-top]");
    if (top && N.top && N.top.length) {
      top.innerHTML = N.top.slice(0, 5).map(function (x) {
        var t = '<b>' + corto(x.views) + '</b><span>' + String(x.tema).replace(/[<>&]/g, "") + '</span>';
        return "<li>" + (x.link ? '<a href="' + encodeURI(x.link) + '" target="_blank" rel="noopener">' + t + "</a>" : t) + "</li>";
      }).join("");
    }
    var agg = document.querySelectorAll("[data-agg]");
    if (N.aggiornato) agg.forEach(function (el) { var d = new Date(N.aggiornato); el.textContent = "aggiornato il " + d.toLocaleDateString("it-IT", { day: "numeric", month: "long" }); });
  }).catch(function () {});

  // ---- tappe: si accende quella al centro dello schermo
  var tappe = document.querySelectorAll(".tappa");
  {
    // si controlla a ogni fotogramma (più affidabile degli eventi di scroll su telefono e con lo scroll veloce)
    var accendi = function () {
      var mid = innerHeight / 2;
      tappe.forEach(function (t) { var r = t.getBoundingClientRect(); t.classList.toggle("attiva", r.top <= mid && r.bottom > mid); });
      var m = document.querySelector("main"); if (m) document.body.classList.toggle("oltre", m.getBoundingClientRect().bottom < mid);
      document.querySelectorAll("[data-fine]:not([data-partito])").forEach(function (el) {
        if (!el.closest(".tabellone,.punteggi,.numeri")) return;
        var r = el.getBoundingClientRect(), box = el.closest(".tabellone,.punteggi,.numeri");
        if (r.top < innerHeight * 0.92 && r.bottom > 0 && getComputedStyle(box).opacity > 0.5) { el.setAttribute("data-partito", ""); conta(el, +el.dataset.fine, el._fmt); }
      });
      requestAnimationFrame(accendi);
    };
    requestAnimationFrame(accendi);
  }

  // ---- quiz
  var scelte = document.querySelectorAll("[data-scelta]"), esitoQ = document.querySelector(".esito-quiz"), risp = document.querySelector("[data-risposta]");
  scelte.forEach(function (b) {
    b.addEventListener("click", function () {
      scelte.forEach(function (x) { x.classList.toggle("scelto", x === b); x.setAttribute("aria-pressed", x === b); });
      var s = b.dataset.scelta;
      if (esitoQ) esitoQ.textContent = "Risposta presa. Scorri: la riguardiamo al rallentatore.";
      if (risp) risp.textContent = s === "fallo" ? "Avevi detto FALLO: occhio da arbitro." : "Avevi detto BUONO. Guarda bene il secondo tocco.";
      var dopo = document.querySelector("[data-risposta]");
      if (dopo) setTimeout(function () { dopo.closest(".tappa").scrollIntoView({ behavior: "smooth", block: "start" }); }, 650);
    });
  });

  // ---- modulo iscrizione (Brevo)
  var form = document.querySelector("form.iscrizione");
  if (!form) return;
  var esito = form.querySelector(".esito"), btn = form.querySelector("button");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    esito.className = "esito";
    var email = form.EMAIL.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { esito.textContent = "Controlla l'indirizzo email."; esito.classList.add("ko"); return; }
    if (!form.OPT_IN.checked) { esito.textContent = "Spunta il consenso per ricevere le guide."; esito.classList.add("ko"); return; }
    if (!C.BREVO_FORM_URL) {
      esito.innerHTML = 'L\'invio via email arriva a giorni. Intanto commenta <b>REGOLE</b> o <b>POSIZIONI</b> sotto un nostro post su <a href="' + C.INSTAGRAM + '" target="_blank" rel="noopener">Instagram</a>: te le mandiamo in DM.';
      esito.classList.add("ok"); return;
    }
    btn.disabled = true; btn.textContent = "Invio…";
    var dati = new FormData(form); dati.set("locale", "it"); dati.set("html_type", "simple"); dati.delete("OPT_IN");
    fetch(C.BREVO_FORM_URL, { method: "POST", body: dati, mode: "no-cors" })
      .then(function () { esito.innerHTML = "Fatto! Ti abbiamo scritto: <b>clicca il link di conferma</b> e scarichi subito tutte le guide in PDF. Non la trovi? Guarda in Spam o Promozioni."; esito.classList.add("ok"); form.reset(); })
      .catch(function () { esito.textContent = "Qualcosa non è andato. Riprova tra poco."; esito.classList.add("ko"); })
      .finally(function () { btn.disabled = false; btn.textContent = "Mandamele"; });
  });
})();

// ---- popup Tabellino nelle guide: compare dopo un po' di lettura, una volta ogni 3 giorni
(function () {
  var pop = document.getElementById("tb-pop");
  if (!pop) return;
  var K = "qic-tb-pop", ora = Date.now();
  try { if (ora - (+localStorage.getItem(K) || 0) < 3 * 864e5) return; } catch (e) {}
  var aperto = false;
  function apri() {
    if (aperto) return; aperto = true;
    window.removeEventListener("scroll", guarda);
    try { localStorage.setItem(K, String(Date.now())); } catch (e) {}
    pop.hidden = false; requestAnimationFrame(function () { pop.classList.add("su"); });
    pop.querySelector(".btn").focus({ preventScroll: true });
  }
  function chiudi() { pop.classList.remove("su"); setTimeout(function () { pop.hidden = true; }, 300); document.removeEventListener("keydown", esc); }
  function esc(e) { if (e.key === "Escape") chiudi(); }
  function guarda() { if (window.scrollY > Math.min(900, document.body.scrollHeight * 0.22)) apri(); }
  window.addEventListener("scroll", guarda, { passive: true });
  document.addEventListener("keydown", esc);
  pop.addEventListener("click", function (e) { if (e.target === pop || e.target.closest(".tb-pop-x,.tb-pop-dopo")) chiudi(); });
})();
