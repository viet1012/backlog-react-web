import { describe, expect, it } from 'vitest'
import { formatCaseNumbers, parseCaseNumbers } from './aiTestSelection'

const ALL = Array.from({ length: 36 }, (_, i) => i + 1)

describe('parseCaseNumbers', () => {
  it('đọc số có 0 ở đầu, bỏ trùng, xếp tăng dần', () => {
    expect(parseCaseNumbers('36, 01, 08, 10, 11, 14, 15, 23, 30, 31, 32, 35, 8', ALL)).toEqual({
      numbers: [1, 8, 10, 11, 14, 15, 23, 30, 31, 32, 35, 36],
      invalid: [],
    })
  })

  it('nhận khoảng (kể cả ngược, có khoảng trắng, gạch dài) và nhiều loại dấu cách', () => {
    expect(parseCaseNumbers('3 - 1; 5–6 9', ALL).numbers).toEqual([1, 2, 3, 5, 6, 9])
  })

  it('chỉ lấy câu đang có trong bảng, báo phần không trúng', () => {
    expect(parseCaseNumbers('2, 35-999999999, 40, abc', ALL)).toEqual({
      numbers: [2, 35, 36],
      invalid: ['40', 'abc'],
    })
    expect(parseCaseNumbers('1-5', [2, 4, 9]).numbers).toEqual([2, 4])
  })

  it('rỗng → không chọn câu nào', () => {
    expect(parseCaseNumbers(' , ', ALL)).toEqual({ numbers: [], invalid: [] })
  })
})

describe('formatCaseNumbers', () => {
  it('gộp từ 3 số liền nhau', () => {
    expect(formatCaseNumbers([36, 35, 1, 30, 31, 32, 8])).toBe('1, 8, 30-32, 35, 36')
    expect(formatCaseNumbers([])).toBe('')
  })

  it('đọc lại được đúng danh sách', () => {
    const numbers = [1, 2, 3, 7, 9, 10, 20, 21, 22, 23]
    expect(parseCaseNumbers(formatCaseNumbers(numbers), ALL).numbers).toEqual(numbers)
  })
})
