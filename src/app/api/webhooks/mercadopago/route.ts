import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  verifyMercadoPagoSignature,
  fetchMercadoPagoOrder,
  fetchMercadoPagoPayment,
  fetchMercadoPagoPreapproval,
  fetchMercadoPagoInvoice,
  mapMpOrderStatus,
  mapMpPaymentStatus,
  mapMpPreapprovalStatus,
  isMercadoPagoConfigured,
} from '@/lib/payments/mercadopago';
import {
  applyVerifiedPaymentOutcome,
  applyVerifiedSubscriptionOutcome,
  recordSubscriptionPayment,
} from '@/lib/payments/access';

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const xSignature = req.headers.get('x-signature');
  const xRequestId = req.headers.get('x-request-id');

  let body: {
    id?: string | number;
    type?: string;
    topic?: string;
    action?: string;
    data?: { id?: string | number };
  } = {};

  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const topic = body.type || body.topic || searchParams.get('type') || searchParams.get('topic') || 'unknown';
  const rawDataId =
    body.data?.id ?? searchParams.get('data.id') ?? searchParams.get('id') ?? null;
  const dataId = rawDataId !== null ? String(rawDataId) : null;

  const sigCheck = verifyMercadoPagoSignature({
    xSignature,
    xRequestId,
    dataId,
    secret: process.env.MERCADOPAGO_WEBHOOK_SECRET,
  });

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Base de datos no configurada.', signatureValid: sigCheck.valid },
      { status: 503 }
    );
  }

  // Deterministic idempotency key per event delivery
  const eventKey = `${topic}:${dataId || 'none'}:${body.action || 'event'}:${xRequestId || body.id || 'no-req-id'}`;

  const existing = await prisma.webhookEvent.findUnique({ where: { eventKey } });
  if (existing && existing.processed) {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  const eventRecord =
    existing ??
    (await prisma.webhookEvent.create({
      data: {
        eventKey,
        provider: 'mercadopago',
        topic,
        resourceId: dataId,
        signatureValid: sigCheck.valid,
        processed: false,
        attempts: 1,
        payload: body as Prisma.InputJsonValue,
        errorMessage: sigCheck.valid ? null : sigCheck.reason,
      },
    }));

  if (!sigCheck.valid) {
    return NextResponse.json({ error: 'Firma de webhook inválida.' }, { status: 401 });
  }

  if (!dataId || !isMercadoPagoConfigured()) {
    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: {
        errorMessage: !dataId ? 'missing_data_id' : 'mercadopago_not_configured',
        attempts: { increment: existing ? 1 : 0 },
      },
    });
    return NextResponse.json({ ok: false, reason: 'missing_config_or_id' }, { status: 202 });
  }

  try {
    // Verify-then-fetch: always query Mercado Pago API as source of truth
    if (topic === 'order') {
      const mpOrder = await fetchMercadoPagoOrder(dataId);
      const extRef = mpOrder.external_reference;
      if (extRef) {
        const mappedStatus = mapMpOrderStatus(mpOrder.status, mpOrder.status_detail);
        const amountStr = mpOrder.total_paid_amount ?? mpOrder.total_amount;
        const parsedAmount = amountStr !== undefined ? Number(amountStr) : NaN;
        const amountCents = Number.isFinite(parsedAmount)
          ? Math.round(parsedAmount * 100)
          : undefined;
        const firstTxId = mpOrder.transactions?.payments?.[0]?.id;

        await applyVerifiedPaymentOutcome({
          externalReference: extRef,
          mpPaymentId: String(firstTxId ?? mpOrder.id ?? dataId),
          status: mappedStatus,
          statusDetail: mpOrder.status_detail ?? null,
          amountCents,
          rawPayload: {
            apiVersion: 'orders_v1',
            id: mpOrder.id,
            status: mpOrder.status,
            status_detail: mpOrder.status_detail,
            external_reference: extRef,
            total_amount: mpOrder.total_amount,
            total_paid_amount: mpOrder.total_paid_amount,
            currency: mpOrder.currency,
          },
        });
      }
    } else if (topic === 'payment') {
      const mpPayment = await fetchMercadoPagoPayment(dataId);
      const extRef = mpPayment.external_reference;
      const mappedStatus = mapMpPaymentStatus(mpPayment.status);
      const amountCents =
        typeof mpPayment.transaction_amount === 'number'
          ? Math.round(mpPayment.transaction_amount * 100)
          : undefined;
      const rawPaymentPayload = {
        id: mpPayment.id,
        status: mpPayment.status,
        status_detail: mpPayment.status_detail,
        external_reference: extRef,
        transaction_amount: mpPayment.transaction_amount,
        currency_id: mpPayment.currency_id,
      };

      if (extRef) {
        const outcome = await applyVerifiedPaymentOutcome({
          externalReference: extRef,
          mpPaymentId: String(mpPayment.id ?? dataId),
          status: mappedStatus,
          statusDetail: mpPayment.status_detail ?? null,
          amountCents,
          rawPayload: rawPaymentPayload,
        });

        // Fallback: recurring subscription charge without a pre-created Payment row
        if (!outcome.updated) {
          await recordSubscriptionPayment({
            externalReference: extRef,
            mpPaymentId: String(mpPayment.id ?? dataId),
            amountCents: amountCents ?? 0,
            currency: mpPayment.currency_id ?? 'ARS',
            status: mappedStatus,
            statusDetail: mpPayment.status_detail ?? null,
            paidAt: mpPayment.date_approved ? new Date(mpPayment.date_approved) : null,
            rawPayload: rawPaymentPayload,
          });
        }
      }
    } else if (topic === 'subscription_preapproval') {
      const mpSub = await fetchMercadoPagoPreapproval(dataId);
      if (mpSub.external_reference) {
        await applyVerifiedSubscriptionOutcome({
          externalReference: mpSub.external_reference,
          mpPreapprovalId: String(mpSub.id ?? dataId),
          status: mapMpPreapprovalStatus(mpSub.status),
          currentPeriodEnd: mpSub.next_payment_date ? new Date(mpSub.next_payment_date) : null,
          reason: `mp_status:${mpSub.status}`,
        });
      }
    } else if (
      topic === 'subscription_authorized_payment' ||
      topic === 'authorized_payments'
    ) {
      const invoice = await fetchMercadoPagoInvoice(dataId);
      const paymentIdStr = invoice.payment?.id ? String(invoice.payment.id) : null;
      let rawPaymentStatus: string | null = invoice.payment?.status ?? invoice.status ?? null;
      let statusDetail: string | null = invoice.payment?.status_detail ?? null;
      let amountCents =
        typeof invoice.transaction_amount === 'number'
          ? Math.round(invoice.transaction_amount * 100)
          : 0;
      let currency = invoice.currency_id ?? 'ARS';
      let paidAt: Date | null = invoice.debit_date ? new Date(invoice.debit_date) : null;

      if (paymentIdStr) {
        try {
          const mpPayment = await fetchMercadoPagoPayment(paymentIdStr);
          rawPaymentStatus = mpPayment.status ?? rawPaymentStatus;
          statusDetail = mpPayment.status_detail ?? statusDetail;
          if (typeof mpPayment.transaction_amount === 'number') {
            amountCents = Math.round(mpPayment.transaction_amount * 100);
          }
          if (mpPayment.currency_id) {
            currency = mpPayment.currency_id;
          }
          if (mpPayment.date_approved) {
            paidAt = new Date(mpPayment.date_approved);
          }
        } catch {
          // Fall back to invoice payload if payment details endpoint fails transiently
        }

        await recordSubscriptionPayment({
          preapprovalId: invoice.preapproval_id ?? null,
          externalReference: invoice.external_reference ?? null,
          mpPaymentId: paymentIdStr,
          invoiceId: invoice.id ?? dataId,
          amountCents,
          currency,
          status: mapMpPaymentStatus(rawPaymentStatus),
          statusDetail,
          paidAt,
          rawPayload: {
            apiVersion: 'subscription_invoice',
            invoiceId: invoice.id ?? dataId,
            preapprovalId: invoice.preapproval_id ?? null,
            debitDate: invoice.debit_date ?? null,
            reason: invoice.reason ?? null,
            paymentId: paymentIdStr,
            status: rawPaymentStatus,
          },
        });
      }

      if (invoice.preapproval_id) {
        try {
          const mpSub = await fetchMercadoPagoPreapproval(invoice.preapproval_id);
          if (mpSub.external_reference) {
            await applyVerifiedSubscriptionOutcome({
              externalReference: mpSub.external_reference,
              mpPreapprovalId: String(mpSub.id ?? invoice.preapproval_id),
              status: mapMpPreapprovalStatus(mpSub.status),
              currentPeriodEnd: mpSub.next_payment_date
                ? new Date(mpSub.next_payment_date)
                : null,
              reason: `invoice:${invoice.id ?? dataId}`,
            });
          }
        } catch {
          // Keep webhook processing resilient if preapproval sync fails
        }
      }
    }

    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: {
        processed: true,
        processedAt: new Date(),
        errorMessage: null,
        attempts: { increment: existing ? 1 : 0 },
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[webhooks/mercadopago]', err);
    await prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: {
        errorMessage: err instanceof Error ? err.message : String(err),
        attempts: { increment: existing ? 1 : 0 },
      },
    });
    // Return 500 so Mercado Pago retries transient failures
    return NextResponse.json({ error: 'Error procesando notificación.' }, { status: 500 });
  }
}
