/* ---- démarrage ---- */
function onglet(t) {
  finAttente();
  reperes();
  if (document.body.dataset.v === ({ explorer: "accueil" }[t] || t)) {
    const m = $("#accueil");
    if (t === "explorer") m.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (t === "explorer") {
    vu = null;
    effacer();
    vue("accueil");
    formulaire();
    montrer();
  } else if (t === "dessin") dessiner();
  else mesTraces();
}
(async () => {
  const r = await kv("trace");
  if (r) Object.assign(st, r);
  if (!PRAT[st.p]) st.p = "pied";
  if (!st.velo) st.velo = estVelo(st.p) ? st.p : "vtc";
  theme();
  journal = liste(await kv("journal"))
    .concat(journal)
    .slice(-30);
  ecartees = liste(await kv("ecartees"));
  const I = tamiser(await kv("itis"), saine),
    S = tamiser(await kv("sorties"), sortieSaine);
  itis = I.bon;
  sorties = S.bon;
  const ko = [...I.ko, ...S.ko];
  if (ko.length) {
    /* d'abord mises à l'abri, ensuite seulement retirées de la liste */
    ecartees.push(...ko);
    if (await kv("ecartees", ecartees)) {
      kv("itis", itis);
      kv("sorties", sorties);
    }
  }
  appliquerAllures();
  terrs = (await kv("terrs")) || [];
  const vieux = await kv("territoires");
  if (vieux) {
    for (const t of vieux) kv("t:" + t.id, null);
    kv("territoires", null);
  }
  Affiche.init($("#ciel"));
  fondCourbes();
  const w = await kv("fil");
  if (w && w.v === VERSION_DONNEES && w.l && w.l.length) {
    found = tamiser(w.l, saine).bon;
    if (found.length) fil = { ...w, l: found };
  }
  carte();
  poignee();
  formulaire();
  montrer();
  bienvenue();
  if (ko.length)
    toast(`${ko.length} trace${ko.length > 1 ? "s illisibles mises" : " illisible mise"} de côté.`, "Voir", reglages);
  const recu = (await ouvrirLien()) || (await reprendre());
  $("#bgo").onclick = () => onglet("explorer");
  $("#bacc").onclick = bienvenue;
  $("#bact").onclick = (e) => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    st.p = choixP(b.dataset.p);
    garder();
    activites();
    formulaire();
  };
  try {
    const i = JSON.parse(sessionStorage.ici || "null");
    sessionStorage.ici = "";
    if (i) {
      ses.lieu = i.lieu;
      ses.fin = i.fin;
      ses.via = i.via;
      ses.dfin = i.dfin;
      if (i.a && !recu && i.v !== "bienvenue") onglet(i.v === "traces" ? "traces" : "explorer");
    }
  } catch (e) {}
  $$("#tabs button").forEach((b) => (b.onclick = () => onglet(b.dataset.t)));
  $("#pil").onclick = () => {
    if (document.body.dataset.v === "toutes") return mesTraces();
    effacer();
    vue("accueil");
    montrer();
  };
  $("#bfond").onclick = () => {
    fond(st.fond === "plan" ? "photo" : "plan");
    garder();
  };
  $("#bpos").onclick = async () => {
    const b = $("#bpos");
    b.setAttribute("aria-pressed", "true");
    try {
      const c = await position();
      moi = [c.latitude, c.longitude];
      pointMoi(c);
      centrer(moi, 15);
    } catch (e) {
      aideGps(e);
    }
    b.setAttribute("aria-pressed", "false");
  };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ("serviceWorker" in navigator && location.protocol.startsWith("http"))
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .then((r) => r.update())
      .catch(() => {});
  /* nouvelle version : cherchée à l'ouverture et à chaque retour, installée seule dès que rien n'est en cours */
  let vue_ = 0,
    prete = "";
  const libre = () =>
      ["bienvenue", "accueil", "traces"].includes(document.body.dataset.v) &&
      !(fil && fil.cours) &&
      !$("#dlg").open &&
      !cur &&
      !hl.size &&
      !ses.cherche &&
      watch == null,
    poser_ = () => {
      if (!prete || !libre()) return;
      try {
        if (sessionStorage.maj === prete) return;
        sessionStorage.maj = prete;
        sessionStorage.ici = JSON.stringify({
          a: 1,
          lieu: ses.lieu,
          fin: ses.fin,
          via: ses.via,
          dfin: ses.dfin,
          v: document.body.dataset.v,
        });
      } catch (e) {
        return;
      }
      location.replace(location.pathname + "?v=" + prete);
    };
  const neuve = async () => {
    if (!location.protocol.startsWith("http") || document.hidden) return;
    if (Date.now() - vue_ > 2e4) {
      vue_ = Date.now();
      try {
        const v = (await (await fetch("version.txt?" + Date.now(), { cache: "no-store" })).text()).trim();
        if (/^\d{12,}$/.test(v) && v > VERSION_APPLI) prete = v;
      } catch (e) {}
    }
    poser_();
  };
  document.addEventListener("visibilitychange", neuve);
  addEventListener("pageshow", neuve);
  neuve();
  setInterval(neuve, 3e4);
  addEventListener("hashchange", ouvrirLien);
  try {
    const p = await navigator.permissions.query({ name: "geolocation" });
    if (p.state === "granted" && !ses.lieu) situer(true);
  } catch (e) {}
})().catch(secours);
