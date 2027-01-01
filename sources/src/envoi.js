/* ---- exports ---- */
const RAC = "Trace vers WorkOutDoors";
/* Le menu Partager d'une page web masque sur iPhone les applis qui ouvrent les fichiers (bug WebKit 261498).
   On ouvre donc le vrai fichier, ou on passe par un raccourci Apple. */
function exporter(f) {
  const n = f.vir.length,
    s = slug(f.nom),
    d = fenetre(
      "Partager",
      `<div class="cd" style="padding:2px 16px"><button class="ch" data-x="wod"><b>Ouvrir dans WorkOutDoors</b><small>${st.wod ? "En un geste, avec votre raccourci" : "Tracé, " + n + " direction" + (n > 1 ? "s" : "") + " et eau potable"}</small></button><button class="ch" data-x="rac"><b>${st.wod ? "Revoir le réglage du raccourci" : "Régler l'envoi en un seul geste"}</b><small>À faire une fois, avec l'appli Raccourcis</small></button></div>
<div class="cd" style="padding:2px 16px"><button class="ch" data-x="lien"><b>Lien vers ${dst(f.g[0], f.g[f.g.length - 1]) < 150 ? "cette boucle" : "ce tracé"}</b><small>S'ouvre dans Trace, sans compte. Le lien montre le lieu de départ.</small></button><button class="ch" data-x="img"><b>Image à partager</b><small>Une affiche avec le tracé et les chiffres</small></button></div><div class="cd" style="padding:2px 16px"><button class="ch" data-x="gpx"><b>Fichier GPX</b><small>Pour Komoot, Strava, Garmin Connect et les autres</small></button><button class="ch" data-x="tcx"><b>Fichier TCX</b><small>Pour les montres Garmin, Coros et Suunto</small></button><button class="ch" data-x="env"><b>Envoyer le fichier GPX</b><small>Message, mail ou AirDrop</small></button></div>`,
    );
  const lien_ = lienDe(f),
    G1 = "application/gpx+xml",
    ouvert = () => {
      const w = fenetre(
        "Dernier geste",
        '<div class="cd pd"><ol style="margin:0"><li>Dans l\'aperçu du fichier, touchez Partager.</li><li>Choisissez WorkOutDoors dans la rangée d\'applis.</li></ol></div><p class="mut" style="margin-bottom:14px">Dans Safari, le fichier est dans les téléchargements, à côté de l\'adresse. Touchez-le pour l\'ouvrir. Si WorkOutDoors manque dans la rangée, touchez « Autre » à la fin.</p><button class="btn o" data-f>Compris</button>',
      );
      return w;
    };
  d.querySelectorAll("[data-x]").forEach((b) =>
    b.addEventListener("click", async () => {
      const k = b.dataset.x;
      if (k === "rac") return raccourci(f);
      if (k === "img") return partagerImage(f);
      if (k === "lien") {
        if (await partagerLien(f, lien_)) d.close();
        return;
      }
      if (k === "wod" && st.wod) {
        try {
          await navigator.clipboard.writeText(versMontre(f));
          location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(RAC) + "&input=clipboard";
          d.close();
        } catch (e) {
          toast("La copie n'a pas abouti. Réessayez.");
        }
        return;
      }
      if (k === "env") {
        const r = await donner(s + ".gpx", versGPX(f), G1, true).catch(() => "rate");
        if (r === "rate") toast("L'envoi n'a pas abouti.");
        else if (r !== "annule") d.close();
        return;
      }
      await donner(
        ...(k === "tcx"
          ? [s + ".tcx", versTCX(f), "application/vnd.garmin.tcx+xml"]
          : k === "wod"
            ? [s + "-montre.gpx", versMontre(f), G1]
            : [s + ".gpx", versGPX(f), G1]),
        false,
      );
      if (k === "wod" && iOS) ouvert();
      else {
        d.close();
        toast("Fichier enregistré dans vos téléchargements.");
      }
    }),
  );
}
function raccourci(f) {
  const d = fenetre(
    "Envoi en un seul geste",
    `<p style="margin-bottom:12px">Créez une fois ce raccourci. Ensuite, Trace ouvre le parcours dans WorkOutDoors toute seule.</p><div class="cd pd"><ol style="margin:0"><li>Ouvrez l'appli <b>Raccourcis</b> et touchez +.</li><li>Nommez-le exactement <b>${RAC}</b>.</li><li>Ajoutez l'action <b>Obtenir le presse-papiers</b>.</li><li>Ajoutez <b>Définir le nom</b> et écrivez <b>trace.gpx</b>. Dans les détails de l'action, activez l'option qui n'ajoute pas d'extension.</li><li>Ajoutez <b>Ouvrir le fichier</b> et choisissez l'appli <b>WorkOutDoors</b>.</li></ol></div><button class="btn" id="rn">Copier le nom</button><button class="btn o" id="ro">C'est fait, essayer</button>${st.wod ? '<button class="btn" id="rx">Ne plus utiliser le raccourci</button>' : ""}`,
  );
  d.querySelector("#rn").onclick = () =>
    navigator.clipboard.writeText(RAC).then(
      () => toast("Nom copié."),
      () => {},
    );
  d.querySelector("#ro").onclick = () => {
    st.wod = true;
    garder();
    exporter(f);
  };
  const x = d.querySelector("#rx");
  if (x)
    x.onclick = () => {
      st.wod = false;
      garder();
      exporter(f);
    };
}
