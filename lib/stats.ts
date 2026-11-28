import { mskDayStart } from './fpdate.ts';
import type { Currency } from './money.ts';
import type { Transaction } from './rows.ts';

export type Period = 'today' | '7d' | '30d' | '365d' | 'all';

export const PERIODS: { id: Period; name: string }[] = [
  { id: 'today', name: 'Сегодня' },
  { id: '7d', name: '7 дней' },
  { id: '30d', name: '30 дней' },
  { id: '365d', name: 'Год' },
  { id: 'all', name: 'Всё время' },
];

const DAY = 86_400_000;

export function periodStart(period: Period, now = Date.now()): number {
  const today = mskDayStart(now);
  const days = { today: 0, '7d': 6, '30d': 29, '365d': 364, all: Infinity }[period];
  return days === Infinity ? 0 : today - days * DAY;
}

export function inPeriod<T extends { at: number | null }>(rows: T[], period: Period, now = Date.now()): T[] {
  const from = periodStart(period, now);
  return rows.filter((row) => period === 'all' || (row.at !== null && row.at >= from));
}

export function mainCurrency(rows: { currency: Currency }[]): Currency {
  const counts: Partial<Record<Currency, number>> = {};
  for (const row of rows) {
    counts[row.currency] = (counts[row.currency] ?? 0) + 1;
  }
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as Currency) ?? 'RUB';
}

export type Bucket = { from: number; label: string; value: number; count: number };

export function buckets<T extends { at: number | null }>(rows: T[], period: Period, value: (row: T) => number, now = Date.now()): Bucket[] {
  const dated = rows.filter((row) => row.at !== null) as (T & { at: number })[];
  const first = period === 'all' ? Math.min(...dated.map((row) => row.at), now) : periodStart(period, now);
  const start = mskDayStart(first);
  const span = Math.ceil((mskDayStart(now) - start) / DAY) + 1;
  const step = span > 400 ? 30 : span > 62 ? 7 : 1;
  const list: Bucket[] = [];
  for (let from = start; from <= now; from += step * DAY) {
    const date = new Date(from + 3 * 3600_000);
    const label = step === 30 ? date.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    list.push({ from, label, value: 0, count: 0 });
  }
  for (const row of dated) {
    const index = Math.floor((mskDayStart(row.at) - start) / (step * DAY));
    const bucket = list[index];
    if (bucket) {
      bucket.value += value(row);
      bucket.count += 1;
    }
  }
  return list;
}

export type MoneySummary = { currency: Currency; income: number; refunds: number; net: number; otherCurrencies: Currency[] };

export function summarizeTransactions(all: Transaction[], period: Period, now = Date.now()): MoneySummary {
  const rows = inPeriod(all, period, now);
  const currency = mainCurrency(rows.length ? rows : all);
  const own = rows.filter((row) => row.currency === currency);
  const complete = own.filter((row) => row.status === 'complete');
  let income = 0;
  let refunds = 0;
  for (const row of complete) {
    if (row.amount > 0 && row.kind === 'order') income += row.amount;
    if (row.amount < 0 && row.kind === 'refund') refunds -= row.amount;
  }
  return {
    currency, income, refunds, net: income - refunds,
    otherCurrencies: [...new Set(rows.map(row => row.currency))].filter(item => item !== currency),
  };
}

