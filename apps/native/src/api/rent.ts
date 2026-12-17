import { formatDisplayDate } from '@/src/api/dates';

export type PaymentCycle = 'weekly' | 'fortnightly' | 'monthly';

export function normalizeCycle(raw?: string | null): PaymentCycle {
  const value = raw?.trim().toLowerCase();
  if (value === 'fortnightly' || value === 'monthly') return value;
  return 'weekly';
}

/** One rent payment at the tenancy's cycle, from the weekly rent on the lease. */
export function cycleAmount(weekly: number, cycle: PaymentCycle): number {
  if (!weekly || weekly <= 0) return 0;
  if (cycle === 'weekly') return Math.round(weekly * 100) / 100;
  if (cycle === 'fortnightly') return Math.round(weekly * 2 * 100) / 100;
  return Math.round(((weekly * 52) / 12) * 100) / 100;
}

export function cycleUnit(cycle: PaymentCycle): string {
  if (cycle === 'monthly') return 'month';
  if (cycle === 'fortnightly') return 'fortnight';
  return 'week';
}

export type RentArrears = {
  outstanding: number;
  paidToLabel: string;
  periods: number;
  unit: string;
};

/**
 * Overdue rent from the paid-to date on the tenancy.
 * Hidden when that date is missing or still current — the ledger lines do not carry an outstanding amount.
 */
export function arrearsFromPaidTo(input: {
  rentPaidToIso: string | null;
  weeklyRent: number;
  paymentCycle: string | null;
  paidToLabel: string;
}): RentArrears | null {
  if (!input.rentPaidToIso || input.weeklyRent <= 0) return null;
  const paid = new Date(input.rentPaidToIso);
  if (Number.isNaN(paid.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  paid.setHours(0, 0, 0, 0);
  if (paid.getTime() >= today.getTime()) return null;
  const cycle = normalizeCycle(input.paymentCycle);
  const days = Math.round((today.getTime() - paid.getTime()) / 86_400_000);
  const cycleDays = cycle === 'monthly' ? 30 : cycle === 'fortnightly' ? 14 : 7;
  const periods = Math.max(1, Math.ceil(days / cycleDays));
  const unit = cycleUnit(cycle);
  const paidToLabel = input.paidToLabel || formatDisplayDate(input.rentPaidToIso);
  return {
    outstanding: Math.round(periods * cycleAmount(input.weeklyRent, cycle) * 100) / 100,
    paidToLabel,
    periods,
    unit,
  };
}

export type TrustRentPeriod = { start: Date; end: Date; amount: number };

export type TrustRentSchedule = {
  badge: 'Up to date' | 'Overdue' | 'Paid ahead' | null;
  tone: 'ok' | 'late';
  paidTo: Date;
  headline: 'Next rent payment' | 'Overdue rent';
  dueLabel: 'Due date' | 'Was due';
  due: Date;
  amount: number;
  period: TrustRentPeriod;
  extra: TrustRentPeriod[];
};

function dayFrom(value: string): Date | null {
  const written = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (written) return new Date(Number(written[1]), Number(written[2]) - 1, Number(written[3]));
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function shiftDays(value: Date, days: number): Date {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Rent rows from the paid-to date and the contract cycle.
 * Overdue is the first finished unpaid period only. Later periods stay on their own rows.
 * Paid ahead matches the acceptance examples: paid-to is more than 7 days after today.
 */
export function trustRentSchedule(input: { weekly: number; cycle: PaymentCycle; paidTo: string; today?: Date }): TrustRentSchedule | null {
  if (!input.paidTo || input.weekly <= 0) return null;
  const paidTo = dayFrom(input.paidTo);
  if (!paidTo) return null;
  const today = input.today ? new Date(input.today) : new Date();
  today.setHours(0, 0, 0, 0);
  const span = input.cycle === 'monthly' ? 30 : input.cycle === 'fortnightly' ? 14 : 7;
  const amount = cycleAmount(input.weekly, input.cycle);
  const overdue: TrustRentPeriod[] = [];
  let open: TrustRentPeriod | null = null;
  let cursor = paidTo;
  for (let index = 0; index < 36; index += 1) {
    const start = shiftDays(cursor, 1);
    const end = shiftDays(cursor, span);
    if (start.getTime() > today.getTime()) break;
    const period = { start, end, amount };
    if (end.getTime() < today.getTime()) overdue.push(period);
    else {
      open = period;
      break;
    }
    cursor = end;
  }
  if (overdue.length > 0) {
    const first = overdue[0];
    return {
      badge: 'Overdue',
      tone: 'late',
      paidTo,
      headline: 'Overdue rent',
      dueLabel: 'Was due',
      due: first.end,
      amount: first.amount,
      period: first,
      extra: [...overdue.slice(1), ...(open ? [open] : [])],
    };
  }
  if (open) {
    return {
      badge: null,
      tone: 'ok',
      paidTo,
      headline: 'Next rent payment',
      dueLabel: 'Due date',
      due: open.end,
      amount: open.amount,
      period: open,
      extra: [],
    };
  }
  const start = shiftDays(paidTo, 1);
  const end = shiftDays(paidTo, span);
  const ahead = paidTo.getTime() > shiftDays(today, 7).getTime();
  return {
    badge: ahead ? 'Paid ahead' : 'Up to date',
    tone: 'ok',
    paidTo,
    headline: 'Next rent payment',
    dueLabel: 'Due date',
    due: end,
    amount,
    period: { start, end, amount },
    extra: [],
  };
}
