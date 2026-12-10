import { Box } from '@mui/material'
import { useCallback, useRef, useState } from 'react'

import { PageHeader } from '../../components/common/PageHeader'
import { PageShell } from '../../components/common/PageShell'
import { PcTrainingHero } from '../../components/training/PcTrainingHero'
import { PcTrainingModules } from '../../components/training/PcTrainingModules'
import { PcTrainingNav } from '../../components/training/PcTrainingNav'
import {
  PcOrderFlow,
  PcOverviewSection,
  PcTrainingRoadmap,
} from '../../components/training/PcTrainingOverviewSections'
import {
  PcResourcesSection,
  PcTrainingFinalCta,
  PcWarningsSection,
} from '../../components/training/PcTrainingReferenceSections'
import { PcBasicTermsSection } from '../../components/training/PcBasicTermsSection'
import { PcQuickReferenceSection } from '../../components/training/PcQuickReferenceSection'
import { PcSelfCheckSection } from '../../components/training/PcSelfCheckSection'
import { PcSystemsSection } from '../../components/training/PcSystemsSection'
import { PcTerminologySection } from '../../components/training/PcTerminologySection'

interface PcTrainingPageProps {
  mode: 'light' | 'dark'
  onToggleMode: () => void
}

export function PcTrainingPage({
  mode,
  onToggleMode,
}: PcTrainingPageProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [activeSection, setActiveSection] = useState('overview')

  const navigateTo = useCallback((id: string) => {
    document
      .getElementById(id)
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
  }, [])

  return (
    <PageShell>
      <PageHeader
        title="PC Training"
        subtitle="Production Control onboarding · KVH Factory 2"
        mode={mode}
        onToggleMode={onToggleMode}
      />

      <Box
        sx={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
        }}
      >
        <Box
          ref={scrollRef}
          sx={{
            position: 'absolute',
            inset: 0,

            overflowY: 'auto',
            overflowX: 'hidden',

            scrollBehavior: 'smooth',

            pr: {
              xs: 0.25,
              md: 0.75,
            },
          }}
        >
          <Box
            sx={{
              width: '100%',
              maxWidth: 1440,
              mx: 'auto',
              pb: 4,
            }}
          >
            <PcTrainingNav
              scrollRef={scrollRef}
              activeId={activeSection}
              onActiveIdChange={setActiveSection}
              onNavigate={navigateTo}
            />

            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: {
                  xs: 2,
                  md: 2.5,
                },
              }}
            >
              <Box
                component="section"
                id="introduction"
                sx={{
                  scrollMarginTop: 64,
                }}
              >
                <PcTrainingHero
                  onNavigate={navigateTo}
                />
              </Box>

              <PcOverviewSection />

              <PcOrderFlow />

              <PcBasicTermsSection onNavigate={navigateTo} />

              <PcSystemsSection />

              <PcTrainingRoadmap />

              <PcTrainingModules />

              <PcQuickReferenceSection />

              <PcTerminologySection />

              <PcSelfCheckSection />

              <PcWarningsSection />

              <PcResourcesSection />

              <PcTrainingFinalCta
                onNavigate={navigateTo}
              />
            </Box>
          </Box>
        </Box>
      </Box>
    </PageShell>
  )
}