import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import {
  isMercadoPagoConfigured,
  createMercadoPagoSubscription,
} from '@/lib/payments/mercadopago';

const subSchema = z.object({
  planSlug: z.string().min(1),
});

function formatMpSubscriptionError(err: unknown): { status: number; message: string } | null {
  if (!err || typeof err !== 'object') return null;
  const mpErr = err as { status?: number; message?: string; error?: string };
  const raw = `${mpErr.message || ''} ${mpErr.error || ''}`.toLowerCase();

  if (mpErr.status && mpErr.status >= 400 && mpErr.status < 500) {
    if (raw.includes('payer') && (raw.includes('collector') || raw.includes('same') || raw.includes('test'))) {
      return {
        status: 400,
        message:
          'Mercado Pago rechazó el correo del pagador. En sandbox no podés suscribirte con la misma cuenta vendedora: configurá MERCADOPAGO_TEST_PAYER_EMAIL con un usuario comprador de prueba.',
      };
    }
    if (raw.includes('back_url')) {
      return {
        status: 400,
        message:
          'Mercado Pago exige una URL pública https:// válida en back_url. Configurá MERCADOPAGO_BACK_URL_BASE o APP_URL con https://.',
      };
    }
    return {
      status: 400,
      message: mpErr.message || mpErr.error || 'Mercado Pago rechazó la solicitud de suscripción.',
    };
  }

  return null;
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Debés iniciar sesión.' }, { status: 401 });
  }

  if (!isDatabaseConfigured() || !isMercadoPagoConfigured()) {
    return NextResponse.json(
      { error: 'Configuración de base de datos o Mercado Pago pendiente.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = subSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Plan inválido.' }, { status: 400 });
  }

  const plan = await prisma.plan.findUnique({ where: { slug: parsed.data.planSlug } });
  if (!plan || !plan.isActive || plan.priceCents <= 0) {
    return NextResponse.json(
      { error: 'Este plan no se encuentra habilitado comercialmente todavía.' },
      { status: 400 }
    );
  }

  let subscriptionId: string | null = null;

  try {
    const externalReference = `sub_${plan.id}_${user.id}_${crypto.randomUUID()}`;
    const subscription = await prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        mpExternalReference: externalReference,
        status: 'PENDING',
        history: [{ at: new Date().toISOString(), to: 'PENDING', reason: 'user_checkout' }],
      },
    });
    subscriptionId = subscription.id;

    const mp = await createMercadoPagoSubscription({
      externalReference,
      reason: `Emanuel.P — ${plan.name}`,
      amountCents: plan.priceCents,
      currency: plan.currency,
      billingInterval: plan.billingInterval,
      payerEmail: user.email,
    });

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { mpPreapprovalId: mp.id },
    });

    return NextResponse.json({
      ok: true,
      externalReference,
      initPoint: mp.initPoint,
    });
  } catch (err) {
    if (subscriptionId) {
      await prisma.subscription.delete({ where: { id: subscriptionId } }).catch(() => {});
    }
    console.error('[api/payments/subscriptions]', err);
    const mapped = formatMpSubscriptionError(err);
    if (mapped) {
      return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
    return NextResponse.json({ error: 'No se pudo iniciar la suscripción.' }, { status: 500 });
  }
}
