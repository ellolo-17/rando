/* ===== Quand partir : météo heure par heure, état du terrain, ombre, montées et allure ===== */
const RAD = Math.PI / 180;
/* hauteur et direction du soleil, en degrés */
function soleil(la, lo, t) {
  const d = (+t - Date.UTC(2000, 0, 1, 12)) / 864e5,
    g = (357.529 + 0.98560028 * d) * RAD,
    l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD,
    e = 23.439 * RAD,
    ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)),
    de = Math.asin(Math.sin(e) * Math.sin(l)),
    h = (280.46062 + 360.98564737 * d + lo) * RAD - ra,
    a = la * RAD;
  return {
    h: Math.asin(Math.sin(a) * Math.sin(de) + Math.cos(a) * Math.cos(de) * Math.cos(h)) / RAD,
    az: (Math.atan2(-Math.sin(h), Math.tan(de) * Math.cos(a) - Math.sin(a) * Math.cos(h)) / RAD + 360) % 360,
  };
}
/* couvert des arbres et horizon des reliefs en 40 points du parcours, figés avec lui */
function ombrages(S, L) {
  const N = 40,
    o = [],
    m = T.mnt,
    b = T.b,
    relief = m && Math.max(...m.z) - Math.min(...m.z) > 180,
    Z = (la, lo) => {
      const x = ((lo - b[1]) / (b[3] - b[1])) * (m.w - 1),
        y = ((b[2] - la) / (b[2] - b[0])) * (m.h - 1);
      if (x < 0 || y < 0 || x >= m.w - 1 || y >= m.h - 1) return null;
      const i = x | 0,
        j = y | 0,
        u = x - i,
        v = y - j,
        k = j * m.w + i;
      return (m.z[k] * (1 - u) + m.z[k + 1] * u) * (1 - v) + (m.z[k + m.w] * (1 - u) + m.z[k + m.w + 1] * u) * v;
    };
  let j = 0;
  for (let k = 0; k < N; k++) {
    const d = (L * (k + 0.5)) / N;
    while (j < S.length - 1 && S[j + 1].d < d) j++;
    const s = S[j],
      c = s.e < 0 ? 0 : G.q[s.e * 8 + 7] / 9;
    if (!relief) {
      o.push([+c.toFixed(1)]);
      continue;
    }
    const z0 = s.p[2] + 2,
      h = [];
    for (let a = 0; a < 16; a++) {
      let mx_ = 0;
      for (let r = 350; r < 7000; r *= 1.22) {
        const z = Z(s.p[0] + (r * Math.cos(a * 22.5 * RAD)) / M, s.p[1] + (r * Math.sin(a * 22.5 * RAD)) / KX);
        if (z == null) break;
        mx_ = Math.max(mx_, Math.atan2(z - z0, r) / RAD);
      }
      h.push(Math.round(mx_));
    }
    o.push([+c.toFixed(1), ...h]);
  }
  return o;
}
/* part du parcours à l'ombre pour un départ donné ; null la nuit */
function ombreA(f, t0) {
  if (f.ombre == null) return null;
  const O = f.om || [[f.ombre]],
    a = f.g[0],
    mois = new Date(t0).getMonth(),
    feuil = mois > 9 || mois < 3 ? 0.7 : 1;
  let s = 0,
    n = 0;
  for (let k = 0; k < O.length; k++) {
    const o = O[k],
      q = soleil(a[0], a[1], +t0 + (f.duree * 36e5 * (k + 0.5)) / O.length);
    if (q.h <= 0) continue;
    n++;
    if (o.length > 1) {
      const i = q.az / 22.5,
        i0 = Math.floor(i) % 16,
        h = o[1 + i0] * (1 - (i % 1)) + o[1 + ((i0 + 1) % 16)] * (i % 1);
      if (q.h < h) {
        s++;
        continue;
      }
    }
    const c = o[0];
    s += Math.min(1, c * feuil + (c > 0.05 && c < 0.95 ? c * (1 - c) * 1.1 * Math.max(0, 1 - q.h / 45) : 0));
  }
  return n > O.length * 0.3 ? s / n : null;
}
/* le sol garde la pluie, plus longtemps en sous-bois et l'hiver */
function terrainA(f, h, i) {
  if (!h.precipitation) return null;
  const bois = f.bois ? f.bois / f.L : 0,
    garde = 0.978 + 0.012 * bois;
  let W = 0,
    p3 = 0;
  for (let k = Math.max(0, i - 120); k <= i && k < h.time.length; k++) {
    const p = h.precipitation[k] || 0,
      t = h.temperature_2m[k] ?? 10;
    W = Math.max(0, W * garde + p - Math.max(0, t - 4) * 0.006);
    if (k > i - 72) p3 += p;
  }
  const t = Math.min(...h.temperature_2m.slice(Math.max(0, i - 4), i + 2)),
    s = f.surf,
    terre_ = f.imp ? 0.5 : (s[3] + s[2] * 0.35 + s[0] * 0.6) / f.L,
    pl = p3 < 1 ? "Presque pas de pluie depuis 3 jours" : `${Math.round(p3)} mm de pluie en 3 jours`;
  if (t <= 0 && W > 1) return ["Gel possible", pl + ", attention aux plaques de glace", 2];
  if (terre_ < 0.2) return W > 3 && (h.precipitation[i] || 0) > 0.1 ? ["Chaussée mouillée", pl, 1] : ["Chaussée sèche", pl, 0];
  return W < 2.5
    ? ["Terrain sec", pl, 0]
    : W < 9
      ? ["Terrain humide", pl + ", quelques flaques", 1]
      : ["Terrain boueux", pl + (bois > 0.3 ? ", surtout en forêt" : ""), 2];
}
const IDEAL = { pied: 16, course: 11, vtt: 15, vtc: 18, rou: 18, swim: 23 };
/* note d'un départ : pluie, vent, température et lumière sur toute la durée */
function noteDepart(f, h, i) {
  const n = Math.max(1, Math.min(12, Math.ceil(f.duree))),
    a = f.g[0],
    p = mv(f);
  let s = 0;
  for (let k = i; k < i + n; k++) {
    if (h.temperature_2m[k] == null) return null;
    const t = h.temperature_2m[k],
      c = h.weather_code[k],
      sun = soleil(a[0], a[1], +new Date(h.time[k] + "Z") + 18e5).h;
    s +=
      (h.precipitation_probability[k] || 0) * 0.45 +
      Math.min(30, ((h.precipitation || [])[k] || 0) * 12) +
      Math.max(0, h.wind_speed_10m[k] - 12) * (estVelo(p) ? 1.3 : 0.6) +
      Math.abs(t - IDEAL[p]) * (t > IDEAL[p] ? 2.4 : 1.5) +
      (sun < -1 ? 55 : sun < 4 ? 12 : 0) +
      (c > 94 ? 60 : c === 45 || c === 48 ? 12 : c === 3 ? 3 : 0);
  }
  return s / n;
}
let hChoix = 0;
const heure = (d) => d.getHours() + " h";
/* la carte : une rangée d'heures, et ce que l'heure choisie change */
function carteDepart(f, h) {
  const e = $("#met");
  if (vu !== f || !e) return;
  const z = Date.now(),
    i0 = Math.max(
      0,
      h.time.findIndex((t) => +new Date(t + "Z") > z - 36e5),
    ),
    I = [];
  for (let i = i0; i < Math.min(i0 + 24, h.time.length); i++) {
    const n = noteDepart(f, h, i);
    if (n == null) break;
    I.push({ i, n, d: i === i0 ? new Date(z) : new Date(h.time[i] + "Z") });
  }
  if (!I.length) return;
  const best = I.reduce((a, b) => (b.n < a.n - 1.5 ? b : a)),
    H = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ").replace(/^0/, "");
  let sel = best;
  e.innerHTML = `<h3 class="qt">Quand partir</h3><div class="hrs" role="group" aria-label="Heure de départ">${I.map((x, k) => `<button data-k="${k}"><small>${k ? heure(x.d) : "Maint."}</small><span>${TPS(h.weather_code[x.i])[0]}</span><b>${Math.round(h.temperature_2m[x.i])}°</b><i class="n${x.n < 16 ? 0 : x.n < 38 ? 1 : 2}"></i></button>`).join("")}</div><div id="qd"></div><div id="vent"></div>`;
  const la = f.g[0],
    detail = () => {
      const { i, d } = sel,
        n = Math.max(1, Math.min(12, Math.ceil(f.duree))),
        s = (v) => v.slice(i, i + n),
        t = s(h.temperature_2m),
        lo = Math.round(Math.min(...t)),
        hi = Math.round(Math.max(...t)),
        w = TPS(Math.max(...s(h.weather_code))),
        p = Math.max(...s(h.precipitation_probability).map((v) => v || 0)),
        v = Math.round(Math.max(...s(h.wind_speed_10m))),
        fin = new Date(+d + f.duree * 36e5),
        c = coucher(la[0], la[1], d),
        nuitA = soleil(la[0], la[1], d).h < -1,
        nuitB = soleil(la[0], la[1], fin).h < -1,
        o = ombreA(f, d),
        g = terrainA(f, h, i),
        l = [];
      e.querySelectorAll("[data-k]").forEach((b, k) => b.setAttribute("aria-pressed", I[k] === sel));
      l.push([
        IQ.h,
        nuitA || nuitB ? "Lampe à prévoir" : c && d < c ? "Coucher du soleil à " + H(c) : "De jour",
        `Retour vers ${H(fin)}` + (nuitB && !nuitA ? ", de nuit" : ""),
        nuitB ? 1 : 0,
      ]);
      if (g) l.push([IQ.t, ...g]);
      if (o != null)
        l.push([
          IQ.o,
          `${Math.round(o * 100)} % à l'ombre`,
          o < 0.3 && hi > 24 ? "Partez tôt, prenez de l'eau" : "Estimation d'après les arbres et le relief",
          o < 0.3 && hi > 27 ? 1 : 0,
        ]);
      $("#qd").innerHTML =
        `<div class="qh"><b>${sel === best ? (sel === I[0] ? "Maintenant, c'est le meilleur moment" : `Le mieux : ${demain(d)}${heure(d)}`) : sel === I[0] ? "En partant maintenant" : `En partant ${demain(d)}à ${heure(d)}`}</b><small>${w[1]}, ${lo === hi ? lo : lo + " à " + hi} °C, pluie ${p} %, vent ${v} km/h</small></div>${l.map((x) => `<div class="ql"><span class="k${x[3]}">${svg(x[0])}</span><span><b>${x[1]}</b><small>${x[2]}</small></span></div>`).join("")}`;
      blocVent(f, ventParcours(f, h, i));
    };
  e.querySelector(".hrs").onclick = (v) => {
    const b = v.target.closest("[data-k]");
    if (b) {
      sel = I[b.dataset.k];
      detail();
    }
  };
  detail();
  const b = e.querySelector("[aria-pressed=true]"),
    r = e.querySelector(".hrs");
  if (b) r.scrollLeft = b.offsetLeft - r.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2;
}
const demain = (d) => (d.getDate() !== new Date().getDate() ? "demain " : "");
const IQ = {
  pain: '<path d="M4 14c0-5 5-9 10-9 4 0 6 2 6 5 0 5-5 9-10 9-4 0-6-2-6-5zM9 9l3 3M13 7.500l3 3M6.500 12.500l3 3"/>',
  cafe: '<path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M9 3v2.500M13 3v2.500"/>',
  h: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  t: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  o: '<path d="M12 21v-7M12 14a5.500 5.500 0 0 0 5-8 5.500 5.500 0 0 0-10 0 5.500 5.500 0 0 0 5 8z"/>',
  but: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.500 2.500M9.500 2.500h5"/>',
  mai: '<path d="M4 11.500 12 4.500l8 7M6.500 10v9.500h11V10"/>',
  mont: '<path d="m3 19 6-9 4 5 3-4 5 8z"/>',
};

/* ---- montées ---- */
const MO = new WeakMap();
function montees(f) {
  if (MO.has(f)) return MO.get(f);
  const z = f.z,
    n = z.length - 1,
    p = f.L / n,
    o = [],
    mn = estVelo(mv(f)) ? 25 : 18;
  let a = 0,
    h = 0;
  const clore = () => {
    const up = z[h] - z[a];
    if (up >= mn) {
      let i = a;
      /* départ réel de la côte, sans le faux plat */ while (
        i < h &&
        (z[Math.min(h, i + Math.ceil(120 / p))] - z[i]) / (Math.ceil(120 / p) * p) < 0.02
      )
        i++;
      const L = (h - i) * p,
        u = z[h] - z[i];
      if (L > 80 && u / L >= 0.03 && u >= mn) o.push({ d: i * p, L, up: u, p: (u / L) * 100 });
    }
  };
  for (let i = 1; i <= n; i++) {
    if (z[i] > z[h]) h = i;
    else if (z[h] - z[i] > Math.max(8, (z[h] - z[a]) * 0.18)) {
      clore();
      a = h = i;
    } else if (z[i] < z[a]) a = h = i;
  }
  clore();
  MO.set(f, o);
  return o;
}
const PENTE = [
    [10, "#b3271e"],
    [6, "#e0702a"],
    [3, "#e3b23c"],
    [-3, "#8fae84"],
    [-99, "#86a9bd"],
  ],
  coulPente = (p) => PENTE.find((x) => p >= x[0])?.[1] || "#86a9bd";
const pcP = (v) => Math.round(v) + " %";
function blocMontees(f) {
  const l = montees(f);
  if (!l.length) return "";
  const t = [...l]
    .sort((a, b) => b.up - a.up)
    .slice(0, 3)
    .sort((a, b) => a.d - b.d);
  return `<div class="lgp"><span>Pente</span><i style="background:#86a9bd"></i><i style="background:#8fae84"></i><i style="background:#e3b23c"></i><i style="background:#e0702a"></i><i style="background:#b3271e"></i><span>3, 6, 10 %</span></div><div class="mts">${t.map((m) => `<div><small>km ${km(m.d)}</small><b>${mt(m.L)} à ${pcP(m.p)}</b></div>`).join("")}</div>${l.length > 3 ? `<p class="mut" style="margin-top:6px">${l.length} montées en tout, annoncées pendant la sortie.</p>` : ""}`;
}

/* ---- allure selon le relief ---- */
/* effort relatif au plat pour une pente i : coût de la course de Minetti, marche de Tobler, vélo approché */
const effort = (p, i) => {
  i = Math.max(-0.35, Math.min(0.35, i));
  if (estVelo(p)) return i > 0 ? 1 + i * 13 : Math.max(0.68, 1 + i * 6);
  if (p === "pied") return Math.min(4, Math.exp(3.5 * Math.abs(i + 0.05) - 0.175));
  return Math.max(0.86, (155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i * i + 19.5 * i + 3.6) / 3.6);
};
const EF = new WeakMap();
function efforts(f) {
  if (EF.has(f)) return EF.get(f);
  const z = f.z,
    n = z.length - 1,
    p = f.L / n,
    c = [0],
    pr = mv(f);
  for (let i = 1; i <= n; i++)
    c.push(
      c[i - 1] +
        p * effort(pr, (z[Math.min(n, i + 1)] - z[Math.max(0, i - 2)]) / (p * (Math.min(n, i + 1) - Math.max(0, i - 2)))),
    );
  EF.set(f, c);
  return c;
}
/* part du temps total écoulée au mètre d */
function partTemps(f, d) {
  const c = efforts(f),
    x = Math.max(0, Math.min(c.length - 1, (d / f.L) * (c.length - 1))),
    i = Math.min(c.length - 2, x | 0);
  return (c[i] + (c[i + 1] - c[i]) * (x - i)) / c[c.length - 1];
}
const tps = (h) => {
    const s = Math.round(h * 3600),
      H = Math.floor(s / 3600),
      m = Math.floor((s % 3600) / 60);
    return H ? `${H} h ${String(m).padStart(2, "0")}` : `${m} min`;
  },
  allure = (f, h, a, b) => {
    const t = h * (partTemps(f, b) - partTemps(f, a)),
      k = (b - a) / 1000;
    if (estVelo(mv(f))) return fr(k / t, 0) + " km/h";
    const s = Math.round((t / k) * 3600);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
/* ---- adversaire virtuel : il fait le parcours au temps choisi, en ralentissant dans les montées ---- */
const vitesse = (f, h) => fr(f.L / 1000 / h, 1) + " km/h",
  ec = (s) => {
    s = Math.round(Math.abs(s));
    return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}` : tps(s / 3600);
  };
/* mètre du parcours atteint quand la part p du temps est écoulée : l'inverse de partTemps */
function metre(f, p) {
  const c = efforts(f),
    v = Math.max(0, Math.min(1, p)) * c[c.length - 1];
  let a = 0,
    b = c.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (c[m] <= v) a = m;
    else b = m;
  }
  return ((a + (v - c[a]) / (c[b] - c[a] || 1)) / (c.length - 1)) * f.L;
}
/* où en est l'adversaire de f, parti avec vous de t0 ; gain : secondes d'avance sur lui au mètre s, à l'instant t */
const ou = (f, t0, t) => metre(f, partTemps(f, t0.s) + (t - t0.t) / 36e5 / f.obj),
  gain = (f, t0, s, t) => f.obj * (partTemps(f, s) - partTemps(f, t0.s)) * 3600 - (t - t0.t) / 1000;
function adversaire(f, suite) {
  const k = f.L / 1000,
    velo = estVelo(mv(f)),
    course = mv(f) === "course",
    pas = velo ? 5 : 1,
    /* de bien plus lent à bien plus rapide que l'allure habituelle */
    v0 = Math.max(1, Math.round((k / f.duree / 1.6) * 10) / 10),
    v1 = Math.round((k / f.duree / 0.5) * 10) / 10,
    verbe = velo ? "Rouler" : course ? "Courir" : "Marcher",
    d = fenetre(
      "Adversaire virtuel",
      `<div class="cd pd">${seg(
        "advM",
        [
          ["", "Sa vitesse"],
          ["t", "Son temps"],
        ],
        st.advM || "",
      )}<div class="dist" style="margin-top:14px;flex-wrap:wrap"><b id="ot" style="font-size:2.300rem;letter-spacing:-.01em;white-space:nowrap"></b><span class="mut" id="om"></span></div><input type="range" id="or"></div><p class="mut" style="margin:0 4px 12px">${suite ? "Il part à votre hauteur, maintenant." : "Il part en même temps que vous."} Il garde le même effort et ralentit donc dans les montées.</p><button class="btn o" id="oo" style="margin-bottom:10px">${verbe} contre lui</button>${f.obj ? `<button class="btn" id="ox" style="margin-bottom:12px">${verbe} sans adversaire</button>` : ""}<div class="cd"><details><summary>Son allure, kilomètre par kilomètre</summary><div id="ol" style="padding:0 16px 8px"></div></details></div>`,
    ),
    r = d.querySelector("#or");
  let h = Math.min(k / v0, Math.max(k / v1, f.obj || k / (Math.round((k / f.duree) * 10) / 10)));
  const voir_ = () => {
      r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
      const a = course ? allureMoy(f, h) + " /km" : "";
      d.querySelector("#ot").textContent = st.advM ? tps(h) : vitesse(f, h);
      d.querySelector("#om").textContent = [a, st.advM ? vitesse(f, h) : tps(h)].filter(Boolean).join(" · ");
      r.setAttribute("aria-valuetext", d.querySelector("#ot").textContent);
      const l = [];
      for (let a = 0; a < f.L - 50; a += pas * 1000) {
        const b = Math.min(f.L, a + pas * 1000),
          z = (x) => f.z[Math.round((x / f.L) * (f.z.length - 1))];
        l.push([a, b, Math.round(z(b) - z(a))]);
      }
      const V = l.map((x) => (x[1] - x[0]) / (partTemps(f, x[1]) - partTemps(f, x[0]))),
        m0 = Math.min(...V),
        m1 = Math.max(...V);
      d.querySelector("#ol").innerHTML = l
        .map(
          (x, i) =>
            `<div class="al1"><span class="mut">km ${fr(x[1] / 1000, x[1] % 1000 > 50 && x[1] === f.L ? 1 : 0)}</span><span class="bar"><i style="width:${30 + (70 * (V[i] - m0)) / (m1 - m0 || 1)}%"></i></span><b>${allure(f, h, x[0], x[1])}</b><span class="mut">${x[2] > 0 ? "+" : ""}${x[2]} m</span></div>`,
        )
        .join("");
    },
    regler = () => {
      const t = !!st.advM;
      r.min = t ? Math.max(1, Math.ceil((k / v1) * 60)) : v0;
      r.max = t ? Math.floor((k / v0) * 60) : v1;
      r.step = t ? 1 : 0.1;
      r.value = t ? Math.round(h * 60) : k / h;
      r.setAttribute("aria-label", t ? "Temps de l'adversaire, en minutes" : "Vitesse de l'adversaire, en kilomètres par heure");
      voir_();
    },
    fin = (o) => {
      if (o) f.obj = o;
      else delete f.obj;
      if (f.id) kv("itis", itis);
      d.close();
      if (suite) suite();
      else fiche();
    };
  r.oninput = () => {
    h = st.advM ? r.value / 60 : k / r.value;
    voir_();
  };
  d.querySelector(".seg").onclick = (e) => {
    const v = e.target.dataset.v;
    if (v == null || v === (st.advM || "")) return;
    st.advM = v;
    garder();
    for (const b of d.querySelectorAll(".seg button")) b.setAttribute("aria-pressed", b.dataset.v === v);
    regler();
  };
  regler();
  d.querySelector("#oo").onclick = () => fin(h);
  const x = d.querySelector("#ox");
  if (x) x.onclick = () => fin(0);
}
const allureMoy = (f, h) => {
  const s = Math.round((h * 3600) / (f.L / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* ---- je rentre : le chemin agréable le plus court jusqu'au départ ---- */
function retour(f, p) {
  if (!T || !couvre(T.b, p, 0) || !couvre(T.b, f.g[0], 0)) return null;
  const pr = mv(f),
    F = costs({ prat: [pr], ev: reglEv(), w: poids(), attr: 0.25 }),
    ok = (e) => isFinite(F[e]) && G.t[e] !== 7,
    a = snap(p[0], p[1], 250, ok),
    b = snap(f.g[0][0], f.g[0][1], 120, ok);
  if (!a || !b) return null;
  const P = route(a, b, F);
  if (!P || !P.length || P.some((x) => !ok(x.e))) return null;
  const A = analyse(P, [pr], poids());
  if (!A) return null;
  const r = figer(P, pr, A);
  r.nom = "Retour au départ";
  return r;
}
