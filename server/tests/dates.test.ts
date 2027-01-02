import { describe, expect, test } from 'vitest';
import { daysInclusive, parseCalendarDate, rangesOverlap } from '../src/utils/dates';

describe('dates.ts', () => {
  test.each([
    { start: '2026-03-10', end: '2026-03-10', expected: 1 },
    { start: '2026-03-10', end: '2026-03-12', expected: 3 },
    { start: '2026-03-30', end: '2026-04-02', expected: 4 },
  ])('daysInclusive($start, $end) === $expected', ({ start, end, expected }) => {
    expect(daysInclusive(start, end)).toBe(expected);
  });

  test('parseCalendarDate rejects invalid formats and impossible dates', () => {
    expect(() => parseCalendarDate('2026-02-30')).toThrow();
    expect(() => parseCalendarDate('10-03-2026')).toThrow();
    expect(() => parseCalendarDate('2026-03-10T00:00:00Z')).toThrow();
  });

  test.each([
    {
      name: 'identical range (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-12',
      vehicleB: 'v1',
      bStart: '2026-05-10',
      bEnd: '2026-05-12',
      conflict: true,
    },
    {
      name: 'partial overlap at start (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-14',
      vehicleB: 'v1',
      bStart: '2026-05-08',
      bEnd: '2026-05-11',
      conflict: true,
    },
    {
      name: 'partial overlap at end (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-14',
      vehicleB: 'v1',
      bStart: '2026-05-13',
      bEnd: '2026-05-16',
      conflict: true,
    },
    {
      name: 'fully inside (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-16',
      vehicleB: 'v1',
      bStart: '2026-05-12',
      bEnd: '2026-05-14',
      conflict: true,
    },
    {
      name: 'fully containing (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-12',
      aEnd: '2026-05-14',
      vehicleB: 'v1',
      bStart: '2026-05-10',
      bEnd: '2026-05-16',
      conflict: true,
    },
    {
      name: 'touching on the same day (conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-12',
      vehicleB: 'v1',
      bStart: '2026-05-12',
      bEnd: '2026-05-15',
      conflict: true,
    },
    {
      name: 'adjacent next day (no conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-12',
      vehicleB: 'v1',
      bStart: '2026-05-13',
      bEnd: '2026-05-15',
      conflict: false,
    },
    {
      name: 'different vehicle (no conflict)',
      vehicleA: 'v1',
      aStart: '2026-05-10',
      aEnd: '2026-05-12',
      vehicleB: 'v2',
      bStart: '2026-05-10',
      bEnd: '2026-05-12',
      conflict: false,
    },
  ])('overlap case: $name', ({ vehicleA, aStart, aEnd, vehicleB, bStart, bEnd, conflict }) => {
    const hasConflict = vehicleA === vehicleB && rangesOverlap(aStart, aEnd, bStart, bEnd);
    expect(hasConflict).toBe(conflict);
  });
});

