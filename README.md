# Nos repas

Planning de repas et liste de courses partagée, pour deux. Appli web à ajouter à l'écran d'accueil.

- Pas d'étape de construction : les fichiers sont servis tels quels par GitHub Pages.
- Données : Cloud Firestore. Les règles sont dans `firestore.rules.modele` ; le code du foyer ne va que dans la console Firebase.
- À chaque mise en ligne, changer `VERSION` dans `sw.js`, sinon les téléphones gardent l'ancienne version.
- Tests des calculs : `npm test`.
