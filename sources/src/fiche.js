/* ---- fiche ---- */
const DS = [Math.min(0.3, 175 / innerHeight), Math.min(0.62, 345 / innerHeight)];
function hauteur(f) {
  const e = $("#feuille");
  hauteur.f = f;
  e.style.height = Math.round(innerHeight * f) + "px";
}
function poignee() {
  const b = $("#tete"),
    e = $("#feuille");
  let y0,
    h0 = 0,
    b0 = 0,
    t0,
    y1;
  b.onpointerdown = (v) => {
    if (v.target.closest("button")) return;
    y0 = y1 = v.clientY;
    t0 = v.timeStamp;
    h0 = e.offsetHeight;
    b0 = 0;
    b.setPointerCapture(v.pointerId);
    e.style.transition = "none";
  };
  b.onpointermove = (v) => {
    if (!h0) return;
    y1 = v.clientY;
    b0 = Math.max(b0, Math.abs(y1 - y0));
    e.style.height = Math.max(70, Math.min(innerHeight * 0.93, h0 + y0 - y1)) + "px";
  };
  const fin = (v) => {
    if (!h0) return;
    e.style.transition = "";
    const c = document.body.dataset.v === "dessin" ? DS : [0.16, 0.6, 0.94],
      f = e.offsetHeight / innerHeight,
      vit = (y0 - y1) / Math.max(1, v.timeStamp - t0);
    h0 = 0;
    let k = c.reduce((a, x, i) => (Math.abs(x - f) < Math.abs(c[a] - f) ? i : a), 0);
    if (b0 < 6) {
      k = hauteur.f >= c[c.length - 1] ? Math.max(0, c.length - 2) : c.indexOf(hauteur.f) + 1 || 1;
    } else if (Math.abs(vit) > 0.5)
      k = vit > 0 ? c.findIndex((x) => x > f) : c.length - 1 - [...c].reverse().findIndex((x) => x < f);
    hauteur(c[Math.max(0, Math.min(c.length - 1, k < 0 || k >= c.length ? (vit > 0 ? c.length - 1 : 0) : k))]);
  };
  b.onpointerup = fin;
  b.onpointercancel = fin;
}
/* repères affichés : les plus utiles d'abord, sans chevauchement */
function reperes(f) {
  const g = L_.pin || (L_.pin = L.layerGroup().addTo(map));
  g.clearLayers();
  if (vu !== f || document.body.dataset.v !== "detail") return;
  const r = { bain: 5, eau: 4, pano: 3, arch: 2, patr: 2, nat: 2, wc: 1, park: 1 },
    l = f.poi
      .filter(
        (p) => r[p.c] && (!["arch", "patr", "nat"].includes(p.c) || p.w > 1) && (p.c !== "park" || p.d < 500 || p.d > f.L - 500),
      )
      .sort((a, b) => r[b.c] * 2 + b.w - r[a.c] * 2 - a.w || a.off - b.off),
    vus = [map.latLngToLayerPoint([f.g[0][0], f.g[0][1]])];
  for (const p of l) {
    const q = map.latLngToLayerPoint([p.la, p.lo]);
    if (vus.some((v) => v.distanceTo(q) < 34)) continue;
    vus.push(q);
    L.marker([p.la, p.lo], { icon: L.divIcon({ className: "", html: epingle(p.c), iconSize: [25, 25] }), title: p.n })
      .addTo(g)
      .bindPopup(
        `<b>${esc(p.n)}</b><br>${esc(p.sub)}, km ${km(p.d)}${lien(p.link) ? `<br><a href="${esc(p.link)}" target="_blank" rel="noopener">En savoir plus</a>` : ""}`,
        { autoPanPaddingBottomRight: [20, cache()] },
      );
    if (vus.length > 40) break;
  }
}
function voir(f, de) {
  vu = f;
  if (de) vuDe = de;
  vue("detail");
  hauteur(0.6);
  $("#corps").scrollTop = 0;
  fiche();
  effacer();
  trait(f);
  bout(f);
  setTimeout(() => {
    if (vu === f && document.body.dataset.v === "detail") {
      cadrer(f);
      reperes(f);
    }
  }, 340);
}
function fermer() {
  vu = null;
  reperes();
  if (vuDe === "resultats" && found.length) resultats();
  else if (vuDe === "dessin") dessiner();
  else if (vuDe === "toutes") carteTout();
  else if (vuDe === "accueil") {
    effacer();
    vue("accueil");
    montrer();
  } else mesTraces();
}
const tuile = (n, v, u, c) => `<div><small>${n}</small><b style="color:${c}">${v}${u ? `<i> ${u}</i>` : ""}</b></div>`;
function fiche() {
  const f = vu,
    al = alertes(f),
    w = Math.min(innerWidth, 640) - 64,
    voirL = f.poi
      .filter((p) => ["pano", "arch", "patr", "nat"].includes(p.c) && !GEN.test(p.n.trim()))
      .sort((a, b) => b.w - a.w || a.off - b.off)
      .slice(0, 8)
      .sort((a, b) => a.d - b.d),
    ut = f.poi
      .filter((p) => ["bain", "eau", "eaup", "source", "wc", "park", "gare", "pique", "heb"].includes(p.c))
      .sort((a, b) => (a.c !== "eau") - (b.c !== "eau") || a.off - b.off)
      .slice(0, 10)
      .sort((a, b) => a.d - b.d),
    li = (p) => {
      const u = lien(p.link),
        c = `${epingle(p.c)}<span><b>${esc(p.n)}</b><small>${esc(p.sub)}${p.off > 60 ? `, à ${p.off} m` : ""}</small></span><span class="mut">km ${km(p.d)}</span>`;
      return u ? `<a class="li" href="${esc(u)}" target="_blank" rel="noopener">${c}</a>` : `<div class="li">${c}</div>`;
    },
    S = [1, 2, 3, 4, 0].filter((k) => (f.surf[k] || 0) / f.L > 0.005),
    q = loin(f);
  $("#tetec").innerHTML =
    `<div class="tl"><div><h2>${esc(f.nom)}</h2><p class="mut">${esc([f.coms.slice(0, 2).join(", ") || f.terrN, ...mots(f).slice(0, 2)].join(" · "))}</p></div><button class="fer" id="fx" aria-label="Fermer">${svg(IC.x)}</button></div>`;
  $("#corps").innerHTML =
    `<div class="acts"><button class="btn o" id="ds">${svg(IC.gps)}Démarrer</button><button class="btn ic" id="dp" aria-label="Envoyer à la montre ou partager">${svg(IC.part)}</button><button class="btn ic${f.id ? " oui" : ""}" id="dc" aria-label="${f.id ? "Retirer de mes traces" : "Garder dans mes traces"}">${svg(IC.coeur)}</button></div>
<div class="g4">${tuile("Distance", km(f.L), "km", "var(--eau)")}${tuile("Montée", Math.round(f.up), "m", "var(--brique)")}${tuile("Durée", dur(f.duree), "", "var(--violet)")}${f.nage > 50 ? tuile("Nage", f.nage < 1000 ? Math.round(f.nage / 10) * 10 : km(f.nage), f.nage < 1000 ? "m" : "km", "var(--eau)") : f.imp ? tuile("Descente", Math.round(f.dn), "m", "var(--vert)") : f.bois / f.L > 0.25 ? tuile("En forêt", km(f.bois), "km", "var(--vert)") : tuile("Ombre", pct(f.ombre, 1), "%", "var(--vert)")}</div>
<div class="cd">${q > 300 && q < 4e5 ? `<a class="li" href="https://maps.apple.com/?daddr=${f.g[0][0]},${f.g[0][1]}" target="_blank" rel="noopener"><span style="color:var(--a)">${svg(IC.ville)}</span><span><b>Aller au départ</b><small>À ${mt(q)}, dans Plans</small></span>${svg(IC.chev, "chev")}</a>` : ""}<button class="li" id="dv_"><span style="color:var(--a)">${svg(IC.vol)}</span><span><b>Survoler ${dst(f.g[0], f.g[f.g.length - 1]) < 150 ? "la boucle" : "le tracé"}</b><small>Le parcours vu du ciel, en ${Math.round(Math.min(60, 22 + f.L / 625) + 5.6)} secondes</small></span>${svg(IC.chev, "chev")}</button>${f.nage > 50 ? "" : `<button class="li" id="dob"><span style="color:var(--a)">${svg(IQ.but)}</span><span><b>${f.obj ? "Adversaire à " + vitesse(f, f.obj) : "Adversaire virtuel"}</b><small>${f.obj ? `Il finit en ${tps(f.obj)}. À vous de le battre` : "Réglez sa vitesse ou son temps, et mesurez-vous à lui"}</small></span>${svg(IC.chev, "chev")}</button>`}${f.imp && f.L < 6e4 ? `<button class="li" id="dcp"><span style="color:var(--a)">${svg(IC.arbre)}</span><span><b>Compléter la fiche</b><small>Revêtement, ombre et points d'eau</small></span>${svg(IC.chev, "chev")}</button>` : ""}<button class="li" id="dm"><span style="color:var(--a)">${svg(IC.mod)}</span><span><b>Modifier ${dst(f.g[0], f.g[f.g.length - 1]) < 150 ? "cette boucle" : "ce tracé"}</b><small>Déplacer ou retirer une étape</small></span>${svg(IC.chev, "chev")}</button>${f.id ? `<button class="li" id="dh"><span style="color:var(--a)">${svg(IC.carte)}</span><span><b id="dht">${hl.get(f.id) || (f.hl ? "Carte gardée hors réseau" : "Garder la carte hors réseau")}</b><small>Pour suivre la trace sans réseau</small></span><span></span></button>` : ""}</div>
${f.bal ? Balises.source(f) : ""}<div class="cd pd" id="met"></div><div id="eau"></div>
<div class="cd pd"><p class="lu" id="lu">De ${Math.round(f.zmin)} à ${Math.round(f.zmax)} m d'altitude</p><svg class="prof" id="pro" viewBox="0 0 ${w} 120" role="img" aria-label="Profil, de ${Math.round(f.zmin)} à ${Math.round(f.zmax)} m d'altitude">${profil(f, w, 120)}</svg>${blocMontees(f)}${f.imp ? "" : `<div class="sb">${S.map((k) => `<i style="width:${(100 * f.surf[k]) / f.L}%;background:${SCOL[k]}"></i>`).join("")}</div><div class="lg">${S.map((k) => `<span><i class="dot" style="background:${SCOL[k]}"></i>${SURF[k]} ${pct(f.surf[k], f.L)} %</span>`).join("")}</div>`}${!f.imp && f.conf < f.L * 0.5 ? '<p class="mut" style="margin-top:7px">Revêtement estimé d\'après le type de chemin.</p>' : ""}</div>
${al.length ? `<div class="cd pd al"><b>Avant de partir</b><ul>${al.map((x) => `<li>${x}</li>`).join("")}</ul></div>` : ""}<div id="phz" hidden><h3>En images</h3><div class="phs" id="fph"></div></div>${voirL.length ? `<h3>À voir</h3><div class="cd">${voirL.map(li).join("")}</div>` : ""}${ut.length ? `<h3>Eau et services</h3><div class="cd">${ut.map(li).join("")}</div>` : ""}
${
  f.imp
    ? ""
    : `<div class="cd" style="margin-top:22px"><details><summary>${f.bal ? "Les notes de ce parcours" : "Pourquoi cette boucle"}</summary><div style="padding:0 16px 14px">${CRIT.map((c) => `<div class="nt"><span>${{ eco: "Biodiversité", pay: "Paysages", patr: "Patrimoine", nat: "Nature", calm: "Calme" }[c[0]]}</span><div class="bar"><i style="width:${(f.note?.[c[0]] || 0) * 10}%"></i></div></div>`).join("")}<div class="nt"><span>Ombre</span><div class="bar"><i style="width:${pct(f.ombre, 1)}%"></i></div></div><p class="mut" style="margin-top:6px">Calculé avec les données ouvertes IGN, INPN, OpenStreetMap et Wikidata.</p></div></details></div>
<div class="cd"><details><summary>Le parcours pas à pas</summary>${f.sec.map((s) => `<div class="li"><i class="dot" style="background:${SCOL[s.s]};margin:auto"></i><span>${s.t === 9 ? "Hors chemin connu" : TYPES[s.t] || "Chemin"}${s.nm.length ? `, ${esc(s.nm.join(", "))}` : ""}<small>${mt(s.L)}, ${s.t === 7 ? "à la nage" : pct(s.sh, s.L) + " % d'ombre"}</small></span><span class="mut">km ${km(s.from)}</span></div>`).join("")}</details></div>`
}${f.id ? '<button class="btn b" id="dn">Renommer</button>' : f.sor ? '<button class="btn b" id="dso">Retirer du carnet</button>' : ""}`;
  $("#fx").onclick = fermer;
  $("#ds").onclick = () => partir(f);
  $("#dp").onclick = () => exporter(f);
  if ($("#dcp")) $("#dcp").onclick = () => completer(f);
  $("#dm").onclick = () => modifier(f);
  $("#dv_").onclick = () => Survol.ouvrir(f);
  if ($("#dso")) $("#dso").onclick = () => retirerSortie(f.sor);
  if ($("#dob")) $("#dob").onclick = () => adversaire(f);
  $("#dc").onclick = () => {
    if (f.id) oter(f);
    else {
      f.id = Date.now();
      itis.unshift(f);
      kv("itis", itis).then((ok) =>
        toast(
          ok === false
            ? "Ce navigateur ne garde pas les données : exportez la trace."
            : "Gardée. La carte se télécharge pour le hors réseau.",
        ),
      );
      horsLigne(f);
    }
    const h = $("#corps").scrollTop;
    fiche();
    $("#corps").scrollTop = h;
  };
  const h = $("#dh");
  if (h) h.onclick = () => horsLigne(f);
  const r = $("#dn");
  if (r)
    r.onclick = () => {
      const d = fenetre(
        "Renommer",
        `<input class="champ" id="rn" value="${esc(f.nom)}" maxlength="70" aria-label="Nom de la trace"><button class="btn o" id="ro" style="margin-top:12px">Valider</button>`,
      );
      d.querySelector("#ro").onclick = () => {
        const v = d.querySelector("#rn").value.trim();
        if (v) {
          f.nom = v;
          kv("itis", itis);
        }
        d.close();
        fiche();
      };
    };
  const s = $("#pro"),
    D = cumul(f.g);
  let cu = null;
  const mo = (e) => {
    const b = s.getBoundingClientRect(),
      x = Math.max(32, Math.min(w - 4, ((e.clientX - b.left) / b.width) * w)),
      t = (x - 32) / (w - 36),
      d = t * D[D.length - 1];
    let i = 0;
    while (i < D.length - 1 && D[i] < d) i++;
    const c = $("#pcu");
    c.setAttribute("x1", x);
    c.setAttribute("x2", x);
    c.setAttribute("visibility", "visible");
    $("#lu").textContent =
      `km ${km(d)}, ${Math.round(f.z[Math.round(t * (f.z.length - 1))])} m, ${SURF[f.pk[Math.min(f.pk.length - 1, Math.floor(t * f.pk.length))]].toLowerCase()}`;
    if (!cu)
      cu = L.circleMarker([0, 0], {
        radius: 8,
        color: "#fff",
        weight: 3,
        fillColor: "#1c1c1e",
        fillOpacity: 1,
        interactive: false,
      }).addTo(L_.pts);
    cu.setLatLng([f.g[i][0], f.g[i][1]]);
  };
  s.onpointerdown = s.onpointermove = mo;
  meteo(f);
  photos(f);
  eauFiche(f);
}
/* coucher du soleil calculé sur place ; météo Open-Meteo si le réseau répond (position arrondie à 1 km) */
function coucher(la, lo, j = new Date()) {
  const r = Math.PI / 180,
    n = Math.floor((Date.UTC(j.getFullYear(), j.getMonth(), j.getDate()) - Date.UTC(2000, 0, 1)) / 864e5),
    J = n - lo / 360,
    m = (357.5291 + 0.98560028 * J) % 360,
    C = 1.9148 * Math.sin(m * r) + 0.02 * Math.sin(2 * m * r),
    l = (m + C + 282.9372) % 360,
    T_ = J + 0.0053 * Math.sin(m * r) - 0.0069 * Math.sin(2 * l * r),
    s = Math.sin(l * r) * Math.sin(23.44 * r),
    c = Math.cos(Math.asin(s)),
    w = (Math.sin(-0.833 * r) - Math.sin(la * r) * s) / (Math.cos(la * r) * c);
  return Math.abs(w) > 1 ? null : new Date(Date.UTC(2000, 0, 1, 12) + (T_ + Math.acos(w) / r / 360) * 864e5);
}
const TPS = (c) =>
    c === 0
      ? ["☀️", "Grand soleil"]
      : c < 3
        ? ["⛅️", "Éclaircies"]
        : c === 3
          ? ["☁️", "Couvert"]
          : c < 50
            ? ["🌫", "Brouillard"]
            : c < 58
              ? ["🌦", "Bruine"]
              : c < 68 || (c > 79 && c < 83)
                ? ["🌧", "Pluie"]
                : c < 87
                  ? ["🌨", "Neige"]
                  : ["⛈", "Orage"],
  MC = new Map();
async function meteo(f) {
  const a = f.g[0],
    z = new Date(),
    c = coucher(a[0], a[1], z),
    H = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h "),
    fin = new Date(+z + f.duree * 36e5),
    nuit = c && fin > c,
    sol = c ? (z > c ? `Soleil couché depuis ${H(c)}` : `Coucher du soleil à ${H(c)}`) : "",
    av =
      nuit && z < c
        ? `<small class="rouge">En partant maintenant, vous rentrez à ${H(fin)}, de nuit</small>`
        : nuit
          ? ""
          : `<small>En partant maintenant, retour vers ${H(fin)}</small>`,
    pose = (i, t, s) => {
      const e = $("#met");
      if (vu === f && e)
        e.innerHTML = `<div class="met"><span>${i}</span><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}${av}</div></div>`;
    };
  pose("🌅", sol, "");
  const k = a[0].toFixed(2) + "," + a[1].toFixed(2);
  let j = MC.get(k);
  if (!j || Date.now() - j.t > 18e5) {
    const r = await appel(
      `https://api.open-meteo.com/v1/forecast?latitude=${a[0].toFixed(2)}&longitude=${a[1].toFixed(2)}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,precipitation&past_days=5&forecast_days=3&timezone=UTC`,
      {},
      8000,
      1,
    ).catch(() => null);
    if (!r || !r.hourly) return;
    j = { t: Date.now(), h: r.hourly };
    MC.set(k, j);
  }
  if (j.h.temperature_2m) carteDepart(f, j.h);
}
/* reprendre un tracé trouvé dans l'éditeur, sans toucher à l'original */
async function modifier(f) {
  const p = PS.get(f);
  st.p = mv(f);
  garder();
  if (!T || !couvre(T.b, f.g[0], 0) || (!p && !f.g.every((q, i) => i % 20 || couvre(T.b, q, 0)))) {
    const m = [0, 1].map((k) => f.g.map((q) => q[k])),
      c = [0, 1].map((k) => (Math.min(...m[k]) + Math.max(...m[k])) / 2),
      n = ++jeton;
    attente("On prépare la carte");
    try {
      if (!(await terrain({ nom: f.terrN, p: c }, n, Math.max(...f.g.map((q) => dst(q, c))) / 1000 + 1))) return;
    } catch (e) {
      if (n === jeton) {
        finAttente();
        toast(erreurT(e));
      }
      return;
    }
    finAttente();
  }
  const N = Math.max(4, Math.min(9, Math.round(f.L / 2500)));
  cur = { w: [], legs: [] };
  hist = [];
  if (p && PS.reseau !== 0 && p.every((x) => x.free || x.e < G.n)) {
    let D = 0,
      l = [],
      s = 0;
    const q = pieceCoords(p[0])[0];
    cur.w.push({ p: q.slice(0, 2), libre: false });
    p.forEach((x, i) => {
      l.push(x);
      const c = pieceCoords(x);
      D += x.free ? dist(c[0], c[c.length - 1]) : Math.abs(x.f1 - x.f0);
      if (i === p.length - 1 || (D >= (f.L * (s + 1)) / N && s < N - 1)) {
        const z = c[c.length - 1];
        cur.w.push({ p: z.slice(0, 2), libre: false });
        cur.legs.push(l);
        l = [];
        s++;
      }
    });
  } else {
    const D = cumul(f.g);
    const F = couts(),
      M_ = N * 2,
      Lt = D[D.length - 1],
      ng = nages(f),
      K = Array.from({ length: M_ + 1 }, (_, k) => (Lt * k) / M_)
        .filter((d) => !ng.some((n) => (d > n.a - 60 && d < n.a) || (d > n.b && d < n.b + 60)))
        .concat(ng.flatMap((n) => [n.a, n.b]))
        .sort((a, b) => a - b);
    for (let k = 0; k < K.length; k++) {
      let i = 0;
      while (i < D.length - 1 && D[i] < K[k] - 0.5) i++;
      const w = {
        p: f.g[i].slice(0, 2),
        libre: false,
        nage: ng.some((n) => K[k] > n.a + 1 && K[k] <= n.b + 1),
        run: ng.length > 0,
      };
      cur.w.push(w);
      if (k) cur.legs.push(jambe(cur.w[k - 1], w, F));
    }
  }
  vu = null;
  reperes();
  vuDe = "dessin";
  panDessin();
  const G_ = coords(cur.legs.flat());
  setTimeout(() => {
    if (document.body.dataset.v === "dessin") cadrer(G_);
  }, 360);
  toast("Déplacez une étape, ou touchez-la pour la retirer.");
  mouiller();
}

async function photos(f) {
  const o = f.poi
      .filter((p) => p.img)
      .sort((a, b) => b.w - a.w || a.off - b.off)
      .slice(0, 5)
      .map((p) => ({
        u: "https://commons.wikimedia.org/wiki/Special:FilePath/" + p.img + "?width=400",
        t: p.n,
        s: "Wikimedia Commons",
        l: "https://commons.wikimedia.org/wiki/File:" + p.img,
      })),
    poser = () => {
      if (vu !== f || !o.length || !$("#fph")) return;
      $("#phz").hidden = false;
      $("#fph").innerHTML = o
        .map(
          (x) =>
            `<a class="ph" href="${esc(x.l)}" target="_blank" rel="noopener"><img src="${esc(x.u)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(x.t)}<span class="mut" style="margin:0">${x.s}</span></span></a>`,
        )
        .join("");
      $$("#fph img").forEach(
        (i) =>
          (i.onerror = () => {
            i.closest(".ph").remove();
            if (!$("#fph").children.length) $("#phz").hidden = true;
          }),
      );
    };
  poser();
  const vus = new Set(),
    pano = (p, r) =>
      appel(
        `https://api.panoramax.xyz/api/search?place_position=${p[1].toFixed(6)},${p[0].toFixed(6)}&place_distance=0-${r}&limit=1`,
        {},
        12000,
        1,
      ).catch(() => null);
  if (f.nage > 50 && f.acc) {
    const B = boutsNage(f).slice(0, 6),
      R = await Promise.all(B.map((x) => pano(x.p, 45)));
    let i = 0;
    R.forEach((r, j) => {
      const x = r && r.features && r.features[0],
        h = x && x.assets && (x.assets.thumb || x.assets.sd);
      if (!h || vus.has(x.id)) return;
      vus.add(x.id);
      o.splice(i++, 0, {
        u: h.href,
        t: `Près de la ${B[j].s ? "sortie" : "mise à l'eau"} ${B[j].i + 1}, ${(x.properties.datetime || "").slice(0, 4)}`,
        s: "Panoramax",
        l: "https://api.panoramax.xyz/#focus=pic&pic=" + x.id,
      });
    });
    if (i) poser();
  }
  const n = 8,
    R = await Promise.all(
      Array.from({ length: n }, (_, i) => {
        const p = f.g[Math.floor((f.g.length * (i + 0.5)) / n)];
        return pano(p, 40);
      }),
    );
  for (const r of R) {
    const x = r && r.features && r.features[0],
      h = x && x.assets && (x.assets.thumb || x.assets.sd);
    if (!h || vus.has(x.id)) continue;
    vus.add(x.id);
    o.push({
      u: h.href,
      t: "Sur le parcours, " + (x.properties.datetime || "").slice(0, 4),
      s: "Panoramax",
      l: "https://api.panoramax.xyz/#focus=pic&pic=" + x.id,
    });
  }
  if (vus.size) poser();
}
