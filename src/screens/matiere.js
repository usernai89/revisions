// Page d'une matière : cours, objectifs, flashcards, exercices, résultats, historique, notions.
import { db, listSubtopics, addSubtopic, renameSubtopic, deleteSubtopic } from '../core/db.js';
import { subjectById, daysLabel } from '../core/subjects.js';
import { itemStats, revisionsOverview } from '../core/planning.js';
import { isMastered, needsReview, statusLabel, isDue } from '../core/srs.js';
import { longDate, todayStr, addDays } from '../core/dates.js';
import { icon, esc, bar, ecg, vital, empty, plural, queryParams, toast, confirmDialog, promptDialog } from '../ui.js';
import { subjectBeats } from './matieres.js';
import { pickItems } from './session.js';

const TABS = [['cours', 'Cours'], ['objectifs', 'Objectifs'], ['flashcards', 'Flashcards'], ['exercices', 'Exercices'],
  ['resultats', 'Résultats'], ['historique', 'Historique'], ['notions', 'Notions']];

export async function render(app, id) {
  const s = subjectById(id);
  if (!s) { location.hash = '#/matieres'; return; }
  const qp = queryParams();
  const tab = qp.onglet || 'cours';
  const sous = qp.sous || ''; // '' = toutes, 'aucune' = sans sous-matière, sinon l'identifiant
  const [allCourses, allItems, allQuizzes, allAttempts, rev, subtopics] = await Promise.all([
    db.courses.where('subjectId').equals(id).reverse().sortBy('createdAt'),
    db.items.where('subjectId').equals(id).toArray(),
    db.quizzes.where('subjectId').equals(id).reverse().sortBy('ts'),
    db.attempts.where('subjectId').equals(id).reverse().sortBy('ts'),
    revisionsOverview(),
    listSubtopics(id),
  ]);
  // Filtre par sous-matière : on garde les cours de la sous-matière choisie et tout ce qui en dépend.
  const inScope = (c) => !sous || (sous === 'aucune' ? !c.subtopicId : c.subtopicId === Number(sous));
  const courses = allCourses.filter(inScope);
  const ids = new Set(courses.map((c) => c.id));
  // Cartes personnelles (sans cours) : rangées directement dans une sous-matière, ou dans aucune.
  const keepItem = (i) => !sous || ids.has(i.courseId) || (!i.courseId && (sous === 'aucune' ? !i.subtopicId : i.subtopicId === Number(sous)));
  const items = allItems.filter(keepItem);
  const itemIds = new Set(items.map((i) => i.id));
  const quizzes = allQuizzes.filter((x) => !sous || (x.courseId ? ids.has(x.courseId) : false));
  const attempts = allAttempts.filter((a) => !sous || ids.has(a.courseId) || itemIds.has(a.itemId));
  const current = subtopics.find((t) => String(t.id) === sous);
  const sousParam = sous && sous !== 'aucune' ? `&sous=${sous}` : '';
  const subName = (sid) => subtopics.find((t) => t.id === sid)?.name;
  const st = itemStats(items);
  const title = (cid) => courses.find((c) => c.id === cid)?.title ?? 'Cours supprimé';
  const exLabel = s.mode === 'crocs' ? 'CROCS' : 'QCM';

  let body = '';
  if (tab === 'cours') {
    const card = (c) => {
      const cst = itemStats(items.filter((i) => i.courseId === c.id));
      return `<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/cours/${c.id}">
        <div class="row between"><b>${esc(c.title)}</b>${statusTag(c, cst)}</div>
        <p class="muted small">${esc(c.fileName)} · ${plural(cst.total, 'exercice')} · importé le ${longDate(localDate(c.createdAt), false)}</p>
        ${bar(cst.percent, s.color)}</a>`;
    };
    if (!courses.length) body = empty(sous ? 'Aucun cours dans cette sous-matière.' : 'Aucun cours dans cette matière.', '');
    else if (sous || !subtopics.length) body = courses.map(card).join('');
    else {
      const groups = [...subtopics.map((t) => [t.name, courses.filter((c) => c.subtopicId === t.id)]), ['Sans sous-matière', courses.filter((c) => !c.subtopicId || !subName(c.subtopicId))]];
      body = groups.filter(([, list]) => list.length).map(([name, list]) => `<div class="objective-title">${esc(name)} · ${list.length}</div>${list.map(card).join('')}`).join('');
    }
  } else if (tab === 'objectifs') {
    const withObj = courses.filter((c) => c.objectives?.length);
    body = withObj.length ? withObj.map((c) => `<div class="card"><b>${esc(c.title)}</b><ol class="small" style="padding-left:20px;margin:8px 0 0">
      ${c.objectives.map((o) => `<li>${esc(o.text)} <span class="src">${esc(o.loc)}</span></li>`).join('')}</ol></div>`).join('')
      : empty('Aucun objectif pédagogique trouvé dans les cours importés.');
  } else if (tab === 'flashcards') {
    const f = itemStats(items.filter((i) => i.type === 'flashcard'));
    body = `<div class="card stack"><div class="stats3"><div class="stat"><b>${f.total}</b><span>cartes</span></div><div class="stat"><b>${f.mastered}</b><span>maîtrisées</span></div><div class="stat"><b>${f.due}</b><span>à revoir</span></div></div>
      <a class="btn primary block" href="#/flashcards?matiere=${id}${sousParam}&mode=revision">${icon('cards')} Réviser les cartes du jour</a>
      <a class="btn soft block" href="#/flashcards?matiere=${id}${sousParam}&mode=tout">Toutes les cartes ${current ? 'de la sous-matière' : 'de la matière'}</a>
      <a class="btn ghost block" href="#/flashcards?matiere=${id}${sousParam}&creer=1">${icon('plus')} Créer une flashcard</a></div>`;
  } else if (tab === 'exercices') {
    const ex = itemStats(items.filter((i) => i.type === (s.mode === 'crocs' ? 'croc' : 'qcm')));
    const href = s.mode === 'crocs' ? `#/crocs?matiere=${id}${sousParam}` : `#/qcm?matiere=${id}${sousParam}${sousParam ? '&mode=tout&n=20' : ''}`;
    body = `<div class="card stack"><p>${s.mode === 'crocs' ? 'En sémiologie, les exercices sont des CROCS (questions-réponses) construits à partir des objectifs de tes cours.' : 'QCM générés à partir de tes cours, avec correction et justification.'}</p>
      <div class="stats3"><div class="stat"><b>${ex.total}</b><span>${exLabel}</span></div><div class="stat"><b>${ex.mastered}</b><span>maîtrisés</span></div><div class="stat"><b>${ex.toReview}</b><span>à revoir</span></div></div>
      <a class="btn primary block" href="${href}">${icon(s.mode === 'crocs' ? 'croc' : 'quiz')} Ouvrir les ${exLabel}</a></div>`;
  } else if (tab === 'resultats') {
    const success = (t) => { const a = attempts.filter((x) => x.type === t); return a.length ? `${Math.round((a.filter((x) => x.grade === 2).length / a.length) * 100)} % de réussite (${a.length} réponses)` : 'pas encore de réponse'; };
    body = `<div class="card stack small"><p><b>Flashcards :</b> ${success('flashcard')}</p><p><b>${exLabel} :</b> ${success(s.mode === 'crocs' ? 'croc' : 'qcm')}</p></div>`;
    if (s.mode === 'qcm') {
      body += quizzes.length ? `<div class="card"><h3>Séries de QCM</h3><ul class="list">${quizzes.map((q) => `
        <li><a class="list-item" href="#/qcm?correction=${q.id}"><span class="grow"><b>${q.correct}/${q.total} · ${q.note20}/20</b>
        <span class="muted small">${longDate(q.date, false)} · ${esc(q.courseId ? title(q.courseId) : 'Toute la matière')}</span></span><span class="tag ${q.percent >= 70 ? 'ok' : q.percent >= 50 ? 'warn' : 'danger'}">${q.percent} %</span>${icon('chevron')}</a></li>`).join('')}</ul></div>`
        : empty('Aucune série de QCM terminée pour l’instant.');
    }
  } else if (tab === 'historique') {
    const byDate = new Map();
    attempts.forEach((a) => { const d = byDate.get(a.date) || { n: 0, ok: 0 }; d.n++; if (a.grade === 2) d.ok++; byDate.set(a.date, d); });
    const done = rev.done.filter((r) => r.subjectId === id);
    body = `<div class="card"><h3>Séances de révision</h3>${byDate.size ? `<ul class="list">${[...byDate].slice(0, 30).map(([d, v]) => `<li class="list-item"><span class="grow"><b>${longDate(d, false)}</b><span class="muted small">${plural(v.n, 'réponse')} · ${v.ok} réussie${v.ok > 1 ? 's' : ''}</span></span></li>`).join('')}</ul>` : '<p class="muted">Pas encore de révision.</p>'}</div>
      <div class="card"><h3>Révisions de cours terminées</h3>${done.length ? `<ul class="list">${done.map((r) => `<li class="list-item"><span class="grow"><b>${esc(title(r.courseId))}</b><span class="muted small">${r.label} · faite le ${longDate(r.doneDate, false)}</span></span>${icon('check')}</li>`).join('')}</ul>` : '<p class="muted">Aucune pour l’instant.</p>'}</div>`;
  } else if (tab === 'notions') {
    const label = (i) => i.front || i.prompt;
    const mastered = items.filter((i) => isMastered(i.srs));
    const review = items.filter((i) => needsReview(i.srs));
    const notions = courses.flatMap((c) => (c.notions || []).map((n) => ({ ...n, course: c.title })));
    body = `<div class="card"><h3>${icon('check')} Maîtrisées (${mastered.length})</h3>${mastered.length ? `<ul class="small">${mastered.slice(0, 60).map((i) => `<li>${esc(label(i))}</li>`).join('')}</ul>` : '<p class="muted small">Aucune pour l’instant : une notion est maîtrisée après deux réussites espacées.</p>'}</div>
      <div class="card"><h3>${icon('refresh')} À revoir (${review.length})</h3>${review.length ? `<ul class="small">${review.slice(0, 60).map((i) => `<li>${esc(label(i))} <span class="tag">${statusLabel(i.srs)}</span></li>`).join('')}</ul>` : '<p class="muted small">Rien à revoir.</p>'}</div>
      <div class="card"><h3>Notions importantes des cours (${notions.length})</h3>${notions.length ? `<ul class="small">${notions.slice(0, 120).map((n) => `<li>${esc(n.text)} <span class="src">${esc(n.loc)}</span></li>`).join('')}</ul>` : '<p class="muted small">Aucune notion repérée.</p>'}</div>`;
  }

  // ---------- En-tête « moniteur » : matière, ou sous-matière choisie ----------
  const inSub = Boolean(sous);
  const subTitle = current ? current.name : sous === 'aucune' ? 'Sans sous-matière' : null;
  const reviewScope = { matiere: id, ...(current ? { sous: String(current.id) } : {}) };
  const scopeQ = `matiere=${id}${current ? `&sous=${current.id}` : ''}`;
  const exType = s.mode === 'crocs' ? 'croc' : 'qcm';
  const canReview = !inSub || current; // pas de séance « sans sous-matière »
  const [dueCards, dueEx] = canReview ? await Promise.all([
    pickItems('flashcard', { ...reviewScope, mode: 'revision' }),
    pickItems(exType, { ...reviewScope, mode: 'revision', limitNew: s.mode === 'crocs' ? 15 : 10 }),
  ]) : [[], []];
  const nCards = items.filter((i) => i.type === 'flashcard').length;
  const startBtn = !canReview ? ''
    : dueCards.length ? `<a class="btn start block" href="#/flashcards?${scopeQ}&mode=revision">${icon('play')} Démarrer la révision · ${plural(dueCards.length, 'carte')}</a>`
    : nCards ? `<a class="btn start block" href="#/flashcards?${scopeQ}&mode=tout">${icon('play')} Tout est à jour · revoir les ${nCards} cartes</a>`
    : `<a class="btn start block" href="#/importer?${scopeQ}">${icon('upload')} Importer un cours pour commencer</a>`;
  const exHref = s.mode === 'crocs' ? `#/crocs?mode=revision${current ? `&sous=${current.id}` : ''}` : `#/qcm?${scopeQ}&mode=revision`;

  // Constantes : maîtrise, questions à revoir aujourd'hui, jours travaillés sur 7.
  const from = addDays(todayStr(), -6);
  const daysWorked = new Set(attempts.filter((a) => a.date >= from).map((a) => a.date)).size;
  const toReview = items.filter((i) => !i.noAnswer && i.srs?.seen > 0 && isDue(i.srs)).length;

  // Tracé : une sous-matière par battement (vue matière), un cours par battement (vue sous-matière).
  let beats; let legend;
  if (!inSub) {
    ({ beats } = subjectBeats(s, allCourses, allItems, subtopics, true));
    legend = subtopics.length ? 'Chaque battement est une sous-matière : plus il est ample, plus elle est maîtrisée. Touche un battement pour l’ouvrir.' : 'Plus le battement est ample, plus la matière est maîtrisée.';
  } else {
    beats = [...courses].reverse().map((c) => {
      const p = itemStats(items.filter((i) => i.courseId === c.id)).percent;
      return { value: p / 100, label: c.title, title: `${c.title} : ${p} % maîtrisé`, href: `#/cours/${c.id}` };
    });
    legend = courses.length ? 'Chaque battement est un cours : plus il est ample, plus il est maîtrisé. Touche un battement pour ouvrir le cours.' : 'Aucun cours ici pour l’instant.';
  }

  const leadRow = (href, name, cs, stt, extraCls = '') => `<a class="lead ${extraCls}" href="${href}">
      <span class="lead-tile ecg-paper">${ecg([{ value: stt.percent / 100 }], { width: 64, height: 40, labels: false, animate: false })}</span>
      <span class="grow"><b>${esc(name)}</b><small>${plural(cs, 'cours', 'cours')} · ${plural(stt.total, 'exercice')}</small></span>
      <span class="lead-pct">${stt.percent}<i>%</i></span>${icon('chevron')}</a>`;
  const subStats = (pred) => {
    const cs = new Set(allCourses.filter(pred).map((c) => c.id));
    return itemStats(allItems.filter((i) => cs.has(i.courseId) || (!i.courseId && pred({ subtopicId: i.subtopicId }))));
  };
  const loose = (c) => !c.subtopicId || !subName(c.subtopicId);
  const noneCount = allCourses.filter(loose).length;

  const head = `
    <header class="page-head"><a class="icon-btn" href="${inSub ? `#/matiere/${id}` : '#/matieres'}" aria-label="Retour">${icon('back')}</a>
      <div class="ph-text"><p class="muted small" style="margin:0">${inSub ? esc(s.name) : 'Mes matières'}</p></div></header>
    <section class="monitor ecg-paper" style="--c:${s.deep}">
      <div class="monitor-top"><span class="strip-ico">${icon(s.icon)}</span>
        <div class="grow"><span class="eyebrow">${inSub ? 'Sous-matière' : `Matière · ${esc(daysLabel(id))}`}</span>
          <h1>${esc(subTitle || s.name)}</h1>
          <p class="small muted" style="margin:2px 0 0">${plural(courses.length, 'cours', 'cours')}${!inSub && subtopics.length ? ` · ${plural(subtopics.length, 'sous-matière')}` : ''}</p></div></div>
      <div class="vitals">${vital('Maîtrise', st.percent, '%')}${vital('À revoir', toReview)}${vital('Régularité', daysWorked, '/7 j')}</div>
      <div class="ecg-wrap">${ecg(beats, { title: `Tracé de progression : ${st.percent} % maîtrisé` })}</div>
      <p class="legend">${legend}</p>
    </section>
    <div style="--c:${s.deep};--c2:${s.color}">${startBtn}</div>
    <div class="grid2" style="margin:10px 0 22px">
      ${canReview ? `<a class="btn soft" href="${exHref}">${icon(s.mode === 'crocs' ? 'croc' : 'quiz')} ${s.mode === 'crocs' ? 'CROCS' : 'QCM'} · ${dueEx.length}</a>` : '<span></span>'}
      <a class="btn soft" href="#/importer?matiere=${id}${current ? `&sous=${current.id}` : ''}">${icon('upload')} Importer${current ? ' ici' : ''}</a>
    </div>
    ${current && !current.builtin ? `<div class="row" style="margin:-12px 0 18px"><button class="btn sm soft" id="renSub">${icon('edit')} Renommer</button><button class="btn sm ghost" id="delSub" style="color:var(--danger)">${icon('trash')} Supprimer</button></div>` : ''}
    ${inSub ? '' : `<section style="--c:${s.deep}"><div class="sec-head"><h2>Sous-matières</h2><button class="btn sm ghost" id="addSub">${icon('plus')} Ajouter</button></div>
      ${subtopics.map((t) => leadRow(`#/matiere/${id}?sous=${t.id}`, t.name, allCourses.filter((c) => c.subtopicId === t.id).length, subStats((c) => c.subtopicId === t.id))).join('')}
      ${subtopics.length && noneCount ? leadRow(`#/matiere/${id}?sous=aucune`, 'Sans sous-matière', noneCount, subStats(loose), 'none') : ''}
      ${!subtopics.length ? '<p class="small muted">Aucune sous-matière : touche « Ajouter » pour en créer.</p>' : ''}
    </section>`}
    <section><div class="sec-head"><h2>${inSub ? 'Contenu' : 'Toute la matière'}</h2></div>`;

  app.innerHTML = `${head}
    <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${k === tab ? 'active' : ''}" data-tab="${k}">${k === 'exercices' ? exLabel : l}</button>`).join('')}</div>
    <div class="stack">${body}</div></section>`;
  const nav = (params) => { location.hash = `#/matiere/${id}?${new URLSearchParams({ onglet: tab, ...(sous ? { sous } : {}), ...params })}`; };
  app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => nav({ onglet: b.dataset.tab })));
  app.querySelector('#addSub')?.addEventListener('click', async () => {
    const name = await promptDialog(`Nouvelle sous-matière (${s.short})`, '');
    if (!name) return;
    try { const nid = await addSubtopic(id, name); toast('Sous-matière créée.'); location.hash = `#/matiere/${id}?onglet=${tab}&sous=${nid}`; } catch (e) { toast(e.message, 'err'); }
  });
  app.querySelector('#renSub')?.addEventListener('click', async () => {
    const name = await promptDialog('Renommer la sous-matière', current.name);
    if (!name) return;
    try { await renameSubtopic(current.id, name); render(app, id); } catch (e) { toast(e.message, 'err'); }
  });
  app.querySelector('#delSub')?.addEventListener('click', async () => {
    if (!(await confirmDialog(`Supprimer la sous-matière « ${current.name} » ? Ses cours restent dans la matière, sans sous-matière.`, { ok: 'Supprimer', danger: true }))) return;
    await deleteSubtopic(current.id);
    toast('Sous-matière supprimée.');
    location.hash = `#/matiere/${id}?onglet=${tab}`;
  });
}

export function statusTag(c, cst) {
  if (!c.readable) return '<span class="tag danger">illisible</span>';
  if (cst.total && cst.percent >= 80) return '<span class="tag ok">maîtrisé</span>';
  if (c.status === 'etudie' || cst.seen) return '<span class="tag warn">en apprentissage</span>';
  return '<span class="tag">non étudié</span>';
}
export function localDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export { todayStr };
