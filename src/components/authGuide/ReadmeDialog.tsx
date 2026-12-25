import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import CodeRoundedIcon from '@mui/icons-material/CodeRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useDeferredValue, useState } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { copyText } from '../../utils/clipboard'
import { codeFontFamily } from '../machineLocator/machineLocatorColors'
import { ReadmeView } from './ReadmeView'

// Hộp thoại xem trước README + điền sẵn thông tin site (tùy chọn).
// Dùng chung cho README SSO (SsoIntegrateGuide) và README phân quyền (PermReadmeButtons).

export interface ReadmeField<K extends string> {
  key: K
  label: string
  placeholder: string
  /** Cảnh báo dưới ô (vd mã app đã có người dùng) */
  warning?: string
}

interface ReadmeDialogProps<K extends string> {
  open: boolean
  onClose: () => void
  title: string
  fields: ReadmeField<K>[]
  values: Record<K, string>
  onChange: (key: K, value: string) => void
  /** Số ô người dùng đã điền (ô tự điền sẵn không tính) */
  filled: number
  /** README đã điền; chỉ cần có khi open */
  markdown: string
  onDownload: () => void
  /** Nút sao chép thêm ở góc trái (checklist ngắn, prompt cho AI) */
  extraCopy: { label: string; text: string }
}

export function ReadmeDialog<K extends string>({
  open, onClose, title, fields, values, onChange, filled, markdown, onDownload, extraCopy,
}: ReadmeDialogProps<K>) {
  const en = useI18n().language === 'en'
  const [mode, setMode] = useState<'view' | 'raw'>('view')
  const [copied, setCopied] = useState<'' | 'readme' | 'extra' | 'failed'>('')
  // Gõ ô thông tin không bị khựng: README vẽ lại sau, ưu tiên ô nhập
  const readme = useDeferredValue(markdown)

  async function copy(kind: 'readme' | 'extra') {
    const ok = await copyText(kind === 'readme' ? markdown : extraCopy.text)
    setCopied(ok ? kind : 'failed')
    window.setTimeout(() => setCopied(''), ok ? 1500 : 4000)
  }

  const copiedLabel = en ? 'Copied' : 'Đã sao chép'

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" scroll="paper">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 8, flexWrap: 'wrap' }}>
        <DescriptionOutlinedIcon color="primary" />
        <Box sx={{ minWidth: 0, flex: '1 1 260px' }}>
          <Typography sx={{ fontSize: 16, fontWeight: 800 }}>{title}</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {en ? 'Fill in the site if you know it — the README updates on the right. All fields are optional.' : 'Biết thông tin site thì điền vào — README bên phải cập nhật ngay. Không điền cũng tải được.'}
          </Typography>
        </Box>
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          value={mode}
          onChange={(_, next: 'view' | 'raw' | null) => { if (next) setMode(next) }}
          aria-label={en ? 'Display mode' : 'Chế độ xem'}
          sx={{ '& .MuiToggleButton-root': { textTransform: 'none', gap: 0.75, px: 1.25, py: 0.5, fontSize: 13, fontWeight: 700, '& svg': { fontSize: 18 } } }}
        >
          <ToggleButton value="view"><VisibilityOutlinedIcon />Preview</ToggleButton>
          <ToggleButton value="raw"><CodeRoundedIcon />Raw</ToggleButton>
        </ToggleButtonGroup>
        <IconButton onClick={onClose} aria-label={en ? 'Close' : 'Đóng'} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, position: { md: 'sticky' }, top: 0 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 800, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {en ? 'Site info (optional)' : 'Thông tin site (tùy chọn)'}
          </Typography>
          {fields.map((f) => (
            <TextField
              key={f.key}
              size="small"
              label={f.label}
              placeholder={f.placeholder}
              value={values[f.key]}
              onChange={(e) => onChange(f.key, e.target.value)}
              error={Boolean(f.warning)}
              helperText={f.warning}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          ))}
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.55 }}>
            {filled
              ? (en ? `${filled} value(s) filled in. Empty fields stay as <…> for the developer to fill.` : `Đã điền ${filled} thông tin. Ô trống giữ chỗ <…> để dev tự điền.`)
              : (en ? 'Empty fields stay as <…> for the developer to fill.' : 'Ô trống giữ chỗ <…> để dev tự điền.')}
          </Typography>
        </Box>
        <Box
          sx={{
            minWidth: 0,
            p: mode === 'view' ? { xs: 1.5, md: 3 } : 1.5,
            borderRadius: 1.5,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          {mode === 'view'
            ? <ReadmeView markdown={readme} />
            : (
              <Box component="pre" sx={{ m: 0, fontFamily: codeFontFamily, fontSize: 12.5, lineHeight: 1.65, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {readme}
              </Box>
            )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5, gap: 1, flexWrap: 'wrap' }}>
        <Button startIcon={copied === 'extra' ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />} onClick={() => void copy('extra')} sx={{ textTransform: 'none' }}>
          {copied === 'extra' ? copiedLabel : extraCopy.label}
        </Button>
        <Typography role="status" sx={{ flex: 1, fontSize: 13, color: 'error.main' }}>
          {copied === 'failed' && (en ? 'The browser blocked copying. Download the file instead.' : 'Trình duyệt chặn sao chép. Hãy tải file về.')}
        </Typography>
        <Button variant="outlined" startIcon={copied === 'readme' ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />} onClick={() => void copy('readme')} sx={{ textTransform: 'none' }}>
          {copied === 'readme' ? copiedLabel : (en ? 'Copy README' : 'Sao chép README')}
        </Button>
        <Button variant="contained" startIcon={<DownloadRoundedIcon />} onClick={onDownload} sx={{ textTransform: 'none', fontWeight: 700 }}>
          {en ? 'Download README (.md)' : 'Tải README (.md)'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
