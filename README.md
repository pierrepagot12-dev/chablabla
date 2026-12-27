# Chablabla

Un outil gratuit pour répéter son texte de théâtre, seul, sur son téléphone.
Il lit les autres rôles, écoute vos répliques et montre à la fin de la scène les mots oubliés, ajoutés ou remplacés.

## Utiliser l'outil

1. Marquez les pages : le nom de votre personnage en **jaune**, celui des autres en **bleu**, les didascalies et le texte coupé en **rouge** (surligné, souligné ou barré ; un cadre rouge pour un grand passage).
2. Photographiez les pages de la scène, ou collez le texte. Validez la liste des personnages, puis relisez. Vous pouvez ajouter une réplique oubliée.
3. Choisissez votre rôle et décrivez vos partenaires (homme ou femme, âge, tempérament).
4. Jouez la scène. « Souffler » montre les mots suivants, « Refaire » reprend la réplique.
5. Relisez le bilan, réécoutez-vous, et téléchargez la prise si vous le souhaitez. Elle est effacée à la suivante.

Tout se passe sur le téléphone : textes, photos et enregistrements ne sont envoyés nulle part.
La première ouverture télécharge environ 84 Mo pour l'écoute.

## Faire marcher le site

Il n'y a rien à compiler ni de serveur à programmer : ce sont des fichiers à servir tels quels, en **https** (le micro l'exige).
Pour essayer sur un ordinateur, depuis ce dossier : `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

| Fichier | Rôle |
| --- | --- |
| `index.html`, `style.css` | la page et son apparence |
| `app.js` | les écrans, la scène, les voix, le micro, le bilan |
| `texte.js` | la comparaison mot à mot, la recherche des personnages et le découpage en répliques |
| `photo.js`, `photo/` | la lecture des photos de pages et des marques de couleur |
| `reco/` | l'écoute (moteur et modèle français, coupés en parts de 4 Mio) |
| `son/` | la fabrication des fichiers MP3 |
| `sw.js`, `manifest.webmanifest`, `icones/` | l'installation sur l'écran d'accueil |

Après un changement, augmentez le numéro de `CACHE` dans `sw.js`.

## Logiciels utilisés

Voir [LICENCES.md](LICENCES.md).
