import { toLunar } from './vietnameseLunar'

export type HolidayId =
  | 'new-year' | 'tet' | 'women-day' | 'hung-kings' | 'reunification'
  | 'martyrs-day' | 'national-day' | 'mid-autumn' | 'vn-women-day' | 'culture-day' | 'christmas'

export type HolidayTheme =
  | 'sunrise' | 'fireworks' | 'blossom' | 'lion' | 'town' | 'village'
  | 'rose' | 'national' | 'gratitude' | 'moon' | 'culture' | 'christmas'

type Day = readonly [day: number, month: number]

export interface Holiday {
  id: HolidayId
  // tính cả 2 đầu; được phép vắt qua năm mới
  from: Day
  to: Day
  lunar?: boolean
  // đầu tiên là mặc định
  themes: readonly [HolidayTheme, ...HolidayTheme[]]
}

export const HOLIDAYS: readonly Holiday[] = [
  { id: 'new-year', from: [28, 12], to: [3, 1], themes: ['sunrise', 'fireworks', 'blossom', 'lion', 'town', 'village'] },
  { id: 'tet', from: [23, 12], to: [10, 1], lunar: true, themes: ['blossom', 'lion', 'town', 'village', 'sunrise'] },
  { id: 'women-day', from: [7, 3], to: [8, 3], themes: ['rose'] },
  { id: 'hung-kings', from: [9, 3], to: [10, 3], lunar: true, themes: ['national'] },
  { id: 'reunification', from: [28, 4], to: [1, 5], themes: ['national'] },
  { id: 'martyrs-day', from: [26, 7], to: [27, 7], themes: ['gratitude'] },
  { id: 'national-day', from: [31, 8], to: [2, 9], themes: ['national'] },
  { id: 'mid-autumn', from: [10, 8], to: [15, 8], lunar: true, themes: ['moon'] },
  { id: 'vn-women-day', from: [19, 10], to: [20, 10], themes: ['rose'] },
  { id: 'culture-day', from: [23, 11], to: [24, 11], themes: ['culture', 'town', 'village'] },
  { id: 'christmas', from: [1, 12], to: [27, 12], themes: ['christmas'] },
]

// Dịp lễ đang diễn ra vào ngày đó (theo giờ máy)
export function holidayOn(date: Date): Holiday | null {
  const solar = (date.getMonth() + 1) * 100 + date.getDate()
  const moon = toLunar(date)
  // tháng nhuận không tính lễ
  const lunar = moon.leap ? 0 : moon.month * 100 + moon.day

  return HOLIDAYS.find((h) => {
    const at = h.lunar ? lunar : solar
    const from = h.from[1] * 100 + h.from[0]
    const to = h.to[1] * 100 + h.to[0]
    if (!at) return false
    return from <= to ? at >= from && at <= to : at >= from || at <= to
  }) ?? null
}
