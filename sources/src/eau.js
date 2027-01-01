/* ===== Trace : l'eau du jour, pour le swimrun =====
   Débit et température Hub'Eau, sens du courant IGN, mer Open-Meteo. Rien n'est inventé : ce qui n'est pas mesuré est dit. */
const HUB = "https://hubeau.eaufrance.fr/api";
/* le service de débit peut mettre dix secondes : chaque réponse est partagée, et l'historique gardé une semaine */
const MEMO = new Map(),
  memo = (u, ms, vie = 18e5) => {
    const m = MEMO.get(u);
    if (m && Date.now() - m.t < vie) return m.p;
    const p = appel(u, {}, ms, 1);
    MEMO.set(u, { t: Date.now(), p });
    p.catch(() => MEMO.delete(u));
    return p;
  };
const histoire = async (c) => {
  const k = "q:" + c,
    v = await kv(k);
  if (v && Date.now() - v.t < 6048e5) return v.h;
  const j = await memo(
      `${HUB}/v2/hydrometrie/obs_elab?code_entite=${c}&grandeur_hydro_elab=QmnJ&size=2500&date_debut_obs_elab=${new Date(Date.now() - 5 * 31557e6).toISOString().slice(0, 10)}&fields=date_obs_elab,resultat_obs_elab`,
      35000,
    ),
    h = (j.data || []).map((x) => x.resultat_obs_elab / 1000).filter((x) => x > 0);
  kv(k, { t: Date.now(), h });
  return h;
};
const nomEau = (s) =>
  (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^(la |le |les |l'|riviere |fleuve )+/, "")
    .replace(/[^a-z0-9]/g, "");
/* les nages d'un parcours : où l'on entre, où l'on sort */
function nages(f) {
  const o = [],
    l = (c) => {
      let L = 0;
      for (let j = 1; j < c.length; j++) L += dst(c[j - 1], c[j]);
      return L;
    },
    t = f.runs.map((r) => l(r.c)),
    k = f.L / (t.reduce((a, b) => a + b, 0) || 1);
  let D = 0,
    p = null;
  f.runs.forEach((r, i) => {
    const L = t[i] * k;
    if (r.k === 4 && L > 20) {
      if (p && D - p.b < 15) {
        p.c = p.c.concat(r.c);
        p.L += L;
        p.b = D + L;
      } else o.push((p = { a: D, b: D + L, L, c: r.c }));
    }
    D += L;
  });
  return o;
}
/* les nages, en numéros de points du tracé : [[début, fin], …] */
function bornesNage(f) {
  const N = nages(f);
  if (!N.length) return [];
  const D = cumul(f.g),
    pres_ = (p, d) => {
      let b = 0,
        m = 1e9;
      for (let i = 0; i < f.g.length; i++) {
        const v = dst(p, f.g[i]) + Math.max(0, Math.abs(D[i] - d) - 60);
        if (v < m) {
          m = v;
          b = i;
        }
      }
      return b;
    };
  return N.map((n) => [pres_(n.c[0], n.a), pres_(n.c[n.c.length - 1], n.b)]).filter(
    ([a, b], i, l) => b > a && (!i || a >= l[i - 1][1]),
  );
}
/* rend ses nages à une simple ligne : distances, consignes, durée et dessin */
function baigner(f, N) {
  const D = cumul(f.g),
    Lt = D[D.length - 1],
    R = [],
    c = (a, b) => f.g.slice(a, b + 1).map((p) => [p[0], p[1]]),
    vir = f.vir.filter((v) => !N.some(([a, b]) => v.d > D[a] - 15 && v.d < D[b] + 15));
  let i0 = 0,
    nage = 0;
  for (const [a, b] of N) {
    if (a > i0) R.push({ k: 0, c: c(i0, a) });
    R.push({ k: 4, c: c(a, b) });
    nage += D[b] - D[a];
    vir.push({ d: D[a], la: f.g[a][0], lo: f.g[a][1], t: "Nage", g: 0, n: "" });
    vir.push({ d: D[b], la: f.g[b][0], lo: f.g[b][1], t: "Sortie", g: 0, n: "" });
    i0 = b;
  }
  if (i0 < f.g.length - 1) R.push({ k: 0, c: c(i0, f.g.length - 1) });
  const q = PRAT[mv(f)],
    n = f.z.length - 1;
  f.runs = R;
  f.nage = nage;
  f.vir = vir.sort((a, b) => a.d - b.d);
  f.sec = N.map(([a, b]) => ({ t: 7, s: 4, from: D[a], L: D[b] - D[a], sh: 0, cf: 0, nm: [] }));
  f.surf = [Math.max(0, Lt - nage), 0, 0, 0, nage];
  f.duree = (Lt - nage) / 1000 / q.v + nage / 1000 / NAGE + f.up / q.up;
  f.pk = Array.from({ length: n }, (_, i) => {
    const d = (Lt * (i + 0.5)) / n;
    return N.some(([a, b]) => d > D[a] && d < D[b]) ? 4 : 0;
  });
  return f;
}
/* accès connu à un bout de nage : [lat, lon, type, nom, rang], ou null s'il reste à repérer */
const accesA = (f, p) => {
    let m = null,
      b = 20;
    for (const a of f.acc || []) {
      const d = dst(a, p);
      if (d < b) {
        b = d;
        m = a;
      }
    }
    return m;
  },
  nomAcces = (a) => (a[3] && a[3] !== a[2] ? a[3] : a[2]);
const boutsNage = (f) =>
  f.acc
    ? nages(f)
        .flatMap((n, i) => [
          [i, 0, n.c[0]],
          [i, 1, n.c[n.c.length - 1]],
        ])
        .map(([i, s, p]) => ({ i, s, p, a: accesA(f, p) }))
    : [];
const ditAcces = (f, p) => {
  const a = accesA(f, p);
  return !a ? "à repérer à pied" : a[4] > 1 ? nomAcces(a) : "ponton, à repérer";
};
const tronEau = (b) =>
  appel(
    `${WFS}&TYPENAMES=BDTOPO_V3:troncon_hydrographique&COUNT=1500&PROPERTYNAME=sens_de_l_ecoulement,cpx_toponyme_de_cours_d_eau,geometrie&CQL_FILTER=${encodeURIComponent(`persistance='Permanent' AND BBOX(geometrie,${b[1]},${b[0]},${b[3]},${b[2]},'EPSG:4326')`)}`,
    {},
    12000,
    1,
  ).then((j) => j.features);
const natureEau = (p) =>
  appel(
    `${WFS}&TYPENAMES=BDTOPO_V3:surface_hydrographique&COUNT=3&PROPERTYNAME=nature&CQL_FILTER=${encodeURIComponent(`INTERSECTS(geometrie,SRID=4326;POINT(${p[1]} ${p[0]}))`)}`,
    {},
    12000,
    1,
  ).then((j) => {
    const n = j.features.map((x) => x.properties.nature);
    return n.length
      ? n.some((x) => /Ecoulement|Canal/.test(x))
        ? "riviere"
        : n.includes("Estuaire")
          ? "estuaire"
          : "lac"
      : "mer";
  });
/* part de la nage faite dans le sens du courant : 1 avec, -1 contre, 0 en travers ; null si on ne sait pas */
function courant(c, T_) {
  const KY = 111320,
    kx = KY * Math.cos((c[0][0] * Math.PI) / 180);
  let s = 0,
    n = 0,
    tot = 0;
  const noms = {};
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1],
      b = c[i],
      l = dst(a, b);
    if (l < 0.5) continue;
    tot += l;
    const N = Math.max(1, Math.round(l / 25));
    for (let k = 0; k < N; k++) {
      const t = (k + 0.5) / N,
        y = a[0] + (b[0] - a[0]) * t,
        x = a[1] + (b[1] - a[1]) * t;
      let m = 260,
        v = null,
        nm = "";
      for (const q of T_)
        for (let j = 1; j < q.c.length; j++) {
          const u = q.c[j - 1],
            w = q.c[j],
            ux = (u[0] - x) * kx,
            uy = (u[1] - y) * KY,
            dx = (w[0] - u[0]) * kx,
            dy = (w[1] - u[1]) * KY,
            L2 = dx * dx + dy * dy;
          if (!L2) continue;
          const h = Math.max(0, Math.min(1, -(ux * dx + uy * dy) / L2)),
            d = Math.hypot(ux + h * dx, uy + h * dy) + (q.n ? 0 : 25);
          if (d < m) {
            m = d;
            v = [(dx / Math.sqrt(L2)) * q.s, (dy / Math.sqrt(L2)) * q.s];
            nm = q.n;
          }
        }
      if (v) {
        const dx = (b[1] - a[1]) * kx,
          dy = (b[0] - a[0]) * KY,
          h = Math.hypot(dx, dy) || 1;
        s += (((dx * v[0] + dy * v[1]) / h) * l) / N;
        n += l / N;
        if (nm) noms[nm] = (noms[nm] || 0) + l / N;
      }
    }
  }
  return { v: tot && n > tot * 0.5 ? s / n : null, nom: Object.keys(noms).sort((a, b) => noms[b] - noms[a])[0] || "" };
}
const autour = (p, d) => [p[1] - d * 1.4, p[0] - d, p[1] + d * 1.4, p[0] + d].map((v) => v.toFixed(3)).join();
/* débit moyen des dernières 24 h, comparé à cinq ans de mesures de la même station */
async function debit(p, nom) {
  if (!nom) return null;
  const k = nomEau(nom),
    j = await memo(
      `${HUB}/v2/hydrometrie/referentiel/stations?bbox=${autour(p, 0.4)}&en_service=true&size=200&fields=code_station,libelle_station,libelle_cours_eau,longitude_station,latitude_station`,
      35000,
      864e5,
    ),
    S = j.data
      .filter((s) => nomEau(s.libelle_cours_eau) === k)
      .map((s) => ({ c: s.code_station, n: s.libelle_station, d: dst(p, [s.latitude_station, s.longitude_station]) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
  const jour = Math.floor(Date.now() / 36e5) * 36e5 - 1728e5,
    lire = (s) => {
      const o = memo(
          `${HUB}/v2/hydrometrie/observations_tr?code_entite=${s.c}&grandeur_hydro=Q&size=2000&sort=desc&date_debut_obs=${new Date(jour).toISOString().slice(0, 19)}Z&fields=date_obs,resultat_obs`,
          35000,
        ),
        h = histoire(s.c);
      o.catch(() => {});
      h.catch(() => {});
      return [o, h];
    },
    E = [];
  S.slice(0, 3).forEach((s, i) => (E[i] = lire(s)));
  let pire = null,
    lus = 0;
  for (let i = 0; i < S.length && (lus < 3 || !pire); i++) {
    const s = S[i],
      [a, b] = E[i] || lire(s),
      z = Date.now(),
      o = await a.catch(() => null),
      v = ((o && o.data) || [])
        .filter((x) => x.resultat_obs != null)
        .map((x) => [+new Date(x.date_obs), x.resultat_obs / 1000])
        .sort((a, b) => b[0] - a[0]);
    if (!v.length || z - v[0][0] > 432e5) continue;
    const moy = (l) => (l.length ? l.reduce((a, x) => a + x[1], 0) / l.length : null),
      t0 = v[0][0],
      j1 = v.filter((x) => x[0] > t0 - 864e5),
      j2 = v.filter((x) => x[0] <= t0 - 864e5),
      Q = moy(j1),
      Q2 = moy(j2),
      q = j1.map((x) => x[1]);
    /* on retient la plus forte des trois stations les plus proches : une écluse ou la marée peuvent cacher le vrai débit.
       une station sous l'influence de la marée ou d'une écluse ne dit rien du vrai débit : on prend la suivante */
    if (!(Q > 0) || (Math.max(...q) > 2.2 * Math.max(0.01, Math.min(...q)) && !(Q > 1.5 * Q2))) continue;
    const h = await b.catch(() => []);
    if (h.length < 300) continue;
    lus++;
    const x = {
      Q,
      t: t0,
      rang: h.filter((x) => x < Q).length / h.length,
      tend: Q2 && j2.length > 5 ? Q / Q2 - 1 : null,
      st: s.n,
      d: s.d,
    };
    if (!pire || x.rang > pire.rang + 0.05) pire = x;
  }
  return pire;
}
/* température : ce que les stations de la même rivière ont mesuré à cette période. Un affluent voisin ne compte pas : une source peut avoir 4 °C de plus */
async function tempRiviere(p, nom) {
  if (!nom) return null;
  const k = nomEau(nom),
    j = await appel(
      `${HUB}/v1/temperature/station?bbox=${autour(p, 0.9)}&size=200&fields=code_station,libelle_station,libelle_cours_eau,longitude,latitude`,
      {},
      12000,
      1,
    ),
    S = j.data
      .map((s) => ({
        c: s.code_station,
        n: s.libelle_station,
        m: k && nomEau(s.libelle_cours_eau) === k,
        d: dst(p, [s.latitude, s.longitude]),
      }))
      .filter((s) => s.m && s.d < 9e4)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3),
    z = new Date();
  for (const s of S) {
    const F = "&fields=date_mesure_temp,resultat",
      u = await appel(`${HUB}/v1/temperature/chronique?code_station=${s.c}&size=1&sort=desc${F}`, {}, 9000, 1).catch(() => null),
      der = u && u.data && u.data[0] && u.data[0].date_mesure_temp;
    if (!der) continue;
    if (Date.now() - new Date(der) < 5 * 864e5) {
      const r = await appel(
          `${HUB}/v1/temperature/chronique?code_station=${s.c}&size=24&sort=desc&date_debut_mesure=${der}${F}`,
          {},
          9000,
          1,
        ).catch(() => null),
        v = ((r && r.data) || []).map((x) => x.resultat).filter((x) => x > -1 && x < 34);
      if (v.length) {
        const t = v.reduce((a, b) => a + b, 0) / v.length;
        return { lo: t, hi: t, jour: der, st: s.n, d: s.d };
      }
    }
    const y = +der.slice(0, 4);
    let v = [];
    for (let b = 0; b < 12 && v.length < 2; b += 4) {
      const A = await Promise.all(
        [b, b + 1, b + 2, b + 3].map((k) => {
          const c = new Date(Date.UTC(y - k, z.getMonth(), z.getDate())),
            d = (t) => new Date(t).toISOString().slice(0, 10);
          return appel(
            `${HUB}/v1/temperature/chronique?code_station=${s.c}&size=1200&date_debut_mesure=${d(+c - 6048e5)}&date_fin_mesure=${d(+c + 6048e5)}${F}`,
            {},
            9000,
            1,
          )
            .then((r) => {
              const v = r.data.map((x) => x.resultat).filter((x) => x > -1 && x < 34);
              return v.length > 10 ? [y - k, v.reduce((a, b) => a + b, 0) / v.length] : null;
            })
            .catch(() => null);
        }),
      );
      v = v.concat(A.filter(Boolean));
    }
    if (!v.length) continue;
    const t = v.map((x) => x[1]);
    return {
      lo: Math.min(...t),
      hi: Math.max(...t),
      an: [Math.min(...v.map((x) => x[0])), Math.max(...v.map((x) => x[0]))],
      st: s.n,
      d: s.d,
      m: s.m,
    };
  }
  return null;
}
async function laMer(p) {
  const r = await appel(
    `https://marine-api.open-meteo.com/v1/marine?latitude=${p[0].toFixed(2)}&longitude=${p[1].toFixed(2)}&current=wave_height,sea_surface_temperature&hourly=sea_level_height_msl&forecast_days=2&timezone=UTC&cell_selection=sea`,
    {},
    9000,
    1,
  );
  const c = r.current || {},
    h = r.hourly || {},
    z = h.sea_level_height_msl || [],
    t = (h.time || []).map((x) => +new Date(x + "Z"));
  let pm = null;
  for (let i = 1; i < z.length - 1; i++)
    if (t[i] > Date.now() && z[i] != null && z[i] >= z[i - 1] && z[i] > z[i + 1]) {
      pm = t[i];
      break;
    }
  const a = z.slice(0, 26).filter((x) => x != null);
  return { T: c.sea_surface_temperature, v: c.wave_height, pm: a.length && Math.max(...a) - Math.min(...a) > 1 ? pm : null };
}
const EAUC = new Map();
async function etatEau(f, tot) {
  const N = nages(f);
  if (!N.length) return null;
  const k = f.g.length + "/" + N.map((n) => n.c[0].join()).join();
  let e = EAUC.get(k);
  if (e && Date.now() - e.t < 18e5) return e;
  const P = N.flatMap((n) => n.c),
    b = [
      Math.min(...P.map((p) => p[0])) - 0.002,
      Math.min(...P.map((p) => p[1])) - 0.003,
      Math.max(...P.map((p) => p[0])) + 0.002,
      Math.max(...P.map((p) => p[1])) + 0.003,
    ],
    g = N.reduce((a, n) => (n.L > a.L ? n : a)),
    m = g.c[g.c.length >> 1],
    mil = (n) => {
      const i = Math.max(1, n.c.length >> 1);
      return [(n.c[i - 1][0] + n.c[i][0]) / 2, (n.c[i - 1][1] + n.c[i][1]) / 2];
    };
  const [tr, nat] = await Promise.all([
      tronEau(b).catch(() => null),
      Promise.all(N.map((n) => natureEau(mil(n)).catch(() => null))),
    ]),
    T_ = (tr || [])
      .filter((x) => x.geometry && /^Sens (direct|inverse)/.test(x.properties.sens_de_l_ecoulement || ""))
      .flatMap((x) => {
        const s = /inverse/.test(x.properties.sens_de_l_ecoulement) ? -1 : 1,
          n = x.properties.cpx_toponyme_de_cours_d_eau || "",
          G_ = x.geometry;
        return (G_.type === "LineString" ? [G_.coordinates] : G_.coordinates).map((c) => ({ c, s, n }));
      });
  N.forEach((n, i) => {
    n.nat = nat[i];
    const c = nat[i] === "lac" || nat[i] === "mer" ? { v: null, nom: "" } : courant(n.c, T_);
    n.v = c.v;
    n.nom = c.nom;
  });
  const nt = nat[N.indexOf(g)],
    nom = (N.filter((n) => n.nom).sort((a, b) => b.L - a.L)[0] || {}).nom || "";
  e = { t: Date.now(), N, nat: nt, nom, ok: !!(tr || nt), Q: null, T: null, mer: null };
  if (tot && e.ok && nt !== "lac") {
    e.att = true;
    tot(e);
  }
  if (nt === "mer") e.mer = await laMer(m).catch(() => null);
  else if (nt === "riviere" || nt === "estuaire")
    [e.Q, e.T] = await Promise.all([debit(m, nom).catch(() => null), tempRiviere(m, nom).catch(() => null)]);
  e.att = false;
  if (e.ok && (nt !== "riviere" || e.Q || e.T)) EAUC.set(k, e);
  return e;
}
/* avis : 0 rien d'anormal, 1 prudence, 2 on ne nage pas */
function avisEau(e) {
  let n = 0,
    t = "";
  const Tm = e.mer ? e.mer.T : e.T ? (e.T.lo + e.T.hi) / 2 : null,
    m = (k, x) => {
      if (k > n) {
        n = k;
        t = x;
      }
    };
  if (e.Q) {
    const r = e.Q.rang;
    if (r > 0.9) m(2, "Courant très fort : ne nagez pas");
    else if (r > 0.72 || (e.Q.tend > 0.35 && r > 0.5))
      m(2, e.Q.tend > 0.35 ? "La rivière monte vite : ne nagez pas" : "Courant fort : nage déconseillée");
    else if (r > 0.45) m(1, "Courant soutenu : prudence");
  }
  if (e.mer && e.mer.v > 1.2) m(2, "Mer agitée : ne nagez pas");
  else if (e.mer && e.mer.v > 0.6) m(1, "Un peu de vagues : prudence");
  if (Tm != null && Tm < 10 && n === 1) t = t.replace(" : prudence", "") + " et eau très froide";
  else if (Tm != null) {
    if (Tm < 10) m(1, "Eau très froide");
    else if (Tm < 14) m(1, "Eau froide");
  }
  if (!n)
    t = e.Q
      ? "Courant faible pour cette rivière"
      : e.mer
        ? "Mer calme"
        : e.nat === "lac"
          ? "Eau calme, sans courant"
          : "Débit inconnu aujourd'hui : prudence";
  if (!e.Q && !e.mer && e.nat !== "lac" && n < 1) n = 1;
  return { n, t, Tm };
}
const tenue = (T) =>
  T < 10
    ? "Trop froide pour un vrai swimrun, même en combinaison."
    : T < 16
      ? "Combinaison, bonnet et nages courtes. En course, la combinaison est obligatoire sous 16 °C."
      : T < 21
        ? "Combinaison de swimrun conseillée."
        : T < 24.5
          ? "Combinaison au choix."
          : "Sans combinaison : en course, elle est interdite au-dessus de 24,5 °C.";
/* le même parcours dans l'autre sens : tout est symétrique, sauf les noms de rue après chaque virage */
function retourner(f) {
  const L_ = f.L,
    R = {
      Left: "Right",
      Right: "Left",
      SlightLeft: "SlightRight",
      SlightRight: "SlightLeft",
      SharpLeft: "SharpRight",
      SharpRight: "SharpLeft",
      Nage: "Sortie",
      Sortie: "Nage",
      U: "U",
    },
    v = f.vir;
  f.vir = v
    .map((x, i) => ({
      ...x,
      d: L_ - x.d,
      t: i && v[i - 1].t === "Nage" ? "Nage" : R[x.t],
      g: -x.g,
      n: i && R[x.t] !== "Sortie" ? v[i - 1].n : "",
    }))
    .reverse();
  f.g = [...f.g].reverse();
  f.z = [...f.z].reverse();
  f.pk = [...f.pk].reverse();
  [f.up, f.dn] = [f.dn, f.up];
  f.runs = f.runs.map((r) => ({ ...r, c: [...r.c].reverse() })).reverse();
  f.sec = f.sec.map((s) => ({ ...s, from: Math.max(0, L_ - s.from - s.L) })).reverse();
  f.poi = f.poi.map((p) => ({ ...p, d: Math.max(0, Math.round(L_ - p.d)) })).sort((a, b) => a.d - b.d);
  return f;
}
function blocEau(f, e) {
  const A = e.att ? { n: 3, t: "Mesures en cours…" } : avisEau(e),
    q = (x) => (x < 10 ? fr(x) : Math.round(x)),
    st = (s) => esc(s.replace(/^.* à (?=\S)/, "")),
    L = [],
    li = (t, s) => L.push(`<div class="el"><b>${t}</b><small>${s}</small></div>`);
  if (e.att) li("On interroge les stations", "Le débit et la température arrivent, cela peut prendre une quinzaine de secondes.");
  else {
    if (e.Q) {
      const r = e.Q.rang;
      li(
        `${q(e.Q.Q)} m³/s${e.Q.tend > 0.08 ? ", en hausse" : e.Q.tend < -0.08 ? ", en baisse" : ""}`,
        `Débit mesuré ces dernières 24 h (${st(e.Q.st)}, à ${mt(e.Q.d)}). ${r > 0.97 ? "Presque jamais aussi fort en cinq ans" : `Plus fort que ${Math.round(r * 100)} % des jours de ces cinq dernières années`}.${e.Q.Q > 300 ? " Sur un grand fleuve, le courant reste puissant toute l'année." : ""}`,
      );
    } else if (e.nat === "riviere" || e.nat === "estuaire")
      li("Débit inconnu", "Pas de mesure récente sur cette rivière. Regardez le courant avant d'entrer.");
    if (e.T) {
      const a = Math.round(e.T.lo),
        b = Math.round(e.T.hi);
      li(
        a === b ? `Environ ${a} °C` : `Entre ${a} et ${b} °C`,
        `${e.T.jour ? `Mesurée le ${new Date(e.T.jour).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` : `Mesures à cette période de l'année, ${e.T.an[0] === e.T.an[1] ? "en " + e.T.an[0] : `entre ${e.T.an[0]} et ${e.T.an[1]}`}`} (${esc(e.T.st)}, à ${mt(e.T.d)}). ${e.T.jour ? "" : "Ce n'est pas la température du jour. "}${tenue(A.Tm)}`,
      );
    } else if (e.mer && e.mer.T != null)
      li(`${Math.round(e.mer.T)} °C`, `Température de la mer estimée aujourd'hui. ${tenue(e.mer.T)}`);
    else li("Température inconnue", "Mesurez-la avant de partir. En course, la combinaison est obligatoire sous 16 °C.");
  }
  if (e.mer && e.mer.v != null)
    li(
      `Vagues de ${fr(e.mer.v)} m`,
      e.mer.pm
        ? `Marée haute estimée vers ${new Date(e.mer.pm).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ")}.`
        : "Estimation du jour au large.",
    );
  const sens = (n) =>
      n.nat === "lac"
        ? "sans courant"
        : n.v == null
          ? "courant inconnu"
          : n.v > 0.5
            ? "avec le courant"
            : n.v < -0.5
              ? "contre le courant"
              : "en travers du courant",
    s = e.N.reduce((a, n) => a + (n.v == null || Math.abs(n.v) <= 0.5 ? 0 : n.v * n.L), 0),
    bcl = dst(f.g[0], f.g[f.g.length - 1]) < 150;
  return `<div class="cd pd eaubloc"><div class="met"><span><i class="feu f${A.n}"></i></span><div><b>${A.t}</b><small>${e.nom ? esc(maj1(e.nom)) : { lac: "Plan d'eau", mer: "En mer", estuaire: "Estuaire" }[e.nat] || "Rivière"}, aujourd'hui</small></div></div>${L.join("")}</div><div class="cd">${e.N.map((n, i) => `<button class="li" data-nage="${i}"><span class="pin pn">${i + 1}</span><span><b>${mt(n.L)}, ${sens(n)}</b><small>${n.a != null && n.b != null ? `À l'eau au km ${km(n.a)}${f.acc ? " : " + esc(ditAcces(f, n.c[0])) + "<br>S" : ", s"}ortie au km ${km(n.b)}${f.acc ? " : " + esc(ditAcces(f, n.c[n.c.length - 1])) : ""}` : "Voir sur la carte"}</small></span>${svg(IC.chev, "chev")}</button>`).join("")}</div>${s < -60 && bcl ? '<button class="btn b" id="bsens" style="margin-bottom:12px">Nager dans le sens du courant</button>' : ""}<p class="mut" style="margin:-2px 4px 14px;font-size:.88rem">Regardez toujours l'eau sur place. En cas de crue, consultez <a href="https://www.vigicrues.gouv.fr/" target="_blank" rel="noopener">Vigicrues</a>.</p>`;
}
function repereNages(f, N) {
  const g = L_.nag || (L_.nag = L.layerGroup().addTo(map));
  g.clearLayers();
  if (vu !== f) return;
  N.forEach((n, i) => {
    const m = (p, c, t) =>
      L.marker(p, {
        icon: L.divIcon({ className: "", html: `<span class="pin pn ${c}">${i + 1}</span>`, iconSize: [25, 25] }),
        title: t,
        zIndexOffset: 700,
        interactive: false,
      }).addTo(g);
    m(n.c[n.c.length - 1], "ps", "Sortie de l'eau " + (i + 1));
    m(n.c[0], "", "Mise à l'eau " + (i + 1));
  });
}
async function eauFiche(f) {
  const pose = (h) => {
    const e = $("#eau");
    if (vu === f && e) e.innerHTML = h;
    return e;
  };
  const poser = (e) => {
    if (vu !== f) return;
    const z = pose("<h3>L'eau aujourd'hui</h3>" + blocEau(f, e));
    repereNages(f, e.N);
    if (!z) return;
    z.querySelectorAll("[data-nage]").forEach(
      (b) =>
        (b.onclick = () => {
          const n = e.N[b.dataset.nage];
          hauteur(0.6);
          $("#corps").scrollTop = 0;
          setTimeout(
            () =>
              map.fitBounds(L.latLngBounds(n.c), {
                paddingTopLeft: [40, 90],
                paddingBottomRight: [70, cache() + 30],
                maxZoom: 17,
              }),
            340,
          );
        }),
    );
    const b = z.querySelector("#bsens");
    if (b) b.onclick = () => inverser(f, "Parcours inversé : le plus long se nage avec le courant.");
  };
  if (!(f.nage > 50)) return;
  pose("<h3>L'eau aujourd'hui</h3><div class=\"cd pd mut\">On interroge les stations de mesure…</div>");
  const e = await etatEau(f, (e) => poser(e)).catch(() => null);
  if (vu !== f) return;
  if (!e || !e.ok) {
    pose(
      "<h3>L'eau aujourd'hui</h3><div class=\"cd pd mut\">Pas de mesure sans réseau. Vérifiez le courant et la température sur place.</div>",
    );
    repereNages(f, nages(f));
    return;
  }
  poser(e);
}
