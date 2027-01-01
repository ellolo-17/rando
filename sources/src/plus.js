/* ===== Trace : retrouver sa route, importer un GPX, lire le vent ===== */
/* le réseau de chemins autour d'un parcours : en mémoire, sinon sur le téléphone, sinon en ligne */
async function reseauPour(f, stop, avance_ = () => {}) {
  const g = f.g,
    la = g.map((p) => p[0]),
    lo = g.map((p) => p[1]),
    c = [(Math.min(...la) + Math.max(...la)) / 2, (Math.min(...lo) + Math.max(...lo)) / 2],
    r = Math.max(...g.map((p) => dst(p, c))) / 1000 + 0.7,
    tout = (b) => g.every((p, i) => i % 15 || couvre(b, p, 0.3));
  if (T && tout(T.b)) return true;
  const ouvre = (D) => {
    PS = new Map();
    ouvrir(D);
    return true;
  };
  for (const t of terrs)
    if (tout(t.b)) {
      const D = await kv("t:" + t.id);
      if (stop()) return false;
      if (D && D.v === VERSION_DONNEES) return ouvre(D);
    }
  if (r > 18 || navigator.onLine === false) return false;
  const z = {
      id: c.map((v) => v.toFixed(3)).join("_") + "r" + r.toFixed(1),
      nom: f.terrN || "Parcours",
      c,
      b: bboxAutour(c, r),
      km: Math.round(r),
    },
    D = await construireTerritoire(z, avance_);
  terrs = terrs.filter((x) => x.id !== D.id);
  terrs.unshift({ id: D.id, nom: D.nom, lnom: z.nom, c: D.c, b: D.b, km: D.km });
  for (const x of terrs.splice(6)) kv("t:" + x.id, null);
  await kv("t:" + D.id, D);
  kv("terrs", terrs);
  if (stop()) return false;
  return ouvre(D);
}
/* une trace importée, reçue ou balisée : on lit le terrain autour pour connaître sol, ombre et points d'eau */
async function completer(f) {
  const n = ++jeton;
  attente("On lit le terrain autour");
  try {
    const ok = await reseauPour(
      f,
      () => n !== jeton,
      (i, _, a = 0) => {
        if (n !== jeton) return;
        $("#chb").style.width = 4 + (i + a) * 15 + "%";
        $("#che").textContent = ET[i];
      },
    );
    if (n !== jeton) return;
    if (!ok) {
      finAttente();
      return toast(
        navigator.onLine === false
          ? "Il faut du réseau pour lire le terrain."
          : "Ce parcours est trop étendu pour être complété.",
      );
    }
    const p = mv(f),
      g = f.g.map((q) => [q[0], q[1], f.alt === false ? NaN : q[2]]),
      alt = await altitudes(g, cumul(g)),
      B = bornesNage(f),
      P = [];
    let i0 = 0;
    for (const [a, b] of B) {
      if (a > i0) P.push({ free: g.slice(i0, a + 1) });
      P.push({ free: g.slice(a, b + 1), nage: true });
      i0 = b;
    }
    if (i0 < g.length - 1) P.push({ free: g.slice(i0) });
    const A = analyse(P, [p], poids());
    if (n !== jeton) return;
    finAttente();
    if (!A || !alt) return toast("Le terrain n'a pas pu être lu. Réessayez dans un moment.");
    const c = figer(P, p, A),
      i = itis.indexOf(f),
      j = found.indexOf(f);
    Object.assign(c, { id: f.id, nom: f.nom, vir: f.vir, bois: c.bois || 0 });
    for (const k of ["bal", "obj", "recu", "sor", "hl", "acc"]) if (f[k] != null && !(k === "acc" && c.acc)) c[k] = f[k];
    if (i >= 0) {
      itis[i] = c;
      kv("itis", itis);
    }
    if (j >= 0) found[j] = c;
    if (vu === f) {
      vu = c;
      fiche();
      effacer();
      trait(c);
      bout(c);
      reperes(c);
    }
    toast("Fiche complétée.");
  } catch (e) {
    if (n !== jeton) return;
    finAttente();
    toast(erreurT(e));
  }
}
/* de la position actuelle vers la suite du parcours, sans faire demi-tour pour rien */
function rejoindre(f, D, p, s0, debut, cap_) {
  if (!T || !couvre(T.b, p, 0)) return null;
  const pr = mv(f),
    F = costs({ prat: [pr], ev: reglEv(), w: poids(), attr: 0.4 }),
    ok = (e) => isFinite(F[e]) && G.t[e] !== 7,
    a = snap(p[0], p[1], 150, ok);
  if (!a) return null;
  const Lt = D[D.length - 1],
    nage = f.sec.filter((s) => s.t === 7).map((s) => [s.from - 20, s.from + s.L + 20]),
    en = (d) => {
      let i = 1;
      while (i < D.length - 1 && D[i] < d) i++;
      const t = Math.max(0, Math.min(1, (d - D[i - 1]) / (D[i] - D[i - 1] || 1))),
        u = f.g[i - 1],
        v = f.g[i];
      return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
    };
  let best = null;
  for (const k of debut ? [0] : [0, 120, 250, 450, 750, 1200, 1900, 3000]) {
    const s = Math.min(Lt - 1, s0 + k);
    if (nage.some((n) => s > n[0] && s < n[1])) continue;
    const q = en(s),
      b = snap(q[0], q[1], 40, ok);
    if (!b) continue;
    const P = route(a, b, F);
    if (!P || !P.length || P.some((x) => !ok(x.e))) continue;
    const c = coords(P);
    if (c.length < 2) continue;
    let L = 0;
    for (let i = 1; i < c.length; i++) L += dst(c[i - 1], c[i]);
    let demi = 0;
    if (cap_ != null && L > 30) {
      let i = 1,
        l = 0;
      while (i < c.length - 1 && l < 25) {
        l += dst(c[i - 1], c[i]);
        i++;
      }
      let h = Math.abs(cap(c[0], c[i]) - cap_);
      if (h > Math.PI) h = 2 * Math.PI - h;
      if (h > 2.3) demi = 120;
    }
    const n = L + k * 0.35 + demi;
    if (!best || n < best.n) best = { n, c, P, L, s };
  }
  if (!best) return null;
  const R = [0];
  for (let i = 1; i < best.c.length; i++) R.push(R[i - 1] + dst(best.c[i - 1], best.c[i]));
  return { c: best.c, D: R, L: best.L, s: best.s, vir: virages(best.P) };
}
/* point d'une ligne le plus proche de p, entre les sommets a et z */
function proche(g, D, p, a = 1, z = g.length - 1) {
  const kx = Math.cos((p[0] * Math.PI) / 180) * M;
  let b = null;
  for (let i = Math.max(1, a); i <= Math.min(g.length - 1, z); i++) {
    const u = g[i - 1],
      v = g[i],
      ax = (u[1] - p[1]) * kx,
      ay = (u[0] - p[0]) * M,
      dx = (v[1] - u[1]) * kx,
      dy = (v[0] - u[0]) * M,
      n = dx * dx + dy * dy;
    let t = n ? -(ax * dx + ay * dy) / n : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (!b || d < b.d - 1) b = { d, i, s: D[i - 1] + t * (D[i] - D[i - 1]) };
  }
  return b;
}

/* ---- import GPX ---- */
function lireGPX(x) {
  if (!/<(?:\w+:)?gpx\b/.test(x)) throw new Error("Ce fichier n'est pas un GPX lisible.");
  const { g: l, nom, type } = pointsGPX(x),
    g = l.map((p) => p.slice(0, 3));
  if (g.length < 2) throw new Error("Ce GPX ne contient pas de tracé.");
  const o = [g[0]];
  for (const p of g.slice(1, -1)) if (dst(o[o.length - 1], p) > 4) o.push(p);
  o.push(g[g.length - 1]);
  return { g: o, nom: nom.slice(0, 70), type: type.toLowerCase() };
}
async function altitudes(g, D) {
  if (g.every((p) => isFinite(p[2]))) return true;
  const N = Math.min(180, g.length),
    L = D[D.length - 1],
    I = Array.from({ length: N }, (_, k) => {
      let i = 0;
      while (i < D.length - 1 && D[i] < (L * k) / (N - 1)) i++;
      return i;
    }),
    z = await appel(
      `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true&lon=${I.map((i) => g[i][1].toFixed(5)).join("|")}&lat=${I.map((i) => g[i][0].toFixed(5)).join("|")}`,
      {},
      15000,
      2,
    )
      .then((r) => r.elevations.map((v) => (v > -500 ? v : 0)))
      .catch(() => null);
  let k = 0;
  for (let i = 0; i < g.length; i++) {
    if (!z) {
      g[i][2] = isFinite(g[i][2]) ? g[i][2] : 0;
      continue;
    }
    while (k < N - 2 && I[k + 1] < i) k++;
    const a = D[I[k]],
      b = D[I[k + 1]];
    g[i][2] = z[k] + (z[k + 1] - z[k]) * Math.max(0, Math.min(1, (D[i] - a) / (b - a || 1)));
  }
  return !!z;
}
/* virages d'un tracé sans réseau : changements nets de direction */
function viragesTrace(g, D) {
  const L = D[D.length - 1],
    o = [],
    N = Math.floor(L / 8);
  let j = 1;
  const at = (d) => {
      while (j > 1 && D[j - 1] > d) j--;
      while (j < D.length - 1 && D[j] < d) j++;
      const t = (d - D[j - 1]) / (D[j] - D[j - 1] || 1);
      return [g[j - 1][0] + (g[j][0] - g[j - 1][0]) * t, g[j - 1][1] + (g[j][1] - g[j - 1][1]) * t];
    },
    kx = Math.cos((g[0][0] * Math.PI) / 180),
    c = (a, b) => Math.atan2((b[1] - a[1]) * kx, b[0] - a[0]),
    A = [];
  for (let k = 3; k < N - 2; k++) {
    const d = k * 8,
      p = at(d),
      a = at(d - 20),
      b = at(d + 20);
    let h = ((c(p, b) - c(a, p)) * 180) / Math.PI;
    h = ((h + 540) % 360) - 180;
    A.push([d, h, p]);
  }
  for (let i = 0; i < A.length; i++) {
    const [d, h, p] = A[i],
      z = Math.abs(h);
    if (z < 42) continue;
    if (
      A.slice(Math.max(0, i - 4), i + 5).some((q, k) => {
        const w = Math.abs(q[1]);
        return w > z || (w === z && q[0] < d);
      })
    )
      continue;
    const l = h < 0;
    o.push({
      d,
      la: p[0],
      lo: p[1],
      g: h,
      n: "",
      t: z > 155 ? "U" : z > 120 ? (l ? "SharpLeft" : "SharpRight") : l ? "Left" : "Right",
    });
  }
  return o;
}
/* un itinéraire complet à partir d'une simple ligne */
function tracer(g, D, nom, p, alt, com) {
  const L_g = D[D.length - 1];
  const N = Math.max(2, Math.min(400, Math.round(L_g / 40))),
    z = [];
  let j = 1;
  for (let k = 0; k <= N; k++) {
    const s = (L_g * k) / N;
    while (j < D.length - 1 && D[j] < s) j++;
    const u = (s - D[j - 1]) / (D[j] - D[j - 1] || 1);
    z.push(g[j - 1][2] + (g[j][2] - g[j - 1][2]) * u);
  }
  const zl = z.map((_, i) => {
    const s = z.slice(Math.max(0, i - 1), i + 2);
    return Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10;
  });
  let up = 0,
    dn = 0,
    r = zl[0];
  for (const v of zl)
    if (v - r > 3) {
      up += v - r;
      r = v;
    } else if (r - v > 3) {
      dn += r - v;
      r = v;
    }
  const q = PRAT[p],
    f = {
      id: Date.now(),
      imp: true,
      alt,
      terrN: com || "Trace importée",
      prat: [p],
      nom,
      g: g.map((c) => [+c[0].toFixed(6), +c[1].toFixed(6), +c[2].toFixed(1)]),
      L: L_g,
      up,
      dn,
      zmin: Math.min(...zl),
      zmax: Math.max(...zl),
      duree: L_g / 1000 / q.v + up / q.up,
      nage: 0,
      diff: diffic(L_g, up, p),
      surf: [L_g, 0, 0, 0, 0],
      libre: 0,
      ombre: null,
      note: null,
      global: 0,
      prive: 0,
      strict: 0,
      route: 0,
      cross: 0,
      noShade: 0,
      conf: L_g,
      z: zl,
      pk: zl.slice(1).map(() => 0),
      sec: [],
      poi: [],
      coms: com ? [com] : [],
      vir: viragesTrace(g, D),
      manque: [],
      mini: "",
    };
  f.runs = [{ k: 0, c: f.g.map((c) => [c[0], c[1]]) }];
  return f;
}
async function importer(fichier) {
  if (!fichier) return;
  if (fichier.size > 2e7) return toast("Ce fichier est trop lourd.");
  let x;
  try {
    x = lireGPX(await fichier.text());
  } catch (e) {
    return toast(e.message);
  }
  const t = x.type,
    p0 = /swimrun/.test(t)
      ? "swim"
      : /mountain|vtt|mtb/.test(t)
        ? "vtt"
        : /road|route/.test(t)
          ? "rou"
          : /cycl|bik|ride|v[ée]lo/.test(t)
            ? st.velo || "vtc"
            : /run|cours|trail/.test(t)
              ? "course"
              : /hik|walk|rando|march/.test(t)
                ? "pied"
                : st.p,
    g = x.g,
    D = cumul(g);
  const L_g = D[D.length - 1];
  if (L_g < 100) return toast("Ce tracé est trop court.");
  if (L_g > 1e6) return toast("Ce tracé dépasse 1 000 km.");
  let p = p0;
  const nom0 = x.nom || fichier.name.replace(/\.[^.]+$/, "").slice(0, 70) || "Trace importée",
    d = fenetre(
      "Importer cette trace",
      `<input class="champ" id="inom" maxlength="70" aria-label="Nom de la trace" value="${esc(nom0)}"><div class="pil" id="ipr" role="group" aria-label="Activité"></div><div id="ivl" style="margin-bottom:12px"></div><p class="mut" style="margin:0 2px 14px">${km(L_g)} km</p><button class="btn o" id="iok">Garder dans Mes traces</button>`,
    ),
    pil = () => {
      d.querySelector("#ipr").innerHTML = barre(p);
      d.querySelector("#ivl").innerHTML = estVelo(p) ? segVelo(p) : "";
    };
  pil();
  d.querySelector("#ipr").onclick = (e) => {
    const b = e.target.closest("[data-p]");
    if (b) {
      p = choixP(b.dataset.p);
      pil();
    }
  };
  d.querySelector("#ivl").onclick = (e) => {
    const v = e.target.dataset.v;
    if (v) {
      p = v;
      pil();
    }
  };
  d.querySelector("#iok").onclick = async () => {
    const b = d.querySelector("#iok"),
      nom = d.querySelector("#inom").value.trim() || nom0;
    b.disabled = true;
    b.textContent = "On lit le relief…";
    const [alt, co] = await Promise.all([
        altitudes(g, D),
        geo(`communes?lat=${g[0][0].toFixed(5)}&lon=${g[0][1].toFixed(5)}&fields=nom`).catch(() => []),
      ]),
      com = co[0] ? co[0].nom : "";
    const f = tracer(g, D, nom, p, alt, com);
    itis.unshift(f);
    const ok = await kv("itis", itis);
    d.close();
    voir(f, "traces");
    toast(
      ok === false
        ? "Ce navigateur ne garde pas les données."
        : alt
          ? "Trace importée."
          : "Trace importée, sans le relief faute de réseau.",
    );
    horsLigne(f);
  };
}
const choisirGPX = () => choisirFichiers(false, (l) => importer(l[0]));

/* ---- vent sur le parcours ---- */
const ROSE = ["du nord", "du nord-est", "de l'est", "du sud-est", "du sud", "du sud-ouest", "de l'ouest", "du nord-ouest"];
function ventParcours(f, h, i0) {
  if (!h.wind_direction_10m) return null;
  const g = f.g,
    o = [];
  let D = 0;
  for (let i = 1; i < g.length; i++) {
    const a = g[i - 1],
      b = g[i],
      l = dst(a, b);
    if (l < 0.5) continue;
    const k = Math.min(h.time.length - 1, i0 + Math.floor((f.duree * D) / f.L + new Date().getMinutes() / 60)),
      v = h.wind_speed_10m[k],
      w = h.wind_direction_10m[k];
    if (v == null || w == null) return null;
    const c = Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]),
      x = Math.cos(c - (w * Math.PI) / 180);
    o.push([D, l, x * v, x, v, w]);
    D += l;
  }
  if (!D) return null;
  const part = (t) => o.filter(t).reduce((s, x) => s + x[1], 0),
    moy = (t) => {
      let s = 0,
        n = 0;
      for (const x of o)
        if (t(x)) {
          s += x[2] * x[1];
          n += x[1];
        }
      return n ? s / n : 0;
    },
    N = 48,
    b = Array.from({ length: N }, (_, k) => {
      const x = moy((x) => x[0] + x[1] > (D * k) / N && x[0] < (D * (k + 1)) / N),
        v = o[0][4] || 1;
      return x > v * 0.5 ? "f" : x < -v * 0.5 ? "d" : "t";
    });
  let sx = 0,
    sy = 0;
  for (const x of o) {
    sx += Math.sin((x[5] * Math.PI) / 180);
    sy += Math.cos((x[5] * Math.PI) / 180);
  }
  const dir = ((Math.atan2(sx, sy) * 180) / Math.PI + 360) % 360,
    V = o.reduce((s, x) => s + x[4] * x[1], 0) / D;
  return {
    h,
    i0,
    V,
    dir,
    face: part((x) => x[3] > 0.5),
    dos: part((x) => x[3] < -0.5),
    b,
    a: moy((x) => x[0] < D / 2),
    r: moy((x) => x[0] >= D / 2),
    L: D,
  };
}
function blocVent(f, w) {
  const e = $("#vent");
  if (vu !== f || !e) return;
  const velo = estVelo(mv(f));
  if (!w || w.V < (velo ? 10 : 20)) {
    e.innerHTML = w && velo ? "" : "";
    return;
  }
  const bcl = dst(f.g[0], f.g[f.g.length - 1]) < 150,
    inv = bcl && w.r - w.a > w.V * 0.3,
    /* inverser une boucle n'y change rien : on cherche plutôt, parmi les boucles trouvées, celle qui ramène vent de dos */
    mieux =
      inv && found.includes(f)
        ? found
            .map((x) => (x === f ? null : [x, ventParcours(x, w.h, w.i0)]))
            .filter((x) => x && x[1] && x[1].a - x[1].r > w.V * 0.3)
            .sort((a, b) => b[1].a - b[1].r - (a[1].a - a[1].r))[0]
        : null,
    bon = bcl && w.a - w.r > w.V * 0.3,
    c = (t, n, k) => `<span><i class="dot v${k}"></i>${t} ${km(n)} km</span>`;
  e.innerHTML = `<div class="el"><div class="met"><span><svg viewBox="0 0 24 24" width="30" height="30" style="transform:rotate(${Math.round(w.dir + 180)}deg);color:var(--eau)"><path d="M12 21V4M5.500 10.500 12 4l6.500 6.500"/></svg></span><div><b>Vent ${ROSE[Math.round(w.dir / 45) % 8]}, ${Math.round(w.V)} km/h</b><small>${bon ? "De face au début, il vous pousse au retour. C'est le bon sens." : inv ? "Il vous pousse au début, vous l'aurez de face au retour : gardez des forces." : "Sur tout le parcours, à cette heure-là."}</small></div></div><div class="vb" role="img" aria-label="Vent le long du parcours, du départ à l'arrivée">${w.b.map((k) => `<i class="v${k}"></i>`).join("")}</div><div class="lg">${c("De face", w.face, "f")}${c("De côté", Math.max(0, w.L - w.face - w.dos), "t")}${c("De dos", w.dos, "d")}</div>${mieux ? `<button class="btn" id="vmx" style="margin-top:12px;min-height:50px;height:auto;padding:10px 18px">Rentrer vent de dos : ${esc(mieux[0].nom)}</button>` : ""}</div>`;
  const b = $("#vmx");
  if (b) b.onclick = () => voir(mieux[0]);
}
function inverser(f, msg) {
  retourner(f);
  PS.delete(f);
  if (f.id) kv("itis", itis);
  const h = $("#corps").scrollTop;
  fiche();
  effacer();
  trait(f);
  bout(f);
  reperes(f);
  $("#corps").scrollTop = h;
  toast(msg);
}

/* ---- lieux de passage ---- */
const lieuxProches = () => {
  const a = ses.lieu;
  if (!a || !T || !couvre(T.b, a.p, 0)) return [];
  const s = new Set(),
    m = Math.min(6000, dist0() * 380);
  return T.poi
    .filter(
      (p) => ["pano", "nat", "arch", "patr", "pique"].includes(p[0]) && p[9] > 1 && !GEN.test(p[2].trim()) && p[2].length > 4,
    )
    .map((p) => ({ nom: maj1(p[2].trim()), t: p[1], p: [p[3], p[4]], d: dst(a.p, [p[3], p[4]]), w: p[9] }))
    .filter((x) => x.d > 300 && x.d < m && !s.has(x.nom) && s.add(x.nom))
    .sort((x, y) => y.w - x.w || x.d - y.d)
    .slice(0, 5)
    .map((x) => ({ ...x, s: `${maj1(x.t)}, à ${mt(x.d)}` }));
};
/* boulangeries et cafés autour du départ, d'après OpenStreetMap */
async function commerces(k, d, r, li, ok) {
  if (!ses.lieu && !(await situer())) return;
  const a = ses.lieu.p,
    R = Math.round(Math.min(7000, Math.max(1500, dist0() * 350))),
    q = `[out:json][timeout:15];nwr(around:${R},${a[0].toFixed(3)},${a[1].toFixed(3)})[${k === "bakery" ? "shop=bakery" : "amenity=cafe"}];out center 60;`;
  r.onclick = null;
  r.innerHTML = '<p class="mut" style="padding:12px 16px">Recherche…</p>';
  let l = null;
  for (const u of OVERPASS) {
    try {
      l = (await appel(u + "?data=" + encodeURIComponent(q), {}, 14000, 1)).elements;
      break;
    } catch (e) {}
  }
  if (!d.open) return;
  const n0 = k === "bakery" ? "Boulangerie" : "Café";
  l =
    l &&
    l
      .map((e) => ({ nom: (e.tags || {}).name || n0, p: [e.lat ?? e.center.lat, e.lon ?? e.center.lon] }))
      .map((x) => ({ ...x, d: dst(a, x.p) }))
      .filter((x) => x.d > 150)
      .sort((x, y) => x.d - y.d)
      .slice(0, 12);
  if (!l || !l.length) {
    r.innerHTML = `<p style="padding:12px 16px">${l ? "Rien de connu autour du départ." : "OpenStreetMap ne répond pas. Cherchez par nom ou sur la carte."}</p>`;
    return;
  }
  r.innerHTML = l
    .map((x, i) => li(`data-i="${i}"`, k === "bakery" ? IQ.pain : IQ.cafe, x.nom, "À " + mt(x.d) + " du départ"))
    .join("");
  r.onclick = (e) => {
    const b = e.target.closest("[data-i]");
    if (b) ok({ type: "ville", nom: l[b.dataset.i].nom, p: l[b.dataset.i].p });
  };
}
const gTemps = (f) => dur(f.km / PRAT[f.p].v + (f.km * (f.p === "vtc" || f.p === "rou" ? 9 : 14)) / PRAT[f.p].up);
