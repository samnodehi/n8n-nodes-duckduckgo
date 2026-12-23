import { buildDateRange, DATE_RANGE } from '../dateRange';

const NOW = new Date('2026-05-06T23:30:00Z');

describe('buildDateRange', () => {
  it.each([
    ['plain days', '2019-03-01', '2019-03-31', '2019-03-01..2019-03-31'],
    ['one day', '2019-03-01', '2019-03-01', '2019-03-01..2019-03-01'],
    ['what the date picker stores', '2019-03-01T00:00:00', '2019-03-31T23:59:59', '2019-03-01..2019-03-31'],
    ['the day as written, not moved to UTC', '2019-03-01T00:30:00.000+03:30', '2019-03-31T23:00:00-05:00', '2019-03-01..2019-03-31'],
    ['a Date', new Date('2019-03-01T00:00:00Z'), ' 2019-03-31 ', '2019-03-01..2019-03-31'],
    ['no end, which is today', '2026-01-01', '', '2026-01-01..2026-05-06'],
    ['a missing end', '2026-01-01', undefined, '2026-01-01..2026-05-06'],
    ['today, where the day has begun before UTC', '2026-05-07T00:00:00.000+03:30', '', '2026-05-07..2026-05-07'],
    ['a leap day', '2024-02-29', '2024-03-01', '2024-02-29..2024-03-01'],
  ])('%s', (_name, from, to, range) => {
    expect(buildDateRange(from, to, NOW)).toBe(range);
    expect(range).toMatch(DATE_RANGE);
  });

  it.each([
    ['no start', '', '2019-03-31', 'From Date is empty'],
    ['a null start', null, null, 'From Date is empty'],
    ['a day that does not exist', '2023-02-30', '', 'Invalid From Date "2023-02-30"'],
    ['another order', '2023-01-01', '31/01/2023', 'Invalid To Date "31/01/2023"'],
    ['words', 'yesterday', '', 'Invalid From Date'],
    ['a range in one field', '2023-01-01..2023-02-01', '', 'Invalid From Date'],
    ['a start after the end', '2023-03-01', '2023-02-01', 'From Date 2023-03-01 is after To Date 2023-02-01'],
    ['a start after today', '2027-01-01', '', 'is after To Date 2026-05-06'],
    ['an invalid Date', new Date('x'), '', 'Invalid From Date'],
  ])('refuses %s', (_name, from, to, message) => {
    expect(() => buildDateRange(from, to, NOW)).toThrow(message);
  });
});
