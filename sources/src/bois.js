/* ===== Dans les bois : départs à l'orée et grands bois des environs ===== */
/* longueur de chemins en forêt autour d'un point, par mailles de 400 m */
function mailleBois(okE) {
  const M_ = new Map(),
    y0 = 400 / M,
    x0 = 400 / KX;
  for (let i = 0; i < G.n; i++) {
    if ((G.t[i] > 2 && G.t[i] !== 6) || G.q[i * 8 + 6] < 5 || !okE(i)) continue;
    const c = G.c[i],
      p = c[c.length >> 1],
      k = Math.floor(p[0] / y0) + "_" + Math.floor(p[1] / x0);
    M_.set(k, (M_.get(k) || 0) + G.len[i]);
  }
  return (p, r) => {
    const a = Math.floor(p[0] / y0),
      b = Math.floor(p[1] / x0),
      n = Math.ceil(r / 400);
    let s = 0;
    for (let y = -n; y <= n; y++)
      for (let x = -n; x <= n; x++) if (x * x + y * y <= n * n + 1) s += M_.get(a + y + "_" + (b + x)) || 0;
    return s;
  };
}
/* départs à l'orée : parkings d'abord, sinon là où un chemin entre dans le bois depuis une route */
function departsBois(o, okE) {
  const L = (o.km[0] + o.km[1]) * 500,
    r = Math.max(900, Math.min(3500, L * 0.25)),
    aire = mailleBois(okE),
    c = [],
    ray = o.zone ? Math.max(...o.zone[0].map((q) => dist(q, o.centre))) : 1e4,
    ajoute = (s, w) => {
      if (!s || G.comp[G.a[s.e]] !== G.big) return;
      const d = dist(s.p, o.centre);
      if (d > ray) return;
      c.push({ s, v: Math.min(1, aire(s.p, r) / (L * 1.3)) + w - (0.3 * d) / ray });
    };
  ajoute(snap(o.centre[0], o.centre[1], 600, okE), 0.1);
  for (const p of G.D.poi) {
    const w = { park: 0.15, gare: 0.15, pique: 0.08 }[p[0]];
    if (w) ajoute(snap(p[3], p[4], 200, okE), w);
  }
  for (let n = 0; n < G.nn; n++) {
    let rt = -1,
      b = 0;
    for (let j = G.off[n]; j < G.off[n + 1]; j++) {
      const e = G.adj[j];
      if (!okE(e)) continue;
      if (G.t[e] === 3 || (G.t[e] === 4 && G.imp[e] >= 4)) rt = e;
      else if (G.t[e] < 3 && G.q[e * 8 + 6] > 4) b = 1;
    }
    if (rt >= 0 && b) ajoute({ e: rt, d: G.a[rt] === n ? 0 : G.len[rt], dist: 0, p: [G.ny[n], G.nx[n], 0] }, 0);
  }
  c.sort((a, b) => b.v - a.v);
  const l = [];
  for (const x of c) {
    if (l.length >= 6) break;
    if (l.every((y) => dist(y.p, x.s.p) > 700)) l.push(x.s);
  }
  return l;
}
/* grands bois à moins de 30 km, lus sur la carte des forêts de l'IGN, puis nommés */
const nomBois = (s) =>
  maj1(
    s
      .trim()
      .replace(/Domaniale/g, "domaniale")
      .replace(/Communale/g, "communale")
      .replace(/Sectionale/g, "sectionale")
      .replace(/ de (Annecy|[AEIOUÉÈÊ])/, " d'$1"),
  );
async function grandsBois(p, km_) {
  const N = 520,
    b = bboxAutour(p, 30),
    x0 = mx(b[1]),
    x1 = mx(b[3]),
    y0 = my(b[0]),
    y1 = my(b[2]),
    R = { W: N, H: N, bb: [x0, y0, x1, y1], m: 6e4 / N },
    bois = await image(R, "IGNF_MASQUE-FORET.2021-2023", (r, g, b, a) => (a > 100 ? 1 : 0)),
    ray = Math.max(1.1, Math.min(2.6, km_ * 0.17)),
    D = densite(R, bois, ray * 1000),
    c = [];
  for (let y = 6; y < N - 6; y += 5)
    for (let x = 6; x < N - 6; x += 5) {
      const v = D(x, y);
      if (v < 0.5) continue;
      const q = [p[0] + ((N / 2 - y) * R.m) / M, p[1] + ((x - N / 2) * R.m) / (M * Math.cos((p[0] * Math.PI) / 180))],
        d = dst(p, q) / 1000;
      if (d < 2.5 || d > 30) continue;
      c.push({ p: q, d, v: Math.min(0.9, v) - d / 50 });
    }
  c.sort((a, b) => b.v - a.v);
  const l = [];
  for (const x of c) {
    if (l.length >= 6) break;
    if (l.every((y) => dst(y.p, x.p) > 6000)) l.push(x);
  }
  await Promise.all(
    l.map(async (x) => {
      const f = (n, cql, r) =>
        appel(
          `${WFS}&COUNT=40&PROPERTYNAME=toponyme,importance,nature&TYPENAMES=BDTOPO_V3:${n}&CQL_FILTER=${encodeURIComponent(
            `${cql}BBOX(geometrie,${bboxAutour(x.p, r)
              .map((_, i, a) => a[[1, 0, 3, 2][i]].toFixed(5))
              .join(",")},'EPSG:4326')`,
          )}`,
          {},
          12000,
          1,
        )
          .then((j) => j.features.map((f) => f.properties).filter((q) => q.toponyme))
          .catch(() => []);
      const [a, b, co] = await Promise.all([
        f("foret_publique", "", 0.6),
        f("lieu_dit_non_habite", "nature='Bois' AND ", ray * 0.8),
        geo(`communes?lat=${x.p[0].toFixed(5)}&lon=${x.p[1].toFixed(5)}&fields=nom`).catch(() => []),
      ]);
      a.sort((u, v) => (v.nature === "Forêt domaniale") - (u.nature === "Forêt domaniale"));
      const e = b.filter((q) => /^(bois|for[êe]t)\b/i.test(q.toponyme)).sort((u, v) => u.importance - v.importance)[0];
      x.pub = !!a[0];
      x.nom = a[0] ? nomBois(a[0].toponyme) : e ? nomBois(e.toponyme) : co[0] ? "Bois de " + co[0].nom : "Grand bois";
      x.com = co[0] ? co[0].nom : "";
    }),
  );
  const s = new Set();
  return l
    .sort((a, b) => b.v + b.pub * 0.12 - a.v - a.pub * 0.12)
    .filter((x) => !s.has(x.nom) && s.add(x.nom))
    .slice(0, 3)
    .sort((a, b) => a.d - b.d)
    .map(({ p, d, nom, com }) => ({ p, d, nom, com }));
}
/* sous les résultats, quand le coin manque de bois */
const peuBoise = (l) => ((l = l.filter((f) => !f.bal)), !l.length) || Math.max(...l.map((f) => (f.bois || 0) / f.L)) < 0.6;
async function proposerBois(g) {
  if (!peuBoise(g.l)) return;
  let l;
  try {
    l = await grandsBois(g.pt, g.km);
  } catch (e) {
    return;
  }
  if (!l.length || (fil !== g && !(fil && fil.l === g.l))) return;
  fil.bp = l;
  kv("fil", { ...fil, v: VERSION_DONNEES });
  if (document.body.dataset.v === "accueil") montrer();
}
const blocBois = (f) =>
  f.bp && !f.cours
    ? `<div class="ti" style="margin-top:20px"><h2>Plus de bois ailleurs</h2></div><div class="cd">${f.bp.map((x, i) => `<button class="li" data-bp="${i}"><span style="color:var(--vert)">${svg(IC.arbre)}</span><span><b>${esc(x.nom)}</b><small>À ${Math.round(x.d)} km${x.com && !x.nom.includes(x.com) ? ", " + esc(x.com) : ""}</small></span>${svg(IC.chev, "chev")}</button>`).join("")}</div>`
    : "";
