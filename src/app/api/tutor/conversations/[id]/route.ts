import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'BD no configurada.' }, { status: 503 });

  const { id } = await context.params;
  const conversation = await prisma.tutorConversation.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          role: true,
          content: true,
          mode: true,
          citations: true,
          pedagogicalTag: true,
          createdAt: true,
        },
      },
    },
  });

  if (!conversation) {
    return NextResponse.json({ error: 'Conversación no encontrada.' }, { status: 404 });
  }

  return NextResponse.json({ conversation });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'BD no configurada.' }, { status: 503 });

  const { id } = await context.params;
  const result = await prisma.tutorConversation.updateMany({
    where: { id, userId: user.id, deletedAt: null },
    data: { deletedAt: new Date() },
  });

  if (result.count === 0) {
    return NextResponse.json({ error: 'Conversación no encontrada.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
