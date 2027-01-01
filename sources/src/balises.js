/* ===== Parcours balisés existants (IGN BD TOPO et OpenStreetMap), mêlés aux boucles inventées ===== */
const Balises = (() => {
  const FAM = { pied: "pied", course: "pied", vtt: "vtt", vtc: "velo", rou: "velo" },
    RAY = { pied: 12, course: 12, vtt: 20, vtc: 25, rou: 25 },
    TROU = 60,
    cache = new Map();
  const lg = (c) => {
      let L = 0;
      for (let i = 1; i < c.length; i++) L += dst(c[i - 1], c[i]);
      return L;
    },
    bouts = (c) => [c[0], c[c.length - 1]],
    clos = (c) => c.length > 3 && dst(c[0], c[c.length - 1]) < TROU,
    cleP = (a, b) => {
      const x = a[0] + "," + a[1],
        y = b[0] + "," + b[1];
      return x < y ? x + "|" + y : y + "|" + x;
    },
    tourne = (c, i) => {
      const b = dst(c[0], c[c.length - 1]) < 1 ? c.slice(0, -1) : c;
      i %= b.length;
      const o = b.slice(i).concat(b.slice(0, i));
      o.push(o[0]);
      return o;
    },
    pres = (c, p) => {
      let m = 1e12,
        k = 0;
      for (let i = 0; i < c.length; i++) {
        const d = dst(c[i], p);
        if (d < m) {
          m = d;
          k = i;
        }
      }
      return [m, k];
    };
  /* les morceaux qui se touchent bout à bout et sans carrefour ne font qu'un */
  function souder(M) {
    M = M.filter((c) => c.length > 1);
    for (;;) {
      const N = [];
      const id = (p) => {
        let i = N.findIndex((n) => dst(n.p, p) < 6);
        if (i < 0) {
          i = N.length;
          N.push({ p, l: [] });
        }
        return N[i];
      };
      M.forEach((c, k) => {
        id(c[0]).l.push([k, 0]);
        id(c[c.length - 1]).l.push([k, 1]);
      });
      const pris = new Set(),
        neuf = [];
      for (const n of N) {
        if (n.l.length !== 2) continue;
        const [[a, ea], [b, eb]] = n.l;
        if (a === b || pris.has(a) || pris.has(b)) continue;
        pris.add(a);
        pris.add(b);
        neuf.push((ea ? M[a] : [...M[a]].reverse()).concat((eb ? [...M[b]].reverse() : M[b]).slice(1)));
      }
      if (!neuf.length) return M;
      M = M.filter((_, k) => !pris.has(k)).concat(neuf);
    }
  }
  /* un seul tracé à partir de morceaux ; trous = ce qui manque entre eux. null si trop décousu pour être suivi */
  function assembler(M) {
    M = souder(M);
    if (!M.length) return null;
    M.sort((a, b) => lg(b) - lg(a));
    const T_ = new Set(),
      colle = (a, b) => {
        const d = dst(a[a.length - 1], b[0]);
        if (d > TROU) T_.add(cleP(a[a.length - 1], b[0]));
        return a.concat(d < 1 ? b.slice(1) : b);
      };
    let c = M.shift(),
      n = 0;
    while (M.length && n++ < 300) {
      let B = null;
      const cf = clos(c);
      M.forEach((m, k) => {
        const mf = clos(m);
        if (cf && mf) {
          for (const p of m.filter((_, i) => i % 4 === 0)) {
            const [d, i] = pres(c, p);
            if (!B || d < B.d) B = { d, k, i, j: m.indexOf(p), t: "88" };
          }
        } else if (cf)
          for (const e of [0, 1]) {
            const [d, i] = pres(c, bouts(m)[e]);
            if (!B || d < B.d) B = { d, k, i, e, t: "queue" };
          }
        else if (mf)
          for (const e of [0, 1]) {
            const [d, j] = pres(m, bouts(c)[e]);
            if (!B || d < B.d) B = { d, k, j, e, t: "boucle" };
          }
        else
          for (const e of [0, 1])
            for (const g of [0, 1]) {
              const d = dst(bouts(c)[e], bouts(m)[g]);
              if (!B || d < B.d) B = { d, k, e, g, t: "bout" };
            }
      });
      const m = M.splice(B.k, 1)[0];
      if (B.d > 1000) {
        if (lg(m) > lg(c) * 0.12) return null;
        continue;
      }
      if (B.t === "88") {
        const a = tourne(c, B.i);
        c = colle(colle(a, tourne(m, B.j)), [a[0]]);
      } else if (B.t === "queue") {
        if (pres(c, bouts(m)[1 - B.e])[0] < 40) continue;
        if (lg(m) > lg(c) * 0.35) continue;
        const q = B.e ? m : [...m].reverse();
        c = colle(colle(q, tourne(c, B.i)), [...q].reverse());
      } else if (B.t === "boucle") {
        const q = B.e ? c : [...c].reverse(),
          o = colle(q, tourne(m, B.j));
        c = lg(q) < lg(m) * 0.6 && !M.length ? colle(o, [...q].reverse()) : o;
      } else {
        const a = B.e ? c : [...c].reverse(),
          b = B.g ? [...m].reverse() : m;
        c = colle(a, b);
      }
    }
    let L = lg(c);
    const e = dst(c[0], c[c.length - 1]);
    let boucle = e < TROU;
    if (!boucle && e < Math.min(900, L * 0.13)) {
      c = colle(c, [c[0]]);
      boucle = true;
    } else if (boucle && e > 1) c = c.concat([c[0]]);
    let trou = 0;
    for (let i = 1; i < c.length; i++) if (T_.has(cleP(c[i - 1], c[i]))) trou += dst(c[i - 1], c[i]);
    L = lg(c);
    return trou > L * 0.16 ? null : { g: c, L, boucle, trou, T: T_ };
  }
  const titre = (s) => {
    s = (s || "")
      .replace(/["«»]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^Pr\s?(\d)/, "PR $1");
    return s ? maj1(s).slice(0, 70) : "";
  };
  async function ign(p, c) {
    const r = RAY[p] + (FAM[p] === "pied" ? 6 : 10),
      dy = r / 111.3,
      dx = dy / Math.cos((c[0] * Math.PI) / 180),
      x0 = (c[1] - dx).toFixed(4),
      x1 = (c[1] + dx).toFixed(4),
      y0 = (c[0] - dy).toFixed(4),
      y1 = (c[0] + dy).toFixed(4),
      q = `nature LIKE '%${FAM[p] === "pied" ? "pédestre" : "cyclable"}%' AND WITHIN(geometrie,SRID=4326;POLYGON((${x0} ${y0},${x1} ${y0},${x1} ${y1},${x0} ${y1},${x0} ${y0})))`;
    const j = await appel(
      `${WFS}&TYPENAMES=BDTOPO_V3:itineraire_autre&COUNT=600&SRSNAME=EPSG:4326&PROPERTYNAME=cleabs,nature_detaillee,toponyme,date_de_confirmation,date_modification,geometrie&CQL_FILTER=${encodeURIComponent(q)}`,
      {},
      20000,
      2,
    );
    return (j.features || [])
      .filter(
        (f) =>
          f.geometry &&
          !(p === "rou" && /verte|VTT/.test(f.properties.nature_detaillee || "")) &&
          !(p === "vtc" && /VTT/.test(f.properties.nature_detaillee || "")),
      )
      .map((f) => {
        const P = f.properties,
          g = f.geometry,
          M = (g.type === "LineString" ? [g.coordinates] : g.coordinates).map((l) => l.map((q) => [q[1], q[0]])),
          d = (P.date_de_confirmation || P.date_modification || "").slice(0, 4);
        return { k: P.cleabs, nom: titre(P.toponyme), M, src: "IGN", an: d, g2: P.nature_detaillee || "" };
      });
  }
  /* OpenStreetMap en deux temps : l'emprise d'abord, pour ne pas télécharger un GR entier */
  async function osmR(p, c) {
    const R = RAY[p] * 1000,
      rt = { pied: p === "course" ? "hiking|foot|running" : "hiking|foot", vtt: "mtb", velo: "bicycle" }[FAM[p]],
      s = await overpass(
        `[out:json][timeout:25];rel[type=route][route~"^(${rt})$"][network!~"^[in][wc]n$"](around:${R},${c[0].toFixed(4)},${c[1].toFixed(4)});out tags bb;`,
      ),
      max = (RAY[p] + 12) * 1000,
      ids = (s.elements || [])
        .filter((e) => e.bounds && dst([e.bounds.minlat, e.bounds.minlon], [e.bounds.maxlat, e.bounds.maxlon]) < max)
        .map((e) => e.id)
        .slice(0, 150);
    if (!ids.length) return [];
    const j = await overpass(`[out:json][timeout:40];rel(id:${ids.join(",")});out geom;`);
    return (j.elements || [])
      .filter((e) => e.type === "relation" && e.members && ids.includes(e.id))
      .map((e) => {
        const t = e.tags || {};
        return {
          k: "r" + e.id,
          nom: titre(t.name || (t.from && t.to ? t.from + " – " + t.to : "")),
          M: e.members
            .filter((m) => m.type === "way" && m.geometry && !/altern|excurs|approach|connect|link/.test(m.role || ""))
            .map((m) => m.geometry.filter(Boolean).map((q) => [q.lat, q.lon])),
          src: "OSM",
          id: e.id,
          an: "",
        };
      });
  }
  /* deux sources, un même chemin : on garde la version la plus complète */
  const memes = (a, b) => {
      if (Math.abs(a.L / b.L - 1) > 0.25) return false;
      const s = Math.max(1, Math.floor(a.g.length / 24));
      let n = 0,
        k = 0;
      for (let i = 0; i < a.g.length; i += s) {
        n++;
        let m = 1e9;
        for (let j = 1; j < b.g.length && m > 45; j++) m = Math.min(m, surSeg(a.g[i], b.g[j - 1], b.g[j]));
        if (m <= 45) k++;
      }
      return k / n > 0.8;
    },
    surSeg = (p, a, b) => {
      const kx = Math.cos((p[0] * Math.PI) / 180) * 111320,
        ky = 110570,
        x = (a[1] - p[1]) * kx,
        y = (a[0] - p[0]) * ky,
        u = (b[1] - a[1]) * kx,
        v = (b[0] - a[0]) * ky,
        t = Math.max(0, Math.min(1, -(x * u + y * v) / (u * u + v * v || 1)));
      return Math.hypot(x + t * u, y + t * v);
    };
  function preparer(R, c, p) {
    const o = [];
    for (const r of R) {
      const a = assembler(r.M);
      if (!a || a.L < 1500 || a.L > 160000) continue;
      if (!r.nom && !a.boucle) continue;
      let g = a.g,
        d;
      if (a.boucle) {
        const [m, i] = pres(g, c);
        if (m < 800 && i) g = tourne(g, i);
        d = dst(g[0], c);
      } else {
        if (dst(g[g.length - 1], c) < dst(g[0], c)) g = [...g].reverse();
        d = dst(g[0], c);
      }
      if (d > RAY[p] * 1000) continue;
      o.push({
        k: r.k,
        nom: r.nom || "Circuit balisé",
        anonyme: !r.nom,
        g,
        L: lg(g),
        boucle: a.boucle,
        trou: Math.round(a.trou),
        T: a.T,
        d,
        src: r.src,
        id: r.id,
        an: r.an,
      });
    }
    return o;
  }
  const fusion = (A, B) => {
    const o = [...A];
    for (const b of B) {
      const i = o.findIndex((a) => memes(a, b));
      if (i < 0) o.push(b);
      else if ((o[i].anonyme && !b.anonyme) || (o[i].trou > b.trou + 200 && !b.anonyme)) o[i] = b;
    }
    return o.sort((a, b) => a.d - b.d);
  };
  /* fiches officielles des offices de tourisme (DATAtourisme, Licence Ouverte) : lien et description, pas de tracé */
  async function officielles(p, c) {
    const r = RAY[p] / 111.3,
      k = Math.cos((c[0] * Math.PI) / 180),
      S = [];
    for (let y = Math.floor((c[0] - r) * 2); y <= Math.floor((c[0] + r) * 2); y++)
      for (let x = Math.floor((c[1] - r / k) * 2); x <= Math.floor((c[1] + r / k) * 2); x++) S.push(y + "_" + x);
    const l = (await Promise.all(S.map((n) => appel(`officiels/${n}.json`, {}, 9000, 1).catch(() => [])))).flat(),
      bon = { pied: (t) => t & 1, vtt: (t) => t & 4, velo: (t) => t & 2 && !(t & 4) }[FAM[p]];
    return l
      .filter((o) => Array.isArray(o) && bon(o[3]) && /^https?:/.test(o[4]))
      .map((o) => ({ nom: titre(o[0]), p: [o[1], o[2]], u: o[4], txt: o[5] || "", d: dst(c, [o[1], o[2]]) }))
      .filter((o) => o.d < RAY[p] * 1000)
      .sort((a, b) => a.d - b.d);
  }
  const VIDE =
      /^(circuit|sentier|chemin|boucle|balade|parcours|pedestre|randonnee|autour|decouverte|saint|sainte|petit|grand|entre|route|grande|petite|tour|velo|detours?|sur|les|des|aux|dans|par|sous|une?|the|pied|bois|eau|lac|mont)$/,
    motsN = (s) =>
      new Set(
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length > 2 && !VIDE.test(w)),
      ),
    numero = (s) => {
      const m = /\bPR\s*(?:n\s*°\s*)?0*(\d+)/i.exec(s);
      if (m) return "pr" + m[1];
      const q = /(?:^|\s|°)0*(\d{1,2})(?=\s|$|,)/.exec(s);
      return q && "n" + q[1];
    };
  function rapprocher(e) {
    if (!e.off) return;
    for (const o of e.off) o.b = null;
    for (const b of e.l) b.off = null;
    for (const o of e.off) {
      let B = null;
      const A = motsN(
          o.nom +
            " " +
            decodeURIComponent(
              o.u
                .split("/")
                .pop()
                .replace(/%(?![0-9a-f]{2})/gi, ""),
            ).replace(/[-_]/g, " "),
        ),
        no = numero(o.nom);
      for (const b of e.l) {
        if (b.off || b.anonyme) continue;
        const m = pres(b.g, o.p)[0];
        if (m > 1500) continue;
        const w = [...motsN(b.nom)],
          c = w.filter((x) => A.has(x)).length,
          nb = numero(b.nom),
          s = nb && no ? (nb === no && (c || nb[0] === "p") ? 3 : 0) : w.length ? (c / w.length) * 2 : 0;
        if (s >= 1 && (!B || s > B.s)) B = { s, b };
      }
      if (B) {
        B.b.off = o;
        o.b = B.b;
      }
    }
  }
  /* {l, ign, osm} : la liste se complète quand OpenStreetMap répond */
  function charger(p, c) {
    if (!FAM[p]) return null;
    const k = p + c.map((v) => v.toFixed(3));
    let e = cache.get(k);
    if (e) return e;
    e = { l: [], c, p };
    cache.set(k, e);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
    e.offp = officielles(p, c).catch(() => []);
    e.ign = ign(p, c)
      .then(async (r) => {
        e.l = fusion(preparer(r, c, p), e.l);
        e.off = await e.offp;
        rapprocher(e);
      })
      .catch(() => {
        e.ko = 1;
      });
    e.osm = osmR(p, c)
      .then(async (r) => {
        e.l = fusion(e.l, preparer(r, c, p));
        e.off = await e.offp;
        rapprocher(e);
      })
      .catch(() => {
        e.ko2 = 1;
      });
    e.tout = Promise.all([e.ign, e.osm]).then(() => {
      if (e.ko || e.ko2) cache.delete(k);
      return e;
    });
    return e;
  }
  /* ceux qui répondent à la demande : bonne distance d'abord, puis proximité ; déjà montrés en dernier */
  function choisir(e, o, vus) {
    const ok = (b) => {
      if (o.fin) return !b.boucle && dst(b.g[0], o.pt) < 1500 && dst(b.g[b.g.length - 1], o.fin) < 1500;
      if (!b.boucle || (o.via && pres(b.g, o.via)[0] > 300)) return false;
      return Math.abs(b.L / 1000 / o.km - 1) <= 0.4;
    };
    const note = (b) =>
      Math.abs(b.L / 1000 / o.km - 1) * 2 +
      (b.d / 1000 / RAY[e.p]) * 1.3 +
      (b.trou ? 0.35 : 0) +
      (b.anonyme ? 0.3 : 0) +
      (vus.has(b.k) ? 5 : 0);
    return e.l.filter(ok).sort((a, b) => note(a) - note(b));
  }
  /* la fiche complète quand le terrain est chargé ; sinon distance, relief et profil */
  async function ouvrir(b, p) {
    let g = b.g.map((q) => [q[0], q[1], NaN]),
      trou = b.trou;
    const dedans = T && G && g.every((q, i) => i % 6 || couvre(T.b, q, 0));
    if (trou && dedans) {
      const F = couts(),
        ok = (e) => isFinite(F[e]),
        o = [g[0]];
      trou = 0;
      for (let i = 1; i < g.length; i++) {
        const a = g[i - 1],
          z = g[i];
        if (b.T.has(cleP(a, z))) {
          const d = dst(a, z),
            s = snap(a[0], a[1], 60, ok),
            t = snap(z[0], z[1], 60, ok),
            r = s && t && route(s, t, F),
            c = r && r.length ? coords(r) : null;
          if (c && lg(c) < d * 2.2 + 150) o.push(...c.map((q) => [q[0], q[1], NaN]));
          else trou += Math.round(d);
        }
        o.push(z);
      }
      g = o;
    }
    const D = cumul(g);
    const [alt, co] = await Promise.all([
      altitudes(g, D),
      dedans ? [] : geo(`communes?lat=${g[0][0].toFixed(5)}&lon=${g[0][1].toFixed(5)}&fields=nom`).catch(() => []),
    ]);
    let f = null;
    if (dedans && alt) {
      const P = [{ free: g }],
        A = analyse(P, [p], poids());
      if (A) {
        f = figer(P, p, A);
        f.vir = viragesTrace(g, D);
        f.nom = b.nom;
        f.bois = f.bois || 0;
      }
    }
    if (!f) {
      f = tracer(g, D, b.nom, p, alt, co[0] ? co[0].nom : "");
      f.terrN = co[0] ? co[0].nom : "Parcours balisé";
    }
    f.id = null;
    f.bal = {
      k: b.k,
      src: b.src,
      id: b.id,
      an: b.an,
      trou,
      d: Math.round(b.d),
      ouv: !b.boucle,
      off: b.off ? { u: b.off.u, txt: b.off.txt } : null,
    };
    return f;
  }
  /* un balisé après chaque boucle inventée, la première place reste à Trace */
  const meler = (L, B) => {
    const o = L.slice(0, 1),
      r = L.slice(1),
      b = [...B];
    if (!o.length) return b;
    while (r.length || b.length) {
      if (b.length) o.push(b.shift());
      if (r.length) o.push(r.shift());
    }
    return o;
  };
  const attends = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  async function pour(fil, up, vus) {
    const e = charger(fil.p, fil.pt);
    if (!e) return [];
    await attends(e.ign, 6000);
    await attends(e.osm, 1200);
    const C = choisir(e, { km: fil.km, pt: fil.pt, fin: fil.fin && fil.fin.p, via: fil.via && fil.via.p }, vus).slice(
        0,
        up ? 6 : 3,
      ),
      F = ((await attends(Promise.all(C.map((b) => ouvrir(b, fil.p).catch(() => null))), 12000)) || [])
        .filter((f) => f && (!up || f.up <= up * 1.5))
        .slice(0, 3);
    return F;
  }
  const detail = (b) =>
    [
      km(b.L) + " km",
      b.boucle ? "" : "aller simple",
      b.d > 300 ? "à " + mt(b.d) : "tout près",
      b.trou > 200 ? "tracé incomplet" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  /* tous ceux du coin, du plus près au plus loin */
  async function liste(f0) {
    const e = charger(f0.p, f0.pt),
      d = fenetre("Parcours balisés", '<p class="mut" id="ble">On les rassemble…</p><div id="bll"></div>'),
      peint = (fini) => {
        if (!d.open || !d.querySelector("#bll")) return;
        const l = e.l.slice(0, 80);
        d.querySelector("#ble").textContent = l.length
          ? `${l.length} ${estVelo(f0.p) ? "à vélo" : "à pied"} à moins de ${RAY[f0.p]} km, du plus près au plus loin.`
          : (e.off || []).length
            ? "Aucun tracé libre ici, mais des fiches officielles existent."
            : fini
              ? e.ko
                ? "Le service ne répond pas. Réessayez dans un moment."
                : "Aucun parcours balisé connu dans ce secteur."
              : "On les rassemble…";
        d.querySelector("#bll").innerHTML = l.length
          ? `<div class="cd">${l.map((b, i) => `<button class="li ch84" data-k="${i}">${apercu({ g: b.g, runs: [{ k: 0, c: b.g }] }, 84, 70)}<span><b>${esc(b.nom)}</b><small>${detail(b)}</small></span>${svg(IC.chev, "chev")}</button>`).join("")}</div>`
          : "";
        const au = (e.off || []).filter((o) => !o.b).slice(0, 40);
        if (au.length)
          d.querySelector("#bll").innerHTML +=
            `<h3>Sur les sites officiels</h3><p class="mut" style="margin:-4px 2px 10px">Le tracé n'est pas libre : la fiche s'ouvre chez l'office de tourisme. Si elle propose un GPX, importez-le dans Mes traces.</p><div class="cd">${au.map((o) => `<a class="li" href="${esc(o.u)}" target="_blank" rel="noopener"><span style="color:var(--a)">${svg(IC.pano)}</span><span><b>${esc(o.nom)}</b><small>${o.d > 300 ? "À " + mt(o.d) : "Tout près"} · ${esc(hote(o.u))}</small></span>${svg(IC.chev, "chev")}</a>`).join("")}</div>`;
        d.querySelectorAll("[data-k]").forEach(
          (x) =>
            (x.onclick = async () => {
              const n = ++jeton,
                b = l[x.dataset.k];
              d.close();
              attente("On ouvre le parcours");
              const f = await ouvrir(b, f0.p).catch(() => null);
              if (n !== jeton) return;
              finAttente();
              f ? voir(f, "accueil") : toast("Ce parcours ne s'ouvre pas pour le moment.");
            }),
        );
      };
    if (!e) return;
    peint();
    await e.ign;
    peint(true);
    const n = e.l.length;
    await e.osm;
    if (e.l.length !== n || e.ko) peint(true);
  }
  const hote = (u) => {
      try {
        const h = new URL(u).host.replace(/^www\./, "");
        return /loopi-velo\.fr$/.test(h) ? "Loopi" : h;
      } catch (e) {
        return "";
      }
    },
    compte = (e) => e.l.length + (e.off || []).filter((o) => !o.b).length;
  const ligne = (f) =>
    f.nbal
      ? `<button class="li" id="fbal"><span style="color:var(--a)">${svg(IC.pano)}</span><span><b>Les parcours balisés du coin</b><small>${f.nbal} à moins de ${RAY[f.p]} km</small></span>${svg(IC.chev, "chev")}</button>`
      : "";
  const source = (f) => {
    const b = f.bal;
    return `<div class="cd"><div class="li"><span style="color:var(--a)">${svg(IC.pano)}</span><span><b>Parcours balisé existant</b><small>${b.src === "IGN" ? `Source : IGN${b.an ? ", relevé de " + b.an : ""}` : "Source : contributeurs OpenStreetMap"}</small></span><span></span></div>${b.off ? `<a class="li" href="${esc(b.off.u)}" target="_blank" rel="noopener"><span style="color:var(--a)">${svg(IC.ville)}</span><span><b>Fiche officielle sur ${esc(hote(b.off.u))}</b><small>${esc(b.off.txt || "Description et informations pratiques")}</small></span>${svg(IC.chev, "chev")}</a>` : ""}</div>`;
  };
  return { compte, charger, pour, choisir, meler, liste, ligne, source, ouvrir, assembler, preparer, fusion, cache, RAY };
})();
