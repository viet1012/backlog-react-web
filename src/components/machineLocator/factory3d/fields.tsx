import { Box, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'

import { notify } from '../../common/notify/notifyStore'
import { PanelButton } from '../MachineInfo'
import { useFactory3DMessages } from './useFactory3DMessages'

// Các ô nhập nhỏ của khung bên phải. Ô chữ / số chỉ ghi khi rời ô hoặc bấm Enter
// để mỗi lần sửa là đúng 1 bước hoàn tác.

const inputSx = { '& .MuiInputBase-input': { fontSize: 13, py: 0.6, px: 1 } }

export function FieldRow({ label, children }: { label: string, children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr)', gap: 1, alignItems: 'center', my: 0.9 }}>
      <Typography component="span" sx={{ fontSize: 12.5, color: 'text.secondary' }}>{label}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, minWidth: 0 }}>{children}</Box>
    </Box>
  )
}

interface TextCommitProps {
  value: string
  label: string
  disabled?: boolean
  placeholder?: string
  autoFocus?: boolean
  onCommit: (value: string) => void
  // có thì Enter gọi hàm này thay vì rời ô
  onEnter?: (value: string) => void
}

export function TextCommit({ value, label, disabled, placeholder, autoFocus, onCommit, onEnter }: TextCommitProps) {
  return (
    <TextField
      // giá trị đổi từ nơi khác (hoàn tác, kéo máy) thì nạp lại ô
      key={value}
      defaultValue={value}
      size="small"
      fullWidth
      disabled={disabled}
      placeholder={placeholder}
      autoFocus={autoFocus}
      autoComplete="off"
      onFocus={(e) => {
        if (autoFocus) e.target.select()
      }}
      onBlur={(e) => {
        const next = e.target.value.trim()
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
        e.preventDefault()
        const input = e.target as HTMLInputElement
        if (onEnter) onEnter(input.value.trim())
        else input.blur()
      }}
      slotProps={{ htmlInput: { 'aria-label': label } }}
      sx={inputSx}
    />
  )
}

interface NumberCommitProps {
  value: number
  label: string
  disabled?: boolean
  onCommit: (value: number) => void
}

export function NumberCommit({ value, label, disabled, onCommit }: NumberCommitProps) {
  const t = useFactory3DMessages()
  const text = String(+value.toFixed(3))

  return (
    <TextField
      key={text}
      defaultValue={text}
      size="small"
      fullWidth
      disabled={disabled}
      autoComplete="off"
      onBlur={(e) => {
        if (e.target.value.trim() === text) return
        // chấp nhận cả dấu phẩy thập phân
        const n = Number(e.target.value.trim().replace(',', '.') || Number.NaN)
        if (Number.isFinite(n)) onCommit(n)
        else {
          e.target.value = text
          notify.warning(t.notNumber)
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      slotProps={{ htmlInput: { 'aria-label': label, inputMode: 'decimal' } }}
      sx={inputSx}
    />
  )
}

interface SelectFieldProps<T extends string> {
  // '' = nhiều giá trị khác nhau (hiện emptyLabel)
  value: T | ''
  options: Record<string, string>
  label: string
  emptyLabel?: string
  disabled?: boolean
  onChange: (value: T) => void
}

export function SelectField<T extends string>({
  value,
  options,
  label,
  emptyLabel,
  disabled,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <TextField
      select
      value={value}
      size="small"
      fullWidth
      disabled={disabled}
      onChange={(e) => {
        if (e.target.value) onChange(e.target.value as T)
      }}
      slotProps={{ select: { native: true }, htmlInput: { 'aria-label': label } }}
      sx={{ '& .MuiNativeSelect-select, & select': { fontSize: 13, py: 0.6, px: 1 } }}
    >
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </TextField>
  )
}

interface ChoiceProps<T extends string> {
  value: T | ''
  options: readonly (readonly [T, string])[]
  label: string
  disabled?: boolean
  onChange: (value: T) => void
}

export function Choice<T extends string>({ value, options, label, disabled, onChange }: ChoiceProps<T>) {
  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.4 }}>
      {options.map(([key, text]) => (
        <PanelButton
          key={key}
          aria-pressed={value === key}
          appearance={value === key ? 'action' : 'default'}
          disabled={disabled}
          onClick={() => onChange(key)}
        >
          {text}
        </PanelButton>
      ))}
    </Box>
  )
}

interface ColorFieldProps {
  value: string
  label: string
  disabled?: boolean
  onCommit: (value: string) => void
}

export function ColorField({ value, label, disabled, onCommit }: ColorFieldProps) {
  return (
    <Box
      component="input"
      type="color"
      key={value}
      defaultValue={value}
      disabled={disabled}
      aria-label={label}
      // sự kiện change gốc: chỉ bắn khi đóng bảng màu (onChange của React bắn liên tục lúc rê)
      ref={(el: HTMLInputElement | null) => {
        if (!el) return undefined
        const commit = () => onCommit(el.value)
        el.addEventListener('change', commit)
        return () => el.removeEventListener('change', commit)
      }}
      sx={{ width: 32, height: 24, p: '1px', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}
    />
  )
}
