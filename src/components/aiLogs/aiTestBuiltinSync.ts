import history from '../../data/aiTestSuites/builtinHistory.json'
import type { AiTestRun, AiTestSuiteState } from '../../types/aiTestSuite'
import { caseHash } from './aiTestCaseHash'
import { BUILTIN_CASES } from './aiTestSuiteRegistry'

// =========================================================
// Cập nhật câu dựng sẵn đã lưu trên trình duyệt theo nội dung mới trong code
// - Câu người dùng chưa sửa → thay bằng nội dung mới, GIỮ kết quả + chấm điểm + ghi chú
// - Câu người dùng đã sửa → giữ nguyên
// - Câu đã gỡ khỏi bộ dựng sẵn (trùng) và chưa sửa → bỏ, kết quả chuyển sang câu được giữ lại
// "Chưa sửa" = trùng nội dung đã nạp lần trước (loadedHashes, lưu cùng state) hoặc 1 bản phát hành cũ (history.hashes)
// =========================================================

const HASHES: Record<string, string[] | undefined> = history.hashes
const MERGED: Record<string, string | undefined> = history.merged

const builtinById = new Map(BUILTIN_CASES.map((c) => [c.id, c]))

// nội dung dựng sẵn hiện tại – lưu lại để lần sau nhận ra câu chưa bị sửa
export const BUILTIN_HASHES: Record<string, string> = Object.fromEntries(
  BUILTIN_CASES.map((c) => [c.id, caseHash(c)]),
)

export interface BuiltinSyncResult {
  state: AiTestSuiteState
  updated: number
  removed: number
}

export function syncBuiltinCases(
  state: AiTestSuiteState,
  loadedHashes: Record<string, string | undefined> = {},
): BuiltinSyncResult {
  const cases: AiTestSuiteState['cases'] = []
  const oldQuestions = new Map<string, string>()
  const removed: string[] = []
  let updated = 0

  for (const c of state.cases) {
    const hash = caseHash(c)
    const untouched = hash === loadedHashes[c.id] || HASHES[c.id]?.includes(hash)
    if (!untouched || hash === BUILTIN_HASHES[c.id]) {
      cases.push(c)
      continue
    }
    oldQuestions.set(c.id, c.question)
    const latest = builtinById.get(c.id)
    if (latest) {
      cases.push(latest)
      updated++
    } else {
      removed.push(c.id)
    }
  }

  if (oldQuestions.size === 0) return { state, updated: 0, removed: 0 }

  const kept = new Set(cases.map((c) => c.id))

  function syncRuns(runs: Record<string, AiTestRun>) {
    const next = { ...runs }
    // kết quả cũ chưa ghi câu đã hỏi → ghi lại trước khi nội dung câu đổi
    for (const [id, question] of oldQuestions) {
      if (next[id] && next[id].question === undefined) next[id] = { ...next[id], question }
    }
    for (const id of removed) {
      const run = next[id]
      delete next[id]
      const target = MERGED[id]
      if (!run || !target || !kept.has(target)) continue
      // 2 câu trùng đều đã chạy → giữ lần chạy mới hơn
      if (!next[target] || next[target].at < run.at) next[target] = { ...run, caseId: target }
    }
    return next
  }

  return {
    state: { cases, runs: syncRuns(state.runs), localRuns: syncRuns(state.localRuns) },
    updated,
    removed: removed.length,
  }
}
