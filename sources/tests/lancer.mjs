/* node tests/lancer.mjs [dossier de l'appli] [filtre] [--reseau] : lance tous les tests, quatre à la fois */
import path from "node:path";
import { demarrer } from "./outils.mjs";
import { TESTS } from "./tests.mjs";
const arg = process.argv.slice(2).filter((a) => !a.startsWith("--")),
  reseau = process.argv.includes("--reseau"),
  liste = TESTS.filter((t) => (!arg[1] || t.nom.includes(arg[1])) && (reseau || !t.reseau)),
  B = await demarrer(path.resolve(arg[0] || "essai")),
  file = [...liste];
let ko = 0;
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    for (let t; (t = file.shift()); ) {
      const d = Date.now();
      try {
        await t.f(B);
        console.log(`✓ ${t.nom} (${((Date.now() - d) / 1000).toFixed(1)} s)`);
      } catch (e) {
        ko++;
        console.log(
          `✗ ${t.nom}\n    ${String(e.message)
            .split("\n")
            .slice(0, +process.env.LIGNES || 6)
            .join("\n    ")}`,
        );
      }
    }
  }),
);
await B.fin();
console.log(ko ? `${ko} test(s) en échec sur ${liste.length}` : `${liste.length} tests réussis`);
process.exit(ko ? 1 : 0);
