/* ---- guidage ---- */
let verrou = null;
const eveil = () =>
  navigator.wakeLock &&
  navigator.wakeLock
    .request("screen")
    .then((v) => (verrou = v))
    .catch(() => {});
function dire(t) {
  if (!st.voix || !window.speechSynthesis) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "fr-FR";
    dire.t = Date.now();
    speechSynthesis.speak(u);
  } catch (e) {}
}
const parle = (s) => {
  s = Math.round(Math.abs(s));
  const m = Math.floor(s / 60);
  return [m && `${m} minute${m > 1 ? "s" : ""}`, s % 60 && `${s % 60} seconde${s % 60 > 1 ? "s" : ""}`].filter(Boolean).join(" ");
};
/* la sortie en cours : gardée sur le téléphone, pour reprendre si l'appli se ferme et remplir le carnet */
let piste = [],
  encours = null,
  bilan = "";
const garderSortie = () => encours && kv("encours", { ...encours, piste, t: Date.now() });
function pister(c) {
  if (!encours || c.accuracy > 40) return;
  const a = piste[piste.length - 1],
    t = Date.now(),
    p = [+c.latitude.toFixed(6), +c.longitude.toFixed(6), c.altitude == null ? null : Math.round(c.altitude * 10) / 10, t];
  if (a) {
    const d = dst(a, p);
    if (d < 6 || d / Math.max(1, (t - a[3]) / 1000) > 30) return;
  }
  piste.push(p);
  if (t - (pister.t || 0) > 12e3) {
    pister.t = t;
    garderSortie();
  }
}
/* ce qui a vraiment été parcouru, sous la forme d'une sortie du carnet */
function sortieFaite(f, l = piste) {
  if (l.length < 5) return null;
  const s = lireSortie(
    `<trk><name></name>${l.map((p) => `<trkpt lat="${p[0]}" lon="${p[1]}">${p[2] == null ? "" : `<ele>${p[2]}</ele>`}<time>${new Date(p[3]).toISOString()}</time></trkpt>`).join("")}</trk>`,
    "",
    l[0][3],
  );
  if (!s) return null;
  return { ...s, id: s.t + "-" + s.L, p: mv(f), nom: f.nom.slice(0, 60), tr: 1 };
}
function proposerCarnet(f) {
  const s = sortieFaite(f);
  if (!s) {
    encours = null;
    piste = [];
    return kv("encours", null);
  }
  const d = fenetre(
    "Belle sortie",
    `${bilan ? `<p style="margin-bottom:12px"><b>${bilan}</b></p>` : ""}<div class="cd pd"><div class="kp"><div><b>${km(s.L)} km</b><small>parcourus</small></div><div><b>${s.up} m</b><small>montée</small></div><div><b>${dur(s.s / 3600)}</b><small>en mouvement</small></div></div></div><button class="btn o" id="ca">Ajouter au carnet</button><button class="btn" data-f>Ne pas garder</button><p class="mut" style="margin:12px 2px 0">Si vous importez la même sortie depuis votre montre, elle remplacera celle-ci.</p>`,
  );
  d.querySelector("#ca").onclick = async () => {
    d.close();
    sorties.push(s);
    sorties.sort((a, b) => b.t - a.t);
    DEJA = null;
    moisV = null;
    appliquerAllures();
    toast((await kv("sorties", sorties)) === false ? "Ce téléphone n'a plus de place." : "Sortie ajoutée au carnet.");
  };
  d.addEventListener(
    "close",
    () => {
      encours = null;
      piste = [];
      kv("encours", null);
    },
    { once: true },
  );
}
/* au premier guidage : ce qu'un iPhone permet, et ce qu'il ne permet pas */
function partir(f) {
  if (st.vuEcran) return suivre(f);
  const d = fenetre(
    "Gardez l'écran allumé",
    `<p style="margin-bottom:12px">Trace vous guide tant qu'elle est à l'écran. Si vous verrouillez l'iPhone, la position et la voix s'arrêtent, puis reprennent au retour.</p><p class="mut" style="margin-bottom:16px">Pour courir téléphone en poche, envoyez plutôt la trace sur votre montre.</p><button class="btn o" id="pg">Démarrer</button><button class="btn" id="pw">Envoyer à la montre</button>`,
  );
  d.querySelector("#pg").onclick = () => {
    st.vuEcran = true;
    garder();
    d.close();
    suivre(f);
  };
  d.querySelector("#pw").onclick = () => exporter(f);
}
/* à l'ouverture : une sortie interrompue depuis moins de six heures peut reprendre */
async function reprendre() {
  const e = await kv("encours"),
    f = e && saine(e.f);
  if (!f || !(Date.now() - e.t < 216e5)) return e ? kv("encours", null) : false;
  f.id = (itis.find((x) => x.id === f.id) || {}).id || null;
  const f0 = itis.find((x) => x.id && x.id === f.id) || f;
  piste = liste(e.piste).filter((p) => point(p) && p[3] > 0);
  encours = { f: f0, k0: nbr(e.k0, -1), t0: e.t0 && e.t0.t > 0 ? e.t0 : 0 };
  const d = fenetre(
      "Reprendre la sortie ?",
      `<p style="margin-bottom:16px">« ${esc(f0.nom)} » était en cours${piste.length > 1 ? `, ${km(cumul(piste).pop())} km parcourus` : ""}.</p><button class="btn o" id="re">Reprendre</button><button class="btn" id="rf">Terminer</button>`,
    ),
    { k0, t0 } = encours;
  d.querySelector("#re").onclick = () => {
    d.close();
    suivre(f0, { suite: 1, k0, t0 });
  };
  d.querySelector("#rf").onclick = () => {
    d.close();
    voir(f0, "accueil");
    proposerCarnet(f0);
  };
  return true;
}
function suivre(f, o = {}) {
  const src = o.src;
  if (!navigator.geolocation) return aideGps({ code: 2 });
  const D = cumul(f.g);
  const Lt = D[D.length - 1],
    pr = mv(f),
    avant = estVelo(pr) ? 110 : pr === "course" || pr === "swim" ? 60 : 40;
  let k0 = o.k0 ?? -1,
    mont = "",
    t0 = o.t0 || 0,
    suit = true,
    dits = new Set(),
    hors = 0,
    fini = false,
    eteint = false,
    R = null,
    hr = 0,
    tR = 0,
    prec = null,
    cap_ = null,
    pret = false,
    sD = 0,
    tD = 0,
    kmD = 0,
    mene = null;
  const duel = !src && f.nage <= 50;
  if (suivre.fin) suivre.fin();
  if (suivre.off) suivre.off();
  if (watch != null) {
    navigator.geolocation.clearWatch(watch);
    watch = null;
  }
  if (!src && !o.suite) piste = [];
  if (!o.suite && !src) bilan = "";
  encours = { f: src || f, k0: src ? -1 : k0, t0 };
  garderSortie();
  vue("guide");
  effacer();
  if (src) {
    ligne(src.g, { color: "#fff", weight: 8, opacity: 0.8 });
    ligne(src.g, { color: "#8b9188", weight: 4 });
  }
  trait(f);
  bout(f);
  const haut = (i, t, s, h) => {
      $("#gh").className = h || "";
      $("#gh").innerHTML = `<span>${i}</span><div><b >${esc(t)}</b><small>${esc(s)}</small></div>`;
    },
    bas = (s, pre, reste = Lt - s) => {
      $("#gb").innerHTML =
        `${R ? '<div class="lgd"><span><i></i>Votre tracé</span><span><i class="d"></i>Pour le rejoindre</span></div>' : ""}${mont}${bande()}<div class="kp"><div><b >${km(reste)} km</b><small>restants</small></div>${f.obj ? `<div><b >${allure(f, f.obj, Math.max(0, Math.min(Lt - 60, s)), Math.min(Lt, s + 200))}</b><small>${estVelo(pr) ? "allure ici" : "allure ici, /km"}</small></div>` : `<div><b >${km(s)} km</b><small>parcourus</small></div>`}<div><b >${dur((f.obj || f.duree) * (Math.max(0, 1 - partTemps(f, s)) + Math.max(0, reste - (Lt - s)) / Lt))}</b><small>${pre ? `GPS à ${pre} m` : "encore"}</small></div></div><div class="acts"><button class="btn ic" id="gv" aria-label="${st.voix ? "Couper la voix" : "Activer la voix"}">${svg(st.voix ? IC.son : IC.muet)}</button><button class="btn ic" id="gc" aria-label="Recentrer">${svg(IC.gps)}</button><button class="btn ic" id="gr" aria-label="${src ? "Reprendre la boucle" : "Je rentre"}">${svg(src ? IC.mod2 : IQ.mai)}</button><button class="btn" id="gx">Terminer</button></div>`;
      $("#gv").onclick = () => {
        st.voix = !st.voix;
        garder();
        if (!st.voix && window.speechSynthesis) speechSynthesis.cancel();
        bas(s, pre, reste);
      };
      if ($("#gd"))
        $("#gd").onclick = () =>
          adversaire(f, () => {
            /* choisi en route : il part d'ici, à votre hauteur */
            if (t0) t0 = { t: Date.now(), s: sD, ok: t0.ok };
            if (encours) Object.assign(encours, { t0 });
            mene = null;
            bilan = "";
            tD = Date.now();
            kmD = Math.floor(sD / 1000);
            ombre();
            bas(s, pre, reste);
          });
      $("#gc").onclick = () => {
        suit = true;
        if (moi) centrer(moi, 16.5);
      };
      $("#gx").onclick = () => arreter(src || f);
      $("#gr").onclick = () => {
        if (src) return suivre(src, { suite: 1, t0 });
        if (!moi) return toast("On attend le GPS.");
        if (!pret) return toast("Les chemins ne sont pas encore chargés. Réessayez dans un instant.");
        const r = retour(f, moi);
        if (!r) return toast("Aucun chemin trouvé vers le départ.");
        suivre(r, { src: f, t0 });
        dire(`On rentre, ${km(r.L)} kilomètres`);
        toast(`Retour au départ, ${km(r.L)} km.`);
      };
    },
    /* l'écart avec l'adversaire, à la dernière position reçue */
    bande = () => {
      if (!duel || (!f.obj && pr === "pied")) return "";
      const b = (c, t, x) => `<button class="adb ${c}" id="gd">${svg(IQ.but)}<b>${t}</b><span>${x}</span></button>`;
      if (!f.obj) return fini ? "" : b("", "Ajouter un adversaire", "");
      if (fini && bilan) return b("", bilan, "");
      if (!t0 || !t0.ok) return b("", "Adversaire prêt", "Il part avec vous");
      const e = gain(f, t0, sD, tD),
        m = Math.abs(sD - ou(f, t0, tD));
      return Math.abs(e) < 3
        ? b("", "Au coude à coude", vitesse(f, f.obj))
        : b(e > 0 ? "av" : "re", `${ec(e)} ${e > 0 ? "d'avance" : "de retard"}`, mt(m));
    },
    /* la pastille de l'adversaire avance toute seule entre deux positions */
    ombre = () => {
      const g = duel && f.obj && !fini ? L_.adv : null;
      if (!g) return L_.adv && L_.adv.clearLayers();
      const m = (t0 && t0.ok ? ou(f, t0, Date.now()) : t0 ? t0.s : 0) * (Lt / f.L);
      let i = 1;
      while (i < D.length - 1 && D[i] < m) i++;
      const u = Math.max(0, Math.min(1, (m - D[i - 1]) / (D[i] - D[i - 1] || 1))),
        q = [0, 1].map((k) => f.g[i - 1][k] + u * (f.g[i][k] - f.g[i - 1][k]));
      const x = g.getLayers()[0];
      if (x) x.setLatLng(q);
      else
        L.marker(q, {
          icon: L.divIcon({ className: "", html: `<div class="adv">${svg(IP[pr])}</div>`, iconSize: [30, 30] }),
          interactive: false,
          zIndexOffset: 1500,
        }).addTo(g);
    },
    /* à voix haute : les dépassements, et l'écart à chaque kilomètre, sans couper une consigne */
    annoncer = () => {
      if (!duel || !f.obj || !t0 || !t0.ok) return;
      const e = gain(f, t0, sD, tD),
        k = Math.floor(sD / 1000);
      if (Date.now() - (dire.t || 0) < 4000) return;
      if (Math.abs(e) > 5 && mene !== e > 0) {
        if (mene !== null) dire(e > 0 ? "Vous passez devant l'adversaire" : "L'adversaire vous dépasse");
        mene = e > 0;
      } else if (k > kmD) {
        kmD = k;
        dire(
          `Kilomètre ${k}. ${Math.abs(e) < 3 ? "À égalité avec l'adversaire" : `${parle(e)} ${e > 0 ? "d'avance" : "de retard"}`}`,
        );
      }
    },
    cote = (s) => {
      const m = ML.find((m) => s >= m.d - 15 && s < m.d + m.L - 25),
        a = ML.find((m) => m.d > s && m.d - s < (estVelo(pr) ? 400 : 220));
      if (a && !dits.has(a)) {
        dits.add(a);
        dire(
          `Montée dans ${Math.round((a.d - s) / 10) * 10} mètres, ${Math.round(a.L / 50) * 50} mètres à ${Math.round(a.p)} pour cent`,
        );
      }
      const l = m
        ? `<b>Montée à ${pcP(m.p)}</b><span>encore ${mt(Math.max(10, m.d + m.L - s))}</span>`
        : a
          ? `<b>Montée dans ${mt(a.d - s)}</b><span>${mt(a.L)} à ${pcP(a.p)}</span>`
          : "";
      mont = l ? `<div class="mtg">${svg(IQ.mont)}${l}</div>` : "";
    },
    ML = montees(f);
  if (!L_.adv) L_.adv = L.layerGroup().addTo(map);
  L_.adv.clearLayers();
  kmD = Math.floor((k0 > 0 ? D[k0] : 0) / 1000);
  sD = k0 > 0 ? D[k0] : 0;
  tD = Date.now();
  ombre();
  const marche_ = setInterval(() => {
    if (eteint) return clearInterval(marche_);
    if (!document.hidden) ombre();
  }, 1000);
  haut("⌖", "Recherche du GPS…", "Gardez Trace ouverte pendant la sortie");
  bas(0);
  cadrer(f);
  if (!src) dire("C'est parti");
  const lg = () => (suit = false);
  map.on("dragstart", lg);
  suivre.fin = () => map.off("dragstart", lg);
  /* sans nouvelle position pendant 20 secondes, on redemande ; sans réponse, on le dit */
  let dernier = Date.now(),
    perdu = false,
    demande = false;
  const veille = setInterval(() => {
    if (eteint) return clearInterval(veille);
    if (document.hidden) return (dernier = Date.now());
    if (perdu || demande || fini || Date.now() - dernier < 2e4) return;
    demande = true;
    gpsUne({ enableHighAccuracy: true, timeout: 9000, maximumAge: 0 })
      .then(maj, () => {
        if (eteint || document.hidden || Date.now() - dernier < 2e4) return;
        perdu = true;
        haut("?", "GPS perdu", "On cherche votre position. Suivez le balisage en attendant.", "perdu");
        dire("Signal GPS perdu");
      })
      .finally(() => (demande = false));
  }, 4000);
  const maj = (c) => {
    if (eteint) return;
    dernier = Date.now();
    if (perdu) {
      perdu = false;
      dire("GPS retrouvé");
    }
    pister(c);
    if (!fini) tD = dernier;
    const p = [c.latitude, c.longitude];
    moi = p;
    pointMoi(c);
    if (!prec) prec = p;
    else if (dst(prec, p) > 12) {
      cap_ = Math.atan2((p[1] - prec[1]) * Math.cos((p[0] * Math.PI) / 180), p[0] - prec[0]);
      prec = p;
    }
    let b = null;
    const kx = Math.cos((p[0] * Math.PI) / 180) * M,
      ch = (a, z) => {
        for (let i = Math.max(1, a); i <= Math.min(f.g.length - 1, z); i++) {
          const u = f.g[i - 1],
            v = f.g[i],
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
      };
    /* d'abord autour de la dernière position connue, pour ne pas sauter à la fin d'une boucle */
    if (k0 >= 0) {
      let a = k0,
        z = k0;
      while (a > 0 && D[k0] - D[a] < 200) a--;
      while (z < D.length - 1 && D[z] - D[k0] < 500) z++;
      ch(a, z);
      if (b.d > 60) {
        b = null;
        ch(1, f.g.length - 1);
      }
    } else {
      let z = 0;
      while (z < D.length - 1 && D[z] < Lt * 0.5) z++;
      ch(1, z);
      if (b.d > 60) ch(z, f.g.length - 1);
    }
    const pre = Math.round(c.accuracy),
      loin = b.d > Math.max(35, Math.min(80, c.accuracy));
    if (loin) {
      hors++;
      const s0 = k0 >= 0 ? D[k0] : b.s;
      /* nouvel itinéraire : après trois positions hors du tracé, puis si on s'éloigne aussi du détour */
      const w = R && proche(R.c, R.D, p);
      if (w && w.d < Math.max(35, Math.min(70, c.accuracy))) {
        hr = 0;
        if (suit) centrer(p, Math.max(16, map.getZoom()));
        const v = R.vir.find((x) => x.d > w.s + 6);
        if (v) {
          const m = v.d - w.s;
          haut(VT[v.t][3], VT[v.t][0], `Dans ${mt(m)}${v.n ? ", " + v.n : ""}`);
          if (m < avant && !dits.has(v)) {
            dits.add(v);
            dire(`Dans ${Math.max(10, Math.round(m / 10) * 10)} mètres, ${VT[v.t][0].toLowerCase()}`);
          }
        } else haut("↑", "Rejoignez le tracé", `Dans ${mt(Math.max(0, R.L - w.s))}`);
        bas(s0, pre, R.L - w.s + Lt - R.s);
        return;
      }
      if (hors >= 3 && (!R || ++hr >= 3) && pret && c.accuracy < 80 && Date.now() - tR > 8e3 && b.d < 8000) {
        tR = Date.now();
        hr = 0;
        const N = rejoindre(f, D, p, s0, k0 < 0, cap_);
        L_.det.clearLayers();
        R = N;
        if (N) {
          const t = (o) =>
            L.polyline(
              N.c.map((q) => [q[0], q[1]]),
              { interactive: false, lineJoin: "round", ...o },
            ).addTo(L_.det);
          t({ color: "#1673e6", weight: 6, dashArray: "2 11", lineCap: "round" }).bringToBack();
          t({ color: "#fff", weight: 11, opacity: 0.95 }).bringToBack();
          dire(k0 < 0 ? "Itinéraire vers le parcours" : "Nouvel itinéraire");
          haut("↻", k0 < 0 ? "Vers le parcours" : "Nouvel itinéraire", `Le tracé reprend dans ${mt(N.L)}`);
          bas(s0, pre, N.L + Lt - N.s);
          if (suit) cadrer([p, ...N.c]);
          return;
        }
      }
      if (hors === 3) dire(k0 < 0 ? "Rejoignez le tracé" : "Vous êtes hors du tracé");
      haut(
        k0 < 0 ? svg(IC.drap) : "!",
        k0 < 0 ? "Rejoignez le tracé" : "Hors du tracé",
        `Le tracé est à ${mt(b.d)}`,
        k0 < 0 ? "calme" : "hors",
      );
      bas(k0 >= 0 ? D[k0] : 0, pre);
      if (suit) cadrer([p, f.g[b.i]]);
      return;
    }
    if (hors >= 3) dire("De retour sur le tracé");
    if (R) {
      R = null;
      L_.det.clearLayers();
    }
    hors = 0;
    k0 = b.i;
    if (!t0) t0 = { t: Date.now(), s: b.s };
    /* le chrono part au premier mouvement, pas pendant qu'on attend au départ */
    if (!t0.ok) {
      if (Math.abs(b.s - t0.s) < 12) t0.t = Date.now();
      else t0.ok = 1;
    }
    if (!fini) sD = b.s;
    if (!src && encours) Object.assign(encours, { k0, t0 });
    cote(b.s);
    if (suit) centrer(p, Math.max(16, map.getZoom()));
    if (Lt - b.s < 25 && b.s > Lt * 0.5) {
      haut("✓", "Bravo, c'est fini", `${km(Lt)} km parcourus`);
      if (!fini) {
        fini = true;
        const e = duel && f.obj && t0.ok ? Math.round(gain(f, t0, Lt, tD)) : null;
        if (e !== null) bilan = e > 0 ? `Gagné, avec ${ec(e)} d'avance` : e < 0 ? `Battu de ${ec(e)}` : "Arrivés ensemble";
        dire(
          "Bravo, vous êtes arrivé" +
            (e ? (e > 0 ? `. Gagné, avec ${parle(e)} d'avance` : `. L'adversaire gagne de ${parle(e)}`) : ""),
        );
        ombre();
      }
      bas(Lt, pre);
      return;
    }
    const v = f.vir.find((x) => x.d > b.s + 6);
    if (v) {
      const m = v.d - b.s;
      haut(VT[v.t][3], VT[v.t][0], `Dans ${mt(m)}${v.n ? ", " + v.n : ""}`);
      if (m < avant && !dits.has(v)) {
        dits.add(v);
        dire(`Dans ${Math.max(10, Math.round(m / 10) * 10)} mètres, ${VT[v.t][0].toLowerCase()}`);
      }
    } else haut("↑", "Tout droit", "Jusqu'à l'arrivée");
    annoncer();
    bas(b.s, pre);
  };
  watch = navigator.geolocation.watchPosition(
    (p) => maj(p.coords),
    (x) => {
      if (x.code === 1) {
        arreter(f);
        aideGps(x);
      }
    },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 },
  );
  if (!L_.det) L_.det = L.layerGroup().addTo(map);
  L_.det.clearLayers();
  suivre.off = () => {
    eteint = true;
    if (L_.adv) L_.adv.clearLayers();
    L_.det.clearLayers();
  };
  reseauPour(f, () => eteint).then(
    (o) => {
      pret = o;
    },
    (e) => console.warn(e),
  );
  reperes();
  eveil();
}
function arreter(f) {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null;
  if (suivre.off) suivre.off();
  if (suivre.fin) suivre.fin();
  if (window.speechSynthesis) speechSynthesis.cancel();
  if (verrou) verrou.release().catch(() => {});
  verrou = null;
  L_.moi.clearLayers();
  voir(f);
  proposerCarnet(f);
}
let cacheA = 0;
document.addEventListener("visibilitychange", () => {
  if (watch == null) return;
  if (document.hidden) {
    cacheA = Date.now();
    return garderSortie();
  }
  eveil();
  const m = cacheA ? Math.round((Date.now() - cacheA) / 6e4) : 0;
  cacheA = 0;
  if (m >= 1) toast(`Le suivi était en pause pendant ${m} min, écran verrouillé ou autre appli.`);
});
