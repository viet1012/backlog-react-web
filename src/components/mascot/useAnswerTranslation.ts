import { useEffect, useRef, useState } from 'react'
import { AssistantApiError, translateAssistantAnswer } from '../../services/assistantService'
import type { AnswerLang } from './answerLanguage'

export type TranslateErrorKey = 'rateLimited' | 'busy' | 'tooLong' | 'unsupported' | 'failed'

interface Translation {
  lang: AnswerLang
  text: string
}

// Bản dịch giữ tới khi tải lại trang: đổi qua lại / đóng mở khung chat không gọi LLM lại
const cache = new Map<string, string>()

function errorKey(error: unknown): TranslateErrorKey {
  if (!(error instanceof AssistantApiError)) return 'failed'
  // backend cũ chưa có endpoint
  if (error.detail.status === 404 || error.detail.status === 405) return 'unsupported'
  switch (error.code) {
    case 'RATE_LIMITED': return 'rateLimited'
    case 'LLM_BUSY': return 'busy'
    case 'LLM_TRUNCATED':
    case 'BAD_REQUEST': return 'tooLong'
    default: return 'failed'
  }
}

/** Dịch 1 câu trả lời. `translation` = bản đang hiện; null → đang hiện bản gốc. */
export function useAnswerTranslation(text: string, screenKey: string | undefined) {
  const [translation, setTranslation] = useState<Translation | null>(null)
  const [pendingLang, setPendingLang] = useState<AnswerLang | null>(null)
  const [error, setError] = useState<TranslateErrorKey | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  function cancel() {
    controllerRef.current?.abort()
    controllerRef.current = null
    setPendingLang(null)
  }

  async function translate(lang: AnswerLang) {
    if (!screenKey) return
    cancel()
    setError(null)

    const key = `${screenKey}|${lang}|${text}`
    const cached = cache.get(key)
    if (cached !== undefined) {
      setTranslation({ lang, text: cached })
      return
    }

    const controller = new AbortController()
    controllerRef.current = controller
    setPendingLang(lang)
    try {
      const translated = await translateAssistantAnswer({ screenKey, text, lang }, controller.signal)
      cache.set(key, translated)
      if (!controller.signal.aborted) setTranslation({ lang, text: translated })
    } catch (err) {
      if (!controller.signal.aborted) setError(errorKey(err))
    } finally {
      if (!controller.signal.aborted) setPendingLang(null)
    }
  }

  return { translation, pendingLang, error, translate, cancel, showOriginal: () => setTranslation(null) }
}
