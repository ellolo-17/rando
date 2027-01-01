/* ---- fil : l'attente, puis les boucles au fur et à mesure ---- */
const loin = (f) => {
    const p = ses.lieu && ses.lieu.type === "gps" ? ses.lieu.p : moi;
    return p ? dst(p, f.g[0]) : 0;
  },
  mv = (f) => f.pp || (f.prat && f.prat[0]) || "pied",
  chiffres = (f) => `${km(f.L)} km · ${Math.round(f.up)} m · ${dur(f.duree)}`;
const phrase = (l) => l.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join(", ");
/* trois mots au plus, tirés des mesures du tracé */
function mots(f) {
  const s = f.surf,
    n = f.note || {},
    o = [];
  if (f.nage > 50) {
    const nb = nages(f).length;
    o.push(nb > 1 ? `${nb} nages, ${mt(f.nage)}` : mt(f.nage) + " à la nage");
    const B = boutsNage(f),
      k = B.filter((x) => x.a && x.a[4] > 1).length;
    if (k) o.push(k === B.length ? "Accès à l'eau connus" : `${k} accès à l'eau connu${k > 1 ? "s" : ""} sur ${B.length}`);
  }
  const bo = f.bois / f.L;
  if (bo > 0.25) o.push(bo > 0.97 ? "Tout en forêt" : `${km(f.bois)} km sur ${km(f.L)} en forêt`);
  if (bo > 0.25 || f.ombre == null);
  else if (f.ombre > 0.7) o.push("Très ombragé");
  else if (f.ombre > 0.42) o.push("Ombragé");
  else if (f.ombre < 0.12) o.push("Peu d'ombre");
  if (f.neuf != null) o.unshift(f.neuf > 0.97 ? "Que des chemins nouveaux" : Math.round(f.neuf * 100) + " % de chemins nouveaux");
  if (seance() === "cote" && mv(f) === "course") {
    const m = montees(f).length;
    if (m) o.splice(0, 0, m + " montée" + (m > 1 ? "s" : ""));
  }
  const ep = st.amb.includes("eau") && f.poi.find((p) => p.c === "eau" && p.off < 90);
  if (ep) o.push("Eau au km " + km(ep.d));
  if (n.pay >= 7) o.push("Belles vues");
  if (n.calm >= 7.5) o.push("Au calme");
  if (n.nat >= 7.5) o.push("En pleine nature");
  if (n.patr >= 5.5) o.push("Patrimoine");
  if ((s[2] + s[3]) / f.L > 0.75) o.push("Surtout des chemins");
  else if (s[1] / f.L > 0.7) o.push("Surtout revêtu");
  if (f.up / f.L < 0.012) o.push("Plutôt plat");
  if (f.bal) o.unshift("Balisé");
  return o.slice(0, 3);
}
const rangee = (f, i) => {
    const q = loin(f);
    if (f.bal)
      return `<button class="li ch84" data-i="${i}">${apercu(f, 84, 70)}<span><b>${esc(f.nom)}</b><small>${chiffres(f)}</small><small><em class="bal">Balisé</em>${esc([f.bal.trou > 200 ? "tracé incomplet" : "", f.bal.d > 300 ? "à " + mt(f.bal.d) : "tout près", f.bois / f.L > 0.25 ? (f.bois / f.L > 0.97 ? "tout en forêt" : mt(f.bois) + " en forêt") : ((x) => x && x[0].toLowerCase() + x.slice(1))(mots(f)[1])].filter(Boolean).slice(0, 2).join(", "))}</small></span>${svg(IC.chev, "chev")}</button>`;
    return `<button class="li ch84" data-i="${i}">${apercu(f, 84, 70)}<span><b>${esc(f.nom)}</b><small>${chiffres(f)}</small><small>${esc((f.neuf != null ? [f.neuf > 0.97 ? "Tout est nouveau" : Math.round(f.neuf * 100) + " % nouveau", q > 300 && q < 6e4 && "À " + mt(q)].filter(Boolean) : f.bois / f.L > 0.25 ? [f.bois / f.L > 0.97 ? "Tout en forêt" : mt(f.bois) + " en forêt", q > 300 && q < 6e4 ? "À " + mt(q) : mots(f)[1]].filter(Boolean) : q > 300 && q < 6e4 ? ["Départ à " + mt(q), ...mots(f).slice(0, 1)] : mots(f).slice(0, 2)).map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join(", "))}</small></span>${svg(IC.chev, "chev")}</button>`;
  },
  grande = (f, i, s) =>
    `<button class="cd gc" data-i="${i}">${apercu(f, 360, 176)}<span class="cx" style="display:block"><span class="sur">${s}</span><b>${esc(f.nom)}</b><p>${chiffres(f)}</p><p class="mots">${esc(phrase(mots(f)))}</p></span></button>`;
function montrer() {
  const e = $("#fil"),
    L = fil && fil.l ? fil.l : [],
    c = fil && fil.cours,
    sq =
      '<div class="li ch84"><span class="att"></span><span><span class="att2" style="display:block;width:70%"></span><span class="att2" style="display:block;width:45%"></span></span></div>';
  if (!fil) {
    e.innerHTML = `<div class="cd vide" style="margin-top:16px"><h2>${st.forme === "aller" ? "Un vrai parcours, d'un point à l'autre" : "Cinq boucles, rien que pour vous"}</h2><p>Trace dessine de vrais parcours au départ d'ici, sur les sentiers et les petites routes.</p></div>${!installee() && iOS && !st.inst ? '<button class="btn b" id="binst">Installer sur l\'écran d\'accueil</button>' : ""}`;
    const b = $("#binst");
    if (b) b.onclick = installer;
    return;
  }
  e.innerHTML = `<div class="ti"><h2>${c ? (L.length ? "Déjà trouvées" : "On cherche…") : fil.type === "gps" ? "Autour de moi" : esc(fil.nom)}</h2>${c ? '<button class="lk" id="fx1">Annuler</button>' : '<button class="lk" id="fmap">Voir la carte</button>'}</div>${c ? `<div class="cd pd"><div class="prog"><i id="fb" style="width:${fil.av}%"></i></div><p class="mut" id="fe" style="margin-top:9px">${esc(fil.et)}</p></div>` : `<p class="mut" style="margin:-8px 0 10px">${PRAT[fil.p].n}${SEA[fil.sea]?.n && fil.sea ? ", " + SEA[fil.sea].n.toLowerCase() : ""}, environ ${fil.tps ? gTemps(fil) : nkm(fil.km) + " km"}${fil.via ? ", par " + esc(fil.via.nom) : ""}${fil.fin ? ", jusqu'à " + esc(fil.fin.nom) : ""}${fil.nage ? `, dont ${dn(fil.nage)} à la nage${fil.nbn ? ` en ${fil.nbn} fois` : ""}` : ""}</p>${fil.eau && L.length && !L.some((f) => f.poi.some((p) => p.c === "eau" && p.off < 90)) ? `<p class="mut" style="margin:-4px 0 10px">Aucun point d'eau potable connu à cette distance : partez avec une gourde.</p>` : ""}${fil.nbn && L.length && L.every((f) => nages(f).length !== fil.nbn) ? `<p class="mut" style="margin:-4px 0 10px">Aucune boucle trouvée avec ${fil.nbn} nage${fil.nbn > 1 ? "s" : ""} ici : voici les plus proches.</p>` : ""}${fil.nage && L.length && L.every((f) => Math.abs(f.nage / fil.nage - 1) > 0.4) ? `<p class="mut" style="margin:-4px 0 10px">Les eaux du coin ne permettent pas d'approcher davantage cette distance de nage.</p>` : ""}`}${L.length ? grande(L[0], 0, c ? "La plus belle pour l'instant" : "À faire en premier") : ""}${blocBois(fil)}${
    L.length > 1 || c
      ? `${fil.bp && !c ? '<div class="ti" style="margin-top:20px"><h2>Près du départ</h2></div>' : ""}<div class="cd">${L.slice(
          1,
        )
          .map((f, i) => rangee(f, i + 1))
          .join("")}${c ? sq.repeat(Math.max(1, (L.length ? 4 : 3) - Math.max(0, L.length - 1))) : ""}</div>`
      : ""
  }${c ? "" : ((x) => x && `<div class="cd">${x}</div>`)(Balises.ligne(fil))}${c ? "" : '<button class="btn b" id="fre">D\'autres idées au même endroit</button>'}`;
  const b = $("#fx1");
  if (b)
    b.onclick = () => {
      jeton++;
      fil = fil.av0 || null;
      found = fil ? fil.l : [];
      montrer();
    };
  const m = $("#fmap");
  if (m)
    m.onclick = () => {
      choix = 0;
      resultats(true);
    };
  const bl = $("#fbal");
  if (bl) bl.onclick = () => Balises.liste(fil);
  const r = $("#fre");
  if (r)
    r.onclick = () => {
      const g = fil;
      ses.lieu =
        g.type === "gps" && ses.lieu && ses.lieu.type === "gps"
          ? ses.lieu
          : { type: g.type === "gps" ? "ville" : g.type, nom: g.nom, p: g.pt };
      st.p = g.p;
      if (g.fin) {
        st.forme = "aller";
        ses.fin = g.fin;
        ses.dfin = g.km;
      } else {
        if (ses.fin && st.forme === "aller") ses.fin = null;
        if (g.p === "course") st.sea = g.sea || "";
        ses.via = g.via || null;
        st.d[cleD()] = g.km;
      }
      if (g.nage) st.nage = g.nage;
      if (g.p === "swim") st.nbn = g.nbn || 0;
      formulaire();
      trouver();
    };
  e.onclick = (v) => {
    const b = v.target.closest("[data-i]"),
      q = v.target.closest("[data-bp]");
    if (b) voir(fil.l[b.dataset.i], "accueil");
    else if (q) {
      const x = fil.bp[q.dataset.bp];
      st.p = fil.p;
      ses.lieu = { type: "ville", nom: x.nom, p: x.p };
      formulaire();
      trouver();
    }
  };
}
const avance = (v, s) => {
  if (!fil || !fil.cours) return;
  fil.av = Math.round(v);
  if (s) fil.et = s;
  const b = $("#fb");
  if (b) {
    b.style.width = fil.av + "%";
    $("#fe").textContent = fil.et;
  }
};
const seg = (k, l, v) =>
  `<div class="seg" role="group" data-s="${k}">${l.map(([a, t]) => `<button data-v="${a}" aria-pressed="${String(a) === String(v)}">${t}</button>`).join("")}</div>`;
function options() {
  const it = (k, t) =>
      `<div class="rg"><span id="l${k}">${t}</span><button class="int" role="switch" data-i="${k}" aria-checked="${st[k]}" aria-labelledby="l${k}"></button></div>`,
    d = fenetre(
      "Envies",
      `<div class="puces" style="margin-bottom:14px" role="group" aria-label="Envies">${AMB.map(([k, t]) => `<button class="puce" data-a="${k}" aria-pressed="${st.amb.includes(k)}">${t}</button>`).join("")}</div><div class="cd" style="padding:2px 16px"><div class="rgl"><span>Départ</span>${seg(
        "pres",
        [
          ["proche", "À proximité"],
          ["ici", "Exactement ici"],
        ],
        st.pres,
      )}</div><div class="rgl"><span>Relief</span>${seg(
        "relief",
        [
          ["", "Peu importe"],
          ["plat", "Plutôt plat"],
          ["mod", "Modéré"],
        ],
        st.relief,
      )}</div></div>
<div class="cd" style="padding:2px 16px">${it("routes", "Éviter les routes passantes")}${it("bitume", "Éviter le bitume")}${it("pente", "Éviter les fortes pentes")}</div><div class="cd" style="padding:2px 16px"><div class="rgl"><span>Sortir de la commune de départ</span>${seg(
        "hors",
        [
          ["non", "Oui"],
          ["evite", "Peu"],
          ["interdit", "Non"],
        ],
        st.hors,
      )}</div><div class="rgl"><span>Zone chargée autour du départ</span>${seg(
        "zone",
        [
          [0, "Auto"],
          [10, "10 km"],
          [20, "20 km"],
          [30, "30 km"],
        ],
        st.zone,
      )}</div></div>${st.p === "swim" ? "" : `<div class="cd" style="padding:2px 16px"><div class="rg"><span>Mon allure<small class="mut" id="alo" style="display:block"></small></span><span class="pm"><button id="al-" aria-label="Plus lent">−</button><b id="alv"></b><button id="al+" aria-label="Plus vite">+</button></span></div></div>`}<button class="btn o" data-f>Valider</button>`,
    ),
    va = () => {
      const v = PRAT[st.p].v,
        s = Math.round(3600 / v);
      d.querySelector("#alv").textContent =
        estVelo(st.p) || st.p === "pied" ? fr(v, 1) + " km/h" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /km`;
      d.querySelector("#alo").textContent = (st.al || {})[st.p]
        ? "Réglée par vous"
        : PRAT[st.p].mes
          ? "D'après vos sorties"
          : "Allure moyenne";
    },
    bouge = (q) => {
      const v = PRAT[st.p].v,
        n = st.p === "course" ? 3600 / (Math.round((3600 / v - q * 10) / 5) * 5) : v + q * (st.p === "pied" ? 0.2 : 1);
      if (n < 2.5 || n > 45) return;
      st.al = { ...st.al, [st.p]: n };
      appliquerAllures();
      garder();
      va();
    };
  if (st.p !== "swim") {
    va();
    d.querySelector("#al-").onclick = () => bouge(-1);
    d.querySelector("#al\\+").onclick = () => bouge(1);
  }
  d.querySelectorAll("[data-a]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.a,
        i = st.amb.indexOf(k);
      if (k === "neuf" && i < 0 && !sorties.length) return toast("Importez d'abord vos sorties : Mes traces, puis Sorties.");
      i < 0 ? st.amb.push(k) : st.amb.splice(i, 1);
      b.setAttribute("aria-pressed", i < 0);
      garder();
    }),
  );
  d.querySelectorAll("[data-s]").forEach((s) =>
    s.addEventListener("click", (e) => {
      const v = e.target.dataset.v;
      if (v == null) return;
      st[s.dataset.s] = s.dataset.s === "zone" ? +v : v;
      [...s.children].forEach((b) => b.setAttribute("aria-pressed", b === e.target));
      garder();
    }),
  );
  d.querySelectorAll("[data-i]").forEach((b) =>
    b.addEventListener("click", () => {
      const v = (st[b.dataset.i] = !st[b.dataset.i]);
      b.setAttribute("aria-checked", v);
      garder();
    }),
  );
  d.onclose = () => {
    d.onclose = null;
    if (document.body.dataset.v === "accueil") formulaire();
  };
}

/* ---- chargement du terrain ---- */
const ET = [
  "Les chemins et les routes",
  "Les bois, l'eau et le relief",
  "Les lieux à voir et les points d'eau",
  "Les sentiers et leurs revêtements",
  "Assemblage du réseau",
  "Paysages, nature et calme",
];
function attente(t) {
  document.body.classList.add("charge");
  $("#chn").textContent = t;
  $("#chb").style.width = "4%";
  $("#che").textContent = "";
  $("#chx").textContent = "Annuler";
  $("#chx").onclick = () => {
    jeton++;
    finAttente();
  };
}
const finAttente = () => document.body.classList.remove("charge");
const besoin = () => (avecVia() && ses.lieu ? Math.max(besoin0(), dst(ses.lieu.p, ses.via.p) / 1000 + 1) : besoin0()),
  besoin0 = () =>
    avecFin() ? Math.max(direct() / 2 + 1.2, dist0() / 2 + 0.6) : st.forme === "boucle" ? dist0() * 0.3 + 1 : dist0() * 0.75,
  couvre = (b, p, r) => {
    const m = r / 111.32,
      o = m / Math.cos((p[0] * Math.PI) / 180);
    return b && p[0] - m >= b[0] && p[0] + m <= b[2] && p[1] - o >= b[1] && p[1] + o <= b[3];
  };
async function terrain(l, n, besoin_) {
  const need = Math.min(besoin_, 26);
  const nag = st.p === "swim";
  if (T && couvre(T.b, l.p, need) && (!nag || (T.nage >= 0 && T.acc)) && (!st.amb.includes("bois") || T.bo != null)) return true;
  for (const t of terrs)
    if (couvre(t.b, l.p, need) && (!nag || t.km <= 13)) {
      const D = await kv("t:" + t.id);
      if (n !== jeton) return false;
      if (D && D.v === VERSION_DONNEES && (!nag || D.acc) && (!st.amb.includes("bois") || D.bo != null)) {
        ouvrir(D);
        return true;
      }
    }
  let r = Math.min(30, nag ? Math.min(13, Math.max(10, need * 1.05)) : Math.max(st.zone || PRAT[st.p].r, need * 1.05)),
    D;
  for (let k = 0; ; k++)
    try {
      const z = {
        id: l.p.map((v) => v.toFixed(3)).join("_") + "r" + r.toFixed(0),
        nom: l.nom,
        c: l.p,
        b: bboxAutour(l.p, r),
        km: Math.round(r),
      };
      D = await construireTerritoire(z, (i, _, f = 0) => {
        if (n !== jeton) return;
        $("#chb").style.width = 4 + (i + f) * 15 + "%";
        $("#che").textContent = ET[i];
        avance(4 + (i + f) * 11, ET[i]);
      });
      break;
    } catch (e) {
      if (e.code === "trop" && k < 3) {
        r *= Math.sqrt(MAXTR / e.tot) * 0.94;
        continue;
      }
      throw e;
    }
  if (n !== jeton) return false;
  D.lnom = l.nom;
  terrs = terrs.filter((x) => x.id !== D.id);
  terrs.unshift({ id: D.id, nom: D.nom, lnom: l.nom, c: D.c, b: D.b, km: D.km });
  for (const x of terrs.splice(6)) kv("t:" + x.id, null);
  await kv("t:" + D.id, D);
  kv("terrs", terrs);
  ouvrir(D);
  if (D.manque.includes("osm"))
    toast("OpenStreetMap ne répond pas : points d'eau et revêtements incomplets.", "Réessayer", () => {
      T = null;
      terrs = terrs.filter((x) => x.id !== D.id);
      if (document.body.dataset.v === "dessin") dessiner();
      else trouver();
    });
  return true;
}
function ouvrir(D) {
  T = D;
  ouvrirReseau(D);
  cur = null;
  hist = [];
  L_.zone.clearLayers();
  const b = D.b;
  L.polygon(
    [
      [
        [-85, -180],
        [-85, 180],
        [85, 180],
        [85, -180],
      ],
      [
        [b[0], b[1]],
        [b[0], b[3]],
        [b[2], b[3]],
        [b[2], b[1]],
      ],
    ],
    { color: "#8e8e98", weight: 1.5, opacity: 0.8, fillColor: "#8e8e98", fillOpacity: 0.16, interactive: false },
  ).addTo(L_.zone);
}
const erreurT = (e) =>
  e.code === "vide"
    ? "Aucun chemin trouvé ici. Trace couvre la France."
    : navigator.onLine === false
      ? "Pas de réseau. Il en faut pour charger une nouvelle zone."
      : "Le chargement n'a pas abouti : un service de cartes ne répond pas.";

/* ---- recherche ---- */
const cercle = (p, r) => [
  Array.from({ length: 32 }, (_, i) => {
    const a = (i * Math.PI) / 16;
    return [p[0] + (r / 111.32) * Math.sin(a), p[1] + (r / 111.32 / Math.cos((p[0] * Math.PI) / 180)) * Math.cos(a)];
  }),
];
const reglEv = () => ({
    prive: "interdit",
    strict: "evite",
    n2000: "non",
    bourg: "non",
    routes: st.routes ? "evite" : "non",
    bitume: st.bitume && st.p !== "rou" ? "evite" : "non",
    pente: st.pente ? "evite" : "non",
  }),
  poids = () =>
    st.amb.some((k) => k in BASE)
      ? Object.fromEntries(
          Object.keys(BASE).map((k) => [k, st.amb.includes(k) || (k === "eco" && st.amb.includes("nat")) ? 4 : 0.6]),
        )
      : { ...BASE };
let PS = new Map();
const commun = (a, b) => {
  let i = 0;
  for (const e of a.ids) if (b.ids.has(e)) i += G.len[e];
  return i / Math.min(a.A.L, b.A.L);
};
async function trouver() {
  if (!ses.lieu || (ses.lieu.type === "gps" && Date.now() - ses.lieu.t > 18e4)) {
    const ok = await situer(!!ses.lieu);
    if (!ok && !ses.lieu) return;
  }
  const l = ses.lieu,
    n = ++jeton,
    d = dist0(),
    av0 = fil && !fil.cours ? fil : fil && fil.av0;
  fil = {
    cours: 1,
    eau: st.amb.includes("eau"),
    bois: st.amb.includes("bois"),
    nage: st.p === "swim" ? nage0(d) : 0,
    nbn: st.p === "swim" && st.forme === "boucle" ? st.nbn || 0 : 0,
    av: 2,
    et: "C'est parti",
    l: [],
    p: st.p,
    km: d,
    type: l.type,
    nom: l.nom,
    pt: l.p,
    fin: avecFin() ? ses.fin : null,
    via: avecVia() ? ses.via : null,
    sea: seance(),
    tps: auTemps(),
    av0,
  };
  const fin = fil.fin,
    via = fil.via,
    sea = fil.sea;
  found = [];
  Balises.charger(st.p, l.p);
  PS = new Map();
  montrer();
  $("#fil").scrollIntoView({ behavior: "smooth", block: "start" });
  const rate = () => {
    fil = av0 || null;
    found = fil ? fil.l : [];
    montrer();
  };
  try {
    if (!(await terrain(fin ? { ...l, p: [(l.p[0] + fin.p[0]) / 2, (l.p[1] + fin.p[1]) / 2] } : l, n, besoin()))) return;
    if (fin && !(couvre(T.b, l.p, 0) && couvre(T.b, fin.p, 0))) {
      rate();
      toast("Trop de chemins entre ces deux points : choisissez une arrivée plus proche.");
      return;
    }
  } catch (e) {
    if (n !== jeton) return;
    console.warn(e);
    rate();
    toast(erreurT(e), e.code ? null : "Réessayer", trouver);
    return;
  }
  avance(72, "Des centaines d'essais, on garde les plus belles");
  await pause();
  const p = st.p,
    ajoute = (x) => {
      const f = figer(x.P, p, x.A);
      PS.set(f, x.P);
      f.cle = x;
      if (o.neuf) f.neuf = partNeuve(x.P);
      return f;
    };
  const up = sea ? 0 : st.relief === "plat" ? Math.max(60, d * 10) : st.relief === "mod" ? Math.max(120, d * 28) : 0,
    o = {
      prat: [p],
      forme: st.forme,
      cible: d,
      nage: p === "swim" ? nage0(d) : 0,
      nbn: fil.nbn,
      km: fin ? [d * 0.85, d * 1.2] : [d * 0.9, d * 1.1],
      up,
      diff: null,
      via: via ? via.p : null,
      eau: st.amb.includes("eau"),
      neuf: st.amb.includes("neuf") && sorties.length ? dejaFaits() : null,
      pente: sea === "cote" ? 1 : 0,
      temps: fil.tps ? d / PRAT[p].v + (d * (p === "vtc" || p === "rou" ? 9 : 14)) / PRAT[p].up : 0,
      bois: st.amb.includes("bois"),
      w: poids(),
      ev: reglEv(),
      hors: st.hors,
      start: st.pres === "ici" ? l.p : null,
      end: fin ? fin.p : null,
      zone:
        st.pres === "ici"
          ? null
          : cercle(
              l.p,
              fin
                ? Math.min(1, Math.max(0.4, direct() / 5))
                : via
                  ? 0.9
                  : Math.min(6, Math.max(st.amb.includes("bois") ? 4 : 2.5, d / 3)),
            ),
      centre: l.p,
      nb: 5,
      budget: 6500,
      seed: Date.now() % 1e6,
      partiel: (R) => {
        if (n !== jeton) return;
        let neuf = 0;
        for (const x of R)
          if (found.length < 4 && !found.some((f) => f.cle === x || commun(f.cle, x) > 0.55)) {
            found.push(ajoute(x));
            neuf = 1;
          }
        if (neuf) {
          fil.l = found;
          if (document.body.dataset.v === "accueil") montrer();
        }
      },
    };
  let r;
  const go_ = () =>
    chercher(
      o,
      (f) => {
        if (n === jeton) avance(72 + f * 28);
      },
      () => n !== jeton,
    );
  try {
    r = await go_();
    /* les chemins sont plus longs que prévu : on repart de la vraie distance */ if (
      fin &&
      !r.res.length &&
      r.diag &&
      r.diag.min > o.km[1] * 1000 &&
      r.diag.min / 950 <= PRAT[p].mx &&
      n === jeton
    ) {
      const v = Math.ceil(r.diag.min / 950);
      o.cible = v;
      o.km = [v * 0.85, v * 1.2];
      fil.km = v;
      ses.dfin = v;
      r = await go_();
    }
  } catch (e) {
    console.error(e);
    r = { res: [], diag: { t: "La recherche s'est interrompue." } };
  }
  if (n !== jeton) return;
  const vus = found;
  found = [];
  for (const x of r.res) {
    const f = vus.find((f) => f.cle === x);
    if (f && !found.some((g) => g.nom === f.nom)) found.push(f);
    else found.push(ajoute(x));
  }
  const inv = found.length;
  if (PRAT[p] && p !== "swim") {
    avance(99, "On ajoute les parcours balisés du coin");
    const B = await Balises.pour(fil, up, new Set(((av0 && av0.l) || []).filter((f) => f.bal).map((f) => f.bal.k))).catch(
      () => [],
    );
    if (n !== jeton) return;
    const e = Balises.charger(p, l.p);
    fil.nbal = Balises.compte(e);
    e.osm.then(() => {
      if (fil && fil.pt === l.p && fil.p === p && !fil.cours && Balises.compte(e) !== fil.nbal) {
        fil.nbal = Balises.compte(e);
        const s = $("#fbal small");
        if (s) s.textContent = `${fil.nbal} à moins de ${Balises.RAY[p]} km`;
      }
    });
    if (B.length) found = Balises.meler(found, B);
  }
  if (found.length) {
    for (const f of vus.concat(found)) delete f.cle;
    const nv = {};
    for (const f of found) {
      const m = /^(.*), variante \d+$/.exec(f.nom);
      if (m) {
        let k = nv[m[1]] || (found.some((g) => g.nom === m[1]) ? 1 : 0);
        nv[m[1]] = ++k;
        f.nom = k > 1 ? m[1] + ", variante " + k : m[1];
      }
    }
    fil = { ...fil, cours: 0, av0: null, l: found };
    const g = { ...fil, l: found, v: VERSION_DONNEES };
    kv("fil", g);
    if (p === "swim") etatEau(found[0]).catch(() => {});
    else if (o.bois && !fin) proposerBois(fil);
    if (document.body.dataset.v === "accueil") montrer();
    return;
  }
  rate();
  const g = r.diag || { t: "Aucun tracé trouvé ici." },
    act = {
      up: () => (st.relief = ""),
      hors: () => (st.hors = "evite"),
      ev: () => {},
      zone: () => (st.pres = "proche"),
      km: () => poserD(Math.max(2, Math.min(PRAT[st.p].mx, Math.round((g.v[0] + g.v[1]) / 2)))),
    }[g.k],
    w = fenetre(
      "Rien trouvé cette fois",
      `<p style="margin-bottom:16px">${esc(g.t)}</p>${g.bains ? `<div class="cd" style="padding:2px 16px">${g.bains.map((b, i) => `<button class="li" data-b="${i}">${epingle("bain")}<span>${esc(b.n)}<small>À ${mt(b.d)}</small></span>${svg(IC.chev, "chev")}</button>`).join("")}</div>` : ""}${act ? `<button class="btn o" id="da">${g.k === "up" ? "Accepter plus de relief" : g.k === "km" ? "Adapter la distance" : g.k === "hors" ? "Autoriser à sortir un peu" : "Partir d'à côté"}</button>` : ""}<button class="btn" data-f>Modifier la recherche</button>`,
    );
  w.querySelectorAll("[data-b]").forEach(
    (e) =>
      (e.onclick = () => {
        const q = g.bains[e.dataset.b];
        ses.lieu = { type: "ville", nom: q.n, p: q.p };
        w.close();
        formulaire();
        trouver();
      }),
  );
  const b = w.querySelector("#da");
  if (b)
    b.onclick = () => {
      act();
      garder();
      w.close();
      formulaire();
      trouver();
    };
}
const carteIti = (f) =>
  `<div class="cx"><b>${esc(f.nom)}</b><p>${chiffres(f)}</p><p class="mots">${esc(phrase(mots(f)))}</p></div>`;
/* les mêmes boucles, sur une seule carte */
function resultats(neuf) {
  vue("resultats");
  vu = null;
  document.body.dataset.p = fil.p;
  const c = $("#carrou");
  $("#pilt").textContent = fil.type === "gps" ? "Autour de moi" : fil.nom;
  $("#pils").textContent = `${PRAT[fil.p].n}, environ ${nkm(fil.km)} km`;
  if (neuf) {
    c.innerHTML = found.map((f, i) => `<button class="ct" data-i="${i}">${carteIti(f)}</button>`).join("");
    c.scrollLeft = 0;
    c.onclick = (e) => {
      const b = e.target.closest(".ct");
      if (b) voir(found[b.dataset.i], "resultats");
    };
    c.onscroll = () => {
      clearTimeout(c.t);
      c.t = setTimeout(() => {
        if (document.body.dataset.v !== "resultats") return;
        const m = c.getBoundingClientRect(),
          x = [...c.children].findIndex((b) => {
            const r = b.getBoundingClientRect();
            return r.left < m.left + m.width / 2 && r.right > m.left + m.width / 2;
          });
        if (x >= 0 && x !== choix) {
          choix = x;
          peindre();
        }
      }, 90);
    };
  } else
    requestAnimationFrame(() => c.children[choix] && c.children[choix].scrollIntoView({ inline: "center", block: "nearest" }));
  peindre();
}
function peindre() {
  effacer();
  found.forEach((f, i) => {
    if (i === choix) return;
    ligne(f.g, { color: "#fff", weight: 6, opacity: 0.7 });
    L.polyline(
      f.g.map((p) => [p[0], p[1]]),
      { color: "#6b6b78", weight: 3.5, opacity: 0.8 },
    ).addTo(L_.trace);
  });
  const f = found[choix];
  trait(f);
  bout(f);
  cadrer(f);
}
