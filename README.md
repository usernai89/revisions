# MedStudy de Iss Boly – Licence 3, Semestre 5

Application d’étude médicale **installable sur Android depuis Chrome** (PWA), en français,
qui fonctionne **hors ligne** et garde toutes les données **sur le téléphone**.

**Adresse de l’application :** https://usernai89.github.io/revisions/
(publiée automatiquement à chaque mise à jour de la branche `main`).

- Guide d’installation sur le Samsung Galaxy A52 : [docs/GUIDE-INSTALLATION.md](docs/GUIDE-INSTALLATION.md)
- Fonctionnalités terminées et limites : [docs/FONCTIONNALITES.md](docs/FONCTIONNALITES.md)

## Les matières, sous-matières et l’emploi du temps

| Matière | Sous-matières | Exercices |
|---|---|---|
| Sémiologie médicale et chirurgicale | Cardiovasculaire | CROCS |
| Pharmacologie–Botanique | Pharmacologie, Botanique | QCM |
| Hémato–Immuno–Biochimie | Hématologie, Immunologie, Biochimie | QCM |
| Parasitologie–Mycologie | Parasitologie, Mycologie | QCM |

Tu peux ajouter tes propres sous-matières dans chaque matière.

| Jour | Programme (séance 20h30 – 00h00) |
|---|---|
| Lundi | Sémiologie médicale et chirurgicale |
| Mardi | Pharmacologie (Pharmacologie–Botanique) |
| Mercredi | Botanique (Pharmacologie–Botanique) |
| Jeudi | Hémato–Immuno–Biochimie |
| Vendredi | Parasitologie–Mycologie |
| Samedi | Révisions du lundi au mercredi |
| Dimanche | Révisions du jeudi et du vendredi + bilan hebdomadaire |

## Ce qu’on trouve dans l’appli

- **Ma séance du jour** : le programme de la soirée, étape par étape (révisions de cours, flashcards, CROCS/QCM,
  étude du jour, objectifs), avec une durée estimée.
- **Mes matières** : une bande de papier ECG par matière ; chaque battement est une sous-matière, d’autant plus
  ample qu’elle est maîtrisée. Recherche dans tous les cours.
- **Page matière / sous-matière / cours** : un « moniteur » (Maîtrise, À revoir, Régularité) et un bouton pour réviser.
- Les compteurs (accueil, séance, barre du bas, rappels) viennent tous de la même file de révision (`src/core/queue.js`).

## Pour développer

Il faut Node.js 20 ou plus.

```bash
npm install          # une seule fois
npm run dev          # appli de développement sur http://localhost:5173
npm test             # tests automatiques (lecture PDF/DOCX/PPTX, génération fidèle au cours)
npm run build        # version finale dans dist/
npm run test:e2e     # test de bout en bout dans Chromium (taille Galaxy A52), après npm run build
```

## Organisation du code

| Dossier / fichier | Rôle |
|---|---|
| `src/import/` | Lecture des fichiers : `pdf.js` (page par page, titres repérés par la taille de police), `docx.js` (parties par titre), `pptx.js` (diapositive par diapositive + notes) |
| `src/analyze/analyze.js` | Lisibilité, titre, matière probable, objectifs pédagogiques, notions |
| `src/analyze/structure.js` | Structure du cours : titres et niveaux (I., 1., a)), sous-titres, sujet de chaque ligne, tableaux, page de titre |
| `src/analyze/generate.js` | Flashcards, QCM et CROCS **construits uniquement à partir du texte du cours**, avec page/diapositive, et contrôle qualité final |
| `src/core/regenerate.js` | Mise à jour des exercices des cours déjà importés quand le générateur change (`GENERATOR_VERSION`) |
| `src/ai/` | IA facultative (Claude, clé personnelle) + vérification : toute question dont la citation n’est pas dans le cours est rejetée |
| `src/core/` | Base de données locale (IndexedDB), matières et emploi du temps, répétition espacée, révisions programmées, rappels, sauvegarde |
| `src/sw.js` | Service worker : hors ligne + notifications Android |
| `src/screens/` | Une page par fichier (accueil, matières, cours, import, calendrier, flashcards, QCM, CROCS, objectifs, notifications, réglages) |
| `tests/` | Tests automatiques et fichiers de cours d’exemple |
