/* ===== Recherche automatique ===== */
function rnd(a) {
  let s = a >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const comIdx = (p) => G.D.com.findIndex((c) => inPoly(p, c.g));
/* chemins de la commune, avec 25 m de tolérance : beaucoup suivent la limite */
const DC = new Map();
function dansCom(c) {
  if (DC.has(c)) return DC.get(c);
  const I = new Uint8Array(G.n),
    g = G.D.com[c].g;
  let a = 90,
    b = 180,
    x = -90,
    y = -180;
  for (const q of g.flat()) {
    a = Math.min(a, q[0]);
    x = Math.max(x, q[0]);
    b = Math.min(b, q[1]);
    y = Math.max(y, q[1]);
  }
  const t = 25 / M,
    u = 25 / KX,
    ok = (p) =>
      p[0] > a - t &&
      p[0] < x + t &&
      p[1] > b - u &&
      p[1] < y + u &&
      [
        [0, 0],
        [t, 0],
        [-t, 0],
        [0, u],
        [0, -u],
      ].some((d) => inPoly([p[0] + d[0], p[1] + d[1]], g));
  for (let i = 0; i < G.n; i++) I[i] = [0.05, 0.35, 0.65, 0.95].every((f) => ok(ptE(i, f))) ? 1 : 0;
  DC.set(c, I);
  return I;
}
function ptE(i, f) {
  const c = G.c[i],
    m = G.cum[i],
    d = m[m.length - 1] * f;
  let k = 1;
  while (k < m.length - 1 && m[k] < d) k++;
  const t = (d - m[k - 1]) / (m[k] - m[k - 1] || 1);
  return [c[k - 1][0] + t * (c[k][0] - c[k - 1][0]), c[k - 1][1] + t * (c[k][1] - c[k - 1][1])];
}
/* nombre de nages d'un tracé : une petite pause sur la berge ne compte pas comme une sortie de l'eau */
function nbNages(P) {
  let n = 0,
    sec = 1e9,
    l = 0;
  for (const p of P) {
    const L = Math.abs(p.f1 - p.f0);
    if (!p.free && estNage(p)) {
      if (L < 20) continue;
      if (sec >= 15) n++;
      sec = 0;
    } else sec += L;
  }
  return n;
}
/* swimrun avec un nombre de nages imposé : on choisit les nages, puis on les relie à pied */
function nagesVoulues(o, s, F0, eau, reach, R) {
  const F = F0.slice();
  for (const i of eau) F[i] *= 6;
  const S = dijk(
      [
        [G.a[s.e], s.d],
        [G.b[s.e], G.len[s.e] - s.d],
      ],
      F0,
      null,
      null,
      reach,
    ),
    d = (i) => Math.min(G.st[G.a[i]] === S ? G.dl[G.a[i]] : 1e9, G.st[G.b[i]] === S ? G.dl[G.b[i]] : 1e9),
    B = eau
      .map((i) => ({ i, l: d(i), c: ptE(i, 0.5), k: ((G.fl[i] >> 6) & 1) + ((G.fl[i] >> 7) & 1) }))
      .filter((w) => w.l < reach),
    n = o.nbn,
    but = (o.nage || G.len[eau[0]] * n) / n;
  let W = B.filter((w) => G.len[w.i] > but * 0.6 && G.len[w.i] < but * 1.5);
  if (W.length < n * 3)
    W = B.slice()
      .sort((a, b) => Math.abs(Math.log(G.len[a.i] / but)) - Math.abs(Math.log(G.len[b.i] / but)))
      .slice(0, Math.max(30, n * 8));
  return (L) => {
    if (W.length < n) return null;
    const tire = (l) => {
        let b = null,
          v = -1;
        for (let j = 0; j < 6; j++) {
          const w = l[(R() * l.length) | 0],
            x = ((1 + w.k * 0.8) * (0.3 + R())) / (1 + Math.abs(Math.log(G.len[w.i] / but)));
          if (x > v) {
            v = x;
            b = w;
          }
        }
        return b;
      },
      C = [tire(W)];
    while (C.length < n) {
      const l = W.filter(
        (w) =>
          C.every(
            (c) => c.i !== w.i && dist(c.c, w.c) > Math.max(60, but * 0.35) && G.a[c.i] !== G.a[w.i] && G.b[c.i] !== G.b[w.i],
          ) && dist(w.c, C[0].c) < L * 0.35,
      );
      if (!l.length) return null;
      C.push(tire(l));
    }
    const m = [s.p, ...C.map((c) => c.c)],
      y = m.reduce((a, p) => a + p[0], 0) / m.length,
      x = m.reduce((a, p) => a + p[1], 0) / m.length,
      an = (p) => Math.atan2(p[0] - y, (p[1] - x) * 0.7),
      a0 = an(s.p),
      tour = (p) => (an(p) - a0 + Math.PI * 4) % (Math.PI * 2);
    C.sort((a, b) => tour(a.c) - tour(b.c));
    if (R() < 0.5) C.reverse();
    const P = [],
      pen = new Map();
    let la = s;
    const va = (a, b) => {
      const r = route(a, b, F, pen);
      if (!r) return false;
      for (const q of r) pen.set(q.e, 5);
      P.push(...r);
      return true;
    };
    for (const c of C) {
      const e = c.i,
        g = G.len[e],
        q = ptE(e, 0),
        z = ptE(e, 1),
        dr = dist(la.p, q) < dist(la.p, z) !== R() < 0.15;
      if (!va(la, { e, d: dr ? 0 : g })) return null;
      P.push({ e, f0: dr ? 0 : g, f1: dr ? g : 0 });
      pen.set(e, 5);
      la = { e, d: dr ? g : 0, p: dr ? z : q };
    }
    return va(la, s) ? P : null;
  };
}
async function chercher(o, prog, stop) {
  // o:{prat,start:[la,lo]|null,end,zone(poly com)|null,forme,km:[a,b],up,diff,w,ev,nb}
  const F0 = costs({ prat: o.prat, bois: o.bois, neuf: o.neuf, ev: o.ev, w: o.w, attr: 0.85 }),
    R = rnd(o.seed || 1),
    p0 = o.prat[0] || "pied",
    out = [];
  const W = o.w || {};
  const okE = (e) => isFinite(F0[e]) && G.t[e] !== 7,
    nageP = p0 === "swim";
  /* nage souhaitée : plus elle est longue, plus l'eau attire le tracé */ if (nageP && o.nage) {
    const x = Math.max(0.3, Math.min(5, Math.pow((0.15 * o.cible * 1000) / o.nage, 1.25)));
    for (let i = 0; i < G.n; i++) if (G.t[i] === 7) F0[i] *= x;
  }
  if (nageP)
    for (let i = 0; i < G.n; i++) if (G.t[i] === 7) F0[i] *= [1.5, 0.95, 0.6][((G.fl[i] >> 6) & 1) + ((G.fl[i] >> 7) & 1)];
  /* accès connus d'abord */ const eau_ = [];
  if (nageP) for (let i = 0; i < G.n; i++) if (G.t[i] === 7) eau_.push(i);
  let kEau = 1;
  const FC = new Map(),
    Fpour = (p) => {
      if (!o.hors || o.hors === "non") return F0;
      const c = comIdx(p);
      if (c < 0) return F0;
      if (!FC.has(c)) {
        const I = dansCom(c),
          f = F0.slice();
        for (let i = 0; i < G.n; i++) if (!I[i]) f[i] = o.hors === "interdit" ? Infinity : f[i] * 3;
        FC.set(c, f);
      }
      return FC.get(c);
    };
  let km = o.km || PRAT[p0].lo;
  const loops = o.forme !== "aller";
  const X = { court: 0, long: 0, up: 0, diff: 0, route: 0, mur: 0, upm: Infinity, difs: new Set(), lmin: Infinity, lmax: 0 };
  const nodeV = new Float32Array(G.nn);
  {
    const cnt = new Uint8Array(G.nn);
    for (let i = 0; i < G.n; i++) {
      if (!okE(i)) continue;
      let v = 0,
        s = 0;
      for (let k = 0; k < 5; k++) {
        const w = W[CRIT[k][0]] == null ? 1 : W[CRIT[k][0]];
        v += (w * G.q[i * 8 + CRIT[k][2]]) / 9;
        s += w;
      }
      const wo = W.ombre == null ? 0.7 : W.ombre;
      v += (wo * G.q[i * 8 + 7]) / 9;
      s += wo;
      v /= s || 1;
      if (o.bois) v = v * 0.25 + G.q[i * 8 + 6] / 12;
      for (const n of [G.a[i], G.b[i]]) {
        nodeV[n] += v;
        cnt[n]++;
      }
    }
    for (let i = 0; i < G.nn; i++) if (cnt[i]) nodeV[i] /= cnt[i];
  }
  // départs
  let starts = [];
  if (o.start) {
    const s = snap(o.start[0], o.start[1], 600, okE);
    if (s) starts = [s];
  } else if (o.bois && (starts = departsBois(o, okE)).length);
  else {
    const c = [];
    for (const p of G.D.poi) {
      const w = { park: 1, mairie: 1.2, gare: 1.3, arch: 0.8, pique: 0.7 }[p[0]];
      if (!w) continue;
      if (o.zone && !inPoly([p[3], p[4]], o.zone)) continue;
      const s = snap(p[3], p[4], 200, okE);
      if (!s || G.comp[G.a[s.e]] !== G.big) continue;
      let v = 0,
        n = 0;
      const q = G.off;
      v = nodeV[G.a[s.e]];
      c.push({ s, v: w * (0.35 + v) * (0.6 + R() * 0.8) });
    }
    c.sort((a, b) => b.v - a.v);
    for (const x of c) {
      if (starts.length >= (o.zone ? 7 : 14)) break;
      if (starts.every((y) => dist(y.p, x.s.p) > (o.zone ? 600 : 2500))) starts.push(x.s);
    }
    if (!starts.length && o.zone) {
      const z = o.centre;
      const s = snap(z[0], z[1], 1500, okE);
      if (s) starts = [s];
    }
  }
  if (!starts.length) return { res: [], diag: diagnostic(o, X, 0) };
  const choisir = () => {
    out.sort((a, b) => b.sc - a.sc);
    const res = [],
      part = (c) => c.A.bois / c.A.L,
      mx_ = o.bois ? Math.max(0, ...out.map(part)) : 0;
    /* dans les bois : plutôt deux boucles voisines en forêt qu'une boucle loin des arbres */
    for (const [mn, ec, en] of o.bois
      ? [
          [0.65, 0.55],
          [0.65, 0.75],
          [0, 0.55],
        ]
      : /* swimrun : d'abord les boucles aux accès connus, si la nage reste proche de celle demandée */ nageP && o.nbn
        ? [
            [0.5, 0.55, 0],
            [0, 0.55, 0],
            [0, 0.55, 1],
            [0, 0.55],
          ]
        : nageP
          ? [
              [0.99, 0.55],
              [0.5, 0.55],
              [0.2, 0.55],
              [0, 0.55],
            ]
          : [[0, 0.55]])
      for (const c of out) {
        if (res.length >= (o.nb || 5)) break;
        if (
          res.includes(c) ||
          (en != null && (Math.abs(c.nn - o.nbn) > en || (o.nage && Math.abs(c.A.nage / o.nage - 1) > 0.45))) ||
          (o.pente && c.sc < out[0].sc - 7) ||
          (o.bois && part(c) < mx_ * mn) ||
          (nageP && !o.bois && mn && (c.kn < mn || c.sc < out[0].sc - 9 || (o.nage && Math.abs(c.A.nage / o.nage - 1) > 0.3)))
        )
          continue;
        const L = c.A.L;
        if (
          res.every((r) => {
            let i = 0;
            for (const e of c.ids) if (r.ids.has(e)) i += G.len[e];
            return i / Math.min(L, r.A.L) < ec;
          }) &&
          (o.start || res.filter((r) => r.si === c.si).length < (o.zone ? 3 : 1))
        )
          res.push(c);
      }
    return res;
  };
  const t0 = Date.now(),
    budget = o.budget || 9000,
    per = budget / starts.length;
  let tries = 0,
    lastY = Date.now();
  for (let si = 0; si < starts.length; si++) {
    const s = starts[si],
      F = Fpour(s.p),
      t1 = Date.now();
    if (stop && stop()) break;
    let shape = 0.3;
    let k = 0;
    const Lm = ((km[0] + km[1]) / 2) * 1000,
      tree = (() => {
        const S = dijk(
          [
            [G.a[s.e], s.d],
            [G.b[s.e], G.len[s.e] - s.d],
          ],
          F,
          null,
          null,
          km[1] * 1000 * 0.95,
        );
        const l = [],
          d = new Map();
        for (let i = 0; i < G.nn; i++)
          if (G.st[i] === S && G.dl[i] > 250) {
            l.push(i);
            d.set(i, G.dl[i]);
          }
        return { l, d };
      })();
    if (tree.l.length < 5) {
      X.mur++;
      continue;
    }
    const lot = nageP && o.nbn && loops && !o.via ? nagesVoulues(o, s, F, eau_, km[1] * 500, R) : null;
    const nV = o.via ? snap(o.via[0], o.via[1], 400, okE) : null;
    if (o.via && !nV)
      return { res: [], diag: { t: "Aucun chemin praticable tout près de ce lieu de passage. Déplacez-le un peu.", k: "" } };
    if (nV) {
      const d = Math.min(...[G.a[nV.e], G.b[nV.e]].map((n) => tree.d.get(n) || (G.st[n] === G.stamp ? 0 : 1e9)));
      if (d > km[1] * 1000 * (loops ? 0.56 : 0.95)) {
        X.loinV = Math.min(X.loinV || 1e9, d);
        continue;
      }
    }
    const eauN = o.eau
      ? G.D.poi
          .filter((p) => p[0] === "eau")
          .map((p) => snap(p[3], p[4], 80, okE))
          .filter(Boolean)
      : [];
    /* nages entre accès connus : on y fait passer exprès une partie des essais */ const nageN = nageP
        ? eau_
            .filter((i) => (G.fl[i] >> 6) & 3)
            .map((i) => ({
              e: i,
              d: G.len[i] / 2,
              k: ((G.fl[i] >> 6) & 3) === 3 ? 3 : 1,
              l: Math.min(tree.d.get(G.a[i]) || 1e9, tree.d.get(G.b[i]) || 1e9),
            }))
            .filter((w) => w.l < km[1] * 500 && w.l > 150)
        : [],
      tireN = () => {
        let b = null,
          v = -1;
        for (let j = 0; j < 5; j++) {
          const w = nageN[(R() * nageN.length) | 0],
            x = w.k * (0.3 + R());
          if (x > v) {
            v = x;
            b = w;
          }
        }
        return b;
      };
    let sv = 0.3;
    const endS = o.end ? snap(o.end[0], o.end[1], 1500, okE) : null;
    if (o.end && !endS)
      return { res: [], diag: { t: "Aucun chemin praticable près de cette arrivée. Déplacez-la un peu.", k: "" } };
    const pick = (lo, hi, ref, rlo, rhi) => {
      let b = -1,
        bv = -1;
      for (let j = 0; j < 90; j++) {
        const n = tree.l[(R() * tree.l.length) | 0],
          d = tree.d.get(n);
        if (d < lo || d > hi) continue;
        if (ref != null) {
          const e = dist([G.ny[ref], G.nx[ref]], [G.ny[n], G.nx[n]]);
          if (e < rlo || e > rhi) continue;
        }
        const v = nodeV[n] * (0.5 + R()) * (o.hors === "evite" && F[G.adj[G.off[n]]] > F0[G.adj[G.off[n]]] * 1.5 ? 0.3 : 1);
        if (v > bv) {
          bv = v;
          b = n;
        }
      }
      return b;
    };
    while (Date.now() - t1 < per && k < (o.bois ? 400 : 140)) {
      k++;
      tries++;
      const L = (km[0] + (km[1] - km[0]) * R()) * 1000;
      let via = [];
      if (!lot) {
        const nS = (n) => {
          const e = G.adj[G.off[n]];
          return { e, d: G.a[e] === n ? 0 : G.len[e] };
        };
        if (nV) {
          const lo = L * sv * 0.3,
            hi = L * sv * 1.3;
          if (!loops) {
            const e = pick(L * 0.7, L * 1.05);
            if (e < 0) continue;
            via = [nV, nS(e)];
          } else {
            const b = pick(lo, hi);
            if (b < 0) {
              sv = Math.min(0.5, sv * 1.1);
              continue;
            }
            via = R() < 0.5 ? [nV, nS(b)] : [nS(b), nV];
          }
        } else if (loops && eauN.length && R() < 0.65) {
          const c = eauN.filter((s) => {
            const d = tree.d.get(G.a[s.e]);
            return d > L * 0.08 && d < L * 0.5;
          });
          if (!c.length) continue;
          const w = c[(R() * c.length) | 0],
            b = pick(L * shape * 0.5, L * shape * 1.3);
          if (b < 0) continue;
          via = R() < 0.5 ? [w, nS(b)] : [nS(b), w];
        } else if (nageN.length && R() < 0.65) {
          const w = tireN();
          if (!loops) via = [w];
          else {
            const x = o.nage >= 900 && R() < 0.6 ? tireN() : null;
            if (x && x.e !== w.e) via = w.l < x.l ? [w, x] : [x, w];
            else {
              const b = pick(L * shape * 0.5, L * shape * 1.3);
              if (b < 0) continue;
              via = R() < 0.5 ? [w, nS(b)] : [nS(b), w];
            }
          }
        } else if (loops) {
          const a = pick(L * shape * 0.65, L * shape * 1.25);
          if (a < 0) {
            shape *= 0.96;
            continue;
          }
          const b = pick(L * shape * 0.6, L * shape * 1.3, a, L * shape * 0.35, L * shape * 1.05);
          if (b < 0) continue;
          via = [nS(a), nS(b)];
        } else if (endS) {
          if (k > 1) {
            const a = pick(L * 0.2, L * 0.7);
            if (a < 0) continue;
            via = [nS(a)];
          }
        } else {
          const a = pick(L * 0.75, L * 1.05);
          if (a < 0) continue;
          via = [nS(a)];
        }
      }
      let P = [],
        bad = false;
      const pen = new Map();
      if (lot) {
        P = lot(L);
        if (!P) continue;
      } else {
        const pts = [s, ...via];
        if (loops) pts.push(s);
        else if (endS) pts.push(endS);
        for (let i = 1; i < pts.length; i++) {
          const r = route(pts[i - 1], pts[i], F, pen);
          if (!r) {
            bad = true;
            X.route++;
            break;
          }
          for (const x of r) pen.set(x.e, 5);
          P.push(...r);
        }
      }
      if (bad) continue;
      const P0 = P;
      for (let z = 0; z < 3; z++) P = prune(P);
      /* un lieu au fond d'une impasse vaut l'aller-retour */ if (nV && !P.some((p) => p.e === nV.e)) P = P0;
      if (P.length < 2) continue;
      let len = 0;
      for (const p of P) len += Math.abs(p.f1 - p.f0);
      const tol = 0.12;
      X.lmin = Math.min(X.lmin, len);
      X.lmax = Math.max(X.lmax, len);
      if (len < km[0] * 1000 * (1 - tol)) {
        X.court++;
        sv = Math.min(0.5, sv * 1.06);
        if (loops) shape = Math.min(0.45, shape * 1.05);
        continue;
      }
      if (len > km[1] * 1000 * (1 + tol)) {
        X.long++;
        sv = Math.max(0.05, sv * 0.93);
        if (loops) shape = Math.max(0.12, shape * 0.95);
        continue;
      }
      if (!o.ev || true) {
        if (P.some((p) => !isFinite(F[p.e]) && Math.abs(p.f1 - p.f0) > 30)) continue;
      }
      const A = analyse(P, o.prat, W, true);
      if (!A) continue;
      if (o.up && A.up > o.up * 1.1) {
        X.up++;
        X.upm = Math.min(X.upm, A.up);
        continue;
      }
      if (o.diff != null && A.diff !== o.diff) {
        X.diff++;
        X.difs.add(A.diff);
        continue;
      }
      if (nageP) {
        const f = A.nage / A.L;
        /* trop ou pas assez de nage : on rend l'eau moins ou plus attirante pour les essais suivants */ if (o.nage) {
          const x = A.nage > o.nage * 1.25 ? 1.25 : A.nage < o.nage * 0.75 ? 0.8 : 1;
          if (x !== 1 && kEau * x < 12 && kEau * x > 0.12) {
            kEau *= x;
            for (const i of eau_) F[i] *= x;
          }
        }
        if (A.nage < 80 || f > (o.nage ? 0.7 : 0.42)) {
          X.nage = (X.nage || 0) + 1;
          continue;
        }
      }
      let sc =
        (nageP
          ? o.nage
            ? -Math.min(30, Math.max(0, Math.abs(A.nage / o.nage - 1) - 0.15) * 18)
            : 4 * Math.min(1, A.nage / A.L / 0.12)
          : 0) +
        A.global -
        A.rep * 6 -
        (A.route / A.L) * 3 +
        A.ombre * (W.ombre == null ? 0.7 : W.ombre) * 2;
      if (o.prat.some((p) => p !== "vtc" && p !== "rou")) sc -= (A.surf[1] / A.L) * 1.6;
      if (A.poi.some((p) => p.c === "park" && (p.d < 400 || p.d > A.L - 400))) sc += 0.3;
      if (A.eau.length) sc += 0.25;
      if (o.bois) sc += (14 * A.bois) / A.L;
      if (o.eau) sc += A.eau.some((p) => p.off < 90) ? 5 : 0;
      if (o.neuf) {
        let a = 0;
        for (const p of P) if (!o.neuf[p.e]) a += Math.abs(p.f1 - p.f0);
        sc += (12 * a) / A.L;
      }
      if (o.pente) sc += o.pente > 0 ? Math.min(45, (A.up / A.L) * 1000) * 0.45 : -Math.min(60, (A.up / A.L) * 1000) * 0.3;
      if (o.temps) sc -= Math.abs(A.duree / o.temps - 1) * 9;
      if (o.hors === "evite") {
        const c = comIdx(s.p);
        if (c >= 0) {
          const I = dansCom(c);
          let h = 0;
          for (const p of P) if (!I[p.e]) h += Math.abs(p.f1 - p.f0);
          sc -= (h / len) * 7;
        }
      }
      if (nageP) {
        let k = 0,
          c = 0;
        for (const p of P)
          if (G.t[p.e] === 7) {
            c += 2;
            k += ((G.fl[p.e] >> 6) & 1) + ((G.fl[p.e] >> 7) & 1);
          }
        if (c) {
          A.kn = k / c;
          sc += (8 * k) / c;
        }
        A.nn = nbNages(P);
        if (o.nbn) sc -= Math.abs(A.nn - o.nbn) * 8;
      }
      if (nageP && A.poi.some((p) => p.c === "bain")) sc += 2;
      if (nageP && !o.nage && A.nage / A.L > 0.18) sc -= (A.nage / A.L - 0.18) * 40;
      if (o.cible) sc -= Math.abs(len / 1000 / o.cible - 1) * 9;
      if (o.centre) sc -= Math.min(1.5, dist(s.p, o.centre) / 4000);
      out.push({
        P,
        A,
        sc,
        kn: A.kn || 0,
        nn: A.nn || 0,
        ids: new Set(P.map((p) => p.e)),
        via: via.map((v) => (v.d === 0 ? G.c[v.e][0] : G.c[v.e][G.c[v.e].length - 1])),
        s,
        si,
      });
      if (Date.now() - lastY > 60) {
        prog && prog((Date.now() - t0) / budget, out.length);
        await new Promise((r) => setTimeout(r));
        lastY = Date.now();
        if (stop && stop()) break;
      }
    }
    prog && prog((si + 1) / starts.length, out.length);
    if (o.partiel && out.length) {
      const l = choisir().slice(0, 3);
      for (const r of l)
        if (!r.fin) {
          r.A = analyse(r.P, o.prat, W);
          r.fin = 1;
        }
      o.partiel(l);
    }
    await new Promise((r) => setTimeout(r));
    lastY = Date.now();
  }
  const res = choisir();
  for (const r of res) r.A = analyse(r.P, o.prat, W);
  return { res, tries, cand: out.length, diag: out.length ? null : { ...diagnostic(o, X, starts.length), min: X.lmin } };
}
/* explique une recherche vide : la contrainte qui bloque et le réglage à changer */
function diagnostic(o, X, ns) {
  const s = o.start ? snap(o.start[0], o.start[1], 1500) : o.centre ? snap(o.centre[0], o.centre[1], 1500) : null,
    km = o.km,
    f1 = (v) => (v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  if (o.prat[0] === "swim" && (X.nage || !ns))
    return {
      t: "Pas de mer, de lac ni de rivière assez large assez près pour un swimrun ici. Essayez un de ces lieux :",
      b: "",
      k: "",
      bains: BAINS.filter((q) => q[2])
        .map((q) => ({ n: q[2], p: [q[0], q[1]], d: dist(o.centre || o.start, [q[0], q[1]]) }))
        .filter((q) => q.d > 2000)
        .sort((a, b) => a.d - b.d)
        .filter((q, i, l) => !l.slice(0, i).some((r) => dist(r.p, q.p) < 2500))
        .slice(0, 4),
    };
  if (X.loinV)
    return { t: `Ce lieu de passage est à ${f1(X.loinV)} km par les chemins, trop loin pour cette distance.`, b: "", k: "" };
  if (X.up && X.up >= X.diff)
    return {
      t: `Les tracés trouvés dépassent ${o.up} m de dénivelé. Le plus plat monte de ${Math.round(X.upm)} m.`,
      b: `Accepter ${Math.ceil(X.upm / 10) * 10} m`,
      k: "up",
      v: Math.ceil(X.upm / 10) * 10,
    };
  if (X.diff) {
    const d = [...X.difs].sort().map((i) => DIFF[i].toLowerCase());
    return {
      t: `À cette distance, les tracés trouvés sont de difficulté ${d.join(" ou ")}, pas ${DIFF[o.diff].toLowerCase()}.`,
      b: "Accepter toutes les difficultés",
      k: "diff",
    };
  }
  if (o.hors === "interdit") {
    const c = s ? comIdx(s.p) : -1;
    return {
      t: `Aucun tracé de ${f1(km[0] * 1000)} à ${f1(km[1] * 1000)} km trouvé sans sortir de ${c >= 0 ? "la commune (" + G.D.com[c].n + ")" : "la commune de départ"}.`,
      b: "Éviter au lieu d'interdire",
      k: "hors",
    };
  }
  const I = EVIT.filter((v) => (o.ev || {})[v[0]] === "interdit"),
    reach = (ev) => {
      const F = costs({ prat: o.prat, ev, w: o.w, attr: 0.4 }),
        q = s || G.D.com.map((c) => snap(c.p[0], c.p[1], 600)).find(Boolean);
      if (!q) return 0;
      const r = snap(q.p[0], q.p[1], 800, (e) => isFinite(F[e]));
      if (!r) return 0;
      const S = dijk(
        [
          [G.a[r.e], 0],
          [G.b[r.e], 0],
        ],
        F,
        null,
        null,
        km[1] * 600,
      );
      let n = 0;
      for (let i = 0; i < G.nn; i++) if (G.st[i] === S) n++;
      return n;
    };
  if (I.length && (!ns || X.mur || X.route || X.court)) {
    const b0 = reach(o.ev);
    let best = null;
    for (const v of I) {
      const n = reach({ ...o.ev, [v[0]]: "evite" });
      if (!best || n > best.n) best = { n, v };
    }
    if (best.n > b0 * 1.5 + 20)
      return {
        t: `L'interdiction « ${best.v[1]} » coupe le réseau : il ne reste pas assez de chemins reliés entre eux.`,
        b: "Passer en évitement et relancer",
        k: "ev",
        v: best.v[0],
      };
  }
  if (!ns) return { t: "Aucun chemin praticable près de ce départ.", b: "Chercher dans tout le territoire", k: "zone" };
  if (X.court + X.long)
    return {
      t: `Aucun tracé entre ${f1(km[0] * 1000)} et ${f1(km[1] * 1000)} km ici. Les tracés essayés font de ${f1(X.lmin)} à ${f1(X.lmax)} km.`,
      b: "Élargir la distance",
      k: "km",
      v: [
        Math.max(1, Math.floor(Math.min(km[0] * 0.7, X.lmin / 1000))),
        Math.ceil(Math.max(km[1] * 1.4, Math.min((X.lmin / 1000) * 1.3, X.lmax / 1000))),
      ],
    };
  return { t: "Aucun tracé ne convient ici.", b: "Chercher dans tout le territoire", k: "zone" };
}
function inPoly(p, polys) {
  let r = false;
  for (const g of polys) {
    let c = false;
    for (let i = 0, j = g.length - 1; i < g.length; j = i++) {
      if (g[i][0] > p[0] !== g[j][0] > p[0] && p[1] < ((g[j][1] - g[i][1]) * (p[0] - g[i][0])) / (g[j][0] - g[i][0]) + g[i][1])
        c = !c;
    }
    if (c) r = !r;
  }
  return r;
}
