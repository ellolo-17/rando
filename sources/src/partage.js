/* ===== Partage : lien qui contient la boucle, et affiche ===== */
const b64 = (u) => {
    let s = "";
    for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  de64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  SITE = "https://ellolo-17.github.io/rando/";
const flux = async (u, f) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(f)).arrayBuffer());
/* tout est dans l'adresse, après le # : rien n'est envoyé à un serveur */
async function lienDe(f) {
  const g0 = f.g,
    xy = g0.map((c, i) => [(c[1] - g0[0][1]) * Math.cos(g0[0][0] * RAD) * M, (c[0] - g0[0][0]) * M, i]);
  let r = "";
  const B = bornesNage(f);
  for (const tol of [5, 9, 15, 25, 40]) {
    /* chaque nage est simplifiée à part : ses deux bouts restent exacts */
    const I = [],
      N = [];
    let d0 = 0;
    const bout_ = (a, b) => {
      for (const c of dp(xy.slice(a, b + 1), tol)) if (I[I.length - 1] !== c[2]) I.push(c[2]);
    };
    for (const [a, b] of B) {
      bout_(d0, a);
      const i = I.length - 1;
      bout_(a, b);
      N.push([i, I.length - 1]);
      d0 = b;
    }
    bout_(d0, xy.length - 1);
    const g = I.map((i) => g0[i]),
      plus = {
        n: N,
        x: f.imp && !f.avis ? null : ["prive", "libre", "strict", "route", "cross"].map((k) => Math.round(f[k] || 0)),
      };
    if (N.length && f.acc) plus.a = f.acc.map((a) => [+a[0].toFixed(5), +a[1].toFixed(5), a[2], a[3], a[4]]);
    let a = [0, 0, 0],
      s = "";
    for (const p of g) {
      const q = [Math.round(p[0] * 1e5), Math.round(p[1] * 1e5), Math.round(p[2] || 0)];
      for (let k = 0; k < 3; k++) s += enc1(q[k] - a[k]);
      a = q;
    }
    const u = new TextEncoder().encode(
      JSON.stringify([1, mv(f), f.nom, s, f.bois == null ? null : Math.round(f.bois), Math.round(f.L), plus]),
    );
    r = window.CompressionStream ? "c" + b64(await flux(u, new CompressionStream("deflate-raw"))) : "n" + b64(u);
    if (r.length < 3500) break;
  }
  return (location.protocol.startsWith("http") ? location.origin + location.pathname : SITE) + "#t=" + r;
}
async function ouvrirLien() {
  const m = /^#t=([cn])([\w-]+)/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);
  let j;
  try {
    let u = de64(m[2]);
    if (m[1] === "c") {
      if (!window.DecompressionStream) {
        toast("Mettez l'iPhone à jour pour ouvrir cette boucle.");
        return false;
      }
      u = await flux(u, new DecompressionStream("deflate-raw"));
    }
    j = JSON.parse(new TextDecoder().decode(u));
    if (j[0] !== 1 || typeof j[3] !== "string" || j[3].length > 2e5) throw 0;
  } catch (e) {
    toast("Ce lien est incomplet. Demandez à le recevoir de nouveau.");
    return false;
  }
  const g = decode(j[3]).filter((p) => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && isFinite(p[2])),
    D = cumul(g);
  if (g.length < 2 || D[D.length - 1] < 50 || D[D.length - 1] > 1e6) {
    toast("Ce lien est incomplet. Demandez à le recevoir de nouveau.");
    return false;
  }
  const f = tracer(g, D, String(j[2] || "Boucle reçue").slice(0, 70), PRAT[j[1]] ? j[1] : "pied", true, "");
  f.id = null;
  f.recu = true;
  f.terrN = "Boucle reçue";
  if (typeof j[4] === "number") f.bois = Math.min(f.L, Math.max(0, j[4]));
  const plus = j[6];
  if (plus && typeof plus === "object") {
    const N = liste(plus.n).filter(
      (n) => Array.isArray(n) && n.every(Number.isInteger) && n[0] >= 0 && n[1] > n[0] && n[1] < g.length,
    );
    if (N.length) {
      baigner(f, N);
      f.acc = liste(plus.a)
        .filter(point)
        .slice(0, 40)
        .map((a) => [+a[0], +a[1], texte(a[2]), texte(a[3]), nbr(a[4])]);
    }
    if (Array.isArray(plus.x)) {
      ["prive", "libre", "strict", "route", "cross"].forEach((k, i) => (f[k] = Math.max(0, nbr(plus.x[i]))));
      f.avis = true;
    }
  }
  voir(f, "accueil");
  geo(`communes?lat=${g[0][0].toFixed(5)}&lon=${g[0][1].toFixed(5)}&fields=nom`)
    .then((c) => {
      if (c[0] && vu === f) {
        f.coms = [c[0].nom];
        f.terrN = c[0].nom;
        const h = $("#corps").scrollTop;
        fiche();
        $("#corps").scrollTop = h;
      }
    })
    .catch(() => {});
  return true;
}
async function partagerLien(f, pret) {
  const url = await (pret || lienDe(f));
  if (navigator.share)
    try {
      await navigator.share({ title: f.nom, text: `${f.nom}, ${km(f.L)} km et ${Math.round(f.up)} m de montée`, url });
      return true;
    } catch (e) {
      if (e.name === "AbortError") return false;
    }
  try {
    await navigator.clipboard.writeText(url);
    toast("Lien copié. Collez-le dans un message.");
    return true;
  } catch (e) {
    toast("Le partage n'a pas abouti.");
    return false;
  }
}

/* affiche 1080 × 1350, dans le style de l'accueil */
function affiche(f) {
  const W = 1080,
    H = 1350,
    c = toile(W, H),
    x = c.getContext("2d"),
    h = new Date().getHours(),
    soir = h > 17 || h < 6,
    P = soir
      ? ["#3b2f7f", "#c9577f", "#ffb27a", "#ffe3a8", ["#a05a8e", "#6a4a92", "#463a80", "#2a2c62"]]
      : ["#3fa9e6", "#9fdcf2", "#e9f7dc", "#fff3c4", ["#a6d9bd", "#6dbf94", "#36996a", "#14603f"]],
    G_ = x.createLinearGradient(0, 0, 0, H * 0.8);
  G_.addColorStop(0, P[0]);
  G_.addColorStop(0.6, P[1]);
  G_.addColorStop(1, P[2]);
  x.fillStyle = G_;
  x.fillRect(0, 0, W, H);
  for (const [r, a] of [
    [250, 0.12],
    [190, 0.18],
    [132, 1],
  ]) {
    x.globalAlpha = a;
    x.fillStyle = P[3];
    x.beginPath();
    x.arc(820, 300, r, 0, 7);
    x.fill();
  }
  x.globalAlpha = 1;
  const col = (y0, a, k, ph) => (u) => y0 + a * Math.sin(u * k + ph) + a * 0.5 * Math.sin(u * k * 2.1 + ph * 1.7);
  [
    [700, 70, 0.005, 0.4],
    [820, 62, 0.0062, 2],
    [930, 50, 0.0056, 4.1],
    [1030, 26, 0.007, 1.1],
  ].forEach((q, i) => {
    const y = col(...q);
    x.fillStyle = P[4][i];
    x.beginPath();
    x.moveTo(0, H);
    for (let u = 0; u <= W; u += 12) x.lineTo(u, y(u));
    x.lineTo(W, H);
    x.fill();
    x.strokeStyle = "#ffffff2b";
    x.lineWidth = 2;
    for (let n = 1; n < 5; n++) {
      x.beginPath();
      for (let u = 0; u <= W; u += 12) x[u ? "lineTo" : "moveTo"](u, y(u) + n * (20 + i * 3) + 5 * Math.sin(u * 0.011 + n));
      x.stroke();
    }
  });
  /* le tracé, grand, au centre */
  const kx = Math.cos(f.g[0][0] * RAD),
    A = f.g.map((p) => [p[1] * kx, -p[0]]),
    mi = [0, 1].map((k) => Math.min(...A.map((p) => p[k]))),
    ma = [0, 1].map((k) => Math.max(...A.map((p) => p[k]))),
    e = Math.min(800 / (ma[0] - mi[0] || 1e-6), 640 / (ma[1] - mi[1] || 1e-6)),
    X = (p) => [540 + (p[0] - (mi[0] + ma[0]) / 2) * e, 590 + (p[1] - (mi[1] + ma[1]) / 2) * e],
    trace = (k, l) => {
      x.strokeStyle = k;
      x.lineWidth = l;
      x.beginPath();
      A.forEach((p, i) => x[i ? "lineTo" : "moveTo"](...X(p)));
      x.stroke();
    };
  x.lineJoin = x.lineCap = "round";
  x.shadowColor = "#0b2a4a55";
  x.shadowBlur = 26;
  x.shadowOffsetY = 8;
  trace("#fff", 26);
  x.shadowColor = "transparent";
  trace("#ff5a1f", 14);
  const d = X(A[0]);
  x.fillStyle = "#fff";
  x.beginPath();
  x.arc(...d, 22, 0, 7);
  x.fill();
  x.fillStyle = "#30b158";
  x.beginPath();
  x.arc(...d, 14, 0, 7);
  x.fill();
  const F = (t, s) => `${t} ${s}px ui-rounded,"SF Pro Rounded",-apple-system,system-ui,"Segoe UI",Roboto,sans-serif`;
  x.fillStyle = "#fff";
  x.textBaseline = "alphabetic";
  x.font = F(800, 68);
  x.fillText("Trace", 70, 120);
  let s = 66;
  const l = [];
  do {
    x.font = F(800, s);
    l.length = 0;
    let t = "";
    for (const m of f.nom.split(" ")) {
      if (t && x.measureText(t + " " + m).width > 940) {
        l.push(t);
        t = m;
      } else t = t ? t + " " + m : m;
    }
    l.push(t);
    s -= 4;
  } while ((l.length > 2 || l.some((t) => x.measureText(t).width > 940)) && s > 34);
  l.slice(0, 2).forEach((t, i) => x.fillText(t, 70, 1148 - (Math.min(2, l.length) - 1 - i) * 72));
  const B = [
    [km(f.L) + " km", "distance"],
    [Math.round(f.up) + " m", "montée"],
    f.nage > 50
      ? [mt(f.nage), "à la nage"]
      : f.bois / f.L > 0.25
        ? [km(f.bois) + " km", "en forêt"]
        : [dur(f.obj || f.duree), PRAT[mv(f)].n.toLowerCase()],
  ];
  B.forEach((q, i) => {
    x.font = F(800, 58);
    x.fillText(q[0], 70 + i * 325, 1240);
    x.font = F(500, 32);
    x.globalAlpha = 0.85;
    x.fillText(q[1], 70 + i * 325, 1286);
    x.globalAlpha = 1;
  });
  return c;
}
async function partagerImage(f) {
  const c = affiche(f),
    b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92)),
    u = URL.createObjectURL(b),
    d = fenetre(
      "Image à partager",
      `<img id="afi" alt="Affiche de ${esc(f.nom)}" src="${u}"><p class="mut" style="margin:10px 2px 14px">Elle montre la forme du parcours, sans carte ni adresse.</p><button class="btn o" id="af">Partager l'image</button>`,
    );
  d.addEventListener("close", () => URL.revokeObjectURL(u), { once: true });
  d.querySelector("#af").onclick = async () => {
    const n = slug(f.nom) + ".jpg",
      r = await donner(n, b, "image/jpeg", true).catch(() => "rate");
    if (r === "rate") toast("Le partage n'a pas abouti.");
    else if (r !== "annule") d.close();
  };
}
