import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded'
import { Button, CircularProgress, Menu, MenuItem, Typography } from '@mui/material'
import { useState } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { ANSWER_LANGS } from './answerLanguage'
import type { AnswerLang } from './answerLanguage'
import type { useAnswerTranslation } from './useAnswerTranslation'

const buttonSx = {
  px: 0.75,
  py: 0.125,
  minWidth: 0,
  minHeight: 24,
  fontSize: 11.5,
  textTransform: 'none',
} as const

/** trên khung chat kể cả khi mascot nổi trên Modal (Mascot elevated: 1350) */
const MENU_Z_INDEX = 1400

function langLabel(lang: AnswerLang) {
  return ANSWER_LANGS.find((l) => l.value === lang)?.label ?? lang
}

interface TranslateButtonProps {
  /** ngôn ngữ của câu trả lời gốc → không có trong danh sách dịch */
  originalLang: AnswerLang
  state: ReturnType<typeof useAnswerTranslation>
}

/** Nút "Dịch" dưới câu trả lời: chọn ngôn ngữ → đang dịch (bấm để hủy) → "Xem bản gốc" */
export function TranslateButton({ originalLang, state }: TranslateButtonProps) {
  const { t } = useI18n()
  const labels = t.mascot.chat.translate
  const { translation, pendingLang, error, translate, cancel, showOriginal } = state
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  if (pendingLang) {
    return (
      <Button
        size="small"
        variant="text"
        aria-busy
        title={labels.cancel}
        startIcon={<CircularProgress size={12} />}
        onClick={cancel}
        sx={buttonSx}
      >
        {labels.pending(langLabel(pendingLang))}
      </Button>
    )
  }

  return (
    <>
      <Button
        size="small"
        variant="text"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        title={labels.button}
        startIcon={<TranslateRoundedIcon sx={{ fontSize: '14px !important' }} />}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={buttonSx}
      >
        {translation ? langLabel(translation.lang) : labels.button}
      </Button>

      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        sx={{ zIndex: MENU_Z_INDEX }}
      >
        {ANSWER_LANGS.filter(({ value }) => value !== originalLang).map(({ value, label }) => (
          <MenuItem
            key={value}
            dense
            lang={value}
            selected={value === translation?.lang}
            onClick={() => {
              setAnchor(null)
              void translate(value)
            }}
          >
            {label}
          </MenuItem>
        ))}
      </Menu>

      {translation && (
        <Button size="small" variant="text" onClick={showOriginal} sx={{ ...buttonSx, color: 'text.secondary' }}>
          {labels.showOriginal}
        </Button>
      )}

      {error && (
        <Typography role="alert" sx={{ fontSize: 11.5, color: 'error.main' }}>
          {labels.errors[error]}
        </Typography>
      )}
    </>
  )
}
