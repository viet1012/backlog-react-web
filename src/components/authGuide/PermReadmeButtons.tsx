import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import { Box, Button, Typography } from '@mui/material'
import { useState } from 'react'

import { useI18n } from '../../i18n/useI18n'
import {
  buildFilledPermReadme,
  buildPermPrompt,
  EMPTY_PERM_INFO,
  permReadmeFileName,
  TAKEN_APP_CODES,
  toCode,
  type PermSiteInfo,
} from './permReadme'
import { ReadmeDialog, type ReadmeField } from './ReadmeDialog'
import { downloadMarkdown } from './readmeUtils'

// Tab "Đăng nhập & quyền": tải / xem trước README để site khác (người hoặc AI) làm phân quyền giống Backlog.

export function PermReadmeButtons() {
  const en = useI18n().language === 'en'
  const [open, setOpen] = useState(false)
  const [info, setInfo] = useState<PermSiteInfo>(EMPTY_PERM_INFO)

  const download = () => downloadMarkdown(buildFilledPermReadme(en, info), permReadmeFileName(info))

  const appCode = toCode(info.appCode, 20)
  const taken = TAKEN_APP_CODES.includes(appCode)

  const fields: ReadmeField<keyof PermSiteInfo>[] = [
    { key: 'name', label: en ? 'Site name' : 'Tên site', placeholder: en ? 'e.g. F2 Warehouse' : 'vd Kho F2' },
    {
      key: 'appCode',
      label: en ? 'App code (new)' : 'Mã app (mới)',
      placeholder: en ? 'e.g. WHF2' : 'vd WHF2',
      warning: taken
        ? (en ? `${appCode} belongs to another app. Pick a new code.` : `${appCode} là của app khác. Hãy đặt mã mới.`)
        : undefined,
    },
    { key: 'features', label: en ? 'Features (comma separated)' : 'Feature (cách nhau dấu phẩy)', placeholder: en ? 'e.g. STOCK, RECEIVING' : 'vd STOCK, RECEIVING' },
    { key: 'admin', label: en ? 'First admin (employee code)' : 'Admin đầu tiên (MSNV)', placeholder: en ? 'one person' : '1 người' },
    { key: 'dbUser', label: en ? 'Site DB user (not the password)' : 'User DB của site (không ghi mật khẩu)', placeholder: en ? 'e.g. whf2_app' : 'vd whf2_app' },
    { key: 'api', label: en ? 'Site API (BE base URL)' : 'API của site (base URL BE)', placeholder: 'http://192.168.x.x:port' },
  ]

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: { xs: 'stretch', sm: 'flex-end' }, gap: 0.5, flex: { xs: '1 1 100%', sm: '0 0 auto' } }}>
      <Box sx={{ display: 'flex', gap: 0.75 }}>
        <Button variant="contained" startIcon={<DownloadRoundedIcon />} onClick={download} sx={{ textTransform: 'none', fontWeight: 800, flex: { xs: 1, sm: 'none' } }}>
          {en ? 'Download README' : 'Tải README'}
        </Button>
        <Button variant="outlined" startIcon={<VisibilityOutlinedIcon />} onClick={() => setOpen(true)} sx={{ textTransform: 'none' }}>
          {en ? 'Preview' : 'Xem trước'}
        </Button>
      </Box>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
        {en ? 'For another site: give it to a developer or an AI to build the same permissions' : 'Cho site khác: đưa dev hoặc AI để làm phân quyền giống vậy'}
      </Typography>

      <ReadmeDialog
        open={open}
        onClose={() => setOpen(false)}
        title={en ? 'Login & permissions README' : 'README đăng nhập & phân quyền'}
        fields={fields}
        values={info}
        onChange={(key, value) => setInfo((prev) => ({ ...prev, [key]: value }))}
        filled={Object.values(info).filter((v) => v.trim()).length}
        markdown={open ? buildFilledPermReadme(en, info) : ''}
        onDownload={download}
        extraCopy={{ label: en ? 'Copy the prompt for AI' : 'Sao chép prompt cho AI', text: buildPermPrompt(en) }}
      />
    </Box>
  )
}
