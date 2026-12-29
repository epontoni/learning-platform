import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { syncMarkdownToDatabase } from '@/lib/content/sync';
import { indexMissingChunkEmbeddings } from '@/lib/ai/rag';
import { logAuditEvent } from '@/lib/security/audit';

const syncSchema = z.object({
  conflictStrategy: z.enum(['skip', 'overwrite']).optional().default('skip'),
  courseSlugFilter: z.string().optional(),
  reindexEmbeddings: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = syncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Parámetros inválidos.' }, { status: 400 });
  }

  try {
    const report = await syncMarkdownToDatabase({
      source: `admin:${actor.email}`,
      conflictStrategy: parsed.data.conflictStrategy,
      courseSlugFilter: parsed.data.courseSlugFilter,
    });

    let embeddingResult: { indexed: number; skipped: boolean } | null = null;
    if (parsed.data.reindexEmbeddings) {
      embeddingResult = await indexMissingChunkEmbeddings(50);
    }

    await logAuditEvent({
      actorId: actor.id,
      action: 'ADMIN_CONTENT_SYNC',
      entityType: 'ContentSyncLog',
      metadata: {
        conflictStrategy: parsed.data.conflictStrategy,
        status: report.status,
        conflictsSkipped: report.conflictsSkipped,
      },
    });

    return NextResponse.json({ ok: true, report, embeddingResult });
  } catch (err) {
    console.error('[api/admin/sync]', err);
    return NextResponse.json({ error: 'Error ejecutando sincronización.' }, { status: 500 });
  }
}
