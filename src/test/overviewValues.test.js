import { describe, expect, it } from 'vitest'
import { compareMetric, formatDwell, normalizeAnalytics } from '../features/overview/analyticsValues.js'
import { chartTimeFormatters, getDateRange, localDate, resolveTimeZone } from '../features/overview/dateRanges.js'

const utc = (value) => Date.parse(value)

describe('site-local date ranges', () => {
  it('starts today at the selected site’s midnight and compares the same elapsed period across DST', () => {
    const now = utc('2026-03-08T16:00:00Z')
    expect(getDateRange({ mode: 'today' }, 'America/New_York', now)).toEqual({
      fromUtc: utc('2026-03-08T05:00:00Z'), toUtc: now, multipleDays: false,
      previous: { fromUtc: utc('2026-03-07T05:00:00Z'), toUtc: utc('2026-03-07T16:00:00Z') },
    })
  })

  it.each([
    ['2026-03-09T10:00:00Z', '2026-03-08T05:00:00Z', '2026-03-09T03:59:59.999Z'],
    ['2026-11-02T10:00:00Z', '2026-11-01T04:00:00Z', '2026-11-02T04:59:59.999Z'],
  ])('uses the entire local previous day on %s', (now, from, to) => {
    expect(getDateRange({ mode: 'yesterday' }, 'America/New_York', utc(now))).toMatchObject({
      fromUtc: utc(from), toUtc: utc(to), previous: null,
    })
  })

  it('suppresses comparison when yesterday was too short to match the elapsed period', () => {
    const range = getDateRange({ mode: 'today' }, 'America/New_York', utc('2026-03-10T03:30:00Z'))
    expect(range.previous).toBeNull()
  })

  it('handles multi-day ranges and limits a range ending today to the current time', () => {
    const now = utc('2026-12-12T02:15:00Z')
    const range = getDateRange({ mode: 'custom', startDate: '2026-12-10', endDate: '2026-12-12' }, 'Asia/Kolkata', now)
    expect(range).toMatchObject({ fromUtc: utc('2026-12-09T18:30:00Z'), toUtc: now, previous: null, multipleDays: true })
    expect(localDate(utc('2026-12-12T14:00:00Z'), 'Pacific/Auckland')).toBe('2026-12-13')
  })

  it.each([
    { startDate: '2026-02-30', endDate: '2026-03-02' },
    { startDate: '2026-03-04', endDate: '2026-03-03' },
    { startDate: '2026-03-03', endDate: '2027-04-02' },
  ])('rejects invalid, reversed or future custom range %j', (dates) => {
    expect(getDateRange({ mode: 'custom', ...dates }, 'UTC', utc('2026-12-14T12:00:00Z'))).toBeNull()
  })

  it('identifies browser fallback and formats chart labels in a valid backend zone', () => {
    expect(resolveTimeZone('missing', 'Asia/Kolkata')).toEqual({ timeZone: 'Asia/Kolkata', usesBrowserTime: true })
    expect(resolveTimeZone('Europe/London', 'Asia/Kolkata')).toEqual({ timeZone: 'Europe/London', usesBrowserTime: false })
    const chart = chartTimeFormatters('UTC', 'Asia/Kolkata', false)
    expect(chart.axis(utc('2026-12-14T12:00:00Z'))).toMatch(/5:30/)
    expect(chartTimeFormatters('UTC', 'invalid', false).timeZone).toBe('UTC')
  })
})

describe('analytics values', () => {
  it.each([
    [15, 10, { direction: 'up', percent: 50 }],
    [5, 10, { direction: 'down', percent: 50 }],
    [0, 0, { direction: 'unchanged' }],
    [5, 0, { direction: 'zero-baseline' }],
    [null, 10, null], [6, undefined, null], [Infinity, 10, null],
  ])('compares %s to %s without inventing a percentage', (current, previous, expected) => {
    expect(compareMetric(current, previous)).toEqual(expected)
  })

  it('formats dwell durations and distinguishes invalid values from observed zero', () => {
    expect(formatDwell(8.5)).toBe('8 min 30 sec')
    expect(formatDwell(61.25)).toBe('1 hr 1 min 15 sec')
    expect(formatDwell(0)).toBe('0 min')
    expect(formatDwell(-1)).toBeNull()
    expect(normalizeAnalytics('dwell', { avgDwellMinutes: '0', dwellRecords: 0 })).toEqual({ avgDwellMinutes: null, dwellRecords: 0 })
    expect(normalizeAnalytics('footfall', { footfall: 0 })).toEqual({ footfall: 0 })
  })

  it('sorts valid occupancy timestamps, preserves zero and leaves invalid values missing', () => {
    const data = { timezone: 'UTC', buckets: [
      { utc: 300, avg: undefined }, { utc: 100, avg: 0 }, { utc: '200', avg: 90 }, { utc: 500, avg: -5 },
    ] }
    expect(normalizeAnalytics('occupancy', data)).toEqual({ timezone: 'UTC', buckets: [
      { utc: 100, avg: 0 }, { utc: 300, avg: null }, { utc: 500, avg: null },
    ] })
  })

  it('keeps demographic series independent when a field is missing or malformed', () => {
    expect(normalizeAnalytics('demographics', { buckets: [
      { utc: 300, male: '22', female: 12 }, { utc: 100, female: 0 }, { utc: 500, male: 10 },
    ] })).toEqual({ timezone: null, buckets: [
      { utc: 100, male: null, female: 0 }, { utc: 300, male: null, female: 12 }, { utc: 500, male: 10, female: null },
    ] })
    expect(normalizeAnalytics('demographics', { buckets: null })).toBeNull()
  })
})
