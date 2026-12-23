/** Ngôn ngữ dịch được câu trả lời – trùng `lang` của POST /api/assistant/translate */
export type AnswerLang = 'vi' | 'en' | 'ja'

/** Tên ngôn ngữ viết bằng chính ngôn ngữ đó: người đọc nhận ra được dù UI đang ở tiếng nào */
export const ANSWER_LANGS: readonly { value: AnswerLang; label: string }[] = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
]

const KANA = /[\u3040-\u30ff]/
const LETTER = /\p{L}/gu
/** chữ cái chỉ có trong tiếng Việt (kể cả chữ có dấu thanh) */
const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/giu
/** Câu tiếng Anh vẫn có thể chứa vài tên riêng tiếng Việt → chỉ tính là tiếng Việt khi đủ nhiều */
const VIETNAMESE_RATIO = 0.08

/** Đoán ngôn ngữ câu trả lời (chỉ phân biệt vi / en / ja) để không mời dịch sang chính ngôn ngữ đó. */
export function detectAnswerLang(text: string): AnswerLang {
  if (KANA.test(text)) return 'ja'
  const normalized = text.normalize('NFC')
  const letters = normalized.match(LETTER)?.length ?? 0
  const vietnamese = normalized.match(VIETNAMESE)?.length ?? 0
  return letters > 0 && vietnamese / letters >= VIETNAMESE_RATIO ? 'vi' : 'en'
}
