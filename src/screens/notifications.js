// Cloche : rappels du jour + réglage des notifications Android.
import { buildReminders } from '../core/planning.js';
import { getReminderSettings } from '../core/reminders.js';
import { permission, notifSupported, enableNotifications, saveReminderSettings, testNotification, backgroundStatus, markRemindersSeen } from '../notify.js';
import { icon, esc, pageHeader, toast } from '../ui.js';

export async function render(app) {
  const [list, settings, bg] = await Promise.all([buildReminders(), getReminderSettings(), backgroundStatus()]);
  const perm = permission();
  const installed = matchMedia('(display-mode: standalone)').matches;

  const permBlock = !notifSupported()
    ? `<div class="notice err">${icon('alert')}<span>Ce navigateur ne gère pas les notifications. Utilise Google Chrome et installe l’application.</span></div>`
    : perm === 'granted' ? `<div class="notice ok">${icon('check')}<span>Notifications autorisées sur ce téléphone.</span></div>`
    : perm === 'denied' ? `<div class="notice err">${icon('alert')}<div><b>Notifications bloquées.</b><p class="small">Ouvre Paramètres Android → Applications → MedStudy (ou Chrome) → Notifications, et autorise-les. Puis reviens ici.</p></div></div>`
    : `<button class="btn primary block" id="enable">${icon('bell')} Autoriser les notifications</button>`;

  app.innerHTML = `${pageHeader('Notifications', { sub: 'Rappels du jour' })}
    <div class="card"><ul class="list">${list.map((r) => `<li><a class="list-item" href="${r.href}">${icon(r.level === 'alerte' ? 'alert' : 'bell')}
      <span class="grow"><b>${esc(r.title)}</b><span class="muted small">${esc(r.body)}</span></span>${r.level === 'alerte' ? '<span class="tag danger">à faire</span>' : ''}</a></li>`).join('')}</ul></div>

    <section style="margin-top:20px"><div class="sec-head"><h2>Notifications sur le téléphone</h2></div>
      <div class="card stack">
        ${permBlock}
        <label class="switch"><input type="checkbox" id="on" ${settings.enabled && perm === 'granted' ? 'checked' : ''} ${perm !== 'granted' ? 'disabled' : ''}><span><b>Activer les rappels</b></span></label>
        ${Object.entries(settings.slots).map(([k, s]) => `<div class="row"><label class="switch grow"><input type="checkbox" data-slot="${k}" ${s.on ? 'checked' : ''}><span class="small">${esc(s.label)}</span></label>
          <input type="time" data-time="${k}" value="${s.time}" style="width:110px"></div>`).join('')}
        <button class="btn primary block" id="save">${icon('check')} Enregistrer les rappels</button>
        <button class="btn soft block" id="test" ${perm !== 'granted' ? 'disabled' : ''}>${icon('bell')} Envoyer une notification d’essai</button>
      </div>
      <div class="card soft small stack" style="margin-top:10px">
        <b>Comment arrivent les rappels ?</b>
        <p>• Quand MedStudy est ouverte ou en arrière-plan récent, chaque rappel est envoyé à l’heure choisie.</p>
        <p>• Appli fermée : Chrome réveille MedStudy de temps en temps (« synchronisation en arrière-plan ») et les rappels en attente sont alors envoyés. Chrome décide de la fréquence : un rappel peut arriver avec du retard. État sur ce téléphone : <b>${{ active: 'active', inactive: 'pas encore activée', refusee: 'non autorisée par Chrome', indisponible: 'indisponible' }[bg]}</b>${installed ? '' : ' (installe d’abord l’application sur l’écran d’accueil)'}.</p>
        <p>• À chaque ouverture, les rappels manqués de la journée sont envoyés.</p>
        <p>• Conseil Samsung : Paramètres → Applications → Chrome → Batterie → « Non restreinte », pour que Chrome ne mette pas MedStudy en veille.</p>
      </div>
    </section>`;

  markRemindersSeen(list.map((r) => r.key));

  app.querySelector('#enable')?.addEventListener('click', async () => {
    try {
      const r = await enableNotifications();
      toast(r === 'granted' ? 'Notifications activées.' : 'Autorisation refusée.', r === 'granted' ? '' : 'err');
    } catch (e) { toast(e.message, 'err'); }
    render(app);
  });
  app.querySelector('#save').addEventListener('click', async () => {
    const s = await getReminderSettings();
    s.enabled = app.querySelector('#on').checked;
    app.querySelectorAll('[data-slot]').forEach((cb) => { s.slots[cb.dataset.slot].on = cb.checked; });
    app.querySelectorAll('[data-time]').forEach((t) => { if (t.value) s.slots[t.dataset.time].time = t.value; });
    await saveReminderSettings(s);
    toast('Rappels enregistrés.');
    render(app);
  });
  app.querySelector('#test').addEventListener('click', async () => {
    try { await testNotification(); toast('Notification envoyée.'); } catch (e) { toast(e.message, 'err'); }
  });
}
