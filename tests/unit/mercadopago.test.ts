import crypto from 'crypto';
import { describe, it, expect } from 'vitest';
import {
  verifyMercadoPagoSignature,
  mapMpOrderStatus,
  mapMpPaymentStatus,
  mapMpPreapprovalStatus,
  calculateDiscountedAmount,
  extractRefundSummary,
  extractCouponFromHistory,
  isCouponApplicableToTarget,
} from '@/lib/payments/mercadopago';
import {
  getBillingIntervalMonths,
  getBillingIntervalDays,
} from '@/lib/payments/billing-intervals';

describe('Mercado Pago Security & Pricing', () => {
  const secret = 'test_webhook_secret_key_123';

  it('accepts a valid HMAC-SHA256 x-signature header', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const requestId = 'req-abc-123';
    const dataId = '987654321';
    const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

    const res = verifyMercadoPagoSignature({
      xSignature: `ts=${ts},v1=${v1}`,
      xRequestId: requestId,
      dataId,
      secret,
    });
    expect(res.valid).toBe(true);
  });

  it('rejects tampered signatures and expired timestamps', () => {
    const oldTs = String(Math.floor(Date.now() / 1000) - 3600);
    const manifest = `id:123;request-id:req-1;ts:${oldTs};`;
    const v1 = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${oldTs},v1=${v1}`,
        xRequestId: 'req-1',
        dataId: '123',
        secret,
      }).valid
    ).toBe(false);

    const nowTs = String(Math.floor(Date.now() / 1000));
    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${nowTs},v1=${'0'.repeat(64)}`,
        xRequestId: 'req-1',
        dataId: '123',
        secret,
      }).valid
    ).toBe(false);
  });

  it('accepts valid HMAC-SHA256 x-signature for alphanumeric Orders API IDs', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const requestId = 'req-order-456';
    const orderId = 'ORD01J8XYZ123';
    const manifest = `id:${orderId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

    const res = verifyMercadoPagoSignature({
      xSignature: `ts=${ts},v1=${v1}`,
      xRequestId: requestId,
      dataId: orderId,
      secret,
    });
    expect(res.valid).toBe(true);
  });

  it('maps Mercado Pago orders, payments, and subscription statuses deterministically', () => {
    expect(mapMpOrderStatus('processed', 'accredited')).toBe('APPROVED');
    expect(mapMpOrderStatus('processed', 'partially_refunded')).toBe('APPROVED');
    expect(mapMpOrderStatus('processed', 'refunded')).toBe('REFUNDED');
    expect(mapMpOrderStatus('failed')).toBe('REJECTED');
    expect(mapMpOrderStatus('canceled')).toBe('CANCELLED');
    expect(mapMpOrderStatus('action_required')).toBe('IN_PROCESS');
    expect(mapMpOrderStatus('created')).toBe('PENDING');
    expect(mapMpPaymentStatus('approved')).toBe('APPROVED');
    expect(mapMpPaymentStatus('rejected')).toBe('REJECTED');
    expect(mapMpPaymentStatus('in_process')).toBe('IN_PROCESS');
    expect(mapMpPaymentStatus('refunded')).toBe('REFUNDED');
    expect(mapMpPreapprovalStatus('authorized')).toBe('AUTHORIZED');
    expect(mapMpPreapprovalStatus('cancelled')).toBe('CANCELLED');
  });

  it('calculates percentage and fixed discounts without going negative', () => {
    expect(
      calculateDiscountedAmount({
        baseAmountCents: 100000,
        discountType: 'PERCENTAGE',
        discountValue: 25,
      })
    ).toBe(75000);
    expect(
      calculateDiscountedAmount({
        baseAmountCents: 5000,
        discountType: 'FIXED_AMOUNT',
        discountValue: 9000,
      })
    ).toBe(0);
  });

  it('extracts refund summaries and subscription coupon info safely', () => {
    expect(extractRefundSummary(null)).toEqual({ refundedCents: 0, refunds: [] });
    expect(extractRefundSummary({ foo: 'bar' })).toEqual({ refundedCents: 0, refunds: [] });
    expect(
      extractRefundSummary({
        refundedCents: 25000,
        refunds: [
          {
            id: 'ref-1',
            amountCents: 25000,
            at: '2026-12-29T00:00:00.000Z',
            mode: 'PARTIAL',
            reason: 'Ajuste',
            providerRefundId: 'mp-ref-1',
          },
          { invalid: true },
        ],
      })
    ).toEqual({
      refundedCents: 25000,
      refunds: [
        {
          id: 'ref-1',
          amountCents: 25000,
          at: '2026-12-29T00:00:00.000Z',
          mode: 'PARTIAL',
          reason: 'Ajuste',
          providerRefundId: 'mp-ref-1',
        },
      ],
    });

    expect(extractCouponFromHistory([])).toEqual({ couponId: null, couponCode: null });
    expect(
      extractCouponFromHistory([
        { at: '2026-12-29T00:00:00.000Z', to: 'PENDING', reason: 'user_checkout' },
      ])
    ).toEqual({ couponId: null, couponCode: null });
    expect(
      extractCouponFromHistory([
        {
          at: '2026-12-29T00:00:00.000Z',
          to: 'PENDING',
          couponId: 'cp-1',
          couponCode: 'PROMO20',
        },
      ])
    ).toEqual({ couponId: 'cp-1', couponCode: 'PROMO20' });
  });

  it('validates coupon scopes for courses and monthly/annual subscriptions', () => {
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null },
        { kind: 'COURSE', courseId: 'c1' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_MONTHLY', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_MONTHLY', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'ANNUAL' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_ANNUAL', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'ANNUAL' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_ANNUAL', applicableCourseId: null },
        { kind: 'COURSE', courseId: 'c1' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'COURSE', applicableCourseId: null },
        { kind: 'COURSE', courseId: 'c1' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'COURSE', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'COURSE', applicableCourseId: 'c1' },
        { kind: 'COURSE', courseId: 'c2' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'COURSE', applicableCourseId: 'c1' },
        { kind: 'COURSE', courseId: 'c1' }
      ).valid
    ).toBe(true);

    // First-subscription-only coupons
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null, firstSubscriptionOnly: true },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY', hasPriorSubscription: false }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_ANNUAL', applicableCourseId: null, firstSubscriptionOnly: true },
        { kind: 'SUBSCRIPTION', billingInterval: 'ANNUAL', hasPriorSubscription: false }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null, firstSubscriptionOnly: true },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY', hasPriorSubscription: true }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null, firstSubscriptionOnly: true },
        { kind: 'COURSE', courseId: 'c1' }
      ).valid
    ).toBe(false);
  });

  it('supports quarterly and semiannual billing intervals for subscriptions and coupons', () => {
    expect(getBillingIntervalMonths('MONTHLY')).toBe(1);
    expect(getBillingIntervalMonths('QUARTERLY')).toBe(3);
    expect(getBillingIntervalMonths('SEMIANNUAL')).toBe(6);
    expect(getBillingIntervalMonths('ANNUAL')).toBe(12);

    expect(getBillingIntervalDays('MONTHLY')).toBe(30);
    expect(getBillingIntervalDays('QUARTERLY')).toBe(90);
    expect(getBillingIntervalDays('SEMIANNUAL')).toBe(180);
    expect(getBillingIntervalDays('ANNUAL')).toBe(365);

    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_QUARTERLY', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'QUARTERLY' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_QUARTERLY', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'SEMIANNUAL' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_SEMIANNUAL', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'SEMIANNUAL' }
      ).valid
    ).toBe(true);
    expect(
      isCouponApplicableToTarget(
        { scope: 'SUBSCRIPTION_SEMIANNUAL', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'MONTHLY' }
      ).valid
    ).toBe(false);
    expect(
      isCouponApplicableToTarget(
        { scope: 'ALL', applicableCourseId: null },
        { kind: 'SUBSCRIPTION', billingInterval: 'SEMIANNUAL' }
      ).valid
    ).toBe(true);
  });
});
