// Les matières de Licence 3 – Semestre 5, leurs sous-matières et l'emploi du temps hebdomadaire.
import { dayOfWeek, addDays, todayStr, DAY_NAMES } from './dates.js';

// Mots-clés (sans accents) servant à reconnaître la matière ET la sous-matière d'un cours importé.
const K = {
  semio: ['semiologie', 'signe', 'symptome', 'examen clinique', 'interrogatoire', 'inspection', 'palpation', 'percussion',
    'auscultation', 'syndrome', 'douleur', 'dyspnee', 'toux', 'souffle', 'abdomen', 'clinique', 'chirurgical', 'patient',
    'malade', 'fievre', 'oedeme', 'ictere', 'hemorragie', 'thorax', 'pouls'],
  cardiovasculaire: ['cardiovasculaire', 'cardiaque', 'coeur', 'cardiologie', 'tension arterielle', 'pression arterielle',
    'hypertension arterielle', 'insuffisance cardiaque', 'pericarde', 'pericardite', 'endocardite', 'myocarde', 'myocardite',
    'valvulopathie', 'valvulaire', 'angor', 'angine de poitrine', 'infarctus', 'electrocardiogramme', 'ecg', 'bruits du coeur',
    'choc de pointe', 'galop', 'frottement pericardique', 'turgescence jugulaire', 'reflux hepato-jugulaire', 'claudication',
    'palpitations', 'syncope', 'souffle systolique', 'souffle diastolique', 'aorte', 'aortique', 'mitrale', 'mitral', 'tricuspide',
    'arteriopathie', 'phlebite', 'thrombose veineuse', 'ischemie', 'precordialgie', 'tachycardie', 'bradycardie', 'arythmie'],
  pharmacologie: ['pharmacologie', 'medicament', 'pharmacocinetique', 'pharmacodynamie', 'posologie', 'absorption', 'biodisponibilite',
    'demi-vie', 'elimination', 'recepteur', 'agoniste', 'antagoniste', 'effet indesirable', 'interaction', 'dose', 'principe actif',
    'contre-indication', 'prescription', 'clairance', 'voie d administration', 'antibiotique', 'molecule', 'effets indesirables',
    'indications', 'mecanisme d action', 'injectable', 'antalgique', 'anti-inflammatoire', 'inhibiteur', 'resistance', 'bacterie', 'bactericide'],
  botanique: ['botanique', 'plante', 'vegetal', 'feuille', 'fleur', 'racine', 'tige', 'graine', 'fruit', 'famille', 'genre', 'espece',
    'angiosperme', 'gymnosperme', 'chlorophylle', 'photosynthese', 'drogue vegetale', 'etamine', 'pistil', 'monocotyledone',
    'dicotyledone', 'pollen', 'inflorescence', 'corolle', 'calice'],
  hematologie: ['hematologie', 'hematie', 'globule rouge', 'globule blanc', 'hemoglobine', 'anemie', 'leucocyte', 'plaquette',
    'hemostase', 'coagulation', 'moelle osseuse', 'hemogramme', 'polynucleaire', 'erythrocyte', 'thrombocyte', 'groupe sanguin',
    'hematopoiese', 'reticulocyte', 'fibrinogene', 'leucemie'],
  immunologie: ['immunite', 'immunologie', 'anticorps', 'antigene', 'lymphocyte', 'immunoglobuline', 'cytokine', 'complement',
    'macrophage', 'phagocytose', 'cmh', 'hla', 'vaccin', 'tolerance', 'hypersensibilite', 'immunitaire', 'thymus', 'interleukine',
    'cellule dendritique'],
  biochimie: ['biochimie', 'enzyme', 'proteine', 'glucide', 'lipide', 'acide amine', 'glycolyse', 'cycle de krebs', 'atp', 'glucose',
    'cholesterol', 'vitamine', 'coenzyme', 'substrat', 'metabolisme', 'acide gras', 'nucleotide', 'oxydation', 'glycogene', 'uree'],
  parasitologie: ['parasite', 'parasitologie', 'hote', 'plasmodium', 'paludisme', 'helminthe', 'nematode', 'cestode', 'trematode',
    'protozoaire', 'amibe', 'vecteur', 'oeuf', 'larve', 'kyste', 'schistosome', 'anophele', 'leishmania', 'trypanosome', 'filaire'],
  mycologie: ['mycologie', 'champignon', 'levure', 'moisissure', 'candida', 'aspergillus', 'dermatophyte', 'mycose', 'cryptococcus',
    'spore', 'hyphe', 'filament', 'thalle', 'fongique', 'antifongique', 'teigne', 'candidose'],
};

export const SUBJECTS = [
  {
    id: 'semio', name: 'Sémiologie médicale et chirurgicale', short: 'Sémiologie',
    color: '#b5527f', soft: '#f6e3ec', deep: '#953a64', icon: 'stethoscope', mode: 'crocs', keywords: K.semio,
    subtopics: [{ name: 'Cardiovasculaire', keywords: K.cardiovasculaire }],
  },
  {
    id: 'pharmabota', name: 'Pharmacologie–Botanique', short: 'Pharmaco–Botanique',
    color: '#7a5bc7', soft: '#ece6f8', deep: '#5b44a3', icon: 'pill', mode: 'qcm',
    subtopics: [{ name: 'Pharmacologie', keywords: K.pharmacologie }, { name: 'Botanique', keywords: K.botanique }],
  },
  {
    id: 'hib', name: 'Hémato–Immuno–Biochimie', short: 'Hémato–Immuno–Biochimie',
    color: '#d07a3c', soft: '#fbebdf', deep: '#a9502a', icon: 'drop', mode: 'qcm',
    subtopics: [{ name: 'Hématologie', keywords: K.hematologie }, { name: 'Immunologie', keywords: K.immunologie }, { name: 'Biochimie', keywords: K.biochimie }],
  },
  {
    id: 'parasito', name: 'Parasitologie–Mycologie', short: 'Parasito–Mycologie',
    color: '#3d7fb8', soft: '#e0ecf7', deep: '#2c6390', icon: 'microscope', mode: 'qcm',
    subtopics: [{ name: 'Parasitologie', keywords: K.parasitologie }, { name: 'Mycologie', keywords: K.mycologie }],
  },
];

export const subjectById = (id) => SUBJECTS.find((s) => s.id === id);

/** Séance de travail personnel. */
export const SESSION = { start: '20:30', end: '00:00', label: '20h30 – 00h00' };

/** Emploi du temps : jour (0 = dimanche) → matière (et sous-matière travaillée ce jour-là). */
export const WEEK = {
  1: { subject: 'semio', label: 'Sémiologie médicale et chirurgicale' },
  2: { subject: 'pharmabota', sous: 'Pharmacologie', label: 'Pharmacologie' },
  3: { subject: 'pharmabota', sous: 'Botanique', label: 'Botanique' },
  4: { subject: 'hib', label: 'Hémato–Immuno–Biochimie' },
  5: { subject: 'parasito', label: 'Parasitologie–Mycologie' },
};
// Samedi : révisions du lundi au mercredi. Dimanche : jeudi et vendredi + bilan.
export const WEEKEND = {
  6: { subjects: ['semio', 'pharmabota'], label: 'Révisions : sémiologie, pharmacologie et botanique' },
  0: { subjects: ['hib', 'parasito'], label: 'Révisions : hémato–immuno–biochimie, parasitologie–mycologie et bilan hebdomadaire', bilan: true },
};

/** Jours d'étude d'une matière : « Mardi et mercredi ». */
export function daysLabel(subjectId) {
  const days = Object.entries(WEEK).filter(([, w]) => w.subject === subjectId).map(([d]) => DAY_NAMES[d]);
  return days.length > 1 ? `${days.slice(0, -1).join(', ')} et ${days.at(-1).toLowerCase()}` : days[0] ?? '';
}

/** Programme d'une date : { kind: 'etude'|'revision', subjects:[ids], sous, label, bilan } */
export function dayPlan(dateStr) {
  const dow = dayOfWeek(dateStr);
  if (WEEKEND[dow]) return { date: dateStr, kind: 'revision', sous: null, ...WEEKEND[dow], bilan: !!WEEKEND[dow].bilan };
  const w = WEEK[dow];
  return { date: dateStr, kind: 'etude', subjects: [w.subject], sous: w.sous ?? null, label: w.label, bilan: false };
}

/** Les n prochaines séances (à partir de demain par défaut). */
export function nextSessions(n = 3, from = todayStr()) {
  return Array.from({ length: n }, (_, i) => dayPlan(addDays(from, i + 1)));
}
