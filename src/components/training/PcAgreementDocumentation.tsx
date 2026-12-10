import { AttachFileRounded } from '@mui/icons-material'
import { Box, Chip, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { pcAgreementTraining } from '../../data/training/pcAgreementTraining'

export function PcAgreementDocumentation() {
  const training = pcAgreementTraining

  return (
    <Box sx={{ mt: 2, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
      <Typography sx={{ fontSize: 16, fontWeight: 900 }}>Agreement — phân loại và thao tác</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.6, fontSize: 14 }}>{training.overview}</Typography>

      <Typography sx={{ mt: 2, mb: 0.8, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>4 LOẠI HỢP ĐỒNG</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 0.8 }}>
        {training.types.map((type) => (
          <Box
            key={type.id}
            sx={(theme) => ({
              p: 1.25, borderRadius: 1, border: 1, borderColor: 'divider',
              borderLeft: `3px solid ${type.requiresDisposalCertificate ? theme.palette.warning.main : alpha(theme.palette.primary.main, 0.6)}`,
            })}
          >
            <Typography sx={{ fontSize: 14.5, fontWeight: 900 }}>{type.name}</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.45, fontSize: 13.5, lineHeight: 1.5 }}>{type.purpose}</Typography>
            {type.requiresDisposalCertificate && (
              <Chip icon={<AttachFileRounded />} label="Kèm Certificate of Disposal" size="small" color="warning" variant="outlined" sx={{ mt: 0.8 }} />
            )}
            {type.notes.filter((note) => !note.includes('Certificate of Disposal')).map((note) => (
              <Typography key={note} sx={{ mt: 0.6, fontSize: 13 }}>• {note}</Typography>
            ))}
          </Box>
        ))}
      </Box>

      <Typography sx={{ mt: 2, mb: 0.8, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>THAO TÁC THỰC HIỆN</Typography>
      <Typography color="text.disabled" sx={{ mb: 0.8, fontSize: 12.5 }}>{training.namingExample}</Typography>
      <Stack spacing={1}>
        {training.workflow.map((step) => (
          <Box key={step.step} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
              <Chip label={step.step} size="small" sx={{ flexShrink: 0, fontWeight: 800, bgcolor: 'primary.main', borderColor: 'primary.main', color: 'primary.contrastText' }} />
              <Typography sx={{ mr: 0.3, fontSize: 14, fontWeight: 900 }}>{step.title}</Typography>
              {step.tool && <Chip label={step.tool} size="small" variant="outlined" />}
            </Stack>
            {step.condition && <Typography color="info.main" sx={{ mt: 0.6, fontSize: 13 }}>ⓘ {step.condition}</Typography>}
            {step.actions.map((action, index) => <Typography key={action} sx={{ mt: 0.4, fontSize: 13.5 }}>B{index + 1}: {action}</Typography>)}
            {step.tips?.map((tip) => (
              <Typography key={tip} sx={{ mt: 0.6, px: 1, py: 0.6, borderRadius: 1, bgcolor: 'action.hover', fontSize: 13 }}>💡 {tip}</Typography>
            ))}
            {step.warnings?.map((warning) => <Typography key={warning} color="warning.main" sx={{ mt: 0.4, fontSize: 13 }}>⚠ {warning}</Typography>)}
          </Box>
        ))}
      </Stack>

      <Typography sx={{ mt: 2, fontSize: 13.5, fontWeight: 900, color: 'text.secondary' }}>QUY TẮC QUAN TRỌNG</Typography>
      {training.importantRules.map((item) => <Typography key={item} sx={{ mt: 0.45, fontSize: 13.5 }}>• {item}</Typography>)}
    </Box>
  )
}
