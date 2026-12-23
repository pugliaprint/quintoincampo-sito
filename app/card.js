// Tabellino · immagini da condividere (1080×1920, storie Instagram e WhatsApp). Stile "Campo blu", font Archivo dell'app.
// window.disegnaCard(p, opt)   card risultato: p = vedi_partita (+ p.migliore), opt = { logo, foto: {id: Image}, colpaccio, liv: {a, b} }
// window.disegnaCarta(a, opt)  carta giocatore: a = analisi (+ skill, mvp, stat), opt = { logo, foto, calib, tema, fascia }
// window.disegnaWrapped / window.disegnaSettimana: riepilogo del mese e settimana perfetta.
(function () {
  "use strict";
  const W = 1080, H = 1920;
  const CAMPO = "#1747C6", CAMPO2 = "#0E2C86", CAMPO3 = "#0A1F63", NOTTE = "#071440", PALLA = "#E4F542", BIANCO = "#FFFFFF",
    CHIARO = "#C9D6FA", GRIGIO = "#9FB2E8", VERDE = "#3BE08F", ROSSO = "#FF5B6B", ARANCIO = "#FFA24D", SCURO = "#0B1B4D";
  const NAVY = SCURO;

  // ---- testo: Archivo variabile (larghezza con fontStretch)
  const font = (g, peso, px, st) => { g.font = `${peso} ${px}px Archivo, "Arial Narrow", sans-serif`; try { g.fontStretch = st || "normal"; } catch (e) {} };
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // testo che sta sempre in una larghezza: rimpicciolisce, poi abbrevia il cognome
  function adatta(g, txt, maxW, px, minPx, peso, st) {
    let t = txt, s = px;
    font(g, peso, s, st);
    while (g.measureText(t).width > maxW && s > minPx) { s -= 2; font(g, peso, s, st); }
    if (g.measureText(t).width > maxW) {
      const p = txt.split(/\s+/);
      if (p.length > 1) t = p[0] + " " + p.slice(1).map((x) => x[0] + ".").join(" ");
      while (g.measureText(t).width > maxW && t.length > 3) t = t.slice(0, -2) + "…";
    }
    return { t, s };
  }
  // st: larghezza del carattere ("condensed", "normal", "expanded"...)
  function scrivi(g, txt, x, y, peso, px, col, al, maxW, minPx, st) {
    st = st || "condensed";
    const a = maxW ? adatta(g, txt, maxW, px, minPx || Math.round(px * 0.55), peso, st) : { t: txt, s: px };
    font(g, peso, a.s, st); g.fillStyle = col; g.textAlign = al || "left"; g.textBaseline = "alphabetic"; g.fillText(a.t, x, y);
    return a;
  }
  const larghezza = (g, txt, peso, px, st) => { font(g, peso, px, st || "condensed"); return g.measureText(txt).width; };
  const dataLunga = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  const iniziali = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

  // fondo blu campo con righe del campo appena visibili
  function fondo(g, seme) {
    const sf = g.createLinearGradient(0, 0, 0, H); sf.addColorStop(0, CAMPO); sf.addColorStop(0.55, CAMPO2); sf.addColorStop(1, NOTTE);
    g.fillStyle = sf; g.fillRect(0, 0, W, H);
    const al = g.createRadialGradient(W * 0.8, 120, 20, W * 0.8, 120, 900); al.addColorStop(0, "rgba(228,245,66,.16)"); al.addColorStop(1, "rgba(228,245,66,0)");
    g.fillStyle = al; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 4;
    g.strokeRect(-40, 250, W + 80, 1420); g.beginPath(); g.moveTo(-40, 960); g.lineTo(W + 40, 960); g.stroke();
    g.beginPath(); g.moveTo(W / 2, 250); g.lineTo(W / 2, 1670); g.stroke();
    let s = seme || 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "rgba(255,255,255,.03)"; for (let i = 0; i < 2400; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  function testata(g, opt, destra) {
    if (opt.logo) { g.save(); g.beginPath(); g.roundRect(70, 76, 84, 84, 19); g.clip(); g.drawImage(opt.logo, 70, 76, 84, 84); g.restore(); }
    scrivi(g, "Tabellino", 172, 128, 850, 54, BIANCO, "left", null, null, "semi-expanded");
    scrivi(g, "BY QUINTO IN CAMPO", 174, 162, 700, 24, PALLA, "left", null, null, "normal");
    // logo del circolo (partite collegate a un circolo): tondo in alto a destra, la scritta si sposta a sinistra
    if (opt.logoC) {
      const r = 46, x = W - 70 - r, y = 118;
      g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.clip();
      const k = Math.min((r * 2) / opt.logoC.width, (r * 2) / opt.logoC.height) * 0.9; g.drawImage(opt.logoC, x - (opt.logoC.width * k) / 2, y - (opt.logoC.height * k) / 2, opt.logoC.width * k, opt.logoC.height * k);
      g.restore(); g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.lineWidth = 6; g.strokeStyle = PALLA; g.stroke();
      if (destra) scrivi(g, destra, W - 70 - r * 2 - 22, 132, 650, 30, CHIARO, "right", 380, 20, "normal");
    } else if (destra) scrivi(g, destra, W - 70, 132, 650, 30, CHIARO, "right", 470, 20, "normal");
  }
  function invito(g, riga1) {
    const iy = 1752;
    rr(g, 60, iy, W - 120, 112, 56); g.fillStyle = PALLA; g.fill();
    scrivi(g, riga1 || "Segna anche tu le tue partite", W / 2, iy + 52, 850, 40, SCURO, "center", W - 200, 24, "semi-expanded");
    scrivi(g, "App gratis per chi gioca a padel · quintoincampo.it/app", W / 2, iy + 90, 600, 27, SCURO, "center", W - 200, 18, "normal");
  }
  function cerchioFoto(g, img, nome, x, y, r, anello, sfondoIni) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.closePath();
    if (img) { g.clip(); g.drawImage(img, x - r, y - r, r * 2, r * 2); }
    else { g.fillStyle = sfondoIni || "#2A57D6"; g.fill(); scrivi(g, iniziali(nome), x, y + r * 0.3, 850, r * 0.85, BIANCO, "center", null, null, "normal"); }
    g.restore();
    if (anello) { g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = anello; g.stroke(); }
  }
  function corona(g, x, y, s, col) {
    g.save(); g.translate(x, y); g.scale(s / 24, s / 24);
    g.beginPath(); g.moveTo(3, 7.5); g.lineTo(7.5, 11.5); g.lineTo(12, 5); g.lineTo(16.5, 11.5); g.lineTo(21, 7.5); g.lineTo(19, 19); g.lineTo(5, 19); g.closePath();
    g.fillStyle = col; g.fill(); g.restore();
  }

  // =================================================================== card risultato
  window.disegnaCard = function (p, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const cop = (c) => p.posti.filter((x) => x.coppia === c);
    const A = cop("A"), B = cop("B"), nm = (l) => l.map((x) => x.nome);
    const vinc = p.vincitore, setA = p.set.filter((s) => s[0] > s[1]).length, setB = p.set.filter((s) => s[1] > s[0]).length;
    fondo(g, 7);
    testata(g, opt, dataLunga(p.data) + (p.circolo ? " · " + p.circolo : ""));

    // ---- titolo: chi ha vinto
    const colp = vinc && opt.colpaccio != null;
    const tag = !vinc ? "PAREGGIO" : colp ? "COLPACCIO" : "VITTORIA";
    font(g, 850, 34, "semi-expanded"); const tw = g.measureText(tag).width + 56;
    rr(g, 70, 236, tw, 60, 30); g.fillStyle = !vinc ? ARANCIO : colp ? ARANCIO : PALLA; g.fill();
    scrivi(g, tag, 70 + tw / 2, 278, 850, 34, SCURO, "center", null, null, "semi-expanded");
    if (colp) scrivi(g, `Dati al ${opt.colpaccio}% dal pronostico`, 70 + tw + 22, 278, 650, 32, ARANCIO, "left", W - 160 - tw, 20, "normal");
    const vincitori = vinc ? nm(vinc === "A" ? A : B) : [nm(A).join(" / "), nm(B).join(" / ")];
    vincitori.forEach((n, i) => scrivi(g, n.toUpperCase(), 64, 420 + i * 118, 900, 124, i === 0 || !vinc ? BIANCO : BIANCO, "left", W - 128, 56, "normal"));
    const sv = Math.max(setA, setB), sp = Math.min(setA, setB);
    scrivi(g, vinc ? `vincono ${sv}-${sp} nei set${setA === setB ? ", decidono i game" : ""}` : "Tutto pari, anche nei game", 68, 640, 650, 40, PALLA, "left", W - 140, 24, "normal");

    // ---- campo visto dall'alto, con i 4 giocatori al loro posto (o la foto della partita)
    const cx0 = 70, cy0 = 700, cw = W - 140, ch = 560;
    if (opt.gruppo) { // la foto scattata in campo, incorniciata
      const im = opt.gruppo, sc = Math.max(cw / im.width, ch / im.height), dw = im.width * sc, dh = im.height * sc;
      g.save(); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 50; g.shadowOffsetY = 18; rr(g, cx0, cy0, cw, ch, 34); g.fillStyle = CAMPO3; g.fill(); g.restore();
      g.save(); rr(g, cx0, cy0, cw, ch, 34); g.clip(); g.drawImage(im, cx0 + (cw - dw) / 2, cy0 + (ch - dh) / 2.6, dw, dh);
      const om = g.createLinearGradient(0, cy0 + ch * 0.55, 0, cy0 + ch); om.addColorStop(0, "rgba(7,20,64,0)"); om.addColorStop(1, "rgba(7,20,64,.85)");
      g.fillStyle = om; g.fillRect(cx0, cy0, cw, ch); g.restore();
      rr(g, cx0, cy0, cw, ch, 34); g.lineWidth = 8; g.strokeStyle = PALLA; g.stroke();
      const fin = (vinc ? nm(vinc === "A" ? A : B) : nm(A).concat(nm(B))).map((n) => String(n).split(/\s+/)[0]).join(" · ");
      scrivi(g, (p.circolo ? p.circolo + " · " : "") + fin, cx0 + 36, cy0 + ch - 36, 750, 34, BIANCO, "left", cw - 72, 22, "normal");
    } else {
    // ---- campo visto dall'alto, con i 4 giocatori al loro posto
      rr(g, cx0, cy0, cw, ch, 34); const sup = g.createLinearGradient(cx0, cy0, cx0, cy0 + ch); sup.addColorStop(0, "#2A5BE0"); sup.addColorStop(1, "#1747C6");
      g.fillStyle = sup; g.fill(); g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.25)"; g.stroke();
      const m = 34, ix = cx0 + m, iy = cy0 + m, iw = cw - 2 * m, ih = ch - 2 * m;
      g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 4; g.strokeRect(ix, iy, iw, ih);
      const lb = iw * 0.15; // linee di servizio
      g.beginPath(); g.moveTo(ix + lb, iy); g.lineTo(ix + lb, iy + ih); g.moveTo(ix + iw - lb, iy); g.lineTo(ix + iw - lb, iy + ih);
      g.moveTo(ix + lb, iy + ih / 2); g.lineTo(ix + iw - lb, iy + ih / 2); g.stroke();
      g.fillStyle = PALLA; g.fillRect(ix + iw / 2 - 4, iy - 12, 8, ih + 24); // rete
      const posti = [];
      const metti = (lista, c) => {
        const visti = new Set();
        lista.forEach((x, i) => {
          const lato = x.lato || (i === 0 ? "sinistra" : "destra");
          let alto = c === "A" ? lato === "sinistra" : lato === "destra";
          if (visti.has(alto)) alto = !alto; visti.add(alto);
          posti.push({ x, c, px: c === "A" ? ix + iw * 0.25 : ix + iw * 0.75, py: alto ? iy + ih * 0.27 : iy + ih * 0.73 });
        });
      };
      metti(A, "A"); metti(B, "B");
      const mvpId = p.migliore && p.migliore.id;
      posti.forEach(({ x, c, px, py }) => {
        const vince = vinc === c, foto = opt.foto && opt.foto[x.id];
        cerchioFoto(g, foto, x.nome, px, py - 22, 62, vince ? PALLA : "rgba(255,255,255,.9)", vince ? "#3D66E0" : "#2448B8");
        if (x.id === mvpId) { g.beginPath(); g.arc(px + 50, py - 76, 28, 0, Math.PI * 2); g.fillStyle = ARANCIO; g.fill(); corona(g, px + 33, py - 94, 34, SCURO); }
        const nome = String(x.nome || "").split(/\s+/)[0];
        const a = adatta(g, nome, 250, 34, 22, 800, "normal"); const lw = g.measureText(a.t).width + 30;
        rr(g, px - lw / 2, py + 50, lw, 48, 24); g.fillStyle = vince ? PALLA : "rgba(7,20,64,.75)"; g.fill();
        g.fillStyle = vince ? SCURO : BIANCO; g.textAlign = "center"; g.fillText(a.t, px, py + 85);
        if (opt.liv && opt.liv.id === x.id) { // il mio livello che si muove
          const d = opt.liv.b - opt.liv.a, t = (d >= 0 ? "+" : "−") + Math.abs(d);
          font(g, 850, 28, "normal"); const dw = g.measureText(t).width + 24;
          rr(g, px - 62 - dw / 2 + 10, py - 92, dw, 40, 20); g.fillStyle = d >= 0 ? VERDE : ROSSO; g.fill();
          scrivi(g, t, px - 62 + 10, py - 62, 850, 28, SCURO, "center", null, null, "normal");
        }
      });

    }

    // ---- tabellone dei set
    const sx = 70, sy = 1310, sw = W - 140, rh = 116, ns = p.set.length, cwS = ns > 3 ? 104 : 124, nw = sw - ns * cwS;
    rr(g, sx, sy, sw, rh * 2 + 12, 28); g.fillStyle = "rgba(7,20,64,.72)"; g.fill();
    [["A", A], ["B", B]].forEach(([c, l], r) => {
      const y = sy + 6 + r * (rh), vince = vinc === c;
      if (vince) { rr(g, sx + 6, y, sw - 12, rh - 6, 22); g.fillStyle = "rgba(255,255,255,.1)"; g.fill(); g.fillStyle = PALLA; g.fillRect(sx + 6, y + 18, 8, rh - 42); }
      l.forEach((x, i) => scrivi(g, x.nome, sx + 36, y + 50 + i * 42, vince ? 800 : 600, 36, vince ? BIANCO : CHIARO, "left", nw - 60, 22, "normal"));
      p.set.forEach((s, i) => {
        const a = c === "A" ? s[0] : s[1], b = c === "A" ? s[1] : s[0], tb = c === "A" ? s[2] : s[3], x = sx + nw + i * cwS + cwS / 2;
        scrivi(g, String(a), x, y + rh / 2 + 30, a > b ? 900 : 500, 84, a > b ? PALLA : GRIGIO, "center", null, null, "normal");
        if (tb != null) scrivi(g, String(tb), x + 40, y + 34, 750, 26, a > b ? PALLA : GRIGIO, "left", null, null, "normal");
      });
    });

    // ---- migliore in campo / il mio livello
    let y = 1580;
    if (p.migliore && p.migliore.id) {
      rr(g, 70, y, W - 140, 132, 30); g.fillStyle = "rgba(255,255,255,.1)"; g.fill();
      g.beginPath(); g.arc(150, y + 66, 42, 0, Math.PI * 2); g.fillStyle = ARANCIO; g.fill(); corona(g, 126, y + 42, 48, SCURO);
      scrivi(g, "MIGLIORE IN CAMPO", 216, y + 54, 700, 26, CHIARO, "left", null, null, "normal");
      scrivi(g, p.migliore.nome, 216, y + 104, 850, 46, BIANCO, "left", W - 380, 26, "normal");
      scrivi(g, `${p.migliore.voti} voti`, W - 110, y + 82, 650, 30, CHIARO, "right", null, null, "normal");
    } else if (opt.liv) {
      const d = opt.liv.b - opt.liv.a;
      rr(g, 70, y, W - 140, 132, 30); g.fillStyle = "rgba(255,255,255,.1)"; g.fill();
      scrivi(g, "IL MIO LIVELLO", 110, y + 54, 700, 26, CHIARO, "left", null, null, "normal");
      scrivi(g, `${opt.liv.a} → ${opt.liv.b}`, 110, y + 106, 900, 52, BIANCO, "left", null, null, "normal");
      scrivi(g, (d >= 0 ? "+" : "−") + Math.abs(d), W - 110, y + 100, 900, 64, d >= 0 ? VERDE : ROSSO, "right", null, null, "normal");
    }
    invito(g);
    return cv;
  };

  // =================================================================== carta giocatore
  const SK = [["ret", "RETE"], ["fon", "FONDO"], ["sma", "SMASH"], ["dif", "DIFESA"], ["tat", "TATTICA"], ["ten", "MENTALE"]];
  const ATTR = [["mentalita", "MENTALITÀ"], ["rimonta", "RIMONTA"], ["dominio", "DOMINIO"], ["costanza", "COSTANZA"], ["intesa", "INTESA"], ["esperienza", "ESPERIENZA"]];
  window.vociCarta = function (a) {
    if (a.skill) return SK.map(([k, et]) => ({ et, v: a.skill[k].v, stima: a.skill[k].fonte !== "voti" }));
    return ATTR.map(([k, et]) => ({ et, v: a.attributi[k], stima: false }));
  };
  const SCUDO = [[14, 0], [86, 0], [90, 2.6], [100, 3.6], [100, 84], [96, 88.5], [58, 98.6], [50, 100], [42, 98.6], [4, 88.5], [0, 84], [0, 3.6], [10, 2.6]];
  function scudo(g, x, y, w, h) { g.beginPath(); SCUDO.forEach(([px, py], i) => { const X = x + (px / 100) * w, Y = y + (py / 100) * h; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); }

  // temi: c = sfumatura (3 colori), bordo, testo, acc = numeri forti, sotto = etichette, luce = riflessi
  const TEMI = {
    bronzo:   { nome: "BRONZO", c: ["#4a2a14", "#b8743f", "#5e3519"], bordo: "#f0b47a", testo: "#fff4e8", acc: "#ffd9ad", sotto: "rgba(255,238,220,.78)", luce: "rgba(255,210,160,.12)" },
    argento:  { nome: "ARGENTO", c: ["#9aa6b6", "#eef2f7", "#aab4c2"], bordo: "#ffffff", testo: "#101b30", acc: "#101b30", sotto: "rgba(16,27,48,.72)", luce: "rgba(255,255,255,.35)" },
    oro:      { nome: "ORO", c: ["#b0821f", "#f8dd7e", "#c6982c"], bordo: "#fff3b8", testo: "#2a1a00", acc: "#2a1a00", sotto: "rgba(42,26,0,.74)", luce: "rgba(255,252,220,.32)" },
    in_forma: { nome: "IN FORMA", c: ["#04170e", "#0d6b43", "#021209"], bordo: "#3BE08F", testo: "#F4F7FF", acc: "#E4F542", sotto: "rgba(244,247,255,.72)", luce: "rgba(59,224,143,.16)" },
    top_giro: { nome: "TOP DEL GIRO", c: ["#14062e", "#5320a0", "#0a0219"], bordo: "#f4d36b", testo: "#F4F7FF", acc: "#f4d36b", sotto: "rgba(244,247,255,.72)", luce: "rgba(244,211,107,.16)" },
    calib:    { nome: "IN CALIBRAZIONE", c: ["#0e1a3a", "#2e4275", "#0b1530"], bordo: "#9FB0D9", testo: "#F4F7FF", acc: "#E4F542", sotto: "rgba(244,247,255,.72)", luce: "rgba(159,176,217,.18)" },
    rimonta:  { nome: "RIMONTA", c: ["#2c0905", "#b2391c", "#1c0503"], bordo: "#FF9A4D", testo: "#F4F7FF", acc: "#FFD24D", sotto: "rgba(244,247,255,.74)", luce: "rgba(255,154,77,.16)" },
  };
  window.temaCarta = function (ovr, speciale, calib) {
    if (speciale && TEMI[speciale.tipo]) return Object.assign({ chiave: speciale.tipo, speciale: true, motivo: speciale.sotto }, TEMI[speciale.tipo]);
    if (calib) return Object.assign({ chiave: "calib", speciale: false }, TEMI.calib);
    const k = ovr >= 75 ? "oro" : ovr >= 65 ? "argento" : "bronzo";
    return Object.assign({ chiave: k, speciale: false }, TEMI[k]);
  };

  function radar(g, voci, cx, cy, r, T) {
    const n = voci.length, ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / n, pt = (i, k) => [cx + Math.cos(ang(i)) * r * k, cy + Math.sin(ang(i)) * r * k];
    g.lineWidth = 2; g.strokeStyle = T.sotto; g.globalAlpha = 0.35;
    [0.25, 0.5, 0.75, 1].forEach((k) => { g.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = pt(i, k); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke(); });
    for (let i = 0; i < n; i++) { const [x, y] = pt(i, 1); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); }
    g.globalAlpha = 1;
    const k = (v) => Math.max(0.08, Math.min(1, (v - 40) / 59));
    g.beginPath(); voci.forEach((vo, i) => { const [x, y] = pt(i, k(vo.v)); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
    g.fillStyle = T.luce.replace(/[\d.]+\)$/, ".55)"); g.fill(); g.lineWidth = 6; g.strokeStyle = T.acc; g.stroke();
    voci.forEach((vo, i) => { const [x, y] = pt(i, k(vo.v)); g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = T.acc; g.fill(); });
    voci.forEach((vo, i) => {
      const [x, y] = pt(i, 1.32), al = Math.abs(x - cx) < 10 ? "center" : x > cx ? "left" : "right", dx = al === "left" ? -30 : al === "right" ? 30 : 0;
      scrivi(g, vo.et + (vo.stima ? "*" : ""), x + dx, y - 6, 700, 26, T.sotto, al, null, null, "normal");
      scrivi(g, String(vo.v), x + dx, y + 40, 900, 46, T.testo, al, null, null, "normal");
    });
  }

  // trama dei fori della racchetta
  function fori(g, x, y, w, h, col, passo) {
    g.fillStyle = col; passo = passo || 34;
    for (let r = 0, yy = y; yy < y + h; r++, yy += passo * 0.87)
      for (let xx = x + (r % 2 ? passo / 2 : 0); xx < x + w; xx += passo) { g.beginPath(); g.arc(xx, yy, 5, 0, Math.PI * 2); g.fill(); }
  }
  const alfa = (col, a) => { // "#rrggbb" -> rgba
    if (col[0] !== "#") return col.replace(/[\d.]+\)$/, a + ")");
    const n = parseInt(col.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };

  window.disegnaCarta = function (a, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const gi = a.giocatore, T = opt.tema || window.temaCarta(60, a.speciale, opt.calib);
    const chiaro = T.chiave === "argento" || T.chiave === "oro"; // carta chiara, testo scuro

    // ---- sfondo: blu notte con l'alone del colore della carta e i raggi
    fondo(g, 11);
    g.fillStyle = "rgba(4,10,36,.55)"; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, 760); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 24; i++) { g.rotate((Math.PI * 2) / 24); const rg = g.createLinearGradient(0, 0, 0, -1100); rg.addColorStop(0, alfa(T.bordo, i % 2 ? 0.10 : 0.05)); rg.addColorStop(1, alfa(T.bordo, 0));
      g.fillStyle = rg; g.beginPath(); g.moveTo(0, 0); g.lineTo(-48, -1100); g.lineTo(48, -1100); g.fill(); }
    g.restore();
    const alone = g.createRadialGradient(W / 2, 800, 60, W / 2, 800, 760); alone.addColorStop(0, alfa(T.bordo, 0.42)); alone.addColorStop(1, alfa(T.bordo, 0));
    g.fillStyle = alone; g.fillRect(0, 0, W, H);
    testata(g, opt);
    scrivi(g, T.speciale ? "CARTA " + T.nome : "LA MIA CARTA", W - 70, 132, 800, 32, T.speciale ? T.bordo : PALLA, "right", 460, 20, "semi-expanded");

    // ---- lo scudo
    const cx = 80, cy = 214, cw = W - 160, ch = 1296;
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 90; g.shadowOffsetY = 30;
    scudo(g, cx, cy, cw, ch); const sf = g.createLinearGradient(cx, cy, cx + cw * 0.7, cy + ch);
    sf.addColorStop(0, T.c[0]); sf.addColorStop(0.45, T.c[1]); sf.addColorStop(1, T.c[2]); g.fillStyle = sf; g.fill(); g.restore();

    g.save(); scudo(g, cx, cy, cw, ch); g.clip();
    // trama a fori, più fitta in alto
    const tr = g.createLinearGradient(0, cy, 0, cy + ch); tr.addColorStop(0, alfa(chiaro ? "#000000" : "#ffffff", chiaro ? 0.07 : 0.06)); tr.addColorStop(1, alfa(chiaro ? "#000000" : "#ffffff", 0));
    g.save(); g.globalAlpha = 1; fori(g, cx, cy, cw, ch * 0.62, chiaro ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.055)", 36); g.restore();
    // foto grande in alto a destra, sfumata dentro la carta
    const fs = 530, fx = cx + cw - fs - 34, fy = cy + 44;
    if (opt.foto) { // foto sfumata con una maschera: si fonde con qualsiasi colore della carta
      const im = opt.foto, lato = Math.min(im.width, im.height), oc = document.createElement("canvas"); oc.width = oc.height = fs;
      const o = oc.getContext("2d"); o.drawImage(im, (im.width - lato) / 2, (im.height - lato) / 2, lato, lato, 0, 0, fs, fs);
      o.globalCompositeOperation = "destination-in";
      const mx = o.createLinearGradient(0, 0, fs, 0); mx.addColorStop(0, "rgba(0,0,0,0)"); mx.addColorStop(0.34, "rgba(0,0,0,1)"); o.fillStyle = mx; o.fillRect(0, 0, fs, fs);
      const my = o.createLinearGradient(0, 0, 0, fs); my.addColorStop(0, "rgba(0,0,0,.0)"); my.addColorStop(0.1, "rgba(0,0,0,1)"); my.addColorStop(0.74, "rgba(0,0,0,1)"); my.addColorStop(1, "rgba(0,0,0,0)"); o.fillStyle = my; o.fillRect(0, 0, fs, fs);
      g.drawImage(oc, fx, fy);
    } else {
      g.save(); g.globalAlpha = chiaro ? 0.16 : 0.2;
      scrivi(g, iniziali(gi.nome), fx + fs / 2 + 20, fy + fs * 0.7, 900, 400, T.testo, "center", fs - 20, 200, "semi-expanded"); g.restore();
    }
    // riflessi metallici
    [[0.18, 0.22], [0.5, 0.1], [0.8, 0.16]].forEach(([p, al]) => {
      const lu = g.createLinearGradient(cx, cy, cx + cw, cy + ch * 0.7);
      lu.addColorStop(Math.max(0, p - 0.06), "rgba(255,255,255,0)"); lu.addColorStop(p, `rgba(255,255,255,${chiaro ? al * 1.4 : al})`); lu.addColorStop(Math.min(1, p + 0.06), "rgba(255,255,255,0)");
      g.fillStyle = lu; g.fillRect(cx, cy, cw, ch);
    });
    // olografico sulle carte speciali
    if (T.speciale) {
      g.globalCompositeOperation = "overlay";
      const ho = g.createLinearGradient(cx, cy + ch, cx + cw, cy);
      ["#ff4d6d", "#ffd24d", "#4dffb8", "#4dc3ff", "#b84dff", "#ff4d6d"].forEach((c, i) => ho.addColorStop(i / 5, c));
      g.globalAlpha = 0.35; g.fillStyle = ho; g.fillRect(cx, cy, cw, ch); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      let se = 23; const r2 = () => ((se = (se * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 90; i++) { const x = cx + r2() * cw, y = cy + r2() * ch, r = 1.5 + r2() * 3.5; g.globalAlpha = 0.25 + r2() * 0.6;
        g.fillStyle = T.bordo; g.beginPath(); g.moveTo(x, y - r * 2.4); g.lineTo(x + r * 0.6, y); g.lineTo(x, y + r * 2.4); g.lineTo(x - r * 0.6, y); g.fill(); }
      g.globalAlpha = 1;
    }
    g.restore();

    // bordo a rilievo: metallo chiaro-scuro-chiaro + filo interno
    g.lineJoin = "round"; scudo(g, cx, cy, cw, ch);
    const bm = g.createLinearGradient(cx, cy, cx + cw, cy + ch); bm.addColorStop(0, "#ffffff"); bm.addColorStop(0.25, T.bordo); bm.addColorStop(0.55, alfa(T.c[2], 1)); bm.addColorStop(0.8, T.bordo); bm.addColorStop(1, "#ffffff");
    g.lineWidth = 14; g.strokeStyle = bm; g.stroke();
    scudo(g, cx + 24, cy + 24, cw - 48, ch - 48); g.lineWidth = 2.5; g.strokeStyle = alfa(T.bordo, 0.7); g.stroke();

    // ---- colonna di sinistra: livello, ruolo, emblema
    const lx = cx + 76;
    g.save(); g.shadowColor = chiaro ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.45)"; g.shadowBlur = 18; g.shadowOffsetY = 4;
    scrivi(g, String(Math.round(gi.livello)), lx - 6, cy + 214, 900, 168, T.acc, "left", 420, 110, "normal"); g.restore();
    scrivi(g, opt.calib ? "LIVELLO PROVVISORIO" : "LIVELLO", lx, cy + 262, 800, 30, T.testo, "left", 400, 18, "expanded");
    g.fillStyle = alfa(T.bordo, 0.9); g.fillRect(lx, cy + 286, 120, 5);
    const ruolo = { destra: ["DX", "GIOCA A DESTRA"], sinistra: ["SX", "GIOCA A SINISTRA"], entrambi: ["DX·SX", "DESTRA E SINISTRA"] }[gi.lato];
    if (ruolo) {
      scrivi(g, ruolo[0], lx, cy + 362, 900, 64, T.testo, "left", 300, 40, "normal");
      scrivi(g, ruolo[1], lx, cy + 398, 700, 24, T.sotto, "left", 300, 16, "normal");
    }
    if (opt.logo) { g.save(); g.beginPath(); g.roundRect(lx, cy + 428, 68, 68, 15); g.clip(); g.drawImage(opt.logo, lx, cy + 428, 68, 68); g.restore();
      g.beginPath(); g.arc(lx + 34, cy + 462, 37, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = alfa(T.bordo, 0.9); g.stroke(); }

    // ---- nome su fascia metallica
    const ny = cy + 596;
    const fa = g.createLinearGradient(cx, 0, cx + cw, 0); fa.addColorStop(0, alfa(T.bordo, 0)); fa.addColorStop(0.2, alfa(T.bordo, chiaro ? 0.5 : 0.28)); fa.addColorStop(0.8, alfa(T.bordo, chiaro ? 0.5 : 0.28)); fa.addColorStop(1, alfa(T.bordo, 0));
    g.fillStyle = fa; g.globalAlpha = 0.8; g.fillRect(cx + 30, ny - 92, cw - 60, 120); g.globalAlpha = 1;
    g.fillStyle = alfa(T.bordo, 0.8); g.fillRect(cx + 120, ny - 94, cw - 240, 3); g.fillRect(cx + 120, ny + 26, cw - 240, 3);
    scrivi(g, gi.nome.toUpperCase(), cx + cw / 2, ny, 900, 96, T.testo, "center", cw - 140, 50, "normal");
    const sotto = T.speciale && T.motivo ? T.motivo.toUpperCase() : (opt.fascia || "").toUpperCase();
    if (sotto) scrivi(g, sotto, cx + cw / 2, ny + 78, 800, 32, T.acc, "center", cw - 160, 20, "semi-expanded");

    // ---- stile di gioco: radar a sinistra, 6 numeri a destra
    const voci = window.vociCarta(a), top = voci.reduce((m, v) => (v.v > m.v ? v : m), voci[0]);
    const sy = ny + 124;
    scrivi(g, "STILE DI GIOCO", cx + cw / 2, sy + 10, 800, 26, T.sotto, "center", null, null, "expanded");
    radarPieno(g, voci, cx + 240, sy + 200, 126, T, top);
    const rx = cx + 450, rw = cx + cw - 76 - rx;
    voci.forEach((vo, i) => {
      const y = sy + 42 + i * 53, forte = vo === top;
      if (forte) { rr(g, rx - 16, y - 2, rw + 32, 52, 26); g.fillStyle = T.bordo; g.fill(); stella(g, rx + rw - 14, y + 24, 15, chiaro ? T.testo : SCURO);
        }
      const ct = forte ? (chiaro ? T.testo : SCURO) : T.testo;
      scrivi(g, String(vo.v), rx, y + 39, 900, 42, forte ? ct : T.acc, "left", null, null, "normal");
      scrivi(g, vo.et + (vo.stima ? "*" : ""), rx + 76, y + 37, 800, 27, ct, "left", rw - 130, 18, "semi-expanded");
      if (!forte) { g.fillStyle = alfa(chiaro ? "#000000" : "#ffffff", 0.12); g.fillRect(rx + 76, y + 46, rw - 76, 4); g.fillStyle = T.acc; g.fillRect(rx + 76, y + 46, (rw - 76) * Math.max(0.05, (vo.v - 40) / 59), 4); }
    });

    // ---- rarità sulla punta
    const ry = cy + ch - 118;
    { const t = "PUNTO FORTE: " + top.et, w = larghezza(g, t, 800, 26, "semi-expanded");
      stella(g, cx + cw / 2 - w / 2 - 6, ry - 61, 13, T.testo); scrivi(g, t, cx + cw / 2 + 12, ry - 52, 800, 26, T.testo, "center", 560, 16, "semi-expanded"); }
    scrivi(g, "◆  " + T.nome + "  ◆", cx + cw / 2, ry, 850, 26, chiaro ? T.testo : T.bordo, "center", 420, 16, "expanded");

    // numeri sotto la carta
    // sotto le 5 partite niente "0%" o "0 migliore in campo": partite, livello e punto forte
    const st = a.stat || {}, pochi = (st.partite || 0) < 5, liv = gi && gi.livello ? String(Math.round(gi.livello)) : "—";
    const tiles = pochi
      ? [[String(st.partite || 0), "PARTITE"], [liv, "LIVELLO"], [top.et, "PUNTO FORTE"]]
      : [[String(st.partite || 0), "PARTITE"], [Math.round((st.vinte / st.partite) * 100) + "%", "VITTORIE"], [String(a.mvp || 0), "MIGLIORE IN CAMPO"]];
    const tw = (W - 140 - 2 * 18) / 3;
    tiles.forEach(([v, et], i) => {
      const x = 70 + i * (tw + 18), on = !pochi && i === 2 && a.mvp;
      rr(g, x, 1574, tw, 150, 26); g.fillStyle = on ? PALLA : "rgba(7,20,64,.78)"; g.fill();
      if (!on) { g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.12)"; g.stroke(); }
      if (on) corona(g, x + tw - 58, 1590, 36, SCURO);
      scrivi(g, v, x + tw / 2, 1662, 900, 70, on ? SCURO : BIANCO, "center", tw - 30, 40, "normal");
      scrivi(g, et, x + tw / 2, 1702, 700, 22, on ? SCURO : CHIARO, "center", tw - 24, 16, "normal");
    });
    if (voci.some((vo) => vo.stima)) scrivi(g, "* stima dal questionario, da confermare con le pagelle", W / 2, 1548, 500, 22, CHIARO, "center", W - 160, 16, "normal");
    invito(g, "E la tua carta di padel quanto vale?");
    return cv;
  };
  function stella(g, x, y, r, col) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = col; g.fill(); }
  // radar pieno con alone, senza etichette (i numeri stanno a fianco)
  function radarPieno(g, voci, cx, cy, r, T, top) {
    const n = voci.length, ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / n, pt = (i, k) => [cx + Math.cos(ang(i)) * r * k, cy + Math.sin(ang(i)) * r * k];
    const k = (v) => Math.max(0.1, Math.min(1, (v - 40) / 59));
    g.save();
    [1, 0.75, 0.5, 0.25].forEach((q, j) => { g.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = pt(i, q); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath();
      g.fillStyle = j % 2 ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.06)"; g.fill(); g.lineWidth = 2; g.strokeStyle = T.sotto; g.globalAlpha = 0.3; g.stroke(); g.globalAlpha = 1; });
    for (let i = 0; i < n; i++) { const [x, y] = pt(i, 1); g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.lineWidth = 2; g.strokeStyle = T.sotto; g.globalAlpha = 0.25; g.stroke(); g.globalAlpha = 1; }
    g.beginPath(); voci.forEach((vo, i) => { const [x, y] = pt(i, k(vo.v)); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
    const pf = g.createRadialGradient(cx, cy, 10, cx, cy, r); pf.addColorStop(0, alfa(T.acc, 0.25)); pf.addColorStop(1, alfa(T.acc, 0.6));
    g.shadowColor = alfa(T.acc, 0.8); g.shadowBlur = 24; g.fillStyle = pf; g.fill(); g.shadowBlur = 0;
    g.lineWidth = 6; g.lineJoin = "round"; g.strokeStyle = T.acc; g.stroke();
    voci.forEach((vo, i) => { const [x, y] = pt(i, k(vo.v)); g.beginPath(); g.arc(x, y, vo === top ? 13 : 8, 0, Math.PI * 2); g.fillStyle = vo === top ? T.bordo : T.acc; g.fill();
      if (vo === top) { g.lineWidth = 4; g.strokeStyle = T.acc; g.stroke(); } });
    // sigle attorno
    voci.forEach((vo, i) => { const [x, y] = pt(i, 1.24); scrivi(g, vo.et.slice(0, 3), x, y + 8, 800, 21, T.sotto, "center", null, null, "normal"); });
    g.restore();
  }
  window.disegnaCarta.ATTR = ATTR;
  window.disegnaCarta.TEMI = TEMI;

  // =================================================================== sfida tra carte
  function miniCarta(g, x, y, w, h, a, foto, T) {
    const gi = a.giocatore, chiaro = T.chiave === "argento" || T.chiave === "oro";
    g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 50; g.shadowOffsetY = 18;
    scudo(g, x, y, w, h); const sf = g.createLinearGradient(x, y, x + w * 0.7, y + h);
    sf.addColorStop(0, T.c[0]); sf.addColorStop(0.45, T.c[1]); sf.addColorStop(1, T.c[2]); g.fillStyle = sf; g.fill(); g.restore();
    g.save(); scudo(g, x, y, w, h); g.clip();
    fori(g, x, y, w, h * 0.6, chiaro ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.055)", 28);
    const lu = g.createLinearGradient(x, y, x + w, y + h * 0.7); lu.addColorStop(0.28, "rgba(255,255,255,0)"); lu.addColorStop(0.36, `rgba(255,255,255,${chiaro ? 0.3 : 0.14})`); lu.addColorStop(0.44, "rgba(255,255,255,0)");
    g.fillStyle = lu; g.fillRect(x, y, w, h); g.restore();
    g.lineJoin = "round"; scudo(g, x, y, w, h);
    const bm = g.createLinearGradient(x, y, x + w, y + h); bm.addColorStop(0, "#ffffff"); bm.addColorStop(0.3, T.bordo); bm.addColorStop(0.6, alfa(T.c[2], 1)); bm.addColorStop(1, T.bordo);
    g.lineWidth = 10; g.strokeStyle = bm; g.stroke();
    cerchioFoto(g, foto, gi.nome, x + w / 2, y + 170, 104, T.bordo, "rgba(255,255,255,.16)");
    g.save(); g.shadowColor = chiaro ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.4)"; g.shadowBlur = 14;
    scrivi(g, String(Math.round(gi.livello)), x + w / 2, y + 400, 900, 120, T.acc, "center", w - 60, 70, "normal"); g.restore();
    scrivi(g, gi.partite_livello < 5 ? "LIVELLO PROVVISORIO" : "LIVELLO", x + w / 2, y + 440, 800, 22, T.testo, "center", w - 80, 14, "expanded");
    scrivi(g, gi.nome.toUpperCase(), x + w / 2, y + 512, 900, 50, T.testo, "center", w - 70, 28, "normal");
    scrivi(g, "◆ " + T.nome + " ◆", x + w / 2, y + 562, 850, 20, chiaro ? T.testo : T.bordo, "center", w - 120, 12, "expanded");
  }
  window.disegnaSfida = function (io, lui, h, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    fondo(g, 19);
    testata(g, opt);
    scrivi(g, "SFIDA TRA CARTE", W - 70, 132, 800, 32, PALLA, "right", 460, 20, "semi-expanded");
    // le due carte e il VS
    const tIo = opt.temaIo || window.temaCarta(60), tLui = opt.temaLui || window.temaCarta(60);
    const alIo = g.createRadialGradient(290, 560, 40, 290, 560, 420); alIo.addColorStop(0, alfa(tIo.bordo, 0.35)); alIo.addColorStop(1, alfa(tIo.bordo, 0));
    g.fillStyle = alIo; g.fillRect(0, 150, W / 2, 820);
    const alLui = g.createRadialGradient(790, 560, 40, 790, 560, 420); alLui.addColorStop(0, alfa(tLui.bordo, 0.35)); alLui.addColorStop(1, alfa(tLui.bordo, 0));
    g.fillStyle = alLui; g.fillRect(W / 2, 150, W / 2, 820);
    miniCarta(g, 64, 230, 440, 640, io, opt.fotoIo, tIo);
    miniCarta(g, 576, 230, 440, 640, lui, opt.fotoLui, tLui);
    g.save(); g.shadowColor = alfa(PALLA, 0.8); g.shadowBlur = 40;
    g.beginPath(); g.arc(W / 2, 560, 66, 0, Math.PI * 2); g.fillStyle = PALLA; g.fill(); g.restore();
    g.beginPath(); g.arc(W / 2, 560, 66, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = SCURO; g.stroke();
    scrivi(g, "VS", W / 2, 586, 900, 70, SCURO, "center", null, null, "semi-expanded");

    // testa a testa
    const c = h && h.contro, ins = h && h.insieme, y0 = 920;
    rr(g, 64, y0, W - 128, 290, 30); g.fillStyle = "rgba(7,20,64,.78)"; g.fill(); g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.12)"; g.stroke();
    scrivi(g, "TESTA A TESTA", W / 2, y0 + 56, 800, 28, CHIARO, "center", null, null, "expanded");
    if (c && c.partite) {
      const mie = c.vinte_b, sue = c.vinte_a;
      scrivi(g, String(mie), W / 2 - 70, y0 + 196, 900, 150, mie >= sue ? PALLA : BIANCO, "right", null, null, "normal");
      scrivi(g, "–", W / 2, y0 + 180, 800, 90, GRIGIO, "center", null, null, "normal");
      scrivi(g, String(sue), W / 2 + 70, y0 + 196, 900, 150, sue >= mie ? PALLA : BIANCO, "left", null, null, "normal");
      scrivi(g, `${c.partite} ${c.partite === 1 ? "SFIDA" : "SFIDE"}${c.pari ? " · " + c.pari + " PARI" : ""}`, W / 2, y0 + 252, 700, 24, CHIARO, "center", 500, 16, "normal");
      scrivi(g, "VITTORIE", 120, y0 + 252, 700, 22, CHIARO, "left", null, null, "normal");
      scrivi(g, "VITTORIE", W - 120, y0 + 252, 700, 22, CHIARO, "right", null, null, "normal");
    } else {
      scrivi(g, "MAI SFIDATI", W / 2, y0 + 160, 900, 84, BIANCO, "center", W - 200, 40, "normal");
      scrivi(g, "Chi vince la prima?", W / 2, y0 + 224, 650, 38, PALLA, "center", W - 200, 22, "normal");
    }
    if (ins && ins.partite) scrivi(g, `In coppia: ${ins.vinte} ${ins.vinte === 1 ? "vinta" : "vinte"} su ${ins.partite}`, W / 2, y0 + 330, 650, 30, CHIARO, "center", W - 200, 20, "normal");

    // skill a confronto
    const vi = window.vociCarta(io), vl = window.vociCarta(lui), sy = 1300, rh = 70, mezzo = W / 2, lb = 300;
    vi.forEach((v, i) => {
      const y = sy + i * rh, a = v.v, b = vl[i].v;
      scrivi(g, v.et, mezzo, y + 30, 800, 24, CHIARO, "center", 170, 16, "semi-expanded");
      const pa = Math.max(0.06, (a - 40) / 59), pb = Math.max(0.06, (b - 40) / 59);
      g.fillStyle = "rgba(255,255,255,.1)"; rr(g, mezzo - 100 - lb, y + 42, lb, 12, 6); g.fill(); rr(g, mezzo + 100, y + 42, lb, 12, 6); g.fill();
      g.fillStyle = a >= b ? PALLA : "rgba(201,214,250,.55)"; rr(g, mezzo - 100 - lb * pa, y + 42, lb * pa, 12, 6); g.fill();
      g.fillStyle = b >= a ? PALLA : "rgba(201,214,250,.55)"; rr(g, mezzo + 100, y + 42, lb * pb, 12, 6); g.fill();
      scrivi(g, String(a), mezzo - 110 - lb - 14, y + 58, 900, 46, a >= b ? PALLA : BIANCO, "right", null, null, "normal");
      scrivi(g, String(b), mezzo + 110 + lb + 14, y + 58, 900, 46, b >= a ? PALLA : BIANCO, "left", null, null, "normal");
    });
    invito(g, "Sfida anche tu i tuoi amici");
    return cv;
  };

  // =================================================================== classifica del circolo (storie 1080×1920)
  function logoTondo(g, img, nome, x, y, r) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.closePath(); g.fillStyle = BIANCO; g.fill();
    if (img) { g.clip(); const k = Math.min((r * 1.7) / img.width, (r * 1.7) / img.height); g.drawImage(img, x - (img.width * k) / 2, y - (img.height * k) / 2, img.width * k, img.height * k); }
    else scrivi(g, iniziali(String(nome || "").split(/\s+/).filter((w) => w.length > 3 || /^[A-Z0-9]/.test(w)).join(" ") || nome), x, y + r * 0.3, 900, r * 0.8, CAMPO, "center", null, null, "normal");
    g.restore();
    g.beginPath(); g.arc(x, y, r + 6, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = PALLA; g.stroke();
  }
  const pt = (p) => String(+(+p).toFixed(2)).replace(".", ",");
  window.disegnaClassifica = function (d, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    fondo(g, 21);
    testata(g, opt, opt.periodo || "");
    logoTondo(g, opt.logoC, d.nome, W / 2, 350, 110);
    scrivi(g, "CLASSIFICA DEL CIRCOLO", W / 2, 530, 800, 30, PALLA, "center", W - 160, 20, "expanded");
    scrivi(g, d.nome.toUpperCase(), W / 2, 612, 900, 74, BIANCO, "center", W - 140, 36, "condensed");
    const cl = d.classifica || [], top = cl.slice(0, 5), mia = cl.findIndex((r) => r.id === opt.mio);
    let y = 680;
    top.forEach((r, i) => {
      const io = r.id === opt.mio, h = 150;
      rr(g, 70, y, W - 140, h - 18, 30); g.fillStyle = io ? PALLA : i === 0 ? "rgba(228,245,66,.14)" : "rgba(7,20,64,.72)"; g.fill();
      if (!io) { g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.10)"; g.stroke(); }
      const col = io ? SCURO : BIANCO;
      scrivi(g, String(i + 1), 140, y + 92, 900, 76, io ? SCURO : i === 0 ? PALLA : CHIARO, "center", 100, 40, "normal");
      if (i === 0) corona(g, 118, y + 6, 44, io ? SCURO : PALLA);
      scrivi(g, r.nome, 210, y + 70, 850, 50, col, "left", 560, 28, "semi-expanded");
      scrivi(g, `${r.partite} ${r.partite === 1 ? "partita" : "partite"} · ${r.vinte} vinte`, 210, y + 110, 600, 28, io ? SCURO : CHIARO, "left", 560, 18, "normal");
      scrivi(g, pt(r.punti), W - 110, y + 82, 900, 66, col, "right", 220, 34, "normal");
      scrivi(g, "PUNTI", W - 110, y + 112, 700, 22, io ? SCURO : CHIARO, "right", 200, 16, "normal");
      y += h;
    });
    if (!top.length) scrivi(g, "La classifica si apre con la prima partita confermata", W / 2, y + 80, 700, 34, CHIARO, "center", W - 160, 20, "normal");
    if (mia >= 5) {
      const r = cl[mia]; y += 10;
      scrivi(g, "· · ·", W / 2, y + 10, 900, 40, CHIARO, "center");
      y += 40; rr(g, 70, y, W - 140, 132, 30); g.fillStyle = PALLA; g.fill();
      scrivi(g, String(mia + 1), 140, y + 92, 900, 76, SCURO, "center", 100, 40, "normal");
      scrivi(g, r.nome, 210, y + 70, 850, 50, SCURO, "left", 560, 28, "semi-expanded");
      scrivi(g, `${r.partite} ${r.partite === 1 ? "partita" : "partite"} · ${r.vinte} vinte`, 210, y + 110, 600, 28, SCURO, "left", 560, 18, "normal");
      scrivi(g, pt(r.punti), W - 110, y + 82, 900, 66, SCURO, "right", 220, 34, "normal");
      scrivi(g, "PUNTI", W - 110, y + 112, 700, 22, SCURO, "right", 200, 16, "normal");
    }
    invito(g, "Entra anche tu nella classifica del circolo");
    return cv;
  };

  // =================================================================== cartello QR per la reception (A4 verticale)
  window.disegnaCartello = function (d, qr, opt) {
    opt = opt || {};
    const CW = 1240, CH = 1754, cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
    const g = cv.getContext("2d");
    const sf = g.createLinearGradient(0, 0, 0, CH); sf.addColorStop(0, CAMPO); sf.addColorStop(1, CAMPO3); g.fillStyle = sf; g.fillRect(0, 0, CW, CH);
    logoTondo(g, opt.logoC, d.nome, CW / 2, 190, 105);
    scrivi(g, d.nome.toUpperCase(), CW / 2, 390, 900, 70, BIANCO, "center", CW - 160, 36, "condensed");
    scrivi(g, "Entra nella classifica del circolo", CW / 2, 470, 850, 54, PALLA, "center", CW - 160, 30, "semi-expanded");
    const q = 760, qx = (CW - q) / 2, qy = 540;
    rr(g, qx - 30, qy - 30, q + 60, q + 60, 40); g.fillStyle = BIANCO; g.fill();
    g.imageSmoothingEnabled = false; g.drawImage(qr, qx, qy, q, q); g.imageSmoothingEnabled = true;
    const passi = ["Inquadra il QR con la fotocamera", "Entra con Google, Apple o email", "Segna le partite: un avversario conferma e sali in classifica"];
    passi.forEach((t, i) => {
      const y = 1420 + i * 82;
      g.beginPath(); g.arc(170, y - 14, 30, 0, Math.PI * 2); g.fillStyle = PALLA; g.fill();
      scrivi(g, String(i + 1), 170, y, 900, 36, SCURO, "center");
      scrivi(g, t, 222, y, 700, 38, BIANCO, "left", CW - 300, 24, "normal");
    });
    if (opt.logo) { g.save(); g.beginPath(); g.roundRect(CW / 2 - 250, CH - 108, 56, 56, 13); g.clip(); g.drawImage(opt.logo, CW / 2 - 250, CH - 108, 56, 56); g.restore(); }
    scrivi(g, "Tabellino · gratis, niente da installare", CW / 2 - 178, CH - 66, 700, 30, CHIARO, "left", 560, 20, "normal");
    return cv;
  };

  // =================================================================== wrapped del mese
  window.disegnaWrapped = function (w, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    fondo(g, 13);
    testata(g, opt);
    scrivi(g, "IL MIO", 72, 330, 900, 90, BIANCO);
    scrivi(g, (opt.mese || "").toUpperCase(), 66, 460, 900, 170, PALLA, "left", opt.foto ? 640 : W - 140, 90);
    if (opt.foto) cerchioFoto(g, opt.foto, w.nome, W - 200, 360, 130, PALLA);
    scrivi(g, w.nome.toUpperCase(), 72, 540, 800, 44, CHIARO, "left", W - 144);
    const tiles = [
      [String(w.partite), "PARTITE"], [String(w.vinte), "VINTE"], [Math.round((w.vinte / w.partite) * 100) + "%", "VITTORIE"],
      [opt.dl == null ? "—" : (opt.dl >= 0 ? "+" : "") + opt.dl, "LIVELLO"], [String(w.miglior_serie), "SERIE MIGLIORE"], [`${w.set_vinti}-${w.set_persi}`, "SET"],
    ];
    tiles.forEach(([v, et], i) => {
      const col = i % 3, row = Math.floor(i / 3), tw = (W - 144 - 40) / 3, x = 72 + col * (tw + 20), y = 600 + row * 250;
      rr(g, x, y, tw, 230, 26); g.fillStyle = i === 3 && opt.dl != null ? (opt.dl >= 0 ? VERDE : ROSSO) : i === 1 ? PALLA : "rgba(7,20,64,.72)"; g.fill();
      const sc = i === 1 || (i === 3 && opt.dl != null);
      scrivi(g, v, x + tw / 2, y + 140, 900, 110, sc ? NAVY : BIANCO, "center", tw - 30, 50);
      scrivi(g, et, x + tw / 2, y + 196, 800, 30, sc ? NAVY : CHIARO, "center", tw - 20, 18);
    });
    let y = 1170;
    const riga = (et, val) => {
      if (!val) return;
      rr(g, 72, y, W - 144, 110, 22); g.fillStyle = "rgba(7,20,64,.6)"; g.fill();
      scrivi(g, et, 110, y + 46, 800, 30, CHIARO);
      scrivi(g, val.toUpperCase(), 110, y + 92, 900, 46, BIANCO, "left", W - 220, 26);
      y += 128;
    };
    riga("COMPAGNO DEL MESE", w.compagno && `${w.compagno.nome} · ${w.compagno.v} vinte su ${w.compagno.n}`);
    riga("BESTIA NERA", w.bestia_nera && `${w.bestia_nera.nome} · ${w.bestia_nera.p} sconfitte`);
    riga("IL MIO GIORNO", opt.giorno && `il ${opt.giorno}${w.circolo ? " · " + w.circolo : ""}`);
    invito(g, "E il tuo mese di padel com'è andato?");
    return cv;
  };

  // =================================================================== settimana perfetta
  window.disegnaSettimana = function (ob, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    fondo(g, 17);
    g.save(); g.translate(W / 2, 560);
    for (let i = 0; i < 18; i++) { g.rotate((Math.PI * 2) / 18); g.fillStyle = "rgba(228,245,66,.05)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -1300); g.lineTo(60, -1300); g.fill(); }
    g.restore();
    let seme = 17; const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    const colori = [PALLA, VERDE, ARANCIO, "#8FE3FF", BIANCO];
    for (let i = 0; i < 140; i++) {
      const x = rnd() * W, y = 220 + rnd() * 760; g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
      g.fillStyle = colori[i % colori.length]; g.globalAlpha = 0.35 + rnd() * 0.5; g.fillRect(-9, -4, 18, 8); g.restore();
    }
    g.globalAlpha = 1;
    const gm = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    testata(g, opt, `${gm(ob.inizio_settimana)} – ${gm(ob.fine_settimana)}`);
    scrivi(g, "SETTIMANA", W / 2, 370, 900, 130, BIANCO, "center");
    g.save(); g.shadowColor = PALLA; g.shadowBlur = 40; scrivi(g, "PERFETTA", W / 2, 560, 900, 230, PALLA, "center", W - 120, 120); g.restore();
    let ny = 690;
    if (opt.foto) { cerchioFoto(g, opt.foto, opt.nome, W / 2, 760, 96, PALLA); ny = 920; }
    scrivi(g, (opt.nome || "").toUpperCase(), W / 2, ny, 900, 64, BIANCO, "center", W - 200, 36);
    scrivi(g, "TUTTI GLI OBIETTIVI COMPLETATI", W / 2, ny + 52, 800, 34, VERDE, "center");
    let y = ny + 110;
    ob.settimana.forEach((o) => {
      rr(g, 72, y, W - 144, 128, 26); g.fillStyle = "rgba(7,20,64,.78)"; g.fill();
      g.lineWidth = 3; g.strokeStyle = "rgba(59,224,143,.55)"; g.stroke();
      g.beginPath(); g.arc(142, y + 64, 34, 0, Math.PI * 2); g.fillStyle = VERDE; g.fill();
      g.strokeStyle = NAVY; g.lineWidth = 9; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); g.moveTo(126, y + 65); g.lineTo(138, y + 78); g.lineTo(160, y + 50); g.stroke(); g.lineCap = "butt";
      scrivi(g, o.titolo.toUpperCase(), 200, y + 80, 900, 46, BIANCO, "left", W - 144 - 128 - 190, 26);
      scrivi(g, `+${o.xp} XP`, W - 104, y + 78, 900, 42, PALLA, "right");
      y += 146;
    });
    const xp = ob.settimana.reduce((t, o) => t + o.xp, 0);
    const tiles = [[String(ob.partite_sett || 0), "PARTITE"], [String(ob.vinte_sett || 0), "VINTE"], ["+" + xp, "XP"], [String(ob.serie_settimane || 0), ob.serie_settimane === 1 ? "SETTIMANA DI FILA" : "SETTIMANE DI FILA"]];
    const tw = (W - 144 - 3 * 18) / 4;
    tiles.forEach(([v, et], i) => {
      const x = 72 + i * (tw + 18);
      rr(g, x, y + 10, tw, 200, 24); g.fillStyle = i === 2 ? PALLA : "rgba(7,20,64,.78)"; g.fill();
      scrivi(g, v, x + tw / 2, y + 130, 900, 96, i === 2 ? NAVY : BIANCO, "center", tw - 20, 50);
      scrivi(g, et, x + tw / 2, y + 180, 800, 26, i === 2 ? NAVY : CHIARO, "center", tw - 16, 16);
    });
    invito(g, "E la tua settimana di padel com'è andata?");
    return cv;
  };
  window.caricaFontCard = () => Promise.all(["900", "850", "800", "700", "600"].map((p) => document.fonts.load(`${p} 60px Archivo`))).catch(() => {});
})();
