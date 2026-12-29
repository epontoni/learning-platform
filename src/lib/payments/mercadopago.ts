import crypto from 'crypto';
import { MercadoPagoConfig, Order, Preference, Payment, PaymentRefund, PreApproval, Invoice } from 'mercadopago';
import { timingSafeEqualHex } from '@/lib/security/sanitize';
import { getAppBaseUrl } from '@/lib/auth/email';
import {
  type BillingIntervalValue,
  type CouponScopeValue,
  getBillingIntervalMonths,
} from '@/lib/payments/billing-intervals';

export function isMercadoPagoConfigured(): boolean {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  return Boolean(token && token.trim().length > 10);
}

/**
 * Mercado Pago PreApproval (Subscriptions) API strictly requires a public https:// back_url
 * and rejects http://localhost URLs. Use explicit override, HTTPS APP_URL, or production URL fallback.
 */
export function getMercadoPagoPublicBackUrlBase(): string {
  const override = process.env.MERCADOPAGO_BACK_URL_BASE?.trim().replace(/\/+$/, '');
  if (override && override.startsWith('https://')) {
    return override;
  }

  const appBase = getAppBaseUrl().replace(/\/+$/, '');
  if (appBase.startsWith('https://')) {
    return appBase;
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim().replace(/\/+$/, '');
  if (vercelProd) {
    return vercelProd.startsWith('https://') ? vercelProd : `https://${vercelProd}`;
  }

  return 'https://emanuelpontoni.vercel.app';
}

export function getMercadoPagoClient(): MercadoPagoConfig {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error('MERCADOPAGO_ACCESS_TOKEN no está configurado en el servidor.');
  }
  return new MercadoPagoConfig({
    accessToken,
    options: { timeout: 10000 },
  });
}

/**
 * Validates Mercado Pago webhook HMAC-SHA256 signature according to official docs:
 * manifest = "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
 */
export function verifyMercadoPagoSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string | undefined;
  toleranceSeconds?: number;
  nowMs?: number;
}): { valid: boolean; reason: string } {
  const { xSignature, xRequestId, dataId, secret, toleranceSeconds = 600, nowMs = Date.now() } =
    params;

  if (!secret || secret.trim().length === 0) {
    return { valid: false, reason: 'missing_secret' };
  }
  if (!xSignature || !xRequestId || !dataId) {
    return { valid: false, reason: 'missing_headers_or_data_id' };
  }

  let ts: string | null = null;
  let v1: string | null = null;
  for (const part of xSignature.split(',')) {
    const [rawKey, rawValue] = part.split('=');
    const key = rawKey?.trim();
    const val = rawValue?.trim();
    if (key === 'ts') ts = val || null;
    if (key === 'v1') v1 = val || null;
  }

  if (!ts || !v1) {
    return { valid: false, reason: 'malformed_signature_header' };
  }

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: 'invalid_timestamp' };
  }
  // MP sends ts in seconds or ms depending on API version
  const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
  if (Math.abs(nowMs - tsMs) > toleranceSeconds * 1000) {
    return { valid: false, reason: 'timestamp_out_of_tolerance' };
  }

  const manifest = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`;
  const computed = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  if (!timingSafeEqualHex(computed, v1.toLowerCase())) {
    return { valid: false, reason: 'signature_mismatch' };
  }

  return { valid: true, reason: 'ok' };
}

export function mapMpPaymentStatus(
  rawStatus?: string | null
): 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'IN_PROCESS' {
  switch ((rawStatus || '').toLowerCase()) {
    case 'approved':
      return 'APPROVED';
    case 'rejected':
      return 'REJECTED';
    case 'cancelled':
      return 'CANCELLED';
    case 'refunded':
    case 'charged_back':
      return 'REFUNDED';
    case 'in_process':
    case 'in_mediation':
      return 'IN_PROCESS';
    default:
      return 'PENDING';
  }
}

export function mapMpOrderStatus(
  rawStatus?: string | null,
  statusDetail?: string | null
): 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'IN_PROCESS' {
  const status = (rawStatus || '').toLowerCase();
  const detail = (statusDetail || '').toLowerCase();

  if (status === 'processed') {
    if (detail === 'refunded') {
      return 'REFUNDED';
    }
    if (detail === 'partially_refunded') {
      return 'APPROVED';
    }
    return 'APPROVED';
  }
  if (status === 'refunded' || status === 'partially_refunded') {
    return 'REFUNDED';
  }
  if (status === 'failed' || status === 'rejected') {
    return 'REJECTED';
  }
  if (status === 'cancelled' || status === 'canceled' || status === 'expired') {
    return 'CANCELLED';
  }
  if (status === 'action_required' || status === 'in_process') {
    return 'IN_PROCESS';
  }
  return 'PENDING';
}

export function mapMpPreapprovalStatus(
  rawStatus?: string | null
): 'PENDING' | 'AUTHORIZED' | 'PAUSED' | 'PAYMENT_FAILED' | 'CANCELLED' | 'EXPIRED' {
  switch ((rawStatus || '').toLowerCase()) {
    case 'authorized':
      return 'AUTHORIZED';
    case 'paused':
      return 'PAUSED';
    case 'cancelled':
      return 'CANCELLED';
    case 'expired':
      return 'EXPIRED';
    case 'rejected':
    case 'payment_failed':
      return 'PAYMENT_FAILED';
    default:
      return 'PENDING';
  }
}

export async function createCheckoutOrder(input: {
  externalReference: string;
  title: string;
  description: string;
  amountCents: number;
  currency?: string;
  payerEmail: string;
  payerFirstName?: string;
  payerLastName?: string;
  payerIdentification?: { type: string; number: string };
  courseSlug: string;
}): Promise<{ id: string; checkoutUrl: string; status?: string }> {
  const client = getMercadoPagoClient();
  const orderClient = new Order(client);
  const baseUrl = getAppBaseUrl();
  const isHttps = baseUrl.startsWith('https://');
  const amountStr = (input.amountCents / 100).toFixed(2);
  const integratorId = process.env.MERCADOPAGO_INTEGRATOR_ID?.trim();

  const response = await orderClient.create({
    body: {
      type: 'online',
      processing_mode: 'manual',
      external_reference: input.externalReference,
      total_amount: amountStr,
      currency: input.currency || 'ARS',
      description: input.title.slice(0, 250),
      payer: {
        email: input.payerEmail,
        ...(input.payerFirstName?.trim() ? { first_name: input.payerFirstName.trim() } : {}),
        ...(input.payerLastName?.trim() ? { last_name: input.payerLastName.trim() } : {}),
        ...(input.payerIdentification?.type && input.payerIdentification?.number
          ? {
              identification: {
                type: input.payerIdentification.type.trim().toUpperCase(),
                number: input.payerIdentification.number.trim(),
              },
            }
          : {}),
      },
      items: [
        {
          title: input.title.slice(0, 250),
          description: input.description.slice(0, 250),
          unit_price: amountStr,
          quantity: 1,
          external_code: input.courseSlug,
          category_id: 'learnings',
        },
      ],
      ...(integratorId
        ? {
            integration_data: {
              integrator_id: integratorId,
            },
          }
        : {}),
      config: {
        statement_descriptor: 'EMANUEL.P',
        online: {
          ...(isHttps ? { callback_url: `${baseUrl}/api/webhooks/mercadopago` } : {}),
          success_url: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
          pending_url: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
          failure_url: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
          ...(isHttps ? { auto_return: 'approved' as const } : {}),
          transaction_security: {
            validation: 'on_fraud_risk',
            liability_shift: 'required',
          },
        },
      },
    },
    requestOptions: {
      idempotencyKey: input.externalReference,
    },
  });

  if (!response.id || !response.checkout_url) {
    throw new Error('Mercado Pago Orders API no devolvió un ID de orden o checkout_url válido.');
  }

  return {
    id: response.id,
    checkoutUrl: response.checkout_url,
    status: response.status,
  };
}

export async function fetchMercadoPagoOrder(orderId: string) {
  const client = getMercadoPagoClient();
  const orderClient = new Order(client);
  return orderClient.get({ id: orderId });
}

export interface PaymentRefundRecord {
  id: string;
  amountCents: number;
  at: string;
  actorId?: string;
  mode: 'FULL' | 'PARTIAL';
  reason?: string;
  providerRefundId?: string | null;
}

export function extractRefundSummary(auditPayload: unknown): {
  refundedCents: number;
  refunds: PaymentRefundRecord[];
} {
  if (!auditPayload || typeof auditPayload !== 'object' || Array.isArray(auditPayload)) {
    return { refundedCents: 0, refunds: [] };
  }
  const obj = auditPayload as Record<string, unknown>;
  const rawRefunded = Number(obj.refundedCents);
  const refundedCents = Number.isFinite(rawRefunded) && rawRefunded > 0 ? Math.round(rawRefunded) : 0;
  const rawList = Array.isArray(obj.refunds) ? obj.refunds : [];
  const refunds: PaymentRefundRecord[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const amount = Number(rec.amountCents);
    if (typeof rec.id !== 'string' || !Number.isFinite(amount) || amount <= 0) continue;
    refunds.push({
      id: rec.id,
      amountCents: Math.round(amount),
      at: typeof rec.at === 'string' ? rec.at : '',
      ...(typeof rec.actorId === 'string' ? { actorId: rec.actorId } : {}),
      mode: rec.mode === 'FULL' ? 'FULL' : 'PARTIAL',
      ...(typeof rec.reason === 'string' ? { reason: rec.reason } : {}),
      providerRefundId:
        typeof rec.providerRefundId === 'string' || rec.providerRefundId === null
          ? rec.providerRefundId
          : null,
    });
  }
  return { refundedCents, refunds };
}

export function extractCouponFromHistory(history: unknown): {
  couponId: string | null;
  couponCode: string | null;
} {
  if (!Array.isArray(history)) {
    return { couponId: null, couponCode: null };
  }
  for (const entry of history) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (typeof rec.couponCode === 'string' && rec.couponCode.trim().length > 0) {
      return {
        couponId: typeof rec.couponId === 'string' && rec.couponId.trim().length > 0 ? rec.couponId : null,
        couponCode: rec.couponCode.trim(),
      };
    }
  }
  return { couponId: null, couponCode: null };
}

export async function refundMercadoPagoOrder(input: {
  orderId: string;
  amountCents?: number;
  transactionId?: string | null;
  idempotencyKey: string;
}): Promise<{
  providerRefundId: string | null;
  rawStatus?: string;
  rawStatusDetail?: string;
}> {
  const client = getMercadoPagoClient();
  const orderClient = new Order(client);

  if (typeof input.amountCents === 'number') {
    let txId =
      input.transactionId && input.transactionId !== input.orderId ? input.transactionId : null;
    if (!txId) {
      const order = await fetchMercadoPagoOrder(input.orderId);
      txId = order.transactions?.payments?.[0]?.id ?? null;
    }
    if (!txId) {
      throw new Error(
        'No se encontró la transacción de pago dentro de la orden de Mercado Pago para ejecutar el reembolso parcial.'
      );
    }

    const response = await orderClient.refund({
      id: input.orderId,
      body: {
        transactions: [
          {
            id: txId,
            amount: (input.amountCents / 100).toFixed(2),
          },
        ],
      },
      requestOptions: { idempotencyKey: input.idempotencyKey },
    });

    return {
      providerRefundId: response.transactions?.refunds?.[0]?.id ?? response.id ?? null,
      rawStatus: response.status,
      rawStatusDetail: response.status_detail,
    };
  }

  const response = await orderClient.refund({
    id: input.orderId,
    requestOptions: { idempotencyKey: input.idempotencyKey },
  });

  return {
    providerRefundId: response.transactions?.refunds?.[0]?.id ?? response.id ?? null,
    rawStatus: response.status,
    rawStatusDetail: response.status_detail,
  };
}

export async function refundMercadoPagoPayment(input: {
  paymentId: string;
  amountCents?: number;
  idempotencyKey: string;
}): Promise<{
  providerRefundId: string | null;
  rawStatus?: string;
}> {
  const client = getMercadoPagoClient();
  const refundClient = new PaymentRefund(client);

  if (typeof input.amountCents === 'number') {
    const response = await refundClient.create({
      payment_id: input.paymentId,
      body: {
        amount: Number((input.amountCents / 100).toFixed(2)),
      },
      requestOptions: { idempotencyKey: input.idempotencyKey },
    });
    return {
      providerRefundId: response.id !== undefined ? String(response.id) : null,
      rawStatus: response.status,
    };
  }

  const response = await refundClient.total({
    payment_id: input.paymentId,
    requestOptions: { idempotencyKey: input.idempotencyKey },
  });
  return {
    providerRefundId: response.id !== undefined ? String(response.id) : null,
    rawStatus: response.status,
  };
}

export async function createCheckoutPreference(input: {
  externalReference: string;
  title: string;
  description: string;
  amountCents: number;
  currency?: string;
  payerEmail: string;
  courseSlug: string;
}): Promise<{ id: string; initPoint: string; sandboxInitPoint?: string }> {
  const client = getMercadoPagoClient();
  const preference = new Preference(client);
  const baseUrl = getAppBaseUrl();
  const unitPrice = Number((input.amountCents / 100).toFixed(2));

  const response = await preference.create({
    body: {
      external_reference: input.externalReference,
      items: [
        {
          id: input.courseSlug,
          title: input.title,
          description: input.description.slice(0, 250),
          quantity: 1,
          currency_id: input.currency || 'ARS',
          unit_price: unitPrice,
        },
      ],
      payer: {
        email: input.payerEmail,
      },
      back_urls: {
        success: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
        pending: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
        failure: `${baseUrl}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}`,
      },
      auto_return: 'approved',
      notification_url: `${baseUrl}/api/webhooks/mercadopago`,
      statement_descriptor: 'EMANUEL.P',
    },
  });

  if (!response.id || !response.init_point) {
    throw new Error('Mercado Pago no devolvió un ID de preferencia válido.');
  }

  return {
    id: response.id,
    initPoint: response.init_point,
    sandboxInitPoint: response.sandbox_init_point,
  };
}

export async function fetchMercadoPagoPayment(paymentId: string) {
  const client = getMercadoPagoClient();
  const payment = new Payment(client);
  return payment.get({ id: paymentId });
}

export async function fetchMercadoPagoInvoice(invoiceId: string) {
  const client = getMercadoPagoClient();
  const invoice = new Invoice(client);
  return invoice.get({ id: invoiceId });
}

export type CouponScopeType = CouponScopeValue;

export function isCouponApplicableToTarget(
  coupon: {
    scope: CouponScopeType;
    applicableCourseId: string | null;
    firstSubscriptionOnly?: boolean;
  },
  target:
    | { kind: 'COURSE'; courseId: string }
    | {
        kind: 'SUBSCRIPTION';
        billingInterval: BillingIntervalValue;
        hasPriorSubscription?: boolean;
      }
): { valid: boolean; reason?: string } {
  if (coupon.firstSubscriptionOnly) {
    if (target.kind !== 'SUBSCRIPTION') {
      return {
        valid: false,
        reason: 'Este cupón es exclusivo para tu primera suscripción.',
      };
    }
    if (target.hasPriorSubscription) {
      return {
        valid: false,
        reason: 'Este cupón es válido únicamente para tu primera suscripción.',
      };
    }
  }

  if (coupon.scope === 'SUBSCRIPTION_MONTHLY') {
    if (target.kind !== 'SUBSCRIPTION' || target.billingInterval !== 'MONTHLY') {
      return { valid: false, reason: 'Este cupón solo aplica a la suscripción mensual.' };
    }
    return { valid: true };
  }

  if (coupon.scope === 'SUBSCRIPTION_QUARTERLY') {
    if (target.kind !== 'SUBSCRIPTION' || target.billingInterval !== 'QUARTERLY') {
      return { valid: false, reason: 'Este cupón solo aplica a la suscripción trimestral.' };
    }
    return { valid: true };
  }

  if (coupon.scope === 'SUBSCRIPTION_SEMIANNUAL') {
    if (target.kind !== 'SUBSCRIPTION' || target.billingInterval !== 'SEMIANNUAL') {
      return { valid: false, reason: 'Este cupón solo aplica a la suscripción semestral.' };
    }
    return { valid: true };
  }

  if (coupon.scope === 'SUBSCRIPTION_ANNUAL') {
    if (target.kind !== 'SUBSCRIPTION' || target.billingInterval !== 'ANNUAL') {
      return { valid: false, reason: 'Este cupón solo aplica a la suscripción anual.' };
    }
    return { valid: true };
  }

  if (coupon.scope === 'COURSE') {
    if (target.kind !== 'COURSE') {
      return { valid: false, reason: 'Este cupón solo aplica a compras de cursos.' };
    }
    if (coupon.applicableCourseId && coupon.applicableCourseId !== target.courseId) {
      return { valid: false, reason: 'Este cupón no aplica al curso seleccionado.' };
    }
    return { valid: true };
  }

  // scope === 'ALL'
  if (coupon.applicableCourseId) {
    if (target.kind !== 'COURSE' || coupon.applicableCourseId !== target.courseId) {
      return { valid: false, reason: 'Este cupón solo aplica a un curso específico.' };
    }
  }
  return { valid: true };
}

export async function createMercadoPagoSubscription(input: {
  externalReference: string;
  reason: string;
  amountCents: number;
  currency?: string;
  billingInterval: BillingIntervalValue;
  payerEmail: string;
}): Promise<{ id: string; initPoint: string }> {
  const client = getMercadoPagoClient();
  const preApproval = new PreApproval(client);
  const backUrlBase = getMercadoPagoPublicBackUrlBase();
  const transactionAmount = Number((input.amountCents / 100).toFixed(2));
  const isTestToken =
    process.env.NODE_ENV !== 'production' ||
    (process.env.MERCADOPAGO_ACCESS_TOKEN || '').startsWith('TEST-');
  const testPayerEmail = process.env.MERCADOPAGO_TEST_PAYER_EMAIL?.trim();
  const payerEmail = isTestToken && testPayerEmail ? testPayerEmail : input.payerEmail;

  const response = await preApproval.create({
    body: {
      external_reference: input.externalReference,
      reason: input.reason,
      payer_email: payerEmail,
      back_url: `${backUrlBase}/checkout/resultado?ref=${encodeURIComponent(input.externalReference)}&type=subscription`,
      auto_recurring: {
        frequency: getBillingIntervalMonths(input.billingInterval),
        frequency_type: 'months',
        transaction_amount: transactionAmount,
        currency_id: input.currency || 'ARS',
      },
      status: 'pending',
    },
  });

  if (!response.id || !response.init_point) {
    throw new Error('Mercado Pago no devolvió un init_point para la suscripción.');
  }

  return {
    id: response.id,
    initPoint: response.init_point,
  };
}

export async function fetchMercadoPagoPreapproval(preapprovalId: string) {
  const client = getMercadoPagoClient();
  const preApproval = new PreApproval(client);
  return preApproval.get({ id: preapprovalId });
}

export async function cancelMercadoPagoPreapproval(preapprovalId: string) {
  const client = getMercadoPagoClient();
  const preApproval = new PreApproval(client);
  return preApproval.update({
    id: preapprovalId,
    body: { status: 'cancelled' },
  });
}

export function calculateDiscountedAmount(params: {
  baseAmountCents: number;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
}): number {
  const { baseAmountCents, discountType, discountValue } = params;
  if (baseAmountCents <= 0) return 0;
  if (discountType === 'PERCENTAGE') {
    const pct = Math.min(100, Math.max(0, discountValue));
    return Math.max(0, Math.round(baseAmountCents * (1 - pct / 100)));
  }
  return Math.max(0, baseAmountCents - Math.max(0, discountValue));
}
