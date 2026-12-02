// Test de bout en bout : appli construite (dist/) servie localement, Chromium en taille Galaxy A52.
// Lancer : npm run build && npm run test:e2e
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const SHOTS = process.env.SHOTS || 'tests/e2e/captures';
mkdirSync(SHOTS, { recursive: true });
const fx = (n) => resolve('tests/fixtures', n);
const URL = 'http://localhost:4173/';
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✔' : '✘'} ${msg}`); if (!cond) failures++; };

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch({ channel: 'chromium' });
const context = await browser.newContext({
  viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A525F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
});
await context.grantPermissions(['notifications'], { origin: 'http://localhost:4173' });
// Horloge du navigateur fixée à un mardi soir (jour de Pharmacologie) : le test ne dépend pas du jour où il tourne.
await context.clock.setFixedTime(new Date('2026-12-01T21:00:00'));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const go = async (hash) => { await page.goto(URL + hash); await page.waitForTimeout(400); };

try {
  await go('#/accueil');
  ok(await page.locator('h1').first().textContent().then((t) => t.includes('Iss')), 'Accueil : message de bienvenue');
  await shot('01-accueil-vide');

  await go('#/matieres');
  const tiles = await page.locator('.strip .strip-name').allTextContents();
  ok(tiles.length === 4 && tiles.join('|') === 'Sémiologie médicale et chirurgicale|Pharmacologie–Botanique|Hémato–Immuno–Biochimie|Parasitologie–Mycologie', `4 matières : ${tiles.join(' | ')}`);
  const infos = await page.locator('.strip-head .grow small').allTextContents();
  ok(infos.join('|') === 'Lundi · 0 cours · 1 sous-matière|Mardi et mercredi · 0 cours · 2 sous-matières|Jeudi · 0 cours · 3 sous-matières|Vendredi · 0 cours · 2 sous-matières', `Bandes des matières : ${infos.join(' | ')}`);
  ok(await page.locator('.strip .ecg .trace').count() === 4, 'Un tracé par matière');
  await shot('00-matieres');
  const subNames = [];
  for (const id of ['semio', 'pharmabota', 'hib', 'parasito']) {
    await go(`#/matiere/${id}`);
    subNames.push(...(await page.locator('.lead:not(.none) b').allTextContents()));
  }
  ok(subNames.join(', ') === 'Cardiovasculaire, Pharmacologie, Botanique, Hématologie, Immunologie, Biochimie, Parasitologie, Mycologie', `Sous-matières du programme : ${subNames.join(', ')}`);
  await go('#/matiere/hib');
  const beatLabels = await page.locator('.monitor .ecg .lbl').allTextContents();
  ok(beatLabels.join('|') === 'HÉMATOLOGIE|IMMUNOLOGIE|BIOCHIMIE', `Tracé : un battement par sous-matière (${beatLabels.join(', ')})`);
  await shot('00-matiere-hib');

  await go('#/calendrier');
  const edt = await page.locator('section').last().textContent();
  ok(/Lundi\s*Sémiologie/.test(edt) && /Mardi\s*Pharmacologie \(Pharmacologie–Botanique\)/.test(edt) && /Mercredi\s*Botanique/.test(edt) && /Jeudi\s*Hémato–Immuno–Biochimie/.test(edt) && /Vendredi\s*Parasitologie–Mycologie/.test(edt) && /Samedi\s*Révisions : lundi → mercredi/.test(edt) && /Dimanche\s*Révisions : jeudi → vendredi \+ bilan/.test(edt), 'Emploi du temps hebdomadaire conforme');

  // ---- Import des trois formats ----
  for (const [file, subject, kind, subName] of [['semio-dyspnee.pdf', 'semio', 'PDF', ''], ['pharmaco-cinetique.docx', 'pharmabota', 'DOCX', 'Pharmacologie'], ['parasito-paludisme.pptx', 'parasito', 'PPTX', 'Parasitologie'], ['semio-cardio.docx', 'semio', 'DOCX cardio', 'Cardiovasculaire']]) {
    await go('#/importer');
    await page.setInputFiles('#file', fx(file));
    await page.waitForSelector('#save', { timeout: 20000 });
    const sel = await page.locator('#subject').inputValue();
    ok(sel === subject, `Import ${kind} : matière détectée = ${sel}`);
    await page.waitForTimeout(300);
    const subSel = await page.locator('#sub option:checked').textContent();
    ok(subName ? subSel === subName : subSel.startsWith('Aucune'), `Import ${kind} : sous-matière proposée = ${subSel}`);
    if (kind === 'PDF') await shot('02-import-analyse');
    await page.click('#save');
    await page.waitForURL(/#\/cours\/\d+/, { timeout: 10000 });
    await page.waitForSelector('.page-head h1');
    const title = await page.locator('.page-head h1').textContent();
    ok(title.length > 3, `Import ${kind} : cours enregistré « ${title} »`);
    if (kind === 'PDF') await shot('03-cours');
  }

  // Erreur : fichier non pris en charge
  await go('#/importer');
  await page.setInputFiles('#file', { name: 'vieux.doc', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await page.waitForSelector('.notice.err');
  ok((await page.locator('.notice.err').textContent()).includes('.docx'), 'Fichier .doc refusé avec un message clair');
  // Erreur : PDF sans texte
  await page.setInputFiles('#file', { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF') });
  await page.waitForSelector('#save, .notice.err', { timeout: 15000 });
  const scanMsg = await page.locator('#out').textContent();
  ok(/illisible|pas de texte|scann/i.test(scanMsg), 'PDF sans texte : échec signalé, aucun exercice');
  await shot('04-import-illisible');

  // ---- Persistance après rechargement ----
  await page.reload(); await page.waitForTimeout(600);
  const counts = await page.evaluate(async () => {
    const open = indexedDB.open('medstudy');
    const db = await new Promise((r) => { open.onsuccess = () => r(open.result); });
    const count = (t) => new Promise((r) => { const q = db.transaction(t).objectStore(t).count(); q.onsuccess = () => r(q.result); });
    const sizes = await new Promise((r) => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => r(q.result.map((f) => f.blob.size)); });
    return { courses: await count('courses'), files: await count('files'), items: await count('items'), sizes };
  });
  ok(counts.courses === 4 && counts.files === 4 && counts.sizes.every((s) => s > 1000), `Données conservées : ${JSON.stringify(counts)}`);

  // ---- Matière sémiologie : CROCS, pas de QCM ----
  await go('#/crocs');
  const nCrocs = await page.locator('.croc').count();
  ok(nCrocs >= 5, `CROCS affichés : ${nCrocs}`);
  ok(await page.locator('text=Objectif : Décrire les signes de lutte respiratoire').count() === 1, 'CROCS regroupés par objectif');
  ok(await page.locator('.tag', { hasText: 'non traité' }).count() >= 1, 'Objectif absent du cours signalé « non traité »');
  const first = page.locator('.croc').first();
  await first.locator('.reveal').click();
  ok(await first.locator('.answer').isVisible(), 'Réponse CROC affichée');
  await first.locator('[data-g="0"]').click();
  await page.waitForTimeout(300);
  await shot('05-crocs');
  await go('#/qcm?matiere=semio');
  ok((await page.textContent('main')).includes('uniquement avec les CROCS'), 'Pas de QCM en sémiologie');

  // ---- Flashcards ----
  await go('#/flashcards?matiere=pharmabota&mode=tout');
  await page.click('#flip');
  await page.waitForTimeout(500);
  ok(await page.locator('.flash.flipped').count() === 1, 'Flashcard retournée');
  await shot('06-flashcard-verso');
  await page.click('[data-g="0"]');
  await page.click('#flip'); await page.waitForTimeout(450); await page.click('[data-g="2"]');
  await go('#/flashcards?creer=1&matiere=hib');
  await page.fill('#front', 'Question personnelle d’hématologie');
  await page.fill('#back', 'Réponse personnelle');
  await page.click('form button.primary');
  await page.waitForTimeout(300);
  await go('#/flashcards?matiere=hib&mode=tout');
  ok((await page.textContent('.face.front')).includes('Question personnelle'), 'Flashcard manuelle créée et révisable');

  // ---- QCM ----
  await go('#/qcm?matiere=pharmabota&mode=tout&n=5');
  for (let i = 0; i < 5; i++) {
    await page.locator('.opt').first().click();
    await page.click('#validate');
    await page.waitForSelector('#next');
    if (i === 0) {
      ok((await page.textContent('.explain')).includes('cours'), 'Correction justifiée par le cours');
      ok(await page.locator('.explain .src').count() === 1, 'Source (partie du cours) indiquée');
      await shot('07-qcm-correction');
    }
    await page.click('#next');
  }
  await page.waitForSelector('text=Score final');
  ok(/\/ 20/.test(await page.textContent('main')), 'Score final affiché');
  await shot('08-qcm-score');
  await go('#/qcm');
  const nHist = await page.locator('a[href^="#/qcm?correction="]').count(); ok(nHist === 1, `Historique des résultats conservé (${nHist})`);

  // ---- Objectifs ----
  await go('#/objectifs');
  for (const t of ['Apprendre 30 flashcards', 'Répondre à 20 QCM']) { await page.fill('#txt', t); await page.click('#add button.primary'); await page.waitForTimeout(250); }
  await page.locator('[data-id]').first().check();
  await page.waitForTimeout(300);
  ok((await page.textContent('main')).includes('1 réalisé · 1 non réalisé · 50 %'), 'Objectifs : 1/2 réalisé, 50 %');
  await shot('09-objectifs');
  await go('#/objectifs?vue=semaine');
  ok((await page.textContent('main')).includes('1 objectif réalisé sur 2'), 'Bilan de la semaine');

  // ---- Compteurs identiques partout + séance du jour guidée ----
  await go('#/accueil');
  const homeTotal = Number(((await page.locator('.btn.start').textContent()).match(/(\d+) question/) || [0, 0])[1]);
  await go('#/seance');
  const seanceTotal = Number((await page.locator('.monitor .vital b').first().textContent()).trim());
  ok(homeTotal === seanceTotal && homeTotal > 0, `Même nombre de questions sur l’accueil et la séance du jour (${homeTotal} / ${seanceTotal})`);
  ok(await page.locator('.step').count() >= 4, `Séance du jour : ${await page.locator('.step').count()} étapes`);
  await shot('15-seance');
  const badgeOf = async (tab) => {
    const b = page.locator(`#tabbar a[data-tab="${tab}"] .tab-badge`);
    return (await b.count()) ? Number(await b.textContent()) : 0;
  };
  const fcBadge = await badgeOf('flashcards');
  await page.click('a[href="#/flashcards?mode=jour&retour=seance"] >> nth=0');
  await page.waitForSelector('#flip');
  const remaining = Number(((await page.locator('.page-head .muted').textContent()).match(/(\d+) carte/) || [0, 0])[1]);
  ok(remaining === fcBadge, `Compteur Flashcards = séance (${fcBadge} / ${remaining})`);
  for (let k = 0; k < 80 && (await page.locator('#flip').count()); k++) {
    await page.click('#flip'); await page.waitForTimeout(470); await page.click('[data-g="2"]'); await page.waitForTimeout(120);
  }
  await page.waitForSelector('text=Retour à ma séance');
  await page.click('text=Retour à ma séance');
  await page.waitForURL(/#\/seance$/);
  await page.waitForTimeout(400);
  ok(await page.locator('.step.done', { hasText: 'Flashcards du jour' }).count() === 1, 'Étape « Flashcards du jour » terminée, retour à la séance');
  ok(await badgeOf('flashcards') === 0, 'Compteur Flashcards remis à zéro');
  await go('#/qcm');
  const qcmHome = await page.locator('a[href="#/qcm?mode=jour"]').textContent();
  const nSerie = Number((qcmHome.match(/(\d+) question/) || [0, 0])[1]);
  if (nSerie) {
    await page.click('a[href="#/qcm?mode=jour"]');
    await page.waitForSelector('#validate');
    const head = await page.locator('.page-head h1').textContent();
    ok(head.trim() === `Question 1 / ${nSerie}`, `Série du jour annoncée = série présentée (${nSerie} · « ${head.trim()} »)`);
  } else ok(true, 'Pas de QCM au programme aujourd’hui (jour sans QCM)');

  // ---- Recherche ----
  await go('#/matieres');
  await page.fill('#q', 'biodisponibilite');
  await page.waitForTimeout(400);
  const found = await page.locator('#results').textContent();
  ok(found.includes('Pharmacocinétique') && found.includes('Questions'), 'Recherche sans accents : cours et questions trouvés');
  await shot('16-recherche');

  // ---- Signaler / rétablir / corriger une question ----
  await go('#/flashcards?matiere=pharmabota&mode=tout');
  const firstFront = (await page.locator('.face.front .content').textContent()).trim();
  await page.click('#report');
  await page.click('.modal [data-k="retirer"]');
  await page.waitForTimeout(400);
  const nextFront = (await page.locator('.face.front .content').textContent()).trim();
  ok(nextFront !== firstFront, `Signaler : la question retirée quitte la séance (« ${firstFront.slice(0, 40)} »)`);
  const removedCourse = await page.evaluate(async (front) => {
    const r = indexedDB.open('medstudy'); const d = await new Promise((ok) => { r.onsuccess = () => ok(r.result); });
    const items = await new Promise((ok) => { const q = d.transaction('items').objectStore('items').getAll(); q.onsuccess = () => ok(q.result); });
    return items.find((i) => i.front === front && i.disabled)?.courseId;
  }, firstFront);
  ok(Boolean(removedCourse), 'Question marquée « retirée » dans la base');
  await go(`#/cours/${removedCourse}`);
  await page.locator('summary', { hasText: 'Questions retirées' }).click();
  await page.click('[data-restore]');
  await page.waitForTimeout(400);
  ok(await page.locator('summary', { hasText: 'Questions retirées' }).count() === 0, 'Question rétablie depuis la page du cours');
  await page.locator('summary', { hasText: 'Flashcards' }).click();
  await page.locator('a[aria-label="Corriger"]').first().click();
  await page.waitForSelector('#back');
  await page.fill('#back', 'Réponse corrigée par moi');
  await page.click('#f button.primary');
  await page.waitForURL(/#\/cours\/\d+$/);
  await page.waitForTimeout(300);
  await page.locator('summary', { hasText: 'Flashcards' }).click();
  ok(await page.locator('.tag.ok', { hasText: 'corrigée' }).count() === 1, 'Question corrigée (étiquette « corrigée »)');
  await shot('17-cours-corriger');

  // ---- Mise à jour automatique des exercices d'un ancien cours ----
  await page.evaluate(async (courseId) => {
    const r = indexedDB.open('medstudy'); const d = await new Promise((ok) => { r.onsuccess = () => ok(r.result); });
    const tx = d.transaction(['courses', 'items'], 'readwrite');
    const c = await new Promise((ok) => { const q = tx.objectStore('courses').get(courseId); q.onsuccess = () => ok(q.result); });
    c.generator = 1; tx.objectStore('courses').put(c);
    tx.objectStore('items').add({ courseId, subjectId: c.subjectId, type: 'flashcard', origin: 'auto', front: 'Définissez : Le traitement', back: 'Le traitement est le plus souvent probabiliste.', srs: { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '2026-01-01', lastGrade: null, lastReview: null, seen: 0 }, createdAt: 1 });
    await new Promise((ok) => { tx.oncomplete = ok; });
  }, removedCourse);
  await page.reload();
  await page.waitForSelector('.toast', { timeout: 5000 });
  ok((await page.textContent('.toast')).includes('Exercices automatiques mis à jour'), 'Ancien cours : exercices mis à jour au démarrage');
  const stillBad = await page.evaluate(async () => {
    const r = indexedDB.open('medstudy'); const d = await new Promise((ok) => { r.onsuccess = () => ok(r.result); });
    const items = await new Promise((ok) => { const q = d.transaction('items').objectStore('items').getAll(); q.onsuccess = () => ok(q.result); });
    return items.filter((i) => i.front === 'Définissez : Le traitement').length + items.filter((i) => i.back === 'Réponse corrigée par moi').length * 100;
  });
  ok(stillBad === 100, `Fausse question supprimée, correction gardée (${stillBad})`);

  // ---- Révisions programmées ----
  await go('#/matieres'); await page.click('.strip >> nth=1');
  await page.waitForSelector('.monitor');
  ok(/Démarrer la révision · \d+ carte|Tout est à jour/.test(await page.locator('.btn.start').textContent()), `Bouton de révision de la matière : ${(await page.locator('.btn.start').textContent()).trim()}`);
  ok((await page.locator('.monitor .vital small').allTextContents()).join('|') === 'Maîtrise|À revoir|Régularité', 'Moniteur : maîtrise, à revoir, régularité');
  await shot('14-matiere-pharmabota');
  await page.waitForSelector('.card[href^="#/cours/"]');
  await page.click('.card[href^="#/cours/"]');
  await page.click('#studied');
  await page.waitForTimeout(400);
  ok(await page.locator('.list-item .tag', { hasText: 'J+30' }).count() === 1, 'Révisions J+1 → J+30 programmées');
  await go('#/calendrier?liste=avenir');
  ok(await page.locator('.list-item', { hasText: 'J+1' }).count() >= 1, 'Révisions à venir visibles dans le calendrier');
  await shot('10-calendrier');

  // ---- Sous-matières ----
  await go('#/matiere/semio');
  await page.click('#addSub');
  await page.fill('.modal input', 'Pneumologie');
  await page.click('.modal button.primary');
  await page.waitForURL(/sous=\d+/);
  const sousId = page.url().match(/sous=(\d+)/)[1];
  ok((await page.locator('.monitor h1').textContent()).includes('Pneumologie'), 'Sous-matière créée dans la matière');
  await page.click(`a[href^="#/importer?matiere=semio&sous=${sousId}"]`);
  await page.setInputFiles('#file', fx('semio-dyspnee.pdf'));
  await page.waitForSelector('#save', { timeout: 20000 });
  await page.waitForTimeout(300);
  ok(await page.locator('#sub').inputValue() === sousId, 'Import : sous-matière présélectionnée');
  await page.fill('#title', 'Dyspnée (pneumologie)');
  await page.click('#save');
  await page.waitForURL(/#\/cours\/\d+/);
  ok((await page.textContent('.page-head')).includes('Pneumologie'), 'Cours rangé dans la sous-matière');
  await go(`#/matiere/semio?sous=${sousId}`);
  const inSub = await page.locator('.card[href^="#/cours/"] b').allTextContents();
  ok(inSub.length === 1 && inSub[0] === 'Dyspnée (pneumologie)', `Matière filtrée par sous-matière : ${inSub.join(', ')}`);
  await go('#/matiere/semio');
  ok(await page.locator('.objective-title', { hasText: 'Pneumologie' }).count() === 1 && await page.locator('.objective-title', { hasText: 'Autres cours' }).count() === 1, 'Cours regroupés par sous-matière');
  await shot('13-sous-matieres');
  await go(`#/crocs?sous=${sousId}`);
  ok(await page.locator('section.card h2').count() === 1, 'CROCS filtrés par sous-matière');
  await go(`#/flashcards?sous=${sousId}&mode=tout`);
  ok((await page.textContent('.page-head')).includes('Pneumologie'), 'Flashcards d’une sous-matière');
  await go('#/matiere/semio?sous=' + sousId);
  await page.click('#renSub');
  await page.fill('.modal input', 'Pneumo');
  await page.click('.modal button.primary');
  await page.waitForTimeout(400);
  ok((await page.locator('.monitor h1').textContent()).trim() === 'Pneumo', 'Sous-matière renommée');

  // ---- Accueil rempli ----
  await go('#/accueil');
  await shot('11-accueil');
  ok(await page.locator('#bell .badge').count() === 1, 'Cloche avec pastille de notifications');

  // ---- Notifications ----
  await go('#/notifications');
  await page.check('#on');
  await page.click('#save');
  await page.waitForTimeout(500);
  await page.click('#test');
  await page.waitForTimeout(800);
  const notifs = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title));
  ok(notifs.includes('MedStudy de Iss Boly'), `Notification Android envoyée via le service worker (${notifs.join(', ')})`);
  const slotSent = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.active.postMessage({ type: 'check-reminders' });
    await new Promise((r) => setTimeout(r, 800));
    return (await reg.getNotifications()).length;
  });
  ok(slotSent >= 1, 'Le service worker sait envoyer les rappels programmés');
  await shot('12-notifications');

  // ---- Installation + hors ligne ----
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  ok(manifest.name === 'MedStudy de Iss Boly' && manifest.display === 'standalone' && manifest.icons.some((i) => i.sizes === '512x512'), 'Manifest installable');
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service worker actif');
  await context.setOffline(true);
  await page.reload(); await page.waitForTimeout(800);
  await go('#/matiere/pharmabota');
  ok((await page.textContent('main')).includes('Pharmacocinétique'), 'Fonctionne hors ligne (cours visibles sans réseau)');
  await go('#/importer');
  await page.setInputFiles('#file', fx('parasito-paludisme.pptx'));
  await page.waitForSelector('#save', { timeout: 20000 });
  ok(true, 'Import possible hors ligne');
  await go('#/importer');
  await page.setInputFiles('#file', fx('semio-dyspnee.pdf'));
  await page.waitForSelector('#save', { timeout: 20000 });
  ok(true, 'Lecture PDF possible hors ligne');
  await context.setOffline(false);

  ok(errors.length === 0, `Aucune erreur JavaScript${errors.length ? ` : ${errors.join(' / ')}` : ''}`);
} catch (e) {
  console.error(e);
  await shot('erreur');
  failures++;
} finally {
  await browser.close();
  server.kill(); spawn('pkill', ['-f', 'vite preview']);
}
console.log(failures ? `\n${failures} échec(s)` : '\nTous les tests de bout en bout sont passés.');
process.exit(failures ? 1 : 0);
