import { z } from 'zod';

export const BUSINESS_TIMEZONE = 'Asia/Kolkata';
export const MAX_RENTAL_DAYS = 30;

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Strictly parses a "YYYY-MM-DD" calendar date into a UTC midnight Date.
 * Throws if the format is wrong or the calendar date does not exist (e.g. 2026-02-30).
 */
export function parseCalendarDate(value: string): Date {
  const match = DATE_REGEX.exec(value);
  if (!match) {
    throw new Error(`Invalid date format "${value}". Expected YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${value}".`);
  }

  return date;
}

export function isValidCalendarDate(value: string): boolean {
  try {
    parseCalendarDate(value);
    return true;
  } catch {
    return false;
  }
}

export function formatCalendarDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysInclusive(startDate: string, endDate: string): number {
  const start = parseCalendarDate(startDate);
  const end = parseCalendarDate(endDate);
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

export function addDays(dateStr: string, days: number): string {
  const date = parseCalendarDate(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return formatCalendarDate(date);
}

export function todayInBusinessTimezone(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Inclusive calendar date range overlap check: [aStart, aEnd] overlaps [bStart, bEnd]
 * iff aStart <= bEnd && aEnd >= bStart.
 */
export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

export const calendarDateSchema = z
  .string()
  .refine(isValidCalendarDate, 'Date must be a valid calendar date in YYYY-MM-DD format');

/**
 * Validates business rules for an inclusive [startDate, endDate] range on a Zod object.
 */
export function validateDateRangeBounds(
  startDate: string,
  endDate: string,
  ctx: z.RefinementCtx
): void {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
    return;
  }

  const today = todayInBusinessTimezone();
  if (startDate < today) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['startDate'],
      message: `startDate must be on or after today (${today})`,
    });
  }

  if (endDate < startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: 'endDate must be on or after startDate',
    });
    return;
  }

  if (daysInclusive(startDate, endDate) > MAX_RENTAL_DAYS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: `Rental duration cannot exceed ${MAX_RENTAL_DAYS} days`,
    });
  }
}

