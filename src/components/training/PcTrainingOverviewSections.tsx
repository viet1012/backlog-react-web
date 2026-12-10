import {
  AccountTreeRounded,
  ArrowForwardRounded,
  AssignmentTurnedInRounded,
  InsightsRounded,
  LocalShippingRounded,
  ScheduleRounded,
} from '@mui/icons-material'
import { Box, ButtonBase, Chip, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { alpha } from '@mui/material/styles'
import { primaryOrderFlow, replacementBranch, TODO_SOURCE_CONFIRMATION } from '../../data/training/pcOrderFlow'
import { pcCodePrefixes } from '../../data/training/pcQuickReference'
import { pcTrainingModules } from '../../data/training/pcTrainingModules'
import type { OrderFlowNode } from '../../types/pcTraining'
import { GlassPanel } from '../common/GlassPanel'
import { PcTrainingSection } from './PcTrainingSection'
import { openTrainingModule } from './pcTrainingEvents'

const responsibilities = [
  { icon: <AssignmentTurnedInRounded />, title: 'Order Control', text: 'Theo dõi đơn hàng từ khi nhận đến khi hoàn thành và xuất khỏi nhà máy.' },
  { icon: <ScheduleRounded />, title: 'Production Planning', text: 'Kiểm soát đơn hàng và lập kế hoạch sản xuất theo dữ liệu thực tế.' },
  { icon: <InsightsRounded />, title: 'Process Monitoring', text: 'Theo dõi công đoạn, thời gian gia công và số lượng OK/NG.' },
  { icon: <LocalShippingRounded />, title: 'Delivery & Data Control', text: 'Kiểm tra kỳ hạn, thông tin xuất hàng, BOM và dữ liệu liên quan.' },
] as const

export function PcOverviewSection() {
  return (
    <PcTrainingSection id="overview" number="02" title="Production Control làm gì?" description="Bốn nhóm trách nhiệm cốt lõi được tổng hợp từ tài liệu đào tạo.">
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 0.8 }}>
        {responsibilities.map((item) => (
          <GlassPanel key={item.title} sx={{ p: 1.2, display: 'flex', gap: 1, alignItems: 'flex-start' }}>
            <Box sx={(theme) => ({ flexShrink: 0, width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: 1.5, color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.1), '& svg': { fontSize: 19 } })}>
              {item.icon}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.3 }}>{item.title}</Typography>
              <Typography color="text.secondary" sx={{ mt: 0.3, fontSize: 13.5, lineHeight: 1.5 }}>{item.text}</Typography>
            </Box>
          </GlassPanel>
        ))}
      </Box>
    </PcTrainingSection>
  )
}

// Mã trong sơ đồ → dòng tương ứng trong bảng tra cứu (giải thích + ví dụ số thật trong tài liệu)
const codeInfoOf = (label: string) => pcCodePrefixes.find((item) => item.prefix === label)

function FlowNode({ node, active, onSelect }: { node: OrderFlowNode; active: boolean; onSelect: () => void }) {
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={active}
      sx={(theme) => ({
        width: '100%', minHeight: 64, p: 1, display: 'grid', placeItems: 'center', textAlign: 'center', borderRadius: 2,
        border: '1px solid', transition: 'background-color 150ms ease, border-color 150ms ease, transform 150ms ease',
        borderColor: active ? theme.palette.primary.main : alpha(theme.palette.primary.main, 0.24),
        bgcolor: alpha(theme.palette.primary.main, active ? 0.16 : 0.05),
        boxShadow: active ? `0 0 0 3px ${alpha(theme.palette.primary.main, 0.15)}` : 'none',
        '&:hover': { bgcolor: alpha(theme.palette.primary.main, active ? 0.18 : 0.1) },
        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <Box>
        <Typography sx={{ color: 'primary.main', fontSize: 20, fontWeight: 900, lineHeight: 1.1 }}>{node.label}</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.25, fontSize: 12.5 }}>{node.caption}</Typography>
      </Box>
    </ButtonBase>
  )
}

export function PcOrderFlow() {
  const [selectedId, setSelectedId] = useState<string>(primaryOrderFlow[0].id)
  const allNodes = [...primaryOrderFlow, replacementBranch]
  const selected = allNodes.find((node) => node.id === selectedId) ?? primaryOrderFlow[0]
  const info = codeInfoOf(selected.label)

  return (
    <PcTrainingSection id="order-flow" number="03" title="Order Flow" description="Bấm vào từng mã để xem ý nghĩa và ví dụ số thật trong tài liệu.">
      <GlassPanel sx={{ p: { xs: 1.25, md: 1.5 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={0.75} sx={{ alignItems: 'stretch' }}>
          {primaryOrderFlow.map((node, index) => (
            <Stack key={node.id} direction={{ xs: 'column', md: 'row' }} spacing={0.75} sx={{ flex: 1, alignItems: 'center' }}>
              <FlowNode node={node} active={node.id === selectedId} onSelect={() => setSelectedId(node.id)} />
              {index < primaryOrderFlow.length - 1 && <ArrowForwardRounded sx={{ flexShrink: 0, color: 'text.disabled', transform: { xs: 'rotate(90deg)', md: 'none' } }} />}
            </Stack>
          ))}
        </Stack>

        <Box sx={{ mt: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1.4fr)' }, gap: 1 }}>
          <ButtonBase
            onClick={() => setSelectedId(replacementBranch.id)}
            aria-pressed={selectedId === replacementBranch.id}
            sx={(theme) => ({
              p: 1, gap: 1, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 2, border: '1px dashed',
              borderColor: selectedId === replacementBranch.id ? theme.palette.warning.main : alpha(theme.palette.warning.main, 0.4),
              bgcolor: alpha(theme.palette.warning.main, selectedId === replacementBranch.id ? 0.14 : 0.06),
            })}
          >
            <AccountTreeRounded color="warning" />
            <Box>
              <Typography sx={{ fontSize: 14, fontWeight: 800 }}>{replacementBranch.label} · Nhánh riêng</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{replacementBranch.caption}; tạo tham chiếu từ 41*.</Typography>
            </Box>
          </ButtonBase>

          <Box
            aria-live="polite"
            sx={(theme) => ({ p: 1.1, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: alpha(theme.palette.background.paper, 0.6) })}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 900, color: 'primary.main' }}>{selected.label}</Typography>
              {info?.example && (
                <Box component="code" sx={(theme) => ({ px: 0.75, py: 0.15, borderRadius: 1, fontSize: 13, fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.1) })}>
                  VD: {info.example}
                </Box>
              )}
            </Stack>
            <Typography color="text.secondary" sx={{ mt: 0.35, fontSize: 13.5, lineHeight: 1.5 }}>
              {info?.meaning ?? selected.caption}
            </Typography>
          </Box>
        </Box>

        {TODO_SOURCE_CONFIRMATION.map((note) => (
          <Typography key={note} color="text.disabled" sx={{ mt: 0.75, fontSize: 11.5 }}>{note}</Typography>
        ))}
      </GlassPanel>
    </PcTrainingSection>
  )
}

export function PcTrainingRoadmap() {
  return (
    <PcTrainingSection
      id="roadmap"
      number="05"
      title="Bạn sẽ tìm hiểu những gì?"
      description="Tám chủ đề nghiệp vụ — bấm vào thẻ để mở nội dung chi tiết."
    >
      <Box
        sx={{
          position: 'relative',

          display: 'grid',

          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, minmax(0, 1fr))',
            lg: 'repeat(4, minmax(0, 1fr))',
          },

          gap: {
            xs: 1.1,
            md: 1.4,
          },
        }}
      >
        {pcTrainingModules.map((module, index) => {
          const category =
            index === 0
              ? 'FOUNDATION'
              : index < 4
                ? 'CORE FLOW'
                : index < 6
                  ? 'OPERATIONS'
                  : 'BUSINESS DATA'

          return (
            <GlassPanel
              key={module.id}
              role="button"
              tabIndex={0}
              aria-label={`Mở chủ đề ${module.number}: ${module.title}`}
              onClick={() => openTrainingModule(module.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  openTrainingModule(module.id)
                }
              }}
              sx={(theme) => ({
                position: 'relative',

                p: 1.25,

                cursor: 'pointer',

                overflow: 'hidden',

                display: 'flex',
                flexDirection: 'column',

                border: `1px solid ${alpha(
                  theme.palette.primary.main,
                  theme.palette.mode === 'dark'
                    ? 0.22
                    : 0.16,
                )}`,

                borderTop: `3px solid ${alpha(
                  theme.palette.primary.main,
                  theme.palette.mode === 'dark'
                    ? 0.75
                    : 0.55,
                )}`,

                background:
                  theme.palette.mode === 'dark'
                    ? `linear-gradient(
                        145deg,
                        ${alpha(
                      theme.palette.primary.main,
                      0.09,
                    )},
                        ${alpha(
                      theme.palette.background.paper,
                      0.72,
                    )}
                      )`
                    : `linear-gradient(
                        145deg,
                        ${alpha(
                      theme.palette.primary.main,
                      0.055,
                    )},
                        ${alpha(
                      theme.palette.background.paper,
                      0.96,
                    )}
                      )`,

                boxShadow:
                  theme.palette.mode === 'dark'
                    ? `0 10px 24px ${alpha('#000', 0.12)}`
                    : `0 10px 24px ${alpha(
                      theme.palette.primary.main,
                      0.055,
                    )}`,

                transition:
                  'transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease',

                '&:hover': {
                  transform: 'translateY(-3px)',

                  borderColor: alpha(
                    theme.palette.primary.main,
                    0.35,
                  ),

                  boxShadow:
                    theme.palette.mode === 'dark'
                      ? `0 14px 30px ${alpha('#000', 0.18)}`
                      : `0 14px 30px ${alpha(
                        theme.palette.primary.main,
                        0.10,
                      )}`,
                },

                '&::before': {
                  content: '""',

                  position: 'absolute',

                  width: 84,
                  height: 84,

                  top: -36,
                  right: -28,

                  borderRadius: '50%',

                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark'
                      ? 0.08
                      : 0.05,
                  ),

                  pointerEvents: 'none',
                },

                '@media (prefers-reduced-motion: reduce)': {
                  transition: 'none',

                  '&:hover': {
                    transform: 'none',
                  },
                },
              })}
            >
              <Stack
                direction="row"
                spacing={1.1}
                sx={{
                  alignItems: 'flex-start',
                }}
              >
                {/* NUMBER */}
                <Box
                  sx={(theme) => ({
                    width: 38,
                    height: 30,

                    flexShrink: 0,

                    display: 'grid',
                    placeItems: 'center',

                    borderRadius: 1.4,

                    color:
                      theme.palette.primary.main,

                    bgcolor: alpha(
                      theme.palette.primary.main,
                      theme.palette.mode === 'dark'
                        ? 0.18
                        : 0.09,
                    ),

                    border: `1px solid ${alpha(
                      theme.palette.primary.main,
                      theme.palette.mode === 'dark'
                        ? 0.42
                        : 0.26,
                    )}`,

                    fontSize: 13,
                    fontWeight: 900,

                    letterSpacing: '0.04em',

                    boxShadow: `inset 0 0 0 1px ${alpha(
                      theme.palette.common.white,
                      theme.palette.mode === 'dark'
                        ? 0.02
                        : 0.5,
                    )}`,
                  })}
                >
                  {module.number}
                </Box>

                <Box
                  sx={{
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  {/* CATEGORY */}
                  <Typography
                    sx={{
                      color: 'primary.main',

                      fontSize: 10,
                      fontWeight: 900,

                      letterSpacing: '0.12em',

                      lineHeight: 1.2,
                    }}
                  >
                    {category}
                  </Typography>

                  {/* TITLE */}
                  <Typography
                    sx={{
                      mt: 0.45,

                      fontSize: 14,
                      fontWeight: 850,

                      lineHeight: 1.4,

                      color: 'text.primary',
                    }}
                  >
                    {module.title}
                  </Typography>
                </Box>
              </Stack>

              {/* SUMMARY */}
              <Typography
                color="text.secondary"
                sx={{
                  mt: 0.75,

                  fontSize: 12.5,
                  lineHeight: 1.5,

                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: 2,
                  overflow: 'hidden',
                }}
              >
                {module.summary}
              </Typography>

              {/* FOOTER */}
              <Box
                sx={{
                  mt: 'auto',
                  pt: 0.8,
                }}
              >
                <Stack
                  direction="row"
                  spacing={0.45}
                  sx={{
                    flexWrap: 'wrap',
                    gap: 0.45,
                  }}
                >
                  {module.systems
                    .slice(0, 3)
                    .map((system) => (
                      <Chip
                        key={system}
                        label={system}
                        size="small"
                        variant="outlined"
                        sx={{
                          height: 22,

                          fontSize: 10.5,

                          '& .MuiChip-label': {
                            px: 0.75,
                          },
                        }}
                      />
                    ))}

                  {module.systems.length > 3 && (
                    <Chip
                      label={`+${module.systems.length - 3}`}
                      size="small"
                      variant="outlined"
                      sx={{
                        height: 22,

                        fontSize: 10.5,

                        '& .MuiChip-label': {
                          px: 0.75,
                        },
                      }}
                    />
                  )}
                </Stack>
              </Box>

              {/* DESKTOP CONNECTOR */}
              {index < pcTrainingModules.length - 1 && (
                <Box
                  sx={(theme) => ({
                    display: {
                      xs: 'none',
                      lg:
                        index === 3
                          ? 'none'
                          : 'block',
                    },

                    position: 'absolute',

                    top: '50%',
                    right: -12,

                    width: 12,
                    height: 2,

                    bgcolor: alpha(
                      theme.palette.primary.main,
                      0.28,
                    ),

                    zIndex: 2,

                    '&::after': {
                      content: '""',

                      position: 'absolute',

                      right: -1,
                      top: -3,

                      width: 0,
                      height: 0,

                      borderTop:
                        '4px solid transparent',

                      borderBottom:
                        '4px solid transparent',

                      borderLeft: `5px solid ${alpha(
                        theme.palette.primary.main,
                        0.4,
                      )}`,
                    },
                  })}
                />
              )}
            </GlassPanel>
          )
        })}
      </Box>
    </PcTrainingSection>
  )
}
