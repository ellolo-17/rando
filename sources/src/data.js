/* ===== Chargement d'un territoire, partout en France, à partir des services ouverts ===== */
const WFS =
  "https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326";
const WMS = "https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&CRS=EPSG:3857&STYLES=&TRANSPARENT=true";
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const MAXTR = 78000,
  VERSION_DONNEES = 8;
const pause = () => new Promise((r) => setTimeout(r));
/* dans un long calcul : rend la main à l'écran dès que 30 ms se sont écoulées */
const souffler = () => (performance.now() - souffler.t > 30 ? pause().then(() => (souffler.t = performance.now())) : null);
souffler.t = 0;
async function appel(u, o = {}, ms = 45000, essais = 2) {
  let err;
  for (let k = 0; k < essais; k++) {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(u, { ...o, signal: c.signal });
      if (!r.ok) throw new Error("Réponse " + r.status);
      return await (o.lire ? o.lire(r) : r.json());
    } catch (e) {
      err = e;
      if (navigator.onLine === false) break;
      if (k < essais - 1) await new Promise((r) => setTimeout(r, 1200));
    } finally {
      clearTimeout(t);
    }
  }
  noter(err, new URL(u, location.href).host);
  throw err;
}
const bboxWfs = (b) => `&BBOX=${[b[1], b[0], b[3], b[2]].map((v) => v.toFixed(5)).join(",")},EPSG:4326`; // b=[la0,lo0,la1,lo1]
const couche = (n, b, props = "", cnt = 5000, start = 0) =>
  `${WFS}&TYPENAMES=${n}&COUNT=${cnt}&STARTINDEX=${start}${props ? "&PROPERTYNAME=" + props : ""}${bboxWfs(b)}`;
const geo = (u) => appel("https://geo.api.gouv.fr/" + u, {}, 15000);

/* ---- choix du territoire ---- */
async function chercherTerritoire(q) {
  const e = encodeURIComponent(q),
    cp = /^\d{5}$/.test(q),
    v = (x) => (x.status === "fulfilled" ? x.value : null);
  const [c, i] = await Promise.allSettled([
    geo(`communes?${cp ? "codePostal" : "nom"}=${e}&fields=nom,code,centre,departement,population&boost=population&limit=7`),
    cp ? [] : geo(`epcis?nom=${e}&fields=nom,code,centre,population&limit=4`),
  ]);
  if (!v(c) && !v(i)) throw new Error("reseau");
  return [
    ...(v(c) || []).map((x) => ({
      type: "com",
      code: x.code,
      nom: x.nom,
      sous: x.departement ? `${x.departement.nom} (${x.departement.code})` : "",
      c: [x.centre.coordinates[1], x.centre.coordinates[0]],
    })),
    ...(v(i) || []).map((x) => ({
      type: "epci",
      code: x.code,
      nom: x.nom
        .replace(/^(CA|CC|CU|ME|METRO) /, "")
        .replace(/^"|"$/g, "")
        .replace(/"/g, ""),
      sous: "Intercommunalité",
      c: [x.centre.coordinates[1], x.centre.coordinates[0]],
    })),
  ];
}
function bboxAutour(c, km) {
  const a = km / 111.32,
    o = a / Math.cos((c[0] * Math.PI) / 180);
  return [c[0] - a, c[1] - o, c[0] + a, c[1] + o];
}
const aire = (b) => (b[2] - b[0]) * 111.32 * (b[3] - b[1]) * 111.32 * Math.cos((((b[0] + b[2]) / 2) * Math.PI) / 180);
async function definirZone(t, km) {
  if (t.type === "epci") {
    const x = await geo(`epcis/${t.code}?fields=nom,code,contour`),
      p = x.contour.type === "Polygon" ? x.contour.coordinates : x.contour.coordinates.flat();
    let b = [90, 180, -90, -180];
    for (const q of p.flat()) b = [Math.min(b[0], q[1]), Math.min(b[1], q[0]), Math.max(b[2], q[1]), Math.max(b[3], q[0])];
    return { id: "epci" + t.code, nom: t.nom, c: t.c, b: [b[0] - 0.008, b[1] - 0.011, b[2] + 0.008, b[3] + 0.011] };
  }
  return {
    id: (t.code || "gps" + t.c.map((v) => v.toFixed(2)).join("_")) + "r" + km,
    nom: t.nom,
    c: t.c,
    b: bboxAutour(t.c, km),
    km,
  };
}

/* ---- grille d'images : une seule grille pour bois, eau, cultures, relief, bruit ---- */
const RT = 6378137,
  mx = (lo) => ((lo * Math.PI) / 180) * RT,
  my = (la) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)) * RT;
function grille(b) {
  const x0 = mx(b[1]),
    x1 = mx(b[3]),
    y0 = my(b[0]),
    y1 = my(b[2]),
    k = Math.cos((((b[0] + b[2]) / 2) * Math.PI) / 180),
    res = Math.max(9 / k, Math.max(x1 - x0, y1 - y0) / 1700);
  const W = Math.ceil((x1 - x0) / res),
    H = Math.ceil((y1 - y0) / res);
  return {
    x0,
    y1,
    res,
    W,
    H,
    k,
    m: res * k,
    bb: [x0, y1 - H * res, x0 + W * res, y1],
    x: (lo) => (mx(lo) - x0) / res,
    y: (la) => (y1 - my(la)) / res,
  };
}
function toile(W, H) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  return c;
}
/* l'IGN laisse parfois une demande sans réponse : au bout de 7 s on la double, et la première arrivée gagne */
const double = (f) =>
  new Promise((ok, ko) => {
    let n = 1,
      t = 0;
    const rate = (e) => {
        if (--n) return;
        clearTimeout(t);
        ko(e);
      },
      fin = (v) => {
        clearTimeout(t);
        ok(v);
      };
    t = setTimeout(() => {
      n++;
      f().then(fin, rate);
    }, 7000);
    f().then(fin, rate);
  });
async function image(R, layer, f, ms = 50000) {
  const u = `${WMS}&LAYERS=${layer}&FORMAT=image/png&WIDTH=${R.W}&HEIGHT=${R.H}&BBOX=${R.bb.join(",")}`,
    b = await double(() => appel(u, { lire: (r) => r.blob() }, ms, ms < 5e4 ? 1 : 2));
  if (!/png/.test(b.type)) throw new Error("image");
  const im = await createImageBitmap(b),
    c = toile(R.W, R.H),
    x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, R.W, R.H).data,
    o = new Uint8Array(R.W * R.H);
  for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = f(d[j], d[j + 1], d[j + 2], d[j + 3]);
  c.width = c.height = 0;
  return o;
}
/* carte CoSIA de l'IGN, les arbres vus du ciel : feuillus et conifères, puis tout le reste */
const COSIA = [
    [76, 145, 41],
    [18, 100, 33],
    [140, 215, 106],
    [176, 130, 144],
    [222, 207, 85],
    [206, 112, 121],
    [166, 170, 183],
    [181, 195, 53],
    [51, 117, 161],
  ],
  arbreVu = (r, g, b, a) => {
    if (a < 128) return 0;
    let m = 1e9,
      k = 9;
    for (let i = 0; i < 9; i++) {
      const c = COSIA[i],
        d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
      if (d < m) {
        m = d;
        k = i;
      }
    }
    return k < 2 ? 1 : 0;
  };
/* dans les bois : du bois de chaque côté du chemin. Une lisière ou une rangée d'arbres ne suffit pas */
function entreBois(R, bois, q, dx, dy) {
  const n = Math.hypot(dx, dy);
  if (!n) return false;
  const x = R.x(q[1]),
    y = R.y(q[0]),
    /* perpendiculaire au chemin ; sur l'image, le nord est en haut */
    ux = -dy / n / R.m,
    uy = -dx / n / R.m,
    cote = (s) => {
      let k = 0;
      for (const d of [11, 19, 27]) {
        const X = Math.floor(x + s * d * ux),
          Y = Math.floor(y + s * d * uy);
        if (X >= 0 && Y >= 0 && X < R.W && Y < R.H && bois[Y * R.W + X] > 100) k++;
      }
      return k > 1;
    };
  return cote(1) && cote(-1);
}
async function relief(R) {
  const s = Math.max(1, Math.max(R.W, R.H) / 1100),
    W = Math.ceil(R.W / s),
    H = Math.ceil(R.H / s),
    u = `${WMS}&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&FORMAT=${encodeURIComponent("image/x-bil;bits=32")}&WIDTH=${W}&HEIGHT=${H}&BBOX=${R.bb.join(",")}`;
  const a = new Float32Array(await appel(u, { lire: (r) => r.arrayBuffer() }, 50000));
  if (a.length !== W * H) throw new Error("relief");
  const mer = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) {
    if (!(a[i] > 0.05)) mer[i] = 1;
    if (!(a[i] > -60 && a[i] < 5000)) a[i] = 0;
  }
  const fx = W / R.W,
    fy = H / R.H,
    Z = (la, lo) => {
      let x = R.x(lo) * fx - 0.5,
        y = R.y(la) * fy - 0.5;
      x = Math.max(0, Math.min(W - 1.001, x));
      y = Math.max(0, Math.min(H - 1.001, y));
      const i = x | 0,
        j = y | 0,
        u = x - i,
        v = y - j,
        k = j * W + i;
      return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + W] * (1 - u) + a[k + W + 1] * u) * v;
    };
  Z.mer = (x, y) => mer[Math.min(H - 1, (y * fy) | 0) * W + Math.min(W - 1, (x * fx) | 0)];
  return Z;
}
function dessin(R, f) {
  const c = toile(R.W, R.H),
    x = c.getContext("2d", { willReadFrequently: true });
  f(x);
  const d = x.getImageData(0, 0, R.W, R.H).data,
    o = new Uint8Array(R.W * R.H);
  for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = d[j + 3] > 127 ? d[j] : 0;
  c.width = c.height = 0;
  return o;
}
function chemin(x, R, l) {
  l.forEach((p, i) => (i ? x.lineTo(R.x(p[0]), R.y(p[1])) : x.moveTo(R.x(p[0]), R.y(p[1]))));
}
function polygones(R, fs) {
  return dessin(R, (x) => {
    x.fillStyle = "#fff";
    for (const f of fs) {
      const g = f.geometry;
      if (!g) continue;
      for (const p of g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []) {
        x.beginPath();
        p.forEach((r) => chemin(x, R, r));
        x.fill("evenodd");
      }
    }
  });
}
/* distance (en m, plafonnée) au pixel marqué le plus proche */
function distances(R, m) {
  const { W, H } = R,
    d = new Uint16Array(W * H).fill(60000);
  for (let i = 0; i < d.length; i++) if (m[i]) d[i] = 0;
  const a = 10,
    b = 14,
    mn = (i, v) => {
      if (v < d[i]) d[i] = v;
    };
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      if (x) mn(i, d[i - 1] + a);
      if (y) {
        mn(i, d[i - W] + a);
        if (x) mn(i, d[i - W - 1] + b);
        if (x < W - 1) mn(i, d[i - W + 1] + b);
      }
    }
  for (let y = H - 1, i = W * H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--, i--) {
      if (x < W - 1) mn(i, d[i + 1] + a);
      if (y < H - 1) {
        mn(i, d[i + W] + a);
        if (x < W - 1) mn(i, d[i + W + 1] + b);
        if (x) mn(i, d[i + W - 1] + b);
      }
    }
  return (i) => (d[i] * R.m) / 10;
}
/* part de pixels marqués dans un carré autour du point */
function densite(R, m, rayon) {
  const { W, H } = R,
    s = new Uint32Array((W + 1) * (H + 1)),
    r = Math.max(1, Math.round(rayon / R.m));
  for (let y = 0; y < H; y++) {
    let l = 0;
    for (let x = 0; x < W; x++) {
      l += m[y * W + x] ? 1 : 0;
      s[(y + 1) * (W + 1) + x + 1] = s[y * (W + 1) + x + 1] + l;
    }
  }
  return (x, y) => {
    const a = Math.max(0, x - r),
      b = Math.min(W, x + r + 1),
      c = Math.max(0, y - r),
      d = Math.min(H, y + r + 1),
      n = (b - a) * (d - c);
    return n > 0 ? (s[d * (W + 1) + b] - s[c * (W + 1) + b] - s[d * (W + 1) + a] + s[c * (W + 1) + a]) / n : 0;
  };
}

/* ---- réseau de chemins ---- */
const NAT = { Sentier: 0, Chemin: 1, "Route empierrée": 2, Escalier: 5 };
const PROPS =
  "geometrie,nature,importance,fictif,etat_de_l_objet,urbain,acces_vehicule_leger,nature_de_la_restriction,cpx_numero,nom_collaboratif_gauche";
async function troncons(b, avance) {
  const E = [],
    vu = new Set();
  const lot = async (k) => {
    const j = await appel(couche("BDTOPO_V3:troncon_de_route", b, PROPS, 5000, k), {}, 60000, 3);
    for (const f of j.features) {
      if (vu.has(f.id) || !f.geometry) continue;
      vu.add(f.id);
      const p = f.properties;
      if (["Type autoroutier", "Bretelle", "Bac ou liaison maritime"].includes(p.nature)) {
        if (p.nature === "Type autoroutier") E.push({ bruit: 1, imp: 1, c: f.geometry.coordinates });
        continue;
      }
      if (p.fictif || p.etat_de_l_objet !== "En service") continue;
      const r = p.nature_de_la_restriction,
        imp = +p.importance || 5,
        t = ["Piste cyclable", "Voie verte", "Aménagement mixte hors voie verte"].includes(r)
          ? 6
          : (NAT[p.nature] ?? (imp >= 5 ? 3 : 4));
      const cs = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
      for (const c of cs)
        E.push({
          c,
          t,
          imp: Math.min(6, imp),
          n: ((p.cpx_numero || "") + " " + (p.nom_collaboratif_gauche || "")).trim(),
          src: 0,
          urb: !!p.urbain,
          priv: p.acces_vehicule_leger === "Restreint aux ayants droit",
          s: t === 3 || t === 4 || t === 6 ? 1 : t === 2 ? 2 : 3,
          ss: 0,
        });
    }
    return j;
  };
  const j = await lot(0),
    tot = j.numberMatched || j.totalFeatures || 0;
  if (tot > MAXTR) throw Object.assign(new Error("trop"), { code: "trop", tot });
  const ks = [];
  for (let k = 5000; k < tot; k += 5000) ks.push(k);
  let fait = 1;
  avance(1 / (ks.length + 1));
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (ks.length) {
        await lot(ks.shift());
        fait++;
        avance(Math.min(1, fait / Math.ceil(tot / 5000)));
      }
    }),
  );
  return E;
}
async function osm(b) {
  const z = `(${b.map((v) => v.toFixed(5)).join(",")})`,
    q = `[out:json][timeout:50][maxsize:200000000];(way[highway~"^(path|track|footway|bridleway|cycleway|steps)$"]${z};);out body;>;out skel qt;(nwr[amenity~"^(drinking_water|toilets|shelter|fountain)$"]${z};nwr[tourism~"^(viewpoint|picnic_site|alpine_hut|wilderness_hut)$"]${z};nwr[amenity=parking][access!~"private|customers|no"]${z};nwr[natural~"^(spring|cave_entrance)$"]${z};nwr[historic~"^(wayside_cross|wayside_shrine|ruins|castle|archaeological_site|monument|mill)$"]${z};node[natural=tree][name]${z};nwr[waterway=waterfall]${z};);out body center;(nwr[leisure~"^(slipway|swimming_area|bathing_place|beach_resort)$"]${z};nwr[natural=beach]${z};nwr[waterway=access_point]${z};nwr[canoe~"put_in|egress"]${z};nwr[man_made=pier]${z};);out tags geom;`;
  return overpass(q);
}
async function overpass(q) {
  /* un second serveur prend le relais si le premier tarde */
  const un = (u) =>
      appel(
        u,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(q),
        },
        50000,
        1,
      ),
    p0 = un(OVERPASS[0]);
  p0.catch(() => {});
  await Promise.race([p0.catch(() => {}), new Promise((r) => setTimeout(r, 15000))]);
  return Promise.any([
    p0,
    ...OVERPASS.slice(1).map(
      (u, i) =>
        new Promise((ok, ko) => {
          let fini = false;
          p0.then(
            () => (fini = true),
            () => {},
          );
          setTimeout(() => (fini ? ko() : un(u).then(ok, ko)), i * 6000);
        }),
    ),
  ]);
}
const REV = {
  asphalt: 1,
  paved: 1,
  concrete: 1,
  "concrete:plates": 1,
  "concrete:lanes": 1,
  paving_stones: 1,
  sett: 1,
  cobblestone: 1,
  metal: 1,
  wood: 1,
  chipseal: 1,
  compacted: 2,
  fine_gravel: 2,
  gravel: 2,
  pebblestone: 2,
  ground: 3,
  dirt: 3,
  earth: 3,
  grass: 3,
  sand: 3,
  mud: 3,
  unpaved: 3,
  rock: 3,
  stone: 3,
  woodchips: 3,
  grass_paver: 3,
};
const OTY = { path: 0, footway: 0, bridleway: 0, track: 1, cycleway: 6, steps: 5 };
const revOsm = (t) => REV[t.surface] || { grade1: 1, grade2: 2, grade3: 3, grade4: 3, grade5: 3 }[t.tracktype] || 0;
const privOsm = (t) =>
  ["private", "no"].includes(t.foot) ||
  (["private", "no"].includes(t.access) && !["yes", "designated", "permissive"].includes(t.foot));
/* index spatial de lignes en coordonnées planes */
function index(L) {
  const C = 40,
    H = new Map(),
    add = (i) => {
      const c = L[i];
      for (let k = 1; k < c.length; k++) {
        const a = c[k - 1],
          b = c[k],
          n = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) / C) * 1.4));
        let pk = null;
        for (let j = 0; j <= n; j++) {
          const q = Math.floor((a[0] + ((b[0] - a[0]) * j) / n) / C) * 65536 + Math.floor((a[1] + ((b[1] - a[1]) * j) / n) / C);
          if (q === pk) continue;
          pk = q;
          let l = H.get(q);
          if (!l) H.set(q, (l = []));
          l.push(i, k);
        }
      }
    };
  L.forEach((_, i) => add(i));
  return {
    add,
    pres(x, y, r, ok, dir) {
      let best = null;
      const cx = Math.floor(x / C),
        cy = Math.floor(y / C);
      for (let u = -1; u < 2; u++)
        for (let v = -1; v < 2; v++) {
          const l = H.get((cx + u) * 65536 + cy + v);
          if (l)
            for (let q = 0; q < l.length; q += 2) {
              const i = l[q],
                k = l[q + 1];
              if (ok && !ok(i)) continue;
              const a = L[i][k - 1],
                b = L[i][k],
                dx = b[0] - a[0],
                dy = b[1] - a[1],
                n = dx * dx + dy * dy;
              let t = n ? ((x - a[0]) * dx + (y - a[1]) * dy) / n : 0;
              t = t < 0 ? 0 : t > 1 ? 1 : t;
              const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
              if (d > r || (best && d >= best.d)) continue;
              if (dir && n && Math.abs(dir[0] * dy - dir[1] * dx) / Math.sqrt(n) > 0.45) continue;
              best = { i, k, t, d };
            }
        }
      return best;
    },
  };
}
const lon2 = (c) => {
  const m = [0];
  for (let k = 1; k < c.length; k++) m.push(m[k - 1] + Math.hypot(c[k][0] - c[k - 1][0], c[k][1] - c[k - 1][1]));
  return m;
};
function au(c, m, d) {
  let k = 1;
  while (k < m.length - 1 && m[k] < d) k++;
  const L = m[k] - m[k - 1] || 1,
    t = Math.max(0, Math.min(1, (d - m[k - 1]) / L)),
    a = c[k - 1],
    b = c[k];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] == null || b[2] == null ? null : a[2] + (b[2] - a[2]) * t];
}
function morceau(c, m, a, b) {
  const o = [au(c, m, a)];
  for (let k = 0; k < c.length; k++) if (m[k] > a + 0.05 && m[k] < b - 0.05) o.push(c[k]);
  o.push(au(c, m, b));
  return o;
}
function dp(c, tol) {
  if (c.length < 3) return c;
  const g = new Uint8Array(c.length);
  g[0] = g[c.length - 1] = 1;
  const st = [[0, c.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(),
      p = c[a],
      q = c[b],
      dx = q[0] - p[0],
      dy = q[1] - p[1],
      n = Math.hypot(dx, dy);
    let w = 0,
      wi = -1;
    for (let i = a + 1; i < b; i++) {
      const d =
        n < 0.01 ? Math.hypot(c[i][0] - p[0], c[i][1] - p[1]) : Math.abs((c[i][0] - p[0]) * dy - (c[i][1] - p[1]) * dx) / n;
      if (d > w) {
        w = d;
        wi = i;
      }
    }
    if (w > tol) {
      g[wi] = 1;
      st.push([a, wi], [wi, b]);
    }
  }
  return c.filter((_, i) => g[i]);
}
/* ajoute au réseau IGN les chemins connus d'OpenStreetMap seulement, et reprend revêtements et accès */
async function fusionOsm(E, o, XY) {
  const nd = new Map(),
    use = new Map(),
    ways = [];
  for (const e of o.elements) {
    if (e.type === "node" && e.lat != null && !nd.has(e.id)) nd.set(e.id, XY(e.lon, e.lat));
    else if (
      e.type === "way" &&
      e.nodes &&
      e.tags &&
      OTY[e.tags.highway] != null &&
      !["sidewalk", "crossing"].includes(e.tags.footway) &&
      e.tags.area !== "yes"
    )
      ways.push(e);
  }
  for (const w of ways) for (const n of w.nodes) use.set(n, (use.get(n) || 0) + 1);
  const W = ways
      .map((w) => ({ w, n: w.nodes.filter((n) => nd.has(n)) }))
      .filter((x) => x.n.length > 1)
      .map((x) => ({ t: x.w.tags, n: x.n, c: x.n.map((n) => nd.get(n)) })),
    IO = index(W.map((x) => x.c));
  let rev = 0;
  for (const e of E) {
    if (e.t === 4) continue;
    const m = lon2(e.c),
      L = m[m.length - 1],
      v = [0, 0, 0, 0];
    let pv = 0,
      nm = "";
    for (const q of [0.25, 0.5, 0.75]) {
      const p = au(e.c, m, L * q),
        a = au(e.c, m, Math.max(0, L * q - 6)),
        b = au(e.c, m, Math.min(L, L * q + 6)),
        n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        h = IO.pres(p[0], p[1], 9, null, [(b[0] - a[0]) / n, (b[1] - a[1]) / n]);
      if (!h) continue;
      const t = W[h.i].t;
      v[revOsm(t)]++;
      if (privOsm(t)) pv++;
      nm = nm || t.name || "";
    }
    const s = v.indexOf(Math.max(...v.slice(1)), 1);
    if (s > 0 && v[s] > 0 && e.t !== 3) {
      e.s = s;
      e.ss = 1;
      rev++;
    }
    if (pv > 1) e.priv = true;
    if (!e.n && nm) e.n = nm;
  }
  await pause();
  const L = E.map((e) => e.c),
    nb = E.length,
    IB = index(L),
    neuf = [];
  for (const x of W) {
    const m = lon2(x.c),
      T = m[m.length - 1],
      n = Math.max(2, Math.floor(T / 8) + 1),
      st = T / (n - 1);
    let i = 0;
    const hors = [];
    for (let k = 0; k < n; k++) {
      const p = au(x.c, m, k * st);
      hors.push(!IB.pres(p[0], p[1], 11));
    }
    while (i < n) {
      if (!hors[i]) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < n && hors[j + 1]) j++;
      if ((j - i) * st >= 24) {
        const a = Math.max(0, i - 1) * st,
          b = Math.min(n - 1, j + 1) * st,
          cut = [a, ...x.n.map((id, k) => (use.get(id) > 1 ? m[k] : -1)).filter((d) => d > a + 1 && d < b - 1), b];
        for (let q = 1; q < cut.length; q++)
          if (cut[q] - cut[q - 1] > 1) {
            const t = OTY[x.t.highway],
              s = revOsm(x.t);
            neuf.push({
              c: morceau(x.c, m, cut[q - 1], cut[q]),
              t,
              imp: 6,
              n: x.t.name || "",
              src: 1,
              urb: false,
              priv: privOsm(x.t),
              s: s || (t === 6 ? 1 : 3),
              ss: s ? 1 : 0,
            });
          }
      }
      i = j + 1;
    }
  }
  await pause();
  const coupe = new Map();
  neuf.forEach((e) => {
    for (const bout of [0, 1]) {
      const p = bout ? e.c[e.c.length - 1] : e.c[0],
        h = IB.pres(p[0], p[1], 16);
      if (!h) continue;
      const c = L[h.i],
        m = lon2(c),
        T = m[m.length - 1],
        d = m[h.k - 1] + h.t * (m[h.k] - m[h.k - 1]);
      let q;
      if (d < 4) q = c[0];
      else if (T - d < 4) q = c[c.length - 1];
      else {
        q = au(c, m, d);
        let l = coupe.get(h.i);
        if (!l) coupe.set(h.i, (l = []));
        l.push(d);
      }
      q = [q[0], q[1], null];
      if (bout) e.c.push(q);
      else e.c.unshift(q);
    }
  });
  const out = [];
  E.forEach((e, i) => {
    const l = coupe.get(i);
    if (!l) {
      out.push(e);
      return;
    }
    const m = lon2(e.c),
      T = m[m.length - 1],
      k = [0, ...l.sort((a, b) => a - b).filter((d, j, a) => !j || d - a[j - 1] > 0.6), T];
    for (let j = 1; j < k.length; j++) if (k[j] - k[j - 1] > 0.3) out.push({ ...e, c: morceau(e.c, m, k[j - 1], k[j]) });
  });
  return { E: [...out, ...neuf], ajout: neuf.reduce((a, e) => a + lon2(e.c).at(-1), 0), rev };
}
/* nœuds communs à moins de 1,2 m, petits îlots retirés */
function noeuds(E) {
  const H = new Map(),
    P = [],
    R = 1.2,
    id = (p) => {
      const x = Math.floor(p[0] / R),
        y = Math.floor(p[1] / R);
      for (let u = -1; u < 2; u++)
        for (let v = -1; v < 2; v++) {
          const l = H.get((x + u) * 4194304 + y + v);
          if (l) for (const i of l) if (Math.hypot(P[i][0] - p[0], P[i][1] - p[1]) < R) return i;
        }
      const k = x * 4194304 + y;
      let l = H.get(k);
      if (!l) H.set(k, (l = []));
      l.push(P.length);
      P.push(p);
      return P.length - 1;
    };
  for (const e of E) {
    e.a = id(e.c[0]);
    e.b = id(e.c[e.c.length - 1]);
    e.c = e.c.slice();
    const f = (p, q) => [p[0], p[1], q[2] ?? p[2]];
    e.c[0] = f(P[e.a], e.c[0]);
    e.c[e.c.length - 1] = f(P[e.b], e.c[e.c.length - 1]);
    e.L = lon2(e.c).at(-1);
  }
  const u = P.map((_, i) => i),
    fd = (a) => {
      while (u[a] !== a) a = u[a] = u[u[a]];
      return a;
    };
  for (const e of E) u[fd(e.a)] = fd(e.b);
  const l = new Map();
  for (const e of E) {
    const k = fd(e.a);
    l.set(k, (l.get(k) || 0) + e.L);
  }
  return { E: E.filter((e) => l.get(fd(e.a)) > 1500 && !(e.a === e.b && e.L < 15)), P };
}

/* eaux où l'on peut nager : la mer hors des terres et des ports, les vrais lacs,
   et les autres plans d'eau ou rivières seulement autour d'une baignade surveillée */
const airePoly = (p, lat) => {
  const r = p[0],
    k = Math.cos((lat * Math.PI) / 180);
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return (Math.abs(s / 2) * M * M * k) / 1e4;
};
async function eauxNage(R, surf, com, ports, cote, Z, lat) {
  const polys = (f) =>
      !f.geometry
        ? []
        : f.geometry.type === "Polygon"
          ? [f.geometry.coordinates]
          : f.geometry.type === "MultiPolygon"
            ? f.geometry.coordinates
            : [],
    fe = (p, n) => ({ n, geometry: { type: "Polygon", coordinates: p } }),
    sur = [],
    cond = [],
    riv = [];
  for (const f of surf)
    for (const p of polys(f)) {
      const a = airePoly(p, lat),
        n = f.properties.nature;
      if ((/^(Lac|Lagune)$/.test(n) && a >= 5) || (n === "Retenue-barrage" && a >= 25)) sur.push(fe(p));
      else if (n === "Ecoulement naturel" && a >= 1.5) riv.push(fe(p));
      else if (a >= 1.5) cond.push(fe(p));
    }
  const m = polygones(R, sur).map((v) => (v ? 1 : 0)),
    c = polygones(R, cond),
    b = dessin(R, (x) => {
      x.fillStyle = "#fff";
      for (const q of BAINS) {
        const X = R.x(q[1]),
          Y = R.y(q[0]);
        if (X < -90 || Y < -90 || X > R.W + 90 || Y > R.H + 90) continue;
        x.beginPath();
        x.arc(X, Y, 700 / R.m, 0, 7);
        x.fill();
      }
    });
  await pause();
  const f = polygones(R, riv);
  for (let i = 0; i < m.length; i++) if ((c[i] || f[i]) && b[i]) m[i] = 1;
  /* rivières assez larges pour nager : au moins 28 m, même sans surveillance, marquées 2 (seuils de rive plus courts) */
  if (riv.length) {
    const h = distances(
        R,
        f.map((v) => (v ? 0 : 1)),
      ),
      g = distances(
        R,
        f.map((v, i) => (v && h(i) >= 14 ? 1 : 0)),
      );
    for (let i = 0; i < m.length; i++) if (f[i] && g(i) < 45) m[i] = 2;
  }
  await pause();
  if (cote && com.length) {
    const t = polygones(R, com);
    for (let y = 0, i = 0; y < R.H; y++)
      for (let x = 0; x < R.W; x++, i++)
        if (!t[i] && Z.mer((x / (R.k || 1)) | 0, (y / (R.k || 1)) | 0))
          m[i] = 3; /* en mer, rester à moins de 3 km d'une plage surveillée */
    const g = dessin(R, (x) => {
      x.fillStyle = "#fff";
      for (const q of BAINS) {
        x.beginPath();
        x.arc(R.x(q[1]), R.y(q[0]), 3000 / R.m, 0, 7);
        x.fill();
      }
    });
    for (let i = 0; i < m.length; i++) if (m[i] === 3 && !g[i]) m[i] = 0;
  }
  await pause();
  if (ports.length) {
    const d = distances(R, polygones(R, ports));
    for (let i = 0; i < m.length; i++) if (d(i) < 250) m[i] = 0;
  }
  return m;
}
/* accès à l'eau connus : plages, zones de baignade, cales et mises à l'eau (rang 2, privilégiés) ;
   pontons (rang 1, seulement signalés : souvent privés et difficiles à remonter) */
function accesConnus(osm, quais, b) {
  const o = [],
    dans = (la, lo) => la > b[0] && la < b[2] && lo > b[1] && lo < b[3],
    add = (t, n, r, l) => {
      let d = null;
      for (const p of l)
        if (dans(p[0], p[1]) && (!d || dist(d, p) > 90)) {
          o.push({ t, n: n || "", r, p });
          d = p;
        }
    };
  for (const q of BAINS) if (!/priv[ée]e/i.test(q[2] || "")) add("Baignade surveillée", q[2], 2, [[q[0], q[1]]]);
  for (const e of osm ? osm.elements : []) {
    const t = e.tags;
    if (
      !t ||
      /^(private|no|customers|permit)$/.test(t.access || "") ||
      /priv[ée]e?\b/i.test(t.name || "") ||
      t.swimming === "no" ||
      t.leisure === "swimming_pool"
    )
      continue;
    const k =
      t.natural === "beach" || t.leisure === "beach_resort"
        ? ["Plage", 2]
        : t.leisure === "swimming_area" || t.leisure === "bathing_place"
          ? ["Zone de baignade", 2]
          : t.leisure === "slipway"
            ? ["Cale à bateaux", 2]
            : t.waterway === "access_point" || /put_in|egress/.test(t.canoe || "")
              ? ["Accès canoë", 2]
              : t.man_made === "pier"
                ? ["Ponton", 1]
                : null;
    if (!k) continue;
    const l =
      e.lat != null
        ? [[e.lat, e.lon]]
        : e.geometry
          ? e.geometry.filter(Boolean).map((q) => [q.lat, q.lon])
          : (e.members || [])
              .flatMap((m) => m.geometry || [])
              .filter(Boolean)
              .map((q) => [q.lat, q.lon]);
    add(k[0], t.name, k[1], l);
  }
  for (const f of quais)
    if (f.properties.nature_detaillee === "Ponton" && f.geometry) {
      const c = f.geometry.type === "LineString" ? f.geometry.coordinates : f.geometry.coordinates.flat();
      add(
        "Ponton",
        "",
        1,
        c.map((q) => [q[1], q[0]]),
      );
    }
  return o;
}
/* parties à la nage. Le chemin est cherché dans l'eau, loin des bords, puis contrôlé point par point sur le contour
   exact des rivières et des lacs. Entre le sentier et l'eau, un accès à pied court est créé à part. */
async function traversees(E, P, eau, R, LL, Z, surf, obst, conn) {
  const { W, H, m } = R,
    ob = obst.length
      ? distances(
          R,
          dessin(R, (x) => {
            x.strokeStyle = x.fillStyle = "#fff";
            x.lineWidth = 3;
            for (const f of obst) {
              const g = f.geometry;
              if (!g) continue;
              const l =
                g.type === "LineString" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates.flat() : g.coordinates;
              for (const c of l) {
                x.beginPath();
                chemin(x, R, c);
                x.stroke();
              }
            }
          }),
        )
      : null;
  let n = 0;
  for (let i = 0; i < eau.length; i++) {
    if (eau[i] && ob && ob(i) < 120) eau[i] = 0;
    n += eau[i] ? 1 : 0;
  }
  const vide_ = [];
  vide_.acc = [];
  if (!n) return vide_;
  const dT = distances(
      R,
      eau.map((v) => (v ? 0 : 1)),
    ),
    lib = new Uint8Array(eau.length);
  for (let i = 0; i < lib.length; i++) {
    const d = dT(i);
    if (eau[i] && d >= (eau[i] === 2 ? 9 : 22) && d <= 190) lib[i] = 1;
  }
  const XY = (i) => [(R.lo((i % W) + 0.5) - LL([0, 0])[1]) * KX, (R.la(((i / W) | 0) + 0.5) - LL([0, 0])[0]) * M],
    cel = (p) => {
      const q = LL(p),
        x = R.x(q[1]) | 0,
        y = R.y(q[0]) | 0;
      return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
    },
    alt = (p) => {
      const q = LL(p);
      return Z(q[0], q[1]);
    };
  /* contours exacts, en mètres */
  const o0 = LL([0, 0]),
    PG = [];
  for (const f of surf) {
    const g = f.geometry;
    if (!g) continue;
    for (const r of g.type === "Polygon" ? [g.coordinates] : g.coordinates) {
      const s = r.map((c) => c.map((q) => [(q[0] - o0[1]) * KX, (q[1] - o0[0]) * M]));
      let a = 1e12,
        b = 1e12,
        c = -1e12,
        d = -1e12;
      for (const q of s[0]) {
        if (q[0] < a) a = q[0];
        if (q[0] > c) c = q[0];
        if (q[1] < b) b = q[1];
        if (q[1] > d) d = q[1];
      }
      PG.push({ s, a, b, c, d });
    }
  }
  const dans = (p) => {
      for (const g of PG) {
        if (p[0] < g.a || p[0] > g.c || p[1] < g.b || p[1] > g.d) continue;
        let k = false;
        for (const r of g.s)
          for (let i = 0, j = r.length - 1; i < r.length; j = i++)
            if (
              r[i][1] > p[1] !== r[j][1] > p[1] &&
              p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]
            )
              k = !k;
        if (k) return true;
      }
      return false;
    },
    mouille = (p, mer) => {
      const c = cel(p);
      return c >= 0 && eau[c] > 0 && (mer || dans(p));
    };
  /* un chemin qui longe l'eau donne un accès tous les 200 m, pas seulement à ses carrefours */
  const dl = distances(R, lib),
    nE = E.length,
    CO = conn
      .map((a) => ({ ...a, x: (a.p[1] - o0[1]) * KX, y: (a.p[0] - o0[0]) * M }))
      .filter((a) => {
        const c = cel([a.x, a.y]);
        return c >= 0 && dl(c) < 120;
      }),
    C2 = CO.filter((a) => a.r > 1);
  /* un accès connu coupe le chemin le plus proche, pour que le parcours puisse s'y arrêter */
  const coupe = new Map();
  for (const a of C2) {
    await souffler();
    let b = null;
    for (let i = 0; i < nE; i++) {
      const e = E[i];
      if (!(e.t <= 4 || e.t === 6) || (e.t === 4 && e.imp < 3) || e.priv) continue;
      let s = 0;
      for (let j = 1; j < e.c.length; j++) {
        const u = e.c[j - 1],
          v = e.c[j],
          dx = v[0] - u[0],
          dy = v[1] - u[1],
          l = Math.hypot(dx, dy);
        if (Math.min(Math.abs(u[0] - a.x), Math.abs(v[0] - a.x)) < l + 130) {
          const t = l ? Math.max(0, Math.min(1, ((a.x - u[0]) * dx + (a.y - u[1]) * dy) / l / l)) : 0,
            d = Math.hypot(u[0] + t * dx - a.x, u[1] + t * dy - a.y);
          if (d < 130 && (!b || d < b.d)) b = { d, i, s: s + t * l };
        }
        s += l;
      }
    }
    if (b) {
      let l = coupe.get(b.i);
      if (!l) coupe.set(b.i, (l = []));
      l.push(b.s);
    }
  }
  for (let i = 0; i < nE; i++) {
    if (i % 200 === 0) await souffler();
    const e = E[i],
      cp = coupe.get(i);
    if (!(e.t <= 4 || e.t === 6) || (e.t === 4 && e.imp < 3) || e.priv || (e.L < 250 && !cp)) continue;
    const M_ = lon2(e.c),
      Lt = M_[M_.length - 1],
      n = e.L < 250 ? 0 : Math.round(Lt / 200),
      K = (cp || []).filter((s) => s > 12 && s < Lt - 12).map((s) => [s, au(e.c, M_, s)]);
    for (let k = 1; k < n; k++) {
      const p = au(e.c, M_, (Lt * k) / n),
        c = cel(p);
      if (c >= 0 && dl(c) < 140 && !K.some((q) => Math.abs(q[0] - (Lt * k) / n) < 25)) K.push([(Lt * k) / n, p]);
    }
    K.sort((a, b) => a[0] - b[0]);
    for (let k = K.length - 1; k > 0; k--) if (K[k][0] - K[k - 1][0] < 5) K.splice(k, 1);
    if (!K.length) continue;
    let a = 0,
      na = e.a;
    const mo = [];
    for (const [d, p] of K) {
      P.push(p);
      mo.push({ ...e, c: morceau(e.c, M_, a, d), a: na, b: P.length - 1, L: d - a });
      a = d;
      na = P.length - 1;
    }
    Object.assign(e, { c: morceau(e.c, M_, a, Lt), a: na, L: Lt - a });
    E.push(...mo);
  }
  /* points de mise à l'eau */
  const ok = new Set(),
    A = [];
  for (const e of E)
    if (e.t < 4 || e.t === 6 || (e.t === 4 && e.imp >= 3)) {
      ok.add(e.a);
      ok.add(e.b);
    }
  const libre = (c) => {
      const r = Math.ceil(170 / m),
        cx = c % W,
        cy = (c / W) | 0;
      let b = -1,
        bd = 1e9;
      for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++)
        for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
          const i = y * W + x;
          if (!lib[i]) continue;
          const d = Math.hypot(x - cx, y - cy);
          if (d < bd) {
            bd = d;
            b = i;
          }
        }
      return b;
    },
    essai = (k, p, b, mx) => {
      if (b < 0) return null;
      const q = XY(b),
        mer = eau[b] === 3,
        L = Math.hypot(q[0] - p[0], q[1] - p[1]),
        k_ = Math.max(2, Math.ceil(L / 3));
      let s = null,
        bon = true;
      for (let i = 0; i <= k_; i++) {
        const z = [p[0] + ((q[0] - p[0]) * i) / k_, p[1] + ((q[1] - p[1]) * i) / k_],
          w = mouille(z, mer);
        if (w && !s) s = z;
        else if (!w && s) {
          bon = false;
          break;
        }
      }
      if (!s || !bon) return null;
      const T = Math.hypot(s[0] - p[0], s[1] - p[1]);
      if (T > (mx || (mer ? 130 : 90)) || alt(p) - alt(q) > 8) return null;
      return { k, p, s, b, T, mer };
    };
  for (const a of C2) {
    let k = -1,
      bd = 130;
    for (const i of ok) {
      const d = Math.hypot(P[i][0] - a.x, P[i][1] - a.y);
      if (d < bd) {
        bd = d;
        k = i;
      }
    }
    if (k < 0) continue;
    const p = P[k],
      x = essai(k, p, libre(cel([a.x, a.y])), 150);
    if (x) A.push(x);
  }
  for (const k of ok) {
    await souffler();
    const p = P[k],
      c = cel(p);
    if (c < 0 || (eau[c] && dT(c) > 25)) continue;
    const x = essai(k, p, libre(c));
    if (x) A.push(x);
  }
  /* l'accès connu le plus proche du point d'entrée dans l'eau */
  for (const a of A) {
    let m_ = null,
      bd = 1e9;
    for (const c of CO) {
      const d = Math.hypot(c.x - a.s[0], c.y - a.s[1]),
        v = d - (c.r > 1 ? 60 : 0) - (c.n ? 15 : 0);
      if (d < (c.r > 1 ? 60 : 30) && v < bd) {
        bd = v;
        m_ = c;
      }
    }
    a.cn = m_;
    a.r = m_ ? m_.r : 0;
  }
  A.sort((a, b) => (b.r > 1) - (a.r > 1) || a.T - b.T);
  const vu = new Map(),
    C = [];
  for (const a of A) {
    const x = Math.floor(a.p[0] / 130),
      y = Math.floor(a.p[1] / 130);
    if (vu.has(x + "_" + y)) continue;
    vu.set(x + "_" + y, 1);
    C.push(a);
  }
  if (C.length > 600) C.length = 600;
  const par = new Map();
  C.forEach((a, i) => {
    let l = par.get(a.b);
    if (!l) par.set(a.b, (l = []));
    l.push(i);
  });
  const D = new Int32Array(eau.length).fill(-1),
    V = new Int32Array(eau.length),
    mx_ = Math.round((1400 / m) * 10),
    vise = (a, b) => {
      const x0 = a % W,
        y0 = (a / W) | 0,
        x1 = b % W,
        y1 = (b / W) | 0,
        n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
      for (let i = 1; i < n; i++)
        if (!lib[Math.round(y0 + ((y1 - y0) * i) / n) * W + Math.round(x0 + ((x1 - x0) * i) / n)]) return false;
      return true;
    };
  const o = [];
  o.acc = [];
  const nb = new Map(),
    fait = new Map(),
    acces = (i) => {
      let s = fait.get(i);
      if (s == null) {
        const a = C[i];
        if (a.T < 1.5) s = a.k;
        else {
          s = P.length;
          P.push(a.s);
          o.push({
            c: [
              [a.p[0], a.p[1], null],
              [a.s[0], a.s[1], null],
            ],
            a: a.k,
            b: s,
            L: a.T,
            t: 0,
            imp: 6,
            s: 3,
            ss: 1,
            n: "Accès à l'eau",
            src: 2,
            urb: false,
            priv: false,
          });
        }
        fait.set(i, s);
      }
      return s;
    };
  for (let ia = 0; ia < C.length; ia++) {
    await souffler();
    const a = C[ia],
      B = [],
      tou = [a.b],
      R_ = [];
    D[a.b] = 0;
    B[0] = [a.b];
    for (let d = 0; d <= mx_; d++) {
      const l = B[d];
      if (!l) continue;
      B[d] = null;
      for (const c of l) {
        if (D[c] !== d) continue;
        const v = par.get(c);
        if (v)
          for (const j of v)
            if (j > ia && (d * m) / 10 > 150) R_.push([Math.abs((d * m) / 10 - 420) - (C[j].r > 1 ? 500 : 0), j, c]);
        const x = c % W,
          y = (c / W) | 0;
        for (let u = -1; u < 2; u++)
          for (let w = -1; w < 2; w++) {
            if (!u && !w) continue;
            const X = x + u,
              Y = y + w;
            if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
            const e = Y * W + X;
            if (!lib[e]) continue;
            const z = d + (u && w ? 14 : 10);
            if (z > mx_ || (D[e] >= 0 && D[e] <= z)) continue;
            if (D[e] < 0) tou.push(e);
            D[e] = z;
            V[e] = c;
            (B[z] || (B[z] = [])).push(e);
          }
      }
    }
    R_.sort((x, y) => x[0] - y[0]);
    let pris = 0;
    for (const [, j, c] of R_) {
      const b = C[j],
        sur = b.r > 1;
      if (pris >= (sur ? 7 : 4)) break;
      if ((nb.get(j) || 0) > (sur ? 10 : 5)) continue;
      const l = [c];
      while (l[l.length - 1] !== a.b) l.push(V[l[l.length - 1]]);
      l.reverse();
      const t = [l[0]];
      for (let i = 0; i < l.length - 1; ) {
        let k = Math.min(l.length - 1, i + 90);
        while (k > i + 1 && !vise(l[i], l[k])) k = Math.max(i + 1, k - (k - i > 12 ? 6 : 1));
        t.push(l[k]);
        i = k;
      }
      const g = [a.s, ...t.map(XY), b.s];
      let bon = true,
        L = 0;
      for (let i = 1; i < g.length && bon; i++) {
        const q = g[i - 1],
          r = g[i],
          d = Math.hypot(r[0] - q[0], r[1] - q[1]);
        L += d;
        for (let s = 2; s < d - 2; s += 5)
          if (!mouille([q[0] + ((r[0] - q[0]) * s) / d, q[1] + ((r[1] - q[1]) * s) / d], a.mer)) {
            bon = false;
            break;
          }
      }
      if (!bon || L < 130) continue;
      pris++;
      nb.set(j, (nb.get(j) || 0) + 1);
      const i0 = acces(ia),
        i1 = acces(j);
      if (i0 !== i1)
        for (const z of [a, b])
          if (z.cn && !z.dit) {
            z.dit = 1;
            const q = LL(z.s);
            o.acc.push([+q[0].toFixed(5), +q[1].toFixed(5), z.cn.t, z.cn.n, z.cn.r]);
          }
      o.push({
        kn: (a.r > 1 ? 64 : 0) | (b.r > 1 ? 128 : 0),
        c: g.map((q) => [q[0], q[1], null]),
        a: i0,
        b: i1,
        L,
        t: 7,
        imp: 6,
        s: 4,
        ss: 1,
        n: "",
        src: 2,
        urb: false,
        priv: false,
      });
    }
    for (const c of tou) D[c] = -1;
  }
  return o;
}
/* grille fine, réservée à la nage */
function grilleFine(R) {
  const k = Math.max(1, Math.min(R.m / 7, Math.sqrt(75e5 / (R.W * R.H))));
  return {
    ...R,
    k,
    W: Math.ceil(R.W * k),
    H: Math.ceil(R.H * k),
    m: R.m / k,
    x: (lo) => R.x(lo) * k,
    y: (la) => R.y(la) * k,
    lo: (x) => ((R.x0 + (x / k) * R.res) / 20037508.342789244) * 180,
    la: (y) => (Math.atan(Math.sinh(((R.y1 - (y / k) * R.res) / 20037508.342789244) * Math.PI)) * 180) / Math.PI,
  };
}

/* ---- lieux ---- */
const ARCH =
  "église chapelle château logis manoir cathédrale basilique abbatiale temple hôtel~particulier halle palais commanderie abbaye couvent tour haras"
    .split(" ")
    .map((s) => s.replace("~", " "));
const PATR =
  "archéolog romain amphithéâtre thermes aqueduc arc~de croix polissoir cadran lanterne musée nécropole four pile obélisque camp mur moulin mégalith dolmen menhir carrière monument~aux chaire gallo pont lavoir fort"
    .split(" ")
    .map((s) => s.replace("~", " "));
const EXCL =
  "commune canton scolaire sport équipement habitation gare hébergement gendarmerie arrondissement urbaine diocèse cloche orgue tribunal ligne~de bataille rue quartier région hospitalier établissement~humain aérienne météo Natura fleuve école golf aire~de cimetière station métro entreprise administration université"
    .split(" ")
    .map((s) => s.replace("~", " "));
async function wikidata(b) {
  const q = `SELECT ?s ?sLabel ?sDescription (SAMPLE(?c0) AS ?c) (SAMPLE(?m0) AS ?m) (SAMPLE(?i0) AS ?img) (SAMPLE(?w0) AS ?wp) (GROUP_CONCAT(DISTINCT ?tl;separator="|") AS ?t) WHERE { SERVICE wikibase:box { ?s wdt:P625 ?c0. bd:serviceParam wikibase:cornerSouthWest "Point(${b[1].toFixed(4)} ${b[0].toFixed(4)})"^^geo:wktLiteral; wikibase:cornerNorthEast "Point(${b[3].toFixed(4)} ${b[2].toFixed(4)})"^^geo:wktLiteral. } ?s wdt:P31 ?ty. ?ty rdfs:label ?tl. FILTER(LANG(?tl)="fr") OPTIONAL{?s wdt:P380 ?m0} OPTIONAL{?s wdt:P18 ?i0} OPTIONAL{?w0 schema:about ?s; schema:isPartOf <https://fr.wikipedia.org/>} SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } } GROUP BY ?s ?sLabel ?sDescription LIMIT 3000`;
  const j = await appel(
      "https://query.wikidata.org/sparql?query=" + encodeURIComponent(q),
      { headers: { Accept: "application/sparql-results+json" } },
      40000,
      1,
    ),
    o = [],
    h = (t, l) => l.some((k) => t.includes(k));
  for (const r of j.results.bindings) {
    const g = (k) => (r[k] ? r[k].value : ""),
      t = g("t"),
      p = g("c").match(/Point\(([-\d.]+) ([-\d.]+)\)/),
      n = g("sLabel"),
      m = g("m");
    if (!p || /^Q\d+$/.test(n) || /commune|canton/.test(t) || (!m && h(t, EXCL) && !h(t, PATR.concat(ARCH)))) continue;
    const k =
      h(t, PATR) && !h(t, ["église", "château", "chapelle"])
        ? "patr"
        : h(t, ARCH) || m
          ? "arch"
          : h(t, ["jardin", "grotte", "île", "cascade", "lac", "réserve"])
            ? "nat"
            : h(t, ["sommet", "col ", "belvédère"])
              ? "pano"
              : null;
    if (!k) continue;
    const im = g("img").replace(/^.*Special:FilePath\//, ""),
      wp = g("wp");
    o.push([
      k,
      t.split("|")[0] || "monument",
      n,
      +p[2],
      +p[1],
      "Wikidata",
      wp || (m ? "https://www.pop.culture.gouv.fr/notice/merimee/" + m : g("s")),
      im,
      (g("sDescription") + (m ? " · Monument historique" : "")).replace(/^ · /, ""),
      /monument aux morts/.test(t) ? 1 : m && (im || wp) ? 3 : m || wp || im ? 2 : 1,
    ]);
  }
  return o;
}
function centre(g) {
  const f = [];
  (function r(c) {
    typeof c[0] === "number" ? f.push(c) : c.forEach(r);
  })(g.coordinates);
  let x = 0,
    y = 0;
  for (const p of f) {
    x += p[0];
    y += p[1];
  }
  return [y / f.length, x / f.length];
}
function lieuxIgn(L) {
  const o = [],
    S = "IGN BD TOPO",
    add = (k, s, n, g, w = 1, d = "") => {
      const c = centre(g);
      o.push([k, s, n, c[0], c[1], S, "", "", d, w]);
    };
  for (const f of L.hyd) {
    const p = f.properties,
      n = p.nature,
      t = p.toponyme;
    if (n === "Lavoir") add("patr", "lavoir", t || "Lavoir", f.geometry, 2);
    else if (n === "Cascade") add("nat", "cascade", t || "Cascade", f.geometry, 3);
    else if (["Fontaine", "Source", "Source captée"].includes(n))
      add("source", n.toLowerCase(), t || n, f.geometry, 1, "Eau non contrôlée : potabilité à vérifier");
    else if (["Marais", "Glacier"].includes(n) && t) add("nat", n.toLowerCase(), t, f.geometry, 2);
  }
  for (const f of L.con) {
    const p = f.properties;
    if (p.nature === "Croix") add("patr", "croix", p.toponyme || "Croix", f.geometry);
  }
  for (const f of L.oro) {
    const p = f.properties;
    if (!p.toponyme) continue;
    if (p.nature === "Grotte") add("nat", "grotte", p.toponyme, f.geometry, 2);
    if (["Sommet", "Pic", "Crête", "Col"].includes(p.nature))
      add(
        "pano",
        p.nature.toLowerCase(),
        p.toponyme,
        f.geometry,
        p.nature === "Col" ? 1 : 2,
        "Point haut nommé : vue à vérifier",
      );
  }
  for (const f of L.act) {
    const p = f.properties,
      n = p.nature,
      d = p.nature_detaillee || "",
      t = p.toponyme,
      q = (k, w = 1, s) => add(k, (s || d || n).toLowerCase(), t || d || n, f.geometry, w);
    if (n === "Culte chrétien") add("arch", (d || "lieu de culte").toLowerCase(), t || d || "Lieu de culte", f.geometry, 2);
    else if (["Mégalithe", "Vestige archéologique", "Tombeau", "Musée", "Ecomusée", "Monument"].includes(n) && !/morts/.test(d))
      q("patr", 2);
    else if (["Château", "Tour, donjon", "Tour", "Habitation troglodytique"].includes(n)) q("arch", 2);
    else if (n === "Point de vue") q("pano", 3);
    else if (n === "Aire de détente" || ["Parc", "Square"].includes(d)) q("pique", 1, "aire de détente");
    else if (n === "Mairie") q("mairie");
    else if (n === "Camping") q("heb");
    else if (n === "Refuge" || /refuge/i.test(d)) q("heb", 1, "refuge");
    else if (n === "Centre équestre") q("equi");
  }
  for (const f of L.tra) {
    const p = f.properties,
      n = p.nature || "",
      d = p.nature_detaillee || "";
    if (n === "Parking") add("park", (d || n).toLowerCase(), p.toponyme || d || "Parking", f.geometry);
    else if (n === "Arrêt voyageurs" || n.includes("Gare voyageurs")) add("gare", "gare", p.toponyme || "Gare", f.geometry);
  }
  for (const f of L.cim)
    add(
      "eaup",
      "cimetière",
      f.properties.toponyme || "Cimetière",
      f.geometry,
      1,
      "Robinet probable dans l'enceinte : présence et potabilité à vérifier",
    );
  return o;
}
function lieuxOsm(o) {
  const r = [];
  for (const e of o.elements) {
    const t = e.tags;
    if (!t || (e.type === "way" && t.highway)) continue;
    const la = e.lat ?? (e.center && e.center.lat),
      lo = e.lon ?? (e.center && e.center.lon);
    if (la == null || ["private", "customers", "no"].includes(t.access)) continue;
    let k,
      s,
      w = 1;
    const hi = {
      wayside_cross: ["patr", "croix"],
      wayside_shrine: ["patr", "oratoire"],
      ruins: ["patr", "ruines", 2],
      castle: ["arch", "château", 2],
      archaeological_site: ["patr", "site archéologique", 2],
      monument: ["patr", "monument", 2],
      mill: ["patr", "moulin", 2],
    }[t.historic];
    if (t.amenity === "drinking_water" || t.drinking_water === "yes") [k, s] = ["eau", "eau potable"];
    else if (t.amenity === "toilets") [k, s] = ["wc", "toilettes"];
    else if (t.amenity === "fountain" || t.natural === "spring") [k, s] = ["source", t.natural ? "source" : "fontaine"];
    else if (t.tourism === "viewpoint") [k, s, w] = ["pano", "point de vue", 3];
    else if (t.tourism === "picnic_site") [k, s] = ["pique", "aire de pique-nique"];
    else if (t.amenity === "shelter") [k, s] = ["pique", "abri"];
    else if (/hut/.test(t.tourism || "")) [k, s] = ["heb", "refuge"];
    else if (t.amenity === "parking") [k, s] = ["park", "parking"];
    else if (t.waterway === "waterfall") [k, s, w] = ["nat", "cascade", 3];
    else if (t.natural === "cave_entrance") [k, s, w] = ["nat", "grotte", 2];
    else if (t.natural === "tree") [k, s, w] = ["nat", "arbre remarquable", 2];
    else if (hi) {
      [k, s] = hi;
      w = hi[2] || 1;
    } else continue;
    r.push([
      k,
      s,
      t.name || s[0].toUpperCase() + s.slice(1),
      la,
      lo,
      "OpenStreetMap",
      `https://www.openstreetmap.org/${e.type}/${e.id}`,
      "",
      t.opening_hours || "",
      w,
    ]);
  }
  return r;
}
function dedoublonner(P) {
  const H = new Map(),
    o = [],
    n = (s) =>
      s
        .normalize("NFD")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase(),
    G2 = 0.0025,
    fam = { arch: 1, patr: 1, eau: 2, source: 3, park: 4, pano: 5, nat: 6, wc: 7, bain: 8 };
  P.sort((a, b) => b[9] - a[9]);
  for (const p of P) {
    const x = Math.floor(p[3] / G2),
      y = Math.floor(p[4] / G2),
      k = n(p[2]);
    let dup = false;
    for (let u = -1; u < 2 && !dup; u++)
      for (let v = -1; v < 2 && !dup; v++) {
        const l = H.get(x + u + "_" + (y + v));
        if (l)
          for (const q of l) {
            const d = dist([p[3], p[4]], [q[3], q[4]]);
            if (
              fam[p[0]] === fam[q[0]] &&
              ((d < 250 && n(q[2]) === k && (k.length > 12 || d < 40)) ||
                d < ({ arch: 60, patr: 20, eau: 12, source: 25, park: 60, pano: 30 }[p[0]] || 15))
            ) {
              dup = true;
              break;
            }
          }
      }
    if (dup) continue;
    const key = x + "_" + y;
    let l = H.get(key);
    if (!l) H.set(key, (l = []));
    l.push(p);
    o.push(p);
  }
  return o.map((p) => {
    p[3] = +p[3].toFixed(5);
    p[4] = +p[4].toFixed(5);
    return p;
  });
}

/* ---- assemblage ---- */
function enc1(v) {
  v = (v << 1) ^ (v >> 31);
  let s = "";
  while (v >= 32) {
    s += String.fromCharCode((32 | (v & 31)) + 63);
    v >>= 5;
  }
  return s + String.fromCharCode(v + 63);
}
async function construireTerritoire(z, dire, osmTest) {
  const b = z.b,
    lat = (b[0] + b[2]) / 2,
    manque = [];
  reglerLat(lat);
  const R = grille(b),
    doux = (p, v, n) =>
      p.catch((e) => {
        console.warn(n, e);
        if (n) manque.push(n);
        return v;
      }),
    vide = () => new Uint8Array(R.W * R.H),
    feats = (n, pr, c) => appel(couche(n, b, pr, c || 5000), {}, 50000).then((j) => j.features);
  dire(0, "Chemins et routes de l'IGN");
  const pTr = troncons(b, (f) => dire(0, "Chemins et routes de l'IGN", f)),
    PP = "geometrie,nature,nature_detaillee,toponyme",
    osmP = doux(osm(b), null, "osm");
  const pIm = Promise.all([
    doux(
      image(R, "IGNF_MASQUE-FORET.2021-2023", (r, g, b, a) => a),
      vide(),
      "bois",
    ),
    doux(image(R, "IGNF_COSIA_2021-2023", arbreVu, 16000), null),
    doux(
      image(R, "IGNF_HYDROGRAPHY.HYDROGRAPHY", (r, g, b, a) => (a > 110 ? 1 : 0)),
      vide(),
      "eau",
    ),
    doux(
      image(R, "LANDUSE.AGRICULTURE.LATEST", (r, g, b, a) =>
        a < 128
          ? 0
          : r > 205 && g < 40 && b > 205
            ? 1
            : (Math.abs(r - 192) < 14 && g > 245 && b < 110) ||
                (Math.abs(r - 224) < 12 && g > 245 && Math.abs(b - 176) < 16) ||
                (Math.abs(r - 159) < 10 && Math.abs(g - 199) < 10)
              ? 2
              : 0,
      ),
      vide(),
      "cultures",
    ),
    relief(R),
  ]);
  const pPr = Promise.all(
    ["sic", "zps", "znieff1", "znieff2", "apb", "rnn", "rnr", "cen", "sc"].map((n) =>
      doux(feats(`patrinat_${n}:${n}`, "", 400), [], ""),
    ),
  );
  const pPo = Promise.all(
    [
      ["hyd", "detail_hydrographique", PP],
      ["con", "construction_ponctuelle", PP],
      ["oro", "detail_orographique", PP],
      ["act", "zone_d_activite_ou_d_interet", PP],
      ["tra", "equipement_de_transport", PP],
      ["cim", "cimetiere", "geometrie,toponyme"],
      ["com", "commune", "geometrie,nom_officiel,code_insee"],
      ["mer", "limite_terre_mer", ""],
    ].map(([k, n, p]) => doux(feats("BDTOPO_V3:" + n, p), [], k === "com" ? "communes" : "").then((f) => [k, f])),
  ).then(Object.fromEntries);
  const pOb = doux(
    Promise.all(
      [
        ["construction_lineaire", "Barrage"],
        ["construction_surfacique", "Ecluse"],
      ].map(([n, k]) =>
        appel(
          `${WFS}&TYPENAMES=BDTOPO_V3:${n}&COUNT=3000&PROPERTYNAME=nature,geometrie&CQL_FILTER=${encodeURIComponent(`nature='${k}' AND BBOX(geometrie,${b[1]},${b[0]},${b[3]},${b[2]},'EPSG:4326')`)}`,
          {},
          50000,
        ).then((j) => j.features),
      ),
    ).then((l) => l.flat()),
    [],
    "",
  );
  const pQu =
    z.km > 13
      ? []
      : doux(
          appel(
            `${WFS}&TYPENAMES=BDTOPO_V3:construction_lineaire&COUNT=3000&PROPERTYNAME=nature_detaillee,geometrie&CQL_FILTER=${encodeURIComponent(`nature_detaillee='Ponton' AND BBOX(geometrie,${b[1]},${b[0]},${b[3]},${b[2]},'EPSG:4326')`)}`,
            {},
            30000,
          ).then((j) => j.features),
          [],
          "",
        );
  const pNa = doux(
    appel(
      `${WFS}&TYPENAMES=BDTOPO_V3:surface_hydrographique&COUNT=5000&PROPERTYNAME=nature,geometrie&CQL_FILTER=${encodeURIComponent(`persistance='Permanent' AND nature IN ('Lac','Lagune','Estuaire','Retenue','Retenue-barrage','Ecoulement naturel','Plan d''eau de gravière') AND BBOX(geometrie,${b[1]},${b[0]},${b[3]},${b[2]},'EPSG:4326')`)}`,
      {},
      50000,
    ).then((j) => j.features),
    [],
    "baignade",
  );
  const pWd = doux(wikidata(b), [], "wikidata");
  pTr.catch(() => {});
  pIm.catch(() => {});
  let E = await pTr;
  const auto = E.filter((e) => e.bruit);
  E = E.filter((e) => !e.bruit && e.c.length > 1);
  if (E.length < 20) throw Object.assign(new Error("vide"), { code: "vide" });
  dire(1, "Bois, eau, cultures et relief");
  const [bois, arbres, eau, cult, Z] = await pIm;
  const prot = await pPr;
  dire(2, "Lieux, points d'eau et patrimoine");
  const lieux = await pPo,
    wd = await pWd;
  dire(3, "Sentiers et revêtements d'OpenStreetMap");
  const o = osmTest || (await osmP);
  dire(4, "Assemblage du réseau");
  await pause();
  const la0 = b[0],
    lo0 = b[1],
    XY = (lo, la, z) => [(lo - lo0) * KX, (la - la0) * M, z],
    LL = (p) => [la0 + p[1] / M, lo0 + p[0] / KX];
  for (const e of E) e.c = e.c.map((p) => XY(p[0], p[1], p[2] > -60 ? p[2] : null));
  let ajout = 0,
    rev = 0;
  if (o) {
    const f = await fusionOsm(E, o, XY);
    E = f.E;
    ajout = f.ajout;
    rev = f.rev;
  }
  await pause();
  const N = noeuds(E);
  E = N.E;
  /* bruit des routes, dessiné du plus faible au plus fort */
  const bruit = dessin(R, (x) => {
    x.lineCap = "round";
    x.lineJoin = "round";
    const nv = [
        [4, 80, 0.18],
        [3, 250, 0.2],
        [2, 400, 0.25],
        [3, 120, 0.4],
        [1, 700, 0.4],
        [4, 25, 0.45],
        [2, 180, 0.6],
        [1, 350, 0.75],
        [3, 40, 0.8],
        [2, 60, 0.95],
        [1, 120, 1],
      ],
      S = { 1: auto.map((e) => e.c), 2: [], 3: [], 4: [] };
    for (const e of E)
      if (e.t === 4 && S[e.imp])
        S[e.imp].push(
          e.c.map((p) => {
            const q = LL(p);
            return [q[1], q[0]];
          }),
        );
    for (const [i, d, v] of nv) {
      x.strokeStyle = `rgb(${Math.round(v * 255)},0,0)`;
      x.lineWidth = Math.max(1, (2 * d) / R.m);
      for (let k = 0; k < S[i].length; k += 60) {
        x.beginPath();
        for (const l of S[i].slice(k, k + 60)) chemin(x, R, l);
        x.stroke();
      }
    }
  });
  await pause();
  const mer = dessin(R, (x) => {
    x.strokeStyle = "#fff";
    x.lineWidth = 3;
    for (const f of lieux.mer) {
      const g = f.geometry;
      for (const l of g.type === "LineString" ? [g.coordinates] : g.coordinates) {
        x.beginPath();
        chemin(x, R, l);
        x.stroke();
      }
    }
  });
  let cote = false;
  for (let i = 0; i < eau.length; i++)
    if (mer[i]) {
      eau[i] = 1;
      cote = true;
    }
  await pause();
  const plein = eau.slice();
  if (cote) for (let y = 0, i = 0; y < R.H; y++) for (let x = 0; x < R.W; x++, i++) if (!plein[i] && Z.mer(x, y)) plein[i] = 1;
  const dE = distances(R, eau);
  await pause();
  const gE = densite(R, eau, 120),
    gM = cote ? distances(R, mer) : null;
  await pause();
  const cV = cult.map((v) => v === 1),
    cP = cult.map((v) => v === 2),
    gV = densite(R, cV, 40),
    gP = densite(R, cP, 40),
    gB = densite(
      R,
      bois.map((v) => v > 100),
      18,
    ),
    gA = arbres && densite(R, arbres, R.m);
  const [sic, zps, zn1, zn2, apb, rnn, rnr, cen, sc] = prot,
    mN = polygones(R, [...sic, ...zps]),
    m1 = polygones(R, zn1),
    m2 = polygones(R, zn2),
    mS = polygones(R, [...apb, ...rnn, ...rnr, ...cen]),
    mC = polygones(R, sc);
  await pause();
  dire(5, "Notes de paysage, de nature et de calme");
  let nageOk = false,
    acc = [];
  if (z.km <= 13) {
    const RN = grilleFine(R),
      sf = await pNa,
      tv = await traversees(
        E,
        N.P,
        await eauxNage(
          RN,
          sf,
          lieux.com,
          lieux.tra.filter((f) => f.properties.nature === "Port"),
          cote,
          Z,
          lat,
        ),
        RN,
        LL,
        Z,
        sf,
        await pOb,
        accesConnus(o, await pQu, b),
      );
    E.push(...tv);
    acc = tv.acc;
    nageOk = true;
  }
  await pause();
  const off = [];
  for (const r of [350, 700, 1100])
    for (let a = 0; a < 8; a++) off.push([(r * Math.sin((a * Math.PI) / 4)) / M, (r * Math.cos((a * Math.PI) / 4)) / KX]);
  let poi = dedoublonner(
    [
      ...BAINS.map((q) => [
        "bain",
        "baignade surveillée",
        q[2] || "Baignade surveillée",
        q[0],
        q[1],
        "IGN BD TOPO",
        "",
        "",
        "Surveillance et autorisation en saison : à vérifier",
        1,
      ]),
      ...lieuxIgn(lieux),
      ...wd,
      ...(o ? lieuxOsm(o) : []),
    ].filter((p) => p[3] > b[0] && p[3] < b[2] && p[4] > b[1] && p[4] < b[3]),
  );
  const PH = new Map();
  for (const p of poi)
    if (p[0] === "arch" || p[0] === "patr") {
      const k = gk(p[3], p[4]);
      let l = PH.get(k);
      if (!l) PH.set(k, (l = []));
      l.push(p);
    }
  const n = E.length,
    V = [];
  for (let i = 0; i < n; i++) {
    const e = E[i],
      m = lon2(e.c),
      L = m[m.length - 1],
      ns = Math.max(1, Math.min(30, Math.round(L / 14)));
    let sh = 0,
      wa = 0,
      ec = 0,
      na = 0,
      st = 0,
      vi = 0,
      pr = 0,
      bo = 0,
      nz = 0;
    for (let j = 0; j < ns; j++) {
      const s0 = (L * (j + 0.5)) / ns,
        q = LL(au(e.c, m, s0)),
        d0 = au(e.c, m, Math.max(0, s0 - 5)),
        d1 = au(e.c, m, Math.min(L, s0 + 5)),
        x = Math.max(0, Math.min(R.W - 1, R.x(q[1]) | 0)),
        y = Math.max(0, Math.min(R.H - 1, R.y(q[0]) | 0)),
        k = y * R.W + x,
        f = gB(x, y),
        d = dE(k),
        g = gE(x, y);
      sh += gA ? gA(x, y) : Math.min(1, f * 0.55 + (bois[k] / 255) * 0.45);
      bo += f > 0.3 && entreBois(R, bois, q, d1[0] - d0[0], d1[1] - d0[1]) ? 1 : 0;
      wa += gM && gM(k) < 200 ? 1 : g > 0.12 ? 1 : d < 60 ? (g > 0.05 ? 0.9 : 0.7) : d < 150 ? (g > 0.05 ? 0.55 : 0.35) : 0;
      const p = gP(x, y) > 0.25;
      ec += Math.min(
        1,
        Math.max(m2[k] ? 0.45 : 0, mN[k] ? 0.7 : 0, m1[k] ? 0.85 : 0, mC[k] ? 0.8 : 0, mS[k] ? 1 : 0) +
          (f > 0.3 ? 0.15 : 0) +
          (d < 40 ? 0.1 : 0),
      );
      na += mN[k] ? 1 : 0;
      st += mS[k] ? 1 : 0;
      vi += gV(x, y) > 0.2 ? 1 : 0;
      pr += p ? 1 : 0;
      nz += bruit[k] / 255;
    }
    const q = LL(au(e.c, m, L / 2)),
      z0 = Z(q[0], q[1]);
    let s = 0,
      hi = -1e9,
      lo = 1e9;
    for (const d of off) {
      const v = Z(q[0] + d[0], q[1] + d[1]);
      s += v;
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    let he = [0, 0];
    const ky = q[0],
      kx = q[1];
    for (let u = -1; u < 2; u++)
      for (let v = -1; v < 2; v++) {
        const l = PH.get(gk(ky + u * GS, kx + v * GS));
        if (l)
          for (const p of l) {
            const d = dist(q, [p[3], p[4]]);
            if (d < 330) he[p[0] === "arch" ? 0 : 1] += (p[9] / 3) * (1 - d / 420);
          }
      }
    V.push({
      sh: sh / ns,
      wa: wa / ns,
      ec: ec / ns,
      na: na / ns,
      st: st / ns,
      vi: vi / ns,
      pr: pr / ns,
      bo: bo / ns,
      nz: nz / ns,
      dom: z0 - s / off.length,
      rng: hi - lo,
      he,
    });
    if (i % 200 === 199) {
      if (i % 6000 === 5999) dire(5, "Notes de paysage, de nature et de calme", i / n);
      await souffler();
    }
  }
  const rs = V.map((v) => v.rng).sort((x, y) => x - y),
    kr = Math.max(1, Math.min(7, rs[(rs.length * 0.8) | 0] / 45)),
    c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v),
    q9 = (v) => Math.round(c01(v) * 9),
    names = [""],
    ni = new Map([["", 0]]),
    used = new Map(),
    nid = (k) => {
      let v = used.get(k);
      if (v == null) used.set(k, (v = used.size));
      return v;
    };
  const D = {
    v: VERSION_DONNEES,
    bo: manque.includes("bois") ? 0 : 1,
    id: z.id,
    nom: z.nom,
    c: z.c,
    b,
    km: z.km,
    lat,
    maj: Date.now(),
    a: [],
    b2: 0,
    g: [],
    t: "",
    imp: "",
    s: "",
    src: "",
    fl: [],
    q: "",
    n: [],
    names,
    manque,
    ajout: Math.round(ajout),
    bb: [],
  };
  const qs = [],
    ts = [],
    is = [],
    ss = [],
    sr = [];
  let total = 0;
  E.forEach((e, i) => {
    const v = V[i],
      hab = e.urb ? 1 : 0,
      view = c01(v.dom / (18 * kr)) * (1 - v.sh * 0.8) * Math.max(0.3, c01(v.rng / (25 * kr))),
      div =
        (v.wa > 0.2 ? 1 : 0) +
        (v.bo > 0.15 ? 1 : 0) +
        (v.vi > 0.2 ? 1 : 0) +
        (v.pr > 0.2 ? 0.7 : 0) +
        (v.rng > 25 * kr ? 0.8 : 0),
      pay = view * 0.55 + v.wa * 0.4 + c01(v.rng / (45 * kr)) * 0.2 + div * 0.09 + v.vi * 0.12 - hab * 0.15,
      nat = v.bo * 0.55 + v.wa * 0.5 + v.pr * 0.25 + v.ec * 0.25 - hab * 0.3,
      own = e.t === 4 ? { 1: 1, 2: 0.95, 3: 0.8, 4: 0.5 }[e.imp] || 0 : e.t === 3 ? 0.12 : 0,
      calm = 1 - Math.max(v.nz, own) - hab * 0.18;
    qs.push([v.ec, pay, v.he[0], v.he[1], nat, calm, v.bo, v.sh].map(q9).join(""));
    total += e.t === 7 ? 0 : e.L;
    const c = dp(e.c, 1.2),
      p = [0, 0, 0];
    let s = "";
    for (const w of c) {
      const q = LL(w),
        r = [Math.round(q[0] * 1e5), Math.round(q[1] * 1e5), Math.round(w[2] ?? Z(q[0], q[1]))];
      for (let k = 0; k < 3; k++) {
        s += enc1(r[k] - p[k]);
        p[k] = r[k];
      }
    }
    D.g.push(s);
    D.a.push(nid(e.a));
    D.bb.push(nid(e.b));
    ts.push(e.t);
    is.push(e.imp);
    ss.push(e.s);
    sr.push(e.src);
    D.fl.push((e.priv ? 1 : 0) | (v.na > 0.4 ? 2 : 0) | (v.st > 0.3 ? 4 : 0) | (e.ss ? 16 : 0) | (e.kn || 0) | (hab ? 32 : 0));
    let k = ni.get(e.n);
    if (k == null) {
      k = names.length;
      names.push(e.n);
      ni.set(e.n, k);
    }
    D.n.push(k);
  });
  D.t = ts.join("");
  D.imp = is.join("");
  D.s = ss.join("");
  D.src = sr.join("");
  D.q = qs.join("");
  D.nn = used.size;
  {
    const w = 150,
      h = Math.round((w * R.H) / R.W),
      z = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const lo = b[1] + ((b[3] - b[1]) * x) / (w - 1),
          la = b[2] - ((b[2] - b[0]) * y) / (h - 1);
        z.push(Math.round(Z(la, lo)));
      }
    D.mnt = { w, h, z };
  }
  D.acc = acc;
  D.nage = nageOk ? E.filter((e) => e.t === 7).length : -1;
  D.total = Math.round(total);
  D.rev = rev;
  D.poi = poi;
  D.com = lieux.com
    .map((f) => {
      const g = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)
          .map((p) =>
            dp(
              p[0].map((q) => XY(q[0], q[1])),
              12,
            ).map((q) => LL(q).map((v) => +v.toFixed(5))),
          )
          .filter((r) => r.length > 3),
        r = g.slice().sort((x, y) => y.length - x.length)[0] || [z.c],
        m = poi.find((p) => p[0] === "mairie" && inPoly([p[3], p[4]], g));
      return {
        n: f.properties.nom_officiel,
        c: f.properties.code_insee,
        p: m ? [m[3], m[4]] : [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length],
        g,
      };
    })
    .filter((c) => c.g.length);
  return D;
}
function ouvrirReseau(D) {
  return initNet({ ...D, b: D.bb, cad: "", poi: D.poi.map((p) => p.slice()) });
}
