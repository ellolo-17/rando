/* ===== Moteur : réseau, calcul d'itinéraire, analyse ===== */
const PRAT = {
  pied: { n: "Pédestre", v: 4.2, up: 350, poi: 250, lo: [7, 13], d: 10, mx: 30, r: 10 },
  course: { n: "Course", v: 10, up: 800, poi: 250, lo: [8, 12], d: 10, mx: 42, r: 10 },
  vtt: { n: "VTT", v: 12, up: 500, poi: 300, lo: [15, 30], d: 22, mx: 80, r: 15 },
  vtc: { n: "VTC", v: 16, up: 550, poi: 400, lo: [20, 40], d: 30, mx: 120, r: 20 },
  rou: { n: "Vélo de route", v: 24, up: 900, poi: 400, lo: [35, 60], d: 45, mx: 150, r: 20 },
  swim: { n: "Swimrun", v: 8.5, up: 700, poi: 250, lo: [8, 14], d: 10, mx: 40, r: 10 },
};
const NAGE = 2.4; // km/h
const TYPES = ["Sentier", "Chemin", "Route empierrée", "Petite route", "Route", "Escalier", "Piste ou voie verte", "Nage", ""];
const SURF = ["Inconnu", "Revêtu (enrobé, dur)", "Stabilisé ou empierré", "Terre ou herbe", "Nage"];
const SCOL = ["#a7abb3", "#5c6470", "#e0a030", "#a8672f", "#2a8be0"];
const CRIT = [
  ["eco", "Écologique", 0],
  ["pay", "Paysager", 1],
  ["patr", "Patrimonial", 3],
  ["nat", "Naturel", 4],
  ["calm", "Calme", 5],
];
const EVIT = [
  ["routes", "Routes fréquentées", "evite"],
  ["bitume", "Tronçons revêtus", "non"],
  ["prive", "Accès signalés privés", "interdit"],
  ["strict", "Sites naturels à protection forte", "evite"],
  ["n2000", "Zones Natura 2000", "non"],
  ["bourg", "Zones habitées", "non"],
  ["pente", "Pentes fortes", "non"],
];
const M = 111320;
let G = null;
const AB = { CHE: "Chemin", RTE: "Route", IMP: "Impasse", AV: "Avenue", ALL: "Allée", PL: "Place", BD: "Boulevard" };
function joli(n) {
  if (n.length > 3 && n === n.toUpperCase() && /[A-Z]{3}/.test(n)) {
    let w = n.split(" ");
    if (AB[w[0]]) w[0] = AB[w[0]].toUpperCase();
    return w
      .map((x, i) =>
        i && /^(DE|DU|DES|LA|LE|LES|ET|AU|AUX|A|EN|SUR)$/.test(x) ? x.toLowerCase() : x[0] + x.slice(1).toLowerCase(),
      )
      .join(" ");
  }
  return n[0] ? n[0].toUpperCase() + n.slice(1) : n;
}
function decode2(s) {
  let i = 0,
    p = [0, 0],
    k = 0,
    o = [];
  while (i < s.length) {
    let b,
      r = 0,
      sh = 0;
    do {
      b = s.charCodeAt(i++) - 63;
      r |= (b & 31) << sh;
      sh += 5;
    } while (b >= 32);
    p[k] += r & 1 ? ~(r >> 1) : r >> 1;
    if (k) o.push([p[0] / 1e5, p[1] / 1e5]);
    k ^= 1;
  }
  return o;
}
function decode(s) {
  let i = 0,
    p = [0, 0, 0],
    k = 0,
    o = [];
  while (i < s.length) {
    let b,
      r = 0,
      sh = 0;
    do {
      b = s.charCodeAt(i++) - 63;
      r |= (b & 31) << sh;
      sh += 5;
    } while (b >= 32);
    p[k] += r & 1 ? ~(r >> 1) : r >> 1;
    if (k === 2) o.push([p[0] / 1e5, p[1] / 1e5, p[2]]);
    k = (k + 1) % 3;
  }
  return o;
}
let KX = Math.cos((45.75 * Math.PI) / 180) * M;
function reglerLat(la) {
  KX = Math.cos((la * Math.PI) / 180) * M;
}
function dist(a, b) {
  const dx = (a[1] - b[1]) * KX,
    dy = (a[0] - b[0]) * M;
  return Math.sqrt(dx * dx + dy * dy);
}
function initNet(D) {
  reglerLat(D.lat);
  PG = null;
  DC.clear();
  D.ow = D.ow || [];
  D.ows = D.ows || [""];
  D.names = D.names.map(joli);
  D.poi.forEach((p) => (p[2] = joli(p[2])));
  const n = D.g.length;
  G = {
    n,
    nn: D.nn,
    D,
    c: new Array(n),
    cum: new Array(n),
    len: new Float32Array(n),
    a: Int32Array.from(D.a),
    b: Int32Array.from(D.b),
    t: new Uint8Array(n),
    imp: new Uint8Array(n),
    s: new Uint8Array(n),
    src: new Uint8Array(n),
    cad: new Uint8Array(n),
    fl: Uint8Array.from(D.fl),
    q: new Uint8Array(n * 8),
    slope: new Float32Array(n),
    nx: new Float64Array(D.nn),
    ny: new Float64Array(D.nn),
    grid: new Map(),
  };
  for (let i = 0; i < n; i++) {
    const c = decode(D.g[i]);
    G.c[i] = c;
    const m = [0];
    for (let k = 1; k < c.length; k++) m.push(m[k - 1] + dist(c[k - 1], c[k]));
    G.cum[i] = m;
    G.len[i] = Math.max(0.5, m[m.length - 1]);
    G.t[i] = +D.t[i];
    G.imp[i] = +D.imp[i];
    G.s[i] = +D.s[i];
    G.src[i] = +D.src[i];
    G.cad[i] = 0;
    for (let k = 0; k < 8; k++) G.q[i * 8 + k] = D.q.charCodeAt(i * 8 + k) - 48;
    G.q[i * 8 + 3] = Math.max(G.q[i * 8 + 2], G.q[i * 8 + 3]);
    G.slope[i] = G.len[i] > 25 ? Math.abs(c[c.length - 1][2] - c[0][2]) / G.len[i] : 0;
    G.ny[G.a[i]] = c[0][0];
    G.nx[G.a[i]] = c[0][1];
    const e = c[c.length - 1];
    G.ny[G.b[i]] = e[0];
    G.nx[G.b[i]] = e[1];
    const seen = new Set();
    for (let k = 1; k < c.length; k++) {
      const L = m[k] - m[k - 1],
        st = Math.max(1, Math.ceil(L / 150));
      for (let j = 0; j <= st; j++) {
        const f = j / st,
          key = gk(c[k - 1][0] + (c[k][0] - c[k - 1][0]) * f, c[k - 1][1] + (c[k][1] - c[k - 1][1]) * f);
        if (!seen.has(key)) {
          seen.add(key);
          let l = G.grid.get(key);
          if (!l) G.grid.set(key, (l = []));
          l.push(i);
        }
      }
    }
  }
  const deg = new Int32Array(D.nn + 1);
  for (let i = 0; i < n; i++) {
    deg[G.a[i] + 1]++;
    deg[G.b[i] + 1]++;
  }
  for (let i = 0; i < D.nn; i++) deg[i + 1] += deg[i];
  G.off = deg;
  G.adj = new Int32Array(2 * n);
  const p = deg.slice();
  for (let i = 0; i < n; i++) {
    G.adj[p[G.a[i]]++] = i;
    G.adj[p[G.b[i]]++] = i;
  }
  G.g = new Float64Array(D.nn);
  G.pe = new Int32Array(D.nn);
  G.st = new Int32Array(D.nn);
  G.dl = new Float32Array(D.nn);
  G.stamp = 0;
  // plus grande composante
  G.comp = new Int32Array(D.nn).fill(-1);
  let best = 0,
    bi = -1;
  for (let s = 0; s < D.nn; s++) {
    if (G.comp[s] >= 0) continue;
    let q = [s],
      c = 0;
    G.comp[s] = s;
    while (q.length) {
      const u = q.pop();
      c++;
      for (let k = G.off[u]; k < G.off[u + 1]; k++) {
        const e = G.adj[k],
          v = G.a[e] === u ? G.b[e] : G.a[e];
        if (G.comp[v] < 0) {
          G.comp[v] = s;
          q.push(v);
        }
      }
    }
    if (c > best) {
      best = c;
      bi = s;
    }
  }
  G.big = bi;
  return G;
}
const GS = 0.0035;
function gk(la, lo) {
  return Math.floor(la / GS) * 100000 + Math.floor((lo + 5) / GS);
}
/* point du réseau le plus proche : {e,d (m le long),p,dist} */
function snap(la, lo, max = 120, ok = null) {
  let best = null;
  const r = Math.ceil(max / (GS * KX));
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const l = G.grid.get(gk(la + y * GS, lo + x * GS));
      if (!l) continue;
      for (const e of l) {
        if (ok && !ok(e)) continue;
        const c = G.c[e],
          m = G.cum[e];
        for (let k = 1; k < c.length; k++) {
          const ax = (c[k - 1][1] - lo) * KX,
            ay = (c[k - 1][0] - la) * M,
            bx = (c[k][1] - lo) * KX,
            by = (c[k][0] - la) * M,
            dx = bx - ax,
            dy = by - ay,
            L = dx * dx + dy * dy;
          let t = L ? -(ax * dx + ay * dy) / L : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = ax + t * dx,
            py = ay + t * dy,
            d = Math.sqrt(px * px + py * py);
          if (d < max && (!best || d < best.dist))
            best = {
              e,
              d: m[k - 1] + t * (m[k] - m[k - 1]),
              dist: d,
              p: [
                c[k - 1][0] + t * (c[k][0] - c[k - 1][0]),
                c[k - 1][1] + t * (c[k][1] - c[k - 1][1]),
                c[k - 1][2] + t * (c[k][2] - c[k - 1][2]),
              ],
            };
        }
      }
    }
  return best;
}
/* coût par mètre selon pratique */
const FT = {
  pied: [1, 1, 1.05, 1.5, 0, 1.15, 1.1, 1e9, 1.05],
  course: [1, 1, 1.05, 1.45, 0, 1.6, 1.05, 1e9, 1.05],
  vtt: [1, 0.95, 1, 1.4, 0, 9, 1, 1e9, 1.2],
  vtc: [7, 1.9, 1, 1.05, 0, 1e9, 0.7, 1e9, 1e9],
  rou: [1e9, 1e9, 1e9, 1, 0, 1e9, 1.05, 1e9, 1e9],
  swim: [1, 1, 1.1, 1.6, 0, 1.4, 1.2, 0.7, 1.1],
};
const FI = {
  pied: [0, 14, 9, 4.5, 2.3],
  course: [0, 14, 9, 4.5, 2.3],
  vtt: [0, 1e9, 9, 4, 2.1],
  vtc: [0, 1e9, 9, 3.6, 1.6],
  rou: [0, 1e9, 6, 2.3, 1.2],
  swim: [0, 14, 9, 4.5, 2.3],
};
function costs(o) {
  // o:{prat:[],ev:{},w:{},attr:0..1}
  const F = new Float32Array(G.n),
    pr = o.prat && o.prat.length ? o.prat : ["pied"],
    W = o.w || {};
  let sw = 0;
  const ws = CRIT.map((c) => {
    const v = W[c[0]] == null ? 1 : W[c[0]];
    sw += v;
    return v;
  });
  const wo = W.ombre == null ? 0.7 : W.ombre;
  sw += wo;
  const at = o.attr || 0;
  for (let i = 0; i < G.n; i++) {
    const t = G.t[i],
      im = G.imp[i],
      s = G.s[i],
      fl = G.fl[i];
    let f = 0;
    for (const p of pr) {
      let x = t === 4 ? FI[p][Math.min(4, im)] || 1.3 : FT[p][t];
      if (p === "vtc" && t < 2 && (s === 1 || s === 2)) x = 1.1;
      /* vélo de route : du revêtu, rien d'autre */ if (p === "rou") {
        if (s === 2 || s === 3) x = 1e9;
        else if (s === 0 && t === 6) x = 3;
      }
      if (x > f) f = x;
    }
    const E = o.ev || {},
      ap = (k, c, m) => {
        if (!c) return;
        const v = E[k];
        if (v === "interdit") f = 1e9;
        else if (v === "evite") f *= m;
      };
    ap("routes", t === 4 && im <= 4, im <= 3 ? 3 : 1.7);
    ap("bitume", s === 1, 2.2);
    ap("prive", fl & 1, 6);
    ap("parcelle", G.cad[i] === 2 && (t < 3 || t >= 7), 2.2);
    ap("cadastre", t === 7, 2);
    ap("strict", fl & 4, 4);
    ap("n2000", fl & 2, 2);
    ap("bourg", fl & 32, 2);
    ap("pente", G.slope[i] > (pr.includes("vtc") ? 0.07 : 0.1), 2.2);
    if (at && f < 1e8) {
      let v = 0;
      for (let k = 0; k < 5; k++) v += ws[k] * G.q[i * 8 + CRIT[k][2]];
      v += wo * G.q[i * 8 + 7];
      v = sw ? v / (9 * sw) : 0;
      f *= 1 - at * Math.min(1, v * 1.7) * 0.72;
    }
    if (o.neuf && o.neuf[i]) f *= 2.2;
    if (o.bois) {
      const b = G.q[i * 8 + 6] / 9;
      f *= (1 - 0.75 * b) * (b < 0.3 ? 1.4 : 1);
    }
    F[i] = f >= 1e8 ? Infinity : Math.max(0.12, f);
  }
  return F;
}
/* tas binaire */
const HK = [],
  HV = [];
let hn = 0;
function hpush(k, v) {
  let i = hn++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (HK[p] <= k) break;
    HK[i] = HK[p];
    HV[i] = HV[p];
    i = p;
  }
  HK[i] = k;
  HV[i] = v;
}
function hpop() {
  const r = HV[0];
  hk0 = HK[0];
  const k = HK[--hn],
    v = HV[hn];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= hn) break;
    if (c + 1 < hn && HK[c + 1] < HK[c]) c++;
    if (HK[c] >= k) break;
    HK[i] = HK[c];
    HV[i] = HV[c];
    i = c;
  }
  HK[i] = k;
  HV[i] = v;
  return r;
}
let hk0 = 0;
/* Dijkstra : src=[[node,cout]], arrêt sur cibles, pen=Map arête->facteur */
function dijk(src, F, targets, pen, maxLen) {
  const g = G.g,
    pe = G.pe,
    st = G.st,
    dl = G.dl,
    S = ++G.stamp;
  hn = 0;
  let left = targets ? targets.size : 0;
  const done = new Set();
  for (const [n, c] of src) {
    if (st[n] !== S || c < g[n]) {
      st[n] = S;
      g[n] = c;
      pe[n] = -1;
      dl[n] = 0;
      hpush(c, n);
    }
  }
  while (hn) {
    const u = hpop(),
      k = hk0;
    if (k > g[u] + 1e-9) continue;
    if (targets && targets.has(u) && !done.has(u)) {
      done.add(u);
      if (--left === 0) break;
    }
    if (maxLen && dl[u] > maxLen) continue;
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const e = G.adj[j],
        f = F[e];
      if (f === Infinity) continue;
      const v = G.a[e] === u ? G.b[e] : G.a[e];
      let c = k + G.len[e] * f * (pen && pen.has(e) ? pen.get(e) : 1);
      if (st[v] !== S || c < g[v] - 1e-9) {
        st[v] = S;
        g[v] = c;
        pe[v] = e;
        dl[v] = dl[u] + G.len[e];
        hpush(c, v);
      }
    }
  }
  return S;
}
function back(n) {
  const P = [];
  let u = n,
    k = 0;
  while (G.pe[u] >= 0 && k++ < 1e5) {
    const e = G.pe[u],
      fw = G.b[e] === u;
    P.push(fw ? { e, f0: 0, f1: G.len[e] } : { e, f0: G.len[e], f1: 0 });
    u = fw ? G.a[e] : G.b[e];
  }
  P.reverse();
  return { P, from: u };
}
/* itinéraire entre deux points accrochés */
function route(A, B, F, pen) {
  const fA = isFinite(F[A.e]) ? F[A.e] : 20,
    fB = isFinite(F[B.e]) ? F[B.e] : 20,
    LA = G.len[A.e],
    LB = G.len[B.e];
  let best = null;
  if (A.e === B.e) best = { c: Math.abs(A.d - B.d) * fA, P: [{ e: A.e, f0: A.d, f1: B.d }] };
  const S = dijk(
    [
      [G.a[A.e], A.d * fA],
      [G.b[A.e], (LA - A.d) * fA],
    ],
    F,
    new Set([G.a[B.e], G.b[B.e]]),
    pen,
  );
  for (const [n, c, f0] of [
    [G.a[B.e], B.d * fB, 0],
    [G.b[B.e], (LB - B.d) * fB, LB],
  ]) {
    if (G.st[n] !== S) continue;
    const t = G.g[n] + c;
    if (!best || t < best.c - 1e-6) {
      const { P, from } = back(n);
      const r = [{ e: A.e, f0: A.d, f1: from === G.a[A.e] ? 0 : LA }, ...P, { e: B.e, f0, f1: B.d }];
      // source ambiguë si boucle a==b
      best = { c: t, P: r.filter((x) => Math.abs(x.f0 - x.f1) > 0.05) };
    }
  }
  return best && best.P;
}
function pieceCoords(p) {
  if (p.free) return p.free;
  const c = G.c[p.e],
    m = G.cum[p.e],
    lo = Math.min(p.f0, p.f1),
    hi = Math.max(p.f0, p.f1),
    o = [];
  const at = (d) => {
    let k = 1;
    while (k < m.length - 1 && m[k] < d) k++;
    const L = m[k] - m[k - 1] || 1,
      t = Math.max(0, Math.min(1, (d - m[k - 1]) / L));
    return [
      c[k - 1][0] + t * (c[k][0] - c[k - 1][0]),
      c[k - 1][1] + t * (c[k][1] - c[k - 1][1]),
      c[k - 1][2] + t * (c[k][2] - c[k - 1][2]),
    ];
  };
  o.push(at(lo));
  for (let k = 0; k < m.length; k++) if (m[k] > lo + 0.3 && m[k] < hi - 0.3) o.push(c[k]);
  o.push(at(hi));
  return p.f0 <= p.f1 ? o : o.reverse();
}
/* tronçons colorés : {k:revêtement ou "L" si hors chemin connu, c} */
const terre = (e) => G.t[e] !== 7;
/* un morceau libre peut être nagé (p.nage) : il compte alors comme une traversée */
const estNage = (p) => (p.free ? !!p.nage : G.t[p.e] === 7);
function runs(P) {
  const o = [];
  let l = null;
  const add = (k, c) => {
    if (l && l.k === k) l.c.push(...c);
    else {
      l = { k, c: [...c] };
      o.push(l);
    }
  };
  for (const p of P) {
    const c = pieceCoords(p);
    if (!p.free) {
      add(G.s[p.e], c);
      continue;
    }
    if (p.nage) {
      add(4, c);
      continue;
    }
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1],
        b = c[i],
        s = snap((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 14, terre);
      add(s ? G.s[s.e] : "L", [a, b]);
    }
  }
  return o;
}
function coords(P) {
  const o = [];
  for (const p of P)
    for (const q of pieceCoords(p)) {
      const l = o[o.length - 1];
      if (!l || Math.abs(l[0] - q[0]) > 1e-6 || Math.abs(l[1] - q[1]) > 1e-6) o.push(q);
    }
  return o;
}
/* supprime les allers-retours immédiats */
function prune(P) {
  const o = [];
  for (const p of P) {
    const l = o[o.length - 1];
    if (l && !p.free && !l.free && l.e === p.e && (l.f1 - l.f0) * (p.f1 - p.f0) < 0 && Math.abs(l.f1 - p.f0) < 0.5) {
      const f0 = l.f0,
        f1 = p.f1;
      o.pop();
      if (Math.abs(f0 - f1) > 0.5) o.push({ e: p.e, f0, f1 });
    } else o.push({ ...p });
  }
  return o;
}
/* échantillons le long du tracé */
function samples(P, step = 15) {
  const S = [];
  let D = 0;
  for (const p of P) {
    const c = pieceCoords(p);
    let L = 0;
    const m = [0];
    for (let k = 1; k < c.length; k++) {
      L += dist(c[k - 1], c[k]);
      m.push(L);
    }
    if (L < 0.05) continue;
    const n = Math.max(1, Math.round(L / step));
    let k = 1;
    for (let j = 0; j < n; j++) {
      const d = (L * (j + 0.5)) / n;
      while (k < m.length - 1 && m[k] < d) k++;
      const t = (d - m[k - 1]) / (m[k] - m[k - 1] || 1),
        q = [0, 1, 2].map((i) => c[k - 1][i] + t * (c[k][i] - c[k - 1][i]));
      let e = p.free ? -1 : p.e;
      if (p.free && !p.nage) {
        const s = snap(q[0], q[1], 14, terre);
        if (s) e = s.e;
      }
      S.push({ p: q, d: D + d, w: L / n, e, free: !!p.free, nage: !!p.nage });
    }
    D += L;
  }
  return { S, L: D };
}
function smoothZ(S, L) {
  const n = Math.max(2, Math.min(1200, Math.ceil(L / 25))),
    z = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const d = (L * i) / n;
    while (k < S.length - 1 && S[k + 1].d < d) k++;
    const a = S[k],
      b = S[Math.min(S.length - 1, k + 1)],
      t = b.d > a.d ? Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d))) : 0;
    z.push(a.p[2] + (b.p[2] - a.p[2]) * t);
  }
  const r = z.map((_, i) => {
    let s = 0,
      c = 0;
    for (let j = -2; j <= 2; j++)
      if (z[i + j] != null) {
        s += z[i + j];
        c++;
      }
    return s / c;
  });
  let up = 0,
    dn = 0,
    ref = r[0];
  for (const v of r) {
    if (v - ref > 1.5) {
      up += v - ref;
      ref = v;
    } else if (ref - v > 1.5) {
      dn += ref - v;
      ref = v;
    }
  }
  return { z: r, up, dn, min: Math.min(...r), max: Math.max(...r) };
}
function analyse(P, prat, W, light) {
  const pr = prat && prat.length ? prat : ["pied"],
    { S, L } = samples(P, light ? 40 : 15);
  if (!S.length) return null;
  const R = {
    L,
    S,
    surf: [0, 0, 0, 0, 0],
    type: new Array(9).fill(0),
    unk: 0,
    free: 0,
    conf: 0,
    cad: [0, 0, 0, 0, 0, 0, 0, 0],
    own: new Map(),
    prive: 0,
    strict: 0,
    n2000: 0,
    bourg: 0,
    route: 0,
    src2: 0,
    src3: 0,
    osm: 0,
    ombre: 0,
    noShade: 0,
  };
  const m = new Array(8).fill(0);
  let kn = 0,
    run = 0;
  const uniq = new Set();
  let rep = 0;
  for (const p of P)
    if (!p.free) {
      const k = p.e;
      if (uniq.has(k)) rep += Math.abs(p.f1 - p.f0);
      uniq.add(k);
    }
  for (const s of S) {
    const w = s.w,
      e = s.e;
    if (s.nage) {
      R.type[7] += w;
      R.surf[4] += w;
      run += w;
      if (run > R.noShade) R.noShade = run;
      continue;
    }
    if (s.free && e < 0) {
      R.free += w;
      R.surf[0] += w;
      run = 0;
      continue;
    }
    kn += w;
    R.surf[G.s[e]] += w;
    R.type[G.t[e]] += w;
    for (let k = 0; k < 8; k++) m[k] += w * G.q[e * 8 + k];
    const f = G.fl[e];
    if (f & 16) R.conf += w;
    R.cad[G.cad[e]] += w;
    if (G.D.ow[e]) {
      const n = G.D.ows[G.D.ow[e]];
      R.own.set(n, (R.own.get(n) || 0) + w);
    }
    if (f & 1) R.prive += w;
    if (f & 2) R.n2000 += w;
    if (f & 4) R.strict += w;
    if (f & 32) R.bourg += w;
    if (G.t[e] === 4 && G.imp[e] <= 4) R.route += w;
    if (G.src[e] === 1) R.osm += w;
    if (G.src[e] === 2) R.src2 += w;
    if (G.src[e] === 3) R.src3 += w;
    if (G.q[e * 8 + 7] < 3) {
      run += w;
      if (run > R.noShade) R.noShade = run;
    } else run = 0;
  }
  R.pub = R.cad[1] + R.cad[4] + R.cad[5] + R.cad[6] + R.cad[7];
  const mean = m.map((v) => (kn ? v / kn / 9 : 0));
  R.ombre = mean[7];
  R.bois = G.D.bo ? mean[6] * kn : null;
  R.rep = rep / L;
  const Z = smoothZ(S, L);
  Object.assign(R, { up: Z.up, dn: Z.dn, zmin: Z.min, zmax: Z.max, z: Z.z });
  R.poi = poisAlong(S, Math.max(...pr.map((p) => PRAT[p].poi)));
  const sw = (c) => {
      let v = 0;
      for (const p of R.poi) if (p.c === c) v += p.w * (p.off < 100 ? 1 : 0.6);
      return v;
    },
    ref = 3 + L / 2500;
  const n = (v, r) => Math.round(100 * Math.min(1, v / r)) / 10,
    sat = (v) => Math.round(100 * (1 - Math.exp(-v / ref))) / 10;
  R.note = {
    eco: n(mean[0], 0.85),
    pay: n(mean[1], 0.78),
    patr: sat(sw("arch") + sw("patr")),
    nat: n(mean[4] + Math.min(0.12, sw("nat") * 0.02), 0.85),
    calm: n(mean[5], 1),
  };
  let a = 0,
    b = 0;
  for (const c of CRIT) {
    const w = W && W[c[0]] != null ? W[c[0]] : 1;
    a += w * R.note[c[0]];
    b += w;
  }
  R.global = b ? Math.round((10 * a) / b) / 10 : 0;
  R.eau = R.poi.filter((p) => p.c === "eau");
  R.eaup = R.poi.filter((p) => p.c === "eaup");
  const ws = [
    0,
    ...R.poi
      .filter((p) => p.c === "eau" || p.c === "eaup")
      .map((p) => p.d)
      .sort((x, y) => x - y),
    L,
  ];
  R.gapEau = 0;
  for (let i = 1; i < ws.length; i++) R.gapEau = Math.max(R.gapEau, ws[i] - ws[i - 1]);
  R.cross = light ? 0 : crossings(P);
  const p0 = PRAT[pr[0]];
  R.nage = R.type[7];
  R.duree = (L - R.nage) / 1000 / p0.v + R.nage / 1000 / NAGE + R.up / p0.up;
  R.diff = diffic(L, R.up, pr[0]);
  return R;
}
function diffic(L, up, p) {
  const e = L / 1000 + up / 100,
    q = { pied: [6, 12, 20], course: [8, 15, 25], vtt: [14, 28, 45], vtc: [20, 40, 70], rou: [40, 80, 130], swim: [8, 16, 28] }[
      p
    ];
  return e < q[0] ? 0 : e < q[1] ? 1 : e < q[2] ? 2 : 3;
}
const DIFF = ["Très facile", "Facile", "Moyenne", "Difficile"];
function crossings(P) {
  let c = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1],
      b = P[i];
    if (a.free || b.free) continue;
    const n = a.f1 > a.f0 ? G.b[a.e] : G.a[a.e];
    if (Math.min(a.f1, G.len[a.e] - a.f1) > 1) continue;
    const big = (e) => G.t[e] === 4 && G.imp[e] <= 3;
    if (big(a.e) && big(b.e)) continue;
    for (let j = G.off[n]; j < G.off[n + 1]; j++)
      if (big(G.adj[j])) {
        c++;
        break;
      }
  }
  return c;
}
let PG = null;
function poiGrid() {
  PG = new Map();
  G.D.poi.forEach((p, i) => {
    const k = gk(p[3], p[4]);
    let l = PG.get(k);
    if (!l) PG.set(k, (l = []));
    l.push(i);
  });
}
function poisAlong(S, R) {
  if (!PG) poiGrid();
  const B = new Map();
  const r = Math.ceil(R / (GS * KX));
  let last = null;
  for (const s of S) {
    if (last && dist(last, s.p) < 35) continue;
    last = s.p;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const l = PG.get(gk(s.p[0] + y * GS, s.p[1] + x * GS));
        if (l)
          for (const i of l) {
            const q = G.D.poi[i],
              d = dist(s.p, [q[3], q[4]]);
            if (d <= R) {
              const o = B.get(i);
              if (!o || d < o.off) B.set(i, { i, off: d, d: s.d });
            }
          }
      }
  }
  return [...B.values()]
    .map((o) => {
      const q = G.D.poi[o.i];
      return { ...o, c: q[0], sub: q[1], n: q[2], la: q[3], lo: q[4], src: q[5], link: q[6], img: q[7], desc: q[8], w: q[9] };
    })
    .sort((a, b) => a.d - b.d)
    .filter((p, i, l) => {
      const k = cle(p.n);
      return (
        p.n.length < 10 || !l.slice(0, i).some((q) => q.n.length > 9 && cle(q.n) === k && dist([p.la, p.lo], [q.la, q.lo]) < 300)
      );
    });
}
const cle = (s) =>
  s
    .normalize("NFD")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
/* sections homogènes pour la fiche */
function sections(S, min = 250) {
  const o = [];
  for (const s of S) {
    const e = s.e,
      k = s.nage ? "7|4" : s.free && e < 0 ? "9|0" : G.t[e] + "|" + G.s[e],
      l = o[o.length - 1];
    if (l && l.k === k) {
      l.L += s.w;
      l.sh += (e < 0 ? 0 : G.q[e * 8 + 7] / 9) * s.w;
      if (e >= 0 && G.fl[e] & 16) l.cf += s.w;
      if (e >= 0 && G.D.names[G.D.n[e]]) l.nm.add(G.D.names[G.D.n[e]]);
    } else
      o.push({
        k,
        t: s.nage ? 7 : s.free && e < 0 ? 9 : G.t[e],
        s: s.nage ? 4 : e < 0 ? 0 : G.s[e],
        from: s.d - s.w / 2,
        L: s.w,
        sh: (e < 0 ? 0 : G.q[e * 8 + 7] / 9) * s.w,
        cf: e >= 0 && G.fl[e] & 16 ? s.w : 0,
        nm: new Set(e >= 0 && G.D.names[G.D.n[e]] ? [G.D.names[G.D.n[e]]] : []),
      });
  }
  while (o.length > 1) {
    let k = -1;
    for (let i = 0; i < o.length; i++) if (o[i].L < min && (k < 0 || o[i].L < o[k].L)) k = i;
    if (k < 0) break;
    const a = o[k - 1],
      b = o[k + 1],
      t = !a ? b : !b ? a : a.L > b.L ? a : b;
    t.L += o[k].L;
    t.sh += o[k].sh;
    t.cf += o[k].cf;
    if (t === b) t.from = o[k].from;
    o.splice(k, 1);
    for (let i = 1; i < o.length; i++)
      if (o[i].k === o[i - 1].k) {
        o[i - 1].L += o[i].L;
        o[i - 1].sh += o[i].sh;
        o[i - 1].cf += o[i].cf;
        o[i].nm.forEach((x) => o[i - 1].nm.add(x));
        o.splice(i--, 1);
      }
  }
  return o;
}
