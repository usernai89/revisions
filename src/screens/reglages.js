// Réglages : prénom, thème, IA facultative, sauvegarde, stockage.
import { db, getSetting, setSetting } from '../core/db.js';
import { exportAll, importAll } from '../core/backup.js';
import { todayStr } from '../core/dates.js';
import { icon, esc, pageHeader, toast, confirmDialog } from '../ui.js';

export async function render(app) {
  const [prenom, theme, ai] = await Promise.all([getSetting('prenom', 'Iss'), getSetting('theme', 'auto'), getSetting('ai', { enabled: false, apiKey: '', model: '', count: 15 })]);
  let persisted = false; let usage = '';
  try {
    persisted = await navigator.storage?.persisted?.();
    const est = await navigator.storage?.estimate?.();
    if (est) usage = `${(est.usage / 1048576).toFixed(1)} Mo utilisés sur ${(est.quota / 1073741824).toFixed(1)} Go disponibles`;
  } catch { /* ignoré */ }
  const nCourses = await db.courses.count();

  app.innerHTML = `${pageHeader('Réglages', { back: '#/accueil' })}
  <section class="card stack">
    <label class="field"><span>Prénom affiché</span><input type="text" id="prenom" value="${esc(prenom)}"></label>
    <label class="field"><span>Apparence</span><select id="theme"><option value="auto" ${theme === 'auto' ? 'selected' : ''}>Comme le téléphone</option><option value="light" ${theme === 'light' ? 'selected' : ''}>Claire</option><option value="dark" ${theme === 'dark' ? 'selected' : ''}>Sombre</option></select></label>
    <button class="btn primary" id="saveMe">${icon('check')} Enregistrer</button>
  </section>

  <section><div class="sec-head"><h2>Stockage des données</h2></div>
    <div class="card stack small">
      <p>Tes cours, documents originaux, exercices et résultats sont enregistrés <b>sur ton téléphone</b> (rien n’est envoyé sur Internet).</p>
      <p>${persisted ? `${icon('check')} Stockage persistant activé : Chrome ne supprimera pas tes données.` : `${icon('alert')} Stockage persistant non confirmé. Installe l’application sur l’écran d’accueil pour le renforcer, et fais des sauvegardes régulières.`}</p>
      ${usage ? `<p class="muted">${usage} · ${nCourses} cours</p>` : ''}
      <div class="grid2"><button class="btn soft" id="export">${icon('download')} Sauvegarder</button>
      <label class="btn soft">${icon('upload')} Restaurer<input type="file" id="import" accept=".json,application/json" hidden></label></div>
      <p class="muted">La sauvegarde (.json) contient tout, y compris les documents. Garde-la dans Drive ou Fichiers : utile si tu changes de téléphone.</p>
    </div></section>

  <section><div class="sec-head"><h2>Intelligence artificielle (facultative)</h2></div>
    <div class="card stack small">
      <p>Sans IA, MedStudy fonctionne entièrement : les exercices sont fabriqués à partir des définitions, listes et objectifs de tes cours. Avec ta propre clé Claude (Anthropic), tu peux <b>compléter</b> un cours avec davantage de questions.</p>
      <p>Règle appliquée : l’IA ne doit utiliser que le cours. Chaque question doit citer mot pour mot un passage du cours ; sinon elle est rejetée automatiquement.</p>
      <label class="switch"><input type="checkbox" id="aiOn" ${ai.enabled ? 'checked' : ''}><span><b>Activer l’IA</b> (nécessite Internet, facturé par Anthropic)</span></label>
      <label class="field"><span>Clé API Anthropic</span><input type="password" id="aiKey" value="${esc(ai.apiKey)}" placeholder="sk-ant-…" autocomplete="off"></label>
      <label class="field"><span>Modèle</span><input type="text" id="aiModel" value="${esc(ai.model)}" placeholder="claude-opus-5-5 (par défaut)"></label>
      <label class="field"><span>Nombre de questions par génération</span><input type="number" id="aiCount" min="5" max="40" value="${ai.count || 15}"></label>
      <p class="muted">La clé reste sur ce téléphone et n’est jamais incluse dans les sauvegardes. Le texte du cours est envoyé à Anthropic lors de chaque génération.</p>
      <button class="btn primary" id="saveAi">${icon('check')} Enregistrer</button>
    </div></section>

  <section><div class="sec-head"><h2>À propos</h2></div>
    <div class="card small stack"><p><b>MedStudy de Iss Boly</b> – Licence 3, Semestre 5.</p><p class="muted">Application installable (PWA), utilisable hors ligne.</p>
      <button class="btn danger" id="reset">${icon('trash')} Effacer toutes les données</button></div></section>`;

  app.querySelector('#saveMe').addEventListener('click', async () => {
    await setSetting('prenom', app.querySelector('#prenom').value.trim() || 'Iss');
    const t = app.querySelector('#theme').value;
    await setSetting('theme', t);
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    toast('Réglages enregistrés.');
  });
  app.querySelector('#saveAi').addEventListener('click', async () => {
    await setSetting('ai', { enabled: app.querySelector('#aiOn').checked, apiKey: app.querySelector('#aiKey').value.trim(), model: app.querySelector('#aiModel').value.trim(), count: Number(app.querySelector('#aiCount').value) || 15 });
    toast('Réglages de l’IA enregistrés.');
  });
  app.querySelector('#export').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try {
      const blob = await exportAll();
      const name = `medstudy-sauvegarde-${todayStr()}.json`;
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Sauvegarde MedStudy' }).catch(() => download(blob, name));
      else download(blob, name);
      await setSetting('lastBackup', todayStr());
    } catch (err) { toast(`Sauvegarde impossible : ${err.message}`, 'err'); }
    e.currentTarget.disabled = false;
  });
  app.querySelector('#import').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!(await confirmDialog('Restaurer cette sauvegarde ? Toutes les données actuelles seront remplacées.', { ok: 'Restaurer', danger: true }))) return;
    try { await importAll(f); toast('Sauvegarde restaurée.'); location.hash = '#/accueil'; } catch (err) { toast(err.message, 'err'); }
  });
  app.querySelector('#reset').addEventListener('click', async () => {
    if (!(await confirmDialog('Effacer définitivement tous les cours, documents, résultats et objectifs ?', { ok: 'Tout effacer', danger: true }))) return;
    await db.delete();
    location.hash = '#/accueil';
    location.reload();
  });
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
