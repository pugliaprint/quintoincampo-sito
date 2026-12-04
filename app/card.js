// Tabellino · card da condividere (1080×1920, storie Instagram e WhatsApp).
// window.disegnaCard(p, { logo }) -> canvas. p = { data, circolo, vincitore: "A"|"B"|null, set: [[a,b,tbA,tbB],...], posti: [{nome, coppia}] }
// Stile: campo da padel in prospettiva illuminato, vincitori in grande, segnapunti da TV. Solo Barlow Condensed (sicuro su ogni telefono).
(function () {
  "use strict";
  const W = 1080, H = 1920;
  const NAVY = "#0B1838", NOTTE = "#050c20", PALLA = "#DFFF4F", BIANCO = "#F4F7FF", GRIGIO = "#9FB0D9", VERDE = "#3BE08F", ARANCIO = "#FF9A4D", CAMPO = "#1E5BD8";
  const F = (peso, px) => `italic ${peso} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;

  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // testo che sta sempre in una larghezza: rimpicciolisce, poi abbrevia il cognome
  function adatta(g, txt, maxW, px, minPx, peso) {
    let t = txt, s = px;
    g.font = F(peso, s);
    while (g.measureText(t).width > maxW && s > minPx) { s -= 2; g.font = F(peso, s); }
    if (g.measureText(t).width > maxW) {
      const p = txt.split(/\s+/);
      if (p.length > 1) t = p[0] + " " + p.slice(1).map((x) => x[0] + ".").join(" ");
      while (g.measureText(t).width > maxW && t.length > 3) t = t.slice(0, -2) + "…";
    }
    return { t, s };
  }
  function scrivi(g, txt, x, y, peso, px, col, al, maxW, minPx) {
    const a = maxW ? adatta(g, txt, maxW, px, minPx || Math.round(px * 0.55), peso) : { t: txt, s: px };
    g.font = F(peso, a.s); g.fillStyle = col; g.textAlign = al || "left"; g.textBaseline = "alphabetic"; g.fillText(a.t, x, y);
    return a;
  }
  const dataLunga = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });

  window.disegnaCard = function (p, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const A = p.posti.filter((x) => x.coppia === "A").map((x) => x.nome), B = p.posti.filter((x) => x.coppia === "B").map((x) => x.nome);
    const vinc = p.vincitore, nomiV = vinc === "B" ? B : A, nomiP = vinc === "B" ? A : B;
    const setV = p.set.filter((s) => s[0] > s[1]).length, setB = p.set.filter((s) => s[1] > s[0]).length;

    // ---- sfondo: notte di palazzetto, alone blu, fari
    g.fillStyle = NOTTE; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W / 2, 980, 60, W / 2, 980, 900); rg.addColorStop(0, "rgba(30,91,216,.55)"); rg.addColorStop(1, "rgba(5,12,32,0)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    for (const fx of [140, W - 140]) {
      const f = g.createRadialGradient(fx, 60, 0, fx, 60, 420); f.addColorStop(0, "rgba(255,252,230,.35)"); f.addColorStop(1, "rgba(255,252,230,0)");
      g.fillStyle = f; g.fillRect(0, 0, W, 700);
    }
    // grana leggera (deterministica)
    let seme = 7; const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "rgba(255,255,255,.035)"; for (let i = 0; i < 2600; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2);

    // ---- testata
    if (opt.logo) { g.save(); g.beginPath(); g.arc(118, 128, 46, 0, Math.PI * 2); g.clip(); g.drawImage(opt.logo, 72, 82, 92, 92); g.restore(); }
    scrivi(g, "TABELLINO", 186, 136, 900, 62, BIANCO);
    scrivi(g, "PADEL · BY @QUINTOINCAMPO", 188, 172, 800, 28, PALLA, "left", 300, 20);
    const quando = (dataLunga(p.data) + (p.circolo ? "  ·  " + p.circolo : "")).toUpperCase();
    scrivi(g, quando, W - 72, 150, 800, 34, GRIGIO, "right", 520, 22);

    // ---- vincitori in grande
    const tagY = 300;
    g.save(); g.translate(72, tagY); g.transform(1, 0, -0.18, 1, 0, 0);
    const tag = vinc ? (opt.colpaccio != null ? "COLPACCIO" : "VINCONO") : "PAREGGIO", tw = (g.font = F(900, 44), g.measureText(tag).width) + 44;
    g.fillStyle = vinc ? (opt.colpaccio != null ? ARANCIO : VERDE) : ARANCIO; g.fillRect(0, -48, tw, 62); g.restore();
    scrivi(g, tag, 94, tagY, 900, 44, NAVY);
    if (vinc && opt.colpaccio != null) scrivi(g, `DATI AL ${opt.colpaccio}% DAL PRONOSTICO`, 94 + tw + 10, tagY, 800, 34, ARANCIO, "left", W - 200 - tw, 22);
    const big = vinc ? nomiV : [A.join(" / "), B.join(" / ")];
    big.forEach((n, i) => scrivi(g, n.toUpperCase(), 66, 440 + i * 128, 900, 136, i === 0 || !vinc ? PALLA : PALLA, "left", W - 132, 70));
    scrivi(g, vinc ? `${setV > setB ? setV : setB}-${setV > setB ? setB : setV} NEI SET` + (setV === setB ? " · DECIDONO I GAME" : "") : "TUTTO PARI, ANCHE I GAME", 70, 668, 800, 40, BIANCO);

    // ---- campo in prospettiva
    const yF = 860, yN = 1330, wF = 520, wN = 1000, cx = W / 2;
    const pt = (x, z) => { const t = z / 20, y = yF + (yN - yF) * t, hw = wF / 2 + (wN / 2 - wF / 2) * t; return [cx + (x / 10 - 0.5) * 2 * hw, y]; };
    const quad = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    // vetri di fondo (lontano) e laterali come aloni
    g.fillStyle = "rgba(143,227,255,.10)"; const [fl, ff] = [pt(0, 0), pt(10, 0)];
    quad([[fl[0], fl[1]], [ff[0], ff[1]], [ff[0], ff[1] - 105], [fl[0], fl[1] - 105]]); g.fill();
    g.strokeStyle = "rgba(143,227,255,.55)"; g.lineWidth = 3; g.stroke();
    for (let i = 1; i < 5; i++) { const x = fl[0] + ((ff[0] - fl[0]) * i) / 5; g.beginPath(); g.moveTo(x, fl[1]); g.lineTo(x, fl[1] - 105); g.stroke(); }
    // superficie
    const sup = g.createLinearGradient(0, yF, 0, yN); sup.addColorStop(0, "#1a4fc4"); sup.addColorStop(1, "#2a6cf0");
    quad([pt(0, 0), pt(10, 0), pt(10, 20), pt(0, 20)]); g.fillStyle = sup; g.fill();
    g.save(); quad([pt(0, 0), pt(10, 0), pt(10, 20), pt(0, 20)]); g.clip();
    g.fillStyle = "rgba(255,255,255,.05)"; for (let i = 0; i < 1800; i++) g.fillRect(rnd() * W, yF + rnd() * (yN - yF), 2, 2);
    g.restore();
    // righe
    g.strokeStyle = "rgba(244,247,255,.9)"; g.lineWidth = 4;
    const linea = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
    quad([pt(0, 0), pt(10, 0), pt(10, 20), pt(0, 20)]); g.stroke();
    linea(pt(0, 3.05), pt(10, 3.05)); linea(pt(0, 16.95), pt(10, 16.95)); linea(pt(5, 3.05), pt(5, 16.95));
    // rete luminosa
    const [nl, nr] = [pt(-0.3, 10), pt(10.3, 10)];
    g.fillStyle = "rgba(244,247,255,.18)"; g.fillRect(nl[0], nl[1] - 46, nr[0] - nl[0], 46);
    g.strokeStyle = "rgba(244,247,255,.35)"; g.lineWidth = 1.5;
    for (let x = nl[0]; x < nr[0]; x += 14) { g.beginPath(); g.moveTo(x, nl[1] - 46); g.lineTo(x, nl[1]); g.stroke(); }
    g.fillStyle = BIANCO; g.fillRect(nl[0], nl[1] - 50, nr[0] - nl[0], 7);
    // palla con scia, dal campo vicino a quello lontano
    const p0 = pt(8.2, 17.5), p1 = pt(1.6, 3.2);
    for (let i = 0; i <= 14; i++) {
      const u = i / 14, x = p0[0] + (p1[0] - p0[0]) * u, y = p0[1] + (p1[1] - p0[1]) * u - Math.sin(u * Math.PI) * 190;
      g.beginPath(); g.arc(x, y, 4 + u * 10, 0, Math.PI * 2); g.fillStyle = `rgba(223,255,79,${0.08 + u * 0.5})`; g.fill();
    }
    const pb = [p1[0], p1[1] - Math.sin(Math.PI) * 190];
    g.beginPath(); g.arc(pb[0], pb[1], 16, 0, Math.PI * 2); g.fillStyle = PALLA; g.shadowColor = PALLA; g.shadowBlur = 30; g.fill(); g.shadowBlur = 0;
    // le coppie sulle due metà campo: vincitori vicino (gialli), gli altri lontano (bianchi)
    const etichetta = (nomi, z, colSf, colTx) => {
      const [x, y] = pt(5, z), testo = nomi.join("  ·  ").toUpperCase();
      const a = adatta(g, testo, 760, 46, 26, 900); g.font = F(900, a.s);
      const w = g.measureText(a.t).width + 48;
      rr(g, x - w / 2, y - a.s * 0.95, w, a.s * 1.35, 12); g.fillStyle = colSf; g.fill();
      g.fillStyle = colTx; g.textAlign = "center"; g.fillText(a.t, x, y + a.s * 0.12);
    };
    etichetta(vinc ? nomiP : B, 6.2, "rgba(244,247,255,.92)", NAVY);
    etichetta(vinc ? nomiV : A, 14.6, vinc ? PALLA : "rgba(244,247,255,.92)", NAVY);

    // ---- segnapunti da TV
    const sx = 60, sy = 1425, sw = W - 120, rh = 132, ns = p.set.length, cw = ns > 3 ? 96 : 112, nw = sw - ns * cw;
    rr(g, sx - 8, sy - 50, sw + 16, rh * 2 + 70, 22); g.fillStyle = "rgba(5,12,32,.85)"; g.fill();
    g.strokeStyle = "rgba(143,227,255,.25)"; g.lineWidth = 2; g.stroke();
    scrivi(g, "SET", sx + nw - 14, sy - 14, 800, 26, GRIGIO, "right");
    p.set.forEach((_, i) => scrivi(g, String(i + 1), sx + nw + i * cw + cw / 2, sy - 14, 800, 26, GRIGIO, "center"));
    ["A", "B"].forEach((c, r) => {
      const y = sy + r * (rh + 6), vince = vinc === c, nomi = c === "A" ? A : B;
      rr(g, sx, y, nw - 8, rh, 12); g.fillStyle = vince ? BIANCO : "rgba(244,247,255,.08)"; g.fill();
      if (vince) { g.fillStyle = VERDE; g.fillRect(sx, y + 14, 8, rh - 28); }
      nomi.forEach((n, i) => scrivi(g, n.toUpperCase(), sx + 28, y + 58 + i * 50, 900, 46, vince ? NAVY : BIANCO, "left", nw - 60, 26));
      p.set.forEach((s, i) => {
        const a = c === "A" ? s[0] : s[1], b = c === "A" ? s[1] : s[0], tb = c === "A" ? s[2] : s[3], x = sx + nw + i * cw;
        rr(g, x, y, cw - 8, rh, 12); g.fillStyle = a > b ? PALLA : "rgba(244,247,255,.06)"; g.fill();
        scrivi(g, String(a), x + (cw - 8) / 2, y + rh / 2 + 34, 900, 96, a > b ? NAVY : GRIGIO, "center");
        if (tb != null) scrivi(g, String(tb), x + cw - 16, y + 34, 900, 30, a > b ? NAVY : GRIGIO, "right");
      });
    });

    invito(g);
    return cv;
  };

  function invito(g, riga1) {
    const iy = 1745;
    rr(g, 60, iy, W - 120, 120, 60); g.fillStyle = PALLA; g.fill();
    scrivi(g, riga1 || "SEGNA ANCHE TU LE TUE PARTITE DI PADEL", W / 2, iy + 56, 900, 44, NAVY, "center", W - 200);
    scrivi(g, "L'APP GRATIS PER CHI GIOCA A PADEL  ·  QUINTOINCAMPO.IT/APP", W / 2, iy + 100, 800, 34, NAVY, "center", W - 200, 24);
  }

  // voci sulla carta: le 6 skill (pagelle) se ci sono, altrimenti gli attributi dai risultati
  const SK = [["ret", "RETE"], ["fon", "FONDO"], ["sma", "SMASH"], ["dif", "DIFESA"], ["tat", "TATTICA"], ["ten", "MENTALE"]];
  window.vociCarta = function (a) {
    if (a.skill) return SK.map(([k, et]) => ({ et, v: a.skill[k].v, stima: a.skill[k].fonte !== "voti" }));
    return ATTR.map(([k, et]) => ({ et, v: a.attributi[k], stima: false }));
  };
  // sagoma a scudo (in proporzione alla carta)
  const SCUDO = [[14, 0], [86, 0], [90, 2.6], [100, 3.6], [100, 84], [96, 88.5], [58, 98.6], [50, 100], [42, 98.6], [4, 88.5], [0, 84], [0, 3.6], [10, 2.6]];
  function scudo(g, x, y, w, h) { g.beginPath(); SCUDO.forEach(([px, py], i) => { const X = x + (px / 100) * w, Y = y + (py / 100) * h; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); }

  // ---- temi delle carte: rarità dal voto, oppure carta speciale
  // c = sfumatura (3 colori), bordo, testo, acc = voto e numeri forti, sotto = etichette, luce = riflessi
  const TEMI = {
    bronzo:   { nome: "BRONZO", c: ["#4a2a14", "#b8743f", "#5e3519"], bordo: "#f0b47a", testo: "#fff4e8", acc: "#ffd9ad", sotto: "rgba(255,238,220,.78)", luce: "rgba(255,210,160,.12)" },
    argento:  { nome: "ARGENTO", c: ["#9aa6b6", "#eef2f7", "#aab4c2"], bordo: "#ffffff", testo: "#101b30", acc: "#101b30", sotto: "rgba(16,27,48,.72)", luce: "rgba(255,255,255,.35)" },
    oro:      { nome: "ORO", c: ["#b0821f", "#f8dd7e", "#c6982c"], bordo: "#fff3b8", testo: "#2a1a00", acc: "#2a1a00", sotto: "rgba(42,26,0,.74)", luce: "rgba(255,252,220,.32)" },
    in_forma: { nome: "IN FORMA", c: ["#04170e", "#0d6b43", "#021209"], bordo: "#3BE08F", testo: "#F4F7FF", acc: "#DFFF4F", sotto: "rgba(244,247,255,.72)", luce: "rgba(59,224,143,.16)" },
    top_giro: { nome: "TOP DEL GIRO", c: ["#14062e", "#5320a0", "#0a0219"], bordo: "#f4d36b", testo: "#F4F7FF", acc: "#f4d36b", sotto: "rgba(244,247,255,.72)", luce: "rgba(244,211,107,.16)" },
    calib:    { nome: "IN CALIBRAZIONE", c: ["#0e1a3a", "#2e4275", "#0b1530"], bordo: "#9FB0D9", testo: "#F4F7FF", acc: "#DFFF4F", sotto: "rgba(244,247,255,.72)", luce: "rgba(159,176,217,.18)" },
    rimonta:  { nome: "RIMONTA", c: ["#2c0905", "#b2391c", "#1c0503"], bordo: "#FF9A4D", testo: "#F4F7FF", acc: "#FFD24D", sotto: "rgba(244,247,255,.74)", luce: "rgba(255,154,77,.16)" },
  };
  // ovr = voto 40-99; speciale = { tipo, sotto } da analisi()
  // calib = prime 5 partite: carta neutra, voto e colore si scoprono dopo
  window.temaCarta = function (ovr, speciale, calib) {
    if (speciale && TEMI[speciale.tipo]) return Object.assign({ chiave: speciale.tipo, speciale: true, motivo: speciale.sotto }, TEMI[speciale.tipo]);
    if (calib) return Object.assign({ chiave: "calib", speciale: false }, TEMI.calib);
    const k = ovr >= 75 ? "oro" : ovr >= 65 ? "argento" : "bronzo";
    return Object.assign({ chiave: k, speciale: false }, TEMI[k]);
  };

  // ---- carta giocatore (stile figurina): a = risultato di analisi(), opt = { logo, ovr, calib, tema }
  const ATTR = [["mentalita", "MENTALITÀ"], ["rimonta", "RIMONTA"], ["dominio", "DOMINIO"], ["costanza", "COSTANZA"], ["intesa", "INTESA"], ["esperienza", "ESPERIENZA"]];
  window.disegnaCarta = function (a, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    g.fillStyle = NOTTE; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W / 2, 860, 80, W / 2, 860, 980); rg.addColorStop(0, "rgba(30,91,216,.6)"); rg.addColorStop(1, "rgba(5,12,32,0)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    let seme = 11; const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "rgba(255,255,255,.035)"; for (let i = 0; i < 2600; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2);
    if (opt.logo) { g.save(); g.beginPath(); g.arc(118, 128, 46, 0, Math.PI * 2); g.clip(); g.drawImage(opt.logo, 72, 82, 92, 92); g.restore(); }
    scrivi(g, "TABELLINO", 186, 136, 900, 62, BIANCO);
    scrivi(g, "PADEL · BY @QUINTOINCAMPO", 188, 172, 800, 28, PALLA, "left", 300, 20);
    const T = opt.tema || window.temaCarta(opt.ovr || 60, a.speciale);
    scrivi(g, T.speciale ? "CARTA " + T.nome : "LA MIA CARTA " + T.nome, W / 2, 300, 900, 64, T.speciale ? T.bordo : BIANCO, "center", W - 160);

    // la carta
    const cx = 150, cy = 360, cw = W - 300, ch = 1280;
    g.save();
    g.shadowColor = T.bordo; g.shadowBlur = 90;
    scudo(g, cx, cy, cw, ch); const sf = g.createLinearGradient(cx, cy, cx + cw, cy + ch);
    sf.addColorStop(0, T.c[0]); sf.addColorStop(0.5, T.c[1]); sf.addColorStop(1, T.c[2]); g.fillStyle = sf; g.fill();
    g.restore();
    // riflessi, righe del campo e lucentezza
    g.save(); scudo(g, cx, cy, cw, ch); g.clip();
    const lu = g.createLinearGradient(cx, cy, cx + cw, cy + ch * 0.6); lu.addColorStop(0.25, "rgba(255,255,255,0)"); lu.addColorStop(0.42, T.luce); lu.addColorStop(0.5, "rgba(255,255,255,0)");
    g.fillStyle = lu; g.fillRect(cx, cy, cw, ch);
    g.strokeStyle = T.luce; g.lineWidth = 6;
    g.strokeRect(cx + 70, cy + 120, cw - 140, ch - 330); g.beginPath(); g.moveTo(cx + 70, cy + ch / 2 - 40); g.lineTo(cx + cw - 70, cy + ch / 2 - 40); g.stroke();
    for (let i = 0; i < 9; i++) { g.fillStyle = T.luce; g.globalAlpha = 0.6 - i * 0.06; g.beginPath(); g.moveTo(cx + cw - 260 + i * 40, cy); g.lineTo(cx + cw - 120 + i * 40, cy); g.lineTo(cx + cw - 420 + i * 40, cy + ch); g.lineTo(cx + cw - 560 + i * 40, cy + ch); g.fill(); }
    g.globalAlpha = 1;
    if (T.speciale) { // scintille sulle speciali
      let se = 23; const r2 = () => ((se = (se * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(cx + r2() * cw, cy + r2() * ch, 1.5 + r2() * 3.5, 0, Math.PI * 2); g.fillStyle = T.bordo; g.globalAlpha = 0.25 + r2() * 0.5; g.fill(); }
      g.globalAlpha = 1;
    }
    g.restore();
    g.lineJoin = "round"; scudo(g, cx, cy, cw, ch); g.lineWidth = 12; g.strokeStyle = T.bordo; g.stroke();
    scudo(g, cx + 22, cy + 22, cw - 44, ch - 44); g.lineWidth = 2; g.strokeStyle = T.sotto; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
    // etichetta della rarità in basso al centro
    { const et = T.nome; g.font = F(900, 40); const ew = g.measureText(et).width + 60;
      rr(g, cx + cw / 2 - ew / 2, cy + ch - 190, ew, 70, 35); g.fillStyle = T.bordo; g.fill();
      scrivi(g, et, cx + cw / 2, cy + ch - 141, 900, 40, T.speciale ? "#0B1838" : T.testo === "#fff4e8" ? "#3a1f0c" : T.testo, "center"); }
    // voto e posizione
    scrivi(g, opt.calib ? "?" : String(opt.ovr), cx + 80, cy + 230, 900, 210, T.acc);
    const pos = { destra: "DX", sinistra: "SX", entrambi: "DX/SX" }[a.giocatore.lato] || "PADEL";
    scrivi(g, pos, cx + 88, cy + 300, 900, 64, T.testo);
    if (a.xp) scrivi(g, a.xp.grado.toUpperCase(), cx + 90, cy + 350, 800, 34, T.sotto, "left", 300, 22);
    if (opt.foto) { // foto del giocatore, grande, nel cerchio con l'anello giallo
      const fx = cx + cw - 190, fy = cy + 190, fr = 125;
      g.save(); g.beginPath(); g.arc(fx, fy, fr, 0, Math.PI * 2); g.clip(); g.drawImage(opt.foto, fx - fr, fy - fr, fr * 2, fr * 2); g.restore();
      g.beginPath(); g.arc(fx, fy, fr + 4, 0, Math.PI * 2); g.lineWidth = 10; g.strokeStyle = T.bordo; g.stroke();
    } else if (opt.logo) { g.save(); g.beginPath(); g.arc(cx + cw - 150, cy + 140, 66, 0, Math.PI * 2); g.clip(); g.drawImage(opt.logo, cx + cw - 216, cy + 74, 132, 132); g.restore();
      g.beginPath(); g.arc(cx + cw - 150, cy + 140, 68, 0, Math.PI * 2); g.lineWidth = 5; g.strokeStyle = "rgba(223,255,79,.6)"; g.stroke(); }
    // nome
    scrivi(g, a.giocatore.nome.toUpperCase(), cx + cw / 2, cy + 520, 900, 120, T.testo, "center", cw - 120, 60);
    const liv = T.speciale && T.motivo ? T.motivo.toUpperCase() : opt.calib ? `LIVELLO ${a.giocatore.livello} PROVVISORIO · ${a.giocatore.partite_livello}/5` : `LIVELLO ${a.giocatore.livello}`;
    scrivi(g, liv, cx + cw / 2, cy + 590, 800, 40, T.acc, "center", cw - 120);
    g.fillStyle = T.sotto; g.globalAlpha = 0.5; g.fillRect(cx + 90, cy + 640, cw - 180, 3); g.globalAlpha = 1;
    // attributi su due colonne
    const voci = window.vociCarta(a);
    voci.forEach((vo, i) => {
      const col = i % 2, row = Math.floor(i / 2), x = cx + 120 + col * ((cw - 200) / 2), y = cy + 770 + row * 140;
      scrivi(g, String(vo.v), x, y, 900, 110, vo.v >= 80 ? T.acc : T.testo);
      scrivi(g, vo.et + (vo.stima ? "*" : ""), x + 132, y - 18, 800, 40, T.sotto, "left", (cw - 200) / 2 - 150, 24);
    });
    if (opt.calib && !T.speciale) scrivi(g, `VOTO E COLORE (BRONZO, ARGENTO O ORO) DOPO 5 PARTITE · ORA ${a.giocatore.partite_livello}/5`, W / 2, 1662, 800, 28, PALLA, "center", W - 160);
    if (voci.some((vo) => vo.stima)) scrivi(g, "* STIMA DAL QUESTIONARIO, DA CONFERMARE CON LE PAGELLE", W / 2, 1700, 800, 26, GRIGIO, "center", W - 160);
    invito(g, "E LA TUA CARTA DI PADEL QUANTO VALE?");
    return cv;
  };
  window.disegnaCarta.ATTR = ATTR;
  window.disegnaCarta.TEMI = TEMI;

  // ---- Wrapped del mese (storia 1080×1920): w = risultato di wrapped(), opt = { logo, foto, mese, dl, giorno }
  window.disegnaWrapped = function (w, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const sf = g.createLinearGradient(0, 0, W, H); sf.addColorStop(0, "#2a6cf0"); sf.addColorStop(0.5, "#12307a"); sf.addColorStop(1, NOTTE);
    g.fillStyle = sf; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(223,255,79,${0.06 - i * 0.007})`; g.beginPath(); g.moveTo(560 + i * 70, 0); g.lineTo(700 + i * 70, 0); g.lineTo(260 + i * 70, H); g.lineTo(120 + i * 70, H); g.fill(); }
    let seme = 13; const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "rgba(255,255,255,.035)"; for (let i = 0; i < 2600; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2);
    if (opt.logo) { g.save(); g.beginPath(); g.arc(118, 128, 46, 0, Math.PI * 2); g.clip(); g.drawImage(opt.logo, 72, 82, 92, 92); g.restore(); }
    scrivi(g, "TABELLINO", 186, 136, 900, 62, BIANCO);
    scrivi(g, "PADEL · BY @QUINTOINCAMPO", 188, 172, 800, 28, PALLA, "left", 300, 20);
    // titolo e foto
    scrivi(g, "IL MIO", 72, 330, 900, 90, BIANCO);
    scrivi(g, (opt.mese || "").toUpperCase(), 66, 460, 900, 170, PALLA, "left", opt.foto ? 640 : W - 140, 90);
    if (opt.foto) {
      g.save(); g.beginPath(); g.arc(W - 200, 360, 130, 0, Math.PI * 2); g.clip(); g.drawImage(opt.foto, W - 330, 230, 260, 260); g.restore();
      g.beginPath(); g.arc(W - 200, 360, 134, 0, Math.PI * 2); g.lineWidth = 10; g.strokeStyle = PALLA; g.stroke();
    }
    scrivi(g, w.nome.toUpperCase(), 72, 540, 800, 44, GRIGIO, "left", W - 144);
    // riquadri dei numeri
    const tiles = [
      [String(w.partite), "PARTITE"], [String(w.vinte), "VINTE"], [Math.round((w.vinte / w.partite) * 100) + "%", "VITTORIE"],
      [opt.dl == null ? "—" : (opt.dl >= 0 ? "+" : "") + opt.dl, "LIVELLO"], [String(w.miglior_serie), "SERIE MIGLIORE"], [`${w.set_vinti}-${w.set_persi}`, "SET"],
    ];
    tiles.forEach(([v, et], i) => {
      const col = i % 3, row = Math.floor(i / 3), tw = (W - 144 - 40) / 3, x = 72 + col * (tw + 20), y = 600 + row * 250;
      rr(g, x, y, tw, 230, 26); g.fillStyle = i === 3 && opt.dl != null ? (opt.dl >= 0 ? "rgba(59,224,143,.92)" : "rgba(255,91,74,.9)") : i === 1 ? PALLA : "rgba(5,12,32,.72)"; g.fill();
      const scuro = i === 1 || (i === 3 && opt.dl != null);
      scrivi(g, v, x + tw / 2, y + 140, 900, 110, scuro ? NAVY : BIANCO, "center", tw - 30, 50);
      scrivi(g, et, x + tw / 2, y + 196, 800, 30, scuro ? NAVY : GRIGIO, "center", tw - 20, 18);
    });
    // persone e abitudini
    let y = 1170;
    const riga = (et, val) => {
      if (!val) return;
      rr(g, 72, y, W - 144, 110, 22); g.fillStyle = "rgba(5,12,32,.6)"; g.fill();
      scrivi(g, et, 110, y + 46, 800, 30, GRIGIO);
      scrivi(g, val.toUpperCase(), 110, y + 92, 900, 46, BIANCO, "left", W - 220, 26);
      y += 128;
    };
    riga("COMPAGNO DEL MESE", w.compagno && `${w.compagno.nome} · ${w.compagno.v} vinte su ${w.compagno.n}`);
    riga("BESTIA NERA", w.bestia_nera && `${w.bestia_nera.nome} · ${w.bestia_nera.p} sconfitte`);
    riga("IL MIO GIORNO", opt.giorno && `il ${opt.giorno}${w.circolo ? " · " + w.circolo : ""}`);
    invito(g, "E IL TUO MESE DI PADEL COM'È ANDATO?");
    return cv;
  };
  // ---- Settimana perfetta (storia 1080×1920): ob = risultato di obiettivi(), opt = { logo, foto, nome }
  window.disegnaSettimana = function (ob, opt) {
    opt = opt || {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    g.fillStyle = NOTTE; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 900); rg.addColorStop(0, "rgba(223,255,79,.38)"); rg.addColorStop(0.45, "rgba(30,91,216,.35)"); rg.addColorStop(1, "rgba(5,12,32,0)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    // raggi di luce dal centro
    g.save(); g.translate(W / 2, 560);
    for (let i = 0; i < 18; i++) { g.rotate((Math.PI * 2) / 18); g.fillStyle = "rgba(223,255,79,.045)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -1300); g.lineTo(60, -1300); g.fill(); }
    g.restore();
    // coriandoli (deterministici)
    let seme = 17; const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    const colori = [PALLA, VERDE, ARANCIO, "#8FE3FF", BIANCO];
    for (let i = 0; i < 140; i++) {
      const x = rnd() * W, y = 220 + rnd() * 760; g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
      g.fillStyle = colori[i % colori.length]; g.globalAlpha = 0.35 + rnd() * 0.5; g.fillRect(-9, -4, 18, 8); g.restore();
    }
    g.globalAlpha = 1;
    g.fillStyle = "rgba(255,255,255,.035)"; for (let i = 0; i < 2600; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2);
    if (opt.logo) { g.save(); g.beginPath(); g.arc(118, 128, 46, 0, Math.PI * 2); g.clip(); g.drawImage(opt.logo, 72, 82, 92, 92); g.restore(); }
    scrivi(g, "TABELLINO", 186, 136, 900, 62, BIANCO);
    scrivi(g, "PADEL · BY @QUINTOINCAMPO", 188, 172, 800, 28, PALLA, "left", 300, 20);
    const gm = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    scrivi(g, `${gm(ob.inizio_settimana)} – ${gm(ob.fine_settimana)}`.toUpperCase(), W - 72, 150, 800, 34, GRIGIO, "right");

    // titolo
    scrivi(g, "SETTIMANA", W / 2, 370, 900, 130, BIANCO, "center");
    g.save(); g.shadowColor = PALLA; g.shadowBlur = 40; scrivi(g, "PERFETTA", W / 2, 560, 900, 230, PALLA, "center"); g.restore();
    // giocatore
    let ny = 690;
    if (opt.foto) {
      g.save(); g.beginPath(); g.arc(W / 2, 760, 96, 0, Math.PI * 2); g.clip(); g.drawImage(opt.foto, W / 2 - 96, 664, 192, 192); g.restore();
      g.beginPath(); g.arc(W / 2, 760, 100, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = PALLA; g.stroke();
      ny = 920;
    }
    scrivi(g, (opt.nome || "").toUpperCase(), W / 2, ny, 900, 64, BIANCO, "center", W - 200, 36);
    scrivi(g, "TUTTI GLI OBIETTIVI COMPLETATI", W / 2, ny + 52, 800, 34, VERDE, "center");

    // obiettivi
    let y = ny + 110;
    ob.settimana.forEach((o) => {
      rr(g, 72, y, W - 144, 128, 26); g.fillStyle = "rgba(5,12,32,.78)"; g.fill();
      g.lineWidth = 3; g.strokeStyle = "rgba(59,224,143,.55)"; g.stroke();
      g.beginPath(); g.arc(142, y + 64, 34, 0, Math.PI * 2); g.fillStyle = VERDE; g.fill();
      g.strokeStyle = NAVY; g.lineWidth = 9; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); g.moveTo(126, y + 65); g.lineTo(138, y + 78); g.lineTo(160, y + 50); g.stroke(); g.lineCap = "butt";
      scrivi(g, o.titolo.toUpperCase(), 200, y + 80, 900, 46, BIANCO, "left", W - 144 - 128 - 190, 26);
      scrivi(g, `+${o.xp} XP`, W - 104, y + 78, 900, 42, PALLA, "right");
      y += 146;
    });

    // numeri della settimana
    const xp = ob.settimana.reduce((t, o) => t + o.xp, 0);
    const tiles = [[String(ob.partite_sett || 0), "PARTITE"], [String(ob.vinte_sett || 0), "VINTE"], ["+" + xp, "XP"], [String(ob.serie_settimane || 0), ob.serie_settimane === 1 ? "SETTIMANA DI FILA" : "SETTIMANE DI FILA"]];
    const tw = (W - 144 - 3 * 18) / 4;
    tiles.forEach(([v, et], i) => {
      const x = 72 + i * (tw + 18);
      rr(g, x, y + 10, tw, 200, 24); g.fillStyle = i === 2 ? PALLA : "rgba(5,12,32,.78)"; g.fill();
      scrivi(g, v, x + tw / 2, y + 130, 900, 96, i === 2 ? NAVY : BIANCO, "center", tw - 20, 50);
      scrivi(g, et, x + tw / 2, y + 180, 800, 26, i === 2 ? NAVY : GRIGIO, "center", tw - 16, 16);
    });
    invito(g, "E LA TUA SETTIMANA DI PADEL COM'È ANDATA?");
    return cv;
  };
})();
