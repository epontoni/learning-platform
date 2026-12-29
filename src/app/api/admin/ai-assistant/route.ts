import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  buildEditorialSystemInstruction,
  stripOuterMarkdownFence,
} from '@/lib/ai/editorial-assistant';

const requestSchema = z.object({
  courseId: z.string().min(1),
  mode: z
    .enum(['format_latex', 'structure_mdx', 'create_exercise', 'improve_clarity', 'custom'])
    .optional()
    .default('format_latex'),
  sourceText: z.string().max(40000).optional().default(''),
  instruction: z.string().trim().max(4000).optional().default(''),
  courseTitle: z.string().trim().max(200).optional().default(''),
  lessonTitle: z.string().trim().max(200).optional().default(''),
  currentLessonContent: z.string().max(40000).optional().default(''),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(12000),
      })
    )
    .max(16)
    .optional()
    .default([]),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }

  let actor;
  try {
    actor = await requireCourseEditAccess(parsed.data.courseId);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const rl = checkRateLimit(`admin-ai:${actor.id}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes al asistente IA. Esperá unos segundos.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  const { mode, sourceText, instruction, courseTitle, lessonTitle, currentLessonContent, history } =
    parsed.data;

  if (!sourceText.trim() && !instruction.trim()) {
    return NextResponse.json(
      { error: 'Ingresá un texto para procesar o una instrucción.' },
      { status: 400 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY no está configurada en el servidor. Agregala en .env.local o en Vercel para usar el asistente IA.',
      },
      { status: 503 }
    );
  }

  let model = process.env.AI_MODEL || 'gemini-2.5-flash';
  if (isDatabaseConfigured()) {
    try {
      const cfg = await prisma.tutorConfig.findUnique({ where: { id: 'default' } });
      if (cfg?.model) model = cfg.model;
    } catch {
      // fallback to env/default
    }
  }

  const systemInstruction = buildEditorialSystemInstruction({
    mode,
    courseTitle,
    lessonTitle,
    currentLessonContent,
  });

  const userPromptParts: string[] = [];
  if (mode === 'custom') {
    if (instruction.trim()) userPromptParts.push(instruction.trim());
    if (sourceText.trim()) {
      userPromptParts.push(`Texto adjunto:\n---\n${sourceText.trim()}\n---`);
    }
  } else {
    if (instruction.trim()) {
      userPromptParts.push(`Indicaciones adicionales: ${instruction.trim()}`);
    }
    if (sourceText.trim()) {
      userPromptParts.push(`Texto a procesar:\n---\n${sourceText.trim()}\n---`);
    }
  }

  const contents =
    mode === 'custom'
      ? [
          ...history.slice(-12).map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
          })),
          {
            role: 'user' as const,
            parts: [{ text: userPromptParts.join('\n\n') }],
          },
        ]
      : [
          {
            role: 'user' as const,
            parts: [{ text: userPromptParts.join('\n\n') }],
          },
        ];

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: mode === 'format_latex' ? 0.15 : mode === 'custom' ? 0.6 : 0.3,
      },
    });

    const rawText = response.text || '';
    const output = mode === 'custom' ? rawText.trim() : stripOuterMarkdownFence(rawText);
    const inputTokens =
      response.usageMetadata?.promptTokenCount ?? Math.ceil(userPromptParts.join('\n').length / 4);
    const outputTokens =
      response.usageMetadata?.candidatesTokenCount ?? Math.ceil(output.length / 4);

    return NextResponse.json({
      ok: true,
      output,
      modelUsed: model,
      inputTokens,
      outputTokens,
    });
  } catch (err) {
    console.error('[api/admin/ai-assistant]', err);
    const rawMsg = err instanceof Error ? err.message : '';
    if (/429|quota|rate|resource_exhausted/i.test(rawMsg)) {
      return NextResponse.json(
        {
          error:
            'Se alcanzó temporalmente el límite de cuota de Gemini. Intentá nuevamente en unos segundos.',
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: 'No se pudo obtener respuesta de Gemini. Verificá la clave y el modelo configurado.' },
      { status: 502 }
    );
  }
}
