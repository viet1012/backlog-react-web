import {
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material'
import { useState, type ReactNode } from 'react'

import { uiTokens } from '../../../theme/uiTokens'
import { AppButton } from '../../common/AppButton'
import { codeFontFamily } from '../machineLocatorColors'
import { areaKey } from './project'
import { useFactory3DMessages } from './useFactory3DMessages'

interface BaseDialogProps {
  title: string
  children: ReactNode
  actions: ReactNode
  onClose: () => void
}

function BaseDialog({ title, children, actions, onClose }: BaseDialogProps) {
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: uiTokens.dialog.borderRadius } } }}
    >
      <DialogTitle sx={{ fontSize: uiTokens.dialogTypography.titleFontSize, fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent sx={{ fontSize: 13 }}>{children}</DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>{actions}</DialogActions>
    </Dialog>
  )
}

interface ConfirmDialogProps {
  title: string
  body: string
  action: string
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({ title, body, action, onConfirm, onClose }: ConfirmDialogProps) {
  const t = useFactory3DMessages()

  return (
    <BaseDialog
      title={title}
      onClose={onClose}
      actions={(
        <>
          <AppButton onClick={onClose}>{t.cancel}</AppButton>
          <AppButton
            appearance="destructive"
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            {action}
          </AppButton>
        </>
      )}
    >
      {body}
    </BaseDialog>
  )
}

export function AddAreaDialog({ onAdd, onClose }: { onAdd: (area: string) => void, onClose: () => void }) {
  const t = useFactory3DMessages()
  const [name, setName] = useState('')
  const area = areaKey(name)

  const submit = () => {
    if (!area) return
    onAdd(area)
    onClose()
  }

  return (
    <BaseDialog
      title={t.addArea}
      onClose={onClose}
      actions={(
        <>
          <AppButton onClick={onClose}>{t.cancel}</AppButton>
          <AppButton appearance="action" disabled={!area} onClick={submit}>{t.add}</AppButton>
        </>
      )}
    >
      <TextField
        autoFocus
        fullWidth
        size="small"
        value={name}
        placeholder={t.areaPlaceholder}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit()
        }}
        slotProps={{ htmlInput: { 'aria-label': t.areaName, maxLength: 60 } }}
        sx={{ mt: 0.5 }}
      />
    </BaseDialog>
  )
}

interface BlenderDialogProps {
  file: string
  onScript: () => void
  onClose: () => void
}

export function BlenderDialog({ file, onScript, onClose }: BlenderDialogProps) {
  const t = useFactory3DMessages()

  return (
    <BaseDialog
      title={t.exported(file)}
      onClose={onClose}
      actions={(
        <>
          <AppButton onClick={onClose}>{t.close}</AppButton>
          <AppButton appearance="action" onClick={onScript}>{t.blenderScript}</AppButton>
        </>
      )}
    >
      <Typography sx={{ fontSize: 13, mb: 1 }}>{t.blenderHint}</Typography>
      <Typography sx={{ fontSize: 13 }}>{t.blenderScriptHint}</Typography>
    </BaseDialog>
  )
}

export function Factory3DHelp({ onClose }: { onClose: () => void }) {
  const t = useFactory3DMessages()

  return (
    <BaseDialog
      title={t.helpTitle}
      onClose={onClose}
      actions={<AppButton onClick={onClose}>{t.close}</AppButton>}
    >
      <Box component="ol" sx={{ m: 0, pl: 2.5, '& li': { mb: 0.75 } }}>
        {t.helpSteps.map(([name, text]) => (
          <li key={name}><b>{name}</b>: {text}</li>
        ))}
      </Box>

      <Typography sx={{ fontSize: 13, fontWeight: 700, mt: 2, mb: 0.75 }}>{t.helpShortcuts}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.5 }}>
        {t.shortcuts.map(([keys, text]) => (
          <Box key={keys} sx={{ display: 'contents' }}>
            <Box component="span" sx={{ fontFamily: codeFontFamily, fontSize: 12.5 }}>{keys}</Box>
            <span>{text}</span>
          </Box>
        ))}
      </Box>

      <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 2 }}>{t.helpLimits}</Typography>
    </BaseDialog>
  )
}
