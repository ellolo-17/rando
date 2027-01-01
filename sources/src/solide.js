/* ===== Solidité : journal des erreurs, contrôle des données gardées, thème, réglages ===== */

/* ---- journal : les dernières erreurs, sur ce téléphone seulement ---- */
let journal = [];
const noter = (e, ou = "") => {
  const m = String((e && (e.message || e.reason || e.name)) || e || "erreur").slice(0, 160);
  const d = journal[journal.length - 1];
  if (d && d.m === m && d.ou === ou) {
    d.n++;
    d.t = Date.now();
  } else journal.push({ t: Date.now(), m, ou: String(ou).slice(0, 60), n: 1 });
  journal = journal.slice(-30);
  clearTimeout(noter.t);
  noter.t = setTimeout(() => kv("journal", journal), 800);
};
addEventListener("error", (e) => noter(e.error || e.message, "appli"));
addEventListener("unhandledrejection", (e) => noter(e.reason, "appli"));

/* traces illisibles, gardées telles quelles pour pouvoir les réparer */
let ecartees = [];

/* ---- contrôle des traces : tout ce qui vient d'un fichier ou du stockage passe par ici ---- */
const nbr = (v, d = 0) => (typeof v === "number" && isFinite(v) ? v : d),
  nbrOuNul = (v) => (typeof v === "number" && isFinite(v) ? v : null),
  texte = (v, n = 200) => (typeof v === "string" ? v.slice(0, n) : ""),
  liste = (v) => (Array.isArray(v) ? v : []),
  point = (p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
/* la vignette est du dessin pur : chemins et nombres, rien d'autre */
const DESSIN =
  /^<svg viewBox="[\d .]+" preserveAspectRatio="xMidYMid slice" aria-hidden="true">(<path class="[ctn]" d="[MLZ\d .,-]*"\/>)*<\/svg>$/;
/* rend une trace complète et sûre, ou null si elle est irrécupérable */
function saine(f) {
  try {
    if (!f || typeof f !== "object") return null;
    const g = liste(f.g)
      .filter(point)
      .map((p) => [+p[0], +p[1], nbr(p[2])]);
    if (g.length < 2) return null;
    const D = cumul(g),
      L = D[D.length - 1];
    if (!(L > 0)) return null;
    const A = { velo: "vtc", cheval: "pied" },
      p0 = A[liste(f.prat)[0]] || liste(f.prat)[0],
      p = Object.hasOwn(PRAT, p0) ? p0 : "pied";
    /* trop abîmée : on la reconstruit à partir de sa ligne */
    const entiere =
      liste(f.z).length > 1 &&
      f.z.every((v) => isFinite(v)) &&
      liste(f.runs).length &&
      liste(f.surf).length === 5 &&
      nbr(f.L) > 0;
    const o = { ...(entiere ? f : tracer(g, D, texte(f.nom, 90) || "Trace retrouvée", p, true, texte(f.terrN))) };
    o.id = typeof f.id === "number" && isFinite(f.id) ? f.id : null;
    o.g = g;
    o.prat = [p];
    if (o.pp && !Object.hasOwn(PRAT, o.pp)) delete o.pp;
    o.nom = texte(o.nom, 90) || "Trace sans nom";
    o.terrN = texte(o.terrN);
    for (const k of ["L", "up", "dn", "zmin", "zmax", "duree", "nage", "diff", "libre", "global", "prive", "strict", "route"])
      o[k] = nbr(o[k]);
    for (const k of ["cross", "noShade", "conf"]) o[k] = nbr(o[k]);
    for (const k of ["ombre", "bois"]) o[k] = nbrOuNul(o[k]);
    if (o.neuf != null) o.neuf = nbrOuNul(o.neuf);
    if (o.obj != null && !(nbr(o.obj) > 0)) delete o.obj;
    o.surf = o.surf.map((v) => nbr(v));
    o.z = o.z.map(Number);
    o.pk = Array.from({ length: o.z.length - 1 }, (_, i) => (SURF[liste(o.pk)[i]] ? +o.pk[i] : 0));
    o.note =
      o.note && typeof o.note === "object" ? Object.fromEntries(CRIT.map((c) => [c[0], nbr(o.note[c[0]])])) : o.imp ? null : {};
    o.runs = o.runs
      .filter((r) => r && liste(r.c).filter(point).length > 1)
      .map((r) => ({ k: r.k === "L" ? "L" : nbr(r.k), c: r.c.filter(point) }));
    o.sec = liste(o.sec).map((s) => ({
      t: nbr(s.t),
      s: nbr(s.s),
      from: nbr(s.from),
      L: nbr(s.L),
      sh: nbr(s.sh),
      cf: nbr(s.cf),
      nm: liste(s.nm).map((n) => texte(n)),
    }));
    o.vir = liste(o.vir)
      .filter((v) => v && Object.hasOwn(VT, v.t) && isFinite(v.d) && point([v.la, v.lo]))
      .map((v) => ({ d: +v.d, la: +v.la, lo: +v.lo, t: v.t, g: nbr(v.g), n: texte(v.n) }));
    o.poi = liste(o.poi)
      .filter((q) => q && Object.hasOwn(PC, q.c) && point([q.la, q.lo]))
      .map((q) => ({
        c: q.c,
        la: +q.la,
        lo: +q.lo,
        w: nbr(q.w),
        d: nbr(q.d),
        off: nbr(q.off),
        ...Object.fromEntries(["sub", "n", "src", "link", "img", "desc"].map((k) => [k, texte(q[k], 600)])),
      }));
    o.coms = liste(o.coms)
      .filter((c) => typeof c === "string")
      .map((c) => texte(c));
    o.manque = liste(o.manque).map((c) => texte(c));
    o.mini = typeof o.mini === "string" && DESSIN.test(o.mini) ? o.mini : "";
    if (o.acc)
      o.acc = liste(o.acc)
        .filter(point)
        .map((a) => [+a[0], +a[1], texte(a[2]), texte(a[3]), nbr(a[4])]);
    if (o.bal)
      o.bal = {
        k: texte(o.bal.k),
        src: o.bal.src === "IGN" ? "IGN" : "OSM",
        id: texte(String(o.bal.id ?? "")),
        an: nbr(+o.bal.an) || "",
        trou: nbr(o.bal.trou),
        d: nbr(o.bal.d),
        ouv: !!o.bal.ouv,
        off: o.bal.off && lien(o.bal.off.u) ? { u: texte(o.bal.off.u, 600), txt: texte(o.bal.off.txt, 600) } : null,
      };
    if (o.om)
      o.om = liste(o.om)
        .filter(Array.isArray)
        .map((r) => r.map((v) => nbr(v)));
    if (o.om && !o.om.length) delete o.om;
    return o;
  } catch (e) {
    noter(e, "trace illisible");
    return null;
  }
}
function sortieSaine(s) {
  try {
    if (!s || typeof s.g !== "string" || !/^[\w.-]{1,40}$/.test(String(s.id))) return null;
    if (decode2(s.g).filter(point).length < 2 || !(nbr(s.L) > 0) || !(nbr(s.t) > 0)) return null;
    return {
      id: String(s.id),
      t: s.t,
      p: Object.hasOwn(PRAT, s.p) ? s.p : "pied",
      L: s.L,
      up: nbr(s.up),
      s: nbr(s.s),
      g: s.g,
      b: nbrOuNul(s.b),
      nom: texte(s.nom, 60),
      ...(s.tr ? { tr: 1 } : {}),
    };
  } catch (e) {
    return null;
  }
}
/* sépare les bonnes des mauvaises ; les mauvaises sont gardées à part, jamais effacées */
function tamiser(l, f) {
  const bon = [],
    ko = [];
  for (const x of liste(l)) {
    const y = f(x);
    y ? bon.push(y) : ko.push(x);
  }
  return { bon, ko };
}

/* ---- thème : suit l'iPhone, ou le choix fait dans les réglages ---- */
const nuitSys = matchMedia("(prefers-color-scheme:dark)");
function theme() {
  const n = st.theme === "sombre" || (st.theme !== "clair" && nuitSys.matches);
  document.documentElement.toggleAttribute("data-nuit", n);
  $("meta[name=theme-color]").content = n ? "#101512" : "#f6f6f3";
}
nuitSys.addEventListener("change", theme);

/* ---- réglages et données ---- */
function reglages() {
  const d = fenetre(
    "Réglages et données",
    `<div class="cd" style="padding:2px 16px"><div class="rgl"><span>Apparence</span>${seg(
      "theme",
      [
        ["", "Auto"],
        ["clair", "Clair"],
        ["sombre", "Sombre"],
      ],
      st.theme || "",
    )}</div></div>
<div class="cd pd"><b>Vos données</b><p class="mut" style="margin-top:5px">Vos traces, votre carnet et vos réglages restent sur ce téléphone. Trace n'a ni compte, ni publicité, ni mesure d'audience.</p><p class="mut" style="margin-top:8px">Pour dessiner la carte et les boucles, l'appli demande à l'IGN, OpenStreetMap, Open-Meteo, Hub'Eau, Panoramax, Wikidata et Wikimedia ce qui se trouve dans la zone. Ils reçoivent donc l'endroit regardé, jamais votre nom ni vos traces.</p><p class="mut" style="margin-top:8px">Supprimer l'icône de l'écran d'accueil efface les traces : gardez une sauvegarde dans Fichiers.</p></div>
${ecartees.length ? `<div class="cd"><button class="li" id="rec"><span style="color:var(--a)">${svg(IC.part)}</span><span><b>${ecartees.length} trace${ecartees.length > 1 ? "s" : ""} illisible${ecartees.length > 1 ? "s" : ""} mise${ecartees.length > 1 ? "s" : ""} de côté</b><small>Enregistrer le fichier pour les faire réparer</small></span>${svg(IC.chev, "chev")}</button></div>` : ""}
<div class="cd"><details><summary>Dernières erreurs${journal.length ? ` (${journal.length})` : ""}</summary>${
      journal.length
        ? `<p class="jou">${journal
            .slice()
            .reverse()
            .map(
              (x) =>
                `${new Date(x.t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${esc(x.ou ? x.ou + " : " : "")}${esc(x.m)}${x.n > 1 ? ` (${x.n} fois)` : ""}`,
            )
            .join("<br>")}</p><button class="btn b" id="rjc">Copier</button>`
        : '<p class="jou">Rien à signaler.</p>'
    }</details></div><p class="mut" style="text-align:center">Version ${VERSION_APPLI.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d).*/, "$3/$2/$1, $4:$5")}</p>`,
  );
  d.querySelector(".seg").onclick = (e) => {
    const v = e.target.dataset.v;
    if (v == null) return;
    st.theme = v;
    garder();
    theme();
    d.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", b === e.target));
  };
  const c = d.querySelector("#rjc");
  if (c) c.onclick = () => navigator.clipboard.writeText(JSON.stringify(journal)).then(() => toast("Copié."), noter);
  const r = d.querySelector("#rec");
  if (r) r.onclick = () => donner("trace-illisibles.json", JSON.stringify(ecartees), "application/json", true).catch(noter);
}

/* ---- dernier recours : si l'appli ne peut pas s'ouvrir, on sauve d'abord les données ---- */
function secours(e) {
  noter(e, "ouverture");
  console.error(e);
  const d = fenetre(
    "Trace n'a pas pu s'ouvrir",
    `<p style="margin-bottom:14px">Vos traces sont toujours sur ce téléphone. Enregistrez-les d'abord dans Fichiers, puis réessayez.</p><button class="btn o" id="ss">Enregistrer mes traces</button><button class="btn" id="sr_">Réessayer</button>`,
  );
  d.querySelector("#ss").onclick = async () => {
    const [i, s] = await Promise.all([kv("itis"), kv("sorties")]);
    donner(
      "trace-secours.json",
      JSON.stringify({ trace: 1, le: Date.now(), itis: i || [], sorties: s || [] }),
      "application/json",
      true,
    ).catch(noter);
  };
  d.querySelector("#sr_").onclick = () => location.reload();
}
