import { GoogleGenAI } from '@google/genai';
import type { Prisma, TutorMode } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getEffectiveSubscriptionWhere } from '@/lib/payments/access';
import { retrieveRelevantChunks, type RetrievedCitation } from './rag';

export type ApiTutorMode =
  | 'socratic'
  | 'theoretic'
  | 'explanation'
  | 'proof'
  | 'practice'
  | 'diagnostic'
  | 'eval';

const DELEGATION_PATTERNS = [
  /\bdame la respuesta\b/i,
  /\bdame la soluci[oó]n\b/i,
  /\bresolv[eé](me|lo|la)?\b/i,
  /\bhac[eé](me|lo|la) (vos|t[uú]|el ejercicio|la demostraci[oó]n|la prueba)\b/i,
  /\bdecime (la respuesta|el resultado|cu[aá]l es la opci[oó]n)\b/i,
  /\bpasame la demostraci[oó]n completa\b/i,
  /\bjust give me the answer\b/i,
  /\bsolve (this|it) for me\b/i,
];

export function detectDelegationAttempt(message: string): boolean {
  return DELEGATION_PATTERNS.some((re) => re.test(message));
}

export function normalizeTutorMode(mode?: string): TutorMode {
  switch ((mode || '').toLowerCase()) {
    case 'theoretic':
    case 'explanation':
      return 'EXPLANATION';
    case 'proof':
      return 'PROOF';
    case 'practice':
      return 'PRACTICE';
    case 'diagnostic':
      return 'DIAGNOSTIC';
    default:
      return 'SOCRATIC';
  }
}

export function buildPedagogicalSystemInstruction(params: {
  mode: ApiTutorMode;
  lessonContext: string;
  citations: RetrievedCitation[];
  competencySummary: string;
  recentErrors: string;
  assistanceLevel: number;
  delegationDetected: boolean;
  promptObjective?: string;
}): string {
  const citationsBlock =
    params.citations.length > 0
      ? params.citations
          .map((c, idx) => `[Fuente ${idx + 1}: ${c.sourceLabel}]\n${c.snippet}`)
          .join('\n\n')
      : 'Sin fragmentos adicionales indexados.';

  const antiTopazeRule = params.delegationDetected
    ? `\nALERTA ANTI-TOPAZE: El estudiante está intentando delegar la resolución completa. NO entregues el resultado ni la demostración completa. Validá su intención de avanzar, ofrecé una pista mínima de nivel 1 y pedile explícitamente que escriba el primer paso o qué definición/teorema cree aplicable.`
    : `\nPROTECCIÓN ANTI-TOPAZE (Nivel de asistencia configurado: ${params.assistanceLevel}/3): Graduá tus pistas de forma progresiva. No resuelvas automáticamente ejercicios ni demostraciones ante la primera dificultad; exigí razonamiento autónomo antes de revelar pasos intermedios.`;

  if (params.mode === 'eval') {
    return `Eres un evaluador matemático universitario sumamente riguroso. Evalúa la respuesta o demostración del estudiante priorizando la VALIDEZ LÓGICA por sobre la coincidencia textual con una solución modelo.

Contexto de la lección:
---
${params.lessonContext.slice(0, 6000)}
---

Desafío planteado:
"${params.promptObjective || ''}"

Reglas estrictas:
1. Verifica equivalencia matemática real, orden de cuantificadores (∀, ∃), hipótesis, clausura y pasos de inferencia.
2. Invalida argumentos circulares, confusiones entre enunciado abierto y proposición, o saltos lógicos no justificados.
3. Responde EXCLUSIVAMENTE un objeto JSON válido (sin markdown extra):
{
  "passed": boolean,
  "feedback": "Explicación rigurosa señalando aciertos y fallos lógicos concretos."
}`;
  }

  const baseGrounding = `
REGLA DE VERACIDAD BIBLIOGRÁFICA:
- Cita únicamente fuentes presentes en el material oficial o los fragmentos recuperados a continuación.
- NUNCA inventes referencias bibliográficas, autores ni teoremas inexistentes.

PERFIL DEL ESTUDIANTE:
${params.competencySummary || 'Sin datos previos de competencias.'}
${params.recentErrors ? `Errores recientes detectados: ${params.recentErrors}` : ''}

MATERIAL DE LA LECCIÓN ACTUAL:
---
${params.lessonContext.slice(0, 5000)}
---

BASE DE CONOCIMIENTO (RAG):
---
${citationsBlock}
---
${antiTopazeRule}`;

  switch (params.mode) {
    case 'theoretic':
      return `Eres un asistente teórico de matemáticas universitarias. Responde dudas teóricas usando EXCLUSIVAMENTE el material oficial de la lección y los fragmentos RAG provistos. Si algo escapa al alcance del material actual, indicalo con precisión sin inventar contenido.${baseGrounding}`;
    case 'explanation':
      return `Eres un profesor universitario de matemática. En MODO EXPLICACIÓN: aclara conceptos con rigor, ofrece ejemplos y contraejemplos ilustrativos, y relaciona la idea con las definiciones y teoremas citados en las fuentes.${baseGrounding}`;
    case 'proof':
      return `Eres un mentor de demostraciones matemáticas. En MODO DEMOSTRACIÓN: ayuda a estructurar pruebas paso a paso, exige justificar cada implicación lógica y señala saltos lógicos o hipótesis omitidas. Prioriza la validez lógica sobre memorizar una prueba modelo.${baseGrounding}`;
    case 'practice':
      return `Eres un entrenador de ejercicios matemáticos. En MODO EJERCITACIÓN: propón problemas graduados según el dominio del estudiante, analiza sus respuestas y ofrece retroalimentación constructiva sin revelar la solución completa de entrada.${baseGrounding}`;
    case 'diagnostic':
      return `Eres un especialista en didáctica de la matemática. En MODO DIAGNÓSTICO: realiza preguntas breves para detectar errores conceptuales ocultos (por ejemplo, confundir clausura, orden de cuantificadores o unicidad) y recomienda exactamente qué bloque o práctica reforzar.${baseGrounding}`;
    default:
      return `Eres un tutor socrático riguroso de matemática universitaria. En MODO SOCRÁTICO:
1. NUNCA entregues la respuesta final ni la solución completa de un ejercicio.
2. Formulá preguntas estratégicas que guíen el razonamiento lógico del estudiante.
3. Si detectás un error, ayudá al estudiante a descubrirlo mediante un contraejemplo o una pregunta de verificación.${baseGrounding}`;
  }
}

export async function getUserDailyTokenUsage(userId: string): Promise<number> {
  if (!isDatabaseConfigured()) return 0;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const agg = await prisma.tutorMessage.aggregate({
    where: {
      conversation: { userId },
      createdAt: { gte: startOfDay },
    },
    _sum: {
      inputTokens: true,
      outputTokens: true,
    },
  });

  return (agg._sum.inputTokens ?? 0) + (agg._sum.outputTokens ?? 0);
}

export async function runTutorInteraction(params: {
  userId?: string | null;
  conversationId?: string | null;
  courseSlug?: string;
  unitSlug?: string;
  lessonSlug?: string;
  exerciseId?: string | null;
  mode: ApiTutorMode;
  message: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  fallbackContext?: string;
  promptObjective?: string;
}): Promise<{
  reply: string;
  conversationId: string | null;
  citations: RetrievedCitation[];
  delegationDetected: boolean;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  pedagogicalLogId: string | null;
  quotaExceeded?: boolean;
}> {
  const apiKey = process.env.GEMINI_API_KEY || '';
  const delegationDetected = params.mode !== 'eval' && detectDelegationAttempt(params.message);

  // Load tutor config from DB if available
  let configModel = process.env.AI_MODEL || 'gemini-3.5-flash-lite';
  let assistanceLevel = 2;
  let dailyLimit = 40000;
  if (isDatabaseConfigured()) {
    try {
      const cfg = await prisma.tutorConfig.findUnique({ where: { id: 'default' } });
      if (cfg) {
        configModel = cfg.model || configModel;
        assistanceLevel = cfg.assistanceLevel;
        dailyLimit = cfg.defaultDailyTokenLimit;
      }
    } catch {
      // ignore if table isn't migrated yet
    }
  }

  // Enforce commercial daily token quota for authenticated users
  if (params.userId && isDatabaseConfigured()) {
    try {
      const activeSub = await prisma.subscription.findFirst({
        where: getEffectiveSubscriptionWhere(params.userId),
        orderBy: { currentPeriodEnd: 'desc' },
        include: { plan: { select: { dailyAiTokenLimit: true } } },
      });
      if (activeSub?.plan?.dailyAiTokenLimit) {
        dailyLimit = activeSub.plan.dailyAiTokenLimit;
      }
      const usedToday = await getUserDailyTokenUsage(params.userId);
      if (usedToday >= dailyLimit) {
        return {
          reply:
            'Alcanzaste tu cuota diaria de uso del Tutor IA según tu plan actual. Podés continuar repasando los contenidos o ampliar tu plan desde /planes.',
          conversationId: params.conversationId ?? null,
          citations: [],
          delegationDetected,
          modelUsed: configModel,
          inputTokens: 0,
          outputTokens: 0,
          pedagogicalLogId: null,
          quotaExceeded: true,
        };
      }
    } catch {
      // proceed if DB is unseeded
    }
  }

  // Always prefer authoritative server-side lesson content over client-supplied context
  let lessonContext = params.fallbackContext || '';
  let courseDbId: string | null = null;
  let unitDbId: string | null = null;
  let lessonDbId: string | null = null;
  let competencySummary = '';
  let recentErrors = '';

  if (isDatabaseConfigured() && params.courseSlug && params.unitSlug && params.lessonSlug) {
    try {
      const dbLesson = await prisma.lesson.findFirst({
        where: {
          slug: params.lessonSlug,
          unit: {
            slug: params.unitSlug,
            course: { slug: params.courseSlug },
          },
        },
        include: { unit: { include: { course: true } } },
      });
      if (dbLesson) {
        lessonContext = dbLesson.rawContent;
        courseDbId = dbLesson.unit.courseId;
        unitDbId = dbLesson.unitId;
        lessonDbId = dbLesson.id;
      }

      if (params.userId && courseDbId) {
        const userComps = await prisma.userCompetency.findMany({
          where: { userId: params.userId, competency: { courseId: courseDbId } },
          include: { competency: { select: { title: true } } },
        });
        if (userComps.length > 0) {
          competencySummary = userComps
            .map((uc) => `- ${uc.competency.title}: dominio ${Math.round(uc.masteryScore * 100)}%`)
            .join('\n');
        }

        const failedAttempts = await prisma.exerciseAttempt.findMany({
          where: {
            userId: params.userId,
            isCorrect: false,
            exercise: { courseId: courseDbId },
          },
          orderBy: { createdAt: 'desc' },
          take: 3,
          select: { identifiedErrors: true },
        });
        if (failedAttempts.length > 0) {
          recentErrors = failedAttempts
            .flatMap((a) => (Array.isArray(a.identifiedErrors) ? (a.identifiedErrors as string[]) : []))
            .join(', ');
        }
      }
    } catch {
      // continue with available context
    }
  }

  // Hybrid RAG retrieval
  const citations =
    params.mode === 'eval'
      ? []
      : await retrieveRelevantChunks({
          query: params.message,
          courseSlug: params.courseSlug,
          lessonSlug: params.lessonSlug,
          limit: 4,
        });

  if (!apiKey) {
    const missingKeyReply =
      params.mode === 'eval'
        ? JSON.stringify({
            passed: false,
            feedback:
              'GEMINI_API_KEY no está configurada en el servidor. Agregá tu clave en .env.local para habilitar la evaluación semántica por IA.',
          })
        : 'La clave GEMINI_API_KEY no está configurada en el servidor. Agregá tu API Key en las variables de entorno para activar el Tutor Socrático.';
    return {
      reply: missingKeyReply,
      conversationId: params.conversationId ?? null,
      citations,
      delegationDetected,
      modelUsed: configModel,
      inputTokens: 0,
      outputTokens: 0,
      pedagogicalLogId: null,
    };
  }

  const systemInstruction = buildPedagogicalSystemInstruction({
    mode: params.mode,
    lessonContext,
    citations,
    competencySummary,
    recentErrors,
    assistanceLevel,
    delegationDetected,
    promptObjective: params.promptObjective,
  });

  const ai = new GoogleGenAI({ apiKey });
  const contents = [
    ...(params.history || []).slice(-12).map((h) => ({
      role: h.role,
      parts: [{ text: h.text }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message }],
    },
  ];

  const response = await ai.models.generateContent({
    model: configModel,
    contents,
    config: {
      systemInstruction,
      responseMimeType: params.mode === 'eval' ? 'application/json' : 'text/plain',
      temperature: params.mode === 'eval' ? 0.1 : 0.65,
    },
  });

  const reply = response.text || '';
  const inputTokens = response.usageMetadata?.promptTokenCount ?? Math.ceil(params.message.length / 4);
  const outputTokens = response.usageMetadata?.candidatesTokenCount ?? Math.ceil(reply.length / 4);

  // Persist conversation & pedagogical research telemetry when authenticated
  let activeConversationId: string | null = params.conversationId ?? null;
  let pedagogicalLogId: string | null = null;

  if (params.userId && params.mode !== 'eval' && isDatabaseConfigured()) {
    try {
      const dbMode = normalizeTutorMode(params.mode);
      if (activeConversationId) {
        const owned = await prisma.tutorConversation.findFirst({
          where: { id: activeConversationId, userId: params.userId, deletedAt: null },
          select: { id: true },
        });
        if (!owned) activeConversationId = null;
      }

      if (!activeConversationId) {
        const createdConv = await prisma.tutorConversation.create({
          data: {
            userId: params.userId,
            courseId: courseDbId,
            unitId: unitDbId,
            lessonId: lessonDbId,
            exerciseId: params.exerciseId ?? null,
            title: params.message.slice(0, 70),
            mode: dbMode,
            modelUsed: configModel,
            pedagogicalContext: {
              courseSlug: params.courseSlug,
              unitSlug: params.unitSlug,
              lessonSlug: params.lessonSlug,
            },
          },
        });
        activeConversationId = createdConv.id;
      }

      // Capture previous tutor question to record the full pedagogical turn
      const lastTutorMsg = await prisma.tutorMessage.findFirst({
        where: { conversationId: activeConversationId, role: 'MODEL' },
        orderBy: { createdAt: 'desc' },
        select: { content: true },
      });

      await prisma.$transaction([
        prisma.tutorMessage.create({
          data: {
            conversationId: activeConversationId,
            role: 'USER',
            content: params.message,
            mode: dbMode,
            inputTokens,
          },
        }),
        prisma.tutorMessage.create({
          data: {
            conversationId: activeConversationId,
            role: 'MODEL',
            content: reply,
            mode: dbMode,
            modelUsed: configModel,
            outputTokens,
            citations: citations as unknown as Prisma.InputJsonValue,
            pedagogicalTag: delegationDetected
              ? 'anti_topaze_redirect'
              : params.mode === 'socratic'
                ? 'socratic_prompt'
                : params.mode,
          },
        }),
        prisma.tutorConversation.update({
          where: { id: activeConversationId },
          data: { mode: dbMode, updatedAt: new Date() },
        }),
      ]);

      const log = await prisma.pedagogicalInteractionLog.create({
        data: {
          userId: params.userId,
          conversationId: activeConversationId,
          exerciseId: params.exerciseId ?? null,
          lessonId: lessonDbId,
          tutorQuestion: lastTutorMsg?.content || 'Inicio de consulta',
          hintProvided: delegationDetected ? 'redirect_without_solution' : reply.slice(0, 400),
          hintLevel: delegationDetected ? 1 : assistanceLevel,
          studentResponse: params.message,
          aiFollowupIntervention: reply,
          delegationDetected,
          resolvedWithoutAssistance: null,
        },
      });
      pedagogicalLogId = log.id;
    } catch (err) {
      console.warn('[ai/tutor-service] Persistence error:', err);
    }
  }

  return {
    reply,
    conversationId: activeConversationId,
    citations,
    delegationDetected,
    modelUsed: configModel,
    inputTokens,
    outputTokens,
    pedagogicalLogId,
  };
}
