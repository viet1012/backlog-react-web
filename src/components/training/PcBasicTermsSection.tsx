import { ArrowDownwardRounded } from '@mui/icons-material'
import { Box, Typography } from '@mui/material'
import { pcTrainingTerminology } from '../../data/training/pcTrainingTerminology'
import type { TrainingTerm } from '../../types/pcTraining'
import { AppButton } from '../common/AppButton'
import { GlassPanel } from '../common/GlassPanel'
import { PcTrainingSection } from './PcTrainingSection'

// Thuật ngữ cốt lõi cần biết trước khi đọc tiếp (lấy từ danh sách đầy đủ ở mục 08 – không định nghĩa lại)
const BASIC_TERMS = ['Master', 'Backlog', 'NYI', 'WIP', 'LOT', 'PIER', 'MNF', 'BOM', 'HF', 'FG', 'ETD', 'Nocom']

const basicTerms = BASIC_TERMS
  .map((term) => pcTrainingTerminology.find((item) => item.term === term))
  .filter((item): item is TrainingTerm => item != null)

interface Props {
  onNavigate: (id: string) => void
}

export function PcBasicTermsSection({ onNavigate }: Props) {
  return (
    <PcTrainingSection
      id="basic-terms"
      title="Thuật ngữ cơ bản"
      description="12 thuật ngữ gặp nhiều nhất khi bắt đầu làm PC — nên nắm trước khi đọc các phần sau."
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 0.8 }}>
        {basicTerms.map((item) => (
          <GlassPanel key={item.term} sx={{ p: 1.25 }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75, flexWrap: 'wrap' }}>
              <Typography sx={{ fontSize: 15, fontWeight: 900 }}>{item.term}</Typography>
              {item.name && <Typography color="primary.main" sx={{ fontSize: 12.5, fontWeight: 700 }}>{item.name}</Typography>}
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5, fontSize: 13.5, lineHeight: 1.5 }}>{item.definition}</Typography>
          </GlassPanel>
        ))}
      </Box>
      <Box sx={{ mt: 1, display: 'flex', justifyContent: 'flex-end' }}>
        <AppButton icon={<ArrowDownwardRounded />} onClick={() => onNavigate('terminology')}>
          Xem đủ {pcTrainingTerminology.length} thuật ngữ
        </AppButton>
      </Box>
    </PcTrainingSection>
  )
}
