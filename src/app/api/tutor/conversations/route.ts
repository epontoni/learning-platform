import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !isDatabaseConfigured()) {
    return NextResponse.json({ conversations: [] });
  }

  const { searchParams } = new URL(req.url);
  const lessonSlug = searchParams.get('lessonSlug') || undefined;

  const conversations = await prisma.tutorConversation.findMany({
    where: {
      userId: user.id,
      deletedAt: null,
      ...(lessonSlug ? { lesson: { slug: lessonSlug } } : {}),
    },
    orderBy: { updatedAt: 'desc' },
    take: 25,
    select: {
      id: true,
      title: true,
      mode: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });

  return NextResponse.json({ conversations });
}
