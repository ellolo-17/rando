/* Les parcours clés de Trace. Chaque test part d'une appli vide, sans réseau sauf mention contraire. */
import assert from "node:assert/strict";
import { boucle, importer, ouvrir, restaurer, sauvegarde } from "./outils.mjs";

export const TESTS = [];
const test = (nom, f, o = {}) =>
  TESTS.push({
    nom,
    ...o,
    f: async (B) => {
      const A = await ouvrir(B, o);
      try {
        await f(A, B);
        if (!o.tolere) assert.deepEqual(A.err, [], "erreurs dans la page");
      } finally {
        await A.cx.close();
      }
    },
  });
const points = (p) => p.evaluate(() => vu.g.map((q) => [q[0], q[1]]));
const va = async (A, q, dla = 0, ms = 350) => {
  await A.p.evaluate(() => (localStorage.saut = +(localStorage.saut || 0) + 15000));
  await A.cx.setGeolocation({ latitude: q[0] + dla, longitude: q[1], accuracy: 8 });
  await A.W(ms);
};
const consigne = (p) => p.evaluate(() => ({ t: $("#gh").innerText.replace(/\n/g, " | "), c: $("#gh").className }));
/* une trace avec deux nages, construite à la main */
const nager = (p) =>
  p.evaluate(() => {
    vu.prat = ["swim"];
    baigner(vu, [
      [40, 60],
      [120, 150],
    ]);
    vu.imp = false;
    vu.strict = 300;
    vu.acc = [[...vu.g[40].slice(0, 2), "cale", "Cale du port", 2]];
    fiche();
    return { nage: vu.nage, duree: vu.duree };
  });

test("ouverture : accueil, puis recherche, sans erreur", async ({ p }) => {
  assert.equal(await p.evaluate(() => document.body.dataset.v), "bienvenue");
  await p.tap("#bgo");
  assert.equal(await p.evaluate(() => document.body.dataset.v), "accueil");
  for (const t of ["dessin", "traces", "explorer"]) await p.tap(`#tabs [data-t=${t}]`);
  assert.equal(await p.getAttribute("[data-t=explorer]", "aria-current"), "page");
});

test("GPX : normal, sans altitude, coupé, vide, illisible, nom piégé", async ({ p }) => {
  const a = await importer(p, boucle());
  assert.ok(Math.abs(a.L - 8300) < 100 && a.up > 30, JSON.stringify(a));
  assert.ok((await importer(p, boucle(200, { ele: false }))).L > 8000);
  assert.ok((await importer(p, boucle(200, { fin: "" }))).L > 8000);
  assert.match((await importer(p, "<gpx></gpx>")).refus, /pas de tracé/);
  assert.match((await importer(p, "\0\x01rien")).refus, /pas un GPX/);
  assert.equal(
    (await importer(p, boucle(50, { nom: "&lt;img src=x onerror=window.XS=1&gt; &amp; co" }))).nom,
    "<img src=x onerror=window.XS=1> & co",
  );
  assert.equal(await p.evaluate(() => window.XS), undefined);
});

test("GPX : 60 000 points en moins de 6 secondes", async ({ p }) => {
  const t = Date.now();
  assert.ok((await importer(p, boucle(60000, { R: 0.3 }))).L > 2e5);
  assert.ok(Date.now() - t < 6000, `${Date.now() - t} ms`);
});

test("sauvegarde : aller-retour complet, réglages compris", async ({ p }) => {
  await importer(p, boucle());
  await p.evaluate(() => ((st.p = "course"), (st.al = { course: 13 }), (st.theme = "clair"), (itis[0].obj = 0.7)));
  const j = await sauvegarde(p);
  await p.evaluate(() => ((itis = []), (st.p = "pied"), delete st.al, (st.theme = "")));
  const r = await restaurer(p, j);
  assert.equal(r.n, 1);
  assert.deepEqual(await p.evaluate(() => [st.p, st.al.course, st.theme, itis[0].obj, PRAT.course.v]), [
    "course",
    13,
    "clair",
    0.7,
    13,
  ]);
  assert.match((await restaurer(p, j)).msg, /déjà là/);
  assert.match((await restaurer(p, "{}")).msg, /pas une sauvegarde/);
});

test("sauvegarde : les réglages déjà choisis ne sont pas écrasés", async ({ p }) => {
  await importer(p, boucle());
  const j = await sauvegarde(p);
  j.itis[0].id = 7;
  j.reglages.al = { course: 15, pied: 5 };
  j.reglages.p = "vtt";
  await p.evaluate(() => ((st.p = "course"), (st.al = { course: 12 })));
  await restaurer(p, j);
  assert.deepEqual(await p.evaluate(() => [st.p, st.al]), ["course", { course: 12, pied: 5 }]);
});

test("sauvegarde piégée : aucun code ne s'exécute", async ({ p }) => {
  await importer(p, boucle());
  const j = await sauvegarde(p),
    M = '<img src=x onerror="window.XB=1"><script>window.XB=1</scr' + "ipt>",
    f = j.itis[0];
  Object.assign(f, { id: 5, mini: M, nom: M, terrN: M, coms: [M], manque: [M], L: 8000 });
  f.poi = [{ c: "eau", n: M, sub: M, la: 45.75, lo: -0.63, d: 10, off: M, w: 3, link: "javascript:window.XB=1" }];
  f.bal = { k: M, src: M, id: M, an: M, trou: M, off: { u: "javascript:1", txt: M } };
  f.up = M;
  j.sorties = [{ id: M, t: 1, L: 10, g: "x" }];
  assert.equal((await restaurer(p, j)).n, 2);
  for (const i of [0, 1]) await p.evaluate((i) => (voir(itis[i], "traces"), exporter(itis[i]), $("#dlg").close()), i);
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.XB), undefined);
  assert.equal(await p.evaluate(() => $$("#corps script, #liste script").length), 0);
});

test("trace abîmée gardée sur le téléphone : l'appli s'ouvre et la met de côté", async ({ p, W, err }) => {
  await importer(p, boucle());
  await p.evaluate(async () => {
    await kv("itis", [
      { id: 9, g: "rien" },
      null,
      {
        id: 3,
        g: [
          [45, 0, 1],
          [45.1, 0, 1],
        ],
      },
      ...itis,
    ]);
    await kv("sorties", [{ id: "a", g: 5 }]);
    await kv("fil", { v: VERSION_DONNEES, p: "pied", km: 5, l: [{}], nom: "x" });
  });
  await p.reload();
  await W(900);
  assert.deepEqual(await p.evaluate(() => [document.body.dataset.v, itis.length, ecartees.length, found.length]), [
    "bienvenue",
    2,
    3,
    0,
  ]);
  await p.tap("#bgo");
  await p.tap("[data-t=traces]");
  assert.equal(await p.evaluate(() => $$("#liste .tr").length), 2);
  await p.reload();
  await W(700);
  assert.deepEqual(await p.evaluate(() => [itis.length, ecartees.length]), [2, 3]);
  assert.deepEqual(err, []);
});

test("rappel de sauvegarde après cinq traces", async ({ p }) => {
  await importer(p, boucle());
  await p.evaluate(() => mesTraces());
  assert.equal(await p.$("#rps"), null);
  await p.evaluate(() => {
    for (let i = 0; i < 5; i++) itis.push({ ...structuredClone(itis[0]), id: 100 + i });
    mesTraces();
  });
  assert.ok(await p.$("#rps"));
  await p.tap("#rpt");
  assert.equal(await p.$("#rps"), null);
});

test("lien partagé d'un swimrun : nages, consignes et avertissements arrivent", async ({ p, cx }) => {
  await importer(p, boucle());
  const a = await nager(p),
    u = await p.evaluate(() => lienDe(vu)),
    q = await cx.newPage();
  assert.ok(u.length < 3600);
  await q.goto(u);
  await q.waitForFunction(() => window.vu || (typeof vu !== "undefined" && vu));
  const b = await q.evaluate(() => ({
    nage: vu.nage,
    duree: vu.duree,
    v: vu.vir.filter((v) => /Nage|Sortie/.test(v.t)).map((v) => v.t),
    al: alertes(vu).join(" "),
    acc: vu.acc.length,
  }));
  assert.ok(Math.abs(b.nage - a.nage) < 30, `${a.nage} ${b.nage}`);
  assert.ok(Math.abs(b.duree - a.duree) < 0.05, `${a.duree} ${b.duree}`);
  assert.deepEqual(b.v, ["Nage", "Sortie", "Nage", "Sortie"]);
  assert.match(b.al, /à la nage : vérifiez/);
  assert.match(b.al, /site naturel protégé/);
  assert.equal(b.acc, 1);
});

test("lien partagé : ancien format lu, lien abîmé refusé", async ({ p, W }) => {
  await importer(p, boucle());
  const u = await p.evaluate(async () => {
    const s = vu.g;
    let a = [0, 0, 0],
      t = "";
    for (const c of s) {
      const q = [Math.round(c[0] * 1e5), Math.round(c[1] * 1e5), Math.round(c[2])];
      for (let k = 0; k < 3; k++) t += enc1(q[k] - a[k]);
      a = q;
    }
    return "n" + b64(new TextEncoder().encode(JSON.stringify([1, "course", "Ancienne", t, null, 8300])));
  });
  await p.evaluate((u) => (location.hash = "t=" + u), u);
  await p.waitForFunction(() => vu && vu.recu);
  assert.equal(await p.evaluate(() => vu.nom), "Ancienne");
  await p.evaluate(() => (($("#toast").hidden = true), (location.hash = "t=cAAAA")));
  await W(400);
  assert.match(await p.evaluate(() => $("#toast").textContent), /incomplet/);
});

test(
  "guidage : consignes, sortie du tracé, départ sans alerte rouge, carnet",
  async (A) => {
    const { p } = A;
    await importer(p, boucle(200, { R: 0.012 }));
    const g = await points(p);
    await A.cx.setGeolocation({ latitude: g[0][0], longitude: g[0][1] - 0.002, accuracy: 8 });
    await p.evaluate(() => $("#ds").click());
    assert.match(await p.evaluate(() => $("#dlg").innerText), /Gardez l'écran allumé/);
    await p.tap("#pg");
    await A.W(500);
    let c = await consigne(p);
    assert.match(c.t, /Rejoignez le tracé/);
    assert.equal(c.c, "calme");
    for (let i = 0; i < 24; i += 3) await va(A, g[i], 0, 200);
    c = await consigne(p);
    assert.equal(c.c, "");
    for (let k = 0; k < 4; k++) await va(A, g[24], 0.0012 + k * 1e-5, 250);
    c = await consigne(p);
    assert.match(c.t, /Hors du tracé/);
    assert.equal(c.c, "hors");
    await p.tap("#gx");
    await p.waitForSelector("#ca");
    await p.tap("#ca");
    await A.W(300);
    const s = await p.evaluate(() => sorties[0]);
    assert.ok(s.tr && s.L > 700 && s.L < 1800, JSON.stringify(s));
    assert.equal(await p.evaluate(() => kv("encours").then((v) => v ?? null)), null);
  },
  { cx: { geolocation: { latitude: 45.75, longitude: -0.632, accuracy: 8 } } },
);

test("adversaire virtuel : réglage, départ, écart, arrivée", async (A) => {
  const { p } = A;
  await p.evaluate(() => (st.p = "course"));
  await importer(p, boucle(200));
  await p.evaluate(() => {
    st.vuEcran = true;
    fiche();
    $("#dob").click();
  });
  await p.evaluate(() => (($("#or").value = 12), $("#or").oninput()));
  assert.match(await p.evaluate(() => $("#ot").textContent + " " + $("#om").textContent), /12,0 km\/h 5:0\d \/km · 41 min/);
  await p.evaluate(() => $("#dlg [data-v=t]").click());
  assert.match(await p.evaluate(() => $("#ot").textContent), /41 min/);
  await p.evaluate(() => $("#oo").click());
  assert.ok(await p.evaluate(() => [0, 500, 4000, 8000].every((m) => Math.abs(metre(vu, partTemps(vu, m)) - m) < 1)));
  const g = await points(p),
    bande = () => p.evaluate(() => $("#gd").innerText.replace(/\n/g, " "));
  await va(A, g[0]);
  await p.evaluate(() => $("#ds").click());
  await A.W(400);
  /* une minute d'attente au départ : l'adversaire attend aussi */
  for (let i = 0; i < 4; i++) await va(A, [g[0][0] + i * 1e-5, g[0][1]], 0, 250);
  assert.match(await bande(), /Adversaire prêt/);
  assert.equal(await p.evaluate(() => L_.adv.getLayers().length), 1);
  /* 124 m toutes les 15 s, soit 30 km/h : devant */
  for (let i = 3; i <= 30; i += 3) await va(A, g[i], 0, 180);
  assert.match(await bande(), /d'avance/);
  assert.ok(await p.evaluate(() => $("#gd").classList.contains("av")));
  const a = await p.evaluate(() => {
    const m = $("#gd b").textContent.match(/(\d+) min (\d+)/);
    return +m[1] * 60 + +m[2];
  });
  assert.ok(a > 190 && a < 260, `${a}`);
  /* cinq minutes d'arrêt : derrière */
  await p.evaluate(() => (localStorage.saut = +localStorage.saut + 3e5));
  await va(A, g[33], 0, 300);
  assert.match(await bande(), /de retard/);
  for (let i = 40; i < 200; i += 8) await va(A, g[i], 0, 120);
  await va(A, g[199], 0, 200);
  await va(A, g[200], 0, 400);
  assert.match(await bande(), /Gagné, avec \d+ min/);
  await p.evaluate(() => $("#gx").click());
  assert.match(await p.evaluate(() => $("#dlg").innerText), /Gagné, avec/);
});

test("adversaire ajouté en route : il part à votre hauteur, et survit à une fermeture", async (A) => {
  const { p } = A;
  await p.evaluate(() => (st.p = "course"));
  await importer(p, boucle());
  const g = await points(p);
  await va(A, g[0]);
  await p.evaluate(() => ((st.vuEcran = true), garder(), $("#ds").click()));
  for (let i = 0; i <= 42; i += 3) await va(A, g[i], 0, 150);
  assert.match(await p.evaluate(() => $("#gd").innerText), /Ajouter un adversaire/);
  await p.evaluate(() => ($("#gd").click(), ($("#or").value = 12), $("#or").oninput(), $("#oo").click()));
  await A.W(200);
  assert.match(await p.evaluate(() => $("#gd").innerText), /Au coude à coude/);
  for (let i = 45; i <= 51; i += 3) await va(A, g[i], 0, 200);
  assert.match(await p.evaluate(() => $("#gd").innerText), /^\s*(5\d s|1 min \d\d) d'avance/);
  await p.evaluate(() => garderSortie());
  await p.reload();
  await p.waitForSelector("#re");
  await p.tap("#re");
  await va(A, g[54], 0, 700);
  assert.match(await p.evaluate(() => $("#gd").innerText), /d'avance/);
});

test("forêt : un bois des deux côtés compte, une rangée d'arbres ou une lisière non", async ({ p }) => {
  const r = await p.evaluate(() => {
    const R = grille([45.7, -0.7, 45.75, -0.63]),
      q = [45.725, -0.665],
      cx = R.x(q[1]),
      essai = (f, dx, dy) => {
        const b = new Uint8Array(R.W * R.H);
        for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) b[y * R.W + x] = f((x - cx) * R.m) ? 255 : 0;
        return entreBois(R, b, q, dx, dy);
      };
    return [
      essai(() => true, 0, 1),
      essai((m) => Math.abs(m) < 60, 0, 1),
      essai((m) => m > 0, 0, 1),
      essai((m) => Math.abs(m + 12) < 10, 0, 1),
      essai((m) => m > -30, 1, 0),
      essai((m) => m > 60, 1, 0),
      arbreVu(76, 145, 41, 255),
      arbreVu(140, 215, 106, 255),
      arbreVu(0, 0, 0, 0),
    ];
  });
  assert.deepEqual(r, [true, true, false, false, true, false, 1, 0, 0]);
});

test("coupe du dénivelé : lecture au doigt, montées en grand, terrain plat honnête", async ({ p, W }) => {
  await importer(p, boucle());
  await p.evaluate(() => {
    /* une côte de 60 m sur 1 km, du km 2 au km 3 */
    const n = vu.z.length - 1;
    vu.z = vu.z.map((_, i) => Math.max(0, Math.min(60, (((i / n) * vu.L) / 1000 - 2) * 60)));
    vu.zmin = 0;
    vu.zmax = 60;
    vu = structuredClone(vu);
    fiche();
    hauteur(0.94);
    $("#cou").scrollIntoView({ block: "center" });
  });
  await W(400);
  const lu = () => p.evaluate(() => $("#lu").innerText.replace(/\n+/g, " "));
  assert.match(await lu(), /60 m point haut/);
  const b = await p.evaluate(() => {
    const r = $("#pro").getBoundingClientRect();
    return [r.left + (r.width * (32 + (326 - 36) * (2.5 / (vu.L / 1000)))) / 326, r.top + 60];
  });
  await p.mouse.click(...b);
  assert.match(await lu(), /km 2,5 sur 8,3 \+6 % ça monte (29|30|31) m altitude/);
  assert.equal(await p.evaluate(() => $$("#cou [data-m]").length), 1);
  await p.evaluate(() => $("#cou [data-m]").click());
  assert.match(await lu(), /de montée 6 % en moyenne/);
  assert.equal(await p.evaluate(() => $("#ctt").hidden), false);
  await p.evaluate(() => $("#ctt").click());
  assert.match(await lu(), /60 m point haut/);
  /* 8 m de relief ne remplissent pas la coupe */
  const r = await p.evaluate(() => hauteurs({ z: [2, 9, 4, 2], L: 9000 }, [0, 9000]));
  assert.ok(r.hi - r.lo >= 40);
});

test(
  "modifier une boucle : inverser, puis changer seulement le départ",
  async ({ p }) => {
    await p.evaluate(() => {
      onglet("explorer");
      ses.lieu = { type: "ville", nom: "Saintes", p: [45.7465, -0.633] };
      $("#go").click();
    });
    await p.waitForFunction(() => found.length && T, null, { timeout: 60000 });
    const r = await p.evaluate(async () => {
      const f = found[0],
        g = f.g[Math.floor(f.g.length / 3)],
        bout_ = () => {
          const c = coords(cur.legs.flat());
          return [c[0], c[c.length - 1]];
        };
      jeton++;
      await modifier(f);
      const av = coords(cur.legs.flat()),
        up = analyse(cur.legs.flat(), [st.p], poids());
      $("#inv").click();
      const ar = coords(cur.legs.flat()).reverse(),
        dn = analyse(cur.legs.flat(), [st.p], poids()),
        inv = {
          ecart: Math.max(...av.map((q, i) => dist(q, ar[i]))),
          n: av.length - ar.length,
          L: dn.L - up.L,
          up: dn.up - up.dn,
          sens: dist(coords(cur.legs.flat())[9], av[9]),
        };
      $("#inv").click();
      $("#dd").click();
      ajouter([g[0], g[1]]);
      const [a, b] = bout_(),
        L1 = analyse(cur.legs.flat(), [st.p], poids()).L;
      $("#ok").click();
      const nom = vu.nom,
        o = { L0: f.L, L1, pres: dist(a, g), ferme: dist(a, b), nom: nom === f.nom, inv };
      fermer();
      defaire();
      o.retour = dist(bout_()[0], f.g[0]);
      return o;
    });
    assert.ok(
      r.inv.ecart < 1 && !r.inv.n && Math.abs(r.inv.L) < 1 && Math.abs(r.inv.up) < 8 && r.inv.sens > 20,
      JSON.stringify(r.inv),
    );
    assert.ok(Math.abs(r.L1 - r.L0) < 5 && r.pres < 5 && r.ferme < 2 && r.nom && r.retour < 2, JSON.stringify(r));
  },
  { reseau: true },
);

test("anciens réglages Footing et Longue : toujours une recherche valable", async ({ p }) => {
  for (const s of ["foot", "long", "cote", ""]) {
    await p.evaluate((s) => ((st.p = "course"), (st.sea = s), formulaire()), s);
    assert.deepEqual(await p.evaluate(() => [$$("#sseg button").length, $$("#sseg [aria-pressed=true]").length]), [2, 1]);
  }
});

test("guidage interrompu : la sortie reprend où elle en était", async (A) => {
  const { p } = A;
  await importer(p, boucle());
  const g = await points(p);
  await va(A, g[0]);
  await p.evaluate(() => ((st.vuEcran = true), garder(), $("#ds").click()));
  for (let i = 0; i <= 30; i += 3) await va(A, g[i], 0, 180);
  await p.evaluate(() => garderSortie());
  const n = await p.evaluate(() => piste.length);
  await p.reload();
  await p.waitForSelector("#re");
  await p.tap("#re");
  await A.W(700);
  assert.equal(await p.evaluate(() => document.body.dataset.v), "guide");
  assert.ok((await p.evaluate(() => piste.length)) >= n && n > 5, `${n}`);
  assert.match(await p.evaluate(() => $("#gb").innerText), /1,[123] km\s+parcourus/);
});

test("GPS perdu : l'appli le dit, puis se rétablit", async (A) => {
  const { p } = A;
  await importer(p, boucle());
  const g = await points(p);
  await p.evaluate(() => {
    let ok;
    navigator.geolocation.watchPosition = (f) => ((ok = f), 1);
    navigator.geolocation.getCurrentPosition = (f, x) => x({ code: 3 });
    window.pos = (q) => ok({ coords: { latitude: q[0], longitude: q[1], accuracy: 8, altitude: null } });
    st.vuEcran = true;
    $("#ds").click();
  });
  await p.evaluate((q) => pos(q), g[0]);
  await p.evaluate(() => (localStorage.saut = 25000));
  await p.waitForFunction(() => $("#gh").innerText.includes("GPS perdu"), null, { timeout: 7000 });
  await p.evaluate((q) => pos(q), g[2]);
  assert.doesNotMatch((await consigne(p)).t, /perdu/);
});

test("carnet : la sortie de la montre remplace celle du guidage", async ({ p, W }) => {
  const t = Date.UTC(2026, 11, 20, 9);
  await p.evaluate(
    (x) => {
      const s = lireSortie(x, "", 0);
      sorties = [{ ...s, L: s.L - 300, id: "g", tr: 1 }];
      ongT = "sorties";
      return importerSorties([new File([x], "a.gpx")]);
    },
    boucle(200, { temps: t }),
  );
  await W(300);
  assert.deepEqual(await p.evaluate(() => [sorties.length, !!sorties[0].tr]), [1, false]);
});

test("mode sombre : suit l'iPhone, et se choisit à la main", async ({ p }) => {
  const nuit = () => p.evaluate(() => document.documentElement.hasAttribute("data-nuit"));
  assert.equal(await nuit(), false);
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForTimeout(200);
  assert.equal(await nuit(), true);
  await p.evaluate(() => (mesTraces(), $("#srg").click()));
  await p.tap("#dlg [data-v=clair]");
  assert.equal(await nuit(), false);
});

for (const nuit of [false, true])
  test(`lisibilité ${nuit ? "de nuit" : "de jour"} : contrastes, noms, débordements`, async ({ p, W }) => {
    await p.evaluate((n) => ((st.theme = n ? "sombre" : "clair"), theme()), nuit);
    await importer(p, boucle());
    await nager(p);
    const vues = {
      accueil: () => (reperes(), (vu = null), vue("accueil"), formulaire(), montrer()),
      envies: () => options(),
      lieu: () => choisirLieu(),
      reglages: () => reglages(),
      traces: () => ($("#dlg").close(), mesTraces()),
      sorties: () => ((ongT = "sorties"), mesTraces(), (ongT = "boucles")),
      dessin: () => dessiner(),
      fiche: () => (voir(itis[0], "traces"), hauteur(0.94)),
      bas: () => ($("#corps").scrollTop = 500),
      partage: () => exporter(vu),
      allure: () => ($("#dlg").close(), adversaire(vu)),
      guide: () => ($("#dlg").close(), suivre(itis[0])),
    };
    const mal = [];
    for (const w of [390, 320]) {
      await p.setViewportSize({ width: w, height: w === 320 ? 568 : 844 });
      for (const v in vues) {
        await p.evaluate(`(${vues[v]})()`);
        await W(330);
        for (const x of await p.evaluate(sonder)) mal.push(`${w} ${v} : ${x}`);
      }
      await p.evaluate(() => $("#gx").click());
      await p.evaluate(() => $("#dlg").open && $("#dlg").close());
    }
    assert.deepEqual([...new Set(mal)], []);
  });

test(
  "recherche réelle à Saintes : des boucles, et un écran jamais bloqué une seconde",
  async ({ p }) => {
    await p.evaluate(() => {
      window.LT = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => LT.push(Math.round(e.duration)))).observe({
        entryTypes: ["longtask"],
      });
      onglet("explorer");
      ses.lieu = { type: "ville", nom: "Saintes", p: [45.7465, -0.633] };
      $("#go").click();
    });
    await p.waitForFunction(() => fil && !fil.cours && found.length, null, { timeout: 60000 });
    assert.ok((await p.evaluate(() => found.length)) >= 3);
    const pire = await p.evaluate(() => Math.max(...LT));
    assert.ok(pire < 900, `${pire} ms`);
  },
  { reseau: true },
);

/* dans la page : ce qui se lit mal, n'a pas de nom ou dépasse */
function sonder() {
  const o = [],
    lum = (c) => {
      const f = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
    },
    par = (s) => {
      const m = s.match(/[\d.]+%?/g).map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : +v));
      return m.length < 4 ? [...m.slice(0, 3), 1] : m;
    },
    mix = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])),
    fond = document.documentElement.hasAttribute("data-nuit") ? [16, 21, 18] : [246, 246, 243],
    nom = (e) => `${e.id ? "#" + e.id : e.className || e.tagName} « ${(e.textContent || "").trim().slice(0, 24)} »`;
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg,#map,canvas,#toast")) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 1 || r.top > innerHeight - 1) continue;
    const t = document.elementFromPoint(
      Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)),
      Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)),
    );
    if (!t || !(e.contains(t) || t.contains(e))) continue;
    const cs = getComputedStyle(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest(":disabled")) {
      const L = [];
      let image = false;
      for (let x = e; x; x = x.parentElement) {
        const q = getComputedStyle(x);
        if (q.backgroundImage !== "none") image = true;
        const c = par(q.backgroundColor);
        L.push(c);
        if (c[3] >= 0.999) break;
      }
      if (!image) {
        const bg = L.reverse().reduce((b, c) => mix(c, b), fond),
          fg = mix(par(cs.color), bg),
          a = lum(fg),
          b = lum(bg),
          k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          s = parseFloat(cs.fontSize);
        if (k < (s >= 24 || (s >= 18.6 && +cs.fontWeight >= 700) ? 3 : 4.45)) o.push(`contraste ${k.toFixed(1)} ${nom(e)}`);
        if (s < 12) o.push(`texte de ${s} px ${nom(e)}`);
      }
    }
    if (e.matches("button,a[href],input,summary")) {
      const nm = e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.textContent.trim() || e.placeholder;
      if (!nm) o.push(`sans nom ${nom(e)}`);
      const plus = e.matches(".fer") ? 12 : e.matches(".int") ? 12 : 0;
      if (Math.round(r.height) + plus < 44 && !e.closest("p")) o.push(`bouton de ${Math.round(r.height)} px ${nom(e)}`);
      if (!e.matches(".fer") && e.scrollWidth > e.clientWidth + 2 && cs.overflow === "visible" && e.matches("button"))
        o.push(`texte trop long ${nom(e)}`);
    }
    if (r.right > innerWidth + 1 && !e.closest(".phs,#carrou,.hrs")) o.push(`dépasse ${nom(e)}`);
  }
  return [...new Set(o)];
}
