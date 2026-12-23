import { describe, expect, it } from 'vitest'
import { detectAnswerLang } from './answerLanguage'

describe('detectAnswerLang', () => {
  it('có kana → ja, dù lẫn nhiều chữ Latin', () => {
    expect(detectAnswerLang('MOLD RMは12月22日時点で、まだFC+Inven以内ですが、超過見込みです。')).toBe('ja')
  })

  it('tiếng Việt lẫn mã và từ tiếng Anh → vi', () => {
    expect(detectAnswerLang('**PRESS OT** dự kiến vượt FC+Inven +46.8 K$ (Actual 56.0 K$).')).toBe('vi')
  })

  it('tiếng Việt dạng tổ hợp (NFD) → vi', () => {
    expect(detectAnswerLang('Dự kiến vượt mục tiêu cuối tháng'.normalize('NFD'))).toBe('vi')
  })

  it('tiếng Anh có tên riêng tiếng Việt → en', () => {
    expect(detectAnswerLang('Hi, I am Anh Vê. PRESS OT is expected to exceed FC+Inven at month end.')).toBe('en')
  })

  it('không có chữ → en', () => {
    expect(detectAnswerLang('56.0 / 88.5')).toBe('en')
  })
})
