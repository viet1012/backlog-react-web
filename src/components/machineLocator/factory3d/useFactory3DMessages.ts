import { useI18n } from '../../../i18n/useI18n'
import { factory3dMessages, type Factory3DMessages } from './messages'

export function useFactory3DMessages(): Factory3DMessages {
  return factory3dMessages[useI18n().language]
}

// Số theo ngôn ngữ đang chọn: 12,5 (vi) / 12.5 (en)
export function useNumberFormat() {
  const locale = useI18n().language === 'vi' ? 'vi-VN' : 'en-US'
  return (value: number, digits = 1) => value.toLocaleString(locale, { maximumFractionDigits: digits })
}
