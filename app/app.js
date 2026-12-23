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
  const ieri = () => new Date(Date.now() - 864e5).toLocaleDateString("sv-SE");
  const pct = (v, n) => (n ? Math.round((v / n) * 100) : 0);
  const incertezza = (rd) => Math.max(10, Math.round((+rd || 280) / 10) * 10);
  const livelloNome = (l) => (l < 900 ? "Principiante" : l < 1100 ? "Intermedio" : l < 1250 ? "Buono" : l < 1400 ? "Avanzato" : "Fortissimo");
  // ---------- dove gira l'app ----------
  const UA = navigator.userAgent;
  const IOS = /iphone|ipad|ipod/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const ANDROID = /android/i.test(UA);
  const TEL = IOS || ANDROID;
  const INSTALLATA = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const IN_APP = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat/i.test(UA);
  // app degli store (Capacitor): la WebView di Android non ha la condivisione di file e non scarica i blob,
  // quindi navigator.share passa dal menu di sistema nativo (plugin Share + Filesystem)
  const NATIVA = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  // app negli store: si accende un sistema alla volta (iPhone online dal 23/12/26, Android quando Google Play è pubblico)
  const STORE = { ios: { url: "https://apps.apple.com/app/id6848328024", attivo: true }, android: { url: "https://play.google.com/store/apps/details?id=it.quintoincampo.tabellino", attivo: false } };
  const STORE_MIO = NATIVA || INSTALLATA ? null : IOS && STORE.ios.attivo ? { url: STORE.ios.url, nome: "App Store" } : ANDROID && STORE.android.attivo ? { url: STORE.android.url, nome: "Google Play" } : null;
  const btnStore = (cl) => `<a class="btn${cl ? " " + cl : ""}" href="${STORE_MIO.url}" target="_blank" rel="noopener">Scarica da ${STORE_MIO.nome}</a>`;
  if (NATIVA && window.Capacitor.Plugins && window.Capacitor.Plugins.Share) {
    const { Share, Filesystem } = window.Capacitor.Plugins;
    const base64 = (f) => new Promise((r, x) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.onerror = x; fr.readAsDataURL(f); });
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      try {
        const files = [];
        if (d.files && d.files.length && Filesystem) {
          for (const f of d.files) {
            const w = await Filesystem.writeFile({ path: f.name, data: await base64(f), directory: "CACHE" });
            files.push(w.uri);
          }
        }
        await Share.share({ text: d.text || undefined, url: d.url || undefined, files: files.length ? files : undefined, dialogTitle: "Condividi" });
      } catch (e) {
        const m = String((e && e.message) || e);
        const er = new Error(m); if (/cancel|annull/i.test(m)) er.name = "AbortError"; throw er;
      }
    };
  }
  // app degli store: guide, privacy, termini e pagine web si aprono DENTRO l'app (foglio con "Fine"),
  // mentre WhatsApp, Telegram e i social restano alle loro app
  if (NATIVA && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
    const ESTERNI = /(^|\.)(wa\.me|whatsapp\.com|t\.me|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|facebook\.com)$/i;
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[href^='http']");
      if (!a || a.hasAttribute("data-instagram")) return;
      let u; try { u = new URL(a.href); } catch (er) { return; }
      if (u.origin === location.origin && u.pathname.startsWith("/app/")) return;
      if (ESTERNI.test(u.hostname)) return;
      e.preventDefault();
      window.Capacitor.Plugins.Browser.open({ url: u.href, presentationStyle: "popover" }).catch(() => { location.href = u.href; });
    }, true);
  }
  const FM = NATIVA && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseMessaging;
  const PUSH_OK = !!FM || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
  // permesso notifiche: nell'app degli store lo chiede Firebase (stato letto all'avvio), nel sito il browser
  let PERM_NATIVO = "default";
  const permessoPush = () => (FM ? PERM_NATIVO : window.Notification ? Notification.permission : "default");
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
  const REVISORI = ["revisione@quintoincampo.it"];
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
  // ---------- icone (tratto 2, stesso disegno ovunque) ----------
  const ICO = {
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    camera: '<path d="M3.5 8.5a2 2 0 0 1 2-2h2.2l1.6-2.5h5.4l1.6 2.5h2.2a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1"/><path d="M5 12.5v8h14v-8M12 8v12.5M12 8S10.5 3.5 8 3.5 5.5 6 6.5 7 12 8 12 8zM12 8s1.5-4.5 4-4.5 2.5 2.5 1.5 3.5S12 8 12 8z"/>',
    note: '<path d="M14.5 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5z"/><path d="M14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5"/>',
    users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c0-3.6 2.9-5.8 6.5-5.8s6.5 2.2 6.5 5.8M16 4.6a3.6 3.6 0 0 1 0 6.8M21.5 20c0-2.7-1.3-4.6-3.6-5.4"/>',
    chat: '<path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.4A8.5 8.5 0 1 1 20.5 12z"/>',
    swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 14.5 3 21M5 14l5 5"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/>',
    play: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5a3.5 3.5 0 0 0 3.6 4M17 6h3.5a3.5 3.5 0 0 1-3.6 4M8.5 20.5h7M12 14v6.5"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>',
    flame: '<path d="M12 21.5c-4 0-7-2.8-7-6.6 0-3.3 2.2-5.4 3.6-7 .4 1.6 1.3 2.6 2.4 3 0-3.6 1.6-6.4 4.5-8.4-.4 3 .9 4.9 2.4 6.7 1.2 1.5 2.1 3.2 2.1 5.7 0 3.8-3 6.6-8 6.6z"/>',
    rotate: '<path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L20.5 8.5M20.5 3.5v5h-5M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3.5 15.5M3.5 20.5v-5h5"/>',
    zero: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="m8.5 17 7-10"/>',
    zap: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
    crown: '<path d="m3 7.5 4.5 4L12 5l4.5 6.5 4.5-4-2 11.5H5z"/>',
    handshake: '<path d="m11 17 2 2a1.4 1.4 0 0 0 2-2M14 14l2.5 2.5a1.4 1.4 0 0 0 2-2l-3-3M21 13l-6.6-6.6a2 2 0 0 0-2.8 0l-2 2a1.4 1.4 0 0 0 2 2l2.4-2.4M3 13l5 5 2-2M3 7l3.5-2.5L9 6M21 7l-3.5-2.5"/>',
    shield: '<path d="M12 21.5s7.5-3.6 7.5-9.5V5.5L12 2.5 4.5 5.5V12c0 5.9 7.5 9.5 7.5 9.5z"/>',
    medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 10.5 5.5 3h4l2.5 5M15.5 10.5l3-7.5h-4L12 8M12 12.5v5M10.5 13.5l1.5-1"/>',
    hundred: '<path d="M3.5 8.5 5.5 7v10M9.5 7h3v10h-3zM16.5 7h3v10h-3z"/>',
    trend: '<path d="M3 17.5 9 11.5l4 4 8-8M15 7.5h6v6"/>',
    rocket: '<path d="M5 15.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.5-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.5 4-2c1.1-1.6 0-5 0-5"/>',
    gem: '<path d="M6 3.5h12l3.5 5-9.5 12-9.5-12zM2.5 8.5h19M9.5 3.5 8 8.5l4 12 4-12-1.5-5"/>',
    book: '<path d="M4 19.5V5a1.5 1.5 0 0 1 1.5-1.5H20v15H5.5A1.5 1.5 0 0 0 4 20a1.5 1.5 0 0 0 1.5 1.5H20"/>',
    pencil: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7.5 18.5 3.5 19.5l1-4z"/>',
    bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5M13.7 20.5a2 2 0 0 1-3.4 0"/>',
    vote: '<path d="M4 13.5h16v7H4zM8 13.5V5.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v8M10 9.5l1.5 1.5 3-3"/>',
    chart: '<path d="M4 20.5V10M10 20.5V4M16 20.5v-7M21 20.5H3"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    arrow: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
    bang: '<path d="M12 2.5 14.2 8l5.8.4-4.5 3.7 1.4 5.7L12 14.7l-4.9 3.1 1.4-5.7L4 8.4 9.8 8z"/>',
    link: '<path d="M10 13.5a4.5 4.5 0 0 0 6.4.5l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7M14 10.5a4.5 4.5 0 0 0-6.4-.5l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };
  const ic = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[k] || ICO.ball}</svg>`;
  // xpCod: codice partita, se condividere su Instagram/TikTok dà XP
  function tastiCondividi(testo, url, conImmagine, etichetta, xpCod) {
    const t = encodeURIComponent(testo), u = encodeURIComponent(url), tu = encodeURIComponent(testo + " " + url);
    // app degli store: niente menu nostro, si apre subito il foglio di condivisione di iOS/Android
    // con l'immagine vera (Storie Instagram, WhatsApp, TikTok…) o con testo e link
    if (NATIVA) return `<button type="button" class="btn condividi-apri" ${conImmagine ? `data-img data-social="sistema"` : `data-nativo="${esc(testo)}" data-url="${esc(url)}"`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>${etichetta || "Condividi"}</button>`;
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
  // pannello di conferma dal basso, al posto delle finestre del browser (confirm/prompt)
  function chiedi({ titolo, testo = "", ok = "Conferma", annulla = "Annulla", pericolo = false, campo = null }) {
    return new Promise((res) => {
      const f = document.createElement("div"); f.className = "foglio foglio-chiedi"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true"); f.setAttribute("aria-label", titolo);
      f.innerHTML = `<div class="foglio-box"><h2>${esc(titolo)}</h2>${testo ? `<p class="foglio-testo">${testo}</p>` : ""}${campo ? `<textarea rows="3" maxlength="300" placeholder="${esc(campo)}"></textarea>` : ""}
        <div class="foglio-azioni"><button type="button" class="btn${pericolo ? " pericolo" : ""}" data-ok>${esc(ok)}</button><button type="button" class="btn vuoto" data-no>${esc(annulla)}</button></div></div>`;
      document.body.appendChild(f); document.body.classList.add("foglio-aperto");
      const ta = $("textarea", f); if (ta) setTimeout(() => ta.focus(), 300); else setTimeout(() => $("[data-no]", f).focus(), 50);
      const fine = (v) => { f.remove(); if (!$(".foglio:not([hidden])")) document.body.classList.remove("foglio-aperto"); res(v); };
      $("[data-ok]", f).onclick = () => { if (ta && !ta.value.trim()) return ta.focus(); fine(ta ? ta.value.trim() : true); };
      $("[data-no]", f).onclick = () => fine(campo ? null : false);
      f.addEventListener("click", (e) => { if (e.target === f) fine(campo ? null : false); });
      f.addEventListener("keydown", (e) => { if (e.key === "Escape") fine(campo ? null : false); });
    });
  }
  const vibra = (ms) => { try { navigator.vibrate && navigator.vibrate(ms || 12); } catch (e) {} };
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
  const PILA = [];
  const indietro = () => { if (PILA.length > 1) history.back(); else vai("#/"); };
  document.addEventListener("click", (e) => { if (e.target.closest("#indietro")) indietro(); });
  // scorrendo dal bordo sinistro verso destra si torna indietro, come nelle app
  (() => {
    let x0 = null, y0 = 0;
    addEventListener("touchstart", (e) => { const t = e.touches[0]; x0 = t.clientX < 22 && !$("#indietro").hidden && !document.body.classList.contains("foglio-aperto") ? t.clientX : null; y0 = t.clientY; }, { passive: true });
    addEventListener("touchend", (e) => { if (x0 == null) return; const t = e.changedTouches[0]; if (t.clientX - x0 > 80 && Math.abs(t.clientY - y0) < 60) { vibra(); indietro(); } x0 = null; }, { passive: true });
  })();
  async function mostra() {
    const h = location.hash.replace(/^#\/?/, "");
    const [v, arg, arg2, arg3] = h.split("/");
    fermaTimer(); document.body.classList.remove("modo-tv");
    const flusso = v === "nuova" || v === "modifica" || v === "rivincita" || v === "pagelle" || v === "partenza"; // compiti a schermo pieno: niente barra in basso
    $("#menu").hidden = !(IO && IO.profilo) || flusso;
    document.body.classList.toggle("con-menu", !!(IO && IO.profilo) && !flusso);
    $("#ingranaggio").hidden = !(IO && IO.profilo);
    $("#ingranaggio").classList.toggle("attivo", v === "impostazioni");
    $("#campanella").hidden = !(IO && IO.profilo);
    $("#campanella").classList.toggle("attivo", v === "notifiche");
    if (IO && IO.profilo && v !== "notifiche") contaNotifiche();
    const h0 = location.hash || "#/";
    if (PILA[PILA.length - 2] === h0) PILA.pop(); else if (PILA[PILA.length - 1] !== h0) PILA.push(h0);
    const radice = !v || v === "amici" || v === "impara" || (v === "profilo" && !arg) || !(IO && IO.profilo);
    $("#indietro").hidden = radice;
    document.body.classList.toggle("con-indietro", !radice);
    const tab = { giri: "amici", giro: "amici", circolo: "amici", campo: "amici", torneo: "amici", h2h: "amici", guida: "impara" }[v] || v || "home";
    $$("#menu a").forEach((a) => a.classList.toggle("attivo", a.dataset.v === tab));
    window.scrollTo(0, 0);
    // se la pagina tarda, si vede la sua sagoma invece di una pagina vuota
    const sagoma = setTimeout(() => { if (IO && IO.profilo) vista.innerHTML = scheletro(v); }, 140);
    try {
      if (v === "p" && arg) return await vPartita(arg.toUpperCase());
      if (v === "g" && arg) return await vInvitoGiro(arg.toUpperCase());
      if (v === "a" && arg) return await vInvitoAmico(arg.toUpperCase());
      if (v === "o" && arg) return await vInvitoOspite(arg.toUpperCase());
      if (v === "c" && arg) return await vCircoloIngresso(arg.toLowerCase(), arg2 || null);
      if (v === "guida") return vGuida(arg);
      if (v === "torneo" && arg) return await vTorneo(arg.toUpperCase(), arg2 === "tv");
      if (v === "tv" && arg) return await vTV(arg.toLowerCase());
      if (!IO && !v && !memo.get("benvenuto")) return vBenvenuto();
      if (!IO) return vAccedi();
      if (!IO.profilo) return vProfiloNuovo();
      assicuraPonte();
      const dopo = memo.get("dopo");
      if (dopo) { memo.set("dopo", null); return vai(dopo); }
      if (v === "nuova") return await vNuova(null, null, arg === "con" ? arg2 : null);
      if (v === "modifica" && arg) return await vNuova(arg.toUpperCase());
      if (v === "rivincita" && arg) return await vNuova(null, arg.toUpperCase());
      if (v === "profilo") return await vProfilo(arg || null);
      if (v === "giri") return await vGiri();
      if (v === "impara") return await vImpara();
      if (v === "partite") return await vPartite();
      if (v === "amici") return await vAmici();
      if (v === "wrapped") return await vWrapped(arg || null);
      if (v === "notifiche") return await vNotifiche();
      if (v === "installa") return await vInstalla();
      if (v === "partenza") return vPartenza();
      if (v === "pagelle") return await vPagelle();
      if (v === "admin") return await vAdmin();
      if (v === "numeri") return await vNumeri();
      if (v === "h2h" && arg) return await vTestaATesta(arg);
      if (v === "circolo" && arg && arg2 === "gestione") return await vCircoloGestione(arg, arg3);
      if (v === "campo" && arg) return await vCampo(arg);
      if (v === "circolo" && arg) return await vCircolo(arg);
      if (v === "circoli") return await vCircoliAdmin();
      if (v === "giro" && arg && arg2) return await vGiroGiocatore(arg, arg2);
      if (v === "giro" && arg) return await vGiro(arg);
      if (v === "impostazioni") return vImpostazioni();
      return await vHome();
    } catch (e) {
      vista.innerHTML = `<p class="vuoto-msg">${esc(errore(e))}</p><a class="btn vuoto" href="#/">Torna alle partite</a>`;
    } finally { clearTimeout(sagoma); }
  }
  function scheletro(v) {
    const r = (c) => `<div class="sk ${c}"></div>`;
    if (!v) return r("sk-eroe") + r("sk-tit") + r("sk-card alta") + r("sk-card") + r("sk-card");
    if (v === "profilo") return r("sk-carta") + r("sk-card alta") + r("sk-card");
    if (v === "p") return r("sk-tit") + r("sk-campo") + r("sk-card") + r("sk-card");
    return r("sk-tit") + r("sk-card") + r("sk-card") + r("sk-card");
  }

  // ---------- trascina in basso per aggiornare ----------
  (() => {
    let y0 = null, dy = 0;
    const ind = document.createElement("div"); ind.className = "ptr"; ind.setAttribute("aria-hidden", "true");
    ind.innerHTML = `<svg class="ico" viewBox="0 0 24 24"><path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L20.5 8.5M20.5 3.5v5h-5"/></svg>`;
    document.body.appendChild(ind);
    const libero = () => window.scrollY <= 0 && !document.body.classList.contains("foglio-aperto") && IO && IO.profilo;
    addEventListener("touchstart", (e) => { y0 = libero() && e.touches.length === 1 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    addEventListener("touchmove", (e) => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (window.scrollY > 0) { y0 = null; dy = 0; }
      const k = Math.min(1, dy / 90);
      ind.style.opacity = k; ind.style.transform = `translate(-50%, ${Math.min(dy, 110) * 0.6}px) rotate(${dy * 2.5}deg)`;
      ind.classList.toggle("pronto", dy > 90);
    }, { passive: true });
    addEventListener("touchend", async () => {
      if (y0 == null) return; y0 = null;
      if (dy > 90) { ind.classList.add("gira"); vibra(); await carica().catch(() => {}); await mostra(); }
      ind.classList.remove("gira", "pronto"); ind.style.opacity = 0; ind.style.transform = "translate(-50%,0)"; dy = 0;
    });
  })();

  // ---------- Impara: i video e le guide di Quinto in Campo ----------
  let IMPARA = null;
  const caricaImpara = async () => IMPARA || (IMPARA = await (await fetch("impara.json?v=1", { cache: "no-cache" })).json());
  const usciti = (d) => { const ora = new Date(); return d.video.filter((v) => !v.quando || new Date(v.quando.replace(" ", "T") + ":00") <= ora).reverse(); };
  const visti = () => new Set(JSON.parse(memo.get("visti") || "[]"));
  const NOMI_SK = { ret: "il gioco a rete", fon: "il gioco da fondo", sma: "lo smash", dif: "la difesa", tat: "la tattica", ten: "la testa" };
  // Instagram: apre direttamente l'app sul nostro profilo (lì basta un tocco su «Segui»), se non c'è il sito
  const IG_WEB = "https://www.instagram.com/quintoincampo/";
  function apriInstagram() {
    memo.set("segui_fatto", "1");
    if (NATIVA) { location.href = IG_WEB; return; }
    if (ANDROID) { location.href = "intent://instagram.com/_u/quintoincampo/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=" + encodeURIComponent(IG_WEB) + ";end"; return; }
    if (IOS) {
      let via = false; const nascosta = () => { via = true; };
      document.addEventListener("visibilitychange", nascosta, { once: true });
      location.href = "instagram://user?username=quintoincampo";
      setTimeout(() => { document.removeEventListener("visibilitychange", nascosta); if (!via && !document.hidden) window.open(IG_WEB, "_blank", "noopener"); }, 1200);
      return;
    }
    window.open(IG_WEB, "_blank", "noopener");
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-instagram]"); if (!b) return; e.preventDefault(); apriInstagram(); });
  const tastoIG = (t, cl) => `<a class="btn ${cl || ""} btn-ig" href="${IG_WEB}" data-instagram rel="noopener">${logo("instagram")}<span>${t || "Seguici su Instagram"}</span></a>`;
  // invito a seguirci nei momenti giusti: dopo un video, dopo le pagelle, dopo una condivisione
  function invitoSegui(testo) {
    if (memo.get("segui_fatto") || $(".segui-invito") || $(".foglio:not([hidden])")) return;
    const ultimo = +memo.get("segui_visto") || 0;
    if (Date.now() - ultimo < 4 * 864e5) return;
    memo.set("segui_visto", String(Date.now()));
    const d = document.createElement("div"); d.className = "segui-invito"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Segui Quinto in Campo");
    d.innerHTML = `<img src="img/qic-logo.png" alt="" width="48" height="48"><div class="si-t"><b>${testo}</b><small>Ogni giorno un errore da circolo spiegato in 15 secondi.</small></div>
      <div class="si-tasti">${tastoIG("Seguici", "piccolo")}<button type="button" class="btn vuoto piccolo" data-si-no>Non ora</button></div>`;
    document.body.appendChild(d);
    requestAnimationFrame(() => d.classList.add("su"));
    const via = () => { d.classList.remove("su"); setTimeout(() => d.remove(), 300); };
    d.addEventListener("click", (e) => { if (e.target.closest("[data-si-no]") || e.target.closest("[data-instagram]")) via(); });
  }

  function rigaVideo(v, vs) {
    return `<button type="button" class="video${vs.has(v.yt) ? " visto" : ""}" data-yt="${v.yt}"><span class="video-img"><img src="https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><i>${ic("play")}</i></span>
      <span class="video-t"><b>${esc(v.titolo)}</b><small>${esc(IMPARA.categorie[v.cat])}${vs.has(v.yt) ? " · visto" : ""}</small></span></button>`;
  }
  function apriVideo(v) {
    const vs = visti(); vs.add(v.yt); memo.set("visti", JSON.stringify([...vs].slice(-300)));
    const f = document.createElement("div"); f.className = "foglio foglio-video"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true"); f.setAttribute("aria-label", v.titolo);
    f.innerHTML = `<div class="foglio-box"><div class="riga fra"><h2>${esc(v.titolo)}</h2><button type="button" class="foglio-x" data-chiudi-video aria-label="Chiudi">✕</button></div>
      <div class="video-player" style="background-image:url(https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg)"><iframe src="https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&playsinline=1&rel=0" title="${esc(v.titolo)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
      ${v.guida ? `<a class="btn vuoto" href="${v.guida}" target="_blank" rel="noopener">${ic("book")} Leggi la guida sul sito</a>` : ""}
      ${tastoIG("Ogni giorno un video nuovo: seguici")}</div>`;
    document.body.appendChild(f); document.body.classList.add("foglio-aperto");
    const chiudi = () => { f.remove(); if (!$(".foglio:not([hidden])")) document.body.classList.remove("foglio-aperto"); const b = $(`.video[data-yt="${v.yt}"]`); if (b) { b.classList.add("visto"); } setTimeout(() => invitoSegui("Ti è piaciuto? Ne esce uno nuovo ogni giorno"), 400); };
    f.addEventListener("click", (e) => { if (e.target === f || e.target.closest("[data-chiudi-video]")) chiudi(); });
  }
  async function vImpara() {
    const [d, sk] = await Promise.all([caricaImpara(), rpc("skill_di", { p_giocatore: null }).catch(() => null)]);
    const tutti = usciti(d), vs = visti();
    // consiglio per te: la skill più bassa dalle pagelle, altrimenti a rotazione ogni settimana
    const votate = sk ? Object.keys(NOMI_SK).filter((k) => sk[k] && sk[k].fonte === "voti") : [];
    const sett = Math.floor((Date.now() / 864e5 + 3) / 7);
    let k, perche;
    if (votate.length) { k = votate.reduce((m, x) => (sk[x].v < sk[m].v ? x : m)); perche = `Dalle tue pagelle puoi crescere di più in <b>${NOMI_SK[k]}</b>.`; }
    else { const ks = Object.keys(NOMI_SK); k = ks[sett % ks.length]; perche = `Questa settimana: <b>${NOMI_SK[k]}</b>.`; }
    const perTe = tutti.filter((v) => v.sk === k).sort((a, b) => vs.has(a.yt) - vs.has(b.yt)).slice(0, 3);
    let cat = "tutti";
    vista.innerHTML = `
      <h1>Impara</h1>
      <p class="sotto">I video e le guide di Quinto in Campo: tattica, regole e colpi spiegati in pochi secondi.</p>
      ${perTe.length ? `<section class="scheda per-te"><div class="riga fra"><h2>Per te</h2><span class="nota">${vs.size ? `${tutti.filter((v) => vs.has(v.yt)).length} di ${tutti.length} visti` : ""}</span></div><p class="per-te-perche">${perche}</p>
        <div class="video-lista">${perTe.map((v) => rigaVideo(v, vs)).join("")}</div></section>` : ""}
      <div class="filtri" role="tablist">${[["tutti", "Tutti"], ...Object.entries(d.categorie)].map(([c, t]) => `<button type="button" role="tab" data-cat="${c}" aria-selected="${c === "tutti"}">${t}</button>`).join("")}</div>
      <div class="video-lista" id="video-tutti"></div>
      <div class="sez"><h2>Le guide</h2></div>
      <div class="lista">${d.guide.map(([t, u]) => `<a class="voce" href="${u}" target="_blank" rel="noopener"><b>${esc(t)}</b>${ic("arrow")}</a>`).join("")}</div>
      <a class="wr-invito" href="#/guida"><span>${ic("book")}</span><div><b>Come funziona Tabellino</b><small>Livello, XP, carta, pagelle, giri: tutte le risposte</small></div><i>${ic("arrow")}</i></a>
      <section class="segui-qic"><div class="sq-testa"><img src="img/qic-logo.png" alt="" width="56" height="56"><div><b>Quinto in Campo</b><small>@quintoincampo · un video nuovo ogni giorno</small></div></div>
        ${tastoIG("Seguici su Instagram")}
        <div class="sq-altri"><a href="https://www.tiktok.com/@quintoincampo" target="_blank" rel="noopener">${logo("tiktok")} TikTok</a><a href="https://www.youtube.com/@quintoincampo" target="_blank" rel="noopener">${ic("play")} YouTube</a></div></section>
`;
    const disegna = () => { const l = tutti.filter((v) => cat === "tutti" || v.cat === cat); $("#video-tutti").innerHTML = l.map((v) => rigaVideo(v, visti())).join("") || `<p class="vuoto-msg">Nessun video qui per ora.</p>`; };
    disegna();
    $$(".filtri button").forEach((b) => (b.onclick = () => { cat = b.dataset.cat; $$(".filtri button").forEach((x) => x.setAttribute("aria-selected", x === b)); disegna(); }));
    $$(".video-lista").forEach((l) => l.addEventListener("click", (e) => { const b = e.target.closest(".video[data-yt]"); if (!b) return; const v = tutti.find((x) => x.yt === b.dataset.yt); if (v) apriVideo(v); }));
  }

  // ---------- benvenuto (prima apertura, prima di entrare) ----------
  function vBenvenuto() {
    const campo = `<div class="campo-mini" aria-hidden="true">${[[17, 31, "Tu", 1], [17, 69, "Luca"], [83, 31, "Marco"], [83, 69, "Gio"]].map(([l, t, n, io]) => `<span class="pos${io ? " io" : ""}" style="left:${l}%;top:${t}%"><span class="avatar">${n[0]}</span><b>${n}</b></span>`).join("")}</div>
      <div class="bv-set"><span>Noi</span><b>6</b><b>7</b><span>Loro</span><i>3</i><i>5</i></div>`;
    const livello = `<div class="bv-liv"><b>1032</b><em>+13</em></div><svg class="eroe-trend" viewBox="0 0 340 44" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,36 57,36 57,30 113,30 113,33 170,33 170,22 227,22 227,26 283,26 283,10 340,10"/><circle cx="340" cy="10" r="4.5"/></svg>`;
    const amici = `<div class="bv-classifica">${[["1", "Marco", 1104], ["2", "Tu", 1032, 1], ["3", "Luca", 998], ["4", "Gio", 951]].map(([n, nome, l, io]) => `<div class="${io ? "io" : ""}"><span>${n}</span><b>${nome}</b><i>${l}</i></div>`).join("")}</div>`;
    const SK = [["Rete", 72], ["Fondo", 64], ["Smash", 58], ["Difesa", 69], ["Tattica", 75], ["Mentale", 61]];
    const carta = `<div class="bv-skill">${SK.map(([n, v]) => `<div><span>${n}</span><i><b style="width:${v}%"></b></i><em>${v}</em></div>`).join("")}</div>`;
    const impara = `<div class="bv-ob">${[["Gioca 2 partite", "+30 XP", 1], ["Vinci un set al tie-break", "+40 XP"], ["Dai le pagelle", "+10 XP", 1]].map(([t, x, ok]) => `<div class="${ok ? "ok" : ""}"><span>${ok ? "✓" : ""}</span><b>${t}</b><em>${x}</em></div>`).join("")}</div>
      <div class="bv-video">${ic("play")}<b>Ogni giorno un consiglio video di Quinto in Campo</b></div>`;
    const S = [
      ["Segna la partita<br><em>in 30 secondi.</em>", "Metti in campo chi ha giocato, tocca il risultato e mandalo su WhatsApp: basta che un avversario confermi.", campo],
      ["Il tuo livello,<br><em>quello vero.</em>", "Sale e scende a ogni partita e pesa la forza di compagni e avversari: battere i più forti vale di più.", livello],
      ["Come giochi,<br><em>secondo gli altri.</em>", "Dopo la partita un tocco per giocatore, anonimo, e scegliete il migliore in campo. Le skill finiscono sulla tua carta, che cambia colore quando sali.", carta],
      ["Sfida<br><em>i tuoi amici.</em>", "Classifica tra amici, giri, testa a testa e la sfida a colpi di carte da mandare nel gruppo. Col selfie in campo il risultato diventa una storia.", amici],
      ["Migliora<br><em>ogni settimana.</em>", "Obiettivi settimanali, XP anche per le pagelle, traguardi e il riepilogo della domenica. Più i video di Quinto in Campo scelti per te.", impara],
    ];
    vista.innerHTML = `<section class="benvenuto">
      <div class="bv-scorri" id="bv">${S.map(([t, p, fig], i) => `<article class="bv-slide" aria-label="${i + 1} di ${S.length}"><div class="bv-fig">${fig}</div><h1>${t}</h1><p>${p}</p></article>`).join("")}</div>
      <div class="bv-punti">${S.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</div>
      <button class="btn" id="bv-avanti">Avanti</button><button class="btn vuoto" id="bv-salta">Ho già un account</button></section>`;
    const sc = $("#bv"), punti = $$(".bv-punti i"), av = $("#bv-avanti");
    const fine = () => { memo.set("benvenuto", "1"); vAccedi(); };
    const quale = () => Math.round(sc.scrollLeft / sc.clientWidth);
    sc.addEventListener("scroll", () => { const i = quale(); punti.forEach((p, k) => p.classList.toggle("on", k === i)); av.textContent = i === S.length - 1 ? "Inizia" : "Avanti"; }, { passive: true });
    av.onclick = () => { const i = quale(); if (i >= S.length - 1) return fine(); sc.scrollTo({ left: (i + 1) * sc.clientWidth, behavior: "smooth" }); };
    $("#bv-salta").onclick = fine;
  }

  // ---------- accesso con codice via email ----------
  function vAccedi(motivo) {
    vista.innerHTML = `
      <section class="accedi-eroe">
        <h1>Le tue partite,<br><em>i tuoi numeri.</em></h1>
        <p>${esc(motivo || "Segna le partite di padel con i tuoi amici, confermale su WhatsApp e guarda crescere il tuo livello.")}</p>
        <div class="campo-mini" aria-hidden="true">${[[17, 31, "Tu", 1], [17, 69, "Luca"], [83, 31, "Marco"], [83, 69, "Gio"]].map(([l, t, n, io]) => `<span class="pos${io ? " io" : ""}" style="left:${l}%;top:${t}%"><span class="avatar">${n[0]}</span><b>${n}</b></span>`).join("")}</div>
      </section>
      <div id="google-box" hidden><button class="btn google" id="google" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z"/></svg>Entra con Google</button>
        ${NATIVA && IOS ? `<button class="btn apple" id="apple" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.8-1.1-2.8-4.1zM14 5.2c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>Entra con Apple</button>` : ""}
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
      <form id="f-pass" class="scheda" hidden>
        <label class="campo">Password dell'account di revisione<input type="password" name="password" autocomplete="current-password" required></label>
        <button class="btn" type="submit">Entra</button>
      </form>
      <p class="nota">Entrando accetti i <a href="https://quintoincampo.it/termini.html" target="_blank" rel="noopener">termini di servizio</a> e l'<a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">informativa privacy</a>.</p>
      <p class="g-link"><a href="#/guida">${ic("book")} Come funziona Tabellino</a></p>`;
    let email = "";
    googleAttivo().then((ok) => { if (ok && location.hostname !== "127.0.0.1" && $("#google-box")) $("#google-box").hidden = false; });
    $("#google").onclick = async () => {
      if (NATIVA) return entraNativo("google");
      const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: C.APP_URL } });
      if (error) avviso(errore(error), true);
    };
    if ($("#apple")) $("#apple").onclick = () => entraNativo("apple");
    $("#f-email").onsubmit = async (e) => {
      e.preventDefault();
      email = e.target.email.value.trim().toLowerCase();
      // account dei revisori di App Store e Google Play: non possono ricevere il codice, entrano con la password
      if (REVISORI.includes(email)) { $("#f-email").hidden = true; $("#f-pass").hidden = false; $("#f-pass input").focus(); return; }
      const b = e.target.querySelector("button"); b.disabled = true;
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: C.APP_URL } });
      b.disabled = false;
      if (error) return avviso(errore(error), true);
      memo.set("email", email);
      $("#f-email").hidden = true; $("#f-codice").hidden = false; $("#f-codice input").focus();
      avviso("Codice inviato a " + email);
    };
    $("#f-pass").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("button"); b.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email, password: e.target.password.value });
      b.disabled = false;
      if (error) return avviso("Password non corretta", true);
      await carica(); mostra();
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
        <label class="spunta"><input type="checkbox" name="eta" required><span>Ho almeno 16 anni.</span></label>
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
      .select("codice,data,stato,vincitore,circolo,creata_da,creata,posti(coppia,lato,giocatori(id,nome,profilo_id,foto)),set_partita(numero,game_a,game_b,tb_a,tb_b),conferme(giocatore_id,esito),mio:posti!inner(giocatore_id)")
      .eq("mio.giocatore_id", IO.giocatore.id)
      .order("data", { ascending: false }).order("creata", { ascending: false }).limit(limite || 40);
    if (error) throw error;
    return data.map(norm).filter((p) => p.posti.some((x) => x.io));
  }
  function voce(p) {
    const m = mia(p), altri = m === "A" ? "B" : "A", es = !p.vincitore ? "n" : p.vincitore === m ? "v" : "p";
    const conMe = coppia(p, m).filter((x) => !x.io).map((x) => x.nome).join("");
    return `<a class="voce" href="#/p/${p.codice}"><div><b>con ${esc(conMe)} vs ${esc(nomi(p, altri))}</b><small>${dataIt(p.data)}${p.circolo ? " · " + esc(p.circolo) : ""} · ${punteggio(p, m)}</small> ${p.stato !== "confermata" ? stato(p.stato) : ""}</div><span class="esito ${es}">${es === "v" ? "V" : es === "p" ? "P" : "="}</span></a>`;
  }
  // ---------- tutte le mie partite, con i filtri ----------
  async function vPartite() {
    const tutte = await miePartite(1000);
    const esito = (p) => { const m = mia(p); return !p.vincitore ? "n" : p.vincitore === m ? "v" : "p"; };
    const mesi = [...new Set(tutte.map((p) => p.data.slice(0, 7)))];
    const compagni = new Map();
    tutte.forEach((p) => coppia(p, mia(p)).filter((x) => !x.io).forEach((x) => compagni.set(x.id, x.nome)));
    const f = { mese: "", esito: "", con: "" };
    vista.innerHTML = `<h1>Le tue partite</h1>
      <div class="filtri-partite">
        <select id="f-mese" aria-label="Mese"><option value="">Tutti i mesi</option>${mesi.map((m) => `<option value="${m}">${meseNome(m).replace(/^./, (c) => c.toUpperCase())} ${m.slice(0, 4)}</option>`).join("")}</select>
        <select id="f-esito" aria-label="Risultato"><option value="">Tutte</option><option value="v">Vinte</option><option value="p">Perse</option><option value="n">Pareggi</option></select>
        <select id="f-con" aria-label="Compagno"><option value="">Con chiunque</option>${[...compagni].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${id}">con ${esc(n)}</option>`).join("")}</select>
      </div>
      <p class="nota" id="f-conta"></p>
      <div class="lista" id="f-lista"></div>
      <button type="button" class="btn vuoto" id="f-altre" hidden>Mostra altre</button>`;
    let quante = 30;
    const disegna = () => {
      const l = tutte.filter((p) => (!f.mese || p.data.startsWith(f.mese)) && (!f.esito || esito(p) === f.esito) && (!f.con || p.posti.some((x) => x.id === f.con && x.coppia === mia(p))));
      const v = l.filter((p) => esito(p) === "v").length;
      $("#f-conta").textContent = l.length ? `${l.length} ${l.length === 1 ? "partita" : "partite"} · ${v} vinte (${Math.round((v / l.length) * 100)}%)` : "";
      $("#f-lista").innerHTML = l.slice(0, quante).map(voce).join("") || `<p class="vuoto-msg">Nessuna partita con questi filtri.</p>`;
      $("#f-altre").hidden = l.length <= quante;
    };
    disegna();
    [["#f-mese", "mese"], ["#f-esito", "esito"], ["#f-con", "con"]].forEach(([id, k]) => ($(id).onchange = (e) => { f[k] = e.target.value; quante = 30; disegna(); }));
    $("#f-altre").onclick = () => { quante += 30; disegna(); };
  }

  // ---------- il campo visto dall'alto: i 4 giocatori al loro lato ----------
  // coppia A a sinistra della rete, B a destra; il giocatore "sinistra" sta in alto, "destra" in basso (visto dal proprio fondo)
  function campoHTML(p, grande) {
    if (!p.posti || p.posti.length < 4) return "";
    const pos = (c, x, i) => {
      const lato = x.lato || (i === 0 ? "sinistra" : "destra");
      const alto = c === "A" ? lato === "sinistra" : lato === "destra";
      return { left: c === "A" ? 17 : 83, top: alto ? 31 : 69 };
    };
    const segna = (c) => {
      const cp = coppia(p, c), visti = new Set();
      return cp.map((x, i) => {
        let q = pos(c, x, i); const k = q.top; if (visti.has(k)) q.top = q.top === 31 ? 69 : 31; visti.add(q.top);
        const nome = String(x.nome || "").split(/\s+/)[0];
        return `<span class="pos${x.io ? " io" : ""}${p.vincitore === c ? " vince" : ""}" data-g="${x.id}" style="left:${q.left}%;top:${q.top}%">${avatar(x.nome, x.foto)}<b>${esc(nome)}</b></span>`;
      }).join("");
    };
    return `<div class="campo-mini${grande ? " campo-grande" : ""}" role="img" aria-label="Posizioni in campo: ${esc(nomi(p, "A"))} contro ${esc(nomi(p, "B"))}">${segna("A")}${segna("B")}</div>`;
  }
  // tabellina dei set: righe = coppie (prima la mia), set vinti in grassetto pieno, persi leggeri
  function setTab(p) {
    const m = mia(p) || "A", o = m === "A" ? "B" : "A", k = (c) => (c === "A" ? 0 : 1);
    const riga = (c) => `<span class="t">${esc(coppia(p, c).map((x) => x.nome.split(/\s+/).slice(-1)[0]).join(" / "))}</span>` +
      p.set.map((s) => `<i class="${s[k(c)] > s[1 - k(c)] ? "w" : ""}">${s[k(c)]}</i>`).join("");
    return `<div class="set-tab" style="--s:${p.set.length}">${riga(m)}${riga(o)}</div>`;
  }
  // andamento del livello a gradini (righe a 0/90 gradi, come quelle del campo)
  function trendHTML(a) {
    const v = ((a && a.partite) || []).filter((x) => x.livello != null).map((x) => +x.livello).slice(-12);
    if (v.length < 3) return "";
    const W = 340, H = 44, mn = Math.min(...v) - 4, mx = Math.max(...v) + 4, st = W / v.length;
    const y = (l) => f1(4 + (1 - (l - mn) / (mx - mn)) * (H - 8));
    let pts = `0,${y(v[0])}`; v.forEach((l, i) => { pts += ` ${f1(i * st)},${y(l)} ${f1((i + 1) * st)},${y(l)}`; });
    return `<svg class="eroe-trend" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Livello nelle ultime ${v.length} partite"><polyline points="${pts}"/><circle cx="${W}" cy="${y(v[v.length - 1])}" r="4.5"/></svg>`;
  }
  async function vHome() {
    const [partite, ob, dv, sk, inv, an] = await Promise.all([miePartite(), rpc("obiettivi").catch(() => null), rpc("da_votare").catch(() => []),
      rpc("skill_di", { p_giocatore: null }).catch(() => null), rpc("miei_invitati").catch(() => []), rpc("analisi", { p_giocatore: null }).catch(() => null)]);
    const g = IO.giocatore;
    const daFare = partite.filter((p) => ["da_confermare", "contestata"].includes(p.stato) && !p.conferme.some((c) => c.giocatore === g.id));
    const attesa = partite.filter((p) => p.stato === "da_confermare" && p.creata_da === IO.user.id);
    const mp = mesePrima(), conWrapped = new Date().getDate() <= 10 && partite.some((p) => p.data.startsWith(mp) && ["confermata", "scaduta"].includes(p.stato));
    const liv = Math.round(g.livello), fa = FASCE.find(([, a]) => liv < a), xp = ob && ob.xp;
    const dvN = (dv || []).length;
    const ultima = partite.find((p) => !daFare.includes(p) && !attesa.includes(p));
    const altre = partite.filter((p) => p !== ultima && !daFare.includes(p) && !attesa.includes(p));
    const compiti = [
      ...daFare.map((p) => `<a class="compito" href="#/p/${p.codice}"><span class="n">${ic("check")}</span><p>Conferma il risultato<small>${dataIt(p.data)} · ${esc(nomi(p, mia(p) === "A" ? "B" : "A"))}</small></p><span class="vai">Apri</span></a>`),
      dvN ? `<a class="compito" href="#/pagelle"><span class="n">${dvN}</span><p>Dai le pagelle<small>Voti anonimi ${dvN > 1 ? `a ${dvN} giocatori` : "a 1 giocatore"} delle ultime partite</small></p><span class="vai">Vota</span></a>` : "",
      !g.partenza_fatta ? `<a class="compito" href="#/partenza"><span class="n blu">${ic("target")}</span><p>Dicci come giochi<small>Un minuto di domande per partire dal livello giusto</small></p><span class="freccia">${ic("arrow")}</span></a>` : "",
    ].filter(Boolean);
    vista.innerHTML = `
      <section class="eroe">
        <div class="eroe-ciao">${avatar(IO.profilo.nome, g.foto)}<span>Ciao ${esc(IO.profilo.nome.split(/\s+/)[0])} · il tuo livello</span></div>
        <a class="eroe-liv" href="#/profilo"><b>${liv}</b><span><em>${livelloNome(g.livello)}</em>${g.partite_livello >= 5 ? `±${incertezza(g.rd)}` : `provvisorio<br>${g.partite_livello} partite su 5`}</span></a>
        ${trendHTML(an)}
        <div class="eroe-chip">${xp ? `<span><b>${esc(xp.grado)}</b> · ${xp.totale} XP</span>${xp.prossimo ? `<span>${xp.a - xp.totale} XP a ${esc(xp.prossimo)}</span>` : ""}` : ""}${fa ? `<span>${fa[1] - liv} a «${fa[2]}»</span>` : ""}</div>
      </section>
      ${compiti.length ? `<div class="sez"><h2>Da fare</h2></div>${compiti.join("")}` : ""}
      ${!IO.profilo.consenso_email && !memo.get("consenso_no") && partite.some((p) => ["confermata", "scaduta"].includes(p.stato)) ? `<div class="scheda chiara" id="chiedi-consenso">
        <p><b>Vuoi migliorare partita dopo partita?</b> Una volta a settimana l'errore da circolo da evitare e le nostre guide. Niente spam, ti cancelli quando vuoi.</p>
        <button class="btn" id="consenso-si">Sì: mandatemi ogni tanto le guide e i consigli di Quinto in Campo</button>
        <button class="btn vuoto" id="consenso-no">No, grazie</button></div>` : ""}
      ${INSTALLATA && PUSH_OK && permessoPush() === "default" && !memo.get("push_no") ? `<div class="scheda chiara" id="chiedi-push"><p><b>Attiva le notifiche</b><br>Ti avvisiamo quando un amico segna una partita con te, quando viene confermata e quando sblocchi un traguardo.</p>
        <button class="btn" id="push-si">Attiva le notifiche</button><button class="btn vuoto" id="push-no">Non ora</button></div>` : ""}
      ${attesa.length ? `<div class="sez"><h2>In attesa degli altri</h2></div><div class="lista">${attesa.map((p) => voce(p) + `<a class="sollecita" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Ho segnato la nostra partita del ${dataIt(p.data)} (${punteggio(p, mia(p))}). Me la confermi su Tabellino? Basta un tocco 👉 ${linkPartita(p.codice)}`)}">${logo("whatsapp")} Ricordaglielo su WhatsApp</a>`).join("")}</div><p class="nota">Basta che confermi un avversario. Dopo 48 ore la partita conta lo stesso.</p>` : ""}
      ${ultima ? `<div class="sez"><h2>Ultima partita</h2></div>
        <a class="ultima" href="#/p/${ultima.codice}"><div class="ultima-testa"><span>${dataIt(ultima.data, true)}${ultima.circolo ? " · " + esc(ultima.circolo) : ""}</span>${(() => { const m = mia(ultima), es = !ultima.vincitore ? "n" : ultima.vincitore === m ? "v" : "p"; return `<span class="esito-tag ${es}">${es === "v" ? "Vinta" : es === "p" ? "Persa" : "Pareggio"}</span>`; })()}</div>
          ${campoHTML(ultima)}${setTab(ultima)}</a>
        ${["confermata", "scaduta"].includes(ultima.stato) ? `<a class="btn vuoto piccolo rivincita" href="#/rivincita/${ultima.codice}">${ic("rotate")} Rivincita con gli stessi 4</a>` : ""}` : `<div class="scheda"><p><b>Nessuna partita ancora.</b> Tocca la pallina in basso e segna la prima: ci vogliono 30 secondi, e gli amici che non sono iscritti li aggiungi solo col nome.</p></div>`}
      ${obiettiviHTML(ob, g)}
      ${partite.length ? consiglioQIC(sk) : ""}
      ${[
        TEL && !INSTALLATA ? `<a class="wr-invito installa-invito" href="#/installa"><span>${ic("phone")}</span><div><b>${STORE_MIO ? "Scarica l'app da " + STORE_MIO.nome : "Metti Tabellino sulla Home"}</b><small>${STORE_MIO ? "Gratis: ti avvisa delle partite e sei sempre dentro" : "Si apre come un'app, ti avvisa delle partite e non ti chiede più il codice"}</small></div><i>${ic("arrow")}</i></a>` : "",
        conWrapped ? `<a class="wr-invito" href="#/wrapped/${mp}"><span>${ic("gift")}</span><div><b>Il tuo ${meseNome(mp)} su Tabellino</b><small>Partite, compagno del mese, bestia nera e livello: guardalo e condividilo</small></div><i>${ic("arrow")}</i></a>` : "",
        !g.foto ? `<a class="wr-invito" href="#/impostazioni"><span>${ic("camera")}</span><div><b>Aggiungi la tua foto</b><small>La vedono gli amici e compare sulla tua carta giocatore</small></div><i>${ic("arrow")}</i></a>` : "",
        (inv || []).filter((x) => x.ha_giocato).length < 3 ? `<a class="wr-invito" href="#/amici"><span>${ic("users")}</span><div><b>Invita un amico · +25 XP</b><small>Quando si iscrive col tuo link e gioca la prima partita, prendete 25 XP a testa</small></div><i>${ic("arrow")}</i></a>` : "",
      ].find(Boolean) || ""}
      ${altre.length ? `<div class="sez"><h2>Le tue partite</h2><a href="#/partite">Vedi tutte</a></div><div class="lista">${altre.slice(0, 5).map(voce).join("")}</div>` : ""}
      <p class="g-link"><a href="#/guida">${ic("book")} Come funziona Tabellino: livello, XP, carte e pagelle</a></p>`;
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
  async function vNuova(codMod, codRivincita, conId) {
    const [noti, { data: giri }, { data: cir }] = await Promise.all([rpc("rubrica"), sb.from("giri").select("id,nome,tipo").order("nome"),
      sb.from("partite").select("circolo").not("circolo", "is", null).order("data", { ascending: false }).limit(400)]);
    const recenti = JSON.parse(memo.get("circoli") || "[]");
    const conta = new Map(); (cir || []).forEach((x) => { const c = x.circolo.trim(); if (c) conta.set(c, (conta.get(c) || 0) + 1); });
    const circoli = [...new Set([...recenti, ...[...conta].sort((a, b) => b[1] - a[1]).map((x) => x[0])])].slice(0, 30);
    // chi è in più circoli: si propone quello dell'ultima partita (o il primo)
    const mieiCircoli = (giri || []).filter((g) => g.tipo === "circolo");
    const circDef = mieiCircoli.find((g) => g.nome === recenti[0]) || mieiCircoli[0] || null;
    // i 4 posti in campo: coppia A = noi (a sinistra nel disegno), B = loro. Ogni posto ha il suo lato.
    const POSTI = ["A_sinistra", "A_destra", "B_destra", "B_sinistra"];
    const posto = { A_sinistra: null, A_destra: null, B_destra: null, B_sinistra: null };
    const IO_ = { io: true, id: IO.giocatore.id };
    let sets = [[0, 0], [0, 0]];
    let pm = null, base = null;
    const metti = (k, x) => { posto[k] = x; };
    if (codMod || codRivincita) {
      base = await rpc("vedi_partita", { p_codice: codMod || codRivincita });
      if (codMod) {
        pm = base;
        if (!pm || !pm.creata_da_me || !["da_confermare", "contestata"].includes(pm.stato)) {
          vista.innerHTML = `<p class="vuoto-msg">${pm ? "Questa partita non si può più modificare: è già confermata." : "Partita non trovata."}</p><a class="btn vuoto" href="#/">Torna alle partite</a>`; return;
        }
      }
    }
    if (base && base.posti && base.posti.some((x) => x.io)) {
      const io = base.posti.find((x) => x.io), nostra = io.coppia;
      // la mia coppia diventa sempre "A"; i lati che mancano si riempiono con quelli liberi
      [nostra, nostra === "A" ? "B" : "A"].forEach((c, n) => {
        const t = n === 0 ? "A" : "B", cp = base.posti.filter((x) => x.coppia === c);
        const liberi = ["sinistra", "destra"];
        cp.filter((x) => x.lato && liberi.includes(x.lato)).forEach((x) => liberi.splice(liberi.indexOf(x.lato), 1));
        cp.forEach((x) => {
          const lato = x.lato && !posto[t + "_" + x.lato] ? x.lato : liberi.shift();
          metti(t + "_" + lato, x.io ? IO_ : { id: x.id });
          if (!x.io && !noti.some((g) => g.id === x.id)) noti.unshift({ id: x.id, nome: x.nome, foto: x.foto, ospite: x.ospite, liv: x.livello });
        });
      });
      if (pm) {
        const mioA = io.coppia === "A";
        sets = (pm.set || []).map((s) => { const v = mioA ? [s[0], s[1], s[2], s[3]] : [s[1], s[0], s[3], s[2]]; return v[2] == null && v[3] == null ? [v[0], v[1]] : v; });
        if (!sets.length) sets = [[0, 0]];
      }
    } else {
      const mio = IO.profilo.lato === "sinistra" ? "A_sinistra" : "A_destra";
      metti(mio, IO_);
      if (conId && conId !== IO.giocatore.id) {
        let g = noti.find((x) => x.id === conId);
        if (!g) { const { data } = await sb.from("giocatori").select("id,nome,foto,livello,partite_livello,rd,profilo_id").eq("id", conId).maybeSingle(); if (data) { g = { id: data.id, nome: data.nome, foto: data.foto, ospite: !data.profilo_id, liv: Math.round(data.livello), partite_livello: data.partite_livello, rd: data.rd }; noti.unshift(g); } }
        if (g) metti(mio === "A_sinistra" ? "A_destra" : "A_sinistra", { id: g.id });
      }
    }
    const mioPosto = () => POSTI.find((k) => posto[k] && posto[k].io);
    const primoVuoto = () => {
      const m = mioPosto(), comp = m === "A_sinistra" ? "A_destra" : "A_sinistra";
      return [comp, "B_destra", "B_sinistra"].find((k) => !posto[k]) || null;
    };
    let attivo = primoVuoto(), sposta = false;
    const titolo = pm ? "Correggi<br><em>la partita</em>" : codRivincita ? "La<br><em>rivincita</em>" : "Com'è<br><em>finita?</em>";
    vista.innerHTML = `
      <h1>${titolo}</h1>
      ${pm ? `<p class="nota">Dopo il salvataggio gli altri la devono confermare di nuovo e le 48 ore ripartono.</p>` : ""}
      <section class="scheda schiera">
        <div class="riga fra"><h2>In campo</h2><span class="nota" id="schiera-aiuto"></span></div>
        <div class="campo-et" aria-hidden="true"><span>Noi</span><span>Loro</span></div>
        <div class="campo-mini campo-edit" id="campo-edit"></div>
        <div class="schiera-tasti"><button type="button" class="btn vuoto piccolo" data-inverti="A">${ic("rotate")} Inverti noi</button><button type="button" class="btn vuoto piccolo" data-inverti="B">${ic("rotate")} Inverti loro</button></div>
        <div id="scegli"></div>
      </section>
      <div id="pronostico"></div>
      <div class="scheda"><div class="riga fra"><h2>Punteggio</h2><span class="nota">noi – loro</span></div><div id="sets"></div>
        <div id="veloci"></div>
        <div class="riga"><button class="btn vuoto piccolo" type="button" id="piu-set">+ Set</button><button class="btn vuoto piccolo" type="button" id="meno-set">− Set</button></div></div>
      <div class="scheda">
        <div class="campo"><span class="ruolo">Quando</span><div class="scelte" id="quando">${[["oggi", "Oggi"], ["ieri", "Ieri"], ["altro", "Altro"]].map(([k, t]) => `<button type="button" data-q="${k}" aria-pressed="${pm ? (pm.data === oggi() ? k === "oggi" : pm.data === ieri() ? k === "ieri" : k === "altro") : k === "oggi"}">${t}</button>`).join("")}</div>
          <input type="date" id="data" value="${pm ? pm.data : oggi()}" max="${oggi()}" aria-label="Data della partita"${pm && pm.data !== oggi() && pm.data !== ieri() ? "" : " hidden"}></div>
        <label class="campo">Circolo (facoltativo)<input type="text" id="circolo" maxlength="60" list="circoli" placeholder="Es. Padel Club Bari" value="${base && base.circolo ? esc(base.circolo) : ""}"><datalist id="circoli">${circoli.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
        ${circoli.length ? `<div class="chips circoli-chips">${circoli.slice(0, 4).map((c) => `<button type="button" class="chip" data-circolo="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}
        ${giri && giri.length ? `<label class="campo">Giro<select id="giro"><option value="">Nessuno</option>${giri.map((g) => `<option value="${g.id}" data-tipo="${g.tipo || "giro"}" data-nome="${esc(g.nome)}"${(base && base.giro ? base.giro.id === g.id : !pm && circDef && g.id === circDef.id) ? " selected" : ""}>${esc(g.nome)}${g.tipo === "circolo" ? " (classifica del circolo)" : ""}</option>`).join("")}</select></label>
        ${giri.some((g) => g.tipo === "circolo") ? `<p class="nota">Per la classifica del circolo la partita deve essere collegata al circolo e confermata da un avversario.</p>` : ""}` : ""}
      </div>
      ${pm ? `<a class="btn vuoto" href="#/p/${pm.codice}">Annulla, lascia com'era</a>` : `<a class="btn vuoto" href="#/">Annulla</a>`}
      <div class="fisso"><p class="mancano" id="mancano" aria-live="polite"></p><button class="btn" id="salva">${pm ? "Salva le modifiche" : "Salva e manda agli altri"}</button></div>`;

    const _iscrittiTrovati = {};
    const info = (x) => {
      if (!x) return null;
      if (x.io) return { nome: IO.profilo.nome, foto: IO.giocatore.foto };
      if (x.id) return noti.find((g) => g.id === x.id) || _iscrittiTrovati[x.id] || { nome: "?" };
      return { nome: x.nome, ospite: true };
    };
    const latoNome = (k) => (k.endsWith("destra") ? "destra" : "sinistra");
    const descr = (k) => {
      const m = mioPosto();
      if (k[0] === "A") return k === m ? "Tu" : "Il tuo compagno";
      return "Avversario a " + latoNome(k);
    };
    // posizione nel disegno: noi a sinistra della rete (il lato sinistro in alto), loro a destra (il loro sinistro in basso)
    const XY = { A_sinistra: [21, 30], A_destra: [21, 70], B_destra: [79, 30], B_sinistra: [79, 70] };
    const stessoPosto = (a, b) => a && b && ((a.io && b.io) || (a.id && a.id === b.id) || (!a.id && !a.io && !b.id && !b.io && a.nome === b.nome));
    function disegnaCampo() {
      $("#campo-edit").innerHTML = POSTI.map((k) => {
        const x = posto[k], g = info(x), [l, t] = XY[k];
        return `<button type="button" class="slot${x ? " pieno" : ""}${x && x.io ? " io" : ""}${k === attivo ? " attivo" : ""}${sposta && k !== attivo ? " bersaglio" : ""}" data-k="${k}" style="left:${l}%;top:${t}%" aria-label="${descr(k)}, ${latoNome(k)}${g ? ": " + esc(g.nome) : ": vuoto"}">
          ${g ? avatar(g.nome, g.foto) : `<span class="vuoto-slot">${ic("plus")}</span>`}<b>${g ? esc(x.io ? "Tu" : g.nome.split(/\s+/)[0]) : k[0] === "A" ? "Compagno" : "Avversario"}</b><small>${latoNome(k)}</small></button>`;
      }).join("");
      $("#schiera-aiuto").textContent = sposta ? "Tocca dove spostarlo" : attivo ? "Tocca un posto per cambiarlo" : "Tutti in campo";
      disegnaScegli();
      aggiornaPronostico(); aggiornaMancano();
    }
    function disegnaScegli() {
      const box = $("#scegli");
      if (!attivo) { box.innerHTML = ""; return; }
      const x = posto[attivo], g = info(x), q = (($("#cerca-g") || {}).value || "").trim();
      if (x && x.io) {
        box.innerHTML = `<div class="scegli-testa"><b>Tu giocavi a ${latoNome(attivo)}</b><button type="button" class="btn vuoto piccolo" id="sposta">Sposta</button></div><p class="nota">Per cambiare lato tocca «Sposta» e poi l'altro posto della tua coppia, oppure «Inverti noi».</p>`;
      } else {
        box.innerHTML = `<div class="scegli-testa"><b>${descr(attivo)}${attivo[0] === "A" ? "" : ""}</b>${x ? `<span class="riga"><button type="button" class="btn vuoto piccolo" id="sposta">Sposta</button><button type="button" class="btn vuoto piccolo" id="togli-g">Togli</button></span>` : ""}</div>
          <div class="chips" id="chips-g"></div>
          <input type="search" id="cerca-g" maxlength="40" placeholder="Cerca in rubrica o scrivi un nome nuovo" value="${esc(q)}" autocomplete="off">`;
        disegnaChips();
      }
      const sp = $("#sposta"); if (sp) sp.onclick = () => { sposta = !sposta; disegnaCampo(); };
      const tg = $("#togli-g"); if (tg) tg.onclick = () => { posto[attivo] = null; vibra(); disegnaCampo(); };
      const cg = $("#cerca-g"); if (cg) cg.oninput = () => disegnaChips();
    }
    function disegnaChips() {
      const box = $("#chips-g"); if (!box) return;
      const q = ($("#cerca-g").value || "").trim(), ql = q.toLowerCase();
      const qui = posto[attivo];
      const dove = (g) => POSTI.find((k) => posto[k] && posto[k].id === g.id);
      box.innerHTML = noti.filter((g) => !ql || g.nome.toLowerCase().includes(ql)).slice(0, ql ? 30 : 12)
        .map((g) => { const k = dove(g); return `<button type="button" class="chip${g.ospite ? " ospite" : ""}${k && k !== attivo ? " altrove" : ""}" data-id="${g.id}" aria-pressed="${!!(qui && qui.id === g.id)}">${avatar(g.nome, g.foto, "mini")}${esc(g.nome)}${g.preferito ? " ★" : ""}${k && k !== attivo ? ` <small>· ${k[0] === "A" ? "compagno" : "avv. " + latoNome(k)}</small>` : ""}</button>`; }).join("")
        + (q && !noti.some((g) => g.nome.toLowerCase() === ql) ? `<button type="button" class="chip nuovo" data-nuovo-nome="${esc(q)}">${ic("plus")} Aggiungi «${esc(q)}» come nuovo</button>` : "")
        || `<span class="nota">La rubrica è vuota: scrivi il nome qui sotto.</span>`;
      if (ql.length >= 2) cercaIscritti(ql, (res) => {
        if ((($("#cerca-g") || {}).value || "").trim().toLowerCase() !== ql) return;
        const fuori = res.filter((x) => !noti.some((y) => y.id === x.id));
        if (!fuori.length) return;
        box.insertAdjacentHTML("beforeend", `<span class="nota chips-et">Su Tabellino:</span>` + fuori.map((x) => `<button type="button" class="chip" data-id="${x.id}" data-iscritto="1">${avatar(x.nome, x.foto, "mini")}${esc(x.nome)} <small>+</small></button>`).join(""));
        fuori.forEach((x) => { _iscrittiTrovati[x.id] = x; });
      });
    }
    function scegli(x) {
      // se il giocatore è già in un altro posto, i due si scambiano
      const da = POSTI.find((k) => k !== attivo && stessoPosto(posto[k], x));
      if (da) posto[da] = posto[attivo];
      posto[attivo] = x;
      vibra();
      if ($("#cerca-g")) $("#cerca-g").value = "";
      attivo = primoVuoto();
      disegnaCampo();
    }
    function scambia(a, b) {
      const m = mioPosto();
      if ((a === m && b[0] === "B") || (b === m && a[0] === "B")) { avviso("Tu resti nella coppia «Noi»: per cambiare le coppie sposta il tuo compagno con un avversario", true); return false; }
      [posto[a], posto[b]] = [posto[b], posto[a]]; vibra(); return true;
    }
    $("#campo-edit").addEventListener("click", (e) => {
      const b = e.target.closest(".slot"); if (!b) return;
      const k = b.dataset.k;
      if (sposta && attivo && k !== attivo) { if (scambia(attivo, k)) attivo = k; sposta = false; return disegnaCampo(); }
      sposta = false; attivo = k; disegnaCampo();
      if (!posto[k] && $("#cerca-g")) $("#scegli").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    $$("[data-inverti]").forEach((b) => (b.onclick = () => { const t = b.dataset.inverti; scambia(t + "_sinistra", t + "_destra"); if (attivo && attivo[0] === t) attivo = t + (attivo.endsWith("destra") ? "_sinistra" : "_destra"); sposta = false; disegnaCampo(); }));
    $("#scegli").addEventListener("click", async (e) => {
      const c = e.target.closest(".chip"); if (!c) return;
      if (c.dataset.nuovoNome) return scegli({ nome: c.dataset.nuovoNome });
      if (c.dataset.iscritto) {
        const x = _iscrittiTrovati[c.dataset.id]; c.disabled = true;
        try { await rpc("aggiungi_amico", { p_giocatore: x.id }); svuotaCercati(); } catch (er) { c.disabled = false; return avviso(errore(er), true); }
        noti.push({ id: x.id, nome: x.nome, foto: x.foto, ospite: false, livello: x.livello, liv: x.livello || 1000, partite_livello: x.livello ? 5 : 0, rd: 280, n: 0, preferito: false });
        avviso(x.nome + " aggiunto alla rubrica");
      }
      if (posto[attivo] && posto[attivo].id === c.dataset.id) { posto[attivo] = null; vibra(); return disegnaCampo(); }
      scegli({ id: c.dataset.id });
    });
    $("#scegli").addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.target.id !== "cerca-g") return;
      e.preventDefault(); const n = e.target.value.trim(); if (!n) return;
      const g = noti.find((x) => x.nome.toLowerCase() === n.toLowerCase());
      scegli(g ? { id: g.id } : { nome: n });
    });

    // tie-break incoerente: messaggio, altrimenti stringa vuota
    function tbStorto(s) {
      if (!tieBreak(s) || s[2] == null || s[3] == null) return "";
      const [a, b] = [s[2], s[3]], vinto = s[0] > s[1];
      if (vinto !== (a > b)) return `Il set l'ha vinto ${vinto ? "la vostra coppia" : "l'altra coppia"}: anche il tie-break deve essere ${vinto ? "vostro" : "loro"}`;
      if (Math.max(a, b) < 7 || Math.abs(a - b) < 2 || (Math.max(a, b) > 7 && Math.abs(a - b) !== 2)) return "Il tie-break si vince a 7 con 2 punti di scarto (ai vantaggi: 8-6, 9-7…)";
      return "";
    }
    // cosa manca per salvare, scritto sopra il tasto
    function aggiornaMancano() {
      const el = $("#mancano"); if (!el) return;
      const sel = giocatori(), m = [];
      if (!sel.compagno) m.push("il compagno");
      if (!sel.a1 || !sel.a2) m.push(!sel.a1 && !sel.a2 ? "2 avversari" : "1 avversario");
      if (!sets.some((s) => s[0] || s[1])) m.push("il punteggio");
      else if (sets.some((s) => tbStorto(s))) m.push("un tie-break corretto");
      el.textContent = m.length ? "Mancano: " + m.join(", ") : "";
      el.hidden = !m.length;
      $("#salva").classList.toggle("incompleto", m.length > 0);
    }
    const giocatori = () => {
      const m = mioPosto(), comp = m === "A_sinistra" ? "A_destra" : "A_sinistra";
      return { compagno: posto[comp], a1: posto.B_destra, a2: posto.B_sinistra, lato: latoNome(m) };
    };
    // pronostico: probabilità dai livelli (Elo del doppio) e punti in palio per te
    function livDi(x) {
      if (x && x.id) { const g = noti.find((y) => y.id === x.id) || _iscrittiTrovati[x.id]; if (g) return { l: +(g.liv || g.livello || 1000), rd: +(g.rd || 280), calib: (g.partite_livello || 0) < 5, ospite: g.ospite, nome: g.nome }; }
      return { l: 1000, rd: 280, calib: true, ospite: true, nome: x ? x.nome : "?" };
    }
    function aggiornaPronostico() {
      const box = $("#pronostico"); if (!box) return;
      const sel = giocatori();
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
    disegnaCampo();
    vista.addEventListener("click", (e) => { const c = e.target.closest("[data-circolo]"); if (c) { $("#circolo").value = c.dataset.circolo; $("#circolo").dispatchEvent(new Event("change")); vibra(); } });
    // scelto un circolo: se il campo "Circolo" è vuoto lo riempio col suo nome
    const nomeDaCircolo = () => { const o = $("#giro") && $("#giro").selectedOptions[0]; if (o && o.dataset.tipo === "circolo" && !$("#circolo").value.trim()) $("#circolo").value = o.dataset.nome; };
    if ($("#giro")) { $("#giro").addEventListener("change", nomeDaCircolo); nomeDaCircolo(); }
    if ($("#giro")) $("#circolo").addEventListener("change", () => { const v = $("#circolo").value.trim().toLowerCase(), g = mieiCircoli.find((x) => x.nome.toLowerCase() === v); if (g) $("#giro").value = g.id; });
    $("#quando").onclick = (e) => {
      const b = e.target.closest("[data-q]"); if (!b) return;
      $$("#quando button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      const d = $("#data"); d.hidden = b.dataset.q !== "altro";
      if (b.dataset.q === "oggi") d.value = oggi(); else if (b.dataset.q === "ieri") d.value = ieri(); else d.focus();
    };

    // punteggio: colonne = set, righe = Noi / Loro; ▲ ▼, il numero si sceglie anche toccandolo, e i risultati più comuni con un tocco
    const tieBreak = (s) => (s[0] === 7 && s[1] === 6) || (s[0] === 6 && s[1] === 7);
    const setAttivo = () => { const i = sets.findIndex((s) => s[0] === 0 && s[1] === 0); return i >= 0 ? i : sets.length - 1; };
    function disegnaSet() {
      const opz = (v) => Array.from({ length: 8 }, (_, n) => `<option value="${n}"${n === v ? " selected" : ""}>${n}</option>`).join("");
      const cella = (i, k) => `<div class="cella${sets[i][k] > sets[i][1 - k] ? " alto" : ""}" data-i="${i}" data-k="${k}">
          <button type="button" data-d="1" aria-label="più">▲</button><select aria-label="${k ? "Loro" : "Noi"}, set ${i + 1}">${opz(sets[i][k])}</select><button type="button" data-d="-1" aria-label="meno">▼</button></div>`;
      const conTb = sets.some(tieBreak);
      $("#sets").innerHTML = `<div class="punti" style="--s:${sets.length}">
        <span></span>${sets.map((_, i) => `<span class="testa">${i + 1}° set</span>`).join("")}
        <span class="chi noi">Noi</span>${sets.map((_, i) => cella(i, 0)).join("")}
        <span class="chi">Loro</span>${sets.map((_, i) => cella(i, 1)).join("")}
      </div>
      ${conTb ? sets.map((s, i) => {
        if (!tieBreak(s)) return "";
        const noiV = s[0] === 7, perde = (x) => Array.from({ length: 6 }, (_, n) => n);
        const veloci = perde().map((n) => { const a = noiV ? 7 : n, b = noiV ? n : 7; return `<button type="button" data-tbv="${a}-${b}" aria-pressed="${s[2] === a && s[3] === b}">${a}-${b}</button>`; }).join("");
        return `<div class="tb-box" data-i="${i}"><div class="riga fra"><b>Tie-break del ${i + 1}° set</b><span class="nota">${noiV ? "l'avete vinto voi" : "l'hanno vinto loro"}</span></div>
          <div class="veloci tb-veloci">${veloci}</div>
          <div class="tb-altro"><span class="nota">Ai vantaggi:</span><label>Noi<input inputmode="numeric" maxlength="2" data-t="2" value="${s[2] ?? ""}" aria-label="tie-break, punti noi"></label><label>Loro<input inputmode="numeric" maxlength="2" data-t="3" value="${s[3] ?? ""}" aria-label="tie-break, punti loro"></label></div></div>`;
      }).join("") : ""}`;
      const i = setAttivo();
      const V = [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 5], [7, 6]];
      $("#veloci").innerHTML = `<p class="veloci-et">Tocco veloce · ${i + 1}° set</p><div class="veloci">${V.map(([a, b]) => `<button type="button" data-v="${a}-${b}">${a}-${b}</button>`).join("")}</div>
        <div class="veloci loro">${V.map(([a, b]) => `<button type="button" data-v="${b}-${a}">${b}-${a}</button>`).join("")}</div>`;
      aggiornaMancano();
    }
    // se cambia chi ha vinto il set, il tie-break segnato prima non vale più
    const cambia = (i, k, v) => { const prima = sets[i][0] > sets[i][1]; sets[i][k] = Math.max(0, Math.min(7, v)); if (!tieBreak(sets[i]) || (sets[i][0] > sets[i][1]) !== prima) sets[i].length = 2; disegnaSet(); };
    disegnaSet();
    $("#veloci").addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      const i = setAttivo(), [a, c] = b.dataset.v.split("-").map(Number);
      sets[i] = [a, c]; vibra();
      // dopo il secondo set: se è 1 pari serve il terzo, se no il terzo vuoto si toglie
      const fin = sets.filter((s) => s[0] || s[1]);
      if (fin.length === 2 && sets.length === 2) { const v = fin.filter((s) => s[0] > s[1]).length; if (v === 1) sets.push([0, 0]); }
      if (fin.length === 2 && sets.length === 3 && !sets[2][0] && !sets[2][1]) { const v = fin.filter((s) => s[0] > s[1]).length; if (v !== 1) sets.pop(); }
      disegnaSet();
    });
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
      const i = +t.closest(".tb-box").dataset.i, v = t.value.replace(/\D/g, "");
      sets[i][+t.dataset.t] = v === "" ? null : +v;
      $$(`.tb-box[data-i="${i}"] [data-tbv]`).forEach((b) => b.setAttribute("aria-pressed", b.dataset.tbv === `${sets[i][2]}-${sets[i][3]}`));
      const box = $(`.tb-box[data-i="${i}"]`), err = tbStorto(sets[i]);
      box.classList.toggle("errore", !!err);
      let m = $(".tb-errore", box); if (!m) { m = document.createElement("p"); m.className = "tb-errore"; m.setAttribute("role", "alert"); box.appendChild(m); }
      m.textContent = err || "";
      aggiornaMancano();
    });
    $("#sets").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tbv]"); if (!b) return;
      const i = +b.closest(".tb-box").dataset.i, [a, c] = b.dataset.tbv.split("-").map(Number);
      sets[i][2] = a; sets[i][3] = c; vibra(); disegnaSet();
    });
    $("#piu-set").onclick = () => { if (sets.length < 5) { sets.push([0, 0]); disegnaSet(); } };
    $("#meno-set").onclick = () => { if (sets.length > 1) { sets.pop(); disegnaSet(); } };

    $("#salva").onclick = async () => {
      const sel = giocatori();
      if (!sel.compagno || !sel.a1 || !sel.a2) { attivo = primoVuoto(); disegnaCampo(); $(".schiera").scrollIntoView({ behavior: "smooth" }); return avviso("Mancano dei giocatori: tocca i posti vuoti in campo", true); }
      // i set rimasti a 0-0 non contano: se sono tutti 0-0 il punteggio manca
      const giocati = sets.filter((s) => s[0] || s[1]);
      if (!giocati.length) { $("#sets").scrollIntoView({ behavior: "smooth", block: "center" }); return avviso("Manca il punteggio: segna almeno un set", true); }
      if (sets.some((s, i) => !s[0] && !s[1] && i < sets.length - 1 && sets.slice(i + 1).some((t) => t[0] || t[1]))) return avviso("C'è un set a 0-0 in mezzo: toglilo o completalo", true);
      const tbMale = giocati.findIndex((s) => tbStorto(s));
      if (tbMale >= 0) return avviso(`Il tie-break del ${tbMale + 1}° set non torna: si vince a 7 con 2 punti di scarto, e lo vince chi ha vinto il set`, true);
      const circolo = $("#circolo").value.trim();
      const p = {
        data: $("#data").value || oggi(), circolo, giro: $("#giro") ? $("#giro").value : "",
        compagno: sel.compagno.io ? null : sel.compagno, avversari: [sel.a1, sel.a2], lato_mio: sel.lato, lati_avversari: ["destra", "sinistra"],
        set: giocati.map((s) => (s.length > 2 && (s[2] != null || s[3] != null) ? [s[0], s[1], s[2], s[3]] : [s[0], s[1]])),
      };
      const b = $("#salva"); b.disabled = true;
      try {
        const cod = pm ? await rpc("modifica_partita", { p_codice: pm.codice, p }) : await rpc("crea_partita", { p });
        if (circolo) memo.set("circoli", JSON.stringify([circolo, ...recenti.filter((c) => c !== circolo)].slice(0, 6)));
        memo.set("appena", cod); vibra([10, 40, 18]);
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
        ${ospiti.map((x) => `<button class="btn vuoto" data-ospite="${x.id}">Sono ${esc(x.nome)}</button>`).join("")}</div>`;
    }
    vista.innerHTML = `
      ${appena ? `<p class="salvata">${ic("check")} Partita salvata</p>` : ""}
      <div class="riga fra"><h1 class="titolo-data">${dataIt(p.data, true)}</h1>${stato(p.stato)}</div>
      ${p.circolo ? `<p class="nota">${esc(p.circolo)}${p.giro ? " · giro " + esc(p.giro.nome) : ""}</p>` : ""}
      ${p.vincitore ? "" : `<span class="pari-msg">Pareggio</span>`}
      ${campoHTML(p, true)}
      ${tabellone(p, !!(IO && IO.profilo), !!(IO && IO.profilo && (io || p.giro)))}
      <div id="liv-partita"></div>
      ${pronosticoHTML(p)}
      <div id="migliore"></div>
      <div id="stato-pagelle"></div>
      <div id="voti-partita"></div>
      <p class="nota">${confermati.length ? "Confermata da: " + confermati.map(esc).join(", ") : ""}${p.stato === "scaduta" ? " · Nessuno l'ha confermata in 48 ore: conta lo stesso." : ""}</p>
      ${azioni}
      ${io && IO && IO.profilo && !aperta ? `<a class="btn vuoto" href="#/rivincita/${cod}">${ic("rotate")} Rivincita: stessi 4 giocatori</a>` : ""}
      ${["confermata", "scaduta"].includes(p.stato) ? `<label class="foto-partita${FOTO_PARTITA[p.codice] ? " ok" : ""}"><input type="file" accept="image/*" id="foto-partita" hidden><span class="fp-ico">${ic("camera")}</span><span><b>${FOTO_PARTITA[p.codice] ? "Foto della partita aggiunta" : "Aggiungi la foto della partita"}</b><small>Il selfie in campo diventa la foto dell'immagine da condividere</small></span></label>` : ""}
      ${appena ? `<div class="scheda"><p><b>Ora mandala agli altri:</b> basta che un avversario la confermi.</p>${tastiCondividi(testoP, linkPartita(cod), true, "Manda agli altri", giocaQui ? cod : "")}</div>` : tastiCondividi(testoP, linkPartita(cod), true, "Condividi la partita", giocaQui ? cod : "")}
      ${p.creata_da_me && aperta ? `<div class="scheda"><p><b>L'hai segnata tu</b> e non è ancora confermata: puoi correggerla o cancellarla. Dopo la conferma non si potrà più.</p>
        <a class="btn vuoto" href="#/modifica/${cod}" style="margin-bottom:10px">${ic("pencil")} Modifica partita</a><button class="btn rosso" id="elimina">Elimina partita</button></div>` : ""}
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
    const no = $("#no"); if (no) no.onclick = async () => {
      const nota = await chiedi({ titolo: "Cosa c'è di sbagliato?", testo: "Lo leggerà chi ha segnato la partita: la correggerà e ve la rimanderà da confermare.", campo: "Es. il secondo set era 6-3", ok: "Segnala l'errore" });
      if (nota !== null) conferma("contesta", nota);
    };
    $$("[data-ospite]").forEach((b) => (b.onclick = () => conferma("conferma", null, b.dataset.ospite)));
    $$("[data-invita-ospite]").forEach((b) => (b.onclick = () => invitaOspite(p.posti.find((x) => x.id === b.dataset.invitaOspite))));
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiCard(p, b.dataset.social, b.dataset.xp)));
    const fp = $("#foto-partita");
    if (fp) fp.onchange = () => {
      const f = fp.files && fp.files[0]; if (!f) return;
      const im = new Image();
      im.onload = () => { FOTO_PARTITA[p.codice] = im; const l = fp.closest(".foto-partita"); l.classList.add("ok"); $("b", l).textContent = "Foto della partita aggiunta"; avviso("Foto aggiunta: ora condividi la partita"); };
      im.onerror = () => avviso("Non riesco ad aprire questa foto", true);
      im.src = URL.createObjectURL(f);
    };
    // di quanto si è mosso il livello di ognuno (storico_livello è leggibile per i giocatori visibili)
    if (IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato)) {
      sb.from("storico_livello").select("giocatore_id,prima,dopo,partite!inner(codice)").eq("partite.codice", cod).then(({ data }) => {
        if (!data || !data.length) return;
        data.forEach((r) => {
          const d = Math.round(r.dopo) - Math.round(r.prima), el = $(`.campo-mini .pos[data-g="${r.giocatore_id}"]`);
          if (el) el.insertAdjacentHTML("beforeend", `<i class="delta ${d >= 0 ? "su" : "giu"}">${d >= 0 ? "+" : "−"}${Math.abs(d)}</i>`);
        });
        const mio = io && data.find((r) => r.giocatore_id === io.id), box = $("#liv-partita");
        if (!mio || !box) return;
        const a = Math.round(mio.prima), b = Math.round(mio.dopo), d = b - a;
        p.livMio = { id: io.id, a, b };
        box.innerHTML = `<div class="liv-cambio ${d >= 0 ? "su" : "giu"}"><span>Il tuo livello</span><div><b class="da">${a}</b>${ic("arrow")}<b class="a" data-da="${a}" data-a="${b}">${a}</b><em>${d >= 0 ? "+" : "−"}${Math.abs(d)}</em></div></div>`;
        const el = $(".liv-cambio .a", box), t0 = performance.now(), dur = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;
        const passo = (t) => { const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(a + (b - a) * e); if (k < 1) requestAnimationFrame(passo); };
        requestAnimationFrame(passo);
      });
    }
    // il migliore in campo, quando le pagelle sono chiuse
    if (IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato)) {
      rpc("migliore_partita", { p_codice: cod }).then((mv) => {
        const box = $("#migliore"); if (!box || !mv || !mv.id) return;
        p.migliore = mv;
        const tu = io && mv.id === io.id;
        box.innerHTML = `<div class="migliore${tu ? " tu" : ""}">${avatar(mv.nome, mv.foto)}<div><small>${ic("crown")} Migliore in campo</small><b>${tu ? "Sei tu!" : esc(mv.nome)}</b></div><em>${mv.voti} voti</em></div>`;
        const el = $(`.campo-mini .pos[data-g="${mv.id}"]`); if (el) el.classList.add("mvp");
      }).catch(() => {});
    }
    // pagelle: a che punto sono gli altri (solo per chi ha giocato, partita chiusa da meno di 3 giorni)
    if (io && IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato) && (Date.now() - new Date(p.data + "T12:00:00")) / 864e5 <= 3) {
      rpc("stato_pagelle", { p_codice: cod }).then((sp) => {
        const box = $("#stato-pagelle"); if (!box || !sp || !sp.totali) return;
        box.innerHTML = `<div class="scheda"><div class="riga fra"><h2>Pagelle</h2><b>${sp.fatte} su ${sp.totali}</b></div>
          <p class="nota">${sp.fatte >= sp.totali ? "Hanno votato tutti: le skill sono aggiornate." : "Voti anonimi dati dai giocatori iscritti di questa partita."}${sp.mie_mancanti ? "" : " Le tue le hai già date."}</p>
          ${sp.mie_mancanti ? `<a class="btn" href="#/pagelle">Dai le tue pagelle (${sp.mie_mancanti})</a>` : ""}</div>`;
      }).catch(() => {});
    }
    // i voti che ho ricevuto in questa partita: medie anonime, solo a pagelle chiuse e con almeno 2 votanti (regole nel database)
    if (io && IO && IO.profilo && ["confermata", "scaduta"].includes(p.stato)) {
      rpc("voti_partita", { p_codice: cod }).then((v) => {
        const box = $("#voti-partita"); if (!box || !v) return;
        const testa = `<div class="riga fra"><h2>Come ti hanno visto</h2>${v.votanti >= 2 ? `<b>da ${v.votanti} giocatori</b>` : ""}</div>`;
        if (!v.chiuse) { box.innerHTML = `<div class="scheda">${testa}<p class="nota">I voti che hai ricevuto in questa partita compaiono qui quando hanno votato tutti, o dopo 3 giorni. Così nessuno può capire chi li ha dati.</p></div>`; return; }
        if (v.votanti < 2) { box.innerHTML = `<div class="scheda">${testa}<p class="nota">${v.votanti ? "Troppo pochi voti per mostrarli senza svelare chi li ha dati: servono almeno 2 giocatori." : "In questa partita nessuno ti ha dato la pagella."}</p></div>`; return; }
        const righe = SKILL.filter(([k]) => v.skill && v.skill[k]).map(([k, t]) => {
          const x = v.skill[k], d = x.gen == null ? null : x.m - x.gen;
          const segno = d == null ? "" : d >= 0.5 ? `<i class="vp-su" title="sopra la tua media (${String(x.gen).replace(".", ",")})">▲</i>` : d <= -0.5 ? `<i class="vp-giu" title="sotto la tua media (${String(x.gen).replace(".", ",")})">▼</i>` : `<i class="vp-pari" title="in linea con la tua media">=</i>`;
          return `<div class="vp-riga"><span>${t}</span><div class="vp-barra"><b style="width:${(x.m / 5) * 100}%"></b></div><strong>${String(x.m).replace(".", ",")}</strong>${segno}</div>`;
        }).join("");
        const giu = v.giudizio ? `<div class="vp-giudizio"><span>Giudizio medio</span><b>${giudizioNome(v.giudizio)}</b><small>${String(v.giudizio).replace(".", ",")} su 4</small></div>` : "";
        box.innerHTML = `<div class="scheda">${testa}${giu}${righe || (giu ? "" : `<p class="nota">Nessuna skill ha ricevuto almeno 2 voti.</p>`)}
          <p class="nota">Medie da 1 a 5 delle pagelle anonime di questa partita: nessuno vede chi le ha date.${righe.includes("vp-su") || righe.includes("vp-giu") || righe.includes("vp-pari") ? " ▲▼ rispetto alla tua media nelle altre partite." : ""}</p></div>`;
      }).catch(() => {});
    }
    const el = $("#elimina"); if (el) el.onclick = async () => {
      if (!(await chiedi({ titolo: "Eliminare la partita?", testo: "Sparisce per tutti e quattro i giocatori. Non si può annullare.", ok: "Elimina", pericolo: true }))) return;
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
    if (!APRI_APP[social] || IN_APP || NATIVA) return false;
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
  const FOTO_PARTITA = {}; // codice -> Image scelta sul telefono (non si carica da nessuna parte)
  async function condividiCard(p, social, xpCod) {
    await window.caricaFontCard();
    const img = (src, cross) => new Promise((r) => { if (!src) return r(null); const im = new Image(); if (cross) im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    const logo = await img("img/icona-192.png");
    let logoC = null;
    if (p.giro && p.giro.id) { try { const m = await rpc("circolo_marchio", { p_giro: p.giro.id }); if (m && m.logo) logoC = await img(m.logo, true); } catch (e) {} }
    const foto = {}; await Promise.all(p.posti.map(async (x) => { foto[x.id] = await img(x.foto, true); }));
    const pr = p.pronostico, pv = pr && pr.colpaccio ? (p.vincitore === "A" ? pr.a : pr.b) : null;
    const cv = window.disegnaCard(p, { logo, logoC, foto, colpaccio: pv, liv: p.livMio, gruppo: FOTO_PARTITA[p.codice] });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "tabellino-" + p.codice + ".png", { type: "image/png" });
    if (await versoSocial(blob, file, social, () => xpCondivisione(xpCod, social))) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: "Su Tabellino: " + linkPartita(p.codice) }); await xpCondivisione(xpCod, social); setTimeout(() => invitoSegui("Condivisa! Vuoi più consigli per vincere?"), 1500); return; } catch (e) { if (e.name === "AbortError") return; }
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
  function cartaHTML(a, soloCarta) {
    const g = a.giocatore, calib = g.partite_livello < 5, T = window.temaCarta(OVR(g.livello), a.speciale, calib);
    const stile = `--c1:${T.c[0]};--c2:${T.c[1]};--c3:${T.c[2]};--cb:${T.bordo};--ct:${T.testo};--ca:${T.acc};--cs:${T.sotto};--cl:${T.luce}`;
    const ruolo = { destra: ["DX", "gioca a destra"], sinistra: ["SX", "gioca a sinistra"], entrambi: ["DX/SX", "destra e sinistra"] }[g.lato];
    const chiara = T.chiave === "argento" || T.chiave === "oro";
    return `<div class="carta-ombra cv${T.speciale ? " speciale" : ""}${chiara ? " cv-chiara" : ""}" style="${stile}"><div class="carta-scudo"><div class="carta carta-${T.chiave}">
      ${g.foto ? `<div class="cv-foto" style="background-image:url('${esc(g.foto)}')" role="img" aria-label="${esc(g.nome)}"></div>` : `<div class="cv-ini" aria-hidden="true">${esc(iniziali(g.nome))}</div>`}
      <div class="cv-sx"><b>${Math.round(g.livello)}</b><span>${calib ? "livello<br>provvisorio" : "livello"}</span><i></i>
        ${ruolo ? `<em>${ruolo[0]}</em><small>${ruolo[1]}</small>` : ""}</div>
      <div class="cv-nome">${esc(g.nome)}</div>
      <div class="carta-liv">${calib ? `${livelloNome(g.livello)} · ${g.partite_livello} partite su 5` : `${livelloNome(g.livello)}${g.rd ? ` · ±${incertezza(g.rd)}` : ""}`}</div>
      ${T.speciale && T.motivo ? `<div class="carta-motivo">${esc(T.motivo)}</div>` : ""}
      <div class="cv-rar">◆ ${T.nome} ◆</div>
    </div></div></div>${soloCarta ? "" : `
    <p class="nota carta-spiega">Il livello dice quanto sei forte: sale e scende con i risultati, pesando la forza di compagni e avversari. ${T.speciale ? "Carta speciale: dura finché ne hai i requisiti." : calib ? `Il colore della carta si scopre dopo 5 partite: ${5 - g.partite_livello === 1 ? "manca 1 partita" : `mancano ${5 - g.partite_livello} partite`}.` : "Bronzo sotto 1033, argento da 1033, oro da 1168."}</p>`}`;
  }
  // la carta si inclina seguendo il dito (o il telefono): il riflesso si muove come su una figurina olografica
  function attivaTilt(el) {
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const muovi = (x, y) => { el.style.setProperty("--tx", x.toFixed(3)); el.style.setProperty("--ty", y.toFixed(3)); };
    el.addEventListener("pointermove", (e) => { const r = el.getBoundingClientRect(); muovi(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); });
    el.addEventListener("pointerleave", () => muovi(0, 0));
    const ori = (e) => {
      if (!document.body.contains(el)) return removeEventListener("deviceorientation", ori);
      if (e.gamma == null) return;
      muovi(Math.max(-1, Math.min(1, e.gamma / 25)), Math.max(-1, Math.min(1, (e.beta - 45) / 25)));
    };
    const DO = window.DeviceOrientationEvent;
    if (DO && typeof DO.requestPermission === "function") el.addEventListener("click", () => DO.requestPermission().then((r) => r === "granted" && addEventListener("deviceorientation", ori)).catch(() => {}), { once: true });
    else if (DO) addEventListener("deviceorientation", ori);
  }
  // carta nuova (es. da argento a oro): si gira e si può condividere subito
  function rivelaCarta(a, T) {
    const f = document.createElement("div"); f.className = "rivela"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true");
    f.style.setProperty("--cb", T.bordo);
    f.innerHTML = `<div class="rivela-box"><p class="rivela-tag">Carta nuova</p><h2>${T.speciale ? "Carta " + esc(T.nome.toLowerCase()) : { oro: "Sei passato all'oro", argento: "Sei passato all'argento", bronzo: "La tua carta è di bronzo" }[T.chiave] || "Carta nuova"}!</h2>
      <div class="rivela-giro">${cartaHTML(a, true)}</div>
      <button class="btn" type="button" id="rv-cond">Condividi la tua nuova carta</button><button class="btn vuoto" type="button" id="rv-x">Chiudi</button></div>`;
    document.body.appendChild(f); document.body.classList.add("foglio-aperto"); vibra([30, 60, 30]);
    attivaTilt($(".carta-ombra", f));
    const chiudi = () => { f.remove(); document.body.classList.remove("foglio-aperto"); };
    $("#rv-x", f).onclick = chiudi;
    f.addEventListener("click", (e) => { if (e.target === f) chiudi(); });
    $("#rv-cond", f).onclick = () => condividiCarta(a);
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
  function radar(voci) {
    const A = voci, S = 340, c = S / 2, R = 108, val = (i) => voci[i].v;
    const pt = (i, r) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / A.length; return [c + Math.cos(ang) * r, c + Math.sin(ang) * r]; };
    const poli = (f) => A.map((_, i) => pt(i, f(i)).map(f1).join(",")).join(" ");
    return `<svg class="g-radar" viewBox="0 0 ${S} ${S}" role="img" aria-label="Stile di gioco">
      ${[0.25, 0.5, 0.75, 1].map((t) => `<polygon points="${poli(() => R * t)}" class="griglia"/>`).join("")}
      ${A.map((_, i) => `<line x1="${c}" y1="${c}" x2="${f1(pt(i, R)[0])}" y2="${f1(pt(i, R)[1])}" class="griglia"/>`).join("")}
      <polygon points="${poli((i) => (R * Math.max(0, val(i) - 30)) / 69)}" class="area"/>${A.map((_, i) => { const q = pt(i, (R * Math.max(0, val(i) - 30)) / 69); return `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="4" class="punto"/>`; }).join("")}
      ${A.map(({ et, v, stima }, i) => { const [x, y] = pt(i, R + 30); return `<text x="${f1(x)}" y="${f1(y - 8)}" text-anchor="middle">${et[0] + et.slice(1).toLowerCase()}${stima ? "*" : ""}</text><text class="v" x="${f1(x)}" y="${f1(y + 12)}" text-anchor="middle">${v}</text>`; }).join("")}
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
    const [s, a, bdg, obp, sk, mvp] = await Promise.all([rpc("statistiche", { p_giocatore: id }), rpc("analisi", { p_giocatore: id }), rpc("badge_di", { p_giocatore: id }).catch(() => []), id ? null : rpc("obiettivi").catch(() => null), rpc("skill_di", { p_giocatore: id }).catch(() => null), rpc("volte_migliore", { p_giocatore: id || null }).catch(() => 0)]);
    a.skill = sk; a.mvp = mvp || 0; a.stat = { partite: s.partite, vinte: s.vinte };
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
      ${!mio && gi.ospite ? `<a class="wr-invito" href="#" id="invita-ospite"><span>${ic("chat")}</span><div><b>Invita ${esc(gi.nome)} su WhatsApp</b><small>Non è ancora iscritto: col link si iscrive e queste partite passano sul suo profilo</small></div><i>${ic("arrow")}</i></a>` : ""}
      ${mio ? "" : `<a class="btn" href="#/nuova/con/${gi.id}">${ic("plus")} Segna una partita con ${esc(gi.nome.split(/\s+/)[0])}</a>`}
      ${mio || gi.ospite || !IO.giocatore ? "" : `<a class="wr-invito sfida-carte" href="#" id="sfida-carte"><span>${ic("zap")}</span><div><b>Sfida a colpi di carte</b><small>La tua carta contro quella di ${esc(gi.nome.split(/\s+/)[0])}, con il testa a testa: da mandare nel gruppo</small></div><i>${ic("arrow")}</i></a>`}
      ${mio ? "" : `<a class="wr-invito" href="#/h2h/${gi.id}"><span>${ic("swords")}</span><div><b>Testa a testa</b><small>Tutte le partite tra te e ${esc(gi.nome)}: contro e insieme</small></div><i>${ic("arrow")}</i></a>`}
      ${(() => { const voci = window.vociCarta(a), top = voci.reduce((m, x) => (x.v > m.v ? x : m)), stime = voci.some((x) => x.stima);
        return `<section class="scheda stile"><div class="riga fra"><h2>${mio ? "Il tuo stile di gioco" : "Il suo stile di gioco"}</h2><span class="stile-forte">Punto forte: <b>${top.et[0] + top.et.slice(1).toLowerCase()}</b></span></div>${radar(voci)}
        <p class="stile-fonte">${a.skill ? `Dalle pagelle anonime di chi ha giocato con ${mio ? "te" : esc(gi.nome)}.${stime ? " * = stima dal questionario, finché non arrivano abbastanza voti." : ""}` : "Dai risultati delle partite: quando arrivano le pagelle degli altri giocatori, qui compaiono le skill."}</p></section>`; })()}
      <div class="segmenti" role="tablist">
        <button type="button" role="tab" data-tab="numeri" aria-selected="true">Numeri</button><button type="button" role="tab" data-tab="andamento" aria-selected="false">Andamento</button><button type="button" role="tab" data-tab="traguardi" aria-selected="false">Traguardi</button>
      </div>
      <div class="pannello" data-pannello="numeri">
      ${a.skill ? `<div class="scheda"><h2>In partita</h2><p class="nota">Calcolati dai risultati, non dai voti.</p><div class="in-partita">${window.disegnaCarta.ATTR.map(([k, et]) => `<div><span>${et[0] + et.slice(1).toLowerCase()}</span><div class="barra"><i style="width:${Math.max(4, Math.round(((a.attributi[k] - 30) / 69) * 100))}%"></i></div><b>${a.attributi[k]}</b></div>`).join("")}</div></div>` : ""}
      <div class="numeri">
        <div><b>${s.partite}</b><span>Partite</span></div><div><b>${s.vinte}</b><span>Vinte</span></div><div><b>${s.partite >= 5 ? pct(s.vinte, s.partite) + "%" : "—"}</b><span>Vittorie</span></div>
        <div><b>${s.set_vinti}-${s.set_persi}</b><span>Set</span></div><div><b>${s.game_vinti}-${s.game_persi}</b><span>Game</span></div><div><b>${s.partite ? s.serie.n : 0}</b><span>${{ vittorie: "Vittorie di fila", pareggi: "Pareggi di fila" }[s.serie.tipo] || "Sconfitte di fila"}</span></div>
      </div>
      ${s.partite < 5 ? `<div class="scheda bloccate">${ic("lock")}<div><b>Statistiche avanzate</b><p class="nota">${mio ? "Ti mancano" : "Gli mancano"} <b>${5 - s.partite} ${5 - s.partite === 1 ? "partita" : "partite"}</b> per sbloccarle: destra o sinistra, terzi set, compagno migliore e bestia nera. Con meno partite le percentuali non dicono niente.</p></div></div>` : `<div class="numeri">
        <div><b>${ds ? pct(ds.v, ds.n) + "%" : "—"}</b><span>A destra</span></div><div><b>${sn ? pct(sn.v, sn.n) + "%" : "—"}</b><span>A sinistra</span></div>
        <div><b>${s.terzi_set.giocati ? `${s.terzi_set.vinti}/${s.terzi_set.giocati}` : "—"}</b><span>Terzi set</span></div>
      </div>
      ${a.mvp ? `<div class="migliore-volte">${ic("crown")}<span><b>${a.mvp} ${a.mvp === 1 ? "volta" : "volte"}</b> migliore in campo</span></div>` : ""}
      <div class="scheda">
        ${persona("Compagno migliore", s.compagno_migliore, (x) => `${x.v} vinte su ${x.n}`)}
        ${persona("Bestia nera", s.bestia_nera, (x) => `${x.n - x.v} perse su ${x.n}`)}
        ${persona("Vittima preferita", s.vittima, (x) => `${x.v} vinte su ${x.n}`)}
      </div>
      `}
      ${s.pareggi ? `<p class="nota">Pareggi: ${s.pareggi}.</p>` : ""}
      ${s.rimonte ? `<p class="nota">Rimonte: ${s.rimonte} ${s.rimonte === 1 ? "partita vinta" : "partite vinte"} dopo aver perso il primo set.</p>` : ""}
      <h2>Ultime partite</h2>
      <div class="lista">${s.ultime.length ? s.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><div><b>${dataIt(u.data, true)}</b>${u.stato !== "confermata" ? stato(u.stato) : ""}</div><span class="esito ${(u.esito || (u.vinta ? "V" : "P")).toLowerCase()}">${u.esito === "N" ? "=" : u.esito || (u.vinta ? "V" : "P")}</span></a>`).join("") : `<p class="vuoto-msg">Ancora nessuna partita.</p>`}</div>
      ${mio ? consigli.map((c) => `<div class="scheda consiglio"><p>${c}</p></div>`).join("") : ""}
      </div>
      <div class="pannello" data-pannello="andamento" hidden>
      ${mio ? `<div class="scheda" id="pagelle-partite"><h2>Le tue pagelle, partita per partita</h2><p class="nota">Carico…</p></div>` : ""}
      <div class="scheda"><h2>Forma</h2>${forma(a)}</div>
      <div class="scheda"><div class="riga fra"><h2>Livello</h2>${a.record ? `<span class="nota">record ${a.record}</span>` : ""}</div>${grafLivello(a)}
        <p class="nota legenda"><i class="f-V"></i> vinta <i class="f-P"></i> persa <i class="f-N"></i> pari</p></div>
      ${a.mesi.length ? `<div class="scheda"><h2>Vittorie mese per mese</h2>${mesi(a)}</div>` : ""}
      <div class="scheda"><h2>Quanto giochi</h2>${calendario(a)}</div>
      <div class="scheda"><h2>Con chi vinci</h2>${barre(a.compagni, true)}</div>
      <div class="scheda"><h2>Contro chi</h2>${barre(a.rivali, false)}<p class="nota">vinte-perse contro ogni avversario</p></div>
      </div>
      <div class="pannello" data-pannello="traguardi" hidden>
      ${mio && a.xp ? `<div class="scheda"><h2>Punti esperienza</h2><p class="nota">Gli XP premiano quanto usi Tabellino (partite, pagelle, inviti): non cambiano il livello.</p>${gradoHTML(a.xp)}</div>` : ""}
      ${traguardi(bdg, mio, obp && obp.traguardi)}
      ${mio ? `<a class="wr-invito" href="#/wrapped/${meseChiave(new Date())}"><span>${ic("gift")}</span><div><b>Il tuo mese su Tabellino</b><small>Il Wrapped di ${meseNome(meseChiave(new Date()))} e dei mesi passati</small></div><i>${ic("arrow")}</i></a>` : ""}
      </div>
      ${mio ? consiglioQIC(sk) : ""}
      ${!mio && IO && IO.profilo ? `<div class="riga-segnala">${tastoSegnala({ giocatore: gi.id })}${!gi.ospite ? `<button type="button" class="link-segnala" id="blocca">⊘ Blocca</button>` : ""}</div>` : ""}
      ${mio ? `<a class="btn vuoto" href="#/impostazioni">Impostazioni</a>` : ""}`;
    $$("[data-img]").forEach((b) => (b.onclick = () => condividiCarta(a, b.dataset.social)));
    attivaTilt($(".carta-ombra.cv"));
    const bl = $("#blocca");
    if (bl) bl.onclick = async () => {
      const nome = esc(gi.nome.split(/\s+/)[0]);
      if (!(await chiedi({ titolo: `Bloccare ${nome}?`, testo: `Sparisce dalla tua rubrica e dalla ricerca, e non potrà più trovarti, aggiungerti alla rubrica o metterti in una partita nuova. Non gli diciamo niente.<br>Le partite già giocate restano. Puoi sbloccarlo dalle Impostazioni.`, ok: "Blocca", pericolo: true }))) return;
      try { await rpc("blocca", { p_giocatore: gi.id }); avviso(`${gi.nome.split(/\s+/)[0]} è bloccato`); vai("#/amici"); } catch (er) { avviso(errore(er), true); }
    };
    const sf = $("#sfida-carte"); if (sf) sf.onclick = (e) => { e.preventDefault(); condividiSfida(a, gi.id); };
    if (mio) {
      const T = window.temaCarta(OVR(a.giocatore.livello), a.speciale, a.giocatore.partite_livello < 5), prima = memo.get("carta_tema");
      memo.set("carta_tema", T.chiave);
      if (prima && prima !== T.chiave && T.chiave !== "calib") rivelaCarta(a, T);
    }
    if (mio) rpc("mie_pagelle_partite").then((l) => {
      const box = $("#pagelle-partite"); if (!box) return;
      const ok = (l || []).filter((x) => x.chiuse && x.votanti >= 2 && x.skill && Object.keys(x.skill).length);
      const attesa = (l || []).filter((x) => !x.chiuse).length;
      const media = (x) => { const v = Object.values(x.skill).map((y) => y.m); return v.reduce((a, b) => a + b, 0) / v.length; };
      box.innerHTML = `<h2>Le tue pagelle, partita per partita</h2>
        <p class="nota">Medie anonime da 1 a 5 di chi ha giocato con te. Compaiono quando hanno votato tutti, o dopo 3 giorni, e solo se ti hanno votato almeno in 2.${attesa ? ` ${attesa === 1 ? "1 partita ha" : attesa + " partite hanno"} ancora le pagelle aperte.` : ""}</p>
        ${ok.length ? `<div class="pp-lista">${ok.map((x) => `<a class="pp" href="#/p/${x.codice}"><div class="riga fra"><b>${dataIt(x.data, true)}</b><span class="pp-media">${String(Math.round(media(x) * 10) / 10).replace(".", ",")}<small> media · ${x.votanti} voti</small></span></div>
          <div class="pp-skill">${SKILL.filter(([k]) => x.skill[k]).map(([k, t]) => { const y = x.skill[k], d = y.gen == null ? 0 : y.m - y.gen; return `<span class="${d >= 0.5 ? "su" : d <= -0.5 ? "giu" : ""}">${t} <b>${String(y.m).replace(".", ",")}</b></span>`; }).join("")}</div></a>`).join("")}</div>`
          : `<p class="vuoto-msg">Ancora nessuna partita con abbastanza voti.</p>`}`;
    }).catch(() => { const box = $("#pagelle-partite"); if (box) box.hidden = true; });
    $$(".segmenti button").forEach((b) => (b.onclick = () => {
      $$(".segmenti button").forEach((x) => x.setAttribute("aria-selected", x === b));
      $$(".pannello").forEach((x) => (x.hidden = x.dataset.pannello !== b.dataset.tab));
    }));
    const iv = $("#invita-ospite"); if (iv) iv.onclick = (e) => { e.preventDefault(); invitaOspite(gi); };
  }
  async function condividiCarta(a, social) {
    await window.caricaFontCard();
    const logo = await new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = "img/icona-192.png"; });
    const foto = a.giocatore.foto ? await new Promise((r) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = a.giocatore.foto; }) : null;
    const calib = a.giocatore.partite_livello < 5, lv = a.giocatore.livello;
    const fascia = calib ? `${livelloNome(lv)} · ${a.giocatore.partite_livello} partite su 5` : livelloNome(lv);
    const cv = window.disegnaCarta(a, { logo, foto, calib, fascia, tema: window.temaCarta(OVR(lv), a.speciale, calib) });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "carta-tabellino.png", { type: "image/png" });
    if (await versoSocial(blob, file, social)) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: "La mia carta Tabellino. E la tua quanto vale? " + C.APP_URL }); setTimeout(() => invitoSegui("Carta condivisa! Vuoi farla salire?"), 1500); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
    avviso("Carta salvata: pubblicala nelle storie!");
  }

  // sfida tra carte: la mia contro la sua, con il testa a testa
  async function condividiSfida(lui, idLui) {
    avviso("Preparo la sfida…");
    try {
      const [io, st, sk, mvp, h] = await Promise.all([rpc("analisi"), rpc("statistiche"), rpc("skill_di").catch(() => null), rpc("volte_migliore").catch(() => 0), rpc("testa_a_testa", { p_a: idLui }).catch(() => null)]);
      io.skill = sk; io.mvp = mvp || 0; io.stat = { partite: st.partite, vinte: st.vinte }; io.giocatore.foto = IO.giocatore.foto;
      await window.caricaFontCard();
      const img = (src, cross) => new Promise((r) => { if (!src) return r(null); const im = new Image(); if (cross) im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
      const [logo, fIo, fLui] = await Promise.all([img("img/icona-192.png"), img(io.giocatore.foto, true), img(lui.giocatore.foto, true)]);
      const tema = (x) => window.temaCarta(OVR(x.giocatore.livello), x.speciale, x.giocatore.partite_livello < 5);
      const cv = window.disegnaSfida(io, lui, h, { logo, fotoIo: fIo, fotoLui: fLui, temaIo: tema(io), temaLui: tema(lui) });
      const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
      const file = new File([blob], "sfida-tabellino.png", { type: "image/png" });
      const testo = `${io.giocatore.nome.split(/\s+/)[0]} contro ${lui.giocatore.nome.split(/\s+/)[0]}: chi ha la carta migliore? 👉 ${C.APP_URL}`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: testo }); return; } catch (e) { if (e.name === "AbortError") return; }
      }
      const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
      avviso("Sfida salvata: mandala nel gruppo!");
    } catch (er) { avviso(errore(er), true); }
  }

  // ---------- giri ----------
  async function vGiri() {
    const { data: giri, error } = await sb.from("giri").select("id,nome,codice").order("nome");
    if (error) throw error;
    vista.innerHTML = `
      <p class="contesto"><a href="#/amici">‹ Amici</a></p>
      <h1>I tuoi giri</h1>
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
    const { data: g, error } = await sb.from("giri").select("id,nome,codice,tipo").eq("id", id).maybeSingle();
    if (error) throw error;
    if (g && g.tipo === "circolo") return vCircolo(id);
    if (!g) { vista.innerHTML = `<p class="vuoto-msg">Giro non trovato.</p>`; return; }
    const per = periodoGiro[id] || meseChiave(new Date());
    const d = await rpc("giro_dettaglio", { p_giro: id, p_mese: pMese(per) });
    const msg = `Entra nel nostro giro di padel "${g.nome}" su Tabellino: segniamo le partite e vediamo chi va più forte 👉`;
    const cl = d.classifica;
    vista.innerHTML = `
      <p class="contesto"><a href="#/amici">‹ Amici</a></p>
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
      if (!(await chiedi({ titolo: "Uscire dal giro?", testo: `Non vedrai più la classifica e le partite di «${esc(g.nome)}». Potrai rientrare con un nuovo invito.`, ok: "Esci dal giro", pericolo: true }))) return;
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
      <p class="contesto"><a href="#/giro/${id}">‹ ${esc(g.nome)}</a></p>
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

  // ---------- circoli (pilota) ----------
  // Un circolo è un giro speciale: si entra dal QR in reception (#/c/slug/fonte), anche senza installare niente.
  const linkCircolo = (slug, fonte) => C.APP_URL + "?c=" + slug + (fonte ? "&f=" + fonte : "");
  const inizialiCircolo = (n) => iniziali(String(n || "").split(/\s+/).filter((w) => w.length > 3 || /^[A-Z0-9]/.test(w)).join(" ") || n);
  const logoCircolo = (c, cl) => (c.logo ? `<img class="c-logo ${cl || ""}" src="${esc(c.logo)}" alt="">` : `<span class="c-logo ${cl || ""}" aria-hidden="true">${esc(inizialiCircolo(c.nome))}</span>`);
  const REGOLE_PUNTI = `<details class="scheda regole-punti" open><summary><b>Come si fanno i punti</b>${ic("arrow")}</summary>
      <ul><li><b>3 punti</b> a vittoria, <b>2</b> a pareggio, <b>1</b> a sconfitta: chi gioca viene premiato, chi vince di più.</li>
      <li><b>+1 punto</b> se batti una coppia più forte della vostra (livello prima della partita).</li>
      <li>Contano solo le partite collegate al circolo e <b>confermate da un avversario</b>. Quelle chiuse da sole dopo 48 ore qui non valgono.</li>
      <li>Al massimo <b>2 partite al giorno</b> per giocatore.</li>
      <li>Contro la stessa coppia nello stesso mese: la 1ª partita vale tutto, la 2ª metà, dalla 3ª un quarto.</li></ul></details>`;

  async function vCircoloIngresso(slug, fonte) {
    const c = await rpc("vedi_circolo", { p_slug: slug });
    if (!c) { vista.innerHTML = `<p class="vuoto-msg">Circolo non trovato.</p><a class="btn vuoto" href="#/">Vai a Tabellino</a>`; return; }
    const entra = async () => {
      try {
        const id = await rpc("entra_circolo", { p_slug: slug, p_fonte: fonte || "link" });
        memo.set("entra_circolo", null); await carica(); memo.set("proponi_app", NATIVA ? null : "1");
        avviso(`Sei nella classifica di ${c.nome}!`); vai("#/circolo/" + id);
      } catch (er) { memo.set("entra_circolo", null); avviso(errore(er), true); }
    };
    // tornato dal login dopo aver già toccato "Entra": entra subito
    if (IO && IO.profilo && !c.dentro && memo.get("entra_circolo") === slug) return entra();
    vista.innerHTML = `
      <section class="c-ingresso">
        ${logoCircolo(c, "grande")}
        <p class="c-occhio">Classifica ufficiale del circolo</p>
        <h1>${esc(c.nome)}</h1>
        ${c.citta ? `<p class="sotto">${esc(c.citta)}</p>` : ""}
        ${c.descrizione ? `<p>${esc(c.descrizione)}</p>` : ""}
        ${c.membri ? `<p class="c-membri"><b>${c.membri}</b> ${c.membri === 1 ? "giocatore già in classifica" : "giocatori già in classifica"}</p>` : `<p class="c-membri">La classifica è appena partita: entra per primo</p>`}
      </section>
      ${c.dentro ? `<a class="btn" href="#/circolo/${c.id}">Vai alla classifica</a>`
        : `<div class="scheda c-patto"><p><b>Come funziona</b></p>
            <p>Segni le partite che giochi qui, un avversario le conferma e salgono i punti. Ogni mese una classifica nuova.</p>
            <p class="c-consenso">Entrando, il tuo <b>nome</b>, la tua <b>foto</b> e i <b>risultati delle partite del circolo</b> compaiono nella classifica pubblica del circolo, visibile agli altri iscritti, al gestore e sullo schermo del circolo. La tua email e il tuo telefono non li vede nessuno. Puoi uscire quando vuoi.</p></div>
          <button class="btn" id="entra-c">${IO && IO.profilo ? "Entra nella classifica" : "Entra nella classifica: bastano 30 secondi"}</button>
          ${IO ? "" : `<p class="nota centro">Ti chiediamo solo come ti chiami e come entrare (Google, Apple o email). Niente da installare.</p>`}`}
      <a class="btn vuoto" href="#/">${IO ? "Torna a Tabellino" : "Cos'è Tabellino?"}</a>`;
    if ($("#entra-c")) $("#entra-c").onclick = () => {
      if (!IO || !IO.profilo) { memo.set("entra_circolo", slug); memo.set("dopo", `#/c/${slug}${fonte ? "/" + fonte : ""}`); memo.set("benvenuto", "1"); return vai("#/"); }
      entra();
    };
  }

  const periodoCircolo = {};
  async function vCircolo(id) {
    const per = periodoCircolo[id] || meseChiave(new Date());
    const [d, x] = await Promise.all([rpc("circolo_dettaglio", { p_circolo: id, p_mese: pMese(per) }), rpc("circolo_extra", { p_circolo: id }).catch(() => null)]);
    const cl = d.classifica, mia = cl.findIndex((r) => r.id === d.mio), io = cl[mia];
    const proponi = memo.get("proponi_app") && !NATIVA && !INSTALLATA;
    const msg = `Entra nella classifica di ${d.nome} su Tabellino: segni le partite e scali la classifica del circolo 👉`;
    vista.innerHTML = `
      <p class="contesto"><a href="#/amici">‹ Amici</a></p>
      <section class="c-testa">${logoCircolo(d)}<div><p class="c-occhio">Circolo</p><h1>${esc(d.nome)}</h1><p class="nota">${d.citta ? esc(d.citta) + " · " : ""}${d.membri} ${d.membri === 1 ? "iscritto" : "iscritti"}</p></div></section>
      ${d.gestore ? `<a class="wr-invito" href="#/circolo/${id}/gestione"><span>${ic("chart")}</span><div><b>Pagina del gestore</b><small>Campi liberi, tornei, clienti, QR e schermo TV</small></div><i>${ic("arrow")}</i></a>` : ""}
      ${proponi ? `<div class="scheda chiara c-app"><p><b>Sei dentro!</b> Con l'app ti avvisiamo quando un avversario conferma e quando sali in classifica.</p>
        ${STORE_MIO ? btnStore("piccolo") : `<a class="btn piccolo" href="#/installa">Metti Tabellino sulla Home</a>`}
        <button type="button" class="btn vuoto piccolo" id="no-app">Più tardi</button></div>` : ""}
      ${io ? `<div class="scheda c-mia"><div><span class="c-pos">${mia + 1}°</span><span class="nota">su ${cl.length} ${etichettaPer(per)}</span></div><div><b>${fmtPunti(io.punti)}</b><span class="nota">punti</span></div>
        <button type="button" class="btn piccolo" id="c-carta">Condividi</button></div>`
        : `<div class="scheda"><p>Non sei ancora in classifica ${etichettaPer(per)}: segna una partita giocata qui e falla confermare da un avversario.</p><a class="btn" href="#/nuova">${ic("plus")} Segna una partita</a></div>`}
      ${extraCircoloHTML(id, x, d.gestore)}
      <div class="scheda">${sceltaPeriodo(per, d.mesi)}</div>
      <h2>Classifica ${etichettaPer(per)}</h2>
      <div class="lista classifica c-classifica">${cl.length ? cl.map((r, i) => `<a class="voce${r.id === d.mio ? " io" : ""}" href="#/profilo/${r.id}"><span class="c-n">${i + 1}</span>${avatar(r.nome, r.foto, "mini")}<span class="nome"><b>${esc(r.nome)}</b><small>${r.partite} ${r.partite === 1 ? "partita" : "partite"} · ${r.vinte} ${r.vinte === 1 ? "vinta" : "vinte"}${r.bonus ? ` · ${r.bonus} ${r.bonus === 1 ? "impresa" : "imprese"}` : ""}</small></span><span class="c-punti">${fmtPunti(r.punti)}<small>pt</small></span></a>`).join("") : `<p class="vuoto-msg">Nessuna partita confermata ${etichettaPer(per)}.</p>`}</div>
      ${REGOLE_PUNTI}
      ${d.ultime.length ? `<h2>Ultime partite del circolo</h2><div class="lista">${d.ultime.map((u) => `<a class="voce" href="#/p/${u.codice}"><div><b>${esc(u.a)} vs ${esc(u.b)}</b><small>${dataIt(u.data)} · ${punti(u.set)}</small></div><span>›</span></a>`).join("")}</div>` : ""}
      ${tastiCondividi(msg, linkCircolo(d.slug, "invito"), false, "Invita al circolo")}
      ${avvisiCircoloHTML(x, d.gestore)}
      ${d.gestore && !cl.some((r) => r.id === d.mio) ? "" : `<button class="btn rosso" id="esci-c">Esci dal circolo</button>`}`;
    $("#periodo").onchange = (e) => { periodoCircolo[id] = e.target.value; mostra(); };
    if ($("#c-avvisi")) $("#c-avvisi").onchange = async (e) => {
      try { await rpc("circolo_silenzia", { p_circolo: id, p_muto: !e.target.checked }); avviso(e.target.checked ? "Avvisi del circolo attivi" : "Avvisi del circolo spenti: resti in classifica"); }
      catch (er) { e.target.checked = !e.target.checked; avviso(errore(er), true); }
    };
    if ($("#no-app")) $("#no-app").onclick = () => { memo.set("proponi_app", null); $(".c-app").remove(); };
    if ($("#c-carta")) $("#c-carta").onclick = () => condividiClassifica(d, per).catch((er) => avviso(errore(er), true));
    if ($("#esci-c")) $("#esci-c").onclick = async () => {
      if (!(await chiedi({ titolo: "Uscire dal circolo?", testo: `Sparisci dalla classifica di «${esc(d.nome)}». Le partite restano nel tuo profilo e potrai rientrare dal QR.`, ok: "Esci dal circolo", pericolo: true }))) return;
      try { await rpc("esci_circolo", { p_circolo: id }); await carica(); vai("#/amici"); } catch (er) { avviso(errore(er), true); }
    };
  }
  const fmtPunti = (p) => String(+(+p).toFixed(2)).replace(".", ",");

  async function condividiClassifica(d, per) {
    avviso("Preparo l'immagine…");
    await window.caricaFontCard();
    const img = (src, cross) => new Promise((r) => { if (!src) return r(null); const im = new Image(); if (cross) im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    const [logo, logoC] = await Promise.all([img("img/icona-192.png"), img(d.logo, true)]);
    const cv = window.disegnaClassifica(d, { logo, logoC, mio: d.mio, periodo: per === "sempre" ? "DI SEMPRE" : (meseNome(per) + " " + per.slice(0, 4)).toUpperCase() });
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const file = new File([blob], "classifica-" + d.slug + ".png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: `La classifica di ${d.nome} su Tabellino 👉 ${linkCircolo(d.slug, "storia")}` }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = file.name; l.click();
    avviso("Immagine salvata: pubblicala nelle storie!");
  }

  // QR: libreria qrcode-generator caricata solo quando serve
  let _qrLib;
  const caricaQR = () => _qrLib || (_qrLib = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"; s.onload = () => ok(window.qrcode); s.onerror = ko; document.head.appendChild(s); }));
  async function disegnaQR(testo, lato) {
    const qrcode = await caricaQR(), q = qrcode(0, "M"); q.addData(testo); q.make();
    const n = q.getModuleCount(), m = 4, px = Math.floor(lato / (n + 2 * m)), cv = document.createElement("canvas");
    cv.width = cv.height = px * (n + 2 * m); const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#0A1F63";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m) * px, (r + m) * px, px, px);
    return cv;
  }
  // cartello da stampare per la reception: logo, titolo, QR grande
  async function cartelloQR(d, fonte) {
    await window.caricaFontCard();
    const qr = await disegnaQR(linkCircolo(d.slug, fonte), 1100);
    const img = (src) => new Promise((r) => { if (!src) return r(null); const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    return window.disegnaCartello(d, qr, { logoC: await img(d.logo), logo: await img("img/icona-192.png") });
  }
  const scaricaFile = async (blob, nome) => {
    if (NATIVA) { try { await navigator.share({ files: [new File([blob], nome, { type: blob.type })] }); } catch (e) {} return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  };
  const csv = (righe) => "\ufeff" + righe.map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");

  // amministratori: crea un circolo in 2 minuti (nome, logo, gestore) e prendi subito link e QR
  const slugDa = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  async function caricaLogo(file, slug) {
    const im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
    const L = 400, cv = document.createElement("canvas"); cv.width = cv.height = L; const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, L, L);
    const k = Math.min(L / im.width, L / im.height) * 0.92, w = im.width * k, h = im.height * k; g.drawImage(im, (L - w) / 2, (L - h) / 2, w, h);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
    const percorso = `${IO.user.id}/circolo-${slug}-${Date.now()}.jpg`;
    const { error } = await sb.storage.from("foto").upload(percorso, blob, { contentType: "image/jpeg", upsert: true });
    if (error) throw error;
    return sb.storage.from("foto").getPublicUrl(percorso).data.publicUrl;
  }
  async function vCircoliAdmin() {
    const lista = await rpc("admin_circoli");
    vista.innerHTML = `<p class="occhiello">Solo per te</p><h1>Circoli</h1>
      <form class="scheda" id="nuovo-c"><h2>Nuovo circolo</h2>
        <label class="campo">Nome<input name="nome" required maxlength="50" placeholder="Es. Padel Club Bari"></label>
        <label class="campo">Indirizzo<input name="slug" required maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="padel-club-bari"><small class="nota" id="anteprima-link"></small></label>
        <label class="campo">Città<input name="citta" maxlength="60" placeholder="Bari"></label>
        <label class="campo">Descrizione (facoltativa)<textarea name="descrizione" maxlength="300" rows="2" placeholder="Una riga sul circolo"></textarea></label>
        <label class="campo">Logo (facoltativo)<input name="logo" type="file" accept="image/*"></label>
        <label class="campo">Email del gestore (facoltativa: deve avere già un account Tabellino)<input name="email" type="email" maxlength="120"></label>
        <button class="btn">Crea il circolo</button></form>
      <h2>I circoli</h2>
      <div class="lista">${lista.map((c) => `<div class="voce c-admin"><span class="nome">${logoCircolo(c, "mini")}<span><b>${esc(c.nome)}</b><small>${esc(c.citta || "")} · ${c.membri} iscritti · gestore: ${c.gestori.length ? c.gestori.map(esc).join(", ") : "nessuno"}</small></span></span>
        <span class="riga"><a class="btn vuoto piccolo" href="#/circolo/${c.id}">Classifica</a><a class="btn piccolo" href="#/circolo/${c.id}/gestione">Gestore</a></span></div>`).join("") || `<p class="vuoto-msg">Nessun circolo ancora.</p>`}</div>`;
    const f = $("#nuovo-c"); let toccato = false;
    f.slug.oninput = () => { toccato = true; $("#anteprima-link").textContent = linkCircolo(f.slug.value || "…"); };
    f.nome.oninput = () => { if (!toccato) { f.slug.value = slugDa(f.nome.value); $("#anteprima-link").textContent = linkCircolo(f.slug.value || "…"); } };
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = $("button", f); b.disabled = true;
      try {
        const slug = slugDa(f.slug.value);
        const logo = f.logo.files[0] ? await caricaLogo(f.logo.files[0], slug) : null;
        const r = await rpc("admin_crea_circolo", { p_nome: f.nome.value.trim(), p_slug: slug, p_citta: f.citta.value.trim(), p_descrizione: f.descrizione.value.trim(), p_logo: logo });
        if (f.email.value.trim()) { try { const n = await rpc("admin_gestore_circolo", { p_circolo: r.id, p_email: f.email.value.trim() }); avviso(`Circolo creato, gestore: ${n}`); } catch (er) { avviso("Circolo creato, ma il gestore no: " + errore(er), true); } }
        else avviso("Circolo creato");
        vai(`#/circolo/${r.id}/gestione`);
      } catch (er) { avviso(errore(er), true); b.disabled = false; }
    };
  }

  // =====================================================================================
  // ---------- CIRCOLI PRO: campi liberi, tornei, clienti, messaggi, schermo TV ----------
  // =====================================================================================
  // pannello che sale dal basso con dentro un modulo; torna { el, chiudi }
  function foglio(html, cls) {
    const f = document.createElement("div"); f.className = "foglio foglio-modulo " + (cls || ""); f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true");
    f.innerHTML = `<div class="foglio-box">${html}</div>`;
    document.body.appendChild(f); document.body.classList.add("foglio-aperto");
    const chiudi = () => { f.remove(); if (!$(".foglio:not([hidden])")) document.body.classList.remove("foglio-aperto"); };
    f.addEventListener("click", (e) => { if (e.target === f || e.target.closest("[data-chiudi]")) chiudi(); });
    f.addEventListener("keydown", (e) => { if (e.key === "Escape") chiudi(); });
    return { el: f, chiudi };
  }
  let TIMER = null; // aggiornamento automatico (tornei in diretta, schermo TV)
  const fermaTimer = () => { if (TIMER) { clearInterval(TIMER); TIMER = null; } };
  const linkTorneo = (cod) => C.APP_URL + "?t=" + cod;
  const linkTV = (cod) => C.APP_URL + "?tv=" + cod;
  const FASCE_LIV = [
    { k: "pri", n: "Principiante", min: null, max: 900 }, { k: "int", n: "Intermedio", min: 900, max: 1100 },
    { k: "buo", n: "Buono", min: 1100, max: 1250 }, { k: "ava", n: "Avanzato", min: 1250, max: 1400 }, { k: "for", n: "Fortissimo", min: 1400, max: null },
  ];
  const LIV_FASCIA = { pri: 850, int: 1000, buo: 1175, ava: 1325, for: 1475 }; // livello usato quando il gestore sceglie una fascia
  const fasciaDi = (l) => (l == null ? null : FASCE_LIV.find((f) => (f.min == null || l >= f.min) && (f.max == null || l < f.max)));
  // ordine delle teste di serie: quello deciso dal gestore, altrimenti per livello (chi non ha livello conta come medio)
  const ordineIscr = (t, lista = t.iscritti) => { const man = lista.some((i) => i.seme != null); return [...lista].sort((a, b) => man ? (a.seme ?? 999) - (b.seme ?? 999) : (b.livello ?? 1000) - (a.livello ?? 1000)); };
  const fasceChips = (id, sel) => `<div class="chips" id="${id}">${FASCE_LIV.map((f) => `<button type="button" class="chip num" data-fk="${f.k}" aria-pressed="${f.k === sel}">${f.n}</button>`).join("")}</div>`;
  const fasciaTesto = (min, max) => {
    if (min == null && max == null) return "Tutti i livelli";
    const da = FASCE_LIV.find((f) => f.min === min), a = FASCE_LIV.find((f) => f.max === max);
    if (da && a && da === a) return da.n;
    return (da ? da.n : "da " + min) + " – " + (a ? a.n : "fino a " + max);
  };
  const oraDi = (ts) => new Date(ts).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const FORMATI = {
    gironi: { n: "Gironi + tabellone", d: "Coppie fisse. Prima i gironi (tutti contro tutti), poi le migliori nel tabellone fino alla finale.", punti: "Game per partita", pDef: 6, iscr: "Coppie" },
    americano: { n: "Americano", d: "Ci si iscrive da soli. A ogni turno cambi compagno e avversari; ogni punto che fai conta per la tua classifica.", punti: "Punti per partita", pDef: 21, iscr: "Giocatori" },
    mexicano: { n: "Mexicano", d: "Come l'americano, ma dal 2° turno giocano insieme i giocatori vicini in classifica: partite sempre equilibrate.", punti: "Punti per partita", pDef: 21, iscr: "Giocatori" },
  };
  const statoTorneo = (t) => t.stato === "iscrizioni" ? `<span class="t-stato iscr">Iscrizioni aperte</span>` : t.stato === "in_corso" ? `<span class="t-stato live"><i></i>In diretta</span>` : `<span class="t-stato fine">Finito</span>`;
  const quandoTorneo = (t) => dataIt(t.data, true) + (t.ora ? " · ore " + t.ora : "");

  // ---------- pagina del circolo: campi liberi e tornei per gli iscritti ----------
  function campoCard(c, conCircolo) {
    const liberi = c.posti - c.chi.length;
    return `<a class="cl-card${c.io ? " mio" : ""}${c.stato !== "aperto" ? " " + c.stato : ""}" href="#/campo/${c.id}">
      <div class="cl-ora"><b>${esc(oraDi(c.quando))}</b><span>${esc(c.quando_it.replace(/ alle .*/, ""))}</span></div>
      <div class="cl-txt"><b>${c.stato === "annullato" ? "Annullato" : c.stato === "completo" ? "Completo" : liberi === 1 ? "Manca 1 giocatore" : `Mancano ${liberi} giocatori`}</b>
        <small>${[c.campo, fasciaTesto(c.liv_min, c.liv_max), conCircolo || ""].filter(Boolean).map(esc).join(" · ")}</small>
        ${c.chi.length ? `<span class="cl-chi">${c.chi.map((x) => avatar(x.nome, x.foto, "mini")).join("")}</span>` : ""}</div>
      ${c.io ? `<span class="cl-tag">Ci sei</span>` : c.stato === "aperto" ? `<span class="cl-tag vai">Ci sono</span>` : ""}</a>`;
  }
  function torneoCard(t) {
    return `<a class="t-card" href="#/torneo/${t.codice}"><span class="t-ico">${ic("trophy")}</span>
      <div><b>${esc(t.nome)}</b><small>${esc(FORMATI[t.formato].n)} · ${esc(quandoTorneo(t))}</small>
      <small>${t.stato === "finito" ? (t.vincitori ? "Vincono " + esc(t.vincitori) : "Finito") : `${t.iscritti}/${t.max_iscritti} ${FORMATI[t.formato].iscr.toLowerCase()}`}</small></div>${statoTorneo(t)}</a>`;
  }
  function extraCircoloHTML(id, x, gestore) {
    if (!x) return "";
    const campi = x.campi.filter((c) => c.stato !== "annullato");
    return `${campi.length ? `<h2>Campi liberi</h2><p class="nota">Il circolo cerca giocatori: tocca e prendi il posto.</p><div class="cl-lista">${campi.map((c) => campoCard(c)).join("")}</div>` : ""}
      ${x.tornei.length ? `<h2>Tornei</h2><div class="t-lista">${x.tornei.map(torneoCard).join("")}</div>` : ""}`;
  }
  function avvisiCircoloHTML(x, gestore) {
    if (!x || gestore) return "";
    return `<label class="interruttore c-avvisi"><span><b>Avvisi del circolo</b><small>Campi liberi, tornei e messaggi del gestore</small></span><input type="checkbox" id="c-avvisi"${x.muto ? "" : " checked"}><i></i></label>`;
  }

  // ---------- campo libero: pagina singola ----------
  async function vCampo(id) {
    const c = await rpc("campo_dettaglio", { p_campo: id });
    const liberi = c.posti - c.chi.length, passato = new Date(c.quando) < new Date();
    const fuoriFascia = c.mio_livello != null && ((c.liv_min != null && c.mio_livello < c.liv_min) || (c.liv_max != null && c.mio_livello >= c.liv_max));
    vista.innerHTML = `
      <p class="contesto"><a href="#/circolo/${c.circolo}">‹ ${esc(c.nome_circolo)}</a></p>
      <section class="cl-eroe">
        ${logoCircolo({ nome: c.nome_circolo, logo: c.logo })}
        <p class="c-occhio">Campo libero</p>
        <h1>${esc(c.quando_it.charAt(0).toUpperCase() + c.quando_it.slice(1))}</h1>
        <p class="sotto">${[c.campo, c.durata + " minuti", fasciaTesto(c.liv_min, c.liv_max)].filter(Boolean).map(esc).join(" · ")}</p>
        ${c.nota ? `<p class="cl-nota">«${esc(c.nota)}»</p>` : ""}
      </section>
      <div class="scheda cl-posti">
        <div class="cl-slot">${Array.from({ length: c.posti }, (_, i) => c.chi[i] ? `<div class="pieno">${avatar(c.chi[i].nome, c.chi[i].foto)}<b>${esc(c.chi[i].nome)}</b></div>` : `<div class="vuoto"><span>?</span><b>Posto libero</b></div>`).join("")}</div>
        <p class="nota centro">${c.stato === "annullato" ? "Il circolo ha annullato questo campo." : c.stato === "completo" ? "Completo: ci vediamo in campo!" : liberi === 1 ? "Manca 1 giocatore" : `Mancano ${liberi} giocatori`}${c.avvisati && c.gestore ? ` · avvisati ${c.avvisati} iscritti` : ""}</p>
      </div>
      ${c.gestore ? "" : c.io ? `<button class="btn vuoto" id="cl-lascio"${passato ? " disabled" : ""}>Non posso più: lascio il posto</button>`
        : c.stato === "aperto" && !passato ? `${fuoriFascia ? `<p class="nota centro">Il circolo cerca un livello diverso dal tuo, ma puoi rispondere lo stesso.</p>` : ""}<button class="btn" id="cl-ci-sono">${ic("check")} Ci sono!</button>` : ""}
      ${c.gestore && c.stato !== "annullato" && !passato ? `<button class="btn rosso" id="cl-annulla">Annulla il campo</button>` : ""}
      <a class="btn vuoto" href="#/circolo/${c.circolo}">Vai al circolo</a>`;
    if ($("#cl-ci-sono")) $("#cl-ci-sono").onclick = async (e) => {
      e.target.disabled = true;
      try { const r = await rpc("campo_ci_sono", { p_campo: id }); vibra(30); avviso(r.stato === "completo" ? "Fatto: il campo è completo!" : "Posto preso! Il circolo è avvisato"); mostra(); } catch (er) { avviso(errore(er), true); mostra(); }
    };
    if ($("#cl-lascio")) $("#cl-lascio").onclick = async () => {
      if (!(await chiedi({ titolo: "Lasci il posto?", testo: "Il circolo viene avvisato e il posto torna libero per gli altri.", ok: "Lascio il posto", pericolo: true }))) return;
      try { await rpc("campo_lascio", { p_campo: id }); avviso("Posto lasciato"); mostra(); } catch (er) { avviso(errore(er), true); }
    };
    if ($("#cl-annulla")) $("#cl-annulla").onclick = async () => {
      if (!(await chiedi({ titolo: "Annullare il campo?", testo: c.chi.length ? "Chi ha preso il posto riceve subito un avviso." : "Nessuno ha ancora preso il posto.", ok: "Annulla il campo", annulla: "Indietro", pericolo: true }))) return;
      try { await rpc("campo_annulla", { p_campo: id }); avviso("Campo annullato"); vai("#/circolo/" + c.circolo + "/gestione/campi"); } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- PAGINA DEL GESTORE (a schede) ----------
  const SCHEDE_G = [["oggi", "Numeri"], ["campi", "Campi"], ["tornei", "Tornei"], ["clienti", "Clienti"], ["pagina", "Pagina"]];
  async function vCircoloGestione(id, scheda) {
    scheda = SCHEDE_G.some((s) => s[0] === scheda) ? scheda : "oggi";
    const d = await rpc("circolo_dettaglio", { p_circolo: id, p_mese: pMese(meseChiave(new Date())) });
    if (!d.gestore) { vista.innerHTML = `<p class="vuoto-msg">Questa pagina è solo per il gestore del circolo.</p>`; return; }
    vista.innerHTML = `
      <p class="contesto"><a href="#/circolo/${id}">‹ ${esc(d.nome)}</a></p>
      <section class="c-testa">${logoCircolo(d)}<div><p class="c-occhio">Pagina del gestore</p><h1>${esc(d.nome)}</h1></div></section>
      <div class="segmenti g-schede" role="tablist">${SCHEDE_G.map(([k, n]) => `<a role="tab" href="#/circolo/${id}/gestione/${k}" aria-selected="${k === scheda}">${n}</a>`).join("")}</div>
      <div id="g-corpo" class="g-corpo"><p class="carico">Carico…</p></div>`;
    const corpo = $("#g-corpo");
    if (scheda === "oggi") return gNumeri(id, d, corpo);
    if (scheda === "campi") return gCampi(id, d, corpo);
    if (scheda === "tornei") return gTornei(id, d, corpo);
    if (scheda === "clienti") return gClienti(id, d, corpo);
    return gPagina(id, d, corpo);
  }

  async function gNumeri(id, d, corpo) {
    const g = await rpc("circolo_gestione", { p_circolo: id });
    const giorni = Math.max(1, Math.round((Date.now() - new Date(g.creato)) / 864e5));
    const fonti = Object.entries(g.per_fonte || {}).sort((a, b) => b[1] - a[1]);
    const maxS = Math.max(1, ...g.settimane.map((s) => s.partite));
    const report = `Tabellino · ${g.nome} · ${giorni} ${giorni === 1 ? "giorno" : "giorni"}\n` +
      `Iscritti: ${g.iscritti} (dal QR: ${g.iscritti_qr}, ultimi 7 giorni: ${g.iscritti_7g})\n` +
      `Membri attivi (30 giorni): ${g.attivi_30g}\nGiocatori tornati a giocare (2+ giorni di partite): ${g.tornati}\n` +
      `Partite segnate: ${g.partite} (confermate: ${g.partite_confermate}, in attesa: ${g.partite_attesa})`;
    corpo.innerHTML = `
      <p class="sotto">Attivo da ${giorni} ${giorni === 1 ? "giorno" : "giorni"}. Qui vedi solo nomi e numeri: email e telefoni dei giocatori non li vede nessuno.</p>
      <div class="numeri c-numeri">
        <div><b>${g.iscritti}</b><span>Iscritti</span></div><div><b>${g.iscritti_qr}</b><span>Dal QR</span></div><div><b>${g.iscritti_7g}</b><span>Ultimi 7 giorni</span></div>
        <div><b>${g.attivi_30g}</b><span>Attivi (30 gg)</span></div><div><b>${g.tornati}</b><span>Tornati a giocare</span></div><div><b>${g.partite}</b><span>Partite segnate</span></div>
      </div>
      <p class="nota">Partite confermate: ${g.partite_confermate} · in attesa di conferma: ${g.partite_attesa}. «Tornati a giocare» = iscritti con partite in almeno 2 giorni diversi.</p>
      ${g.settimane.length ? `<div class="scheda"><h2>Partite per settimana</h2><div class="c-barre">${g.settimane.map((s) => `<div title="${s.partite} partite, ${s.giocatori} giocatori"><i style="height:${Math.round((s.partite / maxS) * 100)}%"></i><b>${s.partite}</b><span>${dataIt(s.da).replace(/^\w+ /, "")}</span></div>`).join("")}</div></div>` : ""}
      ${fonti.length ? `<div class="scheda"><h2>Da dove arrivano</h2><div class="lista">${fonti.map(([f, n]) => `<div class="voce"><b>${esc(f)}</b><span>${n}</span></div>`).join("")}</div></div>` : ""}
      <h2>Classifica di ${meseNome(meseChiave(new Date()))}</h2>
      <div class="lista classifica c-classifica">${d.classifica.slice(0, 5).map((r, i) => `<a class="voce" href="#/profilo/${r.id}"><span class="c-n">${i + 1}</span>${avatar(r.nome, r.foto, "mini")}<span class="nome"><b>${esc(r.nome)}</b><small>${r.partite} partite · ${r.vinte} vinte</small></span><span class="c-punti">${fmtPunti(r.punti)}<small>pt</small></span></a>`).join("") || `<p class="vuoto-msg">Nessuna partita confermata questo mese.</p>`}</div>
      <a class="btn vuoto piccolo" href="#/circolo/${id}">Classifica completa</a>
      <div class="scheda"><h2>Report</h2><pre class="c-report">${esc(report)}</pre>
        <div class="riga"><button type="button" class="btn piccolo" id="copia-report">Copia il report</button><button type="button" class="btn vuoto piccolo" id="csv">Scarica CSV</button></div>
        <p class="nota">Il CSV contiene la classifica del mese e l'elenco iscritti: solo nomi, punti e partite.</p></div>`;
    $("#copia-report").onclick = async () => { try { await navigator.clipboard.writeText(report); avviso("Report copiato"); } catch (e) { avviso("Non riesco a copiare", true); } };
    $("#csv").onclick = () => {
      const righe = [["Classifica " + meseNome(meseChiave(new Date()))], ["Posizione", "Nome", "Punti", "Partite", "Vinte", "Pari", "Perse"],
        ...d.classifica.map((r, i) => [i + 1, r.nome, fmtPunti(r.punti), r.partite, r.vinte, r.pari, r.perse]), [],
        ["Iscritti"], ["Nome", "Iscritto il", "Da dove", "Partite confermate"], ...g.membri.map((m) => [m.nome, m.entrato.slice(0, 10), m.fonte, m.partite])];
      scaricaFile(new Blob([csv(righe)], { type: "text/csv" }), `tabellino-${g.slug}.csv`);
    };
  }

  // --- campi liberi (gestore)
  async function gCampi(id, d, corpo) {
    const x = await rpc("circolo_extra", { p_circolo: id });
    const prossimi = x.campi.filter((c) => c.stato !== "annullato");
    corpo.innerHTML = `
      <div class="scheda chiara g-spiega"><p><b>Ci manca il quarto?</b> Hai un campo vuoto o una partita a cui manca qualcuno? Pubblicalo: avvisiamo subito sul telefono gli iscritti del livello giusto e il primo che tocca «Ci sono» prende il posto.</p>
        <button class="btn" id="nuovo-campo">${ic("plus")} Pubblica un campo libero</button></div>
      <h2>In programma</h2>
      <div class="cl-lista">${prossimi.map((c) => campoCard(c)).join("") || `<p class="vuoto-msg">Nessun campo libero in programma.</p>`}</div>
      ${x.campi.some((c) => c.stato === "annullato") ? `<p class="nota">Annullati: ${x.campi.filter((c) => c.stato === "annullato").map((c) => esc(c.quando_it)).join(", ")}</p>` : ""}`;
    $("#nuovo-campo").onclick = () => moduloCampo(id);
  }
  function moduloCampo(id) {
    const ora = new Date(); ora.setMinutes(0, 0, 0); ora.setHours(ora.getHours() + 2);
    const { el, chiudi } = foglio(`
      <div class="riga fra"><h2>Campo libero</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <form id="f-campo" class="modulo">
        <div class="campo"><span class="et">Quando</span><div class="chips" id="cl-giorno">${["Oggi", "Domani", "Dopodomani"].map((n, i) => `<button type="button" class="chip" data-g="${i}" aria-pressed="${i === 0}">${n}</button>`).join("")}</div></div>
        <div class="riga due"><label class="campo">Ora<input type="time" name="ora" required value="${String(ora.getHours()).padStart(2, "0")}:00" step="900"></label>
          <label class="campo">Durata<select name="durata"><option value="60">1 ora</option><option value="90" selected>1 ora e mezza</option><option value="120">2 ore</option></select></label></div>
        <label class="campo">Campo (facoltativo)<input type="text" name="campo" maxlength="30" placeholder="Es. Campo 3"></label>
        <div class="campo"><span class="et">Quanti giocatori cerchi</span><div class="chips" id="cl-posti">${[1, 2, 3, 4].map((n) => `<button type="button" class="chip num" data-n="${n}" aria-pressed="${n === 1}">${n}</button>`).join("")}</div></div>
        <div class="campo"><span class="et">Livello (tocca uno o più; nessuno = tutti)</span><div class="chips" id="cl-liv">${FASCE_LIV.map((f) => `<button type="button" class="chip num" data-k="${f.k}" aria-pressed="false">${f.n}</button>`).join("")}</div></div>
        <label class="campo">Nota (facoltativa)<input type="text" name="nota" maxlength="140" placeholder="Es. Partita amichevole, palline nuove"></label>
        <p class="nota" id="cl-anteprima"></p>
        <button class="btn">${ic("bell")} Pubblica e avvisa</button>
      </form>`);
    let giorno = 0, posti = 1; const liv = new Set();
    const anteprima = () => { const f = [...liv].map((k) => FASCE_LIV.find((x) => x.k === k)); const min = f.length ? Math.min(...f.map((x) => x.min ?? -1)) : null, max = f.length ? Math.max(...f.map((x) => x.max ?? 99999)) : null;
      $("#cl-anteprima", el).textContent = `Avvisiamo gli iscritti: ${fasciaTesto(min === -1 ? null : min, max === 99999 ? null : max)}. Chi ha silenziato il circolo non riceve nulla.`; return [min === -1 ? null : min, max === 99999 ? null : max]; };
    anteprima();
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      if (b.dataset.g != null) { giorno = +b.dataset.g; $$("#cl-giorno .chip", el).forEach((c) => c.setAttribute("aria-pressed", c === b)); }
      if (b.dataset.n) { posti = +b.dataset.n; $$("#cl-posti .chip", el).forEach((c) => c.setAttribute("aria-pressed", c === b)); }
      if (b.dataset.k) { liv.has(b.dataset.k) ? liv.delete(b.dataset.k) : liv.add(b.dataset.k); b.setAttribute("aria-pressed", liv.has(b.dataset.k)); anteprima(); }
      vibra();
    });
    $("#f-campo", el).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, bt = $("button.btn", f); bt.disabled = true;
      const [h, m] = f.ora.value.split(":").map(Number); const q = new Date(); q.setDate(q.getDate() + giorno); q.setHours(h, m, 0, 0);
      const [min, max] = anteprima();
      try {
        const r = await rpc("campo_libero_crea", { p_circolo: id, p_quando: q.toISOString(), p_posti: posti, p_campo: f.campo.value, p_liv_min: min, p_liv_max: max, p_nota: f.nota.value, p_durata: +f.durata.value });
        chiudi(); vibra(30); avviso(r.avvisati ? `Pubblicato: avvisati ${r.avvisati} giocatori` : "Pubblicato (nessun iscritto da avvisare in quella fascia)"); mostra();
      } catch (er) { avviso(errore(er), true); bt.disabled = false; }
    };
  }

  // --- tornei (gestore)
  async function gTornei(id, d, corpo) {
    const x = await rpc("circolo_extra", { p_circolo: id });
    corpo.innerHTML = `
      <div class="scheda chiara g-spiega"><p><b>Il torneo si organizza da qui.</b> Iscrizioni dal QR, gironi e turni fatti in automatico, risultati in diretta sui telefoni e sullo schermo del circolo.</p>
        <button class="btn" id="nuovo-torneo">${ic("trophy")} Crea un torneo</button></div>
      <h2>I tuoi tornei</h2>
      <div class="t-lista">${x.tornei.map(torneoCard).join("") || `<p class="vuoto-msg">Nessun torneo ancora.</p>`}</div>`;
    $("#nuovo-torneo").onclick = () => moduloTorneo(id);
  }
  function moduloTorneo(id, t) {
    const nuovo = !t; t = t || { formato: "gironi", campi: 2, max_iscritti: 8, qualificate: 2, iscrizioni_aperte: true, data: oggi(), ora: "15:00" };
    const { el, chiudi } = foglio(`
      <div class="riga fra"><h2>${nuovo ? "Nuovo torneo" : "Modifica torneo"}</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <form id="f-torneo" class="modulo">
        <label class="campo">Nome<input type="text" name="nome" required maxlength="60" placeholder="Es. Torneo di Natale" value="${esc(t.nome || "")}"></label>
        ${nuovo ? `<div class="campo"><span class="et">Formula</span><div class="t-formule">${Object.entries(FORMATI).map(([k, f]) => `<button type="button" class="t-formula" data-f="${k}" aria-pressed="${k === t.formato}"><b>${f.n}</b><small>${f.d}</small></button>`).join("")}</div></div>` : ""}
        <div class="riga due"><label class="campo">Giorno<input type="date" name="data" required value="${esc(t.data)}"></label><label class="campo">Ora<input type="time" name="ora" value="${esc(t.ora || "")}"></label></div>
        <div class="riga due"><label class="campo">Campi a disposizione<input type="number" inputmode="numeric" name="campi" min="1" max="12" required value="${t.campi}"></label>
          <label class="campo"><span id="et-max">${FORMATI[t.formato].iscr} massimo</span><input type="number" inputmode="numeric" name="max" min="4" max="64" required value="${t.max_iscritti}"></label></div>
        <div class="riga due"><label class="campo"><span id="et-punti">${FORMATI[t.formato].punti}</span><input type="number" inputmode="numeric" name="punti" min="1" max="99" required value="${t.punti_partita || FORMATI[t.formato].pDef}"></label>
          <label class="campo" id="campo-qual"${t.formato === "gironi" ? "" : " hidden"}>Passano per girone<select name="qual">${[1, 2, 3, 4].map((n) => `<option${n === t.qualificate ? " selected" : ""}>${n}</option>`).join("")}</select></label></div>
        <p class="nota" id="t-aiuto"></p>
        <label class="campo">Quota (facoltativa)<input type="text" name="quota" maxlength="60" placeholder="Es. 20 € a coppia" value="${esc(t.quota || "")}"></label>
        <label class="campo">Premi (facoltativi)<input type="text" name="premi" maxlength="140" placeholder="Es. Pale ai vincitori, cena per tutti" value="${esc(t.premi || "")}"></label>
        <label class="interruttore"><span><b>Iscrizioni dall'app</b><small>I giocatori si iscrivono da soli dal link o dal QR</small></span><input type="checkbox" name="aperte"${t.iscrizioni_aperte ? " checked" : ""}><i></i></label>
        <label class="interruttore"><span><b>Conta per il livello</b><small>Le partite tra giocatori su Tabellino cambiano il loro livello, come le partite normali</small></span><input type="checkbox" name="conta"${t.conta_livello !== false ? " checked" : ""}><i></i></label>
        ${nuovo ? `<label class="interruttore"><span><b>Avvisa gli iscritti del circolo</b><small>Arriva una notifica: «Nuovo torneo, iscriviti»</small></span><input type="checkbox" name="avvisa" checked><i></i></label>` : ""}
        <button class="btn">${nuovo ? "Crea il torneo" : "Salva"}</button>
      </form>`);
    let formato = t.formato;
    const aiuto = () => {
      const f = el.querySelector("form"), n = +f.max.value || 0, c = +f.campi.value || 1;
      $("#et-max", el).textContent = FORMATI[formato].iscr + " massimo"; $("#et-punti", el).textContent = FORMATI[formato].punti;
      $("#campo-qual", el).hidden = formato !== "gironi";
      $("#t-aiuto", el).textContent = formato === "gironi"
        ? `Con ${n} coppie: ${n <= 5 ? "un girone unico" : Math.ceil(n / 4) + " gironi da 3-4 coppie"}. Partita a ${f.punti.value} game (tie-break sul pari).`
        : `Con ${n} giocatori e ${c} ${c === 1 ? "campo" : "campi"}: ${Math.min(c, Math.floor(n / 4))} partite per turno${n % 4 || n > c * 4 ? ", a ogni turno qualcuno riposa a rotazione" : ""}. Ogni partita a ${f.punti.value} punti.`;
    };
    aiuto();
    el.addEventListener("input", aiuto);
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".t-formula"); if (!b) return;
      formato = b.dataset.f; $$(".t-formula", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
      const f = el.querySelector("form"); f.punti.value = FORMATI[formato].pDef; f.max.value = formato === "gironi" ? 8 : 8; aiuto(); vibra();
    });
    $("#f-torneo", el).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, bt = $("button.btn", f); bt.disabled = true;
      const p = { nome: f.nome.value.trim(), formato, data: f.data.value, ora: f.ora.value, campi: +f.campi.value, max_iscritti: +f.max.value, punti_partita: +f.punti.value,
        qualificate: +f.qual.value, quota: f.quota.value, premi: f.premi.value, iscrizioni_aperte: f.aperte.checked, conta_livello: f.conta.checked, avvisa: f.avvisa ? f.avvisa.checked : false };
      try {
        if (nuovo) { const cod = await rpc("torneo_crea", { p_circolo: id, p }); chiudi(); avviso("Torneo creato"); vai("#/torneo/" + cod); }
        else { delete p.formato; await rpc("torneo_modifica", { p_torneo: t.id, p }); chiudi(); avviso("Salvato"); mostra(); }
      } catch (er) { avviso(errore(er), true); bt.disabled = false; }
    };
  }

  // --- clienti (gestore)
  const GRUPPI = { spariti: ["Da riportare in campo", "Hanno giocato qui, ma non tornano da più di 3 settimane"], mai: ["Mai giocato", "Iscritti da qualche giorno, nessuna partita qui"], nuovo: ["Appena arrivati", "Iscritti negli ultimi 3 giorni"], attivi: ["Attivi", "Hanno giocato qui nelle ultime 3 settimane"] };
  const MODELLI = {
    spariti: ["Ci manchi in campo! Questa settimana hai una partita a metà prezzo: rispondi in reception o scrivici.", "Ti teniamo un posto: giovedì sera americano per tutti i livelli. Ci sei?"],
    mai: ["Benvenuto! Prenota la tua prima partita e segnala su Tabellino: sali subito in classifica.", "Non trovi con chi giocare? Ti mettiamo noi in una partita del tuo livello: scrivici."],
    tutti: ["Questo mese premiamo i primi 3 della classifica del circolo. Segnate le partite!", "Sabato torneo con aperitivo: iscrizioni aperte nell'app."],
  };
  async function gClienti(id, d, corpo) {
    const r = await rpc("circolo_clienti", { p_circolo: id });
    const per = {}; Object.keys(GRUPPI).forEach((k) => (per[k] = r.clienti.filter((c) => c.gruppo === k)));
    const giorniDa = (dt) => Math.round((Date.now() - new Date(dt + "T12:00:00")) / 864e5);
    const riga = (c) => `<a class="voce" href="#/profilo/${c.id}">${avatar(c.nome, c.foto, "mini")}<span class="nome"><b>${esc(c.nome)}${c.muto ? ` <small class="muto">avvisi spenti</small>` : ""}</b>
      <small>${c.ultima ? `ultima partita qui ${giorniDa(c.ultima) === 0 ? "oggi" : giorniDa(c.ultima) === 1 ? "ieri" : giorniDa(c.ultima) + " giorni fa"} · ${c.partite} in tutto` : `iscritto dal ${dataIt(c.entrato.slice(0, 10))} · ${esc(c.fonte)}`}${c.ultimo_msg ? ` · scritto il ${dataIt(c.ultimo_msg.slice(0, 10))}` : ""}</small></span></a>`;
    corpo.innerHTML = `
      <div class="numeri g-gruppi">
        <div class="${per.spariti.length ? "allarme" : ""}"><b>${per.spariti.length}</b><span>Da riportare</span></div><div><b>${per.mai.length}</b><span>Mai giocato</span></div><div><b>${per.attivi.length}</b><span>Attivi</span></div>
      </div>
      <p class="nota">Contano solo le partite collegate al tuo circolo. Un cliente che torna vale più di qualsiasi pubblicità.</p>
      ${["spariti", "mai", "nuovo", "attivi"].filter((k) => per[k].length).map((k) => `
        <div class="g-gruppo"><div class="riga fra"><div><h2>${GRUPPI[k][0]} <span class="conta">${per[k].length}</span></h2><p class="nota">${GRUPPI[k][1]}</p></div>
          ${k === "spariti" || k === "mai" ? `<button type="button" class="btn piccolo" data-scrivi="${k}">${ic("chat")} Scrivi a tutti</button>` : ""}</div>
          <div class="lista">${per[k].map(riga).join("")}</div></div>`).join("") || `<p class="vuoto-msg">Ancora nessun iscritto: metti il QR in reception.</p>`}
      <div class="scheda"><div class="riga fra"><h2>Messaggio a tutti gli iscritti</h2></div>
        <p class="nota">Arriva come notifica nell'app (e sul telefono a chi le ha attivate). Massimo 2 a settimana, e la stessa persona non riceve più di un messaggio ogni 48 ore: così nessuno silenzia il circolo.</p>
        <button type="button" class="btn vuoto" data-scrivi="tutti">${ic("bell")} Scrivi a tutti (${r.a_tutti_7g}/2 questa settimana)</button></div>
      ${r.messaggi.length ? `<h2>Messaggi inviati</h2><div class="lista">${r.messaggi.map((m) => `<div class="voce"><span class="nome"><b>${esc(m.testo)}</b><small>${dataIt(m.creato.slice(0, 10))} · ${m.gruppo === "tutti" ? "a tutti" : m.gruppo === "spariti" ? "a chi non torna" : m.gruppo === "mai" ? "a chi non ha mai giocato" : "scelti"} · arrivato a ${m.destinatari}</small></span></div>`).join("")}</div>` : ""}`;
    corpo.addEventListener("click", (e) => { const b = e.target.closest("[data-scrivi]"); if (b) scriviClienti(id, b.dataset.scrivi, b.dataset.scrivi === "tutti" ? r.clienti.length : per[b.dataset.scrivi].length); });
  }
  function scriviClienti(id, gruppo, n) {
    const mod = MODELLI[gruppo] || MODELLI.tutti;
    const { el, chiudi } = foglio(`
      <div class="riga fra"><h2>${gruppo === "tutti" ? "A tutti gli iscritti" : gruppo === "spariti" ? "A chi non torna" : "A chi non ha mai giocato"}</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <p class="foglio-testo">Arriva a ${n} ${n === 1 ? "persona" : "persone"} (tranne chi ha spento gli avvisi del circolo). Il nome del circolo compare davanti al messaggio.</p>
      <div class="chips g-modelli">${mod.map((m, i) => `<button type="button" class="chip num" data-m="${i}">Esempio ${i + 1}</button>`).join("")}</div>
      <textarea rows="4" maxlength="300" id="msg-testo" placeholder="Scrivi il messaggio (massimo 300 caratteri)"></textarea>
      <p class="nota" id="msg-conta">0/300</p>
      <div class="foglio-azioni"><button type="button" class="btn" id="msg-invia">${ic("bell")} Invia</button></div>`);
    const ta = $("#msg-testo", el), conta = () => ($("#msg-conta", el).textContent = ta.value.length + "/300");
    ta.oninput = conta;
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) { ta.value = mod[+b.dataset.m]; conta(); ta.focus(); } });
    $("#msg-invia", el).onclick = async (e) => {
      if (ta.value.trim().length < 3) return ta.focus();
      e.target.disabled = true;
      try {
        const r = await rpc("circolo_messaggio", { p_circolo: id, p_testo: ta.value, p_gruppo: gruppo, p_scelti: null });
        chiudi(); avviso(`Inviato a ${r.inviati} ${r.inviati === 1 ? "persona" : "persone"}${r.saltati ? ` (${r.saltati} già sentiti nelle ultime 48 ore)` : ""}`); mostra();
      } catch (er) { avviso(errore(er), true); e.target.disabled = false; }
    };
  }

  // --- pagina, QR e schermo TV (gestore)
  async function gPagina(id, d, corpo) {
    corpo.innerHTML = `
      <form class="scheda modulo" id="f-pagina"><h2>La pagina del circolo</h2>
        <label class="campo">Nome<input type="text" name="nome" required maxlength="50" value="${esc(d.nome)}"></label>
        <label class="campo">Città<input type="text" name="citta" maxlength="60" value="${esc(d.citta || "")}"></label>
        <label class="campo">Descrizione<textarea name="descrizione" maxlength="300" rows="3" placeholder="Una riga sul circolo: campi, orari, cosa vi rende speciali">${esc(d.descrizione || "")}</textarea></label>
        <div class="riga">${logoCircolo(d)}<label class="campo" style="flex:1">Logo nuovo (facoltativo)<input name="logo" type="file" accept="image/*"></label></div>
        <button class="btn">Salva</button></form>
      <div class="scheda"><h2>QR per la reception</h2><p class="nota">Stampalo e mettilo al bancone o nello spogliatoio: chi lo inquadra entra in classifica in 30 secondi, senza installare niente.</p>
        <div class="c-qr" id="c-qr"></div>
        <div class="riga"><button type="button" class="btn piccolo" id="cartello">Scarica il cartello da stampare</button><button type="button" class="btn vuoto piccolo" id="copia-link">Copia il link</button></div></div>
      <div class="scheda"><h2>${ic("play")} Schermo TV del circolo</h2>
        <p class="nota">Apri questo link sul televisore della reception (o su un tablet): mostra a rotazione la classifica del mese, i campi liberi e il torneo in diretta, e si aggiorna da solo. Si vedono solo nomi e punti.</p>
        <p class="g-link" id="tv-link">…</p>
        <div class="riga"><a class="btn piccolo" id="tv-apri" target="_blank" rel="noopener">Apri lo schermo</a><button type="button" class="btn vuoto piccolo" id="tv-copia">Copia il link</button></div></div>`;
    disegnaQR(linkCircolo(d.slug, "qr"), 520).then((cv) => { cv.setAttribute("aria-label", "QR del circolo"); $("#c-qr").appendChild(cv); }).catch(() => { $("#c-qr").textContent = "QR non disponibile: controlla la connessione."; });
    $("#copia-link").onclick = async () => { try { await navigator.clipboard.writeText(linkCircolo(d.slug, "qr")); avviso("Link copiato"); } catch (e) { avviso("Non riesco a copiare", true); } };
    $("#cartello").onclick = async () => {
      try { avviso("Preparo il cartello…"); const cv = await cartelloQR(d, "qr"); const blob = await new Promise((r) => cv.toBlob(r, "image/png")); scaricaFile(blob, `qr-${d.slug}.png`); } catch (er) { avviso(errore(er), true); }
    };
    rpc("circolo_tv_codice", { p_circolo: id }).then((c) => { const l = linkTV(c); $("#tv-link").textContent = l; $("#tv-apri").href = l;
      $("#tv-copia").onclick = async () => { try { await navigator.clipboard.writeText(l); avviso("Link copiato"); } catch (e) { avviso("Non riesco a copiare", true); } }; }).catch((er) => { $("#tv-link").textContent = errore(er); });
    $("#f-pagina").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, bt = $("button.btn", f); bt.disabled = true;
      try {
        const logo = f.logo.files[0] ? await caricaLogo(f.logo.files[0], d.slug) : null;
        await rpc("circolo_modifica", { p_circolo: id, p_nome: f.nome.value, p_citta: f.citta.value, p_descrizione: f.descrizione.value, p_logo: logo });
        avviso("Pagina aggiornata"); mostra();
      } catch (er) { avviso(errore(er), true); bt.disabled = false; }
    };
  }

  // =====================================================================================
  // ---------- TORNEO ----------
  // =====================================================================================
  const FASI_KO = ["ottavi", "quarti", "semi", "finale"];
  const NOME_FASE = { girone: "Girone", turno: "Turno", ottavi: "Ottavi", quarti: "Quarti", semi: "Semifinali", finale: "Finale" };
  const faseDaN = (n) => (n >= 8 ? "ottavi" : n >= 4 ? "quarti" : n >= 2 ? "semi" : "finale");
  const mescola = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nomeIscr = (i) => (i ? (i.nome2 ? i.nome1 + " / " + i.nome2 : i.nome1) : "—");
  const latoNomi = (t, p, k) => [p[k + "1"], p[k + "2"]].filter(Boolean).map((x) => nomeIscr(t._i[x])).join(" / ");

  function classificaGirone(t, g) {
    const sq = t.iscritti.filter((i) => i.girone === g).map((i) => ({ id: i.id, g: 0, v: 0, p: 0, gf: 0, gs: 0 }));
    const m = Object.fromEntries(sq.map((s) => [s.id, s]));
    const finite = t.partite.filter((p) => p.fase === "girone" && p.girone === g && p.stato === "finita");
    finite.forEach((p) => {
      const a = m[p.a1], b = m[p.b1]; if (!a || !b) return;
      a.g++; b.g++; a.gf += p.pa; a.gs += p.pb; b.gf += p.pb; b.gs += p.pa;
      if (p.pa > p.pb) { a.v++; b.p++; } else { b.v++; a.p++; }
    });
    const diretto = (x, y) => { const p = finite.find((q) => (q.a1 === x.id && q.b1 === y.id) || (q.a1 === y.id && q.b1 === x.id)); if (!p) return 0; const vx = p.a1 === x.id ? p.pa > p.pb : p.pb > p.pa; return vx ? -1 : 1; };
    return sq.sort((x, y) => y.v - x.v || (y.gf - y.gs) - (x.gf - x.gs) || y.gf - x.gf || diretto(x, y));
  }
  function classificaSingoli(t) {
    const m = {}; t.iscritti.forEach((i) => (m[i.id] = { id: i.id, g: 0, v: 0, pf: 0, ps: 0 }));
    t.partite.filter((p) => p.fase === "turno" && p.stato === "finita").forEach((p) => {
      [["a", p.pa, p.pb], ["b", p.pb, p.pa]].forEach(([k, f, s]) => [p[k + "1"], p[k + "2"]].forEach((id) => { const r = m[id]; if (!r) return; r.g++; r.pf += f; r.ps += s; if (f > s) r.v++; }));
    });
    return Object.values(m).sort((x, y) => y.pf - x.pf || (y.pf - y.ps) - (x.pf - x.ps) || y.v - x.v || x.g - y.g);
  }
  // gironi equilibrati (a serpentina per livello) + tutti contro tutti (metodo del cerchio)
  function creaGironi(t) {
    const sq = ordineIscr(t, mescola(t.iscritti));
    const n = sq.length, G = n <= 5 ? 1 : Math.ceil(n / 4), L = "ABCDEFGHIJKLMNOP", gironi = {};
    sq.forEach((s, i) => { const r = Math.floor(i / G), c = r % 2 ? G - 1 - (i % G) : i % G; gironi[s.id] = L[c]; });
    const partite = [];
    for (let gi = 0; gi < G; gi++) {
      const ids = sq.filter((s) => gironi[s.id] === L[gi]).map((s) => s.id);
      if (ids.length % 2) ids.push(null);
      const k = ids.length;
      for (let r = 0; r < k - 1; r++) {
        for (let j = 0; j < k / 2; j++) { const a = ids[j], b = ids[k - 1 - j]; if (a && b) partite.push({ fase: "girone", girone: L[gi], turno: r + 1, a1: a, b1: b }); }
        ids.splice(1, 0, ids.pop());
      }
    }
    partite.sort((x, y) => x.turno - y.turno || x.girone.localeCompare(y.girone));
    partite.forEach((p, i) => { p.ordine = i + 1; p.campo = (i % t.campi) + 1; });
    return { gironi, partite };
  }
  const seeding = (S) => { let o = [1]; while (o.length < S) { const n = o.length * 2 + 1; o = o.flatMap((x) => [x, n - x]); } return o; };
  function creaTabellone(t) {
    const gir = [...new Set(t.iscritti.map((i) => i.girone).filter(Boolean))].sort(), semi = [];
    const media = (s) => [s.v / Math.max(1, s.g), (s.gf - s.gs) / Math.max(1, s.g)];
    for (let pos = 0; pos < t.qualificate; pos++) {
      const fascia = gir.map((g) => classificaGirone(t, g)[pos]).filter(Boolean);
      fascia.sort((a, b) => media(b)[0] - media(a)[0] || media(b)[1] - media(a)[1]);
      semi.push(...fascia.map((s) => s.id));
    }
    if (semi.length < 2) return [];
    let S = 2; while (S < semi.length) S *= 2;
    const o = seeding(S), fase = faseDaN(S / 2), partite = [];
    for (let j = 0; j < S / 2; j++) {
      const a = semi[o[2 * j] - 1] || null, b = semi[o[2 * j + 1] - 1] || null;
      partite.push(Object.assign({ fase, turno: 1, ordine: j + 1, campo: (j % t.campi) + 1, a1: a, b1: b }, b ? {} : { stato: "finita", pa: 1, pb: 0 }));
    }
    return partite;
  }
  function prossimoTabellone(t) {
    const ko = t.partite.filter((p) => FASI_KO.includes(p.fase));
    const ultima = FASI_KO.filter((f) => ko.some((p) => p.fase === f)).pop();
    if (!ultima || ultima === "finale") return null;
    const giro = ko.filter((p) => p.fase === ultima).sort((a, b) => a.ordine - b.ordine);
    if (giro.some((p) => p.stato !== "finita")) return null;
    const vinc = giro.map((p) => (!p.b1 || p.pa > p.pb ? p.a1 : p.b1)), fase = faseDaN(vinc.length / 2), out = [];
    for (let j = 0; j < vinc.length / 2; j++) out.push({ fase, turno: 1, ordine: j + 1, campo: (j % t.campi) + 1, a1: vinc[2 * j], b1: vinc[2 * j + 1] });
    return out;
  }
  // americano: chi ha giocato meno entra in campo; compagni e avversari il più possibile nuovi
  // mexicano: dal 2° turno 1°+4° contro 2°+3° nella classifica del momento
  function prossimoTurno(t) {
    const tutti = t.iscritti.map((i) => i.id), fatte = t.partite.filter((p) => p.fase === "turno");
    const turno = fatte.length ? Math.max(...fatte.map((p) => p.turno)) + 1 : 1;
    const campi = Math.min(t.campi, Math.floor(tutti.length / 4));
    const giocate = {}, comp = {}, avv = {}, k = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
    tutti.forEach((g) => (giocate[g] = 0));
    fatte.forEach((p) => {
      const A = [p.a1, p.a2], B = [p.b1, p.b2];
      [...A, ...B].forEach((g) => (giocate[g] = (giocate[g] || 0) + 1));
      comp[k(...A)] = (comp[k(...A)] || 0) + 1; comp[k(...B)] = (comp[k(...B)] || 0) + 1;
      A.forEach((x) => B.forEach((y) => (avv[k(x, y)] = (avv[k(x, y)] || 0) + 1)));
    });
    const inCampo = mescola(tutti).sort((a, b) => giocate[a] - giocate[b]).slice(0, campi * 4);
    if (t.formato === "mexicano") {
      const ord = turno === 1 ? [...inCampo].sort((a, b) => (t._i[b].livello || 1000) - (t._i[a].livello || 1000)) : classificaSingoli(t).map((r) => r.id).filter((id) => inCampo.includes(id));
      return Array.from({ length: campi }, (_, j) => { const q = ord.slice(j * 4, j * 4 + 4); return { fase: "turno", turno, ordine: j + 1, campo: j + 1, a1: q[0], a2: q[3], b1: q[1], b2: q[2] }; });
    }
    let meglio = null, punti = Infinity;
    for (let n = 0; n < 600 && punti > 0; n++) {
      const s = mescola(inCampo); let sc = 0; const m = [];
      for (let j = 0; j < campi; j++) {
        const [a1, a2, b1, b2] = s.slice(j * 4, j * 4 + 4);
        sc += 10 * ((comp[k(a1, a2)] || 0) + (comp[k(b1, b2)] || 0)) + [a1, a2].reduce((z, x) => z + [b1, b2].reduce((w, y) => w + (avv[k(x, y)] || 0), 0), 0);
        m.push({ a1, a2, b1, b2 });
      }
      if (sc < punti) { punti = sc; meglio = m; }
    }
    return meglio.map((x, j) => Object.assign({ fase: "turno", turno, ordine: j + 1, campo: j + 1 }, x));
  }
  function vincitoriTorneo(t) {
    if (t.formato !== "gironi") { const c = classificaSingoli(t)[0]; return c ? nomeIscr(t._i[c.id]) : ""; }
    const f = t.partite.find((p) => p.fase === "finale" && p.stato === "finita");
    if (f) return nomeIscr(t._i[!f.b1 || f.pa > f.pb ? f.a1 : f.b1]);
    const gir = [...new Set(t.iscritti.map((i) => i.girone).filter(Boolean))];
    if (gir.length === 1) { const c = classificaGirone(t, gir[0])[0]; return c ? nomeIscr(t._i[c.id]) : ""; }
    return "";
  }

  function partitaHTML(t, p, puo) {
    const fin = p.stato === "finita", live = p.stato === "in_corso", va = fin && (!p.b1 || p.pa > p.pb), vb = fin && p.b1 && p.pb > p.pa;
    const et = p.fase === "girone" ? "Girone " + p.girone : p.fase === "turno" ? "Turno " + p.turno : NOME_FASE[p.fase];
    if (!p.b1) return `<div class="tp bye"><div class="tp-testa"><span>${esc(et)}</span></div><div class="tp-riga w"><span>${esc(latoNomi(t, p, "a"))}</span><b>passa il turno</b></div></div>`;
    return `<${puo ? `button type="button" data-partita="${p.id}"` : "div"} class="tp${live ? " live" : ""}${fin ? " fin" : ""}">
      <div class="tp-testa"><span>${esc(et)}${p.campo ? " · Campo " + p.campo : ""}</span>${live ? `<em class="t-stato live"><i></i>In corso</em>` : fin ? `<em>Finita</em>` : puo ? `<em class="tp-segna">${ic("pencil")} Segna</em>` : ""}</div>
      <div class="tp-riga${va ? " w" : ""}"><span>${esc(latoNomi(t, p, "a"))}</span><b>${p.pa ?? "–"}</b></div>
      <div class="tp-riga${vb ? " w" : ""}"><span>${esc(latoNomi(t, p, "b"))}</span><b>${p.pb ?? "–"}</b></div></${puo ? "button" : "div"}>`;
  }
  function gironiHTML(t) {
    const gir = [...new Set(t.iscritti.map((i) => i.girone).filter(Boolean))].sort();
    return gir.map((g) => `<div class="scheda t-girone"><h2>Girone ${g}</h2><table class="t-tab"><thead><tr><th></th><th>Coppia</th><th>G</th><th>V</th><th>+/−</th></tr></thead><tbody>
      ${classificaGirone(t, g).map((s, i) => `<tr class="${i < t.qualificate ? "passa" : ""}${t.miei.includes(s.id) ? " io" : ""}"><td>${i + 1}</td><td>${esc(nomeIscr(t._i[s.id]))}</td><td>${s.g}</td><td><b>${s.v}</b></td><td>${s.gf - s.gs > 0 ? "+" : ""}${s.gf - s.gs}</td></tr>`).join("")}
      </tbody></table></div>`).join("") + `<p class="nota">In verde chi passa al tabellone. Pari vittorie: conta la differenza game, poi i game fatti, poi lo scontro diretto.</p>`;
  }
  function singoliHTML(t) {
    return `<div class="lista t-singoli">${classificaSingoli(t).map((r, i) => `<div class="voce${t.miei.includes(r.id) ? " io" : ""}"><span class="c-n">${i + 1}</span><span class="nome"><b>${esc(nomeIscr(t._i[r.id]))}</b><small>${r.g} partite · ${r.v} vinte · ${r.pf - r.ps > 0 ? "+" : ""}${r.pf - r.ps}</small></span><span class="c-punti">${r.pf}<small>pt</small></span></div>`).join("")}</div>
      <p class="nota">Ogni punto fatto in partita va in classifica a te. Pari punti: conta la differenza, poi le vittorie.</p>`;
  }
  function tabelloneHTML(t, puo) {
    const ko = t.partite.filter((p) => FASI_KO.includes(p.fase));
    if (!ko.length) return `<p class="vuoto-msg">Il tabellone parte quando finiscono i gironi: passano le prime ${t.qualificate} di ogni girone.</p>`;
    return FASI_KO.filter((f) => ko.some((p) => p.fase === f)).map((f) => `<h2>${NOME_FASE[f]}</h2><div class="tp-lista">${ko.filter((p) => p.fase === f).sort((a, b) => a.ordine - b.ordine).map((p) => partitaHTML(t, p, puo(p))).join("")}</div>`).join("");
  }

  const schedaTorneo = {};
  let clickPartita = () => {};
  async function vTorneo(cod, tv) {
    const t = await rpc("torneo_vedi", { p_codice: cod });
    t._i = Object.fromEntries(t.iscritti.map((i) => [i.id, i]));
    if (tv) return tvTorneo(t);
    const ges = t.gestore, miei = new Set(t.miei);
    const puo = (p) => t.stato === "in_corso" && p.b1 && (ges || [p.a1, p.a2, p.b1, p.b2].some((x) => miei.has(x)));
    const gironi = t.formato === "gironi";
    const schede = t.stato === "iscrizioni" ? [] : gironi ? [["diretta", "Diretta"], ["gironi", "Gironi"], ["tabellone", "Tabellone"]] : [["diretta", "Diretta"], ["classifica", "Classifica"], ["turni", "Turni"]];
    let sch = schedaTorneo[cod] && schede.some((s) => s[0] === schedaTorneo[cod]) ? schedaTorneo[cod] : (schede[0] || [""])[0];
    if (t.stato === "finito" && !schedaTorneo[cod]) sch = gironi ? (t.partite.some((p) => p.fase === "finale") ? "tabellone" : "gironi") : "classifica";
    const inCorso = t.partite.filter((p) => p.stato === "in_corso"), prossime = t.partite.filter((p) => p.stato === "da_giocare" && p.b1).sort((a, b) => FASI_KO.indexOf(a.fase) - FASI_KO.indexOf(b.fase) || a.turno - b.turno || a.ordine - b.ordine);
    const finite = t.partite.filter((p) => p.stato === "finita" && p.b1).sort((a, b) => new Date(b.aggiornata) - new Date(a.aggiornata));
    const n = t.iscritti.length, pieno = n >= t.max_iscritti;
    const io = t.iscritti.find((i) => miei.has(i.id));
    // azioni del gestore quando il torneo è in corso
    let azione = "";
    if (ges && t.stato === "in_corso") {
      if (gironi) {
        const gir = t.partite.filter((p) => p.fase === "girone"), ko = t.partite.filter((p) => FASI_KO.includes(p.fase));
        if (!ko.length && gir.length && gir.every((p) => p.stato === "finita")) azione = `<button class="btn" id="t-tabellone">${ic("trophy")} Gironi finiti: crea il tabellone</button>`;
        else if (prossimoTabellone(t)) azione = `<button class="btn" id="t-avanza">${ic("arrow")} Crea ${NOME_FASE[prossimoTabellone(t)[0].fase].toLowerCase()}</button>`;
        else if (ko.some((p) => p.fase === "finale" && p.stato === "finita")) azione = `<button class="btn verde" id="t-chiudi">${ic("crown")} Finale finita: chiudi il torneo</button>`;
      } else {
        const fatte = t.partite.filter((p) => p.fase === "turno"), ultimo = fatte.length ? Math.max(...fatte.map((p) => p.turno)) : 0;
        const finito = fatte.filter((p) => p.turno === ultimo).every((p) => p.stato === "finita");
        azione = finito ? `<button class="btn" id="t-turno">${ic("rotate")} Genera il turno ${ultimo + 1}</button><button class="btn vuoto" id="t-chiudi">${ic("crown")} Chiudi il torneo e premia</button>`
          : `<p class="nota centro">Turno ${ultimo} in corso: quando tutte le partite sono finite potrai generare il turno ${ultimo + 1}.</p>`
            + (fatte.filter((p) => p.turno === ultimo).every((p) => p.stato === "da_giocare") ? `<button class="btn vuoto piccolo" id="t-rifai">Rifai il turno ${ultimo} (non è ancora iniziato)</button>` : "");
      }
    }
    vista.innerHTML = `
      ${t.membro || ges ? `<p class="contesto"><a href="#/circolo/${t.circolo.id}${ges ? "/gestione/tornei" : ""}">‹ ${esc(t.circolo.nome)}</a></p>` : ""}
      <section class="t-eroe">
        <div class="t-eroe-testa">${logoCircolo(t.circolo, "mini")}<span class="t-circ">${esc(t.circolo.nome)}</span>${statoTorneo(t)}</div>
        <h1>${esc(t.nome)}</h1>
        <p class="t-info">${esc(FORMATI[t.formato].n)} · ${esc(quandoTorneo(t))}</p>
        ${t.vincitori ? `<p class="t-vince">${ic("crown")} Vincono <b>${esc(t.vincitori)}</b></p>` : ""}
        ${t.premi || t.quota ? `<p class="t-premi">${t.premi ? `${ic("gift")} ${esc(t.premi)}` : ""}${t.premi && t.quota ? " · " : ""}${t.quota ? esc(t.quota) : ""}</p>` : ""}
      </section>
      ${azione}
      ${t.stato === "iscrizioni" ? iscrizioniHTML(t, ges, io, n, pieno) : `
        <div class="segmenti t-schede" role="tablist">${schede.map(([k, nn]) => `<button type="button" role="tab" data-sch="${k}" aria-selected="${k === sch}">${nn}${k === "diretta" && inCorso.length ? ` <i class="pallino"></i>` : ""}</button>`).join("")}</div>
        <div class="t-corpo">${
          sch === "diretta" ? `${io && t.stato === "in_corso" ? `<p class="nota">Stai giocando: tocca la tua partita per segnare il punteggio, anche mentre giochi.</p>` : ""}
            ${inCorso.length ? `<h2>In campo ora</h2><div class="tp-lista">${inCorso.map((p) => partitaHTML(t, p, puo(p))).join("")}</div>` : ""}
            ${prossime.length ? `<h2>Prossime</h2><div class="tp-lista">${prossime.slice(0, ges ? 40 : 8).map((p) => partitaHTML(t, p, puo(p))).join("")}</div>` : ""}
            ${finite.length ? `<h2>Ultimi risultati</h2><div class="tp-lista">${finite.slice(0, 6).map((p) => partitaHTML(t, p, puo(p))).join("")}</div>` : ""}
            ${!inCorso.length && !prossime.length && !finite.length ? `<p class="vuoto-msg">Ancora nessuna partita.</p>` : ""}`
          : sch === "gironi" ? gironiHTML(t)
          : sch === "tabellone" ? tabelloneHTML(t, puo)
          : sch === "classifica" ? singoliHTML(t)
          : [...new Set(t.partite.map((p) => p.turno))].sort((a, b) => b - a).map((k) => { const ps = t.partite.filter((p) => p.turno === k); const ri = t.iscritti.filter((i) => !ps.some((p) => [p.a1, p.a2, p.b1, p.b2].includes(i.id)));
              return `<h2>Turno ${k}</h2><div class="tp-lista">${ps.map((p) => partitaHTML(t, p, puo(p))).join("")}</div>${ri.length ? `<p class="nota">Riposano: ${ri.map((i) => esc(i.nome1)).join(", ")}</p>` : ""}`; }).join("")
        }</div>`}
      <div class="scheda t-segui"><h2>Segui in diretta</h2>
        <p class="nota">Il link apre il torneo su qualsiasi telefono, anche senza app: tabellone e risultati si aggiornano da soli.</p>
        <div class="riga">${tastiCondividi(`${t.nome} · ${t.circolo.nome}: segui il torneo in diretta 👉`, linkTorneo(t.codice), false, "Condividi il link")}</div>
        ${ges ? `<div class="riga"><a class="btn vuoto piccolo" href="#/torneo/${t.codice}/tv" id="t-tv">${ic("play")} Schermo TV del torneo</a><button type="button" class="btn vuoto piccolo" id="t-qr">QR del torneo</button>${t.stato !== "finito" ? `<button type="button" class="btn vuoto piccolo" id="t-modifica">${ic("pencil")} Modifica</button>` : ""}</div>` : ""}
      </div>
      ${ges && t.stato === "iscrizioni" ? `<button class="btn rosso" id="t-annulla">Annulla il torneo</button>` : ""}`;

    // --- eventi
    $$("[data-sch]").forEach((b) => (b.onclick = () => { schedaTorneo[cod] = b.dataset.sch; mostra(); }));
    vista.removeEventListener("click", clickPartita);
    clickPartita = (e) => { const b = e.target.closest("[data-partita]"); if (b && location.hash.startsWith("#/torneo/")) segnaRisultato(t, t.partite.find((p) => p.id === b.dataset.partita)); };
    vista.addEventListener("click", clickPartita);
    const conferma = async (titolo, testo, ok) => chiedi({ titolo, testo, ok });
    const invia = async (fn, args, msg) => { try { await rpc(fn, args); vibra(30); avviso(msg); mostra(); } catch (er) { avviso(errore(er), true); } };
    if ($("#t-tabellone")) $("#t-tabellone").onclick = async () => {
      const ps = creaTabellone(t); if (!ps.length) return avviso("Servono almeno 2 coppie qualificate", true);
      if (await conferma("Creiamo il tabellone?", `${ps.filter((p) => p.b1).length} partite di ${NOME_FASE[ps[0].fase].toLowerCase()}:<br>${ps.map((p) => p.b1 ? `${esc(latoNomi(t, p, "a"))} – ${esc(latoNomi(t, p, "b"))}` : `${esc(latoNomi(t, p, "a"))} passa il turno`).join("<br>")}`, "Crea il tabellone"))
        invia("torneo_aggiungi", { p_torneo: t.id, p_partite: ps }, "Tabellone creato: i giocatori sono avvisati");
    };
    if ($("#t-avanza")) $("#t-avanza").onclick = async () => {
      const ps = prossimoTabellone(t);
      if (await conferma(`${NOME_FASE[ps[0].fase]}`, ps.map((p) => `${esc(latoNomi(t, p, "a"))} – ${esc(latoNomi(t, p, "b"))}`).join("<br>"), "Crea"))
        invia("torneo_aggiungi", { p_torneo: t.id, p_partite: ps }, `${NOME_FASE[ps[0].fase]}: giocatori avvisati`);
    };
    if ($("#t-turno")) $("#t-turno").onclick = async () => {
      const ps = prossimoTurno(t); if (!ps.length) return avviso("Servono almeno 4 giocatori", true);
      const ri = t.iscritti.filter((i) => !ps.some((p) => [p.a1, p.a2, p.b1, p.b2].includes(i.id)));
      if (await conferma(`Turno ${ps[0].turno}`, ps.map((p) => `<b>Campo ${p.campo}</b>: ${esc(latoNomi(t, p, "a"))} – ${esc(latoNomi(t, p, "b"))}`).join("<br>") + (ri.length ? `<br>Riposano: ${ri.map((i) => esc(i.nome1)).join(", ")}` : ""), "Via al turno"))
        invia("torneo_aggiungi", { p_torneo: t.id, p_partite: ps }, `Turno ${ps[0].turno} partito: i giocatori sono avvisati`);
    };
    if ($("#t-rifai")) $("#t-rifai").onclick = async () => {
      const ultimo = Math.max(...t.partite.filter((p) => p.fase === "turno").map((p) => p.turno));
      if (await chiedi({ titolo: `Rifare il turno ${ultimo}?`, testo: "Le sue partite spariscono e puoi generarlo di nuovo.", ok: "Rifai il turno", pericolo: true })) invia("torneo_togli_turno", { p_torneo: t.id, p_fase: "turno", p_turno: ultimo }, "Turno tolto: generalo di nuovo");
    };
    if ($("#t-chiudi")) $("#t-chiudi").onclick = async () => {
      const v = vincitoriTorneo(t);
      const scelto = await chiedi({ titolo: "Chiudere il torneo?", testo: `I giocatori ricevono la classifica finale.${v ? ` Vincono: <b>${esc(v)}</b>` : ""}`, ok: "Chiudi il torneo" });
      if (scelto) invia("torneo_chiudi", { p_torneo: t.id, p_vincitori: v }, "Torneo chiuso: complimenti!");
    };
    if ($("#t-annulla")) $("#t-annulla").onclick = async () => { if (await chiedi({ titolo: "Annullare il torneo?", testo: "Gli iscritti con l'app ricevono un avviso.", ok: "Annulla il torneo", annulla: "Indietro", pericolo: true })) { try { await rpc("torneo_annulla", { p_torneo: t.id }); avviso("Torneo annullato"); vai("#/circolo/" + t.circolo.id + "/gestione/tornei"); } catch (er) { avviso(errore(er), true); } } };
    if ($("#t-modifica")) $("#t-modifica").onclick = () => moduloTorneo(t.circolo.id, t);
    if ($("#t-qr")) $("#t-qr").onclick = async () => {
      const { el } = foglio(`<div class="riga fra"><h2>QR del torneo</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div><p class="foglio-testo">Mettilo sul tabellone del circolo: chi lo inquadra ${t.stato === "iscrizioni" ? "si iscrive" : "segue i risultati in diretta"}.</p><div class="c-qr" id="t-qr-img"></div><p class="g-link">${esc(linkTorneo(t.codice))}</p>`);
      try { $("#t-qr-img", el).appendChild(await disegnaQR(linkTorneo(t.codice), 520)); } catch (e) { $("#t-qr-img", el).textContent = "QR non disponibile"; }
    };
    attivaIscrizioni(t, ges, io);
    // diretta: si aggiorna da sola ogni 15 secondi (solo se nessun pannello è aperto)
    if (t.stato === "in_corso") {
      let ultimo = t.aggiornato;
      TIMER = setInterval(async () => {
        if (document.hidden || document.body.classList.contains("foglio-aperto") || !location.hash.startsWith("#/torneo/")) return;
        try { const n2 = await rpc("torneo_vedi", { p_codice: cod }); if (n2.aggiornato !== ultimo) { ultimo = n2.aggiornato; const y = scrollY; await mostra(); scrollTo(0, y); } } catch (e) {}
      }, 15000);
    }
  }

  function iscrizioniHTML(t, ges, io, n, pieno) {
    const coppie = t.formato === "gironi";
    const listaGes = `<h2>${FORMATI[t.formato].iscr} iscritt${coppie ? "e" : "i"} <span class="conta">${n}/${t.max_iscritti}</span></h2>
      <p class="nota">In ordine di forza: ${coppie ? "le prime finiscono in gironi diversi, come teste di serie" : "serve a fare il primo turno equilibrato"}. Tocca il livello per cambiarlo, le frecce per spostare.</p>
      <div class="lista t-iscritti t-ges">${ordineIscr(t).map((i, k, a) => { const f = fasciaDi(i.livello); return `<div class="voce"><span class="c-n">${k + 1}</span><span class="nome"><b>${esc(nomeIscr(i))}</b>${i.registrati ? `<small>${i.registrati === 2 || !coppie ? "su Tabellino" : "1 su Tabellino"}</small>` : `<small>iscritt${coppie ? "a" : "o"} dal circolo</small>`}</span>
        <button type="button" class="t-liv${f ? "" : " vuoto"}" data-fascia="${i.id}">${f ? f.n : "Livello?"}</button>
        <span class="t-sposta"><button type="button" data-su="${k}" aria-label="Più su"${k ? "" : " disabled"}>▲</button><button type="button" data-giu="${k}" aria-label="Più giù"${k < a.length - 1 ? "" : " disabled"}>▼</button></span>
        <button type="button" class="btn vuoto piccolo" data-togli="${i.id}" aria-label="Togli">✕</button></div>`; }).join("") || `<p class="vuoto-msg">Ancora nessuno: condividi il link o il QR.</p>`}</div>`;
    const lista = `<h2>${FORMATI[t.formato].iscr} iscritt${coppie ? "e" : "i"} <span class="conta">${n}/${t.max_iscritti}</span></h2>
      <div class="lista t-iscritti">${t.iscritti.map((i, k) => `<div class="voce${io && io.id === i.id ? " io" : ""}"><span class="c-n">${k + 1}</span><span class="nome"><b>${esc(nomeIscr(i))}</b>${i.registrati ? `<small>${i.registrati === 2 || !coppie ? "su Tabellino" : "1 su Tabellino"}</small>` : `<small>iscritt${coppie ? "a" : "o"} dal circolo</small>`}</span>
        ${ges || (io && io.id === i.id) ? `<button type="button" class="btn vuoto piccolo" data-togli="${i.id}" aria-label="Togli">✕</button>` : ""}</div>`).join("") || `<p class="vuoto-msg">Ancora nessuno: condividi il link o il QR.</p>`}</div>`;
    const minimo = coppie ? 3 : 4;
    if (ges) return `
      <form class="scheda modulo" id="t-aggiungi"><h2>Iscrivi ${coppie ? "una coppia" : "un giocatore"}</h2>
        <p class="nota">Scrivi i nomi. Se il giocatore è iscritto al circolo, sceglilo dal suggerimento: riceverà gli avvisi delle sue partite.</p>
        <div class="riga due"><input type="text" name="n1" list="t-nomi" maxlength="40" placeholder="${coppie ? "Giocatore 1" : "Nome e cognome"}" required>${coppie ? `<input type="text" name="n2" list="t-nomi" maxlength="40" placeholder="Giocatore 2" required>` : ""}</div>
        <datalist id="t-nomi"></datalist>
        <div class="campo"><span class="et">Livello ${coppie ? "della coppia " : ""}(facoltativo: per chi è su Tabellino lo calcoliamo noi)</span>${fasceChips("t-fasce")}</div>
        <button class="btn vuoto" ${pieno ? "disabled" : ""}>${ic("plus")} ${pieno ? "Torneo pieno" : "Aggiungi"}</button></form>
      ${listaGes}
      <button class="btn" id="t-avvia" ${n < minimo ? "disabled" : ""}>${ic("zap")} ${n < minimo ? `Servono almeno ${minimo} ${coppie ? "coppie" : "giocatori"}` : coppie ? "Chiudi le iscrizioni e crea i gironi" : "Chiudi le iscrizioni e genera il 1° turno"}</button>`;
    let cta = "";
    if (io) cta = `<div class="scheda chiara"><p><b>Sei iscritto!</b> ${coppie ? `In coppia con ${esc(io.nome2 || "")}. ` : ""}Quando il torneo parte ti avvisiamo con campo e avversari.</p></div>`;
    else if (!t.iscrizioni_aperte) cta = `<p class="nota centro">Iscrizioni in reception: chiedi al circolo.</p>`;
    else if (pieno) cta = `<p class="nota centro">Il torneo è pieno.</p>`;
    else if (!t.loggato) cta = `<button class="btn" id="t-entra">${ic("trophy")} Iscriviti al torneo</button><p class="nota centro">Ti chiediamo solo nome ed email (o Google/Apple). Niente da installare.</p>`;
    else if (!t.membro) cta = `<div class="scheda c-patto"><p>Per iscriverti entri nella classifica di <b>${esc(t.circolo.nome)}</b>: il tuo nome e i risultati delle partite del circolo saranno visibili agli altri iscritti e al gestore. Puoi uscire quando vuoi.</p></div><button class="btn" id="t-entra-c">${ic("trophy")} Entra nel circolo e iscriviti</button>`;
    else cta = `<form class="scheda modulo" id="t-mi-iscrivo"><h2>Iscriviti</h2>${coppie ? `<label class="campo">Il tuo compagno<input type="text" name="comp" list="t-nomi" maxlength="40" placeholder="Nome del compagno" required></label><datalist id="t-nomi"></datalist><p class="nota">Se è iscritto al circolo sceglilo dal suggerimento: riceverà anche lui gli avvisi.</p>` : `<p class="nota">A ogni turno cambi compagno: ti iscrivi da solo.</p>`}<button class="btn">${ic("check")} Mi iscrivo</button></form>`;
    return `${t.note ? `<p class="sotto">${esc(t.note)}</p>` : ""}${cta}${lista}`;
  }
  async function attivaIscrizioni(t, ges, io) {
    const coppie = t.formato === "gironi";
    let nomi = [];
    if ($("#t-nomi") && (t.membro || ges)) { try { nomi = await rpc("circolo_nomi", { p_circolo: t.circolo.id }); $("#t-nomi").innerHTML = nomi.map((x) => `<option value="${esc(x.nome)}">`).join(""); } catch (e) {} }
    const idDi = (nome) => { const v = nome.trim().toLowerCase(), m = nomi.filter((x) => x.nome.toLowerCase() === v); return m.length === 1 ? m[0].id : null; };
    if ($("#t-aggiungi")) $("#t-aggiungi").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const fk = $('#t-fasce [aria-pressed="true"]'), liv = fk ? LIV_FASCIA[fk.dataset.fk] : null;
      try { await rpc("torneo_iscrivi", { p_torneo: t.id, p_nome1: f.n1.value, p_nome2: coppie ? f.n2.value : null, p_gioc1: idDi(f.n1.value), p_gioc2: coppie ? idDi(f.n2.value) : null, p_livello: liv }); vibra(); avviso("Iscritto"); mostra(); } catch (er) { avviso(errore(er), true); }
    };
    if ($("#t-fasce")) $("#t-fasce").onclick = (e) => { const b = e.target.closest("[data-fk]"); if (!b) return; const on = b.getAttribute("aria-pressed") !== "true"; $$("#t-fasce [data-fk]").forEach((x) => x.setAttribute("aria-pressed", x === b && on)); vibra(); };
    $$("[data-fascia]").forEach((b) => (b.onclick = () => {
      const i = t.iscritti.find((x) => x.id === b.dataset.fascia), f = fasciaDi(i.livello);
      const { el, chiudi } = foglio(`<div class="riga fra"><h2>${esc(nomeIscr(i))}</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
        <p class="foglio-testo">${i.registrati ? "Il livello viene da Tabellino. Se sai che giocano meglio o peggio, correggilo." : "Non sono su Tabellino: scegli tu quanto sono forti."} L'ordine delle teste di serie torna quello per livello.</p>
        ${fasceChips("f-fasce", f && f.k)}`);
      $("#f-fasce", el).onclick = async (e) => {
        const c = e.target.closest("[data-fk]"); if (!c) return;
        try { await rpc("torneo_livello_coppia", { p_iscritto: i.id, p_livello: LIV_FASCIA[c.dataset.fk] }); vibra(); chiudi(); avviso("Livello cambiato"); mostra(); } catch (er) { avviso(errore(er), true); }
      };
    }));
    $$("[data-su],[data-giu]").forEach((b) => (b.onclick = async () => {
      const ids = ordineIscr(t).map((i) => i.id), k = +(b.dataset.su ?? b.dataset.giu), j = b.dataset.su != null ? k - 1 : k + 1;
      [ids[k], ids[j]] = [ids[j], ids[k]];
      try { await rpc("torneo_ordina", { p_torneo: t.id, p_ordine: ids }); vibra(); mostra(); } catch (er) { avviso(errore(er), true); }
    }));
    $$("[data-togli]").forEach((b) => (b.onclick = async () => {
      if (!(await chiedi({ titolo: "Togliere l'iscrizione?", ok: "Togli", pericolo: true }))) return;
      try { await rpc("torneo_togli", { p_iscritto: b.dataset.togli }); avviso("Iscrizione tolta"); mostra(); } catch (er) { avviso(errore(er), true); }
    }));
    if ($("#t-entra")) $("#t-entra").onclick = () => { memo.set("dopo", "#/torneo/" + t.codice); memo.set("benvenuto", "1"); vai("#/"); };
    if ($("#t-entra-c")) $("#t-entra-c").onclick = async () => { try { await rpc("entra_circolo", { p_slug: t.circolo.slug, p_fonte: "torneo" }); await carica(); avviso("Sei nel circolo: ora iscriviti"); mostra(); } catch (er) { avviso(errore(er), true); } };
    if ($("#t-mi-iscrivo")) $("#t-mi-iscrivo").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try { await rpc("torneo_mi_iscrivo", { p_torneo: t.id, p_compagno: coppie ? f.comp.value : null, p_compagno_id: coppie ? idDi(f.comp.value) : null }); vibra(30); avviso("Iscritto! Ti avvisiamo quando si parte"); mostra(); } catch (er) { avviso(errore(er), true); }
    };
    if ($("#t-avvia")) $("#t-avvia").onclick = async () => {
      if (coppie) {
        const { gironi, partite } = creaGironi(t), gir = [...new Set(Object.values(gironi))].sort();
        const testo = gir.map((g) => `<b>Girone ${g}</b>: ${t.iscritti.filter((i) => gironi[i.id] === g).map((i) => esc(nomeIscr(i))).join(", ")}`).join("<br>") + `<br><br>${partite.length} partite, poi il tabellone con le prime ${t.qualificate} di ogni girone. I gironi sono fatti per livello, così sono equilibrati.`;
        if (await chiedi({ titolo: "Si parte!", testo, ok: "Avvia il torneo" })) { try { await rpc("torneo_avvia", { p_torneo: t.id, p_gironi: gironi, p_partite: partite }); vibra(40); avviso("Torneo partito: i giocatori sono avvisati"); mostra(); } catch (er) { avviso(errore(er), true); } }
      } else {
        const ps = prossimoTurno(t), ri = t.iscritti.filter((i) => !ps.some((p) => [p.a1, p.a2, p.b1, p.b2].includes(i.id)));
        if (await chiedi({ titolo: "Turno 1", testo: ps.map((p) => `<b>Campo ${p.campo}</b>: ${esc(latoNomi(t, p, "a"))} – ${esc(latoNomi(t, p, "b"))}`).join("<br>") + (ri.length ? `<br>Riposano: ${ri.map((i) => esc(i.nome1)).join(", ")}` : ""), ok: "Avvia il torneo" })) {
          try { await rpc("torneo_avvia", { p_torneo: t.id, p_gironi: {}, p_partite: ps }); vibra(40); avviso("Torneo partito: i giocatori sono avvisati"); mostra(); } catch (er) { avviso(errore(er), true); }
        }
      }
    };
  }

  // segna il punteggio: a ogni tocco, anche a partita in corso
  function segnaRisultato(t, p) {
    const sing = t.formato !== "gironi", max = t.punti_partita;
    let a = p.pa ?? 0, b = p.pb ?? 0, toccatoB = p.pb != null;
    const { el, chiudi } = foglio(`
      <div class="riga fra"><h2>${p.fase === "girone" ? "Girone " + p.girone : p.fase === "turno" ? "Turno " + p.turno : NOME_FASE[p.fase]}${p.campo ? " · Campo " + p.campo : ""}</h2><button type="button" class="foglio-x" data-chiudi aria-label="Chiudi">✕</button></div>
      <p class="foglio-testo">${sing ? `Partita a ${max} punti: scrivi i punti di una coppia, l'altra si completa da sola.` : `Set a ${max} game (tie-break sul ${max} pari).`}</p>
      <div class="sr">${["a", "b"].map((k) => `<div class="sr-riga"><span>${esc(latoNomi(t, p, k))}</span><div class="sr-num"><button type="button" data-meno="${k}" aria-label="Meno">−</button><b id="sr-${k}">0</b><button type="button" data-piu="${k}" aria-label="Più">+</button></div></div>`).join("")}</div>
      ${!sing ? `<div class="chips sr-veloci">${[[max, 0], [max, 1], [max, 2], [max, 3], [max, 4], [max + 1, max - 1], [max + 1, max]].map(([x, y]) => `<button type="button" class="chip num" data-v="${x}-${y}">${x}-${y}</button>`).join("")}<button type="button" class="chip num" data-inv>⇅ inverti</button></div>` : ""}
      <div class="foglio-azioni"><button type="button" class="btn verde" id="sr-fine">${ic("check")} Partita finita</button><button type="button" class="btn vuoto" id="sr-live"><i class="pallino"></i> Salva: è in corso</button>
        ${p.stato !== "da_giocare" && t.gestore ? `<button type="button" class="btn rosso piccolo" id="sr-azzera">Azzera</button>` : ""}</div>`, "foglio-sr");
    const dis = () => { $("#sr-a", el).textContent = a; $("#sr-b", el).textContent = b; };
    dis();
    el.addEventListener("click", (e) => {
      const m = e.target.closest("[data-meno]"), pi = e.target.closest("[data-piu]"), v = e.target.closest("[data-v]");
      if (m) { if (m.dataset.meno === "a") a = Math.max(0, a - 1); else { b = Math.max(0, b - 1); toccatoB = true; } }
      if (pi) { if (pi.dataset.piu === "a") a = Math.min(99, a + 1); else { b = Math.min(99, b + 1); toccatoB = true; } }
      if (sing && (m || pi) && (m || pi).dataset[m ? "meno" : "piu"] === "a" && !toccatoB && max) b = Math.max(0, max - a);
      if (v) { [a, b] = v.dataset.v.split("-").map(Number); }
      if (e.target.closest("[data-inv]")) [a, b] = [b, a];
      if (m || pi || v || e.target.closest("[data-inv]")) { vibra(); dis(); }
    });
    const salva = async (stato) => {
      try { await rpc("torneo_risultato", { p_partita: p.id, p_pa: a, p_pb: b, p_stato: stato }); chiudi(); vibra(30); avviso(stato === "finita" ? "Risultato salvato" : stato === "in_corso" ? "Punteggio aggiornato in diretta" : "Partita azzerata"); mostra(); }
      catch (er) { avviso(errore(er), true); }
    };
    $("#sr-fine", el).onclick = () => salva("finita");
    $("#sr-live", el).onclick = () => salva("in_corso");
    if ($("#sr-azzera", el)) $("#sr-azzera", el).onclick = () => salva("da_giocare");
  }

  // ---------- SCHERMO TV ----------
  function tvTesta(nome, logo, sotto) {
    return `<header class="tv-testa">${logoCircolo({ nome, logo })}<div><b>${esc(nome)}</b><span>${esc(sotto || "")}</span></div><img class="tv-marchio" src="img/marchio.png" alt=""><span class="tv-app">Tabellino</span></header>`;
  }
  async function tvQR(link, dove) { try { const cv = await disegnaQR(link, 300); $(dove).appendChild(cv); } catch (e) {} }
  function tvTorneo(t) {
    document.body.classList.add("modo-tv");
    const gironi = t.formato === "gironi", inCorso = t.partite.filter((p) => p.stato === "in_corso"), prossime = t.partite.filter((p) => p.stato === "da_giocare" && p.b1);
    const fin = t.partite.filter((p) => p.stato === "finita" && p.b1).sort((a, b) => new Date(b.aggiornata) - new Date(a.aggiornata)).slice(0, 4);
    const ko = t.partite.filter((p) => FASI_KO.includes(p.fase));
    vista.innerHTML = `<div class="tv">
      ${tvTesta(t.circolo.nome, t.circolo.logo, t.nome + " · " + FORMATI[t.formato].n)}
      <div class="tv-corpo">
        <section class="tv-col">${t.stato === "iscrizioni" ? `<h2>Iscritti ${t.iscritti.length}/${t.max_iscritti}</h2><div class="tv-lista">${t.iscritti.map((i) => `<div><span>${esc(nomeIscr(i))}</span></div>`).join("")}</div>`
          : gironi && ko.length ? `<h2>Tabellone</h2>${tabelloneHTML(t, () => false)}`
          : gironi ? `<h2>Gironi</h2>${gironiHTML(t)}`
          : `<h2>Classifica</h2><div class="tv-lista classifica">${classificaSingoli(t).slice(0, 12).map((r, i) => `<div><em>${i + 1}</em><span>${esc(nomeIscr(t._i[r.id]))}</span><b>${r.pf}</b></div>`).join("")}</div>`}</section>
        <section class="tv-col">
          ${t.vincitori ? `<div class="tv-vince">${ic("crown")}<span>Vincono</span><b>${esc(t.vincitori)}</b></div>` : ""}
          ${inCorso.length ? `<h2><i class="pallino"></i> In campo ora</h2><div class="tp-lista">${inCorso.map((p) => partitaHTML(t, p, false)).join("")}</div>` : ""}
          ${prossime.length ? `<h2>Prossime</h2><div class="tp-lista">${prossime.slice(0, 4).map((p) => partitaHTML(t, p, false)).join("")}</div>` : ""}
          ${fin.length && !t.vincitori ? `<h2>Ultimi risultati</h2><div class="tp-lista">${fin.map((p) => partitaHTML(t, p, false)).join("")}</div>` : ""}
          <div class="tv-qr"><div id="tv-qr"></div><p>${t.stato === "iscrizioni" ? "Inquadra e <b>iscriviti</b>" : "Inquadra e segui<br>il torneo sul telefono"}</p></div>
        </section>
      </div></div>`;
    tvQR(linkTorneo(t.codice), "#tv-qr");
    let ultimo = t.aggiornato;
    TIMER = setInterval(async () => { try { const n = await rpc("torneo_vedi", { p_codice: t.codice }); if (n.aggiornato !== ultimo) mostra(); } catch (e) {} }, 15000);
  }
  async function vTV(codice) {
    document.body.classList.add("modo-tv");
    const d = await rpc("circolo_tv", { p_codice: codice });
    const live = d.tornei.find((t) => t.stato === "in_corso");
    let tor = null;
    if (live) { try { tor = await rpc("torneo_vedi", { p_codice: live.codice }); tor._i = Object.fromEntries(tor.iscritti.map((i) => [i.id, i])); } catch (e) {} }
    const pannelli = [];
    pannelli.push(`<section class="tv-pan"><h2>Classifica di ${meseNome(d.mese)}</h2><div class="tv-lista classifica grande">${d.classifica.slice(0, 8).map((r, i) => `<div><em>${i + 1}</em><span>${esc(r.nome)}</span><small>${r.partite} partite · ${r.vinte} vinte</small><b>${fmtPunti(r.punti)}</b></div>`).join("") || `<p class="tv-vuoto">Il mese è appena iniziato: segna la prima partita!</p>`}</div></section>`);
    if (d.campi.length) pannelli.push(`<section class="tv-pan"><h2>Cerchiamo giocatori</h2><div class="tv-campi">${d.campi.map((c) => `<div><b>${esc(c.quando_it)}</b><span>${c.liberi === 1 ? "manca 1 giocatore" : `mancano ${c.liberi} giocatori`}${c.campo ? " · " + esc(c.campo) : ""}</span><small>${esc(fasciaTesto(c.liv_min, c.liv_max))}</small></div>`).join("")}</div><p class="tv-nota">Rispondi dall'app Tabellino o in reception</p></section>`);
    if (tor) {
      const inCorso = tor.partite.filter((p) => p.stato === "in_corso"), prossime = tor.partite.filter((p) => p.stato === "da_giocare" && p.b1).slice(0, 4);
      pannelli.push(`<section class="tv-pan"><h2><i class="pallino"></i> ${esc(tor.nome)}</h2><div class="tv-due"><div>${tor.formato === "gironi" ? (tor.partite.some((p) => FASI_KO.includes(p.fase)) ? tabelloneHTML(tor, () => false) : gironiHTML(tor)) : `<div class="tv-lista classifica">${classificaSingoli(tor).slice(0, 10).map((r, i) => `<div><em>${i + 1}</em><span>${esc(nomeIscr(tor._i[r.id]))}</span><b>${r.pf}</b></div>`).join("")}</div>`}</div>
        <div>${inCorso.length ? `<h3>In campo ora</h3><div class="tp-lista">${inCorso.map((p) => partitaHTML(tor, p, false)).join("")}</div>` : ""}${prossime.length ? `<h3>Prossime</h3><div class="tp-lista">${prossime.map((p) => partitaHTML(tor, p, false)).join("")}</div>` : ""}</div></div></section>`);
    }
    d.tornei.filter((t) => t.stato === "iscrizioni").forEach((t) => pannelli.push(`<section class="tv-pan tv-promo"><span class="tv-occhio">Prossimo torneo</span><h2>${esc(t.nome)}</h2><p>${esc(quandoTorneo(t))}</p><p class="tv-posti">${t.max_iscritti - t.iscritti > 0 ? `Ancora ${t.max_iscritti - t.iscritti} posti` : "Completo"}</p><div class="tv-qr grande"><div id="tvq-${t.codice}"></div><p>Inquadra e <b>iscriviti</b></p></div></section>`));
    let k = +(sessionStorage.getItem("tv_k") || 0) % pannelli.length;
    vista.innerHTML = `<div class="tv">${tvTesta(d.nome, d.logo, d.citta ? "Padel · " + d.citta : "Padel")}<div class="tv-giro">${pannelli[k]}</div>
      <footer class="tv-piede"><div id="tv-qr-c"></div><p><b>Entra nella classifica del circolo</b><span>Inquadra il QR: segni le partite e scali la classifica. Gratis.</span></p><div class="tv-punti">${pannelli.map((_, i) => `<i class="${i === k ? "on" : ""}"></i>`).join("")}</div></footer></div>`;
    tvQR(linkCircolo(d.slug, "tv"), "#tv-qr-c");
    d.tornei.filter((t) => t.stato === "iscrizioni").forEach((t) => { if ($("#tvq-" + t.codice)) tvQR(linkTorneo(t.codice), "#tvq-" + t.codice); });
    // a rotazione ogni 15 secondi, e ogni giro ricarica i dati
    TIMER = setInterval(() => { sessionStorage.setItem("tv_k", k + 1); mostra(); }, 15000);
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
    const WANSPORT = [`<option value="">Non ce l'ho</option>`].concat([["D0", "mai giocato"], ["C4", "principiante"], ["C3", "principiante / dilettante"], ["C2", "dilettante"], ["C1", "dilettante"], ["B4", "dilettante / intermedio"], ["B3", "intermedio"], ["B2", "intermedio"], ["B1", "intermedio"], ["A4", "avanzato"], ["A3", "avanzato"], ["A2", "avanzato / esperto"], ["A1", "esperto"]]
      .map(([v, d]) => `<option value="${v}">${v} · ${d}</option>`)).join("");
    const pt = [`<option value="">Non ce l'ho</option>`].concat(Array.from({ length: 15 }, (_, i) => `<option value="${i / 2}">${String(i / 2).replace(".", ",")}</option>`)).join("");
    vista.innerHTML = `<p class="occhiello">Livello di partenza</p><h1>Come<br><em>giochi?</em></h1>
      <p class="sotto">Un minuto di domande per farti partire dal livello giusto. Rispondi sinceramente: dopo qualche partita conteranno solo i risultati, e chi si sopravvaluta scende in fretta.</p>
      <div class="scheda"><h2>Hai già un livello?</h2>
        <label class="campo">Livello Playtomic<select id="q-playtomic">${pt}</select></label>
        <label class="campo">Livello Wansport<select id="q-wansport">${WANSPORT}</select></label>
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
    const conLivello = () => $("#q-playtomic").value !== "" || $("#q-wansport").value !== "" || $("#q-fitp").value !== "";
    const aggiorna = () => { $("#questionario").hidden = conLivello(); };
    $("#q-playtomic").onchange = aggiorna; $("#q-wansport").onchange = aggiorna; $("#q-fitp").onchange = aggiorna;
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
      if (conLivello()) return invia({ playtomic: $("#q-playtomic").value, wansport: $("#q-wansport").value || null, fitp: $("#q-fitp").value || null });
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
  const PASSI_HOME_IOS = `<ol class="passi">
          <li>Tocca il tasto <b>Condividi</b> ${ICO_CONDIVIDI} nella barra di Safari<small>Sugli iPhone più recenti è dentro il tasto <b>•••</b> in basso a destra</small></li>
          <li>Scorri e tocca <b>Aggiungi alla schermata Home</b><small>Se non lo vedi, tocca prima «Mostra altro»</small></li>
          <li>Tocca <b>Aggiungi</b> in alto a destra</li>
          <li>Apri Tabellino <b>dall'icona sulla Home</b>: entri già col tuo account</li></ol>`;
  async function vInstalla() {
    let corpo;
    if (INSTALLATA) {
      corpo = `<div class="scheda"><p><b>Fatto: stai già usando l'app dalla Home.</b> 🎉</p></div>${bloccoPush()}`;
    } else if (STORE_MIO) {
      const conHome = IOS && !IN_APP;
      if (conHome) await assicuraPonte();
      corpo = `<div class="scheda"><p><b>Tabellino è su ${STORE_MIO.nome}.</b> È gratis: scaricala ed entra con lo stesso account che usi qui, ritrovi partite, livello e amici.</p>${btnStore()}</div>
        ${conHome ? `<details class="scheda"><summary><b>Preferisci non scaricarla?</b> Mettila sulla Home</summary>${PASSI_HOME_IOS}</details>` : ""}`;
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
      corpo = `<div class="scheda">${PASSI_HOME_IOS}</div>
        <div class="freccia-giu" aria-hidden="true">↓</div>`;
    } else {
      corpo = `<div class="scheda"><p>Tabellino è fatto per il telefono: apri <b>quintoincampo.it/app</b> dal cellulare e mettilo sulla Home.</p></div>`;
    }
    vista.innerHTML = `<p class="occhiello">Installa</p><h1>Tabellino<br><em>${STORE_MIO ? "sul telefono." : "sulla Home."}</em></h1>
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
    if (FM) {
      const { token } = await FM.getToken();
      if (!token) throw new Error("Notifiche non disponibili, riprova più tardi");
      memo.set("fcm", token);
      await rpc("salva_push", { p_endpoint: "fcm:" + token, p_p256dh: "fcm", p_auth: "fcm" });
      return;
    }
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
    if (!PUSH_OK) { avviso(STORE_MIO ? "Scarica l'app da " + STORE_MIO.nome + " e attiva le notifiche da lì" : IOS && !INSTALLATA ? "Prima metti Tabellino sulla Home, poi attiva le notifiche dall'app" : "Questo telefono non supporta le notifiche", true); return false; }
    const perm = FM ? ((await FM.requestPermissions()).receive === "granted" ? "granted" : "denied") : await Notification.requestPermission();
    if (FM) PERM_NATIVO = perm;
    if (perm !== "granted") { avviso("Notifiche non attivate: puoi cambiarlo dalle impostazioni del telefono", true); return false; }
    try { await iscriviPush(); avviso("Notifiche attive 🔔"); return true; } catch (e) { avviso(errore(e), true); return false; }
  }
  async function disattivaPush() {
    if (FM) {
      const t = memo.get("fcm");
      if (t) { try { await rpc("togli_push", { p_endpoint: "fcm:" + t }); } catch (e) {} }
      try { await FM.deleteToken(); } catch (e) {}
      PERM_NATIVO = "default"; avviso("Notifiche spente"); return;
    }
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) { try { await rpc("togli_push", { p_endpoint: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); }
    avviso("Notifiche spente");
  }
  function bloccoPush() {
    if (!PUSH_OK) return IOS && !INSTALLATA ? `<div class="scheda"><h2>Notifiche sul telefono</h2><p class="nota">${STORE_MIO ? `Su iPhone le notifiche arrivano con l'app. <a href="#/installa">Scaricala da ${STORE_MIO.nome}</a>` : `Su iPhone le notifiche arrivano solo se Tabellino è sulla Home. <a href="#/installa">Mettilo sulla Home</a>`}</p></div>` : "";
    const st = permessoPush();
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
    ["prima_vittoria", "trophy", "Prima vittoria", "Vinci la tua prima partita"],
    ["partite_10", "ball", "10 partite", "Gioca 10 partite confermate"],
    ["serie_5", "flame", "In fiamme", "5 vittorie di fila"],
    ["rimonta", "rotate", "Rimonta", "Vinci dopo aver perso il primo set"],
    ["cappotto", "zero", "Cappotto", "Vinci un set 6-0"],
    ["impresa", "zap", "Impresa", "Vinci da sfavorito (meno del 35% nel pronostico)"],
    ["re_tiebreak", "crown", "Re del tie-break", "Vinci 5 set al tie-break"],
    ["coppia_fissa", "handshake", "Coppia fissa", "10 partite con lo stesso compagno"],
    ["mese_imbattuto", "shield", "Mese da imbattuto", "Almeno 5 partite in un mese senza sconfitte"],
    ["partite_50", "medal", "50 partite", "Gioca 50 partite confermate"],
    ["partite_100", "hundred", "100 partite", "Gioca 100 partite confermate"],
    ["livello_buono", "trend", "Livello Buono", "Arriva a 1100 di livello"],
    ["livello_avanzato", "rocket", "Livello Avanzato", "Arriva a 1250 di livello"],
    ["livello_fortissimo", "gem", "Fortissimo", "Arriva a 1400 di livello"],
    ["migliore_5", "crown", "Migliore in campo", "Scelto migliore in campo 5 volte"],
    ["migliore_20", "crown", "Leader", "Scelto migliore in campo 20 volte"],
  ];
  function traguardi(bdg, mio, prog) {
    const presi = new Map((bdg || []).map((b) => [b.tipo, b.quando]));
    const lista = mio ? BADGE : BADGE.filter((b) => presi.has(b[0]));
    if (!lista.length) return "";
    return `<div class="scheda"><div class="riga fra"><h2>Traguardi</h2><span class="nota">${presi.size} su ${BADGE.length}</span></div>
      <div class="badge-griglia">${lista.map(([k, ico, tit, desc]) => {
        const q = presi.get(k);
        const pr = !q && prog && prog[k];
        return `<div class="badge${q ? "" : " spento"}" title="${esc(desc)}"><span>${ic(ico)}</span><b>${tit}</b><small>${q ? "il " + dataIt(q.slice(0, 10)) : esc(desc)}</small>${pr && pr[0] > 0 ? barra(pr[0], pr[1], true) : ""}</div>`;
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
    vista.innerHTML = `<p class="occhiello">Solo per te</p><h1>Segnalazioni<br><em>da controllare.</em></h1><a class="btn vuoto" href="#/numeri">📊 I numeri di Tabellino</a><a class="btn vuoto" href="#/circoli">🏟️ Circoli</a>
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
      ["partite", "ball", "Segnare una partita", `
        <p>Tocca la <b>pallina gialla</b> in basso. Sul campo disegnato tocca un posto e scegli chi giocava lì: ognuno al suo lato, destra o sinistra. Per correggere tocca il posto e usa <b>Togli</b>, oppure <b>Sposta</b> e poi il posto dove deve andare. «Inverti» scambia destra e sinistra di una coppia. Chi non usa ancora l'app lo aggiungi con il nome: è un <b>ospite</b>.</p>
        <p>Il punteggio si mette set per set, anche con i tasti veloci (6-4, 7-5…). Se un set finisce 7-6 compare il <b>tie-break</b>: tocca il punteggio (7-5, 7-3…) o scrivilo se è finito ai vantaggi.</p>
        <p>Avete rigiocato con gli stessi? Tocca <b>Rivincita</b> nella partita o in Partite: i 4 sono già al loro posto.</p>
        <p>Poi mandi il link agli altri. <b>Basta che un avversario confermi</b> e la partita conta. Se nessuno risponde entro <b>48 ore</b> conta lo stesso.</p>
        <p>Hai sbagliato qualcosa? Finché la partita non è confermata, chi l'ha segnata la può <b>modificare</b> o <b>eliminare</b> dalla pagina della partita. Dopo la conferma resta così.</p>
        <p>Se il punteggio è sbagliato, chi gioca può toccare <b>«C'è un errore»</b>: chi l'ha creata la elimina e la rifà giusta.</p>
        <p>Per farlo iscrivere: in <b>Amici</b> tocca il tasto verde di WhatsApp accanto al suo nome (o il tasto «Invita» accanto al suo nome in una partita). Lui apre il link, entra, tocca «Sono io» e tutte le partite giocate da ospite passano sul suo profilo.</p>`],
      ["livello", "trend", "Il livello", `
        <p>È il numero che dice <b>quanto sei forte</b>. Si parte da 1000, oppure dal livello che esce dal <b>questionario iniziale</b> (o da Playtomic, Wansport o classifica FITP). Poi lo decidono solo le partite.</p>
        ${tab([["<b>Fascia</b>", "<b>Livello</b>"], ["Principiante", "sotto 900"], ["Intermedio", "900 – 1099"], ["Buono", "1100 – 1249"], ["Avanzato", "1250 – 1399"], ["Fortissimo", "1400 e oltre"]])}
        <p><b>Come si muove:</b></p>
        <ul><li>vinci: sale, perdi: scende. Battere chi è più forte di te vale di più;</li>
        <li>conta anche il margine: un 6-1 6-0 sposta più di un 7-6 7-6;</li>
        <li>le prime <b>5 partite</b> sono di calibrazione: il livello si muove tanto, poi si stabilizza;</li>
        <li>il «± N» è quanto siamo ancora incerti: scende giocando, risale se stai fermo a lungo;</li>
        <li>contro la stessa coppia, dalla 3ª partita in 30 giorni i punti valgono via via meno;</li>
        <li>le partite con ospiti contano la metà.</li></ul>`],
      ["carta", "shield", "La carta", `
        <p>La carta giocatore mostra il tuo <b>livello</b>, la fascia e il colore. Sotto la carta c'è <b>Il tuo stile di gioco</b>: le sei skill delle pagelle.</p>
        ${tab([["<b>Carta</b>", "<b>Livello</b>"], ["Bronzo", "sotto 1033"], ["Argento", "1033 – 1167"], ["Oro", "1168 e oltre"]])}
        <p><b>Carte speciali</b>, quando te le guadagni:</p>
        <ul><li><b>In forma</b>: le ultime 5 partite tutte vinte;</li>
        <li><b>Top del giro</b>: primo nella classifica del mese scorso in un tuo giro (vale per tutto il mese);</li>
        <li><b>Rimonta</b>: l'ultima partita, negli ultimi 7 giorni, vinta dopo aver perso il primo set.</li></ul>
        <p>Nelle prime <b>5 partite</b> la carta è <b>in calibrazione</b>: il colore si scopre alla quinta partita. Quando la carta cambia (per esempio da argento a oro) si gira davanti a te e la puoi condividere subito.</p>
        <p>Muovi il telefono o passa il dito sulla carta: il riflesso si muove come su una figurina.</p>
        <p><b>Sfida a colpi di carte</b>: dal profilo di un amico crei un'immagine con le due carte una contro l'altra, le skill a confronto e il vostro testa a testa, da mandare nel gruppo.</p>`],
      ["pagelle", "note", "Skill e pagelle", `
        <p>Dopo una partita dai le <b>pagelle</b> agli altri giocatori iscritti: basta <b>un tocco</b> per giocatore (Male, Ok, Bene, Benissimo). Se vuoi, voti anche le sei skill da 1 a 5: <b>+10 XP</b> per ogni partita votata e <b>+5 XP</b> per ogni giocatore di cui voti almeno 4 skill.</p>
        <p><b>Il migliore in campo</b>: nella stessa schermata scegli chi ha giocato meglio tra gli altri tre, anche tra gli avversari. Si scopre quando le pagelle si chiudono, se ha almeno 2 voti ed è da solo in testa: gli arriva un avviso, nella partita compare la corona e nel profilo il conto delle volte.</p>
        <p>Quando qualcuno ti vota ti arriva una notifica (senza dire chi è stato), e un'altra quando hanno votato tutti. Se dopo un giorno non hai ancora dato le tue, te lo ricordiamo noi.</p>
        ${tab([["Rete", "volée e gioco vicino alla rete"], ["Fondo", "colpi da fondo campo"], ["Smash", "smash, bandeja e colpi sopra la testa"], ["Difesa", "difesa e uscite dai vetri"], ["Tattica", "posizione e scelte in campo"], ["Mentale", "tenuta nei punti importanti"]])}
        <p>I voti sono <b>anonimi</b>: nessuno vede chi li ha dati, nemmeno chi li riceve. Sulla carta compare solo la media, quando ti hanno votato <b>almeno 3 persone diverse</b> (anche in partite diverse).</p>
        <p>Finché non ci sono abbastanza voti, la skill è una <b>stima dal questionario</b> e ha l'asterisco *.</p>
        <p>Aprendo una partita vedi anche <b>come ti hanno visto in quella partita</b>: la media dei voti ricevuti per ogni skill. Compare quando hanno votato tutti (o dopo 3 giorni) e solo se ti hanno votato almeno in 2, così resta impossibile capire chi ha dato cosa.</p>`],
      ["xp", "medal", "XP e gradi", `
        <p><b>Livello e XP sono due cose diverse.</b> Il livello dice quanto sei forte e sale o scende con i risultati. Gli <b>XP</b> dicono quanto partecipi: <b>salgono e basta</b>, anche quando perdi.</p>
        ${tab([["<b>Cosa fai</b>", "<b>XP</b>"], ["Partita giocata", "+10"], ["Partita vinta", "+15"], ["Colpaccio (vinci da sfavorito)", "+10 in più"], ["Pagelle di una partita", "+10"], ["Skill votate di un giocatore (almeno 4)", "+5"], ["Obiettivo della settimana", "+30 / +50"], ["Settimana perfetta (3 obiettivi su 3)", "+50 in più"], ["Amico invitato che gioca la prima partita", "+25 a testa"], ["Risultato condiviso su Instagram o TikTok", "+1 per social"]])}
        <p>Con gli XP sali di <b>grado</b>:</p>
        ${tab([["Esordiente", "0 XP"], ["Habitué", "150 XP"], ["Agonista", "400 XP"], ["Veterano", "900 XP"], ["Maestro", "1800 XP"], ["Leggenda", "3500 XP"]])}
        <p>Il grado compare nella home e nella scheda Traguardi del profilo.</p>`],
      ["obiettivi", "target", "Obiettivi della settimana", `
        <p>Ogni lunedì hai <b>3 obiettivi</b> nuovi, fino a domenica. Uno è sempre «Gioca 2 partite», gli altri due cambiano: vinci una partita, gioca con un compagno nuovo, vinci un set al tie-break, rimonta dopo il primo set perso…</p>
        <p>Ogni obiettivo dà XP. Completali tutti e 3 ed è <b>settimana perfetta</b>: +50 XP e un'immagine da condividere. La fiamma conta le settimane di fila in cui hai giocato.</p>`],
      ["traguardi", "trophy", "Traguardi", `
        <p>Sono i trofei che restano nel profilo per sempre:</p>
        <ul>${BADGE.map(([, ico, tit, desc]) => `<li><b>${tit}</b>: ${esc(desc.charAt(0).toLowerCase() + desc.slice(1))}</li>`).join("")}</ul>`],
      ["pronostico", "chart", "Pronostico e colpaccio", `
        <p>Su ogni partita Tabellino mostra il <b>pronostico</b>: le possibilità di vittoria delle due coppie, calcolate dai livelli di prima della partita.</p>
        <p>Se vince la coppia che aveva <b>meno del 40%</b> è un <b>colpaccio</b>: +10 XP e l'immagine da condividere dice «Colpaccio». Sotto il 35% sblocchi anche il traguardo Impresa.</p>`],
      ["sfide", "swords", "Testa a testa, giri e amici", `
        <p><b>Testa a testa</b>: dal profilo di un amico vedi tutte le vostre sfide, i set e i game, e come andate quando giocate in coppia.</p>
        <p><b>Giri</b> (in Amici): il gruppo con cui giochi di solito. Ogni giro ha la sua classifica del mese (e dei mesi passati, o di sempre), ordinata per vittorie, le coppie migliori e le ultime partite. Tocca un nome in classifica per vedere i suoi numeri solo nel giro.</p>
        <p><b>Classifica degli amici</b>: in Amici vedi tutti i tuoi amici iscritti in ordine di livello, e la tua posizione.</p>
        <p><b>Amici</b>: chi incontri in partita entra da solo in rubrica. Con il tuo link inviti gli altri: se è nuovo, alla sua prima partita prendete 25 XP a testa.</p>`],
      ["altro", "gift", "Wrapped, notifiche e consigli", `
        <p><b>Wrapped del mese</b>: nei primi giorni di ogni mese trovi il riassunto del mese prima (partite, compagno del mese, bestia nera) da condividere.</p>
        <p><b>Notifiche</b>: se le attivi ti avvisiamo quando qualcuno segna una partita con te o la conferma, quando sei il migliore in campo e quando sblocchi un traguardo. La <b>domenica sera</b> arriva il riepilogo della settimana: partite, vittorie, livello e quanti XP ti mancano per il grado successivo.</p>
        <p><b>Foto della partita</b>: nella pagina di una partita confermata aggiungi il selfie in campo e l'immagine da condividere usa la vostra foto al posto del campo disegnato. La foto resta sul tuo telefono.</p>
        <p><b>Impara</b>: nella barra in basso trovi i video e le guide di Quinto in Campo. In cima ci sono quelli scelti per te, in base alla skill più bassa delle tue pagelle.</p>`],
      ["privacy", "lock", "Segnalazioni e privacy", `
        <p>Nome offensivo, foto non adatta o partita inventata? Usa <b>Segnala</b> sul profilo o sulla partita: arriva solo a noi.</p>
        <p>Qualcuno ti dà fastidio? Dal suo profilo tocca <b>Blocca</b>: sparisce dalla tua rubrica e non può più trovarti né metterti nelle partite nuove. Lo sblocchi dalle Impostazioni.</p>
        <p>Dalle Impostazioni puoi <b>scaricare i tuoi dati</b> o <b>cancellare l'account</b> in ogni momento. Tutto il resto è nell'<a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">informativa privacy</a>.</p>`],
    ];
    vista.innerHTML = `<p class="contesto"><a href="#/impara">‹ Impara</a></p><h1>Come funziona<br><em>Tabellino.</em></h1>
      <p class="sotto">Tutto quello che c'è nell'app, spiegato semplice. Tocca un argomento per aprirlo.</p>
      ${SEZ.map(([k, ico, tit, testo]) => `<details class="g-sez" id="g-${k}"${sez === k ? " open" : ""}><summary><span>${ic(ico)}</span>${tit}</summary><div class="g-corpo">${testo}</div></details>`).join("")}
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
    return `<a class="wr-invito qic-invito" href="#/impara"><span>${ic("play")}</span><div><b>Il consiglio di Quinto in Campo</b><small>${perche} I video giusti per te sono in Impara.</small></div><i>${ic("arrow")}</i></a>`;
  }

  // ---------- pronostico ----------
  function pronosticoHTML(p) {
    const pr = p.pronostico; if (!pr || p.posti.length < 4) return "";
    const chiusa = ["confermata", "scaduta"].includes(p.stato);
    const vinc = p.vincitore, pv = vinc === "A" ? pr.a : vinc === "B" ? pr.b : null;
    return `<div class="pron"><div class="riga fra"><span class="nota">${chiusa ? "Il pronostico prima della partita" : "Il pronostico di Tabellino"}</span>${pr.colpaccio ? `<b class="colpaccio">${ic("bang")} Colpaccio</b>` : ""}</div>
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
  const GIUDIZI = [[1, "Male"], [2, "Ok"], [3, "Bene"], [4, "Benissimo"]];
  const giudizioNome = (m) => (GIUDIZI.find(([n]) => n === Math.round(m)) || [0, ""])[1];
  async function vPagelle() {
    const lista = await rpc("da_votare");
    if (!lista.length) {
      vista.innerHTML = `<h1>Nessuna<br><em>pagella da dare.</em></h1>
        <p class="sotto">Dopo ogni partita confermata puoi votare, in modo anonimo, i giocatori iscritti con cui hai giocato (entro 3 giorni).</p><a class="btn" href="#/">Torna alle partite</a>`;
      return;
    }
    // una schermata per partita
    const partite = [];
    lista.forEach((x) => { let q = partite.find((y) => y.codice === x.codice); if (!q) partite.push((q = { codice: x.codice, data: x.data, mvp: x.mvp, voti: [] })); q.voti.push(x); });
    let i = 0;
    const mostra = async () => {
      if (i >= partite.length) {
        vista.innerHTML = `<h1>Fatto,<br><em>grazie!</em></h1>
          <p class="sotto">I voti restano anonimi: nessuno saprà chi li ha dati. Il migliore in campo e le medie compaiono nella partita quando hanno votato tutti, o dopo 3 giorni.</p>
          <a class="btn" href="#/">Torna alle partite</a>`;
        setTimeout(() => invitoSegui("Grazie dei voti! Vuoi migliorare anche tu?"), 1200);
        return;
      }
      const q = partite[i];
      const pa = q.mvp === false ? await rpc("vedi_partita", { p_codice: q.codice }).catch(() => null) : null;
      const altri = pa ? pa.posti.filter((x) => !x.io) : [];
      vista.innerHTML = `<p class="contesto">${partite.length > 1 ? `Partita ${i + 1} di ${partite.length} · ` : ""}${dataIt(q.data)}</p>
        <h1>Com'è andata<br><em>in campo?</em></h1>
        <p class="sotto">Un tocco per giocatore. <b>È anonimo</b>: nessuno saprà cosa hai votato, si vedono solo le medie.</p>
        <div class="pg-bonus">${ic("medal")}<span><b>+10 XP</b> se voti la partita, <b>+5 XP</b> per ogni giocatore di cui voti le skill</span></div>
        ${q.voti.map((x) => `<div class="scheda pg-voto" data-g="${x.id}">
          <div class="pg-chi">${avatar(x.nome, x.foto)}<div><b>${esc(x.nome)}</b><small>${x.compagno ? "Il tuo compagno" : "Avversario"}</small></div></div>
          <div class="scelte giudizi">${GIUDIZI.map(([n, t]) => `<button type="button" data-v="${n}" aria-pressed="false">${t}</button>`).join("")}</div>
          <details class="pg-dettagli"><summary>Vota anche le skill <span class="pg-xp">+5 XP</span></summary>
            <p class="nota">Facoltativo. Da 1 (da migliorare) a 5 (fortissimo), rispetto ai giocatori del vostro livello. Il bonus arriva con almeno 4 skill su 6.</p>
            ${SKILL.map(([k, t, d]) => `<div class="domanda" data-k="${k}"><div class="dom-t"><b>${t}</b><small>${d}</small></div>
              <div class="scelte scelte-5">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-v="${n}">${n}</button>`).join("")}</div></div>`).join("")}
          </details></div>`).join("")}
        ${altri.length ? `<div class="scheda migliore-scegli"><h2>${ic("crown")} Il migliore in campo</h2><p class="nota">Chi ha giocato meglio, anche tra gli avversari?</p>
          <div class="scelte mvp">${altri.map((x) => `<button type="button" data-v="${x.id}" aria-pressed="false">${avatar(x.nome, x.foto)}<span>${esc(x.nome.split(/\s+/)[0])}</span></button>`).join("")}</div></div>` : ""}
        <button class="btn" id="pg-ok">Salva</button>
        <button class="btn vuoto" id="pg-salta">Salta questa partita</button>`;
      attivaScelte(vista);
      $$(".giudizi button").forEach((b) => b.addEventListener("click", () => vibra(8)));
      // XP che prenderai: +10 la partita, +5 per giocatore con almeno 4 skill
      const contaXp = () => {
        const voti = $$(".pg-voto", vista), skillOk = (c) => $$(".domanda button[aria-pressed=true]", c).length >= 4;
        const votata = voti.some((c) => $("button[aria-pressed=true]", c)) || $(".mvp button[aria-pressed=true]", vista);
        voti.forEach((c) => { const t = $(".pg-xp", c); if (t) t.classList.toggle("ok", skillOk(c)); });
        return (votata ? 10 : 0) + 5 * voti.filter(skillOk).length;
      };
      const aggiornaXp = () => { const n = contaXp(); $("#pg-ok").innerHTML = n ? `Salva <em class="pg-ok-xp">+${n} XP</em>` : "Salva"; };
      vista.addEventListener("click", (e) => { if (e.target.closest(".scelte")) setTimeout(aggiornaXp, 0); });
      const prossima = () => { i++; scrollTo(0, 0); mostra(); };
      $("#pg-ok").onclick = async () => {
        const voti = $$(".pg-voto", vista).map((c) => {
          const v = {}, gb = $(".giudizi button[aria-pressed=true]", c);
          if (gb) v.g = +gb.dataset.v;
          $$(".domanda", c).forEach((d) => { const b = $("button[aria-pressed=true]", d); if (b) v[d.dataset.k] = +b.dataset.v; });
          return [c.dataset.g, Object.keys(v).length ? v : null];
        });
        const mvp = $(".mvp button[aria-pressed=true]", vista);
        if (!voti.some(([, v]) => v) && !mvp) return avviso("Tocca almeno un giudizio, oppure salta la partita", true);
        const b = $("#pg-ok"); b.disabled = true;
        try {
          for (const [g, v] of voti) await rpc("salva_pagella", { p_codice: q.codice, p_giocatore: g, v });
          if (mvp) await rpc("salva_migliore", { p_codice: q.codice, p_giocatore: mvp.dataset.v });
          const xp = contaXp();
          vibra(); if (xp) avviso(`+${xp} XP per le pagelle, grazie!`); prossima();
        } catch (er) { b.disabled = false; avviso(errore(er), true); }
      };
      $("#pg-salta").onclick = async () => {
        try { for (const x of q.voti) await rpc("salva_pagella", { p_codice: q.codice, p_giocatore: x.id, v: null }); prossima(); }
        catch (er) { avviso(errore(er), true); }
      };
    };
    await mostra();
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
      <div class="riga fra"><h2>Obiettivi della settimana</h2><span class="serie-fuoco${serie ? "" : " spenta"}" title="Settimane di fila con almeno una partita">${ic("flame")} ${serie}</span></div>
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
    await window.caricaFontCard();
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
    const { data, error } = await sb.from("notifiche").select("*").order("creata", { ascending: false }).limit(60);
    if (error) throw error;
    const ico = { da_confermare: "check", confermata: "trend", contestata: "bang", badge: "trophy", amico: "users", pagella: "note", pagelle_complete: "vote", segnalazione: "shield", limite: "chart", migliore: "crown", riepilogo: "chart" };
    const pulisci = (t) => t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s+([:.,!?])/g, "$1").trim();
    const quando = (t) => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 60 ? Math.max(1, m) + " min fa" : m < 1440 ? Math.round(m / 60) + " ore fa" : dataIt(t.slice(0, 10)); };
    const oggiI = new Date(); oggiI.setHours(0, 0, 0, 0);
    const gruppo = (t) => { const d = new Date(t); return d >= oggiI ? "Oggi" : d >= oggiI - 6 * 864e5 ? "Questa settimana" : "Prima"; };
    const gruppi = [];
    data.forEach((n) => { const g = gruppo(n.creata); let x = gruppi.find((y) => y[0] === g); if (!x) gruppi.push((x = [g, []])); x[1].push(n); });
    vista.innerHTML = `<h1>Notifiche</h1>
      ${data.length ? gruppi.map(([g, l]) => `<div class="sez"><h2>${g}</h2></div><div class="notifiche">${l.map((n) => `<a class="notifica${n.letta ? "" : " nuova"}" href="${esc(n.link || "#/")}"><span>${ic(ico[n.tipo] || "bell")}</span><div><p>${esc(pulisci(n.testo))}</p><small>${quando(n.creata)}</small></div></a>`).join("")}</div>`).join("")
        : `<div class="scheda"><p>Ancora niente. Qui trovi le partite da confermare, i punti presi, le pagelle ricevute e i traguardi sbloccati.</p></div>`}`;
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
    await window.caricaFontCard();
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
    const [lista, cod, inv, { data: giri }] = await Promise.all([rpc("rubrica"), rpc("mio_codice_amico"), rpc("miei_invitati").catch(() => []), sb.from("giri").select("id,nome,tipo").order("nome")]);
    const testo = "Segniamo le nostre partite di padel su Tabellino: livello, statistiche e chi vince di più. Aggiungimi qui 👉";
    const iscr = lista.filter((x) => !x.ospite), noi = [{ id: IO.giocatore.id, nome: IO.profilo.nome, foto: IO.giocatore.foto, liv: Math.round(IO.giocatore.livello), calib: IO.giocatore.partite_livello < 5, io: true },
      ...iscr.map((x) => ({ id: x.id, nome: x.nome, foto: x.foto, liv: x.liv, calib: (x.partite_livello || 0) < 5 }))].sort((a, b) => b.liv - a.liv);
    const mioPos = noi.findIndex((x) => x.io);
    const rigaCl = (x, i) => `<a class="cl-riga${x.io ? " io" : ""}" href="#/profilo${x.io ? "" : "/" + x.id}"><span class="cl-n">${i + 1}</span>${avatar(x.nome, x.foto)}<b>${esc(x.io ? "Tu" : x.nome)}</b><i>${x.liv}${x.calib ? "<small>provv.</small>" : ""}</i></a>`;
    vista.innerHTML = `
      <h1>Amici</h1>
      ${noi.length > 1 ? `<section class="scheda classifica-amici"><div class="riga fra"><h2>Classifica</h2><span class="nota">sei ${mioPos + 1}° su ${noi.length}</span></div>
        <div class="cl-lista" id="cl-lista">${noi.slice(0, 5).map(rigaCl).join("")}${mioPos >= 5 ? `<div class="cl-sep"></div>${rigaCl(noi[mioPos], mioPos)}` : ""}</div>
        ${noi.length > 5 ? `<button type="button" class="btn vuoto piccolo" id="cl-tutti">Vedi tutti (${noi.length})</button>` : ""}
        ${noi.some((x) => x.calib) ? `<p class="nota">«provv.» = livello provvisorio: si assesta dopo 5 partite.</p>` : ""}</section>` : ""}
      <section class="scheda giri-box"><div class="riga fra"><h2>I tuoi giri</h2><a class="btn vuoto piccolo" href="#/giri">${giri && giri.length ? "Gestisci" : "Crea un giro"}</a></div>
        ${giri && giri.length ? `<div class="lista-giri">${giri.map((g) => `<a class="voce" href="#/${g.tipo === "circolo" ? "circolo" : "giro"}/${g.id}"><b>${esc(g.nome)}${g.tipo === "circolo" ? ` <span class="c-tag">Circolo</span>` : ""}</b>${ic("arrow")}</a>`).join("")}</div>` : `<p class="nota">Il gruppo con cui giochi di solito: classifica del mese e partite di tutti in un posto solo.</p>`}</section>
      <h2 class="sez-tit">Rubrica</h2>
      <p class="sotto">Chi hai incontrato in partita c'è già. Con la stella metti i preferiti: li trovi per primi quando segni una partita.</p>
      <div class="scheda"><h2>Invita un amico · +25 XP</h2><p class="nota">Chi apre il tuo link entra nella tua rubrica, e tu nella sua. Se è nuovo su Tabellino, alla sua prima partita prendete <b>25 XP a testa</b>.</p>${tastiCondividi(testo, linkAmico(cod), false, "Invia l'invito")}
        ${inv.length ? `<h3 class="inv-tit">Chi hai portato (${inv.length})</h3>${inv.map((x) => `<div class="riga inv">${avatar(x.nome, x.foto, "")}<a href="#/profilo/${x.id}">${esc(x.nome)}</a><span class="nota">${x.ha_giocato ? "✅ +25 XP" : "⏳ aspetta la prima partita"}</span></div>`).join("")}` : ""}</div>
      <input type="search" id="cerca" placeholder="Cerca un amico o un iscritto a Tabellino" aria-label="Cerca un amico o un iscritto">
      <div class="lista" id="lista-amici"></div>
      <div id="iscritti"></div>
      <form class="scheda" id="f-ospite"><label class="campo">Aggiungi chi non usa ancora l'app<input type="text" name="nome" maxlength="40" required placeholder="Nome e cognome"></label><button class="btn vuoto" type="submit">Aggiungi alla rubrica</button></form>`;
    const clt = $("#cl-tutti"); if (clt) clt.onclick = () => { $("#cl-lista").innerHTML = noi.map(rigaCl).join(""); clt.remove(); };
    const disegna = () => {
      const q = $("#cerca").value.trim().toLowerCase(), l = lista.filter((x) => x.nome.toLowerCase().includes(q));
      $("#lista-amici").innerHTML = l.length ? l.map((x) => `<div class="amico">${avatar(x.nome, x.foto, "medio")}
          <a href="#/profilo/${x.id}" class="chi"><b>${esc(x.nome)}</b><small>${x.ospite ? "non ancora iscritto" : x.livello ? "livello " + x.livello : "in calibrazione"}${x.n ? ` · ${x.n} ${x.n === 1 ? "partita" : "partite"} insieme` : ""}</small></a>
          ${x.ospite ? `<button type="button" class="invita-wa" data-invita="${x.id}" aria-label="Invita ${esc(x.nome)} su WhatsApp">${logo("whatsapp")}</button>` : ""}
          <button type="button" class="stella" data-stella="${x.id}" aria-pressed="${x.preferito}" aria-label="Preferito"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></button>
          <button type="button" class="togli" data-togli="${x.id}" aria-label="Togli dalla rubrica"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`).join("")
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
        else { if (!(await chiedi({ titolo: `Togliere ${x.nome} dalla rubrica?`, testo: "Le partite giocate insieme restano. Tornerà in rubrica se giocate di nuovo.", ok: "Togli", pericolo: true }))) return; await rpc("imposta_amico", { p_giocatore: x.id, p_nascosto: true }); lista.splice(lista.indexOf(x), 1); disegna(); }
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

  // ---------- accesso nell'app degli store ----------
  // Google: dentro una WebView Google rifiuta l'accesso, quindi si apre la pagina di Google nel browser di sistema
  // (Browser) e si torna nell'app con tabellino://login (schema registrato in Android e iOS).
  // Apple (solo iPhone, obbligatorio se c'è Google): finestra nativa di Apple, poi il token va a Supabase.
  async function entraNativo(chi) {
    const P = window.Capacitor.Plugins;
    try {
      if (chi === "apple") {
        const crudo = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
        const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(crudo)))].map((x) => x.toString(16).padStart(2, "0")).join("");
        const r = await P.SignInWithApple.authorize({ clientId: "it.quintoincampo.tabellino", redirectURI: C.APP_URL, scopes: "email name", nonce: h });
        const { error } = await sb.auth.signInWithIdToken({ provider: "apple", token: r.response.identityToken, nonce: crudo });
        if (error) throw error;
        await carica(); mostra(); return;
      }
      const { data, error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "tabellino://login", skipBrowserRedirect: true } });
      if (error) throw error;
      await P.Browser.open({ url: data.url, presentationStyle: "popover" });
    } catch (er) {
      if (/cancel|annull|1001/i.test(String((er && er.message) || er))) return;
      avviso(errore(er), true);
    }
  }
  if (NATIVA && window.Capacitor.Plugins.App) {
    // link universali (iOS) e app link (Android): un link quintoincampo.it/app/… (QR del circolo, partita, invito)
    // apre l'app; la pagina giusta si carica dentro, come nel sito
    const apriLink = (url) => {
      if (!/^https:\/\/(www\.)?quintoincampo\.it\/app\b/.test(url || "")) return false;
      const u = new URL(url); u.hostname = "quintoincampo.it";
      if (u.href !== location.href) location.replace(u.href);
      return true;
    };
    window.Capacitor.Plugins.App.getLaunchUrl().then((r) => {
      const url = r && r.url; if (!url || sessionStorage.getItem("link-aperto") === url) return;
      sessionStorage.setItem("link-aperto", url); apriLink(url);
    }).catch(() => {});
    window.Capacitor.Plugins.App.addListener("appUrlOpen", async ({ url }) => {
      if (apriLink(url)) return;
      if (!url || !url.startsWith("tabellino://login")) return;
      try { await window.Capacitor.Plugins.Browser.close(); } catch (e) {}
      try {
        const u = new URL(url.replace("tabellino://", "https://x/"));
        const f = new URLSearchParams(u.hash.slice(1)), q = u.searchParams;
        if (q.get("code")) { const { error } = await sb.auth.exchangeCodeForSession(q.get("code")); if (error) throw error; }
        else if (f.get("access_token")) { const { error } = await sb.auth.setSession({ access_token: f.get("access_token"), refresh_token: f.get("refresh_token") }); if (error) throw error; }
        else throw new Error(f.get("error_description") || q.get("error_description") || "Accesso non riuscito");
        await carica(); mostra();
      } catch (er) { avviso(errore(er), true); }
    });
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
        <a class="btn vuoto" href="#/guida">${ic("book")} Come funziona Tabellino</a>
        <button class="btn vuoto" id="esci">Esci</button>
        <button class="btn rosso" id="cancella">Cancella il mio account</button>
        <a class="btn vuoto" id="admin-link" href="#/admin" hidden>Segnalazioni (amministratore)</a>
        <a class="btn vuoto" id="numeri-link" href="#/numeri" hidden>I numeri di Tabellino (amministratore)</a>
        <p class="nota">Cancellando l'account le partite restano per gli altri, ma al posto del tuo nome compare «Giocatore uscito». <a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">Privacy</a></p>
      </div>
      <div class="scheda" id="bloccati" hidden><h2>Giocatori bloccati</h2><div class="lista" id="bloccati-lista"></div></div>
      ${bloccoPush()}
      ${TEL && !INSTALLATA ? `<a class="wr-invito installa-invito" href="#/installa"><span>${ic("phone")}</span><div><b>${STORE_MIO ? "Scarica l'app da " + STORE_MIO.nome : "Metti Tabellino sulla Home"}</b><small>${STORE_MIO ? "Gratis, con le notifiche sul telefono" : "Come un'app vera, senza rifare il codice"}</small></div><i>${ic("arrow")}</i></a>` : ""}
      <p class="nota">Tabellino è un'app di <a href="https://quintoincampo.it" target="_blank" rel="noopener">Quinto in Campo</a> · versione ${esc(VERSIONE)}<br><a href="https://quintoincampo.it/supporto.html" target="_blank" rel="noopener">Supporto</a> · <a href="https://quintoincampo.it/termini.html" target="_blank" rel="noopener">Termini di servizio</a> · <a href="https://quintoincampo.it/privacy.html" target="_blank" rel="noopener">Privacy</a></p>`;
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
        const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
        if (NATIVA) { try { await navigator.share({ files: [new File([blob], "tabellino-i-miei-dati.json", { type: "application/json" })] }); } catch (e) {} return; }
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "tabellino-i-miei-dati.json"; a.click();
      } catch (er) { avviso(errore(er), true); }
    };
    $("#esci").onclick = async () => { await sb.auth.signOut(); IO = null; vai("#/"); };
    const disegnaBloccati = () => rpc("miei_bloccati").then((l) => {
      const box = $("#bloccati"); if (!box) return;
      box.hidden = !l || !l.length; if (box.hidden) return;
      $("#bloccati-lista").innerHTML = l.map((x) => `<div class="voce"><b>${esc(x.nome)}</b><button type="button" class="btn vuoto piccolo" data-sblocca="${x.id}">Sblocca</button></div>`).join("");
      $$("[data-sblocca]").forEach((b) => (b.onclick = async () => { try { await rpc("sblocca", { p_giocatore: b.dataset.sblocca }); avviso("Sbloccato"); disegnaBloccati(); } catch (er) { avviso(errore(er), true); } }));
    }).catch(() => {});
    disegnaBloccati();
    rpc("sono_admin").then((x) => { if (x && $("#admin-link")) { $("#admin-link").hidden = false; $("#numeri-link").hidden = false; } }).catch(() => {});
    $("#cancella").onclick = async () => {
      if (!(await chiedi({ titolo: "Cancellare il tuo account?", testo: "Cancelliamo email, foto, livello, XP, traguardi, le pagelle che hai ricevuto e il contatto per le email. Le partite restano per gli altri con «Giocatore uscito» al posto del tuo nome.<br><b>Non si può annullare.</b>", ok: "Cancella l'account", pericolo: true }))) return;
      try {
        const { data: f } = await sb.storage.from("foto").list(IO.user.id);
        if (f && f.length) await sb.storage.from("foto").remove(f.map((x) => IO.user.id + "/" + x.name));
        await rpc("cancella_account"); await sb.auth.signOut(); IO = null; avviso("Account cancellato"); vai("#/"); } catch (er) { avviso(errore(er), true); }
    };
  }

  // ---------- avvio ----------
  (async function avvio() {
    if (FM) {
      // app degli store: tocco sulla notifica -> apre la pagina giusta; app aperta -> avviso in basso
      FM.addListener("notificationActionPerformed", (e) => { const l = e && e.notification && e.notification.data && e.notification.data.link; if (l) location.hash = l.replace(/^#/, ""); });
      FM.addListener("notificationReceived", (e) => { if (e && e.notification && e.notification.body) avviso(e.notification.body); });
      try { const r = await FM.checkPermissions(); PERM_NATIVO = r.receive === "granted" ? "granted" : r.receive === "denied" ? "denied" : "default"; } catch (e) {}
    }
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
    if (q.get("t")) history.replaceState(null, "", location.pathname + "#/torneo/" + encodeURIComponent(q.get("t")));
    else if (q.get("tv")) history.replaceState(null, "", location.pathname + "#/tv/" + encodeURIComponent(q.get("tv")));
    else if (q.get("c")) history.replaceState(null, "", location.pathname + "#/c/" + encodeURIComponent(q.get("c")) + (q.get("f") ? "/" + encodeURIComponent(q.get("f")) : ""));
    else if (q.get("p") || q.get("g") || q.get("a") || q.get("o")) {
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
    if (IO && IO.profilo && PUSH_OK && permessoPush() === "granted") iscriviPush().catch(() => {});
  })();
})();
