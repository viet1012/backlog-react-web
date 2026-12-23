import { describe, expect, it } from 'vitest'
import { formatNum, niceScale, stepDigits } from './costDetailUtils'

// nhãn trục như trên chart
function tickLabels(max: number) {
  const { step, ticks } = niceScale(max * 1.12)
  return ticks.map((v) => formatNum(v, stepDigits(step)))
}

describe('thang trục giờ OT (nghìn giờ)', () => {
  it('PRESS: lớn nhất 643 giờ/ngày', () => {
    expect(tickLabels(0.64313)).toEqual(['0.0', '0.2', '0.4', '0.6', '0.8'])
  })

  it('MOLD: lớn nhất 172 giờ/ngày → đủ số lẻ, nhãn không trùng nhau', () => {
    expect(tickLabels(0.17224)).toEqual(['0.00', '0.05', '0.10', '0.15', '0.20'])
  })

  it('GUIDE: lớn nhất 263 giờ/ngày', () => {
    expect(tickLabels(0.26329)).toEqual(['0.00', '0.08', '0.16', '0.24', '0.32'])
  })
})

describe('stepDigits', () => {
  it('số lẻ ít nhất để ghi đúng bước', () => {
    expect([1, 15, 2.5, 0.2, 0.05, 0.015].map(stepDigits)).toEqual([0, 0, 1, 1, 2, 3])
  })
})
