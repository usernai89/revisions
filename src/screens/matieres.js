// Mes matières : une bande de « papier ECG » par matière.
// Chaque battement du tracé = une sous-matière ; plus elle est maîtrisée, plus le battement est ample.
import { SUBJECTS, subjectById, daysLabel } from '../core/subjects.js';
import { itemStats, activityDays } from '../core/planning.js';
import { db } from '../core/db.js';
import { icon, esc, pageHeader, ecg, vital, plural } from '../ui.js';
import { normalize } from '../analyze/text.js';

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
    beats.push({ value: st.percent / 100, label: subs.length ? 'Autres' : '', title: `Autres cours : ${st.percent} % maîtrisé`, href: withLinks && subs.length ? `#/matiere/${subject.id}?sous=aucune` : undefined });
  }
  return { beats, stats: itemStats(its), courses: cs.length, subtopics: subs.length };
}

export async function render(app) {
  const [courses, items, subtopics, daysWorked] = await Promise.all([
    db.courses.toArray(), db.items.toArray(), db.subtopics.toArray(), activityDays(),
  ]);
  const all = itemStats(items);

  app.innerHTML = `${pageHeader('Mes matières', { sub: 'Licence 3 – Semestre 5' })}
  <label class="search">${icon('search')}<input type="search" id="q" placeholder="Rechercher un cours, une notion, une question…" autocomplete="off" aria-label="Rechercher"></label>
  <div id="results"></div>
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

  const box = app.querySelector('#results');
  let timer;
  app.querySelector('#q').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { box.innerHTML = renderResults(search(e.target.value, { courses, items, subtopics })); }, 120);
  });
}

const TYPE_LABEL = { flashcard: 'Flashcard', qcm: 'QCM', croc: 'CROCS' };

/** Recherche sans tenir compte des accents ni des majuscules ; tous les mots doivent être présents. */
export function search(query, { courses, items, subtopics }) {
  const words = normalize(query).split(' ').filter((w) => w.length >= 2);
  if (!words.length) return null;
  const hit = (text) => { const n = normalize(text); return words.every((w) => n.includes(w)); };
  const subName = (id) => subtopics.find((t) => t.id === id)?.name;
  const where = (c) => [subjectById(c.subjectId)?.short, subName(c.subtopicId)].filter(Boolean).join(' › ');
  const courseHits = [];
  for (const c of courses) {
    let why = null;
    if (hit(`${c.title} ${c.fileName ?? ''}`)) why = '';
    else {
      const o = (c.objectives || []).find((x) => hit(x.text));
      const n = !o && (c.notions || []).find((x) => hit(x.text));
      if (o) why = `Objectif : ${o.text}`;
      else if (n) why = `Notion : ${n.text}`;
    }
    if (why !== null) courseHits.push({ c, why, where: where(c) });
  }
  const subHits = subtopics.filter((t) => hit(t.name)).map((t) => ({ t, subject: subjectById(t.subjectId) }));
  const itemHits = items.filter((i) => !i.disabled && hit(`${i.front || i.prompt || ''} ${i.objective || ''}`)).slice(0, 12)
    .map((i) => ({ i, course: courses.find((c) => c.id === i.courseId) }));
  return { courseHits: courseHits.slice(0, 10), subHits, itemHits };
}

function renderResults(r) {
  if (!r) return '';
  const { courseHits, subHits, itemHits } = r;
  if (!courseHits.length && !subHits.length && !itemHits.length) return '<div class="card soft small" style="margin-bottom:14px">Aucun résultat dans tes cours.</div>';
  const row = (href, title, sub) => `<li><a class="list-item" href="${href}"><span class="grow"><b>${esc(title)}</b>${sub ? `<span class="muted small">${esc(sub)}</span>` : ''}</span>${icon('chevron')}</a></li>`;
  return `<div class="card results" style="margin-bottom:14px">
    ${subHits.length ? `<h3>Sous-matières</h3><ul class="list">${subHits.map(({ t, subject }) => row(`#/matiere/${t.subjectId}?sous=${t.id}`, t.name, subject?.name)).join('')}</ul>` : ''}
    ${courseHits.length ? `<h3>Cours</h3><ul class="list">${courseHits.map(({ c, why, where }) => row(`#/cours/${c.id}`, c.title, [where, why].filter(Boolean).join(' · '))).join('')}</ul>` : ''}
    ${itemHits.length ? `<h3>Questions</h3><ul class="list">${itemHits.map(({ i, course }) => row(course ? `#/cours/${course.id}` : `#/flashcards?matiere=${i.subjectId}&mode=tout`, i.front || i.prompt, `${TYPE_LABEL[i.type]} · ${course ? course.title : 'carte personnelle'}`)).join('')}</ul>` : ''}
  </div>`;
}
export { SUBJECTS, subjectById };
