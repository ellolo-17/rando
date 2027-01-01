/* Outils des tests : petit serveur, navigateur en taille iPhone, et fausses réponses pour ne dépendre d'aucun service */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
const exige = createRequire(import.meta.url);
let pw;
for (const m of ["playwright", "/opt/node-tools/node_modules/playwright"])
  try {
    pw = exige(m);
    break;
  } catch {}
const TYPES = { html: "text/html", js: "text/javascript", png: "image/png", json: "application/json", txt: "text/plain" };

export async function demarrer(dossier, port = 0) {
  const srv = http
    .createServer((q, r) => {
      const f = path.join(dossier, path.normalize(decodeURIComponent(q.url.split("?")[0])).slice(1) || "index.html");
      if (!f.startsWith(path.resolve(dossier)) || !fs.existsSync(f)) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader("content-type", TYPES[f.split(".").pop()] || "application/octet-stream");
      r.end(fs.readFileSync(f));
    })
    .listen(port);
  await new Promise((r) => srv.once("listening", r));
  const executablePath = ["/usr/bin/google-chrome", process.env.CHROME].find((f) => f && fs.existsSync(f));
  const nav = await pw.chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost" } } : {}),
  });
  const url = `http://localhost:${srv.address().port}/`;
  return { srv, nav, url, fin: async () => (await nav.close(), srv.close()) };
}

/* une page neuve ; reseau:true laisse passer les vrais services */
export async function ouvrir(B, o = {}) {
  const cx = await B.nav.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    permissions: ["geolocation"],
    geolocation: { latitude: 45.75, longitude: -0.63, accuracy: 8 },
    serviceWorkers: "block",
    acceptDownloads: true,
    ...o.cx,
  });
  if (!o.reseau)
    await cx.route(
      (u) => u.host !== new URL(B.url).host,
      (r) => {
        const u = new URL(r.request().url());
        if (/altimetrie/.test(u.pathname)) {
          const n = (u.searchParams.get("lon") || JSON.parse(r.request().postData() || "{}").lon || "0").split("|").length;
          return r.fulfill({
            json: { elevations: Array.from({ length: n }, (_, i) => 20 + 10 * Math.sin(i / 9)) },
            headers: { "access-control-allow-origin": "*" },
          });
        }
        if (u.host === "geo.api.gouv.fr") return r.fulfill({ json: [{ nom: "Saintes", code: "17415" }] });
        return r.abort();
      },
    );
  /* une montre que les tests peuvent avancer */
  await cx.addInitScript(() => {
    const d = Date.now.bind(Date);
    Date.now = () => d() + +(localStorage.saut || 0);
  });
  const p = await cx.newPage(),
    err = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => err.push(e.message));
  p.on("console", (m) => /Content Security Policy/.test(m.text()) && err.push(m.text()));
  await p.goto(B.url + (o.hash || ""));
  await p.waitForFunction(() => document.body.dataset.v);
  await p.waitForTimeout(300);
  return { cx, p, err, W: (n) => p.waitForTimeout(n) };
}

/* une boucle en GPX, d'environ 8 km autour de Saintes */
export function boucle(n = 200, { nom = "Boucle test", ele = true, R = 0.012, fin = "</trkseg></trk></gpx>", temps = 0 } = {}) {
  let s = `<?xml version="1.0"?><gpx version="1.1" creator="x"><trk><name>${nom}</name><trkseg>`;
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    s += `<trkpt lat="${(45.75 + R * Math.sin(a)).toFixed(6)}" lon="${(-0.63 + R * 1.4 * (1 - Math.cos(a))).toFixed(6)}">${ele ? `<ele>${(20 + 10 * Math.sin(a * 3)).toFixed(1)}</ele>` : ""}${temps ? `<time>${new Date(temps + i * 20000).toISOString()}</time>` : ""}</trkpt>`;
  }
  return s + fin;
}
/* importe un GPX comme le ferait l'interface, et rend la trace */
export async function importer(p, gpx, nom = "trace.gpx") {
  await p.evaluate(() => (($("#toast").hidden = true), (vu = null), mesTraces()));
  const [f] = await Promise.all([p.waitForEvent("filechooser"), p.evaluate(() => $("#igpx").click())]);
  await f.setFiles({ name: nom, mimeType: "application/gpx+xml", buffer: Buffer.from(gpx) });
  await p.waitForFunction(() => ($("#dlg").open && $("#iok")) || !$("#toast").hidden);
  if (!(await p.evaluate(() => $("#toast").hidden))) return p.evaluate(() => ({ refus: $("#toast").textContent }));
  await p.evaluate(() => $("#iok").click());
  await p.waitForFunction(() => vu);
  return p.evaluate(() => ({ nom: vu.nom, L: vu.L, up: vu.up }));
}
export const restaurer = async (p, j) => {
  await p.evaluate(() => (($("#toast").hidden = true), mesTraces()));
  const [f] = await Promise.all([p.waitForEvent("filechooser"), p.evaluate(() => $("#sr").click())]);
  await f.setFiles({
    name: "s.json",
    mimeType: "application/json",
    buffer: Buffer.from(typeof j === "string" ? j : JSON.stringify(j)),
  });
  await p.waitForFunction(() => !$("#toast").hidden);
  return p.evaluate(() => ({ msg: $("#toast").textContent, n: itis.length, s: sorties.length }));
};
export const sauvegarde = (p) => p.evaluate(() => JSON.parse(JSON.stringify({ trace: 1, itis, sorties, reglages: st })));
