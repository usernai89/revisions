// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractDocx } from '../src/import/docx.js';
import { extractPptx } from '../src/import/pptx.js';
import { extractPdf } from '../src/import/pdf.js';
import { generateAll } from '../src/analyze/generate.js';
import { detectTitle, detectSubject, readability } from '../src/analyze/analyze.js';
import { normalize } from '../src/analyze/text.js';

const buf = (name) => new File([readFileSync(join(process.cwd(), 'tests/fixtures', name))], name).arrayBuffer();
const allText = (segments) => normalize(segments.flatMap((s) => s.lines.map((l) => l.text)).join(' '));

/** RÈGLE : chaque réponse / proposition correcte doit se retrouver dans le document. */
function expectFaithful(items, segments) {
  const doc = allText(segments);
  for (const it of items) {
    const texts = it.type === 'flashcard' ? it.back.split('\n').map((l) => l.replace(/^• /, ''))
      : it.type === 'qcm' ? it.options.filter((o) => o.correct && !o.text.includes('…')).map((o) => o.text)
      : it.answerParts.flatMap((p) => p.lines.map((l) => l.replace(/^• /, '')));
    for (const t of texts) expect(doc, `« ${t} » doit venir du cours`).toContain(normalize(t));
    if (it.source?.quote) expect(doc).toContain(normalize(it.source.quote).slice(0, 60));
  }
}

describe('PDF de sémiologie', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { segments } = await extractPdf(await buf('semio-dyspnee.pdf'), () => {}, pdfjs);
  const res = generateAll(segments, 'crocs', 'Sémiologie de la dyspnée');

  it('lit le texte page par page', () => {
    expect(segments.map((s) => s.loc)).toEqual(['Page 1', 'Page 2', 'Page 3']);
    expect(readability(segments).ok).toBe(true);
  });
  it('trouve le titre et la matière', () => {
    expect(detectTitle(segments, 'x.pdf').title).toBe('Sémiologie de la dyspnée');
    expect(detectSubject(segments, 'Sémiologie de la dyspnée').id).toBe('semio');
  });
  it('extrait les objectifs pédagogiques', () => {
    expect(res.objectives.map((o) => o.text)).toEqual([
      'Définir la dyspnée', 'Décrire les signes de lutte respiratoire', 'Citer les causes de dyspnée aiguë',
      'Décrire l\'examen clinique du patient dyspnéique', 'Expliquer la physiopathologie du cancer du pancréas']);
  });
  it('fabrique des CROCS par objectif, sans QCM', () => {
    const crocs = res.items.filter((i) => i.type === 'croc');
    expect(res.items.some((i) => i.type === 'qcm')).toBe(false);
    const lutte = crocs.find((c) => c.prompt === 'Décrivez les signes de lutte respiratoire.');
    expect(lutte.answerParts[0].loc).toBe('Page 2');
    expect(lutte.answerParts.flatMap((p) => p.lines).join(' ')).toContain('tirage intercostal');
    const exam = crocs.find((c) => c.prompt.startsWith('Décrivez l\'examen clinique'));
    expect(exam.answerParts.flatMap((p) => p.lines).join(' ')).toContain('auscultation');
  });
  it('répond à « Définir » par la définition du cours', () => {
    const c = res.items.find((i) => i.prompt === 'Définissez la dyspnée.');
    expect(c.answerParts).toEqual([{ loc: 'Page 2', lines: ['La dyspnée est une sensation de gêne respiratoire ressentie par le patient.'] }]);
  });
  it('signale un objectif non traité au lieu d’inventer', () => {
    const c = res.items.find((i) => i.objective === 'Expliquer la physiopathologie du cancer du pancréas');
    expect(c.noAnswer).toBe(true);
    expect(c.answerParts).toEqual([]);
  });
  it('reste fidèle au cours', () => expectFaithful(res.items, segments));
});

describe('Word de pharmacologie', async () => {
  const { segments } = await extractDocx(await buf('pharmaco-cinetique.docx'));
  const res = generateAll(segments, 'qcm', 'Pharmacocinétique : les grandes étapes');
  it('analyse', () => {
    expect(detectSubject(segments).id).toBe('pharmabota');
    expect(detectSubject(segments).subtopic).toBe('Pharmacologie');
    expect(res.objectives).toHaveLength(3);
    expect(res.items.find((i) => i.front === 'Définissez : La biodisponibilité').back).toContain('fraction de la dose');
    expect(res.items.find((i) => i.front === 'Citez : Les étapes de la pharmacocinétique').back.split('\n')).toHaveLength(4);
  });
  it('fabrique des QCM avec justification et source', () => {
    const qcm = res.items.filter((i) => i.type === 'qcm');
    expect(qcm.length).toBeGreaterThan(5);
    for (const q of qcm) {
      expect(q.options.some((o) => o.correct)).toBe(true);
      expect(q.explanation).toBeTruthy();
      expect(q.source.loc).toMatch(/^Partie « /);
    }
    expect(qcm.some((q) => q.multi)).toBe(true);
  });
  it('reste fidèle au cours', () => expectFaithful(res.items, segments));
});

describe('PowerPoint de parasitologie', async () => {
  const { segments } = await extractPptx(await buf('parasito-paludisme.pptx'));
  const res = generateAll(segments, 'qcm');
  it('analyse', () => {
    expect(segments[0].loc).toBe('Diapositive 1');
    expect(detectTitle(segments, 'x.pptx').title).toBe('Le paludisme');
    expect(detectSubject(segments, 'Le paludisme').id).toBe('parasito');
    expect(detectSubject(segments, 'Le paludisme').subtopic).toBe('Parasitologie');
    expect(res.objectives.map((o) => o.text)).toEqual(['Décrire le cycle du Plasmodium', 'Citer les espèces de Plasmodium']);
    const especes = res.items.find((i) => i.front === 'Citez : Les espèces de Plasmodium');
    expect(especes.source.loc).toBe('Diapositive 4');
  });
  it('reste fidèle au cours', () => expectFaithful(res.items, segments));
});

describe('Word de sémiologie cardiovasculaire', async () => {
  const { segments } = await extractDocx(await buf('semio-cardio.docx'));
  const title = "Sémiologie cardiovasculaire : l'insuffisance cardiaque";
  it('reconnaît la sémiologie et la sous-matière Cardiovasculaire', () => {
    const d = detectSubject(segments, title);
    expect(d.id).toBe('semio');
    expect(d.subtopic).toBe('Cardiovasculaire');
  });
  it('un cours de sémiologie respiratoire n’est pas classé en cardiovasculaire', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const { segments: respi } = await extractPdf(await buf('semio-dyspnee.pdf'), () => {}, pdfjs);
    const d = detectSubject(respi, 'Sémiologie de la dyspnée');
    expect(d.id).toBe('semio');
    expect(d.subtopic).toBeNull();
  });
  it('fabrique des CROCS fidèles au cours', () => {
    const res = generateAll(segments, 'crocs', title);
    const def = res.items.find((i) => i.prompt === "Définissez l'insuffisance cardiaque.");
    expect(def.answerParts[0].lines[0]).toContain('incapacité du cœur');
    expectFaithful(res.items, segments);
  });
});
