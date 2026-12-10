import { CheckCircleRounded, ReplayRounded } from '@mui/icons-material'
import { Box, Chip, LinearProgress, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useMemo, useState } from 'react'
import { pcSelfCheckQuestions } from '../../data/training/pcSelfCheck'
import { pcTrainingModules } from '../../data/training/pcTrainingModules'
import { AppButton } from '../common/AppButton'
import { GlassPanel } from '../common/GlassPanel'
import { PcTrainingSection } from './PcTrainingSection'

const ALL = 'all'

// Theme MuiChip ép nền trắng → tự set màu (tránh chữ trắng trên nền trắng); nhãn dài được xuống dòng thay vì bị cắt
function FilterChip({ label, active, count, onClick }: { label: string; active: boolean; count?: number; onClick: () => void }) {
  return (
    <Chip
      size="small"
      label={count != null ? `${label} (${count})` : label}
      title={label}
      onClick={onClick}
      aria-pressed={active}
      sx={(theme) => ({
        height: 'auto',
        minHeight: 28,
        fontSize: 12.5,
        maxWidth: '100%',
        fontWeight: active ? 800 : 600,
        color: active ? theme.palette.primary.contrastText : theme.palette.text.primary,
        bgcolor: active ? theme.palette.primary.main : 'transparent',
        borderColor: active ? theme.palette.primary.main : theme.palette.divider,
        '&:hover': { bgcolor: active ? theme.palette.primary.dark : alpha(theme.palette.primary.main, 0.08) },
        '&.MuiChip-clickable:hover': { bgcolor: active ? theme.palette.primary.dark : alpha(theme.palette.primary.main, 0.08) },
        '& .MuiChip-label': { px: 1, py: 0.35, whiteSpace: 'normal', overflow: 'visible', textOverflow: 'clip', lineHeight: 1.35 },
      })}
    />
  )
}

export function PcSelfCheckSection() {
  const [moduleFilter, setModuleFilter] = useState<string>(ALL)
  const [answers, setAnswers] = useState<Record<string, number>>({})

  const questions = useMemo(
    () => moduleFilter === ALL ? pcSelfCheckQuestions : pcSelfCheckQuestions.filter((q) => q.moduleId === moduleFilter),
    [moduleFilter],
  )
  const answered = questions.filter((q) => answers[q.id] != null)
  const correct = answered.filter((q) => answers[q.id] === q.answerIndex).length
  const modulesWithQuestions = pcTrainingModules.filter((m) => pcSelfCheckQuestions.some((q) => q.moduleId === m.id))

  const reset = () => setAnswers((prev) => {
    const next = { ...prev }
    questions.forEach((q) => { delete next[q.id] })
    return next
  })

  return (
    <PcTrainingSection id="self-check" number="09" title="Tự kiểm tra" description="Câu hỏi ngắn để ôn lại các quy tắc quan trọng. Chọn đáp án để xem giải thích.">
      <GlassPanel sx={{ p: 1.35 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 1, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, minWidth: 0, flex: 1 }} aria-label="Lọc câu hỏi theo chủ đề">
            <FilterChip label="Tất cả" active={moduleFilter === ALL} onClick={() => setModuleFilter(ALL)} />
            {modulesWithQuestions.map((m) => {
              const label = `${m.number} · ${m.title.split(' — ')[0]}`
              return (
                <FilterChip
                  key={m.id}
                  label={label}
                  count={pcSelfCheckQuestions.filter((q) => q.moduleId === m.id).length}
                  active={moduleFilter === m.id}
                  onClick={() => setModuleFilter(m.id)}
                />
              )
            })}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 800 }}>
              {correct}/{questions.length} đúng
            </Typography>
            <AppButton icon={<ReplayRounded />} onClick={reset} disabled={answered.length === 0}>Làm lại</AppButton>
          </Stack>
        </Stack>
        <LinearProgress variant="determinate" value={questions.length ? (answered.length / questions.length) * 100 : 0} sx={{ mt: 1, height: 5, borderRadius: 3 }} />
      </GlassPanel>

      <Box sx={{ mt: 0.8, display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' }, gap: 0.8 }}>
        {questions.map((q, index) => {
          const picked = answers[q.id]
          const done = picked != null
          return (
            <GlassPanel key={q.id} sx={{ p: 1.35 }}>
              <Stack direction="row" spacing={0.8} sx={{ alignItems: 'flex-start' }}>
                <Typography color="primary.main" sx={{ fontSize: 14, fontWeight: 900, minWidth: 24 }}>{index + 1}.</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 800, lineHeight: 1.5 }}>{q.question}</Typography>
              </Stack>
              <Stack spacing={0.5} sx={{ mt: 0.9 }} role="radiogroup" aria-label={q.question}>
                {q.options.map((option, optionIndex) => {
                  const isAnswer = optionIndex === q.answerIndex
                  const isPicked = optionIndex === picked
                  const tone = !done ? null : isAnswer ? 'success' : isPicked ? 'error' : null
                  return (
                    <Box
                      key={option}
                      component="button"
                      type="button"
                      role="radio"
                      aria-checked={isPicked}
                      disabled={done}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optionIndex }))}
                      sx={(theme) => ({
                        display: 'flex', alignItems: 'center', gap: 0.8, width: '100%', textAlign: 'left',
                        px: 1.2, py: 0.85, borderRadius: 1, font: 'inherit', fontSize: 13.5,
                        color: 'text.primary', cursor: done ? 'default' : 'pointer',
                        border: `1px solid ${tone ? theme.palette[tone].main : theme.palette.divider}`,
                        bgcolor: tone ? alpha(theme.palette[tone].main, 0.1) : 'transparent',
                        transition: 'background-color 120ms ease',
                        '&:hover': done ? undefined : { bgcolor: 'action.hover' },
                        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 1 },
                      })}
                    >
                      <Typography component="span" color="text.disabled" sx={{ fontSize: 12.5, fontWeight: 900, minWidth: 16 }}>
                        {String.fromCharCode(65 + optionIndex)}
                      </Typography>
                      <Typography component="span" sx={{ flex: 1, fontSize: 13.5, lineHeight: 1.45 }}>{option}</Typography>
                      {done && isAnswer && <CheckCircleRounded color="success" sx={{ fontSize: 18 }} />}
                    </Box>
                  )
                })}
              </Stack>
              {done && (
                <Typography color={picked === q.answerIndex ? 'success.main' : 'text.secondary'} sx={{ mt: 1, fontSize: 13, lineHeight: 1.55 }}>
                  {picked === q.answerIndex ? '✓ Chính xác. ' : '✗ Chưa đúng. '}{q.explanation}
                  <Box component="span" sx={{ color: 'text.disabled' }}> (Slide {q.sourceSlides})</Box>
                </Typography>
              )}
            </GlassPanel>
          )
        })}
      </Box>
    </PcTrainingSection>
  )
}
