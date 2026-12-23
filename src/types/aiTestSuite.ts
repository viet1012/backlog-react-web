// =========================================================
// AI TEST SUITE – bộ câu hỏi kiểm thử trợ lý AI (tab "Bộ test" trong AI Logs)
// Chưa có API BE → lưu localStorage, chia sẻ bằng xuất / nhập JSON.
// =========================================================

import type { AssistantAnsweredBy, AssistantChatTurn, AssistantErrorCode, AssistantSource } from '../services/assistantService'
import type { CostChartType, CostDiv } from './costMonitoring'

// màn hình mặc định của câu test – dữ liệu cũ (chưa có screenKey) đều thuộc Cost Monitoring
export const DEFAULT_TEST_SCREEN_KEY = 'cost-monitoring'

export interface AiTestCase {
  id: string
  // screenKey gửi lên /api/assistant/chat (khớp ASSISTANT_SCREENS trong mascotMessages.ts)
  screenKey: string
  // nhóm hiển thị, vd "1. Top máy / cost center"
  group: string
  // có thể chứa biến tháng ({{month}}, {{m-1}}…) – xem resolveMonthVars trong aiTestUtils
  question: string
  // câu nối tiếp: các câu hỏi gửi trước theo thứ tự, trả lời của chúng được gửi kèm làm history;
  // chỉ chấm câu cuối (question)
  previous?: string[]
  // mô tả kết quả mong đợi – người test đối chiếu và chấm Đạt / Không đạt
  expected: string
  // drawer đang mở trên Cost Monitoring → gửi params div + cost; null = không mở drawer
  // (chỉ dùng khi screenKey = cost-monitoring)
  drawer: { div: CostDiv; cost: CostChartType } | null
  // thời gian tối đa (giây); vượt → cảnh báo; null = không giới hạn
  maxSec: number | null
  // bộ test (tab con trong màn hình) – "<screenKey>/<tên file>" của src/data/aiTestSuites;
  // undefined = câu tự thêm / nhập từ file ngoài
  suite?: string
}

export type AiTestVerdict = 'pass' | 'fail'

// auto: như người dùng (Claude nếu được phép, không thì LM Studio) · local: chỉ LM Studio
// câu có sẵn (template) trả lời giống nhau ở cả 2 chế độ
export type AiTestMode = 'auto' | 'local'

export interface AiTestRun {
  caseId: string
  // ISO
  at: string
  ok: boolean
  answer: string | null
  sources: AssistantSource[]
  // nguồn câu trả lời; thiếu = lần chạy lỗi / kết quả lưu trước khi có trường này
  answeredBy?: AssistantAnsweredBy
  errorCode: AssistantErrorCode | null
  errorMessage: string | null
  ms: number
  // câu đã gửi (đã thay biến tháng) – hiện lại khi khác nội dung đang xem (đổi tháng / sửa câu); thiếu = kết quả cũ
  question?: string
  // "YYYY-MM" lúc chạy; thiếu = kết quả cũ
  month?: string
  // các lượt trước của câu nối tiếp
  history?: AssistantChatTurn[]
  // người test chấm tay; null = chưa chấm
  verdict: AiTestVerdict | null
  note: string
}

export interface AiTestRunConfig {
  // "YYYY-MM"
  month: string
  // '' = mới nhất; chỉ gửi cho màn hình Cost Monitoring
  simuWeek: string
  // số request tối đa / 60 s phía client; BE cho 10 / phút / IP (AssistantRateLimiter) → chừa chỗ cho mascot
  perMinute: number
  // LLM dùng khi chạy; kết quả mỗi chế độ lưu riêng
  mode: AiTestMode
}

export interface AiTestSuiteState {
  cases: AiTestCase[]
  // lần chạy gần nhất của mỗi case (chế độ auto)
  runs: Record<string, AiTestRun>
  // lần chạy gần nhất ở chế độ chỉ LM Studio
  localRuns: Record<string, AiTestRun>
}

// file xuất / nhập
export interface AiTestSuiteFile {
  version: 1
  exportedAt: string
  cases: AiTestCase[]
  runs?: Record<string, AiTestRun>
  localRuns?: Record<string, AiTestRun>
}
