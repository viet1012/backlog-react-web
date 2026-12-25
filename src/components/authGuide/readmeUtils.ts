// Dùng chung cho các README xuất từ trang Admin › Phân quyền (ssoReadme.ts, permReadme.ts).

import { saveBlob } from '../../utils/download'

export const fence = (lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\``

/** Tên site → phần tên file: bỏ dấu, chỉ giữ chữ / số / gạch nối */
export function readmeSlug(name: string): string {
  return name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/** Tải file .md về máy (không gửi đi đâu) */
export function downloadMarkdown(markdown: string, fileName: string): void {
  saveBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), fileName)
}
