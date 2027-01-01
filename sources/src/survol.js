/* ===== Trace : survol de la boucle =====
   Une vraie photo aérienne posée à plat et inclinée, la caméra suit le tracé. Aucun relief en 3D. */
const Survol = (() => {
  let S = null;
  const R0 = Math.PI * RT,
    lisse = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x)),
    mel = (a, b, t) => a + (b - a) * t,
    COTE = 2000,
    TOILE = 1300;
  const WMTS = { photo: ["ORTHOIMAGERY.ORTHOPHOTOS", "jpeg"], plan: ["GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "png"] },
    url = (k, z, x, y) =>
      TU(...WMTS[k])
        .replace("{z}", z)
        .replace("{x}", x)
        .replace("{y}", y);
  function prepare(f) {
    const D = [0],
      g = f.g;
    for (let i = 1; i < g.length; i++) D.push(D[i - 1] + dst(g[i - 1], g[i]));
    const Lt = D[D.length - 1] || 1,
      z = Lt > 26000 ? 14 : Lt > 15000 ? 15 : 16,
      res = (2 * R0) / (256 * 2 ** z),
      W = g.map((p) => [(mx(p[1]) + R0) / res, (R0 - my(p[0])) / res]),
      pm = Math.cos((g[0][0] * Math.PI) / 180) * res; /* mètres par pixel */
    const at = (d) => {
      d = Math.max(0, Math.min(Lt, d));
      let a = 0,
        b = D.length - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        D[m] <= d ? (a = m) : (b = m);
      }
      const t = (d - D[a]) / (D[b] - D[a] || 1);
      return [mel(W[a][0], W[b][0], t), mel(W[a][1], W[b][1], t)];
    };
    const dur_ = Math.min(60, 22 + (Lt / 1000) * 1.6) * 1000,
      N = 500,
      v = (Lt / dur_) * 1000,
      moy = (A, r) => {
        const o = [];
        for (let i = 0; i < A.length; i++) {
          let x = 0,
            y = 0,
            n = 0;
          for (let j = -r; j <= r; j++) {
            const q = A[Math.max(0, Math.min(A.length - 1, i + j))],
              w = r + 1 - Math.abs(j);
            x += q[0] * w;
            y += q[1] * w;
            n += w;
          }
          o.push([x / n, y / n]);
        }
        return o;
      };
    const brut = [];
    for (let i = 0; i <= N; i++) brut.push(at((Lt * i) / N));
    const r = Math.max(3, Math.round((N / (dur_ / 1000)) * 0.7)),
      cam = moy(brut, r),
      large = moy(brut, r * 4),
      cap = [];
    let h0 = null;
    for (let i = 0; i <= N; i++) {
      const a = large[Math.max(0, i - r)],
        b = large[Math.min(N, i + r * 3)];
      let h = Math.hypot(b[0] - a[0], b[1] - a[1]) < 2 && h0 != null ? h0 : Math.atan2(b[0] - a[0], a[1] - b[1]);
      if (h0 != null) while (h - h0 > Math.PI) h -= 2 * Math.PI;
      if (h0 != null) while (h - h0 < -Math.PI) h += 2 * Math.PI;
      cap.push([h, 0]);
      h0 = h;
    }
    const capL = moy(cap, r * 4).map((c) => c[0]);
    let x0 = 1e12,
      y0 = 1e12,
      x1 = -1e12,
      y1 = -1e12;
    for (const p of W) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    return {
      f,
      D,
      Lt,
      z,
      res,
      pm,
      W,
      at,
      cam,
      cap: capL,
      N,
      dur: dur_,
      v,
      bb: [x0, y0, x1, y1],
      nag: f.runs && f.nage > 50 ? nages(f) : [],
    };
  }
  const enNage = (d) => S.nag.find((n) => d >= n.a && d <= n.b);
  function ouvrir_(f) {
    fermer_();
    S = { ...prepare(f), t: 0, joue: true, fond: navigator.onLine === false ? "plan" : "photo", tu: new Map(), base: [], sg: [] };
    S.k1 = 0.78;
    const e = document.createElement("section");
    e.id = "survol";
    e.setAttribute("aria-label", "Survol de " + f.nom);
    e.innerHTML = `<div class="sc"><div class="pl"><div class="tu"></div><canvas></canvas></div></div><div class="br"></div><div class="sh"><div><b>${esc(f.nom)}</b><small>${chiffres(f)}</small></div><button id="svf" aria-label="Changer le fond de carte">${$("#bfond").innerHTML}</button><button id="svx" aria-label="Fermer le survol">${svg(IC.x)}</button></div>
<div class="sf" hidden><button class="btn o" id="svr">Revoir</button><button class="btn" id="svd">Démarrer</button></div>
<div class="sb_"><div class="sl"><button id="svp" aria-label="Pause"></button><div><b id="svk"></b><small>km</small></div><div><b id="sva"></b><small>m d'altitude</small></div><p id="svs"></p></div><svg id="svz" viewBox="0 0 320 44" preserveAspectRatio="none" role="slider" tabindex="0" aria-label="Avancer dans le parcours" aria-valuemin="0" aria-valuemax="100"></svg></div>`;
    document.body.append(e);
    S.e = e;
    S.pl = e.querySelector(".pl");
    S.te = e.querySelector(".tu");
    S.cv = e.querySelector(".pl>canvas");
    S.dpr = Math.min(2, devicePixelRatio || 1);
    S.cv.width = S.cv.height = TOILE * S.dpr;
    S.c = S.cv.getContext("2d");
    S.av = document.body.dataset.v;
    document.body.dataset.v = "survol";
    const z = f.z,
      lo = Math.min(...z),
      hi = Math.max(lo + 25, ...z),
      p = z
        .map((v, i) => `${((320 * i) / (z.length - 1)).toFixed(1)} ${(40 - (34 * (v - lo)) / (hi - lo)).toFixed(1)}`)
        .join("L");
    e.querySelector("#svz").innerHTML =
      `<clipPath id="svc"><rect id="svq" width="0" height="44"/></clipPath><path d="M0 44L${p}L320 44Z" fill="#c9cdc2"/><path d="M0 44L${p}L320 44Z" fill="var(--o)" clip-path="url(#svc)"/>${S.nag.map((n) => `<rect x="${(320 * n.a) / f.L}" y="40" width="${Math.max(3, (320 * (n.b - n.a)) / f.L)}" height="4" fill="#2a8be0"/>`).join("")}`;
    panneaux();
    communes();
    fondBase();
    lie();
    S.l0 = performance.now();
    S.attend = performance.now() + 2500;
    image(0);
    S.raf = requestAnimationFrame(tour);
  }
  /* panneaux debout sur le parcours : lieux remarquables et nages */
  function panneaux() {
    const f = S.f,
      r = { pano: 3, nat: 3, arch: 2, patr: 2, eau: 2, bain: 2 },
      l = (f.poi || [])
        .filter((p) => r[p.c] && p.off < 220 && !(GEN.test((p.n || "").trim()) && p.w < 2))
        .sort((a, b) => r[b.c] + b.w - r[a.c] - a.w),
      o = [];
    for (const p of l) {
      if (o.length >= 9) break;
      if (
        o.some(
          (q) =>
            Math.abs(q.d - p.d) < f.L * 0.07 || Math.hypot(q.x - (mx(p.lo) + R0) / S.res, q.y - (R0 - my(p.la)) / S.res) < 170,
        )
      )
        continue;
      o.push({
        d: p.d,
        x: (mx(p.lo) + R0) / S.res,
        y: (R0 - my(p.la)) / S.res,
        h: `<i style="background:${PC[p.c][0]}">${PC[p.c][1]}</i>${esc(p.n.length > 26 ? p.n.slice(0, 24).trim() + "…" : p.n)}`,
      });
    }
    S.nag.forEach((n, i) => {
      const q = S.at((n.a / f.L) * S.Lt);
      o.push({ d: n.a, x: q[0], y: q[1], h: `<i style="background:#0a6cba">${i + 1}</i>Nage, ${mt(n.L)}` });
    });
    for (const s of o) {
      const b = document.createElement("div");
      b.className = "pn_";
      b.innerHTML = `<span>${s.h}</span>`;
      S.pl.append(b);
      s.b = b;
    }
    S.sg = o;
    const m = document.createElement("div");
    m.className = "pn_ cr";
    m.innerHTML = `<span>${svg(IP[mv(f)])}</span>`;
    S.pl.append(m);
    S.cr = m;
  }
  /* limites et noms des communes, contours IGN ; hors réseau, celles du terrain déjà chargé */
  const PXc = (lo, la) => [(mx(lo) + R0) / S.res, (R0 - my(la)) / S.res],
    dedans = (p, rs) => {
      let k = false;
      for (const r of rs)
        for (let i = 0, j = r.length - 1; i < r.length; j = i++)
          if (
            r[i][1] > p[1] !== r[j][1] > p[1] &&
            p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]
          )
            k = !k;
      return k;
    };
  async function communes() {
    const moi_ = S,
      g = S.f.g,
      m = 1500 / S.pm,
      [bx0, by0, bx1, by1] = S.bb,
      la = g.map((p) => p[0]),
      lo = g.map((p) => p[1]),
      e = 0.014,
      bb = [Math.min(...lo) - e, Math.min(...la) - e, Math.max(...lo) + e, Math.max(...la) + e].map((v) => v.toFixed(3)).join();
    let C = null;
    try {
      const j = await appel(
        `${WFS}&TYPENAMES=${S.Lt < 22000 ? "BDTOPO_V3" : "ADMINEXPRESS-COG-CARTO.LATEST"}:commune&COUNT=150&SRSNAME=EPSG:4326&PROPERTYNAME=nom_officiel,geometrie&CQL_FILTER=${encodeURIComponent(`BBOX(geometrie,${bb},'EPSG:4326')`)}`,
        {},
        15000,
        1,
      );
      C = j.features
        .filter((f) => f.geometry)
        .map((f) => ({
          n: f.properties.nom_officiel,
          r: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat(),
        }));
    } catch (x) {}
    if (S !== moi_ || !C || !C.length) return;
    const X0 = bx0 - m,
      X1 = bx1 + m,
      Y0 = by0 - m,
      Y1 = by1 + m;
    S.com = C.map((c) => {
      const r = c.r
        .map((l) => {
          const o = [];
          let d = null;
          for (const q of l) {
            const p = PXc(q[0], q[1]);
            if (!d || Math.hypot(p[0] - d[0], p[1] - d[1]) > 5) o.push((d = p));
          }
          return o;
        })
        .filter((l) => l.length > 2);
      return { n: c.n, r };
    });
    /* seules les limites proches sont dessinées, chacune une seule fois même si deux communes la partagent */
    const vu_ = new Set(),
      cl = (a, b) => {
        const u = Math.round(a[0] / 3) + "," + Math.round(a[1] / 3),
          v = Math.round(b[0] / 3) + "," + Math.round(b[1] / 3);
        return u < v ? u + "|" + v : v + "|" + u;
      };
    S.lim = [];
    for (const c of S.com)
      for (const r of c.r) {
        let l = null;
        for (let i = 0; i < r.length; i++) {
          const a = r[i],
            b = r[(i + 1) % r.length],
            h = Math.max(a[0], b[0]) < X0 || Math.min(a[0], b[0]) > X1 || Math.max(a[1], b[1]) < Y0 || Math.min(a[1], b[1]) > Y1,
            k = cl(a, b);
          if (h || vu_.has(k)) {
            l = null;
            continue;
          }
          vu_.add(k);
          if (!l || l.length > 40) S.lim.push((l = [a]));
          l.push(b);
        }
      }
    for (const l of S.lim) {
      const x = l.map((p) => p[0]),
        y = l.map((p) => p[1]);
      l.b = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    }
    /* commune traversée à chaque instant, et panneau à chaque entrée */
    const N = Math.max(60, Math.round(S.Lt / 60)),
      qui = (p) => S.com.find((c) => dedans(p, c.r));
    S.cs = [];
    for (let i = 0; i <= N; i++) {
      const c = qui(S.at((S.Lt * i) / N)),
        n = c ? c.n : "",
        l = S.cs[S.cs.length - 1];
      if (!l || l.n !== n) S.cs.push({ n, a: (S.Lt * i) / N, b: (S.Lt * i) / N });
      else l.b = (S.Lt * i) / N;
    }
    /* frôler une limite sur moins de 120 m n'est pas y entrer */ for (let i = 1; i < S.cs.length; i++)
      if (S.cs.length > 1 && S.cs[i].b - S.cs[i].a < 120 && i < S.cs.length - 1) {
        S.cs[i - 1].b = S.cs[i].b;
        S.cs.splice(i--, 1);
      }
    for (let i = 1; i < S.cs.length; i++)
      if (S.cs[i].n === S.cs[i - 1].n) {
        S.cs[i - 1].b = S.cs[i].b;
        S.cs.splice(i--, 1);
      }
    const mets = (n, x, y, k) => {
      const b = document.createElement("div");
      b.className = "pn_ " + k;
      b.innerHTML = `<span>${esc(n)}</span>`;
      S.pl.append(b);
      return { b, x, y, n };
    };
    S.ent = S.cs
      .slice(1)
      .filter((c) => c.n)
      .map((c) => {
        const p = S.at(c.a);
        return mets(c.n, p[0], p[1], "vil");
      });
    const G_ = 44,
      T_ = new Map();
    for (let i = 0; i <= G_; i++)
      for (let j = 0; j <= G_; j++) {
        const p = [bx0 - m * 0.45 + ((bx1 - bx0 + m * 0.9) * i) / G_, by0 - m * 0.45 + ((by1 - by0 + m * 0.9) * j) / G_],
          c = qui(p);
        if (c) {
          let l = T_.get(c);
          if (!l) T_.set(c, (l = []));
          l.push(p);
        }
      }
    S.nomC = [];
    for (const [c, l] of T_) {
      if (l.length < G_ * G_ * 0.012) continue;
      const x = l.reduce((a, p) => a + p[0], 0) / l.length,
        y = l.reduce((a, p) => a + p[1], 0) / l.length,
        q = l.reduce((a, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a));
      S.nomC.push({ ...mets(c.n, q[0], q[1], "nomc"), t: l.length, tr: S.cs.some((s) => s.n === c.n) });
    }
    S.nomC.sort((a, b) => b.tr - a.tr || b.t - a.t);
    S.sale = 1;
  }
  function limites(x, X, Y, c, k) {
    if (!S.lim) return;
    const r = TOILE / 2 / k,
      ph = S.fond === "photo";
    x.beginPath();
    for (const l of S.lim) {
      if (l.b[2] < c[0] - r || l.b[0] > c[0] + r || l.b[3] < c[1] - r || l.b[1] > c[1] + r) continue;
      x.moveTo(X(l[0]), Y(l[0]));
      for (let i = 1; i < l.length; i++) x.lineTo(X(l[i]), Y(l[i]));
    }
    x.strokeStyle = ph ? "rgba(40,20,60,.42)" : "rgba(255,255,255,.75)";
    x.lineWidth = 5;
    x.stroke();
    x.setLineDash([11, 8]);
    x.strokeStyle = ph ? "#fff" : "#7a35a0";
    x.lineWidth = 2.4;
    x.stroke();
    x.setLineDash([]);
  }
  const pose = (z, x, y, cl) => {
    const k = 2 ** (S.z - z),
      n = 256 * k,
      c = document.createElement("canvas"),
      i = new Image();
    c.width = c.height = 256;
    i.decoding = "async";
    if (S.fond === "plan") i.crossOrigin = "anonymous";
    c.className = cl;
    c.style.cssText = `left:${x * n - S.ox}px;top:${y * n - S.oy}px;width:${n + k * 0.6}px;height:${n + k * 0.6}px`;
    const ph = S.fond === "photo";
    i.onload = () => {
      if (!S) return;
      /* la photo est éclaircie une fois pour toutes, sans filtre à recalculer à chaque image */ const g = c.getContext("2d");
      g.drawImage(i, 0, 0, 256, 256);
      if (ph) {
        g.globalCompositeOperation = "screen";
        g.globalAlpha = 0.55;
        g.drawImage(i, 0, 0, 256, 256);
      }
      c.classList.add("ok");
      S.pr = (S.pr || 0) + 1;
    };
    const u = url(S.fond, z, x, y);
    let ess = 0;
    i.onerror = () => {
      if (!S || ++ess > 2 || !c.isConnected) return c.remove();
      setTimeout(() => (i.src = u + "&e=" + ess), 500 * ess);
    };
    i.src = u;
    S.te.append(c);
    return c;
  };
  /* toute la boucle en basse définition, d'un coup : elle sert d'attente sous la photo fine */
  function fondBase() {
    S.te.textContent = "";
    S.tu.clear();
    S.pr = 0;
    const [x0, y0, x1, y1] = S.bb;
    S.ox = Math.round(x0);
    S.oy = Math.round(y0);
    const kf = vueFin(),
      cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      mX = Math.max((x1 - x0) / 2 + 800, innerWidth / 2 / kf + 60),
      mY = Math.max((y1 - y0) / 2 + 800, (innerHeight * 0.68) / kf);
    let z = S.z - 1,
      l;
    do {
      const n = 256 * 2 ** (S.z - z),
        a = Math.floor((cx - mX) / n),
        b = Math.floor((cx + mX) / n),
        c = Math.floor((cy - mY) / n),
        d = Math.floor((cy + mY) / n);
      l = [];
      for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) l.push([x, y]);
      if (l.length <= 56) break;
      z--;
    } while (z > 6);
    for (const [x, y] of l) pose(z, x, y, "b");
    S.nb = l.length;
  }
  function tuiles(c, h, k) {
    if (k < 0.5) return;
    const ax = c[0] + (Math.sin(h) * 230) / k,
      ay = c[1] - (Math.cos(h) * 230) / k,
      r = 640 / k,
      vus = new Set();
    for (let y = Math.floor((ay - r) / 256); y <= (ay + r) / 256; y++)
      for (let x = Math.floor((ax - r) / 256); x <= (ax + r) / 256; x++) {
        const d = Math.hypot((x + 0.5) * 256 - ax, (y + 0.5) * 256 - ay);
        if (d > r) continue;
        const q = x + "_" + y;
        vus.add(q);
        if (!S.tu.has(q)) S.tu.set(q, pose(S.z, x, y, ""));
      }
    if (S.tu.size > 110)
      for (const [q, i] of S.tu)
        if (!vus.has(q)) {
          i.remove();
          S.tu.delete(q);
          if (S.tu.size <= 80) break;
        }
  }
  /* la caméra à un instant : 0 à 1 descente, 1 à 2 suivi, 2 à 3 remontée */
  const INT = 2800,
    total = () => S.dur + 2 * INT;
  /* échelle qui montre toute la boucle entre le titre et les boutons */
  const vueFin = () => {
    const [x0, y0, x1, y1] = S.bb;
    return Math.min(1, (innerWidth - 50) / (x1 - x0 || 1), Math.max(160, innerHeight - 370) / (y1 - y0 || 1));
  };
  function camera(t) {
    const u = Math.max(0, Math.min(1, (t - INT) / S.dur)),
      i = u * S.N,
      a = Math.floor(i),
      b = Math.min(S.N, a + 1),
      q = i - a,
      C = S.cam,
      c = [mel(C[a][0], C[b][0], q), mel(C[a][1], C[b][1], q)],
      h = mel(S.cap[a], S.cap[b], q),
      [x0, y0, x1, y1] = S.bb,
      kf = vueFin(),
      H = innerHeight,
      m = [(x0 + x1) / 2, (y0 + y1) / 2 + (H * 0.56 - (H - 125) / 2) / kf];
    const s = t < INT ? lisse(t / INT) : t > INT + S.dur ? 1 - lisse((t - INT - S.dur) / INT) : 1,
      r = Math.round(h / (2 * Math.PI)) * 2 * Math.PI;
    return {
      d: u * S.Lt,
      c: [mel(m[0], c[0], Math.pow(s, 0.6)), mel(m[1], c[1], Math.pow(s, 0.6))],
      h: mel(r, h, s),
      k: Math.exp(mel(Math.log(kf), Math.log(S.k1), s)),
      i: 52 * s,
      s,
    };
  }
  function image(t) {
    const q = camera(t),
      { c, h, k } = q,
      P = S.pl,
      M = COTE / 2,
      deg = (h * 180) / Math.PI,
      fin = t >= total() - 1;
    P.style.transform = `rotateX(${q.i.toFixed(2)}deg) rotateZ(${(-deg).toFixed(2)}deg)`;
    S.te.style.transform = `translate(${M}px,${M}px) scale(${k}) translate(${S.ox - c[0]}px,${S.oy - c[1]}px)`;
    S.e.style.setProperty("--ciel", q.s.toFixed(3));
    const n = performance.now();
    if (!S.tl || n - S.tl > 120) {
      S.tl = n;
      tuiles(c, h, k);
    }
    const x = S.c,
      o = TOILE / 2,
      X = (p) => o + (p[0] - c[0]) * k,
      Y = (p) => o + (p[1] - c[1]) * k;
    x.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    x.clearRect(0, 0, TOILE, TOILE);
    x.lineJoin = x.lineCap = "round";
    const W = S.W,
      D = S.D,
      trait_ = (d0, d1, w, co) => {
        x.strokeStyle = co;
        x.lineWidth = w;
        x.beginPath();
        let p = S.at(d0);
        x.moveTo(X(p), Y(p));
        for (let i = 0; i < W.length; i++) if (D[i] > d0 && D[i] < d1) x.lineTo(X(W[i]), Y(W[i]));
        p = S.at(d1);
        x.lineTo(X(p), Y(p));
        x.stroke();
      },
      e = mel(0.72, 1, q.s),
      kd = S.Lt / S.f.L;
    /* avant la descente et à la fin, tout le tracé est orange ; pendant le suivi, seulement ce qui est parcouru */
    limites(x, X, Y, c, k);
    const fait = t < INT ? 0 : q.d;
    trait_(0, S.Lt, 10 * e, "rgba(20,40,30,.35)");
    trait_(0, S.Lt, 6 * e, "#fff");
    if (t < INT) {
      x.globalAlpha = 1 - q.s;
      trait_(0, S.Lt, 6 * e, "#ff5a1f");
      x.globalAlpha = 1;
    }
    if (fait > 1) trait_(0, fait, 7.5 * e, "#ff5a1f");
    for (const g of S.nag) {
      const a = g.a * kd,
        b = g.b * kd;
      trait_(a, b, 4 * e, fait > b ? "#2a8be0" : "#9fd0ff");
      if (fait > a && fait <= b) trait_(a, fait, 7 * e, "#2a8be0");
    }
    const p = S.at(q.d),
      px = X(p),
      py = Y(p),
      pu = (n % 1400) / 1400;
    if (q.s > 0.1 && !fin) {
      x.fillStyle = `rgba(255,90,31,${0.4 * (1 - pu)})`;
      x.beginPath();
      x.arc(px, py, 9 + 22 * pu, 0, 7);
      x.fill();
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(px, py, 10, 0, 7);
      x.fill();
      x.fillStyle = "#ff5a1f";
      x.beginPath();
      x.arc(px, py, 6.5, 0, 7);
      x.fill();
    }
    const debout = (b, wx, wy, op) => {
      b.style.opacity = op;
      b.style.visibility = op < 0.02 ? "hidden" : "visible";
      if (op >= 0.02)
        b.style.transform = `translate(${M + (wx - c[0]) * k}px,${M + (wy - c[1]) * k}px) translate(-50%,-100%) rotateZ(${deg}deg) rotateX(${-q.i}deg)`;
    };
    debout(S.cr, p[0], p[1], q.s > 0.4 ? 1 : 0);
    for (const s of S.sg) {
      const dx = (s.x - c[0]) * k,
        dy = (s.y - c[1]) * k,
        av = dx * Math.sin(h) - dy * Math.cos(h),
        l = Math.hypot(dx, dy);
      debout(s.b, s.x, s.y, q.s < 0.9 || av < 0 ? 0 : Math.max(0, Math.min(1, (560 - l) / 140, av / 60)));
    }
    for (const s of S.ent || []) {
      const dx = (s.x - c[0]) * k,
        dy = (s.y - c[1]) * k,
        av = dx * Math.sin(h) - dy * Math.cos(h),
        l = Math.hypot(dx, dy);
      debout(s.b, s.x, s.y, q.s < 0.9 || av < 0 ? 0 : Math.max(0, Math.min(1, (620 - l) / 140, av / 50)));
    }
    /* vue d'ensemble : les noms à plat, sans se chevaucher ; pendant le suivi, seulement les voisines devant soi */
    const mis = [];
    for (const s of S.nomC || []) {
      const dx = (s.x - c[0]) * k,
        dy = (s.y - c[1]) * k;
      let op;
      if (q.s < 0.35) {
        const w = s.n.length * 8 + 16,
          ok =
            Math.abs(dx) < innerWidth / 2 - w / 2 &&
            !mis.some((m) => Math.abs(m[0] - dx) < (m[2] + w) / 2 && Math.abs(m[1] - dy) < 24);
        if (ok) mis.push([dx, dy, w]);
        op = ok ? 1 - q.s / 0.35 : 0;
      } else {
        const av = dx * Math.sin(h) - dy * Math.cos(h);
        op = s.tr || q.s < 0.9 || av < 40 ? 0 : Math.max(0, Math.min(1, (560 - Math.hypot(dx, dy)) / 140, (av - 40) / 60));
      }
      debout(s.b, s.x, s.y, op);
    }
    const u = q.d / S.Lt,
      f = S.f,
      iz = u * (f.z.length - 1),
      z = f.z[Math.round(iz)],
      r = Math.max(1, Math.round(110 / (f.L / (f.z.length - 1)))),
      a = Math.max(0, Math.round(iz) - r),
      b = Math.min(f.z.length - 1, Math.round(iz) + r),
      pe = ((f.z[b] - f.z[a]) / (((b - a) * f.L) / (f.z.length - 1) || 1)) * 100,
      ng = enNage(u * f.L),
      tx = ng
        ? "À la nage"
        : pe > 3
          ? `Montée à ${Math.round(pe)}\u00a0%`
          : pe < -3
            ? `Descente à ${Math.round(-pe)}\u00a0%`
            : f.imp
              ? "Plutôt plat"
              : (SURF[f.pk[Math.min(f.pk.length - 1, Math.floor(u * f.pk.length))]] || "").replace(/ \(.*/, "");
    if (mv(f) === "swim" && S.ng !== !!ng) {
      S.ng = !!ng;
      S.cr.firstChild.innerHTML = svg(IP[ng ? "swim" : "course"]);
    }
    const $e = (s) => S.e.querySelector(s),
      cm = q.s > 0.5 && S.cs ? (S.cs.find((s) => q.d <= s.b) || S.cs[S.cs.length - 1]).n : "",
      so = cm || chiffres(f),
      sm = $e(".sh small");
    if (sm.textContent !== so) sm.textContent = so;
    $e("#svk").textContent = km(u * f.L);
    $e("#sva").textContent = Math.round(z);
    if ($e("#svs").textContent !== tx) $e("#svs").textContent = tx;
    $e("#svq").setAttribute("width", 320 * u);
    $e("#svz").setAttribute("aria-valuenow", Math.round(u * 100));
    const ff = $e(".sf");
    if (ff.hidden === fin) {
      ff.hidden = !fin;
      S.e.classList.toggle("fin", fin);
    }
    const et = S.joue && !fin ? "p" : "l";
    if (S.et !== et) {
      S.et = et;
      const bt = $e("#svp");
      bt.innerHTML =
        et === "p"
          ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>'
          : '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>';
      bt.setAttribute("aria-label", et === "p" ? "Pause" : "Lecture");
    }
  }
  function tour(n) {
    if (!S) return;
    const dt = Math.min(60, n - S.l0);
    S.l0 = n;
    /* on laisse la photo arriver avant de descendre */ const pret = S.pr >= S.nb * 0.8 || n > S.attend;
    if (S.joue && pret && !document.hidden) S.t = Math.min(total(), S.t + dt);
    if (S.joue || S.sale || n - (S.ld || 0) > 900) {
      S.sale = 0;
      S.ld = n;
      image(S.t);
    }
    S.raf = requestAnimationFrame(tour);
  }
  function lie() {
    const e = S.e,
      q = (s) => e.querySelector(s),
      z = q("#svz"),
      va = (u) => {
        S.t = INT + Math.max(0, Math.min(0.999, u)) * S.dur;
        S.sale = 1;
      },
      jp = () => {
        if (S.t >= total() - 1) {
          S.t = 0;
          S.joue = true;
        } else S.joue = !S.joue;
        S.sale = 1;
      };
    q("#svx").onclick = () => quitter();
    q("#svp").onclick = jp;
    q(".sc").onclick = jp;
    q("#svr").onclick = () => {
      S.t = 0;
      S.joue = true;
    };
    q("#svd").onclick = () => {
      const f = S.f;
      quitter();
      partir(f);
    };
    q("#svf").onclick = () => {
      S.fond = S.fond === "photo" ? "plan" : "photo";
      S.attend = 0;
      fondBase();
      S.sale = 1;
    };
    const g = (v) => {
      const b = z.getBoundingClientRect();
      va((v.clientX - b.left) / b.width);
    };
    z.onpointerdown = (v) => {
      S.rep = S.joue;
      S.joue = false;
      z.setPointerCapture(v.pointerId);
      g(v);
    };
    z.onpointermove = (v) => {
      if (S.rep != null) g(v);
    };
    z.onpointerup = z.onpointercancel = () => {
      if (S.rep != null) S.joue = S.rep;
      S.rep = null;
    };
    z.onkeydown = (v) => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[v.key];
      if (k) {
        v.preventDefault();
        va((S.t - INT) / S.dur + k * 0.03);
      }
    };
  }
  function fermer_() {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    S.te.textContent = "";
    S.e.remove();
    S = null;
  }
  function quitter() {
    if (!S) return;
    const v = S.av;
    fermer_();
    document.body.dataset.v = v;
  }
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") quitter();
  });
  return {
    ouvrir: ouvrir_,
    fermer: quitter,
    aller: (t) => {
      if (S) {
        S.joue = false;
        S.t = t * total();
        S.sale = 1;
      }
    },
    etat: () =>
      S && {
        communes: S.cs && S.cs.map((c) => c.n + " " + (c.a / 1000).toFixed(1)),
        noms: (S.nomC || []).map((c) => c.n),
        lim: S.lim && S.lim.reduce((a, l) => a + l.length, 0),
        t: S.t,
        tuiles: S.tu.size,
        total: total(),
      },
  };
})();
