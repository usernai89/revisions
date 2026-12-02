// Outils d'affichage partagés.
import { escapeHtml } from './analyze/text.js';
export { escapeHtml };
export const esc = escapeHtml;

// Pictogrammes (tracés simples, cohérents, 24×24).
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  cards: '<rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
  check: '<path d="M4 12.5 9.5 18 20 6.5"/>',
  checkSquare: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7.5 12 3 3 6-6.5"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.4 2.5c-.6.2-.9.7-.9 1.3v.6"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>',
  croc: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 21v-5h-5"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  flip: '<path d="M4 9h13l-3-3M20 15H7l3 3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  stethoscope: '<path d="M5 3v5a4.5 4.5 0 0 0 9 0V3"/><path d="M4 3h2M13 3h2"/><path d="M9.5 12.5V15a5 5 0 0 0 10 0v-2"/><circle cx="19.5" cy="11" r="2"/>',
  pill: '<path d="M10.5 3.5a4.95 4.95 0 0 1 7 7l-7 7a4.95 4.95 0 0 1-7-7z"/><path d="m7 7 7 7"/>',
  drop: '<path d="M12 2.8c3.6 4.3 6.2 7.7 6.2 11.2a6.2 6.2 0 0 1-12.4 0c0-3.5 2.6-6.9 6.2-11.2z"/><path d="M9.3 14.6a2.8 2.8 0 0 0 2.4 2.6"/>',
  microscope: '<path d="M4 21h16M7 17.5h6"/><path d="M15 21a6 6 0 0 0-1.6-11.7"/><path d="M8.2 3.4l3.6 1.3-2.4 6.6-3.6-1.3z"/><path d="M8.4 12.7 9 11"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

export function toast(message, kind = '') {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/** Fenêtre de confirmation (remplace confirm(), en français). */
export function confirmDialog(message, { ok = 'Confirmer', cancel = 'Annuler', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><p>${esc(message)}</p>
      <div class="row end"><button class="btn ghost" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div></div>`;
    wrap.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r;
      if (r !== undefined || e.target === wrap) { wrap.remove(); resolve(r === '1'); }
    });
    document.body.appendChild(wrap);
  });
}

/** Fenêtre de choix : renvoie la clé choisie, ou null. choices = [{ key, label, kind? }] */
export function choiceDialog(message, choices, detail = '') {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><p>${esc(message)}</p>${detail ? `<p class="small muted" style="margin-top:-8px">${esc(detail)}</p>` : ''}
      <div class="stack">${choices.map((c) => `<button class="btn block ${c.kind || 'soft'}" data-k="${esc(c.key)}">${esc(c.label)}</button>`).join('')}
      <button class="btn ghost block" data-k="">Annuler</button></div></div>`;
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (b || e.target === wrap) { wrap.remove(); resolve(b?.dataset.k || null); }
    });
    document.body.appendChild(wrap);
  });
}

/** Fenêtre de saisie (remplace prompt(), en français). Renvoie le texte ou null. */
export function promptDialog(title, value = '', { ok = 'Enregistrer' } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<form class="modal" role="dialog" aria-modal="true"><p>${esc(title)}</p>
      <input type="text" maxlength="80" value="${esc(value)}" style="margin-bottom:14px">
      <div class="row end"><button type="button" class="btn ghost" data-r="0">Annuler</button><button class="btn primary">${esc(ok)}</button></div></form>`;
    const input = wrap.querySelector('input');
    const close = (v) => { wrap.remove(); resolve(v); };
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-r="0"]')) close(null); });
    wrap.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); close(input.value.trim() || null); });
    document.body.appendChild(wrap);
    input.focus();
    input.select();
  });
}

/** Anneau de progression. */
export function ring(percent, size = 56, color = 'var(--primary)') {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, percent)) / 100);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${percent} %">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="6"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" class="ring-txt">${percent}%</text></svg>`;
}

/**
 * Tracé « électrocardiogramme » : un battement (onde P, complexe QRS, onde T) par élément.
 * Plus la valeur est élevée (0 → 1 : part maîtrisée), plus le battement est ample.
 * Un élément pas encore travaillé garde un petit rythme régulier (jamais de ligne plate).
 * beats : [{ value, label?, href?, title? }]
 */
export function ecg(beats, { width = 360, height = 84, labels = true, animate = true, title = '' } = {}) {
  const list = beats.length ? beats : [{ value: 0 }, { value: 0 }, { value: 0 }];
  const n = list.length;
  const showLabels = labels && list.some((b) => b.label);
  const H = height - (showLabels ? 16 : 2);
  const y0 = H * 0.64; // ligne de base
  const top = 4;
  const w = Math.min(width / n, 110); // largeur d'un battement
  const x0 = (width - n * w) / 2; // tracé centré, ligne de base de part et d'autre
  const maxChars = Math.floor(w / 6.4);
  const f = (v) => Math.round(v * 10) / 10;
  let d = `M0 ${f(y0)} L${f(x0)} ${f(y0)}`;
  const extra = [];
  list.forEach((b, i) => {
    const a = Math.max(0, Math.min(1, Number(b.value) || 0));
    const X = (t) => f(x0 + i * w + t * w);
    const R = (y0 - top) * (0.32 + 0.68 * a); // amplitude de l'onde R
    d += ` L${X(0.12)} ${f(y0)} Q${X(0.19)} ${f(y0 - 0.15 * H)} ${X(0.26)} ${f(y0)} L${X(0.31)} ${f(y0)}`
      + ` L${X(0.35)} ${f(y0 + 0.07 * H)} L${X(0.41)} ${f(y0 - R)} L${X(0.47)} ${f(y0 + 0.15 * H)} L${X(0.51)} ${f(y0)}`
      + ` L${X(0.58)} ${f(y0)} Q${X(0.68)} ${f(y0 - (0.2 + 0.1 * a) * H)} ${X(0.78)} ${f(y0)} L${X(1)} ${f(y0)}`;
    if (showLabels && b.label && maxChars >= 4) {
      const t = String(b.label).toUpperCase();
      const lab = t.length > maxChars ? `${t.slice(0, maxChars - 1)}…` : t;
      extra.push(`<text class="lbl" x="${X(0.41)}" y="${height - 3}" text-anchor="middle">${esc(lab)}</text>`);
    }
    if (b.href) {
      extra.push(`<a href="${b.href}" aria-label="${esc(b.title || b.label || '')}"><rect x="${f(x0 + i * w)}" y="0" width="${f(w)}" height="${height}" rx="6" fill="transparent"/></a>`);
    }
  });
  d += ` L${width} ${f(y0)}`;
  return `<svg class="ecg${animate ? ' draw' : ''}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
    <path class="glow" d="${d}"/><path class="trace" d="${d}" pathLength="1"/>${extra.join('')}</svg>`;
}

/** Une « constante » de moniteur : libellé + valeur (+ unité). */
export function vital(label, value, unit = '') {
  return `<div class="vital"><small>${esc(label)}</small><b>${value}${unit ? `<i>${esc(unit)}</i>` : ''}</b></div>`;
}

export function bar(percent, color = 'var(--primary)') {
  return `<div class="bar" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(0, Math.min(100, percent))}%;background:${color}"></span></div>`;
}

export function subjectDot(s) {
  return `<span class="dot" style="background:${s.color}"></span>`;
}
export function subjectChip(s) {
  return `<span class="chip" style="--c:${s.color};--cs:${s.soft}">${esc(s.short)}</span>`;
}

export function pageHeader(title, { back, sub, actions = '' } = {}) {
  return `<header class="page-head">${back ? `<a class="icon-btn" href="${back}" aria-label="Retour">${icon('back')}</a>` : ''}
    <div class="ph-text"><h1>${esc(title)}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${actions}</header>`;
}

export function empty(text, action = '') {
  return `<div class="empty"><p>${text}</p>${action}</div>`;
}

/** Lit les paramètres de l'adresse : #/qcm?matiere=pharma → { matiere: 'pharma' } */
export function queryParams() {
  const q = location.hash.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(q));
}

export function plural(n, word, pluralWord = `${word}s`) {
  return `${n} ${n > 1 ? pluralWord : word}`;
}

/** Mélange (affichage des propositions de QCM). */
export function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function sourceTag(source) {
  if (!source?.loc) return '';
  return `<span class="src">${icon('file')} ${esc(source.loc)}</span>`;
}
