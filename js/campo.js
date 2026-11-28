// Versione per il sito (28/11/26) del motore dei reel video/motore/tre.js: tela a tutto schermo, etichette in HTML, tempo guidato dallo scroll.
// Motore "Campo 3D" e "Moviola" (25/11/26): campo da padel vero in three.js, manichini snodati, palla con gravità vera, camera.
// Coordinate in metri: x = larghezza (-5..5), y = altezza, z = lunghezza (noi z>0, rete z=0, loro z<0). Vetro di fondo a z = ±10.
// Tutto è funzione pura del tempo (seek-safe): la scena dichiara tratti e pose, renderAt(t) disegna l'istante t.
// Se in testa a scena.js c'è il blocco RITEMPO, i tempi della scena restano quelli di prova e RT_A li riporta sulla voce vera.
// Uso: const T = QT(tl, {retro: true, grata: true}); T.uomo(...); T.corri(...); T.posa(...); T.palla([...]); T.cam([...]); ...; T.via();
(function () {
  const G = 9.8;
  const YEL = "#dfff4f", OK = "#3be08f", KO = "#d93a2f", WH = "#f4f7ff", NAVY = "#0b1838";
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ez = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, mix = (a, b, u) => a + (b - a) * u;

  // pose: angoli in radianti. h = coscia, k = ginocchio (piega indietro), s = spalla avanti, z = spalla in fuori, e = gomito, p = polso
  const POSE = {
    pronto: { hL: 0.4, kL: -0.62, hR: 0.4, kR: -0.62, bend: -0.22, tw: 0, sR: 0.55, zR: 0.12, eR: 1.45, pR: 0.35, sL: 0.62, zL: 0.28, eL: 1.55, open: 0.16 },
    fermo: { hL: 0.06, kL: -0.08, hR: 0.06, kR: -0.08, bend: -0.02, tw: 0, sR: 0.25, zR: 0.12, eR: 0.75, pR: 0.2, sL: 0.1, zL: -0.1, eL: 0.2, open: 0.1 },
    serviCarica: { hL: 0.3, kL: -0.35, hR: 0.02, kR: -0.3, bend: -0.12, tw: -0.75, sR: -0.85, zR: 0.35, eR: 0.5, pR: 0.2, sL: 0.75, zL: -0.05, eL: 0.35, open: 0.14 },
    serviColpo: { hL: 0.42, kL: -0.5, hR: 0.05, kR: -0.45, bend: -0.3, tw: 0.1, sR: 0.42, zR: 0.5, eR: 0.35, pR: 0.15, sL: 0.3, zL: -0.35, eL: 0.6, open: 0.14 },
    serviFine: { hL: 0.4, kL: -0.5, hR: -0.15, kR: -0.35, bend: -0.2, tw: 0.75, sR: 1.75, zR: -0.2, eR: 0.9, pR: 0.2, sL: 0.1, zL: -0.35, eL: 0.6, open: 0.12 },
    drittoCarica: { hL: 0.45, kL: -0.6, hR: 0.15, kR: -0.5, bend: -0.2, tw: -0.95, sR: -0.5, zR: 0.6, eR: 0.7, pR: 0.3, sL: 0.9, zL: 0.1, eL: 0.4, open: 0.18 },
    drittoColpo: { hL: 0.5, kL: -0.65, hR: 0.1, kR: -0.5, bend: -0.28, tw: 0.15, sR: 0.75, zR: 0.45, eR: 0.5, pR: 0.15, sL: 0.3, zL: -0.3, eL: 0.8, open: 0.18 },
    drittoFine: { hL: 0.45, kL: -0.6, hR: 0, kR: -0.4, bend: -0.15, tw: 0.8, sR: 2.0, zR: -0.45, eR: 1.1, pR: 0.2, sL: 0.1, zL: -0.3, eL: 0.8, open: 0.16 },
    volee: { hL: 0.5, kL: -0.62, hR: 0.3, kR: -0.55, bend: -0.25, tw: -0.25, sR: 1.1, zR: 0.35, eR: 0.75, pR: 0.1, sL: 0.6, zL: -0.2, eL: 0.9, open: 0.18 },
    voleeBassa: { hL: 0.95, kL: -1.25, hR: 0.6, kR: -1.2, bend: -0.5, tw: -0.1, sR: 0.45, zR: 0.35, eR: 0.35, pR: 0.1, sL: 0.5, zL: -0.3, eL: 0.8, open: 0.2 },
    allarga: { hL: 0.08, kL: -0.1, hR: 0.08, kR: -0.1, bend: 0.02, tw: 0, sR: 0.5, zR: 0.85, eR: 0.9, pR: 0.2, sL: 0.5, zL: -0.85, eL: 0.9, open: 0.12 },
  };

  window.QT = function (opt = {}) {
    const TH = THREE, V = (x, y, z) => new TH.Vector3(x, y, z);
    const cv = document.getElementById("tre");
    const piccolo = Math.min(innerWidth, innerHeight) < 700;
    const ren = new TH.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
    ren.setPixelRatio(Math.min(devicePixelRatio || 1, piccolo ? 1.6 : 1.5)); ren.shadowMap.enabled = true; ren.shadowMap.type = TH.PCFSoftShadowMap;
    const S = new TH.Scene(); S.background = new TH.Color(NAVY); S.fog = new TH.Fog(NAVY, 24, 52);
    S.add(new TH.HemisphereLight("#dbe7ff", "#0b1838", 0.78));
    const sp = new TH.SpotLight("#ffffff", 0.95, 0, 0.85, 0.6); sp.position.set(5, 18, 9); sp.castShadow = true; sp.shadow.mapSize.set(piccolo ? 1024 : 2048, piccolo ? 1024 : 2048); sp.shadow.bias = -0.0006; sp.target.position.set(0, 0, 0); S.add(sp, sp.target);
    const mat = (c, o = {}) => new TH.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
    const bas = (c, o = {}) => new TH.MeshBasicMaterial({ color: c, ...o });
    const piano = (w, d, m, x, y, z) => { const p = new TH.Mesh(new TH.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; S.add(p); return p; };
    const box = (w, h, d, x, y, z, m) => { const b = new TH.Mesh(new TH.BoxGeometry(w, h, d), m); b.position.set(x, y, z); S.add(b); return b; };

    // ---- campo
    piano(80, 80, mat("#0a1430"), 0, -0.02, 0); piano(10, 20, mat("#1d55dc"), 0, 0, 0);
    const bianco = bas(WH);
    piano(10, 0.05, bianco, 0, 0.006, 6.95); piano(10, 0.05, bianco, 0, 0.006, -6.95); piano(0.05, 13.9, bianco, 0, 0.006, 0);
    const vetro = bas("#8fc8ff", { transparent: true, opacity: 0.12, side: TH.DoubleSide, depthWrite: false }), telaio = bas("#8fe3ff");
    for (const z of [-10, 10]) {
      if (z > 0 && !opt.retro) continue;
      box(10, 3, 0.02, 0, 1.5, z, vetro); box(10, 0.05, 0.06, 0, 3, z, telaio);
      for (const x of [-5, -3, -1, 1, 3, 5]) box(0.05, 3, 0.06, x, 1.5, z, telaio);
    }
    const rete = (nx, ny, c, spess) => { const k = document.createElement("canvas"); k.width = k.height = 64; const g = k.getContext("2d"); g.strokeStyle = c; g.lineWidth = spess; g.strokeRect(0, 0, 64, 64);
      const t = new TH.CanvasTexture(k); t.wrapS = t.wrapT = TH.RepeatWrapping; t.repeat.set(nx, ny); t.anisotropy = 8; return t; };
    const grata = {};
    for (const x of opt.senzaLato ? [opt.senzaLato] : [-5, 5]) {
      for (const s of [-1, 1]) {
        box(0.02, 3, 2, x, 1.5, s * 9, vetro); box(0.02, 2, 2, x, 1, s * 7, vetro);
        box(0.06, 0.05, 2, x, 3, s * 9, telaio); box(0.06, 0.05, 2, x, 2, s * 7, telaio); box(0.06, 3, 0.05, x, 1.5, s * 8, telaio); box(0.06, 2, 0.05, x, 1, s * 6, telaio);
        // grata: 0,9-6 m dalla rete, alta 3 m (il varco è davanti alla rete) + fascia sopra il vetro basso
        const m = (w, h) => bas("#ffffff", { map: rete(w / 0.16, h / 0.16, "rgba(205,222,255,.8)", 5), transparent: true, side: TH.DoubleSide, depthWrite: false });
        const g1 = box(0.01, 3, 5.1, x, 1.5, s * 3.45, m(5.1, 3)); box(0.01, 1, 2, x, 2.5, s * 7, m(2, 1));
        box(0.06, 3, 0.06, x, 1.5, s * 0.9, telaio); box(0.05, 0.05, 5.1, x, 3, s * 3.45, bas("#b9ccf5"));
        for (const q of [2.6, 4.3]) box(0.05, 3, 0.05, x, 1.5, s * q, bas("#b9ccf5"));
        grata[(x < 0 ? "S" : "D") + (s < 0 ? "loro" : "noi")] = g1;
      }
    }
    box(10, 0.88, 0.01, 0, 0.44, 0, bas("#ffffff", { map: rete(130, 11, "rgba(235,242,255,.75)", 8), transparent: true, side: TH.DoubleSide })); box(10, 0.06, 0.03, 0, 0.89, 0, bianco);

    // ---- manichini
    const U = {};
    function seg(g, len, r1, r2, m) { // segmento che scende lungo -y
      const c = new TH.Mesh(new TH.CylinderGeometry(r1, r2, len, 18), m); c.position.y = -len / 2; c.castShadow = true; g.add(c);
      const o = new TH.Mesh(new TH.SphereGeometry(r2, 18, 18), m); o.position.y = -len; o.castShadow = true; g.add(o);
    }
    const sfera = (g, r, m, x = 0, y = 0, z = 0) => { const o = new TH.Mesh(new TH.SphereGeometry(r, 22, 22), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    const perno = (p, x, y, z) => { const g = new TH.Group(); g.position.set(x, y, z); g.rotation.order = "ZXY"; p.add(g); return g; };
    function uomo(id, o) {
      const c = o.noi ? { maglia: "#f4f7ff", bordo: "#1f5fe0" } : { maglia: "#3a4a78", bordo: "#93a5d6" };
      const pelle = mat("#d8bf9c"), giunto = mat("#a98e69"), maglia = mat(c.maglia), bordo = mat(c.bordo), scarpa = mat("#ffffff"), nero = mat("#15161a"), pantal = mat(o.noi ? "#1f5fe0" : "#24325c");
      const R = new TH.Group(); R.rotation.y = o.z > 0 ? 0 : Math.PI; S.add(R);
      const bac = perno(R, 0, 0.9, 0), J = {};
      sfera(bac, 0.155, pantal, 0, -0.02, 0);
      for (const [q, s] of [["L", -1], ["R", 1]]) {
        J["h" + q] = perno(bac, s * 0.11, -0.04, 0); seg(J["h" + q], 0.2, 0.105, 0.1, pantal);
        const g2 = perno(J["h" + q], 0, 0, 0); seg(g2, 0.43, 0.075, 0.062, pelle);
        J["k" + q] = perno(J["h" + q], 0, -0.43, 0); seg(J["k" + q], 0.41, 0.062, 0.045, pelle); sfera(J["k" + q], 0.066, giunto);
        const f = new TH.Mesh(new TH.BoxGeometry(0.11, 0.08, 0.27), scarpa); f.position.set(0, -0.42, -0.05); f.castShadow = true;
        J["f" + q] = perno(J["k" + q], 0, 0, 0); J["f" + q].add(f);
      }
      const bus = perno(bac, 0, 0.02, 0);
      const t = new TH.Mesh(new TH.CylinderGeometry(0.2, 0.15, 0.46, 24), maglia); t.position.y = 0.25; t.scale.z = 0.72; t.castShadow = true; bus.add(t);
      const sp2 = new TH.Mesh(new TH.SphereGeometry(0.2, 24, 18), maglia); sp2.scale.set(1, 0.45, 0.72); sp2.position.y = 0.48; sp2.castShadow = true; bus.add(sp2);
      const cin = new TH.Mesh(new TH.CylinderGeometry(0.154, 0.154, 0.05, 24), bordo); cin.scale.z = 0.74; cin.position.y = 0.04; bus.add(cin);
      const col = new TH.Mesh(new TH.CylinderGeometry(0.06, 0.07, 0.12, 14), giunto); col.position.y = 0.6; bus.add(col);
      const testa = perno(bus, 0, 0.66, 0); const tt = sfera(testa, 0.145, pelle, 0, 0.1, 0); tt.scale.y = 1.12;
      for (const s of [-1, 1]) sfera(testa, 0.02, nero, s * 0.05, 0.12, -0.135);
      const fa = new TH.Mesh(new TH.TorusGeometry(0.142, 0.018, 10, 30), bordo); fa.rotation.x = Math.PI / 2; fa.position.y = 0.17; testa.add(fa);
      for (const [q, s] of [["L", -1], ["R", 1]]) {
        J["s" + q] = perno(bus, s * 0.235, 0.49, 0); sfera(J["s" + q], 0.078, maglia); seg(J["s" + q], 0.12, 0.076, 0.07, maglia);
        const g2 = perno(J["s" + q], 0, 0, 0); seg(g2, 0.29, 0.05, 0.045, pelle);
        J["e" + q] = perno(J["s" + q], 0, -0.29, 0); sfera(J["e" + q], 0.05, giunto); seg(J["e" + q], 0.26, 0.044, 0.036, pelle);
        J["p" + q] = perno(J["e" + q], 0, -0.27, 0); sfera(J["p" + q], 0.05, pelle, 0, -0.02, 0);
      }
      // racchetta in mano destra: manico + piatto a goccia con bordo
      const rk = J.pR, man = new TH.Mesh(new TH.CylinderGeometry(0.02, 0.022, 0.16, 12), nero); man.position.y = -0.1; rk.add(man);
      const pi = new TH.Group(); pi.position.y = -0.31; rk.add(pi);
      const pia = new TH.Mesh(new TH.CylinderGeometry(0.13, 0.13, 0.038, 36), nero); pia.rotation.x = Math.PI / 2; pia.scale.z = 1.18; pia.castShadow = true; pi.add(pia);
      const brd = new TH.Mesh(new TH.TorusGeometry(0.13, 0.02, 10, 40), mat(o.noi ? YEL : "#b9c6ea")); brd.scale.y = 1.18; pi.add(brd);
      let ring = null;
      if (o.anello) { ring = new TH.Mesh(new TH.RingGeometry(0.46, 0.56, 56), bas(o.anello, { transparent: true, opacity: 0.95 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.014; R.add(ring); }
      U[id] = { R, bac, bus, testa, J, pi, ring, x: o.x, z: o.z, dir: o.z > 0 ? 0 : Math.PI, mov: [], pose: [[0, o.posa || "pronto"]], sguardo: [[0, 0]], gira: [], colori: [] };
      return U[id];
    }
    const corri = (id, kf) => { U[id].mov.push(...kf); };       // [[t0, t1, x, z], ...]
    const posa = (id, kf) => { U[id].pose.push(...kf); U[id].pose.sort((a, b) => a[0] - b[0]); };   // [[t, "nome"], ...] la posa è raggiunta a t
    const guarda = (id, kf) => { U[id].sguardo.push(...kf); };  // [[t, angolo], ...] gira la testa
    const gira = (id, kf) => { U[id].gira.push(...kf); };       // [[t0, t1, angolo], ...] gira il corpo
    const colore = (id, kf) => { U[id].colori.push(...kf); };   // [[t, "#colore"], ...] anello ai piedi

    const dove = (u, t) => {
      let x = u.x, z = u.z, d = 0, v = 0;
      for (const [a, b, x1, z1] of u.mov) { if (t <= a) break; const k = (t - a) / (b - a), e = ez(k), L = Math.hypot(x1 - x, z1 - z); d += L * e; v = k < 1 ? (6 * k * (1 - k) * L) / (b - a) : 0; x = mix(x, x1, e); z = mix(z, z1, e); }
      return { x, z, d, v };
    };
    function metti(u, t) {
      const p = dove(u, t), q = {};
      let i = 0; while (i < u.pose.length - 1 && u.pose[i + 1][0] <= t) i++;
      const A = POSE[u.pose[i][1]], nx = u.pose[i + 1], B = nx ? POSE[nx[1]] : A;
      const dur = nx ? Math.min(nx[0] - u.pose[i][0], nx[2] || 0.35) : 1, w = nx ? ez((t - (nx[0] - dur)) / dur) : 0;
      for (const k in A) q[k] = mix(A[k], B[k], w);
      // corsa: le gambe seguono la strada fatta, l'ampiezza la velocità
      const am = cl(p.v / 3), f = p.d * 3.1;
      for (const [k, s] of [["L", 1], ["R", -1]]) { const sw = Math.sin(f) * s, li = Math.max(0, Math.cos(f) * s); q["h" + k] = mix(q["h" + k], 0.25 + sw * 0.65, am); q["k" + k] = mix(q["k" + k], -0.35 - li * 0.95, am); }
      q.bend = mix(q.bend, -0.28, am);
      if (am > 0) q.sL = mix(q.sL, 0.3 + Math.sin(f) * -0.6, am * 0.7);
      const resp = Math.sin(ORA * 3.2 + u.x) * 0.012;
      const est = (h, k) => 0.43 * Math.cos(h) + 0.41 * Math.cos(h + k) + 0.06;
      const giro = u.gira.reduce((a, [t0, t1, an]) => mix(a, an, ez((t - t0) / (t1 - t0))), 0);
      u.R.position.set(p.x, 0, p.z); u.R.rotation.y = u.dir + giro;
      u.bac.position.y = Math.max(est(q.hL, q.kL), est(q.hR, q.kR)) + 0.04 + resp;
      const J = u.J;
      for (const [k, s] of [["L", -1], ["R", 1]]) { J["h" + k].rotation.set(q["h" + k], 0, s * q.open); J["k" + k].rotation.x = q["k" + k]; J["f" + k].rotation.x = 0; const pie = J["f" + k].children[0]; pie.rotation.x = -(q["h" + k] + q["k" + k]); }
      u.bac.rotation.y = q.tw * 0.35; u.bus.rotation.set(q.bend, q.tw * 0.75, 0, "YXZ");
      J.sR.rotation.set(q.sR, 0, q.zR); J.eR.rotation.x = q.eR; J.pR.rotation.x = q.pR;
      J.sL.rotation.set(q.sL, 0, q.zL); J.eL.rotation.x = q.eL;
      let sg = u.sguardo[0][1]; for (const [t0, a] of u.sguardo) sg = mix(sg, a, ez((t - t0) / 0.3));
      u.testa.rotation.set(-q.bend * 0.8, sg - q.tw * 0.9, 0, "YXZ");
      if (u.ring) { let c = null; for (const [t0, k] of u.colori) if (t >= t0) c = k; if (c) u.ring.material.color.set(c); u.ring.rotation.z = 0; }
      u.R.updateMatrixWorld(true);
    }
    const piatto = (id, t) => { metti(U[id], t); return U[id].pi.getWorldPosition(V(0, 0, 0)); };   // centro della racchetta all'istante t
    const pos = (id, t) => { const p = dove(U[id], t); return V(p.x, 0, p.z); };

    // ---- palla: tratti [t0, t1, da, a, {lento, h}] — da/a = [x,y,z] o Vector3; gravità vera (lento = quante volte più lento del vero; h = freccia a mano)
    const palla = new TH.Mesh(new TH.SphereGeometry(opt.raggio || 0.085, 26, 26), new TH.MeshStandardMaterial({ color: "#e4ff5a", emissive: "#a5cc00", emissiveIntensity: 0.65 })); palla.castShadow = true; S.add(palla);
    const scie = []; for (let i = 0; i < 14; i++) { const m = new TH.Mesh(new TH.SphereGeometry(0.07, 12, 12), bas(YEL, { transparent: true, opacity: 0.3 * (1 - i / 14), depthWrite: false })); S.add(m); scie.push(m); }
    let tratti = [];
    const vv = (p) => (Array.isArray(p) ? V(...p) : p.clone());
    const pallaTratti = (a) => { tratti.push(...a.map(([t0, t1, da, b, o = {}]) => ({ t0, t1, da: vv(da), a: vv(b), o }))); tratti.sort((p, q) => p.t0 - q.t0); };
    function doveP(t) {
      let s = null; for (const q of tratti) if (t >= q.t0 - 1e-6) s = q; if (!s) return null;
      if (t > s.t1 + 1e-6) return s.o.resta ? s.a.clone() : t < s.t1 + 0.04 ? s.a.clone() : null;
      const u = cl((t - s.t0) / Math.max(1e-6, s.t1 - s.t0)), Tv = (s.t1 - s.t0) / (s.o.lento || 1), h = s.o.h != null ? s.o.h : (G * Tv * Tv) / 8;
      return V(mix(s.da.x, s.a.x, u), mix(s.da.y, s.a.y, u) + 4 * h * u * (1 - u), mix(s.da.z, s.a.z, u));
    }
    // traiettoria disegnata a terra/in aria: [t0, t1, colore] del tratto di palla compreso tra ta e tb
    const fili = [];
    function filo(ta, tb, t0, t1, c = YEL) {
      const pts = []; for (let i = 0; i <= 60; i++) { const p = doveP(mix(ta, tb, i / 60)); if (p) pts.push(p); }
      const m = new TH.Mesh(new TH.TubeGeometry(new TH.CatmullRomCurve3(pts), 90, 0.028, 8), bas(c, { transparent: true, opacity: 0 })); S.add(m); fili.push([m, t0, t1]);
    }
    const FX = [];
    const anello = (p, t0, t1, c, o = {}) => { const m = new TH.Mesh(new TH.RingGeometry(0.15, 0.21, 48), bas(c, { side: TH.DoubleSide, transparent: true, depthTest: false })); const q = vv(p); m.position.copy(q); if (o.asse === "x") m.rotation.y = Math.PI / 2; else if (o.asse !== "z") { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; } S.add(m);
      FX.push((t) => { const on = t >= t0 && t < t1; m.visible = on; if (!on) return; const k = ez((t - t0) / 0.25); m.scale.setScalar((o.r || 1) * mix(0.3, 1, k) * (1 + 0.08 * Math.sin((t - t0) * 7))); m.material.opacity = cl((t1 - t) / 0.25); }); };
    const zona = (x, z, w, d, c, t0, t1, op = 0.42) => { const m = piano(w, d, bas(c, { transparent: true, opacity: 0, depthWrite: false }), x, 0.012, z); FX.push((t) => { m.material.opacity = op * ez((t - t0) / 0.3) * cl((t1 - t) / 0.25); m.visible = t >= t0 && t < t1; }); };
    const freccia = (a, b, c, t0, t1) => { const A = vv(a), B = vv(b), L = A.distanceTo(B), g = new TH.Group(), m = bas(c, { transparent: true, side: TH.DoubleSide, depthWrite: false });
      const st = new TH.Mesh(new TH.PlaneGeometry(0.16, 1), m), pu = new TH.Mesh(new TH.CircleGeometry(0.34, 3), m); st.rotation.x = pu.rotation.x = -Math.PI / 2; pu.rotation.z = Math.PI / 2; g.add(st, pu); g.position.set(A.x, 0.02, A.z); g.rotation.y = Math.atan2(-(B.x - A.x), -(B.z - A.z)); S.add(g);
      FX.push((t) => { const on = t >= t0 && t < t1; g.visible = on; if (!on) return; const l = Math.max(0.05, (L - 0.3) * ez((t - t0) / 0.5)); st.scale.y = l; st.position.z = -l / 2; pu.position.z = -l - 0.12; m.opacity = cl((t1 - t) / 0.25); }); };
    const accendi = (mesh, c, t0, t1) => { FX.push((t) => { const on = t >= t0 && t < t1; mesh.material.color.set(on ? c : "#ffffff"); }); };

    // ---- camera: [t, [x,y,z], [guarda x,y,z], campo visivo, "taglio"?]
    const cam = new TH.PerspectiveCamera(44, 1, 0.05, 120);
    let ORA = 0, W = 1, H = 1;
    function misura() {
      W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; ren.setSize(W, H, false); cam.aspect = W / H;
      // su schermo largo la scena va a destra, a sinistra ci sono i testi
      const sh = W > 900 ? (opt.sposta || 0) * W : 0; if (sh) cam.setViewOffset(W, H, -sh, 0, W, H); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
    misura(); addEventListener("resize", () => { misura(); if (ultimo != null) renderAt(ultimo, ORA); });
    let ultimo = null;
    let CK = [];
    const camera = (kf) => { CK = kf; };
    function metticam(t) {
      let i = 0; while (i < CK.length - 1 && CK[i + 1][0] <= t) i++;
      const a = CK[i], b = CK[i + 1]; let u = 0; if (b && b[4] !== "taglio") u = ez((t - a[0]) / (b[0] - a[0]));
      const L = (p, q) => p.map((v, k) => mix(v, q[k], u)), B = b && b[4] !== "taglio" ? b : a;
      cam.position.set(...L(a[1], B[1]));
      // su schermo verticale stretto allarga un po' il campo visivo; piccolo dondolio "da telecamera a mano"
      const fov = mix(a[3] || 44, B[3] || 44, u) * (W / H < 0.62 ? 1.12 : W / H > 1.3 ? 0.92 : 1);
      cam.position.x += Math.sin(ORA * 0.35) * 0.12; cam.position.y += Math.sin(ORA * 0.5) * 0.06;
      cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(...L(a[2], B[2])); cam.updateMatrixWorld();
    }

    // ---- etichette HTML che seguono un giocatore (id) o un punto [x,y,z]
    const box3 = document.getElementById("etichette"), EL = [];
    function etichetta(chi, testo, t0, t1, c = WH, dx = 0, dy = 0) {
      const d = document.createElement("div"); d.className = "lab"; d.textContent = testo; d.style.setProperty("--c", c); if (c === KO) d.style.color = "#fff"; box3.appendChild(d);
      EL.push((t) => {
        const on = t >= t0 && t < t1; d.classList.toggle("on", on); if (!on) return;
        const p = typeof chi === "string" ? V(U[chi].R.position.x, 2.12, U[chi].R.position.z) : vv(chi); p.project(cam);
        if (p.z > 1) { d.classList.remove("on"); return; }
        d.style.transform = `translate(${((p.x + 1) / 2 * W + dx).toFixed(1)}px, ${((1 - p.y) / 2 * H + dy).toFixed(1)}px) translate(-50%, -100%)`;
      });
    }

    function renderAt(t, ora = 0) {
      ultimo = t; ORA = ora;
      for (const k in U) metti(U[k], t);
      const p = doveP(t); palla.visible = !!p; if (p) palla.position.copy(p);
      scie.forEach((m, i) => { const q = doveP(t - 0.02 * (i + 1) * (opt.scia || 1)); m.visible = !!(p && q) && q.distanceTo(p) > 0.02; if (m.visible) { m.position.copy(q); m.scale.setScalar(1 - i / 18); } });
      for (const [m, t0, t1] of fili) { const on = t >= t0 && t < t1; m.visible = on; if (on) { const n = m.geometry.index.count; m.geometry.setDrawRange(0, Math.floor(n * ez((t - t0) / 0.5) / 3) * 3); m.material.opacity = 0.9 * cl((t1 - t) / 0.25); } }
      for (const f of FX) f(t);
      metticam(t); for (const f of EL) f(t);
      ren.render(S, cam);
    }
    return { THREE: TH, V, S, U, uomo, corri, posa, guarda, gira, colore, piatto, pos, palla: pallaTratti, doveP, filo, anello, zona, freccia, accendi, grata, camera, etichetta, fx: (f) => FX.push(f), renderAt, cam, YEL, OK, KO, WH };
  };
})();
