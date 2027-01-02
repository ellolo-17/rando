/* ---- dessin ---- */
/* refait le chemin a → b au plus près d'un tracé connu, par petits pas ; null si le réseau ne le suit pas */
function longer(g, F) {
  const ok = (e) => isFinite(F[e]) && G.t[e] !== 7,
    D = cumul(g),
    Lt = D[D.length - 1],
    N = Math.max(1, Math.round(Lt / 110)),
    o = [];
  let j = 0,
    s = null,
    som = 0;
  for (let k = 0; k <= N; k++) {
    while (j < D.length - 1 && D[j] < (Lt * k) / N) j++;
    const t = snap(g[j][0], g[j][1], 20, ok);
    if (!t) return null;
    if (s) {
      const r = route(s, t, F);
      if (!r || !r.every((x) => ok(x.e))) return null;
      for (const x of r) {
        const y = o[o.length - 1];
        som += Math.abs(x.f1 - x.f0);
        if (y && y.e === x.e && Math.abs(y.f1 - x.f0) < 0.5 && y.f1 > y.f0 === x.f1 > x.f0) y.f1 = x.f1;
        else o.push({ ...x });
      }
    }
    s = t;
  }
  return o.length && Math.abs(som / Lt - 1) < 0.04 ? o : null;
}
/* swimrun à la main : on court, on nage, on court. modeN = ce que fera la prochaine étape */
let modeN = "a";
async function activiteD(e) {
  const b = e.target.closest("[data-p]");
  if (!b) return;
  st.p = choixP(b.dataset.p);
  garder();
  modeN = "a";
  if (st.p === "swim" && T && !T.acc) {
    const t = T,
      n = ++jeton;
    attente("On cherche les accès à l'eau");
    try {
      if (await terrain({ nom: t.lnom || t.nom, p: t.c }, n, Math.min(4, t.km))) finAttente();
    } catch (x) {
      if (n === jeton) finAttente();
    }
    if (n !== jeton) return;
  }
  dessiner();
}
const ligneNage = (a, b) => {
  const n = Math.max(1, Math.ceil(dist(a, b) / 25)),
    s = [a, b]
      .map((p) => snap(p[0], p[1], 600))
      .filter(Boolean)
      .map((s) => s.p[2]),
    z = s.length ? Math.min(...s) : 0;
  return {
    nage: true,
    free: Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, z]),
  };
};
/* le contour des rivières et des lacs dit où l'on a vraiment pied à terre : la berge est comptée à pied */
const EAUX = new Map(),
  eauxDe = (c) => {
    const la = c.map((p) => p[0]),
      lo = c.map((p) => p[1]),
      k = [Math.min(...lo) - 0.002, Math.min(...la) - 0.002, Math.max(...lo) + 0.002, Math.max(...la) + 0.002]
        .map((v) => v.toFixed(3))
        .join();
    let p = EAUX.get(k);
    if (!p) {
      p = appel(
        `${WFS}&TYPENAMES=BDTOPO_V3:surface_hydrographique&COUNT=300&SRSNAME=EPSG:4326&PROPERTYNAME=nature,geometrie&CQL_FILTER=${encodeURIComponent(`BBOX(geometrie,${k},'EPSG:4326')`)}`,
        {},
        12000,
        2,
      ).then((j) =>
        j.features.flatMap((f) =>
          !f.geometry ? [] : f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates,
        ),
      );
      EAUX.set(k, p);
      p.catch(() => EAUX.delete(k));
    }
    return p;
  };
const dansEau = (p, S) =>
  S.some((g) => {
    let k = false;
    for (const r of g)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > p[0] !== r[j][1] > p[0] && p[1] < ((r[j][0] - r[i][0]) * (p[0] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
          k = !k;
    return k;
  });
function trier(x, S) {
  const c = [x.free[0]];
  for (let i = 1; i < x.free.length; i++) {
    const a = x.free[i - 1],
      b = x.free[i],
      n = Math.max(1, Math.ceil(dist(a, b) / 4));
    for (let k = 1; k <= n; k++) c.push([0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * k) / n));
  }
  const m = c.slice(1).map((p, i) => dansEau([(p[0] + c[i][0]) / 2, (p[1] + c[i][1]) / 2], S)),
    B = [];
  m.forEach((v, i) => {
    const l = dist(c[i], c[i + 1]),
      q = B[B.length - 1];
    if (q && q.v === v) {
      q.b = i + 1;
      q.L += l;
    } else B.push({ v, a: i, b: i + 1, L: l });
  });
  if (!B.some((q) => q.v)) return null;
  /* un rocher ou un bras de moins de 12 m ne coupe pas la nage */ for (let i = 1; i < B.length - 1; i++)
    if (B[i].L < 12) {
      B[i - 1].b = B[i + 1].b;
      B[i - 1].L += B[i].L + B[i + 1].L;
      B.splice(i, 2);
      i--;
    }
  return B.map((q) => {
    const l = c.slice(q.a, q.b + 1);
    return q.v ? { free: l, nage: true } : { free: l };
  });
}
async function mouiller() {
  if (!cur) return;
  const C = cur,
    J = C.legs.map((l, i) => [l, i]).filter(([l, i]) => !l.vu && (C.w[i + 1].nage || l.some((x) => x.rive)));
  if (!J.length) return;
  let ch = 0,
    sec = 0;
  await Promise.all(
    J.map(async ([l, i]) => {
      l.vu = 1;
      const o = [];
      for (const x of l) {
        if (!x.free || (!x.nage && !x.rive)) {
          o.push(x);
          continue;
        }
        let S;
        try {
          S = await eauxDe(x.free);
        } catch (e) {
          l.vu = 0;
          return;
        }
        const t = trier(x, S);
        if (t) o.push(...t);
        else {
          if (x.nage) {
            const m = x.free[x.free.length >> 1];
            if ((await geo(`communes?lat=${m[0].toFixed(5)}&lon=${m[1].toFixed(5)}&fields=nom`).catch(() => [])).length) sec = 1;
          }
          o.push({ free: x.free, ...(x.nage ? { nage: true } : {}) });
        }
      }
      o.vu = 1;
      if (cur && cur.legs[i] === l) {
        cur.legs[i] = o;
        ch = 1;
      }
    }),
  );
  if (cur && ch && document.body.dataset.v === "dessin") panDessin();
  if (sec) toast("Aucune eau connue à cet endroit : vérifiez ce passage à la nage.");
}
function dessiner() {
  modeD = false;
  vue("dessin");
  vu = null;
  if (!T) {
    hauteur(Math.min(0.7, 425 / innerHeight));
    effacer();
    $("#tetec").innerHTML = '<div class="tl"><h2>Dessiner une trace</h2></div>';
    $("#corps").innerHTML =
      `<p class="mut" style="margin-bottom:14px">Chargez les chemins du coin, puis touchez la carte.</p><div class="pil" id="dpr" role="group" aria-label="Activité" style="margin:0 0 12px">${barre(st.p)}</div><button class="btn o" id="dg">Autour de moi</button><button class="btn" id="dv2">Choisir une ville</button>`;
    const go = async () => {
      const l = ses.lieu;
      if (!l) return;
      const n = ++jeton;
      attente("On prépare la carte");
      try {
        if (await terrain(l, n, 4)) {
          finAttente();
          dessiner();
          centrer(l.p, 14);
        }
      } catch (e) {
        if (n === jeton) {
          finAttente();
          toast(erreurT(e));
        }
      }
    };
    $("#dpr").onclick = activiteD;
    $("#dg").onclick = async () => {
      if (await situer()) go();
    };
    $("#dv2").onclick = () => {
      const a = ses.lieu;
      choisirLieu();
      $("#dlg").addEventListener(
        "close",
        () => {
          if (ses.lieu && ses.lieu !== a) go();
        },
        { once: true },
      );
    };
    return;
  }
  panDessin();
  if (!cur) centrer(ses.lieu && couvre(T.b, ses.lieu.p, 0) ? ses.lieu.p : T.c, 14);
}
const couts = () => costs({ prat: [st.p], ev: reglEv(), w: poids(), attr: 0.4 });
function jambe(a, b, F) {
  if (b.run) F = F.map((v, i) => (G.t[i] === 7 ? Infinity : v));
  const ok = (e) => isFinite(F[e]);
  if (b.nage) return [ligneNage(a.p, b.p)];
  if (!b.libre) {
    let s = snap(a.p[0], a.p[1], 400, ok),
      t = snap(b.p[0], b.p[1], 400, ok);
    if (s && t) {
      let r = route(s, t, F);
      /* un bout de chemin coupé du réseau, comme une descente à l'eau : on prend le chemin relié le plus proche */ if (
        !r ||
        !r.length
      ) {
        const lien_ = (z, w) => {
            const Q = dijk([[G.a[w.e], 0]], F, null, null, 9000),
              q = snap(z[0], z[1], 400, (e) => ok(e) && G.st[G.a[e]] === Q);
            return q && { q, n: dist(q.p, z) };
          },
          u = lien_(a.p, t),
          v = lien_(b.p, s);
        if (u && (!v || u.n <= v.n)) {
          s = u.q;
          r = route(s, t, F);
        } else if (v) {
          t = v.q;
          r = route(s, t, F);
        }
      }
      if (r && r.length && r.every((q) => ok(q.e))) {
        b.p = t.p.slice(0, 2);
        if ((a.libre || a.nage) && s.dist > 4) r.unshift({ free: [[...a.p, s.p[2]], s.p], rive: !!a.nage });
        return r;
      }
    }
    b.libre = true;
    toast("Aucun chemin jusqu'ici : ligne droite.");
  }
  const n = Math.max(1, Math.ceil(dist(a.p, b.p) / 40)),
    z = (p) => {
      const s = snap(p[0], p[1], 600);
      return s ? s.p[2] : 0;
    },
    za = z(a.p),
    zb = z(b.p),
    c = [];
  for (let k = 0; k <= n; k++)
    c.push([a.p[0] + ((b.p[0] - a.p[0]) * k) / n, a.p[1] + ((b.p[1] - a.p[1]) * k) / n, za + ((zb - za) * k) / n]);
  return [{ free: c }];
}
/* une boucle fermée garde son tracé quand on change de départ : on la fait tourner, et on la relie si besoin */
let modeD = false;
const fermee = () => !!cur && cur.w.length > 2 && dist(cur.w[0].p, cur.w[cur.w.length - 1].p) < 15;
/* toute autre retouche fait de la boucle un nouveau parcours */
const retouche = () => {
  delete cur.base;
  delete cur.nom;
};
/* coupe un morceau à d mètres de son début */
function couper(x, d) {
  if (!x.free) {
    const m = x.f0 + Math.sign(x.f1 - x.f0) * d;
    return [
      { ...x, f1: m },
      { ...x, f0: m },
    ];
  }
  const c = x.free;
  let i = 1,
    s = 0;
  for (; i < c.length - 1; i++) {
    const l = dist(c[i - 1], c[i]);
    if (s + l >= d) break;
    s += l;
  }
  const t = Math.max(0, Math.min(1, (d - s) / (dist(c[i - 1], c[i]) || 1))),
    q = [0, 1, 2].map((k) => c[i - 1][k] + t * (c[i][k] - c[i - 1][k]));
  return [
    { ...x, free: [...c.slice(0, i), q] },
    { ...x, free: [q, ...c.slice(i)] },
  ];
}
const longP = (x) => cumul(pieceCoords(x)).pop();
/* points de la boucle où l'on peut partir ou arriver : un tous les 120 m, et le plus proche de p ; jamais dans l'eau */
function accroches(B, p) {
  const o = [];
  let pres = null,
    D = 0,
    suite = 0;
  B.legs.forEach((l, k) =>
    l.forEach((x, i) => {
      const c = pieceCoords(x),
        m = cumul(c),
        eau = estNage(x);
      for (let j = 1; j < c.length && !eau; j++) {
        const kx = Math.cos((p[0] * Math.PI) / 180),
          ax = (c[j - 1][1] - p[1]) * kx,
          ay = c[j - 1][0] - p[0],
          dx = (c[j][1] - c[j - 1][1]) * kx,
          dy = c[j][0] - c[j - 1][0],
          t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))),
          q = [0, 1, 2].map((n) => c[j - 1][n] + t * (c[j][n] - c[j - 1][n])),
          e = dist(p, q);
        if (!pres || e < pres.e) pres = { k, i, d: m[j - 1] + t * (m[j] - m[j - 1]), q, e };
        if (D + m[j] >= suite) {
          o.push({ k, i, d: m[j], q: c[j], e: dist(p, c[j]) });
          suite = D + m[j] + 120;
        }
      }
      D += m[m.length - 1];
    }),
  );
  return pres && [pres, ...o.sort((a, b) => a.e - b.e).slice(0, 12)];
}
function tourner(B, x) {
  const [a, b] = couper(B.legs[x.k][x.i], x.d),
    net = (l) => l.filter((y) => longP(y) > 0.1),
    fin = net([...B.legs[x.k].slice(0, x.i), a]),
    deb = net([b, ...B.legs[x.k].slice(x.i + 1)]),
    n = B.w.length,
    ici = { p: x.q.slice(0, 2), run: B.w[0].run },
    o = { w: [ici], legs: [] },
    met = (l, w) => {
      if (!l.length) return;
      o.legs.push(l);
      o.w.push(w);
    };
  met(deb, { ...B.w[x.k + 1] });
  for (let k = x.k + 1; k < n - 1; k++) met(B.legs[k], { ...B.w[k + 1] });
  for (let k = 0; k < x.k; k++) met(B.legs[k], { ...B.w[k + 1] });
  met(fin, { ...ici, libre: B.w[x.k + 1].libre });
  return o;
}
function changerDepart(p) {
  if (!fermee()) return;
  if (!couvre(T.b, p, 0)) return toast("Ce point est hors de la zone chargée.");
  const B = cur.base || { w: cur.w, legs: cur.legs },
    A = accroches(B, p);
  if (!A) return toast("Impossible de partir de là.");
  let x = A[0],
    lien_ = null,
    D_ = { p };
  if (x.e > 35) {
    const F = couts().map((v, i) => (G.t[i] === 7 ? Infinity : v)),
      ok = (e) => isFinite(F[e]),
      s = snap(p[0], p[1], 300, ok);
    let best = 1e9;
    for (const y of s ? A : []) {
      const t = snap(y.q[0], y.q[1], 60, ok),
        r = t && route(s, t, F);
      if (!r || !r.length || !r.every((z) => ok(z.e))) continue;
      const l = r.reduce((n, z) => n + longP(z), 0);
      if (l < best) {
        best = l;
        x = y;
        lien_ = r;
        D_ = { p: s.p.slice(0, 2) };
      }
    }
    if (!lien_) return toast("Aucun chemin ne relie ce point à la boucle. Choisissez un départ plus près.");
  }
  photo();
  const o = tourner(B, x);
  if (lien_) {
    const run = B.w[0].run,
      dep = { ...D_, run };
    o.legs.unshift(lien_);
    o.w.unshift({ ...dep });
    o.legs.push([...lien_].reverse().map((z) => ({ ...z, f0: z.f1, f1: z.f0 })));
    o.w.push({ ...dep });
  }
  cur = { ...o, base: structuredClone(B), ...(cur.nom ? { nom: cur.nom } : {}) };
  modeD = false;
  panDessin();
  cadrer(coords(cur.legs.flat()));
  const l = lien_ ? lien_.reduce((n, z) => n + longP(z), 0) : 0;
  toast(
    l > 20 ? `Départ changé : ${mt(2 * l)} de plus pour rejoindre la boucle.` : "Départ changé, même boucle.",
    "Annuler",
    defaire,
  );
}
/* le même tracé dans l'autre sens ; nage et ligne droite décrivent la jambe qui arrive à l'étape, elles changent donc d'étape */
const envers = (l) => {
    const o = [...l].reverse().map((x) => (x.free ? { ...x, free: [...x.free].reverse() } : { ...x, f0: x.f1, f1: x.f0 }));
    if (l.vu) o.vu = l.vu;
    return o;
  },
  renverse = ({ w, legs }) => ({
    w: [...w].reverse().map((x, j) => {
      const s = j ? w[w.length - j] : {};
      return { p: x.p, run: w[0].run || x.run, libre: !!s.libre, nage: !!s.nage };
    }),
    legs: [...legs].reverse().map(envers),
  });
function inverser() {
  photo();
  cur = { ...cur, ...renverse(cur), ...(cur.base ? { base: renverse(cur.base) } : {}) };
  panDessin();
  toast(fermee() ? "Boucle dans l'autre sens." : "Tracé dans l'autre sens.", "Annuler", defaire);
}
const photo = () => {
    hist.push(structuredClone(cur));
    if (hist.length > 40) hist.shift();
  },
  defaire = () => {
    cur = hist.pop() || null;
    if (cur && !cur.w.length) cur = null;
    panDessin();
  };
function ajouter(p) {
  if (!T) return;
  if (modeD && fermee()) return changerDepart(p);
  if (!couvre(T.b, p, 0))
    return toast("Ce point est hors de la zone chargée.", "Charger ici", async () => {
      ses.lieu = { type: "ville", nom: "ce point", p };
      const n = ++jeton;
      attente("On prépare la carte");
      try {
        if (await terrain(ses.lieu, n, 4)) {
          finAttente();
          dessiner();
        }
      } catch (e) {
        if (n === jeton) {
          finAttente();
          toast(erreurT(e));
        }
      }
    });
  if (!cur) cur = { w: [], legs: [] };
  photo();
  retouche();
  const sw = st.p === "swim",
    w = { p, libre: sw ? modeN === "l" : st.libre, nage: sw && modeN === "n" && cur.w.length > 0, run: sw && modeN !== "l" };
  if (!cur.w.length && !w.libre) {
    const s = snap(p[0], p[1], 300, terre);
    if (s) w.p = s.p.slice(0, 2);
  }
  cur.w.push(w);
  const n = cur.w.length;
  if (n > 1) cur.legs.push(jambe(cur.w[n - 2], w, couts()));
  panDessin();
  mouiller();
}
function refaire(i) {
  retouche();
  const F = couts();
  for (const k of [i, i + 1]) if (k > 0 && k < cur.w.length) cur.legs[k - 1] = jambe(cur.w[k - 1], cur.w[k], F);
  mouiller();
}
function panDessin() {
  vue("dessin");
  if (hauteur.f !== DS[0]) hauteur(DS[1]);
  effacer();
  const n = cur ? cur.w.length : 0,
    P = n > 1 ? cur.legs.flat() : [],
    A = P.length ? analyse(P, [st.p], poids()) : null;
  const nbN = P.reduce((k, p, i) => k + (estNage(p) && !(i && estNage(P[i - 1])) ? 1 : 0), 0),
    swim = st.p === "swim",
    boucle_ = fermee();
  if (!boucle_) modeD = false;
  if (P.length) trait({ g: coords(P), runs: runs(P) });
  if (cur)
    cur.w.forEach((w, i) => {
      /* sur une boucle, l'arrivée est sous le départ : un seul repère, qui déplace les deux */
      if (boucle_ && i === n - 1) return;
      const m = L.marker(w.p, {
        draggable: true,
        icon: L.divIcon({
          className: "",
          html: `<div style="padding:12px"><div class="wm ${i === 0 ? "d" : i === n - 1 ? "f" : ""}"></div></div>`,
          iconSize: [44, 44],
        }),
        title: i === 0 ? "Départ" : "Étape " + i,
        zIndexOffset: i === 0 ? 900 : 0,
      }).addTo(L_.pts);
      m.on("dragend", () => {
        const q = m.getLatLng();
        if (boucle_ && i === 0) {
          changerDepart([q.lat, q.lng]);
          return panDessin();
        }
        photo();
        w.p = [q.lat, q.lng];
        if (i === 0 && !w.libre) {
          const s = snap(q.lat, q.lng, 300, terre);
          if (s) w.p = s.p.slice(0, 2);
        }
        refaire(i);
        panDessin();
      });
      m.on("click", () => {
        if (boucle_ && i === 0) {
          modeD = true;
          return panDessin();
        }
        photo();
        retouche();
        cur.w.splice(i, 1);
        if (!cur.w.length) cur = null;
        else if (i === 0) cur.legs.shift();
        else if (i === cur.w.length) cur.legs.pop();
        else {
          cur.legs.splice(i, 1);
          refaire(i);
        }
        panDessin();
        toast("Étape retirée.", "Remettre", defaire);
      });
    });
  $("#tip").textContent = modeD
    ? "Touchez le nouveau départ"
    : n === 0
      ? "Touchez la carte pour poser le départ"
      : swim && modeN === "n"
        ? "Touchez l'eau, puis la sortie"
        : "Touchez l'étape suivante";
  $("#tip").hidden = !modeD && n > 1 && !(swim && modeN === "n");
  document.body.dataset.p = st.p;
  $("#tetec").innerHTML = A
    ? `<div class="kp" style="margin:0${st.p === "swim" ? ";grid-template-columns:repeat(4,auto)" : ""}"><div><b >${km(A.L)} km</b><small>distance</small></div><div><b >${Math.round(A.up)} m</b><small>montée</small></div>${st.p === "swim" ? `<div><b>${A.nage ? mt(A.nage) : "0 m"}</b><small>${nbN > 1 ? nbN + " nages" : "à la nage"}</small></div>` : ""}<div><b >${dur(A.duree)}</b><small>${PRAT[st.p].n}</small></div></div>`
    : `<div class="tl"><h2>Dessiner une trace</h2></div>`;
  if (modeD) {
    $("#corps").innerHTML =
      '<p class="mut" style="margin:2px 2px 12px">Sur la boucle, le tracé reste le même et part de là. À côté, Trace ajoute le chemin pour la rejoindre.</p><button class="btn o" id="dmo">Partir de ma position</button><button class="btn" id="dan">Garder le départ actuel</button>';
    $("#dan").onclick = () => {
      modeD = false;
      panDessin();
    };
    $("#dmo").onclick = async () => {
      try {
        const c = await gpsUne({ enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
        if (modeD && document.body.dataset.v === "dessin") changerDepart([c.latitude, c.longitude]);
      } catch (e) {
        aideGps(e);
      }
    };
    return;
  }
  $("#corps").innerHTML =
    `${n ? "" : `<div class="pil" id="dpr" role="group" aria-label="Activité" style="margin:0 0 11px">${barre(st.p)}</div>`}${
      swim
        ? seg(
            "mode",
            [
              ["a", "Courir"],
              ["n", "Nager"],
              ["l", "Ligne droite"],
            ],
            modeN,
          )
        : seg(
            "mode",
            [
              ["a", "Suivre les chemins"],
              ["l", "Ligne droite"],
            ],
            st.libre ? "l" : "a",
          )
    }${n ? `<div style="display:grid;grid-template-columns:repeat(${n > 1 ? 4 : 3},1fr);gap:8px;margin:11px 0" class="a4">${boucle_ ? `<button class="btn" id="dd" style="margin:0" aria-label="Changer le départ">Départ</button>` : ""}${n > 1 ? '<button class="btn" id="inv" style="margin:0" aria-label="Inverser le sens">Inverser</button>' : ""}<button class="btn" id="an" style="margin:0" ${hist.length ? "" : "disabled"}>Annuler</button>${boucle_ ? "" : `<button class="btn" id="bo" style="margin:0" ${n > 1 ? "" : "disabled"}>Boucler</button>`}<button class="btn" id="ef" style="margin:0" ${n ? "" : "disabled"}>Effacer</button></div><button class="btn o" id="ok" ${A ? "" : "disabled"}>Voir l'itinéraire</button>` : `<p class="mut" style="margin:11px 2px 0">${swim ? "Courez jusqu'à la rive, passez sur Nager, touchez l'eau puis la sortie, et revenez sur Courir." : "Trace suit les chemins d'une étape à l'autre."}</p>`}`;
  $("#corps .seg").onclick = (e) => {
    const v = e.target.dataset.v;
    if (!v) return;
    if (swim) modeN = v;
    else st.libre = v === "l";
    panDessin();
  };
  if (!n) {
    $("#dpr").onclick = activiteD;
    return;
  }
  $("#an").onclick = defaire;
  if (n > 1) $("#inv").onclick = inverser;
  if (boucle_)
    $("#dd").onclick = () => {
      modeD = true;
      panDessin();
    };
  else
    $("#bo").onclick = () => {
      if (dist(cur.w[0].p, cur.w[n - 1].p) > 15) {
        if (modeN === "n") modeN = "a";
        ajouter([...cur.w[0].p]);
      }
    };
  $("#ef").onclick = () => {
    photo();
    cur = null;
    panDessin();
    toast("Trace effacée.", "Remettre", defaire);
  };
  $("#ok").onclick = () => {
    const f = figer(P, st.p, A);
    if (cur.nom) f.nom = cur.nom;
    voir(f, "dessin");
  };
}
