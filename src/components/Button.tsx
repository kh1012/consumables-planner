import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'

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

function buttonClass(variant: Variant, size: Size, block: boolean, className: string): string {
  return `pressable inline-flex shrink-0 items-center justify-center gap-1.5 font-semibold whitespace-nowrap disabled:opacity-35 ${VARIANT[variant]} ${SIZE[size]} ${block ? 'w-full' : ''} ${className}`
}

export function Button({ variant = 'primary', size = 'md', block = false, className = '', ...props }: ButtonProps) {
  return <button type="button" {...props} className={buttonClass(variant, size, block, className)} />
}

export interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: Variant
  size?: Size
  block?: boolean
}

/** 단추 모양의 링크. 다른 앱을 여는 주소는 window.open 대신 이것으로 연다 */
export function LinkButton({ variant = 'primary', size = 'md', block = false, className = '', ...props }: LinkButtonProps) {
  return <a {...props} className={buttonClass(variant, size, block, className)} />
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
