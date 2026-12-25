import { Box, type SxProps, type Theme } from '@mui/material'
import { isValidElement, memo, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { codeFontFamily } from '../machineLocator/machineLocatorColors'
import { CodeBlock } from './AuthGuideParts'
import type { CodeLang } from './codeHighlight'

// README (SSO, phân quyền) dạng đã định dạng (hộp thoại "Xem trước"): tiêu đề, bảng, checklist, khối code có màu + nút copy.
// Không dùng rehype-raw → các chỗ <…> chưa điền hiện như chữ thường, không bị hiểu là HTML.

const FENCES: Record<string, { title: string; lang: CodeLang }> = {
  sql: { title: 'SQL', lang: 'sql' },
  java: { title: 'Java', lang: 'java' },
  ts: { title: 'TypeScript', lang: 'ts' },
  yaml: { title: 'YAML', lang: 'text' },
  bash: { title: 'Bash', lang: 'text' },
  text: { title: 'Text', lang: 'text' },
}

function Fence({ children }: { children?: ReactNode }) {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) return <pre>{children}</pre>
  const name = /language-(\w+)/.exec(children.props.className ?? '')?.[1] ?? 'text'
  const fence = FENCES[name] ?? FENCES.text
  const code = String(children.props.children ?? '').replace(/\n$/, '')
  return (
    <Box sx={{ my: 1.5 }}>
      <CodeBlock title={fence.title} lang={fence.lang} code={code} />
    </Box>
  )
}

const components: Components = {
  pre: ({ children }) => <Fence>{children}</Fence>,
  table: ({ children }) => (
    <Box sx={{ overflowX: 'auto', my: 1.5 }}>
      <table>{children}</table>
    </Box>
  ),
}

const readmeSx: SxProps<Theme> = {
  fontSize: 14,
  lineHeight: 1.7,
  color: 'text.primary',
  overflowWrap: 'anywhere',
  '& > :first-of-type': { mt: 0 },
  '& h1': { fontSize: 22, fontWeight: 800, lineHeight: 1.35, letterSpacing: '-0.015em', m: '0 0 12px' },
  '& h2': { fontSize: 18, fontWeight: 800, lineHeight: 1.4, m: '32px 0 10px', pb: 0.75, borderBottom: 1, borderColor: 'divider' },
  '& h3': { fontSize: 15.5, fontWeight: 800, lineHeight: 1.45, m: '22px 0 6px' },
  '& p': { m: '0 0 10px' },
  '& ul, & ol': { pl: 2.75, m: '0 0 10px' },
  '& li': { my: 0.5 },
  '& ul.contains-task-list': { listStyle: 'none', pl: 0.5 },
  '& input[type="checkbox"]': { mr: 1, verticalAlign: 'middle' },
  '& blockquote': { m: '0 0 12px', px: 1.5, py: 0.75, borderLeft: 3, borderColor: 'primary.main', bgcolor: 'action.hover', color: 'text.secondary', '& p': { m: 0 } },
  '& :not(pre) > code': { fontFamily: codeFontFamily, fontSize: '0.92em', px: 0.5, py: '1px', borderRadius: 0.75, bgcolor: 'action.hover' },
  '& table': { width: '100%', borderCollapse: 'collapse', fontSize: 13.5, lineHeight: 1.55 },
  '& th, & td': { border: 1, borderColor: 'divider', px: 1.25, py: 0.75, textAlign: 'left', verticalAlign: 'top', overflowWrap: 'break-word' },
  '& th': { fontWeight: 700, bgcolor: 'action.hover', whiteSpace: 'nowrap' },
  // bảng không có tiêu đề cột (| | |) → ẩn hàng trống
  '& th:empty': { p: 0, border: 0 },
}

// memo: gõ vào ô thông tin site không vẽ lại README (~400 dòng) khi nội dung chưa đổi
export const ReadmeView = memo(function ReadmeView({ markdown }: { markdown: string }) {
  return (
    <Box sx={readmeSx}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</ReactMarkdown>
    </Box>
  )
})
