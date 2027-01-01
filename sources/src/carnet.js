/* ===== Carnet : sorties importées, chemins déjà faits, carte de tout, sauvegarde ===== */
let sorties = [],
  ongT = "boucles",
  moisV = null;
const V0 = Object.fromEntries(Object.entries(PRAT).map(([k, p]) => [k, [p.v, p.up]]));
/* vitesse à plat retenue pour chaque pratique : réglée à la main, sinon tirée des sorties */
function appliquerAllures() {
  for (const k in PRAT) {
    const l = sorties
        .filter((s) => s.p === k && s.s > 300 && s.L > 1500)
        .slice(0, 15)
        .map((s) => (s.L / 1000 + (s.up * V0[k][0]) / V0[k][1]) / (s.s / 3600))
        .sort((a, b) => a - b),
      m = l.length > 2 ? l[l.length >> 1] : 0,
      v = (st.al || {})[k] || (m ? Math.max(V0[k][0] * 0.5, Math.min(V0[k][0] * 2, m)) : V0[k][0]);
    PRAT[k].v = v;
    PRAT[k].up = (V0[k][1] * v) / V0[k][0];
    PRAT[k].mes = !!m;
  }
}
const encG = (g) => {
    let a = 0,
      b = 0,
      s = "";
    for (const p of g) {
      const x = Math.round(p[0] * 1e5),
        y = Math.round(p[1] * 1e5);
      s += enc1(x - a) + enc1(y - b);
      a = x;
      b = y;
    }
    return s;
  },
  GC = new WeakMap(),
  gDe = (s) => {
    let g = GC.get(s);
    if (!g) GC.set(s, (g = decode2(s.g)));
    return g;
  };
/* lecteur de GPX, commun à l'import d'une trace et au carnet : rapide même sur des milliers de fichiers */
const claire = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x?[\da-f]+|lt|gt|quot|apos|amp);/gi, (_, c) =>
      c[0] === "#"
        ? String.fromCodePoint(Math.min(0x10ffff, parseInt(c.slice(c[1] === "x" ? 2 : 1), c[1] === "x" ? 16 : 10) || 32))
        : { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[c.toLowerCase()],
    )
    .trim();
function pointsGPX(x) {
  const lire = (b) => {
    const g = [];
    for (const c of x.split(new RegExp(`<(?:\\w+:)?${b}\\b`)).slice(1)) {
      const la = /\blat=["']([-+\d.eE]+)/.exec(c),
        lo = /\blon=["']([-+\d.eE]+)/.exec(c);
      if (!la || !lo) continue;
      const e = /<(?:\w+:)?ele>\s*([-+\d.eE]+)/.exec(c),
        h = /<(?:\w+:)?time>([^<]+)/.exec(c),
        p = [+la[1], +lo[1], e ? +e[1] : NaN, h ? +new Date(h[1]) || 0 : 0];
      if (Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) g.push(p);
    }
    return g;
  };
  let g = lire("trkpt");
  if (g.length < 2) g = lire("rtept");
  const tete = x.slice(Math.max(0, x.search(/<(?:\w+:)?(trk|rte)\b/))).split(/<(?:\w+:)?(?:trkseg|rtept)\b/)[0],
    nom = /<(?:\w+:)?name>([\s\S]*?)<\/(?:\w+:)?name>/.exec(tete),
    type = /<(?:\w+:)?type>([^<]+)/.exec(tete);
  return { g, nom: nom ? claire(nom[1]) : "", type: type ? type[1].trim() : "" };
}
function lireSortie(x, nom, quand) {
  const g = [],
    lu = pointsGPX(x);
  let t0 = 0,
    tp = 0,
    s = 0,
    pv = null;
  for (const q of lu.g) {
    const p = q.slice(0, 3),
      t = q[3];
    if (t && !t0) t0 = t;
    if (pv) {
      const d = dst(pv, p),
        dt = (t - tp) / 1000;
      if (t && tp && dt > 0 && dt < 60 && d / dt > 0.4) s += dt;
      if (d < 5) continue;
    }
    pv = p;
    tp = t;
    g.push(p);
  }
  if (g.length < 5) return null;
  let L = 0,
    up = 0;
  const D = [0];
  for (let i = 1; i < g.length; i++) D.push((L += dst(g[i - 1], g[i])));
  if (L < 300 || L > 1e6) return null;
  if (g.every((p) => isFinite(p[2]))) {
    const z = g.map((_, i) => {
      let a = 0,
        n = 0;
      for (let k = Math.max(0, i - 4); k <= Math.min(g.length - 1, i + 4); k++) {
        a += g[k][2];
        n++;
      }
      return a / n;
    });
    let r = z[0];
    for (const v of z)
      if (v - r > 3) {
        up += v - r;
        r = v;
      } else if (r - v > 3) r = v;
  }
  const ty = lu.type,
    no = lu.nom,
    q = (ty + " " + no + " " + nom).toLowerCase(),
    v = s ? (L / s) * 3.6 : 0,
    p = /swimrun/.test(q)
      ? "swim"
      : /mountain|vtt|mtb/.test(q)
        ? "vtt"
        : /road.?bik|vélo de route/.test(q)
          ? "rou"
          : /cycl|bik|ride|v[ée]lo/.test(q)
            ? st.velo || "vtc"
            : /run|cours|trail|footing/.test(q)
              ? "course"
              : /hik|walk|rando|march/.test(q)
                ? "pied"
                : !v
                  ? st.p
                  : v < 6.8
                    ? "pied"
                    : v < 16.5
                      ? "course"
                      : st.velo || "vtc";
  const k = [g[0]];
  for (const c of dp(
    g.map((c, i) => [(c[1] - g[0][1]) * Math.cos(c[0] * RAD) * M, (c[0] - g[0][0]) * M, i]),
    4,
  ).slice(1))
    k.push(g[c[2]]);
  return {
    t: t0 || quand || Date.now(),
    p,
    L: Math.round(L),
    up: Math.round(up),
    s: Math.round(s),
    g: encG(k),
    b: null,
    nom: no.trim().slice(0, 60),
  };
}
/* archive de l'appli Santé : on ne lit que les tracés, jamais le reste */
async function gpxDuZip(f, vu_) {
  const fin = new DataView(await f.slice(Math.max(0, f.size - 66000)).arrayBuffer());
  let e = fin.byteLength - 22;
  while (e >= 0 && fin.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Cette archive est illisible.");
  const n = fin.getUint32(e + 12, true),
    o = fin.getUint32(e + 16, true);
  if (o === 0xffffffff) throw new Error("Cette archive est trop grande. Importez les fichiers GPX du dossier workout-routes.");
  const c = new DataView(await f.slice(o, o + n).arrayBuffer()),
    l = [],
    td = new TextDecoder();
  for (let i = 0; i + 46 <= c.byteLength && c.getUint32(i, true) === 0x02014b50; ) {
    const a = c.getUint16(i + 28, true),
      b = c.getUint16(i + 30, true),
      k = c.getUint16(i + 32, true),
      nom = td.decode(new Uint8Array(c.buffer, i + 46, a));
    if (/\.gpx$/i.test(nom) && !/__MACOSX/.test(nom))
      l.push({ nom, m: c.getUint16(i + 10, true), t: c.getUint32(i + 20, true), o: c.getUint32(i + 42, true) });
    i += 46 + a + b + k;
  }
  if (l.length && !window.DecompressionStream)
    throw new Error("Mettez l'iPhone à jour pour lire cette archive, ou importez les fichiers GPX.");
  let i = 0;
  for (const x of l) {
    const h = new DataView(await f.slice(x.o, x.o + 30).arrayBuffer()),
      d = x.o + 30 + h.getUint16(26, true) + h.getUint16(28, true),
      b = f.slice(d, d + x.t);
    await vu_(
      x.nom.split("/").pop(),
      x.m === 8 ? await new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : await b.text(),
      ++i,
      l.length,
    );
  }
  return l.length;
}
const choisirFichiers = (m, f) => {
  const i = document.createElement("input");
  i.type = "file";
  i.multiple = m;
  i.id = "ffic";
  i.hidden = true;
  document.body.append(i);
  i.onchange = () => {
    f([...i.files]);
    i.remove();
  };
  i.addEventListener("cancel", () => i.remove());
  i.click();
};
async function importerSorties(F) {
  if (!F.length) return;
  const n = ++jeton;
  attente("On lit vos sorties");
  let neuves = 0,
    deja = 0,
    ko = 0,
    err = "";
  const un = async (nom, x, i, N, q) => {
    if (n !== jeton) throw { arret: 1 };
    $("#chb").style.width = 4 + (94 * i) / N + "%";
    $("#che").textContent = `${i} sur ${N}`;
    if (i % 4 === 0) await pause();
    const s = lireSortie(x, nom, q);
    if (!s) {
      ko++;
      return;
    }
    if (sorties.some((o) => !o.tr && Math.abs(o.t - s.t) < 9e4 && Math.abs(o.L / s.L - 1) < 0.06)) {
      deja++;
      return;
    }
    /* la montre a enregistré la même sortie que le guidage : on garde celle de la montre, plus précise */
    const dbl = sorties.findIndex((o) => o.tr && Math.abs(o.t - s.t) < 12e5 && Math.abs(o.L / s.L - 1) < 0.25);
    if (dbl >= 0) sorties.splice(dbl, 1);
    s.id = s.t + "-" + s.L;
    sorties.push(s);
    neuves++;
  };
  try {
    let i = 0;
    for (const f of F) {
      if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) {
        if (!(await gpxDuZip(f, un))) err = "Aucun tracé dans cette archive.";
      } else await un(f.name, await f.text(), ++i, F.length, f.lastModified);
    }
  } catch (e) {
    if (!e.arret) err = e.message || "La lecture s'est interrompue.";
  }
  sorties.sort((a, b) => b.t - a.t);
  if (neuves) {
    moisV = null;
    appliquerAllures();
    DEJA = null;
  }
  const ok = neuves ? await kv("sorties", sorties) : true;
  finAttente();
  ongT = "sorties";
  mesTraces();
  toast(
    ok === false
      ? "Ce téléphone n'a plus de place pour garder les sorties."
      : err && !neuves
        ? err
        : neuves
          ? `${neuves} sortie${neuves > 1 ? "s" : ""} ajoutée${neuves > 1 ? "s" : ""}.`
          : deja
            ? "Ces sorties sont déjà dans le carnet."
            : "Aucune sortie lisible dans ce fichier.",
  );
}
/* kilomètres en forêt, lus sur la carte des bois de l'IGN, quelques sorties à la fois */
let enBois = 0;
async function forets() {
  if (enBois || navigator.onLine === false) return;
  enBois = 1;
  const l = sorties.filter((s) => s.b == null).slice(0, 60);
  let n = 0;
  await Promise.all(
    [0, 1].map(async () => {
      while (l.length) {
        const s = l.shift();
        try {
          const g = gDe(s),
            la = g.map((p) => p[0]),
            lo = g.map((p) => p[1]),
            b = [Math.min(...la) - 0.001, Math.min(...lo) - 0.001, Math.max(...la) + 0.001, Math.max(...lo) + 0.001],
            R = grille(b),
            f = Math.max(1, Math.max(R.W, R.H) / 700);
          R.res *= f;
          R.W = Math.max(2, Math.ceil(R.W / f));
          R.H = Math.max(2, Math.ceil(R.H / f));
          R.bb = [R.x0, R.y1 - R.H * R.res, R.x0 + R.W * R.res, R.y1];
          const x0 = R.x0,
            y1 = R.y1,
            re = R.res,
            B = await image(R, "IGNF_MASQUE-FORET.2021-2023", (r, g, b, a) => (a > 100 ? 1 : 0));
          let d = 0;
          for (let i = 1; i < g.length; i++) {
            const q = dst(g[i - 1], g[i]),
              m = Math.max(1, Math.round(q / 25));
            for (let k = 0; k < m; k++) {
              const u = (k + 0.5) / m,
                x = ((mx(g[i - 1][1] + (g[i][1] - g[i - 1][1]) * u) - x0) / re) | 0,
                y = ((y1 - my(g[i - 1][0] + (g[i][0] - g[i - 1][0]) * u)) / re) | 0;
              if (B[y * R.W + x]) d += q / m;
            }
          }
          s.b = Math.round(d);
          n++;
        } catch (e) {}
      }
    }),
  );
  enBois = 0;
  if (n) {
    await kv("sorties", sorties);
    if (document.body.dataset.v === "traces" && ongT === "sorties" && !$("#dlg").open) {
      const e = $("#traces"),
        h = e.scrollTop;
      mesTraces();
      e.scrollTop = h;
    }
  }
}

/* ---- chemins déjà faits, sur le réseau chargé ---- */
let DEJA = null;
function dejaFaits() {
  if (DEJA && DEJA.G === G && DEJA.n === sorties.length) return DEJA.v;
  const v = new Uint8Array(G.n),
    c = new Float32Array(G.n),
    b = T.b,
    vus = new Set(),
    ok = (e) => G.t[e] !== 7;
  for (const s of sorties) {
    const g = gDe(s);
    if (!g.some((p, i) => i % 8 === 0 && p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3])) continue;
    for (let i = 1; i < g.length; i++) {
      const q = dst(g[i - 1], g[i]),
        m = Math.max(1, Math.round(q / 20));
      for (let k = 0; k < m; k++) {
        const u = (k + 0.5) / m,
          la = g[i - 1][0] + (g[i][0] - g[i - 1][0]) * u,
          lo = g[i - 1][1] + (g[i][1] - g[i - 1][1]) * u,
          w = Math.round(la * 5500) + "_" + Math.round(lo * 3900);
        if (vus.has(w) || la < b[0] || la > b[2] || lo < b[1] || lo > b[3]) continue;
        vus.add(w);
        const x = snap(la, lo, 22, ok);
        if (x) c[x.e] += 20;
      }
    }
  }
  for (let i = 0; i < G.n; i++) v[i] = c[i] >= Math.min(G.len[i] * 0.45, 400) ? 1 : 0;
  DEJA = { G, n: sorties.length, v };
  return v;
}
const partNeuve = (P) => {
  const v = dejaFaits();
  let a = 0,
    b = 0;
  for (const p of P) {
    if (p.free) continue;
    const l = Math.abs(p.f1 - p.f0);
    b += l;
    if (!v[p.e]) a += l;
  }
  return b ? a / b : 1;
};
/* longueur de chemins différents, par mailles de 30 m */
function kmDifferents() {
  if (kmDifferents.n === sorties.length) return kmDifferents.v;
  const S = new Set();
  for (const s of sorties) {
    const g = gDe(s),
      kx = Math.cos(g[0][0] * RAD) * M;
    for (let i = 1; i < g.length; i++) {
      const q = dst(g[i - 1], g[i]),
        m = Math.max(1, Math.round(q / 30));
      for (let k = 0; k < m; k++) {
        const u = k / m;
        S.add(
          Math.round(((g[i - 1][0] + (g[i][0] - g[i - 1][0]) * u) * M) / 35) * 1e7 +
            Math.round(((g[i - 1][1] + (g[i][1] - g[i - 1][1]) * u) * kx) / 35),
        );
      }
    }
  }
  kmDifferents.n = sorties.length;
  return (kmDifferents.v = S.size * 0.03);
}

/* ---- l'onglet Mes traces ---- */
const cleM = (t) => {
    const d = new Date(t);
    return d.getFullYear() * 12 + d.getMonth();
  },
  nomM = (k) => new Date(Math.floor(k / 12), k % 12, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
  somme = (l, k) => l.reduce((a, s) => a + (s[k] || 0), 0);
const blocSauve = () =>
  `<div class="cd" style="margin-top:20px"><button class="li" id="sv"><span style="color:var(--a)">${svg(IC.part)}</span><span><b>Sauvegarder mes traces</b><small>Un fichier à garder dans Fichiers ou iCloud</small></span>${svg(IC.chev, "chev")}</button><button class="li" id="sr"><span style="color:var(--a)">${svg(IC.mod2)}</span><span><b>Restaurer une sauvegarde</b><small>Sans effacer ce qui est déjà là</small></span>${svg(IC.chev, "chev")}</button><button class="li" id="srg"><span style="color:var(--a)">${svg(IC.regl)}</span><span><b>Réglages et données</b><small>Apparence, vie privée, dernières erreurs</small></span>${svg(IC.chev, "chev")}</button></div>`;
/* rappel : cinq traces de plus, ou un mois passé, depuis la dernière sauvegarde */
const aSauver = () => {
  const n = itis.length + sorties.length,
    s = st.sauve || { n: 0, t: 0 },
    neuf = n - s.n,
    age = s.t ? (Date.now() - s.t) / 864e5 : 0;
  return n && neuf > 0 && Date.now() > (st.plusTard || 0) && (neuf >= 5 || (s.t && age > 30)) ? neuf : 0;
};
const rappel = () => {
  const n = aSauver();
  return n
    ? `<div class="cd pd"><b>${n} trace${n > 1 ? "s ne sont" : " n'est"} que sur ce téléphone</b><p class="mut" style="margin-top:3px">Une sauvegarde les protège si l'iPhone ou l'appli disparaît.</p><div class="rap"><button class="btn" id="rpt">Plus tard</button><button class="btn o" id="rps">Sauvegarder</button></div></div>`
    : "";
};
function blocSorties() {
  if (!sorties.length)
    return `<div class="cd vide"><h2>Votre carnet est vide</h2><p>Importez vos sorties passées : Trace compte vos kilomètres et sait quels chemins vous n'avez jamais pris.</p><button class="btn o" id="si">Importer mes sorties</button></div>${aideSorties()}`;
  const M0 = cleM(Date.now()),
    k = moisV ?? Math.max(cleM(sorties[0].t), 0),
    l = sorties.filter((s) => cleM(s.t) === k),
    B = Array.from({ length: 12 }, (_, i) => {
      const q = Math.max(k, M0) - (Math.max(0, M0 - k) > 11 ? M0 - k : 0) - 11 + i;
      return [
        q,
        somme(
          sorties.filter((s) => cleM(s.t) === q),
          "L",
        ),
      ];
    }),
    mx_ = Math.max(...B.map((b) => b[1]), 1),
    bo = l.filter((s) => s.b != null);
  return `<div class="cd pd"><div class="mo"><button id="mp" aria-label="Mois précédent">${svg(IC.chev)}</button><b>${maj1(nomM(k))}</b><button id="ms" aria-label="Mois suivant" ${k >= M0 ? "disabled" : ""}>${svg(IC.chev)}</button></div><div class="kp k4"><div><b>${fr(somme(l, "L") / 1000, 0)} km</b><small>${l.length} sortie${l.length > 1 ? "s" : ""}</small></div><div><b>${Math.round(somme(l, "up")).toLocaleString("fr-FR")} m</b><small>montée</small></div><div><b style="color:var(--vert)">${bo.length ? fr(somme(bo, "b") / 1000, 0) + " km" : "…"}</b><small>en forêt</small></div></div><div class="bm" role="group" aria-label="Douze mois">${B.map((b) => `<button data-m="${b[0]}" aria-pressed="${b[0] === k}" aria-label="${nomM(b[0])}, ${km(b[1])} km"><i style="height:${Math.max(3, Math.round((58 * b[1]) / mx_))}px"></i><small>${nomM(b[0])[0].toUpperCase()}</small></button>`).join("")}</div></div>
${l.length ? `<div class="cd">${l.map((s) => `<button class="li" data-o="${s.id}"><span style="color:var(--a)">${svg(IP[s.p])}</span><span><b>${maj1(new Date(s.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</b><small>${km(s.L)} km · ${s.up} m${s.s ? " · " + dur(s.s / 3600) : ""}${s.b > 300 ? " · " + km(s.b) + " km de forêt" : ""}</small></span>${svg(IC.chev, "chev")}</button>`).join("")}</div>` : `<p class="mut" style="text-align:center;margin:18px 0">Aucune sortie ce mois-là.</p>`}<button class="btn b" id="si">Ajouter des sorties</button>`;
}
const aideSorties = () =>
  `<div class="cd"><details><summary>Où trouver mes sorties</summary><div style="padding:0 16px 14px"><ol style="margin:0;padding-left:20px"><li><b>Tout l'historique :</b> appli Santé, touchez votre photo, puis « Exporter toutes les données de santé ». Enregistrez l'archive dans Fichiers et choisissez-la ici.</li><li><b>Sortie par sortie :</b> exportez-les en GPX depuis WorkOutDoors, Strava ou Garmin. Vous pouvez en choisir plusieurs à la fois.</li></ol><p class="mut" style="margin-top:8px">Trace ne lit que les tracés. Tout reste sur ce téléphone.</p></div></details></div>`;
function mesTraces() {
  vue("traces");
  vu = null;
  effacer();
  $("#liste").innerHTML =
    `<div class="ent"><h1>Mes traces</h1>${ongT === "boucles" ? '<button class="lk" id="igpx">Importer un GPX</button>' : ""}</div><div id="ongt" style="margin-bottom:14px"><div class="seg" role="group" aria-label="Affichage">${[
      ["boucles", "Boucles"],
      ["sorties", "Sorties"],
      ["carte", "Carte"],
    ]
      .map(([k, t]) => `<button data-v="${k}" aria-pressed="${k === ongT}">${t}</button>`)
      .join(
        "",
      )}</div></div>${rappel()}${ongT === "sorties" ? blocSorties() : itis.length ? itis.map((f, i) => `<div class="tr">${grande(f, i, PRAT[mv(f)].n)}<button class="sup" data-s="${i}" aria-label="Retirer ${esc(f.nom)}">${svg(IC.corb)}</button></div>`).join("") : `<div class="cd vide"><h2>Rien ici pour l'instant</h2><p>Touchez le cœur d'une boucle pour la retrouver ici, même sans réseau. Vous pouvez aussi importer un fichier GPX.</p><button class="btn o" id="ve">Trouver une boucle</button></div>`}${ongT === "sorties" && sorties.length ? aideSorties() : ""}${blocSauve()}`;
  const c = (i, f) => {
    const e = $(i);
    if (e) e.onclick = f;
  };
  c("#igpx", choisirGPX);
  c("#ve", () => onglet("explorer"));
  c("#si", () => choisirFichiers(true, importerSorties));
  c("#sv", sauver);
  c("#srg", reglages);
  c("#rps", sauver);
  c("#rpt", () => {
    st.plusTard = Date.now() + 14 * 864e5;
    garder();
    mesTraces();
  });
  c("#sr", () => choisirFichiers(false, (l) => restaurer(l[0])));
  const k = moisV ?? (sorties[0] ? cleM(sorties[0].t) : 0);
  c("#mp", () => {
    moisV = k - 1;
    mesTraces();
  });
  c("#ms", () => {
    moisV = k + 1;
    mesTraces();
  });
  $("#ongt").onclick = (e) => {
    const v = e.target.dataset.v;
    if (!v || v === ongT) return;
    if (v === "carte") return carteTout();
    ongT = v;
    mesTraces();
    $("#traces").scrollTop = 0;
  };
  $("#liste").onclick = (e) => {
    const g = (q) => e.target.closest(`[data-${q}]`),
      s = g("s"),
      b = g("i"),
      m = g("m"),
      o = g("o");
    if (s) {
      oter(itis[s.dataset.s]);
      mesTraces();
    } else if (b) voir(itis[b.dataset.i], "traces");
    else if (m) {
      moisV = +m.dataset.m;
      mesTraces();
    } else if (o) ouvrirSortie(sorties.find((x) => x.id === o.dataset.o));
  };
  if (ongT === "sorties" && sorties.length) forets();
}
/* revoir ou refaire une sortie */
async function ouvrirSortie(s) {
  const g = gDe(s).map((p) => [p[0], p[1], NaN]),
    D = cumul(g);
  const n = ++jeton;
  attente("On ouvre la sortie");
  const alt = await altitudes(g, D);
  if (n !== jeton) return;
  finAttente();
  const f = tracer(
    g,
    D,
    s.nom && !/^route \d/i.test(s.nom)
      ? s.nom
      : "Sortie du " + new Date(s.t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }),
    s.p,
    alt,
    "",
  );
  f.id = null;
  f.sor = s.id;
  f.terrN = "Carnet";
  if (s.b != null) f.bois = s.b;
  voir(f, "traces");
}
function retirerSortie(id) {
  const i = sorties.findIndex((s) => s.id === id);
  if (i < 0) return;
  const s = sorties.splice(i, 1)[0];
  DEJA = null;
  kmDifferents.n = -1;
  kv("sorties", sorties);
  appliquerAllures();
  ongT = "sorties";
  mesTraces();
  toast("Sortie retirée du carnet.", "Remettre", () => {
    sorties.splice(i, 0, s);
    DEJA = null;
    kmDifferents.n = -1;
    kv("sorties", sorties);
    mesTraces();
  });
}
/* tout sur une carte : sorties en vert, boucles gardées en orange */
function carteTout() {
  if (!itis.length && !sorties.length) return toast("Gardez une boucle ou importez une sortie pour remplir votre carte.");
  vu = null;
  effacer();
  vue("toutes");
  $("#pilt").textContent = "Ma carte";
  $("#pils").textContent = [
    itis.length && `${itis.length} boucle${itis.length > 1 ? "s" : ""} gardée${itis.length > 1 ? "s" : ""}`,
    sorties.length && `${sorties.length} sortie${sorties.length > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(", ");
  const P = [];
  for (const s of sorties) {
    const g = gDe(s);
    L.polyline(g, { color: "#15803d", weight: 4, opacity: 0.5, interactive: false, lineJoin: "round" }).addTo(L_.trace);
    P.push(g);
  }
  for (const f of itis) {
    const g = f.g.map((p) => [p[0], p[1]]);
    L.polyline(g, { color: "#fff", weight: 8, opacity: 0.9, interactive: false }).addTo(L_.trace);
    const l = L.polyline(g, { color: "#ff5a1f", weight: 4.5, lineJoin: "round" }).addTo(L_.trace);
    L.polyline(g, { color: "#000", weight: 26, opacity: 0 })
      .addTo(L_.trace)
      .on("click", () => voir(f, "toutes"));
    P.push(g);
  }
  $("#cle").innerHTML =
    `${itis.length ? '<span><i style="background:#ff5a1f"></i>Boucles gardées, à toucher</span>' : ""}${sorties.length ? `<span><i style="background:#15803d"></i>Déjà fait, environ ${fr(kmDifferents(), 0)} km de chemins différents</span>` : ""}`;
  /* on ouvre là où il y a le plus de traces, pas sur la France entière */
  const c = P.map((g) => g[g.length >> 1]),
    q = ses.lieu ? ses.lieu.p : moi,
    pr = q && P.filter((_, i) => dst(c[i], q) < 4e4),
    A = pr && pr.length ? pr : P.filter((_, i) => dst(c[i], c[0]) < 4e4);
  map.fitBounds(L.latLngBounds(A.flat()), {
    paddingTopLeft: [24, 90],
    paddingBottomRight: [24, 110],
    maxZoom: 15,
    animate: false,
  });
}

/* ---- sauvegarde ---- */
async function sauver() {
  if (!itis.length && !sorties.length) return toast("Il n'y a encore rien à sauvegarder.");
  const r = await donner(
    `trace-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ trace: 1, le: Date.now(), itis, sorties, reglages: st, ecartees }),
    "application/json",
    true,
  ).catch((e) => (noter(e, "sauvegarde"), "rate"));
  if (r === "annule") return;
  if (r === "rate") return toast("La sauvegarde n'a pas abouti.");
  st.sauve = { t: Date.now(), n: itis.length + sorties.length };
  garder();
  if (document.body.dataset.v === "traces") mesTraces();
  toast("Sauvegarde prête.");
}
/* réglages retrouvés : tous sur un téléphone neuf, sinon seulement ceux qui n'existent pas encore */
function reprendreReglages(r, neuf) {
  if (!r || typeof r !== "object") return;
  const num = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => typeof v === "number" && v > 0 && v < 500));
  st.al = { ...num(r.al), ...st.al };
  st.d = { ...num(r.d), ...st.d };
  for (const k of ["al", "d"]) if (!Object.keys(st[k]).length && k === "al") delete st[k];
  if (neuf) {
    const choix_ = {
      p: Object.keys(PRAT),
      velo: Object.keys(VELOS),
      forme: ["boucle", "aller"],
      pres: ["proche", "ici"],
      relief: ["", "plat", "mod"],
      hors: ["non", "evite", "interdit"],
      zone: [0, 10, 20, 30],
      fond: Object.keys(FONDS),
      sea: Object.keys(SEA),
      theme: ["", "clair", "sombre"],
      advM: ["", "t"],
      nbn: [0, 1, 2, 3, 4, 5],
    };
    for (const k in choix_) if (choix_[k].includes(r[k])) st[k] = r[k];
    for (const k of ["routes", "bitume", "pente", "voix", "tps"]) if (typeof r[k] === "boolean") st[k] = r[k];
    if (Array.isArray(r.amb)) st.amb = AMB.map((a) => a[0]).filter((a) => r.amb.includes(a));
    if (typeof r.nage === "number" && r.nage >= 200 && r.nage <= 2e4) st.nage = r.nage;
  }
  garder();
  theme();
  fond(st.fond);
}
async function restaurer(f) {
  if (!f) return;
  let j;
  try {
    j = JSON.parse(await f.text());
    if (j.trace !== 1 || !Array.isArray(j.itis) || !Array.isArray(j.sorties)) throw 0;
  } catch (e) {
    return toast("Ce fichier n'est pas une sauvegarde de Trace.");
  }
  const neuf = !itis.length && !sorties.length,
    I = tamiser(j.itis, saine),
    S = tamiser(j.sorties, sortieSaine),
    ids = new Set(itis.map((x) => x.id)),
    a = I.bon.filter((x) => x.id && !ids.has(x.id) && ids.add(x.id)),
    idsS = new Set(sorties.map((x) => x.id)),
    b = S.bon.filter((x) => !idsS.has(x.id) && idsS.add(x.id)),
    ko = I.ko.length + S.ko.length;
  itis.push(...a.map((x) => ({ ...x, hl: false })));
  itis.sort((x, y) => y.id - x.id);
  sorties.push(...b);
  sorties.sort((x, y) => y.t - x.t);
  const ok = (await kv("itis", itis)) !== false && (await kv("sorties", sorties)) !== false;
  DEJA = null;
  reprendreReglages(j.reglages, neuf);
  appliquerAllures();
  mesTraces();
  const mis = ko ? ` ${ko} illisible${ko > 1 ? "s" : ""}, laissée${ko > 1 ? "s" : ""} de côté.` : "";
  toast(
    !ok
      ? "Ce téléphone n'a plus de place : tout n'a pas pu être gardé."
      : a.length + b.length
        ? `${a.length} boucle${a.length > 1 ? "s" : ""} et ${b.length} sortie${b.length > 1 ? "s" : ""} retrouvées.${mis}`
        : ko
          ? `Rien de lisible à ajouter.${mis}`
          : "Tout était déjà là.",
  );
}
