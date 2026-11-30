// Mes matières : une bande de « papier ECG » par matière.
// Chaque battement du tracé = une sous-matière ; plus elle est maîtrisée, plus le battement est ample.
import { SUBJECTS, subjectById, daysLabel } from '../core/subjects.js';
import { itemStats } from '../core/planning.js';
import { db } from '../core/db.js';
import { todayStr, addDays } from '../core/dates.js';
import { icon, esc, pageHeader, ecg, vital, plural } from '../ui.js';

const bySubtopicOrder = (a, b) => (b.builtin ? 1 : 0) - (a.builtin ? 1 : 0) || (a.order ?? 0) - (b.order ?? 0) || a.id - b.id;

/** Battements d'une matière : une par sous-matière (+ « Autres » pour les cours non rangés). */
export function subjectBeats(subject, courses, items, subtopics, withLinks = false) {
  const cs = courses.filter((c) => c.subjectId === subject.id);
  const its = items.filter((i) => i.subjectId === subject.id);
  const subs = subtopics.filter((t) => t.subjectId === subject.id).sort(bySubtopicOrder);
  const valid = new Set(subs.map((t) => t.id));
  const statsFor = (pred) => {
    const ids = new Set(cs.filter(pred).map((c) => c.id));
    return itemStats(its.filter((i) => ids.has(i.courseId) || (!i.courseId && pred({ subtopicId: i.subtopicId }))));
  };
  const beats = subs.map((t) => {
    const st = statsFor((c) => c.subtopicId === t.id);
    return { value: st.percent / 100, label: t.name, title: `${t.name} : ${st.percent} % maîtrisé`, href: withLinks ? `#/matiere/${subject.id}?sous=${t.id}` : undefined };
  });
  const loose = (c) => !valid.has(c.subtopicId);
  if (!subs.length || cs.some(loose) || its.some((i) => !i.courseId && !valid.has(i.subtopicId))) {
    const st = statsFor(loose);
    beats.push({ value: st.percent / 100, label: subs.length ? 'Autres' : '', title: `Sans sous-matière : ${st.percent} % maîtrisé`, href: withLinks && subs.length ? `#/matiere/${subject.id}?sous=aucune` : undefined });
  }
  return { beats, stats: itemStats(its), courses: cs.length, subtopics: subs.length };
}

export async function render(app) {
  const today = todayStr();
  const [courses, items, subtopics, recent] = await Promise.all([
    db.courses.toArray(), db.items.toArray(), db.subtopics.toArray(),
    db.attempts.where('date').between(addDays(today, -6), today, true, true).toArray(),
  ]);
  const all = itemStats(items);
  const daysWorked = new Set(recent.map((a) => a.date)).size;

  app.innerHTML = `${pageHeader('Mes matières', { sub: 'Licence 3 – Semestre 5' })}
  <section class="semester ecg-paper" aria-label="Constantes du semestre">
    <div class="vitals">${vital('Maîtrise', all.percent, '%')}${vital('Cours', courses.length)}${vital('Régularité', daysWorked, '/7 j')}</div>
  </section>
  ${SUBJECTS.map((s) => {
    const { beats, stats, courses: nC, subtopics: nS } = subjectBeats(s, courses, items, subtopics);
    return `<a class="strip" style="--c:${s.deep}" href="#/matiere/${s.id}">
      <div class="strip-head">
        <span class="strip-ico">${icon(s.icon)}</span>
        <span class="grow"><b class="strip-name">${esc(s.name)}</b><small>${esc(daysLabel(s.id))} · ${plural(nC, 'cours', 'cours')}${nS ? ` · ${plural(nS, 'sous-matière')}` : ''}</small></span>
        <span class="reading"><b>${stats.percent}<i>%</i></b><small>maîtrisé</small></span>
      </div>
      <div class="strip-trace ecg-paper">${ecg(beats, { title: `${s.name} : ${stats.percent} % maîtrisé` })}</div>
    </a>`;
  }).join('')}
  <p class="small muted" style="margin:12px 2px">Chaque battement est une sous-matière : plus il est ample, plus elle est maîtrisée (deux réussites espacées). Un battement discret = pas encore travaillé.</p>
  <a class="btn primary block" href="#/importer">${icon('upload')} Importer un cours</a>`;
}
export { SUBJECTS, subjectById };
