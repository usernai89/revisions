# Fonctionnalités : ce qui est terminé, ce qui demande une configuration

## Terminé et testé
| Fonction | État |
|---|---|
| 4 matières (Sémiologie › Cardiovasculaire ; Pharmacologie–Botanique ; Hémato–Immuno–Biochimie ; Parasitologie–Mycologie) et leurs sous-matières, chacune avec page dédiée (cours, objectifs, flashcards, exercices, résultats, historique, notions maîtrisées / à revoir) | ✅ |
| Matière et sous-matière reconnues automatiquement à l’import (à confirmer) ; sous-matières personnelles en plus (créer, renommer, supprimer) ; cours rangés par sous-matière ; flashcards, QCM et CROCS par sous-matière | ✅ |
| Emploi du temps (lundi → dimanche), matière du jour, prochaines séances, séance 20h30 – 00h00 | ✅ |
| Import **PDF, DOCX, PPTX** depuis le téléphone ; document original conservé (ouvrable / téléchargeable) | ✅ |
| Lecture réelle du contenu ; repérage du titre, de la matière (ou demande si incertaine), des objectifs, des notions | ✅ |
| Flashcards, QCM, CROCS **construits uniquement à partir du cours**, réponses = citations exactes avec page / diapositive / partie | ✅ |
| Générateur fiable : vraies définitions seulement (pas « X est le plus souvent… »), rubriques toujours rattachées à leur sujet (« Ascaridiose : agent pathogène ? »), titres nettoyés (numérotation, majuscules), tableaux exploités, QCM fabriqués seulement de façons sûres (tableaux, listes opposées, définitions), CROCS avec la partie complète du cours | ✅ |
| « Signaler une erreur » pendant les révisions (retirer ou corriger la question), questions retirées rétablissables, correction respectée par les mises à jour | ✅ |
| Exercices des cours déjà importés mis à jour automatiquement quand le générateur s’améliore (progression gardée pour les questions identiques) | ✅ |
| Objectif non traité dans le cours → signalé, aucune réponse inventée ; fichier illisible → échec signalé, aucun exercice | ✅ |
| Sémiologie : CROCS seulement (questions par objectif, réponse masquable, maîtrisée / à revoir) ; pas de QCM | ✅ |
| QCM (4 autres matières) : une ou plusieurs bonnes réponses, correction, justification, score sur 20, historique, refaire | ✅ |
| Flashcards recto/verso, retournement, « je savais / difficile / je ne savais pas », par matière et par cours, création manuelle | ✅ |
| Répétition espacée : les cartes, QCM et CROCS ratés reviennent ; un cours n’est jamais « maîtrisé » à l’import | ✅ |
| Révisions programmées des cours (J+1, J+3, J+7, J+14, J+30), passées / du jour / en retard / à venir | ✅ |
| Objectifs quotidiens cochables, réalisés / non réalisés / %, bilan du jour et de la semaine, report des tâches de la veille | ✅ |
| **Ma séance du jour** : parcours guidé (révisions de cours, flashcards, CROCS/QCM, étude du jour, objectifs), durée estimée, retour automatique après chaque étape | ✅ |
| Compteurs identiques partout (accueil, séance, barre du bas, rappels, pages) : ils annoncent exactement ce que la séance présente | ✅ |
| Programme du jour fidèle à l’emploi du temps : anciennes questions dues de toutes les matières + nouvelles de la matière (et sous-matière) du jour ; le week-end, les matières révisées ce jour-là | ✅ |
| Recherche (cours, sous-matières, notions, objectifs, questions), sans tenir compte des accents | ✅ |
| Identité « tracé » : papier ECG, un battement par sous-matière (ou par cours), constantes Maîtrise / À revoir / Régularité | ✅ |
| Cloche de notifications dans l’appli (matière du jour, séance suivante, cours à réviser, retards, objectifs) | ✅ |
| Notifications Android (après autorisation) aux heures choisies | ✅ (voir limites) |
| Installation PWA (manifest, service worker, icône), fonctionnement hors ligne, stockage persistant | ✅ |
| Sauvegarde / restauration complète (documents compris) | ✅ |

Tests effectués : tests automatiques sur un PDF, un Word et un PowerPoint de cours (fidélité au texte vérifiée),
et parcours complet dans Chromium au format du Galaxy A52 (import des 3 formats, rechargement, flashcards, QCM, CROCS,
objectifs, révisions, notification, mode hors ligne). Le test sur ton propre téléphone reste à faire avec le guide.

## Limites honnêtes
1. **Notifications appli fermée** : une application web sans serveur ne peut pas réveiller le téléphone à une minute précise.
   MedStudy envoie les rappels à l’heure exacte quand elle est ouverte ou récemment utilisée ; appli fermée, Chrome la réveille
   périodiquement (synchronisation en arrière-plan, fréquence décidée par Chrome) et les rappels en attente partent alors, parfois en retard.
   Des rappels à la minute près appli fermée demanderaient un serveur d’envoi (« push »), qui n’est pas installé.
2. **Génération sans IA** : elle repose sur la structure du cours (définitions, « Rubrique : valeur », listes, tableaux, titres, objectifs).
   Un cours rédigé en longs paragraphes donnera moins de questions. C’est voulu : mieux vaut moins de questions que des questions fausses.
   Si une question te paraît incorrecte : bouton **« Signaler une erreur »** (la retirer ou la corriger).
   Un objectif que le cours ne traite pas clairement est signalé « non traité » : tu peux en rédiger la réponse (bouton « Modifier »).
3. **IA facultative** (Réglages) : nécessite Internet et **ta propre clé Claude (Anthropic)**, facturée par Anthropic. Chaque question doit citer
   le cours mot pour mot, sinon elle est rejetée automatiquement. Non testée avec une vraie clé (aucune clé disponible ici).
4. **Documents scannés** (images) : pas de reconnaissance de caractères ; l’import est signalé comme illisible.
5. **Anciens formats .doc / .ppt** : non lus ; il faut les enregistrer en .docx / .pptx.
6. Les données sont sur le téléphone uniquement : pense aux sauvegardes.
