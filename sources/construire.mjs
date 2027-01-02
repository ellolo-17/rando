/* Assemble l'appli en un seul fichier : node construire.mjs [dossier de sortie] */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { transform } from "esbuild";

const ici = import.meta.dirname,
  sortie = path.resolve(process.argv[2] || path.join(ici, "essai")),
  lire = (f) => fs.readFileSync(path.join(ici, "src", f), "utf8"),
  leaflet = path.dirname(createRequire(import.meta.url).resolve("leaflet/dist/leaflet.css"));

/* l'ordre compte : tous les fichiers partagent le même espace de noms */
const MODULES = [
  ...["bains", "engine", "recherche", "data", "export", "eau", "plus", "moment", "bois", "carnet", "partage"],
  ...["balises", "survol", "affiche", "socle", "solide", "accueil", "fil", "carte", "coupe", "fiche", "garder"],
  ...["dessin", "envoi", "guidage", "demarrage"],
];
const V = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
const js = `const VERSION_APPLI="${V}";` + MODULES.map((m) => lire(m + ".js")).join("\n");
const reduit = async (code, loader) =>
  (await transform(code, { loader, minify: true, target: ["safari16"], charset: "utf8", legalComments: "none" })).code.trim();

const css = await reduit(
    fs.readFileSync(path.join(leaflet, "leaflet.css"), "utf8").replace(/url\(images\/[^)]+\)/g, "none") +
      "\n" +
      lire("style.css"),
    "css",
  ),
  propre = (c) => c.replaceAll("</script", "<\\/script"),
  scripts = [
    propre(fs.readFileSync(path.join(leaflet, "leaflet.js"), "utf8").replace(/\/\/# sourceMapping.*/, "")),
    propre(await reduit(js, "js")),
  ],
  empreinte = (c) => "'sha256-" + crypto.createHash("sha256").update(c).digest("base64") + "'";

/* seuls nos deux scripts peuvent s'exécuter : un texte piégé ne deviendra jamais du code */
const regles = [
  "default-src 'none'",
  `script-src ${scripts.map(empreinte).join(" ")}`,
  "style-src 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "connect-src 'self' https:",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const page = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${regles}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Trace</title><meta name="theme-color" content="#f6f6f3"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="Trace"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icone-180.png"><link rel="icon" href="icone-180.png">
<style>${css}</style></head><body>
${lire("body.html")
  .replace(/>\s*\n\s*</g, "><")
  .trim()}
<script>${scripts[0]}</script>
<script>${scripts[1]}</script></body></html>`;

fs.mkdirSync(sortie, { recursive: true });
fs.writeFileSync(path.join(sortie, "index.html"), page);
fs.writeFileSync(path.join(sortie, "version.txt"), V);
fs.writeFileSync(path.join(sortie, "sw.js"), lire("sw.js").replace("@@V@@", V));
console.log(`${sortie} : ${Math.round(page.length / 1024)} Ko, version ${V}`);
