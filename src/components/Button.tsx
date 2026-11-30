import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'danger-soft' | 'plain'
type Size = 'lg' | 'md' | 'sm'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary',
  secondary: 'bg-fill text-ink',
  danger: 'bg-bad text-white',
  'danger-soft': 'bg-bad-soft text-bad-ink',
  plain: 'bg-transparent text-ink-2',
}

const SIZE: Record<Size, string> = {
  lg: 'h-[52px] rounded-2xl px-5 text-[17px]',
  md: 'h-11 rounded-xl px-4 text-[16px]',
  sm: 'h-9 rounded-[10px] px-3 text-[15px]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  block?: boolean
}

export function Button({ variant = 'primary', size = 'md', block = false, className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`pressable inline-flex shrink-0 items-center justify-center gap-1.5 font-semibold whitespace-nowrap disabled:opacity-35 ${VARIANT[variant]} ${SIZE[size]} ${block ? 'w-full' : ''} ${className}`}
    />
  )
}

export function IconButton({
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`pressable grid size-10 shrink-0 place-items-center rounded-full bg-fill text-ink ${className}`}
    />
  )
}
