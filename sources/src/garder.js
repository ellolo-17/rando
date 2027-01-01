/* ---- mes traces ---- */
function oter(f) {
  const i = itis.indexOf(f),
    id = f.id;
  if (i < 0) return;
  itis.splice(i, 1);
  f.id = null;
  kv("itis", itis);
  toast("Retiré de Mes traces.", "Remettre", () => {
    f.id = id;
    itis.splice(i, 0, f);
    kv("itis", itis);
    if (document.body.dataset.v === "traces") mesTraces();
    else if (vu === f) fiche();
  });
}
const hl = new Map();
async function horsLigne(f) {
  const id = f.id;
  if (!window.caches || !id || hl.has(id)) return;
  const dit = (s) => {
    hl.set(id, s);
    const e = $("#dht");
    if (e && vu === f) e.textContent = s;
  };
  dit("Carte 0 %");
  const S = new Set(),
    t = (la, lo, z) => {
      const n = 2 ** z;
      return [
        Math.floor(((lo + 180) / 360) * n),
        Math.floor(((1 - Math.log(Math.tan((la * Math.PI) / 180) + 1 / Math.cos((la * Math.PI) / 180)) / Math.PI) / 2) * n),
      ];
    };
  for (const z of f.L > 45000 ? [12, 13, 14, 15] : [12, 13, 14, 15, 16])
    for (const p of f.g) {
      const [x, y] = t(p[0], p[1], z);
      for (let u = -1; u < 2; u++)
        for (let v = -1; v < 2; v++)
          S.add(
            FONDS.plan
              .replace("{z}", z)
              .replace("{x}", x + u)
              .replace("{y}", y + v),
          );
    }
  const l = [...S],
    c = await caches.open("cartes-gardees");
  let n = 0,
    ko = 0;
  await Promise.all(
    [0, 1, 2, 3, 4, 5].map(async () => {
      while (l.length) {
        const u = l.pop();
        try {
          if (!(await c.match(u))) {
            const r = await fetch(u);
            if (!r.ok) throw 0;
            await c.put(u, r);
          }
        } catch (e) {
          ko++;
        }
        dit(`Carte ${pct(++n, S.size)} %`);
      }
    }),
  );
  hl.delete(id);
  f.hl = !ko;
  if (f.id) kv("itis", itis);
  const e = $("#dht");
  if (e && vu === f) e.textContent = ko ? "Carte incomplète, réessayer" : "Carte gardée hors réseau";
}
