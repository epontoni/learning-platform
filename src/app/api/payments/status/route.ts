import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Base de datos no configurada.' }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const ref = searchParams.get('ref')?.trim();
  const type = searchParams.get('type') || 'payment';

  if (!ref) {
    return NextResponse.json({ error: 'Referencia faltante.' }, { status: 400 });
  }

  if (type === 'subscription') {
    const sub = await prisma.subscription.findUnique({
      where: { mpExternalReference: ref },
      include: { plan: { select: { name: true, billingInterval: true } } },
    });
    if (!sub || sub.userId !== user.id) {
      return NextResponse.json({ error: 'Suscripción no encontrada.' }, { status: 404 });
    }
    return NextResponse.json({
      kind: 'subscription',
      status: sub.status,
      planName: sub.plan.name,
      currentPeriodEnd: sub.currentPeriodEnd,
    });
  }

  const payment = await prisma.payment.findUnique({
    where: { mpExternalReference: ref },
    include: { course: { select: { slug: true, title: true } } },
  });
  if (!payment || payment.userId !== user.id) {
    return NextResponse.json({ error: 'Operación no encontrada.' }, { status: 404 });
  }

  return NextResponse.json({
    kind: 'payment',
    status: payment.status,
    statusDetail: payment.statusDetail,
    amountCents: payment.amountCents,
    currency: payment.currency,
    course: payment.course,
    paidAt: payment.paidAt,
  });
}
