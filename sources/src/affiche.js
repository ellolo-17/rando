/* ===== Trace : l'affiche d'accueil =====
   Paysage dessiné qui défile seul ; le personnage suit l'activité choisie et la lumière suit l'heure. */
const Affiche = (() => {
  const calme = matchMedia("(prefers-reduced-motion:reduce)").matches,
    cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  let c,
    x,
    W = 0,
    H = 0,
    B = 0,
    pr = 1,
    act = "pied",
    nag = 0,
    ph = 1,
    phf = 1,
    on = false,
    marche = 0,
    dern = 0,
    vu = 0,
    def = 40,
    vit = 55;
  const CI = [
    {
      h: ["#ffd9a8", "#ff9f7a", "#e86a6a"],
      s: "#fff3d2",
      m: ["#f0a58c", "#d9807e", "#8f6a86", "#4f6f6e", "#2f6a55", "#1c4f41"],
      e: "#ffc9a0",
    },
    {
      h: ["#5fc0ee", "#a5e0f3", "#f2f7d8"],
      s: "#fff6c9",
      m: ["#a9dcd6", "#79c6a8", "#4fae86", "#2f9568", "#1f7a55", "#125a42"],
      e: "#9be0f2",
    },
    {
      h: ["#3a3f8f", "#c65a86", "#ffb072"],
      s: "#ffe2a6",
      m: ["#b9698f", "#8d5290", "#5f4688", "#3b4377", "#26415f", "#14324a"],
      e: "#ffa277",
    },
  ];
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)),
    mx = (a, b, t) => {
      const p = hx(a),
        q = hx(b);
      return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`;
    },
    co = (g) => {
      const a = Math.floor(phf),
        b = Math.min(2, a + 1);
      return mx(g(CI[a]), g(CI[b]), phf - a);
    };
  const crete = (k, q) => {
    const s = k * 17.3;
    return (
      Math.sin(q * 1.1 + s) * 0.5 + Math.sin(q * 2.3 + s * 1.7) * 0.27 + Math.sin(q * 5.1 + s * 0.6) * 0.08 * (k < 3 ? 1.6 : 0.5)
    );
  };
  /* B : haut de la bannière des activités. La colline du personnage reste toujours au-dessus. */
  const yc = (k, px) => {
    const b = [B * 0.565, B * 0.645, B * 0.725, B * 0.805, B - 58 + nag * 44, B + 44][k],
      a = [B * 0.115, B * 0.095, B * 0.08, B * 0.055, 20 - nag * 8, 22][k];
    return (
      b -
      crete(k, (px / W) * 2.2) * a * (k < 3 ? al.mo : k === 4 ? al.am : 1) -
      (k === 4 ? al.bos * (Math.sin(px * 0.058) + 0.6 * Math.sin(px * 0.043 + 1)) : 0)
    );
  };
  /* ---- le personnage : squelette articulé, pas calés sur la vitesse du sol ---- */
  const TAU = Math.PI * 2,
    lp = (a, b, t) => a + (b - a) * t,
    dou = (t) => t * t * (3 - 2 * t),
    mix2 = (a, b, t) => {
      const p = hx(a),
        q = hx(b);
      return (
        "#" +
        p
          .map((v, i) =>
            Math.round(v + (q[i] - v) * t)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
      );
    };
  for (const c of CI) {
    c.f1 = mix2("#ffffff", c.m[4], 0.34);
    c.f4 = mix2("#ffffff", c.m[5], 0.93);
    c.f2 = mix2("#ffffff", c.m[4], 0.16);
    c.f3 = mix2("#ffffff", c.m[4], 0.62);
  }
  CI.forEach((c, i) => (c.w = mix2(c.e, ["#b5695c", "#2688bd", "#b34a63"][i], 1)));
  /* allure de chaque pratique : v vitesse du sol, am relief du chemin, bos bosses, mo montagnes, con part de sapins, pw finesse et ph_ hauteur des arbres */
  const AL = {
      pied: { v: 46, am: 1.05, bos: 0.5, mo: 1.18, con: 0.62, fin: 1, hau: 1 },
      course: { v: 100, am: 0.8, bos: 0.3, mo: 1, con: 0.5, fin: 1, hau: 1 },
      vtt: { v: 108, am: 1.3, bos: 2.7, mo: 1.2, con: 0.93, fin: 1, hau: 1.15 },
      vtc: { v: 146, am: 0.3, bos: 0, mo: 0.5, con: 0.36, fin: 0.42, hau: 1.5 },
      rou: { v: 186, am: 0.55, bos: 0, mo: 0.9, con: 0.5, fin: 0.7, hau: 1.2 },
      swim: { v: 38, am: 0.6, bos: 0.2, mo: 0.8, con: 0.45, fin: 1, hau: 0.9 },
    },
    al = { ...AL.pied };
  let o,
    oc,
    phi = 0,
    roue = 0,
    sus = 0,
    susv = 0,
    pente = 0,
    tn = 0,
    F1,
    F2,
    F3,
    F4,
    ped = 0;
  const S = 1.14,
    OX = 62,
    OY = 92,
    OW = 124,
    OH = 112;
  /* membre effilé entre deux cercles */
  const cap = (ax, ay, r, bx, by, s, c) => {
    const d = Math.hypot(bx - ax, by - ay) || 0.01,
      a = Math.atan2(by - ay, bx - ax),
      k = Math.acos(cl((r - s) / d, -1, 1));
    o.fillStyle = c;
    o.beginPath();
    o.arc(ax, ay, r, a + k, a - k + TAU);
    o.arc(bx, by, s, a - k, a + k);
    o.closePath();
    o.fill();
  };
  const artic = (ax, ay, bx, by, l, m, s) => {
    let dx = bx - ax,
      dy = by - ay,
      d = Math.hypot(dx, dy) || 0.01;
    const D = Math.min(d, l + m - 0.05),
      e = (l * l - m * m + D * D) / (2 * D),
      h = Math.sqrt(Math.max(0, l * l - e * e)) * s;
    dx /= d;
    dy /= d;
    return [ax + dx * e - dy * h, ay + dy * e + dx * h, ax + dx * D, ay + dy * D];
  };
  const jambe = (hx_, hy, ax, ay, an, c, l = 16.2, m = 15.8) => {
    const [kx, ky, fx, fy] = artic(hx_, hy, ax, ay, l, m, -1);
    cap(hx_, hy, 4.1, kx, ky, 2.8, c);
    cap(kx, ky, 2.75, fx, fy, 1.75, c);
    const u = Math.cos(an),
      v = Math.sin(an);
    cap(fx - u * 1.6 - v * -0.9, fy - v * 1.6 + u * 0.9, 1.9, fx + u * 5.6 - v * 0.9, fy + v * 5.6 + u * 0.9, 1.35, c);
  };
  const bras = (sx, sy, hx_, hy, c, s = 1, l = 10, m = 9.4) => {
    const [ex, ey, mx_, my_] = artic(sx, sy, hx_, hy, l, m, s);
    cap(sx, sy, 2.5, ex, ey, 1.9, c);
    cap(ex, ey, 1.85, mx_, my_, 1.35, c);
    o.beginPath();
    o.arc(mx_, my_, 1.75, 0, TAU);
    o.fill();
    return [mx_, my_];
  };
  const trait = (c, w, ...p) => {
    o.strokeStyle = c;
    o.lineWidth = w;
    o.lineCap = "round";
    o.lineJoin = "round";
    o.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? o.lineTo(p[i], p[i + 1]) : o.moveTo(p[i], p[i + 1]);
    o.stroke();
  };
  const tete = (hx_, hy, an, genre) => {
    o.save();
    o.translate(hx_, hy);
    o.rotate(an);
    cap(-1.6, 5, 2, -0.6, 1, 2.3, "#fff");
    o.fillStyle = "#fff";
    o.beginPath();
    o.ellipse(0, -0.4, 4.7, 5.3, 0.12, 0, TAU);
    o.fill();
    o.beginPath();
    o.moveTo(4, -1);
    o.lineTo(5.7, 0.9);
    o.lineTo(4.1, 1.5);
    o.fill(); /* nez */
    if (genre === "casquette") {
      o.fillStyle = F1;
      o.beginPath();
      o.arc(-0.2, -1.9, 5.1, Math.PI * 1.0, TAU);
      o.closePath();
      o.fill();
      cap(3.2, -2.2, 0.9, 8.4, -1.6, 0.6, F1);
    }
    if (genre === "bandeau") {
      trait(F1, 1.7, -4.6, -1.7, 4.5, -2.2);
      cap(-4.6, -1.4, 0.8, -7.6, 0.4 + Math.sin(phi * TAU * 2) * 1.2, 0.4, F1);
    }
    if (genre === "vtt" || genre === "vtc") {
      o.fillStyle = F1;
      o.beginPath();
      o.moveTo(-6, -0.6);
      o.bezierCurveTo(-6.6, -8.6, 3, -9.4, 6, -3);
      o.closePath();
      o.fill();
      trait("#fff", 0.8, -3.4, -5.6, 1.8, -6.4);
      trait("#fff", 0.8, -4.4, -3.2, 2.8, -4.2);
      if (genre === "vtt") cap(5, -3.6, 0.8, 9.4, -3.8, 0.5, F1);
      trait(F1, 0.7, -1, -1, 1, 4.4);
    }
    if (genre === "bonnet") {
      o.fillStyle = F1;
      o.beginPath();
      o.arc(-0.1, -1.2, 5.2, Math.PI * 0.98, TAU * 1.0);
      o.closePath();
      o.fill();
    }
    o.restore();
  };
  /* un pas : p de 0 à 1 ; appui puis retour du pied, posé sur le vrai sol g(x) */
  const pas = (p, ap, av, ar, lev, tot, g) => {
    p = ((p % 1) + 1) % 1;
    if (p < ap) {
      const u = p / ap,
        x = lp(av, ar, u),
        t = cl((u - 0.62) / 0.38);
      return [x, g(x) - 2.6 - t * t * 3.4, lp(-0.3, 0, cl(u * 5)) + t * t * 0.85];
    }
    const u = (p - ap) / (1 - ap),
      x = lp(ar, av, dou(u));
    return [
      x,
      g(x) - 2.6 - lev * Math.sin(Math.PI * Math.pow(u, tot)) - 3.4 * (1 - u) * (1 - u),
      lp(0.85, -0.3, dou(cl(u * 1.25))),
    ];
  };
  function marcheur(g) {
    const p = phi,
      b = Math.sin(p * TAU * 2 + 0.9) * 1.05,
      hy = -30.9 + b + Math.max(0, g(10) + g(-10)) * 0.2,
      l = 0.1 + cl(-pente * 0.6, -0.12, 0.22),
      sx = Math.sin(l) * 20,
      sy = hy - 20 * Math.cos(l),
      P = (q) => pas(q, 0.62, 13.5, -13.5, 4.6, 0.8, g),
      baton = (q, c) => {
        const u = ((q % 1) + 1) % 1,
          a = u < 0.62,
          k = a ? u / 0.62 : dou((u - 0.62) / 0.38),
          tx = a ? lp(9, -16, k) : lp(-16, 9, k),
          ty = g(tx) - (a ? 0 : Math.sin(Math.PI * k) * 4),
          mx_ = sx + (a ? lp(11, -2, k) : lp(-2, 11, k)),
          my_ = sy + 15 - (a ? 1 - k : k) * 2.4;
        trait(c, 1.05, mx_ + 0.8, my_ - 2.4, tx, ty);
        bras(sx, sy + 1, mx_, my_, c, 1);
      };
    baton(p, F2);
    jambe(0, hy, ...P(p + 0.5), F2);
    /* sac à dos, tapis roulé */
    o.save();
    o.translate(sx * 0.5, (hy + sy) / 2);
    o.rotate(l + Math.sin(p * TAU * 2) * 0.02);
    o.fillStyle = F1;
    o.beginPath();
    o.roundRect(-14, -12.5, 11.5, 20, 4.5);
    o.fill();
    o.fillStyle = F2;
    o.beginPath();
    o.roundRect(-15.2, -1.5, 6, 8, 2.4);
    o.fill();
    o.beginPath();
    o.arc(-8.4, -15, 3.1, 0, TAU);
    o.fill();
    trait(F1, 0.9, -8.4, -15, -7.2, -15);
    o.restore();
    cap(sx, sy + 1, 4.7, 0, hy - 0.4, 4.3, "#fff");
    trait(F1, 1.1, sx + 0.8, sy - 2.8, sx + 2.2, sy + 4, sx * 0.5 - 2.6, (hy + sy) / 2 + 4);
    jambe(0, hy, ...P(p), "#fff");
    tete(sx + 1.4, sy - 9.6, l * 0.4, "casquette");
    baton(p + 0.5, "#fff");
  }
  function coureur(g, genre) {
    const p = phi,
      b = Math.cos((p * 2 - 0.36) * TAU) * 1.9,
      hy = -30.6 + b,
      l = 0.2 + cl(-pente * 0.5, -0.1, 0.2),
      sx = Math.sin(l) * 19.5,
      sy = hy - 19.5 * Math.cos(l),
      P = (q) => pas(q, 0.36, 9, -13, 15, 0.72, g),
      br = (q, c) => {
        const w = Math.sin((q + 0.1) * TAU);
        bras(sx, sy + 1, sx + 3.5 + w * 9, sy + 11.5 - Math.abs(w) * 2.2 - Math.max(0, w) * 4, c, 1);
      };
    br(p, F2);
    jambe(0, hy, ...P(p + 0.5), F2);
    cap(sx, sy + 1, 4.7, 0, hy - 0.4, 4, "#fff");
    /* short */ o.save();
    const f = P(p);
    jambe(0, hy, ...f, "#fff");
    const k = artic(0, hy, f[0], f[1], 16.2, 15.8, -1);
    cap(0, hy, 4.3, lp(0, k[0], 0.5), lp(hy, k[1], 0.5), 4, F1);
    o.restore();
    if (genre === "bonnet") {
      cap(-3.4, hy - 5, 2.3, -3, hy + 1, 2.3, F2);
    }
    tete(sx + 2.2, sy - 9.2, l * 0.45, genre);
    br(p + 0.5, "#fff");
  }
  /* cotes réelles ramenées à une roue de 11,6 : empattement, selle, cintre */
  const EV = { vtc: 18, vtt: 20.2, rou: 17.4 };
  function velo(g, genre) {
    const tt = genre === "vtt",
      ro = genre === "rou",
      R = 11.6,
      E = EV[genre],
      bx = tt ? -4.6 : -3,
      by = tt ? -10.8 : -9.8,
      se = tt ? [-10.6, -28.6] : [-9.8, -32.6],
      h = tt ? [-10.4, -36.4 + sus] : ro ? [-9.8, -36.4] : [-9.2, -35.6],
      ep = tt ? [4.4, -46.6 + sus * 0.8] : ro ? [4.6, -48] : [-0.4, -51.8],
      gui = tt ? [10.6, -34.6] : ro ? [14.2, -33] : [9.4, -36],
      t1 = tt ? [12.4, -29.6] : [10.6, -31.6],
      t2 = tt ? [14, -25.6] : [12.2, -27],
      sc = tt ? [-8, -23.4] : [-7.7, -26];
    const roul = (x) => {
      o.lineCap = "butt";
      o.strokeStyle = F4;
      o.lineWidth = tt ? 2.7 : ro ? 1.3 : 1.7;
      o.beginPath();
      o.arc(x, -R, R - (tt ? 1.3 : 0.8), 0, TAU);
      o.stroke();
      if (tt) {
        o.lineWidth = 0.9;
        o.setLineDash([1.7, 1.55]);
        o.lineDashOffset = -roue * R;
        o.beginPath();
        o.arc(x, -R, R + 0.25, 0, TAU);
        o.stroke();
        o.setLineDash([]);
      }
      o.strokeStyle = "#fff";
      o.lineWidth = 1;
      o.beginPath();
      o.arc(x, -R, R - (tt ? 3.1 : 2.1), 0, TAU);
      o.stroke();
      o.lineWidth = 0.4;
      o.beginPath();
      for (let i = 0; i < 12; i++) {
        const w = roue + (i * TAU) / 12;
        o.moveTo(x + Math.cos(w + 0.5) * 1.4, -R + Math.sin(w + 0.5) * 1.4);
        o.lineTo(x + Math.cos(w) * (R - 2.6), -R + Math.sin(w) * (R - 2.6));
      }
      o.stroke();
      o.fillStyle = "#fff";
      o.beginPath();
      o.arc(x, -R, 1.5, 0, TAU);
      o.fill();
    };
    const jb = (w, pr_) => {
      const px = bx + Math.cos(w) * 5.7,
        py = by + Math.sin(w) * 5.7,
        an = 0.1 + Math.cos(w - 1.9) * 0.26,
        c = pr_ ? "#fff" : F1,
        ax = px - Math.cos(an) * 3.4 + Math.sin(an) * 2.6,
        ay = py - Math.sin(an) * 3.4 - Math.cos(an) * 2.6;
      const [kx, ky, fx, fy] = artic(h[0], h[1], ax, ay, 15.4, 15, -1);
      trait(pr_ ? F4 : F1, 1.5, bx, by, px, py);
      if (pr_) {
        cap(h[0], h[1], 4.6, kx, ky, 3.5, F4);
        cap(kx, ky, 3.4, fx, fy, 2.3, F4);
      }
      cap(h[0], h[1], 4, kx, ky, 2.7, c);
      cap(kx, ky, 2.65, fx, fy, 1.55, c);
      /* mollet, cuissard, chaussure */ o.fillStyle = c;
      o.save();
      o.translate(lp(kx, fx, 0.33), lp(ky, fy, 0.33));
      o.rotate(Math.atan2(fy - ky, fx - kx));
      o.beginPath();
      o.ellipse(0, 1, 4.4, 1.9, 0, 0, TAU);
      o.fill();
      o.restore();
      cap(h[0], h[1], 4.3, lp(h[0], kx, 0.62), lp(h[1], ky, 0.62), 3.45, pr_ ? F4 : F3);
      const u = Math.cos(an),
        v = Math.sin(an);
      cap(px - u * 4.6 + v * 1.5, py - v * 4.6 - u * 1.5, 1.55, px + u * 3 + v * 1.1, py + v * 3 - u * 1.1, 1.05, pr_ ? F4 : F3);
      trait(pr_ ? "#fff" : F1, 0.9, px - u * 4.6, py - v * 4.6, px + u * 3.2, py + v * 3.2);
    };
    jb(ped + Math.PI, false);
    bras(ep[0] + 0.6, ep[1] + 1.4, gui[0] + 1.2, gui[1] - 0.3, F1, 1, 10, 9.6);
    if (!tt && !ro) {
      trait(F1, 1.1, -E - 7, -25.6, -8.6, -26.4);
      trait(F1, 0.9, -E, -R, -E - 1.5, -25.6);
      o.fillStyle = F1;
      o.beginPath();
      o.roundRect(-E - 7, -25, 12.5, 13, 2.6);
      o.fill();
      o.fillStyle = F3;
      o.beginPath();
      o.roundRect(-E - 7, -25, 12.5, 4, 2);
      o.fill();
    }
    roul(-E);
    roul(E);
    if (!tt && !ro) {
      o.strokeStyle = "#fff";
      o.lineWidth = 1.1;
      for (const [x, a, b] of [
        [-E, 1.02, 1.8],
        [E, 1.1, 1.72],
      ]) {
        o.beginPath();
        o.arc(x, -R, R + 1.3, Math.PI * a, Math.PI * b);
        o.stroke();
      }
    }
    /* cadre : arrière, puis triangle avant, fourche */
    const f = tt ? 2.2 : 1.7;
    trait("#fff", tt ? 1.6 : 1.2, -E, -R, sc[0], sc[1]);
    trait("#fff", tt ? 1.8 : 1.3, -E, -R, bx, by);
    trait(F4, 1.4, se[0] + 0.6, se[1], sc[0], sc[1]);
    trait("#fff", f, sc[0], sc[1], bx, by);
    trait("#fff", f + (tt ? 0.8 : 0.3), bx, by, t2[0], t2[1]);
    trait("#fff", f, sc[0], sc[1], t1[0], t1[1] + 1);
    trait("#fff", f + 0.5, t1[0], t1[1], t2[0], t2[1]);
    if (tt) trait(F4, 1.6, -6.4, -19.6, 1, -22.4);
    trait(tt ? F4 : "#fff", tt ? 2.4 : 1.4, E, -R, lp(t2[0], E, tt ? 0.42 : 0), lp(t2[1], -R, tt ? 0.42 : 0));
    if (tt) trait("#fff", 2.6, lp(t2[0], E, 0.45), lp(t2[1], -R, 0.45), t2[0], t2[1]);
    if (ro) {
      /* cintre de course */ trait(F4, 1.4, t1[0], t1[1], t1[0] - 0.2, -33.6, gui[0] - 0.6, -33.4);
      o.lineWidth = 1.5;
      o.strokeStyle = F4;
      o.beginPath();
      o.moveTo(gui[0] - 1.4, -33.4);
      o.bezierCurveTo(gui[0] + 3.4, -33.8, gui[0] + 3, -27.4, gui[0] - 1.6, -27.6);
      o.stroke();
    } else trait(F4, 1.4, t1[0], t1[1], t1[0] - 0.6, gui[1] + 1.2, gui[0], gui[1]);
    cap(gui[0] - (tt ? 1.4 : 2.4), gui[1] + 0.2, 1.1, gui[0] + 1.4, gui[1], 1, F4);
    cap(se[0] - 4, se[1] - 0.5, 1.6, se[0] + 4.2, se[1] + 0.1, 0.8, F4);
    o.strokeStyle = F4;
    o.lineWidth = 0.6;
    o.beginPath();
    o.moveTo(bx, by - 2.4);
    o.lineTo(-E, -R - 1.5);
    o.moveTo(bx, by + 2.4);
    o.lineTo(-E, -R + 1.5);
    o.stroke();
    o.lineWidth = 1;
    o.beginPath();
    o.arc(bx, by, 2.6, 0, TAU);
    o.stroke();
    /* buste : dos légèrement rond, maillot */
    const dx = ep[0] - h[0],
      dy = ep[1] - h[1],
      n = Math.hypot(dx, dy),
      ux = dx / n,
      uy = dy / n,
      nx = uy,
      ny = -ux,
      P = (a, b) => [h[0] + ux * a * n + nx * b, h[1] + uy * a * n + ny * b];
    o.fillStyle = "#fff";
    o.beginPath();
    o.moveTo(...P(-0.12, 3.6));
    o.bezierCurveTo(...P(0.3, 6.2), ...P(0.75, 6.4), ...P(1.12, 3));
    o.bezierCurveTo(...P(1.24, 0), ...P(1.1, -3.6), ...P(0.86, -4));
    o.bezierCurveTo(...P(0.55, -3.9), ...P(0.25, -3.6), ...P(-0.1, -4));
    o.closePath();
    o.fill();
    if (tt) {
      o.fillStyle = F1;
      o.beginPath();
      o.moveTo(...P(0.22, 5));
      o.bezierCurveTo(...P(0.25, 10), ...P(0.85, 10.5), ...P(0.98, 5));
      o.bezierCurveTo(...P(0.7, 5.6), ...P(0.5, 5.6), ...P(0.22, 5));
      o.fill();
      trait(F1, 1, ...P(0.95, 4.4), ...P(0.9, -1), ...P(0.55, -1.5));
    } else trait(F2, 0.9, ...P(0.2, 5), ...P(0.3, 0), ...P(0.22, -3.6));
    jb(ped, true);
    o.save();
    o.translate(ep[0] + (tt ? 6.6 : ro ? 6.4 : 3.6), ep[1] - (tt ? 7.2 : ro ? 7.4 : 9));
    o.scale(0.9, 0.9);
    tete(0, 0, tt ? 0.16 : ro ? 0.2 : 0.04, tt ? "vtt" : "vtc");
    o.restore();
    const a = artic(ep[0], ep[1] + 1.8, gui[0], gui[1] - 0.8, 10, 9.6, 1);
    cap(ep[0] + (a[0] - ep[0]) * 0.45, ep[1] + 1.8 + (a[1] - ep[1] - 1.8) * 0.45, 3, a[0], a[1], 2.7, F2);
    cap(a[0], a[1], 2.6, a[2], a[3], 2.1, F2);
    bras(ep[0], ep[1] + 1.8, gui[0], gui[1] - 0.8, "#fff", 1, 10, 9.6);
    cap(a[2] - 0.6, a[3] + 0.2, 1.7, a[2] + 1.2, a[3] + 0.3, 1.5, F4);
  }
  /* crawl : y=0 est la surface ; ce qui est dessous se voit à travers l'eau */
  function nageur() {
    o.scale(1.34, 1.34);
    const p = phi * TAU,
      ro = Math.sin(p),
      on = (x) => Math.sin(x * 0.12 + p) * 0.9,
      corps = () => {
        const m = (w, c) => {
          const ca = Math.cos(w),
            sa = Math.sin(w),
            d = Math.abs(sa),
            ht = sa < 0,
            ex = 10 + ca * (ht ? 9 : 8) + (ht ? d * 2.5 : 0),
            ey = -1.6 + (ht ? -9.6 : 6) * d,
            hx_ = 10 + ca * 18.5,
            hy = -0.8 + (ht ? -5.6 : 14) * d;
          cap(10, -1.4, 2.7, ex, ey, 2.1, c);
          cap(ex, ey, 2.05, hx_, hy, 1.4, c);
          cap(hx_, hy, 1.7, hx_ + 2.2 * (ht ? 0.6 : -0.2), hy + 1.2, 1.2, c);
          return [hx_, hy, sa];
        };
        m(p + Math.PI, F2);
        for (const s of [1, -1]) {
          const k = Math.sin(p * 3) * s;
          const kx = -20.5,
            ky = 1.6 + k * 1.6;
          cap(-9, 1.2, 3.5, kx, ky, 2.4, s > 0 ? "#fff" : F2);
          cap(kx, ky, 2.3, -32, 1.2 - k * 2.6, 1.4, s > 0 ? "#fff" : F2);
          cap(-32, 1.2 - k * 2.6, 1.4, -37, 0.4 - k * 3.2, 0.8, s > 0 ? "#fff" : F2);
        }
        cap(9.5, -1.4 - ro * 0.5, 5, -9, 0.9, 3.8, "#fff");
        cap(-9.4, -2.4, 2.2, -4, -2.6, 2, F1);
        o.save();
        o.translate(18.6, -1.9);
        o.rotate(0.25 + Math.max(0, ro) * 0.25);
        o.fillStyle = "#fff";
        o.beginPath();
        o.ellipse(0, 0, 5.3, 4.7, 0, 0, TAU);
        o.fill();
        o.fillStyle = F1;
        o.beginPath();
        o.arc(0, -0.2, 5.2, Math.PI * 0.9, Math.PI * 1.86);
        o.closePath();
        o.fill();
        trait(F3, 1.5, 2.4, 0.4, 4.6, 0.2);
        o.restore();
        return m(p, "#fff");
      };
    const eau = (h) => {
      o.beginPath();
      o.moveTo(-62, h ? -60 : 60);
      for (let q = -62; q <= 62; q += 3) o.lineTo(q, on(q));
      o.lineTo(62, h ? -60 : 60);
      o.closePath();
      o.clip();
    };
    o.save();
    eau(false);
    corps();
    o.globalCompositeOperation = "destination-out";
    o.globalAlpha = 0.6;
    o.fillRect(-62, -60, 124, 120);
    o.restore();
    o.save();
    eau(true);
    const f = corps();
    o.restore();
    trait("#ffffffcc", 1.1, ...Array.from({ length: 21 }, (_, i) => [-40 + i * 3.2, on(-40 + i * 3.2)]).flat());
    /* éclaboussures : battements, puis main qui entre dans l'eau */
    o.fillStyle = "#fff";
    for (let i = 0; i < 8; i++) {
      const u = (phi * 3 + i * 0.37) % 1,
        r = Math.abs(Math.sin(i * 91.7));
      o.globalAlpha = (1 - u) * 0.9;
      o.beginPath();
      o.arc(-35 - u * 9 * (r + 0.3), on(-36) - Math.sin(u * Math.PI) * (4 + r * 7), 0.8 + r * 1.1, 0, TAU);
      o.fill();
    }
    const e = ((phi + 0.02) % 0.5) * 2;
    if (e < 0.45)
      for (let i = 0; i < 5; i++) {
        const u = e / 0.45;
        o.globalAlpha = 1 - u;
        o.beginPath();
        o.arc(28 + (i - 2) * 2.6 * u + 1, on(28) - Math.sin(u * Math.PI) * (3 + (i % 3) * 2.4), 1.1, 0, TAU);
        o.fill();
      }
    o.globalAlpha = 1;
  }
  /* cycle : longueur au sol d'une foulée complète, en unités du dessin */
  const CY = { pied: 27 / 0.62, course: 22 / 0.36, swim: 44 };
  function perso(qui, X, Yf, al_) {
    if (al_ < 0.01) return;
    if (!oc) {
      oc = document.createElement("canvas");
    }
    const e = S * pr,
      w = Math.ceil(OW * e),
      h = Math.ceil(OH * e);
    if (oc.width !== w || oc.height !== h) {
      oc.width = w;
      oc.height = h;
    }
    o = oc.getContext("2d");
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, w, h);
    o.setTransform(e, 0, 0, e, OX * e, OY * e);
    F1 = co((c) => c.f1);
    F2 = co((c) => c.f2);
    F3 = co((c) => c.f3);
    F4 = co((c) => c.f4);
    const b = qui in EV,
      E = (EV[qui] || 0) * S,
      y0 = b ? (Yf(X - E) + Yf(X + E)) / 2 : Yf(X),
      an = b ? Math.atan2(Yf(X + E) - Yf(X - E), 2 * E) : 0,
      g = (u) => (Yf(X + u * S) - y0) / S;
    if (qui === "nage") nageur();
    else if (b) velo(g, qui);
    else if (qui === "pied") marcheur(g);
    else coureur(g, qui === "swim" ? "bonnet" : "bandeau");
    x.save();
    x.globalAlpha = al_;
    x.translate(X, y0 + 1);
    x.rotate(an);
    x.shadowColor = "rgba(6,40,46,.45)";
    x.shadowBlur = 5 * pr;
    x.shadowOffsetY = 1 * pr;
    x.drawImage(oc, -OX * S, -OY * S, OW * S, OH * S);
    x.restore();
    if (qui === "vtt") {
      x.fillStyle = "#fff";
      for (let i = 0; i < 6; i++) {
        const u = (roue * 0.13 + i / 6) % 1;
        x.globalAlpha = al_ * (1 - u) * 0.38;
        x.beginPath();
        x.arc(X - E - 8 - u * 34, Yf(X - E - 8 - u * 34) - 3 - u * 7 - (i % 2) * 3, 1.5 + u * 4.5, 0, TAU);
        x.fill();
      }
      x.globalAlpha = 1;
    }
  }
  function dessin(t, dt) {
    x.setTransform(pr, 0, 0, pr, 0, 0);
    phf += (ph - phf) * (1 - Math.exp(-dt / 700));
    if (act === "swim") tn += dt;
    const eau = act === "swim" && tn % 17e3 < 10500;
    nag += ((eau ? 1 : 0) - nag) * (1 - Math.exp(-dt / 420));
    const T = calme ? 0 : t / 1000,
      A = AL[act];
    for (const k in al) al[k] += (A[k] - al[k]) * (1 - Math.exp(-dt / 650));
    /* nager est lent, courir entre deux nages est rapide ; à vélo, la pente freine ou relance */
    const but = (act === "swim" ? lp(96, 38, nag) : al.v * (act in EV ? cl(1 + pente * 1.5, 0.62, 1.4) : 1)) * (calme ? 0.6 : 1);
    vit += (but - vit) * (1 - Math.exp(-dt / 500));
    const pasSol = (dt / 1000) * vit;
    def += pasSol / 0.83;
    phi += pasSol / S / (eau || (act === "swim" && nag > 0.5) ? CY.swim : act === "swim" ? CY.course : CY[act] || 60);
    {
      const w = pasSol / S / 11.6;
      roue += w;
      /* roue libre dans la descente en VTT */ ped += w / (act === "vtt" ? 1.35 * (1 + cl(pente * 14 - 0.6, 0, 40)) : 1.75);
    }
    let g = x.createLinearGradient(0, 0, 0, B * 0.8);
    [0, 0.55, 1].forEach((s, i) =>
      g.addColorStop(
        s,
        co((c) => c.h[i]),
      ),
    );
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    const sx = W * (0.66 - (0.14 * phf) / 2),
      R = Math.min(W * 0.17, B * 0.105),
      sy = B * 0.485 + Math.sin(T * 0.4) * 2;
    for (let i = 4; i > 0; i--) {
      x.globalAlpha = 0.1;
      x.fillStyle = co((c) => c.s);
      x.beginPath();
      x.arc(sx, sy, R * (1 + i * 0.34 + Math.sin(T * 0.8 + i) * 0.03), 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
    x.fillStyle = co((c) => c.s);
    x.beginPath();
    x.arc(sx, sy, R, 0, 7);
    x.fill();
    x.strokeStyle = "#ffffffcc";
    x.lineWidth = 2;
    x.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 83 + T * 16 + (i % 2) * 20) % (W + 80)) - 40,
        by = B * (0.445 + 0.04 * Math.sin(i * 2.1)) + Math.sin(T * 1.3 + i) * 4,
        f = Math.sin(T * 6 + i) * 3;
      x.beginPath();
      x.moveTo(bx - 7, by - 2 - f);
      x.quadraticCurveTo(bx - 3, by - 4, bx, by);
      x.quadraticCurveTo(bx + 3, by - 4, bx + 7, by - 2 - f);
      x.stroke();
    }
    for (let k = 0; k < 6; k++) {
      const dx = def * (k * k * 0.05 + 0.03);
      const Y = (q) => yc(k, q + dx);
      x.beginPath();
      x.moveTo(-2, H);
      for (let q = -2; q <= W + 6; q += 5) x.lineTo(q, Y(q));
      x.lineTo(W + 6, H);
      x.closePath();
      x.fillStyle = co((c) => c.m[k]);
      x.fill();
      /* les courbes de niveau suivent le relief de chaque colline */
      x.save();
      x.clip();
      x.lineWidth = 1.1;
      x.strokeStyle = "#fff";
      for (let l = 1; l < 9; l++) {
        x.globalAlpha = 0.3 * (1 - l / 10);
        x.beginPath();
        for (let q = -2; q <= W + 8; q += 7) {
          const b = Y(q),
            o = b + l * (7 + k * 2.2) * (1 + 0.35 * Math.sin((q + dx) * 0.012 + k + l * 0.25)) + l * l * 0.5;
          q === -2 ? x.moveTo(q, o) : x.lineTo(q, o);
        }
        x.stroke();
      }
      x.globalAlpha = 1;
      x.restore();
      if (k === 2 || k === 3 || k === 4) {
        x.fillStyle = co((c) => c.m[Math.min(5, k + 1)]);
        const pasT = k === 2 ? 31 : k === 3 ? 47 : 71,
          o0 = Math.floor(dx / pasT);
        for (let i = o0 - 1; i < o0 + W / pasT + 2; i++) {
          const r = Math.abs(Math.sin(i * 127.1 + k * 31) * 43758.5) % 1;
          if (r < 0.36) continue;
          const q = i * pasT + r * pasT * 0.6 - dx,
            b = Y(q) + 3,
            h = (k === 2 ? 13 : k === 3 ? 22 : 36) * (0.7 + r * 0.6),
            w = h * 0.36;
          x.beginPath();
          if ((r * 7.31) % 1 > al.con) {
            const H_ = h * al.hau;
            x.ellipse(q, b - H_ * 0.62, w * 1.05 * al.fin, H_ * 0.46, 0, 0, 7);
            x.rect(q - 1, b - H_ * 0.4, 2 + k * 0.3, H_ * 0.42);
          } else {
            x.moveTo(q - w, b);
            x.lineTo(q, b - h * 1.25 * al.hau);
            x.lineTo(q + w, b);
          }
          x.fill();
        }
      }
      if (k === 3) {
        /* la rivière au pied des collines */ const y = B - 104 - 26 * nag;
        x.beginPath();
        x.moveTo(-2, H);
        for (let q = -2; q <= W + 6; q += 6) x.lineTo(q, y + Math.sin((q + dx) * 0.011) * 7);
        x.lineTo(W + 6, H);
        x.closePath();
        x.fillStyle = co((c) => mix2(c.e, c.w, 0.16 + 0.44 * nag));
        x.fill();
        x.strokeStyle = "#fff";
        x.lineWidth = 2;
        for (let i = 0; i < 13; i++) {
          const q = ((i * 67 + def * 0.5 + T * (10 + (i % 4) * 5)) % (W + 90)) - 45,
            yy = y + 16 + (i % 4) * 9;
          x.globalAlpha = 0.35 + 0.3 * Math.sin(T * 2 + i);
          x.beginPath();
          x.moveTo(q, yy);
          x.lineTo(q + 14 + (i % 3) * 9, yy);
          x.stroke();
        }
        x.globalAlpha = 1;
        if (act === "swim") perso("nage", W * 0.42, () => y + 38, cl(nag * 2 - 1));
      }
      if (k === 4) {
        const vis = cl(1 - nag * 2);
        x.globalAlpha = vis;
        const q = W * 0.42;
        pente = (Y(q + 24) - Y(q - 24)) / 48;
        const sv = ((Y(q) - (dessin.y || Y(q))) / Math.max(8, dt)) * 16;
        dessin.y = Y(q);
        susv += (-sv * 1.1 - sus * 0.22 - susv * 0.28) * Math.min(2, dt / 16);
        sus = cl(sus + susv * Math.min(2, dt / 16), -3.2, 3);
        x.strokeStyle = "#ff5a1f";
        x.lineWidth = 4;
        x.lineCap = "round";
        x.beginPath();
        for (let s = -6; s <= q; s += 5) {
          const yy = Y(s) + 1;
          s === -6 ? x.moveTo(s, yy) : x.lineTo(s, yy);
        }
        x.stroke();
        x.setLineDash([1, 10]);
        x.strokeStyle = "#ffffffd9";
        x.lineWidth = 3.5;
        x.beginPath();
        for (let s = q + 14; s <= W + 8; s += 5) {
          const yy = Y(s) + 1;
          s === q + 14 ? x.moveTo(s, yy) : x.lineTo(s, yy);
        }
        x.stroke();
        x.setLineDash([]);
        perso(act, q, Y, vis);
        x.globalAlpha = 1;
      }
    }
  }
  function taille() {
    if (!c || !on) return;
    const w = c.clientWidth,
      h = c.clientHeight;
    if (!w) return;
    W = w;
    H = h;
    pr = Math.min(2, devicePixelRatio || 1);
    c.width = W * pr;
    c.height = H * pr;
    const b = document.querySelector("#bact");
    B = Math.min(H * 0.86, b.offsetTop + b.offsetParent.offsetTop);
    lance();
  }
  const image = (t) => {
      marche = 0;
      if (!on || document.hidden) return;
      /* 30 images par seconde suffisent, et l'affiche se fige après une minute sans toucher */
      if (t - dern < 30) return lance();
      const dt = Math.min(60, t - dern);
      dern = t;
      if (W) dessin(t, dt);
      if (performance.now() - vu < 6e4) lance();
    },
    lance = () => {
      if (!marche && on) {
        marche = 1;
        requestAnimationFrame(image);
      }
    };
  const jour = () => {
    const h = new Date(),
      s = h.getHours() + h.getMinutes() / 60;
    let f = 20;
    try {
      const p = ses.lieu ? ses.lieu.p : [46.6, 2.4],
        q = coucher(p[0], p[1], h);
      if (q) f = q.getHours() + q.getMinutes() / 60;
    } catch (e) {}
    return s < 6 || s > f - 1.2 ? 2 : s < 10 ? 0 : 1;
  };
  return {
    init(e) {
      c = e;
      x = e.getContext("2d");
      addEventListener("resize", taille);
      document.addEventListener("visibilitychange", () => {
        vu = performance.now();
        lance();
      });
      e.onclick = () => {
        ph = (ph + 1) % 3;
        vu = performance.now();
        lance();
      };
    },
    montrer(v) {
      if (v === on) return;
      on = v;
      vu = performance.now();
      if (on) {
        ph = phf = jour();
        requestAnimationFrame(taille);
      }
    },
    activite(a) {
      if (a !== act) tn = 0;
      act = a;
      vu = performance.now();
      lance();
    },
    etat: () => ({ B, vit, phi, pied: yc(4, W * 0.42 + 0), nag }),
    fige(d, n = 1) {
      on = false;
      for (let i = 0; i < n; i++) dessin((dern += d), d);
    },
    moment(v) {
      ph = v;
      lance();
    },
    taille,
  };
})();
