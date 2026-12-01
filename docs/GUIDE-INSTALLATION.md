# Installer MedStudy sur le Samsung Galaxy A52 (Android 14)

Durée : 2 minutes. Il faut Internet uniquement pour la première installation.

## 1. Ouvrir l’application dans Chrome
1. Ouvre **Google Chrome** (pas « Samsung Internet »).
2. Tape l’adresse : **https://usernai89.github.io/revisions/**
3. La page d’accueil de MedStudy s’affiche (« Bonjour, Iss »).

## 2. L’installer sur l’écran d’accueil
1. Appuie sur le menu **⋮** (en haut à droite de Chrome).
2. Choisis **« Installer l’application »** (ou « Ajouter à l’écran d’accueil » puis **Installer**).
3. Confirme. L’icône **MedStudy** (livre rose avec un tracé cardiaque) apparaît sur l’écran d’accueil.
4. Ouvre désormais MedStudy **depuis cette icône** : elle s’ouvre en plein écran, comme une application ordinaire.

## 3. Autoriser les notifications
1. Dans MedStudy, appuie sur la **cloche** (en haut à droite).
2. Appuie sur **« Autoriser les notifications »** puis sur **Autoriser**.
3. Coche **« Activer les rappels »**, règle les heures (par défaut : 20h15 avant la séance, 23h30 pour le point sur les objectifs), puis **Enregistrer les rappels**.
4. Appuie sur **« Envoyer une notification d’essai »** : une notification doit apparaître.
5. Recommandé sur Samsung : **Paramètres → Applications → Chrome → Batterie → Non restreinte**. Sinon, Android peut mettre Chrome en veille et retarder les rappels.

## 4. Importer un cours
1. Onglet **Matières** (ou bouton **Importer** de l’accueil).
2. **Choisir un fichier sur le téléphone** → Fichiers, Téléchargements, Drive… (PDF, .docx ou .pptx).
3. Vérifie le titre et la matière proposés, puis **Enregistrer le cours**.
4. Quand tu as appris le cours : sur sa page, **« J’ai étudié ce cours aujourd’hui »** pour programmer les révisions (J+1, J+3, J+7, J+14, J+30).

## 4 bis. Les sous-matières
Les sous-matières de ton programme sont déjà créées : Cardiovasculaire (sémiologie) ; Pharmacologie et Botanique ;
Hématologie, Immunologie et Biochimie ; Parasitologie et Mycologie. À l’import, MedStudy propose la sous-matière qui correspond au cours : vérifie-la avant d’enregistrer.
Pour en ajouter d’autres (par exemple en sémiologie) :
1. Onglet **Matières** → touche une matière.
2. En haut, à côté de **Sous-matières**, touche **« + Ajouter »**, écris le nom, puis **Enregistrer**.
3. Pour importer directement dans une sous-matière : touche-la, puis **« Importer un cours dans … »**.
   Tu peux aussi la choisir (ou en créer une nouvelle) au moment de l’import, ou plus tard sur la page du cours (rubrique Gestion).
4. Touche une sous-matière pour ne voir que ses cours, ses flashcards et ses exercices. **Renommer** et **Supprimer** apparaissent quand elle est sélectionnée
   (supprimer une sous-matière ne supprime pas ses cours : ils restent dans la matière).

## 4 ter. Chaque soir : « Ma séance du jour »
Sur l’accueil, touche **« Ma séance du jour »** : tout ce qu’il y a à faire ce soir s’affiche dans l’ordre
(révisions de cours, flashcards, CROCS ou QCM, étude de la matière du jour, objectifs) avec une durée estimée.
Touche **« Continuer »** : à la fin de chaque étape, MedStudy te ramène à ta séance pour la suivante.
Pour retrouver un cours, une notion ou une question : **Matières → barre de recherche** en haut.

## 5. Sauvegarder (conseillé une fois par semaine)
Réglages (roue dentée) → **Sauvegarder** → enregistre le fichier dans Drive ou Fichiers.
En cas de changement de téléphone : installe MedStudy, puis Réglages → **Restaurer**.

## Bon à savoir
- Tout fonctionne **sans Internet** après l’installation (import, lecture des PDF, exercices, résultats), sauf l’IA facultative.
- Les données restent **sur le téléphone**. Ne vide pas les données de Chrome pour ce site : fais d’abord une sauvegarde.
- Mise à jour : automatique, la prochaine fois que tu ouvres l’application avec Internet.

## Problèmes fréquents
| Problème | Solution |
|---|---|
| « Installer l’application » n’apparaît pas | Vérifie que tu es dans Chrome et sur l’adresse en https ; recharge la page une fois. |
| Pas de notification | Cloche → vérifie « Notifications autorisées » ; Paramètres Android → Applications → MedStudy → Notifications : activées ; Batterie de Chrome : « Non restreinte ». |
| « Contenu illisible » à l’import | Le document est scanné (images). Demande la version texte du cours ou exporte-le en PDF depuis Word/PowerPoint. |
| Fichier .doc ou .ppt refusé | Ouvre-le dans Word/PowerPoint (ou Google Docs/Slides) et enregistre-le en .docx / .pptx. |

## Héberger ailleurs (si besoin)
Le dossier `dist/` de l’archive ZIP est l’application prête à publier. Tout hébergement HTTPS de fichiers statiques convient
(GitHub Pages, Netlify, Cloudflare Pages…). Exemple sans compte technique : app.netlify.com/drop → glisser le dossier `dist` → adresse https fournie.
