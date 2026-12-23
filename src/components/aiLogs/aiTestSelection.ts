// Chọn câu test theo số thứ tự: "1, 8, 10-12" ↔ [1, 8, 10, 11, 12]

const NUMBER = /^\d+$/
const RANGE = /^(\d+)-(\d+)$/

/**
 * Đọc danh sách số (cách nhau bởi dấu phẩy / chấm phẩy / khoảng trắng, "01" = 1, "10-12" = khoảng).
 * `available`: các số đang có trong bảng. `invalid`: phần không đọc được hoặc không trúng câu nào.
 */
export function parseCaseNumbers(text: string, available: readonly number[]) {
  const known = new Set(available)
  const picked = new Set<number>()
  const invalid: string[] = []

  const tokens = text
    .replace(/\s*[-–—]\s*/g, '-')
    .split(/[\s,;、，]+/)
    .filter(Boolean)

  for (const token of tokens) {
    const range = RANGE.exec(token)
    let matched: number[] = []
    if (range) {
      const from = Math.min(Number(range[1]), Number(range[2]))
      const to = Math.max(Number(range[1]), Number(range[2]))
      // lọc từ các số đang có (không lặp từ → đến: người dùng có thể gõ khoảng rất lớn)
      matched = available.filter((n) => n >= from && n <= to)
    } else if (NUMBER.test(token) && known.has(Number(token))) {
      matched = [Number(token)]
    }
    if (matched.length === 0) invalid.push(token)
    matched.forEach((n) => picked.add(n))
  }

  return { numbers: [...picked].sort((a, b) => a - b), invalid }
}

/** [1, 8, 10, 11, 12] → "1, 8, 10-12"; chỉ gộp khi có từ 3 số liền nhau */
export function formatCaseNumbers(numbers: readonly number[]) {
  const sorted = [...numbers].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length;) {
    let end = i
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++
    if (end - i >= 2) {
      parts.push(`${sorted[i]}-${sorted[end]}`)
      i = end + 1
    } else {
      parts.push(String(sorted[i]))
      i++
    }
  }
  return parts.join(', ')
}
