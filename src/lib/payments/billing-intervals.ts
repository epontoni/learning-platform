export const BILLING_INTERVALS = [
  'MONTHLY',
  'QUARTERLY',
  'SEMIANNUAL',
  'ANNUAL',
] as const;

export type BillingIntervalValue = (typeof BILLING_INTERVALS)[number];

export const COUPON_SCOPES = [
  'ALL',
  'COURSE',
  'SUBSCRIPTION_MONTHLY',
  'SUBSCRIPTION_QUARTERLY',
  'SUBSCRIPTION_SEMIANNUAL',
  'SUBSCRIPTION_ANNUAL',
] as const;

export type CouponScopeValue = (typeof COUPON_SCOPES)[number];

export interface BillingIntervalMeta {
  label: string;
  shortLabel: string;
  badge: string;
  shortPro: string;
  unitSuffix: string;
  periodNoun: string;
  months: number;
  days: number;
  sortOrder: number;
}

export const BILLING_INTERVAL_META: Record<BillingIntervalValue, BillingIntervalMeta> = {
  MONTHLY: {
    label: 'Mensual (1 mes)',
    shortLabel: 'Mensual',
    badge: 'MENSUAL',
    shortPro: 'PRO · Mensual',
    unitSuffix: 'ARS / mes',
    periodNoun: 'mes',
    months: 1,
    days: 30,
    sortOrder: 1,
  },
  QUARTERLY: {
    label: 'Trimestral (3 meses)',
    shortLabel: 'Trimestral',
    badge: 'TRIMESTRAL',
    shortPro: 'PRO · Trimestral',
    unitSuffix: 'ARS / trimestre',
    periodNoun: 'trimestre',
    months: 3,
    days: 90,
    sortOrder: 2,
  },
  SEMIANNUAL: {
    label: 'Semestral (6 meses)',
    shortLabel: 'Semestral',
    badge: 'SEMESTRAL',
    shortPro: 'PRO · Semestral',
    unitSuffix: 'ARS / semestre',
    periodNoun: 'semestre',
    months: 6,
    days: 180,
    sortOrder: 3,
  },
  ANNUAL: {
    label: 'Anual (12 meses)',
    shortLabel: 'Anual',
    badge: 'ANUAL',
    shortPro: 'PRO · Anual',
    unitSuffix: 'ARS / año',
    periodNoun: 'año',
    months: 12,
    days: 365,
    sortOrder: 4,
  },
};

export function isBillingIntervalValue(val: string): val is BillingIntervalValue {
  return (BILLING_INTERVALS as readonly string[]).includes(val);
}

export function getBillingIntervalMeta(interval: string): BillingIntervalMeta {
  return isBillingIntervalValue(interval)
    ? BILLING_INTERVAL_META[interval]
    : BILLING_INTERVAL_META.MONTHLY;
}

export function getBillingIntervalMonths(interval: string): number {
  return getBillingIntervalMeta(interval).months;
}

export function getBillingIntervalDays(interval: string): number {
  return getBillingIntervalMeta(interval).days;
}
