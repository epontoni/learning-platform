import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import { cancelMercadoPagoPreapproval, isMercadoPagoConfigured } from '@/lib/payments/mercadopago';
import { applyVerifiedSubscriptionOutcome } from '@/lib/payments/access';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Base de datos no configurada.' }, { status: 503 });
  }

  const { id } = await context.params;
  const sub = await prisma.subscription.findUnique({ where: { id } });
  if (!sub || (sub.userId !== user.id && user.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Suscripción no encontrada.' }, { status: 404 });
  }

  try {
    if (sub.mpPreapprovalId && isMercadoPagoConfigured()) {
      await cancelMercadoPagoPreapproval(sub.mpPreapprovalId);
    }

    await applyVerifiedSubscriptionOutcome({
      externalReference: sub.mpExternalReference,
      mpPreapprovalId: sub.mpPreapprovalId || sub.id,
      status: 'CANCELLED',
      currentPeriodEnd: sub.currentPeriodEnd,
      reason: 'user_requested_cancel',
    });

    return NextResponse.json({ ok: true, message: 'Suscripción cancelada correctamente.' });
  } catch (err) {
    console.error('[api/payments/subscriptions/cancel]', err);
    return NextResponse.json({ error: 'No se pudo cancelar la suscripción.' }, { status: 500 });
  }
}
