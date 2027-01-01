/* ---- carte ---- */
const TU = (l, f) =>
    `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${l}&STYLE=normal&FORMAT=image/${f}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}`,
  FONDS = { plan: TU("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "png"), photo: TU("ORTHOIMAGERY.ORTHOPHOTOS", "jpeg") };
function carte() {
  map = L.map("map", { zoomSnap: 0.5, zoomControl: false, preferCanvas: true, attributionControl: false, tap: false }).setView(
    [46.6, 2.4],
    6,
  );
  L.control.attribution({ position: "topleft", prefix: false }).addTo(map).addAttribution("© IGN, © OpenStreetMap");
  for (const k of ["zone", "trace", "pts", "moi"]) L_[k] = L.layerGroup().addTo(map);
  fond(st.fond);
  map.on("zoomend", () => {
    if (vu && document.body.dataset.v === "detail") reperes(vu);
  });
  map.on("click", (e) => {
    if (document.body.dataset.v === "dessin") ajouter([e.latlng.lat, e.latlng.lng]);
  });
}
function fond(f) {
  st.fond = f;
  if (L_.fond) L_.fond.remove();
  L_.fond = L.tileLayer(FONDS[f], { maxZoom: 19, maxNativeZoom: 19, crossOrigin: true, className: f }).addTo(map);
  $("#bfond").setAttribute("aria-pressed", f === "photo");
}
const effacer = () => {
    L_.trace.clearLayers();
    L_.pts.clearLayers();
    if (L_.nag) L_.nag.clearLayers();
  },
  ligne = (c, o) =>
    L.polyline(
      c.map((p) => [p[0], p[1]]),
      { interactive: false, lineJoin: "round", ...o },
    ).addTo(L_.trace);
/* hauteur cachée par ce qui recouvre le bas de l'écran */
function cache() {
  const v = document.body.dataset.v,
    e = { resultats: "#carrou", detail: "#feuille", dessin: "#feuille", guide: "#gb" }[v];
  if (!e || (innerWidth >= 760 && v !== "guide")) return 0;
  return Math.min(innerHeight * 0.72, innerHeight - $(e).getBoundingClientRect().top);
}
function cadrer(f) {
  const g = f.g || f,
    w = innerWidth >= 760;
  map.fitBounds(L.latLngBounds(g.map((p) => [p[0], p[1]])), {
    paddingTopLeft: [w ? 450 : 30, document.body.dataset.v === "guide" ? 130 : 74],
    paddingBottomRight: [66, cache() + 22],
    maxZoom: 16.5,
    animate: document.body.dataset.v !== "guide",
  });
}
function centrer(p, z) {
  const q = map.project(p, z);
  q.y += (cache() - (document.body.dataset.v === "guide" ? 110 : 50)) / 2;
  map.setView(map.unproject(q, z), z);
}
function trait(f) {
  ligne(f.g, { color: "#fff", weight: 10, opacity: 0.95 });
  ligne(f.g, { color: "#ff5a1f", weight: 5.5 });
  for (const r of f.runs)
    if (r.k === 4 || r.k === "L") {
      ligne(r.c, { color: "#fff", weight: 8 });
      ligne(r.c, { color: r.k === 4 ? "#2a8be0" : "#b3271e", weight: 5, dashArray: "2 9" });
    }
}
function bout(f) {
  const a = f.g[0],
    b = f.g[f.g.length - 1],
    m = (p, c, t) =>
      L.marker([p[0], p[1]], {
        icon: L.divIcon({ className: "", html: `<div class="wm ${c}"></div>`, iconSize: [20, 20] }),
        title: t,
        interactive: false,
        zIndexOffset: 900,
      }).addTo(L_.pts);
  if (dst(a, b) > 40) m(b, "f", "Arrivée");
  m(a, "d", "Départ");
}
const epingle = (k) => `<span class="pin" style="background:${PC[k][0]}">${PC[k][1]}</span>`;

/* ---- itinéraire figé : tout ce qu'il faut pour l'afficher et le suivre sans réseau ---- */
const comA = (p) => {
    const c = G.D.com.find((c) => inPoly(p, c.g));
    return c ? c.n : "";
  },
  GEN =
    /^([ÉE]glise|Chapelle|Lieu de culte|Monument|Croix|Lavoir|Grotte|Cascade|Belvédère|Table d'orientation|Vestige|Point de vue|Musée|Château|Mégalithe|Ruines|Oratoire|Tour|Moulin|Abri|Statue|Arbre|Source|Fontaine|Place|Colonne|Stèle)( archéologique| remarquable|,.*)?$|^(Statue|Hôpital|Colonne|Place|Résidence|Monument aux|Buste|Stèle|Crypte) /i;
function nommer(P, A) {
  const c = coords(P),
    n = comA(c[0]) || T.nom,
    h = A.poi
      .filter(
        (p) =>
          ["arch", "patr", "nat", "pano"].includes(p.c) &&
          p.w > 1 &&
          p.off <= (p.c === "pano" ? 150 : 90) &&
          p.n.trim().length < 34 &&
          p.n.trim().length > 4 &&
          !GEN.test(p.n.trim()) &&
          !found.some((f) => f.nom.toLowerCase().endsWith(p.n.trim().toLowerCase())),
      )
      .sort((x, y) => y.w - x.w || x.off - y.off)[0];
  const vers = fil && fil.cours && fil.fin ? "Vers " + fil.fin.nom.replace(/^Point choisi à /, "") : "";
  if (h) {
    const s = h.n.trim(),
      t = s[0].toUpperCase() + s.slice(1);
    return vers && !t.includes(fil.fin.nom) ? vers + ", par " + t : t;
  }
  if (vers) {
    let k = 2;
    if (!found.some((f) => f.nom === vers)) return vers;
    while (found.some((f) => f.nom === vers + ", variante " + k)) k++;
    return vers + ", variante " + k;
  }
  const b = `${dist(c[0], c[c.length - 1]) < 120 ? "Boucle" : "Traversée"} ${/^Le /.test(n) ? "du " + n.slice(3) : /^Les /.test(n) ? "des " + n.slice(4) : (/^[AEIOUÉÈÊH]/i.test(n) ? "d'" : "de ") + n}`;
  if (!found.some((f) => f.nom === b)) return b;
  let y = 0,
    x = 0;
  for (const p of c) {
    y += p[0];
    x += p[1];
  }
  y = (y / c.length - c[0][0]) * M;
  x = (x / c.length - c[0][1]) * KX;
  const v = b + (Math.abs(y) > Math.abs(x) ? (y > 0 ? ", au nord" : ", au sud") : x > 0 ? ", à l'est" : ", à l'ouest");
  let k = 2;
  if (!found.some((f) => f.nom === v)) return v;
  while (found.some((f) => f.nom === v + ", variante " + k)) k++;
  return v + ", variante " + k;
}
function figer(P, p, A) {
  const c = coords(P),
    coms = new Map();
  for (let k = 0; k < A.S.length; k += 6) {
    const n = comA(A.S[k].p);
    if (n) coms.set(n, (coms.get(n) || 0) + 1);
  }
  const nz = A.z.length,
    pk = [];
  let j = 0;
  for (let k = 0; k < nz - 1; k++) {
    const d = (A.L * (k + 0.5)) / (nz - 1);
    while (j < A.S.length - 1 && A.S[j + 1].d < d) j++;
    const e = A.S[j].e;
    pk.push(A.S[j].nage ? 4 : e < 0 ? 0 : G.s[e]);
  }
  const f = {
    id: null,
    terrN: T.lnom || T.nom,
    prat: [p],
    nom: nommer(P, A),
    g: c.map((p) => [+p[0].toFixed(6), +p[1].toFixed(6), +p[2].toFixed(1)]),
    L: A.L,
    up: A.up,
    dn: A.dn,
    zmin: A.zmin,
    zmax: A.zmax,
    duree: A.duree,
    nage: A.nage,
    diff: A.diff,
    surf: A.surf,
    libre: A.free,
    ombre: A.ombre,
    bois: A.bois == null ? null : Math.round(A.bois),
    note: A.note,
    global: A.global,
    prive: A.prive,
    strict: A.strict,
    route: A.route,
    cross: A.cross,
    noShade: A.noShade,
    conf: A.conf,
    z: A.z.map((v) => Math.round(v * 10) / 10),
    pk,
    runs: runs(P).map((r) => ({ k: r.k, c: r.c.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]) })),
    sec: sections(A.S, A.L > 25000 ? 700 : A.L > 12000 ? 400 : 220).map((s) => ({
      t: s.t,
      s: s.s,
      from: s.from,
      L: s.L,
      sh: s.sh,
      cf: s.cf,
      nm: [...s.nm].slice(0, 2),
    })),
    poi: A.poi
      .filter((p) => PC[p.c])
      .map(({ c, sub, n, la, lo, src, link, img, desc, w, d, off }) => ({
        c,
        sub,
        n,
        la,
        lo,
        src,
        link,
        img,
        desc,
        w,
        d: Math.round(d),
        off: Math.round(off),
      })),
    coms: [...coms].sort((a, b) => b[1] - a[1]).map((x) => x[0]),
    vir: virages(P),
    manque: T.manque,
    om: ombrages(A.S, A.L),
  };
  if (f.nage > 50 && T.acc) {
    f.acc = T.acc;
    f.acc = boutsNage(f)
      .map((x) => x.a)
      .filter((a, i, l) => a && l.indexOf(a) === i);
  }
  f.mini = vignette(f.g, f.runs);
  return f;
}
function profil(f, w, h) {
  const z = f.z,
    lo = Math.min(...z) - 3,
    hi = Math.max(lo + 25, Math.max(...z) + 3),
    pl = 32,
    pb = 18,
    X = (i) => (pl + ((w - pl - 4) * i) / (z.length - 1)).toFixed(1),
    Y = (v) => (5 + (h - pb - 5) * (1 - (v - lo) / (hi - lo))).toFixed(1);
  const pk = f.pk.map((_, i) => {
    const q = f.L / (z.length - 1),
      r = Math.max(1, Math.round(110 / q)),
      u = Math.max(0, i - r + 1),
      v = Math.min(z.length - 1, i + r);
    return coulPente(((z[v] - z[u]) / ((v - u) * q)) * 100);
  });
  let s = "",
    a = 0;
  for (let i = 1; i <= pk.length; i++)
    if (i === pk.length || pk[i] !== pk[a]) {
      let d = `M${X(a)},${h - pb}`;
      for (let k = a; k <= i; k++) d += `L${X(k)},${Y(z[k])}`;
      s += `<path d="${d}L${X(i)},${h - pb}Z" fill="${pk[a]}" opacity=".9"/>`;
      a = i;
    }
  s += `<path d="M${z.map((v, i) => X(i) + "," + Y(v)).join("L")}" fill="none" stroke="var(--ink)" stroke-width="1.8"/>`;
  const pas = [10, 20, 50, 100, 200, 500].find((p) => (hi - lo) / p <= 4) || 500;
  for (let v = Math.ceil(lo / pas) * pas; v < hi; v += pas)
    s += `<text x="${pl - 5}" y="${+Y(v) + 4}" text-anchor="end">${v}</text>`;
  const K = f.L / 1000,
    ks = [1, 2, 5, 10, 20, 50].find((q) => K / q <= 6) || 50;
  for (let v = 0; v < K && (w - pl - 4) * (1 - v / K) > 62; v += ks)
    s += `<text x="${pl + ((w - pl - 4) * v) / K}" y="${h - 3}" text-anchor="${v ? "middle" : "start"}">${v}</text>`;
  return (
    s +
    `<text x="${w - 4}" y="${h - 3}" text-anchor="end">${fr(K)} km</text><line id="pcu" y1="4" y2="${h - pb}" stroke="var(--o)" stroke-width="2.500" visibility="hidden"/>`
  );
}
function alertes(f) {
  const o = [];
  if (f.bal) {
    if (f.bal.trou > 60)
      o.push(`Tracé incomplet à la source : ${mt(f.bal.trou)} en ligne droite, à relier sur place en suivant le balisage.`);
    o.push("Le balisage a pu changer depuis le relevé : sur place, les panneaux font foi.");
    if (f.imp) {
      o.push("Revêtement, ombre et points d'eau ne sont pas connus ici : touchez « Compléter la fiche » pour les voir.");
      return o;
    }
  }
  if (f.nage > 50)
    o.push(
      `${mt(f.nage)} à la nage : vérifiez l'autorisation de baignade, le courant, les bateaux et la température. En rivière, le courant peut être fort, surtout après la pluie.`,
    );
  if (f.nage > 50 && f.acc) {
    const k = boutsNage(f).filter((x) => !(x.a && x.a[4] > 1)).length;
    if (k)
      o.push(
        `${k} entrée${k > 1 ? "s" : ""} ou sortie${k > 1 ? "s" : ""} de l'eau calculée${k > 1 ? "s" : ""} sur la carte : à repérer à pied avant de nager.`,
      );
  }
  if (f.prive > 30) o.push(`${mt(f.prive)} signalés à accès privé ou restreint.`);
  if (f.libre > 30) o.push(`${mt(f.libre)} hors de tout chemin connu.`);
  if (f.strict > 50) o.push(`${mt(f.strict)} dans un site naturel protégé : règles à vérifier.`);
  if (f.route > 150) o.push(`${mt(f.route)} sur des routes passantes.`);
  if (f.cross) o.push(`${f.cross} traversée${f.cross > 1 ? "s" : ""} de route importante.`);
  if (f.imp)
    o.push(
      (f.recu ? "Boucle reçue" : f.sor ? "Sortie du carnet" : "Trace importée") +
        ` : ${f.avis ? "le revêtement et les points d'eau ne sont pas connus" : "Trace ne connaît ni les accès, ni le revêtement, ni les points d'eau"}.`,
    );
  else if (!f.poi.some((p) => p.c === "eau"))
    o.push(
      f.manque && f.manque.includes("osm")
        ? "Points d'eau potable non chargés."
        : "Pas d'eau potable connue : partez avec assez d'eau.",
    );
  if (f.bois > 1500 && [8, 9, 10, 11, 0, 1].includes(new Date().getMonth()))
    o.push("Saison de chasse : couleur vive conseillée, surtout le dimanche, et respectez les panneaux.");
  if (f.noShade > 3000) o.push(`${km(f.noShade)} km d'affilée sans ombre.`);
  return o;
}
