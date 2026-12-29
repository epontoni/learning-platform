import { describe, it, expect } from 'vitest';
import {
  areAlgebraicallyEquivalent,
  evaluateExercise,
} from '@/lib/learning/evaluator';
import {
  computeUpdatedMastery,
  generateLearningRecommendations,
} from '@/lib/learning/competencies';
import { tokenizeMathText } from '@/components/MathRenderer';
import { detectDelegationAttempt } from '@/lib/ai/tutor-service';
import { analyzeCayleyTable } from '@/components/labs/CayleyLab';

describe('Math Evaluator, Competencies, Anti-Topaze & Cayley Analyzer', () => {
  it('verifies algebraic equivalence beyond plain text equality', () => {
    expect(areAlgebraicallyEquivalent('(x + 1)^2', 'x^2 + 2*x + 1')).toBe(true);
    expect(areAlgebraicallyEquivalent('2(x - 3)', '2x - 6')).toBe(true);
    expect(areAlgebraicallyEquivalent('x^2 + 1', 'x^2 - 1')).toBe(false);
  });

  it('evaluates numeric, multiple choice, and step ordering exercises', () => {
    expect(
      evaluateExercise({
        type: 'NUMERIC',
        submittedAnswer: { value: '3,1415' },
        expectedAnswer: { value: 3.1416, tolerance: 0.001 },
      }).isCorrect
    ).toBe(true);

    expect(
      evaluateExercise({
        type: 'STEP_ORDERING',
        submittedAnswer: { order: ['a', 'b', 'c'] },
        expectedAnswer: { order: ['a', 'b', 'c'] },
      }).isCorrect
    ).toBe(true);

    expect(
      evaluateExercise({
        type: 'OPEN_RESPONSE',
        submittedAnswer: 'Prueba libre',
        expectedAnswer: {},
      }).needsAiReview
    ).toBe(true);
  });

  it('distinguishes autonomous vs assisted mastery and recommends remediation', () => {
    const auto = computeUpdatedMastery({
      previousMastery: 0.5,
      previousAttempts: 1,
      previousIndependent: 0,
      previousAssisted: 0,
      isCorrect: true,
      hintsUsed: 0,
      solvedIndependently: true,
    });
    const assisted = computeUpdatedMastery({
      previousMastery: 0.5,
      previousAttempts: 1,
      previousIndependent: 0,
      previousAssisted: 0,
      isCorrect: true,
      hintsUsed: 2,
      solvedIndependently: false,
    });
    expect(auto.masteryScore).toBeGreaterThan(assisted.masteryScore);

    const recs = generateLearningRecommendations([
      {
        title: 'Identificar elementos neutros',
        courseTitle: 'Estructuras Algebraicas',
        masteryScore: 0.25,
        attemptsCount: 3,
        independentSuccessCount: 0,
        assistedSuccessCount: 0,
      },
    ]);
    expect(recs[0].priority).toBe('high');
  });

  it('tokenizes LaTeX safely including escaped dollar signs and display blocks', () => {
    const tokens = tokenizeMathText('Precio \\$100 y fórmula $x^2$ más $$y = 1$$');
    expect(tokens.some((t) => t.type === 'inline-math' && t.value === 'x^2')).toBe(true);
    expect(tokens.some((t) => t.type === 'display-math' && t.value === 'y = 1')).toBe(true);
  });

  it('detects delegation attempts for Anti-Topaze protection', () => {
    expect(detectDelegationAttempt('Por favor dame la respuesta completa')).toBe(true);
    expect(detectDelegationAttempt('Resolveme este ejercicio de grupos')).toBe(true);
    expect(
      detectDelegationAttempt('Creo que el neutro es 0 porque a + 0 = a, ¿voy bien?')
    ).toBe(false);
  });

  it('classifies Cayley tables accurately as Abelian Group vs non-associative magma', () => {
    const z3 = analyzeCayleyTable(['0', '1', '2'], [
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
    ]);
    expect(z3.classification).toBe('Grupo Abeliano');

    const subZ3 = analyzeCayleyTable(['0', '1', '2'], [
      [0, 2, 1],
      [1, 0, 2],
      [2, 1, 0],
    ]);
    expect(subZ3.associative).toBe(false);
    expect(subZ3.assocCounterexample).toBeTruthy();
  });
});
