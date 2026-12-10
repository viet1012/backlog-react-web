import { ArrowForwardRounded } from '@mui/icons-material'
import { Box, Chip, Stack, Tab, Tabs, Typography } from '@mui/material'
import { useState } from 'react'
import { pcMasterTraining } from '../../data/training/pcMasterTraining'

export function PcMasterDocumentation() {
  const training = pcMasterTraining
  const [worksheetId, setWorksheetId] = useState(training.worksheets[0].id)
  const worksheet = training.worksheets.find((item) => item.id === worksheetId) ?? training.worksheets[0]

  return (
    <Box sx={{ mt: 2, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
      <Typography sx={{ fontSize: 16, fontWeight: 900 }}>Đăng ký / Revise Master</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.6, fontSize: 14 }}>{training.overview}</Typography>

      <Typography sx={{ mt: 2, mb: 0.8, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>QUY TRÌNH NHẬN ĐƠN HÀNG MỚI</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 0.8, alignItems: 'stretch' }}>
        {training.intake.map((step, index) => (
          <Stack key={step.step} direction={{ xs: 'column', md: 'row' }} sx={{ flex: 1, gap: 0.8, alignItems: 'center' }}>
            <Box sx={{ flex: 1, width: '100%', height: '100%', p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
              <Stack direction="row" sx={{ alignItems: 'center', gap: 0.6 }}>
                <Chip label={step.step} size="small" sx={{ flexShrink: 0, fontWeight: 800, bgcolor: 'primary.main', borderColor: 'primary.main', color: 'primary.contrastText' }} />
                <Chip label={step.owner} size="small" color={step.owner === 'PC' ? 'info' : 'secondary'} variant="outlined" />
              </Stack>
              <Typography sx={{ mt: 0.7, fontSize: 14, fontWeight: 900 }}>{step.title}</Typography>
              {step.actions.map((action) => <Typography key={action} sx={{ mt: 0.4, fontSize: 13 }}>• {action}</Typography>)}
              {step.checks?.map((check) => <Typography key={check} color="success.main" sx={{ mt: 0.4, fontSize: 13 }}>✓ {check}</Typography>)}
            </Box>
            {index < training.intake.length - 1 && (
              <ArrowForwardRounded color="disabled" sx={{ transform: { xs: 'rotate(90deg)', md: 'none' } }} />
            )}
          </Stack>
        ))}
      </Stack>

      <Typography sx={{ mt: 2, mb: 0.8, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>HAI CÁCH ĐĂNG KÝ MASTER</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 0.8 }}>
        {training.registrationModes.map((mode) => (
          <Box key={mode.id} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Typography sx={{ fontSize: 14.5, fontWeight: 900 }}>{mode.title}</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.4, fontSize: 13 }}>{mode.description}</Typography>
            {mode.steps.map((step, index) => <Typography key={step} sx={{ mt: 0.45, fontSize: 13.5 }}>{index + 1}. {step}</Typography>)}
            {mode.notes?.map((note) => <Typography key={note} color="info.main" sx={{ mt: 0.6, fontSize: 13 }}>ⓘ {note}</Typography>)}
          </Box>
        ))}
      </Box>

      <Typography sx={{ mt: 2, mb: 0.4, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>
        FILE ĐĂNG KÝ — {training.worksheets.length} WORKSHEET
      </Typography>
      <Tabs
        value={worksheetId}
        onChange={(_, value: string) => setWorksheetId(value)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Worksheet đăng ký Master"
        sx={{ minHeight: 34, '& .MuiTab-root': { minHeight: 34, py: 0.5, px: 1.2, fontSize: 12.5, textTransform: 'none' } }}
      >
        {training.worksheets.map((item) => <Tab key={item.id} value={item.id} label={item.name} />)}
      </Tabs>
      <Box sx={{ mt: 0.8, p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <Typography sx={{ fontSize: 14.5, fontWeight: 900 }}>{worksheet.name}</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.3, fontSize: 13 }}>{worksheet.purpose}</Typography>
        <Box sx={{ mt: 0.8 }}>
          {worksheet.fields.map((field) => (
            <Box key={field.name} sx={{ py: 0.55, borderTop: '1px solid', borderColor: 'divider', display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, gap: { xs: 0.2, sm: 1 } }}>
              <Typography sx={{ fontSize: 13, fontWeight: 800, fontFamily: 'monospace' }}>{field.name}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 13 }}>
                {field.meaning}
                {field.note && <Box component="span" sx={{ display: 'block', color: 'info.main' }}>{field.note}</Box>}
              </Typography>
            </Box>
          ))}
        </Box>
        {worksheet.example && (
          <Box sx={{ mt: 1, p: 1, borderRadius: 1, bgcolor: 'action.hover' }}>
            <Typography color="text.disabled" sx={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.08em' }}>VÍ DỤ TRONG TÀI LIỆU</Typography>
            <Typography sx={{ mt: 0.3, fontSize: 13, fontFamily: 'monospace', wordBreak: 'break-word' }}>{worksheet.example}</Typography>
          </Box>
        )}
      </Box>

      <Typography sx={{ mt: 2, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>REVISE MASTER</Typography>
      <Typography sx={{ mt: 0.45, fontSize: 13.5 }}>{training.revise.description}</Typography>
      {training.revise.notes.map((note) => <Typography key={note} sx={{ mt: 0.4, fontSize: 13.5 }}>• {note}</Typography>)}

      <Typography sx={{ mt: 2, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>QUY TẮC QUAN TRỌNG</Typography>
      {training.importantRules.map((item) => <Typography key={item} sx={{ mt: 0.45, fontSize: 13.5 }}>• {item}</Typography>)}

      <Typography sx={{ mt: 2, fontSize: 13.5, fontWeight: 900, color: 'text.disabled' }}>CẦN XÁC NHẬN THÊM</Typography>
      {training.todoSourceConfirmation.map((item) => <Typography key={item} color="text.disabled" sx={{ mt: 0.4, fontSize: 13 }}>? {item}</Typography>)}
    </Box>
  )
}
