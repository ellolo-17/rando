/* ===== Trace : interface ===== */
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  esc = xml;
const PC = {
  bain: ["#0b84c6", "B"],
  eau: ["#1668ad", "E"],
  eaup: ["#5a94c4", "e"],
  source: ["#5a94c4", "S"],
  pano: ["#2f7a48", "V"],
  nat: ["#2f7a48", "N"],
  arch: ["#8a2f80", "M"],
  patr: ["#8a2f80", "M"],
  pique: ["#a8480a", "T"],
  wc: ["#a8480a", "WC"],
  heb: ["#a8480a", "R"],
  park: ["#46535a", "P"],
  gare: ["#46535a", "G"],
};
const IP = {
  pied: '<circle cx="13" cy="4" r="2"/><path d="m8 21 3-6 3 2.500 1 3.500M11 15l1.500-6.500L9 10l-1.500 3.500M12.500 8.500 15 12h2.500M18.500 9.500V21"/>',
  course:
    '<circle cx="15" cy="4" r="2"/><path d="m4.500 18.500 4.500-1 2-4 3.500 3-.5 5M11 13.500l2-5.500-4.500-.5L6 10.500M13 8l3 3.500h3.500"/>',
  vtt: '<circle cx="5.500" cy="16.500" r="4"/><circle cx="18.500" cy="16.500" r="4"/><path d="M5.500 16.500 9 9.500h6.500l3 7M9 9.500l3.500 7h-7M12.500 16.500l3-7-1-3.500h3.500M7.500 7h3"/>',
  rou: '<circle cx="5.500" cy="16.500" r="4"/><circle cx="18.500" cy="16.500" r="4"/><path d="M5.500 16.500h6.500L8.500 9H16l2.500 7.500M12 16.500 16 9l-.8-2.500h3.300c1.600 0 1.600 2.700 0 2.700M7 7h3.200"/>',
  vtc: '<circle cx="5.500" cy="16.500" r="4"/><circle cx="18.500" cy="16.500" r="4"/><path d="M5.500 16.500h6.500l-4-9.500H6M9 9.500c2 4 5 4 7 0M12 16.500l4-7-1-4h-3M18.500 16.500l-2.500-7"/>',
  swim: '<circle cx="17" cy="9" r="2"/><path d="m4 13.500 6-4L7.500 7 12 5M10 9.500l4 4M2 18c1.700 0 1.700-1.400 3.400-1.400S7.100 18 8.700 18s1.700-1.400 3.300-1.400 1.700 1.400 3.300 1.400 1.700-1.400 3.300-1.400S20.300 18 22 18"/>',
};
const IC = {
  regl: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pano: '<path d="M12 21.500V3M12 4.500h6.500L21 7l-2.500 2.500H12zM12 11.500H5.500L3 14l2.500 2.500H12z"/>',
  vol: '<path d="M21 3 2.5 10.5l6.5 3 3 6.500zM9 13.500l5-4.500"/>',
  mod2: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 3.500V8h-4.500"/>',
  arbre: '<path d="M12 2.500 6.500 9.500h3L5 16h14l-4.500-6.500h3zM12 16v5.500"/>',
  drap: '<path d="M5 21V4M5 5c5-3 8 3 14 0v9c-6 3-9-3-14 0"/>',
  gps: '<path d="M20 4 3.500 11l7 2.500L13 20.500z"/>',
  ville: '<path d="M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  part: '<path d="M12 15V3M7.500 7 12 2.800 16.500 7M6 11H5v10h14V11h-1"/>',
  montre: '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6V3h6v3M9 18v3h6v-3"/>',
  mod: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19zM14 7l3 3"/>',
  carte: '<path d="M9 4 3.500 6.500v13L9 17l6 2.500 5.500-2.500V4L15 6.500zM9 4v13M15 6.500v13"/>',
  coeur: '<path d="M12 20S3.500 15 3.500 9.200A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2.200C20.500 15 12 20 12 20z"/>',
  corb: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  son: '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
  muet: '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16.500 9.500l5 5M21.500 9.500l-5 5"/>',
};
const svg = (d, c = "") => `<svg viewBox="0 0 24 24" class="${c}" aria-hidden="true">${d}</svg>`;
const fr = (v, n = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: n, maximumFractionDigits: n }),
  km = (m) => fr(m / 1000),
  pct = (a, b) => Math.round((100 * a) / (b || 1)),
  dur = (h) => {
    const m = Math.round(h * 12) * 5;
    return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0");
  },
  mt = (m) => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + " m" : km(m) + " km"),
  lien = (u) => (/^https?:\/\//.test(u || "") ? u : "");
const dst = (a, b) => {
  const x = (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180),
    y = a[0] - b[0];
  return Math.sqrt(x * x + y * y) * M;
};
const AMB = [
    ["bois", "Dans les bois"],
    ["eau", "Eau potable"],
    ["neuf", "Chemins nouveaux"],
    ["nat", "Nature"],
    ["pay", "Panoramas"],
    ["ombre", "À l'ombre"],
    ["calm", "Au calme"],
    ["patr", "Patrimoine"],
  ],
  BASE = { eco: 1, pay: 2, patr: 1, nat: 2, calm: 2, ombre: 1 };
let map,
  L_ = {},
  T = null,
  itis = [],
  terrs = [],
  found = [],
  fil = null,
  vu = null,
  vuDe = "",
  cur = null,
  hist = [],
  moi = null,
  watch = null,
  jeton = 0,
  choix = 0;
const st = {
    p: "pied",
    d: {},
    amb: [],
    forme: "boucle",
    pres: "proche",
    relief: "",
    routes: true,
    bitume: false,
    pente: false,
    hors: "non",
    zone: 0,
    fond: "plan",
    voix: true,
    libre: false,
    inst: false,
    wod: false,
  },
  ses = { lieu: null, fin: null, dfin: 0 };
/* un seul bouton Vélo ; le mode se choisit sous la distance */
const VELOS = { vtc: "VTC", vtt: "VTT", rou: "Route" },
  estVelo = (p) => p in VELOS,
  choixP = (k) => (k === "velo" ? st.velo || "vtc" : k),
  barre = (p) =>
    ["pied", "course", "velo", "swim"]
      .map((k) => {
        const v = k === "velo",
          on = v ? estVelo(p) : k === p;
        return `<button data-p="${k}" aria-pressed="${on}">${svg(IP[v ? (on ? p : st.velo || "vtc") : k])}${v ? "Vélo" : PRAT[k].n}</button>`;
      })
      .join(""),
  segVelo = (p) =>
    `<div class="seg" role="group" aria-label="Type de vélo">${Object.entries(VELOS)
      .map(([k, n]) => `<button data-v="${k}" aria-pressed="${k === p}">${n}</button>`)
      .join("")}</div>`;
const maj1 = (s) => s[0].toUpperCase() + s.slice(1);
/* distances cumulées le long d'une ligne, en mètres */
const cumul = (g) => {
  const D = [0];
  for (let i = 1; i < g.length; i++) D.push(D[i - 1] + dst(g[i - 1], g[i]));
  return D;
};
/* stockage */
let mem = {};
const DB = new Promise((r) => {
  try {
    const q = indexedDB.open("rando-tel", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("kv");
    q.onsuccess = () => r(q.result);
    q.onerror = () => r(null);
  } catch (e) {
    r(null);
  }
});
async function kv(k, v) {
  const d = await DB;
  if (!d) {
    if (v === undefined) return mem[k];
    mem[k] = v;
    return false;
  }
  return new Promise((r) => {
    try {
      const s = d.transaction("kv", v === undefined ? "readonly" : "readwrite").objectStore("kv"),
        q = v === undefined ? s.get(k) : v === null ? s.delete(k) : s.put(v, k);
      q.onsuccess = () => r(v === undefined ? q.result : true);
      q.onerror = () => r(v === undefined ? undefined : false);
    } catch (e) {
      r(v === undefined ? undefined : false);
    }
  });
}
const garder = () => kv("trace", { ...st });
function toast(t, b, f) {
  const e = $("#toast");
  /* une fenêtre ouverte passe devant tout : le message doit être dedans pour se voir */
  ($("#dlg").open ? $("#dlg") : document.body).append(e);
  e.textContent = t;
  if (b) {
    const k = document.createElement("button");
    k.textContent = b;
    k.onclick = () => {
      e.hidden = true;
      f();
    };
    e.append(k);
  }
  e.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (e.hidden = true), b ? 8000 : 3800);
}
function fenetre(titre, h) {
  const d = $("#dlg");
  document.body.append($("#toast"));
  d.innerHTML = `<i class="poi"></i><div class="tl"><h2>${titre}</h2><button class="fer" aria-label="Fermer" data-f>${svg(IC.x)}</button></div>${h}`;
  d.onclick = (e) => {
    if (e.target === d || e.target.closest("[data-f]")) d.close();
  };
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}
/* le relief est derrière chaque écran : en maquette à l'accueil et sur une boucle, à plat ailleurs */
const ciel = () => {
  const v = document.body.dataset.v;
  Affiche.montrer(v === "bienvenue");
};
const vue = (v) => {
  document.body.dataset.v = v;
  document.body.dataset.p = vu ? mv(vu) : v === "traces" ? "pied" : st.p;
  ciel();
  $("#tip").hidden = true;
  $$("#tabs button").forEach((b) =>
    b.dataset.t === ({ dessin: "dessin", traces: "traces" }[v] || "explorer")
      ? b.setAttribute("aria-current", "page")
      : b.removeAttribute("aria-current"),
  );
};

/* ---- courbes de niveau ---- */
function courbes(f, nx, ny, W, H, n, lv) {
  let lo = 1e9,
    hi = -1e9;
  const z = [];
  for (let y = 0; y <= ny; y++)
    for (let x = 0; x <= nx; x++) {
      const v = f(x / nx, y / ny);
      z.push(v);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  const pas = lv || Math.max(0.5, (hi - lo) / n),
    a = W / nx,
    b = H / ny;
  let d = "";
  for (let c = Math.ceil(lo / pas) * pas + pas * 0.013; c < hi; c += pas)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * (nx + 1) + x,
          p = [z[i], z[i + 1], z[i + nx + 2], z[i + nx + 1]],
          q = [];
        for (let k = 0; k < 4; k++) {
          const u = p[k],
            v = p[(k + 1) % 4];
          if (u < c !== v < c) {
            const t = (c - u) / (v - u);
            q.push(k === 0 ? [x + t, y] : k === 1 ? [x + 1, y + t] : k === 2 ? [x + 1 - t, y + 1] : [x, y + 1 - t]);
          }
        }
        for (let k = 0; k + 1 < q.length; k += 2)
          d += `M${(q[k][0] * a).toFixed(1)} ${(q[k][1] * b).toFixed(1)}L${(q[k + 1][0] * a).toFixed(1)} ${(q[k + 1][1] * b).toFixed(1)}`;
      }
  return d;
}
/* fond fixe de l'appli : courbes grises, une sur quatre plus marquée */
function fondCourbes() {
  const f = (x, y) => {
      y *= 2.15;
      let s = 0;
      for (const [a, b, r, h] of [
        [0.86, 0.2, 0.3, 9],
        [0.1, 0.62, 0.34, 8],
        [0.74, 1.12, 0.27, 8.5],
        [0.16, 1.72, 0.36, 9],
        [0.98, 1.92, 0.3, 6],
        [0.3, 0.02, 0.24, 4],
      ])
        s += h * Math.exp(-((x - a) ** 2 + ((y - b) * 0.85) ** 2) / (r * r));
      return s + 0.5 * Math.sin(x * 7 + y * 3.2) + 0.42 * Math.cos(y * 6 - x * 4.5);
    },
    g = (d, n) => courbes((x, y) => f(x, y) + d, 84, 180, 400, 860, 0, n);
  $("#fondv").innerHTML =
    `<svg viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice"><path d="${g(0, 0.62)}"/><path class="m" d="${g(0, 2.48)}"/></svg>`;
}
/* vraie carte IGN sous le tracé ; les courbes de niveau restent dessous si elle ne se charge pas */
function apercu(f, W, H) {
  let x0 = 1e12,
    x1 = -1e12,
    y0 = 1e12,
    y1 = -1e12;
  const g = f.g.map((p) => {
      const x = mx(p[1]),
        y = my(p[0]);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      return [x, y];
    }),
    m = W < 120 ? 10 : 26,
    s = Math.max((x1 - x0) / (W - 2 * m), (y1 - y0) / (H - 2 * m), 2),
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    X = (p) => ((p[0] - cx) / s + W / 2).toFixed(1),
    Y = (p) => (H / 2 - (p[1] - cy) / s).toFixed(1),
    n = Math.max(1, Math.floor(g.length / 220)),
    P = (l) => "M" + l.map((p) => X(p) + " " + Y(p)).join("L"),
    l = P(g.filter((_, i) => i % n === 0 || i === g.length - 1)),
    b = [cx - (W * s) / 2, cy - (H * s) / 2, cx + (W * s) / 2, cy + (H * s) / 2].map((v) => v.toFixed(1));
  return `<span class="mini">${f.mini || ""}<span class="mp"><img alt="" loading="lazy" crossorigin="anonymous" src="${esc(`${WMS}&LAYERS=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png&WIDTH=${W * 2}&HEIGHT=${H * 2}&BBOX=${b.join(",")}`)}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="h" d="${l}"/><path class="t" d="${l}"/>${f.runs
    .filter((r) => r.k === 4)
    .map((r) => `<path class="n" d="${P(r.c.map((p) => [mx(p[1]), my(p[0])]))}"/>`)
    .join("")}${W < 120 ? "" : `<circle class="d" cx="${X(g[0])}" cy="${Y(g[0])}" r="6.5"/>`}</svg></span></span>`;
}
/* la petite carte apparaît une fois chargée ; sans réseau, le dessin dessous suffit */
for (const t of ["load", "error"])
  document.addEventListener(
    t,
    (e) => {
      const m = e.target.parentNode;
      if (e.target.tagName !== "IMG" || !m || !m.classList.contains("mp")) return;
      if (t === "load") m.classList.add("ok");
      else m.remove();
    },
    true,
  );
/* vignette : le tracé sur le vrai relief */
function vignette(g, runs_) {
  const W = 320,
    H = 112,
    la = g.map((p) => p[0]),
    lo = g.map((p) => p[1]),
    k = Math.cos((la[0] * Math.PI) / 180),
    cy = (Math.min(...la) + Math.max(...la)) / 2,
    cx = (Math.min(...lo) + Math.max(...lo)) / 2,
    s = Math.max((Math.max(...la) - Math.min(...la)) / (H - 34), ((Math.max(...lo) - Math.min(...lo)) * k) / (W - 90), 1e-6),
    X = (p) => (W / 2 + ((p[1] - cx) * k) / s).toFixed(1),
    Y = (p) => (H / 2 - (p[0] - cy) / s).toFixed(1),
    m = T.mnt,
    b = T.b,
    Z = (u, v) => {
      let x = ((cx + ((u - 0.5) * W * s) / k - b[1]) / (b[3] - b[1])) * (m.w - 1),
        y = ((b[2] - (cy - (v - 0.5) * H * s)) / (b[2] - b[0])) * (m.h - 1);
      x = Math.max(0, Math.min(m.w - 1.001, x));
      y = Math.max(0, Math.min(m.h - 1.001, y));
      const i = x | 0,
        j = y | 0,
        c = x - i,
        d = y - j,
        q = j * m.w + i,
        w = (t) => t * t * (3 - 2 * t);
      return (
        (m.z[q] * (1 - w(c)) + m.z[q + 1] * w(c)) * (1 - w(d)) + (m.z[q + m.w] * (1 - w(c)) + m.z[q + m.w + 1] * w(c)) * w(d)
      );
    };
  const st_ = Math.max(1, Math.floor(g.length / 160)),
    l = g.filter((_, i) => i % st_ === 0 || i === g.length - 1),
    P = (c) => "M" + c.map((p) => X(p) + " " + Y(p)).join("L");
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="c" d="${courbes(Z, 40, 14, W, H, 9)}"/><path class="t" d="${P(l)}"/>${runs_
    .filter((r) => r.k === 4)
    .map((r) => `<path class="n" d="${P(r.c)}"/>`)
    .join("")}</svg>`;
}
