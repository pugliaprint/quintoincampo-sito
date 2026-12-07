// Tabellino · by Quinto in Campo — l'app (PWA, JavaScript senza framework).
// Dati: Supabase (progetto "Tabellino"). Le scritture passano SOLO dalle funzioni del database (rpc), che fanno i controlli.
// Pagine (hash): #/notifiche · #/wrapped[/AAAA-MM] · #/amici · #/ partite · #/nuova · #/p/CODICE · #/profilo[/id] · #/giri · #/giro/ID · #/g/CODICE (invito) · #/impostazioni
(function () {
  "use strict";
  const C = window.TAB;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const vista = $("#vista");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const memo = {
    get: (k) => { try { return localStorage.getItem("tab_" + k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem("tab_" + k) : localStorage.setItem("tab_" + k, v); } catch (e) {} },
  };
  let IO = null; // { user, profilo, giocatore }

  // ---------- utilità ----------
  function avviso(msg, errore) {
    const a = $("#avviso"); a.textContent = msg; a.className = "avviso" + (errore ? " errore" : ""); a.hidden = false;
    clearTimeout(avviso.t); avviso.t = setTimeout(() => { a.hidden = true; }, 3200);
  }
  const errore = (e) => {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (/fetch|network|Failed to fetch/i.test(m)) return "Connessione assente: riprova tra poco.";
    if (/Token has expired|invalid/i.test(m) && /otp|token/i.test(m)) return "Codice sbagliato o scaduto: richiedine uno nuovo.";
    if (/rate limit|security purposes/i.test(m)) return "Troppi tentativi: aspetta un minuto e riprova.";
    return m.replace(/^.*?ERROR:\s*/, "");
  };
  async function rpc(nome, args) {
    const { data, error } = await sb.rpc(nome, args || {});
    if (error) throw error;
    return data;
  }
  const dataIt = (d, lungo) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", lungo ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
  const oggi = () => new Date().toLocaleDateString("sv-SE");
  const pct = (v, n) => (n ? Math.round((v / n) * 100) : 0);
  const incertezza = (rd) => Math.max(10, Math.round((+rd || 280) / 10) * 10);
  const livelloNome = (l) => (l < 900 ? "Principiante" : l < 1100 ? "Intermedio" : l < 1250 ? "Buono" : l < 1400 ? "Avanzato" : "Fortissimo");
  // ---------- dove gira l'app ----------
  const UA = navigator.userAgent;
  const IOS = /iphone|ipad|ipod/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const ANDROID = /android/i.test(UA);
  const TEL = IOS || ANDROID;
  const INSTALLATA = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const IN_APP = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat/i.test(UA);
  const PUSH_OK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const VERSIONE = (($('script[src*="app.js"]') || {}).src || "").replace(/.*v=/, "");
  let promptInstalla = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptInstalla = e; });
  // manifest solo fuori da iPhone: su iPhone fa usare a Safari un indirizzo fisso, mentre senza l'icona sulla Home apre l'indirizzo attuale (col codice "ponte")
  if (!IOS) { const m = document.createElement("link"); m.rel = "manifest"; m.href = "manifest.webmanifest"; document.head.appendChild(m); }
  // un solo codice "ponte" per pagina, messo nell'indirizzo che l'iPhone salverà sulla Home
  let pontePromessa = null;
  function assicuraPonte() {
    if (!IOS || INSTALLATA || !IO || !IO.profilo) return Promise.resolve();
    if (!pontePromessa) pontePromessa = rpc("crea_ponte")
      .then((cod) => history.replaceState(null, "", location.pathname + "?ponte=" + cod + location.hash))
      .catch(() => { pontePromessa = null; });
    return pontePromessa;
  }
  const vai = (h) => { if (location.hash === h) mostra(); else location.hash = h; };
  const linkPartita = (cod) => C.APP_URL + "?p=" + cod;
  const linkGiro = (cod) => C.APP_URL + "?g=" + cod;
  const wa = (testo) => "https://wa.me/?text=" + encodeURIComponent(testo);
  const linkAmico = (cod) => C.APP_URL + "?a=" + cod;
  const linkOspite = (cod) => C.APP_URL + "?o=" + cod;
  // dopo aver accettato un invito: chi non ha fatto il quiz del livello ci va (una volta sola), sennò si prosegue
  const vaiDopoInvito = (h, msg) => {
    if (IO && IO.giocatore && !IO.giocatore.partenza_fatta && !memo.get("partenza_proposta")) {
      memo.set("partenza_proposta", "1");
      avviso(msg + " Ora un minuto di domande per partire dal livello giusto.");
      return vai("#/partenza");
    }
    avviso(msg); vai(h);
  };
  const meseChiave = (d) => d.toLocaleDateString("sv-SE").slice(0, 7);
  const mesePrima = () => { const d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - 1); return meseChiave(d); };
  const meseNome = (k) => new Date(k + "-15T12:00:00").toLocaleDateString("it-IT", { month: "long" });
  const GIORNI = ["", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
  const iniziali = (n) => String(n || "?").trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  const avatar = (nome, foto, cl) => (foto ? `<img class="avatar ${cl || ""}" src="${esc(foto)}" alt="" loading="lazy">` : `<span class="avatar ${cl || ""}" aria-hidden="true">${esc(iniziali(nome))}</span>`);
  // tasti di condivisione: immagine (storie, Instagram), WhatsApp, Telegram, Facebook, X, copia link
  // un solo tasto "Condividi": le app si aprono in un pannello che sale dal basso
  // loghi ufficiali dei social (simple-icons, CC0)
  const LOGO = {instagram: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077", tiktok: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z", whatsapp: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z", telegram: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z", facebook: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"};
  const logo = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LOGO[k]}"/></svg>`;
  // xpCod: codice partita, se condividere su Instagram/TikTok dà XP
  function tastiCondividi(testo, url, conImmagine, etichetta, xpCod) {
    const t = encodeURIComponent(testo), u = encodeURIComponent(url), tu = encodeURIComponent(testo + " " + url);
    return `<button type="button" class="btn condividi-apri" data-apri-condividi><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>${etichetta || "Condividi"}</button>
    <div class="foglio" hidden role="dialog" aria-modal="true" aria-label="Condividi"><div class="foglio-box">
      <div class="riga fra"><h2>Condividi</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <div class="condividi">
      ${["instagram", "tiktok"].map((k) => `<button type="button" class="sc sc-${k}" ${conImmagine ? "data-img" : `data-social-testo="${esc(testo)}" data-url="${esc(url)}"`} data-social="${k}"${xpCod ? ` data-xp="${esc(xpCod)}"` : ""}><i>${logo(k)}</i><span>${k === "instagram" ? "Instagram" : "TikTok"}</span>${xpCod ? `<em class="sc-xp">+1 XP</em>` : ""}</button>`).join("")}
      <a class="sc sc-wa" href="https://wa.me/?text=${tu}" target="_blank" rel="noopener"><i>${logo("whatsapp")}</i><span>WhatsApp</span></a>
      <a class="sc sc-tg" href="https://t.me/share/url?url=${u}&text=${t}" target="_blank" rel="noopener"><i>${logo("telegram")}</i><span>Telegram</span></a>
      <a class="sc sc-fb" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener"><i>${logo("facebook")}</i><span>Facebook</span></a>
      <button type="button" class="sc sc-link" data-copia="${esc(url)}"><i>🔗</i><span>Copia link</span></button>
      ${navigator.share ? `<button type="button" class="sc sc-altro" data-nativo="${esc(testo)}" data-url="${esc(url)}"><i>•••</i><span>Altre app</span></button>` : ""}
    </div></div></div>`;
  }
  const chiudiFoglio = () => { $$(".foglio").forEach((f) => (f.hidden = true)); document.body.classList.remove("foglio-aperto"); };
  document.addEventListener("click", async (e) => {
    const apri = e.target.closest("[data-apri-condividi]");
    if (apri) { const f = apri.nextElementSibling; f.hidden = false; document.body.classList.add("foglio-aperto"); return; }
    if (e.target.classList.contains("foglio") || e.target.closest("[data-chiudi]")) return chiudiFoglio();
    const st = e.target.closest("[data-social-testo]");
    if (st) {
      chiudiFoglio();
      if (navigator.share) { try { await navigator.share({ text: st.dataset.socialTesto, url: st.dataset.url }); } catch (er) {} return; }
      try { await navigator.clipboard.writeText(st.dataset.socialTesto + " " + st.dataset.url); avviso("Testo copiato: incollalo su " + (st.dataset.social === "tiktok" ? "TikTok" : "Instagram")); } catch (er) {}
      return;
    }
    const n = e.target.closest("[data-nativo]");
    if (n) { chiudiFoglio(); try { await navigator.share({ text: n.dataset.nativo, url: n.dataset.url }); } catch (er) {} return; }
    if (e.target.closest(".foglio .sc")) setTimeout(chiudiFoglio, 50);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") chiudiFoglio(); });
  window.addEventListener("hashchange", chiudiFoglio);
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copia]"); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copia); avviso("Link copiato"); } catch (er) { prompt("Copia il link:", b.dataset.copia); }
  });
  // foto: ritaglio quadrato 320 px, jpeg, nello spazio del giocatore; le vecchie si tolgono
  async function riduciFoto(file) {
    const img = await new Promise((r, x) => { const i = new Image(); i.onload = () => r(i); i.onerror = x; i.src = URL.createObjectURL(file); });
    const lato = Math.min(img.naturalWidth, img.naturalHeight), cv = document.createElement("canvas"); cv.width = cv.height = 320;
    cv.getContext("2d").drawImage(img, (img.naturalWidth - lato) / 2, (img.naturalHeight - lato) / 2, lato, lato, 0, 0, 320, 320);
    return await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.82));
  }
  async function caricaFoto(blob) {
    const percorso = IO.user.id + "/" + Date.now() + ".jpg";
    const { error } = await sb.storage.from("foto").upload(percorso, blob, { contentType: "image/jpeg", upsert: true });
    if (error) throw error;
    const url = sb.storage.from("foto").getPublicUrl(percorso).data.publicUrl;
    await rpc("salva_foto", { p_url: url });
    const { data: vecchie } = await sb.storage.from("foto").list(IO.user.id);
    const via = (vecchie || []).map((f) => IO.user.id + "/" + f.name).filter((n) => n !== percorso);
    if (via.length) await sb.storage.from("foto").remove(via);
    if (IO.giocatore) IO.giocatore.foto = url;
    return url;
  }
  const fotoCampo = (nome, foto) => `<div class="foto-campo"><span id="foto-anteprima">${avatar(nome, foto, "grande")}</span>
      <div><label class="btn vuoto piccolo">${foto ? "Cambia foto" : "Aggiungi una foto"}<input type="file" accept="image/*" id="foto-file" hidden></label>
      <p class="nota">La vedono gli amici e compare sulla tua carta.</p></div></div>`;
  // collega il campo foto: se subito = true carica appena scelta, altrimenti la tiene per dopo (primo profilo)
  function attivaFoto(nome, subito) {
    const stato = { blob: null };
    const f = $("#foto-file"); if (!f) return stato;
    f.onchange = async () => {
      if (!f.files[0]) return;
      try {
        stato.blob = await riduciFoto(f.files[0]);
        $("#foto-anteprima").innerHTML = `<img class="avatar grande" src="${URL.createObjectURL(stato.blob)}" alt="">`;
        if (subito) { await caricaFoto(stato.blob); stato.blob = null; avviso("Foto salvata"); }
      } catch (er) { avviso("Non riesco a usare questa foto: provane un'altra.", true); }
    };
    return stato;
  }

  // partita (dal formato di vedi_partita o dalla select) -> forma comune
  function norm(p) {
    if (p.posti && p.posti[0] && p.posti[0].giocatori) { // dalla select con embedding
      return {
        codice: p.codice, data: p.data, stato: p.stato, vincitore: p.vincitore, circolo: p.circolo, creata_da: p.creata_da,
        posti: p.posti.map((x) => ({ id: x.giocatori.id, nome: x.giocatori.nome, foto: x.giocatori.foto, ospite: !x.giocatori.profilo_id, io: IO && x.giocatori.profilo_id === IO.user.id, coppia: x.coppia, lato: x.lato })),
        set: (p.set_partita || []).sort((a, b) => a.numero - b.numero).map((s) => [s.game_a, s.game_b, s.tb_a, s.tb_b]),
        conferme: (p.conferme || []).map((c) => ({ giocatore: c.giocatore_id, esito: c.esito })),
      };
    }
    return p;
  }
  const coppia = (p, c) => p.posti.filter((x) => x.coppia === c);
  const nomi = (p, c) => coppia(p, c).map((x) => x.nome).join(" / ");
  const punteggio = (p, mia) => p.set.map((s) => (mia === "B" ? `${s[1]}-${s[0]}` : `${s[0]}-${s[1]}`)).join(" ");
  const mia = (p) => { const m = p.posti.find((x) => x.io); return m ? m.coppia : null; };

  // conLink: i nomi aprono il profilo del giocatore
  function tabellone(p, conInvito, conLink) {
    const nome = (x) => conLink ? `<a class="gioc-link" href="#/profilo${x.io ? "" : "/" + x.id}">${esc(x.nome)}</a>` : esc(x.nome);
    const s = p.set.length;
    const riga = (c, ult) => {
      const vince = p.vincitore === c;
      const celle = p.set.map((x) => {
        const g = c === "A" ? x[0] : x[1], h = c === "A" ? x[1] : x[0], tb = c === "A" ? x[2] : x[3];
        return `<div class="g${g > h ? " vinto" : ""}${ult ? " ult" : ""}">${g}${tb != null ? `<sup>${tb}</sup>` : ""}</div>`;
      }).join("");
      return `<div class="nomi${ult ? " ult" : ""}${vince ? " vince" : ""}">${coppia(p, c).map((x) => `<span class="gioc">${avatar(x.nome, x.foto, "mini")}${x.ospite && conInvito ? `<span class="gn">${nome(x)} <button type="button" class="invita-mini" data-invita-ospite="${x.id}" aria-label="Invita ${esc(x.nome)} su WhatsApp">${logo("whatsapp")}Invita</button></span>` : nome(x) + (x.ospite ? " <small>ospite</small>" : "")}${x.io ? " <small>(tu)</small>" : ""}</span>`).join("")}</div>${celle}`;
    };
    return `<div class="tabellone" style="--s:${s}">${riga("A", false)}${riga("B", true)}</div>`;
  }
  const statoTesto = { da_confermare: "Da confermare", confermata: "Confermata", contestata: "Contestata", scaduta: "Non confermata" };
  const stato = (s) => `<span class="stato st-${s}"><i></i>${statoTesto[s] || s}</span>`;

  // ---------- sessione ----------
  async function carica() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { IO = null; return; }
    const [{ data: prof }, { data: gioc }] = await Promise.all([
      sb.from("profili").select("*").eq("id", session.user.id).maybeSingle(),
      sb.from("giocatori").select("id,nome,livello,partite_livello,foto,rd,partenza_fatta").eq("profilo_id", session.user.id).maybeSingle(),
    ]);
    IO = { user: session.user, profilo: prof, giocatore: gioc };
  }

  // ---------- router ----------
  async function mostra() {
    const h = location.hash.replace(/^#\/?/, "");
    const [v, arg, arg2] = h.split("/");
    $("#menu").hidden = !(IO && IO.profilo);
    document.body.classList.toggle("con-menu", !!(IO && IO.profilo));
    $("#ingranaggio").hidden = !(IO && IO.profilo);
    $("#ingranaggio").classList.toggle("attivo", v === "impostazioni");
    $("#campanella").hidden = !(IO && IO.profilo);
    $("#campanella").classList.toggle("attivo", v === "notifiche");
    if (IO && IO.profilo && v !== "notifiche") contaNotifiche();
    $$("#menu a").forEach((a) => a.classList.toggle("attivo", a.dataset.v === (v || "home")));
    window.scrollTo(0, 0);
    try {
      if (v === "p" && arg) return await vPartita(arg.toUpperCase());
      if (v === "g" && arg) return await vInvitoGiro(arg.toUpperCase());
      if (v === "a" && arg) return await vInvitoAmico(arg.toUpperCase());
      if (v === "o" && arg) return await vInvitoOspite(arg.toUpperCase());
      if (v === "guida") return vGuida(arg);
      if (!IO) return vAccedi();
      if (!IO.profilo) return vProfiloNuovo();
      assicuraPonte();
      const dopo = memo.get("dopo");
      if (dopo) { memo.set("dopo", null); return vai(dopo); }
      if (v === "nuova") return await vNuova();
      if (v === "modifica" && arg) return await vNuova(arg.toUpperCase());
      if (v === "profilo") return await vProfilo(arg || null);
      if (v === "giri") return await vGiri();
      if (v === "amici") return await vAmici();
      if (v === "wrapped") return await vWrapped(arg || null);
      if (v === "notifiche") return await vNotifiche();
      if (v === "installa") return await vInstalla();
      if (v === "partenza") return vPartenza();
      if (v === "pagelle") return await vPagelle();
      if (v === "admin") return await vAdmin();
      if (v === "numeri") return await vNumeri();
      if (v === "h2h" && arg) return await vTestaATesta(arg);
      if (v === "giro" && arg && arg2) return await vGiroGiocatore(arg, arg2);
      if (v === "giro" && arg) return await vGiro(arg);
      if (v === "impostazioni") return vImpostazioni();
      return await vHome();
    } catch (e) {
      vista.innerHTML = `<p class="vuoto-msg">${esc(errore(e))}</p><a class="btn vuoto" href="#/">Torna alle partite</a>`;
    }
  }

  // ---------- accesso con codice via email ----------
  function vAccedi(motivo) {
    vista.innerHTML = `
      <p class="occhiello">Tabellino</p>
      <h1>Le tue partite,<br><em>i tuoi numeri.</em></h1>
      <p class="sotto">${esc(motivo || "Segna le partite di padel con i tuoi amici, confermale su WhatsApp e guarda crescere il tuo livello.")}</p>
      <div id="google-box" hidden><button class="btn google" id="google" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z"/></svg>Entra con Google</button>
        <p class="oppure">oppure con l'email</p></div>
      <form class="scheda" id="f-email">
        <label class="campo">La tua email<input type="email" name="email" autocomplete="email" required placeholder="nome@esempio.it" value="${esc(memo.get("email") || "")}"></label>
        <button class="btn" type="submit">Mandami il codice</button>
        <p class="nota">Ti mandiamo un codice di 6 cifre: niente password da ricordare.</p>
      </form>
      <form class="scheda" id="f-codice" hidden>
        <label class="campo">Il codice che ti abbiamo mandato<input class="codice-otp" type="text" name="codice" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>
        <button class="btn" type="submit">Entra</button>
        <p class="nota">Non arriva? Guarda nella posta indesiderata. <a href="#" id="altra">Cambia email</a></p>
      </form>
      <p class="nota">Entrando accetti l'<a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">informativa privacy</a>.</p>
      <p class="g-link"><a href="#/guida">📖 Come funziona Tabellino</a></p>`;
    let email = "";
    googleAttivo().then((ok) => { if (ok && $("#google-box")) $("#google-box").hidden = false; });
    $("#google").onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: C.APP_URL } });
      if (error) avviso(errore(error), true);
    };
    $("#f-email").onsubmit = async (e) => {
      e.preventDefault();
      email = e.target.email.value.trim().toLowerCase();
      const b = e.target.querySelector("button"); b.disabled = true;
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: C.APP_URL } });
      b.disabled = false;
      if (error) return avviso(errore(error), true);
      memo.set("email", email);
      $("#f-email").hidden = true; $("#f-codice").hidden = false; $("#f-codice input").focus();
      avviso("Codice inviato a " + email);
    };
    $("#altra").onclick = (e) => { e.preventDefault(); $("#f-codice").hidden = true; $("#f-email").hidden = false; };
    $("#f-codice").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("button"); b.disabled = true;
      const { error } = await sb.auth.verifyOtp({ email, token: e.target.codice.value.trim(), type: "email" });
      b.disabled = false;
      if (error) return avviso(errore(error), true);
      await carica(); mostra();
    };
  }

  // ---------- profilo (primo accesso e modifica) ----------
  function moduloProfilo(p) {
    const sc = (nome, val, opz) => `<div class="scelte" data-campo="${nome}">${opz.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${val === v}">${t}</button>`).join("")}</div>`;
    return `
      <label class="campo">Il nome che vedono gli amici<input type="text" name="nome" maxlength="40" required value="${esc(p.nome || "")}" placeholder="Es. Marco R."></label>
      <div class="campo"><span class="campo">Giochi con la mano</span>${sc("mano", p.mano, [["destro", "Destra"], ["mancino", "Sinistra"]])}</div>
      <div class="campo"><span class="campo">Il lato dove giochi di più</span>${sc("lato", p.lato, [["destra", "Destra"], ["sinistra", "Sinistra"], ["entrambi", "Tutti e due"]])}</div>
      <label class="spunta"><input type="checkbox" name="consenso" ${p.consenso_email ? "checked" : ""}><span>Mandatemi ogni tanto le guide e i consigli di Quinto in Campo (facoltativo).</span></label>`;
  }
  function leggiProfilo(f) {
    const v = (c) => { const b = $(`[data-campo=${c}] [aria-pressed=true]`, f); return b ? b.dataset.v : null; };
    return { p_nome: f.nome.value.trim(), p_mano: v("mano"), p_lato: v("lato"), p_consenso: f.consenso.checked };
  }
  function attivaScelte(r) {
    $$(".scelte", r).forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", g).forEach((x) => x.setAttribute("aria-pressed", x === b && x.getAttribute("aria-pressed") !== "true"));
    }));
  }
  function vProfiloNuovo() {
    vista.innerHTML = `
      <p class="occhiello">Ci siamo quasi</p>
      <h1>Il tuo<br><em>profilo.</em></h1>
      <form class="scheda" id="f-prof">${fotoCampo("", null)}${moduloProfilo({ nome: ((IO && IO.user && IO.user.user_metadata && (IO.user.user_metadata.full_name || IO.user.user_metadata.name)) || "").slice(0, 40) })}
        <label class="spunta"><input type="checkbox" name="eta" required><span>Ho almeno 14 anni.</span></label>
        <button class="btn" type="submit">Iniziamo</button>
      </form>`;
    attivaScelte(vista);
    const foto = attivaFoto("", false);
    $("#f-prof").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await rpc("salva_profilo", leggiProfilo(e.target)); await carica();
        if (foto.blob) { try { await caricaFoto(foto.blob); } catch (er) { avviso("Profilo pronto, ma la foto non è stata caricata: riprova dalle impostazioni.", true); } }
        avviso("Profilo pronto!");
        if (!memo.get("dopo")) vai("#/partenza"); else mostra();
      } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- partite ----------
  async function miePartite(limite) {
    const { data, error } = await sb.from("partite")
      .select("codice,data,stato,vincitore,circolo,creata_da,creata,posti(coppia,lato,giocatori(id,nome,profilo_id,foto)),set_partita(numero,game_a,game_b,tb_a,tb_b),conferme(giocatore_id,esito)")
      .order("data", { ascending: false }).order("creata", { ascending: false }).limit(limite || 40);
    if (error) throw error;
    return data.map(norm).filter((p) => p.posti.some((x) => x.io));
  }
  function voce(p) {
    const m = mia(p), altri = m === "A" ? "B" : "A", es = !p.vincitore ? "n" : p.vincitore === m ? "v" : "p";
    const conMe = coppia(p, m).filter((x) => !x.io).map((x) => x.nome).join("");
    return `<a class="voce" href="#/p/${p.codice}"><div><b>con ${esc(conMe)} vs ${esc(nomi(p, altri))}</b><small>${dataIt(p.data)}${p.circolo ? " · " + esc(p.circolo) : ""} · ${punteggio(p, m)}</small> ${p.stato !== "confermata" ? stato(p.stato) : ""}</div><span class="esito ${es}">${es === "v" ? "V" : es === "p" ? "P" : "="}</span></a>`;
  }
  async function vHome() {
    const [partite, ob, dv, sk, inv] = await Promise.all([miePartite(), rpc("obiettivi").catch(() => null), rpc("da_votare").catch(() => []),
      rpc("skill_di", { p_giocatore: null }).catch(() => null), rpc("miei_invitati").catch(() => [])]);
    const g = IO.giocatore;
    const daFare = partite.filter((p) => ["da_confermare", "contestata"].includes(p.stato) && !p.conferme.some((c) => c.giocatore === g.id));
    const attesa = partite.filter((p) => p.stato === "da_confermare" && p.creata_da === IO.user.id);
    const mp = mesePrima(), conWrapped = new Date().getDate() <= 10 && partite.some((p) => p.data.startsWith(mp) && ["confermata", "scaduta"].includes(p.stato));
    vista.innerHTML = `
      <div class="riga fra"><div class="riga">${avatar(IO.profilo.nome, g.foto, "medio")}<h1>Ciao<br><em>${esc(IO.profilo.nome)}</em></h1></div>
        <a class="voce" href="#/profilo" style="flex-direction:column;align-items:flex-end;gap:0"><small>Livello</small><b style="font:900 italic 34px/1 var(--cond);color:var(--palla)">${Math.round(g.livello)}</b><small>${livelloNome(g.livello)}</small><small class="nota-liv">${g.partite_livello >= 5 ? `±${incertezza(g.rd)}` : `provvisorio · ${g.partite_livello}/5 partite`}</small></a></div>
      ${!g.partenza_fatta ? `<a class="wr-invito partenza-invito" href="#/partenza"><span>🎯</span><div><b>Dicci come giochi</b><small>Un minuto di domande per partire dal livello giusto</small></div><i>›</i></a>` : ""}
      ${!IO.profilo.consenso_email && !memo.get("consenso_no") && partite.some((p) => ["confermata", "scaduta"].includes(p.stato)) ? `<div class="scheda chiara" id="chiedi-consenso">
        <p><b>Vuoi migliorare partita dopo partita?</b> Una volta a settimana l'errore da circolo da evitare e le nostre guide. Niente spam, ti cancelli quando vuoi.</p>
        <button class="btn" id="consenso-si">Sì: mandatemi ogni tanto le guide e i consigli di Quinto in Campo</button>
        <button class="btn vuoto" id="consenso-no" style="color:var(--navy);border-color:var(--navy)">No, grazie</button></div>` : ""}
      ${TEL && !INSTALLATA ? `<a class="wr-invito installa-invito" href="#/installa"><span>📲</span><div><b>Metti Tabellino sulla Home</b><small>Si apre come un'app, ti avvisa delle partite e non ti chiede più il codice</small></div><i>›</i></a>` : ""}
      ${INSTALLATA && PUSH_OK && Notification.permission === "default" && !memo.get("push_no") ? `<div class="scheda chiara" id="chiedi-push"><p><b>🔔 Attiva le notifiche</b><br>Ti avvisiamo quando un amico segna una partita con te, quando viene confermata e quando sblocchi un traguardo.</p>
        <button class="btn" id="push-si">Attiva le notifiche</button><button class="btn vuoto" id="push-no" style="color:var(--navy);border-color:var(--navy)">Non ora</button></div>` : ""}
      ${!g.foto ? `<a class="wr-invito" href="#/impostazioni"><span>📷</span><div><b>Aggiungi la tua foto</b><small>La vedono gli amici e compare sulla tua carta giocatore</small></div><i>›</i></a>` : ""}
      ${conWrapped ? `<a class="wr-invito" href="#/wrapped/${mp}"><span>🎁</span><div><b>Il tuo ${meseNome(mp)} su Tabellino</b><small>Partite, compagno del mese, bestia nera e livello: guardalo e condividilo</small></div><i>›</i></a>` : ""}
      ${dv && dv.length ? `<a class="wr-invito pagelle-invito" href="#/pagelle"><span>📝</span><div><b>Dai le pagelle${dv.length > 1 ? ` (${dv.length})` : ""}</b><small>Voti anonimi ai giocatori delle ultime partite: così si formano le skill sulle carte</small></div><i>›</i></a>` : ""}
      ${obiettiviHTML(ob, g)}
      ${partite.length ? consiglioQIC(sk) : ""}
      ${(inv || []).filter((x) => x.ha_giocato).length < 3 ? `<a class="wr-invito" href="#/amici"><span>👥</span><div><b>Invita un amico · +25 XP</b><small>Quando si iscrive col tuo link e gioca la prima partita, prendete 25 XP a testa</small></div><i>›</i></a>` : ""}
      ${daFare.length ? `<h2>Da confermare</h2><div class="lista">${daFare.map((p) => voce(p).replace('class="voce"', 'class="voce urgente"')).join("")}</div>` : ""}
      ${attesa.length ? `<h2>In attesa degli altri</h2><div class="lista">${attesa.map(voce).join("")}</div><p class="nota">Basta che confermi un avversario. Dopo 48 ore la partita conta lo stesso.</p>` : ""}
      <h2>Le tue partite</h2>
      ${partite.length ? `<div class="lista">${partite.filter((p) => !daFare.includes(p) && !attesa.includes(p)).map(voce).join("")}</div>` : `<div class="scheda"><p>Non hai ancora partite. Segna la prima: ci vogliono 30 secondi, e gli amici che non sono iscritti li aggiungi solo col nome.</p></div>`}
      <p class="g-link"><a href="#/guida">📖 Come funziona Tabellino: livello, XP, carte e pagelle</a></p>
      <div class="fisso"><a class="btn" href="#/nuova">+ Nuova partita</a></div>`;
    if ($("#push-si")) {
      $("#push-si").onclick = async () => { if (await attivaPush()) $("#chiedi-push").remove(); };
      $("#push-no").onclick = () => { memo.set("push_no", "1"); $("#chiedi-push").remove(); };
    }
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiSettimana(ob, b.dataset.social)));
    const si = $("#consenso-si"); if (si) {
      si.onclick = async () => { try { await rpc("registra_consenso", { p_consenso: true, p_fonte: "dopo_partita" }); await carica(); avviso("Fatto! Il primo consiglio arriva presto."); mostra(); } catch (er) { avviso(errore(er), true); } };
      $("#consenso-no").onclick = () => { memo.set("consenso_no", "1"); $("#chiedi-consenso").remove(); };
    }
  }

  // ---------- nuova partita ----------
  // codMod: codice della partita da modificare (solo chi l'ha creata, finché non è confermata)
  async function vNuova(codMod) {
    const noti = await rpc("rubrica"); // preferiti, poi chi hai incontrato più di recente
    const { data: giri } = await sb.from("giri").select("id,nome").order("nome");
    const circoli = JSON.parse(memo.get("circoli") || "[]");
    const sel = { compagno: null, a1: null, a2: null };
    let sets = [[0, 0], [0, 0]];
    const ruoli = [["compagno", "Il tuo compagno"], ["a1", "Avversario 1"], ["a2", "Avversario 2"]];
    let pm = null, latoMio = IO.profilo.lato;
    if (codMod) {
      pm = await rpc("vedi_partita", { p_codice: codMod });
      if (!pm || !pm.creata_da_me || !["da_confermare", "contestata"].includes(pm.stato)) {
        vista.innerHTML = `<p class="vuoto-msg">${pm ? "Questa partita non si può più modificare: è già confermata." : "Partita non trovata."}</p><a class="btn vuoto" href="#/">Torna alle partite</a>`; return;
      }
      const io = pm.posti.find((x) => x.io), altri = pm.posti.filter((x) => !x.io);
      const comp = altri.find((x) => x.coppia === io.coppia), avv = altri.filter((x) => x.coppia !== io.coppia);
      [["compagno", comp], ["a1", avv[0]], ["a2", avv[1]]].forEach(([r, x]) => {
        if (!x) return;
        sel[r] = { id: x.id };
        // in cima alla rubrica, così il giocatore scelto si vede subito
        const i = noti.findIndex((g) => g.id === x.id), g = i >= 0 ? noti.splice(i, 1)[0] : { id: x.id, nome: x.nome, foto: x.foto, ospite: x.ospite, liv: x.livello };
        noti.unshift(g);
      });
      const mioA = io.coppia === "A";
      sets = (pm.set || []).map((s) => { const v = mioA ? [s[0], s[1], s[2], s[3]] : [s[1], s[0], s[3], s[2]]; return v[2] == null && v[3] == null ? [v[0], v[1]] : v; });
      if (!sets.length) sets = [[0, 0]];
      if (io.lato) latoMio = io.lato;
    }
    vista.innerHTML = `
      <p class="occhiello">${pm ? "Modifica partita" : "Nuova partita"}</p>
      <h1>${pm ? "Correggi<br><em>la partita</em>" : "Com'è<br><em>finita?</em>"}</h1>
      ${pm ? `<p class="nota">Dopo il salvataggio gli altri la devono confermare di nuovo e le 48 ore ripartono.</p>` : ""}
      <form class="scheda" id="f-nuova">
        ${ruoli.map(([r, t]) => `<div class="giocatore" data-r="${r}"><span class="ruolo">${t}</span><div class="chips"></div>
          <input type="text" maxlength="40" placeholder="Cerca in rubrica o scrivi un nome nuovo" data-nuovo></div>`).join("")}
        <div class="campo"><span class="ruolo" style="font:800 italic 16px/1 var(--cond);letter-spacing:.1em;text-transform:uppercase;color:var(--grigio)">Tu giocavi a</span>
          <div class="scelte" data-campo="lato"><button type="button" data-v="destra" aria-pressed="${latoMio === "destra"}">Destra</button><button type="button" data-v="sinistra" aria-pressed="${latoMio === "sinistra"}">Sinistra</button></div></div>
      </form>
      <div id="pronostico"></div>
      <div class="scheda"><div class="riga fra"><h2>Punteggio</h2><span class="nota">tocca il numero per sceglierlo</span></div><div id="sets"></div>
        <div class="riga"><button class="btn vuoto piccolo" type="button" id="piu-set">+ Set</button><button class="btn vuoto piccolo" type="button" id="meno-set">− Set</button></div></div>
      <div class="scheda">
        <label class="campo">Data<input type="date" id="data" value="${pm ? pm.data : oggi()}" max="${oggi()}"></label>
        <label class="campo">Circolo (facoltativo)<input type="text" id="circolo" maxlength="60" list="circoli" placeholder="Es. Padel Club Bari" value="${pm && pm.circolo ? esc(pm.circolo) : ""}"><datalist id="circoli">${circoli.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
        ${giri && giri.length ? `<label class="campo">Giro<select id="giro"><option value="">Nessuno</option>${giri.map((g) => `<option value="${g.id}"${pm && pm.giro && pm.giro.id === g.id ? " selected" : ""}>${esc(g.nome)}</option>`).join("")}</select></label>` : ""}
      </div>
      ${pm ? `<a class="btn vuoto" href="#/p/${pm.codice}">Annulla, lascia com'era</a>` : ""}
      <div class="fisso"><button class="btn" id="salva">${pm ? "Salva le modifiche" : "Salva e manda agli altri"}</button></div>`;
    attivaScelte(vista);

    const _iscrittiTrovati = {};
    function disegnaChips() {
      const presi = Object.entries(sel).filter(([, v]) => v && v.id).map(([k, v]) => [k, v.id]);
      ruoli.forEach(([r]) => {
        const box = $(`[data-r=${r}] .chips`);
        const q = ($(`[data-r=${r}] [data-nuovo]`).value || "").trim().toLowerCase();
        box.innerHTML = noti.filter((g) => !presi.some(([k, id]) => k !== r && id === g.id) && (!q || g.nome.toLowerCase().includes(q))).slice(0, q ? 30 : 12)
          .map((g) => `<button type="button" class="chip${g.ospite ? " ospite" : ""}" data-id="${g.id}" aria-pressed="${sel[r] && sel[r].id === g.id}">${avatar(g.nome, g.foto, "mini")}${esc(g.nome)}${g.preferito ? " ★" : ""}</button>`).join("")
          || (q ? `<span class="nota">Nessuno in rubrica: «${esc(q)}» sarà aggiunto come nuovo giocatore.</span>` : `<span class="nota">La rubrica è vuota: scrivi il nome qui sotto.</span>`);
        if (q.length >= 2) cercaIscritti(q, (res) => {
          if ((($(`[data-r=${r}] [data-nuovo]`) || {}).value || "").trim().toLowerCase() !== q) return;
          const fuori = res.filter((x) => !noti.some((y) => y.id === x.id) && !presi.some(([, id]) => id === x.id));
          if (!fuori.length) return;
          if (!box.querySelector(".chip")) box.innerHTML = "";
          box.insertAdjacentHTML("beforeend", `<span class="nota" style="flex-basis:100%">Su Tabellino:</span>` + fuori.map((x) => `<button type="button" class="chip" data-id="${x.id}" data-iscritto="1">${avatar(x.nome, x.foto, "mini")}${esc(x.nome)} <small>+</small></button>`).join(""));
          fuori.forEach((x) => { _iscrittiTrovati[x.id] = x; });
        });
      });
      aggiornaPronostico();
    }
    // pronostico: probabilità dai livelli (Elo del doppio) e punti in palio per te
    function livDi(x) {
      if (x && x.id) { const g = noti.find((y) => y.id === x.id); if (g) return { l: +(g.liv || 1000), rd: +(g.rd || 280), calib: (g.partite_livello || 0) < 5, ospite: g.ospite, nome: g.nome }; }
      return { l: 1000, rd: 280, calib: true, ospite: true, nome: x ? x.nome : "?" };
    }
    function aggiornaPronostico() {
      const box = $("#pronostico"); if (!box) return;
      if (!sel.compagno || !sel.a1 || !sel.a2) { box.innerHTML = ""; return; }
      const io = { l: +IO.giocatore.livello, rd: +(IO.giocatore.rd || 280), calib: IO.giocatore.partite_livello < 5, ospite: false }, c = livDi(sel.compagno), a1 = livDi(sel.a1), a2 = livDi(sel.a2);
      const gq = (rd) => 1 / Math.sqrt(1 + 3 * Math.pow(Math.LN10 / 400, 2) * rd * rd / (Math.PI * Math.PI));
      const gl = gq(Math.sqrt((a1.rd * a1.rd + a2.rd * a2.rd) / 2));
      const e = 1 / (1 + Math.pow(10, -gl * ((io.l + c.l) / 2 - (a1.l + a2.l) / 2) / 400)), pn = Math.round(e * 100);
      const k = Math.min(64, Math.max(16, 16 + (io.rd - 50) * 48 / 250)) * (gl / gq(50)) * ([c, a1, a2].some((x) => x.ospite) ? 0.5 : 1);
      const su = Math.max(1, Math.round(k * (1 - e))), giu = Math.max(1, Math.round(k * e));
      const noi = IO.profilo.nome + " / " + c.nome, loro = a1.nome + " / " + a2.nome;
      const frase = pn >= 65 ? "Siete favoriti" : pn <= 35 ? "Sfavoriti: vincere sarebbe un'impresa" : "Partita aperta";
      const testo = `Pronostico Tabellino: ${noi} ${pn}% – ${100 - pn}% ${loro}. Chi vince? 👉`;
      box.innerHTML = `<div class="scheda pron"><div class="riga fra"><h2>Pronostico</h2><span class="pron-frase">${frase}</span></div>
        <div class="pron-barra" role="img" aria-label="Noi ${pn} per cento, loro ${100 - pn} per cento"><i style="--p:${pn}%"></i></div>
        <div class="riga fra pron-num"><b>Noi ${pn}%</b><b>${100 - pn}% Loro</b></div>
        <p class="nota">In palio per te: <b class="su">+${su}</b> se vincete, <b class="giu">−${giu}</b> se perdete${[io, c, a1, a2].some((x) => x.calib) ? ". Indicativo: qualcuno è ancora in calibrazione" : ""}.</p>
        ${tastiCondividi(testo, C.APP_URL, false, "Condividi il pronostico")}</div>`;
    }
    disegnaChips();
    ruoli.forEach(([r]) => {
      const b = $(`[data-r=${r}]`);
      b.addEventListener("click", async (e) => {
        const c = e.target.closest(".chip"); if (!c) return;
        if (c.dataset.iscritto) {
          const x = _iscrittiTrovati[c.dataset.id]; c.disabled = true;
          try { await rpc("aggiungi_amico", { p_giocatore: x.id }); svuotaCercati(); } catch (er) { c.disabled = false; return avviso(errore(er), true); }
          noti.push({ id: x.id, nome: x.nome, foto: x.foto, ospite: false, livello: x.livello, liv: x.livello || 1000, partite_livello: x.livello ? 5 : 0, rd: 280, n: 0, preferito: false });
          avviso(x.nome + " aggiunto alla rubrica");
        }
        sel[r] = sel[r] && sel[r].id === c.dataset.id ? null : { id: c.dataset.id };
        $("[data-nuovo]", b).value = ""; disegnaChips();
      });
      $("[data-nuovo]", b).addEventListener("input", (e) => { const n = e.target.value.trim(); sel[r] = n ? { nome: n } : null; disegnaChips(); });
    });

    // punteggio in verticale: colonne = set, righe = Noi / Loro; ▲ ▼ e il numero si può anche scegliere toccandolo
    const tieBreak = (s) => (s[0] === 7 && s[1] === 6) || (s[0] === 6 && s[1] === 7);
    function disegnaSet() {
      const opz = (v) => Array.from({ length: 16 }, (_, n) => `<option value="${n}"${n === v ? " selected" : ""}>${n}</option>`).join("");
      const cella = (i, k) => `<div class="cella${sets[i][k] > sets[i][1 - k] ? " alto" : ""}" data-i="${i}" data-k="${k}">
          <button type="button" data-d="1" aria-label="più">▲</button><select aria-label="${k ? "Loro" : "Noi"}, set ${i + 1}">${opz(sets[i][k])}</select><button type="button" data-d="-1" aria-label="meno">▼</button></div>`;
      const conTb = sets.some(tieBreak);
      $("#sets").innerHTML = `<div class="punti" style="--s:${sets.length}">
        <span></span>${sets.map((_, i) => `<span class="testa">${i + 1}° set</span>`).join("")}
        <span class="chi noi">Noi</span>${sets.map((_, i) => cella(i, 0)).join("")}
        <span class="chi">Loro</span>${sets.map((_, i) => cella(i, 1)).join("")}
        ${conTb ? `<span class="chi" style="font-size:13px">Tie-break</span>${sets.map((s, i) => tieBreak(s) ? `<div class="tb" data-i="${i}"><input inputmode="numeric" maxlength="2" data-t="2" value="${s[2] ?? ""}" placeholder="noi" aria-label="tie-break noi"><input inputmode="numeric" maxlength="2" data-t="3" value="${s[3] ?? ""}" placeholder="loro" aria-label="tie-break loro"></div>` : "<span></span>").join("")}` : ""}
      </div>`;
    }
    const cambia = (i, k, v) => { sets[i][k] = Math.max(0, Math.min(15, v)); if (!tieBreak(sets[i])) sets[i].length = 2; disegnaSet(); };
    disegnaSet();
    $("#sets").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-d]"); if (!b) return;
      const c = b.closest(".cella"), i = +c.dataset.i, k = +c.dataset.k;
      cambia(i, k, sets[i][k] + +b.dataset.d);
    });
    $("#sets").addEventListener("change", (e) => {
      const s = e.target.closest(".cella select"); if (!s) return;
      const c = s.closest(".cella"); cambia(+c.dataset.i, +c.dataset.k, +s.value);
    });
    $("#sets").addEventListener("input", (e) => {
      const t = e.target.closest("[data-t]"); if (!t) return;
      const i = +t.closest(".tb").dataset.i, v = t.value.replace(/\D/g, "");
      sets[i][+t.dataset.t] = v === "" ? null : +v;
    });
    $("#piu-set").onclick = () => { if (sets.length < 5) { sets.push([0, 0]); disegnaSet(); } };
    $("#meno-set").onclick = () => { if (sets.length > 1) { sets.pop(); disegnaSet(); } };

    $("#salva").onclick = async () => {
      if (!sel.compagno || !sel.a1 || !sel.a2) return avviso("Scegli il compagno e i due avversari", true);
      // qualsiasi punteggio va bene: vince chi ha più set; set pari = pareggio, a meno che l ultimo set sia rimasto a metà con una squadra avanti (lo decide il database)
      const lato = $("[data-campo=lato] [aria-pressed=true]");
      const circolo = $("#circolo").value.trim();
      const p = {
        data: $("#data").value || oggi(), circolo, giro: $("#giro") ? $("#giro").value : "",
        compagno: sel.compagno, avversari: [sel.a1, sel.a2], lato_mio: lato ? lato.dataset.v : "",
        set: sets.map((s) => (s.length > 2 && (s[2] != null || s[3] != null) ? [s[0], s[1], s[2], s[3]] : [s[0], s[1]])),
      };
      const b = $("#salva"); b.disabled = true;
      try {
        const cod = pm ? await rpc("modifica_partita", { p_codice: pm.codice, p }) : await rpc("crea_partita", { p });
        if (circolo) memo.set("circoli", JSON.stringify([circolo, ...circoli.filter((c) => c !== circolo)].slice(0, 6)));
        memo.set("appena", cod);
        if (pm) avviso("Partita modificata: ora gli altri la devono confermare");
        vai("#/p/" + cod);
      } catch (er) { b.disabled = false; avviso(errore(er), true); }
    };
  }

  // ---------- una partita (anche dal link, prima di entrare) ----------
  async function vPartita(cod) {
    const p = await rpc("vedi_partita", { p_codice: cod });
    if (!p) { vista.innerHTML = `<p class="vuoto-msg">Partita non trovata. Controlla il link.</p><a class="btn vuoto" href="./">Vai a Tabellino</a>`; return; }
    p.set = p.set || []; p.posti = p.posti || [];
    const m = mia(p), io = p.posti.find((x) => x.io);
    const giaConf = io && p.conferme.some((c) => c.giocatore === io.id);
    const aperta = ["da_confermare", "contestata"].includes(p.stato);
    const ospiti = p.posti.filter((x) => x.ospite);
    const appena = memo.get("appena") === cod; if (appena) memo.set("appena", null);
    const giocaQui = !!io;
    const testoP = `Partita del ${dataIt(p.data)}: ${nomi(p, "A")} ${punteggio(p, "A")} ${nomi(p, "B")}. ${aperta ? "Confermi il risultato su Tabellino? 👉" : "Guardala su Tabellino 👉"}`;
    const confermati = p.conferme.filter((c) => c.esito === "conferma").map((c) => (p.posti.find((x) => x.id === c.giocatore) || {}).nome).filter(Boolean);

    let azioni = "";
    if (!IO || !IO.profilo) {
      azioni = `<div class="scheda chiara"><p><b>Hai giocato questa partita?</b> Entra per confermare il risultato: le partite finiscono nel tuo profilo con il tuo livello.</p><button class="btn" id="entra">Entra e conferma</button></div>`;
    } else if (io && aperta && !giaConf) {
      azioni = `<div class="scheda chiara"><p><b>Il risultato è giusto?</b></p><button class="btn verde" id="ok">Confermo</button><button class="btn rosso" id="no">C'è un errore</button></div>`;
    } else if (!io && ospiti.length) {
      azioni = `<div class="scheda chiara"><p><b>Sei uno di questi giocatori?</b> Tocca il tuo nome: questa partita, e tutte quelle giocate da ospite, passano sul tuo profilo.</p>
        ${ospiti.map((x) => `<button class="btn vuoto" data-ospite="${x.id}" style="color:var(--navy);border-color:var(--navy)">Sono ${esc(x.nome)}</button>`).join("")}</div>`;
    }
    vista.innerHTML = `
      ${appena ? `<p class="occhiello">Salvata!</p>` : ""}
      <div class="riga fra"><h2>${dataIt(p.data, true)}</h2>${stato(p.stato)}</div>
      ${p.circolo ? `<p class="nota">${esc(p.circolo)}${p.giro ? " · giro " + esc(p.giro.nome) : ""}</p>` : ""}
      ${p.vincitore ? "" : `<span class="pari-msg">Pareggio</span>`}
      ${tabellone(p, !!(IO && IO.profilo), !!(IO && IO.profilo && (io || p.giro)))}
      ${pronosticoHTML(p)}
      <div id="stato-pagelle"></div>
      <div id="voti-partita"></div>
      <p class="nota">${confermati.length ? "Confermata da: " + confermati.map(esc).join(", ") : ""}${p.stato === "scaduta" ? " · Nessuno l'ha confermata in 48 ore: conta lo stesso." : ""}</p>
      ${azioni}
      ${appena ? `<div class="scheda"><p><b>Ora mandala agli altri:</b> basta che un avversario la confermi.</p>${tastiCondividi(testoP, linkPartita(cod), true, "Manda agli altri", giocaQui ? cod : "")}</div>` : tastiCondividi(testoP, linkPartita(cod), true, "Condividi la partita", giocaQui ? cod : "")}
      ${p.creata_da_me && aperta ? `<div class="scheda"><p><b>L'hai segnata tu</b> e non è ancora confermata: puoi correggerla o cancellarla. Dopo la conferma non si potrà più.</p>
        <a class="btn vuoto" href="#/modifica/${cod}" style="margin-bottom:10px">✏️ Modifica partita</a><button class="btn rosso" id="elimina">Elimina partita</button></div>` : ""}
      ${IO && IO.profilo && !p.creata_da_me ? tastoSegnala({ codice: cod }) : ""}
      ${IO && IO.profilo ? `<a class="btn vuoto" href="#/">Torna alle partite</a>` : ""}`;

    const conferma = async (esito, nota, ospite) => {
      try {
        const r = await rpc("conferma_partita", { p_codice: cod, p_esito: esito, p_nota: nota || null, p_ospite: ospite || null });
        await carica();
        const msg = r === "confermata" ? "Confermata! Il tuo profilo è aggiornato." : esito === "contesta" ? "Segnalato: chi l'ha creata la correggerà." : "Fatto";
        if (esito === "conferma") return vaiDopoInvito("#/p/" + cod, msg);
        avviso(msg); mostra();
      } catch (er) { avviso(errore(er), true); }
    };
    const e = $("#entra"); if (e) e.onclick = () => { memo.set("dopo", "#/p/" + cod); vai("#/"); };
    const ok = $("#ok"); if (ok) ok.onclick = () => conferma("conferma");
    const no = $("#no"); if (no) no.onclick = () => {
      const nota = prompt("Cosa c'è di sbagliato? (es. il secondo set era 6-3)") ;
      if (nota !== null) conferma("contesta", nota);
    };
    $$("[data-ospite]").forEach((b) => (b.onclick = () => conferma("conferma", null, b.dataset.ospite)));
    $$("[data-invita-ospite]").forEach((b) => (b.onclick = () => invitaOspite(p.posti.find((x) => x.id === b.dataset.invitaOspite))));
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiCard(p, b.dataset.social, b.dataset.xp)));
    // pagelle: a che punto sono gli altri (solo per chi ha giocato, partita chiusa da meno di 14 giorni)
    if (io && IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato) && (Date.now() - new Date(p.data + "T12:00:00")) / 864e5 <= 14) {
      rpc("stato_pagelle", { p_codice: cod }).then((sp) => {
        const box = $("#stato-pagelle"); if (!box || !sp || !sp.totali) return;
        box.innerHTML = `<div class="scheda"><div class="riga fra"><h2>📝 Pagelle</h2><b>${sp.fatte} su ${sp.totali}</b></div>
          <p class="nota">${sp.fatte >= sp.totali ? "Hanno votato tutti: le skill sono aggiornate." : "Voti anonimi dati dai giocatori iscritti di questa partita."}${sp.mie_mancanti ? "" : " Le tue le hai già date."}</p>
          ${sp.mie_mancanti ? `<a class="btn" href="#/pagelle">Dai le tue pagelle (${sp.mie_mancanti})</a>` : ""}</div>`;
      }).catch(() => {});
    }
    // i voti che ho ricevuto in questa partita: medie anonime, solo a pagelle chiuse e con almeno 2 votanti (regole nel database)
    if (io && IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato)) {
      rpc("voti_partita", { p_codice: cod }).then((v) => {
        const box = $("#voti-partita"); if (!box || !v) return;
        const testa = `<div class="riga fra"><h2>🗳️ Come ti hanno visto</h2>${v.votanti >= 2 ? `<b>da ${v.votanti} giocatori</b>` : ""}</div>`;
        if (!v.chiuse) { box.innerHTML = `<div class="scheda">${testa}<p class="nota">I voti che hai ricevuto in questa partita compaiono qui quando hanno votato tutti, o dopo 14 giorni. Così nessuno può capire chi li ha dati.</p></div>`; return; }
        if (v.votanti < 2) { box.innerHTML = `<div class="scheda">${testa}<p class="nota">${v.votanti ? "Troppo pochi voti per mostrarli senza svelare chi li ha dati: servono almeno 2 giocatori." : "In questa partita nessuno ti ha dato la pagella."}</p></div>`; return; }
        const righe = SKILL.filter(([k]) => v.skill && v.skill[k]).map(([k, t]) => {
          const x = v.skill[k], d = x.gen == null ? null : x.m - x.gen;
          const segno = d == null ? "" : d >= 0.5 ? `<i class="vp-su" title="sopra la tua media (${String(x.gen).replace(".", ",")})">▲</i>` : d <= -0.5 ? `<i class="vp-giu" title="sotto la tua media (${String(x.gen).replace(".", ",")})">▼</i>` : `<i class="vp-pari" title="in linea con la tua media">=</i>`;
          return `<div class="vp-riga"><span>${t}</span><div class="vp-barra"><b style="width:${(x.m / 5) * 100}%"></b></div><strong>${String(x.m).replace(".", ",")}</strong>${segno}</div>`;
        }).join("");
        box.innerHTML = `<div class="scheda">${testa}${righe || `<p class="nota">Nessuna skill ha ricevuto almeno 2 voti.</p>`}
          <p class="nota">Medie da 1 a 5 delle pagelle anonime di questa partita: nessuno vede chi le ha date.${righe.includes("vp-su") || righe.includes("vp-giu") || righe.includes("vp-pari") ? " ▲▼ rispetto alla tua media nelle altre partite." : ""}</p></div>`;
      }).catch(() => {});
    }
    const el = $("#elimina"); if (el) el.onclick = async () => {
      if (!confirm("Eliminare del tutto questa partita? Sparisce per tutti i giocatori.")) return;
      try { await rpc("elimina_partita", { p_codice: cod }); avviso("Partita eliminata"); vai("#/"); } catch (er) { avviso(errore(er), true); }
    };
  }

  async function xpCondivisione(cod, social) {
    if (!cod || !social || !IO || !IO.giocatore) return;
    try {
      const r = await rpc("xp_condivisione", { p_codice: cod, p_social: social });
      if (r && r.nuovi) avviso(`+1 XP per la condivisione su ${social === "tiktok" ? "TikTok" : "Instagram"} · totale ${r.totale} XP`);
    } catch (er) {}
  }
  // Instagram: un sito non può aprire l'app con l'immagine già dentro (serve un'app nativa con chiave Meta).
  // Android: l'immagine si salva nella galleria e si apre subito la fotocamera delle storie di Instagram,
  // dove è la prima foto in basso. iPhone: il menu di sistema è l'unica strada per passare l'immagine;
  // mandiamo solo l'immagine (col testo Instagram spesso non compare) e diciamo cosa toccare.
  // TikTok resta col menu di sistema: lì TikTok riceve già l'immagine.
  const APRI_APP = { instagram: "intent://story-camera#Intent;scheme=instagram;package=com.instagram.android;end" };
  async function versoSocial(blob, file, social, fatto) {
    if (!APRI_APP[social] || IN_APP) return false;
    const nomeApp = "Instagram";
    if (ANDROID) {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      avviso(`Immagine salvata: in ${nomeApp} sceglila dalla galleria (è la prima)`);
      setTimeout(() => { location.href = APRI_APP[social]; fatto && fatto(); }, 900);
      return true;
    }
    if (IOS && navigator.canShare && navigator.canShare({ files: [file] })) {
      avviso("Nel menu tocca Instagram, poi «Storia»");
      try { await navigator.share({ files: [file] }); fatto && fatto(); } catch (e) {}
      return true;
    }
    return false;
  }

  // ---------- card da condividere (1080×1920, per storie e WhatsApp) ----------
  async function condividiCard(p, social, xpCod) {
    try { await Promise.all([document.fonts.load('900 italic 100px "Barlow Condensed"'), document.fonts.load('800 italic 40px "Barlow Condensed"')]); } catch (e) {}
    const logo = await new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = "img/icona-192.png"; });
    const pr = p.pronostico, pv = pr && pr.colpaccio ? (p.vincitore === "A" ? pr.a : pr.b) : null;
    const cv = window.disegnaCard(p, { logo, colpaccio: pv });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "tabellino-" + p.codice + ".png", { type: "image/png" });
    if (await versoSocial(blob, file, social, () => xpCondivisione(xpCod, social))) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: "Su Tabellino: " + linkPartita(p.codice) }); await xpCondivisione(xpCod, social); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    avviso("Immagine salvata: pubblicala nelle storie!");
    setTimeout(() => xpCondivisione(xpCod, social), 2500);
  }

  // ---------- profilo: carta giocatore + analisi con grafici ----------
  const OVR = (l) => Math.max(40, Math.min(99, Math.round(40 + ((l - 700) / 800) * 59)));
  const POS = { destra: "DX", sinistra: "SX", entrambi: "DX/SX" };
  const f1 = (n) => Math.round(n * 10) / 10;
  // curva morbida tra i punti (Catmull-Rom -> Bézier)
  function curva(pts) {
    if (!pts.length) return "";
    let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
    }
    return d;
  }
  function cartaHTML(a) {
    const g = a.giocatore, calib = g.partite_livello < 5, T = window.temaCarta(OVR(g.livello), a.speciale, calib);
    const voci = window.vociCarta(a);
    const attr = voci.map((x) => `<div class="${x.v >= 80 ? "top" : ""}${x.stima ? " stima" : ""}"><b>${x.v}</b><span>${x.et}${x.stima ? "*" : ""}</span></div>`).join("");
    const stime = voci.some((x) => x.stima);
    const stile = `--c1:${T.c[0]};--c2:${T.c[1]};--c3:${T.c[2]};--cb:${T.bordo};--ct:${T.testo};--ca:${T.acc};--cs:${T.sotto};--cl:${T.luce}`;
    return `<div class="carta-ombra${T.speciale ? " speciale" : ""}" style="${stile}"><div class="carta-scudo"><div class="carta carta-${T.chiave}">
      <div class="carta-sup"><div class="carta-ovr"><b>${calib ? "?" : OVR(g.livello)}</b><span>${POS[g.lato] || "PADEL"}</span>${a.xp ? `<small class="carta-grado">${esc(a.xp.grado)}</small>` : ""}</div>${g.foto ? avatar(g.nome, g.foto, "carta-foto") : `<img src="img/icona-192.png" alt="" width="64" height="64">`}</div>
      <div class="carta-nome">${esc(g.nome)}</div>
      <div class="carta-liv">${calib ? `${livelloNome(g.livello)} · livello ${Math.round(g.livello)} provvisorio · ${g.partite_livello}/5 partite` : `${livelloNome(g.livello)} · livello ${g.livello}${g.rd ? ` ±${incertezza(g.rd)}` : ""}`}</div>
      <div class="carta-attr">${attr}</div>
      ${T.speciale && T.motivo ? `<div class="carta-motivo">${esc(T.motivo)}</div>` : ""}
      <div class="carta-rar">${T.nome}</div>
    </div></div></div>
    <p class="nota carta-spiega">${a.skill ? `Skill: le pagelle anonime degli altri giocatori (servono almeno 2 persone).${stime ? " * = stima dal questionario, da confermare." : ""} ` : ""}${T.speciale ? "Carta speciale: dura finché ne hai i requisiti." : calib ? `<br><b>Carta in calibrazione:</b> il voto e il colore (bronzo, argento o oro) si scoprono dopo 5 partite, quando il livello è affidabile. ${5 - g.partite_livello === 1 ? "Manca 1 partita" : `Mancano ${5 - g.partite_livello} partite`}.` : `Bronzo sotto 65, argento da 65, oro da 75.`}</p>`;
  }
  function grafLivello(a) {
    const pp = a.partite.filter((x) => x.livello != null);
    if (pp.length < 2) return `<p class="nota">Il grafico appare dopo 2 partite confermate.</p>`;
    const W = 600, H = 210, px = 14, py = 26;
    const v = pp.map((x) => x.livello), mn = Math.min(...v) - 15, mx = Math.max(...v) + 15;
    const pts = v.map((y, i) => [px + (i / (v.length - 1)) * (W - 2 * px), py + (1 - (y - mn) / (mx - mn)) * (H - 2 * py)]);
    const d = curva(pts), im = v.indexOf(Math.max(...v));
    const col = { V: "var(--verde)", P: "var(--rosso)", N: "var(--arancio)" };
    return `<svg class="g-livello" viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del livello, da ${v[0]} a ${v[v.length - 1]}">
      <defs><linearGradient id="sfuma" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DFFF4F" stop-opacity=".35"/><stop offset="1" stop-color="#DFFF4F" stop-opacity="0"/></linearGradient></defs>
      ${[0.25, 0.5, 0.75].map((t) => `<line x1="0" x2="${W}" y1="${py + t * (H - 2 * py)}" y2="${py + t * (H - 2 * py)}" class="griglia"/>`).join("")}
      <path d="${d} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z" fill="url(#sfuma)"/>
      <path d="${d}" class="linea"/>
      ${pts.map((p, i) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${pts.length > 30 ? 3 : 5}" fill="${col[pp[i].esito]}" stroke="#071026" stroke-width="2"/>`).join("")}
      <text x="${Math.min(W - 70, Math.max(40, pts[im][0]))}" y="${pts[im][1] - 12}" class="record">RECORD ${v[im]}</text>
    </svg>`;
  }
  function forma(a) {
    const ult = a.partite.slice(-10);
    if (!ult.length) return `<p class="nota">Ancora nessuna partita confermata.</p>`;
    return `<div class="forma">${ult.map((x) => `<span class="f-${x.esito}" title="${dataIt(x.data)}">${x.esito === "N" ? "=" : x.esito}</span>`).join("")}</div>`;
  }
  function radar(a) {
    const A = window.disegnaCarta.ATTR, S = 300, c = S / 2, R = 108;
    const pt = (i, r) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / A.length; return [c + Math.cos(ang) * r, c + Math.sin(ang) * r]; };
    const poli = (f) => A.map((_, i) => pt(i, f(i)).map(f1).join(",")).join(" ");
    return `<svg class="g-radar" viewBox="0 0 ${S} ${S}" role="img" aria-label="Stile di gioco">
      ${[0.25, 0.5, 0.75, 1].map((t) => `<polygon points="${poli(() => R * t)}" class="griglia"/>`).join("")}
      ${A.map((_, i) => `<line x1="${c}" y1="${c}" x2="${f1(pt(i, R)[0])}" y2="${f1(pt(i, R)[1])}" class="griglia"/>`).join("")}
      <polygon points="${poli((i) => (R * Math.max(0, a.attributi[A[i][0]] - 30)) / 69)}" class="area"/>
      ${A.map(([k, et], i) => { const [x, y] = pt(i, R + 26); return `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" dominant-baseline="middle">${et.slice(0, 3)} <tspan>${a.attributi[k]}</tspan></text>`; }).join("")}
    </svg>`;
  }
  function mesi(a) {
    const m = a.mesi.slice(-6);
    if (!m.length) return "";
    return `<div class="g-mesi">${m.map((x) => {
      const p = pct(x.v, x.n), nome = new Date(x.mese + "-15").toLocaleDateString("it-IT", { month: "short" });
      return `<div><span class="pct">${p}%</span><i style="--h:${Math.max(4, p)}%"></i><b>${nome}</b><small>${x.n} part.</small></div>`;
    }).join("")}</div>`;
  }
  function calendario(a) {
    const mappa = Object.fromEntries(a.settimane.map((x) => [x.s, x.n]));
    const lun = new Date(); lun.setHours(12); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7));
    const celle = [];
    for (let i = 25; i >= 0; i--) { const d = new Date(lun); d.setDate(d.getDate() - i * 7); const n = mappa[d.toLocaleDateString("sv-SE")] || 0; celle.push(`<i class="c${Math.min(n, 3)}" title="${n} partite"></i>`); }
    const tot = a.settimane.reduce((s, x) => s + x.n, 0);
    return `<div class="g-cal">${celle.join("")}</div><p class="nota">${tot} partite negli ultimi 6 mesi.</p>`;
  }
  function barre(lista, compagni) {
    if (!lista.length) return `<p class="nota">Ancora nessuno.</p>`;
    return `<div class="g-barre">${lista.slice(0, 6).map((x) => {
      const p = pct(x.v, x.n);
      return `<a href="#/profilo/${x.id}"><span class="nome">${esc(x.nome)}</span><span class="barra"><i style="--w:${Math.max(3, p)}%" class="${p >= 50 ? "su" : "giu"}"></i></span><span class="val">${compagni ? `${x.v}/${x.n}` : `${x.v}-${x.p}`}</span></a>`;
    }).join("")}</div>`;
  }
  async function vProfilo(id) {
    const [s, a, bdg, obp, sk] = await Promise.all([rpc("statistiche", { p_giocatore: id }), rpc("analisi", { p_giocatore: id }), rpc("badge_di", { p_giocatore: id }).catch(() => []), id ? null : rpc("obiettivi").catch(() => null), rpc("skill_di", { p_giocatore: id }).catch(() => null)]);
    a.skill = sk;
    const gi = s.giocatore, mio = IO.giocatore && gi.id === IO.giocatore.id;
    const { data: fg } = await sb.from("giocatori").select("foto,rd").eq("id", gi.id).maybeSingle();
    a.giocatore.foto = fg && fg.foto; a.giocatore.rd = fg && fg.rd;
    const invito = mio ? linkAmico(await rpc("mio_codice_amico")) : C.APP_URL;
    const voto = a.giocatore.partite_livello < 5 ? "in calibrazione" : "voto " + OVR(a.giocatore.livello);
    const ds = s.lati.destra, sn = s.lati.sinistra;
    const consigli = [];
    if (ds && sn && ds.n >= 3 && sn.n >= 3 && Math.abs(pct(ds.v, ds.n) - pct(sn.v, sn.n)) >= 15)
      consigli.push(`Vinci il ${pct(ds.v, ds.n)}% a destra e il ${pct(sn.v, sn.n)}% a sinistra. <a href="https://quintoincampo.it/guide/destra-o-sinistra/" target="_blank" rel="noopener">Chi deve giocare dove?</a>`);
    if (s.terzi_set.giocati >= 3 && pct(s.terzi_set.vinti, s.terzi_set.giocati) < 40)
      consigli.push(`Perdi spesso il terzo set (${s.terzi_set.vinti} su ${s.terzi_set.giocati}). Nei punti importanti conta sbagliare meno: <a href="https://quintoincampo.it/guide/" target="_blank" rel="noopener">le nostre guide</a>.`);
    consigli.push(`Ogni giorno un errore da circolo spiegato in 15 secondi: <a href="https://www.instagram.com/quintoincampo/" target="_blank" rel="noopener">seguici su Instagram</a>.`);
    const persona = (chi, x, txt) => `<div class="persona"><div><span class="chi">${chi}</span><br><b>${x ? `<a href="#/profilo/${x.id}">${esc(x.nome)}</a>` : "—"}</b></div><span class="nota">${x ? txt(x) : "dopo 3 partite"}</span></div>`;
    vista.innerHTML = `
      ${cartaHTML(a)}
      ${tastiCondividi(mio ? `La mia carta su Tabellino: ${voto}. E la tua quanto vale? Aggiungimi qui 👉` : `La carta di ${gi.nome} su Tabellino: ${voto} 👉`, invito, true)}
      ${!mio && gi.ospite ? `<a class="wr-invito" href="#" id="invita-ospite"><span>💬</span><div><b>Invita ${esc(gi.nome)} su WhatsApp</b><small>Non è ancora iscritto: col link si iscrive e queste partite passano sul suo profilo</small></div><i>›</i></a>` : ""}
      ${mio ? gradoHTML(a.xp) : `<a class="wr-invito" href="#/h2h/${gi.id}"><span>⚔️</span><div><b>Testa a testa</b><small>Tutte le partite tra te e ${esc(gi.nome)}: contro e insieme</small></div><i>›</i></a>`}
      <div class="numeri">
        <div><b>${s.partite}</b><span>Partite</span></div><div><b>${s.vinte}</b><span>Vinte</span></div><div><b>${pct(s.vinte, s.partite)}%</b><span>Vittorie</span></div>
        <div><b>${s.set_vinti}-${s.set_persi}</b><span>Set</span></div><div><b>${s.game_vinti}-${s.game_persi}</b><span>Game</span></div><div><b>${s.partite ? s.serie.n : 0}</b><span>${{ vittorie: "Vittorie di fila", pareggi: "Pareggi di fila" }[s.serie.tipo] || "Sconfitte di fila"}</span></div>
      </div>
      ${mio ? `<a class="wr-invito" href="#/wrapped/${meseChiave(new Date())}"><span>🎁</span><div><b>Il tuo mese su Tabellino</b><small>Il Wrapped di ${meseNome(meseChiave(new Date()))} e dei mesi passati</small></div><i>›</i></a>` : ""}
      ${traguardi(bdg, mio, obp && obp.traguardi)}
      <h2>Forma</h2>${forma(a)}
      <div class="scheda"><div class="riga fra"><h2>Livello</h2>${a.record ? `<span class="nota">record ${a.record}</span>` : ""}</div>${grafLivello(a)}
        <p class="nota legenda"><i class="f-V"></i> vinta <i class="f-P"></i> persa <i class="f-N"></i> pari</p></div>
      <div class="scheda"><h2>Stile di gioco</h2>${radar(a)}
        <p class="nota">Si calcola dalle tue partite: set decisivi (mentalità), partite riprese dopo il primo set perso (rimonta), game vinti (dominio), partite in cui non sei sparito (costanza), vittorie col compagno abituale (intesa), partite giocate (esperienza).</p></div>
      ${a.mesi.length ? `<div class="scheda"><h2>Vittorie mese per mese</h2>${mesi(a)}</div>` : ""}
      <div class="scheda"><h2>Quanto giochi</h2>${calendario(a)}</div>
      <div class="scheda"><h2>Con chi vinci</h2>${barre(a.compagni, true)}</div>
      <div class="scheda"><h2>Contro chi</h2>${barre(a.rivali, false)}<p class="nota">vinte-perse contro ogni avversario</p></div>
      <div class="scheda">
        ${persona("Compagno migliore", s.compagno_migliore, (x) => `${x.v} vinte su ${x.n}`)}
        ${persona("Bestia nera", s.bestia_nera, (x) => `${x.n - x.v} perse su ${x.n}`)}
        ${persona("Vittima preferita", s.vittima, (x) => `${x.v} vinte su ${x.n}`)}
      </div>
      <div class="numeri">
        <div><b>${ds ? pct(ds.v, ds.n) + "%" : "—"}</b><span>A destra</span></div><div><b>${sn ? pct(sn.v, sn.n) + "%" : "—"}</b><span>A sinistra</span></div>
        <div><b>${s.terzi_set.giocati ? `${s.terzi_set.vinti}/${s.terzi_set.giocati}` : "—"}</b><span>Terzi set</span></div>
      </div>
      ${s.pareggi ? `<p class="nota">Pareggi: ${s.pareggi}.</p>` : ""}
      ${s.rimonte ? `<p class="nota">Rimonte: ${s.rimonte} partite vinte dopo aver perso il primo set.</p>` : ""}
      ${mio ? consiglioQIC(sk) : ""}
      ${mio ? consigli.map((c) => `<div class="scheda consiglio"><p>${c}</p></div>`).join("") : ""}
      ${!mio && IO && IO.profilo ? tastoSegnala({ giocatore: gi.id }) : ""}
      <h2>Ultime partite</h2>
      <div class="lista">${s.ultime.length ? s.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><div><b>${dataIt(u.data, true)}</b>${u.stato !== "confermata" ? stato(u.stato) : ""}</div><span class="esito ${(u.esito || (u.vinta ? "V" : "P")).toLowerCase()}">${u.esito === "N" ? "=" : u.esito || (u.vinta ? "V" : "P")}</span></a>`).join("") : `<p class="vuoto-msg">Ancora nessuna partita.</p>`}</div>
      ${mio ? `<a class="btn vuoto" href="#/impostazioni">Impostazioni</a>` : ""}`;
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiCarta(a, b.dataset.social)));
    const iv = $("#invita-ospite"); if (iv) iv.onclick = (e) => { e.preventDefault(); invitaOspite(gi); };
  }
  async function condividiCarta(a, social) {
    try { await Promise.all([document.fonts.load('900 italic 100px "Barlow Condensed"'), document.fonts.load('800 italic 40px "Barlow Condensed"')]); } catch (e) {}
    const logo = await new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = "img/icona-192.png"; });
    const foto = a.giocatore.foto ? await new Promise((r) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = a.giocatore.foto; }) : null;
    const cv = window.disegnaCarta(a, { logo, foto, ovr: OVR(a.giocatore.livello), calib: a.giocatore.partite_livello < 5, tema: window.temaCarta(OVR(a.giocatore.livello), a.speciale, a.giocatore.partite_livello < 5) });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "carta-tabellino.png", { type: "image/png" });
    if (await versoSocial(blob, file, social)) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: "La mia carta Tabellino. E la tua quanto vale? " + C.APP_URL }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
    avviso("Carta salvata: pubblicala nelle storie!");
  }

  // ---------- giri ----------
  async function vGiri() {
    const { data: giri, error } = await sb.from("giri").select("id,nome,codice").order("nome");
    if (error) throw error;
    vista.innerHTML = `
      <p class="occhiello">Giri</p>
      <h1>Il tuo<br><em>giro.</em></h1>
      <p class="sotto">Il gruppo con cui giochi di solito: classifica del mese e partite di tutti, in un posto solo.</p>
      <div class="lista">${giri.map((g) => `<a class="voce" href="#/giro/${g.id}"><b>${esc(g.nome)}</b><span>›</span></a>`).join("") || ""}</div>
      <form class="scheda" id="f-giro"><label class="campo">Crea un giro<input type="text" name="nome" maxlength="50" required placeholder="Es. Giovedì sera al circolo"></label><button class="btn" type="submit">Crea e invita</button></form>`;
    $("#f-giro").onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await rpc("crea_giro", { p_nome: e.target.nome.value.trim() }); avviso("Giro creato: ora invita gli amici"); vai("#/giro/" + r.id); }
      catch (er) { avviso(errore(er), true); }
    };
  }
  // periodo scelto per ogni giro: "YYYY-MM" oppure "sempre" (di default il mese in corso)
  const periodoGiro = {};
  const pMese = (per) => (per === "sempre" ? null : per + "-01");
  const etichettaPer = (per) => (per === "sempre" ? "di sempre" : per === meseChiave(new Date()) ? "di " + meseNome(per) : "di " + meseNome(per) + " " + per.slice(0, 4));
  function sceltaPeriodo(per, mesi) {
    const ora = meseChiave(new Date()), lista = [...new Set([ora, ...(mesi || [])])].sort().reverse();
    return `<label class="campo">Periodo<select id="periodo"><option value="sempre"${per === "sempre" ? " selected" : ""}>Di sempre</option>${lista.map((m) => `<option value="${m}"${m === per ? " selected" : ""}>${meseNome(m).replace(/^./, (c) => c.toUpperCase())} ${m.slice(0, 4)}</option>`).join("")}</select></label>`;
  }
  const punti = (set) => (set || []).map((x) => `${x[0]}-${x[1]}`).join(" ");
  async function vGiro(id) {
    const { data: g, error } = await sb.from("giri").select("id,nome,codice").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!g) { vista.innerHTML = `<p class="vuoto-msg">Giro non trovato.</p>`; return; }
    const per = periodoGiro[id] || meseChiave(new Date());
    const d = await rpc("giro_dettaglio", { p_giro: id, p_mese: pMese(per) });
    const msg = `Entra nel nostro giro di padel "${g.nome}" su Tabellino: segniamo le partite e vediamo chi va più forte 👉`;
    const cl = d.classifica;
    vista.innerHTML = `
      <p class="occhiello">Giro</p>
      <h1>${esc(g.nome)}</h1>
      ${tastiCondividi(msg, linkGiro(g.codice), false, "Invita nel giro")}
      <div class="scheda">${sceltaPeriodo(per, d.mesi)}<p class="nota">${d.partite} ${d.partite === 1 ? "partita" : "partite"} del giro ${etichettaPer(per)}. Contano le partite segnate nel giro e quelle giocate solo tra membri.</p></div>
      <h2>Classifica ${etichettaPer(per)}</h2>
      <div class="lista classifica">${cl.length ? cl.map((r) => `<a class="voce" href="#/giro/${id}/${r.id}"><span class="nome"><b>${esc(r.nome)}</b><small>${r.vinte} vinte su ${r.partite}${r.pari ? ` · ${r.pari} pari` : ""} · set ${r.set_vinti}-${r.set_persi}${r.livello ? " · livello " + r.livello : ""}</small></span><span class="esito v">${pct(r.vinte, r.partite)}%</span></a>`).join("") : `<p class="vuoto-msg">Nessuna partita del giro in questo periodo.</p>`}</div>
      ${cl.length ? `<p class="nota">Tocca un nome per vedere i suoi numeri solo nel giro.</p>` : ""}
      ${d.coppie.length ? `<h2>Coppie migliori</h2><div class="lista">${d.coppie.map((c) => `<div class="voce"><span class="nome"><b>${esc(c.a.nome)} / ${esc(c.b.nome)}</b><small>${c.v} vinte su ${c.n} insieme</small></span><span class="esito v">${pct(c.v, c.n)}%</span></div>`).join("")}</div>` : ""}
      ${d.ultime.length ? `<h2>Ultime partite del giro</h2><div class="lista">${d.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><div><b>${esc(u.a)} vs ${esc(u.b)}</b><small>${dataIt(u.data)} · ${punti(u.set)}${u.vincitore ? "" : " · pari"}</small></div><span class="esito ${u.vincitore === "A" ? "v" : u.vincitore === "B" ? "p" : "n"}">${u.vincitore ? (u.vincitore === "A" ? "1" : "2") : "="}</span></a>`).join("")}</div>
        <p class="nota">1 = ha vinto la prima coppia, 2 = la seconda.</p>` : ""}
      <button class="btn rosso" id="esci">Esci dal giro</button>`;
    $("#periodo").onchange = (e) => { periodoGiro[id] = e.target.value; mostra(); };
    $("#esci").onclick = async () => {
      if (!confirm("Uscire dal giro " + g.nome + "?")) return;
      try { await rpc("esci_giro", { p_giro: id }); vai("#/giri"); } catch (er) { avviso(errore(er), true); }
    };
  }
  async function vGiroGiocatore(id, gid) {
    const { data: g } = await sb.from("giri").select("id,nome").eq("id", id).maybeSingle();
    if (!g) { vista.innerHTML = `<p class="vuoto-msg">Giro non trovato.</p>`; return; }
    const per = periodoGiro[id] || meseChiave(new Date());
    const [s, d] = await Promise.all([rpc("giro_giocatore", { p_giro: id, p_giocatore: gid, p_mese: pMese(per) }), rpc("giro_dettaglio", { p_giro: id, p_mese: null })]);
    const gi = s.giocatore || {};
    const persona = (chi, x, txt) => `<div class="persona"><div><span class="chi">${chi}</span><br><b>${x ? `<a href="#/giro/${id}/${x.id}">${esc(x.nome)}</a>` : "—"}</b></div><span class="nota">${x ? txt(x) : "servono più partite"}</span></div>`;
    vista.innerHTML = `
      <p class="occhiello"><a href="#/giro/${id}" style="color:inherit">‹ ${esc(g.nome)}</a></p>
      <div class="riga" style="gap:14px">${avatar(gi.nome || "?", gi.foto, "grande")}<h1 style="margin:0">${esc(gi.nome || "")}</h1></div>
      <p class="sotto">I numeri solo nelle partite del giro, ${etichettaPer(per)}.</p>
      <div class="scheda">${sceltaPeriodo(per, d.mesi)}</div>
      <div class="numeri">
        <div><b>${s.partite}</b><span>Partite</span></div><div><b>${s.vinte}</b><span>Vinte</span></div><div><b>${pct(s.vinte, s.partite)}%</b><span>Vittorie</span></div>
        <div><b>${s.set_vinti}-${s.set_persi}</b><span>Set</span></div><div><b>${s.game_vinti}-${s.game_persi}</b><span>Game</span></div><div><b>${s.pari}</b><span>Pari</span></div>
      </div>
      <div class="scheda">
        ${persona("Compagno migliore", s.compagno_migliore, (x) => `${x.v} vinte su ${x.n}`)}
        ${persona("Bestia nera", s.bestia_nera, (x) => `${x.p} perse su ${x.n}`)}
        ${persona("Vittima preferita", s.vittima, (x) => `${x.v} vinte su ${x.n}`)}
      </div>
      <div class="scheda"><h2>Con chi vince nel giro</h2>${barre(s.compagni, true)}</div>
      <div class="scheda"><h2>Contro chi</h2>${barre(s.rivali, false)}<p class="nota">vinte-perse contro ogni avversario</p></div>
      <h2>Partite nel giro</h2>
      <div class="lista">${s.ultime.length ? s.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><div><b>${dataIt(u.data, true)}</b></div><span class="esito ${u.esito.toLowerCase()}">${u.esito === "N" ? "=" : u.esito}</span></a>`).join("") : `<p class="vuoto-msg">Nessuna partita in questo periodo.</p>`}</div>
      <a class="btn vuoto" href="#/profilo/${gid}">Profilo completo</a>
      <a class="btn vuoto" href="#/giro/${id}">Torna al giro</a>`;
    $("#periodo").onchange = (e) => { periodoGiro[id] = e.target.value; mostra(); };
  }
  async function vInvitoGiro(cod) {
    const g = await rpc("vedi_giro_invito", { p_codice: cod });
    if (!g) { vista.innerHTML = `<p class="vuoto-msg">Invito non valido.</p><a class="btn vuoto" href="./">Vai a Tabellino</a>`; return; }
    vista.innerHTML = `
      <p class="occhiello">Invito</p>
      <h1>Entra nel giro<br><em>${esc(g.nome)}</em></h1>
      <p class="sotto">${g.membri} ${g.membri === 1 ? "giocatore" : "giocatori"} già dentro. Segnate le partite, confrontate i numeri, e a fine mese si vede chi comanda.</p>
      <button class="btn" id="entra">Entra nel giro</button>`;
    $("#entra").onclick = async () => {
      if (!IO || !IO.profilo) { memo.set("dopo", "#/g/" + cod); return vai("#/"); }
      try { const id = await rpc("entra_giro", { p_codice: cod }); await carica(); vaiDopoInvito("#/giro/" + id, "Sei dentro!"); } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- aggiornamento automatico ----------
  // L'app salvata sulla Home (iPhone) quando la riapri riprende da dov'era: qui controlliamo se è uscita una versione nuova e, se sì, ricarichiamo.
  const versione = (src) => ((src || "").match(/app\.js\?v=(\d+)/) || [])[1];
  async function controllaVersione() {
    try {
      const html = await (await fetch("index.html", { cache: "no-store" })).text();
      const nuova = versione(html), mia = versione(($('script[src*="app.js"]') || {}).src);
      if (nuova && mia && nuova !== mia && !document.querySelector("input:focus,textarea:focus")) {
        const reg = "serviceWorker" in navigator && (await navigator.serviceWorker.getRegistration());
        if (reg) await reg.update().catch(() => {});
        location.reload();
      }
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") controllaVersione(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) controllaVersione(); });

  // ---------- livello di partenza (questionario) ----------
  const COLPI = [
    ["bandeja", "Bandeja", "il colpo sopra la testa per tenere la rete"],
    ["vibora", "Víbora", "la bandeja con effetto laterale, più aggressiva"],
    ["parete", "Uscita dal vetro", "giocare la palla dopo che è rimbalzata sulla parete di fondo"],
    ["chiquita", "Chiquita", "la palla lenta e bassa ai piedi di chi sta a rete"],
    ["smash", "Smash per 3 o per 4", "lo smash che fa uscire la palla dal campo"],
    ["bajada", "Bajada", "attaccare la palla alta che esce dal vetro"],
    ["volee", "Volée bassa", "la volée sotto la rete, senza regalare il punto"],
    ["pallonetto", "Pallonetto in difesa", "il globo per riconquistare la rete"],
  ];
  function vPartenza() {
    if (IO.giocatore.partenza_fatta) { vista.innerHTML = `<div class="scheda"><p>Il tuo livello di partenza è già stato scelto: ora lo decidono le partite.</p></div><a class="btn" href="#/">Torna alle partite</a>`; return; }
    const sc = (nome, opz) => `<div class="scelte scelte-col" data-campo="${nome}">${opz.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="false">${t}</button>`).join("")}</div>`;
    const dom = (n, testo, nome, opz, nota) => `<div class="domanda" data-dom="${nome}"><p class="dom-t"><span>${n}</span>${testo}</p>${nota ? `<p class="nota">${nota}</p>` : ""}${sc(nome, opz)}</div>`;
    const pt = [`<option value="">Non ce l'ho</option>`].concat(Array.from({ length: 15 }, (_, i) => `<option value="${i / 2}">${String(i / 2).replace(".", ",")}</option>`)).join("");
    vista.innerHTML = `<p class="occhiello">Livello di partenza</p><h1>Come<br><em>giochi?</em></h1>
      <p class="sotto">Un minuto di domande per farti partire dal livello giusto. Rispondi sinceramente: dopo qualche partita conteranno solo i risultati, e chi si sopravvaluta scende in fretta.</p>
      <div class="scheda"><h2>Hai già un livello?</h2>
        <label class="campo">Livello Playtomic<select id="q-playtomic">${pt}</select></label>
        <label class="campo">Classifica FITP<select id="q-fitp"><option value="">Nessuna</option><option value="4.NC">4.NC</option><option value="4.6-4.4">da 4.6 a 4.4</option><option value="4.3-4.1">da 4.3 a 4.1</option><option value="3">3ª categoria</option><option value="2">2ª categoria o superiore</option></select></label>
        <p class="nota">Se ce l'hai, partiamo da lì e puoi saltare le altre domande.</p></div>
      <div id="questionario">
        <div class="scheda">
          ${dom(1, "Da quanto giochi a padel?", "anni", [[0, "Meno di 6 mesi"], [1, "Da 6 mesi a 1 anno"], [2, "Da 1 a 2 anni"], [3, "Da 2 a 4 anni"], [4, "Più di 4 anni"]])}
          ${dom(2, "Quanto spesso giochi?", "freq", [[0, "Meno di una volta a settimana"], [1, "Una volta a settimana"], [2, "Due volte a settimana"], [3, "Tre volte o più"]])}
          ${dom(3, "Hai preso lezioni?", "lezioni", [[0, "Mai"], [1, "Qualche lezione (meno di 10)"], [2, "Un corso, o da 10 a 30 lezioni"], [3, "Più di 30, o seguo un maestro con costanza"]])}
          ${dom(4, "Vieni da altri sport di racchetta?", "sport", [[0, "No"], [1, "Sì, tennis o altro da amatore"], [2, "Sì, tennis a livello agonistico"]])}
          ${dom(5, "Hai fatto tornei di padel?", "tornei", [[0, "Mai"], [1, "Sì, di circolo o amatoriali"], [2, "Sì, e arrivo spesso in fondo"], [3, "Sì, tornei FITP"]])}
          ${dom(6, "In campo sai quando salire a rete e quando restare dietro, muovendoti insieme al compagno?", "tattica", [[0, "Non ancora"], [1, "Più o meno"], [2, "Sì, quasi sempre"]])}
          ${dom(7, "Nelle partite con gli amici di solito…", "vinci", [[0, "Perdo più spesso"], [1, "Metà e metà"], [2, "Vinco più spesso"]])}
        </div>
        <div class="scheda"><h2>I tuoi colpi</h2><p class="nota">Per ognuno: quanto ti senti sicuro?</p>
          ${COLPI.map(([k, nome, desc]) => `<div class="domanda colpo" data-dom="colpo_${k}"><p class="dom-t"><b>${nome}</b><small>${desc}</small></p>
            <div class="scelte scelte-3" data-campo="colpo_${k}"><button type="button" data-v="0" aria-pressed="false">Non lo faccio</button><button type="button" data-v="1" aria-pressed="false">A volte</button><button type="button" data-v="2" aria-pressed="false">Sicuro</button></div></div>`).join("")}
        </div>
      </div>
      <button class="btn" id="partenza-ok">Calcola il mio livello</button>
      <button class="btn vuoto" id="partenza-nonso">Non so rispondere: partite da 1000</button>`;
    attivaScelte(vista);
    const conLivello = () => $("#q-playtomic").value !== "" || $("#q-fitp").value !== "";
    const aggiorna = () => { $("#questionario").hidden = conLivello(); };
    $("#q-playtomic").onchange = aggiorna; $("#q-fitp").onchange = aggiorna;
    const invia = async (dati) => {
      const b = $("#partenza-ok"); b.disabled = true;
      try {
        const r = await rpc("imposta_partenza", { p: dati });
        await carica();
        avviso(`Si parte da ${r.livello}: ${livelloNome(r.livello)}`);
        vai(TEL && !INSTALLATA ? "#/installa" : "#/");
      } catch (e) { b.disabled = false; avviso(errore(e), true); }
    };
    $("#partenza-nonso").onclick = () => invia({ nonso: true });
    $("#partenza-ok").onclick = () => {
      if (conLivello()) return invia({ playtomic: $("#q-playtomic").value, fitp: $("#q-fitp").value || null });
      const dati = { colpi: {} }, mancano = [];
      $$("#questionario .scelte").forEach((g) => {
        const sel = $('button[aria-pressed="true"]', g), campo = g.dataset.campo;
        if (!sel) { mancano.push(g.closest(".domanda")); return; }
        if (campo.startsWith("colpo_")) dati.colpi[campo.slice(6)] = +sel.dataset.v; else dati[campo] = +sel.dataset.v;
      });
      $$(".domanda.manca").forEach((d) => d.classList.remove("manca"));
      if (mancano.length) { mancano.forEach((d) => d.classList.add("manca")); mancano[0].scrollIntoView({ behavior: "smooth", block: "center" }); return avviso(`Manca${mancano.length > 1 ? "no" : ""} ${mancano.length} rispost${mancano.length > 1 ? "e" : "a"}`, true); }
      invia(dati);
    };
  }

  // ---------- metti l'app sulla Home ----------
  const ICO_CONDIVIDI = `<svg class="ico-ios" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M6 10H5v11h14V10h-1"/></svg>`;
  async function vInstalla() {
    let corpo;
    if (INSTALLATA) {
      corpo = `<div class="scheda"><p><b>Fatto: stai già usando l'app dalla Home.</b> 🎉</p></div>${bloccoPush()}`;
    } else if (IN_APP) {
      corpo = `<div class="scheda"><p><b>Sei dentro ${/Instagram/i.test(UA) ? "Instagram" : /FBAN|FBAV/i.test(UA) ? "Facebook" : "un'altra app"}:</b> da qui non si può aggiungere alla Home.</p>
        <ol class="passi"><li>Tocca <b>•••</b> in alto a destra</li><li>Scegli <b>Apri nel browser</b> (o «Apri in Safari»)</li><li>Torna qui e segui i passaggi</li></ol>
        <button class="btn vuoto" data-copia="${esc(C.APP_URL)}">Copia il link dell'app</button></div>`;
    } else if (ANDROID) {
      corpo = promptInstalla
        ? `<div class="scheda"><p>Un tocco e Tabellino è sulla Home del telefono, come un'app vera.</p><button class="btn" id="installa-ora">📲 Installa Tabellino</button></div>`
        : `<div class="scheda"><ol class="passi"><li>Tocca <b>⋮</b> in alto a destra in Chrome</li><li>Scegli <b>Installa app</b> (o «Aggiungi a schermata Home»)</li><li>Conferma con <b>Installa</b></li></ol></div>`;
    } else if (IOS) {
      // codice "ponte": l'icona sulla Home apre questo indirizzo e l'app entra da sola, senza rifare il codice via email
      await assicuraPonte();
      corpo = `<div class="scheda"><ol class="passi">
          <li>Tocca il tasto <b>Condividi</b> ${ICO_CONDIVIDI} nella barra di Safari<small>Sugli iPhone più recenti è dentro il tasto <b>•••</b> in basso a destra</small></li>
          <li>Scorri e tocca <b>Aggiungi alla schermata Home</b><small>Se non lo vedi, tocca prima «Mostra altro»</small></li>
          <li>Tocca <b>Aggiungi</b> in alto a destra</li>
          <li>Apri Tabellino <b>dall'icona sulla Home</b>: entri già col tuo account</li></ol></div>
        <div class="freccia-giu" aria-hidden="true">↓</div>`;
    } else {
      corpo = `<div class="scheda"><p>Tabellino è fatto per il telefono: apri <b>quintoincampo.it/app</b> dal cellulare e mettilo sulla Home.</p></div>`;
    }
    vista.innerHTML = `<p class="occhiello">Installa</p><h1>Tabellino<br><em>sulla Home.</em></h1>
      <p class="sotto">Si apre in un tocco come un'app, a schermo intero, ti avvisa quando un amico segna una partita con te e non ti chiede più il codice.</p>${corpo}`;
    if ($("#installa-ora")) $("#installa-ora").onclick = async () => {
      history.replaceState(null, "", location.pathname + "#/");
      promptInstalla.prompt(); const r = await promptInstalla.userChoice; promptInstalla = null;
      if (r.outcome === "accepted") avviso("Fatto! Trovi Tabellino sulla Home");
    };
    attivaBloccoPush();
  }

  // ---------- notifiche sul telefono ----------
  const b64 = (t) => { const p = "=".repeat((4 - (t.length % 4)) % 4), r = atob((t + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
  async function iscriviPush() {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { data, error } = await sb.functions.invoke("push", { body: { azione: "chiave" } });
      if (error || !data || !data.chiave) throw new Error("Notifiche non disponibili, riprova più tardi");
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.chiave) });
    }
    const j = sub.toJSON();
    await rpc("salva_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  }
  async function attivaPush() {
    if (!PUSH_OK) { avviso(IOS && !INSTALLATA ? "Prima metti Tabellino sulla Home, poi attiva le notifiche dall'app" : "Questo telefono non supporta le notifiche", true); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { avviso("Notifiche non attivate: puoi cambiarlo dalle impostazioni del telefono", true); return false; }
    try { await iscriviPush(); avviso("Notifiche attive 🔔"); return true; } catch (e) { avviso(errore(e), true); return false; }
  }
  async function disattivaPush() {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) { try { await rpc("togli_push", { p_endpoint: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); }
    avviso("Notifiche spente");
  }
  function bloccoPush() {
    if (!PUSH_OK) return IOS && !INSTALLATA ? `<div class="scheda"><h2>Notifiche sul telefono</h2><p class="nota">Su iPhone le notifiche arrivano solo se Tabellino è sulla Home. <a href="#/installa">Mettilo sulla Home</a></p></div>` : "";
    const st = Notification.permission;
    return `<div class="scheda" id="blocco-push"><h2>Notifiche sul telefono</h2>
      ${st === "denied" ? `<p class="nota">Le hai bloccate: per riattivarle vai nelle impostazioni del telefono → Notifiche → Tabellino.</p>`
        : st === "granted" ? `<p class="nota">Attive: ti avvisiamo di partite da confermare, punti e traguardi.</p><button class="btn vuoto" id="push-off">Spegni le notifiche</button>`
        : `<p class="nota">Ti avvisiamo quando un amico segna una partita con te, quando viene confermata e quando sblocchi un traguardo.</p><button class="btn" id="push-on">🔔 Attiva le notifiche</button>`}</div>`;
  }
  function attivaBloccoPush() {
    const ridisegna = () => { const b = $("#blocco-push"); if (b) { b.outerHTML = bloccoPush(); attivaBloccoPush(); } };
    if ($("#push-on")) $("#push-on").onclick = async () => { await attivaPush(); ridisegna(); };
    if ($("#push-off")) $("#push-off").onclick = async () => { await disattivaPush(); memo.set("push_no", "1"); ridisegna(); };
  }

  // ---------- traguardi ----------
  const BADGE = [
    ["prima_vittoria", "🏆", "Prima vittoria", "Vinci la tua prima partita"],
    ["partite_10", "🎾", "10 partite", "Gioca 10 partite confermate"],
    ["serie_5", "🔥", "In fiamme", "5 vittorie di fila"],
    ["rimonta", "🔄", "Rimonta", "Vinci dopo aver perso il primo set"],
    ["cappotto", "🧥", "Cappotto", "Vinci un set 6-0"],
    ["impresa", "⚡", "Impresa", "Vinci da sfavorito (meno del 35% nel pronostico)"],
    ["re_tiebreak", "👑", "Re del tie-break", "Vinci 5 set al tie-break"],
    ["coppia_fissa", "🤝", "Coppia fissa", "10 partite con lo stesso compagno"],
    ["mese_imbattuto", "🛡️", "Mese da imbattuto", "Almeno 5 partite in un mese senza sconfitte"],
    ["partite_50", "💪", "50 partite", "Gioca 50 partite confermate"],
    ["partite_100", "💯", "100 partite", "Gioca 100 partite confermate"],
    ["livello_buono", "📈", "Livello Buono", "Arriva a 1100 di livello"],
    ["livello_avanzato", "🚀", "Livello Avanzato", "Arriva a 1250 di livello"],
    ["livello_fortissimo", "💎", "Fortissimo", "Arriva a 1400 di livello"],
  ];
  function traguardi(bdg, mio, prog) {
    const presi = new Map((bdg || []).map((b) => [b.tipo, b.quando]));
    const lista = mio ? BADGE : BADGE.filter((b) => presi.has(b[0]));
    if (!lista.length) return "";
    return `<div class="scheda"><div class="riga fra"><h2>Traguardi</h2><span class="nota">${presi.size} su ${BADGE.length}</span></div>
      <div class="badge-griglia">${lista.map(([k, ico, tit, desc]) => {
        const q = presi.get(k);
        const pr = !q && prog && prog[k];
        return `<div class="badge${q ? "" : " spento"}" title="${esc(desc)}"><span>${ico}</span><b>${tit}</b><small>${q ? "il " + dataIt(q.slice(0, 10)) : esc(desc)}</small>${pr && pr[0] > 0 ? barra(pr[0], pr[1], true) : ""}</div>`;
      }).join("")}</div></div>`;
  }

  // Google è acceso su Supabase? (si legge dalle impostazioni pubbliche dell'accesso)
  async function googleAttivo() {
    try { const r = await fetch(C.SUPABASE_URL + "/auth/v1/settings", { headers: { apikey: C.SUPABASE_KEY } }); const j = await r.json(); return !!(j.external && j.external.google); }
    catch (e) { return false; }
  }

  // ---------- segnalazioni ----------
  function tastoSegnala(cosa) { // cosa = { giocatore } oppure { codice }
    return `<button type="button" class="link-segnala" data-segnala='${esc(JSON.stringify(cosa))}'>⚑ Segnala ${cosa.codice ? "questa partita" : "nome o foto"}</button>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-segnala]"); if (!b) return;
    const cosa = JSON.parse(b.dataset.segnala), partita = !!cosa.codice;
    const scelte = partita ? [["partita", "Partita inventata o punteggio falso"], ["altro", "Altro"]] : [["nome", "Nome offensivo o falso"], ["foto", "Foto non adatta"], ["altro", "Altro"]];
    const f = document.createElement("div"); f.className = "foglio"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true");
    f.innerHTML = `<div class="foglio-box"><div class="riga fra"><h2>Segnala</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <p class="nota">La segnalazione arriva solo a Quinto in Campo, non a chi segnali.</p>
      <div class="scelte scelte-col">${scelte.map(([k, t], i) => `<button type="button" data-tipo="${k}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>
      <label class="campo">Vuoi aggiungere qualcosa? (facoltativo)<textarea maxlength="500" rows="3"></textarea></label>
      <button class="btn" type="button" data-invia>Invia la segnalazione</button></div>`;
    document.body.appendChild(f); document.body.classList.add("foglio-aperto"); attivaScelte(f);
    const chiudi = () => { f.remove(); document.body.classList.remove("foglio-aperto"); };
    f.addEventListener("click", async (ev) => {
      if (ev.target === f || ev.target.closest("[data-chiudi]")) return chiudi();
      if (!ev.target.closest("[data-invia]")) return;
      const t = $("button[aria-pressed=true]", f); if (!t) return avviso("Scegli un motivo", true);
      try {
        await rpc("segnala", { p_tipo: t.dataset.tipo, p_giocatore: cosa.giocatore || null, p_codice: cosa.codice || null, p_nota: $("textarea", f).value || null });
        chiudi(); avviso("Grazie: la controlliamo al più presto");
      } catch (er) { avviso(errore(er), true); }
    });
  });

  // ---------- amministratore: segnalazioni da gestire ----------
  async function vAdmin() {
    const lista = await rpc("segnalazioni_aperte");
    const tipi = { nome: "Nome", foto: "Foto", partita: "Partita", altro: "Altro" };
    vista.innerHTML = `<p class="occhiello">Solo per te</p><h1>Segnalazioni<br><em>da controllare.</em></h1><a class="btn vuoto" href="#/numeri">📊 I numeri di Tabellino</a>
      ${lista.length ? lista.map((x) => `<div class="scheda segn" data-id="${x.id}">
        <div class="riga fra"><b>${tipi[x.tipo]}${x.quante_su_questo > 1 ? ` · ${x.quante_su_questo} segnalazioni` : ""}</b><span class="nota">${dataIt(x.creata.slice(0, 10))}</span></div>
        ${x.giocatore ? `<div class="pg-chi">${avatar(x.giocatore.nome, x.giocatore.foto, "grande")}<div><b>${esc(x.giocatore.nome)}</b><p class="nota">${x.giocatore.iscritto ? "iscritto" : "non iscritto (ospite)"} · <a href="#/profilo/${x.giocatore.id}">profilo</a></p></div></div>` : ""}
        ${x.partita ? `<p>Partita del ${dataIt(x.partita.data)} · <a href="#/p/${x.partita.codice}">apri</a></p>` : ""}
        ${x.nota ? `<p class="nota">«${esc(x.nota)}»</p>` : ""}<p class="nota">Segnalata da ${esc(x.da || "utente uscito")}</p>
        <div class="segn-azioni">
          ${x.giocatore ? `<button class="btn vuoto" data-az="rinomina">Cambia nome</button>` : ""}
          ${x.giocatore && x.giocatore.foto ? `<button class="btn vuoto" data-az="togli_foto">Togli la foto</button>` : ""}
          ${x.partita ? `<button class="btn rosso" data-az="elimina_partita">Elimina la partita</button>` : ""}
          <button class="btn vuoto" data-az="ignora">Va bene così</button>
        </div></div>`).join("") : `<div class="scheda"><p>Nessuna segnalazione aperta. 👌</p></div>`}`;
    $$("[data-az]").forEach((b) => (b.onclick = async () => {
      const id = +b.closest("[data-id]").dataset.id, az = b.dataset.az;
      let val = null;
      if (az === "rinomina") { val = prompt("Nuovo nome da mostrare:"); if (!val) return; }
      if (az === "elimina_partita" && !confirm("Eliminare la partita per tutti e ricalcolare i livelli?")) return;
      try { await rpc("gestisci_segnalazione", { p_id: id, p_azione: az, p_valore: val }); avviso("Fatto"); vAdmin(); } catch (er) { avviso(errore(er), true); }
    }));
  }

  // ---------- testa a testa ----------
  async function vTestaATesta(id) {
    const t = await rpc("testa_a_testa", { p_a: id, p_b: null });
    const c = t.contro, ins = t.insieme, io = t.b, lui = t.a;
    const tot = c.vinte_b + c.vinte_a || 1;
    const chi = c.vinte_b > c.vinte_a ? "Comandi tu" : c.vinte_b < c.vinte_a ? `Comanda ${esc(lui.nome.split(" ")[0])}` : c.partite ? "Perfetta parità" : "Ancora nessuno scontro";
    const testo = c.partite ? `Testa a testa su Tabellino: io ${c.vinte_b} - ${c.vinte_a} ${lui.nome}${c.pari ? ` (${c.pari} pari)` : ""}. La rivincita quando? 👉` : `Io e ${lui.nome} non ci siamo mai sfidati su Tabellino. Quando? 👉`;
    vista.innerHTML = `<p class="occhiello">Testa a testa</p>
      <div class="h2h-testa">
        <div>${avatar(io.nome, io.foto, "grande")}<b>Tu</b><small>livello ${io.livello}</small></div>
        <div class="h2h-ris"><b>${c.vinte_b}<i>-</i>${c.vinte_a}</b><small>${chi}</small></div>
        <div><a href="#/profilo/${lui.id}">${avatar(lui.nome, lui.foto, "grande")}</a><b>${esc(lui.nome)}</b><small>livello ${lui.livello}</small></div>
      </div>
      ${c.partite ? `<div class="pron-barra"><i style="width:${Math.round((c.vinte_b / tot) * 100)}%"><b>${c.vinte_b}</b></i><i style="width:${Math.round((c.vinte_a / tot) * 100)}%"><b>${c.vinte_a}</b></i></div>
      <div class="numeri">
        <div><b>${c.partite}</b><span>Sfide</span></div><div><b>${c.set_b}-${c.set_a}</b><span>Set</span></div><div><b>${c.game_b}-${c.game_a}</b><span>Game</span></div>
      </div>
      ${c.pari ? `<p class="nota">${c.pari} ${c.pari === 1 ? "partita finita" : "partite finite"} in parità.</p>` : ""}
      <h2>Le ultime sfide</h2>
      <div class="lista">${c.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><span class="h2h-esito f-${u.esito}">${{ V: "V", P: "P", N: "=" }[u.esito]}</span><span class="nome"><b>${dataIt(u.data)}</b><small>${esc(u.punteggio || "")}</small></span></a>`).join("")}</div>`
      : `<div class="scheda"><p>Non vi siete ancora mai affrontati. Segna la prossima sfida e il testa a testa parte da qui.</p></div>`}
      <div class="scheda"><h2>Insieme in coppia</h2>${ins.partite ? `<p><b>${ins.vinte}</b> vinte e <b>${ins.perse}</b> perse su ${ins.partite} ${ins.partite === 1 ? "partita" : "partite"} giocate in coppia.</p>` : `<p class="nota">Non avete ancora giocato in coppia.</p>`}</div>
      ${tastiCondividi(testo, linkAmico(await rpc("mio_codice_amico")), false, "Lancia la sfida")}
      <a class="btn" href="#/nuova">+ Segna una sfida</a>`;
  }

  // ---------- guida dell'app ----------
  function vGuida(sez) {
    const tab = (righe) => `<table class="g-tab">${righe.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`;
    const SEZ = [
      ["partite", "🎾", "Segnare una partita", `
        <p>Tocca <b>+ Nuova partita</b>, scegli i 4 giocatori e scrivi il punteggio set per set. Chi non usa ancora l'app lo aggiungi con il nome: è un <b>ospite</b>.</p>
        <p>Poi mandi il link agli altri. <b>Basta che un avversario confermi</b> e la partita conta. Se nessuno risponde entro <b>48 ore</b> conta lo stesso.</p>
        <p>Hai sbagliato qualcosa? Finché la partita non è confermata, chi l'ha segnata la può <b>modificare</b> o <b>eliminare</b> dalla pagina della partita. Dopo la conferma resta così.</p>
        <p>Se il punteggio è sbagliato, chi gioca può toccare <b>«C'è un errore»</b>: chi l'ha creata la elimina e la rifà giusta.</p>
        <p>Per farlo iscrivere: in <b>Amici</b> tocca il tasto verde di WhatsApp accanto al suo nome (o il tasto «Invita» accanto al suo nome in una partita). Lui apre il link, entra, tocca «Sono io» e tutte le partite giocate da ospite passano sul suo profilo.</p>`],
      ["livello", "📈", "Il livello", `
        <p>È il numero che dice <b>quanto sei forte</b>. Si parte da 1000, oppure dal livello che esce dal <b>questionario iniziale</b> (o da Playtomic / classifica FITP). Poi lo decidono solo le partite.</p>
        ${tab([["<b>Fascia</b>", "<b>Livello</b>"], ["Principiante", "sotto 900"], ["Intermedio", "900 – 1099"], ["Buono", "1100 – 1249"], ["Avanzato", "1250 – 1399"], ["Fortissimo", "1400 e oltre"]])}
        <p><b>Come si muove:</b></p>
        <ul><li>vinci: sale, perdi: scende. Battere chi è più forte di te vale di più;</li>
        <li>conta anche il margine: un 6-1 6-0 sposta più di un 7-6 7-6;</li>
        <li>le prime <b>5 partite</b> sono di calibrazione: il livello si muove tanto, poi si stabilizza;</li>
        <li>il «± N» è quanto siamo ancora incerti: scende giocando, risale se stai fermo a lungo;</li>
        <li>contro la stessa coppia, dalla 3ª partita in 30 giorni i punti valgono via via meno;</li>
        <li>le partite con ospiti contano la metà.</li></ul>`],
      ["carta", "🃏", "La carta e il voto", `
        <p>La carta giocatore traduce il livello in un <b>voto da 40 a 99</b>, come nelle figurine dei videogiochi di calcio. Livello 1000 ≈ voto 62, 1200 ≈ 77, 1400 ≈ 92.</p>
        ${tab([["<b>Carta</b>", "<b>Voto</b>"], ["🥉 Bronzo", "sotto 65"], ["🥈 Argento", "65 – 74"], ["🥇 Oro", "75 e oltre"]])}
        <p><b>Carte speciali</b>, quando te le guadagni:</p>
        <ul><li><b>In forma</b>: le ultime 5 partite tutte vinte;</li>
        <li><b>Top del giro</b>: primo nella classifica del mese scorso in un tuo giro (vale per tutto il mese);</li>
        <li><b>Rimonta</b>: l'ultima partita, negli ultimi 7 giorni, vinta dopo aver perso il primo set.</li></ul>
        <p>Nelle prime <b>5 partite</b> la carta è <b>in calibrazione</b>: grigio-blu, con il voto nascosto. Voto e colore si scoprono alla quinta partita.</p>
        <p>Il voto <b>non</b> è la media delle skill: viene dal livello, cioè dai risultati. Le skill dicono <i>come</i> giochi.</p>`],
      ["pagelle", "📝", "Skill e pagelle", `
        <p>Dopo una partita puoi dare le <b>pagelle</b> agli altri giocatori iscritti: un voto da 1 a 5 su sei skill.</p>
        <p>Quando qualcuno ti vota ti arriva una notifica (senza dire chi è stato), e un'altra quando hanno votato tutti. Se dopo un giorno non hai ancora dato le tue, te lo ricordiamo noi.</p>
        ${tab([["Rete", "volée e gioco vicino alla rete"], ["Fondo", "colpi da fondo campo"], ["Smash", "smash, bandeja e colpi sopra la testa"], ["Difesa", "difesa e uscite dai vetri"], ["Tattica", "posizione e scelte in campo"], ["Mentale", "tenuta nei punti importanti"]])}
        <p>I voti sono <b>anonimi</b>: nessuno vede chi li ha dati, nemmeno chi li riceve. Sulla carta compare solo la media, quando hanno votato <b>almeno 2 persone</b>.</p>
        <p>Finché non ci sono abbastanza voti, la skill è una <b>stima dal questionario</b> e ha l'asterisco *.</p>
        <p>Aprendo una partita vedi anche <b>come ti hanno visto in quella partita</b>: la media dei voti ricevuti per ogni skill. Compare quando hanno votato tutti (o dopo 14 giorni) e solo se ti hanno votato almeno in 2, così resta impossibile capire chi ha dato cosa.</p>`],
      ["xp", "⭐", "XP e gradi", `
        <p><b>Livello e XP sono due cose diverse.</b> Il livello dice quanto sei forte e sale o scende con i risultati. Gli <b>XP</b> dicono quanto partecipi: <b>salgono e basta</b>, anche quando perdi.</p>
        ${tab([["<b>Cosa fai</b>", "<b>XP</b>"], ["Partita giocata", "+10"], ["Partita vinta", "+15"], ["Colpaccio (vinci da sfavorito)", "+10 in più"], ["Pagella data", "+3"], ["Obiettivo della settimana", "+30 / +50"], ["Settimana perfetta (3 obiettivi su 3)", "+50 in più"], ["Amico invitato che gioca la prima partita", "+25 a testa"], ["Risultato condiviso su Instagram o TikTok", "+1 per social"]])}
        <p>Con gli XP sali di <b>grado</b>:</p>
        ${tab([["Esordiente", "0 XP"], ["Habitué", "150 XP"], ["Agonista", "400 XP"], ["Veterano", "900 XP"], ["Maestro", "1800 XP"], ["Leggenda", "3500 XP"]])}
        <p>Il grado compare in home, nel profilo e sulla carta.</p>`],
      ["obiettivi", "🎯", "Obiettivi della settimana", `
        <p>Ogni lunedì hai <b>3 obiettivi</b> nuovi, fino a domenica. Uno è sempre «Gioca 2 partite», gli altri due cambiano: vinci una partita, gioca con un compagno nuovo, vinci un set al tie-break, rimonta dopo il primo set perso…</p>
        <p>Ogni obiettivo dà XP. Completali tutti e 3 ed è <b>settimana perfetta</b>: +50 XP e un'immagine da condividere. La 🔥 conta le settimane di fila in cui hai giocato.</p>`],
      ["traguardi", "🏆", "Traguardi", `
        <p>Sono i trofei che restano nel profilo per sempre:</p>
        <ul>${BADGE.map(([, ico, tit, desc]) => `<li>${ico} <b>${tit}</b>: ${esc(desc.charAt(0).toLowerCase() + desc.slice(1))}</li>`).join("")}</ul>`],
      ["pronostico", "🔮", "Pronostico e colpaccio", `
        <p>Su ogni partita Tabellino mostra il <b>pronostico</b>: le possibilità di vittoria delle due coppie, calcolate dai livelli di prima della partita.</p>
        <p>Se vince la coppia che aveva <b>meno del 40%</b> è un <b>💥 colpaccio</b>: +10 XP e l'immagine da condividere dice «Colpaccio». Sotto il 35% sblocchi anche il traguardo ⚡ Impresa.</p>`],
      ["sfide", "⚔️", "Testa a testa, giri e amici", `
        <p><b>Testa a testa</b>: dal profilo di un amico vedi tutte le vostre sfide, i set e i game, e come andate quando giocate in coppia.</p>
        <p><b>Giri</b>: il gruppo con cui giochi di solito. Ogni giro ha la sua classifica del mese (e dei mesi passati, o di sempre), ordinata per vittorie, le coppie migliori e le ultime partite. Tocca un nome in classifica per vedere i suoi numeri solo nel giro.</p>
        <p><b>Amici</b>: chi incontri in partita entra da solo in rubrica. Con il tuo link inviti gli altri: se è nuovo, alla sua prima partita prendete 25 XP a testa.</p>`],
      ["altro", "🎁", "Wrapped, notifiche e consigli", `
        <p><b>Wrapped del mese</b>: nei primi giorni di ogni mese trovi il riassunto del mese prima (partite, compagno del mese, bestia nera) da condividere.</p>
        <p><b>Notifiche</b>: se metti Tabellino sulla schermata Home e le attivi, ti avvisiamo quando qualcuno segna una partita con te o la conferma.</p>
        <p><b>Il consiglio di Quinto in Campo</b>: in base alla tua skill più bassa ti suggeriamo il video giusto per migliorare.</p>`],
      ["privacy", "🔒", "Segnalazioni e privacy", `
        <p>Nome offensivo, foto non adatta o partita inventata? Usa <b>⚑ Segnala</b> sul profilo o sulla partita: arriva solo a noi.</p>
        <p>Dalle Impostazioni puoi <b>scaricare i tuoi dati</b> o <b>cancellare l'account</b> in ogni momento. Tutto il resto è nell'<a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">informativa privacy</a>.</p>`],
    ];
    vista.innerHTML = `<p class="occhiello">Guida</p><h1>Come funziona<br><em>Tabellino.</em></h1>
      <p class="sotto">Tutto quello che c'è nell'app, spiegato semplice. Tocca un argomento per aprirlo.</p>
      ${SEZ.map(([k, ico, tit, testo]) => `<details class="g-sez" id="g-${k}"${sez === k ? " open" : ""}><summary><span>${ico}</span>${tit}</summary><div class="g-corpo">${testo}</div></details>`).join("")}
      <a class="btn vuoto" href="#/">${IO && IO.profilo ? "Torna alle partite" : "Inizia a usare Tabellino"}</a>`;
    if (sez && $("#g-" + sez)) $("#g-" + sez).scrollIntoView({ block: "start" });
  }

  // ---------- pannello numeri (solo amministratore) ----------
  async function vNumeri() {
    const n = await rpc("numeri_app");
    const cella = (v, et) => `<div><b>${v}</b><span>${et}</span></div>`;
    const pc = (x, t) => (t ? Math.round((x / t) * 100) + "%" : "—");
    const sett = n.settimane || [], maxI = Math.max(1, ...sett.map((w) => w.iscritti)), maxP = Math.max(1, ...sett.map((w) => w.partite));
    const colonne = (k, mx) => `<div class="colonne">${sett.map((w) => `<div><i style="height:${Math.round((w[k] / mx) * 100)}%"></i><b>${w[k]}</b><small>${dataIt(w.da).replace(/ \d{4}$/, "")}</small></div>`).join("")}</div>`;
    const elenco = (o, nomi) => (o && Object.keys(o).length ? Object.entries(o).map(([k, v]) => `<span class="chip">${esc(nomi[k] || k)} <b>${v}</b></span>`).join(" ") : `<span class="nota">ancora nessuno</span>`);
    const L = n.limiti || {};
    const sem = (et, v, max, unita, nota) => {
      const p = max ? Math.min(100, Math.round((v / max) * 100)) : 0, col = p >= 85 ? "rosso" : p >= 60 ? "giallo" : "verde";
      return `<div class="sem sem-${col}"><div class="riga fra"><span><i></i><b>${et}</b></span><span>${v ?? "—"} / ${max} ${unita}</span></div>
        <div class="barra"><i style="width:${p}%"></i></div>${nota ? `<p class="nota">${nota}</p>` : ""}</div>`;
    };
    const semaforo = `<div class="scheda"><h2>Semaforo dei limiti</h2>
      ${sem("Email di oggi", L.email_usate, 300, "", "Codici di accesso e conferme delle guide (stima per difetto: Brevo gratis ne manda 300 al giorno). Da 200 ti arriva un avviso: è il momento di Brevo Starter. Chi entra con Google non consuma email.")}
      ${sem("Utenti attivi nel mese", L.mau, 50000, "", "")}
      ${sem("Database", L.db_mb, 500, "MB", "")}
      ${sem("Foto profilo", L.foto_mb, 1024, "MB", "")}
      <p class="nota">Il traffico (5 GB al mese) si vede solo su <a href="https://supabase.com/dashboard/project/bqqvtlawitgfpsfktuyl/settings/billing/usage" target="_blank" rel="noopener">Supabase → Usage</a>.</p></div>`;
    vista.innerHTML = `<p class="occhiello">Solo per te</p><h1>I numeri<br><em>di Tabellino.</em></h1>
      ${semaforo}
      <div class="numeri">${cella(n.iscritti, "Iscritti")}${cella("+" + n.iscritti_7, "Ultimi 7 giorni")}${cella("+" + n.iscritti_30, "Ultimi 30 giorni")}
        ${cella(n.attivi_7, "Attivi 7 gg")}${cella(n.attivi_30, "Attivi 30 gg")}${cella(pc(n.con_partita, n.iscritti), "Con almeno 1 partita")}</div>
      <div class="scheda"><h2>Iscritti a settimana</h2>${colonne("iscritti", maxI)}</div>
      <div class="scheda"><h2>Partite a settimana</h2>${colonne("partite", maxP)}<p class="nota">${n.partite} partite contate · ${n.partite_aperte} in attesa di conferma</p></div>
      <div class="scheda"><h2>Da dove entrano</h2><p>${elenco(n.accesso, { email: "Email", google: "Google" })}</p>
        <p class="nota">${n.da_invito} iscritti con l'invito di un amico · ${n.ospiti} ospiti segnati nelle partite (possibili nuovi iscritti)</p></div>
      <div class="scheda"><h2>Quanto si muovono</h2><p>${elenco(n.condivisioni, { instagram: "Condivisioni Instagram", tiktok: "Condivisioni TikTok" })}</p>
        <div class="numeri">${cella(n.pagelle, "Pagelle")}${cella(n.giri, "Giri")}${cella(n.push, "Notifiche attive")}${cella(n.consenso_email, "Iscritti email")}</div></div>
      <a class="btn vuoto" href="#/admin">Segnalazioni</a>`;
  }

  // ---------- consiglio di Quinto in Campo: il reel giusto per la skill più bassa ----------
  const REEL = (id) => "https://www.instagram.com/reel/" + id + "/";
  const CONSIGLI_QIC = {
    ret: ["il gioco a rete", [["La volée: corta, ferma, davanti", REEL("DfILgHfgYiv")], ["Palla bassa e tiri forte? In rete", REEL("DgLILLvqMOe")]]],
    fon: ["il gioco da fondo", [["Lungo linea? Punto loro. Gioca al centro", REEL("DgA0-bjgjbh")], ["La risposta al servizio: dove la giochi?", REEL("DfkuCFvDqRh")]]],
    sma: ["lo smash", [["Smash o bandeja? Come scegliere in un secondo", REEL("DffWqIKgZpu")], ["Il tuo smash torna sempre dal vetro?", REEL("DgLV4iDpykC")]]],
    dif: ["la difesa", [["Uscita dal vetro di fondo: non inseguire la palla", REEL("Df2hxpeDqO_")], ["Corri verso il vetro? Lascia lavorare la palla", REEL("DfDCKZRmCCN")], ["La guida ai vetri", "https://quintoincampo.it/vetri/"]]],
    tat: ["la tattica", [["Palla in mezzo e vi guardate? Punto loro", REEL("Df2vir-Dnkj")], ["La terra di nessuno: dove perdi i punti", REEL("DfaNC_-HQ7U")], ["La guida alle posizioni", "https://quintoincampo.it/posizioni/"]]],
    ten: ["la tenuta mentale", [["Le 6 frasi dopo un punto perso", REEL("Df7radzD-ri")], ["Seconda di servizio forte? Doppio fallo", REEL("Dfxl5_liZCY")]]],
  };
  function consiglioQIC(sk) {
    const chiavi = Object.keys(CONSIGLI_QIC);
    const votate = sk ? chiavi.filter((k) => sk[k] && sk[k].fonte === "voti") : [];
    const sett = Math.floor((Date.now() / 864e5 + 3) / 7);
    let k, perche;
    if (votate.length) { k = votate.reduce((m, x) => (sk[x].v < sk[m].v ? x : m)); perche = `Dalle pagelle, la skill su cui puoi crescere di più è ${CONSIGLI_QIC[k][0]} (${sk[k].v}).`; }
    else { k = chiavi[sett % chiavi.length]; perche = `Questa settimana lavoriamo su ${CONSIGLI_QIC[k][0]}.`; }
    const [, voci] = CONSIGLI_QIC[k], v = voci[sett % voci.length];
    return `<a class="wr-invito qic-invito" href="${v[1]}" target="_blank" rel="noopener"><span>🎬</span><div><b>Il consiglio di Quinto in Campo</b><small>${perche} Guarda: «${esc(v[0])}»</small></div><i>›</i></a>`;
  }

  // ---------- pronostico ----------
  function pronosticoHTML(p) {
    const pr = p.pronostico; if (!pr || p.posti.length < 4) return "";
    const chiusa = ["confermata", "scaduta"].includes(p.stato);
    const vinc = p.vincitore, pv = vinc === "A" ? pr.a : vinc === "B" ? pr.b : null;
    return `<div class="pron"><div class="riga fra"><span class="nota">${chiusa ? "Il pronostico prima della partita" : "Il pronostico di Tabellino"}</span>${pr.colpaccio ? `<b class="colpaccio">💥 Colpaccio</b>` : ""}</div>
      <div class="pron-barra"><i style="width:${pr.a}%"><b>${pr.a}%</b></i><i style="width:${pr.b}%"><b>${pr.b}%</b></i></div>
      <div class="riga fra nota"><span>${esc(nomi(p, "A"))}</span><span>${esc(nomi(p, "B"))}</span></div>
      ${pr.colpaccio ? `<p class="nota">Hanno vinto da sfavoriti: avevano il ${pv}% di possibilità. +10 XP a chi ha fatto il colpaccio.</p>` : ""}</div>`;
  }

  // ---------- XP e gradi ----------
  function gradoHTML(xp) {
    if (!xp) return "";
    return `<div class="grado"><div class="riga fra"><span><b class="grado-nome">${esc(xp.grado)}</b> · ${xp.totale} XP</span>${xp.prossimo ? `<span class="nota">${xp.a - xp.totale} XP a ${esc(xp.prossimo)}</span>` : `<span class="nota">grado massimo</span>`}</div>
      ${xp.prossimo ? barra(xp.totale - xp.da, xp.a - xp.da) : ""}</div>`;
  }

  // ---------- pagelle anonime ----------
  const SKILL = [["ret", "Rete", "volée, bandeja e gioco vicino alla rete"], ["fon", "Fondo e vetri", "colpi da dietro e uscite dal vetro"], ["sma", "Smash", "smash e colpi sopra la testa"],
    ["dif", "Difesa", "recuperi, pallonetti, palle difficili"], ["tat", "Tattica", "posizione in campo e scelte giuste"], ["ten", "Testa", "lucidità nei punti importanti"]];
  async function vPagelle() {
    const lista = await rpc("da_votare");
    let i = 0;
    const mostra = () => {
      if (i >= lista.length) {
        vista.innerHTML = `<p class="occhiello">Pagelle</p><h1>Fatto,<br><em>grazie!</em></h1>
          <p class="sotto">I voti restano anonimi: nessuno saprà chi li ha dati. Le skill compaiono sulle carte quando almeno 2 persone hanno votato.</p>
          <a class="btn" href="#/">Torna alle partite</a>`;
        return;
      }
      const x = lista[i];
      vista.innerHTML = `<p class="occhiello">Pagella ${i + 1} di ${lista.length}</p>
        <div class="pg-chi">${avatar(x.nome, x.foto, "grande")}<div><h1 style="margin:0">${esc(x.nome)}</h1><p class="nota">${x.compagno ? "Il tuo compagno" : "Avversario"} · partita del ${dataIt(x.data)}</p></div></div>
        <p class="sotto">Da 1 (da migliorare) a 5 (fortissimo), rispetto ai giocatori del vostro livello. <b>È anonimo</b>: si vede solo la media, e solo dopo 3 persone. Se non sai, lascia vuoto.</p>
        <div class="scheda">${SKILL.map(([k, t, d]) => `<div class="domanda" data-k="${k}"><div class="dom-t"><b>${t}</b><small>${d}</small></div>
          <div class="scelte scelte-5">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-v="${n}">${n}</button>`).join("")}</div></div>`).join("")}</div>
        <button class="btn" id="pg-ok">Salva la pagella</button>
        <button class="btn vuoto" id="pg-salta">Salta ${esc(x.nome.split(" ")[0])}</button>`;
      attivaScelte(vista);
      const salva = async (v) => {
        try { await rpc("salva_pagella", { p_codice: x.codice, p_giocatore: x.id, v }); i++; mostra(); scrollTo(0, 0); }
        catch (er) { avviso(errore(er), true); }
      };
      $("#pg-ok").onclick = () => {
        const v = {};
        $$(".domanda", vista).forEach((d) => { const b = $("button[aria-pressed=true]", d); if (b) v[d.dataset.k] = +b.dataset.v; });
        if (!Object.keys(v).length) return avviso("Dai almeno un voto, oppure salta", true);
        salva(v);
      };
      $("#pg-salta").onclick = () => salva(null);
    };
    if (!lista.length) {
      vista.innerHTML = `<p class="occhiello">Pagelle</p><h1>Nessuna<br><em>pagella da dare.</em></h1>
        <p class="sotto">Dopo ogni partita confermata puoi votare, in modo anonimo, i giocatori iscritti con cui hai giocato (entro 14 giorni).</p><a class="btn" href="#/">Torna alle partite</a>`;
      return;
    }
    mostra();
  }

  // ---------- obiettivi ----------
  const barra = (f, t, piccola) => `<div class="barra${piccola ? " piccola" : ""}"><i style="width:${Math.min(100, Math.round((f / t) * 100))}%"></i></div>${piccola ? `<em class="barra-n">${f}/${t}</em>` : ""}`;
  const FASCE = [[700, 900, "Intermedio"], [900, 1100, "Buono"], [1100, 1250, "Avanzato"], [1250, 1400, "Fortissimo"]];
  function obiettiviHTML(ob, g) {
    if (!ob) return "";
    const fine = new Date(ob.fine_settimana + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long" });
    const fatti = ob.settimana.filter((o) => o.fatto >= o.totale).length;
    const serie = ob.serie_settimane;
    const avviso = serie > 0 && !ob.giocato_settimana ? `<p class="nota serie-rischio">Gioca entro ${fine} per non perdere la serie!</p>` : "";
    const liv = Math.round(g.livello), fa = FASCE.find(([da, a]) => liv < a);
    const prossimo = fa ? `<div class="ob-liv"><div class="riga fra"><span>Prossima fascia: <b>${fa[2]}</b> (${fa[1]})</span><span class="nota">mancano ${fa[1] - liv}</span></div>${barra(Math.max(0, liv - fa[0]), fa[1] - fa[0])}</div>` : "";
    return `<div class="scheda obiettivi">
      <div class="riga fra"><h2>Obiettivi della settimana</h2><span class="serie-fuoco${serie ? "" : " spenta"}" title="Settimane di fila con almeno una partita">🔥 ${serie}</span></div>
      <p class="nota">${fatti === 3 ? "Tutti completati: grande settimana! 🎉" : `${fatti} su 3 completati · si rinnovano lunedì`} · contano le partite confermate</p>
      ${avviso}
      ${gradoHTML(ob.xp)}
      <div class="ob-lista">${ob.settimana.map((o) => {
        const ok = o.fatto >= o.totale;
        return `<div class="ob${ok ? " ok" : ""}"><span class="ob-ico">${ok ? "✓" : ""}</span><div class="ob-corpo"><div class="riga fra"><b>${esc(o.titolo)}</b><span class="ob-xp">+${o.xp} XP</span></div>${barra(o.fatto, o.totale)}<small>${o.fatto}/${o.totale}</small></div></div>`;
      }).join("")}</div>
      ${fatti === 3 ? `<div class="ob-perfetta"><p><b>🏆 Settimana perfetta!</b> Mostrala nelle storie.</p>${tastiCondividi("Settimana perfetta su Tabellino: tutti gli obiettivi completati 🏆 E la tua? 👉", C.APP_URL, true, "Condividi la settimana perfetta")}</div>` : ""}
      ${prossimo}
    </div>`;
  }

  async function condividiSettimana(ob, social) {
    try { await Promise.all([document.fonts.load('900 italic 100px "Barlow Condensed"'), document.fonts.load('800 italic 40px "Barlow Condensed"')]); } catch (e) {}
    const img = (src, cross) => new Promise((r) => { if (!src) return r(null); const im = new Image(); if (cross) im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    const [logo, foto] = await Promise.all([img("img/icona-192.png"), img(IO.giocatore.foto, true)]);
    const cv = window.disegnaSettimana(ob, { logo, foto, nome: IO.giocatore.nome });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "settimana-perfetta.png", { type: "image/png" });
    if (await versoSocial(blob, file, social)) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: "Settimana perfetta su Tabellino 🏆 " + C.APP_URL }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
    avviso("Immagine salvata: pubblicala nelle storie!");
  }

  // ---------- notifiche ----------
  async function contaNotifiche() {
    const { count } = await sb.from("notifiche").select("id", { count: "exact", head: true }).eq("letta", false);
    const b = $("#n-notifiche"); b.hidden = !count; b.textContent = count > 9 ? "9+" : count || "";
  }
  async function vNotifiche() {
    const { data, error } = await sb.from("notifiche").select("*").order("creata", { ascending: false }).limit(50);
    if (error) throw error;
    const ico = { da_confermare: "⏳", confermata: "✅", contestata: "⚠️", badge: "🏆", amico: "🤝", pagella: "📝", pagelle_complete: "🗳️" };
    const quando = (t) => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 60 ? Math.max(1, m) + " min fa" : m < 1440 ? Math.round(m / 60) + " ore fa" : dataIt(t.slice(0, 10)); };
    vista.innerHTML = `<p class="occhiello">Avvisi</p><h1>Notifiche</h1>
      ${data.length ? `<div class="notifiche">${data.map((n) => `<a class="notifica${n.letta ? "" : " nuova"}" href="${esc(n.link || "#/")}"><span>${ico[n.tipo] || "🔔"}</span><div><p>${esc(n.testo)}</p><small>${quando(n.creata)}</small></div></a>`).join("")}</div>`
        : `<div class="scheda"><p>Ancora niente. Qui trovi le partite da confermare, i punti presi e i traguardi sbloccati.</p></div>`}`;
    if (data.some((n) => !n.letta)) { await rpc("segna_lette"); $("#n-notifiche").hidden = true; }
  }

  // ---------- Wrapped del mese ----------
  async function vWrapped(mese) {
    mese = /^\d{4}-\d{2}$/.test(mese || "") ? mese : mesePrima();
    const w = await rpc("wrapped", { p_mese: mese + "-01" });
    const nm = meseNome(mese), d = new Date(mese + "-15T12:00:00"), prec = new Date(d), succ = new Date(d);
    prec.setMonth(prec.getMonth() - 1); succ.setMonth(succ.getMonth() + 1);
    const nav = `<div class="riga fra wr-nav"><a href="#/wrapped/${meseChiave(prec)}">‹ ${meseNome(meseChiave(prec))}</a>${succ <= new Date() ? `<a href="#/wrapped/${meseChiave(succ)}">${meseNome(meseChiave(succ))} ›</a>` : "<span></span>"}</div>`;
    if (!w.partite) {
      vista.innerHTML = `${nav}<p class="occhiello">Wrapped</p><h1>Il tuo<br><em>${nm}</em></h1><div class="scheda"><p>Nessuna partita confermata a ${nm}. Segnane una e il prossimo Wrapped sarà tuo.</p></div><a class="btn" href="#/nuova">+ Nuova partita</a>`;
      return;
    }
    const pctv = pct(w.vinte, w.partite), dl = w.livello_fine != null && w.livello_inizio != null ? w.livello_fine - w.livello_inizio : null;
    const sl = (cl, html) => `<section class="wr-slide ${cl}">${html}</section>`;
    const persona = (x, riga) => `<div class="wr-persona">${avatar(x.nome, x.foto, "enorme")}<b>${esc(x.nome)}</b><span>${riga}</span></div>`;
    const slides = [
      sl("s1", `${avatar(w.nome, w.foto, "enorme")}<p class="wr-tag">Wrapped</p><h1>Il tuo<br><em>${nm}</em></h1><p class="wr-big">${w.partite}</p><p class="wr-sotto">${w.partite === 1 ? "partita giocata" : "partite giocate"} con ${w.giocati_con} ${w.giocati_con === 1 ? "persona" : "persone diverse"}</p>`),
      sl("s2", `<p class="wr-tag">Risultati</p><p class="wr-vnp"><b class="v">${w.vinte}</b><span>V</span><b class="n">${w.pareggi}</b><span>N</span><b class="p">${w.perse}</b><span>P</span></p><p class="wr-sotto">Hai vinto il <b>${pctv}%</b> delle partite.<br>Set ${w.set_vinti}-${w.set_persi} · game ${w.game_vinti}-${w.game_persi}</p>`),
      dl != null ? sl("s3", `<p class="wr-tag">Livello</p><p class="wr-liv"><span>${w.livello_inizio}</span><i>→</i><b>${w.livello_fine}</b></p><p class="wr-big ${dl >= 0 ? "su" : "giu"}">${dl >= 0 ? "+" : ""}${dl}</p><p class="wr-sotto">${dl > 0 ? "Un mese in salita." : dl < 0 ? "Un mese duro: il prossimo si riparte." : "Stabile come un muro."}</p>`) : "",
      w.compagno ? sl("s4", `<p class="wr-tag">Compagno del mese</p>${persona(w.compagno, `${w.compagno.n} ${w.compagno.n === 1 ? "partita" : "partite"} insieme · ${w.compagno.v} vinte`)}`) : "",
      w.bestia_nera || w.vittima ? sl("s5", `<p class="wr-tag">Rivali</p><div class="wr-due">${w.bestia_nera ? persona(w.bestia_nera, `bestia nera · ti ha battuto ${w.bestia_nera.p} ${w.bestia_nera.p === 1 ? "volta" : "volte"}`) : ""}${w.vittima ? persona(w.vittima, `vittima preferita · l'hai battuto ${w.vittima.v} ${w.vittima.v === 1 ? "volta" : "volte"}`) : ""}</div>`) : "",
      sl("s6", `<p class="wr-tag">Carattere</p><p class="wr-big">${w.miglior_serie}</p><p class="wr-sotto">${w.miglior_serie === 1 ? "vittoria: la tua serie migliore" : "vittorie di fila: la tua serie migliore"}</p>${w.rimonte ? `<p class="wr-sotto"><b>${w.rimonte}</b> ${w.rimonte === 1 ? "rimonta" : "rimonte"} dopo aver perso il primo set</p>` : ""}`),
      sl("s7", `<p class="wr-tag">Abitudini</p><h2 class="wr-h">Il ${GIORNI[w.giorno] || "weekend"} è il tuo giorno</h2>${w.circolo ? `<p class="wr-sotto">Casa tua: <b>${esc(w.circolo)}</b></p>` : ""}${w.partita_lunga ? `<p class="wr-sotto">La più lunga: <b>${w.partita_lunga.gm}-${w.partita_lunga.gl}</b> in game, il ${dataIt(w.partita_lunga.data)}${w.partita_lunga.esito === "V" ? ", e l'hai vinta" : ""}</p>` : ""}`),
    ].filter(Boolean);
    const cod = await rpc("mio_codice_amico");
    const testo = `Il mio ${nm} su Tabellino: ${w.partite} partite, ${w.vinte} vinte${dl != null ? `, livello ${dl >= 0 ? "+" : ""}${dl}` : ""}. E il tuo mese com'è andato? 👉`;
    vista.innerHTML = `${nav}<div class="wr">${slides.join("")}
      <section class="wr-slide s8"><p class="wr-tag">Condividi</p><h2 class="wr-h">Mostra il tuo ${nm}</h2>${tastiCondividi(testo, linkAmico(cod), true)}</section></div>`;
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiWrapped(w, nm, dl, b.dataset.social)));
  }
  async function condividiWrapped(w, nm, dl, social) {
    try { await Promise.all([document.fonts.load('900 italic 100px "Barlow Condensed"'), document.fonts.load('800 italic 40px "Barlow Condensed"')]); } catch (e) {}
    const img = (src, cross) => new Promise((r) => { if (!src) return r(null); const im = new Image(); if (cross) im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    const [logo, foto] = await Promise.all([img("img/icona-192.png"), img(w.foto, true)]);
    const cv = window.disegnaWrapped(w, { logo, foto, mese: nm, dl, giorno: GIORNI[w.giorno] });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "tabellino-" + w.mese + ".png", { type: "image/png" });
    if (await versoSocial(blob, file, social)) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: `Il mio ${nm} su Tabellino. ` + C.APP_URL }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
    avviso("Immagine salvata: pubblicala nelle storie!");
  }

  // ---------- ricerca iscritti per nome (5/12) ----------
  const _cercati = {};
  function cercaIscritti(q, fatto) {
    q = q.trim().toLowerCase(); if (q.length < 2) return fatto([]);
    if (_cercati[q]) return fatto(_cercati[q]);
    clearTimeout(cercaIscritti.t);
    cercaIscritti.t = setTimeout(async () => { try { _cercati[q] = await rpc("cerca_giocatori", { p_q: q }); fatto(_cercati[q]); } catch (e) { fatto([]); } }, 300);
  }
  const svuotaCercati = () => Object.keys(_cercati).forEach((k) => delete _cercati[k]);

  // ---------- rubrica amici ----------
  async function vAmici() {
    const [lista, cod, inv] = await Promise.all([rpc("rubrica"), rpc("mio_codice_amico"), rpc("miei_invitati").catch(() => [])]);
    const testo = "Segniamo le nostre partite di padel su Tabellino: livello, statistiche e chi vince di più. Aggiungimi qui 👉";
    vista.innerHTML = `
      <p class="occhiello">Amici</p>
      <h1>La tua<br><em>rubrica.</em></h1>
      <p class="sotto">Chi hai incontrato in partita c'è già. Con la stella metti i preferiti: li trovi per primi quando segni una partita.</p>
      <div class="scheda"><h2>Invita un amico · +25 XP</h2><p class="nota">Chi apre il tuo link entra nella tua rubrica, e tu nella sua. Se è nuovo su Tabellino, alla sua prima partita prendete <b>25 XP a testa</b>.</p>${tastiCondividi(testo, linkAmico(cod), false, "Invia l'invito")}
        ${inv.length ? `<h3 class="inv-tit">Chi hai portato (${inv.length})</h3>${inv.map((x) => `<div class="riga inv">${avatar(x.nome, x.foto, "")}<a href="#/profilo/${x.id}">${esc(x.nome)}</a><span class="nota">${x.ha_giocato ? "✅ +25 XP" : "⏳ aspetta la prima partita"}</span></div>`).join("")}` : ""}</div>
      <input type="search" id="cerca" placeholder="Cerca un amico o un iscritto a Tabellino" aria-label="Cerca un amico o un iscritto">
      <div class="lista" id="lista-amici"></div>
      <div id="iscritti"></div>
      <form class="scheda" id="f-ospite"><label class="campo">Aggiungi chi non usa ancora l'app<input type="text" name="nome" maxlength="40" required placeholder="Nome e cognome"></label><button class="btn vuoto" type="submit">Aggiungi alla rubrica</button></form>`;
    const disegna = () => {
      const q = $("#cerca").value.trim().toLowerCase(), l = lista.filter((x) => x.nome.toLowerCase().includes(q));
      $("#lista-amici").innerHTML = l.length ? l.map((x) => `<div class="amico">${avatar(x.nome, x.foto, "medio")}
          <a href="#/profilo/${x.id}" class="chi"><b>${esc(x.nome)}</b><small>${x.ospite ? "non ancora iscritto" : x.livello ? "livello " + x.livello : "in calibrazione"}${x.n ? ` · ${x.n} ${x.n === 1 ? "partita" : "partite"} insieme` : ""}</small></a>
          ${x.ospite ? `<button type="button" class="invita-wa" data-invita="${x.id}" aria-label="Invita ${esc(x.nome)} su WhatsApp">${logo("whatsapp")}</button>` : ""}
          <button type="button" class="stella" data-stella="${x.id}" aria-pressed="${x.preferito}" aria-label="Preferito">★</button>
          <button type="button" class="togli" data-togli="${x.id}" aria-label="Togli dalla rubrica">✕</button></div>`).join("")
        : `<p class="vuoto-msg">${q.length >= 2 ? "Nessuno in rubrica con questo nome." : lista.length ? "Nessuno con questo nome." : "La rubrica è vuota: cerca i tuoi amici qui sopra, invitali o segna una partita."}</p>`;
      $("#iscritti").innerHTML = q.length >= 2 ? `<p class="nota">Cerco su Tabellino…</p>` : "";
      cercaIscritti(q, (r) => {
        if ($("#cerca").value.trim().toLowerCase() !== q) return;
        const altri = r.filter((x) => !lista.some((y) => y.id === x.id));
        $("#iscritti").innerHTML = q.length < 2 ? "" : `<h3 class="inv-tit">Iscritti a Tabellino</h3>` + (altri.length ? `<div class="lista">${altri.map((x) => `<div class="amico">${avatar(x.nome, x.foto, "medio")}
          <span class="chi"><b>${esc(x.nome)}</b><small>${x.livello ? "livello " + x.livello : "in calibrazione"}</small></span>
          <button type="button" class="btn vuoto piccolo" data-aggiungi="${x.id}">+ Aggiungi</button></div>`).join("")}</div>`
          : `<p class="nota">Nessun iscritto con questo nome. Se non usa ancora l'app, invitalo col tuo link o aggiungilo qui sotto.</p>`);
      });
    };
    $("#iscritti").onclick = async (e) => {
      const b = e.target.closest("[data-aggiungi]"); if (!b) return;
      b.disabled = true;
      try { await rpc("aggiungi_amico", { p_giocatore: b.dataset.aggiungi }); svuotaCercati(); avviso("Aggiunto alla rubrica"); mostra(); } catch (er) { b.disabled = false; avviso(errore(er), true); }
    };
    disegna(); $("#cerca").oninput = disegna;
    $("#lista-amici").onclick = async (e) => {
      const iv = e.target.closest("[data-invita]");
      if (iv) return invitaOspite(lista.find((y) => y.id === iv.dataset.invita));
      const st = e.target.closest("[data-stella]"), tg = e.target.closest("[data-togli]");
      if (!st && !tg) return;
      const x = lista.find((y) => y.id === (st || tg).dataset[st ? "stella" : "togli"]);
      try {
        if (st) { x.preferito = !x.preferito; await rpc("imposta_amico", { p_giocatore: x.id, p_preferito: x.preferito }); disegna(); }
        else { if (!confirm(`Togliere ${x.nome} dalla rubrica?`)) return; await rpc("imposta_amico", { p_giocatore: x.id, p_nascosto: true }); lista.splice(lista.indexOf(x), 1); disegna(); }
      } catch (er) { avviso(errore(er), true); }
    };
    $("#f-ospite").onsubmit = async (e) => {
      e.preventDefault();
      try { await rpc("aggiungi_ospite", { p_nome: e.target.nome.value.trim() }); avviso("Aggiunto alla rubrica"); mostra(); } catch (er) { avviso(errore(er), true); }
    };
  }
  async function vInvitoAmico(cod) {
    const a = await rpc("vedi_invito_amico", { p_codice: cod });
    if (!a) { vista.innerHTML = `<p class="vuoto-msg">Invito non valido.</p><a class="btn vuoto" href="./">Vai a Tabellino</a>`; return; }
    vista.innerHTML = `
      <div class="invito">${avatar(a.nome, a.foto, "enorme")}</div>
      <p class="occhiello">Invito</p>
      <h1>${esc(a.nome)}<br><em>ti invita su Tabellino</em></h1>
      <p class="sotto">Segnate le partite insieme, confermatele su WhatsApp e confrontate livello, statistiche e carta giocatore.</p>
      <button class="btn" id="accetta">${IO && IO.profilo ? "Aggiungi alla rubrica" : "Accetta ed entra"}</button>`;
    $("#accetta").onclick = async () => {
      if (!IO || !IO.profilo) { memo.set("dopo", "#/a/" + cod); return vai("#/"); }
      try { await rpc("aggiungi_con_codice", { p_codice: cod }); await carica(); vaiDopoInvito("#/amici", `Tu e ${a.nome} siete in rubrica!`); } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- invito a un ospite: si iscrive e prende il suo nome ----------
  async function invitaOspite(x) {
    if (!x) return;
    try {
      const cod = await rpc("codice_ospite", { p_giocatore: x.id });
      const testo = `Ciao ${x.nome.split(" ")[0]}! Segno le nostre partite di padel su Tabellino e tu ci sei già come "${x.nome}". Iscriviti da qui e le partite passano sul tuo profilo, con livello e statistiche 👉 ${linkOspite(cod)}`;
      location.href = wa(testo);
    } catch (er) { avviso(errore(er), true); }
  }
  async function vInvitoOspite(cod) {
    const o = await rpc("vedi_invito_ospite", { p_codice: cod });
    if (!o || o.preso) { vista.innerHTML = `<p class="vuoto-msg">${o ? "Questo nome è già stato preso da un giocatore iscritto." : "Invito non valido."}</p><a class="btn vuoto" href="./">Vai a Tabellino</a>`; return; }
    const n = +o.partite || 0;
    vista.innerHTML = `
      <div class="invito">${avatar(o.nome, null, "enorme")}</div>
      <p class="occhiello">Invito${o.da ? " di " + esc(o.da) : ""}</p>
      <h1>Sei tu<br><em>${esc(o.nome)}?</em></h1>
      <p class="sotto">${o.da ? esc(o.da) + " ti ha già segnato" : "Sei già segnato"} ${n ? `in <b>${n} ${n === 1 ? "partita" : "partite"}</b>` : "nella sua rubrica"}. Entra e tocca «Sono io»: ${n ? (n === 1 ? "la partita passa" : "le partite passano") : "il nome passa"} sul tuo profilo, con livello e statistiche.</p>
      <button class="btn" id="sono-io">${IO && IO.profilo ? "Sono io, " + esc(o.nome.split(" ")[0]) : "Entra e prendi il tuo nome"}</button>`;
    $("#sono-io").onclick = async () => {
      if (!IO || !IO.profilo) { memo.set("dopo", "#/o/" + cod); return vai("#/"); }
      try {
        const r = await rpc("prendi_ospite", { p_codice: cod });
        await carica();
        vaiDopoInvito("#/profilo", r.partite ? `Fatto! ${r.partite} ${r.partite === 1 ? "partita è passata" : "partite sono passate"} sul tuo profilo.` : "Fatto! Ora siete in rubrica.");
      } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- impostazioni ----------
  function vImpostazioni() {
    vista.innerHTML = `
      <p class="occhiello">Impostazioni</p>
      <div class="scheda">${fotoCampo(IO.profilo.nome, IO.giocatore.foto)}</div>
      <form class="scheda" id="f-prof">${moduloProfilo(IO.profilo)}<button class="btn" type="submit">Salva</button></form>
      <div class="scheda">
        <p class="nota">Sei entrato come ${esc(IO.user.email)}</p>
        <button class="btn vuoto" id="esporta">Scarica i miei dati</button>
        <a class="btn vuoto" href="#/guida">📖 Come funziona Tabellino</a>
        <button class="btn vuoto" id="esci">Esci</button>
        <button class="btn rosso" id="cancella">Cancella il mio account</button>
        <a class="btn vuoto" id="admin-link" href="#/admin" hidden>Segnalazioni (amministratore)</a>
        <a class="btn vuoto" id="numeri-link" href="#/numeri" hidden>I numeri di Tabellino (amministratore)</a>
        <p class="nota">Cancellando l'account le partite restano per gli altri, ma al posto del tuo nome compare «Giocatore uscito». <a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">Privacy</a></p>
      </div>
      ${bloccoPush()}
      ${TEL && !INSTALLATA ? `<a class="wr-invito installa-invito" href="#/installa"><span>📲</span><div><b>Metti Tabellino sulla Home</b><small>Come un'app vera, senza rifare il codice</small></div><i>›</i></a>` : ""}
      <p class="nota">Tabellino è un'app di <a href="https://quintoincampo.it" target="_blank" rel="noopener">Quinto in Campo</a> · versione ${esc(VERSIONE)}</p>`;
    attivaBloccoPush();
    attivaScelte(vista);
    attivaFoto(IO.profilo.nome, true);
    $("#f-prof").onsubmit = async (e) => {
      e.preventDefault();
      try { await rpc("salva_profilo", leggiProfilo(e.target)); await carica(); avviso("Salvato"); } catch (er) { avviso(errore(er), true); }
    };
    $("#esporta").onclick = async () => {
      try {
        const d = await rpc("esporta_dati");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); a.download = "tabellino-i-miei-dati.json"; a.click();
      } catch (er) { avviso(errore(er), true); }
    };
    $("#esci").onclick = async () => { await sb.auth.signOut(); IO = null; vai("#/"); };
    rpc("sono_admin").then((x) => { if (x && $("#admin-link")) { $("#admin-link").hidden = false; $("#numeri-link").hidden = false; } }).catch(() => {});
    $("#cancella").onclick = async () => {
      if (!confirm("Vuoi davvero cancellare il tuo account?\n\nCancelliamo email, foto, livello, XP, traguardi, le pagelle che hai ricevuto e il contatto per le email. Le partite restano per gli altri con «Giocatore uscito» al posto del tuo nome.\n\nNon si può annullare.")) return;
      try {
        const { data: f } = await sb.storage.from("foto").list(IO.user.id);
        if (f && f.length) await sb.storage.from("foto").remove(f.map((x) => IO.user.id + "/" + x.name));
        await rpc("cancella_account"); await sb.auth.signOut(); IO = null; avviso("Account cancellato"); vai("#/"); } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- avvio ----------
  (async function avvio() {
    const q = new URLSearchParams(location.search);
    // ritorno da Google: i dati di accesso arrivano nell'indirizzo (#access_token=… oppure ?error=…)
    if (/access_token=|error_description=/.test(location.hash) || q.get("error_description")) {
      const h = new URLSearchParams(location.hash.replace(/^#/, ""));
      const err = h.get("error_description") || q.get("error_description");
      history.replaceState(null, "", location.pathname + "#/");
      if (err) setTimeout(() => avviso("Accesso con Google non riuscito: " + err, true), 300);
      else if (h.get("access_token") && h.get("refresh_token")) {
        vista.innerHTML = `<p class="carico">Entro col tuo account Google…</p>`;
        const { error } = await sb.auth.setSession({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token") });
        if (error) setTimeout(() => avviso("Accesso con Google non riuscito: " + error.message, true), 300);
      }
    }
    if (q.get("p") || q.get("g") || q.get("a") || q.get("o")) {
      const h = q.get("p") ? "#/p/" + q.get("p") : q.get("g") ? "#/g/" + q.get("g") : q.get("a") ? "#/a/" + q.get("a") : "#/o/" + q.get("o");
      history.replaceState(null, "", location.pathname + h);
    }
    const ponte = q.get("ponte");
    if (ponte) {
      history.replaceState(null, "", location.pathname + (location.hash && location.hash !== "#/installa" ? location.hash : "#/"));
      const { data: { session } } = await sb.auth.getSession();
      if (!session && INSTALLATA) {
        vista.innerHTML = `<p class="carico">Entro col tuo account…</p>`;
        try {
          const { data } = await sb.functions.invoke("ponte", { body: { codice: ponte } });
          if (data && data.token_hash) await sb.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
        } catch (e) {}
      }
    }
    await carica();
    window.addEventListener("hashchange", mostra);
    sb.auth.onAuthStateChange(async (ev) => { if (ev === "SIGNED_OUT") { IO = null; } });
    mostra();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
    controllaVersione();
    // iPhone nel browser: l'indirizzo porta sempre un codice "ponte" fresco, così l'icona aggiunta alla Home entra senza rifare il codice
    assicuraPonte();
    // notifiche già permesse: tengo aggiornato l'abbonamento di questo telefono
    if (IO && IO.profilo && PUSH_OK && Notification.permission === "granted") iscriviPush().catch(() => {});
  })();
})();
