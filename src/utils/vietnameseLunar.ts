/*
 * ÂM LỊCH VIỆT NAM (giờ GMT+7), thuật toán thiên văn của Hồ Ngọc Đức.
 * Không dùng Intl 'chinese': lịch đó tính theo giờ Bắc Kinh nên có năm Tết lệch 1 ngày (vd. 2007, 2030).
 */

const TIME_ZONE = 7
const RAD = Math.PI / 180

export interface LunarDate {
  day: number
  month: number
  // tháng nhuận
  leap: boolean
}

// Số ngày Julius của một ngày dương lịch
function julianDay(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000) + 2_440_588
}

// Ngày (Julius, theo giờ VN) có điểm sóc thứ k kể từ 1/1/1900
function newMoonDay(k: number): number {
  const t = k / 1236.85
  const t2 = t * t
  const t3 = t2 * t
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
    + 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD)
  const m = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * RAD
  const mpr = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * RAD
  const f = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * RAD
  const c = (0.1734 - 0.000393 * t) * Math.sin(m) + 0.0021 * Math.sin(2 * m)
    - 0.4068 * Math.sin(mpr) + 0.0161 * Math.sin(2 * mpr) - 0.0004 * Math.sin(3 * mpr)
    + 0.0104 * Math.sin(2 * f) - 0.0051 * Math.sin(m + mpr) - 0.0074 * Math.sin(m - mpr)
    + 0.0004 * Math.sin(2 * f + m) - 0.0004 * Math.sin(2 * f - m) - 0.0006 * Math.sin(2 * f + mpr)
    + 0.001 * Math.sin(2 * f - mpr) + 0.0005 * Math.sin(2 * mpr + m)
  const delta = t < -11
    ? 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
    : -0.000278 + 0.000265 * t + 0.000262 * t2

  return Math.floor(mean + c - delta + 0.5 + TIME_ZONE / 24)
}

// Cung hoàng đạo (0..11) của mặt trời lúc 0h ngày đó, giờ VN
function sunSector(day: number): number {
  const t = (day - 2451545.5 - TIME_ZONE / 24) / 36525
  const t2 = t * t
  const m = (357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2) * RAD
  const longitude = 280.46645 + 36000.76983 * t + 0.0003032 * t2
    + (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(m)
    + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.00029 * Math.sin(3 * m)

  return Math.floor((((longitude % 360) + 360) % 360) / 30)
}

const moonIndex = (day: number) => Math.floor((day - 2415021.076998695) / 29.530588853)

// Mùng 1 tháng 11 âm (tháng chứa Đông chí) của năm dương lịch
function month11(year: number): number {
  const k = moonIndex(julianDay(new Date(year, 11, 31)))
  const start = newMoonDay(k)
  return sunSector(start) >= 9 ? newMoonDay(k - 1) : start
}

// Năm có 13 tháng: tháng đầu tiên không có trung khí là tháng nhuận
function leapOffset(first: number): number {
  const k = Math.floor((first - 2415021.076998695) / 29.530588853 + 0.5)
  let i = 1
  let last: number
  let sector = sunSector(newMoonDay(k + i))
  do {
    last = sector
    i += 1
    sector = sunSector(newMoonDay(k + i))
  } while (sector !== last && i < 14)

  return i - 1
}

export function toLunar(date: Date): LunarDate {
  const day = julianDay(date)
  const k = moonIndex(day)
  let start = newMoonDay(k + 1)
  if (start > day) start = newMoonDay(k)

  let from = month11(date.getFullYear())
  let to = from
  if (from >= start) from = month11(date.getFullYear() - 1)
  else to = month11(date.getFullYear() + 1)

  const diff = Math.floor((start - from) / 29)
  let month = diff + 11
  let leap = false
  if (to - from > 365) {
    const offset = leapOffset(from)
    if (diff >= offset) {
      month = diff + 10
      leap = diff === offset
    }
  }

  return { day: day - start + 1, month: month > 12 ? month - 12 : month, leap }
}
