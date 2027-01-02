/* ---- coupe du dénivelé : on la parcourt du doigt, et chaque montée s'ouvre en grand ---- */
const HC = 172,
  PLC = 32;
/* la part visible va de a à b, en mètres ; l'échelle des hauteurs ne grossit jamais un terrain plat */
function hauteurs(f, [a, b]) {
  const N = f.z.length - 1,
    q = f.L / N,
    i0 = Math.max(0, Math.floor(a / q)),
    i1 = Math.min(N, Math.ceil(b / q)),
    v = f.z.slice(i0, i1 + 1),
    bas = HC - 30,
    mi = Math.min(...v),
    ma = Math.max(...v),
    ec = Math.max(b - a < f.L ? 30 : 40, (ma - mi) * 1.12),
    lo = Math.max(Math.min(0, mi), (mi + ma - ec) / 2),
    hi = lo + ec;
  return { N, q, i0, i1, v, bas, lo, hi, Y: (h) => +(20 + (bas - 20) * (1 - (h - lo) / (hi - lo))).toFixed(1) };
}
function coupe(f, w, [a, b]) {
  const z = f.z,
    { N, q, i0, i1, v, bas, lo, hi, Y } = hauteurs(f, [a, b]),
    X = (d) => +(PLC + ((w - PLC - 4) * (d - a)) / (b - a)).toFixed(1),
    pk = [];
  for (let i = i0; i < i1; i++) pk.push(coulPente(penteA(f, (i + 0.5) * q)));
  let s = "",
    k = 0;
  const pas = [5, 10, 20, 50, 100, 200, 500].find((p) => (hi - lo) / p <= 4) || 1000;
  for (let h = Math.ceil(lo / pas) * pas; h < hi; h += pas)
    s += `<line x1="${PLC}" x2="${w - 4}" y1="${Y(h)}" y2="${Y(h)}" stroke="var(--lig)"/><text x="${PLC - 6}" y="${Y(h) + 4}" text-anchor="end">${h}</text>`;
  let t = "";
  for (let i = 1; i <= pk.length; i++)
    if (i === pk.length || pk[i] !== pk[k]) {
      let d = `M${X((i0 + k) * q)},${bas}`;
      for (let j = k; j <= i; j++) d += `L${X((i0 + j) * q)},${Y(z[i0 + j])}`;
      t += `<path d="${d}L${X((i0 + i) * q)},${bas}Z" fill="${pk[k]}"/>`;
      k = i;
    }
  t += `<path d="M${v.map((h, i) => X((i0 + i) * q) + "," + Y(h)).join("L")}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>`;
  /* le sol, juste sous la coupe et à la même échelle */
  if (!f.imp) {
    const n = f.pk.length,
      r = f.L / n;
    let j = Math.floor(a / r);
    for (let i = j + 1; i <= Math.min(n, Math.ceil(b / r)); i++)
      if (i === n || i * r >= b || f.pk[i] !== f.pk[j]) {
        t += `<rect x="${X(j * r)}" y="${bas + 3}" width="${Math.max(0.5, X(i * r) - X(j * r))}" height="6" fill="${SCOL[f.pk[j]]}"/>`;
        j = i;
      }
  }
  s += `<clipPath id="cpc"><rect x="${PLC}" y="0" width="${w - PLC - 4}" height="${HC}" rx="2"/></clipPath><g clip-path="url(#cpc)">${t}</g>`;
  const K = (b - a) / 1000,
    ks = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((p) => K / p <= 5) || 100;
  for (let d = Math.ceil(a / 1000 / ks) * ks; d * 1000 <= b + 1; d = Math.round((d + ks) * 10) / 10) {
    const x = X(d * 1000);
    if (x < w - 18)
      s += `<text x="${Math.max(PLC + 4, x)}" y="${HC - 4}" text-anchor="middle">${fr(d, ks < 1 ? 1 : 0)}${x + (ks / K) * (w - 36) > w - 18 ? " km" : ""}</text>`;
  }
  /* numéro de chaque grande montée, posé à son sommet */
  grandes(f).forEach((m, i) => {
    const d = m.d + m.L;
    if (d < a || m.d > b) return;
    const x = Math.max(PLC + 10, Math.min(w - 14, X(Math.min(b, d)))),
      y = Math.max(10, Y(z[Math.min(N, Math.round(d / q))]) - 13);
    s += `<circle cx="${x}" cy="${y}" r="9" fill="var(--ink)"/><text x="${x}" y="${y + 4}" text-anchor="middle" style="fill:var(--carte);font-weight:700">${i + 1}</text>`;
  });
  return (
    s +
    `<g id="pcu" visibility="hidden"><line y1="14" y2="${bas + 9}" stroke="var(--o)" stroke-width="2.5"/><circle r="6.5" fill="var(--o)" stroke="#fff" stroke-width="2.5"/></g>`
  );
}
/* pente autour du mètre d, lissée sur une centaine de mètres */
function penteA(f, d) {
  const N = f.z.length - 1,
    q = f.L / N,
    r = Math.max(1, Math.round(55 / q)),
    i = Math.round(d / q),
    u = Math.max(0, i - r),
    v = Math.min(N, i + r);
  return ((f.z[v] - f.z[u]) / ((v - u) * q)) * 100;
}
/* les trois plus grosses montées, dans l'ordre du parcours */
const grandes = (f) =>
  [...montees(f)]
    .sort((a, b) => b.up - a.up)
    .slice(0, 3)
    .sort((a, b) => a.d - b.d);
function blocCoupe(f) {
  const l = grandes(f),
    n = montees(f).length,
    S = [1, 2, 3, 4, 0].filter((k) => (f.surf[k] || 0) / f.L > 0.005);
  return `<div class="cd pd" id="cou"><div class="ti" style="margin:0 0 10px"><h2>Dénivelé</h2><button class="lk" id="ctt" hidden>Tout le parcours</button></div><div class="kp c3" id="lu"></div><svg id="pro" class="prof" role="slider" tabindex="0" aria-label="Coupe du parcours, glissez pour l'explorer" aria-valuemin="0" aria-valuemax="${Math.round(f.L)}" aria-valuenow="0"></svg><div class="lgp"><i style="background:#86a9bd"></i><span>descente</span><i style="background:#8fae84"></i><span>plat</span><i style="background:#e3b23c"></i><span>3 %</span><i style="background:#e0702a"></i><span>6 %</span><i style="background:#b3271e"></i><span>10 %</span></div>${l.length ? `<div class="mts" role="group" aria-label="Montées">${l.map((m, i) => `<button data-m="${i}" aria-pressed="false"><i>${i + 1}</i><b>${mt(m.L)} à ${pcP(m.p)}</b><span>km ${km(m.d)}, +${Math.round(m.up)} m</span></button>`).join("")}</div>${n > 3 ? `<p class="mut" style="margin-top:6px">${n} montées en tout, annoncées pendant la sortie.</p>` : ""}` : ""}${f.imp ? "" : `<div class="lg" style="margin-top:12px">${S.map((k) => `<span><i class="dot" style="background:${SCOL[k]}"></i>${SURF[k]} ${pct(f.surf[k], f.L)} %</span>`).join("")}</div>${f.conf < f.L * 0.5 ? '<p class="mut" style="margin-top:7px">Revêtement estimé d\'après le type de chemin.</p>' : ""}`}</div>`;
}
function brancherCoupe(f) {
  const s = $("#pro"),
    D = cumul(f.g),
    Lg = D[D.length - 1],
    w = Math.min(innerWidth, 640) - 64,
    G_ = grandes(f);
  let v = [0, f.L],
    cu = null,
    trait_ = null,
    d0 = 0;
  if (coupe.off) coupe.off();
  coupe.off = () => {
    if (cu) cu.remove();
    if (trait_) trait_.remove();
    cu = trait_ = null;
  };
  const kp = (l) =>
      ($("#lu").innerHTML = l
        .map(([b, t, c]) => `<div><b${c ? ` style="color:${c}"` : ""}>${b}</b><small>${t}</small></div>`)
        .join("")),
    repos = () => {
      const i = (x) => f.z[Math.round((x / f.L) * (f.z.length - 1))];
      if (v[1] - v[0] < f.L) {
        const m = G_[+$("#cou [data-m][aria-pressed=true]").dataset.m];
        return kp([
          [mt(m.L), "de montée"],
          [pcP(m.p), "en moyenne"],
          [Math.round(i(m.d + m.L)) + " m", "en haut"],
        ]);
      }
      kp([
        [Math.round(f.up) + " m", "de montée"],
        [Math.round(f.dn) + " m", "de descente"],
        [Math.round(f.zmax) + " m", "point haut"],
      ]);
    },
    point_ = (d) => {
      let i = 1;
      const x = (d / f.L) * Lg;
      while (i < D.length - 1 && D[i] < x) i++;
      const u = Math.max(0, Math.min(1, (x - D[i - 1]) / (D[i] - D[i - 1] || 1)));
      return [0, 1].map((k) => f.g[i - 1][k] + u * (f.g[i][k] - f.g[i - 1][k]));
    },
    dessine = () => {
      s.setAttribute("viewBox", `0 0 ${w} ${HC}`);
      s.innerHTML = coupe(f, w, v);
      $("#ctt").hidden = v[1] - v[0] >= f.L;
      repos();
    },
    lire = (d) => {
      d0 = d = Math.max(v[0], Math.min(v[1], d));
      const t = (d / f.L) * (f.z.length - 1),
        i = Math.min(f.z.length - 2, Math.floor(t)),
        h = f.z[i] + (f.z[i + 1] - f.z[i]) * (t - i),
        p = Math.round(penteA(f, d)),
        x = PLC + ((w - PLC - 4) * (d - v[0])) / (v[1] - v[0]),
        sol = f.imp
          ? ""
          : ", " + SURF[f.pk[Math.min(f.pk.length - 1, Math.floor((d / f.L) * f.pk.length))]].split(/[ (]/)[0].toLowerCase();
      $("#pcu").setAttribute("visibility", "visible");
      const c = $("#pcu circle"),
        /* la hauteur du point se lit sur la ligne de la coupe */
        y = hauteurs(f, v).Y(h);
      $("#pcu line").setAttribute("x1", x);
      $("#pcu line").setAttribute("x2", x);
      c.setAttribute("cx", x);
      c.setAttribute("cy", y);
      kp([
        ["km " + fr(d / 1000, 1), "sur " + km(f.L) + sol],
        [(p > 0 ? "+" : "") + p + " %", p > 2 ? "ça monte" : p < -2 ? "ça descend" : "plat"],
        [Math.round(h) + " m", "altitude"],
      ]);
      s.setAttribute("aria-valuenow", Math.round(d));
      s.setAttribute("aria-valuetext", `Kilomètre ${fr(d / 1000, 1)}, ${Math.round(h)} mètres, pente ${p} %`);
      if (!cu)
        cu = L.circleMarker([0, 0], {
          radius: 9,
          color: "#fff",
          weight: 3,
          fillColor: "#1c1c1e",
          fillOpacity: 1,
          interactive: false,
        }).addTo(L_.pts);
      cu.setLatLng(point_(d));
    },
    ouvrir = (k) => {
      const m = G_[k],
        on = m && $(`#cou [data-m="${k}"]`).getAttribute("aria-pressed") !== "true";
      for (const b of $$("#cou [data-m]")) b.setAttribute("aria-pressed", on && +b.dataset.m === k);
      coupe.off();
      if (on) {
        const mg = Math.max(120, m.L * 0.2);
        v = [Math.max(0, m.d - mg), Math.min(f.L, m.d + m.L + mg)];
        const c = Array.from({ length: 41 }, (_, i) => point_(m.d + (m.L * i) / 40));
        trait_ = L.polyline(c, { color: "#1c1c1e", weight: 9, opacity: 0.55, interactive: false }).addTo(L_.pts);
        cadrer(c);
      } else {
        v = [0, f.L];
        cadrer(f);
      }
      dessine();
    };
  const mo = (e) => {
    const b = s.getBoundingClientRect(),
      x = ((e.clientX - b.left) / b.width) * w;
    lire(v[0] + ((v[1] - v[0]) * (x - PLC)) / (w - PLC - 4));
  };
  s.onpointerdown = s.onpointermove = mo;
  s.onkeydown = (e) => {
    const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!k) return;
    e.preventDefault();
    lire(d0 + (k * (v[1] - v[0])) / 50);
  };
  const m = $("#cou .mts");
  if (m)
    m.onclick = (e) => {
      const b = e.target.closest("[data-m]");
      if (b) ouvrir(+b.dataset.m);
    };
  $("#ctt").onclick = () => ouvrir(-1);
  dessine();
}
