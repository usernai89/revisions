// Les cinq matières de Licence 3 – Semestre 5 et l'emploi du temps hebdomadaire.
import { dayOfWeek, addDays, todayStr } from './dates.js';

export const SUBJECTS = [
  {
    id: 'semio', name: 'Sémiologie médicale et chirurgicale', short: 'Sémiologie',
    color: '#b5527f', soft: '#f6e3ec', day: 1, mode: 'crocs',
    keywords: ['semiologie', 'signe', 'symptome', 'examen clinique', 'interrogatoire', 'inspection', 'palpation',
      'percussion', 'auscultation', 'syndrome', 'douleur', 'dyspnee', 'toux', 'souffle', 'abdomen', 'clinique',
      'chirurgical', 'patient', 'malade', 'fievre', 'oedeme', 'ictere', 'hemorragie', 'thorax', 'pouls'],
  },
  {
    id: 'pharma', name: 'Pharmacologie', short: 'Pharmacologie',
    color: '#7a5bc7', soft: '#ece6f8', day: 2, mode: 'qcm',
    keywords: ['pharmacologie', 'medicament', 'pharmacocinetique', 'pharmacodynamie', 'posologie', 'absorption',
      'biodisponibilite', 'demi-vie', 'metabolisme', 'elimination', 'recepteur', 'agoniste', 'antagoniste',
      'effet indesirable', 'interaction', 'dose', 'principe actif', 'molecule', 'contre-indication', 'prescription', 'clairance'],
  },
  {
    id: 'bota', name: 'Botanique', short: 'Botanique',
    color: '#3f9a78', soft: '#e1f2eb', day: 3, mode: 'qcm',
    keywords: ['botanique', 'plante', 'vegetal', 'feuille', 'fleur', 'racine', 'tige', 'graine', 'fruit', 'famille',
      'genre', 'espece', 'angiosperme', 'gymnosperme', 'chlorophylle', 'photosynthese', 'drogue vegetale',
      'etamine', 'pistil', 'ovaire', 'monocotyledone', 'dicotyledone', 'pollen', 'thalle'],
  },
  {
    id: 'immuno', name: 'Immunobiologie', short: 'Immunobiologie',
    color: '#d07a3c', soft: '#fbebdf', day: 4, mode: 'qcm',
    keywords: ['immunite', 'immunologie', 'immunobiologie', 'anticorps', 'antigene', 'lymphocyte', 'immunoglobuline',
      'cytokine', 'complement', 'macrophage', 'phagocytose', 'cmh', 'hla', 'inflammation', 'vaccin', 'tolerance',
      'hypersensibilite', 'immunitaire', 'thymus', 'interleukine', 'cellule dendritique'],
  },
  {
    id: 'parasito', name: 'Parasitologie–mycologie', short: 'Parasito-mycologie',
    color: '#3d7fb8', soft: '#e0ecf7', day: 5, mode: 'qcm',
    keywords: ['parasite', 'parasitologie', 'mycologie', 'champignon', 'hote', 'cycle', 'plasmodium', 'paludisme',
      'helminthe', 'nematode', 'cestode', 'trematode', 'protozoaire', 'amibe', 'candida', 'levure', 'moisissure',
      'aspergillus', 'dermatophyte', 'vecteur', 'oeuf', 'larve', 'kyste', 'mycose', 'schistosome', 'anophele'],
  },
];

export const subjectById = (id) => SUBJECTS.find((s) => s.id === id);

/** Séance de travail personnel. */
export const SESSION = { start: '20:30', end: '00:00', label: '20h30 – 00h00' };

// Samedi : révisions du lundi au mercredi. Dimanche : jeudi et vendredi + bilan.
export const WEEKEND = {
  6: { subjects: ['semio', 'pharma', 'bota'], label: 'Révisions : sémiologie, pharmacologie, botanique' },
  0: { subjects: ['immuno', 'parasito'], label: 'Révisions : immunobiologie, parasitologie–mycologie et bilan hebdomadaire', bilan: true },
};

/** Programme d'une date : { kind: 'etude'|'revision', subjects:[ids], label, bilan } */
export function dayPlan(dateStr) {
  const dow = dayOfWeek(dateStr);
  if (WEEKEND[dow]) return { date: dateStr, kind: 'revision', ...WEEKEND[dow], bilan: !!WEEKEND[dow].bilan };
  const s = SUBJECTS.find((x) => x.day === dow);
  return { date: dateStr, kind: 'etude', subjects: [s.id], label: s.name, bilan: false };
}

/** Les n prochaines séances (à partir de demain par défaut). */
export function nextSessions(n = 3, from = todayStr()) {
  return Array.from({ length: n }, (_, i) => dayPlan(addDays(from, i + 1)));
}
