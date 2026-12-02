// Démarrage, navigation (adresse après #), barre du haut et du bas.
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/fraunces/latin-600.css';
import './styles.css';
import { icon, toast } from './ui.js';
import { regenerateOutdated } from './core/regenerate.js';
import { getSetting } from './core/db.js';
import { counts } from './core/queue.js';
import { initNotifications, refreshBell } from './notify.js';

import * as accueil from './screens/accueil.js';
import * as matieres from './screens/matieres.js';
import * as matiere from './screens/matiere.js';
import * as cours from './screens/cours.js';
import * as importer from './screens/importer.js';
import * as calendrier from './screens/calendrier.js';
import * as flashcards from './screens/flashcards.js';
import * as qcm from './screens/qcm.js';
import * as crocs from './screens/crocs.js';
import * as objectifs from './screens/objectifs.js';
import * as notifications from './screens/notifications.js';
import * as reglages from './screens/reglages.js';
import * as seance from './screens/seance.js';
import * as question from './screens/question.js';

const TABS = [
  ['accueil', 'home', 'Accueil'], ['matieres', 'book', 'Matières'], ['calendrier', 'calendar', 'Calendrier'],
  ['flashcards', 'cards', 'Flashcards'], ['qcm', 'quiz', 'QCM'], ['crocs', 'croc', 'CROCS'], ['objectifs', 'target', 'Objectifs'],
];

const ROUTES = [
  [/^accueil$/, accueil, 'accueil'],
  [/^seance$/, seance, 'accueil'],
  [/^question\/(\d+)$/, question, null],
  [/^matieres$/, matieres, 'matieres'],
  [/^matiere\/(\w+)$/, matiere, 'matieres'],
  [/^cours\/(\d+)$/, cours, 'matieres'],
  [/^importer$/, importer, 'matieres'],
  [/^calendrier$/, calendrier, 'calendrier'],
  [/^flashcards$/, flashcards, 'flashcards'],
  [/^qcm$/, qcm, 'qcm'],
  [/^crocs$/, crocs, 'crocs'],
  [/^objectifs$/, objectifs, 'objectifs'],
  [/^notifications$/, notifications, null],
  [/^reglages$/, reglages, null],
];

const app = document.getElementById('app');

function renderChrome() {
  document.getElementById('tabbar').innerHTML = TABS.map(([id, ic, label]) => `<a href="#/${id}" data-tab="${id}">${icon(ic)}<span>${label}</span></a>`).join('');
  document.getElementById('addBtn').innerHTML = icon('plus');
  document.getElementById('bell').innerHTML = icon('bell');
  document.getElementById('gear').innerHTML = icon('gear');
}

let current = null;
async function router() {
  const path = (location.hash.replace(/^#\/?/, '') || 'accueil').split('?')[0];
  const route = ROUTES.find(([re]) => re.test(path));
  if (!route) { location.hash = '#/accueil'; return; }
  const [re, screen, tab] = route;
  const params = path.match(re).slice(1).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
  document.querySelectorAll('#tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  current?.leave?.();
  current = screen;
  // Nouveau conteneur à chaque navigation : une action encore en cours sur l'écran
  // précédent ne peut plus rien afficher par-dessus le nouvel écran.
  const view = document.createElement('div');
  view.innerHTML = '<div class="row" style="justify-content:center;padding:40px"><div class="spinner"></div></div>';
  app.replaceChildren(view);
  window.scrollTo(0, 0);
  try {
    await screen.render(view, ...params);
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="error-panel"><b>Une erreur est survenue.</b><p>${String(err.message || err)}</p><a class="btn" href="#/accueil">Retour à l’accueil</a></div>`;
  }
  refreshBell();
  refreshTabBadges();
}

/** Compteurs sur la barre du bas : questions au programme du jour (exactement ce que la séance présente). */
async function refreshTabBadges() {
  try {
    const c = await counts({ mode: 'jour' });
    for (const [tab, type] of [['flashcards', 'flashcard'], ['qcm', 'qcm'], ['crocs', 'croc']]) {
      const a = document.querySelector(`#tabbar a[data-tab="${tab}"]`);
      if (!a) continue;
      a.querySelector('.tab-badge')?.remove();
      const n = c[type];
      if (n) a.insertAdjacentHTML('beforeend', `<span class="tab-badge" aria-label="${n} au programme aujourd’hui">${n > 99 ? '99+' : n}</span>`);
    }
  } catch (e) { console.warn(e); }
}

async function start() {
  const theme = await getSetting('theme', 'auto');
  if (theme !== 'auto') document.documentElement.dataset.theme = theme;
  renderChrome();
  window.addEventListener('hashchange', router);
  // Cours importés avec une ancienne version du générateur : exercices automatiques refaits (progression conservée).
  try {
    const n = await regenerateOutdated();
    if (n) toast(`Exercices automatiques mis à jour pour ${n} cours (générateur plus fiable).`);
  } catch (e) { console.warn('Mise à jour des exercices impossible', e); }
  await router();
  // Demande au navigateur de ne jamais effacer les données (cours, résultats).
  try { await navigator.storage?.persist?.(); } catch { /* ignoré */ }
  initNotifications();
}

start();
