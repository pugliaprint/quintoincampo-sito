// Modulo iscrizione (regali) e collegamenti configurabili.
(function () {
  var C = window.QIC || {};

  document.querySelectorAll("[data-ig]").forEach(function (a) { a.href = C.INSTAGRAM; });
  document.querySelectorAll("[data-tt]").forEach(function (a) { a.href = C.TIKTOK; });
  document.querySelectorAll("[data-mail]").forEach(function (a) {
    a.href = "mailto:" + C.EMAIL_COLLABORAZIONI + (a.dataset.mail ? "?subject=" + encodeURIComponent(a.dataset.mail) : "");
    if (!a.textContent.trim()) a.textContent = C.EMAIL_COLLABORAZIONI;
  });
  var anno = document.getElementById("anno");
  if (anno) anno.textContent = new Date().getFullYear();

  var form = document.querySelector("form.iscrizione");
  if (!form) return;
  var esito = form.querySelector(".esito");
  var btn = form.querySelector("button");

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    esito.className = "esito";
    var email = form.EMAIL.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      esito.textContent = "Controlla l'indirizzo email.";
      esito.classList.add("ko");
      return;
    }
    if (!form.OPT_IN.checked) {
      esito.textContent = "Spunta il consenso per ricevere le guide.";
      esito.classList.add("ko");
      return;
    }
    if (!C.BREVO_FORM_URL) {
      esito.innerHTML = 'L\'invio via email arriva a giorni. Intanto commenta <b>REGOLE</b> o <b>POSIZIONI</b> sotto un nostro post su <a href="' + C.INSTAGRAM + '" target="_blank" rel="noopener">Instagram</a>: te le mandiamo in DM.';
      esito.classList.add("ok");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Invio…";
    var dati = new FormData(form);
    dati.set("OPT_IN", "1");
    dati.set("locale", "it");
    fetch(C.BREVO_FORM_URL, { method: "POST", body: dati, mode: "no-cors" })
      .then(function () {
        esito.innerHTML = "Fatto! Ti abbiamo scritto una email: <b>clicca il link di conferma</b> e scarichi subito le due guide. Non la trovi? Guarda in Spam o Promozioni.";
        esito.classList.add("ok");
        form.reset();
      })
      .catch(function () {
        esito.textContent = "Qualcosa non è andato. Riprova tra poco.";
        esito.classList.add("ko");
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = "Mandamele";
      });
  });
})();
