// Regia della home: il punto del reel "grata" (servizio nel quadrato e poi sulla grata = fallo, FIP 7.1.e; vetro = buono;
// nello scambio la grata è buona, 14.1.c), stessi tempi e traiettorie di video/grata-moviola/scena.js, più le tappe del sito.
// Lo scroll decide il tempo t della scena; ogni sezione .tappa dichiara con data-t="da a" quale pezzo di punto mostra.
(function () {
  const ok = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl") || c.getContext("experimental-webgl")); } catch (e) { return false; } })();
  if (!ok || !window.THREE) { document.body.classList.add("no3d"); return; }

  const T = QT({ senzaLato: -5, raggio: 0.095, sposta: 0.2 });
  T.uomo("s", { x: 2.5, z: 7.55, noi: true, anello: T.YEL, posa: "serviCarica" });
  T.uomo("k", { x: -2.2, z: 2.6, noi: true, posa: "pronto" });
  T.uomo("r", { x: -3.1, z: -8.5, posa: "pronto" });
  T.uomo("q", { x: 2.6, z: -4.2, posa: "pronto" });
  const B = [-4.35, 0.095, -4.5], GR = [-4.9, 0.36, -5.35], GF = [-4.05, 0.095, -6.5];
  const BV = [-4.3, 0.095, -5.75], VE = [-4.9, 0.42, -6.75], VF = [-3.75, 0.095, -8.1];
  const GRATA = T.grata.Sloro;

  function giro(tc, d1, d2, d3, P = [B, GR, GF]) {
    T.posa("s", [[tc - 0.15, "serviCarica", 0.3], [tc, "serviColpo", 0.15], [tc + 0.28, "serviFine", 0.24], [tc + 0.95, "pronto", 0.5]]);
    const a = T.piatto("s", tc), e = tc + d1 + d2 + d3;
    T.palla([[tc - 0.5, tc, [a.x - 0.05, a.y + 0.45, a.z - 0.08], a, { h: 0 }], [tc, tc + d1, a, P[0], { lento: d1 / 0.97 }], [tc + d1, tc + d1 + d2, P[0], P[1], { lento: d2 / 0.1 }], [tc + d1 + d2, e, P[1], P[2], { lento: d3 / 0.36 }],
      [e, e + 0.5, P[2], [P[2][0] + 0.5, 0.095, P[2][2] - 0.35], { h: 0.08, resta: true }]]);
    return [tc + d1, tc + d1 + d2];
  }
  // il punto dal vivo
  {
    const [tb, tg] = giro(0.45, 1.5, 0.42, 0.6);
    T.accendi(GRATA, "#ffd36b", tg, tg + 0.9);
    T.anello(B, tb, 5.1, T.YEL, { r: 1.5 }); T.anello(GR, tg, 5.1, T.YEL, { asse: "x", r: 1.5 });
    T.posa("r", [[tg - 0.2, "drittoCarica", 0.5], [tg + 1.2, "fermo", 0.5]]);
  }
  // fermo immagine: buono o fallo?
  T.palla([[5.2, 9.27, GR, GR, { h: 0, resta: true }]]);
  T.anello(GR, 5.2, 9.28, T.YEL, { asse: "x", r: 1.0 });
  // moviola
  {
    const tb = 12.0, tg = 14.45, a = T.doveP(0.45 + 1.5 * 0.62);
    T.palla([[9.29, tb, a, B, { h: 0.166 }], [tb, tg, B, GR, { lento: 24.5 }], [tg, 17.34, GR, GF, { lento: 8 }]]);
    T.anello(B, tb, 17.3, T.OK, { r: 1.2 }); T.etichetta(B, "1 · TERRA", tb + 0.1, 17.3, T.OK, 40, 70);
    T.anello(GR, tg, 17.3, T.KO, { asse: "x", r: 1.3 }); T.etichetta(GR, "2 · GRATA", tg + 0.1, 17.3, T.KO, 0, -50);
    T.accendi(GRATA, "#ff7a6b", tg, 17.34);
  }
  // e se tocca il vetro?
  {
    const [tb, tg] = giro(17.4, 1.0, 0.28, 0.75, [BV, VE, VF]);
    T.anello(BV, tb, 20.8, T.OK, { r: 1.3 }); T.anello(VE, tg, 20.8, T.OK, { asse: "x", r: 1.4 });
    T.posa("r", [[tg + 0.35, "drittoCarica", 0.5], [20.6, "pronto", 0.5]]);
    T.etichetta(VE, "VETRO", tg + 0.1, 20.8, T.WH, 30, -50);
  }
  // riepilogo: grata rossa, vetro verde
  T.accendi(GRATA, "#ff6a5a", 20.85, 24.19);
  const TH = T.THREE;
  const lastra = (w, h, c, op, x, y, z) => { const m = new TH.Mesh(new TH.PlaneGeometry(w, h), new TH.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: TH.DoubleSide, depthWrite: false })); m.rotation.y = Math.PI / 2; m.position.set(x, y, z); T.S.add(m); return m; };
  const lato = lastra(4, 2, T.OK, 0.45, -4.97, 1, -8), lato2 = lastra(5.1, 3, "#ff4a3d", 0.4, -4.98, 1.5, -3.45);
  T.fx((t) => { lato.visible = t >= 20.85 && t < 24.19; lato2.visible = t >= 21.6 && t < 24.19; });
  T.etichetta([-5, 1.5, -8], "VETRO: BUONO", 21.0, 24.15, T.OK, 0, -20);
  T.etichetta([-5, 1.4, -3.4], "GRATA: FALLO", 21.7, 24.15, T.KO, 0, 40);

  T.camera([
    [0, [4.6, 4.0, 14.2], [-1.4, 1.7, -1.2], 46],
    [1.4, [3.6, 3.4, 12.0], [-2.2, 1.6, -2.4], 44],
    [3.3, [0.6, 2.3, 1.6], [-4.0, 1.3, -5.2], 42],
    [5.18, [0.2, 2.1, 0.9], [-4.0, 1.25, -5.2], 42],
    [5.2, [-1.5, 1.35, -2.0], [-4.75, 1.0, -5.3], 42, "taglio"],
    [9.28, [-2.0, 1.2, -2.5], [-4.75, 0.95, -5.3], 40],
    [9.3, [0.9, 2.3, 3.6], [-3.2, 1.6, -3.2], 46, "taglio"],
    [12.0, [-1.9, 1.0, -1.7], [-4.6, 0.8, -4.95], 42],
    [14.4, [-2.5, 0.85, -2.6], [-4.75, 0.7, -5.05], 42],
    [17.34, [-2.0, 1.0, -2.3], [-4.45, 0.75, -5.8], 44],
    [17.36, [1.4, 2.2, 0.6], [-4.0, 1.4, -5.8], 44, "taglio"],
    [20.83, [-0.9, 1.5, -2.2], [-4.6, 1.0, -6.6], 42],
    [20.85, [4.4, 3.0, -4.6], [-4.8, 1.5, -5.6], 46, "taglio"],
    [24.19, [3.4, 2.7, -4.8], [-4.8, 1.4, -5.6], 46],
    // il tabellone: la telecamera sale sopra il campo
    [24.2, [3.4, 2.7, -4.8], [-4.8, 1.4, -5.6], 46],
    [26.6, [0.01, 25, 3.5], [0, 0, -0.6], 50],
    [27.6, [0.01, 25.5, 3.2], [0, 0, -0.6], 50],
    // i regali: a bordo rete
    [29.2, [-3.6, 1.25, 1.8], [2.5, 1.0, -6], 52],
    [30.6, [-2.8, 1.15, 1.2], [3.0, 1.0, -6.5], 50],
    // chiusura: si torna alla tribuna
    [32.2, [4.6, 4.6, 15.5], [-1.2, 1.4, -1.0], 48],
    [34, [5.2, 5.4, 17], [-1.0, 1.2, -0.8], 50],
  ]);

  // ---- scroll -> tempo
  const tappe = [...document.querySelectorAll(".tappa")].map((el) => { const [a, b] = el.dataset.t.split(" ").map(Number); return { el, a, b }; });
  const hud = document.body, cd = document.getElementById("conto"), tc = document.getElementById("timecode");
  let meta = 0, ora = 0, t0 = performance.now();
  function bersaglio() {
    const mid = innerHeight * 0.5;
    for (const p of tappe) {
      const r = p.el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) { const u = Math.min(1, Math.max(0, (mid - r.top) / r.height)); return p.a + (p.b - p.a) * u; }
    }
    const primo = tappe[0].el.getBoundingClientRect();
    return primo.top > mid ? tappe[0].a : tappe[tappe.length - 1].b;
  }
  let t = bersaglio();
  const fasi = [["fase-quiz", 5.2, 9.3], ["fase-moviola", 9.3, 17.36], ["fase-fallo", 16.5, 17.36], ["fase-buono", 19.45, 20.85], ["fase-tabellone", 25.6, 28.2]];
  function frame(now) {
    ora = (now - t0) / 1000;
    meta = bersaglio();
    // i tagli di camera non si interpolano: se il salto è grande si va subito
    t = Math.abs(meta - t) > 3 ? meta : t + (meta - t) * 0.12;
    T.renderAt(t, ora);
    for (const [c, a, b] of fasi) hud.classList.toggle(c, t >= a && t < b);
    const n = t >= 8.35 && t < 9.28 ? "1" : t >= 7.43 && t < 9.28 ? "2" : t >= 6.52 && t < 9.28 ? "3" : "";
    if (cd.textContent !== n) { cd.textContent = n; cd.classList.remove("pop"); void cd.offsetWidth; if (n) cd.classList.add("pop"); }
    const fr = Math.floor(t * 25) % 25, s = Math.floor(t);
    tc.textContent = `00:${String(s).padStart(2, "0")}:${String(fr).padStart(2, "0")}`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.body.classList.add("pronto3d");
})();
