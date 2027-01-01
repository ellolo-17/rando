/* ---- position ---- */
const gpsUne = (o) => new Promise((r, x) => navigator.geolocation.getCurrentPosition((p) => r(p.coords), x, o));
async function position() {
  if (!navigator.geolocation) throw { code: 2 };
  try {
    return await gpsUne({ enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  } catch (e) {
    if (e.code === 1) throw e;
    return gpsUne({ enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
  }
}
const installee = () => navigator.standalone || matchMedia("(display-mode:standalone)").matches,
  iOS = /iPhone|iPad/.test(navigator.userAgent);
function aideGps(e) {
  if (e.code !== 1) {
    toast("Position introuvable. Essayez à ciel ouvert, ou choisissez une ville.", "Choisir", choisirLieu);
    return;
  }
  const d = fenetre(
    "Position bloquée",
    `<p>${iOS ? "L'iPhone refuse de donner votre position à cette page. Vérifiez ces réglages dans l'ordre :" : "Le navigateur refuse de donner votre position. Autorisez-la dans les réglages du site, puis réessayez."}</p>${iOS ? `<div class="cd pd" style="margin-top:14px"><ol style="margin:0"><li><b>Réglages</b>, Confidentialité et sécurité, <b>Service de localisation</b> : activé.</li><li>Dans cette même liste, <b>Sites web Safari</b> : « Lorsque l'app est active », avec Position exacte.</li><li><b>Réglages</b>, Apps, Safari, <b>Position</b> : « Demander » ou « Autoriser ».</li></ol></div><p class="mut" style="margin-bottom:14px">Si vous avez ouvert le lien depuis une autre appli, comme Claude, ouvrez-le directement dans Safari.</p>` : ""}<button class="btn o" id="gr">Réessayer</button><button class="btn" id="gv">Choisir une ville</button>`,
  );
  d.querySelector("#gr").onclick = () => {
    d.close();
    situer();
  };
  d.querySelector("#gv").onclick = choisirLieu;
}
async function situer(muet) {
  ses.cherche = 1;
  formulaire();
  try {
    const c = await position(),
      p = [c.latitude, c.longitude];
    moi = p;
    let nom = "Ma position";
    const l = await geo(`communes?lat=${p[0]}&lon=${p[1]}&fields=nom,code`).catch(() => []);
    if (l[0]) nom = l[0].nom;
    ses.lieu = { type: "gps", nom, p, t: Date.now() };
    ses.cherche = 0;
    formulaire();
    return true;
  } catch (e) {
    ses.cherche = 0;
    formulaire();
    if (!muet) aideGps(e);
    return false;
  }
}
function pointMoi(c) {
  L_.moi.clearLayers();
  if (c.accuracy > 30)
    L.circle([c.latitude, c.longitude], {
      radius: c.accuracy,
      stroke: false,
      fillColor: "#1673e6",
      fillOpacity: 0.13,
      interactive: false,
    }).addTo(L_.moi);
  L.marker([c.latitude, c.longitude], {
    icon: L.divIcon({ className: "", html: '<div class="moi"></div>', iconSize: [22, 22] }),
    interactive: false,
    zIndexOffset: 2000,
  }).addTo(L_.moi);
}
const poserLieu = (v, fin) => {
  if (fin === "via") {
    ses.via = v;
    if (!ses.lieu) situer();
  } else if (fin) {
    ses.fin = v;
    ses.dfin = 0;
  } else ses.lieu = v;
  formulaire();
  if (fin && fin !== "via" && !ses.lieu) situer();
};
/* villes d'abord, puis adresses et lieux précis (géocodage IGN), les plus proches en tête */
async function chercherLieu(v) {
  const e = encodeURIComponent(v),
    a = ses.lieu ? ses.lieu.p : moi,
    [C, A] = await Promise.allSettled([
      geo(
        `communes?${/^\d{5}$/.test(v) ? "codePostal" : "nom"}=${e}&fields=nom,code,centre,departement&boost=population&limit=20`,
      ),
      v.length < 3
        ? []
        : appel(
            `https://data.geopf.fr/geocodage/search?q=${e}&index=address,poi&autocomplete=1&limit=8${a ? `&lat=${a[0].toFixed(2)}&lon=${a[1].toFixed(2)}` : ""}`,
            {},
            9000,
            1,
          ),
    ]);
  if (C.status === "rejected" && A.status === "rejected") throw C.reason;
  const un = (x) => (Array.isArray(x) ? x[0] : x),
    l = (C.value || [])
      .map((x) => ({
        nom: x.nom,
        s: x.departement ? x.departement.nom + " (" + x.departement.code + ")" : "",
        p: [x.centre.coordinates[1], x.centre.coordinates[0]],
      }))
      .map((x, i) => ({ ...x, i, pr: a && dst(x.p, a) < 6e4 ? 0 : 1 }))
      .sort((x, y) => x.pr - y.pr || x.i - y.i)
      .slice(0, 4);
  for (const f of (A.value && A.value.features) || []) {
    const q = f.properties,
      n = q.toponym || (q.name && un(q.name)) || q.label,
      k = un(q.category) || "";
    if (!n || q.type === "municipality" || /commune|canton|arrondissement|département|région/i.test(k)) continue;
    const o = {
      nom: n,
      s: [k && maj1(k), un(q.city)].filter(Boolean).join(", "),
      p: [f.geometry.coordinates[1], f.geometry.coordinates[0]],
    };
    if (!l.some((x) => x.nom === o.nom && dst(x.p, o.p) < 600)) l.push(o);
  }
  return l.slice(0, 9);
}
function choisirLieu(fin) {
  fin = fin === true || fin === "via" ? fin : false;
  const via = fin === "via",
    d = fenetre(
      via ? "Passer par" : fin ? "Arriver à" : "Partir de",
      `<input class="champ" id="tq" type="search" placeholder="Ville, adresse ou lieu" aria-label="Ville, adresse ou lieu" autocomplete="off" enterkeyhint="search"><div class="cd pd" style="margin-top:12px;padding:4px 0" id="tres"></div>`,
    ),
    q = d.querySelector("#tq"),
    r = d.querySelector("#tres"),
    li = (at, ic, t, s) =>
      `<button class="li" ${at}><span class="mut">${svg(ic)}</span><span><b style="font-weight:500">${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ""}</span></button>`;
  const beaux = via ? lieuxProches() : [],
    base = () => {
      const l = fin ? [] : [...new Map(terrs.map((t) => [t.lnom || t.nom, t])).values()].slice(0, 4);
      r.innerHTML =
        (fin ? "" : li("data-g", IC.gps, "Autour de moi")) +
        li("data-m", IC.carte, "Choisir sur la carte") +
        (via
          ? (ses.via ? li("data-x", IC.x, "Ne plus imposer de lieu") : "") +
            li("data-c=bakery", IQ.pain, "Une boulangerie") +
            li("data-c=cafe", IQ.cafe, "Un café") +
            beaux.map((x, i) => li(`data-i="${i}"`, IC.ville, x.nom, x.s)).join("")
          : fin && ses.fin
            ? li("data-x", IC.x, "Laisser Trace choisir l'arrivée")
            : "") +
        l.map((t, i) => li(`data-r="${i}"`, IC.ville, t.lnom || t.nom, "Déjà sur ce téléphone")).join("");
      r.onclick = (e) => {
        const g = (k) => e.target.closest(`[data-${k}]`);
        if (g("g")) {
          d.close();
          situer();
        } else if (g("m")) {
          d.close();
          viser(fin);
        } else if (g("x")) {
          d.close();
          if (via) ses.via = null;
          else ses.fin = null;
          formulaire();
        } else if (g("c"))
          commerces(g("c").dataset.c, d, r, li, (x) => {
            d.close();
            poserLieu(x, fin);
          });
        else if (g("i")) {
          const x = beaux[g("i").dataset.i];
          d.close();
          poserLieu({ type: "ville", nom: x.nom, p: x.p }, fin);
        } else if (g("r")) {
          const t = l[g("r").dataset.r];
          d.close();
          poserLieu({ type: "ville", nom: t.lnom || t.nom, p: t.c });
        }
      };
    };
  base();
  let n = 0;
  q.oninput = () => {
    const v = q.value.trim(),
      k = ++n;
    clearTimeout(q.t);
    if (v.length < 2) return base();
    r.onclick = null;
    r.innerHTML = '<p class="mut" style="padding:12px 16px">Recherche…</p>';
    q.t = setTimeout(async () => {
      let l;
      try {
        l = await chercherLieu(v);
      } catch (x) {
        if (k === n) r.innerHTML = '<p style="padding:12px 16px">Recherche impossible sans réseau.</p>';
        return;
      }
      if (k !== n) return;
      r.innerHTML = l.length
        ? l.map((x, i) => li(`data-i="${i}"`, IC.ville, x.nom, x.s)).join("")
        : `<p style="padding:12px 16px">Aucun lieu trouvé pour « ${esc(v)} ».</p>`;
      r.onclick = (e) => {
        const b = e.target.closest("[data-i]");
        if (!b) return;
        const x = l[b.dataset.i];
        d.close();
        poserLieu({ type: "ville", nom: x.nom, p: x.p }, fin);
      };
    }, 260);
  };
  if (!iOS) q.focus();
}
/* choisir un point : la carte bouge sous un repère fixe */
function viser(fin) {
  vu = null;
  effacer();
  vue("viser");
  const a = (fin === "via" ? ses.via : fin && ses.fin) || ses.lieu;
  if (ses.lieu)
    L.marker(ses.lieu.p, {
      icon: L.divIcon({ className: "", html: '<div class="wm d"></div>', iconSize: [20, 20] }),
      interactive: false,
    }).addTo(L_.pts);
  map.setView(a ? a.p : [46.6, 2.4], a ? 14 : 6, { animate: false });
  $("#vit").textContent =
    fin === "via"
      ? "Placez le passage sous le repère"
      : fin
        ? "Placez l'arrivée sous le repère"
        : "Placez le départ sous le repère";
  $("#vio").textContent = fin === "via" ? "Passer ici" : fin ? "Arriver ici" : "Partir d'ici";
  const sortir = () => {
    effacer();
    vue("accueil");
    formulaire();
    montrer();
  };
  $("#vix").onclick = sortir;
  $("#vio").onclick = async () => {
    const c = map.getCenter(),
      p = [c.lat, c.lng],
      b = $("#vio");
    b.disabled = true;
    const l = await geo(`communes?lat=${p[0].toFixed(5)}&lon=${p[1].toFixed(5)}&fields=nom`).catch(() => []);
    b.disabled = false;
    if (document.body.dataset.v !== "viser") return;
    sortir();
    poserLieu({ type: "ville", nom: l[0] ? "Point choisi à " + l[0].nom : "Point choisi", p }, fin);
  };
}

/* ---- page d'accueil ---- */
function activites() {
  $("#bact").innerHTML = barre(st.p);
  Affiche.activite(st.p);
}
function bienvenue() {
  vu = null;
  effacer();
  const h = new Date().getHours();
  $("#bjour").textContent = (h < 5 || h > 17 ? "Bonsoir. " : "Bonjour. ") + "On sort ?";
  activites();
  vue("bienvenue");
}

/* ---- accueil ---- */
const avecFin = () => st.forme === "aller" && !!ses.fin,
  direct = () => (avecFin() && ses.lieu ? dst(ses.lieu.p, ses.fin.p) / 1000 : 0);
/* avec une arrivée choisie, la distance part du trajet direct et reste propre à cette recherche */
const dist0 = () => {
    const P = PRAT[st.p];
    if (!avecFin()) return st.d[cleD()] || SEA[seance()]?.d || P.d;
    const m = direct();
    return Math.min(P.mx, Math.max(ses.dfin || Math.ceil(m * 1.3), Math.ceil(m * 1.1), 1));
  },
  poserD = (v) => {
    if (avecFin()) ses.dfin = v;
    else st.d[cleD()] = v;
  };
/* en course : tous les parcours, ou des boucles choisies pour leurs montées */
const SEA = { "": { n: "Tous parcours" }, cote: { n: "En côtes", d: 9 } },
  seance = () => (st.p === "course" && SEA[st.sea] ? st.sea : ""),
  cleD = () => st.p + (seance() ? ":" + seance() : ""),
  avecVia = () => !avecFin() && !!ses.via,
  auTemps = () => !!st.tps && !avecFin() && st.p !== "swim",
  nkm = (v) => fr(v, Math.abs(v - Math.round(v)) > 0.04 ? 1 : 0);
/* nage souhaitée, en mètres : 15 % du parcours tant qu'on n'a rien choisi */
const nageMax = (d) => Math.max(500, Math.round(d * 5) * 100),
  nage0 = (d = dist0()) => Math.min(nageMax(d), st.nage || Math.max(200, Math.round(d * 1.5) * 100)),
  dn = (m) => (m < 1000 ? m + " m" : fr(m / 1000) + " km");
const resume = () =>
  [
    ...AMB.filter((a) => st.amb.includes(a[0])).map((a) => a[1]),
    st.pres === "ici" && "Départ ici",
    st.relief && { plat: "Plutôt plat", mod: "Relief modéré" }[st.relief],
    st.bitume && "Peu de bitume",
    st.pente && "Pentes douces",
    { evite: "Peu hors commune", interdit: "Dans la commune" }[st.hors],
  ]
    .filter(Boolean)
    .join(", ") || "Toutes";
function formulaire() {
  const P = PRAT[st.p],
    d = Math.min(P.mx, dist0()),
    dk = direct(),
    far = dk * 1.1 > P.mx || dk > (st.p === "swim" ? 20 : 48),
    mn = avecFin()
      ? Math.min(P.mx - 1, Math.max(1, Math.ceil(dk * 1.1)))
      : st.p === "pied" || st.p === "course"
        ? 2
        : st.p === "swim"
          ? 4
          : 5,
    l = ses.lieu,
    h = (v) =>
      st.p === "swim"
        ? (v - nage0(v) / 1000) / P.v + nage0(v) / 1000 / NAGE + (v * 25) / P.up
        : v / P.v + (v * (st.p === "vtc" || st.p === "rou" ? 9 : 14)) / P.up;
  ((T_ = auTemps()),
    (kmDe = (m) => Math.round((m / 60 / h(1)) * 10) / 10),
    (gros = (d) => (T_ ? gd(h(d)) : `${nkm(d)} <small>km</small>`)),
    (petit = (d) => (T_ ? `environ ${nkm(d)} km` : `environ ${dur(h(d))}`)),
    (gd = (x) => {
      const m = Math.round(x * 12) * 5;
      return m < 60 ? m + " <small>min</small>" : Math.floor(m / 60) + " <small>h</small> " + String(m % 60).padStart(2, "0");
    }));
  document.body.dataset.p = st.p;
  $("#jour").textContent = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  $("#form").innerHTML =
    `<button class="se" id="blieu">${svg(l && l.type === "ville" ? IC.ville : IC.gps)}<b>${ses.cherche ? "On vous localise…" : l ? esc(l.nom) : "Autour de moi"}</b>${svg(IC.chev, "chev")}</button>${st.forme === "aller" ? `<button class="se" id="bfin" style="margin-top:8px">${svg(IC.drap)}<b>${ses.fin ? esc(ses.fin.nom) : "Choisir l'arrivée"}</b>${svg(IC.chev, "chev")}</button>` : ""}
<div class="pil" role="group" aria-label="Activité">${barre(st.p)}</div>
<div id="fseg">${seg(
      "forme",
      [
        ["boucle", "Boucle"],
        ["aller", "Aller simple"],
      ],
      st.forme,
    )}</div>
<div class="cd"><div class="pd"><div class="dist"><b id="dv">${gros(d)}</b>${st.p === "swim" || avecFin() ? `<span class="mut" id="dh">${petit(d)}</span>` : `<button class="mut bas" id="dh" aria-label="Choisir ${T_ ? "une distance" : "une durée"} à la place">${petit(d)}</button>`}</div>${T_ ? `<input type="range" id="dr" aria-label="Durée en minutes" min="${Math.max(20, Math.ceil(h(mn) * 12) * 5)}" max="${Math.floor(h(P.mx) * 12) * 5}" step="5" value="${Math.round(h(d) * 12) * 5}">` : `<input type="range" id="dr" aria-label="Distance en kilomètres" min="${mn}" max="${P.mx}" step="1" value="${d}">`}${st.p === "swim" ? `<div class="dist" style="margin-top:14px"><b style="font-size:1.500rem" id="nv">${dn(nage0(d))}</b><span class="mut">à la nage</span></div><input type="range" id="nr" class="eau" aria-label="Distance à la nage, en mètres" min="200" max="${nageMax(d)}" step="100" value="${nage0(d)}">${st.forme === "boucle" ? `<p class="mut" style="margin:14px 0 7px" id="nsl">Nombre de nages</p><div class="seg" id="nseg" role="group" aria-label="Nombre de nages">${[0, 1, 2, 3, 4, 5].map((n) => `<button data-v="${n}" aria-pressed="${n === (st.nbn || 0)}">${n || "Libre"}</button>`).join("")}</div>` : ""}` : ""}${estVelo(st.p) ? `<div id="vseg" style="margin-top:12px">${segVelo(st.p)}</div>` : ""}${
      st.p === "course"
        ? `<div id="sseg" style="margin-top:12px"><div class="seg" role="group" aria-label="Type de parcours">${Object.entries(
            SEA,
          )
            .map(([k, x]) => `<button data-v="${k}" aria-pressed="${k === seance()}">${x.n}</button>`)
            .join("")}</div></div>`
        : ""
    }</div>${avecFin() ? "" : `<button class="rgn" id="bvia"><b style="font-weight:500">Passer par</b><span>${ses.via ? esc(ses.via.nom) : "Peu importe"}</span>${svg(IC.chev, "chev")}</button>`}<button class="rgn" id="bopt"><b style="font-weight:500">Envies</b><span>${resume()}</span>${svg(IC.chev, "chev")}</button></div>
${far ? `<p class="mut" style="margin:0 4px 10px">Cette arrivée est à ${fr(dk)} km à vol d'oiseau, trop loin pour ${{ pied: "une randonnée", course: "une course", vtt: "une sortie VTT", vtc: "une sortie VTC", rou: "une sortie à vélo", swim: "un swimrun" }[st.p]}.</p>` : ""}<button class="btn o" id="go" ${far ? "disabled" : ""}>Trouver ${st.forme === "boucle" ? "une boucle" : "un itinéraire"}</button>`;
  const r = $("#dr"),
    pl = () => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
  pl();
  r.oninput = () => {
    pl();
    const v = T_ ? kmDe(+r.value) : +r.value;
    $("#dv").innerHTML = gros(v);
    $("#dh").textContent = petit(v);
    poserD(v);
    majN();
  };
  r.onchange = garder;
  const q = $("#nr"),
    pn = () => q.style.setProperty("--p", ((q.value - q.min) / (q.max - q.min)) * 100 + "%"),
    majN = () => {
      if (!q) return;
      q.max = nageMax(+r.value);
      q.value = nage0(+r.value);
      $("#nv").textContent = dn(+q.value);
      pn();
    };
  if (q) {
    pn();
    q.oninput = () => {
      st.nage = +q.value;
      pn();
      $("#nv").textContent = dn(st.nage);
      $("#dh").textContent = "environ " + dur(h(+r.value));
    };
    q.onchange = garder;
  }
  $(".pil").onclick = (e) => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    st.p = choixP(b.dataset.p);
    garder();
    formulaire();
  };
  $("#blieu").onclick = () => choisirLieu();
  const bf = $("#bfin");
  if (bf) bf.onclick = () => choisirLieu(true);
  $("#fseg .seg").onclick = (e) => {
    const v = e.target.dataset.v;
    if (!v || v === st.forme) return;
    st.forme = v;
    garder();
    formulaire();
  };
  $("#go").onclick = trouver;
  const vs = $("#vseg");
  if (vs)
    vs.onclick = (e) => {
      const v = e.target.dataset.v;
      if (!v || v === st.p) return;
      st.p = st.velo = v;
      garder();
      formulaire();
    };
  $("#bopt").onclick = options;
  const bv = $("#bvia");
  if (bv) bv.onclick = () => choisirLieu("via");
  const bh = $("button#dh");
  if (bh)
    bh.onclick = () => {
      st.tps = !st.tps;
      if (!st.tps) poserD(Math.round(dist0()));
      garder();
      formulaire();
    };
  const nn = $("#nseg");
  if (nn)
    nn.onclick = (e) => {
      const v = e.target.dataset.v;
      if (v == null || +v === (st.nbn || 0)) return;
      st.nbn = +v;
      garder();
      formulaire();
    };
  const ss = $("#sseg");
  if (ss)
    ss.onclick = (e) => {
      const v = e.target.dataset.v;
      if (v == null || v === seance()) return;
      st.sea = v;
      garder();
      formulaire();
    };
}
function installer() {
  const d = fenetre(
    "Installer Trace",
    '<div class="cd pd"><ol><li>Ouvrez cette page dans Safari.</li><li>Touchez le bouton Partager.</li><li>Choisissez « Sur l\'écran d\'accueil », puis « Ajouter ».</li></ol></div><p class="mut" style="margin-bottom:14px">Trace s\'ouvre ensuite en plein écran, comme une autre appli. L\'iPhone redemandera l\'accès à votre position.</p><button class="btn" id="im">Ne plus afficher</button>',
  );
  d.querySelector("#im").onclick = () => {
    st.inst = true;
    garder();
    d.close();
    montrer();
  };
}
