export interface CompetencySummaryInput {
  title: string;
  courseTitle: string;
  masteryScore: number; // 0..1
  attemptsCount: number;
  independentSuccessCount: number;
  assistedSuccessCount: number;
}

export interface LearningRecommendation {
  title: string;
  message: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * Computes updated competency mastery distinguishing autonomous mastery
 * (without hints/AI assistance) from assisted success.
 */
export function computeUpdatedMastery(params: {
  previousMastery: number;
  previousAttempts: number;
  previousIndependent: number;
  previousAssisted: number;
  isCorrect: boolean;
  hintsUsed: number;
  solvedIndependently: boolean;
}): {
  masteryScore: number;
  confidence: number;
  attemptsCount: number;
  independentSuccessCount: number;
  assistedSuccessCount: number;
} {
  const attemptsCount = params.previousAttempts + 1;
  const independentSuccessCount =
    params.previousIndependent + (params.isCorrect && params.solvedIndependently ? 1 : 0);
  const assistedSuccessCount =
    params.previousAssisted + (params.isCorrect && !params.solvedIndependently ? 1 : 0);

  let attemptEvidence = 0;
  if (params.isCorrect) {
    if (params.solvedIndependently && params.hintsUsed === 0) {
      attemptEvidence = 1.0;
    } else {
      // Partial mastery weight when hints or AI tutor were used
      attemptEvidence = Math.max(0.45, 0.8 - params.hintsUsed * 0.12);
    }
  } else {
    attemptEvidence = 0.1;
  }

  // Exponential moving average favoring recent demonstrated autonomy
  const alpha = params.previousAttempts === 0 ? 0.65 : 0.35;
  const masteryScore = Math.max(
    0,
    Math.min(1, Number((params.previousMastery * (1 - alpha) + attemptEvidence * alpha).toFixed(4)))
  );
  const confidence = Math.max(0, Math.min(1, Number((1 - Math.exp(-attemptsCount / 3)).toFixed(4))));

  return {
    masteryScore,
    confidence,
    attemptsCount,
    independentSuccessCount,
    assistedSuccessCount,
  };
}

/**
 * Generates actionable didactic recommendations from user competency metrics.
 */
export function generateLearningRecommendations(
  competencies: CompetencySummaryInput[]
): LearningRecommendation[] {
  const recs: LearningRecommendation[] = [];

  for (const c of competencies) {
    if (c.attemptsCount === 0) continue;

    if (c.masteryScore < 0.45) {
      recs.push({
        title: `Reforzar: ${c.title}`,
        message: `El estudiante presenta dificultades en "${c.title}" (${c.courseTitle}). Se recomienda realizar actividades adicionales y revisar los ejemplos/contraejemplos antes de avanzar.`,
        priority: 'high',
      });
    } else if (
      c.assistedSuccessCount > 0 &&
      c.independentSuccessCount === 0 &&
      c.attemptsCount >= 2
    ) {
      recs.push({
        title: `Consolidar autonomía en: ${c.title}`,
        message: `Se lograron resoluciones en "${c.title}" con asistencia o pistas. Se sugiere resolver un ejercicio similar sin ayuda para consolidar el dominio autónomo.`,
        priority: 'medium',
      });
    }
  }

  return recs.sort((a, b) => {
    const rank = { high: 0, medium: 1, low: 2 };
    return rank[a.priority] - rank[b.priority];
  });
}
