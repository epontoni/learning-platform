import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { extractClientIp } from '@/lib/security/sanitize';
import { verifySameOrigin } from '@/lib/security/csrf';
import { runTutorInteraction } from '@/lib/ai/tutor-service';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(6000),
  context: z.string().max(30000).optional(),
  courseSlug: z.string().max(120).optional(),
  unitSlug: z.string().max(120).optional(),
  lessonSlug: z.string().max(160).optional(),
  exerciseId: z.string().max(120).nullable().optional(),
  conversationId: z.string().max(120).nullable().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        parts: z.array(z.object({ text: z.string() })).optional(),
        message: z.string().optional(),
      })
    )
    .max(30)
    .optional(),
  mode: z
    .enum(['socratic', 'theoretic', 'explanation', 'proof', 'practice', 'diagnostic', 'eval'])
    .optional()
    .default('socratic'),
  promptObjective: z.string().max(2000).optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  const ip = extractClientIp(req.headers);
  const rlKey = user ? `ai:user:${user.id}` : `ai:ip:${ip}`;
  const rl = checkRateLimit(rlKey, user ? 40 : 12, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas consultas seguidas al tutor IA. Esperá un momento.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }

  const data = parsed.data;
  const formattedHistory = (data.history || []).map((h) => ({
    role: h.role,
    text: h.parts?.[0]?.text || h.message || '',
  }));

  try {
    const result = await runTutorInteraction({
      userId: user?.id ?? null,
      conversationId: data.conversationId ?? null,
      courseSlug: data.courseSlug,
      unitSlug: data.unitSlug,
      lessonSlug: data.lessonSlug,
      exerciseId: data.exerciseId ?? null,
      mode: data.mode,
      message: data.message,
      history: formattedHistory,
      fallbackContext: data.context,
      promptObjective: data.promptObjective,
    });

    return NextResponse.json({
      message: result.reply,
      conversationId: result.conversationId,
      citations: result.citations,
      delegationDetected: result.delegationDetected,
      modelUsed: result.modelUsed,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      pedagogicalLogId: result.pedagogicalLogId,
      quotaExceeded: result.quotaExceeded ?? false,
    });
  } catch (err) {
    console.error('[api/chat]', err);
    return NextResponse.json(
      { error: 'Ocurrió un error al comunicarse con el tutor de IA.' },
      { status: 500 }
    );
  }
}
