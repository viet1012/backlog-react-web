import type { AiTestCase } from '../../types/aiTestSuite'

// Dấu vân tay nội dung 1 câu test – để biết câu dựng sẵn đã bị người dùng sửa hay chưa.
// Đổi cách tính → phải tạo lại src/data/aiTestSuites/builtinHistory.json (chỉ import type để chạy được bằng node)
export function caseHash(c: AiTestCase) {
  const text = JSON.stringify([
    c.screenKey,
    c.group,
    c.question,
    c.expected,
    c.drawer ? [c.drawer.div, c.drawer.cost] : null,
    c.maxSec,
    c.previous ?? [],
  ])
  // cyrb53
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
