/* ===== Exports : GPX et Apple Watch ===== */
const xml = (s) =>
  String(s == null ? "" : s).replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c],
  );
const cap = (a, b) => Math.atan2((b[1] - a[1]) * KX, (b[0] - a[0]) * M);
/* changements de direction aux carrefours : {d,la,lo,t:"Left"|"Right"|…,n:nom de la voie} */
function virages(P) {
  const o = [];
  let D = 0;
  const L = P.map((p) => {
    const c = pieceCoords(p),
      m = [0];
    for (let k = 1; k < c.length; k++) m.push(m[k - 1] + dist(c[k - 1], c[k]));
    return { c, m, L: m[m.length - 1] };
  });
  /* point situé à x mètres avant ou après le nœud, sur plusieurs tronçons si besoin */
  const suit = (i, x, s) => {
      let k = i;
      while (k >= 0 && k < P.length) {
        const l = L[k];
        if (x <= l.L || k + s < 0 || k + s >= P.length) return auC(l, s > 0 ? Math.min(x, l.L) : Math.max(0, l.L - x));
        x -= l.L;
        k += s;
      }
    },
    auC = (l, d) => {
      let k = 1;
      while (k < l.m.length - 1 && l.m[k] < d) k++;
      const n = l.m[k] - l.m[k - 1] || 1,
        t = (d - l.m[k - 1]) / n,
        a = l.c[k - 1],
        b = l.c[k] || a;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
  for (let i = 1; i < P.length; i++) {
    D += L[i - 1].L;
    const a = P[i - 1],
      b = P[i],
      na = estNage(a),
      nb = estNage(b);
    if (na !== nb) {
      const p = L[i].c[0];
      let s = 0;
      for (let k = i; nb && k < P.length && estNage(P[k]); k++) s += L[k].L;
      o.push({ d: D, la: p[0], lo: p[1], t: nb ? "Nage" : "Sortie", g: 0, n: nb ? Math.round(s / 10) * 10 + " m" : "" });
      continue;
    }
    if (a.free || b.free) continue;
    const n = a.f1 > a.f0 ? G.b[a.e] : G.a[a.e];
    if (Math.min(a.f1, G.len[a.e] - a.f1) > 1) continue;
    let deg = 0;
    for (let j = G.off[n]; j < G.off[n + 1]; j++) if (G.t[G.adj[j]] !== 7) deg++;
    if (na || deg < 3) continue;
    const p = L[i].c[0],
      u = suit(i - 1, 18, -1),
      v = suit(i, 18, 1);
    if (!u || !v) continue;
    const x0 = cap(u, p);
    let g = ((cap(p, v) - x0) * 180) / Math.PI;
    g = ((g + 540) % 360) - 180;
    /* une autre voie plus droite rend le carrefour ambigu, même pour un léger virage */
    let droit = false;
    for (let j = G.off[n]; j < G.off[n + 1]; j++) {
      const e = G.adj[j];
      if (e === a.e || e === b.e || G.t[e] === 7) continue;
      const q = G.a[e] === n ? ptE(e, Math.min(1, 18 / G.len[e])) : ptE(e, Math.max(0, 1 - 18 / G.len[e]));
      let h = ((cap(p, q) - x0) * 180) / Math.PI;
      h = ((h + 540) % 360) - 180;
      if (Math.abs(h) < Math.abs(g) + 12 && Math.abs(h) < 50) droit = true;
    }
    const z = Math.abs(g);
    if ((z < 28 && !droit) || z < 14) continue;
    const l = g < 0;
    const t =
        z > 150
          ? "U"
          : z < 45
            ? l
              ? "SlightLeft"
              : "SlightRight"
            : z > 120
              ? l
                ? "SharpLeft"
                : "SharpRight"
              : l
                ? "Left"
                : "Right",
      nom = G.D.names[G.D.n[b.e]] || "";
    const pr = o[o.length - 1];
    if (pr && D - pr.d < 18 && pr.t !== "Sortie") {
      if (Math.abs(g) > Math.abs(pr.g)) o.pop();
      else continue;
    }
    o.push({ d: D, la: p[0], lo: p[1], t, g, n: nom });
  }
  return o;
}
const VT = {
  Left: ["À gauche", "Left", "Turn left", "←"],
  Right: ["À droite", "Right", "Turn right", "→"],
  SlightLeft: ["Légèrement à gauche", "Left", "Slight left", "↖"],
  SlightRight: ["Légèrement à droite", "Right", "Slight right", "↗"],
  SharpLeft: ["Fortement à gauche", "Left", "Sharp left", "↙"],
  SharpRight: ["Fortement à droite", "Right", "Sharp right", "↘"],
  Nage: ["À l'eau", "Generic", "Swim start", "≈"],
  Sortie: ["Sortie de l'eau", "Generic", "Swim end", "↑"],
  U: ["Demi-tour", "Generic", "U turn", "↩"],
};
const gpxTete = (n) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Trace" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">\n<metadata><name>${xml(n)}</name></metadata>\n`;
const wpt = (la, lo, n, d, s, t) =>
  `<wpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"><name>${xml(n)}</name>${d ? `<desc>${xml(d)}</desc>` : ""}${s ? `<sym>${xml(s)}</sym>` : ""}<type>${xml(t || s)}</type></wpt>\n`;
const trk = (it) =>
  `<trk><name>${xml(it.nom)}</name><type>${["vtt", "vtc", "rou"].includes(it.prat[0]) ? "cycling" : ["course", "swim"].includes(it.prat[0]) ? "running" : "hiking"}</type><trkseg>\n${it.g.map((p) => `<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"><ele>${p[2].toFixed(1)}</ele></trkpt>`).join("\n")}\n</trkseg></trk>\n`;
function versGPX(it) {
  const L = it.poi.filter(
    (p) =>
      ["eau", "eaup", "source", "pano", "arch", "patr", "nat", "wc", "park", "gare", "heb"].includes(p.c) &&
      (p.w > 1 || !["patr", "nat"].includes(p.c)),
  );
  return (
    gpxTete(it.nom) +
    L.map((p) => wpt(p.la, p.lo, p.n, p.sub + (p.desc ? " - " + p.desc : ""), "", p.sub)).join("") +
    trk(it) +
    "</gpx>\n"
  );
}
/* GPX pour la montre : le tracé, les virages et l'eau potable, rien d'autre */
function versMontre(it) {
  return (
    gpxTete(it.nom) +
    [
      ...it.vir.map((v) => ({ d: v.d, s: wpt(v.la, v.lo, VT[v.t][2], VT[v.t][0] + (v.n ? ", " + v.n : ""), VT[v.t][1]) })),
      ...it.poi.filter((p) => p.c === "eau").map((p) => ({ d: p.d, s: wpt(p.la, p.lo, "Eau potable", p.n, "Water") })),
    ]
      .sort((a, b) => a.d - b.d)
      .map((x) => x.s)
      .join("") +
    trk(it) +
    "</gpx>\n"
  );
}
/* parcours TCX : même contenu, au format lu par Garmin, Coros, Suunto et d'autres montres */
function versTCX(it) {
  const v = it.L / (it.duree * 3600),
    t0 = Date.UTC(2026, 0, 1, 6),
    T = (d) => new Date(t0 + Math.round(d / v) * 1000).toISOString().replace(".000", ""),
    court = (s, n) =>
      xml(
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .slice(0, n)
          .trim(),
      ),
    pos = (la, lo) =>
      `<Position><LatitudeDegrees>${la.toFixed(6)}</LatitudeDegrees><LongitudeDegrees>${lo.toFixed(6)}</LongitudeDegrees></Position>`;
  let D = 0,
    s = "",
    l = -1,
    av = null;
  const ds = [];
  for (const p of it.g) {
    if (av) D += dst(av, p);
    av = p;
    ds.push(D);
    let t = Math.round(D / v);
    if (t <= l) t = l + 1;
    l = t;
    s += `<Trackpoint><Time>${T(t * v)}</Time>${pos(p[0], p[1])}<AltitudeMeters>${p[2].toFixed(1)}</AltitudeMeters><DistanceMeters>${D.toFixed(1)}</DistanceMeters></Trackpoint>\n`;
  }
  const pts = [
      ...it.vir.map((x) => ({
        d: x.d,
        n:
          { Left: "Gauche", Right: "Droite" }[VT[x.t][1]] ||
          (x.t === "Nage" ? "Nage" : x.t === "Sortie" ? "Sortie" : "Demi-tour"),
        k: VT[x.t][1],
        x: VT[x.t][0] + (x.n ? ", " + x.n : ""),
        la: x.la,
        lo: x.lo,
      })),
      ...it.poi.filter((p) => p.c === "eau").map((p) => ({ d: p.d, n: "Eau", k: "Water", x: p.n, ...surTrace(it.g, ds, p.d) })),
    ].sort((a, b) => a.d - b.d),
    a = it.g[0],
    b = it.g[it.g.length - 1];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd"><Courses><Course><Name>${court(it.nom, 15)}</Name><Lap><TotalTimeSeconds>${Math.round(D / v)}</TotalTimeSeconds><DistanceMeters>${D.toFixed(1)}</DistanceMeters>${pos(a[0], a[1]).replace(/Position>/g, "BeginPosition>")}${pos(b[0], b[1]).replace(/Position>/g, "EndPosition>")}<Intensity>Active</Intensity></Lap><Track>\n${s}</Track>\n${pts.map((p) => `<CoursePoint><Name>${court(p.n, 10)}</Name><Time>${T(p.d)}</Time>${pos(p.la, p.lo)}<PointType>${p.k}</PointType><Notes>${xml(p.x)}</Notes></CoursePoint>\n`).join("")}</Course></Courses></TrainingCenterDatabase>\n`;
}
function surTrace(g, ds, d) {
  let k = 0;
  while (k < ds.length - 1 && ds[k] < d) k++;
  return { la: g[k][0], lo: g[k][1] };
}
const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 60) || "itineraire";
/* partage du téléphone si possible (choix de l'appli de la montre), sinon téléchargement */
async function donner(nom, txt, mime, partage) {
  const f = new File([txt], nom, { type: mime });
  if (partage && navigator.canShare && navigator.canShare({ files: [f] }))
    try {
      await navigator.share({ files: [f] });
      return "partage";
    } catch (e) {
      if (e.name === "AbortError") return "annule";
    }
  const u = URL.createObjectURL(f),
    a = document.createElement("a");
  a.href = u;
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 20000);
  return "fichier";
}
