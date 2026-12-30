import { describe, expect, it } from 'vitest'
import { holidayOn, type HolidayId } from './holidays'
import { toLunar } from './vietnameseLunar'

const day = (iso: string, shift = 0) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d + shift, 12)
}

describe('toLunar', () => {
  // 2007 và 2030: Tết Việt Nam sớm hơn Trung Quốc 1 ngày
  it.each(['2007-02-17', '2024-02-10', '2025-01-29', '2026-02-17', '2027-02-06', '2028-01-26', '2030-02-02'])(
    '%s is the first day of the lunar year',
    (iso) => {
      expect(toLunar(day(iso))).toEqual({ day: 1, month: 1, leap: false })
      expect(toLunar(day(iso, -1)).month).toBe(12)
    },
  )

  it('knows the leap 6th month of 2025', () => {
    expect(toLunar(day('2025-07-25'))).toEqual({ day: 1, month: 6, leap: true })
    expect(toLunar(day('2025-10-06'))).toEqual({ day: 15, month: 8, leap: false })
  })
})

describe('holidayOn', () => {
  it.each<[HolidayId, string, string]>([
    ['new-year', '2026-12-28', '2027-01-03'],
    ['tet', '2027-01-30', '2027-02-15'],
    ['women-day', '2027-03-07', '2027-03-08'],
    ['hung-kings', '2027-04-15', '2027-04-16'],
    ['reunification', '2027-04-28', '2027-05-01'],
    ['martyrs-day', '2027-07-26', '2027-07-27'],
    ['national-day', '2027-08-31', '2027-09-02'],
    ['mid-autumn', '2027-09-10', '2027-09-15'],
    ['vn-women-day', '2027-10-19', '2027-10-20'],
    ['culture-day', '2027-11-23', '2027-11-24'],
    ['christmas', '2027-12-01', '2027-12-27'],
  ])('%s runs %s to %s', (id, from, to) => {
    expect(holidayOn(day(from, -1))?.id).not.toBe(id)
    expect(holidayOn(day(from))?.id).toBe(id)
    expect(holidayOn(day(to))?.id).toBe(id)
    expect(holidayOn(day(to, 1))?.id).not.toBe(id)
  })

  it('has nothing on an ordinary day', () => {
    expect(holidayOn(day('2027-06-15'))).toBeNull()
  })
})
